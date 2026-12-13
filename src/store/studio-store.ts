"use client";

import { create } from "zustand";
import { immer } from "zustand/middleware/immer";
import type {
  AIChatMessage,
  AIExploration,
  AIProviderSettings,
  BezierPoint,
  BreakpointKey,
  ColorToken,
  CommentThread,
  ComponentAnnotation,
  ComponentDefinition,
  DesignDocument,
  DirectNodePatch,
  InteractiveState,
  NodeOverride,
  ProjectSummary,
  RadiusToken,
  SceneNode,
  ShadowToken,
  SpacingToken,
  StudioSpace,
  StyleProps,
  TextStyleSpec,
  ToolId,
  TypographyToken,
  VectorSpec,
} from "@/types/document";
import { createStarterProject } from "@/data/starter-project";
import {
  cloneSubtree,
  getComponentVariantRootId,
  serializeVariantKey,
} from "@/lib/component-resolver";

const MAX_HISTORY = 60;

export interface ViewportState {
  panX: number;
  panY: number;
  zoom: number;
}

export interface StudioState {
  // Core document & persistence
  doc: DesignDocument;
  projects: ProjectSummary[];
  isLoading: boolean;
  isSaving: boolean;
  lastSavedAt: string | null;

  // Undo / Redo snapshot history
  past: DesignDocument[];
  future: DesignDocument[];

  // Navigation & Space
  activeSpace: StudioSpace;
  activePageId: string;
  activeBreakpoint: BreakpointKey;
  activeComponentId: string | null;
  activeTool: ToolId;
  activeInteractiveState: InteractiveState;
  viewport: ViewportState;

  // Selection & Interaction
  selectedNodeIds: string[];
  hoveredNodeId: string | null;
  editingTextNodeId: string | null;
  editingVectorNodeId: string | null;
  activeCommentId: string | null;
  altPressed: boolean;

  // Live Font Hover Preview (zero history churn!)
  previewFontFamily: string | null;
  previewTypographyTokenId: string | null;

  // Panels & Modals
  rightTab: "design" | "dials" | "layers" | "prototype" | "tokens";
  motionReplayKey: number;
  showComments: boolean;
  showGridOverlay: boolean;
  commandPaletteOpen: boolean;
  shortcutSheetOpen: boolean;
  exportDrawerOpen: boolean;
  aiSettingsOpen: boolean;
  iconPickerOpen: boolean;
  svgImportOpen: boolean;

  // AI settings (BYOK)
  aiSettings: AIProviderSettings;
  isAiGenerating: boolean;
  pendingAiPrompt: string | null;

  // Agentation-style direct component annotations
  annotations: ComponentAnnotation[];
  isApplyingAnnotations: boolean;

  // Toast feedback
  toastMessage: string | null;

  // -------------------------------------------------------------------------
  // Actions: Hydration & Persistence
  // -------------------------------------------------------------------------
  hydrateProject: (projectId?: string) => Promise<void>;
  refreshProjectList: () => Promise<void>;
  createNewProject: (mode: "starter" | "blank", name?: string) => Promise<void>;
  switchProject: (id: string) => Promise<void>;
  renameProject: (name: string) => void;
  persistNow: () => Promise<void>;

  // History
  undo: () => void;
  redo: () => void;
  commitHistory: () => void;

  // Navigation / UI
  setActiveSpace: (space: StudioSpace) => void;
  setActivePageId: (pageId: string) => void;
  setActiveBreakpoint: (bp: BreakpointKey) => void;
  setActiveComponentId: (componentId: string | null) => void;
  setActiveTool: (tool: ToolId) => void;
  setActiveInteractiveState: (state: InteractiveState) => void;
  setViewport: (partial: Partial<ViewportState>) => void;
  zoomToFit: () => void;
  zoomTo100: () => void;
  setSelectedNodeIds: (ids: string[], breakpoint?: BreakpointKey) => void;
  toggleSelectNodeId: (id: string, breakpoint?: BreakpointKey) => void;
  setHoveredNodeId: (id: string | null) => void;
  setEditingTextNodeId: (id: string | null) => void;
  setEditingVectorNodeId: (id: string | null) => void;
  setActiveCommentId: (id: string | null) => void;
  setAltPressed: (pressed: boolean) => void;
  setFontPreview: (fontFamily: string | null, typographyTokenId?: string | null) => void;
  setRightTab: (tab: "design" | "dials" | "layers" | "prototype" | "tokens") => void;
  replayMotion: () => void;
  setShowComments: (show: boolean) => void;
  setModalOpen: (
    modal:
      | "commandPaletteOpen"
      | "shortcutSheetOpen"
      | "exportDrawerOpen"
      | "aiSettingsOpen"
      | "iconPickerOpen"
      | "svgImportOpen",
    open: boolean
  ) => void;
  setAiSettings: (settings: Partial<AIProviderSettings>) => void;
  setIsAiGenerating: (busy: boolean) => void;
  setPendingAiPrompt: (prompt: string | null) => void;
  showToast: (msg: string | null) => void;

  // Agentation-style direct component annotations & surgical node patching
  addAnnotation: (
    ann: Omit<ComponentAnnotation, "id" | "createdAt" | "status">
  ) => ComponentAnnotation;
  updateAnnotationInstruction: (id: string, instruction: string) => void;
  removeAnnotation: (id: string) => void;
  clearAnnotations: (componentId?: string, onlyApplied?: boolean) => void;
  setAnnotationStatus: (
    id: string,
    status: ComponentAnnotation["status"],
    summary?: string
  ) => void;
  setIsApplyingAnnotations: (busy: boolean) => void;
  applyDirectNodePatches: (patches: DirectNodePatch[], toastMsg?: string) => void;

  // -------------------------------------------------------------------------
  // Actions: Pages & Scene Graph (Strict Flow-First Auto Layout)
  // -------------------------------------------------------------------------
  addPage: (name: string) => void;
  deletePage: (pageId: string) => void;
  addNode: (
    parentId: string,
    node: Omit<SceneNode, "id" | "parentId" | "children"> & { id?: string; children?: string[] },
    index?: number
  ) => string;
  updateNode: (nodeId: string, patch: Partial<SceneNode>, recordHistory?: boolean) => void;
  updateNodeForBreakpoint: (
    nodeId: string,
    override: NodeOverride,
    breakpoint?: BreakpointKey,
    recordHistory?: boolean
  ) => void;
  resetBreakpointOverride: (nodeId: string, breakpoint: Exclude<BreakpointKey, "desktop">) => void;
  updateNodeStyle: (
    nodeId: string,
    stylePatch: Partial<StyleProps>,
    interactiveState?: InteractiveState,
    breakpoint?: BreakpointKey
  ) => void;
  updateNodeText: (
    nodeId: string,
    textPatch: { content?: string; style?: Partial<TextStyleSpec> },
    breakpoint?: BreakpointKey
  ) => void;
  updateNodeVector: (nodeId: string, vectorPatch: Partial<VectorSpec>) => void;
  updateVectorPoints: (
    nodeId: string,
    points: BezierPoint[],
    pathData: string,
    closed: boolean
  ) => void;
  applyVectorBoolean: (
    nodeIds: string[],
    opLabel: string,
    resultPathData: string,
    viewBox: { width: number; height: number }
  ) => string | null;
  toggleAbsolutePosition: (nodeId: string, breakpoint?: BreakpointKey) => void;
  moveNodeInFlow: (nodeId: string, targetParentId: string, targetIndex: number) => void;
  wrapSelectionInStack: (direction?: "row" | "col") => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
  nudgeSelected: (dx: number, dy: number) => void;

  // -------------------------------------------------------------------------
  // Actions: Reusable Components, Variants, Slots & Overrides
  // -------------------------------------------------------------------------
  createComponentFromNode: (nodeId: string, name?: string) => string | null;
  renameComponent: (componentId: string, name: string) => void;
  addComponentVariant: (componentId: string, axisName: string, optionName: string) => void;
  instantiateComponent: (
    componentId: string,
    parentId?: string,
    variantSelection?: Record<string, string>
  ) => string | null;
  updateInstanceVariant: (nodeId: string, axisName: string, option: string) => void;
  updateInstanceProp: (nodeId: string, propKey: string, value: string | boolean) => void;
  resetInstanceOverrides: (nodeId: string) => void;
  detachInstance: (nodeId: string) => void;
  addNodeToInstanceSlot: (
    instanceId: string,
    slotName: string,
    node: Omit<SceneNode, "id" | "parentId" | "children">
  ) => string | null;

  // -------------------------------------------------------------------------
  // Actions: Flat Design Tokens
  // -------------------------------------------------------------------------
  updateColorToken: (id: string, patch: Partial<ColorToken>) => void;
  addColorToken: (token: Omit<ColorToken, "id">) => void;
  deleteColorToken: (id: string) => void;
  updateTypographyToken: (id: string, patch: Partial<TypographyToken>) => void;
  addTypographyToken: (token: Omit<TypographyToken, "id">) => void;
  updateSpacingToken: (id: string, patch: Partial<SpacingToken>) => void;
  addSpacingToken: (token: Omit<SpacingToken, "id">) => void;
  updateRadiusToken: (id: string, patch: Partial<RadiusToken>) => void;
  updateShadowToken: (id: string, patch: Partial<ShadowToken>) => void;

