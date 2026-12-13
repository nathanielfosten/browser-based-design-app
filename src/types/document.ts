export type StudioSpace =
  | "overview"
  | "build-component"
  | "edit-component"
  | "pages"
  | "tokens";

export type BreakpointKey = "desktop" | "tablet" | "mobile";

export const BREAKPOINT_WIDTHS: Record<BreakpointKey, number> = {
  desktop: 1440,
  tablet: 834,
  mobile: 390,
};

export const BREAKPOINT_LABELS: Record<BreakpointKey, string> = {
  desktop: "Desktop · 1440",
  tablet: "Tablet · 834",
  mobile: "Mobile · 390",
};

export type ToolId =
  | "select"
  | "hand"
  | "stack"
  | "grid"
  | "text"
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "polygon"
  | "star"
  | "pen"
  | "icon"
  | "comment";

export type InteractiveState = "default" | "hover" | "active" | "focus";

export type SizingMode = "hug" | "fill" | "fixed";

export interface SizingSpec {
  widthMode: SizingMode;
  heightMode: SizingMode;
  width?: number;
  height?: number;
  minWidth?: number;
  maxWidth?: number;
  minHeight?: number;
  maxHeight?: number;
}

export interface PositionSpec {
  /** Strict Flow-First: 'flow' by default. 'absolute' / 'sticky' require explicit opt-out. */
  mode: "flow" | "absolute" | "sticky";
  top?: number | null;
  right?: number | null;
  bottom?: number | null;
  left?: number | null;
  zIndex?: number;
}

export interface StackLayoutSpec {
  direction: "row" | "col";
  gap: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  align: "start" | "center" | "end" | "stretch" | "baseline";
  justify: "start" | "center" | "end" | "between" | "around";
  wrap: boolean;
}

export interface GridLayoutSpec {
  columns: number;
  gap: string;
  rowGap?: string;
  paddingTop: string;
  paddingRight: string;
  paddingBottom: string;
  paddingLeft: string;
  align: "start" | "center" | "end" | "stretch";
}

export interface StyleProps {
  background?: string;
  backgroundGradient?: string;
  color?: string;
  opacity?: number;
  borderRadius?: string;
  borderColor?: string;
  borderWidth?: number;
  borderStyle?: "solid" | "dashed" | "dotted";
  boxShadow?: string;
  backdropBlur?: number;
  overflow?: "visible" | "hidden" | "auto";
  cursor?: string;
  transition?: string;
  transform?: string;
}

export type InteractiveFxKind =
  | "pixel-grid"
  | "dot-matrix"
  | "spotlight"
  | "gradient-mesh"
  | "grid-ripple"
  | "particles";

export interface InteractiveFxSpec {
  kind: InteractiveFxKind;
  /** Primary FX color (supports hex or CSS var like var(--color-accent)) */
  color?: string;
  /** Optional secondary color for gradients / dual-tone trails */
  secondaryColor?: string;
  /** Cell / spacing size in px (e.g. 16–28 for pixel-grid / dot-matrix) */
  cellSize?: number;
  /** Visual intensity 0.1..1.0 (default 0.8) */
  intensity?: number;
  /** Animation speed multiplier 0.2..3.0 (default 1.0) */
  speed?: number;
  /** Whether the surface tracks and reacts to cursor hover/movement (default true) */
  interactive?: boolean;
}

export type MotionPresetKind =
  | "none"
  | "fade-up"
  | "scale-in"
  | "float"
  | "pulse"
  | "shimmer";

export type MotionHoverKind = "none" | "lift" | "scale" | "glow" | "tilt";
export type MotionTapKind = "none" | "press" | "bounce";

export interface MotionSpec {
  preset?: MotionPresetKind;
  hoverEffect?: MotionHoverKind;
  tapEffect?: MotionTapKind;
  duration?: number;
  spring?: "snappy" | "smooth" | "bouncy";
}

