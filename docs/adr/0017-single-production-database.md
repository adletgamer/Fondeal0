# ADR-0017: Una sola base de producción

**Estado:** Propuesto, 2026-11-10. Pendiente de aprobación del Owner antes de ejecutar el runbook. Complementa ADR-0010 y ADR-0011; no cambia quién decide un KYB.

> El número 0016 lo usa el PR #43 (proveedor de KYC, Didit), todavía sin fusionar. Ese PR queda congelado hasta cerrar este ADR.

## Contexto y hechos comprobados

Medido el 2026-11-10 con consultas de solo lectura a Neon:

| | Base de producción de la web | Base que hoy usa el Admin de producción |
| --- | --- | --- |
| Proyecto Neon | `neon-purple-diamond` (`misty-field-27061605`), rama `main` | `fondealo-preview` (`autumn-lab-33816197`), rama `main` |
| Migraciones aplicadas | 15 de 15 | 14 de 15 |
| Solicitudes KYB | **2** (1 `Accepted`, 1 `Processing`) | 0 |
| Empresas | 1 | 0 |
| Decisiones KYB | 0 | 0 |
| Personal del Admin | 0 personas, 0 cuentas | 1 persona, 2 cuentas Owner, 17 eventos de auditoría |

Consecuencias:

1. Las 2 solicitudes reales no tienen revisor posible: están en una base que el Admin no lee. La decisión humana que exige ADR-0011 no puede ocurrir en producción.
2. `fondealo-preview` es, además, la base de las vistas previas de la web. El Admin de producción comparte base con código sin revisar de cualquier PR.
3. Los resultados de Didit (PR #43) se guardarían en la base que el Admin no lee.
4. Cambiar la cadena de conexión no basta. El lector de expedientes (`apps/admin/src/lib/data.ts`) estaba apagado por código en cualquier despliegue de Vercel; el Admin de producción mostraba "datos no disponibles".

## Decisión

**Hay una sola base de producción: `misty-field`, rama `main`.** La web la escribe como hasta ahora. El Admin de producción se conecta a ella con un rol propio de Postgres, `fondealo_admin`, de privilegio mínimo. `fondealo-preview` queda solo para vistas previas (de la web y del Admin).

### Por qué una sola base y no dos sincronizadas

Las tablas del Admin y las de la web están unidas por claves foráneas:

- `KybDecision.kybSubmissionId` apunta a `KybSubmission`.
- `KybDecision.actorStaffId` y `preparedByStaffId` apuntan a `StaffMember`.
- `StaffMember.personId` apunta a `AdminPerson`.
- Los triggers `fdo_admin_person_maker_checker` y `fdo_kyb_solo_requires_sandbox` leen `StaffMember` y `KybSubmission` al insertar una decisión.

Postgres no tiene claves foráneas ni triggers entre bases distintas. Con dos bases, la regla "quien prepara y quien decide son personas distintas" dejaría de estar garantizada por la base y pasaría a depender solo del código. **Estas relaciones exigen una sola base.**

### El rol `fondealo_admin`

Definido en `packages/database/roles/fondealo_admin.sql`. Resumen:

| Tablas | Permiso |
| --- | --- |
| Cuentas, sesiones, segundo factor, límites e invitaciones del personal | Leer y escribir |
| `AdminPerson`, `StaffMember` | Leer, crear y actualizar (no borrar) |
| `AdminAuthAudit`, `StaffAuditEvent` | Leer y agregar (no modificar ni borrar) |
| Expedientes KYB: `Business`, `KybSubmission`, evidencia, comprobaciones, decisiones, emisión | **Solo leer** |
| Lista de espera | Solo leer |
| Wallets, libro contable, oportunidades, fondeos, pagos, tablas `Chain*`, `_prisma_migrations` | Sin acceso |

Además:

- No es dueño de ninguna tabla y no puede crear objetos: no puede migrar ni cambiar el esquema.
- Se crea con SQL, no desde la consola ni la API de Neon. Los roles creados por esas vías son miembros de `neon_superuser`, que puede leer y escribir todo. Lo confirmaremos en el ensayo consultando `pg_auth_members`.
- Las migraciones las sigue aplicando el dueño de la base (`neondb_owner`) desde el flujo de la web. Una tabla nueva no hereda permisos: hay que agregarla al archivo del rol.

### Lo que NO cambia

- **`CAPABILITIES.persistsDecisions` sigue en `false`.** *(Actualización 2026-11-26: el permiso de escritura ya está preparado como paso aparte en `fondealo_admin_kyb_decisions.sql`, con su [runbook](../ops/admin-kyb-decisions-production.md); el Admin solo guarda decisiones en producción cuando el Owner aplica ese archivo y define `ADMIN_KYB_DECISIONS=record`.)* Este ADR habilita que el Admin de producción *lea* los expedientes reales. No habilita aprobar, rechazar ni emitir. El rol ni siquiera tiene permiso de `INSERT` en `KybDecision`; concederlo es un paso aparte, con su propia aprobación.
- `queuesPassportIssuance` sigue en `false`.
- Las reglas de maker-checker, la auditoría de la lectura de cada expediente y el enmascarado del RUC quedan igual. La lista de casos y la de empresas (razón social y últimos 4 dígitos del RUC) no se auditan hoy.
- La web no cambia de base ni de rol.

### Controles en el código

1. **Chequeo de arranque** (`apps/admin/src/lib/database-target.ts`, llamado desde `src/instrumentation.ts`). En Vercel Production el Admin se niega a iniciar si:
   - falta `ADMIN_DATABASE_HOST` o las dos cadenas de conexión no apuntan a ese host;
   - el host es uno de los endpoints de `fondealo-preview`, aunque esté fijado por error;
   - el usuario de la conexión no es `fondealo_admin` (por ejemplo, el dueño de la base).
2. **Sin sesiones en la base equivocada.** La autenticación del Admin (`createAdminAuth`) aplica el mismo chequeo: si falla, el personal no puede iniciar sesión aunque `instrumentation.ts` no se hubiera ejecutado. El chequeo también rechaza parámetros de URL que podrían redirigir la conexión (`host`, `options`, `user`) y falla en cerrado si Vercel no informa `VERCEL_ENV`.
3. **Lector de expedientes en producción.** Solo se abre con `ADMIN_KYB_DATA_SOURCE=database`, en Vercel Production, sin modo de operador, con origen https público y con el chequeo anterior en verde. Una vista previa de Vercel nunca lee expedientes reales.

## Análisis de riesgo

| Riesgo | Antes | Con este ADR | Mitigación |
| --- | --- | --- | --- |
| Solicitudes reales sin revisor | Presente | Resuelto | — |
| El Admin de producción comparte base con vistas previas | Presente | Resuelto | Chequeo de arranque |
| Un fallo del Admin (XSS, SSRF, credencial filtrada) alcanza datos de clientes | Bajo: su base no tenía datos de clientes | **Sube**: el Admin ahora lee KYB real | Rol de solo lectura sobre KYB; sin acceso a wallets ni al libro contable; MFA obligatorio; se audita la lectura de cada expediente; RUC enmascarado |
| Un fallo de la web alcanza las cuentas del personal | No aplicaba | **Nuevo**: la web se conecta como dueño de la base, que puede leer las tablas `Admin*` | Ver "Deuda que queda" |
| Una migración rompe el Admin | Bajo | Medio: comparten esquema y despliegue | Reejecutar el archivo del rol tras cada migración; chequeo `migrate status` antes de desplegar (auditoría P2-10) |
| Agotar conexiones | Dos bases | Una base, dos apps | Ambas usan el pooler de Neon |
| Pérdida del historial del Admin | — | Las 2 cuentas Owner y sus 17 eventos quedan en `fondealo-preview` | Se repite la ceremonia; la base anterior no se borra |
| Error al cambiar la configuración | — | Posible | Rama de respaldo previa; ensayo en rama desechable; vuelta atrás documentada |

### Deuda que queda

- **La web usa el rol dueño.** Es el riesgo residual más importante: un fallo de inyección en la web podría leer contraseñas con hash, secretos TOTP y sesiones del personal. Siguiente paso recomendado: un rol `fondealo_web` sin acceso a las tablas `Admin*`, `StaffMember`, `KybDecision` ni auditoría, y dejar `neondb_owner` solo para migraciones.
- **Permisos más amplios que el uso actual.** El rol conserva `DELETE` sobre cuentas e invitaciones, `UPDATE` sobre `AdminPerson` y `SELECT` sobre la lista de espera, que el código no usa hoy; y `SELECT` a nivel de tabla en `Business` y `KybSubmission`, con columnas que el lector no pide. Se afinan con permisos por columna cuando el Admin deje de cambiar.
- **Trabajos internos del Admin.** El indexador de Stellar y la emisión de Passport escriben en tablas que este rol no puede escribir. Si un programador externo los llama con sus tokens, fallarán con error. Confirmar antes del cambio que `INDEXER_CRON_TOKEN`, `INDEXER_REBUILD_TOKEN` e `ISSUANCE_CRON_TOKEN` no están definidos en Production.
- **Datos personales en texto plano** (`Business.taxId`, correo, representante, lista de espera). El rol reduce quién los lee, no cómo se guardan. Entra en el plan de cifrado de la tarea de KYC.
- **Segundo aprobador.** Las dos cuentas Owner son una sola persona; para decidir un caso hará falta otra persona con rol `Approver`.

## Alternativas descartadas

- **Dejar dos bases y copiar las solicitudes al Admin.** Duplica datos personales, no admite claves foráneas y la copia puede quedar desfasada de lo que el cliente envió.
- **Segunda conexión de solo lectura desde el Admin** (como hoy la lista de espera). Sirve para leer, pero `KybDecision` no podría referenciar ni la solicitud ni al personal con integridad.
- **Mover la web a `fondealo-preview`.** Migra datos reales sin necesidad y deja producción en un proyecto creado para vistas previas.
- **Esquemas separados en la misma base.** Aísla mejor, pero exige rehacer el modelo de Prisma y las migraciones. Se puede retomar con el rol `fondealo_web`.

## Consecuencias

- El Admin de producción muestra las solicitudes reales, con datos de clientes de verdad. Aplica la política de privacidad y lo pendiente de revisión legal (Ley 29733): este ADR no resuelve el texto legal.
- Hay que repetir la ceremonia de Owner en la base de producción y volver a registrar el TOTP de las dos cuentas.
- Entre el cambio de variables y la activación de las cuentas nadie puede entrar al Admin.
- `WAITLIST_DATABASE_URL` y el rol `fondealo_waitlist_reader` siguen funcionando. Se pueden retirar después, porque `fondealo_admin` ya puede leer la lista de espera.
- El PR #43 (Didit) puede continuar: sus resultados quedarán en la base que el Admin lee.

## Ejecución

Paso a paso, con verificación y vuelta atrás: `docs/ops/single-production-database-runbook.md`.
