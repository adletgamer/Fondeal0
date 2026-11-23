// Applies every migration, in order, to an embedded Postgres (PGlite) and
// checks the invariants the back-office relies on (docs/adr/0011). Runs with
// `node --test`; needs no database server and no credentials.
import { PGlite } from '@electric-sql/pglite';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { before, describe, it } from 'node:test';

const dir = join(import.meta.dirname, '../prisma/migrations');
let db;

const rejects = (sql, pattern) => assert.rejects(() => db.exec(sql), pattern);

const decision = (o) => {
  const v = {
    kind: 'Approve',
    from: 'InReview',
    to: 'Approved',
    actor: 'approver',
    prepared: 'reviewer',
    mode: 'enforced',
    commit: '0xc',
    salt: 's',
    exp: '2027-10-22',
    ...o,
  };
  const q = (x) => (x === null ? 'NULL' : `'${x}'`);
  return `INSERT INTO "KybDecision"(id,"businessId","kybSubmissionId",kind,"fromStatus","toStatus","actorStaffId","preparedByStaffId","separationMode","policyVersion","reasonCodes",checklist,"evidenceSnapshotHash","credentialCommitment","commitmentSalt","idempotencyKey","expiresAt")
    VALUES (${q(v.id)},'b1','s1',${q(v.kind)},${q(v.from)},${q(v.to)},${q(v.actor)},${q(v.prepared)},${q(v.mode)},'kyb-v1-draft','[]','[]','0xabc',${q(v.commit)},${q(v.salt)},${q(v.id + '-key')},${q(v.exp)});`;
};

before(async () => {
  db = new PGlite();
  for (const m of readdirSync(dir)
    .filter((d) => !d.endsWith('.toml'))
    .sort()) {
    await db.exec(readFileSync(join(dir, m, 'migration.sql'), 'utf8'));
  }
  await db.exec(`
    INSERT INTO "Business"(id,"stellarAddress","legalName",country,"updatedAt") VALUES ('b1','GADDR','Kallpa Labs SAC','Peru',now());
    INSERT INTO "KybSubmission"(id,"businessId",fields) VALUES ('s1','b1','{}');
    INSERT INTO "AdminPerson"(id,"updatedAt") VALUES ('person-a',now()),('person-r',now());
    INSERT INTO "StaffMember"(id,"privyUserId","personId",email,roles,"updatedAt") VALUES
      ('approver','did:privy:a','person-a','a@example.com','{Approver,Admin}',now()),
      ('reviewer','did:privy:r','person-r','r@example.com','{Reviewer}',now());`);
});

describe('staff', () => {
  it('everyone holds at least one role', () =>
    rejects(
      `INSERT INTO "StaffMember"(id,"privyUserId",email,roles,"updatedAt") VALUES ('z','did:privy:z','z@example.com','{}',now());`,
      /roles_not_empty/,
    ));

  it('one row per Privy user', () =>
    rejects(
      `INSERT INTO "StaffMember"(id,"privyUserId",email,roles,"updatedAt") VALUES ('y','did:privy:a','y@example.com','{Reviewer}',now());`,
      /privyUserId_key/,
    ));

  it('staff with decisions can be suspended but never deleted', async () => {
    await db.exec(
      decision({
        id: 'claim',
        kind: 'Claim',
        from: 'Received',
        to: 'InReview',
        actor: 'reviewer',
        prepared: null,
        commit: null,
        salt: null,
        exp: null,
      }),
    );
    await rejects(`DELETE FROM "StaffMember" WHERE id='reviewer';`, /foreign key/);
    await db.exec(`UPDATE "StaffMember" SET status='Suspended' WHERE id='reviewer';`);
    await db.exec(`UPDATE "StaffMember" SET status='Active' WHERE id='reviewer';`);
  });
});

