"use client";

import { BRAND_PALETTE, isOnBrand } from "@/lib/editor/palette";

interface SwatchPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
}

/**
 * Palette-constrained colour picker. Only approved brand swatches are offered,
 * so off-brand colour can never enter the artwork through the UI — the matching
 * guardrail is the backstop for programmatic state, this is the front door.
 */
export function SwatchPicker({ label, value, onChange }: SwatchPickerProps) {
  return (
    <div className="select-none">
      <div className="mb-1 text-xs uppercase tracking-wide text-ink-dim">
        {label}
      </div>
      <div className="flex flex-wrap gap-1.5">
        {BRAND_PALETTE.map((swatch) => {
          const active = value.toLowerCase() === swatch.hex.toLowerCase();
          return (
            <button
              key={swatch.hex}
              type="button"
              title={swatch.name}
              aria-label={swatch.name}
              onClick={() => onChange(swatch.hex)}
              className={`h-6 w-6 rounded-md ring-2 transition ${
                active ? "ring-accent" : "ring-transparent hover:ring-panel-line"
              }`}
              style={{ backgroundColor: swatch.hex }}
            />
          );
        })}
      </div>
      {!isOnBrand(value) && (
        <p className="mt-1 text-xs text-rose-400">Off-brand: {value}</p>
      )}
    </div>
  );
}