  // -------------------------------------------------------------------------
  // Actions: AI Chat & 2-3 Side-by-Side Variations
  // -------------------------------------------------------------------------
  addChatMessage: (message: AIChatMessage) => void;
  registerExploration: (
    exploration: AIExploration,
    newNodes: Record<string, SceneNode>,
    newComponents?: Record<string, ComponentDefinition>
  ) => void;
  replaceExplorationOption: (
    explorationId: string,
    optionIndex: number,
    newOption: import("@/types/document").AIExplorationOption,
    newNodes: Record<string, SceneNode>
  ) => void;
  replaceExplorationOptions: (
    explorationId: string,
    newOptions: import("@/types/document").AIExplorationOption[],
    newNodes: Record<string, SceneNode>,
    seed?: number,
    seedCode?: string
  ) => void;
  pickExplorationWinner: (
    explorationId: string,
    optionId: string,
    options?: { insertInstanceOnPage?: boolean; saveAsComponent?: boolean }
  ) => void;
  keepAllExplorationOptions: (explorationId: string) => void;
  revertExploration: (explorationId: string) => void;

  // -------------------------------------------------------------------------
  // Actions: Comments (synced with Share API)
  // -------------------------------------------------------------------------
  addCommentThread: (params: {
    pageId: string;
    breakpoint: BreakpointKey;
    anchorNodeId?: string | null;
    x: number;
    y: number;
    author: string;
    text: string;
  }) => Promise<void>;
  replyToComment: (threadId: string, author: string, text: string) => Promise<void>;
  toggleResolveComment: (threadId: string) => Promise<void>;
  deleteCommentThread: (threadId: string) => void;
  syncCommentsFromServer: () => Promise<void>;
}

let saveTimer: ReturnType<typeof setTimeout> | null = null;
let toastTimer: ReturnType<typeof setTimeout> | null = null;

function cloneDoc(doc: DesignDocument): DesignDocument {
  return JSON.parse(JSON.stringify(doc)) as DesignDocument;
}

