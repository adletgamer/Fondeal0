# Runbook: pasar el Admin a la base única de producción

Ejecuta la decisión del ADR-0017. Cada paso tiene su verificación; no se pasa al siguiente si falla. **Cada paso que toca producción necesita la aprobación explícita del Owner.**

## Identificadores

| Qué | Valor |
| --- | --- |
| Base de producción | Neon `neon-purple-diamond` (`misty-field-27061605`), rama `main` (`br-floral-heart-aul4tpu8`) |
| Host directo de producción | `ep-morning-mountain-au2yjtr8.c-10.us-east-1.aws.neon.tech` |
| Host con pooler | `ep-morning-mountain-au2yjtr8-pooler.c-10.us-east-1.aws.neon.tech` |
| Base de vistas previas | Neon `fondealo-preview` (`autumn-lab-33816197`) |
| Proyecto Vercel del Admin | `fondealo-admin-preview`, dominio `admin.fondealo.xyz` |
| Rol nuevo | `fondealo_admin` |

## Orden y por qué

El chequeo de arranque del PR se niega a iniciar contra la base de vistas previas. Por eso **las variables de Vercel se cambian antes de fusionar el PR**: un despliegue ya publicado conserva las variables con las que se construyó, y el siguiente arranca con las nuevas.

| # | Paso | Dónde | Toca producción | Reversible |
| --- | --- | --- | --- | --- |
| 0 | Ensayo en rama desechable | Neon | No | Sí (borrar rama) |
| 1 | Rama de respaldo | Neon | No (solo crea una rama) | Sí |
| 2 | Crear el rol y dar permisos | Neon, rama `main` | Sí (aditivo) | Sí (`DROP ROLE`) |
| 3 | Cambiar variables | Vercel Production del Admin | Sí (efecto en el próximo despliegue) | Sí (valores anteriores) |
| 4 | Fusionar el PR y desplegar | GitHub y Vercel | Sí | Sí (rollback del despliegue) |
| 5 | Ceremonia de Owner | Terminal del operador | Sí | No (una sola vez por base) |
| 6 | Activar las dos cuentas | Owner, en su navegador | Sí | — |
| 7 | Verificar las 2 solicitudes | Admin | No | — |

Ventana sin acceso al Admin: desde el paso 4 hasta terminar el paso 6.

## Paso -1. Comprobaciones previas

- En Vercel Production del Admin, `INDEXER_CRON_TOKEN`, `INDEXER_REBUILD_TOKEN` e `ISSUANCE_CRON_TOKEN` no están definidos (el rol no puede escribir lo que esos trabajos escriben).
- Ningún programador externo llama a `/api/internal/*` del Admin.

## Paso 0. Ensayo (no toca producción)

1. Crear una rama desechable `rehearsal-adr-0017` desde `main` de `misty-field`.
2. En esa rama, crear el rol y ejecutar `packages/database/roles/fondealo_admin.sql`.
3. Comprobar, conectando **como `fondealo_admin`**:

   ```sql
   -- Debe devolver 2.
   SELECT count(*) FROM "KybSubmission";
   -- Cada una debe fallar con "permission denied".
   SELECT count(*) FROM "UserWallet";
   SELECT count(*) FROM "LedgerEntry";
   SELECT count(*) FROM "_prisma_migrations";
   INSERT INTO "KybDecision" DEFAULT VALUES;
   UPDATE "KybSubmission" SET status = status;
   DELETE FROM "StaffMember";
   CREATE TABLE fdo_probe (id int);
   ```

4. Comprobar que el rol no es miembro de ningún otro:

   ```sql
   SELECT r.rolname AS member_of
   FROM pg_auth_members m JOIN pg_roles r ON r.oid = m.roleid
   WHERE m.member = 'fondealo_admin'::regrole;
   -- Debe devolver 0 filas. Si aparece neon_superuser, el rol se creó mal.
   ```

5. Repetir la comprobación 3 conectando por el host **con pooler**: el rol se creó con SQL y no se había probado a través del pooler de Neon.
6. Borrar la rama de ensayo.

## Paso 1. Rama de respaldo

Crear `backup-before-adr-0017-2026-11-10` desde `main` de `misty-field`. No lleva endpoint de cómputo.

Verificación: la rama aparece en la lista, con `parent_id = br-floral-heart-aul4tpu8`.

Límite de la vuelta atrás: después del paso 5, `AdminBootstrap` y los eventos de auditoría quedan en producción y los de auditoría no se pueden borrar (triggers). Volver atrás desde ahí significa restaurar desde esta rama, con pérdida de lo escrito después.

Nota: Neon conserva 6 horas de historial en este proyecto. La rama es lo que permite volver atrás después de ese plazo.

## Paso 2. Rol y permisos en producción

1. La contraseña la define el Owner, nunca un agente ni el chat: 32 caracteres aleatorios o más, guardados en el gestor de contraseñas.
2. Como dueño de la base, en la rama `main`, crear el rol **sin contraseña** y luego asignarla desde `psql` con `\password`, para que el texto plano no quede en el historial del editor SQL ni en los registros de sentencias:

   ```sql
   CREATE ROLE fondealo_admin LOGIN
     NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT NOBYPASSRLS;
   ```

   ```text
   \password fondealo_admin
   ```

3. Ejecutar `packages/database/roles/fondealo_admin.sql`.
4. Repetir las comprobaciones 3 y 4 del ensayo.

