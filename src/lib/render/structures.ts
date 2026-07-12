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
    case "waves": {
      // Wavefronts perpendicular to the angle, with a gentle lateral wobble so
      // bands read organic rather than ruler-straight.
      const along = dx * dirX + dy * dirY;
      const across = -dx * dirY + dy * dirX;
      const phase = (along + 0.35 * Math.sin(across * freq)) * freq * Math.PI;
      return clamp01(0.5 + 0.5 * Math.sin(phase));
    }
    case "spiral": {
      const dist = Math.sqrt(dx * dx + dy * dy);
      const ang = Math.atan2(dy, dx);
      // Integer arm count keeps the field continuous across the -PI/PI seam.
      const v = 0.5 + 0.5 * Math.sin(dist * freq * 4 - ang * 2);
      const falloff = clamp01(1 - dist * 0.25);
      return clamp01(v) * (0.35 + 0.65 * falloff);
    }
    case "interference": {
      // Two ripple sources spaced along the angle direction.
      const d1 = Math.hypot(dx - dirX * 0.5, dy - dirY * 0.5);
      const d2 = Math.hypot(dx + dirX * 0.5, dy + dirY * 0.5);
      const w = freq * Math.PI * 2;
      const v = 0.5 + 0.25 * (Math.sin(d1 * w) + Math.sin(d2 * w));
      const falloff = clamp01(1 - Math.sqrt(dx * dx + dy * dy) * 0.3);
      return clamp01(v) * (0.35 + 0.65 * falloff);
    }
    case "hexagon": {
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const qx = Math.abs(rx);
      const qy = Math.abs(ry);
      const d = Math.max(qx * 0.866025 + qy * 0.5, qy) - 0.9;
      return shapeShade(d);
    }
    case "triangle": {
      // Equilateral triangle as the intersection of three half-planes
      // (circumradius 1, inradius 0.5); exact inside, close enough outside.
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const d = Math.max(
        ry - 0.5,
        Math.max(-0.866025 * rx - 0.5 * ry, 0.866025 * rx - 0.5 * ry) - 0.5,
      );
      return shapeShade(d);
    }
    case "diamond": {
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const d = Math.abs(rx) + Math.abs(ry) - 1;
      return shapeShade(d);
    }
    case "star": {
      // Five-point star: radius modulated by the angle around the centre.
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const dist = Math.sqrt(rx * rx + ry * ry);
      const ang = Math.atan2(ry, rx);
      const radius = 0.55 + 0.4 * Math.cos(5 * ang);
      return shapeShade(dist - radius);
    }
    case "cross": {
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const w = 0.3;
      const horizontal = Math.max(Math.abs(rx) - 1, Math.abs(ry) - w);
      const vertical = Math.max(Math.abs(rx) - w, Math.abs(ry) - 1);
      return shapeShade(Math.min(horizontal, vertical));
    }
    case "grid": {
      // Thin bright lines on cell boundaries, fading out radially so the grid
      // reads as an overlay graphic rather than wallpaper.
      const { x: rx, y: ry } = rotate(dx, dy, dirX, dirY);
      const cells = Math.max(1, freq * 0.75);
      const gx = Math.abs(frac(rx * cells + 0.5) - 0.5);
      const gy = Math.abs(frac(ry * cells + 0.5) - 0.5);
      const line = Math.max(1 - gx / 0.08, 1 - gy / 0.08);
      const dist = Math.sqrt(rx * rx + ry * ry);
      const falloff = clamp01(1 - dist * 0.45);
      return clamp01(line) * (0.25 + 0.75 * falloff);
    }
    case "orbits": {
      // Thin concentric strokes plus a bright core, like an orbit diagram.
      const dist = Math.sqrt(dx * dx + dy * dy);
      const t = Math.abs(frac(dist * freq * 0.75) - 0.5);
      const ring = clamp01(1 - t / 0.08);
      const core = clamp01(1 - dist * 5);
      const falloff = clamp01(1 - dist * 0.35);
      return clamp01(Math.max(ring * falloff, core));
    }
    default:
      return 0;
  }
}

/** Rotate centre-relative coords by the layer angle (dir is its unit vector). */
function rotate(
  dx: number,
  dy: number,
  dirX: number,
  dirY: number,
): { x: number; y: number } {
  return { x: dx * dirX + dy * dirY, y: -dx * dirY + dy * dirX };
}

/**
 * Shade a signed distance into a field value: 0 outside the shape, rising from
 * a soft edge toward 1 deep inside. The continuous ramp both antialiases the
 * silhouette and gives the gradient-map a full range to colour.
 */
function shapeShade(d: number): number {
  return clamp01(-d * 1.6);
}

function frac(v: number): number {
  return v - Math.floor(v);
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}
