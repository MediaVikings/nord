"use client";

import { LIMITS } from "@/lib/editor/guardrails";
import { useEditorStore } from "@/state/store";
import { Button } from "@/components/ui/button";
import { ScrollArea } from "@/components/ui/scroll-area";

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
      <div className="flex items-center justify-between border-b border-border px-3 py-2">
        <h2 className="text-xs font-semibold uppercase tracking-widest text-muted-foreground">
          Layers
        </h2>
        <Button
          variant="ghost"
          size="sm"
          onClick={addLayer}
          disabled={atMax}
          className="h-auto px-2 py-1 text-xs text-primary"
          title={atMax ? `Max ${LIMITS.maxLayers} layers` : "Add layer"}
        >
          + Add
        </Button>
      </div>

      <ScrollArea className="flex-1">
        <ul className="flex flex-col p-2">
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
                    ? "bg-muted ring-1 ring-primary"
                    : "hover:bg-muted"
                }`}
              >
                <button
                  type="button"
                  aria-label={layer.visible ? "Hide layer" : "Show layer"}
                  onClick={(e) => {
                    e.stopPropagation();
                    updateLayer(layer.id, { visible: !layer.visible });
                  }}
                  className={`text-xs ${layer.visible ? "text-foreground" : "text-muted-foreground"}`}
                >
                  {layer.visible ? "●" : "○"}
                </button>
                <span
                  className={`flex-1 truncate ${layer.visible ? "text-foreground" : "text-muted-foreground line-through"}`}
                >
                  {layer.name}
                </span>
                <span className="text-[10px] uppercase text-muted-foreground">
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
      </ScrollArea>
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
    <Button
      variant="ghost"
      size="icon"
      aria-label={label}
      title={label}
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      className="h-6 w-6 text-xs text-muted-foreground hover:text-foreground"
    >
      {children}
    </Button>
  );
}
