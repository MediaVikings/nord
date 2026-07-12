# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## What this is

Nord is an **internal, browser-based editor for generating high-quality, vibrant, techy brand-abstract imagery** for digital use cases. An artwork is a stack of procedurally-generated layers composited on a canvas; every visual variable in the brief — gradient-map, sizing, depth, structure, glow, shadow, vignette, blur, opacity — is an editable field on the layer/artwork model. **Hard guardrails** enforce that only design-compliant, high-quality artwork can be exported. The UI is responsive for both desktop (three-pane) and mobile (stacked).

Stack: Next.js 16 (App Router) · React 19 · TypeScript (strict) · Tailwind CSS 4 (CSS-first `@theme` in `globals.css`) · Zustand 5 · Vitest. Rendering is plain Canvas 2D — no WebGL/three.js.

## Commands

```bash
npm run dev          # Next dev server (http://localhost:3000)
npm run build        # production build (also runs type checking)
npm run start        # serve the production build
npm run lint         # ESLint (next/core-web-vitals)
npm run typecheck    # tsc --noEmit — run this; the editor is strict-typed
npm run test         # Vitest, run once
npm run test:watch   # Vitest, watch mode
npx vitest run src/lib/editor/guardrails.test.ts        # single test file
npx vitest run -t "off-brand"                            # single test by name
```

CI (`.github/workflows/ci.yml`) runs typecheck + lint + test + build on push/PR. Before committing non-trivial changes run `npm run typecheck && npm run lint && npm run test`.

## Architecture

The codebase is split into a **pure, DOM-free core** (`src/lib`, `src/state`) and a **browser rendering + UI layer** (`src/components`, the canvas parts of `src/lib/render`). Understanding that split is the key to being productive here — anything pure is unit-tested and framework-agnostic; anything touching `<canvas>`/`document` is client-only.

### Domain model — `src/lib/editor`

`types.ts` is the single source of truth. An `Artwork` has aspect/background/vignette/grain plus an ordered `Layer[]` (index 0 is the **bottom** of the stack). Each `Layer` carries all its editable variables and its own `gradient` (the gradient-map). Read this file first — every other module is shaped by it.

- `palette.ts` — the **approved brand palette**, gradient presets, and colour math (`hexToRgb`, `colorDistance`, `luminance`, `contrastRatio`, `isOnBrand`, `nearestSwatch`). This palette is what "design-compliant colour" means; do not hard-code hex values elsewhere.
- `defaults.ts` — `createArtwork` / `createLayer` factories. **All new state is minted here** so it starts inside the guardrails rather than tripping them on creation.
- `guardrails.ts` — the hard guardrails: pure functions over an `Artwork` returning `Violation[]`. Severity `"error"` **blocks export**; `"warning"` is advisory. `LIMITS` at the top of the file is the central "quality bar" (max layers, blur budgets, contrast floors, palette compliance, etc.). `isCompliant()` is the export gate. Add new rules here as pure checks and cover them in `guardrails.test.ts`.

### Render pipeline — `src/lib/render`

The defining idea: **structure supplies form (grayscale), the gradient-map supplies colour** — always separable.

1. `structures.ts` — pure generators that fill a grayscale `Float32Array` field from a layer's structure/size/depth/detail/position (`radial`, `linear`, `conic`, `mesh`, `rings`, `noise`). DOM-free.
2. `gradientMap.ts` — pure. `buildLut()` makes a 256-entry RGB LUT from gradient stops; `applyGradientMap()` maps a field → RGBA (alpha is driven by field value, which is what lets layers stack softly). Unit-tested.
3. `renderer.ts` — **browser-only** compositor. Per visible layer: generate field → gradient-map → blur/glow/shadow → composite with opacity + blend mode; then artwork-level vignette and grain. Preview fields render at a capped internal resolution (`FIELD_LONG_EDGE`) with per-layer canvases cached against the immutable layer objects; `exportPng()` renders at full preset resolution with **uncapped 1:1 fields**. Effect radii are authored in preset pixels and scaled to the output size.

When adding a visual variable: extend `types.ts` + `defaults.ts`, wire a control in `ControlPanel.tsx`, consume it in `renderer.ts` (or `structures.ts` if it changes form), and add a guardrail if it can produce non-compliant output.

### State — `src/state/store.ts`

A single Zustand store is the **only** place artwork state is mutated. Holds one `Artwork` + `selectedLayerId` and exposes granular mutators (add/remove/duplicate/move/update layer, update artwork). Guardrails are evaluated derived-style from `artwork`; the canvas re-renders from one subscription. `selectSelectedLayer` is the selector for the inspector.

### UI — `src/components`

`src/app/page.tsx` is the three-pane shell (layers rail + guardrails | canvas stage | inspector rail) that collapses to stacked panes under `lg`. Components are thin and read/write the store directly — no local copies of artwork state (avoids drift).

- `EditorCanvas.tsx` — subscribes to the whole artwork, re-renders on `requestAnimationFrame` so slider drags stay smooth.
- `LayerPanel.tsx` — the layer stack, rendered **top-of-stack first** (reversed from the array).
- `ControlPanel.tsx` — the inspector; every editable variable is wired straight to `updateLayer`.
- `Toolbar.tsx` — artwork settings + **Export PNG, disabled until `isCompliant()` is true** (the enforcement point for the hard guardrails).
- `GuardrailPanel.tsx` — live violation readout; clicking a layer-scoped violation selects that layer.
- `controls/` — `Slider`, `Select`, and `SwatchPicker`. `SwatchPicker` only offers approved brand swatches, so off-brand colour can't enter through the UI; the guardrail is the backstop for programmatic state.

## Conventions

- **Guardrails run at two levels**: the UI constrains input (palette-only swatch picker, export gate), and `guardrails.ts` is the pure backstop. When you add a way to reach non-compliant state, cover *both*.
- **Keep `src/lib` DOM-free.** Only `renderer.ts` and `src/components` may touch `document`/`<canvas>`. This is what keeps the core unit-testable without a DOM (Vitest runs in the `node` environment — see `vitest.config.ts`).
- **Layer array order = stack order**, index 0 at the bottom. The layer list reverses for display; don't confuse the two.
- Path alias `@/*` → `src/*`.
- The editor chrome uses the dark `panel`/`ink`/`accent` Tailwind theme (the `@theme` block in `src/app/globals.css`); this is intentionally distinct from the artwork's brand palette in `palette.ts` — don't mix them.

## Verifying visual changes

`typecheck`/`lint`/`test` cover the pure core but **not** the canvas output. To confirm a rendering change actually works, run `npm run build && npm run start` and drive the page in a browser (Playwright's headless Chromium under `~/Library/Caches/ms-playwright/`; launch with `--no-sandbox --use-gl=swiftshader`). Check that the canvas has non-blank pixels and the console is error-free.
