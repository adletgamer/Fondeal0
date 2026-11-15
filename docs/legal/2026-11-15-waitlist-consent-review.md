# Revisión del consentimiento de la lista de espera (`waitlist-v3`)

**Fecha:** 2026-11-15 · **Alcance:** formulario de acceso anticipado de la home y del Business Readiness Check, y la página `/privacidad`.

> Revisión técnica de cumplimiento preparada por el equipo de producto. **No es una opinión legal.** Antes del lanzamiento público la debe revisar un abogado peruano. Los puntos marcados ⚖️ son decisiones que el código no puede tomar.

## Marco

- **Ley 29733**, de Protección de Datos Personales.
- **Su reglamento, DS 016-2024-JUS.**

El consentimiento debe ser libre, previo, expreso, inequívoco e informado. El deber de información (art. 18) pide comunicar al titular, antes de recoger sus datos:

1. la finalidad;
2. quiénes son o pueden ser los destinatarios;
3. la existencia del banco de datos;
4. la identidad y el domicilio del titular del banco de datos y de los encargados;
5. la transferencia de los datos;
6. las consecuencias de entregarlos o no;
7. el plazo de conservación;
8. cómo ejercer los derechos.

## Diagnóstico del texto anterior (v2 y el primer v3)

| Requisito                             | Estado | Observación                                                                                           |
| ------------------------------------- | ------ | ----------------------------------------------------------------------------------------------------- |
| Previo y expreso                      | ✅     | Casilla obligatoria, sin marcar por defecto                                                           |
| Libre                                 | ✅     | No hay beneficio condicionado más allá del registro mismo                                             |
| Finalidad                             | ✅     | Bienvenida, novedades y entender a quienes se registran                                               |
| Datos tratados                        | ✅     | Nombrados                                                                                             |
| Destinatarios y encargados            | ❌     | Solo decía "proveedores", en la política                                                              |
| Transferencia internacional           | ❌     | No se mencionaba (Vercel, Neon y Resend están en EE. UU.)                                             |
| Plazo de conservación                 | ❌     | No definido                                                                                           |
| Derechos y cómo ejercerlos            | 🟡     | Solo "pedir que borren"; faltaban acceso, rectificación, oposición, revocación y reclamo ante la ANPD |
| Consecuencia de no darlos             | ❌     | No se decía                                                                                           |
| Identidad y domicilio del responsable | ❌ ⚖️  | Solo la marca "Fondealo"                                                                              |
| Presentación                          | 🟡     | Un párrafo largo junto a la casilla: difícil de leer, lo que debilita el carácter informado           |

## Qué cambia

**El aviso se lee antes de aceptar.** Un panel en el formulario, titulado "Antes de enviar, revisa cómo usaremos tus datos", muestra seis bloques cortos:

- quién trata los datos;
- qué guardamos (incluido lo que _nunca_ guardamos);
- para qué;
- quién más los procesa, con la transferencia a EE. UU.;
- cuánto tiempo;
- tus derechos, con el reclamo ante la ANPD.

Debajo hay un enlace a la política completa, que se abre en otra pestaña para no perder el formulario.

**La casilla es una declaración breve:** "He leído esta información y acepto que Fondealo trate mis datos para estos fines." Debajo, la consecuencia: sin consentimiento no hay registro, y se puede retirar cuando se quiera.

**Otros cambios:**

- `/privacidad` (ES y EN) dice lo mismo: encargados con nombre, transferencia, conservación, derechos completos y reclamo ante la ANPD.
- El aviso y la casilla juntos forman el texto que identifica `waitlist-v3`. La v3 nunca se usó en producción; solo existe un registro de prueba en la base de Preview, así que no hace falta otra versión.

## Pendiente antes del lanzamiento público

1. ⚖️ **Identidad y domicilio del responsable.** El aviso dice "Fondealo". Falta la razón social, el RUC y el domicilio de la persona jurídica (o natural) titular del banco de datos, aquí y en `/privacidad`.
2. ⚖️ **Plazo de conservación.** El texto propone "mientras dure el acceso anticipado o hasta que pidas borrarlos". El Owner debe confirmarlo y fijar qué pasa con los registros al terminar el acceso anticipado.
3. ⚖️ **Inscripción del banco de datos** "lista de acceso anticipado" en el Registro Nacional de Protección de Datos Personales, y comunicación del flujo transfronterizo, si corresponde según el reglamento vigente.
4. ⚖️ **Comunicaciones comerciales.** Las "novedades" forman parte de la finalidad principal de la lista. Si en el futuro se envía publicidad no ligada al acceso anticipado, conviene un consentimiento separado y opcional.
5. **Canal de derechos.** Hoy es "responder a cualquiera de nuestros correos". Se recomienda una dirección dedicada (por ejemplo, `privacidad@fondealo.xyz`), anunciada en el aviso y en la política.
6. **Contratos de encargo de tratamiento** con Vercel, Neon y Resend: aceptar sus DPA y archivar las versiones.
7. **Analítica.** El diagnóstico no envía eventos a ningún proveedor. Activar GA4 u otro exige un aviso de cookies con consentimiento previo y actualizar este documento.
