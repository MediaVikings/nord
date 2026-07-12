import { describe, expect, it } from "vitest";
import {
  BACKGROUND_SWATCHES,
  BRAND_PALETTE,
  colorDistance,
  contrastRatio,
  contrastRatioFromLuminance,
  GRADIENT_PRESETS,
  hexToRgb,
  isBackgroundEligible,
  isOnBrand,
  luminance,
  nearestSwatch,
  PALETTE_TOLERANCE,
  parseColor,
  swatchByName,
} from "./palette";

describe("hexToRgb", () => {
  it("parses 6-digit hex, with or without the leading #", () => {
    expect(hexToRgb("#4c8dff")).toEqual({ r: 0x4c, g: 0x8d, b: 0xff });
    expect(hexToRgb("4c8dff")).toEqual({ r: 0x4c, g: 0x8d, b: 0xff });
  });

  it("parses 3-digit shorthand by channel doubling", () => {
    expect(hexToRgb("#f57")).toEqual({ r: 0xff, g: 0x55, b: 0x77 });
  });

  it("trims surrounding whitespace", () => {
    expect(hexToRgb(" #ffffff ")).toEqual({ r: 255, g: 255, b: 255 });
  });

  it("rejects garbage that parseInt would partially parse", () => {
    expect(hexToRgb("#4c8dfg")).toBeNull();
    expect(hexToRgb("#0d111z")).toBeNull();
    expect(hexToRgb("#5g5")).toBeNull();
  });

  it("rejects wrong lengths and empty input", () => {
    expect(hexToRgb("")).toBeNull();
    expect(hexToRgb("#ffff")).toBeNull();
    expect(hexToRgb("#fffffff")).toBeNull();
  });
});

describe("parseColor", () => {
  it("parses hex with alpha 1", () => {
    expect(parseColor("#122023")).toEqual({
      rgb: { r: 18, g: 32, b: 35 },
      alpha: 1,
    });
  });

  it("parses rgba() including the default shadow colour", () => {
    expect(parseColor("rgba(18,32,35,0.55)")).toEqual({
      rgb: { r: 18, g: 32, b: 35 },
      alpha: 0.55,
    });
  });

  it("parses rgb() with alpha 1", () => {
    expect(parseColor("rgb(255, 0, 0)")).toEqual({
      rgb: { r: 255, g: 0, b: 0 },
      alpha: 1,
    });
  });

  it("rejects out-of-range channels and alpha", () => {
    expect(parseColor("rgb(300,0,0)")).toBeNull();
    expect(parseColor("rgba(0,0,0,1.5)")).toBeNull();
    expect(parseColor("not-a-colour")).toBeNull();
  });
});

describe("colour math", () => {
  it("luminance spans 0 (black) to 1 (white)", () => {
    expect(luminance({ r: 0, g: 0, b: 0 })).toBe(0);
    expect(luminance({ r: 255, g: 255, b: 255 })).toBeCloseTo(1, 5);
  });

  it("contrastRatio hits the WCAG reference of 21 for black/white", () => {
    expect(
      contrastRatio({ r: 0, g: 0, b: 0 }, { r: 255, g: 255, b: 255 }),
    ).toBeCloseTo(21, 5);
  });

  it("contrastRatio is symmetric and 1 for identical colours", () => {
    const a = { r: 76, g: 141, b: 255 };
    const b = { r: 13, g: 17, b: 23 };
    expect(contrastRatio(a, b)).toBeCloseTo(contrastRatio(b, a), 10);
    expect(contrastRatio(a, a)).toBe(1);
  });

  it("contrastRatioFromLuminance matches contrastRatio", () => {
    const a = { r: 76, g: 141, b: 255 };
    const b = { r: 13, g: 17, b: 23 };
    expect(contrastRatioFromLuminance(luminance(a), luminance(b))).toBe(
      contrastRatio(a, b),
    );
  });

  it("colorDistance is 0 for identical and ~1.732 for black/white", () => {
    const black = { r: 0, g: 0, b: 0 };
    const white = { r: 255, g: 255, b: 255 };
    expect(colorDistance(black, black)).toBe(0);
    expect(colorDistance(black, white)).toBeCloseTo(Math.sqrt(3), 5);
  });
});

describe("isOnBrand", () => {
  it("accepts every palette swatch exactly", () => {
    for (const swatch of BRAND_PALETTE) {
      expect(isOnBrand(swatch.hex)).toBe(true);
    }
  });

  it("accepts drift inside the tolerance and rejects drift beyond it", () => {
    // Lavender #5c00e2 nudged by 1 per channel — well inside 0.06.
    expect(isOnBrand("#5d01e3")).toBe(true);
    expect(isOnBrand("#00ff00")).toBe(false);
  });

  it("rejects unparseable input", () => {
    expect(isOnBrand("#4c8dfg")).toBe(false);
  });

  it("honours a custom tolerance", () => {
    expect(isOnBrand("#5d01e3", 0)).toBe(false);
    expect(isOnBrand("#5c00e2", 0)).toBe(true);
    expect(PALETTE_TOLERANCE).toBeGreaterThan(0);
  });
});

describe("swatchByName", () => {
  it("resolves a known swatch", () => {
    expect(swatchByName("Lime").hex).toBe("#e8fe41");
  });

  it("throws on an unknown name", () => {
    expect(() => swatchByName("Chartreuse")).toThrow(/Chartreuse/);
  });
});

describe("GRADIENT_PRESETS", () => {
  it("uses only exact brand swatch hexes for every stop", () => {
    const brandHexes = new Set(BRAND_PALETTE.map((s) => s.hex));
    for (const preset of GRADIENT_PRESETS) {
      for (const stop of preset.stops) {
        expect(brandHexes.has(stop.color)).toBe(true);
      }
    }
  });
});

describe("background eligibility", () => {
  it("excludes the loud accents from the background set", () => {
    const names = BACKGROUND_SWATCHES.map((s) => s.name);
    expect(names).not.toContain("Lavender");
    expect(names).not.toContain("Violet");
    expect(names).not.toContain("Lime");
    expect(names).toContain("Onyx");
    expect(names).toContain("Sand");
  });

  it("accepts eligible backgrounds and rejects accents", () => {
    expect(isBackgroundEligible("#122023")).toBe(true);
    expect(isBackgroundEligible("#e8fe41")).toBe(false);
    expect(isBackgroundEligible("not-a-colour")).toBe(false);
  });
});

describe("nearestSwatch", () => {
  it("returns the exact swatch for a swatch colour", () => {
    expect(nearestSwatch("#e8fe41").name).toBe("Lime");
  });

  it("snaps a drifted colour to its closest swatch", () => {
    expect(nearestSwatch("#5d01e3").name).toBe("Lavender");
  });

  it("falls back to black-distance for unparseable input", () => {
    expect(nearestSwatch("garbage").name).toBe("Onyx");
  });
});
