// Tool schemas and handlers for the 7 Mindloom Local MCP Server MVP tools:
//   1. create_map    2. read_map      3. search_map    4. add_topics
//   5. update_topic  6. edit_overlays 7. export_map
import { dirname, extname, join } from "node:path";
import type { Locale } from "../../src/i18n/registry";
import { safeFileStem } from "../../src/io/fileName";
import { isDangerousUrl } from "../../src/io/urlSafety";
import {
  addCalloutToTarget,
  addHyperlinkAny,
  addLinkAny,
  addSubtreeInCallout,
  expandBoundariesForNewChildren,
  expandSummariesForNewChildren,
  findNodeOrCalloutAsMapNode,
  groupSummaryNodes,
  locateInCallouts,
  mutateCalloutTarget,
  removeInCallout,
  renameInCallout,
  setDurationAny,
  setIconsAny,
  setResourcesAny,
  toggleCollapseInCallout,
} from "../../src/mindmap/flow/calloutTree";
import {
  addSubtree,
  deleteBoundary,
  deleteLink,
  deleteNode,
  deleteSummary,
  findAnyNode,
  groupNodes,
  mergeStyle,
  reparent,
  setBoundaryColor,
  setBoundaryDash,
  setBoundaryLabel,
  setBoundaryShape,
  setBranchColor,
  setDue,
  setHyperlink,
  setLineDash,
  setLinkLabel,
  setLinkStyle,
  setNodeSide,
  setNote,
  setPriority,
  setProgress,
  setStart,
  setSummaryColor,
  setSummaryLabel,
  setTags,
  setTopic,
  toggleCollapse,
} from "../../src/mindmap/flow/ops";
import { normalizeDoc } from "../../src/model/normalize";
import type {
  Boundary,
  CrossLink,
  MapNode,
  MindMapDoc,
  NodeStyle,
  RelationshipType,
  TopicSpacing,
} from "../../src/model/types";
import { findDocHits } from "../../src/search";
import { mapStats } from "../../src/stats";
import {
  type BoundaryInput,
  type CalloutInput,
  type LinkInput,
  type NodeInput,
  type SummaryInput,
  type TableBuildInput,
  buildCalloutFromInput,
  buildDocFromCreateInput,
  buildMapSummary,
  buildNodeFromInput,
  collectExistingIds,
  formatMapOutline,
  projectMapTree,
} from "./builders";
import {
  type ExportFormat,
  type McpFileContext,
  SUPPORTED_EXPORT_FORMATS,
  atomicWriteFile,
  exportDocToBytes,
  extensionForExportFormat,
  inferExportFormat,
  loadMapFromFile,
  resolveSafePath,
  saveEditedDoc,
} from "./fsSafe";

