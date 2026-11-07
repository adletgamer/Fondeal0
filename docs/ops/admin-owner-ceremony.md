# Ceremonia de Owners en base alojada

Procedimiento único para crear las dos cuentas Owner de Fondealo Admin contra una base Neon alojada. Lo ejecuta un operador desde su propia terminal; la aplicación desplegada nunca lee `ADMIN_AUTH_ENV=owner-ceremony`.

## Qué crea
- Una sola `AdminPerson` con dos cuentas Owner (`StaffMember` Suspended, correo sin verificar). Las dos cuentas son la misma persona: no pueden actuar como maker y checker una de otra.
- Una invitación de un solo uso por cuenta (vence en 1 hora) enviada por correo con un enlace https de `ADMIN_AUTH_URL`.
- Un evento `owner.bootstrap` en `AdminAuthAudit` con `mode`, `projectId`, `branchId`, `host` y `originHost` (sin correos ni enlaces).
- Una fila `AdminBootstrap` (id=1). Un segundo intento falla.

## Requisitos
1. `admin_auth_foundation` aplicada en la base destino (13 migraciones, checksums verificados).
2. Dominio público con https para el panel (no `*.vercel.app`, que está tras SSO) y Resend con dominio verificado.
3. Variables en Vercel Production: `ADMIN_AUTH_SECRET`, `ADMIN_AUTH_URL`, `ADMIN_RESEND_API_KEY`, `ADMIN_AUTH_FROM_EMAIL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`. `ADMIN_AUTH_ENV` no se define allí.

## Variables de la terminal del operador (no se guardan en Vercel)
| Variable | Valor |
|---|---|
| `ADMIN_AUTH_ENV` | `owner-ceremony` |
| `DATABASE_URL` / `DATABASE_URL_UNPOOLED` | cadenas pooled / directa del endpoint destino |
| `ADMIN_CEREMONY_NEON_HOST` | host directo `ep-….neon.tech` del endpoint |
| `ADMIN_CEREMONY_NEON_PROJECT_ID` | id del proyecto Neon |
| `ADMIN_CEREMONY_NEON_BRANCH_ID` | id de la rama (`br-…`) |
| `ADMIN_AUTH_URL` | origen https público, sin ruta, puerto ni credenciales |
| `ADMIN_RESEND_API_KEY`, `ADMIN_AUTH_FROM_EMAIL` | entrega de correo |
| `ADMIN_OWNER_EMAILS` | exactamente dos correos distintos, separados por coma |
| `ADMIN_CEREMONY_CONFIRMATION` | `crear-owners <branchId> <host de ADMIN_AUTH_URL>` |

## Controles que el código aplica
- El host directo debe ser exactamente el fijado y el pooled su variante `-pooler`; ambos con el mismo nombre de base.
- Origen: https, host público con punto, sin `localhost`, IP, ruta, puerto ni credenciales.
- Se rechaza si existen `VERCEL` o `CI` en el entorno.
- La frase de confirmación debe coincidir con la rama y el dominio del enlace.
- Un solo uso (`AdminBootstrap`), lista de exactamente dos correos, sin contraseñas en texto plano y todo auditado.

## Pasos
1. Confirmar la rama destino y las migraciones: `pnpm --filter @fondealo/database db:status`.
2. Exportar las variables anteriores y ejecutar `pnpm --filter @fondealo/admin auth:bootstrap:owners`.
3. Cada Owner abre su enlace (1 h), define contraseña (12–128 caracteres), queda verificado y configura TOTP y códigos de respaldo.
4. Si un enlace vence o no llega: `pnpm --filter @fondealo/admin auth:reissue:owners` (solo para Owners pendientes).
5. Verificar: dos Owners Active con TOTP verificado, una fila `AdminBootstrap`, evento `owner.bootstrap` con los pins correctos y ningún tercer Owner.
6. Cerrar la terminal y borrar las variables del operador.
