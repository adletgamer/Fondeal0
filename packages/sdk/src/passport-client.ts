/**
 * Read-only client for the `business_passport` Soroban contract.
 *
 * Reads are done by simulating a contract invocation against Soroban RPC — no
 * signing, no fees. Issuer writes are prepared here but signed only by an
 * external authorized signing service.
 */
import {
  Account,
  Address,
  BASE_FEE,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  StrKey,
  TransactionBuilder,
  xdr,
} from '@stellar/stellar-sdk';
import { Buffer } from 'buffer';
import {
  bandForScore,
  CredentialStatus,
  KybStatus,
  type OnchainCredential,
  PassportStatus,
  type Passport,
  type RiskBand,
} from '@fondealo/types';
import { getNetworkConfig } from './config';
import { SIMULATION_SOURCE } from './simulation-source';

// A well-known, non-existent-but-valid account used only as the simulation
// source. Simulation never touches this account's state.

const STATUS_BY_INDEX: readonly PassportStatus[] = [
  PassportStatus.Active,
  PassportStatus.Frozen,
  PassportStatus.Revoked,
];

const KYB_BY_INDEX: readonly KybStatus[] = [
  KybStatus.None,
  KybStatus.Processing,
  KybStatus.Accepted,
  KybStatus.Rejected,
];
const BAND_BY_INDEX: readonly RiskBand[] = ['A', 'B', 'C', 'D', 'E'] as RiskBand[];

export class PassportSimulationRejectedError extends Error {
  constructor() {
    super('Passport issuance simulation was rejected');
  }
}

export class PassportClient {
  private readonly server: rpc.Server;
  private readonly contract: Contract;
  private readonly networkPassphrase: string;

  constructor(contractId?: string, transport?: { rpcUrl: string; networkPassphrase: string }) {
    const cfg = getNetworkConfig();
    const id = contractId ?? cfg.passportContractId;
    if (!id) {
      throw new Error(
        'PassportClient: no contract id. Set NEXT_PUBLIC_PASSPORT_CONTRACT_ID or pass one.',
      );
    }
    const rpcUrl = transport?.rpcUrl ?? cfg.sorobanRpcUrl;
    this.server = new rpc.Server(rpcUrl, {
      allowHttp: rpcUrl.startsWith('http://'),
    });
    this.contract = new Contract(id);
    this.networkPassphrase = transport?.networkPassphrase ?? cfg.networkPassphrase;
  }

  /** Read a business's Passport, or `null` if none exists. */
  async get(business: string): Promise<Passport | null> {
    const arg = new Address(business).toScVal();
    const raw = await this.simulateRead('get', [arg]);
    if (raw === null || raw === undefined) return null;
    return normalizePassport(business, raw as Record<string, unknown>);
  }

  /** Whether a Passport exists for `business`. */
  async exists(business: string): Promise<boolean> {
    const arg = new Address(business).toScVal();
    const raw = await this.simulateRead('exists', [arg]);
    return Boolean(raw);
  }

  /** A read used for post-confirmation reconciliation. */
  async getCredential(business: string, kind = 'KYB'): Promise<Record<string, unknown> | null> {
    const raw = await this.simulateRead('get_credential', [
      new Address(business).toScVal(),
      xdr.ScVal.scvSymbol(kind),
    ]);
    return raw == null ? null : (raw as Record<string, unknown>);
  }

  /** Read one credential, decoded, or `null` if the Passport has none of that kind. */
  async readCredential(business: string, kind = 'KYB'): Promise<OnchainCredential | null> {
    const raw = await this.getCredential(business, kind);
    return raw ? normalizeCredential(raw) : null;
  }

  async isCredentialValid(business: string, kind = 'KYB'): Promise<boolean> {
    return Boolean(
      await this.simulateRead('is_credential_valid', [
        new Address(business).toScVal(),
        xdr.ScVal.scvSymbol(kind),
      ]),
    );
  }

  async getIssuer(): Promise<string> {
    return String(await this.simulateRead('issuer', []));
  }

  /** One atomic transaction issues a Passport and its KYB credential. */
  async prepareIssue(args: {
    issuer: string;
    business: string;
    submissionHash: string;
    credentialHash: string;
    credentialExpiresAt: number;
    initialScore: number;
  }): Promise<string> {
    const account = await this.server.getAccount(args.issuer);
    const business = new Address(args.business).toScVal();
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        this.contract.call(
          'issue_with_credential',
          business,
          nativeToScVal(args.initialScore, { type: 'u32' }),
          hashScVal(args.submissionHash),
          hashScVal(args.credentialHash),
          nativeToScVal(BigInt(args.credentialExpiresAt), { type: 'u64' }),
        ),
      )
      .setTimeout(60)
      .build();
    const simulation = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(simulation)) throw new PassportSimulationRejectedError();
    return (await this.server.prepareTransaction(tx)).toXDR();
  }

  async prepareSetKyb(issuer: string, business: string, status: KybStatus): Promise<string> {
    const account = await this.server.getAccount(issuer);
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        this.contract.call(
          'set_kyb',
          new Address(business).toScVal(),
          nativeToScVal(KYB_BY_INDEX.indexOf(status), { type: 'u32' }),
        ),
      )
      .setTimeout(60)
      .build();
    return (await this.server.prepareTransaction(tx)).toXDR();
  }

  async prepareRevokeCredential(issuer: string, business: string, kind = 'KYB'): Promise<string> {
    const account = await this.server.getAccount(issuer);
    const tx = new TransactionBuilder(account, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(
        this.contract.call(
          'revoke_credential',
          new Address(business).toScVal(),
          xdr.ScVal.scvSymbol(kind),
        ),
      )
      .setTimeout(60)
      .build();
    return (await this.server.prepareTransaction(tx)).toXDR();
  }

  private async simulateRead(method: string, args: xdr.ScVal[]): Promise<unknown> {
    const source = new Account(SIMULATION_SOURCE, '0');
    const tx = new TransactionBuilder(source, {
      fee: BASE_FEE,
      networkPassphrase: this.networkPassphrase,
    })
      .addOperation(this.contract.call(method, ...args))
      .setTimeout(30)
      .build();

    const sim = await this.server.simulateTransaction(tx);
    if (rpc.Api.isSimulationError(sim)) {
      throw new Error(`Passport simulation failed for ${method}: ${sim.error}`);
    }
    const retval = sim.result?.retval;
    return retval ? scValToNative(retval) : null;
  }
}

