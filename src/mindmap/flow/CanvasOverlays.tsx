import { tNodes } from "../../i18n/nodes";
import { t } from "../../i18n/registry";
import "./messages";
import { MiniMap, NodeToolbar, Panel, Position, ViewportPortal, useStore } from "@xyflow/react";
import { useLayoutEffect } from "react";
import { Menu, MenuCheckboxItem, MenuItem, MenuSeparator } from "../../design/primitives";
import { colors } from "../../design/tokens";
import { markerImage } from "../../icons";
import { buildLegend } from "../../legend";
import type { MindMapDoc } from "../../model/types";
import { affordanceScale } from "./nodeChrome";
import { isGeometric } from "./shapes";
import { resolveLevelBox } from "./style";
import type { TopicNode } from "./types";

// Small canvas-only presentational overlays carved out of FlowMindMap's render. None are authored into
// the SVG export, so exports stay unchanged. All take plain props (doc passed in, not via docRef).

/** Empty-map coachmark — anchored under the root via NodeToolbar so it tracks pan/zoom. The keyboard
 *  gestures (Tab / Enter / Shift-drag) don't exist on a phone, so `touch` swaps in the tap equivalents. */
export function CoachMark({
  show,
  rootId,
  touch = false,
}: {
  show: boolean;
  rootId: string;
  touch?: boolean;
}) {
  if (!show) return null;
  return (
    <NodeToolbar nodeId={rootId} isVisible position={Position.Bottom} offset={18}>
      <div className="mm-coachmark nodrag nopan">
        <strong>{t("canvas.startYourMap")}</strong>
        {touch ? (
          <>
            <span>{tNodes("canvas.coach.touchKeys", { add: <kbd>＋</kbd> })}</span>
            <span>{t("app.dragTheBackgroundToPan")}</span>
          </>
        ) : (
          <>
            <span>
              {tNodes("canvas.coach.editKeys", {
                child: <kbd>Insert</kbd>,
                sibling: <kbd>Enter</kbd>,
              })}
            </span>
            <span>{tNodes("canvas.coach.multiSelect", { shift: <kbd>Shift</kbd> })}</span>
          </>
        )}
      </div>
    </NodeToolbar>
  );
}

/** Publishes `--mm-aff-scale` (affordanceScale of the live zoom) on the React Flow root, where every
 *  node's affordance CSS reads it. A var write, not a prop: nodes don't re-render on zoom. */
export function AffordanceScale() {
  const zoom = useStore((s) => s.transform[2]);
  const dom = useStore((s) => s.domNode);
  useLayoutEffect(() => {
    dom?.style.setProperty("--mm-aff-scale", String(affordanceScale(zoom)));
  }, [dom, zoom]);
  return null;
}

export interface DropPreviewSpec {
  id: string;
  where: "before" | "child" | "after";
  side: "left" | "right" | "top" | "bottom";
}

export interface DragGhostSpec {
  x: number;
  y: number;
  w: number;
  label: string;
  count: number;
}

const PREVIEW_BLUE = "#2b8cff";
const PILL_W = 48;
const PILL_H_CHILD = 12;
const PILL_H_SIBLING = 10;

/** MindManager-style floating drag ghost: a single translucent topic chip (plus a count badge when
 *  dragging a multi-selection) that follows the cursor with NO branch lines attached, while the real
 *  nodes and edges stay completely anchored in place until drop. */
