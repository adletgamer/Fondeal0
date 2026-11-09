# Roadmap: verificación (KYC/KYB) e IA/ML

**Fecha:** 2026-11-09 · **Estado:** propuesta para decisión del equipo fundador

Este documento define cómo elegir el proveedor de verificación y en qué orden incorporar IA/ML. Respeta las decisiones ya tomadas:

- [ADR-0010](../adr/0010-kyb-evidence-boundary.md): un resultado de proveedor es evidencia, no una aprobación.
- [ADR-0011](../adr/0011-admin-back-office-and-decision-authority.md): las decisiones las toma una persona con rol en el Admin.
- [Política KYB v1](../kyb/policy-v1.md): revisión manual con nota.

## Punto de partida (verificado en el código)

| Pieza | Hoy |
| --- | --- |
| KYB de empresas | Formulario de intake más revisión manual en el Admin. El adaptador de registros de Perú responde `Unavailable` y la carga de documentos está desactivada. |
| KYC de personas (representante legal, fundadores) | No existe |
| KYC e idoneidad de inversionistas | No existe (auditoría A-3) |
| IA/ML | Ninguna en producción. `docs/architecture.md` excluye explícitamente el "AI scoring" del MVP. |
| Score | Reglas deterministas en el contrato `credit_score` (ADR-0008, `docs/score-spec.md`) |

## Fase 0 — Elegir proveedor (2–3 semanas)

Todavía no se decidió entre Persona, Didit u otro. Propuesta: una prueba comparativa en sandbox con los mismos casos sintéticos, sin datos reales.

### Candidatos

Las cifras son afirmaciones de cada proveedor, consultadas el 2026-11-09, y hay que confirmarlas con ventas o con la documentación vigente.