export interface McpToolDefinition {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export const MCP_TOOLS: readonly McpToolDefinition[] = [
  {
    name: "create_map",
    description:
      "Create a Mindloom mind map from structured JSON tree, Markdown outline, or tabular data (e.g. website architecture sheet or project WBS) and save it as .mindloom (lossless native), .mmap (MindManager), or offline interactive .html. Supports optional `alsoExport` to produce multiple formats in one call.",
    inputSchema: {
      type: "object",
      properties: {
        outputPath: {
          type: "string",
          description:
            "Target file path (recommended: .mindloom for lossless editing; also supports .mmap, .html, .md, .opml, .mmd, .xmind, .tsv).",
        },
        title: { type: "string", description: "Map title (used as root topic for outline/table)." },
        tree: {
          type: "object",
          description:
            "Root node object: { id?, topic, note?, tags?, icons?, hyperlink?, hyperlinks?, task?: { start?, due?, durationDays?, progress?, priority?, resources? }, style?, branchColor?, lineDash?, side?, collapsed?, callouts?, children?: [...] }.",
        },
        outline: {
          type: "string",
          description: "Markdown headings (# / ##) or indented bullet outline text.",
        },
        table: {
          type: "object",
          description:
            "Tabular input: { records? | rows? (+ headers?) | text? (TSV/CSV), hierarchyColumns?: string[], columnMap?: { note?, tags?, hyperlink?, resources?, start?, due?, durationDays?, priority?, progress?, icons?, branchColor?, callout? } }.",
        },
        floatingTopics: { type: "array", items: { type: "object" } },
        links: {
          type: "array",
          description:
            "Cross-topic relationship arrows: [{ from, to, label?, arrow?, color?, dash?, type? }].",
          items: { type: "object" },
        },
        boundaries: {
          type: "array",
          description:
            "Visual grouping boxes: [{ nodeIds: string[], label?, color?, shape?, dash? }].",
          items: { type: "object" },
        },
        summaries: {
          type: "array",
          description: "Summary brackets: [{ nodeIds: string[], label?, color? }].",
          items: { type: "object" },
        },
        theme: { type: "string", description: "Canvas theme id: light | dark | ocean | sunset." },
        connectorStyle: {
          type: "string",
          enum: ["organic", "curved", "elbow", "straight"],
        },
        topicSpacing: { type: "string", enum: ["compact", "normal", "spacious"] },
        alsoExport: {
          type: "array",
          description:
            "Additional formats to export alongside outputPath using the same filename stem (e.g. ['mmap', 'html']).",
          items: { type: "string", enum: [...SUPPORTED_EXPORT_FORMATS] },
        },
        locale: {
          type: "string",
          enum: ["zh-TW", "en"],
          description:
            "UI language for interactive .html export (auto-inferred from map text if omitted).",
        },
        overwrite: {
          type: "boolean",
          description: "Allow replacing existing output files (default: false).",
        },
      },
      required: ["outputPath"],
    },
  },
  {
    name: "read_map",
    description:
      "Read an existing mind map (.mindloom, .json, .mmst, .mmap, .md, .opml, .mmd, .mm, .xmind, .smmx, .xlsx, .docx) as a compact summary, ID-annotated outline, or structured JSON tree, optionally scoped to a branch (`nodeId`) and bounded by `maxDepth`.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the mind map file." },
        view: {
          type: "string",
          enum: ["summary", "outline", "tree"],
          description: "Output view (default: outline).",
        },
        nodeId: {
          type: "string",
          description: "Optional node or callout ID to inspect only that branch.",
        },
        maxDepth: {
          type: "integer",
          minimum: 0,
          description: "Optional maximum depth below root/nodeId to avoid oversized outputs.",
        },
        includeNotes: {
          type: "boolean",
          description:
            "Include topic notes in outline/tree output (default: false for outline, true for tree).",
        },
      },
      required: ["filePath"],
    },
  },
  {
    name: "search_map",
    description:
      "Search topics in a mind map by keyword or structured query (supports `tag:`, `marker:`, `priority:1..9`, `due:overdue|soon|dated`, `has:note|task|link|attachment|image`, `level:N`, `-exclude`). Returns matching `nodeId`, topic, breadcrumb path, and note snippet.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Path to the mind map file." },
        query: { type: "string", description: "Search query text or operators." },
        limit: {
          type: "integer",
          minimum: 1,
          maximum: 500,
          description: "Max hits (default: 50).",
        },
      },
      required: ["filePath", "query"],
    },
  },
  {
    name: "add_topics",
    description:
      "Append one or more topics/subtrees (`nodes`) under a parent node (or `__floating__` for floating topics), or attach `callouts` to an existing node/callout in a mind map.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Source mind map file path." },
        parentId: {
          type: "string",
          description:
            "Target parent node/callout ID (default: map root). Use '__floating__' to add floating topics.",
        },
        nodes: {
          type: "array",
          description:
            "Array of NodeInput objects (may include nested `children`, `task`, `tags`, `callouts`, etc.).",
          items: { type: "object" },
        },
        callouts: {
          type: "array",
          description: "Array of CalloutInput objects to attach onto `parentId`.",
          items: { type: "object" },
        },
        outputPath: {
          type: "string",
          description:
            "Optional separate output path (required when editing a foreign format or .mmap unless allowLossyMmapOverwrite is true).",
        },
        allowLossyMmapOverwrite: { type: "boolean" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "update_topic",
    description:
      "Update content, metadata, task fields, styling, collapse state, position (`moveToParentId`), or delete one or more topics/callouts by `nodeId` / `nodeIds`.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Source mind map file path." },
        nodeId: { type: "string", description: "Single target node or callout ID." },
        nodeIds: {
          type: "array",
          items: { type: "string" },
          description: "Multiple target node/callout IDs for batch update.",
        },
        topic: { type: "string", description: "New topic/callout title text." },
        note: { type: "string", description: "Replace note text (empty string clears)." },
        tags: { type: "array", items: { type: "string" }, description: "Replace full tags list." },
        addTags: { type: "array", items: { type: "string" }, description: "Append tags." },
        removeTags: {
          type: "array",
          items: { type: "string" },
          description: "Remove specific tags.",
        },
        icons: {
          type: "array",
          items: { type: "string" },
          description: "Replace marker icons list.",
        },
        hyperlink: { type: "string", description: "Set primary hyperlink (empty string clears)." },
        addHyperlinks: {
          type: "array",
          items: { type: "string" },
          description: "Append additional safe hyperlinks.",
        },
        task: {
          type: ["object", "null"],
          description:
            "Patch task fields { start?, due?, durationDays?, progress?, priority?, resources? } (use null for any field or the whole task to clear).",
        },
        style: { type: "object", description: "Partial NodeStyle patch." },
        branchColor: {
          type: "string",
          description: "Hex color (e.g. #2563eb) or empty string to clear.",
        },
        lineDash: { type: "string", enum: ["solid", "dashed", "dotted"] },
        side: { type: ["string", "null"], enum: ["left", "right", null] },
        collapsed: { type: "boolean" },
        moveToParentId: { type: "string", description: "Reparent node under another node ID." },
        moveIndex: { type: "integer", minimum: 0 },
        delete: { type: "boolean", description: "Delete the targeted node(s)/callout(s)." },
        outputPath: { type: "string" },
        allowLossyMmapOverwrite: { type: "boolean" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "edit_overlays",
    description:
      "Add, update, or delete map overlays — relationships (`link`), boundary boxes (`boundary`), and summary brackets (`summary`) — on an existing mind map. Accepts either a single operation or a batch `operations` array.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Source mind map file path." },
        kind: { type: "string", enum: ["link", "boundary", "summary"] },
        action: { type: "string", enum: ["add", "update", "delete"] },
        id: { type: "string", description: "Overlay ID (for update/delete)." },
        from: { type: "string", description: "Source node/callout ID (for link add)." },
        to: { type: "string", description: "Target node/callout ID (for link add)." },
        nodeIds: {
          type: "array",
          items: { type: "string" },
          description: "Target node IDs (for boundary/summary add).",
        },
        label: { type: "string" },
        color: { type: "string" },
        arrow: { type: "string", enum: ["to", "from", "both", "none"] },
        width: { type: "number" },
        dash: { type: "string", enum: ["solid", "dashed", "dotted"] },
        shape: { type: "string", enum: ["roundRect", "rect", "ellipse", "cloud", "polygon"] },
        type: {
          type: "string",
          enum: ["relates-to", "depends-on", "causes", "supports", "blocks"],
        },
        operations: {
          type: "array",
          description: "Optional batch array of overlay operations with the same fields.",
          items: { type: "object" },
        },
        outputPath: { type: "string" },
        allowLossyMmapOverwrite: { type: "boolean" },
      },
      required: ["filePath"],
    },
  },
  {
    name: "export_map",
    description:
      "Export an existing mind map file to .mindloom, .mmap (MindManager), offline interactive .html (Mindloom HTML5 viewer), .md, .opml, .mmd, .mm, .xmind, or .tsv.",
    inputSchema: {
      type: "object",
      properties: {
        filePath: { type: "string", description: "Source mind map file path." },
        outputPath: { type: "string", description: "Destination output file path." },
        format: {
          type: "string",
          enum: [...SUPPORTED_EXPORT_FORMATS],
          description: "Export format (inferred from outputPath extension if omitted).",
        },
        theme: {
          type: "string",
          description: "Optional theme override for HTML export (light|dark|ocean|sunset).",
        },
        locale: {
          type: "string",
          enum: ["zh-TW", "en"],
          description: "UI language for interactive .html export (auto-inferred if omitted).",
        },
        overwrite: {
          type: "boolean",
          description: "Allow replacing an existing output file (default: false).",
        },
      },
      required: ["filePath", "outputPath"],
    },
  },
];

