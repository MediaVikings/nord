/**
 * The compositor: turn an {@link Artwork} into pixels on a canvas.
 *
 * Pipeline, per visible layer, bottom to top:
 *   1. generate grayscale field           (structures.ts)
 *   2. gradient-map -> RGBA                (gradientMap.ts)
 *   3. blur / glow / shadow                (canvas filters + shadow)
 *   4. composite with opacity + blend mode (globalAlpha / globalCompositeOp)
 * Then artwork-level vignette and grain are laid over the whole stack.
 *
 * This module touches the DOM (creates offscreen <canvas> elements) so it only
 * runs in the browser. Fields are rendered at a capped internal resolution and
 * scaled up, keeping interactive edits smooth on mobile.
 */

import {
  ASPECT_DIMENSIONS,
  type Artwork,
  type Layer,
} from "../editor/types";
import { hexToRgb } from "../editor/palette";
import { applyGradientMap, buildLut } from "./gradientMap";
import { generateField } from "./structures";

/** Internal field resolution (long edge). Output canvas can be larger. */
const FIELD_LONG_EDGE = 512;

function fieldSizeFor(
  width: number,
  height: number,
  fieldLongEdge: number,
): {
  fw: number;
  fh: number;
} {
  const long = Math.max(width, height);
  const scale = Math.min(1, fieldLongEdge / long);
  return {
    fw: Math.max(1, Math.round(width * scale)),
    fh: Math.max(1, Math.round(height * scale)),
  };
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

/** Render a single layer to its own RGBA canvas at field resolution. */
function renderLayer(layer: Layer, fw: number, fh: number): HTMLCanvasElement {
  const field = generateField(layer, { width: fw, height: fh });
  const lut = lutFor(layer.gradient);
  const canvas = makeCanvas(fw, fh);
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(fw, fh);
  applyGradientMap(field, lut, image.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
}

/**
 * Per-frame work is cached against the immutable state objects: the store
 * replaces a layer (and its gradient array) wholesale on every edit, so a
 * WeakMap keyed by the object is a precise dirty-check — untouched layers
 * reuse their rendered canvas instead of regenerating field + LUT each rAF.
 */
interface LayerCacheEntry {
  fw: number;
  fh: number;
  canvas: HTMLCanvasElement;
  tintColor?: string;
  tinted?: HTMLCanvasElement;
}

const layerCache = new WeakMap<Layer, LayerCacheEntry>();
const lutCache = new WeakMap<Layer["gradient"], ReturnType<typeof buildLut>>();

function lutFor(gradient: Layer["gradient"]): ReturnType<typeof buildLut> {
  const hit = lutCache.get(gradient);
  if (hit) return hit;
  const lut = buildLut(gradient);
  lutCache.set(gradient, lut);
  return lut;
}

function layerEntryFor(layer: Layer, fw: number, fh: number): LayerCacheEntry {
  const hit = layerCache.get(layer);
  if (hit && hit.fw === fw && hit.fh === fh) return hit;
  const entry: LayerCacheEntry = {
    fw,
    fh,
    canvas: renderLayer(layer, fw, fh),
  };
  layerCache.set(layer, entry);
  return entry;
}

function tintedFor(entry: LayerCacheEntry, color: string): HTMLCanvasElement {
  if (entry.tinted && entry.tintColor === color) return entry.tinted;
  entry.tinted = tintCanvas(entry.canvas, color);
  entry.tintColor = color;
  return entry.tinted;
}

/** Brightest gradient stop — used as the default glow colour. */
function brightestStop(layer: Layer): string {
  let best = layer.gradient[0]?.color ?? "#ffffff";
  let bestLum = -1;
  for (const stop of layer.gradient) {
    const rgb = hexToRgb(stop.color);
    if (!rgb) continue;
    const lum = rgb.r + rgb.g + rgb.b;
    if (lum > bestLum) {
      bestLum = lum;
      best = stop.color;
    }
  }
  return best;
}

export interface RenderOptions {
  /** Override output dimensions; defaults to the artwork's aspect preset. */
  width?: number;
  height?: number;
  /**
   * Internal field resolution cap (long edge). Defaults to the interactive
   * preview cap; export passes the full output size so fields render 1:1.
   */
  fieldLongEdge?: number;
}

/**
 * Render `artwork` onto `target`. Sizes the target canvas to match the artwork
 * aspect (or the override) and draws the full stack.
 */
export function renderArtwork(
  artwork: Artwork,
  target: HTMLCanvasElement,
  opts: RenderOptions = {},
): void {
  const dims = ASPECT_DIMENSIONS[artwork.aspect];
  const width = opts.width ?? dims.width;
  const height = opts.height ?? dims.height;
  // Setting width/height clears + resets the context even when unchanged.
  if (target.width !== width) target.width = width;
  if (target.height !== height) target.height = height;

  // Effect radii (blur, shadow, glow) are authored in preset pixels; scale
  // them to the actual output size so a downsized preview stays visually
  // faithful to the full-resolution export.
  const px = width / dims.width;

  const ctx = target.getContext("2d")!;
  ctx.clearRect(0, 0, width, height);

  // Background
  ctx.fillStyle = artwork.background;
  ctx.fillRect(0, 0, width, height);

  const { fw, fh } = fieldSizeFor(
    width,
    height,
    opts.fieldLongEdge ?? FIELD_LONG_EDGE,
  );

  for (const layer of artwork.layers) {
    if (!layer.visible || layer.opacity <= 0) continue;

    const entry = layerEntryFor(layer, fw, fh);

    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = toCompositeOp(layer.blend);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    if (layer.blur > 0) ctx.filter = `blur(${layer.blur * px}px)`;

    if (layer.shadow.enabled) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur * px;
      ctx.shadowOffsetX = layer.shadow.offsetX * px;
      ctx.shadowOffsetY = layer.shadow.offsetY * px;
    }

    // Glow: an additive, blurred copy drawn beneath the crisp layer.
    if (layer.glow.enabled && layer.glow.intensity > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = layer.opacity * layer.glow.intensity;
      ctx.filter = `blur(${layer.glow.radius * px}px)`;
      const glowColor = layer.glow.color || brightestStop(layer);
      ctx.drawImage(tintedFor(entry, glowColor), 0, 0, width, height);
      ctx.restore();
    }

    ctx.drawImage(entry.canvas, 0, 0, width, height);
    ctx.restore();
  }

  applyVignette(ctx, width, height, artwork.vignette);
  if (artwork.grain > 0) applyGrain(ctx, width, height, artwork.grain);
}

/** Re-colour a layer canvas by multiplying it with a solid tint (for glow). */
function tintCanvas(src: HTMLCanvasElement, color: string): HTMLCanvasElement {
  const out = makeCanvas(src.width, src.height);
  const ctx = out.getContext("2d")!;
  ctx.drawImage(src, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, out.width, out.height);
  return out;
}

function applyVignette(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
): void {
  if (amount <= 0) return;
  const cx = w / 2;
  const cy = h / 2;
  const outer = Math.hypot(cx, cy);
  const grad = ctx.createRadialGradient(cx, cy, outer * 0.55, cx, cy, outer);
  grad.addColorStop(0, "rgba(0,0,0,0)");
  grad.addColorStop(1, `rgba(0,0,0,${amount})`);
  ctx.save();
  ctx.globalCompositeOperation = "multiply";
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);
  ctx.restore();
}

