/**
 * Mood macro sliders — one slider drives many parameters at once.
 *
 * Each mood maps an intensity `t` in [0, 1] onto a bundle of artwork- and
 * layer-level parameters. Application is an *absolute lerp from a baseline*:
 * `applyMoodToArtwork(baseline, id, t)` is a pure function of its inputs, so
 * re-applying while dragging never compounds, and `t = 0` returns a deep-equal
 * copy of the baseline. Every numeric write is clamped to the control ranges
 * and guardrail {@link LIMITS}, and every colour comes verbatim from the brand
 * palette — a mood can never introduce a guardrail error by construction.
 *
 * Keep this module pure and DOM-free (see `moods.test.ts`).
 */

import { LIMITS } from "./guardrails";
import { GRADIENT_PRESETS, swatchByName } from "./palette";
import type { Artwork, Layer } from "./types";

export type MoodId =
  | "souveraen"
  | "lebendig"
  | "nahbar"
  | "fokussiert"
  | "mutig";

export interface MoodDefinition {
  id: MoodId;
  /** German display label. */
  label: string;
  /** One-line description for the UI. */
  description: string;
}

export const MOODS: MoodDefinition[] = [
  {
    id: "souveraen",
    label: "Souverän",
    description: "Ruhige Autorität: Tiefe, Gewicht, Kontrast.",
  },
  {
    id: "lebendig",
    label: "Lebendig",
    description: "Energie und Leuchtkraft: Glow, Detail, Lime-Akzent.",
  },
  {
    id: "nahbar",
    label: "Nahbar",
    description: "Weich und einladend: helle Flächen, sanfte Formen.",
  },
  {
    id: "fokussiert",
    label: "Fokussiert",
    description: "Präzise und konzentriert: alles auf den Punkt.",
  },
  {
    id: "mutig",
    label: "Mutig",
    description: "Kraftvoll und kontrastreich: Volt-Verlauf, volle Tiefe.",
  },
];

// UI control ranges the mood lerps must respect (mirrors ControlPanel).
const SIZE_MIN = 0.25;
const SIZE_MAX = 2;
const GLOW_RADIUS_MAX = 160;
const SHADOW_BLUR_MAX = 120;
const SHADOW_OFFSET_MAX = 80;

function clamp(v: number, lo: number, hi: number): number {
  return Math.min(hi, Math.max(lo, v));
}

function lerp(from: number, to: number, t: number): number {
  return from + (to - from) * t;
}

/** Lerp `from` toward `to`, clamped into [lo, hi]. */
function drive(from: number, to: number, t: number, lo: number, hi: number) {
  return clamp(lerp(from, to, t), lo, hi);
}

/** Fresh copies of a layer's nested objects so no baseline refs leak out. */
function cloneLayer(layer: Layer): Layer {
  return {
    ...layer,
    gradient: layer.gradient.map((s) => ({ ...s })),
    position: { ...layer.position },
    glow: { ...layer.glow },
    shadow: { ...layer.shadow },
  };
}

function presetStops(name: string) {
  const preset = GRADIENT_PRESETS.find((p) => p.name === name);
  if (!preset) throw new Error(`Unknown gradient preset "${name}".`);
  return preset.stops.map((s) => ({ ...s }));
}

function isEffectivelyVisible(layer: Layer): boolean {
  return layer.visible && layer.opacity >= LIMITS.minEffectiveOpacity;
}

type LayerRule = (layer: Layer, t: number) => void;
type ArtworkRule = (artwork: Artwork, t: number) => void;

interface MoodMapping {
  artwork: ArtworkRule;
  /** Applied to every layer (already a fresh clone — mutate freely). */
  eachLayer: LayerRule;
  /** Optional pass over the whole (cloned) layer stack for positional rules. */
  stack?: (layers: Layer[], t: number) => void;
}

