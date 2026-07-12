"use client";

import { useMemo } from "react";
import { errorsOf, evaluate, warningsOf } from "@/lib/editor/guardrails";
import { useEditorStore } from "@/state/store";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";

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
    <div className="border-t border-border p-3">
      <div className="mb-2 flex items-center justify-between">
        <h3 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Guardrails
        </h3>
        <Badge variant={errors.length ? "destructive" : "default"}>
          {errors.length ? `${errors.length} blocking` : "Compliant"}
        </Badge>
      </div>

      {violations.length === 0 ? (
        <p className="text-xs text-muted-foreground">
          All checks pass. Artwork is ready to export.
        </p>
      ) : (
        <ScrollArea className="max-h-40">
          <ul className="flex flex-col gap-1.5 pr-3">
            {[...errors, ...warnings].map((v, i) => (
              <li key={`${v.code}-${i}`}>
                <button
                  type="button"
                  disabled={!v.layerId}
                  onClick={() => v.layerId && selectLayer(v.layerId)}
                  className={`flex w-full items-start gap-2 rounded px-1 text-left text-xs ${
                    v.layerId ? "hover:bg-muted" : "cursor-default"
                  }`}
                >
                  <span
                    className={
                      v.severity === "error" ? "text-destructive" : "text-amber-500"
                    }
                  >
                    {v.severity === "error" ? "✕" : "!"}
                  </span>
                  <span className="text-muted-foreground">{v.message}</span>
                </button>
              </li>
            ))}
          </ul>
        </ScrollArea>
      )}
    </div>
  );
}