/**
 * Map the raw decoded contract struct (snake_case fields, enum indices) into the
 * app-facing {@link Passport}. Kept defensive because ScVal decoding of enums can
 * surface either the variant name or its integer index depending on encoding.
 */
export function normalizePassport(business: string, raw: Record<string, unknown>): Passport {
  const score = Number(raw['score'] ?? 0);
  const band = raw['risk_band'];
  const riskBand =
    typeof band === 'number'
      ? BAND_BY_INDEX[band]
      : typeof band === 'string' && BAND_BY_INDEX.includes(band as RiskBand)
        ? (band as RiskBand)
        : Array.isArray(band) && band.length === 1 && BAND_BY_INDEX.includes(band[0] as RiskBand)
          ? (band[0] as RiskBand)
          : undefined;
  if (!riskBand || riskBand !== bandForScore(score)) throw new Error('Invalid on-chain risk band');
  return {
    business,
    kybStatus: decodeKyb(raw['kyb_status']),
    score,
    riskBand,
    loansTotal: Number(raw['loans_total'] ?? 0),
    loansRepaid: Number(raw['loans_repaid'] ?? 0),
    onTimeStreak: Number(raw['on_time_streak'] ?? 0),
    issuedAt: Number(raw['issued_at'] ?? 0),
    updatedAt: Number(raw['updated_at'] ?? 0),
    dataHash: hashHex(raw['data_hash']),
    passportId: raw['passport_id'] === undefined ? undefined : Number(raw['passport_id']),
    status: decodeStatus(raw['status']),
    metadataUri: raw['metadata_uri'] === undefined ? undefined : String(raw['metadata_uri']),
  };
}

/** Whether `value` is a Stellar account address (G…), the key a Passport is stored under. */
export function isAccountAddress(value: string): boolean {
  return StrKey.isValidEd25519PublicKey(value);
}

/** Map the decoded contract `Credential` struct into {@link OnchainCredential}. */
export function normalizeCredential(raw: Record<string, unknown>): OnchainCredential {
  const tag =
    Array.isArray(raw['status']) && raw['status'].length === 1 ? raw['status'][0] : raw['status'];
  const status =
    tag === 'Active' || tag === 0
      ? CredentialStatus.Active
      : tag === 'Revoked' || tag === 1
        ? CredentialStatus.Revoked
        : undefined;
  if (!status) throw new Error(`Unknown on-chain credential status: ${String(tag)}`);
  const issuedAt = Number(raw['issued_at']);
  const expiresAt = Number(raw['expires_at']);
  if (!Number.isFinite(issuedAt) || !Number.isFinite(expiresAt))
    throw new Error('Invalid on-chain credential timestamps');
  return {
    kind: String(raw['kind'] ?? ''),
    issuer: String(raw['issuer'] ?? ''),
    dataHash: hashHex(raw['data_hash']),
    issuedAt,
    expiresAt,
    status,
  };
}

function hashScVal(value: string): xdr.ScVal {
  if (!/^(0x)?[0-9a-fA-F]{64}$/.test(value)) throw new Error('Expected a 32-byte commitment');
  const hex = value.replace(/^0x/, '');
  return xdr.ScVal.scvBytes(Buffer.from(hex, 'hex'));
}

function hashHex(value: unknown): string {
  if (value instanceof Uint8Array)
    return `0x${Array.from(value, (byte) => byte.toString(16).padStart(2, '0')).join('')}`;
  if (typeof value === 'string') return value.startsWith('0x') ? value : `0x${value}`;
  return '';
}

function decodeStatus(value: unknown): PassportStatus {
  const tag = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (typeof tag === 'string' && Object.values(PassportStatus).includes(tag as PassportStatus))
    return tag as PassportStatus;
  if (typeof tag === 'number' && STATUS_BY_INDEX[tag]) {
    return STATUS_BY_INDEX[tag] as PassportStatus;
  }
  throw new Error(`Unknown on-chain Passport status: ${String(tag)}`);
}

function decodeKyb(value: unknown): KybStatus {
  const tag = Array.isArray(value) && value.length === 1 ? value[0] : value;
  if (typeof tag === 'string' && Object.values(KybStatus).includes(tag as KybStatus))
    return tag as KybStatus;
  if (typeof tag === 'number' && KYB_BY_INDEX[tag]) return KYB_BY_INDEX[tag] as KybStatus;
  throw new Error(`Unknown on-chain KYB status: ${String(tag)}`);
}
