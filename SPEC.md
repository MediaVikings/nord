# Nord — Technical Specification

**Status:** Living document · reflects the codebase as of the current `main`.
**Scope:** the full product and technical contract for the Nord editor — domain
model, guardrails, render pipeline, state, UI, and extension points. Read
`CLAUDE.md` for the short orientation; this file is the exhaustive reference.

---

## 1. Product overview

Nord is an **internal, browser-based editor for generating high-quality,
vibrant, techy brand-abstract imagery** for digital use cases (social, web,
presentation backgrounds, etc.). It is used on both desktop and mobile.

The core mental model:

> An **artwork** is a stack of procedurally-generated **layers** composited on a
> canvas. Each layer is grayscale **form** (a "structure") coloured by a
> **gradient-map**. Effects (glow, shadow, blur), compositing (opacity, blend),
> and artwork-level finishing (vignette, grain) produce the final image.

Every visual variable in the brief — gradient-map, sizing, depth, structure,
glow, shadow, vignette, blur, opacity — is an explicit, editable field on the
data model. **Hard guardrails** ensure only design-compliant, high-quality
artwork can be exported.

### 1.1 Goals

- Every visual variable is a first-class, inspectable field — no hidden magic.
- Off-brand or low-quality output is **structurally prevented**, not merely
  discouraged: the UI constrains input and a pure guardrail layer is the
  backstop and export gate.
- The pure core (model, guardrails, structure/gradient math) is DOM-free and
  unit-testable without a browser.
- Interactive editing stays smooth on mobile (capped internal render
  resolution, rAF-throttled repaint).

### 1.2 Non-goals

- No WebGL/three.js — rendering is plain Canvas 2D by design.
- No backend/persistence yet (artwork lives in memory; export is client-side
  PNG). See §14.
- No authentication, multi-user, or asset library.
- The brand palette and quality limits shipped today are **sensible defaults**,
  not the final brand spec (see §6, §7).

### 1.3 Stack

| Concern | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router) |
| UI | React 19, TypeScript (strict) |
| Styling | Tailwind CSS 4 (CSS-first `@theme` in `globals.css`) |
| State | Zustand 5 (single store) |
| Rendering | Canvas 2D |
| Tests | Vitest (node environment) |
| Lint | ESLint 9 flat config (`eslint-config-next/core-web-vitals`) |

Path alias: `@/*` → `src/*`.

---

## 2. Architecture

The codebase is split into a **pure, DOM-free core** and a **browser rendering +
UI layer**. This split is the single most important thing to understand.

```
              ┌─────────────────────────────────────────────┐
   PURE CORE  │  src/lib/editor      domain model            │
  (DOM-free,  │    types.ts          Artwork / Layer          │
  unit-tested)│    palette.ts        brand palette + colour math
              │    defaults.ts       factories (createArtwork/Layer)
              │    guardrails.ts     rules → Violation[] · isCompliant()
              │                                              │
              │  src/lib/render (pure parts)                 │
              │    structures.ts     grayscale field generators
              │    gradientMap.ts    LUT build + apply        │
              └───────────────┬─────────────────────────────┘
                              │  consumed by
              ┌───────────────▼─────────────────────────────┐
   BROWSER    │  src/lib/render/renderer.ts   Canvas compositor
   LAYER      │  src/state/store.ts           Zustand store (sole mutation point)
  (client     │  src/components/*             React UI
   only)      │  src/app/*                    Next.js shell
              └─────────────────────────────────────────────┘
```

**Rule:** only `renderer.ts` and `src/components` may touch `document` /
`<canvas>`. Everything in `src/lib/editor`, plus `structures.ts` and
`gradientMap.ts`, must stay DOM-free so Vitest can run them in the `node`
environment (see `vitest.config.ts`).

### 2.1 Data flow

```
user input (control) ──▶ store mutator ──▶ artwork state
                                             │
                        ┌────────────────────┼─────────────────────┐
                        ▼                     ▼                     ▼
                 guardrails.evaluate    EditorCanvas (rAF)    Toolbar export gate
                 (GuardrailPanel)       renderArtwork()       isCompliant()
```

State is mutated in exactly one place (the store). Guardrails and the canvas are
both **derived** from `artwork` — components never hold their own copy of
artwork state, which avoids drift.

---

## 3. Domain model — `src/lib/editor/types.ts`

`types.ts` is the single source of truth; every other module is shaped by it.

### 3.1 `Artwork`

