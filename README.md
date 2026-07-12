# Nord

Internal editor for creating high-quality, vibrant, techy, brand-abstract imagery for digital use cases — mobile and desktop.

An artwork is a stack of procedurally-generated layers composited on a canvas. Every visual variable is editable per layer: **structure, gradient-map, sizing, depth, glow, shadow, blur, opacity, blend mode**, plus artwork-level **vignette** and **grain**. **Hard guardrails** enforce a brand palette and quality bar, and gate PNG export on compliance.

## Getting started

```bash
npm install
npm run dev        # http://localhost:3000
```

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Production build (type-checks) |
| `npm run start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run test` | Vitest (run once) |

## Stack

Next.js 14 (App Router) · React 18 · TypeScript · Tailwind CSS · Zustand · Canvas 2D · Vitest.

See [`CLAUDE.md`](./CLAUDE.md) for architecture.
