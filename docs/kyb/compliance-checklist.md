# Checklist de cumplimiento: KYC/KYB e inversionistas

**Fecha:** 2026-11-09 · **Estado:** borrador técnico para revisión del asesor legal. No es una opinión legal. Cada punto marcado ⚖️ necesita confirmación de un abogado peruano.

Leyenda: ✅ cubierto en el código · 🟡 parcial · ⬜ pendiente.

## Datos personales (Ley 29733 y su reglamento, DS 016-2024-JUS)

- 🟡 **Consentimiento previo e informado.**
  - Existe para la solicitud KYB (`kyb-intake-v1`) y para la lista de espera.
  - Falta un consentimiento **expreso** y con versión propia para datos biométricos (selfie y coincidencia facial, que son datos sensibles), registrado antes de abrir la sesión de Didit.
- ⬜ **Política de privacidad.**
  - Debe nombrar como encargados a Didit (verificación) y a Privy (wallet y acceso), con sus finalidades.
  - Debe informar la transferencia internacional.
- ⬜ **Contratos de encargo de tratamiento** con Didit y Privy: seguridad, subencargados, retención, borrado, aviso de incidentes y país de alojamiento.
- ⬜ ⚖️ **Obligaciones ante la ANPD** según el reglamento vigente: registro o comunicación del banco de datos y de los flujos transfronterizos, y oficial de datos personales si corresponde.
- ✅ **Minimización.**
  - A Didit viaja un `id` opaco.
  - Fondealo no guarda nombres, números de documento ni imágenes del KYC.
  - El RUC se guarda con un compromiso con sal; lo que se publica en Stellar no revela datos.
- 🟡 **Derechos ARCO** (acceso, rectificación, cancelación, oposición):
  - existe `lib/actions/data-rights.ts`;
  - falta incluir el borrado en Didit (por `session_id`) dentro del procedimiento.
- ⬜ **Decisiones automatizadas:** la verificación no decide sola, porque una persona revisa. Hay que mantenerlo así e informarlo en la política.

## Prevención de lavado de activos (PLAFT)

- ⬜ ⚖️ **¿Fondealo es sujeto obligado hoy?** Con la plataforma actual (sin intermediación ni movimiento de dinero real) probablemente no, pero pasaría a serlo al:
  - operar financiamiento participativo con autorización de la SMV;
  - custodiar o transferir activos virtuales (PSAV, DS 006-2023-JUS y Res. SBS 02648-2024).
- ⬜ **Antes de serlo:**
  - oficial de cumplimiento;
  - manual y código de conducta PLAFT;
  - registro de operaciones;
  - reporte de operaciones sospechosas a la UIF-Perú;
  - capacitación.
- 🟡 **Listas de sanciones (ONU, OFAC) y PEP.** La política KYB las marca como "no obligatorias por ahora". Se vuelven obligatorias al activar el paso AML de Didit, y también para inversionistas.
- ⬜ **Monitoreo continuo:** volver a revisar las listas periódicamente a clientes aprobados, con la vigencia de 365 días ya prevista en la política.

## Beneficiario final (UBO)

- ⬜ ⚖️ **El umbral no coincide.** El formulario dice "25 % o más" (`KYB_DOCUMENTS` en `lib/providers/kyb.ts`). El marco peruano de beneficiario final (DL 1372 y su reglamento) usa **10 %** de participación o control por otros medios. Hay que confirmar y alinear el texto y la política.
- 🟡 Hoy se exige una **declaración** de quién controla la empresa (política v1). Falta una fuente que la verifique:
  - el registro de beneficiario final de SUNAT no es público;
  - opciones: documentos societarios, o Didit KYB si cubre Perú.

## Retención

- ⬜ ⚖️ Hay que definir los plazos por tipo de dato. Hay una tensión:
  - la Ley 29733 pide conservar solo lo necesario;
  - la normativa PLAFT, si aplica, pide conservar los registros de identificación por años.
- 🟡 **Ningún plazo está fijado en el código:** la política v1 lo deja explícitamente a Legal, y se mantiene así hasta tener la decisión.
- ⬜ **Didit:** fijar en el contrato la retención de imágenes y datos, y si se borran al cerrar el caso.

## Registros de empresas (KYB)

- ✅ **Sin scraping** de sitios del Estado (ADR-0010). Las APIs de terceros que hacen scraping del portal de SUNAT quedan descartadas.
- ⬜ **RUC:** importar el padrón reducido oficial de SUNAT (descarga pública).
- ⬜ **Facultades del representante:** vigencia de poder en SUNARP. Mientras tanto, revisión manual con nota, solo en Testnet.

## Futuro onboarding de inversionistas

- ⬜ **KYC** con el mismo adaptador (Didit), más listas de sanciones y PEP **obligatorias**.
- ⬜ ⚖️ **Perfil del inversionista:**
  - experiencia;
  - origen de fondos;
  - condición de inversionista calificado cuando corresponda;
  - límites de inversión por persona que fije la SMV para el modelo elegido.
- ⬜ **Evaluación de idoneidad** documentada y con versión, como la política KYB.
- ⬜ **Requisitos para activar `NEXT_PUBLIC_INVESTOR_SIGNUP`:**
  - lo anterior completo;
  - la ruta regulatoria decidida (autorización propia, socio autorizado o sandbox de la SMV);
  - el aviso de la web actualizado.
- ✅ **Hoy:** el registro de inversionistas está apagado en producción y la web aclara que la red está en formación.
