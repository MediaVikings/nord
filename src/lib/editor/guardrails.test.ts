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
    artwork.layers[0].gradient = [{ color: "#4c8dff", position: 0 }];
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
});
