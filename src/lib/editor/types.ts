/**
 * Core domain model for the brand-imagery editor.
 *
 * An {@link Artwork} is a stack of {@link Layer}s composited onto a background.
 * Every visual variable named in the product brief — gradient-map, sizing,
 * depth, structure, glow, shadow, vignette, blur, opacity — is a field here.
 * The render pipeline in `src/lib/render` consumes this model verbatim; the
 * UI in `src/components` mutates it through the Zustand store.
 */

/** The generative form a layer is built from before any effects are applied. */
export type StructureKind =
  // Field shaders
  | "radial" // soft central bloom
  | "linear" // directional sweep
  | "conic" // angular / cone sweep
  | "mesh" // multi-point blended field
  | "rings" // concentric bands
  | "noise" // organic value noise field
  | "waves" // sinusoidal wavefronts along the angle
  | "spiral" // rotating arm sweep
  | "interference" // two-source ripple interference
  // Shape icons (soft-edged geometric silhouettes)
  | "hexagon"
  | "triangle"
  | "diamond"
  | "star"
  | "cross"
  // Brand overlay graphics
  | "grid" // techy line grid with radial falloff
  | "orbits"; // thin concentric orbit strokes around a core

export const STRUCTURE_KINDS: StructureKind[] = [
  "radial",
  "linear",
  "conic",
  "mesh",
  "rings",
  "noise",
  "waves",
  "spiral",
  "interference",
  "hexagon",
  "triangle",
  "diamond",
  "star",
  "cross",
  "grid",
  "orbits",
];

/** Compositing mode used when a layer is drawn onto the stack below it. */
export type BlendMode =
  | "normal"
  | "screen"
  | "lighten"
  | "color-dodge"
  | "overlay"
  | "soft-light"
  | "multiply";

export const BLEND_MODES: BlendMode[] = [
  "normal",
  "screen",
  "lighten",
  "color-dodge",
  "overlay",
  "soft-light",
  "multiply",
];

/** One colour stop of a gradient-map, positioned in [0, 1]. */
export interface GradientStop {
  color: string; // hex, e.g. "#4c8dff"
  position: number; // 0..1
}

/** A gradient-map: the LUT a structure's grayscale field is remapped through. */
export type Gradient = GradientStop[];

/** Normalised 2D coordinate; (0,0) top-left, (1,1) bottom-right of the canvas. */
export interface Vec2 {
  x: number;
  y: number;
}

export interface GlowSettings {
  enabled: boolean;
  radius: number; // px of spread
  intensity: number; // 0..1 additive strength
  color: string; // hex; defaults to the layer's brightest stop when empty
}

export interface ShadowSettings {
  enabled: boolean;
  blur: number; // px
  offsetX: number; // px
  offsetY: number; // px
  color: string; // rgba/hex
}

export interface Layer {
  id: string;
  name: string;
  visible: boolean;

  structure: StructureKind;
  gradient: Gradient; // gradient-map source
  position: Vec2; // structure centre / origin
  angle: number; // degrees, for directional structures
  size: number; // "sizing" — scale multiplier, ~0.25..2
  depth: number; // 0 (far) .. 1 (near); biases scale + focus
  detail: number; // structure frequency / complexity, 0..1

  glow: GlowSettings;
  shadow: ShadowSettings;
  blur: number; // gaussian blur radius in px
  opacity: number; // 0..1
  blend: BlendMode;
}

/** Fixed output presets keep exports on-brand and print/screen ready. */
export type AspectPreset = "square" | "wide" | "portrait" | "story";

export interface Artwork {
  id: string;
  name: string;
  aspect: AspectPreset;
  background: string; // hex base colour
  vignette: number; // 0..1 edge darkening
  grain: number; // 0..1 subtle film grain
  layers: Layer[]; // index 0 is the bottom of the stack
}

/** Pixel dimensions for each aspect preset (long edge normalised to 1600). */
export const ASPECT_DIMENSIONS: Record<
  AspectPreset,
  { width: number; height: number }
> = {
  square: { width: 1600, height: 1600 },
  wide: { width: 1600, height: 900 },
  portrait: { width: 1280, height: 1600 },
  story: { width: 900, height: 1600 },
};
