"use client";

import { MOODS } from "@/lib/editor/moods";
import { useEditorStore } from "@/state/store";
import { Slider, asPercent } from "./controls/Slider";

/**
 * Mood macro sliders ("Stimmung"). Each slider writes through to a bundle of
 * layer and artwork parameters via the store's `applyMood` — the inspector
 * shows the underlying values move, and manual edits re-baseline the macros.
 */
export function MoodPanel() {
  const moodValues = useEditorStore((s) => s.moodValues);
  const applyMood = useEditorStore((s) => s.applyMood);

  return (
    <div className="flex flex-col gap-3 border-t border-panel-line p-3">
      <h3 className="text-xs font-semibold uppercase tracking-widest text-ink-dim">
        Stimmung
      </h3>
      {MOODS.map((mood) => (
        <div key={mood.id}>
          <Slider
            label={mood.label}
            value={moodValues[mood.id]}
            min={0}
            max={1}
            format={asPercent}
            onChange={(value) => applyMood(mood.id, value)}
          />
          <p className="mt-0.5 text-xs text-ink-dim">{mood.description}</p>
        </div>
      ))}
    </div>
  );
}
