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
  contrastRatio,
  hexToRgb,
  isOnBrand,
  luminance,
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
  maxLayers: 8,
  minLayers: 1,
  /** A layer this transparent is invisible clutter — flag it. */
  minEffectiveOpacity: 0.04,
  /** Minimum WCAG contrast between background and the brightest layer colour. */
  minBackgroundContrast: 1.6,
  /** Blur that erases all structure; beyond this a layer reads as a flat wash. */
  maxBlur: 160,
  /** Sum of blur across layers — too much and the whole piece goes muddy. */
  maxTotalBlur: 320,
  /** Every gradient-map needs at least this many stops to read as a gradient. */
  minGradientStops: 2,
  /** Guard against a near-black wash swallowing the composition. */
  maxVignette: 0.85,
} as const;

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
      const ratio = (Math.max(peak, bgLum) + 0.05) / (Math.min(peak, bgLum) + 0.05);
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

  const visibleCount = artwork.layers.filter((l) => l.visible).length;
  if (visibleCount < LIMITS.minLayers) {
    out.push({
      code: "layers/none-visible",
      severity: "error",
      message: "At least one layer must be visible.",
    });
  }

  if (!isOnBrand(artwork.background)) {
    out.push({
      code: "palette/off-brand-background",
      severity: "error",
      message: `Background ${artwork.background} is off-brand.`,
    });
  }

  if (artwork.vignette > LIMITS.maxVignette) {
    out.push({
      code: "vignette/excessive",
      severity: "warning",
      message: `Vignette (${Math.round(artwork.vignette * 100)}%) is dark enough to crush the edges.`,
    });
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