export function DragGhost({ ghost }: { ghost: DragGhostSpec | null }) {
  if (!ghost) return null;
  return (
    <ViewportPortal>
      <div
        aria-hidden="true"
        data-mm-drag-ghost="true"
        style={{
          position: "absolute",
          left: ghost.x,
          top: ghost.y,
          minWidth: Math.max(56, ghost.w),
          maxWidth: 220,
          display: "inline-flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 6,
          padding: "4px 10px",
          borderRadius: 10,
          background: "rgba(255, 255, 255, 0.78)",
          border: `1.5px solid ${PREVIEW_BLUE}`,
          color: "rgba(35, 33, 28, 0.72)",
          boxShadow: "0 4px 14px rgba(43, 140, 255, 0.18)",
          fontSize: 13,
          fontWeight: 500,
          whiteSpace: "nowrap",
          overflow: "hidden",
          textOverflow: "ellipsis",
          pointerEvents: "none",
          zIndex: 9,
        }}
      >
        <span style={{ overflow: "hidden", textOverflow: "ellipsis" }}>
          {ghost.label || t("common.untitled")}
        </span>
        {ghost.count > 1 ? (
          <span
            style={{
              flexShrink: 0,
              minWidth: 18,
              height: 18,
              padding: "0 5px",
              borderRadius: 999,
              background: PREVIEW_BLUE,
              color: "#fff",
              fontSize: 11,
              fontWeight: 700,
              lineHeight: "18px",
              textAlign: "center",
            }}
          >
            {ghost.count}
          </span>
        ) : null}
      </div>
    </ViewportPortal>
  );
}

/** MindManager-style visual drag destination preview: a clean sky-blue branch connector + rounded
 *  pill showing the exact child or sibling slot where the dragged topic will land on release. */
export function DropPreview({
  preview,
  nodes,
}: {
  preview: DropPreviewSpec | null;
  nodes: readonly TopicNode[];
}) {
  if (!preview) return null;
  const target = nodes.find((m) => m.id === preview.id);
  if (!target) return null;
  const w = target.measured?.width ?? 0;
  const h = target.measured?.height ?? 0;
  if (w <= 0 || h <= 0) return null;
  const x = target.position.x;
  const y = target.position.y;
  const st = target.data.condStyle
    ? { ...target.data.condStyle, ...target.data.style }
    : target.data.style;
  const { underlineLeaf } = resolveLevelBox({
    isRoot: target.data.isRoot,
    geom: isGeometric(target.data.isRoot ? undefined : st?.shape),
    depth: target.data.depth,
    style: st,
  });
  const anchorY = underlineLeaf ? y + h - 1 : y + h / 2;

  let pathD = "";
  let pillX = 0;
  let pillY = 0;
  let pillH = PILL_H_CHILD;

  if (preview.where === "child") {
    if (preview.side === "right") {
      pathD = `M ${x + w + 2} ${anchorY} L ${x + w + 30} ${anchorY}`;
      pillX = x + w + 30;
      pillY = anchorY - PILL_H_CHILD / 2;
    } else if (preview.side === "left") {
      pathD = `M ${x - 2} ${anchorY} L ${x - 30} ${anchorY}`;
      pillX = x - 30 - PILL_W;
      pillY = anchorY - PILL_H_CHILD / 2;
    } else if (preview.side === "bottom") {
      const cx = x + w / 2;
      pathD = `M ${cx} ${y + h + 2} L ${cx} ${y + h + 24}`;
      pillX = cx - PILL_W / 2;
      pillY = y + h + 24;
    } else {
      const cx = x + w / 2;
      pathD = `M ${cx} ${y - 2} L ${cx} ${y - 24}`;
      pillX = cx - PILL_W / 2;
      pillY = y - 24 - PILL_H_CHILD;
    }
  } else {
    pillH = PILL_H_SIBLING;
    const isBefore = preview.where === "before";
    if (preview.side === "bottom" || preview.side === "top") {
      const cy = y + h / 2;
      pillY = cy - pillH / 2;
      if (isBefore) {
        pathD = `M ${x - 2} ${cy} L ${x - 16} ${cy}`;
        pillX = x - 16 - PILL_W;
      } else {
        pathD = `M ${x + w + 2} ${cy} L ${x + w + 16} ${cy}`;
        pillX = x + w + 16;
      }
    } else if (preview.side === "left") {
      const slotY = isBefore ? y - 11 : y + h + 11;
      const stemX = x + w + 16;
      const r = 6;
      const dirY = isBefore ? -1 : 1;
      pathD = `M ${stemX} ${anchorY} L ${stemX} ${slotY - dirY * r} Q ${stemX} ${slotY} ${stemX - r} ${slotY} L ${x + w} ${slotY}`;
      pillX = x + w - PILL_W;
      pillY = slotY - pillH / 2;
    } else {
      const slotY = isBefore ? y - 11 : y + h + 11;
      const stemX = x - 16;
      const r = 6;
      const dirY = isBefore ? -1 : 1;
      pathD = `M ${stemX} ${anchorY} L ${stemX} ${slotY - dirY * r} Q ${stemX} ${slotY} ${stemX + r} ${slotY} L ${x} ${slotY}`;
      pillX = x;
      pillY = slotY - pillH / 2;
    }
  }

  return (
    <ViewportPortal>
      <svg
        aria-hidden="true"
        data-mm-drop-preview={preview.where}
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: 1,
          height: 1,
          overflow: "visible",
          pointerEvents: "none",
          zIndex: 8,
        }}
      >
        <path
          d={pathD}
          fill="none"
          stroke={PREVIEW_BLUE}
          strokeWidth={2}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <rect
          x={pillX}
          y={pillY}
          width={PILL_W}
          height={pillH}
          rx={pillH / 2}
          fill={PREVIEW_BLUE}
        />
      </svg>
    </ViewportPortal>
  );
}

