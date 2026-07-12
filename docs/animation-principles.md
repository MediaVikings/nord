# MVG Animation Principles

Reference for all motion design decisions on mediavikings.de.
Adapted from analysis of pacomepertant.com and cuberto.com.

---

## Core Philosophy

**Motion is subtractive, not additive.** Every animation must earn its place.
If removing it makes the page feel broken or flat, it stays. If removing it
goes unnoticed, cut it. Premium feels restrained — not flashy.

---

## Reference Sites

### pacomepertant.com — Weighted Stillness

A single-page portfolio (≈5 sections). Motion is slow, confident, editorial.

**Scroll reveals**
- Sections enter with `opacity 0→1` + `translateY 40px→0`
- Duration: `~1.2s`, ease: `power3.out` (heavy initial deceleration)
- No simultaneous animations — content enters after the previous section settles
- Stagger between siblings: `0.08s`

**Typography**
- Large display headings split by word/line
- Each line reveals upward from `translateY(110%)` inside an `overflow: hidden` clip
- Stagger per line: `0.06–0.08s`
- Feel: sentences "land" word-by-word, like a teleprompter in slow motion

**Images**
- Subtle parallax on scroll: `scale 1.0→1.06`, scrubbed to scroll progress
- No hard cuts — images breathe with the page rhythm

**Cursor**
- Custom circular cursor: small resting dot (~10px)
- On link hover: grows to ~48px, blends with the background (mix-blend-mode: difference)
- Transition: `scale` + `border-radius`, `duration 0.3s`

**Color**
- Background transitions between sections (dark ↔ light)
- Text color adapts; no animated color change — happens on scroll snap

**Design signature:** Gravity. Everything feels like it has weight.
Long durations, deceleration eases. Nothing bounces. Nothing is eager.

---

### cuberto.com — Precision Engineering

Agency/product site (~8 pages). Motion is confident, technically precise,
deeply detailed at the interaction level.

**Scroll reveals**
- Elements: `opacity 0→1`, `y 40→0`, `duration 0.8s`, `ease: power2.out`
- ScrollTrigger `start: "top 85%"`, `once: true`

**Text reveals**
- Headlines: each line is wrapped in `overflow: hidden`, content slides up from `translateY(100%)`
- Stagger: `0.06–0.1s` per line
- Total duration per headline: `0.9–1.2s`
- Body text: simple `opacity 0→1`, no clip

**Magnetic button** _(key signature feature)_
- On `mouseenter`: rAF loop starts
- Each frame: lerp current position toward `(cursor − button_center) × 0.28`
  — lerp factor `0.12` produces ~2-3 frames of lag, creating a "dragged" feel
- On `mouseleave`: cancel rAF, GSAP spring-back with `elastic.out(1, 0.4)` over `0.55s`
- Strength: `28%` of distance from center — noticeable but never destabilising
- Applied only to primary CTA buttons, not navigation or text links

**Custom cursor**
- Small dot (~8px, `background: currentColor`)
- Morphs into a ring with label on project card hover
- Moves with `lerp 0.08` — lags behind the real cursor intentionally

**Card hover**
- Cards lift: `y: -4px`, `box-shadow` deepens
- Image inside card scales: `scale 1.04`, `duration 0.4s`, `ease: power2.out`
- Link color/underline transitions: `0.15s`

**Page transitions** (if SPA routing)
- Leave: `ease-in`, content fades/slides out
- Enter: `ease-out`, new content slides in
- Duration: `0.4s` each way

**Design signature:** Craft at the micro level. Every pixel of cursor lag,
every elastic snap is deliberate. The sum of small details = premium feel.

---

## MVG Token Table

