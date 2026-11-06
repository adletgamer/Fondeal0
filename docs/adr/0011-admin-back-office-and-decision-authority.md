# ADR-0011: Back-office Admin, autenticación y autoridad de decisiones

**Estado:** Aprobado para implementación, 2026-11-05. Sustituye la propuesta de Privy para el personal de Admin del ADR original (2026-10-22). El incremento 03 implementa el núcleo de autenticación en una rama aislada; no autoriza decisiones KYB reales y no cambia contratos ni despliegues.

## Contexto y hechos comprobados

`apps/web` mantiene Privy para usuarios y wallets. `apps/admin` necesita acceso privado con correo, contraseña y TOTP obligatorio, sin Privy. `apps/team` es secundario y su CRM permanece fuera de este incremento. El back-office debe autenticar personal, autorizar cada operación en el servidor y separar la decisión KYB de las claves que operan en Soroban.

En `main` (`c86c147`), `apps/admin/src/lib/auth/staff.ts` concede una identidad ficticia `preview-approver` cuando `previewEnabled()` es verdadero. `getStaffSession()` no verifica una sesión real. `apps/admin/src/middleware.ts` abre Preview y, en otro caso, comprueba solo que existe una cookie. `apps/admin/src/lib/data.ts` lee expedientes de fixtures; el panel de decisiones simula cambios locales. Nada de ello habilita uso con datos empresariales reales.

`packages/database/prisma/schema.prisma` define `StaffMember` con `privyUserId` obligatorio, roles `Reviewer`, `Approver`, `Admin` y estados `Active`, `Suspended`, `Revoked`. `KybDecision` referencia `StaffMember`. No hay identidad humana diferenciada de sus cuentas. La migración `20261022000000_staff_and_kyb_decisions` protege decisiones y auditoría contra cambios, pero `KybDecision_maker_checker` compara IDs de cuenta, admite preparador nulo y exceptúa `separationMode = 'solo'`. Dos cuentas de una persona podrían eludir esa restricción. Los endpoints `apps/admin/src/app/api/internal/*` usan tokens de servicio propios y deben permanecer separados de las sesiones humanas. No se inspeccionó ninguna base alojada en esta fase.

## Límites de autoridad

| Plano | Autoridad y límite |
| --- | --- |
| `apps/web` | Identidad de clientes y wallets con Privy. Sin sesión ni permisos de Admin. |
| `apps/admin` | Personal, revisión y decisiones KYB. Aplicación, dominio, cookies, secretos y permisos propios. |
| Issuer y keeper | Operaciones de contratos desde workers con claves por rol y entorno, fuera del navegador y del back-office. |
| Admin de contratos | Rotación, pausa y control privilegiado con custodia Stellar separada; nunca en la UI. |

Una aprobación KYB no es aprobación de underwriting ni emisión on-chain. Se conserva `canRequestFinancing()` y la separación de decisiones. Iniciar sesión en Admin no confiere autoridad de firma.

## Biblioteca y alternativas

**Elección propuesta: Better Auth**, con integración oficial Next.js, adaptador Prisma, sesiones persistidas y plugin oficial TOTP. La implementación fijará versiones tras probar compatibilidad con Next.js 15, React 19 y Prisma 6 (`^6.2.0`) usados aquí. La contraseña se almacenará con **Argon2id** mediante un proveedor mantenido compatible (por ejemplo, `@node-rs/argon2`) y el punto de extensión de hash de la biblioteca. No se implementará un protocolo propio. Better Auth administrará credenciales, sesiones, TOTP y códigos de respaldo; Fondealo administrará permisos, bootstrap, auditoría y separación de personas.

| Alternativa | Motivo |
| --- | --- |
| Better Auth + Prisma + 2FA | Cubre el flujo requerido mediante módulos documentados y sesiones revocables. Requiere prueba de compatibilidad y revisión del DDL en Development. |
| Auth.js Credentials | La documentación deja almacenamiento de contraseñas, recuperación y 2FA a la aplicación; aumenta el código sensible propio. |
| Privy para Admin | Contradice la decisión de tener autenticación convencional independiente. Se conserva en `apps/web`. |
| Criptografía de autenticación propia | Riesgo innecesario en sesiones, MFA y recuperación. |

