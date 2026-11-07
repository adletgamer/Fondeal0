# Admin Foundation · Prompt 05 · Security QA gate

Fecha: 2026-11-05. Alcance: `apps/admin` local con PostgreSQL en una rama aislada de Neon. No se desplegó Admin, no se conectaron datos empresariales reales y no se modificaron Preview ni Production.

## Entorno y evidencia de aislamiento

| Elemento | Valor no secreto |
| --- | --- |
| Proyecto Neon | `fondealo-development` (`bold-morning-57355547`) |
| Rama de prueba | `admin-auth-qa` (`br-holy-sea-b8vfsbra`) |
| Host directo verificado antes de migrar | `ep-weathered-fog-b8397pqg.c-14.us-east-1.aws.neon.tech` |
| Admin | `http://localhost:3001`, `ADMIN_AUTH_ENV=isolated-neon-qa`, `ADMIN_ENV=testnet` |
| Datos de prueba | Cuentas `example.invalid` y expedientes ficticios rotulados |

La base de origen tenía 11 migraciones, 0 `Business` y 0 `KybSubmission`. En la rama QA se aplicaron **solamente** `20261104010000_indexer_reliability` y `20261105000000_admin_auth_foundation`. Después, `prisma migrate status` informó 13 migraciones y esquema actualizado. Las URL y el secreto de Auth están en `apps/admin/.env`, ignorado por Git. No hay proveedor de correo real configurado en esa rama.