function asString(v: unknown, field: string): string {
  if (typeof v !== "string" || !v.trim()) {
    throw new Error(`Missing or invalid required string "${field}".`);
  }
  return v.trim();
}

function asOptionalString(v: unknown): string | undefined {
  return typeof v === "string" ? v : undefined;
}

function asOptionalLocale(v: unknown): Locale | undefined {
  if (v === "zh-TW" || v === "en") return v;
  return undefined;
}

function collectAddedSummaries(nodes: MapNode[]): { id: string; topic: string }[] {
  const out: { id: string; topic: string }[] = [];
  const walk = (n: MapNode) => {
    out.push({ id: n.id, topic: n.topic });
    for (const ch of n.children) walk(ch);
  };
  for (const n of nodes) walk(n);
  return out;
}

function handleCreateMap(args: Record<string, unknown>, ctx: McpFileContext) {
  const rawOutputPath = asString(args.outputPath, "outputPath");
  const primaryPath = resolveSafePath(rawOutputPath, ctx);
  const overwrite = args.overwrite === true;
  const locale = asOptionalLocale(args.locale);
  const primaryFormat = inferExportFormat(primaryPath);

  const doc = buildDocFromCreateInput({
    title: asOptionalString(args.title),
    tree: args.tree as NodeInput | undefined,
    outline: asOptionalString(args.outline),
    table: args.table as TableBuildInput | undefined,
    floatingTopics: args.floatingTopics as NodeInput[] | undefined,
    links: args.links as LinkInput[] | undefined,
    boundaries: args.boundaries as BoundaryInput[] | undefined,
    summaries: args.summaries as SummaryInput[] | undefined,
    theme: asOptionalString(args.theme),
    connectorStyle: args.connectorStyle as "organic" | "curved" | "elbow" | "straight" | undefined,
    topicSpacing: args.topicSpacing as TopicSpacing | undefined,
  });

  const writtenFiles: { path: string; format: ExportFormat; bytes: number; warnings: string[] }[] =
    [];

  const primaryOut = exportDocToBytes(doc, primaryFormat, { theme: doc.theme, locale });
  const primaryBytes = atomicWriteFile(primaryPath, primaryOut.bytes, { overwrite });
  writtenFiles.push({
    path: primaryPath,
    format: primaryFormat,
    bytes: primaryBytes,
    warnings: primaryOut.warnings,
  });

  const alsoExport = Array.isArray(args.alsoExport) ? (args.alsoExport as string[]) : [];
  const stem = extname(primaryPath)
    ? primaryPath.slice(0, -extname(primaryPath).length)
    : join(dirname(primaryPath), safeFileStem(doc.title));

  for (const rawFmt of alsoExport) {
    const fmt = inferExportFormat("", rawFmt);
    if (fmt === primaryFormat) continue;
    const siblingPath = resolveSafePath(`${stem}${extensionForExportFormat(fmt)}`, ctx);
    const out = exportDocToBytes(doc, fmt, { theme: doc.theme, locale });
    const bytes = atomicWriteFile(siblingPath, out.bytes, { overwrite });
    writtenFiles.push({ path: siblingPath, format: fmt, bytes, warnings: out.warnings });
  }

  return {
    ok: true,
    files: writtenFiles,
    map: buildMapSummary(doc),
  };
}