| Proveedor | Lo que declara | Por confirmar |
| --- | --- | --- |
| **Didit** | Sandbox gratuito con alta propia; 500 verificaciones gratis al mes; KYC completo desde unos US$0,30–0,33; paquete KYB desde US$2,00; página propia de Perú con validación de DNI contra RENIEC ([precios](https://www.didit.me/pricing), [Perú](https://didit.me/solutions/countries/peru/)) | La cobertura real de RENIEC, RUC/SUNAT y SUNARP (beneficiarios finales); dónde se alojan los datos; contrato de encargo de tratamiento |
| **Persona** | Sandbox; programa para startups con verificaciones gratis por un periodo; KYB en planes pagados ([precios](https://withpersona.com/pricing), [startups](https://canary.withpersona.com/startups)) | Su página de startups indica KYB "solo EE. UU." en el plan Essential; la cobertura de documentos y registros peruanos |
| **MetaMap** | Consultas a fuentes de Perú (GovChecks: SUNAT, Migraciones) por API ([docs](https://docs.metamap.com/reference/govchecks-peru)) | Validación de DNI contra RENIEC; precio |
| **Verifik** (complemento) | API de Perú que valida el DNI contra registros de RENIEC ([docs](https://docs.verifik.co/identity/peru/)) | Solo identidad; serviría como segunda fuente |

### Criterios de decisión, con peso

1. **Cobertura de Perú (30 %):**
   - DNI y carné de extranjería, con prueba de vida y coincidencia facial;
   - consulta a RENIEC;
   - RUC y estado ante SUNAT;
   - poderes y beneficiarios finales (SUNARP).
2. **Cumplimiento (25 %):**
   - listas PEP y de sanciones;
   - contrato de encargo de tratamiento compatible con la Ley 29733 y su reglamento;
   - ubicación de los datos y transferencia internacional;
   - plazo de retención configurable.
3. **Integración (20 %):**
   - sandbox con alta propia;
   - webhooks firmados;
   - un flujo hospedado o un SDK web que funcione bien en el móvil;
   - IDs estables para auditoría.
4. **Costo (15 %):** costo por verificación de KYC y de KYB con el volumen del primer año.
5. **Salida (10 %):** exportar los resultados y cambiar de proveedor sin perder la evidencia.

### Protocolo

- **Casos:** 20 sintéticos iguales para cada proveedor: documento válido, vencido, foto de pantalla, selfie que no coincide, RUC inactivo, empresa sin beneficiario declarado, etc.
- **Qué se mide en cada caso:**
  - tasa de aciertos;
  - falsos rechazos;
  - tiempo para el usuario;
  - calidad de los motivos devueltos.
- **Entregable:** un ADR de "proveedor de verificación" con el puntaje y el ganador.

**Recomendación preliminar:** Didit como candidato principal, por su costo, sandbox abierto y página específica de Perú, y Persona como comparación. La decisión sale de la prueba, no de los folletos.

## Fase 1 — Integración del proveedor (4–6 semanas)

- **Un adaptador `IdentityProvider` propio:**
  - métodos `startSession`, `handleWebhook` y `normalizeResult`;
  - el resto del sistema no conoce al proveedor, así que cambiarlo es cambiar el adaptador.
- **Dónde se guardan los resultados:**
  - como `ProviderCheck` y `VerificationAuditEvent`, que ya existen;
  - el estado pasa a "Verificado" solo con la fuente nombrada, como promete la web.
- **Quién se verifica:**
  - el representante legal de cada empresa (KYC);
  - la empresa (KYB);
  - cada inversionista (KYC, más listas PEP y de sanciones).
- **Quién decide:** el Admin, siempre. Un "aprobado" del proveedor llega a la cola de revisión como evidencia y no aprueba nada por sí solo (ADR-0010).
- **Requisitos antes de pasar a producción:**
  - el contrato de encargo de tratamiento firmado;
  - la política de privacidad actualizada, que debe nombrar al proveedor y a Privy;
  - la retención definida.

## Fase 2 — IA que asiste al revisor (después de la Fase 1, 6–8 semanas)

La IA prepara, resume y señala; no aprueba ni rechaza.

| Uso | Qué hace | Qué no hace |
| --- | --- | --- |
| Extracción de documentos | Lee facturas, contratos y estados financieros, y propone los campos del pasaporte con un enlace al documento | No marca el dato como verificado: queda como "declarado" hasta que una fuente o una persona lo confirme |
| Chequeo de consistencia | Señala incoherencias: razón social distinta del RUC, montos que no cuadran entre documentos, fechas imposibles | No rechaza el caso |
| Copiloto del revisor | Resume el caso, lista la evidencia que falta y redacta el pedido de información | No envía nada sin que una persona lo apruebe |
| Preparación de ronda | Ordena tracción y métricas de la startup en el formato que piden los inversionistas | No estima valuaciones ni recomienda invertir |

Salvaguardas obligatorias:

- **Datos:**
  - no se envían datos personales a un modelo sin contrato de tratamiento y sin minimizar (enmascarar DNI y RUC cuando no hagan falta);
  - se registra qué modelo y versión produjo cada sugerencia.
- **Calidad:**
  - un conjunto de evaluación propio, con casos sintéticos y anonimizados;
  - métricas por tipo de documento antes de cada cambio de modelo;
  - toda sugerencia muestra su fuente, y el revisor puede descartarla con un clic.
- **Decisiones:** ninguna decisión automatizada con efectos sobre la persona sin intervención humana, por los derechos de la Ley 29733 frente al tratamiento automatizado y el riesgo de discriminación.

## Fase 3 — Modelos de riesgo (solo con datos reales de resultado)

- **Hasta tener historial:** el score sigue con reglas deterministas y auditables (ADR-0008). Un modelo entrenado sin pagos ni defaults reales solo aprendería ruido.
- **Cuándo pasar a ML:** cuando haya cientos de operaciones con resultado conocido. El modelo vive fuera de la cadena, con versión, explicación por motivos (reason codes), monitoreo de deriva y una revisión de sesgo por segmento.
- **Cómo se publica:** el contrato recibe solo el resultado y la versión del modelo, igual que hoy con las reglas.

## Fase 4 — Idoneidad de inversionistas (antes de abrir el registro)

- **Qué incluye:**
  - KYC de la Fase 1;
  - un cuestionario de perfil y experiencia;
  - evidencia de inversionista calificado cuando corresponda;
  - los límites por inversionista que fije la norma aplicable.
- **Quién lo diseña:** el asesor legal, junto con la ruta regulatoria elegida (auditoría A-7).
- **Requisito para activar:** es condición para encender `NEXT_PUBLIC_INVESTOR_SIGNUP` en producción.

## Hitos y criterios de salida

| Hito | Listo cuando |
| --- | --- |
| H0 Proveedor elegido | ADR firmado, contrato de encargo de tratamiento revisado, cuenta sandbox activa |
| H1 KYC/KYB en Testnet | 20 casos sintéticos pasan de punta a punta y el Admin decide con la evidencia del proveedor |
| H2 KYC en producción | Política de privacidad actualizada, retención aprobada, monitoreo y plan de reversión |
| H3 Copiloto IA | Evaluación propia por encima del umbral acordado y bitácora de sugerencias con modelo y versión |
| H4 Registro de inversionistas | Fases 1 y 4 completas y visto bueno legal |
