/**
 * Factory helpers for well-formed, on-brand editor state.
 *
 * Everything the store creates flows through here, so a fresh artwork or layer
 * always starts inside the guardrails rather than tripping them on creation.
 */

import { GRADIENT_PRESETS } from "./palette";
import type {
  Artwork,
  GlowSettings,
  Gradient,
  Layer,
  ShadowSettings,
  StructureKind,
} from "./types";

let counter = 0;
/** Deterministic-enough id; avoids pulling in a uuid dependency. */
function nextId(prefix: string): string {
  counter += 1;
  return `${prefix}_${counter.toString(36)}`;
}

export function defaultGlow(): GlowSettings {
  return { enabled: false, radius: 40, intensity: 0.5, color: "" };
}

export function defaultShadow(): ShadowSettings {
  return {
    enabled: false,
    blur: 32,
    offsetX: 0,
    offsetY: 18,
    color: "rgba(18,32,35,0.55)",
  };
}

function presetGradient(index: number): Gradient {
  const preset = GRADIENT_PRESETS[index % GRADIENT_PRESETS.length];
  return preset.stops.map((s) => ({ ...s }));
}

export function createLayer(
  overrides: Partial<Layer> = {},
  gradientIndex = 0,
): Layer {
  return {
    name: overrides.name ?? "Layer",
    visible: true,
    structure: "radial" as StructureKind,
    gradient: presetGradient(gradientIndex),
    position: { x: 0.5, y: 0.5 },
    angle: 45,
    size: 1,
    depth: 0.5,
    detail: 0.5,
    glow: defaultGlow(),
    shadow: defaultShadow(),
    blur: 0,
    opacity: 1,
    blend: "normal",
    ...overrides,
    // Minted last so an accidental `id` in overrides can never alias two layers.
    id: nextId("layer"),
  };
}

/** A fresh artwork with two complementary layers — a usable starting point. */
export function createArtwork(overrides: Partial<Artwork> = {}): Artwork {
  return {
    id: nextId("art"),
    name: "Untitled artwork",
    aspect: "square",
    background: "#122023",
    vignette: 0.35,
    grain: 0.08,
    layers: [
      createLayer(
        { name: "Base field", structure: "mesh", size: 1.35, blend: "normal" },
        0,
      ),
      createLayer(
        {
          name: "Accent bloom",
          structure: "radial",
          position: { x: 0.62, y: 0.4 },
          size: 0.9,
          blend: "screen",
          glow: { enabled: true, radius: 60, intensity: 0.6, color: "" },
        },
        2,
      ),
    ],
    ...overrides,
  };
}
