import { describe, expect, it } from "vitest";

import tokens from "../../../light.tokens.json";
import {
  PALETTE_TOKENS,
  extractSwatches,
  type PaletteTokenEntry,
} from "./tokens";

function colorToken(overrides: Record<string, unknown> = {}) {
  return {
    $type: "color",
    $value: { colorSpace: "srgb", alpha: 1, hex: "#122023", ...overrides },
  };
}

function entry(overrides: Partial<PaletteTokenEntry> = {}): PaletteTokenEntry {
  return {
    path: "c",
    name: "C",
    group: "Kern",
    backgroundEligible: false,
    ...overrides,
  };
}

describe("extractSwatches", () => {
  it("extracts every allowlisted swatch from the real token file", () => {
    const swatches = extractSwatches(tokens, PALETTE_TOKENS);
    expect(swatches).toEqual([
      { name: "Onyx", hex: "#122023", group: "Kern", backgroundEligible: true },
      { name: "Lavender 75", hex: "#2e0071", group: "Kern", backgroundEligible: true },
      { name: "Lavender", hex: "#5c00e2", group: "Kern", backgroundEligible: false },
      { name: "Violet 50", hex: "#9e80ee", group: "Akzent", backgroundEligible: false },
      { name: "Violet", hex: "#b89bf7", group: "Akzent", backgroundEligible: false },
      { name: "Lime", hex: "#e8fe41", group: "Akzent", backgroundEligible: false },
      { name: "Lavender 25", hex: "#efe5fc", group: "Fläche", backgroundEligible: true },
      { name: "Sand", hex: "#f7f3f2", group: "Fläche", backgroundEligible: true },
      { name: "Cloud", hex: "#f3f7f8", group: "Fläche", backgroundEligible: true },
      { name: "White", hex: "#ffffff", group: "Fläche", backgroundEligible: true },
    ]);
  });

  it("throws when a path is missing", () => {
    expect(() =>
      extractSwatches(tokens, [
        entry({ path: "brand.nonexistent", name: "Nope" }),
      ]),
    ).toThrow(/brand\.nonexistent.*missing/);
  });

  it("rejects non-opaque tokens (real border.subtle has alpha 0.15)", () => {
    expect(() =>
      extractSwatches(tokens, [
        entry({ path: "border.subtle", name: "Subtle" }),
      ]),
    ).toThrow(/border\.subtle.*not opaque/);
  });

  it("rejects tokens that are not colors", () => {
    const tree = { spacing: { $type: "dimension", $value: { alpha: 1 } } };
    expect(() =>
      extractSwatches(tree, [entry({ path: "spacing", name: "Spacing" })]),
    ).toThrow(/spacing.*not a color/);
  });

  it("rejects malformed hex values", () => {
    const tree = { bad: colorToken({ hex: "#12g" }) };
    expect(() =>
      extractSwatches(tree, [entry({ path: "bad", name: "Bad" })]),
    ).toThrow(/bad.*invalid hex/);
  });

  it("lowercases hex values and copies group/eligibility metadata", () => {
    const tree = { c: colorToken({ hex: "#ABCDEF" }) };
    expect(
      extractSwatches(tree, [
        entry({ group: "Fläche", backgroundEligible: true }),
      ]),
    ).toEqual([
      { name: "C", hex: "#abcdef", group: "Fläche", backgroundEligible: true },
    ]);
  });
});
