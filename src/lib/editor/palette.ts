/**
 * Approved brand palette and gradient presets.
 *
 * The guardrails (see `guardrails.ts`) treat this list as the source of truth
 * for "design-compliant" colour: every gradient stop, background and glow
 * colour must sit within {@link PALETTE_TOLERANCE} of one of these swatches.
 * The swatch values come from the Figma design-token export at the repo root
 * (`light.tokens.json`); curate which tokens are exposed in
 * `tokens.ts` (`PALETTE_TOKENS`) — do not scatter hard-coded hex values
 * through the UI.
 */

import lightTokens from "../../../light.tokens.json";
import { extractSwatches, type Swatch } from "./tokens";

export type { Swatch, SwatchGroup } from "./tokens";
export { SWATCH_GROUPS } from "./tokens";

/**
 * The canonical brand swatches, extracted from the design-token file at
 * module load. A missing or malformed token throws here, failing the build
 * and tests loudly rather than silently shrinking the palette.
 */
export const BRAND_PALETTE: Swatch[] = extractSwatches(lightTokens);

/** Swatches approved for use as the artwork background. */
export const BACKGROUND_SWATCHES: Swatch[] = BRAND_PALETTE.filter(
  (s) => s.backgroundEligible,
);

/** How far (0..1 in normalised RGB distance) a colour may drift from a swatch. */
export const PALETTE_TOLERANCE = 0.04;

/**
 * Look up a swatch by its display name. Throws on an unknown name — presets
 * and moods reference swatches by name, and a typo should fail the build and
 * tests loudly, matching `extractSwatches`.
 */
export function swatchByName(name: string): Swatch {
  const swatch = BRAND_PALETTE.find((s) => s.name === name);
  if (!swatch) {
    throw new Error(`Unknown brand swatch "${name}".`);
  }
  return swatch;
}

export interface GradientPreset {
  name: string;
  stops: { color: string; position: number }[];
}

/**
 * Preset gradient-maps described by swatch *name*, so a change in the token
 * export re-themes the presets automatically instead of drifting off-brand.
 */
const PRESET_SPECS: { name: string; stops: { swatch: string; position: number }[] }[] = [
  {
    name: "Ultraviolet",
    stops: [
      { swatch: "Onyx", position: 0 },
      { swatch: "Lavender 75", position: 0.35 },
      { swatch: "Lavender", position: 0.7 },
      { swatch: "Violet", position: 1 },
    ],
  },
  {
    name: "Volt",
    stops: [
      { swatch: "Onyx", position: 0 },
      { swatch: "Lavender", position: 0.45 },
      { swatch: "Lime", position: 1 },
    ],
  },
  {
    name: "Orchid",
    stops: [
      { swatch: "Lavender 75", position: 0 },
      { swatch: "Violet 50", position: 0.55 },
      { swatch: "Lavender 25", position: 1 },
    ],
  },
  {
    name: "Halo",
    stops: [
      { swatch: "Onyx", position: 0 },
      { swatch: "Violet 50", position: 0.5 },
      { swatch: "Cloud", position: 1 },
    ],
  },
];

/** Ready-made, on-brand gradient-maps offered in the UI. */
export const GRADIENT_PRESETS: GradientPreset[] = PRESET_SPECS.map((spec) => ({
  name: spec.name,
  stops: spec.stops.map(({ swatch, position }) => ({
    color: swatchByName(swatch).hex,
    position,
  })),
}));

export interface Rgb {
  r: number;
  g: number;
  b: number;
}