describe('KYB decisions', () => {
  it('an approval by a second person, with commitment, salt and expiry, is stored', () =>
    db.exec(decision({ id: 'ok' })));

  it('an approval always carries commitment, salt and expiry', async () => {
    await rejects(decision({ id: 'n1', commit: null, salt: null, exp: null }), /approval_fields/);
    await rejects(decision({ id: 'n2', salt: null }), /approval_fields/);
    await rejects(decision({ id: 'n3', exp: null }), /approval_fields/);
  });

  it('only an approval carries them', () =>
    rejects(decision({ id: 'n4', kind: 'Reject', to: 'Rejected' }), /approval_fields/));

  it('under enforced separation, whoever prepared the case cannot approve or reject it', async () => {
    await rejects(decision({ id: 'n5', prepared: 'approver' }), /maker_checker/);
    await rejects(
      decision({
        id: 'n6',
        kind: 'Reject',
        to: 'Rejected',
        prepared: 'approver',
        commit: null,
        salt: null,
        exp: null,
      }),
      /maker_checker/,
    );
  });

  it('rejects two Owner accounts belonging to the same person', async () => {
    await db.exec(`INSERT INTO "StaffMember"(id,"personId",email,roles,"updatedAt") VALUES
      ('owner-second','person-a','owner-second@example.com','{Owner}',now());`);
    await rejects(decision({ id: 'same-human', prepared: 'owner-second' }), /admin_person_maker_checker/);
    await rejects(decision({ id: 'no-preparer', prepared: null }), /admin_person_maker_checker/);
    await db.exec(decision({ id: 'two-humans', prepared: 'reviewer' }));
    await rejects(
      `UPDATE "StaffMember" SET "personId"='person-r' WHERE id='owner-second';`,
      /admin_person_immutable/,
    );
  });

  it('a single operator may in solo mode', () =>
    db.exec(decision({ id: 'solo', prepared: 'approver', mode: 'solo' })));

  it('rejects an unknown separation mode', () =>
    rejects(decision({ id: 'n7', mode: 'off' }), /separation_mode/));

  it('rejects a replayed idempotency key', async () => {
    await rejects(decision({ id: 'ok' }), /pkey|idempotencyKey/);
  });

  it('is append-only', async () => {
    await rejects(`UPDATE "KybDecision" SET "toStatus"='Rejected' WHERE id='ok';`, /append-only/);
    await rejects(`DELETE FROM "KybDecision" WHERE id='ok';`, /append-only/);
  });
});

describe('staff audit events', () => {
  it('are append-only', async () => {
    await db.exec(
      `INSERT INTO "StaffAuditEvent"(id,"actorStaffId",action,"targetStaffId",metadata) VALUES ('e1','approver','staff.suspend','reviewer','{}');`,
    );
    await rejects(`UPDATE "StaffAuditEvent" SET action='x' WHERE id='e1';`, /append-only/);
    await rejects(`DELETE FROM "StaffAuditEvent" WHERE id='e1';`, /append-only/);
  });
  it('keeps Admin authentication audit append-only', async () => {
    await db.exec(`INSERT INTO "AdminAuthAudit"(id,action) VALUES ('auth-e1','owner.bootstrap');`);
    await rejects(`UPDATE "AdminAuthAudit" SET action='changed' WHERE id='auth-e1';`, /append-only/);
    await rejects(`DELETE FROM "AdminAuthAudit" WHERE id='auth-e1';`, /append-only/);
  });
});

describe('business financing profiles', () => {
  it('stores one economic profile without inventing a KYB application or approval', async () => {
    await db.exec(`INSERT INTO "Business"(id,"stellarAddress","legalName",country,"updatedAt") VALUES ('profile-business','GPROFILE','Synthetic profile company','Peru',now());
      INSERT INTO "BusinessFinancingProfile"("businessId","primaryCashFlowType","profileVersion","completedAt","updatedAt") VALUES ('profile-business','PRE_REVENUE','business-financing-v1',now(),now());`);
    const result = await db.query(
      `SELECT count(*)::int AS n FROM "KybSubmission" WHERE "businessId"='profile-business'`,
    );
    assert.equal(result.rows[0].n, 0);
    await rejects(
      `INSERT INTO "BusinessFinancingProfile"("businessId","primaryCashFlowType","profileVersion","updatedAt") VALUES ('profile-business','PRE_REVENUE','business-financing-v1',now());`,
      /pkey|duplicate/,
    );
  });
  it('rejects debt terms for a pre-revenue business and requires complete operating terms', async () => {
    await rejects(
      `UPDATE "BusinessFinancingProfile" SET "financingUseCase"='WORKING_CAPITAL' WHERE "businessId"='profile-business';`,
      /cash_flow_terms/,
    );
    await rejects(
      `UPDATE "BusinessFinancingProfile" SET "primaryCashFlowType"='B2B_RECEIVABLES' WHERE "businessId"='profile-business';`,
      /cash_flow_terms/,
    );
    await rejects(
      `UPDATE "BusinessFinancingProfile" SET "primaryCashFlowType"='OPERATING_REVENUE',"financingUseCase"='INVOICE_ADVANCE',"requestedAmountBand"='UP_TO_10K',"preferredTermBand"='UP_TO_30_DAYS' WHERE "businessId"='profile-business';`,
      /contextual_use/,
    );
  });
  it('retains append-only profile audit and one deletion request per company', async () => {
    await db.exec(
      `INSERT INTO "BusinessProfileEvent"(id,"businessId","actorPrivyUserId",action) VALUES ('profile-delete','profile-business','synthetic-owner','DeletionRequested');`,
    );
    await rejects(
      `UPDATE "BusinessProfileEvent" SET action='Viewed' WHERE id='profile-delete';`,
      /append-only/,
    );
    await rejects(`DELETE FROM "BusinessProfileEvent" WHERE id='profile-delete';`, /append-only/);
    await rejects(
      `INSERT INTO "BusinessProfileEvent"(id,"businessId","actorPrivyUserId",action) VALUES ('profile-delete-again','profile-business','synthetic-owner','DeletionRequested');`,
      /one_deletion_request/,
    );
  });
});

