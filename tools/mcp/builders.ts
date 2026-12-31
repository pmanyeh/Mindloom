// Structured mind map builders & LLM-friendly projections for Mindloom Local MCP Server.
// Reuses `src/model/types.ts`, `src/model/normalize.ts`, `src/io/pasteOutline.ts`,
// `src/io/pasteTable.ts`, `src/io/urlSafety.ts`, and `src/stats.ts`.
import { randomUUID } from "node:crypto";
import { parseOutline } from "../../src/io/pasteOutline";
import { parseTable, tableToForest } from "../../src/io/pasteTable";
import { isDangerousUrl } from "../../src/io/urlSafety";
import { normalizeDoc } from "../../src/model/normalize";
import type {
  Boundary,
  Callout,
  CrossLink,
  MapNode,
  MindMapDoc,
  NodeStyle,
  RelationshipType,
  Summary,
  TaskInfo,
  TopicSpacing,
} from "../../src/model/types";
import { type MapStats, mapStats } from "../../src/stats";

export interface CalloutInput {
  id?: string;
  text: string;
  dx?: number;
  dy?: number;
  color?: string;
  note?: string;
  tags?: string[];
  icons?: string[];
  hyperlink?: string;
  hyperlinks?: string[];
  task?: TaskInfo;
  style?: NodeStyle;
  side?: "left" | "right";
  collapsed?: boolean;
  children?: NodeInput[];
  callouts?: CalloutInput[];
}

export interface NodeInput {
  id?: string;
  topic: string;
  note?: string;
  tags?: string[];
  icons?: string[];
  hyperlink?: string;
  hyperlinks?: string[];
  task?: TaskInfo;
  style?: NodeStyle;
  branchColor?: string;
  lineDash?: "solid" | "dashed" | "dotted";
  side?: "left" | "right";
  collapsed?: boolean;
  callouts?: CalloutInput[];
  children?: NodeInput[];
}

export interface LinkInput {
  id?: string;
  from: string;
  to: string;
  label?: string;
  arrow?: CrossLink["arrow"];
  color?: string;
  width?: number;
  dash?: CrossLink["dash"];
  type?: RelationshipType;
}

export interface BoundaryInput {
  id?: string;
  nodeIds: string[];
  label?: string;
  color?: string;
  shape?: Boundary["shape"];
  dash?: Boundary["dash"];
}

export interface SummaryInput {
  id?: string;
  nodeIds: string[];
  label?: string;
  color?: string;
}

export interface TableColumnMap {
  note?: string[];
  tags?: string;
  hyperlink?: string;
  resources?: string;
  start?: string;
  due?: string;
  durationDays?: string;
  priority?: string;
  progress?: string;
  icons?: string;
  branchColor?: string;
  callout?: string;
}

export interface TableBuildInput {
  /** Raw TSV or CSV text (with header row). */
  text?: string;
  /** Explicit column headers (used with `rows`). */
  headers?: string[];
  /** Explicit 2D table rows (first row is headers when `headers` is omitted). */
  rows?: string[][];
  /** Array of keyed objects (e.g. from JSON / spreadsheet export). */
  records?: Record<string, unknown>[];
  /** Ordered column names forming the nested hierarchy (e.g. ["Category", "Page", "Feature"]). */
  hierarchyColumns?: string[];
  /** Optional explicit mapping from semantic node fields to column names. */
  columnMap?: TableColumnMap;
}

function allocId(preferred: string | undefined, prefix: string, seen: Set<string>): string {
  const clean = typeof preferred === "string" ? preferred.trim() : "";
  if (clean && !seen.has(clean)) {
    seen.add(clean);
    return clean;
  }
  let candidate = `${prefix}-${randomUUID().slice(0, 8)}`;
  while (seen.has(candidate)) {
    candidate = `${prefix}-${randomUUID().slice(0, 8)}`;
  }
  seen.add(candidate);
  return candidate;
}

