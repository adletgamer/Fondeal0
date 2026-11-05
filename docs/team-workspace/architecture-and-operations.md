# Workspace interno Team · Arquitectura y operación

**Estado:** Team-01, Team-02 y Team-03 (CRM de relaciones/captación) implementados en ramas de revisión apiladas; no están desplegados y no se han aplicado migraciones.
**Objetivo:** una app privada de investigación de producto dentro del monorepo, sin usar identidades ni permisos de Admin.

## Mapa de componentes

```text
Navegador de miembro
  └─ apps/team (Next.js App Router; interfaz en español)
      ├─ Privy app ID exclusivo de Team (login email)
      ├─ Server Actions: validan origen, verifican access token y vuelven a leer TeamMember/RBAC
      ├─ API export: sesión y permiso export.create; sin contacto identificable
      └─ @fondealo/research-db
          ├─ Prisma client Research → base de corpus
          │   TeamMember/RBAC, estudios, participantes, sesiones, consentimiento,
          │   actividad, evidencia, hallazgos, revisiones, auditoría, sprint/riesgos
          └─ Prisma client Contact → base/cuenta separada de contactos
              nombre/correo/teléfono, preferencia no contactar, retención

apps/web → identidad de usuarios externos y Business/Investor
apps/admin → operaciones KYB/underwriting/issuer/keeper
apps/team → identidad allowlist independiente y solo datos de discovery
```

Team no importa `@fondealo/database` ni usa `DATABASE_URL` del producto. No consulta entidades, tablas o evidencias KYB. `privyUserId` solo enlaza una cuenta interna; las autorizaciones provienen de filas activas y roles en Research DB, nunca del cliente ni del correo por sí solo. La app Privy debe tener un `appId` distinto al público y al Admin.

## Roles y límites

| Rol | Permisos resumidos |
|---|---|
| Owner | Administrar miembros/invitaciones, leer y escribir discovery, revisar hallazgos, aprobar evidencia de sprint, exportar y gestionar riesgos. No puede cambiar su propia membresía desde este flujo. |
| ResearchLead | Gestionar estudio, asignaciones y revisión; acceso al corpus/contacto autorizado; sin gestión de Owner. |
| Researcher | Crear y mantener participantes asignados; leer/guardar contacto de sus asignados; crear sesiones/evidencias/hallazgos; no asignar ni aprobar sus propios hallazgos/evidencias. |
| Viewer | Lectura del corpus, sin mutaciones, exportaciones o lectura de contacto. |

La lectura de un registro individual verifica asignación. Las listas/queries restringen Researchers a asignados. Exportación solo Owner/ResearchLead, limitada a 5,000 filas, CSV con mitigación de fórmulas y sin columnas de contacto. Leer un contacto genera evento de auditoría. Suspensión/revocación se verifica en cada sesión y bloquea acceso en la siguiente solicitud.

## Flujos protegidos

- Sesión: Privy access token via HttpOnly cookie Secure en producción, SameSite=Strict, `__Host-`, path `/`, caducidad local de 1 hora. Cada lectura server-side vuelve a verificar token con la app Privy de Team y resuelve miembro activo. Middleware revisa presencia de cookie solo como UX y no concede acceso.
- Alta inicial: `TEAM_BOOTSTRAP_OWNER_PRIVY_USER_ID` permite crear el primer Owner solo si la tabla de miembros está vacía. Después de la creación, quitar la variable del entorno; no usar identidad `preview-approver` ni cuentas fixture.
- Invitaciones: Owner crea URL HTTPS; token aleatorio no aparece en DB (se guarda SHA-256), se entrega una sola vez, expira en 48 horas y se consume atómicamente. El usuario debe autenticar con el correo verificado invitado. El token se transporta como fragmento `#invite=` para que no llegue en la petición HTTP. No hay envío automático de correo.
- CSRF: Server Actions de Next más comprobación same-origin de Origin/Host. El endpoint GET de export no permite mutaciones de investigación; exige cookie verificada, RBAC y límite de frecuencia.
- Rate limit: contadores de hora UTC por miembro/acción mediante upsert atómico en Postgres; límites definidos para invitaciones, creación de participantes, sesiones, evidencias y exportaciones. Requiere limpieza operativa de ventanas antiguas.
- Estado: entrevistas programadas y completadas son estados separados. Completar exige consentimiento vigente de notas y autorización de grabación si se usó audio. Una sola sesión programada por participante se garantiza con clave única. Cancelación libera la clave y conserva historial.
- Hallazgos: cambios de estado se controlan, las revisiones son append-only por flujo de aplicación, el autor no puede aceptar su hallazgo. “Aceptado” significa revisión interna, no validación científica.
- Contactos: cliente Prisma/URL separado del corpus. Los datos identificables no se exportan ni pasan a la evidencia. La separación de bases reduce superficie de credenciales; no la convierte en almacenamiento cifrado de extremo a extremo.

## Bases de datos y migración

Usar dos bases de datos aisladas (o dos instancias/cuentas con límites equivalentes) y credenciales distintas:

1. Research corpus: URL `RESEARCH_DATABASE_URL`, directa para migraciones `RESEARCH_DATABASE_URL_UNPOOLED`.
2. Research contacts: URL `RESEARCH_CONTACT_DATABASE_URL`, directa para migraciones `RESEARCH_CONTACT_DATABASE_URL_UNPOOLED`.

