/**
 * Hard guardrails for design-compliant, high-quality artwork.
 *
 * These are the product's "hard guardrails": deterministic, pure checks over an
 * {@link Artwork}. Anything reported at severity `"error"` blocks export; a
 * `"warning"` is advisory. The UI surfaces the results and disables Export when
 * any error is present. Keep every rule here pure and side-effect free so it can
 * be unit-tested (see `guardrails.test.ts`) and run on every state change.
 */

import {
  BACKGROUND_SWATCHES,
  contrastRatio,
  contrastRatioFromLuminance,
  hexToRgb,
  isBackgroundEligible,
  isOnBrand,
  isOnBrandRgb,
  luminance,
  nearestSwatch,
  parseColor,
} from "./palette";
import type { Artwork, Layer } from "./types";

export type Severity = "error" | "warning";

export interface Violation {
  code: string;
  severity: Severity;
  message: string;
  layerId?: string;
}

/** Tunable limits. Central so the "quality bar" lives in one obvious place. */
export const LIMITS = {
  maxLayers: 6,
  minLayers: 1,
  /** A layer this transparent is invisible clutter — flag it. */
  minEffectiveOpacity: 0.04,
  /** Minimum WCAG contrast between background and the brightest layer colour. */
  minBackgroundContrast: 1.9,
  /** Blur that erases all structure; beyond this a layer reads as a flat wash. */
  maxBlur: 120,
  /** Sum of blur across layers — too much and the whole piece goes muddy. */
  maxTotalBlur: 260,
  /** Every gradient-map needs at least this many stops to read as a gradient. */
  minGradientStops: 2,
  /** Guard against a near-black wash swallowing the composition. */
  maxVignette: 0.7,
  /** Grain past this stops reading as texture and starts reading as noise. */
  maxGrain: 0.3,
  /** Visible layers should span at least this many distinct brand hues. */
  minDistinctHues: 2,
} as const;

/**
 * A layer only contributes to the artwork when it is both flagged visible and
 * not effectively transparent — the renderer skips zero-opacity layers, so
 * counting them as "visible" would let a blank artwork through the export gate.
 */
function isEffectivelyVisible(layer: Layer): boolean {
  return layer.visible && layer.opacity >= LIMITS.minEffectiveOpacity;
}

/** True when `v` is a finite number within [lo, hi]. */
function inRange(v: number, lo: number, hi: number): boolean {
  return Number.isFinite(v) && v >= lo && v <= hi;
}

/**
 * Range/finiteness backstop: NaN or out-of-range values silently skip the
 * comparison-based rules (NaN fails every `<`/`>` check), so programmatic
 * state could otherwise reach export with degenerate values.
 */
function checkLayerValues(layer: Layer): Violation[] {
  const problems: string[] = [];
  if (!inRange(layer.opacity, 0, 1)) problems.push("opacity");
  if (!Number.isFinite(layer.blur) || layer.blur < 0) problems.push("blur");
  if (!Number.isFinite(layer.size) || layer.size <= 0) problems.push("size");
  if (!inRange(layer.depth, 0, 1)) problems.push("depth");
  if (!inRange(layer.detail, 0, 1)) problems.push("detail");
  if (!Number.isFinite(layer.angle)) problems.push("angle");
  if (!inRange(layer.position.x, 0, 1) || !inRange(layer.position.y, 0, 1)) {
    problems.push("position");
  }
  if (layer.gradient.some((s) => !inRange(s.position, 0, 1))) {
    problems.push("gradient stop position");
  }
  if (problems.length === 0) return [];
  return [
    {
      code: "state/invalid-value",
      severity: "error",
      message: `"${layer.name}" has out-of-range or non-finite values: ${problems.join(", ")}.`,
      layerId: layer.id,
    },
  ];
}

/** Brightest stop luminance in a layer's gradient-map (0..1). */
function peakLayerLuminance(layer: Layer): number {
  let peak = 0;
  for (const stop of layer.gradient) {
    const rgb = hexToRgb(stop.color);
    if (rgb) peak = Math.max(peak, luminance(rgb));
  }
  return peak;
}

function checkLayer(layer: Layer, background: string): Violation[] {
  const out: Violation[] = [];

  if (layer.gradient.length < LIMITS.minGradientStops) {
    out.push({
      code: "gradient/too-few-stops",
      severity: "error",
      message: `"${layer.name}" gradient-map needs at least ${LIMITS.minGradientStops} stops.`,
      layerId: layer.id,
    });
  }

  for (const stop of layer.gradient) {
    if (!isOnBrand(stop.color)) {
      out.push({
        code: "palette/off-brand",
        severity: "error",
        message: `"${layer.name}" uses off-brand colour ${stop.color}. Snap it to the brand palette.`,
        layerId: layer.id,
      });
    }
  }

  if (layer.glow.enabled && layer.glow.color && !isOnBrand(layer.glow.color)) {
    out.push({
      code: "palette/off-brand-glow",
      severity: "error",
      message: `"${layer.name}" glow colour ${layer.glow.color} is off-brand.`,
      layerId: layer.id,
    });
  }

  if (layer.shadow.enabled) {
    const shadow = parseColor(layer.shadow.color);
    if (!shadow || !isOnBrandRgb(shadow.rgb)) {
      out.push({
        code: "palette/off-brand-shadow",
        severity: "error",
        message: `"${layer.name}" shadow colour ${layer.shadow.color} is off-brand.`,
        layerId: layer.id,
      });
    }
  }

  out.push(...checkLayerValues(layer));

  if (layer.visible && layer.opacity < LIMITS.minEffectiveOpacity) {
    out.push({
      code: "opacity/near-zero",
      severity: "warning",
      message: `"${layer.name}" is visible but almost fully transparent (${Math.round(
        layer.opacity * 100,
      )}%).`,
      layerId: layer.id,
    });
  }

  if (layer.blur > LIMITS.maxBlur) {
    out.push({
      code: "blur/excessive",
      severity: "warning",
      message: `"${layer.name}" blur (${Math.round(layer.blur)}px) is high enough to erase its structure.`,
      layerId: layer.id,
    });
  }

  // A visible layer that never rises above the background contrast threshold
  // will not read at all — a common cause of "flat" artwork.
  if (layer.visible && layer.opacity >= LIMITS.minEffectiveOpacity) {
    const bg = hexToRgb(background);
    const peak = peakLayerLuminance(layer);
    if (bg) {
      const bgLum = luminance(bg);
      const ratio = contrastRatioFromLuminance(peak, bgLum);
      if (ratio < LIMITS.minBackgroundContrast) {
        out.push({
          code: "contrast/low-vs-background",
          severity: "warning",
          message: `"${layer.name}" barely separates from the background (contrast ${ratio.toFixed(2)}).`,
          layerId: layer.id,
        });
      }
    }
  }

  return out;
}

