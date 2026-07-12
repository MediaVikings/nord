"use client";

import {
  BLEND_MODES,
  STRUCTURE_KINDS,
  type BlendMode,
  type StructureKind,
} from "@/lib/editor/types";
import { LIMITS } from "@/lib/editor/guardrails";
import { GRADIENT_PRESETS } from "@/lib/editor/palette";
import { selectSelectedLayer, useEditorStore } from "@/state/store";
import { Select } from "./controls/Select";
import { Slider, asDeg, asPercent, asPx } from "./controls/Slider";
import { SwatchPicker } from "./controls/SwatchPicker";

/**
 * Property inspector for the selected layer. Every editable variable from the
 * brief — structure, gradient-map, sizing, depth, glow, shadow, blur, opacity —
 * is wired here straight to `updateLayer`, so edits flow store -> canvas with no
 * local component state to drift out of sync.
 */
export function ControlPanel() {
  const layer = useEditorStore(selectSelectedLayer);
  const updateLayer = useEditorStore((s) => s.updateLayer);

  if (!layer) {
    return (
      <div className="p-4 text-sm text-ink-dim">
        Select a layer to edit its properties.
      </div>
    );
  }

  const set = (patch: Parameters<typeof updateLayer>[1]) =>
    updateLayer(layer.id, patch);

  return (
    <div className="scroll-thin flex h-full flex-col gap-5 overflow-y-auto p-4">
      <Section title="Form">
        <Select<StructureKind>
          label="Structure"
          value={layer.structure}
          options={STRUCTURE_KINDS}
          onChange={(structure) => set({ structure })}
        />
        <Slider
          label="Sizing"
          value={layer.size}
          min={0.25}
          max={2}
          onChange={(size) => set({ size })}
        />
        <Slider
          label="Depth"
          value={layer.depth}
          min={0}
          max={1}
          format={asPercent}
          onChange={(depth) => set({ depth })}
        />
        <Slider
          label="Structure detail"
          value={layer.detail}
          min={0}
          max={1}
          format={asPercent}
          onChange={(detail) => set({ detail })}
        />
        <Slider
          label="Angle"
          value={layer.angle}
          min={0}
          max={360}
          step={1}
          format={asDeg}
          onChange={(angle) => set({ angle })}
        />
        <div className="grid grid-cols-2 gap-3">
          <Slider
            label="Pos X"
            value={layer.position.x}
            min={0}
            max={1}
            format={asPercent}
            onChange={(x) => set({ position: { ...layer.position, x } })}
          />
          <Slider
            label="Pos Y"
            value={layer.position.y}
            min={0}
            max={1}
            format={asPercent}
            onChange={(y) => set({ position: { ...layer.position, y } })}
          />
        </div>
      </Section>

      <Section title="Gradient-map">
        <div className="mb-2 flex flex-wrap gap-1.5">
          {GRADIENT_PRESETS.map((preset) => (
            <button
              key={preset.name}
              type="button"
              onClick={() =>
                set({ gradient: preset.stops.map((s) => ({ ...s })) })
              }
              className="rounded-md border border-panel-line px-2 py-1 text-xs text-ink-dim hover:border-accent hover:text-ink"
              style={{
                backgroundImage: `linear-gradient(90deg, ${preset.stops
                  .map((s) => `${s.color} ${s.position * 100}%`)
                  .join(", ")})`,
              }}
            >
              <span className="mix-blend-difference">{preset.name}</span>
            </button>
          ))}
        </div>
        {layer.gradient.map((stop, i) => (
          <SwatchPicker
            key={i}
            label={`Stop ${i + 1} · ${Math.round(stop.position * 100)}%`}
            value={stop.color}
            onChange={(color) => {
              const gradient = layer.gradient.map((s, j) =>
                j === i ? { ...s, color } : s,
              );
              set({ gradient });
            }}
          />
        ))}
      </Section>

      <Section title="Depth & light">
        <Slider
          label="Blur"
          value={layer.blur}
          min={0}
          max={LIMITS.maxBlur}
          step={1}
          format={asPx}
          onChange={(blur) => set({ blur })}
        />
        <Slider
          label="Opacity"
          value={layer.opacity}
          min={0}
          max={1}
          format={asPercent}
          onChange={(opacity) => set({ opacity })}
        />
        <Select<BlendMode>
          label="Blend"
          value={layer.blend}
          options={BLEND_MODES}
          onChange={(blend) => set({ blend })}
        />
      </Section>

      <Section title="Glow">
        <Toggle
          label="Enable glow"
          checked={layer.glow.enabled}
          onChange={(enabled) => set({ glow: { ...layer.glow, enabled } })}
        />
        {layer.glow.enabled && (
          <>
            <Slider
              label="Radius"
              value={layer.glow.radius}
              min={0}
              max={160}
              step={1}
              format={asPx}
              onChange={(radius) => set({ glow: { ...layer.glow, radius } })}
            />
            <Slider
              label="Intensity"
              value={layer.glow.intensity}
              min={0}
              max={1}
              format={asPercent}
              onChange={(intensity) =>
                set({ glow: { ...layer.glow, intensity } })
              }
            />
          </>
        )}
      </Section>

      <Section title="Shadow">
        <Toggle
          label="Enable shadow"
          checked={layer.shadow.enabled}
          onChange={(enabled) => set({ shadow: { ...layer.shadow, enabled } })}
        />
        {layer.shadow.enabled && (
          <>
            <Slider
              label="Blur"
              value={layer.shadow.blur}
              min={0}
              max={120}
              step={1}
              format={asPx}
              onChange={(blur) => set({ shadow: { ...layer.shadow, blur } })}
            />
            <div className="grid grid-cols-2 gap-3">
              <Slider
                label="Offset X"
                value={layer.shadow.offsetX}
                min={-80}
                max={80}
                step={1}
                format={asPx}
                onChange={(offsetX) =>
                  set({ shadow: { ...layer.shadow, offsetX } })
                }
              />
              <Slider
                label="Offset Y"
                value={layer.shadow.offsetY}
                min={-80}
                max={80}
                step={1}
                format={asPx}
                onChange={(offsetY) =>
                  set({ shadow: { ...layer.shadow, offsetY } })
                }
              />
            </div>
          </>
        )}
      </Section>
    </div>
  );
}

function Section({
  title,
  children,
}: {
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="flex flex-col gap-3">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-ink-dim">
        {title}
      </h3>
      {children}
    </section>
  );
}

function Toggle({
  label,
  checked,
  onChange,
}: {
  label: string;
  checked: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <label className="flex cursor-pointer items-center justify-between text-sm text-ink">
      <span>{label}</span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`h-5 w-9 rounded-full transition ${checked ? "bg-accent" : "bg-panel-line"}`}
      >
        <span
          className={`block h-4 w-4 translate-y-0.5 rounded-full bg-white transition ${
            checked ? "translate-x-4" : "translate-x-0.5"
          }`}
        />
      </button>
    </label>
  );
}