const MAPPINGS: Record<MoodId, MoodMapping> = {
  souveraen: {
    artwork: (a, t) => {
      a.vignette = drive(a.vignette, 0.55, t, 0, LIMITS.maxVignette);
    },
    eachLayer: (l, t) => {
      l.depth = drive(l.depth, 0.85, t, 0, 1);
      l.shadow.enabled = l.shadow.enabled || t > 0.35;
      l.shadow.blur = drive(l.shadow.blur, 64, t, 0, SHADOW_BLUR_MAX);
      l.shadow.offsetY = drive(
        l.shadow.offsetY,
        36,
        t,
        -SHADOW_OFFSET_MAX,
        SHADOW_OFFSET_MAX,
      );
      if (t >= 0.7 && (l.blend === "screen" || l.blend === "color-dodge")) {
        l.blend = "normal";
      }
    },
  },

  lebendig: {
    artwork: (a, t) => {
      a.grain = drive(a.grain, 0.25, t, 0, LIMITS.maxGrain);
    },
    eachLayer: (l, t) => {
      l.glow.enabled = l.glow.enabled || t > 0.25;
      l.glow.intensity = drive(l.glow.intensity, 0.85, t, 0, 1);
      l.glow.radius = drive(l.glow.radius, 110, t, 0, GLOW_RADIUS_MAX);
      l.detail = drive(l.detail, 0.8, t, 0, 1);
      if (t >= 0.6 && l.blend === "normal") l.blend = "screen";
    },
    stack: (layers, t) => {
      if (t < 0.5) return;
      const top = [...layers].reverse().find(isEffectivelyVisible);
      const last = top?.gradient[top.gradient.length - 1];
      if (last) last.color = swatchByName("Lime").hex;
    },
  },

  nahbar: {
    artwork: (a, t) => {
      if (t >= 0.65) a.background = swatchByName("Sand").hex;
      a.vignette = drive(a.vignette, 0.1, t, 0, LIMITS.maxVignette);
    },
    eachLayer: (l, t) => {
      l.blur = drive(l.blur, 48, t, 0, LIMITS.maxBlur);
      l.size = drive(l.size, 1.6, t, SIZE_MIN, SIZE_MAX);
      l.opacity = drive(l.opacity, 0.8, t, LIMITS.minEffectiveOpacity, 1);
    },
  },

  fokussiert: {
    artwork: (a, t) => {
      a.vignette = drive(a.vignette, 0.5, t, 0, LIMITS.maxVignette);
      a.grain = drive(a.grain, 0, t, 0, LIMITS.maxGrain);
    },
    eachLayer: (l, t) => {
      l.blur = drive(l.blur, 0, t, 0, LIMITS.maxBlur);
      l.detail = drive(l.detail, 0.3, t, 0, 1);
      l.opacity = drive(l.opacity, 1, t, LIMITS.minEffectiveOpacity, 1);
      l.glow.intensity = drive(l.glow.intensity, 0.2, t, 0, 1);
    },
  },

  mutig: {
    artwork: (a, t) => {
      a.vignette = drive(a.vignette, 0.2, t, 0, LIMITS.maxVignette);
    },
    eachLayer: (l, t) => {
      l.depth = drive(l.depth, 0.85, t, 0, 1);
      l.size = drive(l.size, 1.5, t, SIZE_MIN, SIZE_MAX);
      l.glow.enabled = l.glow.enabled || t > 0.3;
      l.glow.intensity = drive(l.glow.intensity, 0.7, t, 0, 1);
      l.glow.radius = drive(l.glow.radius, 90, t, 0, GLOW_RADIUS_MAX);
      if (t >= 0.6 && l.blend === "normal") l.blend = "lighten";
    },
    stack: (layers, t) => {
      if (t < 0.5) return;
      const bottom = layers[0];
      if (bottom) bottom.gradient = presetStops("Volt");
    },
  },
};

/**
 * Apply mood `id` at intensity `t` to `baseline`, returning a new artwork.
 * Pure: the baseline is never mutated, and the result contains no references
 * into it (the renderer caches per-layer canvases by object identity).
 */
export function applyMoodToArtwork(
  baseline: Artwork,
  id: MoodId,
  t: number,
): Artwork {
  const intensity = clamp(t, 0, 1);
  const mapping = MAPPINGS[id];
  const layers = baseline.layers.map(cloneLayer);
  const artwork: Artwork = { ...baseline, layers };

  mapping.artwork(artwork, intensity);
  for (const layer of layers) mapping.eachLayer(layer, intensity);
  mapping.stack?.(layers, intensity);

  return artwork;
}
