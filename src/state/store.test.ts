import { beforeEach, describe, expect, it } from "vitest";
import { LIMITS } from "@/lib/editor/guardrails";
import { selectSelectedLayer, useEditorStore } from "./store";

const store = () => useEditorStore.getState();

describe("editor store", () => {
  beforeEach(() => {
    store().reset();
  });

  it("starts with the default artwork and the top layer selected", () => {
    const s = store();
    expect(s.artwork.layers.length).toBe(2);
    expect(s.selectedLayerId).toBe(s.artwork.layers[1].id);
    expect(selectSelectedLayer(s)).toBe(s.artwork.layers[1]);
  });

  it("addLayer appends, selects the new layer, and no-ops at the cap", () => {
    while (store().artwork.layers.length < LIMITS.maxLayers) {
      store().addLayer();
    }
    const top = store().artwork.layers[LIMITS.maxLayers - 1];
    expect(store().selectedLayerId).toBe(top.id);

    store().addLayer();
    expect(store().artwork.layers.length).toBe(LIMITS.maxLayers);
  });

  it("duplicateLayer mints a distinct id and selects the copy", () => {
    const source = store().artwork.layers[0];
    store().duplicateLayer(source.id);

    const layers = store().artwork.layers;
    expect(layers.length).toBe(3);
    const copy = layers[1]; // inserted directly above the source
    expect(copy.id).not.toBe(source.id);
    expect(copy.name).toBe(`${source.name} copy`);
    expect(store().selectedLayerId).toBe(copy.id);
    const ids = layers.map((l) => l.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("duplicateLayer deep-copies nested objects", () => {
    const source = store().artwork.layers[0];
    store().duplicateLayer(source.id);
    const copy = store().artwork.layers[1];
    expect(copy.gradient).not.toBe(source.gradient);
    expect(copy.glow).not.toBe(source.glow);
    expect(copy.shadow).not.toBe(source.shadow);
    expect(copy.position).not.toBe(source.position);
    expect(copy.gradient).toEqual(source.gradient);
  });

  it("duplicateLayer no-ops at the layer cap and for unknown ids", () => {
    store().duplicateLayer("nope");
    expect(store().artwork.layers.length).toBe(2);

    while (store().artwork.layers.length < LIMITS.maxLayers) {
      store().addLayer();
    }
    store().duplicateLayer(store().artwork.layers[0].id);
    expect(store().artwork.layers.length).toBe(LIMITS.maxLayers);
  });

  it("updateLayer patches only the targeted layer", () => {
    const [bottom, top] = store().artwork.layers;
    store().updateLayer(bottom.id, { opacity: 0.5 });
    expect(store().artwork.layers[0].opacity).toBe(0.5);
    expect(store().artwork.layers[1].opacity).toBe(top.opacity);
  });

  it("removeLayer reselects the new top layer when the selection is removed", () => {
    const [bottom, top] = store().artwork.layers;
    store().selectLayer(top.id);
    store().removeLayer(top.id);
    expect(store().artwork.layers.length).toBe(1);
    expect(store().selectedLayerId).toBe(bottom.id);
  });

  it("removeLayer keeps an unrelated selection", () => {
    const [bottom, top] = store().artwork.layers;
    store().selectLayer(top.id);
    store().removeLayer(bottom.id);
    expect(store().selectedLayerId).toBe(top.id);
  });

  it("moveLayer swaps within bounds and clamps at the ends", () => {
    const [bottom, top] = store().artwork.layers;

    store().moveLayer(bottom.id, "up");
    expect(store().artwork.layers[1].id).toBe(bottom.id);
    expect(store().artwork.layers[0].id).toBe(top.id);

    store().moveLayer(bottom.id, "up"); // already at the top — no-op
    expect(store().artwork.layers[1].id).toBe(bottom.id);

    store().moveLayer(top.id, "down"); // already at the bottom — no-op
    expect(store().artwork.layers[0].id).toBe(top.id);
  });

  it("updateArtwork shallow-merges artwork fields", () => {
    store().updateArtwork({ vignette: 0.5, name: "Test" });
    expect(store().artwork.vignette).toBe(0.5);
    expect(store().artwork.name).toBe("Test");
    expect(store().artwork.layers.length).toBe(2);
  });

  it("reset replaces the artwork and reselects the top layer", () => {
    const before = store().artwork.id;
    store().addLayer();
    store().reset();
    const s = store();
    expect(s.artwork.id).not.toBe(before);
    expect(s.artwork.layers.length).toBe(2);
    expect(s.selectedLayerId).toBe(s.artwork.layers[1].id);
  });

  it("applyMood writes through to the underlying parameters", () => {
    store().updateLayer(store().artwork.layers[0].id, { blur: 80 });
    store().applyMood("fokussiert", 1);
    expect(store().artwork.layers[0].blur).toBe(0);
    expect(store().artwork.grain).toBe(0);
    expect(store().moodValues.fokussiert).toBe(1);
  });

  it("applyMood does not compound across repeated ticks of one drag", () => {
    store().applyMood("souveraen", 0.8);
    const once = store().artwork;
    store().applyMood("souveraen", 0.8);
    expect(store().artwork).toEqual(once);
  });

  it("dragging back to zero within one drag restores the baseline", () => {
    const original = store().artwork;
    store().applyMood("nahbar", 1);
    expect(store().artwork).not.toEqual(original);
    store().applyMood("nahbar", 0);
    expect(store().artwork).toEqual(original);
  });

  it("switching moods re-baselines: returning mood A to 0 keeps mood B's result", () => {
    store().applyMood("lebendig", 1);
    const afterB = store().artwork;
    store().applyMood("souveraen", 0.5);
    store().applyMood("souveraen", 0);
    expect(store().artwork).toEqual(afterB);
  });

  it("a manual edit between mood ticks becomes the new baseline", () => {
    store().applyMood("souveraen", 0.5);
    const layerId = store().artwork.layers[0].id;
    store().updateLayer(layerId, { angle: 123 });
    store().applyMood("souveraen", 0.5);
    expect(store().artwork.layers[0].angle).toBe(123);
  });

  it("reset clears mood values and baseline", () => {
    store().applyMood("mutig", 1);
    store().reset();
    expect(store().moodValues.mutig).toBe(0);
    expect(store().moodBaseline).toBeNull();
  });
});
