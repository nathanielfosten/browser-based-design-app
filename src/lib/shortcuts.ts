"use client";

import { useEffect } from "react";
import { useStudioStore } from "@/store/studio-store";
import type { ToolId } from "@/types/document";

export interface ShortcutItem {
  keys: string[];
  label: string;
}

export interface ShortcutGroup {
  title: string;
  items: ShortcutItem[];
}

export const SHORTCUT_GROUPS: ShortcutGroup[] = [
  {
    title: "Tools",
    items: [
      { keys: ["V"], label: "Select & Move" },
      { keys: ["H"], label: "Hand / Pan Canvas" },
      { keys: ["F"], label: "Stack Frame (Flexbox)" },
      { keys: ["G"], label: "CSS Grid Container" },
      { keys: ["T"], label: "Text Layer" },
      { keys: ["R"], label: "Rectangle Shape" },
      { keys: ["O"], label: "Ellipse Shape" },
      { keys: ["L"], label: "Line Vector" },
      { keys: ["P"], label: "Pen / Bézier Tool" },
      { keys: ["I"], label: "Icon Library Picker" },
      { keys: ["C"], label: "Pin Comment" },
    ],
  },
  {
    title: "Auto Layout & Components",
    items: [
      { keys: ["⇧", "A"], label: "Wrap Selection in Stack" },
      { keys: ["⌘", "⌥", "K"], label: "Create Component from Selection" },
      { keys: ["⇧", "⌥", "P"], label: "Toggle Flow ↔ Absolute Pin" },
      { keys: ["⌘", "D"], label: "Duplicate in Flow" },
      { keys: ["⌫"], label: "Delete Selected Layer" },
      { keys: ["⌥"], label: "Hold for Redline Spacing Distances" },
      { keys: ["←↑↓→"], label: "Nudge Pinned Node 1px (⇧ = 8px)" },
    ],
  },
  {
    title: "Navigation & Panels",
    items: [
      { keys: ["⌘", "K"], label: "Command Palette" },
      { keys: ["⌥", "1"], label: "AI Studio Panel" },
      { keys: ["⌥", "2"], label: "Pages & Layers Panel" },
      { keys: ["⌥", "3"], label: "Components Library Panel" },
      { keys: ["⇧", "1"], label: "Zoom to Fit Artboards" },
      { keys: ["⌘", "0"], label: "Zoom to 100%" },
      { keys: ["Esc"], label: "Exit Mode / Close Modal / Select Tool" },
    ],
  },
  {
    title: "History & Export",
    items: [
      { keys: ["⌘", "Z"], label: "Undo" },
      { keys: ["⌘", "⇧", "Z"], label: "Redo" },
      { keys: ["⌘", "E"], label: "Open Code Export Drawer" },
      { keys: ["?"], label: "Keyboard Shortcuts Cheatsheet" },
    ],
  },
];

const SINGLE_KEY_TOOLS: Record<string, ToolId> = {
  v: "select",
  h: "hand",
  f: "stack",
  g: "grid",
  t: "text",
  r: "rect",
  o: "ellipse",
  l: "line",
  p: "pen",
  i: "icon",
  c: "comment",
};

function isEditableElement(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false;
  const tag = target.tagName.toLowerCase();
  if (tag === "input" || tag === "textarea" || tag === "select") return true;
  if (target.isContentEditable) return true;
  return Boolean(target.closest("[contenteditable='true']"));
}

