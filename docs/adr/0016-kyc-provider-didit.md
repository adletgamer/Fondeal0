# ADR-0016 — Didit para el KYC del representante legal (sandbox)

- **Estado:** Aceptado para sandbox. **No autoriza producción.**
- **Fecha:** 2026-11-09
- **Relacionado:**
  - [ADR-0010](0010-kyb-evidence-boundary.md): la evidencia no es una decisión;
  - [ADR-0011](0011-admin-back-office-and-decision-authority.md): quién decide;
  - [ADR-0015](0015-embedded-wallets-with-privy.md): Privy;
  - [diagnóstico y proveedores](../kyb/2026-11-09-kyc-kyb-assessment.md).

## Decisión

1. **Didit** verifica la identidad del representante legal: DNI/CE, prueba de vida y coincidencia facial, con un flujo hospedado y la API `v3/session`.
2. **Qué viaja a Didit:** el `id` opaco de la `KybSubmission` como `vendor_data`. Nunca el nombre, el DNI ni el RUC.
3. **Qué guarda Fondealo:** solo el estado normalizado, en `ProviderCheck` (`didit:<event_id>`), más la auditoría. No guarda nombres, números de documento, imágenes ni la respuesta completa: esa información queda en Didit y se consulta por `session_id`.
4. **Webhook:**
   - firma `X-Signature-V2`, o `X-Signature` sobre el cuerpo crudo, más las variantes `-Previous`;
   - ventana de 300 s;
   - solo se aceptan resultados de sesiones que Fondealo inició (`ProviderSessionStarted`);
   - se ignoran los eventos de otro entorno (`DIDIT_ENVIRONMENT`).
5. **Un "Approved" de Didit es evidencia** (`ProviderPass`). La decisión KYB sigue siendo humana en el Admin.
6. **Sin configuración no hay verificación:** sin `DIDIT_API_KEY`, `DIDIT_KYC_WORKFLOW_ID` y `DIDIT_WEBHOOK_SECRET`, el botón no aparece y la acción falla de forma segura.

## Por qué Didit

- 500 verificaciones gratis al mes y sandbox con alta propia: cero costo con 10 o 100 empresas.
- Declara validar el DNI contra RENIEC.
- Ofrece KYB y AML en el mismo producto, para crecer sin cambiar de proveedor.
- Persona queda como alternativa: su KYB del plan inicial es solo para EE. UU.

## Condiciones para pasar a producción (todas obligatorias)

1. La prueba de los 20 casos sintéticos con DNI y CE peruanos da resultados aceptables, documentados en el PR que active producción.
2. Contrato de encargo de tratamiento firmado con Didit, que defina:
   - el país donde se alojan los datos;
   - la transferencia internacional;
   - la retención y el borrado;
   - los subencargados;
   - el aviso de incidentes.
3. Consentimiento **expreso** para el tratamiento de datos biométricos (dato sensible, Ley 29733):
   - con su propia versión, registrada antes de abrir la sesión;
   - la política de privacidad nombra a Didit y a Privy.
4. Las obligaciones ante la ANPD revisadas por el asesor legal (ver el [checklist](../kyb/compliance-checklist.md)).
5. Una aplicación **live** de Didit separada de la de sandbox, con:
   - `DIDIT_ENVIRONMENT=live`;
   - secretos solo en Vercel Production;
   - el webhook apuntando a `https://www.fondealo.xyz/api/webhooks/didit`.
6. Monitoreo de la tasa de `ProviderSessionFailed` y de los webhooks rechazados (401), con alerta.
7. El Admin etiqueta los resultados de Didit como "evidencia del proveedor; requiere decisión" y la política KYB sube de versión para aceptar Didit como fuente de "Identidad del representante".

## Consecuencias

- (+) El flujo completo funciona en sandbox (sesión, webhook, evidencia y Admin) sin migraciones ni modelos nuevos.
- (+) Cambiar de proveedor es cambiar `didit.ts`: el resto usa `NormalizedCheck`.
- (−) Las fuentes de RUC (SUNAT), poderes (SUNARP), beneficiarios finales y AML quedan para los siguientes incrementos.
- (−) Para ver el detalle de un caso, el revisor debe abrirlo en la consola de Didit, porque Fondealo no lo copia. Es el precio de no guardar datos biométricos.
