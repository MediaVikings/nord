import { describe, expect, it } from "vitest";

import tokens from "../../../light.tokens.json";
import { PALETTE_TOKENS, extractSwatches } from "./tokens";

function colorToken(overrides: Record<string, unknown> = {}) {
  return {
    $type: "color",
    $value: { colorSpace: "srgb", alpha: 1, hex: "#122023", ...overrides },
  };
}

describe("extractSwatches", () => {
  it("extracts every allowlisted swatch from the real token file", () => {
    const swatches = extractSwatches(tokens, PALETTE_TOKENS);
    expect(swatches).toEqual([
      { name: "Onyx", hex: "#122023" },
      { name: "Lavender 75", hex: "#2e0071" },
      { name: "Lavender", hex: "#5c00e2" },
      { name: "Violet 50", hex: "#9e80ee" },
      { name: "Violet", hex: "#b89bf7" },
      { name: "Lime", hex: "#e8fe41" },
      { name: "Lavender 25", hex: "#efe5fc" },
      { name: "Sand", hex: "#f7f3f2" },
      { name: "Cloud", hex: "#f3f7f8" },
      { name: "White", hex: "#ffffff" },
    ]);
  });

  it("throws when a path is missing", () => {
    expect(() =>
      extractSwatches(tokens, [{ path: "brand.nonexistent", name: "Nope" }]),
    ).toThrow(/brand\.nonexistent.*missing/);
  });

  it("rejects non-opaque tokens (real border.subtle has alpha 0.15)", () => {
    expect(() =>
      extractSwatches(tokens, [{ path: "border.subtle", name: "Subtle" }]),
    ).toThrow(/border\.subtle.*not opaque/);
  });

  it("rejects tokens that are not colors", () => {
    const tree = { spacing: { $type: "dimension", $value: { alpha: 1 } } };
    expect(() =>
      extractSwatches(tree, [{ path: "spacing", name: "Spacing" }]),
    ).toThrow(/spacing.*not a color/);
  });

  it("rejects malformed hex values", () => {
    const tree = { bad: colorToken({ hex: "#12g" }) };
    expect(() =>
      extractSwatches(tree, [{ path: "bad", name: "Bad" }]),
    ).toThrow(/bad.*invalid hex/);
  });

  it("lowercases hex values", () => {
    const tree = { c: colorToken({ hex: "#ABCDEF" }) };
    expect(extractSwatches(tree, [{ path: "c", name: "C" }])).toEqual([
      { name: "C", hex: "#abcdef" },
    ]);
  });
});