export function useStudioShortcuts() {
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const store = useStudioStore.getState();
      const meta = e.metaKey || e.ctrlKey;
      const shift = e.shiftKey;
      const alt = e.altKey;
      const key = e.key.toLowerCase();
      const code = e.code;
      const inEditable = isEditableElement(e.target);

      // Track Alt/Option press for live redline measurements
      if (e.key === "Alt" && !store.altPressed) {
        store.setAltPressed(true);
      }

      // Escape: smart exit from text/vector edit, close modals, or return to Select
      if (e.key === "Escape") {
        if (inEditable && e.target instanceof HTMLElement) {
          e.target.blur();
        }
        if (store.commandPaletteOpen) {
          e.preventDefault();
          store.setModalOpen("commandPaletteOpen", false);
          return;
        }
        if (store.shortcutSheetOpen) {
          e.preventDefault();
          store.setModalOpen("shortcutSheetOpen", false);
          return;
        }
        if (store.exportDrawerOpen) {
          e.preventDefault();
          store.setModalOpen("exportDrawerOpen", false);
          return;
        }
        if (store.aiSettingsOpen) {
          e.preventDefault();
          store.setModalOpen("aiSettingsOpen", false);
          return;
        }
        if (store.iconPickerOpen) {
          e.preventDefault();
          store.setModalOpen("iconPickerOpen", false);
          return;
        }
        if (store.svgImportOpen) {
          e.preventDefault();
          store.setModalOpen("svgImportOpen", false);
          return;
        }
        if (store.editingTextNodeId) {
          e.preventDefault();
          store.setEditingTextNodeId(null);
          return;
        }
        if (store.editingVectorNodeId) {
          e.preventDefault();
          store.setEditingVectorNodeId(null);
          return;
        }
        if (store.activeTool !== "select") {
          e.preventDefault();
          store.setActiveTool("select");
          return;
        }
        if (store.selectedNodeIds.length > 0) {
          store.setSelectedNodeIds([]);
        }
        return;
      }

      // Cmd+K: Command Palette (works anywhere!)
      if (meta && !alt && key === "k") {
        e.preventDefault();
        store.setModalOpen("commandPaletteOpen", !store.commandPaletteOpen);
        return;
      }

      // Cmd+/: Shortcut Cheatsheet
      if (meta && key === "/") {
        e.preventDefault();
        store.setModalOpen("shortcutSheetOpen", !store.shortcutSheetOpen);
        return;
      }

      // Cmd+E: Code Export Drawer
      if (meta && !shift && !alt && key === "e") {
        e.preventDefault();
        store.setModalOpen("exportDrawerOpen", !store.exportDrawerOpen);
        return;
      }

      // Cmd+0: Zoom to 100%
      if (meta && !shift && !alt && (key === "0" || code === "Digit0")) {
        e.preventDefault();
        store.zoomTo100();
        return;
      }

      // Cmd+Z / Cmd+Shift+Z: Undo / Redo (let native input undo work if typing in an input)
      if (meta && key === "z" && !inEditable) {
        e.preventDefault();
        if (shift) {
          store.redo();
        } else {
          store.undo();
        }
        return;
      }

      if (meta && !shift && key === "y" && !inEditable) {
        e.preventDefault();
        store.redo();
        return;
      }

      // Everything below is ignored while typing inside inputs / textareas / contentEditable
      if (inEditable) return;

      // Alt+1 / Alt+2 / Alt+3 / Alt+4: Right inspector tabs (Design / Layers / Prototype / Tokens)
      if (alt && !meta && !shift && code === "Digit1") {
        e.preventDefault();
        store.setRightTab("design");
        return;
      }
      if (alt && !meta && !shift && code === "Digit2") {
        e.preventDefault();
        store.setRightTab("layers");
        return;
      }
      if (alt && !meta && !shift && code === "Digit3") {
        e.preventDefault();
        store.setRightTab("prototype");
        return;
      }
      if (alt && !meta && !shift && code === "Digit4") {
        e.preventDefault();
        store.setRightTab("tokens");
        return;
      }

      // Cmd+Alt+K: Create Component from Selection
      if (meta && alt && (key === "k" || code === "KeyK")) {
        e.preventDefault();
        const firstId = store.selectedNodeIds[0];
        if (firstId) {
          store.createComponentFromNode(firstId);
        }
        return;
      }

      // Shift+Alt+P: Toggle Auto Layout Flow <-> Absolute Pin
      if (shift && alt && !meta && (key === "p" || code === "KeyP")) {
        e.preventDefault();
        const firstId = store.selectedNodeIds[0];
        if (firstId) {
          store.toggleAbsolutePosition(firstId);
        }
        return;
      }

      // Cmd+D: Duplicate selected
      if (meta && !shift && !alt && key === "d") {
        e.preventDefault();
        store.duplicateSelected();
        return;
      }

      // Shift+A: Wrap selection in Stack
      if (shift && !meta && !alt && key === "a") {
        e.preventDefault();
        store.wrapSelectionInStack("col");
        return;
      }

      // Shift+1: Zoom to Fit
      if (shift && !meta && !alt && (e.key === "!" || code === "Digit1")) {
        e.preventDefault();
        store.zoomToFit();
        return;
      }

      // ? : Shortcut Cheatsheet
      if (e.key === "?" && !meta && !alt) {
        e.preventDefault();
        store.setModalOpen("shortcutSheetOpen", !store.shortcutSheetOpen);
        return;
      }

      // Backspace / Delete: Delete selected
      if ((e.key === "Backspace" || e.key === "Delete") && !meta && !alt) {
        if (store.selectedNodeIds.length > 0) {
          e.preventDefault();
          store.deleteSelected();
        }
        return;
      }

      // Arrow / Shift+Arrow: Nudge absolute-positioned nodes
      if (
        (e.key === "ArrowUp" ||
          e.key === "ArrowDown" ||
          e.key === "ArrowLeft" ||
          e.key === "ArrowRight") &&
        !meta &&
        !alt &&
        store.selectedNodeIds.length > 0
      ) {
        const step = shift ? 8 : 1;
        const dx = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : 0;
        const dy = e.key === "ArrowUp" ? -step : e.key === "ArrowDown" ? step : 0;
        const hasAbsolute = store.selectedNodeIds.some(
          (id) => store.doc.nodes[id]?.positioning.mode === "absolute"
        );
        if (hasAbsolute) {
          e.preventDefault();
          store.nudgeSelected(dx, dy);
        }
        return;
      }

      // Single-key Tools (V, H, F, G, T, R, O, L, P, I, C)
      if (!meta && !shift && !alt && key in SINGLE_KEY_TOOLS) {
        e.preventDefault();
        store.setActiveTool(SINGLE_KEY_TOOLS[key]);
      }
    };

    const handleKeyUp = (e: KeyboardEvent) => {
      if (e.key === "Alt") {
        useStudioStore.getState().setAltPressed(false);
      }
    };

    const handleBlur = () => {
      if (useStudioStore.getState().altPressed) {
        useStudioStore.getState().setAltPressed(false);
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
    };
  }, []);
}
