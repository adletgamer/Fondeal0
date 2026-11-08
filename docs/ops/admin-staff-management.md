# Gestión de personal en el panel alojado

El panel `admin.fondealo.xyz` puede invitar personal y cambiar roles y estados solo cuando se habilita de forma explícita. Sin el interruptor, la página **Personal** es de solo lectura, como antes.

## Cómo se habilita
En Vercel, proyecto `fondealo-admin-preview`, entorno **Production**:

| Variable | Valor |
|---|---|
| `ADMIN_STAFF_MANAGEMENT` | `hosted` |

Después hay que volver a desplegar Production. Para apagarlo, se borra la variable y se vuelve a desplegar.

El código (`staffManagementMode` en `apps/admin/src/lib/auth/staff-management.ts`) solo lo acepta si además:
- el despliegue es de **Vercel Production** (`VERCEL_ENV=production`); los Preview nunca;
- no hay modo de operador (`ADMIN_AUTH_ENV` sin definir);
- `ADMIN_AUTH_URL` es un origen https público sin ruta, puerto ni credenciales;
- `DATABASE_URL` y `DATABASE_URL_UNPOOLED` apuntan a la misma base;
- para invitar, el correo (`ADMIN_RESEND_API_KEY`, `ADMIN_AUTH_FROM_EMAIL`) está configurado.

## Qué sigue protegido
- Solo Owner o Admin activos, con TOTP verificado, pueden gestionar personal.
- Cada acción exige una sesión iniciada hace menos de 10 minutos y tiene límite de frecuencia.
- Se puede invitar y asignar `Reviewer`, `Approver` o `Admin`; nunca `Owner`. Las filas Owner no se editan desde el panel.
- Nadie cambia el acceso de su propia persona: las dos cuentas Owner (una sola persona) no pueden editarse entre sí.
- No se puede dejar sin ninguna persona Admin/Owner activa.
- Cada persona invitada recibe su propia `AdminPerson`: es un humano distinto para maker-checker.
- Cambiar roles o estado cierra las sesiones de esa cuenta.
- Todo queda en `AdminAuthAudit` (`staff.invitation.created`, `staff.invitation.reissued`, `staff.access.changed`, `staff.invitation.delivery_failed`) con `mode: "hosted"`.

## Uso típico: segundo aprobador
1. Iniciar sesión de nuevo (sesión de menos de 10 minutos).
2. **Personal → Invitar**: nombre, correo y rol `Approver`.
3. La persona abre su enlace (1 hora), define contraseña y configura TOTP.
4. En **Personal**, cambiar su estado a `Activo` si quedó pendiente.
