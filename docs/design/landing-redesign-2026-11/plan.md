# Landing redesign — design plan (2026-11-08)

Branch `feat/landing-premium-redesign`. Scope: the public landing in `apps/web`
(`/`, `/en`) plus the legal pages its footer links to. The app, the Admin panel,
the waitlist server action and the database are untouched.

## Audit (live site and code, before)

- **Brand drift.** The landing runs on the app's emerald/gold tokens; the brand
  book is midnight + teal. Display type is Onest at 600, so headings read like UI.
- **Prototype language** on the commercial surface: "En desarrollo" (eyebrow,
  status list, network label), "Explorar el ejemplo", "Pausar animación",
  "Empresa de ejemplo", "Ejemplo ficticio", "Ejemplo interactivo",
  "Fondo/Financiera/Aceleradora de ejemplo", "Versión de prueba".
- **Fake controls.** The sharing section is an interactive permission toggle,
  but permissions are not operational in the product.
- **Weight.** The hero is a Three.js scene (`passport-scene.tsx`, ~850 lines)
  behind a poster image; it is the LCP element on mobile.
- **IA gaps.** No section for the two journeys (startups / businesses), none for
  capital and tokenization, FAQ has 4 of the 8 needed questions, footer has no
  legal links (there are no legal pages), nav labels do not match the spec.
- **Kept:** skip link, semantic sections with headings, reduced-motion handling,
  progressive scroll reveal, the waitlist form and its tests, `/onboarding` as
  the sign-in route, ES/EN routing with `hrefLang`.

Real product state used for copy: waitlist is live (Resend welcome email);
company registration exists as a test version behind `/onboarding` (Privy);
document verification, permissioned sharing and capital services are not
operational. Passport contracts are pilot code, not on mainnet.

## Tokens (scoped to `.landing`, so the app keeps its own)

| Token           | Hex       | Role                                                      |
| --------------- | --------- | --------------------------------------------------------- |
| Midnight        | `#05161A` | Ground                                                    |
| Deep Ocean      | `#072E33` | Raised surfaces, the passport body, capital band          |
| Teal            | `#0C7075` | Hairlines, borders, structural accents (≥3:1, non-text)   |
| Electric Teal   | `#0F969C` | Primary action fill, with Midnight text (5.2:1)           |
| Financial Blue  | `#6DA5C0` | Highlight text and Declarado state (6.9:1 on Midnight)    |
| Slate Blue      | `#294D61` | Secondary surfaces, inactive lines                        |
| Cool white      | `#E8F1F3` | Ink                                                       |
| Mist            | `#8FA9B3` | Muted ink (7.5:1 Midnight, 5.9:1 Deep Ocean)              |
| Aqua text       | `#3CC0C6` | Accent text on Deep Ocean where Electric Teal is 4.0:1    |

No white text on teal fills. The app's semantic tokens (`surface-*`, `ink*`,
`line*`, `brand-fill`, `on-brand`, `focus-ring`) are re-pointed inside `.landing`
so `@fondealo/ui` Button and Field adopt the palette without forks.

Radii: 10px controls, 16px panels, 28px the passport object (hierarchy, not one
radius everywhere). Elevation: tone steps; one soft teal glow, only behind the
passport. Motion: 160ms (state), 600ms (entrance), `cubic-bezier(.2,.8,.2,1)`.

## Type

- **Sora 600/700 — display.** The brand book's display face; its round
  geometry matches the passport's rounded corners in the mark. Loaded only on
  landing routes.
- **Onest — UI and body.** The brand book shows Inter; Onest fills the same role
  and is already the product's UI face, so the landing → app hand-off keeps one
  voice and the page loads one fewer family. Inter is a one-line swap if the
  brand owner prefers fidelity (pending approval).
- Rejected: Manrope (soft, little character beside Sora), Geist (reads as a
  Vercel template), Satoshi (not on Google Fonts; self-hosting + licence check).
- Unbounded stays for the logo lockup only (asset unchanged).

Scale (1.25): 14 meta · 16/17 body · 20 lead · 28→44 h2 · 40→68 display.

## Concept: "the record that fills in"

The memorable thing is one object: the **Business Passport** as a crisp record
whose rows carry a state. On load it assembles once (rows in sequence, states
resolve Pendiente → Declarado → Verificado on the illustrative rows), < 3 s,
no loop. Everything else is quiet: left-aligned editorial blocks, hairlines from
the Teal token, no card grids. The orbit from the logo appears once, as a thin
ellipse behind the passport.

```
HEADER  logo · Plataforma Soluciones Cómo-funciona Capital FAQ · ES/EN · Iniciar sesión [Solicitar acceso]
HERO    ┌ H1 two lines ───────────┐  ┌ PASSPORT (illustrative) ┐
        │ lead                    │  │ Tu empresa S.A.C.       │
        │ [Solicitar] Descubre ↓  │  │ rows + state chips      │
        └ note ───────────────────┘  └ orbit line + glow ──────┘
PLATAFORMA  heading/legend (Declarado · Pendiente · Verificado) | four layers in one divided panel
SOLUCIONES  Startups ── Passport ── Empresas   (one passport, two journeys)
CÓMO FUNCIONA  4 real steps, each with honest availability
CONFIANZA   conceptual permission view (static, labelled) | data principles
CAPITAL     band: what we do | what we do not do (regulated activity separated)
FAQ         heading left (sticky) | 8 disclosures right
ACCESO      copy left | form right
FOOTER      logo + line | Plataforma | Empresa | Legal | language · © · disclaimer
```

## Review against the brief (what changed after the first pass)

- First pass had a stats strip under the hero ("3 capas · 8 señales"): cut —
  unverifiable numbers and the default hero treatment.
- First pass used a 3×2 feature-card grid for the passport layers: replaced by
  one divided panel, because the layers are parts of one object.
- Uppercase tracked eyebrows over every heading: dropped; section labels appear
  only where they carry status (e.g. "Vista conceptual").
- Status chips differ by icon shape and text, not colour alone.