| Field | Type | Meaning |
| --- | --- | --- |
| `id` | `string` | Unique id (minted in `defaults.ts`). |
| `name` | `string` | Display name; used for the export filename. |
| `aspect` | `AspectPreset` | Output preset — `square` \| `wide` \| `portrait` \| `story`. |
| `background` | `string` (hex) | Base fill colour. Must be on-brand (guardrail). |
| `vignette` | `number` 0..1 | Edge-darkening amount. |
| `grain` | `number` 0..1 | Subtle film-grain amount. |
| `layers` | `Layer[]` | Ordered stack; **index 0 is the bottom.** |

`AspectPreset` → pixel dimensions (long edge normalised to 1600), via
`ASPECT_DIMENSIONS`:

| Preset | Ratio | Width × Height |
| --- | --- | --- |
| `square` | 1:1 | 1600 × 1600 |
| `wide` | 16:9 | 1600 × 900 |
| `portrait` | 4:5 | 1280 × 1600 |
| `story` | 9:16 | 900 × 1600 |

### 3.2 `Layer`

| Field | Type | Range / values | Meaning |
| --- | --- | --- | --- |
| `id` | `string` | — | Unique id. |
| `name` | `string` | — | Display name. |
| `visible` | `boolean` | — | Hidden layers are skipped in render and most guardrails. |
| `structure` | `StructureKind` | see §3.3 | The generative form. |
| `gradient` | `Gradient` | ≥ 2 stops | The gradient-map (grayscale → colour LUT). |
| `position` | `Vec2` | x,y ∈ 0..1 | Structure centre/origin (0,0 = top-left). |
| `angle` | `number` | 0..360° | Direction for directional structures. |
| `size` | `number` | ~0.25..2 | "Sizing" — scale multiplier of the form. |
| `depth` | `number` | 0..1 | 0 = far (tight/sharp), 1 = near (large/soft). Biases scale. |
| `detail` | `number` | 0..1 | Structure frequency / complexity. |
| `glow` | `GlowSettings` | — | Additive outer glow. |
| `shadow` | `ShadowSettings` | — | Drop shadow. |
| `blur` | `number` | px | Gaussian blur radius. |
| `opacity` | `number` | 0..1 | Layer alpha. |
| `blend` | `BlendMode` | see §3.3 | Compositing mode against the stack below. |

`GlowSettings`: `{ enabled, radius (px), intensity (0..1), color (hex; "" ⇒
use the layer's brightest stop) }`.

`ShadowSettings`: `{ enabled, blur (px), offsetX (px), offsetY (px), color
(rgba/hex) }`.

`Vec2`: `{ x, y }` normalised to the canvas (1,1 = bottom-right).

`GradientStop`: `{ color (hex), position (0..1) }`. `Gradient = GradientStop[]`.

### 3.3 Enumerations

- `StructureKind` (`STRUCTURE_KINDS`): field shaders `radial`, `linear`,
  `conic`, `mesh`, `rings`, `noise`, `waves`, `spiral`, `interference`;
  shape icons `hexagon`, `triangle`, `diamond`, `star`, `cross`; brand
  overlay graphics `grid`, `orbits`.
- `BlendMode` (`BLEND_MODES`): `normal`, `screen`, `lighten`, `color-dodge`,
  `overlay`, `soft-light`, `multiply`. Mapped to `GlobalCompositeOperation` in
  `renderer.ts` (`normal` → `source-over`).

### 3.4 Default state — `src/lib/editor/defaults.ts`

All new state is minted through `createArtwork()` / `createLayer()` so it starts
**inside** the guardrails rather than tripping them on creation.

- `createLayer(overrides?, gradientIndex?)` — defaults: `structure: radial`,
  `position: {0.5,0.5}`, `angle: 45`, `size: 1`, `depth: 0.5`, `detail: 0.5`,
  glow off (`radius 40`, `intensity 0.5`), shadow off (`blur 32`, `offsetY 18`,
  `color rgba(5,7,13,0.55)`), `blur 0`, `opacity 1`, `blend normal`. The
  gradient is seeded from `GRADIENT_PRESETS[gradientIndex % n]`.
- `createArtwork(overrides?)` — `aspect: square`, `background: #05070d`,
  `vignette: 0.35`, `grain: 0.08`, and two starter layers: a `mesh` "Base field"
  (`size 1.35`) and a `radial` "Accent bloom" (`blend screen`, glow on).
