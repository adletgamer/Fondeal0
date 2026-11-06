# Admin Foundation · Prompt 06 · gate de datos reales

Fecha: 2026-11-05. Resultado: **BLOCKED antes de la conexión a datos empresariales**.

## Evidencia comprobada

- `apps/admin/.env` apunta a la rama Neon de QA `admin-auth-qa` del proyecto `fondealo-development`; está ignorado por Git. El host directo fijado es `ep-weathered-fog-b8397pqg.c-14.us-east-1.aws.neon.tech`. Esta rama se usó para pruebas sintéticas, no como fuente de expedientes empresariales.
- La consola Neon muestra en la rama raíz `main` (`br-still-meadow-b8l8ksh6`) una tarjeta «Latest production deployment» del proyecto Vercel `fondealo`. El 6 de noviembre se observó la **misma tarjeta** en otro proyecto Neon antiguo (`neon-purple-diamond`); por tanto, esa tarjeta no demuestra por sí sola que la rama raíz de `fondealo-development` sea la base usada por Production. La configuración Vercel de Neon marca `main` como «Production branch» para este recurso, pero falta compararla con las URL PostgreSQL efectivas de Vercel.
- El inventario de Vercel confirma que el proyecto web `fondealo` tiene variables `DATABASE_URL` y `DATABASE_URL_UNPOOLED` separadas por ámbito Development, Preview y Production. Sus valores y hosts aún no se compararon. La revisión automática rechazó descargar *todas* las variables de esos ámbitos porque incluiría otros secretos; no se descargaron archivos con valores. La comparación limitada a las tres URL requiere autorización específica.
- La consola muestra que `admin-auth-qa` (`br-holy-sea-b8vfsbra`) es hija de esa rama raíz, sin despliegue Vercel asociado. Su pantalla Backup & Restore muestra una ventana histórica de seis horas desde `main` y ningún snapshot propio. Esto no demuestra un respaldo recuperable independiente de una base Development con casos reales. No se ejecutó ninguna restauración.
- `qa-audit.ts` consultó esa rama el 5 de noviembre: **0 Business y 0 KybSubmission**; las sesiones y eventos corresponden a QA de autenticación.
- `prisma migrate status` contra esa rama informó **13 migraciones aplicadas** y esquema actualizado. La consulta no aplicó migraciones ni modificó datos.
- `apps/admin/src/lib/data.ts` continúa sirviendo únicamente `fixtureCases()` cuando está habilitada la vista de ejemplos. `CAPABILITIES.persistsDecisions` sigue en `false`.
- No se identificó aún qué host corresponde al ámbito Development de Vercel, si contiene empresas reales y si está separado de Production con respaldo recuperable. Tampoco hay casos reales en la rama QA para comparar la salida de Admin con PostgreSQL.

## Decisión

El Prompt 06 exige detenerse si no se demuestra que la base de origen es Development y que tiene respaldo recuperable. Por ello **no se sustituyeron** `fixtureCases()`, `listCases()` ni `getCase()` por consultas empresariales; tampoco se habilitaron decisiones KYB. No se conectó Preview ni Production, se ejecutaron migraciones o se modificaron registros empresariales.

Para reanudar: identificar proyecto, rama, host y base Development de origen sin revelar credenciales; comprobar aislamiento y una restauración o respaldo recuperable; verificar migraciones y una muestra de conteos sin PII; definir acceso de solo lectura; después implementar y probar listado, expediente, filtros, paginación y auditoría de lecturas sensibles con datos de esa base. La autorización de Prompt 06 no elimina este gate explícito.
