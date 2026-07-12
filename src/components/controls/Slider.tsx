"use client";

import { Slider as ShadcnSlider } from "@/components/ui/slider";

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  /** Format the numeric readout (e.g. percentages, px). */
  format?: (v: number) => string;
  onChange: (value: number) => void;
}

/** Labelled range control with a live readout — the editor's workhorse input. */
export function Slider({
  label,
  value,
  min,
  max,
  step = 0.01,
  format,
  onChange,
}: SliderProps) {
  return (
    <label className="block select-none">
      <div className="mb-2 flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-wide text-muted-foreground">
          {label}
        </span>
        <span className="text-xs tabular-nums text-foreground">
          {format ? format(value) : value.toFixed(2)}
        </span>
      </div>
      <ShadcnSlider
        min={min}
        max={max}
        step={step}
        value={[value]}
        onValueChange={(vals) => onChange(Array.isArray(vals) ? vals[0] : (vals as unknown as number))}
      />
    </label>
  );
}

export const asPercent = (v: number) => `${Math.round(v * 100)}%`;
export const asPx = (v: number) => `${Math.round(v)}px`;
export const asDeg = (v: number) => `${Math.round(v)}°`;
