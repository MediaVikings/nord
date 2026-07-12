/**
 * Editor state — a single Zustand store.
 *
 * The store holds one {@link Artwork} plus a selection, and exposes granular
 * mutators. It is deliberately the *only* place artwork state is mutated, so the
 * canvas can re-render off a single subscription and guardrails can be evaluated
 * derived-style from `artwork`. Keep mutators small and immutable-friendly.
 */

"use client";

import { create } from "zustand";
import { createArtwork, createLayer } from "@/lib/editor/defaults";
import { LIMITS } from "@/lib/editor/guardrails";
import { randomizeArtwork } from "@/lib/editor/randomize";
import type { Artwork, Layer } from "@/lib/editor/types";

interface EditorState {
  artwork: Artwork;
  selectedLayerId: string | null;

  // selection
  selectLayer: (id: string | null) => void;

  // artwork-level
  updateArtwork: (patch: Partial<Artwork>) => void;

  // layer-level
  addLayer: () => void;
  removeLayer: (id: string) => void;
  duplicateLayer: (id: string) => void;
  updateLayer: (id: string, patch: Partial<Layer>) => void;
  moveLayer: (id: string, direction: "up" | "down") => void;
  randomize: () => void;
  reset: () => void;
}

function withLayers(artwork: Artwork, layers: Layer[]): Artwork {
  return { ...artwork, layers };
}

export const useEditorStore = create<EditorState>((set) => {
  const initial = createArtwork();
  return {
    artwork: initial,
    selectedLayerId: initial.layers[initial.layers.length - 1]?.id ?? null,

    selectLayer: (id) => set({ selectedLayerId: id }),

    updateArtwork: (patch) =>
      set((s) => ({ artwork: { ...s.artwork, ...patch } })),

    addLayer: () =>
      set((s) => {
        if (s.artwork.layers.length >= LIMITS.maxLayers) return s;
        const layer = createLayer(
          { name: `Layer ${s.artwork.layers.length + 1}` },
          s.artwork.layers.length,
        );
        return {
          artwork: withLayers(s.artwork, [...s.artwork.layers, layer]),
          selectedLayerId: layer.id,
        };
      }),

    removeLayer: (id) =>
      set((s) => {
        const layers = s.artwork.layers.filter((l) => l.id !== id);
        const selectedLayerId =
          s.selectedLayerId === id
            ? layers[layers.length - 1]?.id ?? null
            : s.selectedLayerId;
        return { artwork: withLayers(s.artwork, layers), selectedLayerId };
      }),

    duplicateLayer: (id) =>
      set((s) => {
        if (s.artwork.layers.length >= LIMITS.maxLayers) return s;
        const index = s.artwork.layers.findIndex((l) => l.id === id);
        if (index === -1) return s;
        const source = s.artwork.layers[index];
        const { id: _id, ...rest } = source;
        const copy = createLayer({
          ...structuredClone(rest),
          name: `${source.name} copy`,
        });
        const layers = [...s.artwork.layers];
        layers.splice(index + 1, 0, copy);
        return {
          artwork: withLayers(s.artwork, layers),
          selectedLayerId: copy.id,
        };
      }),

    updateLayer: (id, patch) =>
      set((s) => ({
        artwork: withLayers(
          s.artwork,
          s.artwork.layers.map((l) => (l.id === id ? { ...l, ...patch } : l)),
        ),
      })),

    moveLayer: (id, direction) =>
      set((s) => {
        const layers = [...s.artwork.layers];
        const index = layers.findIndex((l) => l.id === id);
        if (index === -1) return s;
        const target = direction === "up" ? index + 1 : index - 1;
        if (target < 0 || target >= layers.length) return s;
        [layers[index], layers[target]] = [layers[target], layers[index]];
        return { artwork: withLayers(s.artwork, layers) };
      }),

    randomize: () =>
      set((s) => {
        const artwork = randomizeArtwork(s.artwork);
        return {
          artwork,
          selectedLayerId: artwork.layers[artwork.layers.length - 1]?.id ?? null,
        };
      }),

    reset: () => {
      const artwork = createArtwork();
      set({
        artwork,
        selectedLayerId: artwork.layers[artwork.layers.length - 1]?.id ?? null,
      });
    },
  };
});

/** Selector helper: the currently-selected layer, or null. */
export function selectSelectedLayer(state: EditorState): Layer | null {
  if (!state.selectedLayerId) return null;
  return (
    state.artwork.layers.find((l) => l.id === state.selectedLayerId) ?? null
  );
}
