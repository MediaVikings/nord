import { describe, expect, it } from "vitest";
import { createLayer } from "../editor/defaults";
import { STRUCTURE_KINDS } from "../editor/types";
import { generateField } from "./structures";

const SIZE = { width: 24, height: 16 };

describe("generateField", () => {
  it("returns a field of width*height values", () => {
    const field = generateField(createLayer(), SIZE);
    expect(field.length).toBe(SIZE.width * SIZE.height);
  });

  it.each(STRUCTURE_KINDS)("%s stays within 0..1", (structure) => {
    const field = generateField(createLayer({ structure }), SIZE);
    for (const v of field) {
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThanOrEqual(1);
    }
  });

  it.each(STRUCTURE_KINDS)("%s is deterministic", (structure) => {
    const layer = createLayer({ structure });
    const a = generateField(layer, SIZE);
    const b = generateField(layer, SIZE);
    expect(a).toEqual(b);
  });

  it("radial fields are aspect-corrected (circular on non-square canvases)", () => {
    // On a 2:1 canvas, points at equal *physical* distance from a centred
    // radial structure must have equal field values: compare a horizontal
    // and a vertical offset covering the same fraction of the height.
    const layer = createLayer({ structure: "radial" });
    const w = 64;
    const h = 32;
    const field = generateField(layer, { width: w, height: h });
    const at = (x: number, y: number) => field[y * w + x];
    const centre = at(w / 2, h / 2);
    const horizontal = at(w / 2 + 8, h / 2); // 8px right
    const vertical = at(w / 2, h / 2 + 8); // 8px down
    expect(centre).toBeGreaterThan(horizontal);
    expect(horizontal).toBeCloseTo(vertical, 2);
  });

  it("radial peaks at the layer position", () => {
    const layer = createLayer({ structure: "radial" });
    const field = generateField(layer, SIZE);
    const centreIdx =
      Math.floor(SIZE.height / 2) * SIZE.width + Math.floor(SIZE.width / 2);
    const max = Math.max(...field);
    expect(field[centreIdx]).toBeCloseTo(max, 1);
  });

  it.each(["hexagon", "triangle", "diamond", "star", "cross"] as const)(
    "%s silhouette is bright inside and empty in the far corner",
    (structure) => {
      const layer = createLayer({ structure, size: 0.5 });
      const w = 64;
      const h = 64;
      const field = generateField(layer, { width: w, height: h });
      const centre = field[(h / 2) * w + w / 2];
      const corner = field[0];
      expect(centre).toBeGreaterThan(0.3);
      expect(corner).toBe(0);
    },
  );

  it("clamps degenerate sizes instead of dividing by zero", () => {
    const field = generateField(createLayer({ size: 0 }), SIZE);
    for (const v of field) expect(Number.isFinite(v)).toBe(true);
  });
});