- Ids come from a module-local monotonic counter (`nextId`) — no `uuid`
  dependency, and no `Math.random`/`Date.now` in the pure core.

---

## 4. Colour system — `src/lib/editor/palette.ts`

This module defines what "design-compliant colour" **means**. Do not hard-code
hex values anywhere else.

### 4.1 Brand palette

`BRAND_PALETTE` — 12 approved swatches (name → hex):

`Void #05070d`, `Ink #0d1117`, `Electric #4c8dff`, `Ultramarine #2b3fff`,
`Cyan #22d3ee`, `Teal #14b8a6`, `Violet #8b5cf6`, `Magenta #e935c1`,
`Coral #ff5c7a`, `Amber #ffb347`, `Lime #a3e635`, `Mist #e6edf3`.

`PALETTE_TOLERANCE = 0.06` — max normalised RGB distance a colour may drift from
a swatch and still count as on-brand.

`GRADIENT_PRESETS` — ready-made on-brand gradient-maps: **Nebula**, **Signal**,
**Aurora**, **Ember**.

### 4.2 Colour math (pure, exported)

| Function | Purpose |
| --- | --- |
| `hexToRgb(hex)` | Parse `#rgb`/`#rrggbb` → `{r,g,b}` (0..255) or `null`. Leading `#` optional, whitespace trimmed; the whole string is validated (partial garbage like `#4c8dfg` is rejected). |
| `parseColor(color)` | Parse hex *or* `rgb()`/`rgba()` → `{rgb, alpha}` or `null` (used for shadow colours). |
| `colorDistance(a,b)` | Normalised Euclidean RGB distance (0..~1.732). |
| `luminance(rgb)` | WCAG relative luminance (0..1). |
| `contrastRatio(a,b)` | WCAG contrast ratio (1..21). |
| `contrastRatioFromLuminance(la,lb)` | Contrast ratio from pre-computed luminances. |
| `isOnBrand(hex, tol?)` / `isOnBrandRgb(rgb, tol?)` | True if within `tol` of any swatch. |
| `nearestSwatch(hex)` | Closest brand swatch (for "snap to brand"). |

---

## 5. Render pipeline — `src/lib/render`

**Defining idea:** structure supplies *form* (grayscale), the gradient-map
supplies *colour* — always separable.

### 5.1 Structures — `structures.ts` (pure)

`generateField(layer, {width, height}) → Float32Array` (values 0..1), evaluated
in normalised space so it is resolution-independent. Inputs consumed:
`position` (centre), `size`×`depth` (scale, via `depthScale = 0.6 + depth*0.8`),
`angle` (direction), `detail` (→ `freq = 1 + detail*6`, `octaves = 2 +
round(detail*4)`). Aspect-corrected so radial forms stay circular.

Per-kind sampling:

| Kind | Field |
| --- | --- |
| `radial` | `1 - distance` from centre. |
| `linear` | projection onto the angle vector, remapped to 0..1. |
| `conic` | angle around centre × `freq`, wrapped. |
| `rings` | `0.5 + 0.5·sin(2π · freq · distance)` bands. |
| `mesh` | blended sinusoids + radial falloff (painterly mesh gradient). |
| `noise` | fractal Brownian motion (`fbm`) of value-noise + falloff. |
| `waves` | sinusoidal wavefronts along the angle with a lateral wobble. |
| `spiral` | two-arm `sin(distance·freq·4 − angle·2)` sweep + falloff. |
| `interference` | ripples from two sources spaced along the angle, summed. |
| `hexagon` / `triangle` / `diamond` / `star` / `cross` | signed-distance silhouettes, rotated by `angle`; the field ramps from 0 at the soft edge to 1 deep inside (`shapeShade`), so the gradient-map shades the icon. |
| `grid` | thin bright lines on cell boundaries (`freq`-scaled), radial falloff. |
| `orbits` | thin concentric strokes + bright core, faded radially. |

Noise is deterministic (seedless `hash2`/`valueNoise`), so a given layer renders
identically every time — important for reproducible exports and stable tests.

### 5.2 Gradient-map — `gradientMap.ts` (pure, unit-tested)

- `buildLut(gradient) → { data: Uint8ClampedArray[256*3] }`: sorts stops,
  handles 0/1/≥2 stops, linearly interpolates a 256-entry RGB LUT.
- `applyGradientMap(field, lut, out)`: writes RGBA into `out`
  (`width*height*4`). **Alpha is driven by the field value** — dark parts of a
  structure fall to transparency, which is what lets layers stack without hard
  edges. Field values are clamped to 0..1.

