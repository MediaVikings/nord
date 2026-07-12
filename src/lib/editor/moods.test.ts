import { describe, expect, it } from "vitest";
import { createArtwork } from "./defaults";
import { errorsOf, evaluate, LIMITS } from "./guardrails";
import { applyMoodToArtwork, MOODS } from "./moods";
import { swatchByName } from "./palette";
import type { Artwork } from "./types";

const INTENSITIES = [0, 0.5, 1];

/** A baseline sitting at the extreme legal edge of several ranges. */
function extremeArtwork(): Artwork {
  const artwork = createArtwork();
  artwork.grain = LIMITS.maxGrain;
  artwork.vignette = LIMITS.maxVignette;
  for (const layer of artwork.layers) {
    layer.blur = LIMITS.maxBlur;
    layer.size = 2;
    layer.glow.radius = 160;
    layer.shadow.blur = 120;
    layer.shadow.offsetY = 80;
  }
  return artwork;
}

describe("applyMoodToArtwork", () => {
  it("returns a deep-equal copy at t = 0 and never mutates the baseline", () => {
    for (const mood of MOODS) {
      const baseline = createArtwork();
      const snapshot = structuredClone(baseline);
      const result = applyMoodToArtwork(baseline, mood.id, 0);
      expect(result).toEqual(baseline);
      expect(result).not.toBe(baseline);
      expect(baseline).toEqual(snapshot);
    }
  });

  it("shares no nested references with the baseline", () => {
    const baseline = createArtwork();
    const result = applyMoodToArtwork(baseline, "souveraen", 0.5);
    result.layers.forEach((layer, i) => {
      const source = baseline.layers[i];
      expect(layer).not.toBe(source);
      expect(layer.gradient).not.toBe(source.gradient);
      expect(layer.position).not.toBe(source.position);
      expect(layer.glow).not.toBe(source.glow);
      expect(layer.shadow).not.toBe(source.shadow);
    });
  });

  it("never produces a guardrail error from the default artwork", () => {
    for (const mood of MOODS) {
      for (const t of INTENSITIES) {
        const result = applyMoodToArtwork(createArtwork(), mood.id, t);
        expect(
          errorsOf(evaluate(result)),
          `${mood.id} @ ${t}`,
        ).toEqual([]);
      }
    }
  });

  it("is deterministic: same inputs, identical output", () => {
    const baseline = createArtwork();
    for (const mood of MOODS) {
      expect(applyMoodToArtwork(baseline, mood.id, 0.8)).toEqual(
        applyMoodToArtwork(baseline, mood.id, 0.8),
      );
    }
  });

  it("keeps extreme-but-legal baselines inside every range at t = 1", () => {
    for (const mood of MOODS) {
      const result = applyMoodToArtwork(extremeArtwork(), mood.id, 1);
      expect(result.grain).toBeLessThanOrEqual(LIMITS.maxGrain);
      expect(result.vignette).toBeLessThanOrEqual(LIMITS.maxVignette);
      for (const layer of result.layers) {
        expect(layer.blur).toBeLessThanOrEqual(LIMITS.maxBlur);
        expect(layer.size).toBeGreaterThanOrEqual(0.25);
        expect(layer.size).toBeLessThanOrEqual(2);
        expect(layer.opacity).toBeGreaterThanOrEqual(0);
        expect(layer.opacity).toBeLessThanOrEqual(1);
        expect(layer.glow.radius).toBeLessThanOrEqual(160);
        expect(layer.shadow.blur).toBeLessThanOrEqual(120);
        expect(Math.abs(layer.shadow.offsetY)).toBeLessThanOrEqual(80);
      }
    }
  });

  it("clamps t outside [0, 1]", () => {
    const baseline = createArtwork();
    expect(applyMoodToArtwork(baseline, "fokussiert", -1)).toEqual(
      applyMoodToArtwork(baseline, "fokussiert", 0),
    );
    expect(applyMoodToArtwork(baseline, "fokussiert", 2)).toEqual(
      applyMoodToArtwork(baseline, "fokussiert", 1),
    );
  });

  it("Lebendig swaps the top visible layer's last stop to Lime only from t = 0.5", () => {
    const baseline = createArtwork();
    const lime = swatchByName("Lime").hex;
    const lastStop = (a: Artwork) => {
      const top = a.layers[a.layers.length - 1];
      return top.gradient[top.gradient.length - 1].color;
    };
    expect(lastStop(applyMoodToArtwork(baseline, "lebendig", 0.49))).toBe(
      lastStop(baseline),
    );
    expect(lastStop(applyMoodToArtwork(baseline, "lebendig", 0.5))).toBe(lime);
  });

  it("Nahbar swaps the background to Sand only from t = 0.65, staying eligible", () => {
    const baseline = createArtwork();
    const sand = swatchByName("Sand").hex;
    expect(applyMoodToArtwork(baseline, "nahbar", 0.6).background).toBe(
      baseline.background,
    );
    const warm = applyMoodToArtwork(baseline, "nahbar", 0.65);
    expect(warm.background).toBe(sand);
    expect(errorsOf(evaluate(warm))).toEqual([]);
  });

  it("Mutig replaces the bottom layer's gradient with the Volt preset from t = 0.5", () => {
    const baseline = createArtwork();
    const result = applyMoodToArtwork(baseline, "mutig", 1);
    expect(result.layers[0].gradient.map((s) => s.color)).toEqual([
      "#122023",
      "#5c00e2",
      "#e8fe41",
    ]);
  });

  it("Fokussiert drives blur to zero and opacity to full at t = 1", () => {
    const baseline = createArtwork();
    baseline.layers[0].blur = 80;
    baseline.layers[0].opacity = 0.5;
    const result = applyMoodToArtwork(baseline, "fokussiert", 1);
    expect(result.layers[0].blur).toBe(0);
    expect(result.layers[0].opacity).toBe(1);
  });
});
