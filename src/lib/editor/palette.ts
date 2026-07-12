/**
 * Approved brand palette and gradient presets.
 *
 * The guardrails (see `guardrails.ts`) treat this list as the source of truth
 * for "design-compliant" colour: every gradient stop, background and glow
 * colour must sit within {@link PALETTE_TOLERANCE} of one of these swatches.
 * Curate the brand here — do not scatter hard-coded hex values through the UI.
 */

export interface Swatch {
  name: string;
  hex: string;
}

/** The canonical brand swatches. Vibrant, techy, high-chroma by design. */
export const BRAND_PALETTE: Swatch[] = [
  { name: "Void", hex: "#05070d" },
  { name: "Ink", hex: "#0d1117" },
  { name: "Electric", hex: "#4c8dff" },
  { name: "Ultramarine", hex: "#2b3fff" },
  { name: "Cyan", hex: "#22d3ee" },
  { name: "Teal", hex: "#14b8a6" },
  { name: "Violet", hex: "#8b5cf6" },
  { name: "Magenta", hex: "#e935c1" },
  { name: "Coral", hex: "#ff5c7a" },
  { name: "Amber", hex: "#ffb347" },
  { name: "Lime", hex: "#a3e635" },
  { name: "Mist", hex: "#e6edf3" },
];

/** How far (0..1 in normalised RGB distance) a colour may drift from a swatch. */
export const PALETTE_TOLERANCE = 0.06;

export interface GradientPreset {
  name: string;
  stops: { color: string; position: number }[];
}

/** Ready-made, on-brand gradient-maps offered in the UI. */
export const GRADIENT_PRESETS: GradientPreset[] = [
  {
    name: "Nebula",
    stops: [
      { color: "#05070d", position: 0 },
      { color: "#2b3fff", position: 0.45 },
      { color: "#8b5cf6", position: 0.75 },
      { color: "#e935c1", position: 1 },
    ],
  },
  {
    name: "Signal",
    stops: [
      { color: "#0d1117", position: 0 },
      { color: "#14b8a6", position: 0.5 },
      { color: "#22d3ee", position: 1 },
    ],
  },
  {
    name: "Aurora",
    stops: [
      { color: "#05070d", position: 0 },
      { color: "#4c8dff", position: 0.4 },
      { color: "#22d3ee", position: 0.7 },
      { color: "#a3e635", position: 1 },
    ],
  },
  {
    name: "Ember",
    stops: [
      { color: "#05070d", position: 0 },
      { color: "#e935c1", position: 0.5 },
      { color: "#ff5c7a", position: 0.78 },
      { color: "#ffb347", position: 1 },
    ],
  },
];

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