export type PaperShaderKind =
  | "mesh-gradient"
  | "grain-gradient"
  | "dithering"
  | "dot-orbit"
  | "dot-grid"
  | "warp"
  | "neuro-noise"
  | "liquid-metal"
  | "god-rays"
  | "smoke-ring"
  | "metaballs"
  | "pulsing-border";

export interface PaperShaderSpec {
  kind: PaperShaderKind;
  colors?: string[];
  colorBack?: string;
  colorFront?: string;
  speed?: number;
  scale?: number;
  distortion?: number;
  swirl?: number;
  softness?: number;
  intensity?: number;
  noise?: number;
  size?: number;
  opacity?: number;
}

export interface VaulDrawerSpec {
  kind: "vaul-drawer";
  direction?: "bottom" | "right" | "left";
  triggerLabel?: string;
  title?: string;
  description?: string;
  dismissible?: boolean;
  showHandle?: boolean;
  defaultOpen?: boolean;
}

export interface EmblaCarouselSpec {
  kind: "carousel";
  slidesPerView?: number;
  gap?: number;
  loop?: boolean;
  autoplay?: boolean;
  autoplayDelayMs?: number;
  showArrows?: boolean;
  showDots?: boolean;
  dragFree?: boolean;
}

export type InteractiveWidgetSpec = VaulDrawerSpec | EmblaCarouselSpec;

export interface DialControlDef {
  id: string;
  label: string;
  type: "number" | "color" | "boolean" | "select";
  /** Dot-path target on this node: e.g. "shader.speed", "fx.cellSize", "styles.borderRadius", "stack.gap", "widget.slidesPerView" */
  target: string;
  min?: number;
  max?: number;
  step?: number;
  unit?: string;
  options?: string[];
}

export interface VariableAxes {
  wght?: number;
  wdth?: number;
  opsz?: number;
  slnt?: number;
}

export interface OpenTypeFeatures {
  tnum?: boolean;
  liga?: boolean;
  ss01?: boolean;
  smcp?: boolean;
}

export interface TextStyleSpec {
  typographyTokenId?: string;
  fontFamily?: string;
  fontSize?: number;
  fontWeight?: number;
  lineHeight?: number;
  letterSpacing?: number;
  textAlign?: "left" | "center" | "right";
  textTransform?: "none" | "uppercase" | "lowercase" | "capitalize";
  italic?: boolean;
  variableAxes?: VariableAxes;
  openType?: OpenTypeFeatures;
}

export interface BezierPoint {
  id: string;
  x: number;
  y: number;
  handleIn?: { x: number; y: number } | null;
  handleOut?: { x: number; y: number } | null;
  kind: "corner" | "smooth";
}

export type VectorShapeKind =
  | "rect"
  | "ellipse"
  | "line"
  | "arrow"
  | "polygon"
  | "star"
  | "path"
  | "icon";

export interface VectorSpec {
  shapeKind: VectorShapeKind;
  viewBox: { width: number; height: number };
  pathData: string;
  points?: BezierPoint[];
  closed?: boolean;
  fill: string;
  stroke: string;
  strokeWidth: number;
  strokeDasharray?: string;
  strokeLinecap?: "butt" | "round" | "square";
  strokeLinejoin?: "miter" | "round" | "bevel";
  cornerRadius?: number;
  sides?: number;
  innerRadius?: number;
  iconName?: string;
  rawSvgInner?: string;
}

export interface PrototypeInteraction {
  trigger: "click";
  action: "navigate" | "scrollTo" | "overlay" | "url";
  targetId: string;
  transition: "instant" | "fade" | "slide";
}

export type SceneNodeType =
  | "stack"
  | "grid"
  | "text"
  | "vector"
  | "image"
  | "instance"
  | "slot";

export interface InstanceSpec {
  componentId: string;
  variantSelection: Record<string, string>;
  propOverrides: Record<string, string | boolean>;
  nodeOverrides: Record<string, NodeOverride>;
  slotChildren: Record<string, string[]>;
}

