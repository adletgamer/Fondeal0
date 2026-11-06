# Admin Foundation · autenticación en Development aislado

Este procedimiento corresponde a Prompt 03 y a su prueba local original. Prompt 05 añadió una rama Neon aislada para QA; véase [el informe del gate](admin-auth-qa-gate.md). No configura Preview ni Production y no habilita decisiones KYB. La aplicación pública conserva Privy. `apps/admin` usa Better Auth con Argon2id, TOTP y sesiones en PostgreSQL.

## Variables requeridas

Configurar fuera del repositorio y sin imprimir valores en logs:

| Variable | Uso |
| --- | --- |
| `DATABASE_URL`, `DATABASE_URL_UNPOOLED` | Ambas deben apuntar a la misma instancia PostgreSQL **local** para Prompt 03. Prompt 05 usa una rama Neon QA fijada y documentada aparte. |
| `ADMIN_AUTH_ENV=isolated-development` | Guardia obligatoria de la CLI de bootstrap. |
| `ADMIN_AUTH_URL` | Origen Admin local, por ejemplo el puerto de `apps/admin`. |
| `ADMIN_AUTH_SECRET` | Secreto aleatorio de al menos 32 caracteres; no reutilizar el de Web o Team. |
| `ADMIN_OWNER_EMAILS` | Dos correos Owner autorizados, separados por coma; se vinculan a una sola persona. |
| `ADMIN_RESEND_API_KEY`, `ADMIN_AUTH_FROM_EMAIL` | Entrega de invitaciones y reset; deben corresponder a un remitente autorizado. |

En Prompt 03 no se usó una URL alojada. Prompt 05 permitió únicamente una rama Neon QA fijada por host, proyecto y rama; el origen Admin sigue siendo local. No copiar secretos a archivos versionados. La migración SQL no incluye correos, tokens ni contraseñas.

## Preparación y prueba

1. Instalar dependencias del worktree y generar el cliente: `pnpm install --frozen-lockfile` y `pnpm --filter @fondealo/database db:generate`.
2. Iniciar una instancia local aislada de PostgreSQL. En el QA se utilizó `pnpm exec prisma dev --name fondealo-admin-auth-prompt03` desde `packages/database`; copiar **solo** su URL local a las dos variables de base del proceso de prueba.
3. Confirmar el host y que el historial está vacío con `pnpm exec prisma migrate status --schema prisma/schema.prisma`. Aplicar las 13 migraciones versionadas solo a esa instancia con `pnpm exec prisma migrate deploy --schema prisma/schema.prisma`. Ejecutar desde `packages/database` con ambas URL locales ya establecidas.
4. Ejecutar `pnpm --filter @fondealo/database test` y `pnpm --filter @fondealo/admin test`.
5. En una instancia local recién migrada, establecer `ADMIN_QA_DATABASE_URL` a su URL local y ejecutar `pnpm --filter @fondealo/admin qa:auth`. El script genera identidades ficticias `example.invalid`, intercepta el envío de correo, valida flujos reales de Better Auth y Prisma, y deja datos de prueba solo en esa instancia. No repetirlo contra la misma base: el bootstrap es deliberadamente de un solo uso.

## Bootstrap real en Development

Con la base local recién migrada, variables de correo configuradas y los dos correos Owner establecidos **fuera del repositorio**, ejecutar `pnpm --filter @fondealo/admin auth:bootstrap:owners`. La operación crea una persona, dos cuentas suspendidas y dos invitaciones de una hora. Envía enlaces por correo sin imprimirlos. Si falló la entrega o caducó un enlace sin activar, ejecutar `pnpm --filter @fondealo/admin auth:reissue:owners`; únicamente rota invitaciones pendientes de cuentas no activadas. No reactiva cuentas suspendidas después de la activación.

Cada titular abre `/activate`, define su propia contraseña y confirma control del correo. El login posterior mediante `/api/auth/sign-in/email` permite enrolar TOTP; `authenticatedAdmin()` no concede acceso al back-office hasta que el factor está verificado. Better Auth ofrece `/api/auth/two-factor/enable`, `/api/auth/two-factor/verify-totp` y códigos de respaldo. No habilitar una cuenta mediante actualización manual de `twoFactorEnabled`.

## Límites de este incremento

- El flujo visual de login, enrolamiento y recuperación se integró en Prompt 04. Las rutas usan sesión real, pero los expedientes siguen siendo fixtures rotulados; **no debe leer datos empresariales reales** ni desplegarse como back-office operativo antes del gate de Prompt 05. Véase [integración de acceso](admin-auth-integration.md).
- `CAPABILITIES.persistsDecisions` sigue en `false`. No se ejecutan decisiones KYB ni emisión de Passport.
- El QA intercepta el correo: no prueba la entrega real del proveedor ni la recuperación manual sin TOTP y códigos. El custodio humano independiente debe definirse antes de Production.
- El rate limiter usa PostgreSQL, pero el QA local no proporciona IP de proxy y utiliza un bucket compartido. Verificar la cabecera de IP confiable del despliegue antes de habilitarlo.
- La API rechaza `trustDevice: true` en los endpoints del segundo factor; un cliente no puede convertir su sesión en dispositivo confiable para omitir MFA en el siguiente login.
- El QA original con Prisma Postgres local prueba persistencia y sesiones. Prompt 05 añadió una rama Neon aislada, sin empresas ni solicitudes KYB. El test de migraciones con PGlite también comprueba que dos cuentas de una misma persona no satisfacen maker-checker. Estas pruebas no demuestran seguridad de un despliegue operativo.