export function collectExistingIds(doc: MindMapDoc): Set<string> {
  const ids = new Set<string>();
  const walkCallouts = (list: Callout[] | undefined) => {
    for (const c of list ?? []) {
      ids.add(c.id);
      for (const ch of c.children ?? []) walkNode(ch);
      walkCallouts(c.callouts);
    }
  };
  const walkNode = (n: MapNode) => {
    ids.add(n.id);
    for (const ch of n.children) walkNode(ch);
    walkCallouts(n.callouts);
  };
  walkNode(doc.root);
  for (const f of doc.floatingTopics ?? []) walkNode(f);
  return ids;
}

export function sanitizeTaskInput(raw: TaskInfo | undefined): TaskInfo | undefined {
  if (!raw || typeof raw !== "object") return undefined;
  const out: TaskInfo = {};
  if (typeof raw.start === "string" && raw.start.trim()) out.start = raw.start.trim();
  if (typeof raw.due === "string" && raw.due.trim()) out.due = raw.due.trim();
  if (
    typeof raw.durationDays === "number" &&
    Number.isFinite(raw.durationDays) &&
    raw.durationDays >= 0
  ) {
    out.durationDays = Math.round(raw.durationDays * 100) / 100;
  }
  if (typeof raw.progress === "number" && Number.isFinite(raw.progress)) {
    const p = raw.progress > 1 && raw.progress <= 100 ? raw.progress / 100 : raw.progress;
    out.progress = Math.max(0, Math.min(1, p));
  }
  if (typeof raw.priority === "number" && Number.isFinite(raw.priority)) {
    const pri = Math.round(raw.priority);
    if (pri >= 1 && pri <= 9) out.priority = pri;
  }
  if (Array.isArray(raw.resources)) {
    const cleaned = raw.resources
      .map((r) => (typeof r === "string" ? r.trim() : ""))
      .filter(Boolean);
    if (cleaned.length > 0) out.resources = [...new Set(cleaned)];
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function cleanStringList(list: readonly string[] | undefined): string[] | undefined {
  if (!Array.isArray(list)) return undefined;
  const cleaned = list.map((s) => (typeof s === "string" ? s.trim() : "")).filter(Boolean);
  return cleaned.length > 0 ? [...new Set(cleaned)] : undefined;
}

function cleanSafeUrl(url: string | undefined): string | undefined {
  if (typeof url !== "string") return undefined;
  const trimmed = url.trim();
  if (!trimmed || isDangerousUrl(trimmed)) return undefined;
  return trimmed;
}

function cleanSafeUrls(
  urls: readonly string[] | undefined,
  primary?: string,
): string[] | undefined {
  if (!Array.isArray(urls)) return undefined;
  const out: string[] = [];
  for (const raw of urls) {
    const u = cleanSafeUrl(raw);
    if (u && u !== primary && !out.includes(u)) out.push(u);
  }
  return out.length > 0 ? out : undefined;
}

export function buildCalloutFromInput(
  input: CalloutInput,
  seenIds: Set<string>,
  now: number,
  index = 0,
): Callout {
  const id = allocId(input.id, "c", seenIds);
  const primaryLink = cleanSafeUrl(input.hyperlink);
  const extraLinks = cleanSafeUrls(input.hyperlinks, primaryLink);
  const callout: Callout = {
    id,
    text: typeof input.text === "string" ? input.text : "",
    dx: typeof input.dx === "number" && Number.isFinite(input.dx) ? input.dx : 36 + index * 20,
    dy: typeof input.dy === "number" && Number.isFinite(input.dy) ? input.dy : -44 - index * 18,
  };
  if (typeof input.color === "string" && input.color.trim()) callout.color = input.color.trim();
  if (typeof input.note === "string" && input.note.trim()) callout.note = input.note;
  if (primaryLink) callout.hyperlink = primaryLink;
  if (extraLinks) callout.hyperlinks = extraLinks;
  const tags = cleanStringList(input.tags);
  if (tags) callout.tags = tags;
  const icons = cleanStringList(input.icons);
  if (icons) callout.icons = icons;
  const task = sanitizeTaskInput(input.task);
  if (task) callout.task = task;
  if (input.style && typeof input.style === "object" && Object.keys(input.style).length > 0) {
    callout.style = { ...input.style };
  }
  if (input.side === "left" || input.side === "right") callout.side = input.side;
  if (input.collapsed) callout.collapsed = true;
  if (Array.isArray(input.children) && input.children.length > 0) {
    callout.children = input.children.map((ch) => buildNodeFromInput(ch, seenIds, now));
  }
  if (Array.isArray(input.callouts) && input.callouts.length > 0) {
    callout.callouts = input.callouts.map((c, i) => buildCalloutFromInput(c, seenIds, now, i));
  }
  return callout;
}

export function buildNodeFromInput(
  input: NodeInput,
  seenIds: Set<string>,
  now: number,
  isRoot = false,
): MapNode {
  const id = allocId(input.id ?? (isRoot ? "root" : undefined), "n", seenIds);
  const primaryLink = cleanSafeUrl(input.hyperlink);
  const extraLinks = cleanSafeUrls(input.hyperlinks, primaryLink);
  const node: MapNode = {
    id,
    topic: typeof input.topic === "string" ? input.topic : "",
    children: Array.isArray(input.children)
      ? input.children.map((ch) => buildNodeFromInput(ch, seenIds, now))
      : [],
    createdAt: now,
    modifiedAt: now,
  };
  if (typeof input.note === "string" && input.note.trim()) node.note = input.note;
  if (primaryLink) node.hyperlink = primaryLink;
  if (extraLinks) node.hyperlinks = extraLinks;
  const tags = cleanStringList(input.tags);
  if (tags) node.tags = tags;
  const icons = cleanStringList(input.icons);
  if (icons) node.icons = icons;
  const task = sanitizeTaskInput(input.task);
  if (task) node.task = task;
  if (input.style && typeof input.style === "object" && Object.keys(input.style).length > 0) {
    node.style = { ...input.style };
  }
  if (typeof input.branchColor === "string" && input.branchColor.trim()) {
    node.branchColor = input.branchColor.trim();
  }
  if (input.lineDash === "solid" || input.lineDash === "dashed" || input.lineDash === "dotted") {
    node.lineDash = input.lineDash;
  }
  if (input.side === "left" || input.side === "right") node.side = input.side;
  if (input.collapsed) node.collapsed = true;
  if (Array.isArray(input.callouts) && input.callouts.length > 0) {
    node.callouts = input.callouts.map((c, i) => buildCalloutFromInput(c, seenIds, now, i));
  }
  return node;
}

function reIdSubtree(nodes: MapNode[], seenIds: Set<string>, now: number): MapNode[] {
  return nodes.map((n) => ({
    ...n,
    id: allocId(undefined, "n", seenIds),
    createdAt: now,
    modifiedAt: now,
    children: reIdSubtree(n.children, seenIds, now),
  }));
}

/** Parse RFC-4180-ish CSV or TSV text into rows (supporting quoted commas/tabs). */
function parseDelimitedText(text: string): string[][] {
  const trimmed = text.trim();
  if (!trimmed) return [];
  const firstLine = trimmed.split(/\r?\n/)[0] ?? "";
  const delim = firstLine.includes("\t") ? "\t" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let inQuotes = false;

  for (let i = 0; i < trimmed.length; i++) {
    const ch = trimmed[i];
    if (inQuotes) {
      if (ch === '"' && trimmed[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        cell += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delim) {
      row.push(cell.trim());
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && trimmed[i + 1] === "\n") i++;
      row.push(cell.trim());
      if (row.some((c) => c.length > 0)) rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += ch;
    }
  }
  row.push(cell.trim());
  if (row.some((c) => c.length > 0)) rows.push(row);
  return rows;
}

function parseNumberish(raw: string): number | undefined {
  const cleaned = raw.replace(/[%天d\s,]/gi, "").trim();
  if (!cleaned) return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : undefined;
}

function parseProgressish(raw: string): number | undefined {
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  if (trimmed.endsWith("%")) {
    const n = Number(trimmed.slice(0, -1).trim());
    return Number.isFinite(n) ? Math.max(0, Math.min(1, n / 100)) : undefined;
  }
  const n = Number(trimmed);
  if (!Number.isFinite(n)) return undefined;
  return n > 1 && n <= 100 ? Math.min(1, n / 100) : Math.max(0, Math.min(1, n));
}

function parsePriorityish(raw: string): number | undefined {
  const m = raw.trim().match(/^p?([1-9])$/i);
  if (m) return Number(m[1]);
  const lower = raw.trim().toLowerCase();
  if (lower === "high" || lower === "高") return 1;
  if (lower === "medium" || lower === "中") return 2;
  if (lower === "low" || lower === "低") return 3;
  return undefined;
}

function splitListCell(raw: string): string[] {
  return raw
    .split(/[,;，、]\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}

/** Auto-detect semantic column role from header name (English + Traditional Chinese). */
function detectFieldRole(
  header: string,
  columnMap?: TableColumnMap,
):
  | "note"
  | "tags"
  | "hyperlink"
  | "resources"
  | "start"
  | "due"
  | "durationDays"
  | "priority"
  | "progress"
  | "icons"
  | "branchColor"
  | "callout"
  | "extraNote" {
  const h = header.trim();
  const hl = h.toLowerCase();
  if (columnMap) {
    if (columnMap.tags?.toLowerCase() === hl) return "tags";
    if (columnMap.hyperlink?.toLowerCase() === hl) return "hyperlink";
    if (columnMap.resources?.toLowerCase() === hl) return "resources";
    if (columnMap.start?.toLowerCase() === hl) return "start";
    if (columnMap.due?.toLowerCase() === hl) return "due";
    if (columnMap.durationDays?.toLowerCase() === hl) return "durationDays";
    if (columnMap.priority?.toLowerCase() === hl) return "priority";
    if (columnMap.progress?.toLowerCase() === hl) return "progress";
    if (columnMap.icons?.toLowerCase() === hl) return "icons";
    if (columnMap.branchColor?.toLowerCase() === hl) return "branchColor";
    if (columnMap.callout?.toLowerCase() === hl) return "callout";
    if (columnMap.note?.some((n) => n.toLowerCase() === hl)) return "note";
  }
  if (/^(notes?|description|detail|details|備註|說明|描述)$/i.test(h)) return "note";
  if (/^(tags?|labels?|標籤|分類標籤)$/i.test(h)) return "tags";
  if (/^(url|link|hyperlink|href|網址|連結|超連結)$/i.test(h)) return "hyperlink";
  if (/^(owner|owners|assignee|assignees|resource|resources|負責人|資源|窗口)$/i.test(h))
    return "resources";
  if (/^(start|start[_\s-]?date|開始|開始日|開始日期)$/i.test(h)) return "start";
  if (/^(due|due[_\s-]?date|deadline|end[_\s-]?date|截止|截止日|截止日期|到期日)$/i.test(h))
    return "due";
  if (/^(duration|duration[_\s-]?days?|days|工期|天數)$/i.test(h)) return "durationDays";
  if (/^(priority|prio|優先|優先級|優先順序)$/i.test(h)) return "priority";
  if (/^(progress|completion|percent|進度|完成度)$/i.test(h)) return "progress";
  if (/^(icons?|markers?|標記|圖示)$/i.test(h)) return "icons";
  if (/^(branch[_\s-]?color|color|顏色|分支色)$/i.test(h)) return "branchColor";
  if (/^(callout|callouts|標註|標註氣泡)$/i.test(h)) return "callout";
  return "extraNote";
}

function applyRowMetadata(
  target: MapNode,
  headers: string[],
  row: string[],
  skipIndices: Set<number>,
  columnMap: TableColumnMap | undefined,
  seenIds: Set<string>,
  now: number,
): void {
  const noteLines: string[] = target.note ? [target.note] : [];
  for (let i = 0; i < headers.length; i++) {
    if (skipIndices.has(i)) continue;
    const val = (row[i] ?? "").trim();
    if (!val) continue;
    const header = headers[i];
    const role = detectFieldRole(header, columnMap);
    switch (role) {
      case "note":
        noteLines.push(val);
        break;
      case "tags": {
        const next = splitListCell(val);
        if (next.length) target.tags = [...new Set([...(target.tags ?? []), ...next])];
        break;
      }
      case "hyperlink": {
        const safe = cleanSafeUrl(val);
        if (safe) {
          if (!target.hyperlink) target.hyperlink = safe;
          else if (target.hyperlink !== safe) {
            target.hyperlinks = [...new Set([...(target.hyperlinks ?? []), safe])];
          }
        }
        break;
      }
      case "resources": {
        const next = splitListCell(val);
        if (next.length) {
          target.task = {
            ...target.task,
            resources: [...new Set([...(target.task?.resources ?? []), ...next])],
          };
        }
        break;
      }
      case "start":
        target.task = { ...target.task, start: val };
        break;
      case "due":
        target.task = { ...target.task, due: val };
        break;
      case "durationDays": {
        const d = parseNumberish(val);
        if (d !== undefined && d >= 0) target.task = { ...target.task, durationDays: d };
        break;
      }
      case "priority": {
        const p = parsePriorityish(val);
        if (p !== undefined) target.task = { ...target.task, priority: p };
        break;
      }
      case "progress": {
        const p = parseProgressish(val);
        if (p !== undefined) target.task = { ...target.task, progress: p };
        break;
      }
      case "icons": {
        const next = splitListCell(val);
        if (next.length) target.icons = [...new Set([...(target.icons ?? []), ...next])];
        break;
      }
      case "branchColor":
        if (/^#[0-9a-f]{3,8}$/i.test(val)) target.branchColor = val;
        break;
      case "callout": {
        const c = buildCalloutFromInput({ text: val }, seenIds, now, target.callouts?.length ?? 0);
        target.callouts = [...(target.callouts ?? []), c];
        break;
      }
      default:
        noteLines.push(`${header}: ${val}`);
        break;
    }
  }
  if (noteLines.length > 0) {
    target.note = [...new Set(noteLines)].join("\n");
  }
}

/** Build a forest of MapNodes from tabular input (supports multi-column hierarchy or flat rows). */
export function buildForestFromTable(
  input: TableBuildInput,
  seenIds: Set<string>,
  now: number,
): MapNode[] {
  let headers: string[] = [];
  let dataRows: string[][] = [];

  if (Array.isArray(input.records) && input.records.length > 0) {
    const keySet = new Set<string>();
    for (const rec of input.records) {
      for (const k of Object.keys(rec)) keySet.add(k);
    }
    headers = [...keySet];
    dataRows = input.records.map((rec) =>
      headers.map((k) => {
        const v = rec[k];
        if (Array.isArray(v)) return v.map(String).join(", ");
        return v === undefined || v === null ? "" : String(v).trim();
      }),
    );
  } else if (Array.isArray(input.rows) && input.rows.length > 0) {
    if (Array.isArray(input.headers) && input.headers.length > 0) {
      headers = input.headers.map((h) => h.trim());
      dataRows = input.rows.map((r) => r.map((c) => String(c ?? "").trim()));
    } else {
      headers = input.rows[0].map((h) => String(h ?? "").trim());
      dataRows = input.rows.slice(1).map((r) => r.map((c) => String(c ?? "").trim()));
    }
  } else if (typeof input.text === "string" && input.text.trim()) {
    // Prefer Mindloom's existing `parseTable` when no hierarchyColumns are requested and simple TSV/CSV suffices.
    if (!input.hierarchyColumns?.length) {
      const parsed = parseTable(input.text);
      if (parsed) {
        return reIdSubtree(tableToForest(parsed), seenIds, now);
      }
    }
    const allRows = parseDelimitedText(input.text);
    if (allRows.length < 2) {
      throw new Error("Table text must include at least a header row and one data row.");
    }
    headers = allRows[0];
    dataRows = allRows.slice(1);
  } else {
    throw new Error("Table input must provide `records`, `rows`, or `text`.");
  }

  // If no hierarchyColumns specified, check if headers match standard flat table or single-topic column.
  const hierCols =
    input.hierarchyColumns && input.hierarchyColumns.length > 0
      ? input.hierarchyColumns
      : [headers[0]];

  const hierIndices: number[] = [];
  for (const colName of hierCols) {
    const idx = headers.findIndex((h) => h.toLowerCase() === colName.trim().toLowerCase());
    if (idx < 0) {
      throw new Error(
        `Hierarchy column "${colName}" not found in table headers: [${headers.join(", ")}].`,
      );
    }
    hierIndices.push(idx);
  }
  const skipSet = new Set(hierIndices);

  const forest: MapNode[] = [];
  for (const row of dataRows) {
    let siblings = forest;
    let current: MapNode | null = null;
    for (const colIdx of hierIndices) {
      const label = (row[colIdx] ?? "").trim();
      if (!label) continue;
      let existing = siblings.find((n) => n.topic === label);
      if (!existing) {
        existing = {
          id: allocId(undefined, "n", seenIds),
          topic: label,
          children: [],
          createdAt: now,
          modifiedAt: now,
        };
        siblings.push(existing);
      }
      current = existing;
      siblings = existing.children;
    }
    if (current) {
      applyRowMetadata(current, headers, row, skipSet, input.columnMap, seenIds, now);
    }
  }
  return forest;
}

export interface CreateDocInput {
  title?: string;
  tree?: NodeInput;
  outline?: string;
  table?: TableBuildInput;
  floatingTopics?: NodeInput[];
  links?: LinkInput[];
  boundaries?: BoundaryInput[];
  summaries?: SummaryInput[];
  theme?: string;
  connectorStyle?: "organic" | "curved" | "elbow" | "straight";
  topicSpacing?: TopicSpacing;
}

/** Build a complete, normalized `MindMapDoc` from `tree`, `outline`, or `table` input. */
export function buildDocFromCreateInput(input: CreateDocInput): MindMapDoc {
  const modes = [
    input.tree ? "tree" : null,
    input.outline ? "outline" : null,
    input.table ? "table" : null,
  ].filter(Boolean);
  if (modes.length !== 1) {
    throw new Error(
      `Provide exactly one of "tree", "outline", or "table" (received: ${modes.length ? modes.join(", ") : "none"}).`,
    );
  }

  const now = Date.now();
  const seenIds = new Set<string>();
  let root: MapNode;

  if (input.tree) {
    root = buildNodeFromInput(input.tree, seenIds, now, true);
  } else if (input.outline) {
    const parsed = parseOutline(input.outline);
    if (parsed.length === 0) {
      throw new Error("Outline input produced no topics.");
    }
    if (
      parsed.length === 1 &&
      (!input.title?.trim() || parsed[0].topic.trim() === input.title.trim())
    ) {
      const [single] = reIdSubtree(parsed, seenIds, now);
      root = { ...single, id: "root" };
      seenIds.add("root");
    } else {
      seenIds.add("root");
      root = {
        id: "root",
        topic: input.title?.trim() || "Untitled Map",
        children: reIdSubtree(parsed, seenIds, now),
        createdAt: now,
        modifiedAt: now,
      };
    }
  } else {
    seenIds.add("root");
    const forest = buildForestFromTable(input.table as TableBuildInput, seenIds, now);
    if (forest.length === 0) {
      throw new Error("Table input produced no topics.");
    }
    root = {
      id: "root",
      topic: input.title?.trim() || "Untitled Map",
      children: forest,
      createdAt: now,
      modifiedAt: now,
    };
  }

  const floatingTopics = input.floatingTopics?.length
    ? input.floatingTopics.map((f) => buildNodeFromInput(f, seenIds, now))
    : undefined;

  const links: CrossLink[] | undefined = input.links?.length
    ? input.links
        .filter(
          (l) => l.from && l.to && l.from !== l.to && seenIds.has(l.from) && seenIds.has(l.to),
        )
        .map((l) => ({
          id: allocId(l.id, "rel", seenIds),
          from: l.from,
          to: l.to,
          ...(l.label ? { label: l.label } : {}),
          ...(l.arrow ? { arrow: l.arrow } : {}),
          ...(l.color ? { color: l.color } : {}),
          ...(typeof l.width === "number" ? { width: l.width } : {}),
          ...(l.dash ? { dash: l.dash } : {}),
          ...(l.type ? { type: l.type } : {}),
        }))
    : undefined;

  const boundaries: Boundary[] | undefined = input.boundaries?.length
    ? input.boundaries
        .map((b) => ({
          ...b,
          nodeIds: b.nodeIds.filter((id) => seenIds.has(id)),
        }))
        .filter((b) => b.nodeIds.length > 0)
        .map((b) => ({
          id: allocId(b.id, "bnd", seenIds),
          nodeIds: [...new Set(b.nodeIds)],
          ...(b.label ? { label: b.label } : {}),
          ...(b.color ? { color: b.color } : {}),
          ...(b.shape ? { shape: b.shape } : {}),
          ...(b.dash ? { dash: b.dash } : {}),
        }))
    : undefined;

  const summaries: Summary[] | undefined = input.summaries?.length
    ? input.summaries
        .map((s) => ({
          ...s,
          nodeIds: s.nodeIds.filter((id) => seenIds.has(id)),
        }))
        .filter((s) => s.nodeIds.length > 0)
        .map((s) => ({
          id: allocId(s.id, "sum", seenIds),
          nodeIds: [...new Set(s.nodeIds)],
          ...(s.label ? { label: s.label } : {}),
          ...(s.color ? { color: s.color } : {}),
        }))
    : undefined;

  const title = input.title?.trim() || root.topic || "Untitled Map";
  const doc: MindMapDoc = {
    schemaVersion: 1,
    id: `map-${randomUUID().slice(0, 8)}`,
    title,
    root,
    ...(floatingTopics ? { floatingTopics } : {}),
    ...(links?.length ? { links } : {}),
    ...(boundaries?.length ? { boundaries } : {}),
    ...(summaries?.length ? { summaries } : {}),
    ...(input.theme ? { theme: input.theme } : {}),
    meta: {
      createdAt: new Date(now).toISOString(),
      updatedAt: now,
      source: "mcp",
      ...(input.connectorStyle ? { connectorStyle: input.connectorStyle } : {}),
      ...(input.topicSpacing ? { topicSpacing: input.topicSpacing } : {}),
    },
  };
  return normalizeDoc(doc);
}

function formatTaskBadge(task: TaskInfo | undefined): string {
  if (!task) return "";
  const parts: string[] = [];
  if (task.priority) parts.push(`P${task.priority}`);
  if (task.progress !== undefined) parts.push(`${Math.round(task.progress * 100)}%`);
  if (task.start) parts.push(`start:${task.start}`);
  if (task.due) parts.push(`due:${task.due}`);
  if (task.durationDays !== undefined) parts.push(`${task.durationDays}d`);
  if (task.resources?.length) parts.push(task.resources.map((r) => `@${r}`).join(","));
  return parts.length ? ` [${parts.join(", ")}]` : "";
}

/** Render a compact, LLM-readable outline with node IDs and metadata badges. */
export function formatMapOutline(
  node: MapNode,
  options: { maxDepth?: number; includeNotes?: boolean } = {},
): string {
  const { maxDepth, includeNotes = false } = options;
  const lines: string[] = [];

  const renderCallouts = (callouts: Callout[] | undefined, depth: number) => {
    for (const c of callouts ?? []) {
      const indent = "  ".repeat(depth);
      const tags = c.tags?.length ? ` {tags: ${c.tags.join(", ")}}` : "";
      const task = formatTaskBadge(c.task);
      lines.push(`${indent}💬 [${c.id}] ${c.text}${tags}${task}`);
      if (includeNotes && c.note?.trim()) {
        lines.push(`${indent}   note: ${c.note.replace(/\s+/g, " ").trim()}`);
      }
      if (c.children?.length) {
        if (maxDepth !== undefined && depth >= maxDepth) {
          lines.push(`${indent}  ... (${c.children.length} more children)`);
        } else {
          for (const ch of c.children) walk(ch, depth + 1);
        }
      }
      if (c.callouts?.length) renderCallouts(c.callouts, depth + 1);
    }
  };

  const walk = (n: MapNode, depth: number) => {
    const indent = "  ".repeat(depth);
    const icons = n.icons?.length ? `${n.icons.join("")} ` : "";
    const tags = n.tags?.length ? ` {tags: ${n.tags.join(", ")}}` : "";
    const link = n.hyperlink ? ` (${n.hyperlink})` : "";
    const task = formatTaskBadge(n.task);
    lines.push(`${indent}- [${n.id}] ${icons}${n.topic}${tags}${task}${link}`);
    if (includeNotes && n.note?.trim()) {
      lines.push(`${indent}  note: ${n.note.replace(/\s+/g, " ").trim()}`);
    }
    if (n.callouts?.length) renderCallouts(n.callouts, depth + 1);
    if (n.children.length > 0) {
      if (maxDepth !== undefined && depth >= maxDepth) {
        lines.push(`${indent}  ... (${n.children.length} more children)`);
      } else {
        for (const ch of n.children) walk(ch, depth + 1);
      }
    }
  };

  walk(node, 0);
  return lines.join("\n");
}

export interface ProjectedNode {
  id: string;
  topic: string;
  note?: string;
  tags?: string[];
  icons?: string[];
  hyperlink?: string;
  hyperlinks?: string[];
  task?: TaskInfo;
  style?: NodeStyle;
  branchColor?: string;
  lineDash?: "solid" | "dashed" | "dotted";
  side?: "left" | "right";
  collapsed?: boolean;
  callouts?: Callout[];
  children: ProjectedNode[];
  truncatedChildrenCount?: number;
}

/** Project a subtree into clean JSON with optional depth pruning for context-window safety. */
export function projectMapTree(
  node: MapNode,
  options: { maxDepth?: number; includeNotes?: boolean } = {},
  depth = 0,
): ProjectedNode {
  const { maxDepth, includeNotes = true } = options;
  const out: ProjectedNode = {
    id: node.id,
    topic: node.topic,
    children: [],
  };
  if (includeNotes && node.note) out.note = node.note;
  if (node.tags?.length) out.tags = node.tags;
  if (node.icons?.length) out.icons = node.icons;
  if (node.hyperlink) out.hyperlink = node.hyperlink;
  if (node.hyperlinks?.length) out.hyperlinks = node.hyperlinks;
  if (node.task) out.task = node.task;
  if (node.style) out.style = node.style;
  if (node.branchColor) out.branchColor = node.branchColor;
  if (node.lineDash) out.lineDash = node.lineDash;
  if (node.side) out.side = node.side;
  if (node.collapsed) out.collapsed = node.collapsed;
  if (node.callouts?.length) out.callouts = node.callouts;

  if (node.children.length > 0) {
    if (maxDepth !== undefined && depth >= maxDepth) {
      out.truncatedChildrenCount = node.children.length;
    } else {
      out.children = node.children.map((ch) => projectMapTree(ch, options, depth + 1));
    }
  }
  return out;
}

/** Build a compact summary of a map (stats + top-level branches + overlay counts). */
export function buildMapSummary(doc: MindMapDoc): {
  id: string;
  title: string;
  theme?: string;
  rootId: string;
  rootTopic: string;
  stats: MapStats;
  topBranches: { id: string; topic: string; childCount: number; side?: "left" | "right" }[];
  floatingTopics: { id: string; topic: string; childCount: number }[];
  overlays: {
    links: { id: string; from: string; to: string; label?: string; type?: RelationshipType }[];
    boundaries: { id: string; nodeIds: string[]; label?: string }[];
    summaries: { id: string; nodeIds: string[]; label?: string }[];
  };
} {
  return {
    id: doc.id,
    title: doc.title,
    ...(doc.theme ? { theme: doc.theme } : {}),
    rootId: doc.root.id,
    rootTopic: doc.root.topic,
    stats: mapStats(doc),
    topBranches: doc.root.children.map((c) => ({
      id: c.id,
      topic: c.topic,
      childCount: c.children.length,
      ...(c.side ? { side: c.side } : {}),
    })),
    floatingTopics: (doc.floatingTopics ?? []).map((f) => ({
      id: f.id,
      topic: f.topic,
      childCount: f.children.length,
    })),
    overlays: {
      links: (doc.links ?? []).map((l) => ({
        id: l.id,
        from: l.from,
        to: l.to,
        ...(l.label ? { label: l.label } : {}),
        ...(l.type ? { type: l.type } : {}),
      })),
      boundaries: (doc.boundaries ?? []).map((b) => ({
        id: b.id,
        nodeIds: b.nodeIds,
        ...(b.label ? { label: b.label } : {}),
      })),
      summaries: (doc.summaries ?? []).map((s) => ({
        id: s.id,
        nodeIds: s.nodeIds,
        ...(s.label ? { label: s.label } : {}),
      })),
    },
  };
}
