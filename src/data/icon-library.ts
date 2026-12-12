export type IconCategory =
  | "UI"
  | "Arrows"
  | "Brand"
  | "Media"
  | "System"
  | "Commerce";

export const ICON_CATEGORIES: IconCategory[] = [
  "UI",
  "Arrows",
  "Brand",
  "Media",
  "System",
  "Commerce",
];

export interface IconEntry {
  name: string;
  category: IconCategory;
  pathData: string;
  strokeWidth: number;
  keywords?: string[];
}

/**
 * Curated 24x24 stroke-based agency icon catalog.
 * Every icon renders as a real, token-bound inline <svg> vector node.
 */
export const ICON_LIBRARY: IconEntry[] = [
  // ---------------------------------------------------------------------------
  // UI (10)
  // ---------------------------------------------------------------------------
  {
    name: "Sparkles",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["ai", "magic", "stars", "generate"],
    pathData:
      "M12 3l1.9 5.1L19 10l-5.1 1.9L12 17l-1.9-5.1L5 10l5.1-1.9L12 3zM5 3v4M3 5h4M19 17v4M17 19h4",
  },
  {
    name: "Layers",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["stack", "depth", "design"],
    pathData: "M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5",
  },
  {
    name: "Grid",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["layout", "bento", "matrix"],
    pathData:
      "M3 3h7v7H3V3zM14 3h7v7h-7V3zM14 14h7v7h-7v-7zM3 14h7v7H3v-7z",
  },
  {
    name: "Layout",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["sidebar", "wireframe", "dashboard"],
    pathData:
      "M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5zM3 9h18M9 21V9",
  },
  {
    name: "Check",
    category: "UI",
    strokeWidth: 2,
    keywords: ["done", "success", "tick", "confirm"],
    pathData: "M20 6L9 17l-5-5",
  },
  {
    name: "Plus",
    category: "UI",
    strokeWidth: 2,
    keywords: ["add", "create", "new"],
    pathData: "M12 5v14M5 12h14",
  },
  {
    name: "Search",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["find", "magnifier", "lookup"],
    pathData: "M11 19a8 8 0 1 0 0-16 8 8 0 0 0 0 16zM21 21l-4.35-4.35",
  },
  {
    name: "Sliders",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["controls", "settings", "tune", "filter"],
    pathData:
      "M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M1 14h6M9 8h6M17 16h6",
  },
  {
    name: "Eye",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["view", "preview", "visible"],
    pathData:
      "M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7zM12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z",
  },
  {
    name: "Bookmark",
    category: "UI",
    strokeWidth: 1.75,
    keywords: ["save", "favorite", "ribbon"],
    pathData: "M19 21l-7-5-7 5V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v16z",
  },

  // ---------------------------------------------------------------------------
  // Arrows (6)
  // ---------------------------------------------------------------------------
  {
    name: "ArrowUpRight",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["external", "link", "diagonal", "cta"],
    pathData: "M7 17L17 7M7 7h10v10",
  },
  {
    name: "ArrowRight",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["next", "forward", "continue"],
    pathData: "M5 12h14M13 6l6 6-6 6",
  },
  {
    name: "ChevronRight",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["disclosure", "menu", "next"],
    pathData: "M9 18l6-6-6-6",
  },
  {
    name: "Download",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["export", "save", "file"],
    pathData: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M7 10l5 5 5-5M12 15V3",
  },
  {
    name: "Upload",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["import", "publish", "cloud"],
    pathData: "M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4M17 8l-5-5-5 5M12 3v12",
  },
  {
    name: "Share",
    category: "Arrows",
    strokeWidth: 1.75,
    keywords: ["send", "export", "social"],
    pathData:
      "M4 12v8a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-8M16 6l-4-4-4 4M12 2v13",
  },

  // ---------------------------------------------------------------------------
  // Brand (9)
  // ---------------------------------------------------------------------------
  {
    name: "Hexagon",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["mark", "logo", "geometric", "badge"],
    pathData:
      "M21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73l7 4a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16z",
  },
  {
    name: "Diamond",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["component", "gem", "mark", "vector"],
    pathData: "M12 2L22 12L12 22L2 12L12 2z",
  },
  {
    name: "Aperture",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["lens", "camera", "studio", "shutter"],
    pathData:
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM14.31 8l5.74 9.94M9.69 8h11.48M7.38 12l5.74-9.94M9.69 16L3.95 6.06M14.31 16H2.83M16.62 12l-5.74 9.94",
  },
  {
    name: "Flame",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["hot", "trending", "fire", "energy"],
    pathData:
      "M8.5 14.5A2.5 2.5 0 0 0 11 12c0-1.38-.5-2-1-3-1.07-2.14-.22-4.05 2-6 .5 2.5 2 4.9 4 6.5 2 1.6 3 3.5 3 5.5a7 7 0 1 1-14 0c0-1.15.43-2.29 1-3a2.5 2.5 0 0 0 2.5 2.5z",
  },
  {
    name: "Rocket",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["launch", "ship", "startup", "fast"],
    pathData:
      "M4.5 16.5c-1.5 1.26-2 5-2 5s3.74-.5 5-2c.71-.84.7-2.13-.09-2.91a2.18 2.18 0 0 0-2.91-.09zM12 15l-3-3a22 22 0 0 1 2-3.95A12.88 12.88 0 0 1 22 2c0 2.72-.78 7.5-6 11a22.35 22.35 0 0 1-4 2zM9 12H4s.55-3.03 2-4c1.62-1.08 5 0 5 0M12 15v5s3.03-.55 4-2c1.08-1.62 0-5 0-5",
  },
  {
    name: "Crown",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["pro", "premium", "vip", "winner"],
    pathData: "M2 18h20L20 7l-4 5-4-7-4 7-4-5-2 11zM2 21h20",
  },
  {
    name: "Star",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["rating", "featured", "favorite"],
    pathData:
      "M12 2l3.09 6.26L22 9.27l-5 4.87 1.18 6.88L12 17.77l-6.18 3.25L7 14.14 2 9.27l6.91-1.01L12 2z",
  },
  {
    name: "Compass",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["explore", "navigate", "direction"],
    pathData:
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM16.24 7.76l-2.12 6.36-6.36 2.12 2.12-6.36 6.36-2.12z",
  },
  {
    name: "Globe",
    category: "Brand",
    strokeWidth: 1.75,
    keywords: ["world", "web", "international", "domain"],
    pathData:
      "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM2 12h20M12 2a15.3 15.3 0 0 1 4 10 15.3 15.3 0 0 1-4 10 15.3 15.3 0 0 1-4-10 15.3 15.3 0 0 1 4-10z",
  },

  // ---------------------------------------------------------------------------
  // Media (7)
  // ---------------------------------------------------------------------------
  {
    name: "Play",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["video", "demo", "start", "prototype"],
    pathData: "M6 4l14 8-14 8V4z",
  },
  {
    name: "Palette",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["color", "theme", "tokens", "art"],
    pathData:
      "M12 22a10 10 0 1 1 10-10c0 2.5-1.5 3.5-3 3.5h-1.5a1.5 1.5 0 0 0-1.5 1.5c0 .7.4 1.3.4 2 0 1.7-1.4 3-4.4 3zM7.5 10.5h.01M10.5 7.5h.01M14.5 7.5h.01M17.5 10.5h.01",
  },
  {
    name: "PenTool",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["vector", "bezier", "draw", "design"],
    pathData:
      "M12 19l7-7 3 3-7 7-3-3zM18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5zM2 2l7.586 7.586M11 13a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  },
  {
    name: "Heart",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["like", "love", "social"],
    pathData:
      "M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z",
  },
  {
    name: "MessageCircle",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["chat", "comment", "feedback", "support"],
    pathData:
      "M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z",
  },
  {
    name: "Send",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["paperplane", "submit", "message", "contact"],
    pathData: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z",
  },
  {
    name: "Mail",
    category: "Media",
    strokeWidth: 1.75,
    keywords: ["email", "inbox", "newsletter", "contact"],
    pathData:
      "M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM22 6l-10 7L2 6",
  },

  // ---------------------------------------------------------------------------
  // System (9)
  // ---------------------------------------------------------------------------
  {
    name: "Command",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["shortcut", "mac", "keyboard", "cmd"],
    pathData:
      "M18 3a3 3 0 0 0-3 3v12a3 3 0 0 0 3 3 3 3 0 0 0 3-3 3 3 0 0 0-3-3H6a3 3 0 0 0-3 3 3 3 0 0 0 3 3 3 3 0 0 0 3-3V6a3 3 0 0 0-3-3 3 3 0 0 0-3 3 3 3 0 0 0 3 3h12a3 3 0 0 0 3-3 3 3 0 0 0-3-3z",
  },
  {
    name: "Zap",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["lightning", "fast", "instant", "power"],
    pathData: "M13 2L3 14h9l-1 8 10-12h-9l1-8z",
  },
  {
    name: "Shield",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["security", "enterprise", "trust", "safe"],
    pathData: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z",
  },
  {
    name: "Lock",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["private", "auth", "secure", "password"],
    pathData:
      "M5 11h14a2 2 0 0 1 2 2v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-7a2 2 0 0 1 2-2zM7 11V7a5 5 0 0 1 10 0v4",
  },
  {
    name: "Cpu",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["chip", "compute", "hardware", "engine"],
    pathData:
      "M6 4h12a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM9 9h6v6H9V9zM9 1v3M15 1v3M9 20v3M15 20v3M20 9h3M20 14h3M1 9h3M1 14h3",
  },
  {
    name: "Code",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["html", "react", "developer", "export"],
    pathData: "M16 18l6-6-6-6M8 6l-6 6 6 6",
  },
  {
    name: "Terminal",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["cli", "console", "shell", "dev"],
    pathData: "M4 17l6-6-6-6M12 19h8",
  },
  {
    name: "Bell",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["notification", "alert", "updates"],
    pathData:
      "M18 8A6 6 0 0 0 6 8c0 7-3 9-3 9h18s-3-2-3-9M13.73 21a2 2 0 0 1-3.46 0",
  },
  {
    name: "Clock",
    category: "System",
    strokeWidth: 1.75,
    keywords: ["time", "history", "schedule", "latency"],
    pathData: "M12 22a10 10 0 1 0 0-20 10 10 0 0 0 0 20zM12 6v6l4 2",
  },

  // ---------------------------------------------------------------------------
  // Commerce (6)
  // ---------------------------------------------------------------------------
  {
    name: "Calendar",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["booking", "event", "date", "demo"],
    pathData:
      "M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2zM16 2v4M8 2v4M3 10h18",
  },
  {
    name: "CreditCard",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["billing", "payment", "pricing", "stripe"],
    pathData:
      "M3 5h18a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2zM1 10h22",
  },
  {
    name: "ShoppingBag",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["store", "cart", "shop", "ecommerce"],
    pathData:
      "M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4H6zM3 6h18M16 10a4 4 0 0 1-8 0",
  },
  {
    name: "Tag",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["price", "label", "badge", "discount"],
    pathData:
      "M20.59 13.41l-7.17 7.17a2 2 0 0 1-2.83 0L2 12V2h10l8.59 8.59a2 2 0 0 1 0 2.82zM7 7h.01",
  },
  {
    name: "TrendingUp",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["growth", "analytics", "revenue", "chart"],
    pathData: "M23 6l-9.5 9.5-5-5L1 18M17 6h6v6",
  },
  {
    name: "Award",
    category: "Commerce",
    strokeWidth: 1.75,
    keywords: ["certificate", "medal", "guarantee", "verified"],
    pathData:
      "M12 15a7 7 0 1 0 0-14 7 7 0 0 0 0 14zM8.21 13.89L7 23l5-3 5 3-1.21-9.12",
  },
];
