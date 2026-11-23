# Admin Foundation · integración de acceso (Prompt 04)

La aplicación Admin utiliza Better Auth y PostgreSQL para personal administrativo. Privy permanece en `apps/web`; ninguna cookie de Web o Team concede acceso a Admin. No se conectaron datos empresariales reales, firmantes, contratos ni bases alojadas en este incremento.

## Rutas y controles

| Ruta | Autoridad del servidor | Contenido |
| --- | --- | --- |
| `/sign-in`, `/activate`, `/forgot-password`, `/reset-password` | Abiertas; Better Auth valida sus tokens y origen. La activación valida token y origen y consume límites distribuidos. | Acceso, enrolamiento TOTP, códigos de respaldo y reset. |
| `/account` | Sesión en base, cuenta y persona activas, correo verificado y TOTP verificado. | Identidad y revocación de sesiones propias. |
| `/`, `/cases/[id]` | Lo anterior y `case.read`. | Expedientes **sintéticos** solo cuando el lector de fixtures está habilitado. |
| `/staff`, `/audit` | Lo anterior y `staff.manage`. | Personal y auditoría. Invitaciones y cambios de acceso sólo en Development local o Neon QA aislado, con sesión de menos de 10 minutos y límite distribuido por actor. |
| `/api/internal/*` | Token de servicio propio en cada endpoint. | Indexer e issuance; no adquieren identidad humana ni aceptan cookies como autorización. |

El middleware comprueba presencia de cookie y añade CSP y cabeceras; no es la autoridad. `requireStaff(action)` consulta la sesión y roles vigentes en PostgreSQL en cada página privada. Una cookie inventada o revocada no concede acceso. Preview y Testnet no crean personal ficticio. Los expedientes de ejemplo aparecen rotulados; las decisiones siguen siendo simulaciones sin escritura. `ADMIN_SEPARATION_OF_DUTIES=solo` solo se admite de forma explícita en Development local aislado.

## Flujo de acceso

1. Una invitación Owner enviada fuera del repositorio lleva a `/activate`; la titular define su contraseña.
2. `/sign-in` verifica contraseña. Una cuenta nueva registra un autenticador TOTP antes de acceder. Los códigos de respaldo se muestran tras verificar el primer TOTP.
3. Una cuenta enrolada introduce TOTP o un código de respaldo de un solo uso. El cliente nunca solicita `trustDevice`; el servidor rechaza esa opción.
4. `/account` permite cerrar la sesión actual o revocar otras sesiones. El reset de contraseña por correo invalida sesiones pero no desactiva TOTP.
5. La pérdida simultánea de TOTP y códigos requiere el procedimiento manual de ADR-0011 con una segunda persona independiente. No existe bypass de emergencia por correo.

## Límite antes de operar

La prueba HTTP `apps/admin/scripts/qa-routes.ts` pasó con una cuenta Owner sintética en PostgreSQL local y, durante Prompt 05, en una rama Neon QA aislada: ingreso, enrolamiento TOTP, rutas privadas y rechazo de cookie falsa. También pasó la matriz HTTP de roles y un recorrido visual local por las rutas principales. Se aplicó la migración de Admin sólo a esa rama, no a Preview ni Production. El bootstrap de cuentas reales y la entrega de correo siguen pendientes; véase [el gate de QA](admin-auth-qa-gate.md). Las invitaciones y cambios de roles o estado se limitan a Development local o a la rama Neon QA aislada; cada cambio comprueba permisos en la transacción, evita modificaciones de las cuentas Owner, revoca sesiones del objetivo y deja un evento de auditoría. Las decisiones KYB y la lectura de datos empresariales reales siguen deshabilitadas; el gate de [Prompt 06](admin-prompt06-gate.md) documenta por qué.
