# Landing redesign — implementation report (2026-11-08)

Plan: [plan.md](plan.md). Screenshots: `before/` (live www.fondealo.xyz) and
`after/` (local production build), 390 / 768 / 1440, ES (`es-*`) and EN (`en-*`).
`after/*-full.jpg` are full-page captures with reduced motion (final state).

## What changed

| Area      | Before                                              | After                                                                              |
| --------- | --------------------------------------------------- | ---------------------------------------------------------------------------------- |
| Palette   | App emerald/gold tokens                             | Brand book midnight/teal, scoped to `.landing`; app tokens untouched               |
| Type      | Onest everywhere                                    | Sora display (landing only) + Onest body                                           |
| Hero      | Three.js scene with poster image, pause control     | Illustrative Business Passport in HTML/CSS; one entrance sequence < 3 s, no loop   |
| IA        | Hero, signals, sharing demo, status, 4-item FAQ     | Hero, Plataforma, Soluciones, Cómo funciona, Confianza, Capital, 8-item FAQ, Acceso |
| Sharing   | Interactive permission toggles (not operational)    | Static "Vista conceptual", labelled; no fake controls                              |
| Nav       | 4 anchors, "Ya tengo cuenta", "Unirme", theme toggle | Plataforma/Soluciones/Cómo funciona/Capital/FAQ, "Iniciar sesión", "Solicitar acceso" |
| Footer    | 2 links, "Versión de prueba"                        | 3 columns, working legal pages, disclaimer                                         |
| SEO       | Title/description, OG text only                     | + `x-default` hreflang, OG image, JSON-LD (Organization, WebSite), sitemap, robots |

New routes: `/privacidad`, `/aviso-legal`, `/en/privacy`, `/en/legal`,
`/opengraph-image`, `/robots.txt`, `/sitemap.xml`.

Removed: `passport-scene.tsx` (Three.js), `access-network.tsx`, `signal-ledger.tsx`.

## Preserved

- `joinWaitlist` server action, field names, consent text and `waitlist-v2`
  version, honeypot, anti-enumeration: `waitlist-form.tsx` and its test are
  unchanged; the form only inherits the new tokens.
- Sign-in at `/onboarding`; middleware and protected layouts untouched.
- No schema change, no Admin change, no new runtime dependency.

## Measured (local `next start`, headless Chrome over CDP)

Mobile profile = 390×844 @2x, slow 4G (150 ms, 1.6 Mbps), 4× CPU slowdown.
INP = longest event duration across a FAQ click, a field click and typing.
Lighthouse itself was not run (not installed; no installer CLIs were used).

| Page | Profile | LCP | CLS | INP | Transfer (JS / total) |
| ---- | ------- | --- | --- | --- | --------------------- |
| `/` new, local    | mobile  | 1.99 s | 0      | 96 ms | 0.82 / 0.98 MB |
| `/` new, local    | desktop | 0.54 s | 0      | 64 ms | 0.82 / 0.98 MB |
| `/en` new, local  | mobile  | 1.99 s | 0      | 80 ms | 0.82 / 0.98 MB |
| `/en` new, local  | desktop | 0.53 s | 0.00001 | 56 ms | 0.82 / 0.98 MB |
| `/` live (before) | mobile  | 6.44 s | 0      | 144 ms | 1.12 / 2.44 MB |
| `/` live (before) | desktop | 3.67 s | 0      | 64 ms | 1.12 / 2.44 MB |

Live numbers include real network to Vercel; local ones do not, so compare the
byte counts and LCP element (before: 3D poster image; after: hero text) rather
than treating the timings as a like-for-like delta. Most remaining JS is the
root layout's Privy provider, which loads on every route.

No horizontal overflow at 390/768/1440 in either language. Console clean.
Keyboard: skip link, visible focus ring, mobile menu closes on Escape and
returns focus. Empty form submit returns the linked error summary with focus.

## Self-review findings, fixed in this branch

- Inline nav wrapped at 1024–1279 px: moved to `xl`, menu button below it.
- OG image failed to prerender (Satori rejects combined `background`): split.
- Footer columns stacked one per row on phones: two columns.

## Open items needing the owner's decision

1. **Inter vs Onest** for body text (brand book says Inter; Onest kept for
   app continuity). One-line swap.
2. ~~Capital copy~~ resolved: the owner confirmed Fondealo does not coordinate
   with advisers or entities; the copy now says Fondealo helps prepare and the
   company shares its information with whoever it chooses.
3. **Legal pages** describe current practice only and need counsel review
   ("No vendemos tus datos", deletion by replying to email).
4. **FAQ lead** tells people to reply to the welcome email; that relies on
   `WAITLIST_EMAIL_REPLY_TO` being set in Production.
5. The waitlist success link goes to `/` on `/en` too (unchanged, tested copy).

## Follow-ups (not in this PR)

- Remove the now-unused `three` / `@types/three` packages: `pnpm remove`
  re-resolved unrelated peers across the workspace, so it needs its own PR.
- Load Privy only on auth routes to cut ~0.8 MB of JS from public pages.

## Second round (owner feedback, 2026-11-08)

- Owner: the source-code link must never appear on the public site. Removed
  (landing footer and the unused old footer), with a test.
- Owner: the result still looks generic and the palette is not high-level.
  Research of 15 reference sites and a proposed light-first direction
  (paper base, Ocean as a stage only, Newsreader + Inter, one signature
  motion) is in a private Artifact shared with the owner. Waiting for the
  owner's approval before rebuilding.

## Third round: dark, startup-first, interactive (2026-11-08)

Owner direction: keep the dark ground, focus on startups, more interaction,
take Ondo Finance (floating nav, dotted globe) and Centrifuge (cards that
change colour on hover) as references, and make our own graphics.

- Header: flat over the hero, gathers into a floating pill on scroll.
- Hero: headline split around a dot-matrix globe (canvas, own data generated
  from world-atlas@2.0.2 / Natural Earth) with Latin America highlighted and
  Peru marked. Drag to turn it; it sways around the region, pauses off-screen
  and holds still with reduced motion.
- New "¿Por qué Fondealo?" with four own line illustrations; the panel takes
  the brand colour and a dither texture on hover.
- Platform: the four passport layers are tabs that light up their rows in the
  illustrative passport.
- Soluciones: Startups / Empresas segmented control, startups first.
- Confianza: four principles as panels that widen on hover or focus, with
  new icons on the same 24px grid as the layer icons.
- Copy leads with startups. Claims tests unchanged and passing.

Measured (local build, mobile profile): LCP 1.87 s, CLS 0.011, INP 160 ms,
transfer 0.99 MB. Interaction captures: `after/interaction-*.jpg`.

### Trust panels with generated art

Each principle carries its own halftone render (padlock, revoke arrow,
database, verified seal): ray-marched 3D shapes turned into dot masks by
`art/trust_art.py`, saved as 1200px WebP alpha masks in
`apps/web/public/landing/` (22–29 KB each) and coloured by CSS, so the same
asset reads on the dark panels and on the light open panel. The globe data
script is in `art/globe_data.py`.
