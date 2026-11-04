import { prisma, type ChainOpportunity, type Opportunity as Metadata } from '@fondealo/database';
import { EscrowClient, type EscrowOpportunity } from '@fondealo/sdk/escrow';
import { PassportClient } from '@fondealo/sdk/passport';
import { TokenClient } from '@fondealo/sdk/token';
import { usdcStroopsToDecimal } from '@fondealo/sdk/amounts';
import {
  COLLATERAL_CONFIG_V1,
  KybStatus,
  OpportunityStatus,
  RiskBand,
  type Opportunity,
  type Passport,
} from '@fondealo/types';

/** Financial values come only from confirmed contract reads or chain projections. */
export type DataSource = 'chain' | 'indexed' | 'database' | 'demo' | 'unavailable';
export type PassportRead =
  | { source: 'chain' | 'database' | 'demo'; passport: Passport }
  | { source: 'unavailable'; passport: null };

export interface PositionView {
  opportunityId: string;
  title: string;
  business: string;
  investorAmount: string;
  principal: string;
  funded: string;
  aprBps: number;
  termDays: number;
  riskBand: RiskBand;
  status: Opportunity['status'];
  createdAt: number;
}

export interface ChainTransactionView {
  id: string;
  kind: string;
  amount: string | null;
  actor: string | null;
  ledger: string;
  txHash: string;
}

const DEMO_PASSPORT: Passport = {
  business: 'GBODEGA…LIMA',
  kybStatus: KybStatus.Accepted,
  score: 640,
  riskBand: RiskBand.C,
  loansTotal: 3,
  loansRepaid: 3,
  onTimeStreak: 3,
  issuedAt: 1_760_000_000,
  updatedAt: 1_766_000_000,
  dataHash: '0x…',
};

function scope() {
  const contractId = process.env.NEXT_PUBLIC_ESCROW_CONTRACT_ID;
  const network = process.env.NEXT_PUBLIC_STELLAR_NETWORK ?? 'testnet';
  return contractId ? { contractId, network } : null;
}

function band(principal: string, collateral: string): RiskBand {
  const p = BigInt(principal);
  if (p <= 0n) throw new Error('INVALID_CHAIN_PRINCIPAL');
  const ratio = (BigInt(collateral) * 10_000n) / p;
  const found = Object.values(RiskBand).find(
    (value) => BigInt(COLLATERAL_CONFIG_V1[value].collateralRatioBps) === ratio,
  );
  if (!found) throw new Error('UNKNOWN_CHAIN_COLLATERAL_RATIO');
  return found;
}

function status(value: string): Opportunity['status'] {
  if (Object.values(OpportunityStatus).includes(value as Opportunity['status']))
    return value as Opportunity['status'];
  throw new Error('UNKNOWN_CHAIN_OPPORTUNITY_STATUS');
}

function projected(o: ChainOpportunity, meta?: Metadata): Opportunity {
  return {
    id: o.opportunityId,
    business: o.business,
    title: meta?.title ?? `Stellar opportunity #${o.opportunityId}`,
    description: meta?.description ?? '',
    amount: usdcStroopsToDecimal(o.principalStroops),
    funded: usdcStroopsToDecimal(o.fundedStroops),
    termDays: o.termDays,
    aprBps: o.aprBps,
    riskBand: band(o.principalStroops, o.collateralStroops),
    status: status(o.status),
    createdAt: meta ? Math.floor(meta.createdAt.getTime() / 1000) : 0,
    dueAt: o.dueAt > 0n ? Number(o.dueAt) : undefined,
  };
}

async function metadata(rows: ChainOpportunity[]): Promise<Metadata[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((o) => o.opportunityId);
  // Metadata never supplies financial values or trust state.
  const businesses = await prisma.business.findMany({
    where: { stellarAddress: { in: rows.map((o) => o.business) } },
    select: { id: true, stellarAddress: true },
  });
  const known = new Map(businesses.map((b) => [b.id, b.stellarAddress]));
  const result = await prisma.opportunity.findMany({ where: { onchainId: { in: ids } } });
  return result.filter(
    (item) =>
      known.get(item.businessId) === rows.find((o) => o.opportunityId === item.onchainId)?.business,
  );
}

async function indexedRows(
  where: { business?: string; status?: { in: string[] } } = {},
  page = 0,
): Promise<ChainOpportunity[] | null> {
  const config = scope();
  if (!config) return null;
  const checkpoint = await prisma.chainCheckpoint.findUnique({
    where: { network_contractId: config },
  });
  if (!checkpoint || Date.now() - checkpoint.updatedAt.getTime() > 5 * 60_000) return null;
  const rows = await prisma.chainOpportunity.findMany({
    where: { ...config, ...where },
    orderBy: [{ lastLedger: 'desc' }, { id: 'desc' }],
    skip: page * 20,
    take: 20,
  });
  const alerts = await prisma.chainMismatchAlert.count({
    where: { ...config, status: 'Open', subject: { in: rows.map((row) => row.opportunityId) } },
  });
  if (alerts > 0) throw new Error('FINANCIAL_PROJECTION_MISMATCH_OPEN');
  const client = new EscrowClient(config.contractId);
  for (const row of rows) {
    const chain = await client.getOpportunity(row.opportunityId);
    if (
      !chain ||
      chain.business !== row.business ||
      chain.principal !== row.principalStroops ||
      chain.collateralAmount !== row.collateralStroops ||
      chain.funded !== row.fundedStroops ||
      chain.repaid !== row.repaidStroops ||
      chain.status !== row.status ||
      chain.aprBps !== row.aprBps ||
      chain.termDays !== row.termDays ||
      BigInt(chain.dueAt) !== row.dueAt
    )
      throw new Error('FINANCIAL_PROJECTION_STALE');
  }
  return rows;
}