### 5.3 Compositor — `renderer.ts` (browser-only)

`renderArtwork(artwork, targetCanvas, opts?)`:

1. Size the target to the aspect preset (or the `opts.width`/`opts.height`
   override); fill `background`. Resizing is skipped when dims are unchanged.
2. Compute the internal field size, capped at `opts.fieldLongEdge` (default
   `FIELD_LONG_EDGE = 512`) on the long edge, and scale layer canvases up to
   output size (keeps interactive editing cheap).
3. For each **visible**, non-zero-opacity layer (bottom → top):
   `generateField` → `buildLut` → `applyGradientMap` into an offscreen canvas;
   then apply `blur` (`ctx.filter`), `shadow` (canvas shadow), and `glow` (an
   additive `lighter` blurred, tinted copy drawn beneath, with the shadow
   state cleared so it isn't double-drawn); composite with `globalAlpha =
   opacity` and the mapped blend mode. Effect radii (blur/shadow/glow) are
   authored in preset pixels and scaled by the output-to-preset ratio, so a
   downsized preview matches the export. Per-layer render work is cached
   against the immutable layer objects (WeakMap) — untouched layers reuse
   their canvas across frames.
4. Artwork-level **vignette** (radial multiply) then **grain** (low-res tile
   of RGB noise around mid-grey, composited with `overlay`; cached by size
   and amount).

`exportPng(artwork) → dataURL`: renders at full preset resolution with
`fieldLongEdge` set to the long edge, so structure fields are generated **1:1**
(the interactive 512px cap applies only to the live preview), and returns a
PNG data URL.

---

## 6. State — `src/state/store.ts`

A single Zustand store is the **only** place artwork state is mutated.

State: `{ artwork: Artwork, selectedLayerId: string | null }`.

Mutators / API:

| Member | Effect |
| --- | --- |
| `selectLayer(id)` | Set selection. |
| `updateArtwork(patch)` | Shallow-merge artwork-level fields. |
| `addLayer()` | Append a new layer (no-op at `LIMITS.maxLayers`); selects it. |
| `removeLayer(id)` | Delete; reselects the top remaining layer if needed. |
| `duplicateLayer(id)` | Insert a deep copy (fresh id, cloned nested objects) above the source (respects max); selects the copy. |
| `updateLayer(id, patch)` | Shallow-merge one layer. |
| `moveLayer(id, "up"\|"down")` | Reorder within the stack array. |
| `randomize()` | Replace the composition via `randomizeArtwork` (`src/lib/editor/randomize.ts`) — a pure, injectable-RNG generator that keeps id/name/aspect and mints 2–4 layers entirely inside the guardrails (preset gradients, dark on-brand background, safe blend/opacity/blur ranges). Bound to the toolbar Randomize button and the global `R` shortcut (no modifiers, ignored while typing in form fields). |
| `reset()` | Replace with a fresh `createArtwork()`. |

Guardrails are evaluated in the components (memoised per `artwork` reference)
rather than through the store.

`selectSelectedLayer(state)` is the selector the inspector uses.

**Stack-order invariant:** the `layers` array is stack order with index 0 at the
bottom. The UI list reverses for display (top-of-stack first); `moveLayer`
operates on array order. Don't conflate the two.

---

## 7. Guardrails — `src/lib/editor/guardrails.ts`

The product's hard guardrails: pure functions over an `Artwork` returning
`Violation[]`. `evaluate(artwork)` runs all rules; `isCompliant(artwork)` is
true when there are **no `error`-severity** violations. `errorsOf` / `warningsOf`
partition the list.

- Severity `error` → **blocks export**.
- Severity `warning` → advisory only.

`Violation = { code, severity, message, layerId? }`. A `layerId` makes the
violation clickable-to-select in the UI.

### 7.1 `LIMITS` (the central quality bar)

| Key | Value | Used by |
| --- | --- | --- |
| `maxLayers` | 8 | `layers/too-many` |
| `minLayers` | 1 | `layers/none-visible` |
| `minEffectiveOpacity` | 0.04 | `opacity/near-zero`, contrast gate |
| `minBackgroundContrast` | 1.6 | `contrast/low-vs-background` |
| `maxBlur` | 160 | `blur/excessive` |
| `maxTotalBlur` | 320 | `blur/total-excessive` |
| `minGradientStops` | 2 | `gradient/too-few-stops` |
| `maxVignette` | 0.85 | `vignette/excessive` |

### 7.2 Rule catalogue

| Code | Severity | Trigger |
| --- | --- | --- |
| `layers/too-many` | error | `layers.length > maxLayers` |
| `layers/none-visible` | error | fewer than `minLayers` **effectively** visible layers (`visible` **and** `opacity >= minEffectiveOpacity` — a lone transparent layer cannot produce a compliant blank export) |
| `palette/off-brand-background` | error | `background` not within palette tolerance |
| `gradient/too-few-stops` | error | a layer gradient has `< minGradientStops` |
| `palette/off-brand` | error | any gradient stop off-brand |
| `palette/off-brand-glow` | error | enabled glow with an off-brand custom colour |
| `palette/off-brand-shadow` | error | enabled shadow whose colour is off-brand or unparseable |
| `state/invalid-value` | error | NaN / out-of-range numerics (layer opacity, blur, size, depth, detail, angle, position, gradient stop positions; artwork vignette, grain) |
| `vignette/excessive` | warning | `vignette > maxVignette` |
| `blur/total-excessive` | warning | Σ visible-layer blur `> maxTotalBlur` |
| `background/degenerate` | warning | background sits at mid-grey (low depth) |
| `opacity/near-zero` | warning | visible layer with `opacity < minEffectiveOpacity` |
| `blur/excessive` | warning | layer `blur > maxBlur` |
| `contrast/low-vs-background` | warning | visible layer's peak colour barely separates from background |

### 7.3 Two-level enforcement

Guardrails are enforced at **two** levels and both must be maintained together:

1. **UI constrains input** — `SwatchPicker` only offers approved swatches (so
   off-brand colour can't enter by hand); Export is disabled unless
   `isCompliant()`.
2. **`guardrails.ts` is the pure backstop** — catches any non-compliant state
   reached programmatically (import, duplication, future features).

When you add a new way to reach non-compliant state, cover **both** levels and
add a test.

---

## 8. UI — `src/components` + `src/app`

`src/app/page.tsx` is the editor shell: a three-pane desktop layout that
collapses to stacked panes under Tailwind's `lg` breakpoint for mobile.

```
┌───────── Toolbar (aspect · settings · Export PNG) ─────────┐
│ Layers rail   │        Canvas stage         │  Inspector    │
│ (LayerPanel)  │      (EditorCanvas)         │ (ControlPanel)│
│ GuardrailPanel│                             │               │
└────────────────────────────────────────────────────────────┘
   desktop ≥ lg: three columns · mobile: stacked (canvas first)
```

| Component | Responsibility |
| --- | --- |
| `Toolbar.tsx` | Aspect presets, artwork settings popover (background/vignette/grain), Randomize (button + global `R` shortcut), Reset, and **Export PNG — disabled until `isCompliant()`** (the hard-guardrail enforcement point). |
| `EditorCanvas.tsx` | Subscribes to the whole artwork; repaints via `requestAnimationFrame` so slider drags stay smooth. Measures its stage (ResizeObserver) and draws at displayed size × `devicePixelRatio` (capped at preset resolution); the renderer scales effect radii so the preview matches the export. |
| `LayerPanel.tsx` | The stack, rendered **top-of-stack first** (reversed). Visibility toggle, select, reorder, duplicate, delete; add is capped at `maxLayers`. |
| `ControlPanel.tsx` | The inspector for the selected layer. Every editable variable wired straight to `updateLayer` — no local state. |
| `GuardrailPanel.tsx` | Live violation readout (errors then warnings); clicking a layer-scoped violation selects that layer; shows a Compliant/blocking badge. |
| `controls/Slider.tsx` | Labelled range + readout (`asPercent`/`asPx`/`asDeg` formatters). |
| `controls/Select.tsx` | Labelled enum dropdown. |
| `controls/SwatchPicker.tsx` | Palette-only colour picker (front-door guardrail). |

**Theme note:** the editor chrome uses the dark `panel`/`ink`/`accent` Tailwind
theme (`tailwind.config.ts`). This is intentionally distinct from the artwork's
brand palette in `palette.ts` — never mix the two.

---

## 9. Export

Export is the single enforcement point that makes the guardrails "hard":

1. `Toolbar` computes `isCompliant(artwork)`; the Export button is disabled and
   the handler early-returns when false.
2. On click, `exportPng(artwork)` re-renders at full preset resolution and
   triggers a client-side download named from the artwork name.

There is no server round-trip.

---

## 10. Module map

```
src/
  app/
    layout.tsx          Root layout, metadata, viewport, globals import
    globals.css         Tailwind layers + range-input & scrollbar styling
    page.tsx            Three-pane editor shell (client component)
  components/
    Toolbar.tsx  EditorCanvas.tsx  LayerPanel.tsx
    ControlPanel.tsx    GuardrailPanel.tsx
    controls/  Slider.tsx  Select.tsx  SwatchPicker.tsx
  lib/
    editor/  types.ts  palette.ts  defaults.ts  guardrails.ts
    render/  structures.ts  gradientMap.ts  renderer.ts
  state/
    store.ts
tests: src/lib/editor/guardrails.test.ts · palette.test.ts
       src/lib/render/gradientMap.test.ts · structures.test.ts
       src/state/store.test.ts
config: next.config.mjs · postcss.config.mjs · tsconfig.json
        vitest.config.ts · eslint.config.mjs (Tailwind 4 theme lives in
        src/app/globals.css via @theme)
ci:     .github/workflows/ci.yml (typecheck + lint + test + build)
```

---

## 11. Extending the editor

**To add a new visual variable:**

1. Add the field to the relevant type in `types.ts`.
2. Seed a default in `defaults.ts` (so new state is born compliant).
3. Wire a control in `ControlPanel.tsx` (or `Toolbar.tsx` for artwork-level),
   bound to `updateLayer` / `updateArtwork`.
4. Consume it in `renderer.ts` (or `structures.ts` if it changes *form*).
5. If it can produce non-compliant output, add a rule in `guardrails.ts` +
   `LIMITS` entry, and cover it in `guardrails.test.ts`.

**To add a structure kind:** extend `StructureKind`/`STRUCTURE_KINDS`, add a
`case` in `sampleStructure` (`structures.ts`). No renderer change needed.

**To change the brand:** edit `BRAND_PALETTE`, `GRADIENT_PRESETS`, and
`PALETTE_TOLERANCE` in `palette.ts` — everything else derives from them.

---

## 12. Testing & verification

- **Unit tests (Vitest, node env):** `guardrails.test.ts` (every rule code),
  `palette.test.ts` (colour math, parsers, tolerance), `gradientMap.test.ts`
  (LUT build/edge cases, alpha-from-field), `structures.test.ts` (determinism,
  range, aspect correction), and `store.test.ts` (all mutators). Pure core +
  store only — no DOM.
- **What tests do NOT cover:** canvas output. Rendering changes are verified by
  `npm run build && npm run start` and driving the page in a browser
  (headless Chromium is pre-installed; launch with `--no-sandbox
  --use-gl=swiftshader`), checking for non-blank canvas pixels and an
  error-free console.
- Before committing non-trivial changes: `npm run typecheck && npm run lint &&
  npm run test`.

Single test runs: `npx vitest run src/lib/editor/guardrails.test.ts` ·
`npx vitest run -t "off-brand"`.

---

## 13. Build & tooling

| Command | Purpose |
| --- | --- |
| `npm run dev` | Dev server (`http://localhost:3000`). |
| `npm run build` | Production build (also type-checks). |
| `npm run start` | Serve the production build. |
| `npm run lint` | ESLint (flat config, `eslint .`). |
| `npm run typecheck` | `tsc --noEmit` (strict). |
| `npm run test` / `test:watch` | Vitest. |

CI (`.github/workflows/ci.yml`) runs typecheck + lint + test + build on every
push/PR to `main`. Node >= 22 is required (`engines` in `package.json`).

---

## 14. Known limitations & future work

- **No persistence** — artwork is in-memory only; reload loses work. Candidates:
  localStorage autosave, JSON export/import, or a backend.
- **No undo/redo** — the store has no history stack.
- **Placeholder brand spec** — `LIMITS`, `BRAND_PALETTE`, and `GRADIENT_PRESETS`
  are reasonable defaults, not the finalised brand system.
- **Grain/vignette are artwork-level only** — not per-layer.
- **Export cost** — export renders fields 1:1 and runs `ctx.filter` blur at
  full preset resolution, so it can take a moment on low-end devices. The
  interactive preview renders at display size with capped fields and is cheap;
  only the one-shot export pays full price.
- **Main-thread rendering** — field generation is pure and could move to a
  worker/OffscreenCanvas if profiling ever demands it.
- **Single artwork** — no multi-artwork/gallery concept.
```