let grainCache: {
  gw: number;
  gh: number;
  amount: number;
  tile: HTMLCanvasElement;
} | null = null;

function grainTile(gw: number, gh: number, amount: number): HTMLCanvasElement {
  if (
    grainCache &&
    grainCache.gw === gw &&
    grainCache.gh === gh &&
    grainCache.amount === amount
  ) {
    return grainCache.tile;
  }
  const tile = makeCanvas(gw, gh);
  const tctx = tile.getContext("2d")!;
  const img = tctx.createImageData(gw, gh);
  const strength = amount * 255;
  for (let i = 0; i < gw * gh; i += 1) {
    // Deterministic per-pixel noise; seedless but stable for a given size.
    // Noise lives in the RGB channels around mid-grey: `overlay` leaves the
    // stack untouched at exactly 128 and darkens/lightens either side of it.
    const n = 128 + (pseudoNoise(i) - 0.5) * strength;
    const o = i * 4;
    img.data[o] = n;
    img.data[o + 1] = n;
    img.data[o + 2] = n;
    img.data[o + 3] = 255;
  }
  tctx.putImageData(img, 0, 0);
  grainCache = { gw, gh, amount, tile };
  return tile;
}

function applyGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
): void {
  // Low-res grain tile, stretched — cheap and keeps a filmic texture.
  const gw = Math.max(1, Math.round(w / 3));
  const gh = Math.max(1, Math.round(h / 3));
  const tile = grainTile(gw, gh, amount);
  ctx.save();
  ctx.globalCompositeOperation = "overlay";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tile, 0, 0, w, h);
  ctx.restore();
}

function pseudoNoise(i: number): number {
  const s = Math.sin(i * 12.9898) * 43758.5453;
  return s - Math.floor(s);
}

function toCompositeOp(blend: Layer["blend"]): GlobalCompositeOperation {
  switch (blend) {
    case "screen":
      return "screen";
    case "lighten":
      return "lighten";
    case "color-dodge":
      return "color-dodge";
    case "overlay":
      return "overlay";
    case "soft-light":
      return "soft-light";
    case "multiply":
      return "multiply";
    case "normal":
    default:
      return "source-over";
  }
}

/** Export the current artwork as a PNG data URL at full preset resolution. */
export function exportPng(artwork: Artwork): string {
  const dims = ASPECT_DIMENSIONS[artwork.aspect];
  const canvas = makeCanvas(dims.width, dims.height);
  renderArtwork(artwork, canvas, {
    fieldLongEdge: Math.max(dims.width, dims.height),
  });
  return canvas.toDataURL("image/png");
}
