# Ceremonia de Owners en base alojada

Procedimiento único para crear las dos cuentas Owner de Fondealo Admin contra una base Neon alojada. Lo ejecuta un operador desde su propia terminal; la aplicación desplegada nunca lee `ADMIN_AUTH_ENV=owner-ceremony`.

## Una persona, dos cuentas
Las dos cuentas Owner pertenecen a **una sola persona**. Así se modela, y no debe cambiarse creando una segunda persona ficticia:

| | Cuenta Owner 1 | Cuenta Owner 2 |
|---|---|---|
| `AdminPerson` | la misma (`personId` compartido) | la misma |
| `StaffMember` | propia, rol `Owner` | propia, rol `Owner` |
| Correo, contraseña y sesiones | propios | propios |
| TOTP y códigos de respaldo | propios, se configuran por separado | propios |

- Cada cuenta se activa con su propio enlace, define su propia contraseña y registra su propio TOTP. Perder el teléfono de una no compromete la otra.
- Cerrar sesiones de la persona (`revokePersonSessions`) afecta a las dos cuentas.

## Maker-checker: las dos cuentas cuentan como una persona
Aprobar o rechazar un caso KYB exige que **quien lo preparó y quien lo decide sean personas distintas** (`AdminPerson` distinto), no solo cuentas distintas. Por eso:

- Si la cuenta Owner 1 tomó y preparó un caso, la cuenta Owner 2 **no** puede aprobarlo ni rechazarlo. El panel lo explica antes de rellenar nada: “Varias cuentas de una misma persona cuentan como una sola: debe decidirlo un segundo aprobador humano”.
- Las dos cuentas sí pueden tomar casos y pedir información.
- **Para completar cualquier caso hace falta un segundo aprobador humano**: otra persona con rol `Approver` (u `Owner`) y su propia `AdminPerson`. Hasta que exista, los casos pueden prepararse pero no decidirse.
- Además, la emisión del Passport (`validateIssuance`) exige que quien aprobó tenga el rol `Approver`; un Owner que deba aprobar para emitir necesita también ese rol.

Dónde se aplica (las tres capas dicen lo mismo):
1. Aplicación: `makerCheckerError` en `apps/admin/src/lib/kyb/decision.ts`, que compara `personId` y exige preparador y persona conocidos.
2. Servidor: `serverDecisionInput` (`decision-server.ts`) toma identidad, preparador y modo de separación del servidor; lo que envíe el cliente se ignora.
3. PostgreSQL: el CHECK `KybDecision_maker_checker`, el trigger `fdo_admin_person_maker_checker` (compara personas y rechaza preparador o persona desconocidos) y el trigger `fdo_kyb_solo_requires_sandbox` (el modo `solo` solo se puede registrar sobre envíos `sandbox` sintéticos; un caso real siempre queda `enforced`).

`pnpm --filter @fondealo/admin qa:maker-checker` comprueba contra Postgres real (local o rama Neon de QA) que la aplicación y la base dan el mismo veredicto en cada escenario.

## Qué crea la ceremonia
- Una sola `AdminPerson` con dos cuentas Owner (`StaffMember` Suspended, correo sin verificar).
- Una invitación de un solo uso por cuenta (vence en 1 hora) con un enlace https de `ADMIN_AUTH_URL`.
- En `AdminAuthAudit` (nunca con correos ni enlaces):
  - `owner.bootstrap` con `mode`, `projectId`, `branchId`, `host` y `originHost`;
  - por cuenta, `owner.invitation.sent` o `owner.invitation.delivery_failed` (con `account` y el código HTTP).
- Una fila `AdminBootstrap` (id=1). Un segundo intento falla.