export interface SceneNode {
  id: string;
  name: string;
  type: SceneNodeType;
  parentId: string | null;
  children: string[];
  hidden?: boolean;
  locked?: boolean;
  sizing: SizingSpec;
  positioning: PositionSpec;
  styles: StyleProps;
  stateStyles?: Partial<Record<Exclude<InteractiveState, "default">, Partial<StyleProps>>>;
  /** Controls whether `:hover` styles trigger when an ancestor interactive card is hovered ("group", default) or only when this node itself is hovered ("self") */
  hoverTrigger?: "group" | "self";
  stack?: StackLayoutSpec;
  grid?: GridLayoutSpec;
  text?: {
    content: string;
    style: TextStyleSpec;
  };
  vector?: VectorSpec;
  image?: {
    src: string;
    alt: string;
    objectFit: "cover" | "contain";
  };
  instance?: InstanceSpec;
  slot?: {
    slotName: string;
    description?: string;
  };
  boundPropKey?: string;
  interaction?: PrototypeInteraction;
  /** Approved Studio FX interactive/animated canvas background layer */
  fx?: InteractiveFxSpec | null;
  /** Approved Paper Shaders (@paper-design/shaders-react) WebGL GPU background */
  shader?: PaperShaderSpec | null;
  /** Approved Motion (motion/react) spring physics, hover/tap & ambient animation */
  motion?: MotionSpec | null;
  /** Approved Interactive Widget primitive (Vaul Drawer or Embla Carousel) */
  widget?: InteractiveWidgetSpec | null;
  /** DialKit live parameter definitions surfaced in the Right-Hand Sidebar */
  dials?: DialControlDef[];
}

export interface NodeOverride {
  hidden?: boolean;
  sizing?: Partial<SizingSpec>;
  positioning?: Partial<PositionSpec>;
  styles?: Partial<StyleProps>;
  stack?: Partial<StackLayoutSpec>;
  grid?: Partial<GridLayoutSpec>;
  text?: {
    content?: string;
    style?: Partial<TextStyleSpec>;
  };
  vector?: Partial<VectorSpec>;
}

export interface ColorToken {
  id: string;
  name: string;
  cssVar: string;
  value: string;
  group: "surface" | "text" | "accent" | "border" | "status";
}

export interface TypographyToken {
  id: string;
  name: string;
  role: "display" | "heading" | "body" | "label" | "mono";
  fontFamily: string;
  fontSize: number;
  fontWeight: number;
  lineHeight: number;
  letterSpacing: number;
  variableAxes?: VariableAxes;
  openType?: OpenTypeFeatures;
}

export interface SpacingToken {
  id: string;
  name: string;
  cssVar: string;
  value: string;
}

export interface RadiusToken {
  id: string;
  name: string;
  cssVar: string;
  value: string;
}

export interface ShadowToken {
  id: string;
  name: string;
  cssVar: string;
  value: string;
}

export interface DesignTokens {
  colors: ColorToken[];
  typography: TypographyToken[];
  spacing: SpacingToken[];
  radii: RadiusToken[];
  shadows: ShadowToken[];
}

export interface ComponentVariantAxis {
  id: string;
  name: string;
  options: string[];
}

export interface ComponentPropDef {
  id: string;
  key: string;
  label: string;
  type: "text" | "boolean" | "slot";
  defaultValue: string | boolean;
}

export interface ComponentDefinition {
  id: string;
  name: string;
  category: string;
  description: string;
  variantAxes: ComponentVariantAxis[];
  /** Key format: "axisName=optionValue|axisName2=optionValue2" -> rootNodeId */
  variants: Record<string, string>;
  defaultVariant: Record<string, string>;
  props: ComponentPropDef[];
}

export interface PageDefinition {
  id: string;
  name: string;
  slug: string;
  rootNodeId: string;
  breakpointOverrides: {
    tablet: Record<string, NodeOverride>;
    mobile: Record<string, NodeOverride>;
  };
}

export interface AIExplorationOption {
  id: string;
  label: string;
  subtitle: string;
  rationale: string;
  rootNodeId: string;
  componentId?: string;
}

