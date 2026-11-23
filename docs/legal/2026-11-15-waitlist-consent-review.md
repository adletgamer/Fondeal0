# Revisión del consentimiento de la lista de espera (`waitlist-v4`)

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

## Qué cambia (v4, aviso por capas)

La v3 mostraba los seis bloques dentro del formulario. En el celular eso ocupaba casi una pantalla completa y competía con el botón de envío. La v4 usa un **aviso por capas**, el formato habitual de las grandes plataformas, compatible con el deber de información siempre que la primera capa diga lo esencial y la segunda esté a un toque.

**Primera capa, junto a la casilla:**

> Acepto que Fondealo use mis datos para registrarme y enviarme novedades del acceso anticipado. (obligatorio)
> [Cómo usamos tus datos]

**Segunda capa, una ventana** (una hoja inferior en el celular) titulada "Cómo usamos tus datos", con seis bloques:

- quién trata los datos;
- qué guardamos (incluido lo que _nunca_ guardamos);
- para qué;
- quién más los procesa, con la transferencia a EE. UU.;
- cuánto tiempo;
- tus derechos, con el reclamo ante la ANPD.

La ventana incluye además:

- la consecuencia de no aceptar y que el consentimiento se puede retirar;
- un enlace a la política completa, que se abre en otra pestaña;
- los botones **Aceptar** (marca la casilla) y **Cerrar**.

La casilla nunca viene marcada: marcarla o pulsar "Aceptar" es siempre una acción de la persona.

`/privacidad` (ES y EN) dice lo mismo que la ventana. Como cambió el texto que la persona acepta, la versión sube a `waitlist-v4`; los registros con v3 conservan su versión.

## Pendiente antes del lanzamiento público

1. ⚖️ **Identidad y domicilio del responsable.** El aviso dice "Fondealo". Falta la razón social, el RUC y el domicilio de la persona jurídica (o natural) titular del banco de datos, aquí y en `/privacidad`.
2. ⚖️ **Plazo de conservación.** El texto propone "mientras dure el acceso anticipado o hasta que pidas borrarlos". El Owner debe confirmarlo y fijar qué pasa con los registros al terminar el acceso anticipado.
3. ⚖️ **Inscripción del banco de datos** "lista de acceso anticipado" en el Registro Nacional de Protección de Datos Personales, y comunicación del flujo transfronterizo, si corresponde según el reglamento vigente.
4. ⚖️ **Comunicaciones comerciales.** Las "novedades" forman parte de la finalidad principal de la lista. Si en el futuro se envía publicidad no ligada al acceso anticipado, conviene un consentimiento separado y opcional.
5. **Canal de derechos.** Hoy es "responder a cualquiera de nuestros correos". Se recomienda una dirección dedicada (por ejemplo, `privacidad@fondealo.xyz`), anunciada en el aviso y en la política.
6. **Contratos de encargo de tratamiento** con Vercel, Neon y Resend: aceptar sus DPA y archivar las versiones.
7. **Analítica.** El diagnóstico no envía eventos a ningún proveedor. Activar GA4 u otro exige un aviso de cookies con consentimiento previo y actualizar este documento.