describe('Passport issuance outbox', () => {
  it('enforces APR bounds, single issuance per business, atomic transaction identity and append-only events', async () => {
    await db.exec(decision({ id: 'issuance-approve' }));
    await db.exec(`INSERT INTO "UnderwritingDecision"(id,"businessId","kybSubmissionId",status,"policyVersion","reasonCodes","evidenceRefs","maxAprBps")
      VALUES ('risk-issuance','b1','s1','Approved','risk-v1','[]','["registry"]',1800);`);
    await rejects(
      `UPDATE "UnderwritingDecision" SET "maxAprBps"=6001 WHERE id='risk-issuance';`,
      /max_apr_bps/,
    );
    await db.exec(`INSERT INTO "PassportIssuance"(id,"businessId","kybDecisionId","underwritingDecisionId","updatedAt")
      VALUES ('issuance-1','b1','issuance-approve','risk-issuance',now());`);
    await rejects(
      `INSERT INTO "PassportIssuance"(id,"businessId","kybDecisionId","underwritingDecisionId","updatedAt")
      VALUES ('issuance-duplicate','b1','issuance-approve','risk-issuance',now());`,
      /businessId_key/,
    );
    await rejects(
      `UPDATE "PassportIssuance" SET "transactionHash"='hash' WHERE id='issuance-1';`,
      /transaction_pair/,
    );
    await db.exec(`INSERT INTO "PassportIssuanceEvent"(id,"issuanceId","toStatus","reasonCode",actor)
      VALUES ('issuance-event','issuance-1','Pending','QUEUED','outbox');`);
    await rejects(
      `UPDATE "PassportIssuanceEvent" SET "reasonCode"='CHANGED' WHERE id='issuance-event';`,
      /append-only/,
    );
    await rejects(`DELETE FROM "PassportIssuanceEvent" WHERE id='issuance-event';`, /append-only/);
  });
});

describe('chain event archive and reconciliation', () => {
  it('adds audit rotation and explicit current-observation and credential-expiry columns', async () => {
    await db.exec(`INSERT INTO "ChainCheckpoint"(id,network,"contractId","nextLedger","updatedAt") VALUES ('checkpoint-1','testnet','contract-1',1,now());`);
    const checkpoint = await db.query(`SELECT "auditOffset" FROM "ChainCheckpoint" WHERE "contractId"='contract-1'`);
    assert.equal(checkpoint.rows[0].auditOffset, 0);
    const columns = await db.query(`SELECT table_name,column_name FROM information_schema.columns WHERE (table_name='ChainPassport' AND column_name='observedAt') OR (table_name='ChainCredential' AND column_name IN ('expiresAt','observedAt'))`);
    assert.equal(columns.rows.length, 3);
  });
  it('uniquely identifies events and forbids rewriting their chain facts', async () => {
    await db.exec(`INSERT INTO "ChainEvent"(id,network,"contractId","txHash","eventPosition",ledger,topic,payload)
      VALUES ('event-1','testnet','contract-1','tx-1','position-1',10,'funded','{}');`);
    await rejects(`INSERT INTO "ChainEvent"(id,network,"contractId","txHash","eventPosition",ledger,topic,payload)
      VALUES ('event-2','testnet','contract-1','tx-1','position-1',10,'funded','{}');`,
      /network_contractId_txHash_eventPosition_key/);
    await rejects(`UPDATE "ChainEvent" SET payload='{"amount":"999"}' WHERE id='event-1';`,
      /immutable/);
    await db.exec(`UPDATE "ChainEvent" SET status='Processed' WHERE id='event-1';`);
    await rejects(`UPDATE "ChainEvent" SET status='Confirmed' WHERE id='event-1';`,
      /status_valid/);
  });

  it('requires a valid reputation state and a paired retry transaction envelope', async () => {
    await db.exec(`INSERT INTO "ReputationReconciliation"(id,network,"escrowContract","loanId",business,outcome,"settlementTx","updatedAt")
      VALUES ('job-1','testnet','contract-1','loan-1','GBUSINESS','Repaid','settlement-1',now());`);
    await rejects(`UPDATE "ReputationReconciliation" SET status='Confirmed' WHERE id='job-1';`,
      /state_valid/);
    await rejects(`UPDATE "ReputationReconciliation" SET "retryTx"='retry-1' WHERE id='job-1';`,
      /state_valid/);
    await db.exec(`UPDATE "ReputationReconciliation" SET status='Retrying',"retryTx"='retry-1',"signedXdr"='signed-envelope' WHERE id='job-1';`);
  });
});
