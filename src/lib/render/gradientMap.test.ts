import { describe, expect, it } from "vitest";
import type { Gradient } from "../editor/types";
import { applyGradientMap, buildLut } from "./gradientMap";

const gradient: Gradient = [
  { color: "#000000", position: 0 },
  { color: "#ffffff", position: 1 },
];

describe("buildLut", () => {
  it("produces 256 RGB entries", () => {
    const lut = buildLut(gradient);
    expect(lut.data.length).toBe(256 * 3);
  });

  it("interpolates endpoints and midpoint of a black->white ramp", () => {
    const lut = buildLut(gradient);
    expect(lut.data[0]).toBe(0); // black at index 0
    expect(lut.data[255 * 3]).toBe(255); // white at index 255
    const mid = lut.data[128 * 3];
    expect(mid).toBeGreaterThan(120);
    expect(mid).toBeLessThan(135);
  });

  it("handles unsorted stops", () => {
    const lut = buildLut([
      { color: "#ffffff", position: 1 },
      { color: "#000000", position: 0 },
    ]);
    expect(lut.data[0]).toBe(0);
    expect(lut.data[255 * 3]).toBe(255);
  });

  it("handles a single stop as a solid colour", () => {
    const lut = buildLut([{ color: "#4c8dff", position: 0.5 }]);
    expect(lut.data[0]).toBe(0x4c);
    expect(lut.data[255 * 3]).toBe(0x4c);
  });

  it("handles an empty gradient as all black", () => {
    const lut = buildLut([]);
    expect(lut.data.every((v) => v === 0)).toBe(true);
  });

  it("handles duplicate stop positions without dividing by zero", () => {
    const lut = buildLut([
      { color: "#000000", position: 0.5 },
      { color: "#ffffff", position: 0.5 },
    ]);
    for (const v of lut.data) expect(Number.isFinite(v)).toBe(true);
  });

  it("extends endpoint colours when stops do not span 0..1", () => {
    const lut = buildLut([
      { color: "#000000", position: 0.4 },
      { color: "#ffffff", position: 0.6 },
    ]);
    expect(lut.data[0]).toBe(0); // below the first stop -> first colour
    expect(lut.data[255 * 3]).toBe(255); // above the last stop -> last colour
  });

  it("clamps out-of-range stop positions", () => {
    const lut = buildLut([
      { color: "#000000", position: -1 },
      { color: "#ffffff", position: 1.5 },
    ]);
    expect(lut.data[0]).toBe(0);
    expect(lut.data[255 * 3]).toBe(255);
  });
});

describe("applyGradientMap", () => {
  it("maps field value to colour and drives alpha from the field", () => {
    const lut = buildLut(gradient);
    const field = new Float32Array([0, 0.5, 1]);
    const out = new Uint8ClampedArray(3 * 4);
    applyGradientMap(field, lut, out);

    // pixel 0: field 0 -> black, alpha 0
    expect(out[0]).toBe(0);
    expect(out[3]).toBe(0);
    // pixel 2: field 1 -> white, alpha 255
    expect(out[8]).toBe(255);
    expect(out[11]).toBe(255);
  });

  it("clamps out-of-range field values", () => {
    const lut = buildLut(gradient);
    const field = new Float32Array([-1, 2]);
    const out = new Uint8ClampedArray(2 * 4);
    applyGradientMap(field, lut, out);
    expect(out[0]).toBe(0); // clamped low
    expect(out[4]).toBe(255); // clamped high
  });
});