| Property | Value | Where used |
|---|---|---|
| Duration — body reveal | `0.65s` | `.gsap-reveal` ScrollTrigger batch |
| Duration — headline | `1.0s` | Hero title |
| Duration — sub-headline | `0.75s` | Hero subtitle |
| Duration — mega menu open | `0.25s` | Panel fade |
| Duration — mega menu close | `0.18s` | Panel fade |
| Duration — magnetic snap-back | `0.55s` | Magnetic button |
| Ease — enter | `power3.out` | All reveals |
| Ease — exit | `power2.in` | Mega menu close |
| Ease — snap-back | `elastic.out(1, 0.4)` | Magnetic button |
| Stagger — list/nav items | `0.06s` | Mobile nav overlay |
| Stagger — cards/grid | `0.08–0.1s` | Service cards |
| Stagger — mega menu feature | `0.05s` | Feature col items |
| Stagger — mega menu links | `0.035s` | Link col items |
| Scroll start threshold | `88% viewport` | `.gsap-reveal` |
| Magnetic strength | `15%` | `.btn-lime`, `.btn-violet` |
| Magnetic lerp | `0.08` | Per rAF frame |

---

## Rules

### Do

- Animate `opacity` + `y`/`x` (transforms) only — never `width`, `height`, `top`, `left`
- Gate every GSAP call behind `prefersMotion.matches` (or `gsap.matchMedia`)
- Use `once: true` on ScrollTrigger reveals — never repeat on scroll-back
- Kill all ScrollTriggers and destroy Lenis on `pageswap` (View Transition cleanup)
- Prefer `gsap.timeline()` for sequences over chained `delay` values
- Apply magnetic effect only to primary CTAs — `.btn-lime`, `.btn-violet`

### Don't

- No `clip-path` text reveals — Uncut Sans descenders clip badly at headline sizes; use `y + opacity`
- No bounce eases on content reveals (`back.out`, `bounce.out`) — too playful for B2B
- No simultaneous multi-element motion storms — stagger or sequence
- No infinite loops or auto-playing animations — motion responds to user action only
- No CSS `animation` for things GSAP controls — pick one system per element
- No magnetic effect on navigation or text links — only isolated CTA buttons

### Reduced motion

When `prefers-reduced-motion: reduce` is set:
- All `gsap.matchMedia` blocks exit immediately — no GSAP runs
- Lenis smooth scroll is not initialised — native scroll takes over
- Mega menus appear/disappear instantly (CSS `visibility` toggle only)
- Magnetic buttons are static (function returns early)
- CSS `transitions.css` View Transitions still fire if the OS setting permits
  (browsers suppress `::view-transition` at the UA level when reduced motion is set)

---

## Implementation Map

| Effect | File | Function |
|---|---|---|
| Hero entrance | `mvg-animations.js` | `mvgAnimate.heroEntrance()` |
| Scroll reveals | `mvg-animations.js` | `mvgAnimate.initReveal()` |
| Mega menu open | `mvg-animations.js` | `mvgAnimate.megaMenuOpen()` |
| Mega menu close | `mvg-animations.js` | `mvgAnimate.megaMenuClose()` |
| Logo hover tint | `mvg-animations.js` | `mvgAnimate.logoHover()` |
| Magnetic button | `mvg-animations.js` | `mvgAnimate.magneticButton(el)` |
| Magnetic init (all CTAs) | `mvg-animations.js` | `mvgAnimate.initMagnetic()` |
| Text reveal (per-line) | `mvg-animations.js` | `mvgAnimate.initTextReveal()` |
| Custom cursor (lerp) | `mvg-animations.js` | `mvgAnimate.initCursor()` |
| Card hover (lift + scale) | `mvg-animations.js` | `mvgAnimate.initCardHover()` |
| Count-up on scroll | `mvg-animations.js` | `mvgAnimate.initCounter()` |
| GSAP bootstrap | `gsap-init.js` | `DOMContentLoaded` handler |
| Page transition cleanup | `gsap-init.js` | `pageswap` listener |
| CSS page transitions | `transitions.css` | `@view-transition` |
| CSS scroll-driven | `animations.css` | `animation-timeline: view()` |