Vuelta atrás: `DROP OWNED BY fondealo_admin; DROP ROLE fondealo_admin;` (`REVOKE` solo no basta: los permisos de conexión y de esquema impiden borrar el rol). Hasta el paso 3 nada usa el rol.

## Paso 3. Variables en Vercel (proyecto `fondealo-admin-preview`, entorno Production)

| Variable | Valor nuevo |
| --- | --- |
| `DATABASE_URL` | `postgresql://fondealo_admin:<contraseña>@<host con pooler>/neondb?sslmode=require&channel_binding=require` |
| `DATABASE_URL_UNPOOLED` | `postgresql://fondealo_admin:<contraseña>@<host directo>/neondb?sslmode=require` |
| `ADMIN_DATABASE_HOST` | el host directo de la tabla de arriba |
| `ADMIN_KYB_DATA_SOURCE` | `database` |

Antes de cambiar: anotar qué variables existían (solo los nombres) y guardar los valores anteriores en el gestor de contraseñas, para poder volver.

No se tocan: `ADMIN_AUTH_SECRET`, `ADMIN_AUTH_URL`, las de Resend ni `WAITLIST_DATABASE_URL`. `ADMIN_AUTH_ENV` no debe existir en Vercel.

Las variables del entorno **Preview** del Admin siguen apuntando a `fondealo-preview`.

Verificación: listar las variables de Production (solo nombres y entornos) y confirmar las cuatro.

## Paso 4. Fusionar y desplegar

1. Fusionar el PR de ADR-0017. Vercel despliega el Admin a producción.
2. Verificar:
   - `https://admin.fondealo.xyz/sign-in` responde 200 y muestra el formulario.
   - En los logs **de ejecución** (no los de construcción) no aparece `refusing to start`.

El chequeo no corre al construir ni hace fallar el despliegue: Vercel lo publica y, si la configuración es incorrecta, las peticiones devuelven 500 y el mensaje `refusing to start` aparece en los logs de ejecución tras la primera petición. Corregir la variable y volver a desplegar. El Admin no sirve nada mientras tanto, que es lo que se busca.

Ojo: entre el paso 3 y el paso 4, cualquier redespliegue del código anterior toma las variables nuevas y bloquea el acceso antes de tiempo. Es inofensivo, pero evita redesplegar en esa ventana.

Vuelta atrás: promover el despliegue anterior en Vercel y restaurar las variables del paso 3.

## Paso 5. Ceremonia de Owner

Procedimiento completo y variables: `docs/ops/admin-owner-ceremony.md`. Particularidades de esta vez:

- Destino: `misty-field`, rama `br-floral-heart-aul4tpu8`, host directo de la tabla de arriba.
- Las cadenas de conexión usan el rol `fondealo_admin`. Así la ceremonia prueba, de paso, que el rol tiene los permisos que necesita.
- `ADMIN_AUTH_URL=https://admin.fondealo.xyz`.
- Frase de confirmación: `crear-owners br-floral-heart-aul4tpu8 admin.fondealo.xyz`.
- Antes, ensayo contra una rama desechable con correos `delivered+owner1@resend.dev` y `delivered+owner2@resend.dev`.

Requiere del Owner: los dos correos reales y estar disponible la hora siguiente con su app TOTP. Si un enlace vence (1 hora), se reemite con `pnpm --filter @fondealo/admin auth:reissue:owners` (no se vuelve a ejecutar `auth:bootstrap:owners`).

Verificación (como dueño de la base, sin leer correos):

```sql
SELECT (SELECT count(*) FROM "AdminPerson") AS personas,
       (SELECT count(*) FROM "StaffMember") AS cuentas,
       (SELECT count(*) FROM "AdminBootstrap") AS ceremonia,
       (SELECT count(*) FROM "AdminInvitation") AS invitaciones;
-- Esperado: 1, 2, 1, 2.
```

## Paso 6. Activación (lo hace el Owner)

Para cada cuenta: abrir el enlace del correo, definir la contraseña, registrar el TOTP y guardar los códigos de respaldo. Los enlaces vencen en 1 hora.

## Paso 7. Verificación final

1. Entrar a `https://admin.fondealo.xyz` con una cuenta Owner.
2. La cola de casos muestra **2 solicitudes**, sin el rótulo "Datos de ejemplo".
3. Abrir una: el RUC aparece enmascarado y el panel indica que las decisiones no se guardan (`persistsDecisions` sigue en `false`).
4. Como dueño de la base:

   ```sql
   SELECT count(*) FROM "StaffAuditEvent";  -- al menos 1: la lectura quedó auditada
   SELECT count(*) FROM "KybDecision";      -- 0: no se decidió nada
   ```

5. La web sigue bien: `https://www.fondealo.xyz/api/health` responde `ok`.

## Después

- Tras cada migración nueva, volver a ejecutar `packages/database/roles/fondealo_admin.sql` (agregando antes las tablas nuevas que el Admin necesite). Si las decisiones KYB ya están activas, ejecutar en seguida `fondealo_admin_kyb_decisions.sql` ([runbook](admin-kyb-decisions-production.md)).
- Borrar la rama de respaldo cuando pasen dos semanas sin incidentes.
- Decidir qué hacer con las 2 cuentas Owner antiguas en `fondealo-preview` (recomendado: suspenderlas).
- Pendientes del ADR: rol `fondealo_web`, segundo aprobador humano.
