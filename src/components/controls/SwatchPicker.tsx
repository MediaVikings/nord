"use client";

import {
  BRAND_PALETTE,
  isBackgroundEligible,
  isOnBrand,
  SWATCH_GROUPS,
} from "@/lib/editor/palette";

interface SwatchPickerProps {
  label: string;
  value: string;
  onChange: (hex: string) => void;
  /** Restrict to background-eligible swatches (for the artwork background). */
  backgroundOnly?: boolean;
}

/**
 * Palette-constrained colour picker. Only approved brand swatches are offered,
 * so off-brand colour can never enter the artwork through the UI — the matching
 * guardrail is the backstop for programmatic state, this is the front door.
 * Swatches render grouped by their token-derived role (Kern/Akzent/Fläche).
 */
export function SwatchPicker({
  label,
  value,
  onChange,
  backgroundOnly = false,
}: SwatchPickerProps) {
  const swatches = backgroundOnly
    ? BRAND_PALETTE.filter((s) => s.backgroundEligible)
    : BRAND_PALETTE;
  const compliant = backgroundOnly
    ? isBackgroundEligible(value)
    : isOnBrand(value);

  return (
    <div className="select-none">
      <div className="mb-1 text-xs uppercase tracking-wide text-ink-dim">
        {label}
      </div>
      <div className="flex flex-col gap-1.5">
        {SWATCH_GROUPS.map((group) => {
          const groupSwatches = swatches.filter((s) => s.group === group);
          if (groupSwatches.length === 0) return null;
          return (
            <div key={group}>
              <div className="mb-0.5 text-[10px] uppercase tracking-wide text-ink-dim">
                {group}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {groupSwatches.map((swatch) => {
                  const active =
                    value.toLowerCase() === swatch.hex.toLowerCase();
                  return (
                    <button
                      key={swatch.hex}
                      type="button"
                      title={swatch.name}
                      aria-label={swatch.name}
                      onClick={() => onChange(swatch.hex)}
                      className={`h-6 w-6 rounded-md ring-2 transition ${
                        active
                          ? "ring-accent"
                          : "ring-transparent hover:ring-panel-line"
                      }`}
                      style={{ backgroundColor: swatch.hex }}
                    />
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>
      {!compliant && (
        <p className="mt-1 text-xs text-rose-400">
          {backgroundOnly ? "Not background-approved" : "Off-brand"}: {value}
        </p>
      )}
    </div>
  );
}
