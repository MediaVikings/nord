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
  const lut = buildLut(layer.gradient);
  const canvas = makeCanvas(fw, fh);
  const ctx = canvas.getContext("2d")!;
  const image = ctx.createImageData(fw, fh);
  applyGradientMap(field, lut, image.data);
  ctx.putImageData(image, 0, 0);
  return canvas;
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
  target.width = width;
  target.height = height;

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

    const layerCanvas = renderLayer(layer, fw, fh);

    ctx.save();
    ctx.globalAlpha = layer.opacity;
    ctx.globalCompositeOperation = toCompositeOp(layer.blend);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";

    const filters: string[] = [];
    if (layer.blur > 0) filters.push(`blur(${layer.blur}px)`);
    if (filters.length) ctx.filter = filters.join(" ");

    if (layer.shadow.enabled) {
      ctx.shadowColor = layer.shadow.color;
      ctx.shadowBlur = layer.shadow.blur;
      ctx.shadowOffsetX = layer.shadow.offsetX;
      ctx.shadowOffsetY = layer.shadow.offsetY;
    }

    // Glow: an additive, blurred copy drawn beneath the crisp layer.
    if (layer.glow.enabled && layer.glow.intensity > 0) {
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.globalAlpha = layer.opacity * layer.glow.intensity;
      ctx.filter = `blur(${layer.glow.radius}px)`;
      const glowColor = layer.glow.color || brightestStop(layer);
      const tinted = tintCanvas(layerCanvas, glowColor);
      ctx.drawImage(tinted, 0, 0, width, height);
      ctx.restore();
    }

    ctx.drawImage(layerCanvas, 0, 0, width, height);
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

function applyGrain(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
  amount: number,
): void {
  // Low-res grain tile, stretched — cheap and keeps a filmic texture.
  const gw = Math.max(1, Math.round(w / 3));
  const gh = Math.max(1, Math.round(h / 3));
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
