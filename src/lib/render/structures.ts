/**
 * Structure generators.
 *
 * Each generator fills a grayscale field (Float32Array, values 0..1) that the
 * gradient-map is later applied to. Keeping structures grayscale — colour comes
 * exclusively from the gradient-map — is what makes every layer coherent and
 * on-brand regardless of its form. All functions here are pure and framework
 * free so they can run in a worker or a test without a DOM.
 */

import type { Layer, StructureKind } from "../editor/types";

/** Cheap, deterministic value-noise so artwork is reproducible across renders. */
function hash2(x: number, y: number): number {
  const s = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return s - Math.floor(s);
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}

function valueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const tl = hash2(xi, yi);
  const tr = hash2(xi + 1, yi);
  const bl = hash2(xi, yi + 1);
  const br = hash2(xi + 1, yi + 1);
  const u = smooth(xf);
  const v = smooth(yf);
  const top = tl + (tr - tl) * u;
  const bottom = bl + (br - bl) * u;
  return top + (bottom - top) * v;
}

/** Fractal Brownian motion for organic fields. */
function fbm(x: number, y: number, octaves: number): number {
  let value = 0;
  let amplitude = 0.5;
  let freq = 1;
  for (let i = 0; i < octaves; i += 1) {
    value += amplitude * valueNoise(x * freq, y * freq);
    freq *= 2;
    amplitude *= 0.5;
  }
  return value;
}

export interface FieldOptions {
  width: number;
  height: number;
}

/**
 * Produce the grayscale field for a layer. Coordinates are evaluated in a
 * normalised space (0..1) so structures are resolution-independent.
 */
export function generateField(layer: Layer, opts: FieldOptions): Float32Array {
  const { width, height } = opts;
  const field = new Float32Array(width * height);
  const cx = layer.position.x;
  const cy = layer.position.y;
  const scale = Math.max(0.05, layer.size);
  // depth pulls the structure "closer" (larger, softer) or "further" (tighter).
  const depthScale = 0.6 + layer.depth * 0.8;
  const rad = (layer.angle * Math.PI) / 180;
  const dirX = Math.cos(rad);
  const dirY = Math.sin(rad);
  // detail maps to frequency for periodic/organic structures.
  const freq = 1 + layer.detail * 6;
  const octaves = 2 + Math.round(layer.detail * 4);

  const aspect = width / height;

  for (let y = 0; y < height; y += 1) {
    const ny = y / height;
    for (let x = 0; x < width; x += 1) {
      const nx = x / width;
      // centre-relative coords, aspect-corrected so circles stay circular.
      const dx = ((nx - cx) * aspect) / (scale * depthScale);
      const dy = (ny - cy) / (scale * depthScale);
      field[y * width + x] = sampleStructure(
        layer.structure,
        nx,
        ny,
        dx,
        dy,
        dirX,
        dirY,
        freq,
        octaves,
      );
    }
  }
  return field;
}

function sampleStructure(
  kind: StructureKind,
  nx: number,
  ny: number,
  dx: number,
  dy: number,
  dirX: number,
  dirY: number,
  freq: number,
  octaves: number,
): number {
  switch (kind) {
    case "radial": {
      const dist = Math.sqrt(dx * dx + dy * dy);
      return clamp01(1 - dist);
    }
    case "linear": {
      // projection onto the direction vector, remapped to 0..1
      const proj = dx * dirX + dy * dirY;
      return clamp01(0.5 + proj * 0.5);
    }
    case "conic": {
      const ang = Math.atan2(dy, dx); // -PI..PI
      const base = (ang + Math.PI) / (2 * Math.PI);
      return clamp01((base * freq) % 1);
    }
    case "rings": {
      const dist = Math.sqrt(dx * dx + dy * dy);
      return clamp01(0.5 + 0.5 * Math.sin(dist * freq * Math.PI * 2));
    }
    case "mesh": {
      // Smooth blend of a few moving control points -> painterly mesh gradient.
      const a = Math.sin((nx + 0.13) * freq) + Math.cos((ny - 0.2) * freq);
      const b = Math.sin((nx - ny) * freq * 0.75);
      const v = (a + b) / 3;
      const falloff = clamp01(1 - Math.sqrt(dx * dx + dy * dy) * 0.5);
      return clamp01(0.5 + 0.5 * v) * (0.4 + 0.6 * falloff);
    }
    case "noise": {
      const v = fbm(nx * freq + 3.1, ny * freq + 1.7, octaves);
      const falloff = clamp01(1 - Math.sqrt(dx * dx + dy * dy) * 0.4);
      return clamp01(v) * (0.35 + 0.65 * falloff);
    }
    default:
      return 0;
  }
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
