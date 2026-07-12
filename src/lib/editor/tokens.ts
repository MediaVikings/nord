/**
 * Pure parser for the Figma design-token export (`light.tokens.json`).
 *
 * The token file is the upstream source of truth for brand colour; this module
 * turns a curated allowlist of token paths into the editor's `Swatch` list.
 * Every failure throws with the offending path so a bad or incomplete export
 * breaks the build/tests loudly instead of silently shrinking the palette.
 */

/** Picker grouping for a swatch: core brand, accent, or surface colour. */
export type SwatchGroup = "Kern" | "Akzent" | "Fläche";

export const SWATCH_GROUPS: SwatchGroup[] = ["Kern", "Akzent", "Fläche"];

export interface Swatch {
  name: string;
  hex: string;
  group: SwatchGroup;
  /** May be used as the artwork background (enforced by a guardrail error). */
  backgroundEligible: boolean;
}

export interface PaletteTokenEntry {
  /** Dot-separated path into the token tree, e.g. "brand.onyx". */
  path: string;
  /** Display name for the swatch in the editor UI. */
  name: string;
  /** Which picker group the swatch renders under. */
  group: SwatchGroup;
  /** Whether the swatch may serve as the artwork background. */
  backgroundEligible: boolean;
}

/**
 * The curated brand set exposed as selectable swatches, ordered dark → light.
 * Only opaque colour tokens belong here; semantic aliases of the same hex
 * (bg/text/border roles) are intentionally left out.
 */
export const PALETTE_TOKENS: PaletteTokenEntry[] = [
  { path: "brand.onyx", name: "Onyx", group: "Kern", backgroundEligible: true },
  { path: "MVG_Lavender_75", name: "Lavender 75", group: "Kern", backgroundEligible: true },
  { path: "MVG_Lavender", name: "Lavender", group: "Kern", backgroundEligible: false },
  { path: "accent.link-hover", name: "Violet 50", group: "Akzent", backgroundEligible: false },
  { path: "brand.violet", name: "Violet", group: "Akzent", backgroundEligible: false },
  { path: "brand.lime", name: "Lime", group: "Akzent", backgroundEligible: false },
  { path: "MVG_Lavender_25", name: "Lavender 25", group: "Fläche", backgroundEligible: true },
  { path: "brand.sand", name: "Sand", group: "Fläche", backgroundEligible: true },
  { path: "brand.cloud", name: "Cloud", group: "Fläche", backgroundEligible: true },
  { path: "bg.secondary", name: "White", group: "Fläche", backgroundEligible: true },
];

const HEX_PATTERN = /^#[0-9a-fA-F]{6}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

/** Follow a dot-path through the token tree; null when any segment is missing. */
function tokenAtPath(tree: unknown, path: string): unknown {
  let node: unknown = tree;
  for (const segment of path.split(".")) {
    if (!isRecord(node)) return null;
    node = node[segment];
  }
  return node ?? null;
}

/**
 * Extract the allowlisted swatches from a DTCG-style token tree. Each entry
 * must resolve to an opaque `$type: "color"` token carrying a 6-digit
 * `$value.hex`; anything else throws, naming the path.
 */
export function extractSwatches(
  tree: unknown,
  entries: PaletteTokenEntry[] = PALETTE_TOKENS,
): Swatch[] {
  return entries.map(({ path, name, group, backgroundEligible }) => {
    const token = tokenAtPath(tree, path);
    if (!isRecord(token)) {
      throw new Error(`Design token "${path}" is missing from the token file.`);
    }
    if (token.$type !== "color") {
      throw new Error(`Design token "${path}" is not a color token.`);
    }
    const value = token.$value;
    if (!isRecord(value)) {
      throw new Error(`Design token "${path}" has no $value object.`);
    }
    if (value.alpha !== 1) {
      throw new Error(
        `Design token "${path}" is not opaque (alpha ${String(value.alpha)}); swatches must be solid colours.`,
      );
    }
    if (typeof value.hex !== "string" || !HEX_PATTERN.test(value.hex)) {
      throw new Error(
        `Design token "${path}" has an invalid hex value: ${String(value.hex)}.`,
      );
    }
    return { name, hex: value.hex.toLowerCase(), group, backgroundEligible };
  });
}
