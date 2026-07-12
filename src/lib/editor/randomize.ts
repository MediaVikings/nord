/**
 * Randomize: mint a fresh, guardrail-compliant artwork composition.
 *
 * Pure and injectable-RNG so it is unit-testable and reproducible. Every value
 * is drawn from inside the guardrail limits and every colour comes from the
 * approved gradient presets / palette, so a randomized artwork is compliant by
 * construction — the same "start inside the guardrails" rule as `defaults.ts`.
 */

import { createLayer } from "./defaults";
import { GRADIENT_PRESETS } from "./palette";
import type { Artwork, BlendMode, Layer, StructureKind } from "./types";
import { STRUCTURE_KINDS } from "./types";

/** A random source returning uniform values in [0, 1). */
export type Rng = () => number;

/** Small deterministic PRNG for reproducible tests and shareable seeds. */
export function mulberry32(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function range(rng: Rng, lo: number, hi: number): number {
  return lo + rng() * (hi - lo);
}

function pick<T>(rng: Rng, list: readonly T[]): T {
  return list[Math.floor(rng() * list.length) % list.length];
}

/** Dark on-brand backgrounds keep every gradient preset reading vibrantly. */
const BACKGROUNDS = ["#05070d", "#0d1117"] as const;

/** Blend modes that layer safely over a dark background without blowing out. */
const UPPER_BLENDS: BlendMode[] = ["screen", "lighten", "overlay", "soft-light"];

/** Full-bleed shader fields that work as the base of a stack. */
const BASE_STRUCTURES: StructureKind[] = [
  "mesh",
  "noise",
  "linear",
  "waves",
  "radial",
  "spiral",
];

function randomLayer(rng: Rng, index: number, isBase: boolean): Layer {
  const structure = isBase
    ? pick(rng, BASE_STRUCTURES)
    : pick(rng, STRUCTURE_KINDS);
  const glowOn = !isBase && rng() < 0.5;
  return createLayer(
    {
      name: `${structure[0].toUpperCase()}${structure.slice(1)} ${index + 1}`,
      structure,
      position: isBase
        ? { x: 0.5, y: 0.5 }
        : { x: range(rng, 0.25, 0.75), y: range(rng, 0.25, 0.75) },
      angle: Math.round(range(rng, 0, 360)),
      size: isBase ? range(rng, 1.1, 1.8) : range(rng, 0.5, 1.3),
      depth: range(rng, 0.2, 0.9),
      detail: range(rng, 0.2, 0.85),
      blend: isBase ? "normal" : pick(rng, UPPER_BLENDS),
      opacity: isBase ? 1 : range(rng, 0.65, 1),
      blur: !isBase && rng() < 0.3 ? Math.round(range(rng, 8, 48)) : 0,
      glow: {
        enabled: glowOn,
        radius: Math.round(range(rng, 24, 90)),
        intensity: range(rng, 0.3, 0.7),
        color: "", // defaults to the layer's brightest stop — always on-brand
      },
    },
    Math.floor(rng() * GRADIENT_PRESETS.length),
  );
}

/**
 * Produce a new random composition, preserving the artwork's identity (id,
 * name) and output settings (aspect) so randomizing feels like reshuffling the
 * canvas, not opening a different document.
 */
export function randomizeArtwork(
  current: Artwork,
  rng: Rng = Math.random,
): Artwork {
  const layerCount = 2 + Math.floor(rng() * 3); // 2..4
  const layers: Layer[] = [];
  for (let i = 0; i < layerCount; i += 1) {
    layers.push(randomLayer(rng, i, i === 0));
  }
  return {
    ...current,
    background: pick(rng, BACKGROUNDS),
    vignette: range(rng, 0.15, 0.5),
    grain: range(rng, 0.02, 0.14),
    layers,
  };
}