function handleReadMap(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const view = (asOptionalString(args.view) ?? "outline") as "summary" | "outline" | "tree";
  if (!["summary", "outline", "tree"].includes(view)) {
    throw new Error(`Invalid view "${view}". Must be "summary", "outline", or "tree".`);
  }
  const nodeId = asOptionalString(args.nodeId)?.trim() || undefined;
  const maxDepth =
    typeof args.maxDepth === "number" && Number.isInteger(args.maxDepth) && args.maxDepth >= 0
      ? args.maxDepth
      : undefined;
  const includeNotes = typeof args.includeNotes === "boolean" ? args.includeNotes : view === "tree";

  const { resolvedPath, format, doc, warnings } = loadMapFromFile(filePath, ctx);
  const summary = buildMapSummary(doc);

  if (view === "summary") {
    return { ok: true, filePath: resolvedPath, format, warnings, summary };
  }

  const targetNode = nodeId ? findNodeOrCalloutAsMapNode(doc, nodeId) : doc.root;
  if (!targetNode) {
    throw new Error(`Node or callout "${nodeId}" not found in "${resolvedPath}".`);
  }

  if (view === "outline") {
    return {
      ok: true,
      filePath: resolvedPath,
      format,
      warnings,
      rootId: targetNode.id,
      stats: summary.stats,
      outline: formatMapOutline(targetNode, { maxDepth, includeNotes }),
      floatingOutlines:
        !nodeId && doc.floatingTopics?.length
          ? doc.floatingTopics.map((f) => formatMapOutline(f, { maxDepth, includeNotes }))
          : undefined,
      overlays: !nodeId ? summary.overlays : undefined,
    };
  }

  return {
    ok: true,
    filePath: resolvedPath,
    format,
    warnings,
    stats: summary.stats,
    tree: projectMapTree(targetNode, { maxDepth, includeNotes }),
    floatingTopics:
      !nodeId && doc.floatingTopics?.length
        ? doc.floatingTopics.map((f) => projectMapTree(f, { maxDepth, includeNotes }))
        : undefined,
    overlays: !nodeId ? summary.overlays : undefined,
  };
}

function handleSearchMap(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const query = asString(args.query, "query");
  const limit =
    typeof args.limit === "number" && Number.isInteger(args.limit) && args.limit > 0
      ? Math.min(args.limit, 500)
      : 50;

  const { resolvedPath, format, doc, warnings } = loadMapFromFile(filePath, ctx);
  const allHits = findDocHits(doc, query);
  return {
    ok: true,
    filePath: resolvedPath,
    format,
    query,
    totalMatches: allHits.length,
    truncated: allHits.length > limit,
    hits: allHits.slice(0, limit),
    warnings,
  };
}

function handleAddTopics(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const {
    resolvedPath,
    format,
    doc: initialDoc,
    warnings: loadWarnings,
  } = loadMapFromFile(filePath, ctx);
  const parentId = asOptionalString(args.parentId)?.trim() || initialDoc.root.id;
  const nodeInputs = Array.isArray(args.nodes) ? (args.nodes as NodeInput[]) : [];
  const calloutInputs = Array.isArray(args.callouts) ? (args.callouts as CalloutInput[]) : [];

  if (nodeInputs.length === 0 && calloutInputs.length === 0) {
    throw new Error('Provide a non-empty "nodes" and/or "callouts" array.');
  }

  let doc = initialDoc;
  const seenIds = collectExistingIds(doc);
  const now = Date.now();
  const addedNodes: { id: string; topic: string }[] = [];
  const addedCallouts: { id: string; text: string }[] = [];

  if (nodeInputs.length > 0) {
    const built = nodeInputs.map((n) => buildNodeFromInput(n, seenIds, now));
    if (parentId === "__floating__") {
      doc = {
        ...doc,
        floatingTopics: [...(doc.floatingTopics ?? []), ...built],
      };
      addedNodes.push(...collectAddedSummaries(built));
    } else if (findAnyNode(doc, parentId)) {
      const prevDoc = doc;
      let res = addSubtree(doc, parentId, built);
      const parentAfter = findAnyNode(res.doc, parentId);
      const actualAdded = parentAfter
        ? collectAddedSummaries(parentAfter.children.slice(-built.length))
        : [];
      const actualIds = actualAdded.map((x) => x.id);
      if (actualIds.length > 0) {
        res = expandBoundariesForNewChildren(prevDoc, res, parentId, actualIds);
        res = expandSummariesForNewChildren(prevDoc, res, parentId, actualIds);
      }
      doc = res.doc;
      addedNodes.push(...actualAdded);
    } else if (locateInCallouts(doc, parentId)) {
      const res = addSubtreeInCallout(doc, parentId, built);
      doc = res.doc;
      const parentAfter = findNodeOrCalloutAsMapNode(doc, parentId);
      if (parentAfter) {
        const tail = parentAfter.children.slice(-built.length);
        addedNodes.push(...collectAddedSummaries(tail));
      }
    } else {
      throw new Error(`Parent node or callout "${parentId}" not found.`);
    }
  }

  if (calloutInputs.length > 0) {
    if (parentId === "__floating__") {
      throw new Error('Cannot attach callouts to "__floating__"; specify a concrete nodeId.');
    }
    const targetExists = Boolean(findAnyNode(doc, parentId) || locateInCallouts(doc, parentId));
    if (!targetExists) {
      throw new Error(`Target node or callout "${parentId}" not found for callouts.`);
    }
    for (let i = 0; i < calloutInputs.length; i++) {
      const ci = calloutInputs[i];
      const builtCallout = buildCalloutFromInput(ci, seenIds, now, i);
      const res = addCalloutToTarget(doc, parentId, builtCallout.text, builtCallout.color);
      doc = res.doc;
      const createdId = res.selectId;
      if (createdId) {
        // Transfer any rich fields (note, tags, icons, hyperlinks, task, style, children, nested callouts)
        doc = mutateCalloutTarget(doc, createdId, (target) => {
          if (builtCallout.note) target.note = builtCallout.note;
          if (builtCallout.tags) target.tags = builtCallout.tags;
          if (builtCallout.icons) target.icons = builtCallout.icons;
          if (builtCallout.hyperlink) target.hyperlink = builtCallout.hyperlink;
          if (builtCallout.hyperlinks) target.hyperlinks = builtCallout.hyperlinks;
          if (builtCallout.task) target.task = builtCallout.task;
          if (builtCallout.style) target.style = builtCallout.style;
          if (builtCallout.side) target.side = builtCallout.side;
          if (builtCallout.collapsed) target.collapsed = builtCallout.collapsed;
          if (builtCallout.children) target.children = builtCallout.children;
          if (builtCallout.callouts) target.callouts = builtCallout.callouts;
          return true;
        }).doc;
        addedCallouts.push({ id: createdId, text: builtCallout.text });
      }
    }
  }

  const saved = saveEditedDoc({
    sourcePath: resolvedPath,
    sourceFormat: format,
    doc,
    outputPath: asOptionalString(args.outputPath),
    allowLossyMmapOverwrite: args.allowLossyMmapOverwrite === true,
    ctx,
  });

  return {
    ok: true,
    savedPath: saved.savedPath,
    format: saved.format,
    bytesWritten: saved.bytesWritten,
    addedNodes,
    addedCallouts,
    stats: mapStats(doc),
    warnings: [...loadWarnings, ...saved.warnings],
  };
}

