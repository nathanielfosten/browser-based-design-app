# Atelier (`browser-based-design-app`)

An HTML/CSS-native, design-system-first, component-first browser design studio built to replace Figma and Paper for agency teams.

## Core Pillars

- **HTML/CSS-Native Infinite Canvas** — Real DOM, CSS Flexbox & Grid, CSS Custom Properties, and inline `<svg>`, with cascading Desktop (`1440`) → Tablet (`834`) → Mobile (`390`) artboards side-by-side.
- **Strict Auto Layout by Default** — Every container is Flexbox Stack or CSS Grid. Dragging reorders/reparents in flow with live insertion bars. Explicit opt-out (`Shift+Opt+P`) switches a node to `Absolute` / `Sticky` with edge pins and an amber Pinned badge.
- **Reusable Components** — Master Components with Variant Matrices, Slots, Interactive CSS States (`:hover`, `:active`, `:focus`), and live Instance Overrides (Reset / Detach).
- **Live Font Exploration** — Google Fonts catalog, live hover-to-preview across canvas/tokens, Variable Font Axes (`wght`, `wdth`, `opsz`, `slnt`), OpenType toggles, and a Type Pairing Specimen Lab.
- **Full SVG Vector Suite** — Parametric shapes (`Rect`, `Ellipse`, `Line`, `Arrow`, `Polygon`, `Star`), interactive Bézier Pen Tool (`P`) & Direct Node Editor, headless Paper.js Boolean Ops (`Union`, `Subtract`, `Intersect`, `Exclude`), SVG Paste/Import, and curated Icon Picker.
- **AI Multi-Variation Studio** — Left-hand AI chat (Vercel AI SDK multi-provider + BYOK + deterministic local fallback) that always generates 2–3 distinct side-by-side variations on the canvas with *Pick Winner*, *Keep All*, and *Revert*.
- **Comments & Shareable Prototype (`/p/[shareId]`)** — Pinned threaded comments synced with a distraction-free Client Review Prototype Viewer.
- **Code Export** — Clean React (TSX) + Tailwind CSS, Semantic HTML + CSS, `tokens.css`, W3C `tokens.json`, and full-project ZIP download.

## Getting Started

```bash
npm install
cp .env.example .env.local # optional: add Anthropic, Google, or OpenAI key
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).
