import { describe, expect, it } from "vitest";
import { createArtwork } from "./defaults";
import { isCompliant } from "./guardrails";
import { mulberry32, randomizeArtwork } from "./randomize";

describe("randomizeArtwork", () => {
  it("always produces guardrail-compliant artwork", () => {
    for (let seed = 1; seed <= 50; seed += 1) {
      const artwork = randomizeArtwork(createArtwork(), mulberry32(seed));
      expect(isCompliant(artwork), `seed ${seed}`).toBe(true);
    }
  });

  it("preserves artwork identity and output settings", () => {
    const current = createArtwork({ aspect: "story", name: "Campaign hero" });
    const artwork = randomizeArtwork(current, mulberry32(7));
    expect(artwork.id).toBe(current.id);
    expect(artwork.name).toBe("Campaign hero");
    expect(artwork.aspect).toBe("story");
  });

  it("creates 2 to 4 layers with a full-opacity normal base", () => {
    for (let seed = 1; seed <= 20; seed += 1) {
      const artwork = randomizeArtwork(createArtwork(), mulberry32(seed));
      expect(artwork.layers.length).toBeGreaterThanOrEqual(2);
      expect(artwork.layers.length).toBeLessThanOrEqual(4);
      expect(artwork.layers[0].blend).toBe("normal");
      expect(artwork.layers[0].opacity).toBe(1);
    }
  });

  it("is deterministic for a given seed (ids aside)", () => {
    const stripIds = (a: ReturnType<typeof createArtwork>) => ({
      ...a,
      id: "",
      layers: a.layers.map((l) => ({ ...l, id: "" })),
    });
    const a = randomizeArtwork(createArtwork(), mulberry32(42));
    const b = randomizeArtwork(createArtwork(), mulberry32(42));
    expect(stripIds(a)).toEqual(stripIds(b));
  });

  it("varies across seeds", () => {
    const a = randomizeArtwork(createArtwork(), mulberry32(1));
    const b = randomizeArtwork(createArtwork(), mulberry32(2));
    expect(JSON.stringify(a.layers.map((l) => l.structure))).not.toBe(
      JSON.stringify(b.layers.map((l) => l.structure)),
    );
  });
});