function applySingleNodeUpdate(
  startDoc: MindMapDoc,
  id: string,
  args: Record<string, unknown>,
): MindMapDoc {
  let doc = startDoc;
  const isMain = Boolean(findAnyNode(doc, id));
  const isCallout = !isMain && Boolean(locateInCallouts(doc, id));

  if (!isMain && !isCallout) {
    throw new Error(`Node or callout "${id}" not found.`);
  }

  if (args.delete === true) {
    if (id === doc.root.id) {
      throw new Error("Cannot delete the map root node.");
    }
    return isMain ? deleteNode(doc, id).doc : removeInCallout(doc, id).doc;
  }

  if (typeof args.topic === "string") {
    doc = isMain ? setTopic(doc, id, args.topic).doc : renameInCallout(doc, id, args.topic).doc;
  }

  if (typeof args.note === "string") {
    if (isMain) {
      doc = setNote(doc, id, args.note).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.note = args.note ? (args.note as string) : undefined;
        return true;
      }).doc;
    }
  }

  if (Array.isArray(args.tags)) {
    const clean = (args.tags as unknown[])
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter(Boolean);
    if (isMain) {
      doc = setTags(doc, id, clean).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.tags = clean.length ? [...new Set(clean)] : undefined;
        return true;
      }).doc;
    }
  }

  if (Array.isArray(args.addTags) || Array.isArray(args.removeTags)) {
    const current = findNodeOrCalloutAsMapNode(doc, id)?.tags ?? [];
    const removeSet = new Set(
      (Array.isArray(args.removeTags) ? args.removeTags : [])
        .map((s) => (typeof s === "string" ? s.trim().toLowerCase() : ""))
        .filter(Boolean),
    );
    const next = current.filter((t) => !removeSet.has(t.toLowerCase()));
    for (const raw of Array.isArray(args.addTags) ? args.addTags : []) {
      if (typeof raw !== "string") continue;
      const trimmed = raw.trim();
      if (trimmed && !next.some((x) => x.toLowerCase() === trimmed.toLowerCase())) {
        next.push(trimmed);
      }
    }
    if (isMain) {
      doc = setTags(doc, id, next).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.tags = next.length ? next : undefined;
        return true;
      }).doc;
    }
  }

  if (Array.isArray(args.icons)) {
    const icons = (args.icons as unknown[])
      .map((s) => (typeof s === "string" ? s.trim() : ""))
      .filter(Boolean);
    doc = setIconsAny(doc, id, icons).doc;
  }

  if (typeof args.hyperlink === "string") {
    const trimmed = args.hyperlink.trim();
    if (trimmed && isDangerousUrl(trimmed)) {
      throw new Error(`Rejected unsafe hyperlink scheme: "${trimmed}"`);
    }
    if (isMain) {
      doc = setHyperlink(doc, id, trimmed).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.hyperlink = trimmed || undefined;
        return true;
      }).doc;
    }
  }

  if (Array.isArray(args.addHyperlinks)) {
    for (const raw of args.addHyperlinks) {
      if (typeof raw !== "string" || !raw.trim()) continue;
      if (isDangerousUrl(raw.trim())) {
        throw new Error(`Rejected unsafe hyperlink scheme: "${raw.trim()}"`);
      }
      doc = addHyperlinkAny(doc, id, raw.trim()).doc;
    }
  }

  if (args.task === null) {
    if (isMain) {
      doc = setStart(doc, id, undefined).doc;
      doc = setDue(doc, id, undefined).doc;
      doc = setProgress(doc, id, undefined).doc;
      doc = setPriority(doc, id, undefined).doc;
      doc = setDurationAny(doc, id, undefined).doc;
      doc = setResourcesAny(doc, id, []).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.task = undefined;
        return true;
      }).doc;
    }
  } else if (args.task && typeof args.task === "object") {
    const patch = args.task as Record<string, unknown>;
    if ("start" in patch) {
      const start =
        typeof patch.start === "string" && patch.start.trim() ? patch.start.trim() : undefined;
      doc = isMain
        ? setStart(doc, id, start).doc
        : mutateCalloutTarget(doc, id, (t) => {
            t.task = { ...t.task, start };
            return true;
          }).doc;
    }
    if ("due" in patch) {
      const due = typeof patch.due === "string" && patch.due.trim() ? patch.due.trim() : undefined;
      doc = isMain
        ? setDue(doc, id, due).doc
        : mutateCalloutTarget(doc, id, (t) => {
            t.task = { ...t.task, due };
            return true;
          }).doc;
    }
    if ("progress" in patch) {
      let progress: number | undefined;
      if (typeof patch.progress === "number" && Number.isFinite(patch.progress)) {
        const raw =
          patch.progress > 1 && patch.progress <= 100 ? patch.progress / 100 : patch.progress;
        progress = Math.max(0, Math.min(1, raw));
      }
      doc = isMain
        ? setProgress(doc, id, progress).doc
        : mutateCalloutTarget(doc, id, (t) => {
            t.task = { ...t.task, progress };
            return true;
          }).doc;
    }
    if ("priority" in patch) {
      let priority: number | undefined;
      if (typeof patch.priority === "number" && Number.isFinite(patch.priority)) {
        const p = Math.round(patch.priority);
        if (p >= 1 && p <= 9) priority = p;
      }
      doc = isMain
        ? setPriority(doc, id, priority).doc
        : mutateCalloutTarget(doc, id, (t) => {
            t.task = { ...t.task, priority };
            return true;
          }).doc;
    }
    if ("durationDays" in patch) {
      const days =
        typeof patch.durationDays === "number" &&
        Number.isFinite(patch.durationDays) &&
        patch.durationDays >= 0
          ? Math.round(patch.durationDays * 100) / 100
          : undefined;
      doc = setDurationAny(doc, id, days).doc;
    }
    if ("resources" in patch) {
      const resources = Array.isArray(patch.resources)
        ? (patch.resources as unknown[])
            .map((r) => (typeof r === "string" ? r.trim() : ""))
            .filter(Boolean)
        : [];
      doc = setResourcesAny(doc, id, resources).doc;
    }
  }

  if (args.style && typeof args.style === "object") {
    const stylePatch = args.style as Partial<NodeStyle>;
    if (isMain) {
      doc = mergeStyle(doc, id, stylePatch).doc;
    } else {
      doc = mutateCalloutTarget(doc, id, (t) => {
        t.style = { ...t.style, ...stylePatch };
        return true;
      }).doc;
    }
  }

  if (typeof args.branchColor === "string" && isMain) {
    doc = setBranchColor(doc, id, args.branchColor).doc;
  }

  if (
    (args.lineDash === "solid" || args.lineDash === "dashed" || args.lineDash === "dotted") &&
    isMain
  ) {
    doc = setLineDash(doc, id, args.lineDash).doc;
  }

  if ("side" in args && isMain) {
    const side = args.side === "left" || args.side === "right" ? args.side : undefined;
    doc = setNodeSide(doc, id, side).doc;
  }

  if (typeof args.collapsed === "boolean") {
    const current = findNodeOrCalloutAsMapNode(doc, id);
    if (current && Boolean(current.collapsed) !== args.collapsed) {
      doc = isMain ? toggleCollapse(doc, id).doc : toggleCollapseInCallout(doc, id).doc;
    }
  }

  if (typeof args.moveToParentId === "string" && args.moveToParentId.trim()) {
    if (!isMain) {
      throw new Error(
        `Moving callout "${id}" via moveToParentId is not supported; reparent main-tree nodes only.`,
      );
    }
    const idx = typeof args.moveIndex === "number" ? args.moveIndex : undefined;
    doc = reparent(doc, id, args.moveToParentId.trim(), idx).doc;
  }

  return doc;
}