function makeId(prefix: string): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 9)}`;
}

function removeSubtreeFromMap(nodes: Record<string, SceneNode>, rootId: string) {
  const node = nodes[rootId];
  if (!node) return;
  for (const childId of node.children) {
    removeSubtreeFromMap(nodes, childId);
  }
  delete nodes[rootId];
}

function isDescendant(
  nodes: Record<string, SceneNode>,
  potentialDescendantId: string,
  ancestorId: string
): boolean {
  let curr = nodes[potentialDescendantId];
  while (curr && curr.parentId) {
    if (curr.parentId === ancestorId) return true;
    curr = nodes[curr.parentId];
  }
  return false;
}

function isNodeInSubtree(
  nodes: Record<string, SceneNode>,
  nodeId: string,
  rootId: string
): boolean {
  return nodeId === rootId || isDescendant(nodes, nodeId, rootId);
}

const initialDoc = createStarterProject();

const DEFAULT_AI_SETTINGS: AIProviderSettings = {
  provider: "local-qwen",
  model: "qwen4-35b-a3b",
  apiKey: "local-mlx",
  baseUrl: "http://127.0.0.1:8089/v1",
};

function loadSavedAiSettings(): AIProviderSettings {
  if (typeof window === "undefined") {
    return { ...DEFAULT_AI_SETTINGS };
  }
  try {
    const raw = window.localStorage.getItem("atelier_ai_settings");
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<AIProviderSettings>;
      return {
        ...DEFAULT_AI_SETTINGS,
        ...parsed,
      };
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_AI_SETTINGS };
}

export const useStudioStore = create<StudioState>()(
  immer((set, get) => {
    const scheduleSave = () => {
      if (typeof window === "undefined") return;
      if (saveTimer) clearTimeout(saveTimer);
      saveTimer = setTimeout(() => {
        void get().persistNow();
      }, 650);
    };

    const pushSnapshot = (state: StudioState) => {
      state.past.push(cloneDoc(state.doc));
      if (state.past.length > MAX_HISTORY) {
        state.past.shift();
      }
      state.future = [];
    };

    return {
      doc: initialDoc,
      projects: [],
      isLoading: false,
      isSaving: false,
      lastSavedAt: null,
      past: [],
      future: [],

      activeSpace: "overview",
      activePageId: initialDoc.pages[0]?.id ?? "page-home",
      activeBreakpoint: "desktop",
      activeComponentId: Object.keys(initialDoc.components)[0] ?? null,
      activeTool: "select",
      activeInteractiveState: "default",
      viewport: { panX: 48, panY: 44, zoom: 0.56 },

      selectedNodeIds: ["home_hero_title"],
      hoveredNodeId: null,
      editingTextNodeId: null,
      editingVectorNodeId: null,
      activeCommentId: null,
      altPressed: false,

      previewFontFamily: null,
      previewTypographyTokenId: null,

      rightTab: "design",
      motionReplayKey: 0,
      showComments: true,
      showGridOverlay: false,
      commandPaletteOpen: false,
      shortcutSheetOpen: false,
      exportDrawerOpen: false,
      aiSettingsOpen: false,
      iconPickerOpen: false,
      svgImportOpen: false,

      aiSettings: loadSavedAiSettings(),
      isAiGenerating: false,
      pendingAiPrompt: null,
      annotations: [],
      isApplyingAnnotations: false,
      toastMessage: null,

      // -----------------------------------------------------------------------
      // Hydration & Persistence
      // -----------------------------------------------------------------------
      hydrateProject: async (projectId = "default") => {
        set((s) => {
          s.isLoading = true;
        });
        try {
          const [projRes, listRes] = await Promise.all([
            fetch(`/api/projects/${encodeURIComponent(projectId)}`),
            fetch("/api/projects"),
          ]);
          if (projRes.ok) {
            const data = (await projRes.json()) as { project: DesignDocument };
            if (data.project) {
              set((s) => {
                s.doc = data.project;
                s.activePageId = data.project.pages[0]?.id ?? "page-home";
                s.activeComponentId = Object.keys(data.project.components)[0] ?? null;
                s.selectedNodeIds = [];
                s.past = [];
                s.future = [];
                s.lastSavedAt = data.project.updatedAt;
              });
            }
          }
          if (listRes.ok) {
            const listData = (await listRes.json()) as { projects: ProjectSummary[] };
            set((s) => {
              s.projects = listData.projects ?? [];
            });
          }
        } catch {
          // Fallback cleanly to starter project already in memory
        } finally {
          set((s) => {
            s.isLoading = false;
            s.aiSettings = loadSavedAiSettings();
          });
        }
      },

      refreshProjectList: async () => {
        try {
          const res = await fetch("/api/projects");
          if (res.ok) {
            const data = (await res.json()) as { projects: ProjectSummary[] };
            set((s) => {
              s.projects = data.projects ?? [];
            });
          }
        } catch {
          // ignore
        }
      },

      createNewProject: async (mode, name) => {
        try {
          const res = await fetch("/api/projects", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ mode, name }),
          });
          if (res.ok) {
            const data = (await res.json()) as { project: DesignDocument };
            set((s) => {
              s.doc = data.project;
              const firstCompId = Object.keys(data.project.components)[0] ?? null;
              s.activeSpace = firstCompId ? "overview" : "build-component";
              s.activePageId = data.project.pages[0]?.id ?? "page-home";
              s.activeComponentId = firstCompId;
              const firstComp = firstCompId ? data.project.components[firstCompId] : null;
              const firstMaster = firstComp
                ? getComponentVariantRootId(firstComp, firstComp.defaultVariant)
                : null;
              s.selectedNodeIds = firstMaster ? [firstMaster] : [];
              s.annotations = [];
              s.past = [];
              s.future = [];
            });
            await get().refreshProjectList();
            get().showToast(`Created "${data.project.name}"`);
          }
        } catch {
          get().showToast("Failed to create project");
        }
      },

      switchProject: async (id) => {
        await get().hydrateProject(id);
        get().showToast("Switched project");
      },

      renameProject: (name) => {
        set((s) => {
          s.doc.name = name;
        });
        scheduleSave();
      },

      persistNow: async () => {
        const current = get().doc;
        set((s) => {
          s.isSaving = true;
        });
        try {
          const res = await fetch(`/api/projects/${encodeURIComponent(current.id)}`, {
            method: "PUT",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ project: current }),
          });
          if (res.ok) {
            const data = (await res.json()) as { project: DesignDocument };
            set((s) => {
              s.lastSavedAt = data.project.updatedAt;
            });
          }
        } catch {
          // ignore offline
        } finally {
          set((s) => {
            s.isSaving = false;
          });
        }
      },

      // -----------------------------------------------------------------------
      // Undo / Redo
      // -----------------------------------------------------------------------
      commitHistory: () => {
        set((s) => {
          pushSnapshot(s);
        });
      },

      undo: () => {
        const { past } = get();
        if (past.length === 0) return;
        set((s) => {
          const previous = s.past.pop();
          if (!previous) return;
          s.future.push(cloneDoc(s.doc));
          s.doc = previous;
          s.editingTextNodeId = null;
          s.editingVectorNodeId = null;
        });
        scheduleSave();
        get().showToast("Undid change");
      },

      redo: () => {
        const { future } = get();
        if (future.length === 0) return;
        set((s) => {
          const next = s.future.pop();
          if (!next) return;
          s.past.push(cloneDoc(s.doc));
          s.doc = next;
        });
        scheduleSave();
        get().showToast("Redid change");
      },

      // -----------------------------------------------------------------------
      // Navigation & UI
      // -----------------------------------------------------------------------
      setActiveSpace: (space) =>
        set((s) => {
          s.activeSpace = space;
          s.activeInteractiveState = "default";
          s.editingTextNodeId = null;
          s.editingVectorNodeId = null;
          if (space === "edit-component") {
            const compId = s.activeComponentId ?? Object.keys(s.doc.components)[0] ?? null;
            s.activeComponentId = compId;
            const comp = compId ? s.doc.components[compId] : null;
            if (comp) {
              const masterRoot = getComponentVariantRootId(comp, comp.defaultVariant);
              if (masterRoot) s.selectedNodeIds = [masterRoot];
            } else {
              s.selectedNodeIds = [];
            }
          } else if (space === "pages") {
            const page =
              s.doc.pages.find((p) => p.id === s.activePageId) ?? s.doc.pages[0];
            if (page) {
              const valid = s.selectedNodeIds.filter((id) =>
                isNodeInSubtree(s.doc.nodes, id, page.rootNodeId)
              );
              s.selectedNodeIds = valid;
            } else {
              s.selectedNodeIds = [];
            }
          }
        }),

      setActivePageId: (pageId) =>
        set((s) => {
          s.activePageId = pageId;
          s.selectedNodeIds = [];
          s.editingTextNodeId = null;
          s.editingVectorNodeId = null;
        }),

      setActiveBreakpoint: (bp) =>
        set((s) => {
          s.activeBreakpoint = bp;
        }),

      setActiveComponentId: (componentId) =>
        set((s) => {
          s.activeComponentId = componentId;
        }),

      setActiveTool: (tool) =>
        set((s) => {
          s.activeTool = tool;
          if (tool !== "select") {
            s.editingTextNodeId = null;
          }
          if (tool === "icon") {
            s.iconPickerOpen = true;
          }
        }),

      setActiveInteractiveState: (state) =>
        set((s) => {
          s.activeInteractiveState = state;
        }),

      setViewport: (partial) =>
        set((s) => {
          s.viewport = {
            ...s.viewport,
            ...partial,
            zoom:
              partial.zoom !== undefined
                ? Math.min(4, Math.max(0.15, partial.zoom))
                : s.viewport.zoom,
          };
        }),

      zoomToFit: () =>
        set((s) => {
          s.viewport = { panX: 48, panY: 44, zoom: 0.56 };
        }),

      zoomTo100: () =>
        set((s) => {
          s.viewport = { panX: 40, panY: 40, zoom: 1 };
        }),

      setSelectedNodeIds: (ids, breakpoint) =>
        set((s) => {
          s.selectedNodeIds = ids;
          if (breakpoint) s.activeBreakpoint = breakpoint;
          if (ids.length !== 1 || ids[0] !== s.editingTextNodeId) {
            s.editingTextNodeId = null;
          }
          if (ids.length !== 1 || ids[0] !== s.editingVectorNodeId) {
            s.editingVectorNodeId = null;
          }
        }),

      toggleSelectNodeId: (id, breakpoint) =>
        set((s) => {
          if (breakpoint) s.activeBreakpoint = breakpoint;
          if (s.selectedNodeIds.includes(id)) {
            s.selectedNodeIds = s.selectedNodeIds.filter((x) => x !== id);
          } else {
            s.selectedNodeIds.push(id);
          }
        }),

      setHoveredNodeId: (id) =>
        set((s) => {
          s.hoveredNodeId = id;
        }),

      setEditingTextNodeId: (id) =>
        set((s) => {
          s.editingTextNodeId = id;
          if (id) {
            s.selectedNodeIds = [id];
            s.editingVectorNodeId = null;
          }
        }),

      setEditingVectorNodeId: (id) =>
        set((s) => {
          s.editingVectorNodeId = id;
          if (id) {
            s.selectedNodeIds = [id];
            s.editingTextNodeId = null;
          }
        }),

      setActiveCommentId: (id) =>
        set((s) => {
          s.activeCommentId = id;
        }),

      setAltPressed: (pressed) =>
        set((s) => {
          s.altPressed = pressed;
        }),

      setFontPreview: (fontFamily, typographyTokenId = null) =>
        set((s) => {
          s.previewFontFamily = fontFamily;
          s.previewTypographyTokenId = typographyTokenId;
        }),

      setRightTab: (tab) =>
        set((s) => {
          s.rightTab = tab;
        }),

      replayMotion: () =>
        set((s) => {
          s.motionReplayKey += 1;
        }),

      setShowComments: (show) =>
        set((s) => {
          s.showComments = show;
        }),

      setModalOpen: (modal, open) =>
        set((s) => {
          s[modal] = open;
        }),

      setAiSettings: (settings) =>
        set((s) => {
          s.aiSettings = { ...s.aiSettings, ...settings };
          if (typeof window !== "undefined") {
            try {
              window.localStorage.setItem(
                "atelier_ai_settings",
                JSON.stringify(s.aiSettings)
              );
            } catch {
              // ignore
            }
          }
        }),

      setIsAiGenerating: (busy) =>
        set((s) => {
          s.isAiGenerating = busy;
        }),

      setPendingAiPrompt: (prompt) =>
        set((s) => {
          s.pendingAiPrompt = prompt;
        }),

      addAnnotation: (ann) => {
        const created: ComponentAnnotation = {
          ...ann,
          id: makeId("ann"),
          status: "queued",
          createdAt: new Date().toISOString(),
        };
        set((s) => {
          s.annotations.push(created);
        });
        return created;
      },

      updateAnnotationInstruction: (id, instruction) =>
        set((s) => {
          const target = s.annotations.find((a) => a.id === id);
          if (target) {
            target.instruction = instruction;
            target.status = "queued";
            target.summary = undefined;
          }
        }),

      removeAnnotation: (id) =>
        set((s) => {
          s.annotations = s.annotations.filter((a) => a.id !== id);
        }),

      clearAnnotations: (componentId, onlyApplied = false) =>
        set((s) => {
          s.annotations = s.annotations.filter((a) => {
            if (componentId && a.componentId !== componentId) return true;
            if (onlyApplied) return a.status !== "applied";
            return false;
          });
        }),

      setAnnotationStatus: (id, status, summary) =>
        set((s) => {
          const target = s.annotations.find((a) => a.id === id);
          if (target) {
            target.status = status;
            if (summary !== undefined) target.summary = summary;
          }
        }),

      setIsApplyingAnnotations: (busy) =>
        set((s) => {
          s.isApplyingAnnotations = busy;
        }),

      applyDirectNodePatches: (patches, toastMsg) => {
        if (!patches || patches.length === 0) return;
        let appliedCount = 0;
        set((s) => {
          pushSnapshot(s);
          for (const patch of patches) {
            const node = s.doc.nodes[patch.nodeId];
            if (!node) continue;
            appliedCount++;
            if (patch.replaceWithInstance) {
              const targetComp = s.doc.components[patch.replaceWithInstance.componentId];
              if (targetComp) {
                // Remove old children cleanly from the node map
                const removeDescendants = (childIds: string[]) => {
                  for (const cid of childIds) {
                    const cnode = s.doc.nodes[cid];
                    if (cnode) {
                      removeDescendants(cnode.children);
                      delete s.doc.nodes[cid];
                    }
                  }
                };
                removeDescendants(node.children);
                node.children = [];
                node.type = "instance";
                node.name = patch.name ?? targetComp.name;
                delete node.stack;
                delete node.grid;
                delete node.text;
                delete node.vector;
                node.styles = {};
                node.sizing = {
                  widthMode: "hug",
                  heightMode: "hug",
                  ...(patch.sizing ?? {}),
                };
                node.instance = {
                  componentId: targetComp.id,
                  variantSelection: {
                    ...targetComp.defaultVariant,
                    ...(patch.replaceWithInstance.variantSelection ?? {}),
                  },
                  propOverrides: {
                    ...(patch.replaceWithInstance.propOverrides ?? {}),
                  },
                  nodeOverrides: {},
                  slotChildren: {},
                };
                continue;
              }
            }
            if (patch.instancePropOverrides && node.instance) {
              node.instance.propOverrides = {
                ...node.instance.propOverrides,
                ...patch.instancePropOverrides,
              };
            }
            if (patch.name !== undefined) node.name = patch.name;
            if (patch.hidden !== undefined) node.hidden = patch.hidden;
            if (patch.styles) {
              node.styles = { ...node.styles, ...patch.styles };
            }
            if (patch.sizing) {
              node.sizing = { ...node.sizing, ...patch.sizing };
            }
            if (patch.positioning) {
              node.positioning = { ...node.positioning, ...patch.positioning };
            }
            if (patch.stack && node.stack) {
              node.stack = { ...node.stack, ...patch.stack };
            }
            if (patch.grid && node.grid) {
              node.grid = { ...node.grid, ...patch.grid };
            }
            if (patch.text && node.text) {
              if (patch.text.content !== undefined) {
                node.text.content = patch.text.content;
              }
              if (patch.text.style) {
                node.text.style = { ...node.text.style, ...patch.text.style };
              }
            }
            if (patch.vector && node.vector) {
              node.vector = { ...node.vector, ...patch.vector };
            }
            if (patch.stateStyles) {
              node.stateStyles = {
                ...(node.stateStyles ?? {}),
                ...(patch.stateStyles.hover
                  ? { hover: { ...(node.stateStyles?.hover ?? {}), ...patch.stateStyles.hover } }
                  : {}),
                ...(patch.stateStyles.active
                  ? { active: { ...(node.stateStyles?.active ?? {}), ...patch.stateStyles.active } }
                  : {}),
                ...(patch.stateStyles.focus
                  ? { focus: { ...(node.stateStyles?.focus ?? {}), ...patch.stateStyles.focus } }
                  : {}),
              };
            }
            if (patch.fx !== undefined) {
              node.fx = patch.fx;
            }
            if (patch.shader !== undefined) {
              node.shader = patch.shader;
            }
            if (patch.motion !== undefined) {
              node.motion = patch.motion;
            }
            if (patch.widget !== undefined) {
              node.widget = patch.widget;
            }
            if (patch.dials !== undefined) {
              node.dials = patch.dials;
            }
            if (patch.appendChildren && patch.appendChildren.rootIds.length > 0) {
              const { rootIds, nodes: newNodesMap, insertIndex } = patch.appendChildren;
              for (const [nid, newNode] of Object.entries(newNodesMap)) {
                s.doc.nodes[nid] = { ...newNode };
              }
              const validRoots: string[] = [];
              for (const rid of rootIds) {
                if (s.doc.nodes[rid]) {
                  s.doc.nodes[rid].parentId = node.id;
                  validRoots.push(rid);
                }
              }
              if (validRoots.length > 0) {
                if (
                  typeof insertIndex === "number" &&
                  insertIndex >= 0 &&
                  insertIndex <= node.children.length
                ) {
                  node.children.splice(insertIndex, 0, ...validRoots);
                } else {
                  node.children.push(...validRoots);
                }
              }
            }
          }
        });
        if (appliedCount > 0) {
          scheduleSave();
          get().showToast(
            toastMsg ?? `Applied direct edit to ${appliedCount} layer${appliedCount === 1 ? "" : "s"}`
          );
        }
      },

      showToast: (msg) => {
        set((s) => {
          s.toastMessage = msg;
        });
        if (toastTimer) clearTimeout(toastTimer);
        if (msg) {
          toastTimer = setTimeout(() => {
            set((s) => {
              s.toastMessage = null;
            });
          }, 2600);
        }
      },

      // -----------------------------------------------------------------------
      // Pages & Scene Graph (Strict Auto Layout)
      // -----------------------------------------------------------------------
      addPage: (name) => {
        set((s) => {
          pushSnapshot(s);
          const pageId = makeId("page");
          const rootId = makeId("root");
          const headingId = makeId("txt");
          const slug = `/${name
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-|-$/g, "") || pageId}`;

          s.doc.nodes[rootId] = {
            id: rootId,
            name: `${name} Artboard`,
            type: "stack",
            parentId: null,
            children: [headingId],
            sizing: { widthMode: "fill", heightMode: "hug", minHeight: 860 },
            positioning: { mode: "flow" },
            stack: {
              direction: "col",
              gap: "var(--space-8)",
              paddingTop: "var(--space-16)",
              paddingRight: "var(--space-12)",
              paddingBottom: "var(--space-16)",
              paddingLeft: "var(--space-12)",
              align: "start",
              justify: "start",
              wrap: false,
            },
            styles: {
              background: "var(--color-canvas)",
              color: "var(--color-text)",
            },
          };

          s.doc.nodes[headingId] = {
            id: headingId,
            name: "Page Heading",
            type: "text",
            parentId: rootId,
            children: [],
            sizing: { widthMode: "fill", heightMode: "hug" },
            positioning: { mode: "flow" },
            styles: { color: "var(--color-text)" },
            text: {
              content: name,
              style: { typographyTokenId: "t-display", fontSize: 56 },
            },
          };

          s.doc.pages.push({
            id: pageId,
            name,
            slug,
            rootNodeId: rootId,
            breakpointOverrides: { tablet: {}, mobile: {} },
          });
          s.activePageId = pageId;
          s.activeSpace = "pages";
          s.selectedNodeIds = [headingId];
        });
        scheduleSave();
      },

      deletePage: (pageId) => {
        set((s) => {
          if (s.doc.pages.length <= 1) return;
          pushSnapshot(s);
          const page = s.doc.pages.find((p) => p.id === pageId);
          if (page) {
            removeSubtreeFromMap(s.doc.nodes, page.rootNodeId);
          }
          s.doc.pages = s.doc.pages.filter((p) => p.id !== pageId);
          if (s.activePageId === pageId) {
            s.activePageId = s.doc.pages[0]?.id ?? "";
          }
          s.selectedNodeIds = [];
        });
        scheduleSave();
      },

      addNode: (parentId, nodeInput, index) => {
        const id = nodeInput.id ?? makeId("n");
        set((s) => {
          pushSnapshot(s);
          const parent = s.doc.nodes[parentId];
          // Enforce Auto Layout insertion: if parent isn't a stack/grid, attach to parent's parent or active page root
          let resolvedParentId = parentId;
          if (!parent || (parent.type !== "stack" && parent.type !== "grid")) {
            if (parent?.parentId) {
              resolvedParentId = parent.parentId;
            } else {
              const page = s.doc.pages.find((p) => p.id === s.activePageId);
              resolvedParentId = page?.rootNodeId ?? parentId;
            }
          }

          const newNode: SceneNode = {
            ...nodeInput,
            id,
            parentId: resolvedParentId,
            children: nodeInput.children ?? [],
            positioning: nodeInput.positioning ?? { mode: "flow" },
          };
          s.doc.nodes[id] = newNode;

          const container = s.doc.nodes[resolvedParentId];
          if (container) {
            if (index !== undefined && index >= 0 && index <= container.children.length) {
              container.children.splice(index, 0, id);
            } else {
              container.children.push(id);
            }
          }
          s.selectedNodeIds = [id];
        });
        scheduleSave();
        return id;
      },

      updateNode: (nodeId, patch, recordHistory = true) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node) return;
          if (recordHistory) pushSnapshot(s);
          Object.assign(node, patch);
        });
        scheduleSave();
      },

      updateNodeForBreakpoint: (nodeId, override, breakpoint, recordHistory = true) => {
        set((s) => {
          const bp = breakpoint ?? s.activeBreakpoint;
          const node = s.doc.nodes[nodeId];
          if (!node) return;
          if (recordHistory) pushSnapshot(s);

          // Desktop or Components Space edits mutate the base node directly
          if (bp === "desktop" || s.activeSpace !== "pages") {
            if (override.hidden !== undefined) node.hidden = override.hidden;
            if (override.sizing) node.sizing = { ...node.sizing, ...override.sizing };
            if (override.positioning)
              node.positioning = { ...node.positioning, ...override.positioning };
            if (override.styles) node.styles = { ...node.styles, ...override.styles };
            if (override.stack && node.stack) node.stack = { ...node.stack, ...override.stack };
            if (override.grid && node.grid) node.grid = { ...node.grid, ...override.grid };
            if (override.text && node.text) {
              if (override.text.content !== undefined) node.text.content = override.text.content;
              if (override.text.style) {
                node.text.style = { ...node.text.style, ...override.text.style };
              }
            }
            if (override.vector && node.vector) {
              node.vector = { ...node.vector, ...override.vector };
            }
            return;
          }

          // Tablet or Mobile records a sparse cascading override on the active page
          const page = s.doc.pages.find((p) => p.id === s.activePageId);
          if (!page) return;
          const map = page.breakpointOverrides[bp];
          const prev = map[nodeId] ?? {};
          map[nodeId] = {
            ...prev,
            ...override,
            sizing: override.sizing ? { ...prev.sizing, ...override.sizing } : prev.sizing,
            positioning: override.positioning
              ? { ...prev.positioning, ...override.positioning }
              : prev.positioning,
            styles: override.styles ? { ...prev.styles, ...override.styles } : prev.styles,
            stack: override.stack ? { ...prev.stack, ...override.stack } : prev.stack,
            grid: override.grid ? { ...prev.grid, ...override.grid } : prev.grid,
            text: override.text
              ? {
                  content: override.text.content ?? prev.text?.content,
                  style: override.text.style
                    ? { ...prev.text?.style, ...override.text.style }
                    : prev.text?.style,
                }
              : prev.text,
            vector: override.vector ? { ...prev.vector, ...override.vector } : prev.vector,
          };
        });
        scheduleSave();
      },

      resetBreakpointOverride: (nodeId, breakpoint) => {
        set((s) => {
          const page = s.doc.pages.find((p) => p.id === s.activePageId);
          if (!page) return;
          pushSnapshot(s);
          delete page.breakpointOverrides[breakpoint][nodeId];
        });
        scheduleSave();
      },

      updateNodeStyle: (nodeId, stylePatch, interactiveState, breakpoint) => {
        const stateMode = interactiveState ?? get().activeInteractiveState;
        if (stateMode !== "default") {
          set((s) => {
            const node = s.doc.nodes[nodeId];
            if (!node) return;
            pushSnapshot(s);
            if (!node.stateStyles) node.stateStyles = {};
            node.stateStyles[stateMode] = {
              ...(node.stateStyles[stateMode] ?? {}),
              ...stylePatch,
            };
          });
          scheduleSave();
          return;
        }
        get().updateNodeForBreakpoint(nodeId, { styles: stylePatch }, breakpoint, true);
      },

      updateNodeText: (nodeId, textPatch, breakpoint) => {
        get().updateNodeForBreakpoint(nodeId, { text: textPatch }, breakpoint, true);
      },

      updateNodeVector: (nodeId, vectorPatch) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.vector) return;
          pushSnapshot(s);
          node.vector = { ...node.vector, ...vectorPatch };
        });
        scheduleSave();
      },

      updateVectorPoints: (nodeId, points, pathData, closed) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.vector) return;
          pushSnapshot(s);
          node.vector.shapeKind = "path";
          node.vector.points = points;
          node.vector.pathData = pathData;
          node.vector.closed = closed;
        });
        scheduleSave();
      },

      applyVectorBoolean: (nodeIds, opLabel, resultPathData, viewBox) => {
        if (nodeIds.length < 2) return null;
        let createdId: string | null = null;
        set((s) => {
          const first = s.doc.nodes[nodeIds[0]];
          if (!first || !first.parentId) return;
          const parent = s.doc.nodes[first.parentId];
          if (!parent) return;

          pushSnapshot(s);
          const id = makeId("vec");
          createdId = id;

          const newNode: SceneNode = {
            id,
            name: `${opLabel} Vector`,
            type: "vector",
            parentId: parent.id,
            children: [],
            sizing: {
              widthMode: "fixed",
              heightMode: "fixed",
              width: Math.max(24, Math.round(viewBox.width)),
              height: Math.max(24, Math.round(viewBox.height)),
            },
            positioning: { ...first.positioning },
            styles: { ...first.styles },
            vector: {
              shapeKind: "path",
              viewBox,
              pathData: resultPathData,
              closed: true,
              fill: first.vector?.fill ?? "var(--color-accent)",
              stroke: first.vector?.stroke ?? "none",
              strokeWidth: first.vector?.strokeWidth ?? 0,
              strokeLinecap: first.vector?.strokeLinecap ?? "round",
              strokeLinejoin: first.vector?.strokeLinejoin ?? "round",
            },
          };

          const insertIdx = Math.max(0, parent.children.indexOf(first.id));
          s.doc.nodes[id] = newNode;

          for (const oldId of nodeIds) {
            const oldNode = s.doc.nodes[oldId];
            if (oldNode?.parentId && s.doc.nodes[oldNode.parentId]) {
              s.doc.nodes[oldNode.parentId].children = s.doc.nodes[
                oldNode.parentId
              ].children.filter((c) => c !== oldId);
            }
            delete s.doc.nodes[oldId];
          }

          parent.children.splice(Math.min(insertIdx, parent.children.length), 0, id);
          s.selectedNodeIds = [id];
        });
        scheduleSave();
        if (createdId) get().showToast(`Applied Boolean ${opLabel}`);
        return createdId;
      },

      toggleAbsolutePosition: (nodeId, breakpoint) => {
        const node = get().doc.nodes[nodeId];
        if (!node || !node.parentId) return;
        const isCurrentlyAbsolute = node.positioning.mode !== "flow";
        get().updateNodeForBreakpoint(
          nodeId,
          {
            positioning: isCurrentlyAbsolute
              ? { mode: "flow", top: null, right: null, bottom: null, left: null }
              : { mode: "absolute", top: 24, right: 24, bottom: null, left: null, zIndex: 15 },
          },
          breakpoint,
          true
        );
        get().showToast(
          isCurrentlyAbsolute
            ? "Returned to Auto Layout Flow"
            : "Detached from Flow (Absolute Pinned)"
        );
      },

      moveNodeInFlow: (nodeId, targetParentId, targetIndex) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          const targetParent = s.doc.nodes[targetParentId];
          if (!node || !targetParent) return;
          if (targetParent.type !== "stack" && targetParent.type !== "grid") return;
          if (nodeId === targetParentId) return;
          if (isDescendant(s.doc.nodes, targetParentId, nodeId)) return;

          pushSnapshot(s);

          const oldParent = node.parentId ? s.doc.nodes[node.parentId] : null;
          let adjustedIndex = targetIndex;

          if (oldParent) {
            const oldIndex = oldParent.children.indexOf(nodeId);
            if (oldIndex !== -1) {
              oldParent.children.splice(oldIndex, 1);
              if (oldParent.id === targetParentId && oldIndex < adjustedIndex) {
                adjustedIndex = Math.max(0, adjustedIndex - 1);
              }
            }
          }

          node.parentId = targetParentId;
          const clamped = Math.max(0, Math.min(adjustedIndex, targetParent.children.length));
          targetParent.children.splice(clamped, 0, nodeId);
        });
        scheduleSave();
      },

      wrapSelectionInStack: (direction = "col") => {
        const ids = get().selectedNodeIds;
        if (ids.length === 0) return;
        set((s) => {
          const first = s.doc.nodes[ids[0]];
          if (!first || !first.parentId) return;
          const parent = s.doc.nodes[first.parentId];
          if (!parent) return;

          const validIds = ids.filter((id) => s.doc.nodes[id]?.parentId === parent.id);
          if (validIds.length === 0) return;

          pushSnapshot(s);
          const stackId = makeId("stk");
          const firstIndex = Math.min(
            ...validIds.map((id) => parent.children.indexOf(id)).filter((i) => i >= 0)
          );

          s.doc.nodes[stackId] = {
            id: stackId,
            name: direction === "row" ? "Row Stack" : "Column Stack",
            type: "stack",
            parentId: parent.id,
            children: [...validIds],
            sizing: { widthMode: "hug", heightMode: "hug" },
            positioning: { mode: "flow" },
            stack: {
              direction,
              gap: "var(--space-4)",
              paddingTop: "0px",
              paddingRight: "0px",
              paddingBottom: "0px",
              paddingLeft: "0px",
              align: "start",
              justify: "start",
              wrap: false,
            },
            styles: {},
          };

          parent.children = parent.children.filter((c) => !validIds.includes(c));
          parent.children.splice(firstIndex, 0, stackId);

          for (const id of validIds) {
            if (s.doc.nodes[id]) s.doc.nodes[id].parentId = stackId;
          }
          s.selectedNodeIds = [stackId];
        });
        scheduleSave();
        get().showToast(`Wrapped in Auto Layout ${direction === "row" ? "Row" : "Column"}`);
      },

      duplicateSelected: () => {
        const ids = get().selectedNodeIds;
        if (ids.length === 0) return;
        set((s) => {
          pushSnapshot(s);
          const newSelection: string[] = [];
          for (const id of ids) {
            const orig = s.doc.nodes[id];
            if (!orig || !orig.parentId) continue;
            const parent = s.doc.nodes[orig.parentId];
            if (!parent) continue;
            const { rootId, clonedNodes } = cloneSubtree(s.doc.nodes, id, parent.id, "dup");
            Object.assign(s.doc.nodes, clonedNodes);
            const idx = parent.children.indexOf(id);
            parent.children.splice(idx + 1, 0, rootId);
            if (s.doc.nodes[rootId]) {
              s.doc.nodes[rootId].name = `${orig.name} Copy`;
            }
            newSelection.push(rootId);
          }
          if (newSelection.length > 0) s.selectedNodeIds = newSelection;
        });
        scheduleSave();
        get().showToast("Duplicated in Auto Layout flow");
      },

      deleteSelected: () => {
        const ids = get().selectedNodeIds;
        if (ids.length === 0) return;
        set((s) => {
          const deletable = ids.filter((id) => {
            const node = s.doc.nodes[id];
            return node && node.parentId !== null;
          });
          if (deletable.length === 0) return;
          pushSnapshot(s);
          for (const id of deletable) {
            const node = s.doc.nodes[id];
            if (!node) continue;
            if (node.parentId && s.doc.nodes[node.parentId]) {
              s.doc.nodes[node.parentId].children = s.doc.nodes[
                node.parentId
              ].children.filter((c) => c !== id);
            }
            removeSubtreeFromMap(s.doc.nodes, id);
          }
          s.selectedNodeIds = [];
        });
        scheduleSave();
      },

      nudgeSelected: (dx, dy) => {
        const ids = get().selectedNodeIds;
        if (ids.length === 0) return;
        set((s) => {
          let moved = false;
          for (const id of ids) {
            const node = s.doc.nodes[id];
            if (!node) continue;
            if (node.positioning.mode === "absolute") {
              if (!moved) pushSnapshot(s);
              moved = true;
              if (node.positioning.left != null) {
                node.positioning.left += dx;
              } else if (node.positioning.right != null) {
                node.positioning.right -= dx;
              } else {
                node.positioning.left = dx;
              }
              if (node.positioning.top != null) {
                node.positioning.top += dy;
              } else if (node.positioning.bottom != null) {
                node.positioning.bottom -= dy;
              } else {
                node.positioning.top = dy;
              }
            }
          }
        });
        scheduleSave();
      },

      // -----------------------------------------------------------------------
      // Reusable Components
      // -----------------------------------------------------------------------
      createComponentFromNode: (nodeId, customName) => {
        const orig = get().doc.nodes[nodeId];
        if (!orig) return null;
        let createdComponentId: string | null = null;
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node) return;
          pushSnapshot(s);

          const compId = makeId("cmp");
          createdComponentId = compId;
          const compName = customName?.trim() || node.name || "Component";

          const { rootId: masterRootId, clonedNodes } = cloneSubtree(
            s.doc.nodes,
            nodeId,
            null,
            "m"
          );
          Object.assign(s.doc.nodes, clonedNodes);

          // Automatically expose first text child as an editable prop
          const props: ComponentDefinition["props"] = [];
          const clonedList = Object.values(clonedNodes);
          let textIdx = 0;
          for (const cn of clonedList) {
            if (cn.type === "text" && cn.text && textIdx < 3) {
              const key = textIdx === 0 ? "title" : `text${textIdx + 1}`;
              cn.boundPropKey = key;
              props.push({
                id: makeId("prop"),
                key,
                label: cn.name || `Text ${textIdx + 1}`,
                type: "text",
                defaultValue: cn.text.content,
              });
              textIdx++;
            }
          }

          s.doc.components[compId] = {
            id: compId,
            name: compName,
            category: "Custom",
            description: `Reusable component promoted from ${node.name}.`,
            variantAxes: [{ id: makeId("ax"), name: "Variant", options: ["Default"] }],
            variants: { "Variant=Default": masterRootId },
            defaultVariant: { Variant: "Default" },
            props,
          };

          // Replace original node in its parent with a live Instance!
          if (node.parentId && s.doc.nodes[node.parentId]) {
            const parent = s.doc.nodes[node.parentId];
            const idx = parent.children.indexOf(nodeId);
            const instId = makeId("inst");
            s.doc.nodes[instId] = {
              id: instId,
              name: compName,
              type: "instance",
              parentId: parent.id,
              children: [],
              sizing: { ...node.sizing },
              positioning: { ...node.positioning },
              styles: {},
              instance: {
                componentId: compId,
                variantSelection: { Variant: "Default" },
                propOverrides: {},
                nodeOverrides: {},
                slotChildren: {},
              },
            };
            removeSubtreeFromMap(s.doc.nodes, nodeId);
            if (idx >= 0) {
              parent.children.splice(idx, 1, instId);
            } else {
              parent.children.push(instId);
            }
            s.selectedNodeIds = [instId];
          }
          s.activeComponentId = compId;
        });
        scheduleSave();
        if (createdComponentId) get().showToast("Created Reusable Component (⌘⌥K)");
        return createdComponentId;
      },

      renameComponent: (componentId, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        const current = get().doc.components[componentId];
        if (!current || current.name === trimmed) return;
        const oldName = current.name;

        set((s) => {
          const comp = s.doc.components[componentId];
          if (!comp) return;
          pushSnapshot(s);
          comp.name = trimmed;
          // Keep variant root node names & default-named instances in sync
          for (const rootId of Object.values(comp.variants)) {
            const rootNode = s.doc.nodes[rootId];
            if (!rootNode) continue;
            if (rootNode.name === oldName) {
              rootNode.name = trimmed;
            } else if (rootNode.name.startsWith(`${oldName} / `)) {
              rootNode.name = `${trimmed}${rootNode.name.slice(oldName.length)}`;
            }
          }
          for (const node of Object.values(s.doc.nodes)) {
            if (node.type === "instance" && node.instance?.componentId === componentId && node.name === oldName) {
              node.name = trimmed;
            }
          }
          s.doc.updatedAt = new Date().toISOString();
        });
        scheduleSave();
        get().showToast(`Renamed component to "${trimmed}"`);
      },

      addComponentVariant: (componentId, axisName, optionName) => {
        set((s) => {
          const comp = s.doc.components[componentId];
          if (!comp) return;
          const axis = comp.variantAxes.find((a) => a.name === axisName);
          if (!axis || axis.options.includes(optionName)) return;

          pushSnapshot(s);
          const baseRootId = getComponentVariantRootId(comp, comp.defaultVariant);
          if (!baseRootId) return;

          axis.options.push(optionName);
          const selection = { ...comp.defaultVariant, [axisName]: optionName };
          const key = serializeVariantKey(selection, comp);

          const { rootId, clonedNodes } = cloneSubtree(s.doc.nodes, baseRootId, null, "var");
          Object.assign(s.doc.nodes, clonedNodes);
          if (s.doc.nodes[rootId]) {
            s.doc.nodes[rootId].name = `${comp.name} / ${optionName}`;
          }
          comp.variants[key] = rootId;
        });
        scheduleSave();
        get().showToast(`Added variant "${optionName}"`);
      },

      instantiateComponent: (componentId, parentId, variantSelection) => {
        const state = get();
        const comp = state.doc.components[componentId];
        if (!comp) return null;
        const page =
          state.doc.pages.find((p) => p.id === state.activePageId) ?? state.doc.pages[0];
        let resolvedParent = parentId;
        let targetLabel = page?.name ?? "Page";

        // When editing a master component, insert into the selected container inside THAT component!
        if (
          !resolvedParent &&
          state.activeSpace === "edit-component" &&
          state.activeComponentId &&
          state.doc.components[state.activeComponentId]
        ) {
          if (state.activeComponentId === componentId) {
            get().showToast(`Cannot nest "${comp.name}" inside itself`);
            return null;
          }
          const activeComp = state.doc.components[state.activeComponentId];
          const activeCompRoot = getComponentVariantRootId(
            activeComp,
            activeComp.defaultVariant
          );
          if (activeCompRoot) {
            const selected = state.selectedNodeIds[0];
            const selNode =
              selected && isNodeInSubtree(state.doc.nodes, selected, activeCompRoot)
                ? state.doc.nodes[selected]
                : null;
            if (selNode && (selNode.type === "stack" || selNode.type === "grid")) {
              resolvedParent = selNode.id;
              targetLabel = selNode.name;
            } else if (
              selNode?.parentId &&
              isNodeInSubtree(state.doc.nodes, selNode.parentId, activeCompRoot)
            ) {
              resolvedParent = selNode.parentId;
              targetLabel = state.doc.nodes[selNode.parentId]?.name ?? activeComp.name;
            } else {
              resolvedParent = activeCompRoot;
              targetLabel = activeComp.name;
            }
          }
        }

        if (!resolvedParent && page) {
          const selected = state.selectedNodeIds[0];
          const selNode =
            selected && isNodeInSubtree(state.doc.nodes, selected, page.rootNodeId)
              ? state.doc.nodes[selected]
              : null;
          if (selNode && (selNode.type === "stack" || selNode.type === "grid")) {
            resolvedParent = selNode.id;
          } else if (selNode?.parentId && isNodeInSubtree(state.doc.nodes, selNode.parentId, page.rootNodeId)) {
            resolvedParent = selNode.parentId;
          } else {
            resolvedParent = page.rootNodeId;
          }
        }
        if (!resolvedParent) return null;

        const masterRootId = getComponentVariantRootId(comp, variantSelection ?? comp.defaultVariant);
        const masterRoot = masterRootId ? state.doc.nodes[masterRootId] : null;
        const defaultWidthMode = masterRoot?.sizing.widthMode === "fill" ? "fill" : "hug";

        const id = get().addNode(resolvedParent, {
          name: comp.name,
          type: "instance",
          sizing: { widthMode: defaultWidthMode, heightMode: "hug" },
          positioning: { mode: "flow" },
          styles: {},
          instance: {
            componentId: comp.id,
            variantSelection: { ...comp.defaultVariant, ...(variantSelection ?? {}) },
            propOverrides: {},
            nodeOverrides: {},
            slotChildren: {},
          },
        });
        get().showToast(`Added ${comp.name} to ${targetLabel}`);
        return id;
      },

      updateInstanceVariant: (nodeId, axisName, option) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.instance) return;
          pushSnapshot(s);
          node.instance.variantSelection[axisName] = option;
        });
        scheduleSave();
      },

      updateInstanceProp: (nodeId, propKey, value) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.instance) return;
          pushSnapshot(s);
          node.instance.propOverrides[propKey] = value;
        });
        scheduleSave();
      },

      resetInstanceOverrides: (nodeId) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.instance) return;
          pushSnapshot(s);
          node.instance.propOverrides = {};
          node.instance.nodeOverrides = {};
        });
        scheduleSave();
        get().showToast("Reset instance overrides");
      },

      detachInstance: (nodeId) => {
        set((s) => {
          const node = s.doc.nodes[nodeId];
          if (!node?.instance || !node.parentId) return;
          const comp = s.doc.components[node.instance.componentId];
          if (!comp) return;
          const masterRootId = getComponentVariantRootId(comp, node.instance.variantSelection);
          if (!masterRootId) return;

          pushSnapshot(s);
          const { rootId, clonedNodes } = cloneSubtree(
            s.doc.nodes,
            masterRootId,
            node.parentId,
            "det"
          );
          // Apply prop overrides into the detached subtree
          for (const cn of Object.values(clonedNodes)) {
            if (cn.boundPropKey && cn.boundPropKey in node.instance.propOverrides) {
              const val = node.instance.propOverrides[cn.boundPropKey];
              if (typeof val === "string" && cn.text) cn.text.content = val;
              if (typeof val === "boolean") cn.hidden = !val;
            }
          }
          Object.assign(s.doc.nodes, clonedNodes);
          const parent = s.doc.nodes[node.parentId];
          if (parent) {
            const idx = parent.children.indexOf(nodeId);
            if (idx >= 0) parent.children.splice(idx, 1, rootId);
          }
          delete s.doc.nodes[nodeId];
          s.selectedNodeIds = [rootId];
        });
        scheduleSave();
        get().showToast("Detached component instance");
      },

      addNodeToInstanceSlot: (instanceId, slotName, nodeInput) => {
        let createdId: string | null = null;
        set((s) => {
          const inst = s.doc.nodes[instanceId];
          if (!inst?.instance) return;
          pushSnapshot(s);
          const id = makeId("sltn");
          createdId = id;
          s.doc.nodes[id] = {
            ...nodeInput,
            id,
            parentId: instanceId,
            children: [],
            positioning: nodeInput.positioning ?? { mode: "flow" },
          };
          if (!inst.instance.slotChildren[slotName]) {
            inst.instance.slotChildren[slotName] = [];
          }
          inst.instance.slotChildren[slotName].push(id);
          s.selectedNodeIds = [id];
        });
        scheduleSave();
        return createdId;
      },

      // -----------------------------------------------------------------------
      // Design Tokens
      // -----------------------------------------------------------------------
      updateColorToken: (id, patch) => {
        set((s) => {
          const tok = s.doc.tokens.colors.find((c) => c.id === id);
          if (!tok) return;
          pushSnapshot(s);
          Object.assign(tok, patch);
        });
        scheduleSave();
      },

      addColorToken: (token) => {
        set((s) => {
          pushSnapshot(s);
          s.doc.tokens.colors.push({ ...token, id: makeId("col") });
        });
        scheduleSave();
      },

      deleteColorToken: (id) => {
        set((s) => {
          pushSnapshot(s);
          s.doc.tokens.colors = s.doc.tokens.colors.filter((c) => c.id !== id);
        });
        scheduleSave();
      },

      updateTypographyToken: (id, patch) => {
        set((s) => {
          const tok = s.doc.tokens.typography.find((t) => t.id === id);
          if (!tok) return;
          pushSnapshot(s);
          Object.assign(tok, patch);
        });
        scheduleSave();
      },

      addTypographyToken: (token) => {
        set((s) => {
          pushSnapshot(s);
          s.doc.tokens.typography.push({ ...token, id: makeId("typ") });
        });
        scheduleSave();
      },

      updateSpacingToken: (id, patch) => {
        set((s) => {
          const tok = s.doc.tokens.spacing.find((t) => t.id === id);
          if (!tok) return;
          pushSnapshot(s);
          Object.assign(tok, patch);
        });
        scheduleSave();
      },

      addSpacingToken: (token) => {
        set((s) => {
          pushSnapshot(s);
          s.doc.tokens.spacing.push({ ...token, id: makeId("spc") });
        });
        scheduleSave();
      },

      updateRadiusToken: (id, patch) => {
        set((s) => {
          const tok = s.doc.tokens.radii.find((t) => t.id === id);
          if (!tok) return;
          pushSnapshot(s);
          Object.assign(tok, patch);
        });
        scheduleSave();
      },

      updateShadowToken: (id, patch) => {
        set((s) => {
          const tok = s.doc.tokens.shadows.find((t) => t.id === id);
          if (!tok) return;
          pushSnapshot(s);
          Object.assign(tok, patch);
        });
        scheduleSave();
      },

      // -----------------------------------------------------------------------
      // AI Chat & 2-3 Side-by-Side Variations
      // -----------------------------------------------------------------------
      addChatMessage: (message) => {
        set((s) => {
          s.doc.chatHistory.push(message);
        });
        scheduleSave();
      },

      registerExploration: (exploration, newNodes, newComponents) => {
        set((s) => {
          pushSnapshot(s);
          Object.assign(s.doc.nodes, newNodes);
          if (newComponents) {
            Object.assign(s.doc.components, newComponents);
          }
          s.doc.explorations.push(exploration);
          if (exploration.options[0]) {
            s.selectedNodeIds = [exploration.options[0].rootNodeId];
          }
        });
        scheduleSave();
      },

      replaceExplorationOption: (explorationId, optionIndex, newOption, newNodes) => {
        set((s) => {
          const exp = s.doc.explorations.find((e) => e.id === explorationId);
          if (!exp || optionIndex < 0 || optionIndex >= exp.options.length) return;
          pushSnapshot(s);
          const prevOpt = exp.options[optionIndex];
          if (prevOpt?.rootNodeId) {
            const purge = (id: string) => {
              const n = s.doc.nodes[id];
              if (!n) return;
              for (const cid of n.children) purge(cid);
              delete s.doc.nodes[id];
            };
            purge(prevOpt.rootNodeId);
          }
          Object.assign(s.doc.nodes, newNodes);
          exp.options[optionIndex] = newOption;
        });
        scheduleSave();
      },

      replaceExplorationOptions: (explorationId, newOptions, newNodes, seed, seedCode) => {
        set((s) => {
          const exp = s.doc.explorations.find((e) => e.id === explorationId);
          if (!exp || newOptions.length === 0) return;
          pushSnapshot(s);
          const purge = (id: string) => {
            const n = s.doc.nodes[id];
            if (!n) return;
            for (const cid of n.children) purge(cid);
            delete s.doc.nodes[id];
          };
          for (const prevOpt of exp.options) {
            if (prevOpt?.rootNodeId) purge(prevOpt.rootNodeId);
          }
          Object.assign(s.doc.nodes, newNodes);
          exp.options = newOptions;
          if (seed !== undefined) exp.seed = seed;
          if (seedCode !== undefined) exp.seedCode = seedCode;
        });
        scheduleSave();
      },

      pickExplorationWinner: (explorationId, optionId, options) => {
        let toastMsg = "Approved component";
        set((s) => {
          const exp = s.doc.explorations.find((e) => e.id === explorationId);
          if (!exp) return;
          const winner = exp.options.find((o) => o.id === optionId);
          if (!winner) return;

          pushSnapshot(s);

          // Remove losing option nodes
          for (const opt of exp.options) {
            if (opt.id !== optionId) {
              removeSubtreeFromMap(s.doc.nodes, opt.rootNodeId);
              if (opt.componentId) {
                delete s.doc.components[opt.componentId];
              }
            }
          }

          const winnerNode = s.doc.nodes[winner.rootNodeId];
          if (!winnerNode) {
            s.doc.explorations = s.doc.explorations.filter((e) => e.id !== explorationId);
            return;
          }

          // Helper to expose up to 3 text nodes inside a Master Component as editable props
          const extractProps = (rootId: string): ComponentDefinition["props"] => {
            const props: ComponentDefinition["props"] = [];
            const walk = (nid: string) => {
              const n = s.doc.nodes[nid];
              if (!n) return;
              if (n.type === "text" && n.text && props.length < 3) {
                const key = props.length === 0 ? "title" : `text${props.length + 1}`;
                n.boundPropKey = key;
                props.push({
                  id: makeId("prop"),
                  key,
                  label: n.name || `Text ${props.length + 1}`,
                  type: "text",
                  defaultValue: n.text.content,
                });
              }
              for (const c of n.children) walk(c);
            };
            walk(rootId);
            return props;
          };

          // ── MODE 1: EDIT EXISTING COMPONENT IN PLACE ──
          if (exp.replaceComponentId && s.doc.components[exp.replaceComponentId]) {
            const existingComp = s.doc.components[exp.replaceComponentId];
            const defaultKey = serializeVariantKey(existingComp.defaultVariant, existingComp);
            const oldRootId = existingComp.variants[defaultKey];

            winnerNode.parentId = null;
            existingComp.variants[defaultKey] = winner.rootNodeId;
            existingComp.description = winner.rationale || existingComp.description;
            existingComp.props = extractProps(winner.rootNodeId);

            if (oldRootId && oldRootId !== winner.rootNodeId) {
              removeSubtreeFromMap(s.doc.nodes, oldRootId);
            }

            s.activeComponentId = existingComp.id;
            s.activeSpace = "edit-component";
            s.selectedNodeIds = [winner.rootNodeId];
            s.doc.explorations = s.doc.explorations.filter((e) => e.id !== explorationId);
            toastMsg = `Updated "${existingComp.name}" across all instances`;
            return;
          }

          // ── COMPONENT-BASED BY DEFAULT: ALWAYS CREATE A REAL MASTER COMPONENT! ──
          winnerNode.parentId = null;
          const compId = winner.componentId || makeId("cmp");
          const compName =
            winner.label.replace(/^Option [A-C]:\s*/i, "").trim() || "AI Component";

          s.doc.components[compId] = {
            id: compId,
            name: compName,
            category: "AI Generated",
            description: winner.rationale || `Generated from "${exp.prompt}".`,
            variantAxes: [{ id: makeId("ax"), name: "Variant", options: ["Default"] }],
            variants: { "Variant=Default": winner.rootNodeId },
            defaultVariant: { Variant: "Default" },
            props: extractProps(winner.rootNodeId),
          };
          s.activeComponentId = compId;

          // ── MODE 2: BUILD PAGE (OR EXPLICIT PLACE ON PAGE) -> ALSO INSERT LIVE INSTANCE IMMEDIATELY! ──
          const shouldPlaceOnPage =
            exp.workflowMode === "build-page" ||
            exp.targetSpace === "pages" ||
            Boolean(options?.insertInstanceOnPage);

          if (shouldPlaceOnPage) {
            const page =
              s.doc.pages.find((p) => p.id === exp.targetPageId) ?? s.doc.pages[0];
            const targetParentId =
              page &&
              exp.targetParentId &&
              s.doc.nodes[exp.targetParentId] &&
              isNodeInSubtree(s.doc.nodes, exp.targetParentId, page.rootNodeId)
                ? exp.targetParentId
                : page?.rootNodeId;

            if (targetParentId && s.doc.nodes[targetParentId]) {
              const instId = makeId("inst");
              s.doc.nodes[instId] = {
                id: instId,
                name: compName,
                type: "instance",
                parentId: targetParentId,
                children: [],
                sizing: { widthMode: "fill", heightMode: "hug" },
                positioning: { mode: "flow" },
                styles: {},
                instance: {
                  componentId: compId,
                  variantSelection: { Variant: "Default" },
                  propOverrides: {},
                  nodeOverrides: {},
                  slotChildren: {},
                },
              };
              const parent = s.doc.nodes[targetParentId];
              if (exp.replaceNodeId && parent.children.includes(exp.replaceNodeId)) {
                const idx = parent.children.indexOf(exp.replaceNodeId);
                parent.children.splice(idx, 1, instId);
                removeSubtreeFromMap(s.doc.nodes, exp.replaceNodeId);
              } else {
                parent.children.push(instId);
              }
              s.activeSpace = "pages";
              s.selectedNodeIds = [instId];
              toastMsg = `Added "${compName}" to ${page?.name ?? "Page"} & saved to Components`;
            } else {
              s.activeSpace = "edit-component";
              s.selectedNodeIds = [winner.rootNodeId];
              toastMsg = `Created "${compName}" component`;
            }
          } else {
            // ── MODE 3: BUILD COMPONENT -> OPEN IMMEDIATELY IN EDIT COMPONENT (AGENTATION)! ──
            s.activeSpace = "edit-component";
            s.selectedNodeIds = [winner.rootNodeId];
            toastMsg = `Created "${compName}" — click any element to annotate & refine`;
          }

          s.doc.explorations = s.doc.explorations.filter((e) => e.id !== explorationId);
        });
        scheduleSave();
        get().showToast(toastMsg);
      },

      keepAllExplorationOptions: (explorationId) => {
        set((s) => {
          const exp = s.doc.explorations.find((e) => e.id === explorationId);
          if (!exp) return;
          pushSnapshot(s);

          const page =
            s.doc.pages.find((p) => p.id === exp.targetPageId) ?? s.doc.pages[0];
          const targetParentId =
            exp.targetParentId && s.doc.nodes[exp.targetParentId]
              ? exp.targetParentId
              : page?.rootNodeId;

          if (targetParentId && s.doc.nodes[targetParentId]) {
            const parent = s.doc.nodes[targetParentId];
            for (const opt of exp.options) {
              const n = s.doc.nodes[opt.rootNodeId];
              if (n) {
                n.parentId = parent.id;
                if (!parent.children.includes(opt.rootNodeId)) {
                  parent.children.push(opt.rootNodeId);
                }
              }
            }
          }

          s.doc.explorations = s.doc.explorations.filter((e) => e.id !== explorationId);
        });
        scheduleSave();
        get().showToast("Kept all AI variations on canvas");
      },

      revertExploration: (explorationId) => {
        set((s) => {
          const exp = s.doc.explorations.find((e) => e.id === explorationId);
          if (!exp) return;
          pushSnapshot(s);
          for (const opt of exp.options) {
            removeSubtreeFromMap(s.doc.nodes, opt.rootNodeId);
            if (opt.componentId) {
              delete s.doc.components[opt.componentId];
            }
          }
          s.doc.explorations = s.doc.explorations.filter((e) => e.id !== explorationId);
        });
        scheduleSave();
        get().showToast("Reverted AI exploration");
      },

      // -----------------------------------------------------------------------
      // Comments (Synced with /api/share/[shareId]/comments)
      // -----------------------------------------------------------------------
      addCommentThread: async (params) => {
        const now = new Date().toISOString();
        const optimistic: CommentThread = {
          id: makeId("cmt"),
          pageId: params.pageId,
          breakpoint: params.breakpoint,
          anchorNodeId: params.anchorNodeId ?? null,
          x: params.x,
          y: params.y,
          resolved: false,
          createdAt: now,
          messages: [
            {
              id: makeId("msg"),
              author: params.author || "Studio Designer",
              text: params.text,
              createdAt: now,
            },
          ],
        };

        set((s) => {
          s.doc.comments.push(optimistic);
          s.activeCommentId = optimistic.id;
        });
        scheduleSave();

        try {
          const res = await fetch(
            `/api/share/${encodeURIComponent(get().doc.shareId)}/comments`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "create", ...params }),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as {
              comments: CommentThread[];
              thread?: CommentThread;
            };
            set((s) => {
              s.doc.comments = data.comments;
              if (data.thread) s.activeCommentId = data.thread.id;
            });
          }
        } catch {
          // Local state preserved
        }
      },

      replyToComment: async (threadId, author, text) => {
        const now = new Date().toISOString();
        set((s) => {
          const thread = s.doc.comments.find((c) => c.id === threadId);
          if (thread) {
            thread.messages.push({
              id: makeId("msg"),
              author: author || "Studio Designer",
              text,
              createdAt: now,
            });
          }
        });
        scheduleSave();

        try {
          const res = await fetch(
            `/api/share/${encodeURIComponent(get().doc.shareId)}/comments`,
            {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({ action: "reply", threadId, author, text }),
            }
          );
          if (res.ok) {
            const data = (await res.json()) as { comments: CommentThread[] };
            set((s) => {
              s.doc.comments = data.comments;
            });
          }
        } catch {
          // Local state preserved
        }
      },

      toggleResolveComment: async (threadId) => {
        const target = get().doc.comments.find((c) => c.id === threadId);
        if (!target) return;
        const nextResolved = !target.resolved;

        set((s) => {
          const t = s.doc.comments.find((c) => c.id === threadId);
          if (t) t.resolved = nextResolved;
        });
        scheduleSave();

        try {
          await fetch(`/api/share/${encodeURIComponent(get().doc.shareId)}/comments`, {
            method: "PATCH",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ threadId, resolved: nextResolved }),
          });
        } catch {
          // ignore
        }
      },

      deleteCommentThread: (threadId) => {
        set((s) => {
          pushSnapshot(s);
          s.doc.comments = s.doc.comments.filter((c) => c.id !== threadId);
          if (s.activeCommentId === threadId) s.activeCommentId = null;
        });
        scheduleSave();
      },

      syncCommentsFromServer: async () => {
        try {
          const res = await fetch(
            `/api/share/${encodeURIComponent(get().doc.shareId)}/comments`
          );
          if (res.ok) {
            const data = (await res.json()) as { comments: CommentThread[] };
            set((s) => {
              s.doc.comments = data.comments;
            });
          }
        } catch {
          // ignore
        }
      },
    };
  })
);
