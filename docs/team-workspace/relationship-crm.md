# CRM de relaciones y captación · Team Workspace

## Alcance

`apps/team` contiene el CRM interno para prospectos de Business, Investor, Partner y Community. Es independiente de `apps/admin`: aquí se registran relaciones, actividades, etapas de seguimiento y próximos pasos. No crea cuentas de producto, no modifica KYB, no emite Business Passports ni aprueba verificaciones.

El CRM de relaciones convive con el CRM de reclutamiento de investigación. Sus registros y permisos son distintos aunque compartan sesión, miembros y auditoría del Team Workspace.

## Flujo

```text
Identified → Contacted → Discovery → Qualified → Onboarding
           → Registered → KybInProgress → Active
                                      ↘ ClosedLost
Identified / Contacted / Discovery / Qualified / Onboarding → Disqualified
ClosedLost → Identified (reapertura manual)
```

Las transiciones admitidas están en `apps/team/src/lib/research/workflow.ts`; cada cambio crea un evento histórico y una fila de `TeamAuditEvent` dentro de una transacción del corpus. “Registered”, “KybInProgress” y “Active” son estados manuales del CRM. No son una lectura del estado oficial en `apps/web` o `apps/admin`; la UI lo advierte.

## Vistas

- `/crm`: Overview con prospectos sin contacto registrado, seguimientos vencidos/próximos, reuniones e entrevistas de investigación próximas, y evidencia de investigación pendiente de revisión.
- `/crm/leads`: lista con búsqueda, segmento, país, etapa, responsable y vista de archivados.
- `/crm/pipeline`: tablero por etapas; se puede mover mediante drag-and-drop o selector accesible por teclado.
- `/crm/follow-ups`: acciones vencidas y próximas.
- `/crm/reports`: conversión por segmento, fuentes y actividad por miembro.
- `/crm/leads/[id]`: ficha, campos editables, historial append-only, cambio de etapa, actividad, contacto privado, archivo/restauración.

La lista y cada columna de pipeline están limitadas a 100 y 500 registros, respectivamente; el UI indica cuando existe truncamiento. El Overview calcula métricas en PostgreSQL. La conversión del periodo de 30 días cuenta los prospectos creados en ese periodo que alcanzaron cada etapa según sus eventos de historial; la actividad cuenta eventos del mismo periodo. Cero registros produce cero métricas, no ejemplos.

## Datos y privacidad

- `CrmLead`, `CrmLeadActivity` y `TeamAuditEvent` viven en la base aislada de investigación/CRM.
- `CrmLeadContact` vive en la base separada de contactos. La relación entre bases usa un `contactRef` opaco, sin foreign key distribuida.
- Correo, teléfono y nombre de una persona no se copian al corpus ni a métricas. Las notas y resúmenes bloquean patrones comunes de correo, teléfono y números identificadores; esto es una validación heurística, no anonimización garantizada.
- Leer un contacto deja un evento de auditoría y tiene rate limit. Actividades de llamada, correo o reunión se rechazan cuando el contacto tiene `doNotContact=true`. El sistema nunca envía comunicaciones.
- El archivo es reversible: conserva historia/auditoría y puede restaurarlo Owner o ResearchLead. Las actividades no se editan ni eliminan desde el producto.
- No se implementan calendarios, email, importación, sincronización de Admin, enriquecimiento externo ni scoring automático.

## Roles

| Rol | CRM de relaciones |
|---|---|
| Owner | Lectura/escritura, asignación, contacto, archivo/restauración y auditoría. |
| ResearchLead | Mismos permisos de CRM que Owner; no administra Owner/membresía del sistema fuera del RBAC existente. |
| Researcher | Crea prospectos y modifica solo los asignados; puede leer/editar su contacto y registrar actividad; no asigna, archiva ni restaura. |
| Viewer | Solo lectura de fichas/listas; sin acceso a nombres/canales de contacto ni mutaciones. |

Los permisos se vuelven a verificar en Server Actions y queries de página; el cliente no decide la autorización.

## Migraciones y operación

Se agregan migraciones aditivas independientes:

- `packages/research-db/prisma/research/migrations/20261105160000_relationship_crm`
- `packages/research-db/prisma/contact/migrations/20261105160000_relationship_crm`

Requieren las dos bases aisladas, con credenciales distintas, conforme a `architecture-and-operations.md`. No apuntar a `DATABASE_URL`, Admin, KYB ni Production. No se aplicó ninguna migración durante el desarrollo de este cambio.

Validación local sin conectar bases:

```bash
pnpm --filter @fondealo/research-db db:validate
pnpm --filter @fondealo/research-db db:generate
pnpm --filter @fondealo/research-db test
pnpm --filter @fondealo/team typecheck
pnpm --filter @fondealo/team lint
pnpm --filter @fondealo/team test
pnpm --filter @fondealo/team build
```

La validación de Prisma y la generación del cliente no prueban la aplicación de SQL en PostgreSQL. El daemon local de Docker no estaba disponible durante esta revisión, así que falta aplicar ambas migraciones en dos bases PostgreSQL desechables de QA y comprobar allí la separación, rollback/recuperación y el flujo real con Privy.

## Pendientes antes de uso con prospectos reales

1. Aplicar las migraciones solo a bases nuevas de Development/Preview verificadas; completar integración con PostgreSQL aislado.
2. Configurar Privy Team y probar login, invitación, roles, suspensión y protección de Preview.
3. Aprobar política de retención y borrado para contactos/backups.
4. Confirmar criterios para estados manuales `Registered`, `KYB in progress` y `Active`, y decidir si más adelante se conectarán a estados autoritativos mediante una lectura controlada.
5. Probar UX responsive con usuarios internos y revisar tasas/embudos antes de interpretar datos como demanda o conversión comercial.