/** Run every guardrail over an artwork and return all violations. */
export function evaluate(artwork: Artwork): Violation[] {
  const out: Violation[] = [];

  if (artwork.layers.length > LIMITS.maxLayers) {
    out.push({
      code: "layers/too-many",
      severity: "error",
      message: `An artwork may have at most ${LIMITS.maxLayers} layers (has ${artwork.layers.length}).`,
    });
  }

  const visibleCount = artwork.layers.filter(isEffectivelyVisible).length;
  if (visibleCount < LIMITS.minLayers) {
    out.push({
      code: "layers/none-visible",
      severity: "error",
      message: "At least one layer must be visible (and not fully transparent).",
    });
  }

  if (!isOnBrand(artwork.background)) {
    out.push({
      code: "palette/off-brand-background",
      severity: "error",
      message: `Background ${artwork.background} is off-brand.`,
    });
  } else if (!isBackgroundEligible(artwork.background)) {
    // Suppressed when the off-brand error already fired: one problem, one error.
    const eligible = BACKGROUND_SWATCHES.map((s) => s.name).join(", ");
    out.push({
      code: "palette/background-not-eligible",
      severity: "error",
      message: `Background ${artwork.background} is a brand colour but not approved as a background. Use one of: ${eligible}.`,
    });
  }

  const artworkProblems: string[] = [];
  if (!inRange(artwork.vignette, 0, 1)) artworkProblems.push("vignette");
  if (!inRange(artwork.grain, 0, 1)) artworkProblems.push("grain");
  if (artworkProblems.length > 0) {
    out.push({
      code: "state/invalid-value",
      severity: "error",
      message: `Artwork has out-of-range or non-finite values: ${artworkProblems.join(", ")}.`,
    });
  }

  if (artwork.vignette > LIMITS.maxVignette) {
    out.push({
      code: "vignette/excessive",
      severity: "warning",
      message: `Vignette (${Math.round(artwork.vignette * 100)}%) is dark enough to crush the edges.`,
    });
  }

  if (artwork.grain > LIMITS.maxGrain) {
    out.push({
      code: "grain/excessive",
      severity: "warning",
      message: `Grain (${Math.round(artwork.grain * 100)}%) is heavy enough to read as noise.`,
    });
  }

  // A single-hue artwork reads flat; count distinct brand hues across the
  // stops of every layer that actually contributes to the composition.
  const visibleLayers = artwork.layers.filter(isEffectivelyVisible);
  if (visibleLayers.length > 0) {
    const hues = new Set(
      visibleLayers.flatMap((l) =>
        l.gradient.map((stop) => nearestSwatch(stop.color).name),
      ),
    );
    if (hues.size < LIMITS.minDistinctHues) {
      out.push({
        code: "palette/monochrome",
        severity: "warning",
        message: "Artwork reads monochrome — add a second brand hue.",
      });
    }
  }

  const totalBlur = artwork.layers
    .filter((l) => l.visible)
    .reduce((sum, l) => sum + l.blur, 0);
  if (totalBlur > LIMITS.maxTotalBlur) {
    out.push({
      code: "blur/total-excessive",
      severity: "warning",
      message: `Combined blur across layers (${Math.round(totalBlur)}px) will read as muddy.`,
    });
  }

  // Background contrast is measured against the WCAG luminance of a mid-grey
  // reference here only for the artwork-level checks; per-layer checks below are
  // richer. This keeps the top-level scan cheap.
  const bg = hexToRgb(artwork.background);
  if (bg && contrastRatio(bg, { r: 128, g: 128, b: 128 }) < 1.05) {
    out.push({
      code: "background/degenerate",
      severity: "warning",
      message: "Background sits at mid-grey; artwork may lack depth.",
    });
  }

  for (const layer of artwork.layers) {
    out.push(...checkLayer(layer, artwork.background));
  }

  return out;
}

/** Convenience: true when the artwork is safe to export (no errors). */
export function isCompliant(artwork: Artwork): boolean {
  return !evaluate(artwork).some((v) => v.severity === "error");
}

export function errorsOf(violations: Violation[]): Violation[] {
  return violations.filter((v) => v.severity === "error");
}

export function warningsOf(violations: Violation[]): Violation[] {
  return violations.filter((v) => v.severity === "warning");
}
