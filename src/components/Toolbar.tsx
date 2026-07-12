"use client";

import { useEffect, useMemo } from "react";
import { isCompliant } from "@/lib/editor/guardrails";
import { exportPng } from "@/lib/render/renderer";
import type { AspectPreset } from "@/lib/editor/types";
import { useEditorStore } from "@/state/store";
import { Slider, asPercent } from "./controls/Slider";
import { SwatchPicker } from "./controls/SwatchPicker";
import { Button } from "@/components/ui/button";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

const ASPECTS: { value: AspectPreset; label: string }[] = [
  { value: "square", label: "1:1" },
  { value: "wide", label: "16:9" },
  { value: "portrait", label: "4:5" },
  { value: "story", label: "9:16" },
];

/**
 * Top bar: artwork-level settings (aspect, background, vignette, grain) plus the
 * export action. Export is disabled until the guardrails report no errors — the
 * enforcement point that makes "hard guardrails" actually hard.
 */
export function Toolbar() {
  const artwork = useEditorStore((s) => s.artwork);
  const updateArtwork = useEditorStore((s) => s.updateArtwork);
  const randomize = useEditorStore((s) => s.randomize);
  const reset = useEditorStore((s) => s.reset);

  const compliant = useMemo(() => isCompliant(artwork), [artwork]);

  // Global shortcut: "R" reshuffles the composition. Skipped while typing in a
  // form field and when any modifier is held (Cmd+R must stay a page reload).
  // Also skipped inside open selects/popovers: "r" is typeahead there, and
  // randomizing would replace the layer under an open dropdown, stranding it
  // as a zombie overlay that blocks all further clicks.
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() !== "r" || e.repeat) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.isContentEditable ||
          /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName) ||
          target.closest(
            '[role="combobox"], [role="listbox"], [role="menu"], [role="dialog"], [popover]',
          ))
      ) {
        return;
      }
      randomize();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [randomize]);

  const handleExport = () => {
    if (!compliant) return;
    const url = exportPng(artwork);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artwork.name.replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
  };

  return (
    <header className="relative z-10 flex items-center gap-3 border-b border-border bg-card px-3 py-2">
      <span className="text-sm font-semibold tracking-tight text-foreground">
        Nord
      </span>
      <span className="hidden text-xs text-muted-foreground sm:inline">
        {artwork.name}
      </span>

      <div className="ml-auto flex items-center gap-1">
        {ASPECTS.map((a) => (
          <Button
            key={a.value}
            variant={artwork.aspect === a.value ? "default" : "ghost"}
            size="sm"
            onClick={() => updateArtwork({ aspect: a.value })}
            className="h-auto px-2 py-1 text-xs"
          >
            {a.label}
          </Button>
        ))}

        <Popover>
          <PopoverTrigger
            render={
              <Button
                variant="ghost"
                size="sm"
                className="ml-2 h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
              />
            }
          >
            Settings
          </PopoverTrigger>
          <PopoverContent className="w-64 p-4" align="end">
            <div className="flex flex-col gap-4">
              <SwatchPicker
                label="Background"
                value={artwork.background}
                onChange={(background) => updateArtwork({ background })}
              />
              <Slider
                label="Vignette"
                value={artwork.vignette}
                min={0}
                max={1}
                format={asPercent}
                onChange={(vignette) => updateArtwork({ vignette })}
              />
              <Slider
                label="Grain"
                value={artwork.grain}
                min={0}
                max={0.4}
                format={asPercent}
                onChange={(grain) => updateArtwork({ grain })}
              />
            </div>
          </PopoverContent>
        </Popover>

        <Button
          variant="ghost"
          size="sm"
          onClick={randomize}
          title="Randomize composition (R)"
          className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
        >
          Randomize
        </Button>

        <Button
          variant="ghost"
          size="sm"
          onClick={reset}
          className="h-auto px-2 py-1 text-xs text-muted-foreground hover:text-foreground"
        >
          Reset
        </Button>

        <Button
          size="sm"
          onClick={handleExport}
          disabled={!compliant}
          title={
            compliant ? "Export PNG" : "Resolve guardrail errors before export"
          }
          className="h-auto px-3 py-1 text-xs font-semibold"
        >
          Export PNG
        </Button>
      </div>
    </header>
  );
}
