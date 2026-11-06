# Admin Foundation · Prompt 06 · gate de datos reales

Fecha de reinspección: 2026-11-06. Resultado: **lector implementado y probado con la rama QA vacía; validación con expedientes pendiente**.

## Evidencia comprobada

- El recurso Neon `fondealo-development` (`bold-morning-57355547`) está conectado al proyecto Vercel `fondealo` exclusivamente en el ámbito **Development**, según la página de recursos de la integración. Su rama raíz `main` es `br-still-meadow-b8l8ksh6`; `admin-auth-qa` (`br-holy-sea-b8vfsbra`) es una rama hija aislada.
- El endpoint de cómputo de la rama raíz Development mostrado por Neon empieza por `ep-bold-pond-b83x9hvu`. La variable `DATABASE_URL` de Vercel **Production**, leída individualmente con autorización limitada y reducida al host, apunta a `ep-morning-mountain-au2yjtr8-pooler.c-10.us-east-1.aws.neon.tech`: no es ese endpoint Development. Las variables `DATABASE_URL` de Development y Preview están marcadas **Sensitive** y la API no devuelve valores legibles. Su pertenencia al recurso se infiere de la conexión nativa y del ámbito indicado en Vercel, pero no se comprobó su host efectivo. No se descargaron conjuntos de variables ni se guardaron cadenas de conexión.
- En Neon, Backup & Restore de la rama raíz Development mostró una ventana histórica de seis horas y ningún snapshot previo. Se creó un snapshot manual de `main`, identificado en la interfaz como `main at 2026-11-06 11:56:15 UTC (manual)`, con vencimiento **Never**. Se restauró con la opción **Multi-step** a la rama nueva `br-square-credit-b85vh5fm`; la interfaz confirmó «Snapshot was successfully restored» y que `main` permaneció intacta. Una consulta en la rama restaurada dio 0 `Business`, 0 `KybSubmission` y 11 migraciones, iguales a la raíz. No se migraron conexiones ni se hizo cutover.
- Una consulta `SELECT` en `fondealo-development/main` devolvió **0** filas en `Business`, **0** en `KybSubmission` y **11** migraciones Prisma terminadas. El historial termina en `20261104000000_chain_indexer_reputation`. Faltan las migraciones versionadas `20261104010000_indexer_reliability` y `20261105000000_admin_auth_foundation` respecto al HEAD de esta rama. No se aplicaron migraciones.
- La primera migración pendiente agrega columnas e índice de proyecciones; la segunda crea tablas de autenticación, agrega `Owner` al enum de roles, permite `StaffMember.privyUserId` nulo y agrega FKs y triggers de identidad y maker-checker. No contiene borrado de registros, pero **sí modifica restricciones y comportamiento de escritura** sobre tablas existentes. Debe revisarse el estado de `StaffMember` y `KybDecision` antes de aplicarla a una rama con datos.
- `apps/admin/.env` apunta a `admin-auth-qa` y está ignorado por Git. La inspección previa de esa rama registró **0 Business**, **0 KybSubmission** y **13 migraciones** aplicadas. Sus registros de autenticación corresponden al QA sintético, no a expedientes empresariales reales.
- `apps/admin/src/lib/data.ts` implementa consultas Prisma/SQL de listado y detalle. La activación requiere `ADMIN_KYB_DATA_SOURCE=database`, un `ADMIN_AUTH_ENV` aislado y ejecución fuera de Vercel Preview/Production. En cualquier otro caso mantiene los ejemplos rotulados o una lista vacía. `CAPABILITIES.persistsDecisions` continúa en `false`.

## Decisión y siguiente gate

El lector está listo para QA en `admin-auth-qa`, pero **ninguna rama Development inspeccionada contiene expedientes KYB reales**. La raíz además carece de dos migraciones necesarias para esta versión de Admin. No se habilitaron decisiones KYB ni se conectó Production. Esta fase no demuestra aún que el detalle de un expediente existente concuerde con PostgreSQL.

Para completar el Prompt 06: identificar expedientes autorizados para Development sin copiar PII de Production sin un plan de privacidad; alinear las migraciones de la rama raíz con autorización específica; configurar un rol de base de datos con `SELECT` sobre los modelos KYB y permiso de `INSERT` solo para auditoría sensible; contrastar listado y detalle de un expediente real o anonimizado con consultas directas. Una base vacía valida consultas y ausencia de fallback, pero no prueba exactitud sobre un expediente existente. Correo real, recuperación MFA y revisión de seguridad independiente quedan como gate operativo posterior.

## Lector y QA

- Cola KYB: estado derivado de la última `KybDecision`; `KybSubmission.Accepted` sin decisión humana se muestra **Received**, no como aprobación. Filtros por estado, búsqueda de razón social y paginación de 25 filas en SQL parametrizado.
- Lista de empresas: selección mínima sin número tributario, correo ni campos KYB, con paginación. En la cola el SQL solo recupera los cuatro dígitos finales del identificador. En el detalle el número se enmascara en el servidor y no existe acción de revelación de un valor real.
- El detalle recupera referencias, comprobaciones y decisiones; no convierte `SyntheticPass` ni una referencia autodeclarada en verificación. Inserta `StaffAuditEvent` con IDs, sin PII, **antes** de responder. Si falla la auditoría, falla la lectura. Esta es la única escritura del lector.
- Si el lector está deshabilitado, la interfaz indica **datos no disponibles**; no presenta una lista vacía como prueba de que la base carezca de casos. El modo de ejemplos conserva su rótulo explícito.
- `pnpm --filter @fondealo/admin qa:kyb-read` comprobó que `apps/admin/.env` apunta al host de `admin-auth-qa`, ejecutó el lector y contrastó sus 0 solicitudes con `prisma.kybSubmission.count()`; también observó 0 empresas. El script no consulta Production ni imprime credenciales. Las pruebas unitarias cubren la autorización, el aislamiento de Preview/Production, paginación, enmascaramiento, procedencia y fallo de auditoría.

## Operaciones realizadas y límites

La única modificación remota fue crear el snapshot manual y restaurarlo a **una rama nueva aislada**. No se aplicaron migraciones, cambiaron conexiones, modificaron registros empresariales, aprobaron solicitudes KYB, emitieron Passports ni ejecutaron operaciones blockchain. No se mostraron ni almacenaron secretos de las URL PostgreSQL.
