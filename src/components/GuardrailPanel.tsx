"use client";

import { useMemo } from "react";
import { errorsOf, evaluate, warningsOf } from "@/lib/editor/guardrails";
import { useEditorStore } from "@/state/store";

/**
 * Guardrail readout. Re-evaluates on every artwork change and lists blocking
 * errors and advisory warnings. Clicking a violation with a layer selects it.
 * Export in the toolbar is gated on this having zero errors.
 */
export function GuardrailPanel() {
  const artwork = useEditorStore((s) => s.artwork);
  const selectLayer = useEditorStore((s) => s.selectLayer);

  const violations = useMemo(() => evaluate(artwork), [artwork]);
  const errors = errorsOf(violations);
  const warnings = warningsOf(violations);

  return (
    <div className="border-t border-panel-line p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-ink-dim">
          Guardrails
        </h3>
        <span
          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
            errors.length
              ? "bg-rose-500/20 text-rose-300"
              : "bg-emerald-500/20 text-emerald-300"
          }`}
        >
          {errors.length ? `${errors.length} blocking` : "Compliant"}
        </span>
      </div>

      {violations.length === 0 ? (
        <p className="text-xs text-ink-dim">
          All checks pass. Artwork is ready to export.
        </p>
      ) : (
        <ul className="scroll-thin flex max-h-40 flex-col gap-1.5 overflow-y-auto">
          {[...errors, ...warnings].map((v, i) => (
            <li key={`${v.code}-${i}`}>
              <button
                type="button"
                disabled={!v.layerId}
                onClick={() => v.layerId && selectLayer(v.layerId)}
                className={`flex w-full items-start gap-2 rounded px-1 text-left text-xs ${
                  v.layerId ? "hover:bg-panel-raised" : "cursor-default"
                }`}
              >
                <span
                  className={
                    v.severity === "error" ? "text-rose-400" : "text-amber-400"
                  }
                >
                  {v.severity === "error" ? "✕" : "!"}
                </span>
                <span className="text-ink-dim">{v.message}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
