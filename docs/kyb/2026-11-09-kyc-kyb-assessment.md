# KYC/KYB para empresas peruanas: diagnóstico y proveedores

**Fecha:** 2026-11-09 · **Rama:** `feat/kyc-didit-sandbox` · **Decisión:** [ADR-0016](../adr/0016-kyc-provider-didit.md) · **Cumplimiento:** [checklist](compliance-checklist.md)

## 1. Diagnóstico

### Lo que ya existe y se reutiliza

| Pieza | Dónde | Uso en este incremento |
| --- | --- | --- |
| Interfaz de proveedor y resultado normalizado, fail-closed (timeout o respuesta mal formada da `Unavailable`) | `apps/web/src/lib/providers/kyb-server.ts` | Didit devuelve el mismo `NormalizedCheck`. Se agregan `ProviderPass` y `ProviderFail`. |
| Solicitud KYB con consentimiento, idempotencia y compromiso con sal | `apps/web/src/lib/actions/kyb.ts`, `KybSubmission` | El `id` de la solicitud es el `vendor_data` opaco que se envía a Didit |
| Evidencia normalizada con clave idempotente única | `ProviderCheck.idempotencyKey` | `didit:<event_id>` deduplica los webhooks repetidos sin modelos nuevos |
| Auditoría append-only sin datos personales | `VerificationAuditEvent` | `ProviderSessionStarted`, `ProviderSessionFailed` y `ProviderResultReceived` |
| La decisión la toma una persona, con separación de funciones, versión de política y huella de evidencia | `apps/admin/src/lib/kyb/*`, `KybDecision` | Sin cambios. El Admin ya muestra cualquier `ProviderCheck` como "Resultado registrado por el proveedor". |
| Fuente `third-party` válida para confirmar un punto de la política | `apps/admin/src/lib/kyb/types.ts`, `policy-v1.md` | El revisor puede marcar "Identidad del representante" con la fuente Didit |
| Patrón de webhook firmado (cuerpo crudo, firma, 401/503) | `apps/web/src/app/api/webhooks/resend` | Se replica para Didit |

**Sin migraciones.** `ProviderCheck.result` es texto libre, así que no hace falta ningún modelo ni proveedor nuevo en la base de datos.

### Lo que faltaba (este PR cubre lo marcado con ✅)

- ✅ **KYC del representante legal** con un proveedor real en sandbox: DNI/CE, prueba de vida y coincidencia facial.
- ✅ **Webhook firmado:**
  - firma V2 y firma sobre el cuerpo crudo, más sus variantes `-Previous` durante la rotación del secreto;
  - ventana de 300 s;
  - deduplicación por `event_id`;
  - solo acepta sesiones que Fondealo inició para esa solicitud.
- ⏳ **RUC y estado** desde una fuente oficial (padrón reducido de SUNAT). Siguiente incremento.
- ⏳ **Facultades del representante** (vigencia de poder en SUNARP). Hoy, revisión manual con nota, permitida solo en Testnet.
- ⏳ **Beneficiarios finales.** Hoy es una declaración. Ojo: el texto del formulario dice "25 % o más", pero la norma peruana usa 10 % (ver el checklist).
- ⏳ **Listas PEP y de sanciones.** Didit puede incluirlas en el workflow; está por activar y medir.
- ⏳ **KYC de inversionistas.** Usará el mismo adaptador cuando se abra el registro (ver el roadmap).

### Riesgos

| Riesgo | Mitigación en el código | Pendiente |
| --- | --- | --- |
| Un "Approved" de Didit se lee como una aprobación KYB | Se guarda como `ProviderPass` (evidencia) y nunca cambia `KybSubmission.status` | Etiquetarlo mejor en el Admin |
| Webhook falsificado o repetido | HMAC con comparación en tiempo constante, ventana de 300 s, `event_id` único y verificación de que la sesión la inició Fondealo | — |
| Eventos de Didit en vivo llegan a un despliegue de prueba, o al revés | Se ignora el evento si `environment` no coincide con `DIDIT_ENVIRONMENT` | — |
| Datos biométricos (dato sensible según la Ley 29733) | Fondealo no guarda nombre, número de documento ni imágenes: solo el estado y el `session_id` | Consentimiento expreso para biometría y contrato de encargo de tratamiento con Didit antes de producción |
| Proveedor caído | El timeout o el error se registran como `ProviderSessionFailed`, el usuario no recibe enlace y nada se aprueba | Monitorear la tasa de fallos |
| Dependencia del proveedor | Todo pasa por el adaptador `didit.ts` y el resultado normalizado | Probar la salida en el ADR |

