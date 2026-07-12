/**
 * Gradient-map: turn a grayscale field into colour.
 *
 * A 256-entry lookup table is built once per layer from its gradient stops, then
 * every field sample indexes it. This is the defining operation of the editor —
 * structure supplies *form* (grayscale), the gradient-map supplies *colour*, and
 * the two are always separable. Pure and DOM-free so it is unit-tested directly.
 */

import { hexToRgb } from "../editor/palette";
import type { Gradient } from "../editor/types";

export interface Lut {
  /** Interleaved RGB, 256 entries * 3 channels. */
  data: Uint8ClampedArray;
}

/** Build a 256-step RGB LUT from gradient stops (any order, any count >= 1). */
export function buildLut(gradient: Gradient): Lut {
  const data = new Uint8ClampedArray(256 * 3);
  const stops = [...gradient]
    .map((s) => ({
      pos: clamp01(s.position),
      rgb: hexToRgb(s.color) ?? { r: 0, g: 0, b: 0 },
    }))
    .sort((a, b) => a.pos - b.pos);

  if (stops.length === 0) {
    return { data };
  }
  if (stops.length === 1) {
    const { rgb } = stops[0];
    for (let i = 0; i < 256; i += 1) {
      data[i * 3] = rgb.r;
      data[i * 3 + 1] = rgb.g;
      data[i * 3 + 2] = rgb.b;
    }
    return { data };
  }

  for (let i = 0; i < 256; i += 1) {
    const t = i / 255;
    // find the bracketing pair of stops
    let lo = stops[0];
    let hi = stops[stops.length - 1];
    for (let s = 0; s < stops.length - 1; s += 1) {
      if (t >= stops[s].pos && t <= stops[s + 1].pos) {
        lo = stops[s];
        hi = stops[s + 1];
        break;
      }
    }
    const span = hi.pos - lo.pos || 1;
    const f = clamp01((t - lo.pos) / span);
    data[i * 3] = lerp(lo.rgb.r, hi.rgb.r, f);
    data[i * 3 + 1] = lerp(lo.rgb.g, hi.rgb.g, f);
    data[i * 3 + 2] = lerp(lo.rgb.b, hi.rgb.b, f);
  }
  return { data };
}

/**
 * Apply a LUT to a grayscale field, writing straight RGBA into `out`.
 * `out` must be width*height*4 bytes. Alpha is driven by the field value so the
 * darkest parts of a structure fall away to transparency — this is what lets
 * layers stack without hard edges.
 */
export function applyGradientMap(
  field: Float32Array,
  lut: Lut,
  out: Uint8ClampedArray,
): void {
  const { data } = lut;
  for (let i = 0; i < field.length; i += 1) {
    const v = field[i] < 0 ? 0 : field[i] > 1 ? 1 : field[i];
    const idx = (v * 255) | 0;
    const o = i * 4;
    out[o] = data[idx * 3];
    out[o + 1] = data[idx * 3 + 1];
    out[o + 2] = data[idx * 3 + 2];
    out[o + 3] = Math.round(v * 255);
  }
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