/** A slim bottom status bar — visible topic count, current selection size, live zoom % (read from the
 *  React Flow store, so it tracks pan/zoom), and the Map/Outline/Board view switcher. Canvas-only,
 *  like the minimap. */

// `label` is a getter: a plain `label: t("…")` here resolves ONCE at import and never follows a later
// `setLocale`. `id` (the React key / active-view state) stays a plain literal.
const VIEWS: { id: "map" | "outline" | "board"; label: string }[] = [
  {
    id: "map",
    get label() {
      return t("toolbar.map");
    },
  },
  {
    id: "outline",
    get label() {
      return t("panel.outline");
    },
  },
  {
    id: "board",
    get label() {
      return t("panel.board");
    },
  },
];

/** The Map/Outline/Board segmented control — MindManager's status-bar view buttons make these three
 *  shipped projections one-click peers instead of leaving Board buried in the Panels menu. */
function ViewSwitcher({
  active,
  onSet,
}: {
  active: "map" | "outline" | "board";
  onSet: (view: "map" | "outline" | "board") => void;
}) {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a toolbar-style button group, not a form <fieldset>.
    <div
      role="group"
      aria-label={t("canvas.switchView")}
      style={{
        display: "flex",
        gap: 2,
        border: "1px solid var(--ed-border)",
        borderRadius: 5,
        padding: 1,
      }}
    >
      {VIEWS.map((v) => {
        const isActive = active === v.id;
        return (
          <button
            key={v.id}
            type="button"
            aria-pressed={isActive}
            title={t("canvas.switchToView", { view: v.label })}
            onClick={() => onSet(v.id)}
            style={{
              border: "none",
              borderRadius: 4,
              cursor: "pointer",
              font: "inherit",
              fontWeight: isActive ? 600 : 400,
              padding: "1px 7px",
              background: isActive ? "var(--ed-accent)" : "transparent",
              color: isActive ? "#fff" : "inherit",
            }}
          >
            {v.label}
          </button>
        );
      })}
    </div>
  );
}

