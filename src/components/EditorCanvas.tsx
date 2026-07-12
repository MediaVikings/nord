"use client";

import { useEffect, useRef, useState } from "react";
import { ASPECT_DIMENSIONS } from "@/lib/editor/types";
import { renderArtwork } from "@/lib/render/renderer";
import { useEditorStore } from "@/state/store";

/**
 * Live preview. Subscribes to the whole artwork and re-renders on any change,
 * throttled to animation frames so dragging a slider stays smooth. The canvas
 * backing store matches its displayed size (× devicePixelRatio) rather than
 * the full preset resolution — the renderer scales effect radii so the
 * preview stays faithful to the full-resolution export.
 */
export function EditorCanvas() {
  const artwork = useEditorStore((s) => s.artwork);
  const containerRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const frameRef = useRef<number | null>(null);
  const [stage, setStage] = useState<{ w: number; h: number } | null>(null);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setStage({ w: width, h: height });
    });
    observer.observe(container);
    return () => observer.disconnect();
  }, []);

  const dims = ASPECT_DIMENSIONS[artwork.aspect];

  // Contain-fit the artwork's aspect inside the measured stage.
  let cssW = 0;
  let cssH = 0;
  if (stage) {
    const scale = Math.min(stage.w / dims.width, stage.h / dims.height);
    cssW = Math.max(1, Math.floor(dims.width * scale));
    cssH = Math.max(1, Math.floor(dims.height * scale));
  }

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || cssW === 0) return;
    if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    frameRef.current = requestAnimationFrame(() => {
      const dpr = window.devicePixelRatio || 1;
      renderArtwork(artwork, canvas, {
        width: Math.min(dims.width, Math.round(cssW * dpr)),
        height: Math.min(dims.height, Math.round(cssH * dpr)),
      });
    });
    return () => {
      if (frameRef.current !== null) cancelAnimationFrame(frameRef.current);
    };
  }, [artwork, cssW, cssH, dims.width, dims.height]);

  return (
    <div
      ref={containerRef}
      className="flex h-full w-full items-center justify-center overflow-hidden p-4 sm:p-8"
    >
      {stage && (
        <canvas
          ref={canvasRef}
          className="rounded-lg shadow-2xl ring-1 ring-panel-line"
          style={{ width: cssW, height: cssH }}
        />
      )}
    </div>
  );
}
