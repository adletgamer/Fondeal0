# Admin Foundation · Prompt 06 · gate de datos reales

Fecha: 2026-11-05. Resultado: **BLOCKED antes de la conexión a datos empresariales**.

## Evidencia comprobada

- `apps/admin/.env` apunta a la rama Neon de QA `admin-auth-qa` del proyecto `fondealo-development`; está ignorado por Git. El host directo fijado es `ep-weathered-fog-b8397pqg.c-14.us-east-1.aws.neon.tech`. Esta rama se usó para pruebas sintéticas, no como fuente de expedientes empresariales.
- `qa-audit.ts` consultó esa rama el 5 de noviembre: **0 Business y 0 KybSubmission**; las sesiones y eventos corresponden a QA de autenticación.
- `prisma migrate status` contra esa rama informó **13 migraciones aplicadas** y esquema actualizado. La consulta no aplicó migraciones ni modificó datos.
- `apps/admin/src/lib/data.ts` continúa sirviendo únicamente `fixtureCases()` cuando está habilitada la vista de ejemplos. `CAPABILITIES.persistsDecisions` sigue en `false`.
- No hay en este worktree una identificación demostrada de la base Development que contenga empresas reales, su separación respecto de Preview/Production ni una prueba de respaldo recuperable. Tampoco hay casos reales en la rama QA para comparar la salida de Admin con PostgreSQL.

## Decisión

El Prompt 06 exige detenerse si no se demuestra que la base de origen es Development y que tiene respaldo recuperable. Por ello **no se sustituyeron** `fixtureCases()`, `listCases()` ni `getCase()` por consultas empresariales; tampoco se habilitaron decisiones KYB. No se conectó Preview ni Production, se ejecutaron migraciones o se modificaron registros empresariales.

Para reanudar: identificar proyecto, rama, host y base Development de origen sin revelar credenciales; comprobar aislamiento y una restauración o respaldo recuperable; verificar migraciones y una muestra de conteos sin PII; definir acceso de solo lectura; después implementar y probar listado, expediente, filtros, paginación y auditoría de lecturas sensibles con datos de esa base. La autorización de Prompt 06 no elimina este gate explícito.