## 2. Proveedores

Precios publicados por cada proveedor, consultados el 2026-11-09. Son afirmaciones comerciales: hay que confirmarlas por escrito antes de firmar. Los costos son mensuales en US$ y asumen que cada verificación es de una empresa con un representante.

### KYC del representante (DNI/CE, prueba de vida, coincidencia facial)

| Proveedor | Sandbox | Precio | 10 / mes | 100 / mes | Perú |
| --- | --- | --- | --- | --- | --- |
| **Didit** | Sí, con alta propia | 500 verificaciones gratis al mes; luego unos US$0,30–0,33 por KYC completo ([precios](https://www.didit.me/pricing)) | **US$0** | **US$0** | Página de Perú con DNI contra RENIEC ([Perú](https://didit.me/solutions/countries/peru/)); falta probarlo |
| **Persona** (Startup Program) | Sí | Gratis en el programa; las condiciones públicas son contradictorias (hasta 12 meses gratis, o 500 al mes y luego unos US$1) ([startups](https://canary.withpersona.com/startups)) | US$0* | US$0* | Sin confirmar |
| **Veriff** (Essential) | Sí | Unos US$0,80 por verificación, mínimo US$49 al mes ([referencia](https://www.xpay.sh/saas-pricing/veriff/)) | US$49 | US$80 | Sin confirmar |
| **Sumsub** (Basic) | Sí | Unos US$1,35 por verificación, mínimo US$149 al mes ([referencia](https://costbench.com/software/kyc-aml/sumsub/)) | US$149 | US$149 | Sin confirmar |
| **MetaMap** | A pedido | Cotización | — | — | GovChecks de Perú (SUNAT, Migraciones) ([docs](https://docs.metamap.com/reference/govchecks-peru)) |

\* Requiere ser aceptado en el programa.

### KYB (RUC, razón social, estado, representante, beneficiarios finales)

| Fuente | Qué cubre | Precio | 10 / mes | 100 / mes | Comentario |
| --- | --- | --- | --- | --- | --- |
| **Padrón reducido del RUC (SUNAT)** | RUC, razón social, estado (activo), condición (habido) y ubigeo | Descarga oficial gratuita | US$0 | US$0 | Archivo oficial publicado por SUNAT, no scraping. Requiere un proceso que lo importe a una tabla. Siguiente incremento. |
| **Didit KYB** | Datos registrales, beneficiarios finales y listas, según su página | Desde unos US$2,00 por empresa | US$20 | US$200 | Hay que probar la cobertura real de Perú en sandbox. Si la cubre, reemplaza el trabajo manual. |
| **Persona KYB** | Datos registrales | Planes pagados; Essential "solo EE. UU." | — | — | No sirve para Perú hoy |
| **SUNARP (vigencia de poder)** | Facultades vigentes del representante | Pago por certificado vía el servicio de publicidad registral en línea, unos S/ 20–30 cada uno (tasa por confirmar) | ~US$60–80 | ~US$600–800 | Fuente oficial. Mientras no se automatice, la revisión manual con nota solo vale en Testnet. |
| **APIs de terceros "consulta RUC"** | RUC | Variable | — | — | **Descartadas** mientras dependan de scraping del portal de SUNAT (ADR-0010) |
| **RENIEC directo** | DNI | Requiere convenio | — | — | Fuera de alcance; se usa vía el proveedor de KYC |

### AML (sanciones, PEP, monitoreo)

| Opción | Precio | Comentario |
| --- | --- | --- |
| Didit AML (paso dentro del workflow) | Por confirmar si entra en el paquete gratuito | La opción más simple: el resultado llega en el mismo webhook (`aml_screenings`) |
| Sumsub, Veriff, Persona | Incluido en planes Compliance o superiores | Más caro para nuestro volumen |
| Listas públicas (ONU, OFAC) con revisión manual | US$0 | Solo como respaldo; no cubre PEP de Perú |

### Recomendación

Didit para el KYC del representante, más el padrón de SUNAT para el RUC, más la revisión manual de SUNARP en Testnet.

- **Costo:** US$0 al mes con 10 o con 100 verificaciones (sin contar SUNARP si se automatiza).
- **Si Didit KYB no cubre Perú:** a 100 empresas, unos US$200 al mes más.
- **Persona:** queda como alternativa si Didit falla la prueba de los 20 casos del [roadmap](../strategy/2026-11-09-verification-and-ai-roadmap.md).