function handleUpdateTopic(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const targetIds: string[] = [];
  if (typeof args.nodeId === "string" && args.nodeId.trim()) {
    targetIds.push(args.nodeId.trim());
  }
  if (Array.isArray(args.nodeIds)) {
    for (const raw of args.nodeIds) {
      if (typeof raw === "string" && raw.trim() && !targetIds.includes(raw.trim())) {
        targetIds.push(raw.trim());
      }
    }
  }
  if (targetIds.length === 0) {
    throw new Error('Provide "nodeId" or a non-empty "nodeIds" array.');
  }

  const {
    resolvedPath,
    format,
    doc: initialDoc,
    warnings: loadWarnings,
  } = loadMapFromFile(filePath, ctx);
  let doc = initialDoc;
  for (const id of targetIds) {
    doc = applySingleNodeUpdate(doc, id, args);
  }
  doc = normalizeDoc(doc);

  const saved = saveEditedDoc({
    sourcePath: resolvedPath,
    sourceFormat: format,
    doc,
    outputPath: asOptionalString(args.outputPath),
    allowLossyMmapOverwrite: args.allowLossyMmapOverwrite === true,
    ctx,
  });

  return {
    ok: true,
    savedPath: saved.savedPath,
    format: saved.format,
    bytesWritten: saved.bytesWritten,
    updatedIds: targetIds,
    deleted: args.delete === true,
    stats: mapStats(doc),
    warnings: [...loadWarnings, ...saved.warnings],
  };
}

