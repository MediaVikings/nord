"use client";

import { useEffect, useRef } from "react";
import { ASPECT_DIMENSIONS } from "@/lib/editor/types";
import { renderArtwork } from "@/lib/render/renderer";
import { useEditorStore } from "@/state/store";

/**
 * Live preview. Subscribes to the whole artwork and re-renders on any change,
 * throttled to animation frames so dragging a slider stays smooth. The canvas
 * is drawn at preset resolution and scaled to fit via CSS, preserving aspect.
 */
export function EditorCanvas() {
  const artwork = useEditorStore((s) => s.artwork);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      renderArtwork(artwork, canvas);
    });
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [artwork]);

  const dims = ASPECT_DIMENSIONS[artwork.aspect];

  return (
    <div className="flex h-full w-full items-center justify-center p-4 sm:p-8">
      <canvas
        ref={canvasRef}
        className="max-h-full max-w-full rounded-lg shadow-2xl ring-1 ring-panel-line"
        style={{ aspectRatio: `${dims.width} / ${dims.height}` }}
      />
    </div>
  );
}
