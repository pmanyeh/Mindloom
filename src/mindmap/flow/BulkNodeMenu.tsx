import { useState } from "react";
import { t } from "../../i18n/registry";
import "./messages";
import { MenuItem, MenuLabel, MenuSeparator } from "../../design/primitives";
import { MARKER_PALETTE, markerImage } from "../../icons";
import type { MindMapDoc } from "../../model/types";
import { PRIORITY_LEVELS, priorityLabel } from "../../priority";
import {
  bulkToggleIconAny,
  bulkToggleTagAny,
  collectAllTags,
  groupSummaryNodes,
} from "./calloutTree";
import { type OpResult, applyAcrossIds, groupNodes, setBranchColor, setPriority } from "./ops";

// The right-click menu shown when several topics are selected (the bulk path) — previously impossible
// because right-click collapsed the selection to one node. It does the op-wiring itself (given the live
// `ids`, a doc getter, and `apply`) so the whole bulk surface is exercised by its own test rather than
// needing a driven React-Flow multi-selection (which jsdom can't reproduce). Must render inside a
// <ContextMenu> (the MenuItem rows read its context).

const BRANCH_COLOURS = ["#c2701a", "#3f6fb0", "#1b8a5e", "#b23b6a", "#8a6d2f", "#6a5acd"];

/** Reusable inline Tags section for single-node and multi-select right-click context menus:
 *  renders existing map tags as quick-toggle chips PLUS an inline input to create a brand-new tag. */
export function MenuTagsSection({
  ids,
  getDoc,
  apply,
  activeTags,
}: {
  ids: string[];
  getDoc: () => MindMapDoc;
  apply: (result: OpResult) => void;
  activeTags?: string[];
}) {
  const [draft, setDraft] = useState("");
  const mapTags = collectAllTags(getDoc());
  const commit = () => {
    const clean = draft.trim().replace(/^#+/, "");
    if (!clean) return;
    apply(bulkToggleTagAny(getDoc(), ids, clean));
    setDraft("");
  };
  return (
    <>
      <MenuLabel>{t("common.tags")}</MenuLabel>
      {mapTags.length > 0 ? (
        <div className="mm-menu-row">
          {mapTags.map((tag) => {
            const on = (activeTags ?? []).some((x) => x.toLowerCase() === tag.toLowerCase());
            return (
              <button
                key={tag}
                type="button"
                className="mm-menu-chip"
                aria-pressed={on}
                aria-label={
                  on ? t("canvas.removeTagNamed", { tag }) : t("canvas.addTagNamed", { tag })
                }
                data-on={on || undefined}
                onClick={() => apply(bulkToggleTagAny(getDoc(), ids, tag))}
              >
                #{tag}
              </button>
            );
          })}
        </div>
      ) : null}
      <div className="mm-menu-row" style={{ flexWrap: "nowrap", gap: 4 }}>
        <input
          type="text"
          className="mm-input"
          value={draft}
          placeholder={t("panel.addATagPlaceholder")}
          aria-label={t("common.addTag")}
          onChange={(e) => setDraft(e.target.value)}
          onClick={(e) => e.stopPropagation()}
          onKeyDown={(e) => {
            if (e.key === "Escape") return;
            e.stopPropagation();
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            }
          }}
          style={{ flex: 1, minWidth: 0, height: 26, fontSize: 12, padding: "0 7px" }}
        />
        <button
          type="button"
          className="mm-menu-chip"
          aria-label={t("common.addTag")}
          onClick={(e) => {
            e.stopPropagation();
            commit();
          }}
        >
          ＋
        </button>
      </div>
    </>
  );
}

export interface BulkNodeMenuProps {
  /** The selected node ids (≥2). */
  ids: string[];
  /** Read the live doc at click time. */
  getDoc: () => MindMapDoc;
  /** Commit an op result (records one undo step). */
  apply: (result: OpResult) => void;
  /** Delete the whole selection (kept as a callback — it's the canvas's undo-toast path, not a pure op). */
  onDelete: () => void;
  /** Copy the selected branches to the branch clipboard. */
  onCopy?: () => void;
  /** Cut the selected branches (copy + delete in one undo step). */
  onCut?: () => void;
}

export function BulkNodeMenu({ ids, getDoc, apply, onDelete, onCopy, onCut }: BulkNodeMenuProps) {
  const across = (op: (d: MindMapDoc, id: string) => OpResult) =>
    apply(applyAcrossIds(getDoc(), ids, op));
  return (
    <>
      <MenuLabel>{t("canvas.bulk.selectedCount", { n: ids.length })}</MenuLabel>
      {onCut ? (
        <MenuItem label={t("canvas.bulk.cutTopics", { n: ids.length })} onSelect={onCut} />
      ) : null}
      {onCopy ? (
        <MenuItem label={t("canvas.bulk.copyTopics", { n: ids.length })} onSelect={onCopy} />
      ) : null}
      <MenuItem
        label={t("canvas.bulk.deleteTopics", { n: ids.length })}
        danger
        onSelect={onDelete}
      />
      <MenuItem
        label={t("canvas.groupInABoundary")}
        onSelect={() => apply(groupNodes(getDoc(), ids))}
      />
      <MenuItem
        label={t("canvas.summarizeSelection")}
        onSelect={() => apply(groupSummaryNodes(getDoc(), ids))}
      />
      <MenuSeparator />
      <MenuLabel>{t("common.markers")}</MenuLabel>
      <div className="mm-menu-row">
        {MARKER_PALETTE.map((m) => (
          <button
            key={m}
            type="button"
            className="mm-menu-chip"
            aria-label={t("canvas.bulk.toggleMarker", { marker: m })}
            onClick={() => apply(bulkToggleIconAny(getDoc(), ids, m))}
          >
            {markerImage(m) ? (
              <img src={markerImage(m) as string} alt={m} width={16} height={16} />
            ) : (
              m
            )}
          </button>
        ))}
      </div>
      <MenuLabel>{t("common.priority")}</MenuLabel>
      <div className="mm-menu-row">
        {PRIORITY_LEVELS.map((p) => (
          <button
            key={p}
            type="button"
            className="mm-menu-chip"
            aria-label={t("canvas.bulk.setPriority", { level: priorityLabel(p) })}
            onClick={() => across((d, i) => setPriority(d, i, p))}
          >
            {priorityLabel(p)}
          </button>
        ))}
        <button
          type="button"
          className="mm-menu-chip"
          aria-label={t("canvas.clearPriorityOnTheSelection")}
          onClick={() => across((d, i) => setPriority(d, i, undefined))}
        >
          {t("common.none")}
        </button>
      </div>
      <MenuTagsSection ids={ids} getDoc={getDoc} apply={apply} />
      <MenuLabel>{t("common.branchColour")}</MenuLabel>
      <div className="mm-menu-row">
        {BRANCH_COLOURS.map((c) => (
          <button
            key={c}
            type="button"
            className="mm-menu-chip"
            aria-label={t("canvas.bulk.branchColour", { colour: c })}
            onClick={() => across((d, i) => setBranchColor(d, i, c))}
            style={{ background: c, width: 18, height: 18, padding: 0 }}
          />
        ))}
        <button
          type="button"
          className="mm-menu-chip"
          aria-label={t("canvas.defaultBranchColourOnThe")}
          onClick={() => across((d, i) => setBranchColor(d, i, ""))}
        >
          {t("panel.default")}
        </button>
      </div>
    </>
  );
}