/** Parse a #rgb / #rrggbb string into 0..255 channels. Returns null if invalid. */
export function hexToRgb(hex: string): Rgb | null {
  const m = hex.trim().replace(/^#/, "");
  // Validate the whole string up front: parseInt accepts a valid prefix
  // ("5g" -> 5), which would silently mis-parse garbage into a wrong colour.
  if (!/^(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/.test(m)) return null;
  if (m.length === 3) {
    return {
      r: parseInt(m[0] + m[0], 16),
      g: parseInt(m[1] + m[1], 16),
      b: parseInt(m[2] + m[2], 16),
    };
  }
  return {
    r: parseInt(m.slice(0, 2), 16),
    g: parseInt(m.slice(2, 4), 16),
    b: parseInt(m.slice(4, 6), 16),
  };
}

/**
 * Parse a hex or rgb()/rgba() colour into channels + alpha. Shadow colours are
 * stored as rgba strings, so the guardrails need this wider parser to check
 * them for brand compliance. Returns null if the string is unrecognisable.
 */
export function parseColor(color: string): { rgb: Rgb; alpha: number } | null {
  const hex = hexToRgb(color);
  if (hex) return { rgb: hex, alpha: 1 };
  const m = /^rgba?\(\s*(\d{1,3})\s*,\s*(\d{1,3})\s*,\s*(\d{1,3})\s*(?:,\s*([\d.]+)\s*)?\)$/.exec(
    color.trim(),
  );
  if (!m) return null;
  const [r, g, b] = [m[1], m[2], m[3]].map(Number);
  if ([r, g, b].some((c) => c > 255)) return null;
  const alpha = m[4] === undefined ? 1 : Number(m[4]);
  if (!Number.isFinite(alpha) || alpha < 0 || alpha > 1) return null;
  return { rgb: { r, g, b }, alpha };
}

/** Normalised Euclidean distance between two colours, in [0, ~1.732]. */
export function colorDistance(a: Rgb, b: Rgb): number {
  const dr = (a.r - b.r) / 255;
  const dg = (a.g - b.g) / 255;
  const db = (a.b - b.b) / 255;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

/** Relative luminance (WCAG) of a colour, 0 (black) .. 1 (white). */
export function luminance(rgb: Rgb): number {
  const chan = (c: number) => {
    const s = c / 255;
    return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * chan(rgb.r) + 0.7152 * chan(rgb.g) + 0.0722 * chan(rgb.b);
}

/** WCAG contrast ratio between two colours, 1 (identical) .. 21 (black/white). */
export function contrastRatio(a: Rgb, b: Rgb): number {
  return contrastRatioFromLuminance(luminance(a), luminance(b));
}

/** WCAG contrast ratio from two pre-computed relative luminances. */
export function contrastRatioFromLuminance(la: number, lb: number): number {
  const [hi, lo] = la >= lb ? [la, lb] : [lb, la];
  return (hi + 0.05) / (lo + 0.05);
}

/** True when a colour is within tolerance of any approved brand swatch. */
export function isOnBrand(
  hex: string,
  tolerance: number = PALETTE_TOLERANCE,
): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  return isOnBrandRgb(rgb, tolerance);
}

/** RGB variant of {@link isOnBrand}, for colours parsed from rgba() strings. */
export function isOnBrandRgb(
  rgb: Rgb,
  tolerance: number = PALETTE_TOLERANCE,
): boolean {
  return BRAND_PALETTE.some((s) => {
    const swatch = hexToRgb(s.hex);
    return swatch !== null && colorDistance(rgb, swatch) <= tolerance;
  });
}

/** True when a colour is within tolerance of a background-eligible swatch. */
export function isBackgroundEligible(
  hex: string,
  tolerance: number = PALETTE_TOLERANCE,
): boolean {
  const rgb = hexToRgb(hex);
  if (!rgb) return false;
  return BACKGROUND_SWATCHES.some((s) => {
    const swatch = hexToRgb(s.hex);
    return swatch !== null && colorDistance(rgb, swatch) <= tolerance;
  });
}

/** Nearest approved swatch to an arbitrary colour (for "snap to brand"). */
export function nearestSwatch(hex: string): Swatch {
  const rgb = hexToRgb(hex) ?? { r: 0, g: 0, b: 0 };
  let best = BRAND_PALETTE[0];
  let bestDist = Infinity;
  for (const s of BRAND_PALETTE) {
    const swatch = hexToRgb(s.hex);
    if (!swatch) continue;
    const d = colorDistance(rgb, swatch);
    if (d < bestDist) {
      bestDist = d;
      best = s;
    }
  }
  return best;
}