function applyOverlayOp(
  startDoc: MindMapDoc,
  op: Record<string, unknown>,
): { doc: MindMapDoc; affectedId?: string } {
  const kind = asString(op.kind, "kind");
  const action = asString(op.action, "action");
  let doc = startDoc;

  if (kind === "link") {
    if (action === "add") {
      const from = asString(op.from, "from");
      const to = asString(op.to, "to");
      const beforeIds = new Set((doc.links ?? []).map((l) => l.id));
      doc = addLinkAny(doc, from, to, asOptionalString(op.label)).doc;
      const created = (doc.links ?? []).find((l) => !beforeIds.has(l.id));
      if (!created) {
        throw new Error(
          `Could not create link from "${from}" to "${to}" (verify both node IDs exist and differ).`,
        );
      }
      const stylePatch: {
        color?: string;
        width?: number;
        dash?: CrossLink["dash"];
        arrow?: CrossLink["arrow"];
        type?: RelationshipType;
      } = {};
      if (typeof op.color === "string") stylePatch.color = op.color;
      if (typeof op.width === "number") stylePatch.width = op.width;
      if (op.dash === "solid" || op.dash === "dashed" || op.dash === "dotted")
        stylePatch.dash = op.dash;
      if (op.arrow === "to" || op.arrow === "from" || op.arrow === "both" || op.arrow === "none") {
        stylePatch.arrow = op.arrow;
      }
      if (
        op.type === "relates-to" ||
        op.type === "depends-on" ||
        op.type === "causes" ||
        op.type === "supports" ||
        op.type === "blocks"
      ) {
        stylePatch.type = op.type;
      }
      if (Object.keys(stylePatch).length > 0) {
        doc = setLinkStyle(doc, created.id, stylePatch).doc;
      }
      return { doc, affectedId: created.id };
    }
    const id = asString(op.id, "id");
    if (!(doc.links ?? []).some((l) => l.id === id)) {
      throw new Error(`Relationship link "${id}" not found.`);
    }
    if (action === "delete") {
      return { doc: deleteLink(doc, id).doc, affectedId: id };
    }
    if (action === "update") {
      if (typeof op.label === "string") doc = setLinkLabel(doc, id, op.label).doc;
      const stylePatch: {
        color?: string;
        width?: number;
        dash?: CrossLink["dash"];
        arrow?: CrossLink["arrow"];
        type?: RelationshipType;
      } = {};
      if (typeof op.color === "string") stylePatch.color = op.color;
      if (typeof op.width === "number") stylePatch.width = op.width;
      if (op.dash === "solid" || op.dash === "dashed" || op.dash === "dotted")
        stylePatch.dash = op.dash;
      if (op.arrow === "to" || op.arrow === "from" || op.arrow === "both" || op.arrow === "none") {
        stylePatch.arrow = op.arrow;
      }
      if (
        op.type === "relates-to" ||
        op.type === "depends-on" ||
        op.type === "causes" ||
        op.type === "supports" ||
        op.type === "blocks"
      ) {
        stylePatch.type = op.type;
      }
      if (Object.keys(stylePatch).length > 0) {
        doc = setLinkStyle(doc, id, stylePatch).doc;
      }
      return { doc, affectedId: id };
    }
    throw new Error(`Unsupported action "${action}" for link.`);
  }

  if (kind === "boundary") {
    if (action === "add") {
      const nodeIds = Array.isArray(op.nodeIds)
        ? (op.nodeIds as unknown[]).filter(
            (x): x is string => typeof x === "string" && x.trim().length > 0,
          )
        : [];
      if (nodeIds.length === 0)
        throw new Error('Boundary add requires a non-empty "nodeIds" array.');
      const beforeIds = new Set((doc.boundaries ?? []).map((b) => b.id));
      doc = groupNodes(doc, nodeIds).doc;
      const created = (doc.boundaries ?? []).find((b) => !beforeIds.has(b.id));
      if (!created) {
        throw new Error("Could not create boundary (verify nodeIds exist in the map).");
      }
      if (typeof op.label === "string") doc = setBoundaryLabel(doc, created.id, op.label).doc;
      if (typeof op.color === "string") doc = setBoundaryColor(doc, created.id, op.color).doc;
      if (
        op.shape === "roundRect" ||
        op.shape === "rect" ||
        op.shape === "ellipse" ||
        op.shape === "cloud" ||
        op.shape === "polygon"
      ) {
        doc = setBoundaryShape(doc, created.id, op.shape).doc;
      }
      if (op.dash === "solid" || op.dash === "dashed" || op.dash === "dotted") {
        doc = setBoundaryDash(doc, created.id, op.dash).doc;
      }
      return { doc, affectedId: created.id };
    }
    const id = asString(op.id, "id");
    if (!(doc.boundaries ?? []).some((b) => b.id === id)) {
      throw new Error(`Boundary "${id}" not found.`);
    }
    if (action === "delete") {
      return { doc: deleteBoundary(doc, id).doc, affectedId: id };
    }
    if (action === "update") {
      if (typeof op.label === "string") doc = setBoundaryLabel(doc, id, op.label).doc;
      if (typeof op.color === "string") doc = setBoundaryColor(doc, id, op.color).doc;
      if (
        op.shape === "roundRect" ||
        op.shape === "rect" ||
        op.shape === "ellipse" ||
        op.shape === "cloud" ||
        op.shape === "polygon"
      ) {
        doc = setBoundaryShape(doc, id, op.shape as NonNullable<Boundary["shape"]>).doc;
      }
      if (op.dash === "solid" || op.dash === "dashed" || op.dash === "dotted") {
        doc = setBoundaryDash(doc, id, op.dash).doc;
      }
      return { doc, affectedId: id };
    }
    throw new Error(`Unsupported action "${action}" for boundary.`);
  }

  if (kind === "summary") {
    if (action === "add") {
      const nodeIds = Array.isArray(op.nodeIds)
        ? (op.nodeIds as unknown[]).filter(
            (x): x is string => typeof x === "string" && x.trim().length > 0,
          )
        : [];
      if (nodeIds.length === 0)
        throw new Error('Summary add requires a non-empty "nodeIds" array.');
      const beforeIds = new Set((doc.summaries ?? []).map((s) => s.id));
      doc = groupSummaryNodes(doc, nodeIds).doc;
      const created = (doc.summaries ?? []).find((s) => !beforeIds.has(s.id));
      if (!created) {
        throw new Error("Could not create summary bracket (verify nodeIds exist in the map).");
      }
      if (typeof op.label === "string") doc = setSummaryLabel(doc, created.id, op.label).doc;
      if (typeof op.color === "string") doc = setSummaryColor(doc, created.id, op.color).doc;
      return { doc, affectedId: created.id };
    }
    const id = asString(op.id, "id");
    if (!(doc.summaries ?? []).some((s) => s.id === id)) {
      throw new Error(`Summary "${id}" not found.`);
    }
    if (action === "delete") {
      return { doc: deleteSummary(doc, id).doc, affectedId: id };
    }
    if (action === "update") {
      if (typeof op.label === "string") doc = setSummaryLabel(doc, id, op.label).doc;
      if (typeof op.color === "string") doc = setSummaryColor(doc, id, op.color).doc;
      return { doc, affectedId: id };
    }
    throw new Error(`Unsupported action "${action}" for summary.`);
  }

  throw new Error(`Unsupported overlay kind "${kind}". Must be "link", "boundary", or "summary".`);
}