Fuentes oficiales: [Prisma](https://better-auth.com/docs/adapters/prisma), [Next.js](https://better-auth.com/docs/integrations/next), [contraseñas](https://better-auth.com/docs/authentication/email-password), [TOTP](https://better-auth.com/docs/plugins/2fa), [rate limiting](https://better-auth.com/docs/concepts/rate-limit), [seguridad](https://better-auth.com/docs/reference/security) y [Auth.js Credentials](https://authjs.dev/getting-started/providers/credentials). La compatibilidad de las versiones fijadas se comprobó en Development local durante el incremento 03.

## Identidad humana, cuentas y permisos

Una **persona** es el sujeto de separación de funciones; una **cuenta** es un acceso con correo, contraseña y TOTP. Las dos cuentas Owner iniciales son de **la misma persona** y tendrán un identificador interno de persona compartido. El correo es credencial y canal de contacto, nunca prueba de dos personas ni clave de autorización.

Cada usuario de auth se enlaza a `StaffMember`; cada `StaffMember` se enlaza a una persona interna estable. Las decisiones históricas conservan las referencias a `StaffMember`. La asignación de persona no puede modificarse retroactivamente para alterar la autoría. La autorización consulta cuenta y persona activas, roles actuales y permiso. Revocar una cuenta revoca sus sesiones; suspender a la persona bloquea todas sus cuentas. No hay registro público de Owner.

| Rol | Permisos |
| --- | --- |
| Owner | Reviewer + Approver + Admin; no puede modificar su propio acceso ni aprobar trabajo preparado por otra cuenta de su misma persona. |
| Reviewer | Leer, reclamar, solicitar información y revelar identificador tributario completo con justificación y auditoría. |
| Approver | Reviewer + aprobar, rechazar y reabrir, bajo política KYB y maker-checker. |
| Admin | Gestionar personal y permisos; sin lectura de expedientes ni decisiones salvo que tenga otro rol. |

Se conservan `Active`, `Suspended` y `Revoked`; solo `Active` obtiene acceso. Se cuentan administradores independientes por **persona**. Nadie cambia sus propios roles o estado. La última persona con administración no se deshabilita sin un procedimiento externo de recuperación.

**Maker-checker:** la persona preparadora no puede aprobar o rechazar el mismo expediente desde ninguna de sus cuentas. La operación se revalida en una transacción con protección de concurrencia y una restricción o trigger de base de datos basado en persona. Para decisiones finales `enforced`, el preparador no puede ser nulo. Los IDs de actor y preparador se conservan de forma inmutable. El `CHECK` actual por cuenta es insuficiente. Las dos cuentas Owner no satisfacen el requisito de dos personas: hasta incorporar otra persona autorizada, las decisiones reales sujetas a maker-checker permanecen bloqueadas. `solo` se limita a pruebas aisladas con datos ficticios y rotulación visible, nunca a decisiones reales.

Se conservan las políticas KYB versionadas, `validateDecision` ejecutado en servidor, decisiones y auditoría append-only, razones, checklist con fuentes, `evidenceSnapshotHash` y expiración. La evidencia y el salt de compromiso permanecen fuera de la cadena.

## Bootstrap y flujo de acceso

1. **Inicialización única:** una herramienta de operador, fuera del registro público y con configuración externa, actúa solo si no existe Owner activo. En una transacción crea una persona y dos cuentas Owner pendientes para los correos autorizados, deja marca consumida y audita el evento. No genera contraseñas predeterminadas ni imprime correos, tokens o secretos en logs.
2. **Activación:** cada cuenta recibe un enlace aleatorio de un solo uso, almacenado como hash, de corta duración y ligado a su correo preautorizado. La titular confirma control del correo, define contraseña y registra TOTP. La app permanece cerrada hasta verificar el primer código. Los códigos de recuperación se muestran una vez y se almacenan protegidos por la biblioteca. La entrega requiere canal seguro y auditable.
3. **Login:** correo y contraseña, seguidos de TOTP o un código de respaldo de un solo uso. Los errores son genéricos. Solo al completar el segundo factor se emite sesión. No hay bypass por Preview/Testnet ni dispositivo confiable que omita MFA.
4. **Operación:** cada página privada, Server Action y API humana comprueba sesión válida, cuenta y persona activas, rol y permiso específico en servidor. Decisiones KYB, cambios de acceso y revelaciones tributarias requieren MFA reciente y nueva validación de política. El middleware redirige y añade cabeceras; no es autoridad. Cron y workers verifican sus propios tokens sin adquirir identidad humana ni sufrir redirección a `/sign-in`.
5. **Salida y cambio:** logout revoca sesión. Suspensión, revocación, cambio de contraseña, recuperación de MFA y cambios de roles invalidan las sesiones afectadas. No se confían permisos antiguos guardados en la cookie.

## Sesiones y defensas

Sesiones opacas aleatorias y persistidas en PostgreSQL, con almacenamiento de token protegido según la biblioteca. Cookie exclusiva del dominio Admin: `HttpOnly`, `Secure`, `SameSite=Strict`, `Path=/`, sin `Domain`, con prefijo `__Host-` donde aplique. Ningún token de Web o Team es válido aquí; no usar `localStorage`. Valores iniciales para validar operativamente: 15 minutos de inactividad, 8 horas absolutos y MFA renovado durante los últimos 10 minutos para actos sensibles. La renovación no extiende el límite absoluto. Deben existir revocación individual y global.

Protección CSRF con origen confiable explícito y mecanismos de la biblioteca; ninguna mutación por GET. Límites distribuidos por IP y cuenta para login, TOTP, activación, reset y códigos de respaldo; también para Server Actions sensibles. No depender solo de memoria de una instancia ni del rate limit que la biblioteca aplica a sus propios endpoints. Conservar `no-store`, `noindex`, CSP y bloqueo de framing. Nunca registrar contraseñas, tokens, secretos TOTP, documentos KYB ni PII en errores o auditoría.

## Recuperación y suspensión

- **Contraseña:** token de restablecimiento único, corto y almacenado como hash. Cambia contraseña e invalida sesiones, pero no desactiva TOTP ni inicia sesión. El siguiente login exige MFA.
- **TOTP perdido:** contraseña más código de respaldo de un solo uso; registrar nuevo TOTP, invalidar códigos anteriores y revocar otras sesiones. Regenerar códigos requiere MFA reciente; mostrarlos una sola vez.
- **Sin TOTP ni códigos:** bloqueo y recuperación manual con verificación fuera de banda, motivo auditable, espera y aprobación de **otra persona independiente**. Una cuenta Owner no puede recuperar unilateralmente la otra. Antes de Production debe designarse un custodio humano independiente; sin él, no hay bypass de emergencia en la app.
- **Suspensión:** invalida todas las sesiones de la persona. Reactivación y cambios de factor quedan auditados y requieren permiso independiente. Intentos anómalos provocan bloqueo progresivo y alerta.

## Modelo de amenazas

| Amenaza | Control y prueba pendiente |
| --- | --- |
| Credenciales filtradas y fuerza bruta | Argon2id, límites distribuidos, TOTP; probar bloqueo y enumeración. |
| Toma del correo | El correo no desactiva MFA; probar reset y activación de un solo uso. |
| Robo de cookie y CSRF | Cookie aislada, revocable y protegida, origen validado; probar replay y CSRF. |
| Dos cuentas de una persona | `personId` estable y maker-checker por persona; probar ambas cuentas Owner. |
| Preview o ruta directa sin auth | Retirar identidad ficticia; probar todas las rutas, Server Actions y APIs. |
| Cambio de rol con sesión antigua | Permisos vigentes por operación e invalidación de sesiones; probar concurrencia. |
| Secretos MFA y tokens en logs/base | Cifrado de secreto TOTP, hash de tokens, claves fuera del repo, redacción y rotación. |
| Worker confundido con usuario | Autenticación de servicio separada; probar 401/403 sin redirección. |
| Historial KYB huérfano | Preservar IDs y FKs de `StaffMember`, decisiones y triggers append-only. |

## Migraciones necesarias: diseño, no ejecución

1. Crear las tablas que exija la versión fijada de Better Auth para usuario Admin, credencial, sesión, verificación y TOTP/códigos con nombres o esquema exclusivos de Admin para evitar colisiones con `apps/web`. Revisar el DDL generado. Auth y `StaffMember` deben compartir frontera transaccional para autorización y auditoría; el acceso a datos empresariales se define en Prompt 06.
2. Agregar identidad humana y vínculos aditivos de `StaffMember` a persona y usuario de auth. Hacer `privyUserId` nullable durante la transición y eliminarlo solo tras verificar el corte. Nunca reutilizarlo como identidad Admin ni reescribir decisiones históricas. Inspeccionar filas existentes antes del backfill.
3. Añadir estado de invitación/bootstrap, expiraciones y auditoría de login, MFA y recuperación. El formato de credenciales y MFA lo determina la biblioteca; no diseñar criptografía propia.
4. Endurecer maker-checker a nivel persona, exigir preparador en decisiones finales `enforced` y proteger la asociación persona-cuenta contra cambios retroactivos. Probar dos cuentas de una persona y dos personas distintas. Mantener `KybDecision` y `StaffAuditEvent` append-only.
5. Generar y probar migraciones únicamente en PostgreSQL Development aislado en Prompt 03, con plan de rollback. Ninguna migración se aplica durante este Prompt 02.

## Plan y puertas de salida

| Fase | Trabajo | Evidencia para continuar |
| --- | --- | --- |
| 02 (completada) | Arquitectura y ADR | Aprobación del diseño, en particular biblioteca, identidad humana, recuperación y maker-checker. |
| 03 (completada en Development local) | Auth, MFA, sesiones, bootstrap y migraciones aisladas | Login, TOTP, recuperación, revocación y dos cuentas/una persona probados. KYB deshabilitado. |
| 04 (implementada; QA parcial en Neon aislado) | Integrar rutas y roles; retirar bypass | Acceso directo anónimo, Owner y matriz de roles probados con fixtures rotulados detrás de auth. |
| 05 (QA local aprobado; despliegue bloqueado) | QA independiente | Auth, roles, auditoría, límites distribuidos y build probados en Neon aislado. Faltan correo real, IP confiable y CSRF de acciones sensibles en despliegue. |
| 06 | Datos KYB reales de solo lectura en Development identificado | Aislamiento, respaldo, esquema y permisos comprobados; sin decisiones ni emisión. |

Quedan fuera el CRM de `apps/team`, emisión automática, contratos Soroban, marketplace y Production. Las credenciales de firmantes nunca se derivan de una cuenta Owner.

**Nota de implementación del incremento 03:** se fijaron Better Auth `1.7.18`, su adaptador Prisma `1.7.18` y Argon2id; la migración `20261105000000_admin_auth_foundation` es aditiva. La CLI de bootstrap exige un origen Admin local y una base Development local o una rama Neon QA fijada explícitamente. El correo se entrega mediante un proveedor configurado fuera del repositorio. La interfaz de login, la integración de todas las rutas y la eliminación de la identidad ficticia Preview pertenecen al incremento 04. El procedimiento y los límites de QA están en [Admin auth Development](../ops/admin-auth-development.md).

**Nota del incremento 04:** se integraron páginas y acciones con sesión Better Auth, permisos de `StaffMember`, MFA y la identidad humana; Preview ya no concede un actor ficticio. Las invitaciones y cambios de acceso se limitan a Development local o Neon QA aislado. Véase [integración de acceso](../ops/admin-auth-integration.md). El [gate 05](../ops/admin-auth-qa-gate.md) documenta las pruebas realizadas y los bloqueos restantes.

## Continuidad KYB y Passport

El back-office decide; no publica documentos KYB en Stellar. Una credencial KYB on-chain contiene tipo, issuer, estado, tiempos y compromiso con salt fuera de la cadena. El compromiso incluye ID de decisión, versión de política, `evidenceSnapshotHash` y vigencia. [ADR-0012](0012-contract-initialization-roles-and-funds-safety.md) define expiración y renovación. Un registro aceptado por el sistema no equivale a verificación independiente sin completar la política autorizada. La cola y reconciliación de emisión son separadas; una fila en PostgreSQL no prueba emisión confirmada. La [política KYB v1](../kyb/policy-v1.md) conserva sus decisiones pendientes.
