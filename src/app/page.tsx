"use client";

import { ControlPanel } from "@/components/ControlPanel";
import { EditorCanvas } from "@/components/EditorCanvas";
import { GuardrailPanel } from "@/components/GuardrailPanel";
import { LayerPanel } from "@/components/LayerPanel";
import { MoodPanel } from "@/components/MoodPanel";
import { Toolbar } from "@/components/Toolbar";

/**
 * Editor shell. Three-pane on desktop (layers | canvas | inspector); the side
 * rails collapse under the canvas on narrow screens so the tool stays usable on
 * mobile. All panes read from the single Zustand store.
 */
export default function EditorPage() {
  return (
    <div className="flex h-[100dvh] flex-col overflow-hidden">
      <Toolbar />
      <div className="flex flex-1 flex-col overflow-hidden lg:flex-row">
        {/* Layers rail */}
        <aside className="order-2 flex max-h-56 w-full flex-col border-t border-panel-line bg-panel lg:order-1 lg:max-h-none lg:w-60 lg:border-r lg:border-t-0">
          <div className="flex-1 overflow-hidden">
            <LayerPanel />
          </div>
          <MoodPanel />
          <GuardrailPanel />
        </aside>

        {/* Canvas stage */}
        <main className="order-1 flex-1 overflow-hidden bg-[radial-gradient(circle_at_50%_0%,#161b22,#05070d)] lg:order-2">
          <EditorCanvas />
        </main>

        {/* Inspector rail */}
        <aside className="order-3 max-h-72 w-full overflow-hidden border-t border-panel-line bg-panel lg:max-h-none lg:w-72 lg:border-l lg:border-t-0">
          <ControlPanel />
        </aside>
      </div>
    </div>
  );
}