function handleEditOverlays(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const opsList: Record<string, unknown>[] = Array.isArray(args.operations)
    ? (args.operations as Record<string, unknown>[])
    : [args];

  if (opsList.length === 0) {
    throw new Error(
      'Provide overlay fields (`kind` + `action`) or a non-empty "operations" array.',
    );
  }

  const {
    resolvedPath,
    format,
    doc: initialDoc,
    warnings: loadWarnings,
  } = loadMapFromFile(filePath, ctx);
  let doc = initialDoc;
  const affected: { kind: string; action: string; id?: string }[] = [];

  for (const op of opsList) {
    const res = applyOverlayOp(doc, op);
    doc = res.doc;
    affected.push({
      kind: String(op.kind ?? ""),
      action: String(op.action ?? ""),
      id: res.affectedId,
    });
  }

  const saved = saveEditedDoc({
    sourcePath: resolvedPath,
    sourceFormat: format,
    doc,
    outputPath: asOptionalString(args.outputPath),
    allowLossyMmapOverwrite: args.allowLossyMmapOverwrite === true,
    ctx,
  });

  return {
    ok: true,
    savedPath: saved.savedPath,
    format: saved.format,
    bytesWritten: saved.bytesWritten,
    affected,
    overlays: buildMapSummary(doc).overlays,
    warnings: [...loadWarnings, ...saved.warnings],
  };
}

function handleExportMap(args: Record<string, unknown>, ctx: McpFileContext) {
  const filePath = asString(args.filePath, "filePath");
  const rawOutputPath = asString(args.outputPath, "outputPath");
  const outputPath = resolveSafePath(rawOutputPath, ctx);
  const format = inferExportFormat(outputPath, asOptionalString(args.format));
  const theme = asOptionalString(args.theme);
  const locale = asOptionalLocale(args.locale);
  const overwrite = args.overwrite === true;

  const {
    resolvedPath,
    format: sourceFormat,
    doc,
    warnings: loadWarnings,
  } = loadMapFromFile(filePath, ctx);
  const { bytes, warnings: exportWarnings } = exportDocToBytes(doc, format, { theme, locale });
  const bytesWritten = atomicWriteFile(outputPath, bytes, { overwrite });

  return {
    ok: true,
    sourcePath: resolvedPath,
    sourceFormat,
    outputPath,
    format,
    bytesWritten,
    stats: mapStats(doc),
    warnings: [...loadWarnings, ...exportWarnings],
  };
}

/** Dispatch any MCP tool call and return a JSON-serializable payload. */
export function executeMcpTool(
  name: string,
  rawArgs: Record<string, unknown> | undefined,
  ctx: McpFileContext = {},
): unknown {
  const args = rawArgs && typeof rawArgs === "object" ? rawArgs : {};
  switch (name) {
    case "create_map":
      return handleCreateMap(args, ctx);
    case "read_map":
      return handleReadMap(args, ctx);
    case "search_map":
      return handleSearchMap(args, ctx);
    case "add_topics":
      return handleAddTopics(args, ctx);
    case "update_topic":
      return handleUpdateTopic(args, ctx);
    case "edit_overlays":
      return handleEditOverlays(args, ctx);
    case "export_map":
      return handleExportMap(args, ctx);
    default:
      throw new Error(`Unknown tool: "${name}"`);
  }
}
