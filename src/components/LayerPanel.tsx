"use client";

import { LIMITS } from "@/lib/editor/guardrails";
import { useEditorStore } from "@/state/store";

/**
 * Layer stack list. Rendered top-of-stack first (matching how the artwork reads
 * front-to-back), with visibility, selection, reorder, duplicate and delete.
 */
export function LayerPanel() {
  const artwork = useEditorStore((s) => s.artwork);
  const selectedLayerId = useEditorStore((s) => s.selectedLayerId);
  const selectLayer = useEditorStore((s) => s.selectLayer);
  const addLayer = useEditorStore((s) => s.addLayer);
  const removeLayer = useEditorStore((s) => s.removeLayer);
  const duplicateLayer = useEditorStore((s) => s.duplicateLayer);
  const moveLayer = useEditorStore((s) => s.moveLayer);
  const updateLayer = useEditorStore((s) => s.updateLayer);

  // Display top-of-stack first.
  const ordered = [...artwork.layers].reverse();
  const atMax = artwork.layers.length >= LIMITS.maxLayers;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between border-b border-panel-line px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-ink-dim">
          Layers
        </h2>
        <button
          type="button"
          onClick={addLayer}
          disabled={atMax}
          className="rounded px-2 py-1 text-xs text-accent disabled:cursor-not-allowed disabled:text-ink-dim"
          title={atMax ? `Max ${LIMITS.maxLayers} layers` : "Add layer"}
        >
          + Add
        </button>
      </div>

      <ul className="scroll-thin flex-1 overflow-y-auto p-2">
        {ordered.map((layer) => {
          const selected = layer.id === selectedLayerId;
          return (
            <li key={layer.id}>
              <div
                role="button"
                tabIndex={0}
                onClick={() => selectLayer(layer.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    selectLayer(layer.id);
                  }
                }}
                className={`group mb-1 flex items-center gap-2 rounded-md px-2 py-2 text-sm transition ${
                  selected
                    ? "bg-panel-raised ring-1 ring-accent"
                    : "hover:bg-panel-raised"
                }`}
              >
                <button
                  type="button"
                  aria-label={layer.visible ? "Hide layer" : "Show layer"}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateLayer(layer.id, { visible: !layer.visible });
                  }}
                  className={`text-xs ${layer.visible ? "text-ink" : "text-ink-dim"}`}
                >
                  {layer.visible ? "●" : "○"}
                </button>
                <span
                  className={`flex-1 truncate ${layer.visible ? "text-ink" : "text-ink-dim line-through"}`}
                >
                  {layer.name}
                </span>
                <span className="text-[10px] uppercase text-ink-dim">
                  {layer.structure}
                </span>
                <div
                  className={`gap-1 group-focus-within:flex group-hover:flex ${
                    selected ? "flex" : "hidden"
                  }`}
                >
                  <IconBtn label="Up" onClick={() => moveLayer(layer.id, "up")}>
                    ↑
                  </IconBtn>
                  <IconBtn
                    label="Down"
                    onClick={() => moveLayer(layer.id, "down")}
                  >
                    ↓
                  </IconBtn>
                  <IconBtn
                    label="Duplicate"
                    onClick={() => duplicateLayer(layer.id)}
                  >
                    ⧉
                  </IconBtn>
                  <IconBtn
                    label="Delete"
                    onClick={() => removeLayer(layer.id)}
                  >
                    ✕
                  </IconBtn>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}

function IconBtn({
  label,
  onClick,
  children,
}: {
  label: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="rounded px-1 text-xs text-ink-dim hover:text-ink"
    >
      {children}
    </button>
  );
}
