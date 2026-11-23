# Auditoría: posicionamiento con inversionistas, arquitectura y lógica de negocio

**Fecha:** 2026-11-09 · **Rama:** `fix/landing-investor-positioning` · **Base:** `main` @ 925d795

## Contexto

La landing publicada decía "No buscamos inversionistas por ti". La dirección vigente es otra:

- Fondealo reúne a startups, empresas e inversionistas en una sola plataforma.
- Cada perfil entra con su onboarding y su wallet (Privy).
- El objetivo es obtener la autorización para estructurar y tokenizar rondas mediante SPVs, y acompañar a la startup en ese proceso.

Este documento revisa si el código y la arquitectura soportan esa dirección y qué falta.

Esta dirección revierte la recomendación de [la auditoría de estrategia del 2026-10-19](../strategy/2026-10-19-strategy-audit.md), que proponía el Modelo C (software para financiadores con licencia) y dejar en cuarentena el rol de inversionista. Esa decisión debe quedar registrada en un ADR (hallazgo A-7).

## Qué cambió en la web (este PR)

| Antes | Ahora |
| --- | --- |
| "No buscamos inversionistas por ti ni aseguramos que la ronda se cierre." | Fondealo reúne a startups e inversionistas; el pasaporte permitirá presentarse a los inversionistas de la red, con permiso. No garantiza el cierre. |
| Sección "Rondas y tokenización: preparación, no promesas" con "Lo que Fondealo no hace". | "Startups e inversionistas, en la misma plataforma" con "Lo que hace" y "Lo que no promete". |
| Footer: "No presta, no invierte ni intermedia inversiones, y no ofrece valores ni tokens." | "No presta dinero. Hoy no intermedia inversiones ni ofrece valores o tokens; lo hará solo con la autorización correspondiente." |
| Soluciones: dos caminos (Startups, Empresas). | Tres caminos: Startups, Empresas y MYPE, e Inversionistas. |
| Etiqueta del menú: "Capital". | "Inversionistas" (el ancla `#capital` se mantiene). |
| Opción del formulario: "Trabajo en un fondo, aceleradora o entidad…". | "Soy inversionista o trabajo en un fondo…", para incluir a los inversionistas ángel. |

Límites que se mantienen, y las pruebas en `landing.test.ts` los vigilan:

- No se prometen ganancias, retornos, el cierre de una ronda ni un monto.
- La estructuración y la tokenización con SPV siempre aparecen como condicionadas a la autorización.
- No se afirma tener una licencia.
- No se presenta ninguna inversión disponible.
- El registro de inversionistas aparece como "pide acceso hoy; la cuenta se abre por etapas". El motivo está en el hallazgo A-2.

## Hallazgos

Severidad: 🔴 bloquea la dirección nueva · 🟠 alto · 🟡 medio.

### 🔴 A-1. El motor de inversión modela deuda, no rondas de capital ni SPVs

Todo el flujo de inversionista es un préstamo:

- Prisma: `Opportunity` (`aprBps`, `termDays`, `riskBand`), `Funding`, `Repayment` y `Defaulted`.
- Contrato `loan_escrow`: colateral de primera pérdida, pago de principal más intereses y ejecución del colateral si hay default.
- Pantallas `/invest/*`.

No existen modelos ni contratos para:

- una ronda de capital (valuación, instrumento SAFE o acciones, ticket mínimo);
- un SPV (entidad, socios, documentos constitutivos);
- un cap table, compromisos de suscripción o la tokenización de participaciones.

**Consecuencia:** la web promete un camino que el producto no tiene modelado. El código que existe empuja hacia el crowdlending, el modelo más regulado en Perú (DU 013-2020, Título IV).

**Recomendación:** diseñar en un RFC un dominio nuevo, separado del flujo de préstamo:

- `Round` (instrumento, monto objetivo, fechas, estado);
- `Spv` (entidad legal, jurisdicción, administrador autorizado);
- `Commitment` (inversionista, monto, estado: interés, compromiso, firmado o liquidado);
- `TokenizedInterest`.

Todo detrás de un interruptor y sin dinero real hasta tener la autorización. Mientras tanto, el flujo de préstamo debería quedar como demo de Testnet, no como el camino principal del inversionista.

### 🔴 A-2. El registro de inversionistas está apagado en producción

`INVESTOR_SIGNUP_ENABLED` (`apps/web/src/lib/features.ts`) depende de `NEXT_PUBLIC_INVESTOR_SIGNUP`, que no está definida en Vercel Production. `completeOnboarding` rechaza el rol `Investor` (`lib/actions/onboarding.ts:41`). Hoy un inversionista solo puede usar la lista de espera, con el perfil `Funder`. Por eso la web dice "pide acceso hoy" y no "crea tu cuenta".

**Recomendación:** activarlo solo cuando exista A-3. Si se activa antes, un inversionista entraría a un marketplace de préstamos de prueba (A-1).

### 🔴 A-3. No hay verificación de inversionistas (KYC/AML ni idoneidad) — plan en [el roadmap de verificación e IA](../strategy/2026-11-09-verification-and-ai-roadmap.md)

- Existe KYB para empresas (`KybSubmission`, `KybDecision`), pero no hay nada equivalente para inversionistas.
- `UserWallet` solo guarda `role`.
- No hay identidad, país, origen de fondos, condición de inversionista calificado o acreditado, ni límites por inversionista.