export interface AIExploration {
  id: string;
  prompt: string;
  createdAt: string;
  targetSpace: StudioSpace;
  targetPageId: string;
  targetParentId: string | null;
  replaceNodeId?: string | null;
  /** When set (Edit Component mode), approving a variation updates this existing Master Component in place! */
  replaceComponentId?: string | null;
  /** Explicit workflow intent that produced this exploration */
  workflowMode?: "build-component" | "edit-component" | "build-page";
  /** Random PRNG seed used to roll the 3 art-direction briefs */
  seed?: number;
  seedCode?: string;
  options: AIExplorationOption[];
  status: "active" | "resolved";
}

export interface CommentMessage {
  id: string;
  author: string;
  text: string;
  createdAt: string;
}

export interface CommentThread {
  id: string;
  pageId: string;
  breakpoint: BreakpointKey;
  anchorNodeId: string | null;
  /** Coordinates relative to artboard top-left in px */
  x: number;
  y: number;
  resolved: boolean;
  createdAt: string;
  messages: CommentMessage[];
}

export interface AIChatMessage {
  id: string;
  role: "user" | "assistant";
  content: string;
  createdAt: string;
  explorationId?: string;
  provider?: string;
}

export interface DesignDocument {
  id: string;
  name: string;
  shareId: string;
  updatedAt: string;
  tokens: DesignTokens;
  components: Record<string, ComponentDefinition>;
  pages: PageDefinition[];
  nodes: Record<string, SceneNode>;
  comments: CommentThread[];
  explorations: AIExploration[];
  chatHistory: AIChatMessage[];
}

export interface AIProviderSettings {
  provider: "auto" | "local-qwen" | "anthropic" | "google" | "openai" | "local";
  model: string;
  apiKey: string;
  baseUrl?: string;
}

export interface ComponentAnnotation {
  id: string;
  componentId: string;
  variantKey: string;
  targetNodeId: string;
  targetNodeName: string;
  targetNodeType: SceneNodeType;
  /** Pin position inside the variant card in percentages (0..100) */
  xPercent: number;
  yPercent: number;
  instruction: string;
  status: "queued" | "applying" | "applied" | "error";
  summary?: string;
  createdAt: string;
}

export interface DirectNodePatch {
  nodeId: string;
  name?: string;
  hidden?: boolean;
  styles?: Partial<StyleProps>;
  sizing?: Partial<SizingSpec>;
  positioning?: Partial<PositionSpec>;
  stack?: Partial<StackLayoutSpec>;
  grid?: Partial<GridLayoutSpec>;
  text?: {
    content?: string;
    style?: Partial<TextStyleSpec>;
  };
  vector?: Partial<VectorSpec>;
  /** Swap this node in-place into a live nested Instance of an existing Reusable Component! */
  replaceWithInstance?: {
    componentId: string;
    variantSelection?: Record<string, string>;
    propOverrides?: Record<string, string | boolean>;
  };
  /** Patch propOverrides on an existing nested Component Instance */
  instancePropOverrides?: Record<string, string | boolean>;
  /** Patch interactive state styles (:hover / :active / :focus) */
  stateStyles?: Partial<Record<Exclude<InteractiveState, "default">, Partial<StyleProps>>>;
  /** Attach or remove (null) an approved Studio FX interactive background layer */
  fx?: InteractiveFxSpec | null;
  /** Attach or remove (null) an approved Paper Shader (@paper-design/shaders-react) */
  shader?: PaperShaderSpec | null;
  /** Attach or remove (null) an approved Motion (motion/react) animation/interaction spec */
  motion?: MotionSpec | null;
  /** Attach or remove (null) an approved Vaul Drawer or Embla Carousel widget */
  widget?: InteractiveWidgetSpec | null;
  /** Attach or update DialKit custom parameter definitions */
  dials?: DialControlDef[];
  /** Append newly generated or cloned Auto-Layout child subtrees inside this container node */
  appendChildren?: {
    rootIds: string[];
    nodes: Record<string, SceneNode>;
    insertIndex?: number;
  };
}

export interface ProjectSummary {
  id: string;
  name: string;
  shareId: string;
  updatedAt: string;
  pageCount: number;
  componentCount: number;
}
