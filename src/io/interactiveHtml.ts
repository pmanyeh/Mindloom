// MindManager-style offline interactive HTML5 export: a single self-contained `.html` file
// (zero CDN / external network requests) combining:
//   - Live interactive vector SVG mind map engine (folding with child-count badges, L1/L2/L3/Expand,
//     full-text search with auto-unfold, cursor-anchored pan/zoom, 4 themes, balanced/right/left
//     layouts, Mindloom real sides, custom branch colours, multi-line text, callouts, floating
//     topics, interactive minimap, focus/drill-down, and built-in PNG/SVG/Markdown export).
//   - Slide-out frosted-glass right Inspector Drawer on node click (breadcrumbs, notes, task info,
//     tags, safe links, callouts, subtopics list, focus action).
//   - Accessible, collapsible semantic outline overlay (also serves as the no-JS fallback).
//
// Security invariants:
//   - All interpolated HTML text passes through `escapeHtmlScriptSafe`; notes through `renderNote`.
//   - Hyperlinks are strictly allowlisted (`http:`, `https:`, `mailto:` only).
//   - Embedded JSON escapes `<` (`\u003c`) and `/` (`\/`) so `</script>` can never break out.
//   - Runtime CSS and JS are static string constants with zero user-data interpolation and zero
//     `innerHTML` / inline `onclick` handlers.

import { getLocale, t } from "../i18n/registry";
import "./messages";
import { canvasThemes, themeById } from "../mindmap/theme";
import type { Callout, MapNode, MindMapDoc, TaskInfo } from "../model/types";
import { renderNote } from "../noteFormat";
import { customToCanvasTheme, getCustomThemes } from "../store/customThemes";
import { escapeHtmlScriptSafe as escapeHtml } from "./htmlEscape";
import { INTERACTIVE_HTML_ENGINE } from "./interactiveHtmlEngine";
import { INTERACTIVE_HTML_CSS } from "./interactiveHtmlStyles";

const SAFE_URL_RE = /^(?:https?:|mailto:)/i;

function safeHref(url: string | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  return SAFE_URL_RE.test(trimmed) ? trimmed : null;
}

function collectSafeLinks(node: { hyperlink?: string; hyperlinks?: string[] }): string[] {
  const out: string[] = [];
  const primary = safeHref(node.hyperlink);
  if (primary) out.push(primary);
  for (const extra of node.hyperlinks ?? []) {
    const s = safeHref(extra);
    if (s && !out.includes(s)) out.push(s);
  }
  return out;
}

// Accessible semantic outline row (also powers Outline View and serves as the no-JS fallback).
function nodeHtml(node: MapNode): string {
  const hasKids = node.children.length > 0;
  const topic = escapeHtml(node.topic);
  const id = escapeHtml(node.id);
  const toggle = hasKids
    ? `<button type="button" class="toggle" aria-label="${escapeHtml(t("io.html.toggleChildren"))}">▾</button>`
    : `<span class="bullet" aria-hidden="true">•</span>`;
  const primary = safeHref(node.hyperlink);
  const link = primary
    ? ` <a class="link" href="${escapeHtml(primary)}" target="_blank" rel="noopener noreferrer">↗</a>`
    : "";
  const note = node.note?.trim() ? `<div class="note">${renderNote(node.note)}</div>` : "";
  const children = hasKids
    ? `<ul class="children">${node.children.map(nodeHtml).join("")}</ul>`
    : "";
  return `<li class="node"${hasKids ? "" : ' data-leaf="1"'} data-id="${id}" data-topic="${topic}"><div class="row">${toggle}<span class="topic">${topic}</span>${link}</div>${note}${children}</li>`;
}

interface ExportAttachment {
  name: string;
  dataUrl: string;
  size: number;
}

interface ExportImage {
  url: string;
  width: number;
  height: number;
  position?: "top" | "bottom" | "left" | "right";
}

interface ExportCallout {
  text: string;
  dx: number;
  dy: number;
  color?: string;
  collapsed?: boolean;
  side?: "left" | "right";
  note?: string;
  tags?: string[];
  icons?: string[];
  links?: string[];
  image?: ExportImage;
  attachments?: ExportAttachment[];
  children?: ExportTreeNode[];
  callouts?: ExportCallout[];
}

