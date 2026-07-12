"use client";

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
      <div className="mb-1 flex items-baseline justify-between">
        <span className="text-xs uppercase tracking-wide text-ink-dim">
          {label}
        </span>
        <span className="text-xs tabular-nums text-ink">
          {format ? format(value) : value.toFixed(2)}
        </span>
      </div>
      <input
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </label>
  );
}

export const asPercent = (v: number) => `${Math.round(v * 100)}%`;
export const asPx = (v: number) => `${Math.round(v)}px`;
export const asDeg = (v: number) => `${Math.round(v)}°`;