Cualquier oferta de valores o participación en un SPV exige esto: la SMV fija límites para inversionistas no calificados, y UIF/SBS exigen prevención de lavado de activos.

**Recomendación:** crear `InvestorProfile` con su propio flujo de verificación, decisión auditada y expiración, siguiendo el patrón de ADR-0010 y ADR-0011.

### ✅ A-4. Lo que dice ADR-0006 sobre custodia no coincide con el código — resuelto en [ADR-0015](../adr/0015-embedded-wallets-with-privy.md)

- ADR-0006 decide autenticación SEP-10 con wallets propias (Freighter) y "Fondealo nunca tiene claves".
- La app usa wallets embebidas de Privy (`lib/auth/session.ts`).

Para recibir aportes de inversionistas en un SPV, hay que documentar:

- quién controla las claves;
- cómo se recuperan;
- si Privy o Fondealo pueden firmar.

Esto define si Fondealo cae en la categoría de PSAV (DS 006-2023-JUS; Res. SBS 02648-2024).

**Recomendación:** escribir un ADR nuevo de custodia que reemplace a ADR-0006 y describa el modelo real.

### ⚪ A-5. El faucet de saldo de prueba no está detrás del interruptor de demo — aceptado por el equipo fundador (2026-11-09): no es dinero real y se mantiene

- `depositTestFunds` (`lib/actions/wallet.ts`) y `ensureInitialGrant` acreditan "USDC de prueba" en el ledger de cualquier sesión válida, también en producción.
- `createOpportunity` y `fundOpportunity` sí exigen `ENABLE_OFFCHAIN_FINANCE_DEMO`.

No mueve dinero real, pero:

- ensucia el ledger de producción;
- muestra saldos que un usuario podría confundir con fondos reales.

**Recomendación:** exigir el mismo interruptor en el faucet y en el saldo, y etiquetar el saldo como "de prueba" en toda la UI.

### ✅ A-6. Riesgo legal del nuevo mensaje público — mitigado con un aviso en la web (2026-11-09)

Hablar de "los inversionistas de la red" para rondas, antes de tener la autorización, puede leerse como promoción de intermediación u oferta (SMV; Indecopi en publicidad).

El texto lo mitiga:

- todo queda en futuro o condicionado;
- se repite "no se ofrece ni se coloca ninguna inversión";
- no se menciona ninguna empresa ni oportunidad.

Aun así, conviene revisión legal antes de campañas pagadas o de prensa.

El `/aviso-legal` sigue diciendo "no intermedia inversiones", lo cual hoy es cierto y coherente con el footer nuevo. No se modificó: queda para la revisión legal pendiente.

### 🟡 A-7. Las decisiones de estrategia están desactualizadas

Hay que reflejar la dirección "red de inversionistas + autorización para SPV" en estos documentos:

- `docs/operating-model.md` (la tabla de capacidades no lista el rol de inversionista como dirección);
- `docs/strategy/2026-10-19-strategy-audit.md` §5 (recomienda dejar en cuarentena al inversionista);
- `docs/roadmap.md`;
- `apps/web/src/lib/features.ts` (su comentario dice "Fondealo does not run a public investment marketplace").

**Recomendación:** escribir un ADR con la decisión, la ruta regulatoria elegida y las condiciones para activar cada pieza. Las rutas posibles son una autorización propia, un socio autorizado o el sandbox de la SMV.

### 🟡 A-8. Lo que está bien y conviene conservar

- La identidad y el rol salen siempre de la sesión verificada, nunca de un campo del formulario.
- El ledger es append-only, con transacciones serializables y `idempotencyKey`.
- El financiamiento está bloqueado sin KYB y underwriting vigentes (`canRequestFinancing`), y bloqueado por defecto.
- Los contratos de Soroban están endurecidos (ADR-0012) y desplegados en Testnet.
- Los datos tributarios y personales están fuera de la cadena.
- La lista de espera tiene honeypot, anti-enumeración y versión de consentimiento.

Esta base sirve también para el dominio de rondas y SPVs.

## Orden sugerido

1. Escribir un ADR con la decisión de posicionamiento y la ruta regulatoria (A-7, A-6).
2. Diseñar el dominio de rondas y SPVs (A-1) y la verificación de inversionistas (A-3).
3. Escribir el ADR de custodia con Privy (A-4).
4. Poner el faucet detrás del interruptor (A-5). Es un cambio pequeño.
5. Activar el registro de inversionistas (A-2) solo cuando 2 y 3 estén listos.

## Decisiones del 2026-11-09

- **Wallets:** se usa la wallet embebida de Privy para que sea fácil de usar. [ADR-0015](../adr/0015-embedded-wallets-with-privy.md) reemplaza la parte de custodia de ADR-0006: Fondealo no guarda claves privadas, Privy las gestiona y Fondealo no puede firmar por el usuario.
- **Saldo de prueba:** se mantiene como está (A-5).
- **Aviso sobre la red de inversionistas:** se agrega en la sección `#capital` y en el pie de página (A-6).
  - El hero y la sección pasan a futuro: "te conectará con los inversionistas que se unan a la red".
  - El aviso dice que la red está en formación, que hoy no se presentan startups ni se mueve dinero, y que nada es una oferta ni una recomendación de inversión.
- **Proveedor de verificación:** sin decidir. Se propone una prueba comparativa entre Didit, Persona, MetaMap y Verifik en [el roadmap](../strategy/2026-11-09-verification-and-ai-roadmap.md).
