# Admin Foundation · Prompt 06 · gate de datos reales

Fecha de reinspección: 2026-11-06. Resultado: **BLOCKED antes de la conexión a expedientes empresariales reales**.

## Evidencia comprobada

- El recurso Neon `fondealo-development` (`bold-morning-57355547`) está conectado al proyecto Vercel `fondealo` exclusivamente en el ámbito **Development**, según la página de recursos de la integración. Su rama raíz `main` es `br-still-meadow-b8l8ksh6`; `admin-auth-qa` (`br-holy-sea-b8vfsbra`) es una rama hija aislada.
- El endpoint de cómputo de la rama raíz Development mostrado por Neon empieza por `ep-bold-pond-b83x9hvu`. La variable `DATABASE_URL` de Vercel **Production**, leída individualmente con autorización limitada y reducida al host, apunta a `ep-morning-mountain-au2yjtr8-pooler.c-10.us-east-1.aws.neon.tech`: no es ese endpoint Development. Las variables `DATABASE_URL` de Development y Preview están marcadas **Sensitive** y la API no devuelve valores legibles. Su pertenencia al recurso se infiere de la conexión nativa y del ámbito indicado en Vercel, pero no se comprobó su host efectivo. No se descargaron conjuntos de variables ni se guardaron cadenas de conexión.
- En Neon, Backup & Restore de la rama raíz Development mostró una ventana histórica de seis horas y ningún snapshot previo. Se creó un snapshot manual de `main`, identificado en la interfaz como `main at 2026-11-06 11:56:15 UTC (manual)`, con vencimiento **Never**. Neon confirmó «Snapshot was successfully created». No se ejecutó una restauración; la recuperabilidad práctica sigue sin probarse.
- Una consulta `SELECT` en `fondealo-development/main` devolvió **0** filas en `Business`, **0** en `KybSubmission` y **11** migraciones Prisma terminadas. El historial termina en `20261104000000_chain_indexer_reputation`. Faltan las migraciones versionadas `20261104010000_indexer_reliability` y `20261105000000_admin_auth_foundation` respecto al HEAD de esta rama. No se aplicaron migraciones.
- `apps/admin/.env` apunta a `admin-auth-qa` y está ignorado por Git. La inspección previa de esa rama registró **0 Business**, **0 KybSubmission** y **13 migraciones** aplicadas. Sus registros de autenticación corresponden al QA sintético, no a expedientes empresariales reales.
- `apps/admin/src/lib/data.ts` sigue entregando `fixtureCases()` solo en modo de ejemplos y una lista vacía fuera de ese modo. `CAPABILITIES.persistsDecisions` continúa en `false`. La aplicación no debe rotular esos ejemplos como solicitudes reales.

## Decisión y siguiente gate

El aislamiento de la conexión nativa Development y la existencia de un snapshot están mejor documentados, pero **ninguna rama Development inspeccionada contiene expedientes KYB reales**. La raíz además carece de dos migraciones necesarias para esta versión de Admin. Por ello no se sustituyeron `fixtureCases()`, `listCases()` ni `getCase()` por una lectura que aparentaría mostrar datos reales; no se habilitaron decisiones KYB ni se conectó Production.

Para completar el Prompt 06: identificar una fuente de expedientes autorizada para Development sin copiar datos de Production ni información personal sin un plan de privacidad; alinear y verificar las migraciones de esa rama con autorización específica; comprobar un respaldo/restauración en aislamiento; crear credenciales de solo lectura; implementar listado, expediente, filtros, paginación y auditoría de lecturas sensibles; contrastar la salida de Admin con consultas directas de esa misma base. Una base vacía puede validar el caso sin resultados, pero no cumple la comparación solicitada con expedientes existentes.

## Operaciones realizadas y límites

La consulta SQL fue de solo lectura. La única modificación remota fue la creación del snapshot manual en el recurso Development. No se ejecutaron migraciones, restauraciones, cambios de registros, aprobaciones KYB, emisión de Passports ni operaciones blockchain. No se mostraron ni almacenaron secretos de las URL PostgreSQL.
