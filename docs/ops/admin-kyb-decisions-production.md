# Runbook: activar las decisiones KYB en el Admin de producción

Sigue al [runbook de la base única](single-production-database-runbook.md) (ADR-0017). Hasta aquí el Admin de producción solo **lee** expedientes. Este procedimiento le permite **guardar** decisiones KYB: tomar un caso, pedir información, aprobar, rechazar y reabrir. **Cada paso que toca producción necesita la aprobación explícita del Owner, y lo ejecuta una persona, no un agente.**

## Qué cambia al terminar

- Cada decisión se guarda en `KybDecision`, sin poder editarse ni borrarse, junto con un evento `kyb.decision.recorded` en `StaffAuditEvent`. La nota interna del revisor queda en ese evento.
- En la misma transacción se actualiza la solicitud que lee la web (`KybSubmission`: `status`, `reviewedAt` y, en una aprobación, `provider = manual-review`). La empresa ve el nuevo estado y los motivos en su panel.
- **No** se emite ningún Pasaporte ni se habilita financiamiento. Eso sigue apagado (`queuesPassportIssuance`).

## Antes de empezar: dos condiciones que no resuelve este runbook

1. **Hace falta una segunda persona.** Maker-checker se aplica por persona (`AdminPerson`), no por cuenta, tanto en la app como en PostgreSQL. Hoy producción tiene una sola persona con dos cuentas Owner, así que esa persona puede tomar casos, pedir información y reabrir, pero **no puede aprobar ni rechazar** lo que preparó. Antes de aprobar el primer caso hay que invitar, desde `/staff`, a otra persona con el rol Aprobador.
2. **La política de producción no acepta la revisión manual como fuente.** En producción un punto obligatorio solo se confirma con "Registro oficial" o "Proveedor externo"; "Revisión manual" está cerrada hasta que Legal la acepte (`apps/admin/src/lib/kyb/policy.ts`, ADR-0011). Hay que decidir, con Legal, si consultar uno mismo el portal de la administración tributaria o del registro público cuenta como "Registro oficial". Mientras no esté decidido, no se debería aprobar en producción.

Tomar casos, pedir información y rechazar (con una segunda persona) no dependen del punto 2.

## Paso 0. Ensayo en una rama desechable (no toca producción)

1. Crear una rama desechable desde `main` de `misty-field` (por ejemplo `rehearsal-kyb-decisions`).
2. En esa rama, como dueño de la base, ejecutar `packages/database/roles/fondealo_admin.sql` y después `packages/database/roles/fondealo_admin_kyb_decisions.sql`. La consulta final del segundo archivo debe devolver una sola fila con todo en `t`.
3. Borrar la rama.

Este ensayo se hizo el 2026-11-26 contra un PostgreSQL 16 local con todas las migraciones y el rol creado por SQL:

- con los permisos actuales, el escritor se niega y muestra el mensaje de permisos;
- con los permisos de este runbook, guarda la toma del caso y la aprobación, y proyecta la solicitud a `Accepted` con `manual-review`;
- el rol sigue sin poder modificar ninguna otra columna de la solicitud;
- al volver a ejecutar `fondealo_admin.sql`, los permisos se borran y el escritor vuelve a negarse con el mismo mensaje.

## Paso 1. Permisos en producción

Como dueño de la base, en la rama `main` (`br-floral-heart-aul4tpu8`), con `psql`:

```text
\i packages/database/roles/fondealo_admin_kyb_decisions.sql
```

Verificación: la consulta del archivo devuelve una sola fila, todo en `t`.

Concede solo `INSERT` en `KybDecision` y `UPDATE` de `status`, `reviewedAt` y `provider` en `KybSubmission`. La auditoría ya tenía `INSERT`.

## Paso 2. Variable en Vercel (proyecto `fondealo-admin-preview`, entorno Production)

| Variable | Valor |
| --- | --- |
| `ADMIN_KYB_DECISIONS` | `record` |

No se toca nada más. `ADMIN_KYB_DATA_SOURCE=database` ya está desde ADR-0017, y `ADMIN_AUTH_ENV` sigue sin existir en Vercel.

Las variables del entorno **Preview** no llevan `ADMIN_KYB_DECISIONS`. Aunque la llevaran, una vista previa nunca guarda decisiones.

Redesplegar el Admin de producción para que tome la variable.

## Paso 3. Verificación

1. Entrar a `https://admin.fondealo.xyz`. La franja "Vista previa: las decisiones aún no se guardan" ya no aparece.
2. Abrir un caso: el panel dice "Producción · las decisiones se guardan y no se pueden editar ni borrar".
3. Tomar un caso real y confirmar. Como dueño de la base:

   ```sql
   SELECT kind, "toStatus", "separationMode" FROM "KybDecision" ORDER BY "decidedAt" DESC LIMIT 1;
   -- Esperado: Claim, InReview, enforced.
   SELECT action FROM "StaffAuditEvent" ORDER BY "createdAt" DESC LIMIT 1;
   -- Esperado: kyb.decision.recorded
   ```

4. Si el panel dice "El Admin todavía no tiene permiso para guardar decisiones", el paso 1 no se aplicó o se borró: repetirlo.

## Vuelta atrás

1. Quitar `ADMIN_KYB_DECISIONS` de Vercel Production y redesplegar. El Admin vuelve a modo de práctica.
2. Si además se quieren retirar los permisos, como dueño de la base:

   ```sql
   REVOKE INSERT ON "KybDecision" FROM fondealo_admin;
   REVOKE UPDATE ("status", "reviewedAt", "provider") ON "KybSubmission" FROM fondealo_admin;
   ```

Las decisiones ya guardadas se quedan: son el registro de lo que se decidió.

## Después

- **Tras cada migración**, ejecutar `fondealo_admin.sql` y, en seguida, `fondealo_admin_kyb_decisions.sql`. El primero empieza con `REVOKE ALL` y borra los permisos de decisiones. Si se olvida el segundo, el Admin no guarda nada y lo dice en pantalla; no escribe a medias.