interface ExportTreeNode {
  id: string;
  topic: string;
  side?: "left" | "right";
  collapsed?: boolean;
  branchColor?: string;
  lineDash?: "solid" | "dashed" | "dotted";
  hasBox?: boolean;
  bg?: string;
  fg?: string;
  border?: string;
  fontWeight?: string;
  fontStyle?: string;
  textDecoration?: string;
  note?: string;
  tags?: string[];
  icons?: string[];
  links?: string[];
  image?: ExportImage;
  attachments?: ExportAttachment[];
  task?: TaskInfo;
  callouts?: ExportCallout[];
  children: ExportTreeNode[];
}

function toExportImage(img?: MapNode["image"]): ExportImage | undefined {
  if (!img?.url || !/^data:image\//i.test(img.url)) return undefined;
  return {
    url: img.url,
    width: Math.min(800, Math.max(32, Math.round(img.width ?? 120))),
    height: Math.min(800, Math.max(16, Math.round(img.height ?? 120))),
    ...(img.position && img.position !== "top" ? { position: img.position } : {}),
  };
}

function toExportAttachments(atts?: MapNode["attachments"]): ExportAttachment[] | undefined {
  if (!atts?.length) return undefined;
  const safe = atts
    .filter((a) => a?.dataUrl && /^data:/i.test(a.dataUrl))
    .map((a) => ({ name: a.name || "attachment", dataUrl: a.dataUrl, size: a.size ?? 0 }));
  return safe.length ? safe : undefined;
}

function toExportNode(node: MapNode): ExportTreeNode {
  const out: ExportTreeNode = {
    id: node.id,
    topic: node.topic,
    children: node.children.map(toExportNode),
  };
  if (node.side) out.side = node.side;
  if (node.collapsed) out.collapsed = true;
  if (node.branchColor) out.branchColor = node.branchColor;
  if (node.lineDash) out.lineDash = node.lineDash;
  if (node.style?.background || node.style?.fill || node.style?.fillImage || node.style?.border) {
    out.hasBox = true;
  }
  if (node.style?.background) out.bg = node.style.background;
  if (node.style?.color) out.fg = node.style.color;
  if (node.style?.border) out.border = node.style.border;
  if (node.style?.fontWeight) out.fontWeight = node.style.fontWeight;
  if (node.style?.fontStyle) out.fontStyle = node.style.fontStyle;
  if (node.style?.textDecoration) out.textDecoration = node.style.textDecoration;
  if (node.note?.trim()) out.note = node.note;
  if (node.tags?.length) out.tags = node.tags;
  if (node.icons?.length) out.icons = node.icons;
  const img = toExportImage(node.image);
  if (img) out.image = img;
  const atts = toExportAttachments(node.attachments);
  if (atts) out.attachments = atts;
  const links = collectSafeLinks(node);
  if (links.length) out.links = links;
  if (node.task) out.task = node.task;
  if (node.callouts?.length) {
    out.callouts = node.callouts.map(toExportCallout);
  }
  return out;
}

function toExportCallout(c: Callout): ExportCallout {
  const links = collectSafeLinks(c);
  const img = toExportImage(c.image);
  const atts = toExportAttachments(c.attachments);
  const out: ExportCallout = {
    text: c.text,
    dx: c.dx,
    dy: c.dy,
    ...(c.color ? { color: c.color } : {}),
    ...(c.collapsed ? { collapsed: true } : {}),
    ...(c.side ? { side: c.side } : {}),
    ...(c.note?.trim() ? { note: c.note } : {}),
    ...(c.tags?.length ? { tags: c.tags } : {}),
    ...(c.icons?.length ? { icons: c.icons } : {}),
    ...(links.length ? { links } : {}),
    ...(img ? { image: img } : {}),
    ...(atts ? { attachments: atts } : {}),
  };
  if (c.children?.length) out.children = c.children.map(toExportNode);
  if (c.callouts?.length) out.callouts = c.callouts.map(toExportCallout);
  return out;
}

function resolveInitialLayout(doc: MindMapDoc): "balanced" | "right" | "left" {
  if (doc.root.layout === "right" || doc.root.layout === "left") return doc.root.layout;
  const kids = doc.root.children;
  if (kids.length > 0 && kids.every((c) => c.side === "right")) return "right";
  if (kids.length > 0 && kids.every((c) => c.side === "left")) return "left";
  return "balanced";
}

function resolveActiveEditorTheme(doc: MindMapDoc) {
  let id = doc.theme ?? "";
  try {
    const q = new URLSearchParams(window.location.search).get("theme");
    id = q && themeById(q).id === q ? q : (localStorage.getItem("mindmap-theme") ?? id);
  } catch {
    // non-browser / restricted storage falls back to doc.theme or default Light theme
  }
  const resolved = (
    canvasThemes.find((ct) => ct.id === id) ??
    (() => {
      const c = id ? getCustomThemes().find((ct) => ct.id === id) : undefined;
      return c ? customToCanvasTheme(c) : canvasThemes[0];
    })()
  ).theme;
  const dark = resolved.type === "dark";
  const cv = resolved.cssVar;
  const rootBg = cv["--root-bgcolor"];
  return {
    dark,
    canvasBg: doc.meta?.background || cv["--main-bgcolor"],
    surfaceBg: cv["--bgcolor"],
    border: cv["--line-color"],
    text: cv["--color"],
    muted: dark ? "#94a3b8" : "#5c6b7d",
    primary: cv["--selected"],
    primaryLight: dark ? "rgba(56,189,248,0.16)" : "rgba(27,138,94,0.12)",
    rootBg,
    rootColor: cv["--root-color"],
    rootBorder: rootBg,
    palette: resolved.palette,
  };
}

function embedJson(doc: MindMapDoc): string {
  const editorTheme = resolveActiveEditorTheme(doc);
  const payload = {
    title: doc.title || doc.root.topic,
    layout: resolveInitialLayout(doc),
    connectorStyle: doc.meta?.connectorStyle ?? "organic",
    branchGrowth: doc.meta?.branchGrowth ?? "regular",
    theme: "editor",
    editorTheme,
    tree: toExportNode(doc.root),
    ...(doc.floatingTopics?.length
      ? {
          floating: doc.floatingTopics.map((f) => ({
            ...toExportNode(f),
            ...(f.pos ? { pos: f.pos } : {}),
            ...(f.side ? { side: f.side } : {}),
          })),
        }
      : {}),
    ...(doc.links?.length
      ? {
          relationships: doc.links.map((l) => ({
            from: l.from,
            to: l.to,
            ...(l.label ? { label: l.label } : {}),
            ...(l.arrow ? { arrow: l.arrow } : {}),
            ...(l.color ? { color: l.color } : {}),
            ...(l.width ? { width: l.width } : {}),
            ...(l.dash ? { dash: l.dash } : {}),
            ...(l.curve !== undefined ? { curve: l.curve } : {}),
            ...(l.c1 ? { c1: l.c1 } : {}),
            ...(l.c2 ? { c2: l.c2 } : {}),
          })),
        }
      : {}),
    ...(doc.boundaries?.length
      ? {
          boundaries: doc.boundaries.map((b) => ({
            nodeIds: b.nodeIds,
            ...(b.label ? { label: b.label } : {}),
            ...(b.color ? { color: b.color } : {}),
            ...(b.shape ? { shape: b.shape } : {}),
            ...(b.dash ? { dash: b.dash } : {}),
          })),
        }
      : {}),
    ...(doc.summaries?.length
      ? {
          summaries: doc.summaries.map((s) => ({
            nodeIds: s.nodeIds,
            ...(s.label ? { label: s.label } : {}),
            ...(s.color ? { color: s.color } : {}),
          })),
        }
      : {}),
    ui: {
      fullMap: t("io.html.fullMap"),
      markdownCopied: t("io.html.markdownCopied"),
    },
  };
  return JSON.stringify(payload).replace(/</g, "\\u003c").replace(/\//g, "\\/");
}

/**
 * Build a MindManager-style, 100% offline, single-file interactive HTML5 mind map.
 * `_svg` is accepted for backwards-compatible call sites; the embedded live vector SVG engine
 * renders directly from `doc` so folding, search, focus, themes, and layouts stay fully dynamic.
 */
export function buildInteractiveHtml(doc: MindMapDoc, _svg?: string): string {
  const title = doc.title || doc.root.topic || "Mind map";
  const escTitle = escapeHtml(title);
  const tree = `<ul id="tree" class="root">${nodeHtml(doc.root)}</ul>`;
  const [l1, l2, l3] = ["L1", "L2", "L3"];

  return `<!doctype html>
<html lang="${escapeHtml(getLocale())}">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${escTitle}</title>
<style>${INTERACTIVE_HTML_CSS}</style>
</head>
<body class="theme-mindmanager">
<div id="app-container">
  <nav class="top-nav">
    <div class="nav-left">
      <div class="app-title-group">
        <div class="brand-icon" aria-hidden="true">M</div>
        <span class="map-title" id="map-title">${escTitle}</span>
      </div>
    </div>
    <div class="nav-center">
      <button type="button" class="btn-control" id="btn-l1" title="${escapeHtml(t("io.html.collapseL1"))}">${l1}</button>
      <button type="button" class="btn-control" id="btn-l2" title="${escapeHtml(t("io.html.expandL2"))}">${l2}</button>
      <button type="button" class="btn-control" id="btn-l3" title="${escapeHtml(t("io.html.expandL3"))}">${l3}</button>
      <button type="button" class="btn-control" id="btn-expand-all">${escapeHtml(t("io.html.expandAll"))}</button>
      <div class="divider"></div>
      <div class="search-container">
        <input type="search" id="search-input" class="search-input" placeholder="${escapeHtml(t("io.html.searchPlaceholder"))}" aria-label="${escapeHtml(t("io.html.searchPlaceholder"))}" autocomplete="off" />
        <span id="search-counter" class="search-counter" aria-live="polite"></span>
        <button type="button" class="search-nav-btn" id="btn-search-prev" title="${escapeHtml(t("panel.previousMatchShiftEnter"))}" aria-label="${escapeHtml(t("panel.previousMatchShiftEnter"))}">▲</button>
        <button type="button" class="search-nav-btn" id="btn-search-next" title="${escapeHtml(t("panel.nextMatchEnter"))}" aria-label="${escapeHtml(t("panel.nextMatchEnter"))}">▼</button>
      </div>
    </div>
    <div class="nav-right">
      <button type="button" class="btn-control" id="btn-toggle-outline">${escapeHtml(t("io.html.outlineView"))}</button>
      <div class="menu-wrap">
        <button type="button" class="btn-control" id="btn-layout-menu">${escapeHtml(t("io.html.layoutMenu"))}</button>
        <div id="layout-menu" class="menu-dropdown">
          <button type="button" class="menu-item" data-layout="balanced">${escapeHtml(t("io.html.layoutBalanced"))}</button>
          <button type="button" class="menu-item" data-layout="right">${escapeHtml(t("io.html.layoutRight"))}</button>
          <button type="button" class="menu-item" data-layout="left">${escapeHtml(t("io.html.layoutLeft"))}</button>
          <div class="menu-sep"></div>
          <div class="menu-heading">${escapeHtml(t("panel.connectorStyle"))}</div>
          <button type="button" class="menu-item" data-connector="organic">${escapeHtml(t("panel.organic"))}</button>
          <button type="button" class="menu-item" data-connector="elbow">${escapeHtml(t("panel.elbow"))}</button>
          <button type="button" class="menu-item" data-connector="curved">${escapeHtml(t("panel.curved"))}</button>
          <button type="button" class="menu-item" data-connector="straight">${escapeHtml(t("panel.straight"))}</button>
        </div>
      </div>
      <div class="menu-wrap">
        <button type="button" class="btn-control" id="btn-theme-menu">${escapeHtml(t("io.html.themeMenu"))}</button>
        <div id="theme-menu" class="menu-dropdown">
          <button type="button" class="menu-item" data-theme-choice="editor">${escapeHtml(t("io.html.themeEditor"))}</button>
          <button type="button" class="menu-item" data-theme-choice="mindmanager">${escapeHtml(t("io.html.themeMindManager"))}</button>
          <button type="button" class="menu-item" data-theme-choice="dark">${escapeHtml(t("io.html.themeDark"))}</button>
          <button type="button" class="menu-item" data-theme-choice="light">${escapeHtml(t("io.html.themeLight"))}</button>
          <button type="button" class="menu-item" data-theme-choice="warm">${escapeHtml(t("io.html.themeWarm"))}</button>
        </div>
      </div>
      <div class="menu-wrap">
        <button type="button" class="btn-control btn-icon-only" id="btn-export-menu" title="${escapeHtml(t("io.html.exportMenu"))}" aria-label="${escapeHtml(t("io.html.exportMenu"))}">↓</button>
        <div id="export-menu" class="menu-dropdown">
          <button type="button" class="menu-item" id="btn-export-png">${escapeHtml(t("io.html.exportPng"))}</button>
          <button type="button" class="menu-item" id="btn-export-svg">${escapeHtml(t("io.html.exportSvg"))}</button>
          <button type="button" class="menu-item" id="btn-copy-md">${escapeHtml(t("io.html.copyMarkdown"))}</button>
        </div>
      </div>
    </div>
  </nav>

  <div id="focus-bar" class="focus-bar">
    <span id="focus-crumbs" class="focus-crumbs"></span>
    <button type="button" class="btn-control" id="btn-exit-focus" style="height:24px;padding:0 9px;font-size:11.5px;">${escapeHtml(t("io.html.exitFocus"))}</button>
  </div>

  <div id="canvas-viewport">
    <svg id="map-svg">
      <g id="map-root-g">
        <g id="map-boundaries-g"></g>
        <g id="map-links-g"></g>
        <g id="map-nodes-g"></g>
        <g id="map-callouts-g"></g>
        <g id="map-summaries-g"></g>
        <g id="map-rels-g"></g>
      </g>
    </svg>
  </div>

  <div class="bottom-bar">
    <button type="button" class="btn-control btn-icon-only" id="btn-zoom-out" title="${escapeHtml(t("io.html.zoomOutTitle"))}" aria-label="${escapeHtml(t("io.html.zoomOutTitle"))}">−</button>
    <span id="zoom-badge" class="zoom-badge">100%</span>
    <button type="button" class="btn-control btn-icon-only" id="btn-zoom-in" title="${escapeHtml(t("io.html.zoomInTitle"))}" aria-label="${escapeHtml(t("io.html.zoomInTitle"))}">+</button>
    <div class="divider"></div>
    <button type="button" class="btn-control" id="btn-fit">${escapeHtml(t("io.html.fitWindow"))}</button>
    <button type="button" class="btn-control" id="btn-center">${escapeHtml(t("io.html.centerRoot"))}</button>
    <div class="divider"></div>
    <button type="button" class="btn-control" id="btn-minimap">${escapeHtml(t("io.html.minimap"))}</button>
  </div>

  <div id="minimap-container" class="minimap-container">
    <div class="minimap-header">
      <span>${escapeHtml(t("panel.mapOverview"))}</span>
      <button type="button" class="minimap-close-btn" id="btn-minimap-close" aria-label="${escapeHtml(t("io.html.closePanel"))}">✕</button>
    </div>
    <div id="minimap-body" class="minimap-body">
      <canvas id="minimap-canvas"></canvas>
      <div id="minimap-viewport-rect" class="minimap-viewport-rect"></div>
    </div>
  </div>

  <aside id="inspector-drawer" class="inspector-drawer">
    <div class="inspector-header">
      <div class="inspector-title">${escapeHtml(t("io.html.inspectorTitle"))}</div>
      <button type="button" class="inspector-close-btn" id="btn-inspector-close" title="${escapeHtml(t("io.html.closePanel"))}" aria-label="${escapeHtml(t("io.html.closePanel"))}">✕</button>
    </div>
    <div class="inspector-content">
      <div class="inspector-section">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorPath"))}</div>
        <div id="inspector-breadcrumbs" class="inspector-breadcrumbs"></div>
      </div>
      <div class="inspector-section">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorTopic"))}</div>
        <div id="inspector-topic-title" class="inspector-topic-name"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorImage"))}</div>
        <div id="inspector-image"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorNotes"))}</div>
        <div id="inspector-notes" class="inspector-notes-box"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorTask"))}</div>
        <div id="inspector-task" class="inspector-task-card"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorTags"))}</div>
        <div id="inspector-labels" class="tag-list"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorLinks"))}</div>
        <div id="inspector-links" class="inspector-links"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorAttachments"))}</div>
        <div id="inspector-attachments" class="inspector-links"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorCallouts"))}</div>
        <div id="inspector-callouts" class="inspector-callouts"></div>
      </div>
      <div class="inspector-section" style="display:none;">
        <div class="inspector-label">${escapeHtml(t("io.html.inspectorChildren"))}</div>
        <div id="inspector-children" class="inspector-children"></div>
      </div>
      <div class="inspector-section" style="margin-top:auto;padding-top:8px;">
        <button type="button" id="inspector-focus-btn" class="btn-control inspector-focus-btn">🎯 ${escapeHtml(t("io.html.focusBranch"))}</button>
      </div>
    </div>
  </aside>

  <div id="outline-view">
    <div class="outline-header">
      <span class="outline-title">${escapeHtml(t("io.html.outlineHeading"))}</span>
      <button type="button" class="btn-control" id="btn-close-outline">${escapeHtml(t("io.html.backToMap"))} ✕</button>
    </div>
    <div class="outline-tree-container">${tree}</div>
  </div>
</div>
<div id="export-toast" class="export-toast" role="status" aria-live="polite"></div>
<script type="application/json" id="map-data">${embedJson(doc)}</script>
<script>${INTERACTIVE_HTML_ENGINE}</script>
</body>
</html>
`;
}