export function StatusBar({
  topics,
  selected,
  activeView,
  onSetView,
  compact = false,
  zoom: zoomActions,
}: {
  topics: number;
  selected: number;
  /** The active Map/Outline/Board projection; the switcher renders only when both this and
   *  `onSetView` are given (a caller can opt out of the switcher entirely). */
  activeView?: "map" | "outline" | "board";
  onSetView?: (view: "map" | "outline" | "board") => void;
  /** Phone: keep just the view switcher + zoom menu (counts are in the Info panel's statistics). */
  compact?: boolean;
  /** The zoom controls + % menu (slider, −/+, fit map, reset, minimap). */
  zoom?: ZoomMenuActions;
}) {
  const zoom = useStore((s) => s.transform[2]);
  const pctNum = Math.round(zoom * 100);
  const pct = `${pctNum}%`;
  const sliderVal = Math.max(20, Math.min(300, pctNum));
  return (
    // Docked MindManager-style bottom status bar: sits below the canvas flex box so it never
    // floats over or obscures bottom branches.
    <footer className="mm-statusbar nodrag nopan">
      <div className="mm-statusbar-group">
        {onSetView && activeView ? <ViewSwitcher active={activeView} onSet={onSetView} /> : null}
        {compact ? null : (
          <span className="mm-statusbar-meta">{t("canvas.topicCount", { n: topics })}</span>
        )}
        {compact || selected === 0 ? null : (
          <span className="mm-statusbar-meta">{t("canvas.selectedCount", { n: selected })}</span>
        )}
      </div>
      <div className="mm-statusbar-group">
        {zoomActions ? (
          <>
            {compact ? null : (
              <>
                <button
                  type="button"
                  className="mm-zoom-btn"
                  title={t("cmd.fit")}
                  aria-label={t("cmd.fit")}
                  onClick={zoomActions.fitMap}
                >
                  <span aria-hidden="true">⊡</span>
                </button>
                <button
                  type="button"
                  className="mm-zoom-btn"
                  title={t("canvas.zoomOut")}
                  aria-label={t("canvas.zoomOut")}
                  onClick={zoomActions.zoomOut}
                >
                  <span aria-hidden="true">−</span>
                </button>
                {zoomActions.setZoom ? (
                  <input
                    type="range"
                    className="mm-zoom-slider"
                    min={20}
                    max={300}
                    step={5}
                    value={sliderVal}
                    aria-label={t("canvas.zoomMenu")}
                    title={t("canvas.zoomMenuAt", { pct })}
                    onChange={(e) => zoomActions.setZoom?.(Number(e.target.value) / 100)}
                  />
                ) : null}
                <button
                  type="button"
                  className="mm-zoom-btn"
                  title={t("canvas.zoomIn")}
                  aria-label={t("canvas.zoomIn")}
                  onClick={zoomActions.zoomIn}
                >
                  <span aria-hidden="true">+</span>
                </button>
              </>
            )}
            <ZoomMenu pct={pct} selected={selected} sheet={compact} actions={zoomActions} />
          </>
        ) : (
          <span className="mm-statusbar-meta">{pct}</span>
        )}
      </div>
    </footer>
  );
}

export interface ZoomMenuActions {
  zoomIn: () => void;
  zoomOut: () => void;
  setZoom?: (zoom: number) => void;
  reset: () => void;
  fitMap: () => void;
  fitSelection: () => void;
  minimapOpen: boolean;
  toggleMinimap: () => void;
}

/** The status bar's zoom % as a menu — zoom in/out, 100%, fit map / selection and the minimap toggle,
 *  so the canvas needs no separate +/−/fit stack or minimap button. */
// Keyboard hints on the zoom-menu rows — physical key names, not prose (like FlowMindMap's
// MENU_SHORTCUT); kept in step with keyIntent (Ctrl/⌘ +/−/0) and the Shift+1/2 fit handler.
const ZOOM_KEYS = {
  in: "Ctrl/⌘ +",
  out: "Ctrl/⌘ −",
  reset: "Ctrl/⌘ 0",
  fit: "Shift+1",
  fitSelection: "Shift+2",
};