## Requisitos antes de ejecutarla
Todos deben estar comprobados; si falta uno, no se ejecuta.
1. **Migraciones en la rama destino**: `admin_auth_foundation` y `kyb_solo_requires_sandbox` aplicadas (`pnpm --filter @fondealo/database db:status` sin pendientes).
2. **Dominio del panel**: `admin.fondealo.xyz` (o el que se fije) con registro DNS hacia Vercel, añadido al proyecto `fondealo-admin-preview` y sirviendo un despliegue de Production por https. No vale `*.vercel.app` (está tras SSO). Abrir `https://<dominio>/activate` debe mostrar la pantalla de activación.
3. **Resend**: dominio `fondealo.xyz` verificado; clave de solo envío; remitente `ADMIN_AUTH_FROM_EMAIL` de ese dominio.
4. **Variables en Vercel Production**: `ADMIN_AUTH_SECRET`, `ADMIN_AUTH_URL`, `ADMIN_RESEND_API_KEY`, `ADMIN_AUTH_FROM_EMAIL`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED` (de la misma rama destino). `ADMIN_AUTH_ENV` no se define allí.
5. **Ensayo**: la misma ceremonia ejecutada contra una rama Neon desechable creada desde la destino, con `ADMIN_OWNER_EMAILS=delivered+owner1@resend.dev,delivered+owner2@resend.dev`, incluida una reemisión. Borrar la rama después.
6. **Las dos personas Owner disponibles** durante la hora siguiente, con su app TOTP a mano.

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
| `ADMIN_CEREMONY_CONFIRMATION` | `crear-owners <branchId> <host de ADMIN_AUTH_URL>` (la misma frase sirve para reemitir) |

## Controles que el código aplica
- El host directo debe ser exactamente el fijado y el pooled su variante `-pooler`; ambos con el mismo nombre de base.
- Origen: https, host público con punto, sin `localhost`, IP, ruta, puerto ni credenciales.
- Se rechaza si existen `VERCEL` o `CI` en el entorno.
- La frase de confirmación debe coincidir con la rama y el dominio del enlace.
- Un solo uso (`AdminBootstrap`), lista de exactamente dos correos, sin contraseñas en texto plano y todo auditado.
- El correo se envía solo después de confirmar la transacción, con clave de idempotencia por enlace y reintentos acotados en 429/5xx.

## Pasos
1. Comprobar todos los requisitos.
2. Exportar las variables anteriores y ejecutar `pnpm --filter @fondealo/admin auth:bootstrap:owners`. La terminal muestra, por cuenta, si el correo se entregó al servicio, sin direcciones ni enlaces.
3. Cada cuenta abre su enlace (1 h), define su contraseña (12–128 caracteres), queda verificada y configura su propio TOTP y códigos de respaldo. Sin TOTP no hay sesión de panel.
4. Verificar: dos Owners Active con TOTP verificado y el mismo `personId`, una fila `AdminBootstrap`, evento `owner.bootstrap` con los pins correctos, ningún tercer Owner.
5. Cerrar la terminal y borrar las variables del operador. Rotar la clave de Resend si se compartió fuera de Vercel.

## Si falla el correo
La transacción y el correo están separados a propósito. Si la ceremonia termina con `DELIVERY FAILED` en una o ambas cuentas (código de salida 1):

- Las dos cuentas **ya existen** y quedan pendientes (Suspended, sin verificar, invitación sin consumir). **No volver a ejecutar `auth:bootstrap:owners`**: está bloqueado por `AdminBootstrap` y no crearía Owners nuevos.
- Leer el código en `AdminAuthAudit` (`owner.invitation.delivery_failed`): 401/403 clave, 422 remitente o dominio, `network`/5xx servicio caído.
- Corregir la causa y ejecutar, con las mismas variables, `pnpm --filter @fondealo/admin auth:reissue:owners`.

La reemisión:
- solo actúa si existe `AdminBootstrap` y hay exactamente dos Owners de **la misma** `AdminPerson` con los correos configurados;
- rota el token de cada cuenta que aún no se activó (el enlace anterior deja de valer) y salta las ya activas;
- intenta cada cuenta por separado y audita `owner.invitation.reissued` o `owner.invitation.delivery_failed`;
- nunca crea personas, cuentas ni roles.

Lo mismo aplica si un enlace vence (1 h) antes de usarse.