/** The marketplace includes only opportunities discovered from confirmed escrow events. */
export async function getMarketOpportunities(page = 0): Promise<{
  source: DataSource;
  opportunities: Opportunity[];
  hasMore: boolean;
}> {
  try {
    if (!Number.isSafeInteger(page) || page < 0 || page > 10_000) throw new Error('INVALID_PAGE');
    const config = scope();
    if (!config) return { source: 'unavailable', opportunities: [], hasMore: false };
    const filter = { status: { in: ['Open', 'Funded', 'Active'] } };
    const rows = await indexedRows(filter, page);
    if (!rows) return { source: 'unavailable', opportunities: [], hasMore: false };
    const total = await prisma.chainOpportunity.count({ where: { ...config, ...filter } });
    const meta = await metadata(rows);
    return {
      source: 'indexed',
      hasMore: (page + 1) * 20 < total,
      opportunities: rows.map((o) =>
        projected(
          o,
          meta.find((m) => m.onchainId === o.opportunityId),
        ),
      ),
    };
  } catch {
    return { source: 'unavailable', opportunities: [], hasMore: false };
  }
}

export async function getOpportunityDetail(id: string): Promise<{
  source: DataSource;
  opportunity: Opportunity | null;
}> {
  const config = scope();
  if (!config || !/^\d+$/.test(id)) return { source: 'unavailable', opportunity: null };
  try {
    const row = await prisma.chainOpportunity.findUnique({
      where: {
        network_contractId_opportunityId: { ...config, opportunityId: id },
      },
    });
    if (!row) return { source: 'unavailable', opportunity: null };
    const meta = await metadata([row]);
    const direct = await new EscrowClient(config.contractId).getOpportunity(id);
    if (!direct) return { source: 'unavailable', opportunity: null };
    if (direct.business !== row.business) throw new Error('CHAIN_BUSINESS_MISMATCH');
    return {
      source: 'chain',
      opportunity: {
        id,
        business: direct.business,
        title: meta[0]?.title ?? `Stellar opportunity #${id}`,
        description: meta[0]?.description ?? '',
        amount: usdcStroopsToDecimal(direct.principal),
        funded: usdcStroopsToDecimal(direct.funded),
        termDays: direct.termDays,
        aprBps: direct.aprBps,
        riskBand: band(direct.principal, direct.collateralAmount),
        status: direct.status,
        createdAt: meta[0] ? Math.floor(meta[0].createdAt.getTime() / 1000) : 0,
        dueAt: direct.dueAt > 0 ? direct.dueAt : undefined,
      },
    };
  } catch {
    return { source: 'unavailable', opportunity: null };
  }
}

export async function getInvestorPositions(address: string): Promise<{
  source: DataSource;
  positions: PositionView[];
}> {
  const config = scope();
  if (!config) return { source: 'unavailable', positions: [] };
  try {
    const positions = await prisma.chainPosition.findMany({
      where: { ...config, investor: address },
      orderBy: { lastLedger: 'desc' },
      take: 101,
    });
    if (positions.length > 100) throw new Error('POSITION_PAGE_REQUIRED');
    const rows = await prisma.chainOpportunity.findMany({
      where: {
        ...config,
        opportunityId: { in: positions.map((position) => position.opportunityId) },
      },
    });
    const checkpoint = await prisma.chainCheckpoint.findUnique({
      where: { network_contractId: config },
    });
    if (!checkpoint || Date.now() - checkpoint.updatedAt.getTime() > 5 * 60_000)
      throw new Error('INDEXER_STALE');
    const alerts = await prisma.chainMismatchAlert.count({
      where: { ...config, status: 'Open', subject: { in: rows.map((row) => row.opportunityId) } },
    });
    if (alerts > 0) throw new Error('FINANCIAL_PROJECTION_MISMATCH_OPEN');
    const meta = await metadata(rows);
    const client = new EscrowClient(config.contractId);
    const views: PositionView[] = [];
    for (const position of positions) {
      const o = rows.find((item) => item.opportunityId === position.opportunityId);
      if (!o) throw new Error('POSITION_OPPORTUNITY_MISSING');
      const chain = await client.getPosition(position.opportunityId, address);
      if (chain.amount !== position.contributedStroops) throw new Error('POSITION_MISMATCH');
      const direct = await client.getOpportunity(position.opportunityId);
      if (
        !direct ||
        direct.business !== o.business ||
        direct.principal !== o.principalStroops ||
        direct.funded !== o.fundedStroops ||
        direct.repaid !== o.repaidStroops ||
        direct.status !== o.status
      )
        throw new Error('FINANCIAL_PROJECTION_STALE');
      const view = projected(
        o,
        meta.find((m) => m.onchainId === o.opportunityId),
      );
      views.push({
        opportunityId: view.id,
        title: view.title,
        business: view.business,
        investorAmount: usdcStroopsToDecimal(chain.amount),
        principal: view.amount,
        funded: view.funded,
        aprBps: view.aprBps,
        termDays: view.termDays,
        riskBand: view.riskBand,
        status: view.status,
        createdAt: view.createdAt,
      });
    }
    return { source: 'indexed', positions: views };
  } catch {
    return { source: 'unavailable', positions: [] };
  }
}

