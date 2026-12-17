// Self-contained stylesheet for the MindManager-style offline interactive HTML5 export.
// Zero external URLs or font fetches; supports 4 themes (MindManager Classic Blue, Dark Glass,
// Clean Light, Warm Creative) with frosted-glass floating chrome and zero layout shift.

export const INTERACTIVE_HTML_CSS = `
:root {
  --font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", "Noto Sans TC", "PingFang TC", "Microsoft JhengHei", sans-serif;
  --bg-color: #f6f8fa;
  --canvas-bg: #f8fafc;
  --dot-color: #e2e8f0;
  --text-main: #1e293b;
  --text-muted: #64748b;
  --border-color: #e2e8f0;
  --surface-bg: rgba(255, 255, 255, 0.9);
  --surface-border: rgba(226, 232, 240, 0.85);
  --surface-shadow: 0 10px 25px -5px rgba(0, 0, 0, 0.08), 0 8px 10px -6px rgba(0, 0, 0, 0.04);
  --primary-color: #2563eb;
  --primary-hover: #1d4ed8;
  --primary-light: #eff6ff;
  --match-highlight: #fef08a;
  --match-border: #eab308;
  --active-match: #fed7aa;
  --active-match-border: #ea580c;
  --radius-sm: 6px;
  --radius-md: 10px;
  --radius-lg: 14px;
  --radius-full: 9999px;
}
body.theme-mindmanager {
  --bg-color: #ffffff;
  --canvas-bg: #f5f6f8;
  --dot-color: #e2e6ec;
  --text-main: #2b3a4a;
  --text-muted: #5c6b7d;
  --border-color: #d1d8e0;
  --surface-bg: rgba(255, 255, 255, 0.95);
  --surface-border: #cbd5e1;
  --primary-color: #3b53a4;
  --primary-hover: #2e4184;
  --primary-light: #eef2fa;
}
body.theme-dark {
  --bg-color: #0f172a;
  --canvas-bg: #0b0f19;
  --dot-color: #1e293b;
  --text-main: #f1f5f9;
  --text-muted: #94a3b8;
  --border-color: #334155;
  --surface-bg: rgba(15, 23, 42, 0.88);
  --surface-border: rgba(51, 65, 85, 0.78);
  --surface-shadow: 0 12px 30px -5px rgba(0, 0, 0, 0.55);
  --primary-color: #38bdf8;
  --primary-hover: #0ea5e9;
  --primary-light: rgba(56, 189, 248, 0.16);
  --match-highlight: rgba(234, 179, 8, 0.35);
  --match-border: #facc15;
  --active-match: rgba(249, 115, 22, 0.48);
  --active-match-border: #fb923c;
}
body.theme-warm {
  --bg-color: #fdfbf7;
  --canvas-bg: #faf7f2;
  --dot-color: #eaddd3;
  --text-main: #382d24;
  --text-muted: #786a5e;
  --border-color: #e5dacd;
  --surface-bg: rgba(253, 251, 247, 0.93);
  --surface-border: #e2d3c3;
  --primary-color: #ea580c;
  --primary-hover: #c2410c;
  --primary-light: #fff7ed;
}
* { box-sizing: border-box; margin: 0; padding: 0; }
html, body {
  width: 100%; height: 100%; overflow: hidden;
  font-family: var(--font-family); background: var(--bg-color); color: var(--text-main);
  user-select: none; -webkit-font-smoothing: antialiased;
}
#app-container { position: relative; width: 100vw; height: 100vh; display: flex; flex-direction: column; }

.top-nav {
  position: absolute; top: 12px; left: 14px; right: 14px; min-height: 50px; z-index: 100;
  display: flex; align-items: center; justify-content: space-between; gap: 8px; flex-wrap: wrap;
  padding: 6px 14px; background: var(--surface-bg);
  backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-lg);
  box-shadow: var(--surface-shadow);
}
.nav-left, .nav-center, .nav-right { display: flex; align-items: center; gap: 6px; flex-wrap: wrap; }
.app-title-group { display: flex; align-items: center; gap: 9px; }
.brand-icon {
  width: 28px; height: 28px; border-radius: var(--radius-sm);
  background: var(--primary-color); color: #fff;
  display: flex; align-items: center; justify-content: center;
  font-weight: 700; font-size: 14px; flex: none;
}
.map-title {
  font-size: 14px; font-weight: 650; color: var(--text-main);
  max-width: 220px; overflow: hidden; text-overflow: ellipsis; white-space: nowrap;
}
.btn-control {
  display: inline-flex; align-items: center; justify-content: center; gap: 5px;
  height: 32px; padding: 0 11px; border-radius: var(--radius-md);
  border: 1px solid var(--border-color); background: var(--surface-bg); color: var(--text-main);
  font: 500 12.5px/1 var(--font-family); cursor: pointer; transition: all 0.16s ease; white-space: nowrap;
}
.btn-control:hover { background: var(--primary-light); color: var(--primary-color); border-color: var(--primary-color); }
.btn-control.active { background: var(--primary-color); color: #fff; border-color: var(--primary-color); }
.btn-icon-only { width: 32px; padding: 0; }
.divider { width: 1px; height: 18px; background: var(--border-color); margin: 0 2px; }

.search-container {
  display: flex; align-items: center; gap: 3px;
  background: rgba(0, 0, 0, 0.03); border: 1px solid var(--border-color);
  border-radius: var(--radius-md); padding: 2px 7px; transition: all 0.18s;
}
body.theme-dark .search-container { background: rgba(255, 255, 255, 0.06); }
.search-container:focus-within {
  border-color: var(--primary-color); background: var(--surface-bg);
  box-shadow: 0 0 0 3px var(--primary-light);
}
.search-input {
  border: none; background: transparent; outline: none; font: 12.5px var(--font-family);
  color: var(--text-main); width: 145px; padding: 4px 4px; transition: width 0.2s;
}
.search-input:focus { width: 195px; }
.search-counter { font-size: 11px; color: var(--text-muted); font-weight: 600; min-width: 38px; text-align: right; }
.search-nav-btn {
  background: transparent; border: none; color: var(--text-muted); cursor: pointer;
  padding: 2px 4px; border-radius: 4px; font-size: 11px; line-height: 1;
}
.search-nav-btn:hover { color: var(--primary-color); background: var(--primary-light); }

.menu-wrap { position: relative; }
.menu-dropdown {
  position: absolute; top: 38px; right: 0; min-width: 175px; z-index: 120;
  background: var(--surface-bg); backdrop-filter: blur(16px); -webkit-backdrop-filter: blur(16px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-md);
  box-shadow: var(--surface-shadow); padding: 5px; display: none; flex-direction: column; gap: 2px;
}
.menu-dropdown.active { display: flex; }
.menu-item {
  display: flex; align-items: center; gap: 8px; padding: 7px 10px; border: none;
  background: transparent; color: var(--text-main); border-radius: var(--radius-sm);
  font: 12.5px var(--font-family); cursor: pointer; width: 100%; text-align: left;
}
.menu-item:hover { background: var(--primary-light); color: var(--primary-color); }
.menu-item.current { font-weight: 650; color: var(--primary-color); }
.menu-sep { height: 1px; background: var(--border-color); margin: 4px 6px; }
.menu-heading { padding: 4px 10px 2px; font-size: 10.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: var(--text-muted); }

#canvas-viewport {
  position: absolute; inset: 0; cursor: grab; z-index: 1; overflow: hidden;
  background-color: var(--canvas-bg);
  background-image: radial-gradient(var(--dot-color) 1.2px, transparent 1.2px);
  background-size: 24px 24px;
}
#canvas-viewport.dragging { cursor: grabbing; }
#map-svg { position: absolute; inset: 0; width: 100%; height: 100%; overflow: visible; }
#map-root-g { transform-origin: 0 0; }

.node-group { cursor: pointer; }
.node-group:hover .node-rect { filter: drop-shadow(0 4px 10px rgba(0, 0, 0, 0.14)); }
.node-text { font-family: var(--font-family); user-select: none; pointer-events: none; }
.node-group.selected .node-rect {
  stroke: var(--primary-color) !important; stroke-width: 2.5px !important;
  filter: drop-shadow(0 0 8px rgba(37, 99, 235, 0.42));
}
.node-group.search-match .node-rect {
  stroke: var(--match-border) !important; stroke-width: 2.5px !important;
  fill: var(--match-highlight) !important;
}
.node-group.search-match-active .node-rect {
  stroke: var(--active-match-border) !important; stroke-width: 3px !important;
  fill: var(--active-match) !important;
  filter: drop-shadow(0 0 12px rgba(249, 115, 22, 0.55));
}
.branch-path { stroke-linecap: round; stroke-linejoin: round; pointer-events: none; }
.expander-group { cursor: pointer; }
.expander-group:hover .expander-circle { fill: var(--primary-color) !important; stroke: var(--primary-color) !important; }
.expander-group:hover .expander-icon { stroke: #fff !important; }
.expander-group:hover .expander-badge { fill: #fff !important; }

.focus-bar {
  position: absolute; top: 72px; left: 50%; transform: translateX(-50%); z-index: 90;
  display: none; align-items: center; gap: 8px; padding: 6px 14px;
  background: var(--surface-bg); backdrop-filter: blur(12px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-full);
  box-shadow: var(--surface-shadow); font-size: 12.5px; max-width: calc(100vw - 40px);
}
.focus-bar.active { display: flex; }
.focus-crumbs { display: flex; align-items: center; gap: 5px; flex-wrap: wrap; }
.focus-crumb { color: var(--primary-color); cursor: pointer; font-weight: 500; background: none; border: none; font: inherit; padding: 0; }
.focus-crumb:hover { text-decoration: underline; }
.focus-crumb.current { color: var(--text-main); font-weight: 650; cursor: default; }

.bottom-bar {
  position: absolute; bottom: 18px; left: 18px; z-index: 90;
  display: flex; align-items: center; gap: 5px; padding: 5px 9px;
  background: var(--surface-bg); backdrop-filter: blur(14px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-lg);
  box-shadow: var(--surface-shadow);
}
.zoom-badge { font-size: 12px; font-weight: 600; min-width: 42px; text-align: center; color: var(--text-muted); }

.minimap-container {
  position: absolute; bottom: 18px; right: 18px; width: 216px; height: 146px; z-index: 90;
  background: var(--surface-bg); backdrop-filter: blur(14px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-lg);
  box-shadow: var(--surface-shadow); overflow: hidden;
  transition: right 0.26s cubic-bezier(0.16, 1, 0.3, 1), transform 0.22s ease, opacity 0.18s ease;
}
.minimap-container.shifted { right: 380px; }
@media (max-width: 900px) {
  .minimap-container.shifted { opacity: 0; pointer-events: none; }
}
.minimap-container.collapsed { transform: translateY(170px); opacity: 0; pointer-events: none; }
.minimap-header {
  height: 26px; padding: 0 10px; display: flex; align-items: center; justify-content: space-between;
  border-bottom: 1px solid var(--border-color); font-size: 11px; font-weight: 600; color: var(--text-muted);
}
.minimap-close-btn { background: none; border: none; color: var(--text-muted); cursor: pointer; font-size: 12px; }
.minimap-body { position: relative; width: 100%; height: calc(100% - 26px); cursor: crosshair; }
#minimap-canvas { width: 100%; height: 100%; display: block; }
.minimap-viewport-rect {
  position: absolute; border: 2px solid var(--primary-color);
  background: rgba(37, 99, 235, 0.12); border-radius: 3px; pointer-events: none;
}

.inspector-drawer {
  position: absolute; top: 72px; right: 16px; bottom: 18px; width: 350px; max-width: calc(100vw - 32px);
  z-index: 95; background: var(--surface-bg); backdrop-filter: blur(20px); -webkit-backdrop-filter: blur(20px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-lg);
  box-shadow: var(--surface-shadow); display: flex; flex-direction: column; overflow: hidden;
  transform: translateX(390px); transition: transform 0.26s cubic-bezier(0.16, 1, 0.3, 1);
  user-select: text;
}
.inspector-drawer.open { transform: translateX(0); }
.inspector-header {
  padding: 12px 14px; border-bottom: 1px solid var(--border-color);
  display: flex; align-items: center; justify-content: space-between;
}
.inspector-title { font-size: 13.5px; font-weight: 650; display: flex; align-items: center; gap: 7px; }
.inspector-close-btn {
  background: none; border: none; color: var(--text-muted); cursor: pointer;
  width: 26px; height: 26px; border-radius: var(--radius-sm); font-size: 14px;
}
.inspector-close-btn:hover { background: var(--primary-light); color: var(--primary-color); }
.inspector-content { flex: 1; overflow-y: auto; padding: 14px; display: flex; flex-direction: column; gap: 14px; }
.inspector-section { display: flex; flex-direction: column; gap: 5px; }
.inspector-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.4px; color: var(--text-muted); }
.inspector-topic-name { font-size: 15.5px; font-weight: 650; line-height: 1.4; word-break: break-word; white-space: pre-wrap; }
.inspector-breadcrumbs { font-size: 12px; color: var(--text-muted); line-height: 1.5; display: flex; flex-wrap: wrap; gap: 4px; align-items: center; }
.inspector-notes-box {
  background: rgba(0, 0, 0, 0.03); border: 1px solid var(--border-color);
  border-radius: var(--radius-md); padding: 10px 12px; font-size: 13px; line-height: 1.6;
  max-height: 220px; overflow-y: auto; word-break: break-word;
}
body.theme-dark .inspector-notes-box { background: rgba(255, 255, 255, 0.05); }
.inspector-notes-box p { margin: 0 0 6px; }
.inspector-notes-box p:last-child { margin: 0; }
.inspector-notes-box ul, .inspector-notes-box ol { margin: 0 0 6px 18px; }
.inspector-notes-box code { background: rgba(0, 0, 0, 0.07); padding: 1px 4px; border-radius: 4px; font-size: 12px; }
.inspector-task-card {
  display: flex; flex-wrap: wrap; gap: 6px; padding: 8px 10px;
  background: rgba(0, 0, 0, 0.03); border: 1px solid var(--border-color); border-radius: var(--radius-md);
  font-size: 12px;
}
body.theme-dark .inspector-task-card { background: rgba(255, 255, 255, 0.05); }
.task-chip { padding: 2px 8px; border-radius: var(--radius-full); background: var(--primary-light); color: var(--primary-color); font-weight: 600; }
.tag-list { display: flex; flex-wrap: wrap; gap: 6px; }
.tag-item {
  font-size: 12px; padding: 2px 9px; border-radius: var(--radius-full);
  background: var(--primary-light); color: var(--primary-color); font-weight: 500;
}
.inspector-links { display: flex; flex-direction: column; gap: 5px; }
.inspector-link-btn { color: var(--primary-color); text-decoration: none; font-size: 12.5px; word-break: break-all; }
.inspector-link-btn:hover { text-decoration: underline; }
.inspector-callouts { display: flex; flex-direction: column; gap: 6px; }
.inspector-callout-pill {
  padding: 6px 10px; border-radius: 8px; font-size: 12.5px; line-height: 1.4;
  background: #fff8c5; color: #3b2f00; border: 1px solid #d4a72c; white-space: pre-wrap;
}
.inspector-children { display: flex; flex-direction: column; gap: 3px; max-height: 160px; overflow-y: auto; }
.inspector-child-btn {
  text-align: left; background: none; border: none; padding: 4px 6px; border-radius: 6px;
  font: 12.5px var(--font-family); color: var(--text-main); cursor: pointer;
}
.inspector-child-btn:hover { background: var(--primary-light); color: var(--primary-color); }
.inspector-focus-btn {
  width: 100%; justify-content: center; background: var(--primary-light);
  color: var(--primary-color); border-color: var(--primary-color); font-weight: 600;
}

#outline-view {
  position: absolute; top: 72px; left: 16px; right: 16px; bottom: 18px; z-index: 88;
  background: var(--surface-bg); backdrop-filter: blur(20px);
  border: 1px solid var(--surface-border); border-radius: var(--radius-lg);
  box-shadow: var(--surface-shadow); display: none; flex-direction: column; overflow: hidden;
  user-select: text;
}
#outline-view.active { display: flex; }
.outline-header {
  padding: 12px 18px; border-bottom: 1px solid var(--border-color);
  display: flex; align-items: center; justify-content: space-between;
}
.outline-title { font-size: 15px; font-weight: 650; }
.outline-tree-container { flex: 1; overflow-y: auto; padding: 16px 22px; }
ul#tree, ul.children { list-style: none; margin: 0; padding: 0; }
ul.children { margin-left: 18px; padding-left: 14px; border-left: 1px dashed var(--border-color); }
li.node { margin: 2px 0; }
li.collapsed > ul.children { display: none; }
li.node > .row {
  display: flex; align-items: baseline; gap: 7px; padding: 4px 8px; border-radius: var(--radius-sm);
}
li.node > .row:hover { background: var(--primary-light); }
.toggle {
  font: 11px/1 inherit; color: var(--text-muted); background: transparent; border: 0;
  cursor: pointer; width: 16px; padding: 0; flex: none;
}
li.collapsed > .row .toggle { transform: rotate(-90deg); }
.bullet { color: var(--text-muted); width: 16px; text-align: center; flex: none; }
.topic { white-space: pre-wrap; cursor: pointer; font-size: 14px; }
.link { text-decoration: none; color: var(--primary-color); font-size: 12px; }
.note {
  margin: 2px 0 6px 24px; padding: 6px 10px; background: rgba(0, 0, 0, 0.03);
  border: 1px solid var(--border-color); border-radius: 8px; font-size: 12.5px; color: var(--text-muted);
}
body.theme-dark .note { background: rgba(255, 255, 255, 0.04); }

.export-toast {
  position: fixed; bottom: 72px; left: 50%; transform: translateX(-50%); z-index: 200;
  padding: 8px 16px; border-radius: 10px; font-size: 13px; font-weight: 500;
  background: var(--primary-color); color: #fff; box-shadow: var(--surface-shadow);
  opacity: 0; pointer-events: none; transition: opacity 0.2s ease;
}
.export-toast.show { opacity: 1; }
`;
