-- ADR-0017, paso aparte: permite que el Admin de producción guarde decisiones
-- KYB. Requiere la aprobación explícita del Owner y se aplica como dueño de la
-- base, DESPUÉS de fondealo_admin.sql (ese archivo empieza con REVOKE ALL y
-- borraría estos permisos). Procedimiento: docs/ops/admin-kyb-decisions-production.md.
--
-- Qué concede, y nada más:
--   - INSERT en "KybDecision": cada decisión es una fila nueva; los triggers
--     ya rechazan UPDATE y DELETE, y aquí tampoco se conceden.
--   - UPDATE de tres columnas de "KybSubmission" (status, reviewedAt,
--     provider): la proyección que lee la web, en la misma transacción que la
--     decisión. Ninguna otra columna de la solicitud (datos de la empresa,
--     hash, consentimiento) queda escribible.
-- La auditoría va a "StaffAuditEvent", que ya tiene INSERT.
--
-- Vuelta atrás:
--   REVOKE INSERT ON "KybDecision" FROM fondealo_admin;
--   REVOKE UPDATE ("status", "reviewedAt", "provider") ON "KybSubmission" FROM fondealo_admin;

BEGIN;

GRANT INSERT ON "KybDecision" TO fondealo_admin;
GRANT UPDATE ("status", "reviewedAt", "provider") ON "KybSubmission" TO fondealo_admin;

-- Comprobación: debe devolver una sola fila con todo en true.
SELECT has_table_privilege('fondealo_admin', '"KybDecision"', 'INSERT') AS decision_insert,
       has_table_privilege('fondealo_admin', '"KybDecision"', 'UPDATE') = false AS decision_no_update,
       has_table_privilege('fondealo_admin', '"KybDecision"', 'DELETE') = false AS decision_no_delete,
       has_column_privilege('fondealo_admin', '"KybSubmission"', 'status', 'UPDATE') AS status_update,
       has_column_privilege('fondealo_admin', '"KybSubmission"', 'reviewedAt', 'UPDATE') AS reviewed_update,
       has_column_privilege('fondealo_admin', '"KybSubmission"', 'provider', 'UPDATE') AS provider_update,
       has_column_privilege('fondealo_admin', '"KybSubmission"', 'fields', 'UPDATE') = false AS fields_locked,
       has_column_privilege('fondealo_admin', '"KybSubmission"', 'dataHash', 'UPDATE') = false AS hash_locked,
       has_table_privilege('fondealo_admin', '"StaffAuditEvent"', 'INSERT') AS audit_insert;

COMMIT;