No apuntar ninguna URL a `apps/web` o al Prisma de KYB. No conceder permisos sobre tablas KYB. Migraciones separadas en `packages/research-db/prisma/research/migrations` y `.../contact/migrations`; ejecutar en bases de desarrollo vacías primero. En este cambio no se aplica migración ni se escriben datos de participantes. Las referencias contacto↔participante cruzan bases, por lo que se validan en la capa de aplicación y no mediante FK distribuida; incluir auditoría/limpieza de referencias huérfanas en operación.

Política de retención no aprobada aún: `ResearchContact.retentionUntil` es solo metadato, no borrado automático. Antes de usar con personas reales, decidir y documentar plazos de audio/notas/contactos, proceso de retiro/eliminación, acceso, backups y propietario de la política. No almacenar grabaciones en estas tablas.

## Vercel Preview

Crear un proyecto Vercel separado desde `adletgamer/Fondeal0`, con Root Directory `apps/team`, framework Next.js, instalación/build según `apps/team/vercel.json`, y activar inclusión de archivos fuera de la raíz del proyecto para que resuelva workspaces compartidos. Configurar las variables siguientes solo en **Preview** con valores de servicios de prueba:

- `NEXT_PUBLIC_TEAM_PRIVY_APP_ID`: App ID del Privy Team dedicado (público, separado).
- `TEAM_PRIVY_APP_SECRET`: secreto server-only de esa app.
- `RESEARCH_DATABASE_URL` y `RESEARCH_DATABASE_URL_UNPOOLED`: corpus de Preview.
- `RESEARCH_CONTACT_DATABASE_URL` y `RESEARCH_CONTACT_DATABASE_URL_UNPOOLED`: contactos de Preview.
- `TEAM_APP_URL`: dominio HTTPS exacto del deployment de Team Preview.
- `TEAM_BOOTSTRAP_OWNER_PRIVY_USER_ID`: usar solo para bootstrap inicial y retirar inmediatamente.

No configurar `DATABASE_URL`, secretos de Admin, signer, keeper ni credenciales KYB. Mantener Vercel Deployment Protection activa cuando esté disponible, pero usar además la autorización de app. La creación del proyecto Vercel/Privy y las bases requiere acceso de operador; este cambio no crea servicios ni inventa credenciales.

## Riesgos y límites conocidos

El módulo CRM de relaciones está descrito en [relationship-crm.md](./relationship-crm.md). Usa nuevos modelos y migraciones para prospectos y actividades en Research DB, y contactos identificables en la base de contactos. No sincroniza estados de negocio con `apps/web`/`apps/admin`; `Registered`, `KYB in progress` y `Active` son etiquetas de seguimiento interno. Las migraciones aún no se han ejecutado en PostgreSQL.

- No se ha probado una sesión Privy real de Team, invitación real o autorización en un deployment: requiere App ID/secret y usuario Owner aprobados.
- Las bases aisladas y migraciones se entregan, pero aún requieren creación por operador y QA allí; no se ha hecho deploy.
- Los filtros regex detectan algunos emails/teléfonos/RUC, pero no garantizan anonimización; revisión humana obligatoria antes de guardar.
- El workspace no implementa gestión/captura de audio ni sincroniza consentimientos con KYB.
- La auditoría es append-only por convención en Server Actions; no tiene trigger DB anti-update como algunas tablas críticas del producto.
- La caducidad del token Privy se vuelve a comprobar en cada request; una expiración provoca redirección al login, y la UX de renovación depende del SDK/configuración de Privy.
- “Publicación registrada” almacena un enlace suministrado por el equipo; no verifica que el contenido esté publicado, quién lo publicó o su alcance.
- Workspace privado no equivale a auditoría certificada ni cumplimiento legal completo.

## QA y pasos antes de Preview

QA ejecutada por incremento: Team-01 pasó lint, typechecks, 4 pruebas de autorización/invitaciones, 4 pruebas de invariantes de esquema, validación Prisma y build. El branch completo Team-01 + Team-02 pasó 13/13 pruebas del app, 4/4 pruebas de Research DB, lint de Team/Research DB, ambos typechecks, `db:validate`, Prettier, `git diff --check` y build optimizado. Prisma generó los clientes usando URLs PostgreSQL locales de marcador; no se conectó a ninguna base. El build termina correctamente con advertencias transitivas de Privy/ox (`@farcaster/mini-app-solana` no resuelta y dependencia dinámica en `ox`).

No se han creado servicios de Preview, ejecutado una sesión real de Privy ni conectado PostgreSQL. No se aplicaron migraciones ni se escribieron datos. Las migraciones incluidas son iniciales y solo para bases vacías. Las pruebas son unitarias: falta QA de integración con PostgreSQL, Privy y Preview.

Antes de crear Preview, preparar dos bases de desarrollo aisladas y ejecutar:

```bash
pnpm --filter @fondealo/research-db db:validate
pnpm --filter @fondealo/research-db db:generate
pnpm --filter @fondealo/research-db db:deploy:research
pnpm --filter @fondealo/research-db db:deploy:contacts
pnpm --filter @fondealo/team typecheck
pnpm --filter @fondealo/team test
pnpm --filter @fondealo/team lint
pnpm --filter @fondealo/team build
```

No ejecutar los dos comandos `db:deploy:*` hasta confirmar que `RESEARCH_DATABASE_URL_UNPOOLED` y `RESEARCH_CONTACT_DATABASE_URL_UNPOOLED` apuntan a bases de desarrollo vacías e independientes. No usar las credenciales de producción o de KYB.
