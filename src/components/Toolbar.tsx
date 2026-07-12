"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { isCompliant, LIMITS } from "@/lib/editor/guardrails";
import { exportPng } from "@/lib/render/renderer";
import type { AspectPreset } from "@/lib/editor/types";
import { useEditorStore } from "@/state/store";
import { Slider, asPercent } from "./controls/Slider";
import { SwatchPicker } from "./controls/SwatchPicker";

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
  const reset = useEditorStore((s) => s.reset);
  const [showSettings, setShowSettings] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  const settingsButtonRef = useRef<HTMLButtonElement>(null);

  // Dismiss the settings popover on Escape or a press outside it.
  useEffect(() => {
    if (!showSettings) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowSettings(false);
    };
    const onPointerDown = (e: PointerEvent) => {
      const target = e.target as Node;
      if (
        !settingsRef.current?.contains(target) &&
        !settingsButtonRef.current?.contains(target)
      ) {
        setShowSettings(false);
      }
    };
    document.addEventListener("keydown", onKeyDown);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      document.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("pointerdown", onPointerDown);
    };
  }, [showSettings]);

  const compliant = useMemo(() => isCompliant(artwork), [artwork]);

  const handleExport = () => {
    if (!compliant) return;
    const url = exportPng(artwork);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${artwork.name.replace(/\s+/g, "-").toLowerCase()}.png`;
    a.click();
  };

  return (
    <header className="relative z-10 flex items-center gap-3 border-b border-panel-line bg-panel-raised px-3 py-2">
      <span className="text-sm font-semibold tracking-tight text-ink">
        Nord
      </span>
      <span className="hidden text-xs text-ink-dim sm:inline">
        {artwork.name}
      </span>

      <div className="ml-auto flex items-center gap-1">
        {ASPECTS.map((a) => (
          <button
            key={a.value}
            type="button"
            onClick={() => updateArtwork({ aspect: a.value })}
            className={`rounded px-2 py-1 text-xs ${
              artwork.aspect === a.value
                ? "bg-accent text-white"
                : "text-ink-dim hover:text-ink"
            }`}
          >
            {a.label}
          </button>
        ))}

        <button
          ref={settingsButtonRef}
          type="button"
          aria-expanded={showSettings}
          aria-controls="artwork-settings"
          onClick={() => setShowSettings((v) => !v)}
          className="ml-2 rounded px-2 py-1 text-xs text-ink-dim hover:text-ink"
        >
          Settings
        </button>

        <button
          type="button"
          onClick={reset}
          className="rounded px-2 py-1 text-xs text-ink-dim hover:text-ink"
        >
          Reset
        </button>

        <button
          type="button"
          onClick={handleExport}
          disabled={!compliant}
          title={
            compliant ? "Export PNG" : "Resolve guardrail errors before export"
          }
          className="rounded bg-accent px-3 py-1 text-xs font-semibold text-white transition disabled:cursor-not-allowed disabled:bg-panel-line disabled:text-ink-dim"
        >
          Export PNG
        </button>
      </div>

      {showSettings && (
        <div
          ref={settingsRef}
          id="artwork-settings"
          className="absolute right-3 top-full mt-2 w-64 rounded-lg border border-panel-line bg-panel p-4 shadow-2xl"
        >
          <div className="flex flex-col gap-4">
            <SwatchPicker
              label="Background"
              value={artwork.background}
              backgroundOnly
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
              max={LIMITS.maxGrain}
              format={asPercent}
              onChange={(grain) => updateArtwork({ grain })}
            />
          </div>
        </div>
      )}
    </header>
  );
}