/** The zoom menu; `sheet` (phone) drops the keyboard hints, which a phone can't use. */
function ZoomMenu({
  pct,
  selected,
  sheet,
  actions,
}: {
  pct: string;
  selected: number;
  sheet: boolean;
  actions: ZoomMenuActions;
}) {
  return (
    <Menu
      trigger={pct}
      triggerClassName="mm-stat-btn"
      triggerTitle={t("canvas.zoomMenu")}
      triggerAriaLabel={t("canvas.zoomMenuAt", { pct })}
      menuAriaLabel={t("canvas.zoomMenu")}
      align="right"
      sheet={sheet}
    >
      <MenuItem
        label={t("canvas.zoomIn")}
        shortcut={sheet ? undefined : ZOOM_KEYS.in}
        closeOnSelect={false}
        onSelect={actions.zoomIn}
      />
      <MenuItem
        label={t("canvas.zoomOut")}
        shortcut={sheet ? undefined : ZOOM_KEYS.out}
        closeOnSelect={false}
        onSelect={actions.zoomOut}
      />
      <MenuItem
        label={t("canvas.pane.resetZoom")}
        shortcut={sheet ? undefined : ZOOM_KEYS.reset}
        onSelect={actions.reset}
      />
      <MenuSeparator />
      <MenuItem
        label={t("cmd.fit")}
        shortcut={sheet ? undefined : ZOOM_KEYS.fit}
        onSelect={actions.fitMap}
      />
      {selected > 0 ? (
        <MenuItem
          label={t("canvas.zoomToFitTheSelection")}
          shortcut={sheet ? undefined : ZOOM_KEYS.fitSelection}
          onSelect={actions.fitSelection}
        />
      ) : null}
      <MenuSeparator />
      <MenuCheckboxItem
        label={t("canvas.showMinimap")}
        checked={actions.minimapOpen}
        trailing=" ✓"
        onSelect={actions.toggleMinimap}
      />
    </Menu>
  );
}

/** The map legend (top-left) — every marker / tag / conditional rule in use with its meaning. Shown
 *  when meta.legend is on; the SVG export draws the same rows (from the shared buildLegend). */
export function LegendPanel({ doc }: { doc: MindMapDoc }) {
  const entries = buildLegend(doc);
  if (entries.length === 0) return null;
  return (
    <Panel position="top-left">
      <div
        className="nodrag nopan"
        style={{
          font: "11px system-ui, sans-serif",
          padding: "6px 9px",
          borderRadius: 6,
          border: `1px solid ${colors.menu.border}`,
          background: `var(--mm-node-bg, ${colors.menu.fallbackBg})`,
          color: `var(--mm-color, ${colors.menu.fallbackColor})`,
          maxWidth: 220,
          boxShadow: "0 1px 3px #0002",
        }}
      >
        <div style={{ fontWeight: 600, marginBottom: 4, opacity: 0.7 }}>{t("toolbar.legend")}</div>
        {entries.map((e, i) => (
          <div
            key={`${e.kind}:${e.label}:${i}`}
            style={{ display: "flex", alignItems: "center", gap: 6, padding: "1px 0" }}
          >
            {e.kind === "marker" && e.icon ? (
              markerImage(e.icon) ? (
                <img src={markerImage(e.icon) as string} alt="" width={13} height={13} />
              ) : (
                <span style={{ width: 13, textAlign: "center" }}>{e.icon}</span>
              )
            ) : (
              <span
                style={{
                  width: 11,
                  height: 11,
                  borderRadius: e.kind === "tag" ? 6 : 2,
                  background: e.color ?? colors.accent,
                  flexShrink: 0,
                }}
              />
            )}
            <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
              {e.label}
            </span>
          </div>
        ))}
      </div>
    </Panel>
  );
}

/** The minimap, when open. Its show/hide toggle lives in the status bar's zoom menu. */
export function MinimapPanel({ open }: { open: boolean }) {
  if (!open) return null;
  return (
    <MiniMap
      pannable
      zoomable
      nodeColor={(node) => (node.data as TopicNode["data"])?.branchColor ?? "#bbb"}
      nodeStrokeWidth={3}
      style={{ marginBottom: 10 }}
    />
  );
}
