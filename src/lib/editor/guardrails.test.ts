import { describe, expect, it } from "vitest";
import { createArtwork, createLayer } from "./defaults";
import { evaluate, isCompliant, LIMITS } from "./guardrails";
import type { Artwork } from "./types";

function baseArtwork(): Artwork {
  return createArtwork();
}

describe("guardrails", () => {
  it("a freshly created artwork is compliant", () => {
    expect(isCompliant(baseArtwork())).toBe(true);
  });

  it("flags an off-brand gradient stop as a blocking error", () => {
    const artwork = baseArtwork();
    artwork.layers[0].gradient[0].color = "#123456"; // not in palette
    const violations = evaluate(artwork);
    expect(violations.some((v) => v.code === "palette/off-brand")).toBe(true);
    expect(isCompliant(artwork)).toBe(false);
  });

  it("flags an off-brand background", () => {
    const artwork = baseArtwork();
    artwork.background = "#00ff00";
    expect(
      evaluate(artwork).some((v) => v.code === "palette/off-brand-background"),
    ).toBe(true);
  });

  it("blocks when more than the max layers are present", () => {
    const artwork = baseArtwork();
    artwork.layers = Array.from({ length: LIMITS.maxLayers + 1 }, () =>
      createLayer(),
    );
    expect(evaluate(artwork).some((v) => v.code === "layers/too-many")).toBe(
      true,
    );
  });

  it("errors when no layer is visible", () => {
    const artwork = baseArtwork();
    artwork.layers.forEach((l) => (l.visible = false));
    expect(
      evaluate(artwork).some((v) => v.code === "layers/none-visible"),
    ).toBe(true);
  });

  it("requires at least two gradient stops", () => {
    const artwork = baseArtwork();
    artwork.layers[0].gradient = [{ color: "#5c00e2", position: 0 }];
    expect(
      evaluate(artwork).some((v) => v.code === "gradient/too-few-stops"),
    ).toBe(true);
  });

  it("warns (not errors) on excessive total blur", () => {
    const artwork = baseArtwork();
    artwork.layers.forEach((l) => (l.blur = LIMITS.maxTotalBlur));
    const totalBlurViolation = evaluate(artwork).find(
      (v) => v.code === "blur/total-excessive",
    );
    expect(totalBlurViolation?.severity).toBe("warning");
    // warnings do not block export
    expect(isCompliant(artwork)).toBe(true);
  });

  it("warns on a near-transparent visible layer", () => {
    const artwork = baseArtwork();
    artwork.layers[0].opacity = 0.01;
    expect(
      evaluate(artwork).some((v) => v.code === "opacity/near-zero"),
    ).toBe(true);
  });

  it("blocks export when every visible layer is effectively transparent", () => {
    const artwork = baseArtwork();
    artwork.layers.forEach((l) => (l.opacity = 0));
    expect(
      evaluate(artwork).some((v) => v.code === "layers/none-visible"),
    ).toBe(true);
    expect(isCompliant(artwork)).toBe(false);
  });

  it("flags an off-brand glow colour as a blocking error", () => {
    const artwork = baseArtwork();
    artwork.layers[0].glow = {
      enabled: true,
      radius: 40,
      intensity: 0.5,
      color: "#00ff00",
    };
    const violations = evaluate(artwork);
    expect(violations.some((v) => v.code === "palette/off-brand-glow")).toBe(
      true,
    );
    expect(isCompliant(artwork)).toBe(false);
  });

  it("allows an enabled glow with the default (gradient-derived) colour", () => {
    const artwork = baseArtwork();
    artwork.layers[0].glow = {
      enabled: true,
      radius: 40,
      intensity: 0.5,
      color: "",
    };
    expect(
      evaluate(artwork).some((v) => v.code === "palette/off-brand-glow"),
    ).toBe(false);
  });

  it("flags an off-brand or unparseable shadow colour on enabled shadows", () => {
    const artwork = baseArtwork();
    artwork.layers[0].shadow = {
      enabled: true,
      blur: 32,
      offsetX: 0,
      offsetY: 18,
      color: "#00ff00",
    };
    expect(
      evaluate(artwork).some((v) => v.code === "palette/off-brand-shadow"),
    ).toBe(true);

    artwork.layers[0].shadow.color = "not-a-colour";
    expect(
      evaluate(artwork).some((v) => v.code === "palette/off-brand-shadow"),
    ).toBe(true);
  });

  it("accepts the default Onyx rgba shadow", () => {
    const artwork = baseArtwork();
    artwork.layers[0].shadow.enabled = true; // default rgba(18,32,35,0.55)
    expect(
      evaluate(artwork).some((v) => v.code === "palette/off-brand-shadow"),
    ).toBe(false);
  });

  it("warns on excessive vignette and per-layer blur", () => {
    const artwork = baseArtwork();
    artwork.vignette = LIMITS.maxVignette + 0.05;
    artwork.layers[0].blur = LIMITS.maxBlur + 1;
    const violations = evaluate(artwork);
    expect(
      violations.find((v) => v.code === "vignette/excessive")?.severity,
    ).toBe("warning");
    expect(violations.find((v) => v.code === "blur/excessive")?.severity).toBe(
      "warning",
    );
    expect(isCompliant(artwork)).toBe(true);
  });

  it("warns when a layer barely separates from the background", () => {
    const artwork = baseArtwork();
    // Dark-on-dark: gradient peaks barely above the Onyx background.
    artwork.layers[1].gradient = [
      { color: "#122023", position: 0 },
      { color: "#2e0071", position: 1 },
    ];
    expect(
      evaluate(artwork).some(
        (v) =>
          v.code === "contrast/low-vs-background" &&
          v.layerId === artwork.layers[1].id,
      ),
    ).toBe(true);
  });

  it("errors on a brand accent used as background (not background-eligible)", () => {
    const artwork = baseArtwork();
    artwork.background = "#e8fe41"; // Lime — on-brand, but an accent
    const violations = evaluate(artwork);
    expect(
      violations.find((v) => v.code === "palette/background-not-eligible")
        ?.severity,
    ).toBe("error");
    expect(isCompliant(artwork)).toBe(false);
  });

  it("reports a single error for an off-brand background (no double report)", () => {
    const artwork = baseArtwork();
    artwork.background = "#00ff00";
    const violations = evaluate(artwork);
    expect(
      violations.some((v) => v.code === "palette/off-brand-background"),
    ).toBe(true);
    expect(
      violations.some((v) => v.code === "palette/background-not-eligible"),
    ).toBe(false);
  });

  it("accepts every background-eligible swatch as background", () => {
    for (const hex of ["#122023", "#2e0071", "#efe5fc", "#f7f3f2", "#f3f7f8", "#ffffff"]) {
      const artwork = baseArtwork();
      artwork.background = hex;
      expect(
        evaluate(artwork).some(
          (v) => v.code === "palette/background-not-eligible",
        ),
      ).toBe(false);
    }
  });

  it("warns (not errors) when every visible stop is the same brand hue", () => {
    const artwork = baseArtwork();
    for (const layer of artwork.layers) {
      layer.gradient = [
        { color: "#5c00e2", position: 0 },
        { color: "#5c00e2", position: 1 },
      ];
    }
    const violation = evaluate(artwork).find(
      (v) => v.code === "palette/monochrome",
    );
    expect(violation?.severity).toBe("warning");
    expect(isCompliant(artwork)).toBe(true);
  });

  it("does not report monochrome when no layer is visible", () => {
    const artwork = baseArtwork();
    artwork.layers.forEach((l) => (l.visible = false));
    expect(
      evaluate(artwork).some((v) => v.code === "palette/monochrome"),
    ).toBe(false);
  });

  it("warns on excessive grain", () => {
    const artwork = baseArtwork();
    artwork.grain = LIMITS.maxGrain + 0.05;
    const violation = evaluate(artwork).find(
      (v) => v.code === "grain/excessive",
    );
    expect(violation?.severity).toBe("warning");
    expect(isCompliant(artwork)).toBe(true);
  });

  it("errors on NaN and out-of-range layer values", () => {
    const artwork = baseArtwork();
    artwork.layers[0].opacity = Number.NaN;
    artwork.layers[1].blur = -5;
    const violations = evaluate(artwork);
    const invalid = violations.filter((v) => v.code === "state/invalid-value");
    expect(invalid.length).toBe(2);
    expect(invalid.every((v) => v.severity === "error")).toBe(true);
    expect(isCompliant(artwork)).toBe(false);
  });

  it("errors on out-of-range gradient stop positions", () => {
    const artwork = baseArtwork();
    artwork.layers[0].gradient[0].position = 1.5;
    expect(
      evaluate(artwork).some((v) => v.code === "state/invalid-value"),
    ).toBe(true);
  });

  it("errors on non-finite artwork-level values", () => {
    const artwork = baseArtwork();
    artwork.grain = Number.NaN;
    expect(
      evaluate(artwork).some(
        (v) => v.code === "state/invalid-value" && !v.layerId,
      ),
    ).toBe(true);
    expect(isCompliant(artwork)).toBe(false);
  });
});
