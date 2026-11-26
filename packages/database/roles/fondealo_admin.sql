-- ADR-0017: permisos del rol con el que el Admin de producción se conecta a
-- la base única de producción. Privilegio mínimo: solo lo que el Admin usa hoy.
--
-- Cómo se usa: docs/ops/single-production-database-runbook.md.
-- Este archivo NO crea el rol ni contiene contraseñas. El rol se crea aparte,
-- con SQL (no desde la consola ni la API de Neon: esas vías lo hacen miembro
-- de neon_superuser, que puede leer y escribir todo):
--
--   CREATE ROLE fondealo_admin LOGIN PASSWORD '<aleatoria>'
--     NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
--
-- Es idempotente: se puede volver a ejecutar tras cada migración. Las tablas
-- nuevas no heredan permisos; hay que agregarlas aquí de forma explícita.

BEGIN;

-- Punto de partida limpio: nada heredado de una ejecución anterior.
REVOKE ALL ON ALL TABLES IN SCHEMA public FROM fondealo_admin;
REVOKE ALL ON ALL SEQUENCES IN SCHEMA public FROM fondealo_admin;
REVOKE ALL ON SCHEMA public FROM fondealo_admin;

GRANT CONNECT ON DATABASE neondb TO fondealo_admin;
GRANT USAGE ON SCHEMA public TO fondealo_admin;

-- 1. Identidad y sesiones del personal (Better Auth y gestión de personal).
GRANT SELECT, INSERT, UPDATE, DELETE ON
  "AdminAuthUser",
  "AdminAuthSession",
  "AdminAuthAccount",
  "AdminAuthVerification",
  "AdminAuthTwoFactor",
  "AdminAuthRateLimit",
  "AdminInvitation"
TO fondealo_admin;

-- Personas y cuentas: se crean y se actualizan, nunca se borran.
GRANT SELECT, INSERT, UPDATE ON "AdminPerson", "StaffMember" TO fondealo_admin;

-- La ceremonia de Owner escribe una sola fila, una sola vez.
GRANT SELECT, INSERT ON "AdminBootstrap" TO fondealo_admin;

-- 2. Auditoría: solo agregar y leer. Los triggers ya rechazan UPDATE y DELETE;
--    aquí además no se conceden.
GRANT SELECT, INSERT ON "AdminAuthAudit", "StaffAuditEvent" TO fondealo_admin;

-- 3. Expedientes KYB: solo lectura. La web es la única que los escribe.
GRANT SELECT ON
  "Business",
  "KybSubmission",
  "EvidenceReference",
  "EvidenceAcquisition",
  "ProviderCheck",
  "KybDecision",
  "VerificationAuditEvent",
  "UnderwritingDecision",
  "PassportIssuance",
  "PassportIssuanceEvent"
TO fondealo_admin;

-- 4. Lista de espera: solo lectura (la misma vista que da fondealo_waitlist_reader).
GRANT SELECT ON "WaitlistEntry", "WaitlistEmail" TO fondealo_admin;

-- Sin acceso, a propósito:
--   UserWallet, LedgerEntry, Opportunity, Funding, Repayment, ScoreEvent,
--   BusinessFinancingProfile, BusinessProfileEvent, PassportProjection,
--   _prisma_migrations y todas las tablas Chain* y ReputationReconciliation.
--
-- Pendiente, cada uno con su propia aprobación (ver ADR-0017):
--   a) Decisiones KYB (cuando capabilities().persistsDecisions pase a true en
--      producción). El escritor guarda la decisión y, en la misma transacción,
--      proyecta su estado en la solicitud que lee la web; la auditoría va a
--      StaffAuditEvent, que ya tiene INSERT:
--        GRANT INSERT ON "KybDecision" TO fondealo_admin;
--        GRANT UPDATE ("status", "reviewedAt", "provider") ON "KybSubmission" TO fondealo_admin;
--   b) Emisión de Passport (cuando queuesPassportIssuance pase a true):
--        GRANT INSERT, UPDATE ON "PassportIssuance" TO fondealo_admin;
--        GRANT INSERT ON "PassportIssuanceEvent" TO fondealo_admin;
--   c) Indexador Stellar (cuando su cron se active en producción): permisos de
--      escritura sobre las tablas Chain*, ReputationReconciliation y
--      PassportProjection, idealmente con un rol propio y no con este.

COMMIT;
