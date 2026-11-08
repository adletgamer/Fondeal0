# Lista de espera: registro, correo de bienvenida y Admin

## Por qué no llegaba el correo ni se veía en Admin (2026-11-08)
1. **No existía envío de correo.** La web guardaba la fila `WaitlistEntry` y nada más.
2. **Admin no tenía sección de lista de espera.**
3. **Las dos aplicaciones usan bases distintas.** La web de Production (`fondealo`) escribe en el proyecto Neon `neon-purple-diamond` (`misty-field-27061605`, rama `main`). Admin Production (`fondealo-admin-preview`) usa `fondealo-preview` (`autumn-lab-33816197`), que para la web es la base de **Preview**. Aunque Admin tuviera la pantalla, no vería los registros reales.

Hallazgos adicionales:
- La base de la web de Production va **por detrás de `main`**: tenía 6 migraciones aplicadas y le faltan las posteriores a `waitlist_entry`.
- `WAITLIST_IP_SECRET` no está definido en la web de Production, así que **el límite de frecuencia por IP está apagado**.

## Arquitectura
```
Visitante → formulario (web) → joinWaitlist (servidor)
  → una transacción: WaitlistEntry + WaitlistEmail(Pending)
  → después de responder: deliverWelcomeEmail → Resend (clave de idempotencia)
      ↳ cron diario /api/internal/waitlist-email reintenta los pendientes
  → webhook /api/webhooks/resend (firmado) → Delivered / Bounced
Admin /waitlist → conexión de solo lectura (WAITLIST_DATABASE_URL, rol con SELECT en 2 tablas)
```
- La lista de espera sigue separada de Business, KYB y Passport. Admin no copia ni importa datos.
- `Sent` = aceptado por Resend. Solo el webhook marca `Delivered` o `Bounced`. Enviar el correo no verifica la dirección.
- Un correo ya registrado recibe la misma respuesta y **no** recibe otro correo.
- Reintentos: 1 min, 5 min, 30 min, 2 h y 12 h, con la misma clave de idempotencia (Resend la guarda 24 h). Errores 4xx distintos de 429 fallan sin reintento.
- Permiso `waitlist.read`: solo Owner. Cada consulta lo vuelve a comprobar en el servidor y las vistas quedan en `AdminAuthAudit` (`waitlist.list.viewed`, `waitlist.entry.viewed`) sin guardar lo buscado.

## Variables
**Web (`fondealo`, Production)**
| Variable | Valor |
|---|---|
| `WAITLIST_RESEND_API_KEY` | clave de Resend de solo envío |
| `WAITLIST_EMAIL_FROM` | `Alejandra \| Fondealo <alejandracatacora@fondealo.xyz>` |
| `WAITLIST_EMAIL_REPLY_TO` | `alejandracatacora@fondealo.xyz` (confirmar que ese buzón recibe correo) |
| `RESEND_WEBHOOK_SECRET` | `whsec_…` del webhook creado en Resend |
| `CRON_SECRET` | secreto aleatorio; Vercel lo envía al cron |
| `WAITLIST_IP_SECRET` | secreto aleatorio; activa el límite de frecuencia |

**Admin (`fondealo-admin-preview`, Production)**
| Variable | Valor |
|---|---|
| `WAITLIST_DATABASE_URL` | cadena del rol `fondealo_waitlist_reader` hacia la base de la web |

## Despliegue (en orden; cada paso requiere aprobación)
1. **Respaldo**: crear una rama Neon desde `misty-field-27061605/main` (`backup-before-waitlist-AAAA-MM-DD`).
2. **Ensayo**: en otra rama desechable, `prisma migrate deploy`, probar y borrarla (hecho el 2026-11-08 en `qa-waitlist-e2e`).
3. **Migraciones**: `prisma migrate deploy` contra la base de la web de Production. Aplica las migraciones pendientes de `main` y `20261108000000_waitlist_contact_and_welcome_email` (solo añade columnas, una tabla y un enum).
4. **Rol de lectura** en esa base (como propietario):
   ```sql
   CREATE ROLE fondealo_waitlist_reader LOGIN PASSWORD '<aleatoria>' NOSUPERUSER NOCREATEDB NOCREATEROLE NOINHERIT;
   GRANT CONNECT ON DATABASE neondb TO fondealo_waitlist_reader;
   GRANT USAGE ON SCHEMA public TO fondealo_waitlist_reader;
   GRANT SELECT ON "WaitlistEntry", "WaitlistEmail" TO fondealo_waitlist_reader;
   ```
5. **Webhook en Resend**: `https://fondealo.xyz/api/webhooks/resend`, eventos `email.delivered` y `email.bounced`; copiar el secreto.
6. **Variables** de la tabla anterior en ambos proyectos.
7. **Desplegar** web y Admin desde `main` después del merge.
8. **Comprobar el cron** `/api/internal/waitlist-email` en Vercel → Settings → Cron Jobs. Si no aparece, el directorio raíz del proyecto no es `apps/web`.

## Recuperación
- Las migraciones solo añaden; para volver atrás basta desplegar la versión anterior (las columnas nuevas se ignoran).
- Restaurar desde la rama de respaldo si algo saliera mal con los datos.
- Apagar el envío: borrar `WAITLIST_RESEND_API_KEY`. Los correos quedan `Pending` y salen cuando vuelva.
- Apagar Admin `/waitlist`: borrar `WAITLIST_DATABASE_URL` (la página muestra "no configurada").

## Lista de aceptación
- [ ] Registro de prueba con `delivered+…@resend.dev` en Production: fila con `fullName` y correo `Sent` → `Delivered`.
- [ ] El mismo correo otra vez: misma pantalla de gracias y ningún correo nuevo.
- [ ] Admin `/waitlist` como Owner: aparece con nombre, empresa, perfil, país, entrevista y estado del correo.
- [ ] Un Reviewer/Approver no ve la sección (404) ni puede leerla.
- [ ] Ninguna fila nueva en Business, KybSubmission ni Passport.
- [ ] `pnpm --filter @fondealo/admin qa:waitlist-reader` con `WAITLIST_DATABASE_URL` y `QA_WAITLIST_EMAIL`.
- [ ] Borrar el registro de prueba.