export async function getBusinessOpportunities(address: string): Promise<{
  source: DataSource;
  opportunities: Opportunity[];
}> {
  try {
    const config = scope();
    if (!config) return { source: 'unavailable', opportunities: [] };
    const count = await prisma.chainOpportunity.count({ where: { ...config, business: address } });
    if (count > 20) return { source: 'unavailable', opportunities: [] }; // No truncated business totals.
    const rows = await indexedRows({ business: address });
    if (!rows) return { source: 'unavailable', opportunities: [] };
    const meta = await metadata(rows);
    return {
      source: 'indexed',
      opportunities: rows.map((o) =>
        projected(
          o,
          meta.find((m) => m.onchainId === o.opportunityId),
        ),
      ),
    };
  } catch {
    return { source: 'unavailable', opportunities: [] };
  }
}

export async function getRepaidSoFar(opportunityId: string): Promise<number> {
  const config = scope();
  if (!config) throw new Error('CHAIN_NOT_CONFIGURED');
  const direct: EscrowOpportunity | null = await new EscrowClient(config.contractId).getOpportunity(
    opportunityId,
  );
  if (!direct) throw new Error('CHAIN_OPPORTUNITY_MISSING');
  return Number(usdcStroopsToDecimal(direct.repaid));
}

export async function getTransactionHistory(
  opportunityId: string,
): Promise<ChainTransactionView[] | null> {
  const config = scope();
  if (!config || !/^\d+$/.test(opportunityId)) return null;
  try {
    const checkpoint = await prisma.chainCheckpoint.findUnique({
      where: { network_contractId: config },
    });
    if (!checkpoint || Date.now() - checkpoint.updatedAt.getTime() > 5 * 60_000) return null;
    const rows = await prisma.chainCashFlow.findMany({
      where: { ...config, opportunityId },
      orderBy: [{ ledger: 'desc' }, { id: 'desc' }],
      take: 50,
    });
    return rows.map((row) => ({
      id: row.id,
      kind: row.kind,
      amount:
        row.kind === 'created' || row.kind === 'cancelled'
          ? null
          : usdcStroopsToDecimal(row.amountStroops),
      actor: row.actor,
      ledger: row.ledger.toString(),
      txHash: row.txHash,
    }));
  } catch {
    return null;
  }
}

export async function getReputationStatus(opportunityId: string): Promise<string> {
  const config = scope();
  if (!config || !/^\d+$/.test(opportunityId)) return 'Unknown';
  try {
    const row = await prisma.reputationReconciliation.findUnique({
      where: {
        network_escrowContract_loanId: {
          network: config.network,
          escrowContract: config.contractId,
          loanId: opportunityId,
        },
      },
    });
    return row?.status ?? 'Unknown';
  } catch {
    return 'Unknown';
  }
}

export async function getOnChainTokenBalance(address: string): Promise<number | null> {
  try {
    return Number(usdcStroopsToDecimal(await new TokenClient().balance(address)));
  } catch {
    return null;
  }
}

/** Trust data remains chain-first; the legacy projection is labelled as stored data. */
export async function getBorrowerPassport(address: string): Promise<PassportRead> {
  try {
    const passport = await new PassportClient().get(address);
    if (passport) return { source: 'chain', passport };
  } catch {
    // A failed contract read cannot turn a real business into a demo Passport.
  }
  try {
    const projection = await prisma.passportProjection.findFirst({
      where: { business: { stellarAddress: address } },
    });
    if (projection)
      return {
        source: 'database',
        passport: {
          business: address,
          kybStatus: projection.kybStatus,
          score: projection.score,
          riskBand: projection.riskBand,
          loansTotal: projection.loansTotal,
          loansRepaid: projection.loansRepaid,
          onTimeStreak: projection.onTimeStreak,
          issuedAt: Math.floor(projection.issuedAt.getTime() / 1000),
          updatedAt: Math.floor(projection.updatedAt.getTime() / 1000),
          dataHash: projection.dataHash,
        },
      };
  } catch {
    // No trusted fallback.
  }
  if (address === DEMO_PASSPORT.business) return { source: 'demo', passport: DEMO_PASSPORT };
  return { source: 'unavailable', passport: null };
}
