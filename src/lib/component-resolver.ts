import type {
  ComponentDefinition,
  DesignDocument,
  InstanceSpec,
  SceneNode,
} from "@/types/document";
import { applyNodeOverride } from "@/lib/breakpoint-resolver";

export function serializeVariantKey(
  selection: Record<string, string>,
  component: ComponentDefinition
): string {
  return component.variantAxes
    .map((axis) => `${axis.name}=${selection[axis.name] ?? axis.options[0] ?? ""}`)
    .join("|");
}

export function getComponentVariantRootId(
  component: ComponentDefinition,
  selection?: Record<string, string>
): string | null {
  const effective = { ...component.defaultVariant, ...(selection ?? {}) };
  const exactKey = serializeVariantKey(effective, component);
  if (component.variants[exactKey]) return component.variants[exactKey];
  const fallbackKeys = Object.values(component.variants);
  return fallbackKeys[0] ?? null;
}

export interface ResolvedInstanceNode {
  node: SceneNode;
  sourceNodeId: string;
  slotResolvedChildren?: string[];
}

/**
 * Resolves a single node inside a Master Component template in the context of a specific Instance,
 * applying exposed prop overrides (text/boolean), sparse nodeOverrides, and slot children.
 */
export function resolveMasterNodeForInstance(
  masterNode: SceneNode,
  instanceSpec: InstanceSpec
): ResolvedInstanceNode {
  let resolved: SceneNode = { ...masterNode };

  // Apply bound exposed props (text content or boolean visibility)
  if (masterNode.boundPropKey && masterNode.boundPropKey in instanceSpec.propOverrides) {
    const propVal = instanceSpec.propOverrides[masterNode.boundPropKey];
    if (typeof propVal === "string" && resolved.text) {
      resolved = {
        ...resolved,
        text: { ...resolved.text, content: propVal },
      };
    } else if (typeof propVal === "boolean") {
      resolved = {
        ...resolved,
        hidden: !propVal,
      };
    }
  }

  // Apply sparse node-level overrides stored on the instance
  const override = instanceSpec.nodeOverrides[masterNode.id];
  if (override) {
    resolved = applyNodeOverride(resolved, override);
  }

  // If this node is a slot, resolve the instance's injected slot children
  if (resolved.type === "slot" && resolved.slot) {
    const slotChildren = instanceSpec.slotChildren[resolved.slot.slotName] ?? [];
    return {
      node: resolved,
      sourceNodeId: masterNode.id,
      slotResolvedChildren: slotChildren,
    };
  }

  return {
    node: resolved,
    sourceNodeId: masterNode.id,
  };
}

/**
 * Clones a subtree in `nodes` with fresh IDs (used for Detach Instance, Duplicate, and AI variations).
 */
export function cloneSubtree(
  nodes: Record<string, SceneNode>,
  rootId: string,
  newParentId: string | null,
  idPrefix = "n"
): { rootId: string; clonedNodes: Record<string, SceneNode> } {
  const clonedNodes: Record<string, SceneNode> = {};
  let counter = 0;
  const stamp = Math.random().toString(36).slice(2, 7);

  function cloneRec(origId: string, parentId: string | null): string {
    const orig = nodes[origId];
    if (!orig) return origId;
    const nextId = `${idPrefix}_${stamp}_${counter++}`;
    const nextChildren: string[] = [];

    const copy: SceneNode = JSON.parse(JSON.stringify(orig));
    copy.id = nextId;
    copy.parentId = parentId;
    copy.children = nextChildren;
    clonedNodes[nextId] = copy;

    for (const childId of orig.children) {
      const clonedChildId = cloneRec(childId, nextId);
      nextChildren.push(clonedChildId);
    }

    return nextId;
  }

  const newRootId = cloneRec(rootId, newParentId);
  return { rootId: newRootId, clonedNodes };
}

export function getAllComponentInstances(
  doc: DesignDocument,
  componentId: string
): SceneNode[] {
  return Object.values(doc.nodes).filter(
    (n) => n.type === "instance" && n.instance?.componentId === componentId
  );
}