La selección de `X-Forwarded-For` en Vercel depende de que su borde sobrescriba la cabecera recibida, según [la documentación de Vercel](https://vercel.com/docs/headers/request-headers). [Better Auth](https://better-auth.com/docs/reference/security) advierte que los límites por IP sólo son seguros con una cabecera establecida por un proxy confiable. Esta configuración aún debe verificarse en el despliegue de Admin.

## Resultados

| Control | Estado | Evidencia y límite |
| --- | --- | --- |
| Bootstrap de dos Owner, activación y vínculo a una persona | PASS | `qa-auth.ts`, cuentas sintéticas, invitación de un solo uso. No se crearon las cuentas reales. |
| Login, TOTP, código de respaldo, reset de contraseña, expiración y revocación | PASS | `qa-auth.ts` contra Neon QA. El correo fue interceptado por el script; no prueba entrega externa. |
| Logout, rutas anónimas, cookie falsa y rutas Owner | PASS | `qa-routes.ts` sobre build de producción local. |
| Reviewer, Approver y Admin; suspensión; origen ajeno | PASS | `qa-role-matrix.ts` sobre HTTP local y Neon QA. Un Admin no pudo leer casos; los otros roles no pudieron entrar a personal/auditoría. |
| Sesiones y ausencia de expedientes reales | PASS | `qa-audit.ts` confirmó sesiones persistidas, 0 `Business` y 0 `KybSubmission`. |
| Cambio de acceso, revocación de sesiones y evento atómico | PASS | `staff-actions.test.ts` validó la transacción; en navegador se suspendió una cuenta sintética y se verificaron el estado persistido y `staff.access.changed` en `/audit`. |
| Maker-checker con dos Owner de una persona | PASS | Test de migraciones de Database rechaza la segunda cuenta como aprobador independiente. |
| Fuerza bruta | PASS local, pendiente en despliegue | `qa-auth.ts` activó el límite de login. Better Auth no recibió IP en localhost y usó un bucket compartido. En Vercel se configura la cabecera `X-Forwarded-For` que la plataforma reemplaza; falta prueba allí. |
| CSRF | PASS local | Login con `Origin` ajeno devolvió 403; `/api/admin-activation` exige origen exacto. Una Server Action de personal con sesión válida y `Origin` ajeno fue abortada por Next antes de modificar datos; respondió 500. `src/lib/csrf.ts` (middleware) ahora responde 403 explícito a toda mutación de página con `Origin` ajeno, nulo o malformado, antes de que Next la procese; falta confirmarlo en el despliegue. |
| Auditoría de reset, MFA y logout | PASS | `qa-auth-audit.ts` produjo y comprobó `auth.mfa.enrollment.started`, `auth.mfa.totp.verified`, `auth.logout.completed`, `auth.password.reset.requested` y `auth.password.reset.completed` con identidad sintética. No se guardan códigos ni tokens. |
| Límites distribuidos para activación y Server Actions | PASS local, pendiente en despliegue | `security-rate-limit.ts` usa un contador atómico en `AdminAuthRateLimit`; cinco solicitudes concurrentes permitieron exactamente dos. Seis POST HTTP de activación inválida devolvieron `400,400,400,400,400,429`. Las acciones de personal tienen límite por actor. La activación usa IP seudonimizada cuando Vercel reemplaza `X-Forwarded-For`, con límite global adicional. |
| Entrega real de invitaciones y recuperación | BLOCKED | No hay `ADMIN_RESEND_API_KEY` ni remitente validado en esta rama; se usó correo interceptado. |
| Gestión de personal end to end desde navegador | PASS parcial | Login y enrolamiento TOTP de cuenta sintética; suspensión de otra cuenta, persistencia y auditoría comprobadas. Invitaciones reales siguen sin probarse por falta de proveedor de correo. |
| Revisión visual responsive | PASS parcial | Tras el rediseño se recorrieron en navegador visible `/sign-in`, `/account`, `/staff`, `/audit`, cola KYB y expediente. En ancho estrecho, cola y personal muestran tarjetas en lugar de tablas con desplazamiento horizontal. No se hizo matriz completa de dispositivos. |

## Verificaciones reproducibles

- `node --env-file=.env --import tsx scripts/qa-auth.ts` desde `apps/admin`: PASS; bootstrap, activación, contraseña, TOTP, respaldo, reset, sesiones, suspensión y límite de login. Es de un solo uso por base.
- `node --env-file=.env --import tsx scripts/qa-routes.ts`: PASS con Owner sintético y `ADMIN_QA_*` del proceso.
- `node --env-file=.env --import tsx scripts/qa-role-matrix.ts`: PASS; crea sólo identidades sintéticas en la rama QA. Puede repetirse.
- `node --env-file=.env --import tsx scripts/qa-audit.ts`: PASS; consulta sólo agregados.
- `node --env-file=.env --import tsx scripts/qa-auth-audit.ts`: PASS; MFA, logout y reset con correo interceptado.
- `node --env-file=.env --import tsx scripts/qa-security-controls.ts`: PASS; concurrencia y reinicio de ventana en Neon QA.
- `Invoke-WebRequest` a `/api/admin-activation` en localhost: PASS; el sexto intento de un minuto devolvió 429.
- `pnpm exec prisma migrate status --schema prisma/schema.prisma`: PASS en la rama QA, 13 migraciones.
- `pnpm --filter @fondealo/admin test`: 161 PASS, 1 prueba live omitida (30 archivos; CI de `main` en `a41b71c`). La cifra anterior de 156 era previa a las últimas pruebas del lector KYB. El hardening posterior añade 8 pruebas en `csrf.test.ts`.
- `pnpm --filter @fondealo/database test`: 21 PASS.
- `pnpm --filter @fondealo/admin typecheck`, ESLint y Prettier: PASS.
- `pnpm --filter @fondealo/admin build`: PASS. `outputFileTracingRoot` se fijó al worktree para evitar que Next tomara un lockfile externo como raíz. La descarga de fuentes exigió red durante el build.
- `git diff --check`: PASS. Escaneo de patrones de secretos: sólo plantillas, ejemplos y código de QA; no se detectó un secreto real en archivos versionables. `apps/admin/.env` permanece ignorado.

## Dictamen y siguientes acciones

**PASS para QA local con datos sintéticos; BLOCKED para datos empresariales reales y despliegue operativo.** Se cerraron las brechas observadas de auditoría y límites distribuidos en la rama QA. Falta configurar y probar entrega real de correo, comprobar la IP confiable y los límites en el despliegue, confirmar en el despliegue el 403 de rechazo CSRF (ya normalizado en código) y completar recuperación manual de MFA con custodio independiente. No se crearon las cuentas Owner reales. Mantener `CAPABILITIES.persistsDecisions=false`; los expedientes mostrados siguen siendo ejemplos. La primera cuenta visual sintética fue suspendida y sus sesiones revocadas. Una segunda cuenta visual sintética permanece activa mientras el usuario prueba la interfaz local; debe suspenderse al concluir esa revisión.

## Verificación de IP confiable en Vercel (pendiente de ejecutar)

El código usa `X-Forwarded-For` sólo si `VERCEL === '1'` (`server.ts`, `activation-rate-key.ts`) y exige que el valor sea una única IP válida; cualquier otra cosa cae en un bucket compartido (falla cerrado). Antes de habilitar datos reales, en el despliegue Preview con la configuración de auth completa:

1. Enviar seis intentos de login inválidos con una cabecera `X-Forwarded-For` falsificada distinta en cada uno; el sexto debe recibir 429 (el borde de Vercel reemplaza el valor, así que la cabecera falsa no debe reiniciar el contador).
2. Repetir desde otra red; el contador debe ser independiente.
3. Confirmar que una mutación de página con `Origin` ajeno responde 403 (no 500).
4. Registrar fecha, despliegue y resultado en este documento.
