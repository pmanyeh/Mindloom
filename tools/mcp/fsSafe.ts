// Safe filesystem I/O, optional workspace root sandboxing, atomic writes, and multi-format
// Mindloom map loading / exporting for the local MCP server.
import { randomUUID } from "node:crypto";
import {
  existsSync,
  mkdirSync,
  readFileSync,
  realpathSync,
  renameSync,
  statSync,
  unlinkSync,
  writeFileSync,
} from "node:fs";
import { dirname, extname, isAbsolute, relative, resolve } from "node:path";
import type { Locale } from "../../src/i18n/registry";
import { parseMmap } from "../../src/import/mmap";
import { fromDocx } from "../../src/io/docx";
import { fromFreemind, toFreemind } from "../../src/io/freemind";
import { buildInteractiveHtml } from "../../src/io/interactiveHtml";
import { parseDoc, serializeDoc } from "../../src/io/json";
import { toMarkdown } from "../../src/io/markdown";
import { fromMarkmap } from "../../src/io/markmap";
import { fromMermaid, toMermaid } from "../../src/io/mermaid";
import { toMmap } from "../../src/io/mmap";
import { fromOpml, toOpml } from "../../src/io/opml";
import { fromSmmx } from "../../src/io/smmx";
import { mapToTsv } from "../../src/io/tableExport";
import { fromXlsx } from "../../src/io/xlsx";
import { fromXmind, toXmind } from "../../src/io/xmind";
import { normalizeDoc } from "../../src/model/normalize";
import type { MapNode, MindMapDoc } from "../../src/model/types";
import { inferHtmlLocale, withLocale } from "./i18nBootstrap";

export const MAX_INPUT_BYTES = 64 * 1024 * 1024; // 64 MiB safety cap

export interface McpFileContext {
  /** When set, all file reads and writes are strictly restricted to this directory tree. */
  rootDir?: string;
}

export type InputFormat =
  | "mindloom"
  | "mmap"
  | "md"
  | "mmd"
  | "opml"
  | "mm"
  | "xmind"
  | "smmx"
  | "xlsx"
  | "docx";

export type ExportFormat =
  | "mindloom"
  | "mmap"
  | "html"
  | "md"
  | "opml"
  | "mmd"
  | "mm"
  | "xmind"
  | "tsv";

export const SUPPORTED_EXPORT_FORMATS: readonly ExportFormat[] = [
  "mindloom",
  "mmap",
  "html",
  "md",
  "opml",
  "mmd",
  "mm",
  "xmind",
  "tsv",
];

function isPathInside(rootPath: string, candidatePath: string): boolean {
  const rel = relative(rootPath, candidatePath);
  return rel === "" || (!rel.startsWith("..") && !isAbsolute(rel));
}

function deepestExistingRealpath(targetPath: string): string {
  let cursor = targetPath;
  const tail: string[] = [];
  while (!existsSync(cursor)) {
    const parent = dirname(cursor);
    if (parent === cursor) return targetPath;
    tail.unshift(relative(parent, cursor));
    cursor = parent;
  }
  const realBase = realpathSync(cursor);
  return tail.length > 0 ? resolve(realBase, ...tail) : realBase;
}

/** Resolve and validate a target path against the optional workspace `rootDir` sandbox. */
export function resolveSafePath(rawPath: string, ctx: McpFileContext): string {
  const trimmed = rawPath.trim();
  if (!trimmed) throw new Error("filePath/outputPath must be a non-empty path.");
  if (trimmed.includes("\0")) throw new Error("Path contains an invalid NUL byte.");

  const base = ctx.rootDir ? resolve(ctx.rootDir) : process.cwd();
  const resolved = isAbsolute(trimmed) ? resolve(trimmed) : resolve(base, trimmed);

  if (ctx.rootDir) {
    const realRoot = existsSync(base) ? realpathSync(base) : base;
    const realTarget = deepestExistingRealpath(resolved);
    if (!isPathInside(base, resolved) || !isPathInside(realRoot, realTarget)) {
      throw new Error(
        `Access denied: "${rawPath}" resolves outside the configured MCP root directory (${base}).`,
      );
    }
  }
  return resolved;
}

/** Atomically write bytes or UTF-8 text to disk (write temp sibling, then rename). */
export function atomicWriteFile(
  filePath: string,
  data: string | Uint8Array,
  options: { overwrite?: boolean } = {},
): number {
  const { overwrite = true } = options;
  if (!overwrite && existsSync(filePath)) {
    throw new Error(
      `File already exists: "${filePath}". Pass overwrite: true to replace it, or choose a different outputPath.`,
    );
  }
  mkdirSync(dirname(filePath), { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${randomUUID().slice(0, 8)}.tmp`;
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : data;
  try {
    writeFileSync(tmpPath, bytes);
    renameSync(tmpPath, filePath);
  } catch (err) {
    try {
      if (existsSync(tmpPath)) unlinkSync(tmpPath);
    } catch {
      // best-effort cleanup
    }
    throw err;
  }
  return bytes.byteLength;
}

export function inferInputFormat(filePath: string): InputFormat {
  const ext = extname(filePath).toLowerCase();
  switch (ext) {
    case ".mindloom":
    case ".json":
    case ".mmst":
      return "mindloom";
    case ".mmap":
      return "mmap";
    case ".md":
    case ".markdown":
      return "md";
    case ".mmd":
    case ".mermaid":
      return "mmd";
    case ".opml":
      return "opml";
    case ".mm":
      return "mm";
    case ".xmind":
      return "xmind";
    case ".smmx":
      return "smmx";
    case ".xlsx":
      return "xlsx";
    case ".docx":
      return "docx";
    default:
      throw new Error(
        `Unsupported input extension "${ext || "(none)"}". Supported: .mindloom, .json, .mmst, .mmap, .md, .opml, .mmd, .mm, .xmind, .smmx, .xlsx, .docx.`,
      );
  }
}

export function inferExportFormat(filePath: string, explicitFormat?: string): ExportFormat {
  const raw = (explicitFormat ?? extname(filePath)).trim().toLowerCase().replace(/^\./, "");
  switch (raw) {
    case "mindloom":
    case "json":
    case "mmst":
      return "mindloom";
    case "mmap":
      return "mmap";
    case "html":
    case "htm":
      return "html";
    case "md":
    case "markdown":
      return "md";
    case "opml":
      return "opml";
    case "mmd":
    case "mermaid":
      return "mmd";
    case "mm":
    case "freemind":
      return "mm";
    case "xmind":
      return "xmind";
    case "tsv":
      return "tsv";
    default:
      throw new Error(
        `Unsupported export format "${raw || "(none)"}". Supported: ${SUPPORTED_EXPORT_FORMATS.join(", ")}.`,
      );
  }
}

export function extensionForExportFormat(format: ExportFormat): string {
  return `.${format}`;
}

/** Load any supported mind map file into a normalized canonical `MindMapDoc`. */
export function loadMapFromFile(
  rawPath: string,
  ctx: McpFileContext,
): { resolvedPath: string; format: InputFormat; doc: MindMapDoc; warnings: string[] } {
  const resolvedPath = resolveSafePath(rawPath, ctx);
  if (!existsSync(resolvedPath)) {
    throw new Error(`File not found: "${resolvedPath}"`);
  }
  const st = statSync(resolvedPath);
  if (!st.isFile()) {
    throw new Error(`Path is not a regular file: "${resolvedPath}"`);
  }
  if (st.size > MAX_INPUT_BYTES) {
    throw new Error(`File exceeds the 64 MiB safety limit (${st.size} bytes).`);
  }

  const format = inferInputFormat(resolvedPath);
  const raw = readFileSync(resolvedPath);
  const bytes = new Uint8Array(raw.buffer, raw.byteOffset, raw.byteLength);

  switch (format) {
    case "mindloom":
      return { resolvedPath, format, doc: parseDoc(raw.toString("utf8")), warnings: [] };
    case "mmap": {
      const parsed = parseMmap(bytes);
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(parsed.doc),
        warnings: parsed.warnings,
      };
    }
    case "md":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromMarkmap(raw.toString("utf8"))),
        warnings: ["Imported from Markdown (tree structure only; rich metadata not present)."],
      };
    case "mmd":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromMermaid(raw.toString("utf8"))),
        warnings: ["Imported from Mermaid mindmap (tree structure only)."],
      };
    case "opml":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromOpml(raw.toString("utf8"))),
        warnings: ["Imported from OPML (notes/links preserved; styling not present)."],
      };
    case "mm":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromFreemind(raw.toString("utf8"))),
        warnings: ["Imported from FreeMind .mm."],
      };
    case "xmind":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromXmind(bytes)),
        warnings: ["Imported from XMind .xmind."],
      };
    case "smmx":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromSmmx(bytes)),
        warnings: ["Imported from SimpleMind .smmx."],
      };
    case "xlsx":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromXlsx(bytes)),
        warnings: ["Imported from Excel .xlsx."],
      };
    case "docx":
      return {
        resolvedPath,
        format,
        doc: normalizeDoc(fromDocx(bytes)),
        warnings: ["Imported from Word .docx."],
      };
  }
}

function collectMmapLossWarnings(doc: MindMapDoc): string[] {
  const warnings: string[] = [];
  if (doc.summaries?.length) {
    warnings.push(
      `Summary brackets (${doc.summaries.length}) are not yet encoded in .mmap export (pending-format-evidence); keep .mindloom as lossless source.`,
    );
  }
  if (doc.rules?.length) {
    warnings.push(
      `Conditional formatting rules (${doc.rules.length}) are omitted in .mmap export.`,
    );
  }
  if (doc.shapes?.length || doc.backdrop) {
    warnings.push("Canvas shapes/backdrop are omitted in .mmap export.");
  }
  if (doc.meta?.freeform) {
    warnings.push("Freeform canvas positions are omitted in .mmap export.");
  }
  let hasPerBranchLayout = false;
  let hasRichText = false;
  const walk = (n: MapNode) => {
    if (n.layout) hasPerBranchLayout = true;
    if (n.topicRich) hasRichText = true;
    for (const c of n.children) walk(c);
  };
  walk(doc.root);
  if (hasPerBranchLayout) {
    warnings.push("Per-branch layout overrides are omitted in .mmap export.");
  }
  if (hasRichText) {
    warnings.push("Inline rich-text spans fall back to plain text in .mmap export.");
  }
  return warnings;
}

/** Serialize a canonical `MindMapDoc` to bytes in the requested export format. */
export function exportDocToBytes(
  doc: MindMapDoc,
  format: ExportFormat,
  options: { theme?: string; locale?: Locale } = {},
): { bytes: Uint8Array; warnings: string[] } {
  const clean = normalizeDoc(doc);
  switch (format) {
    case "mindloom":
      return { bytes: Buffer.from(serializeDoc(clean), "utf8"), warnings: [] };
    case "mmap":
      return { bytes: toMmap(clean), warnings: collectMmapLossWarnings(clean) };
    case "html": {
      const locale = options.locale ?? inferHtmlLocale(clean);
      const html = withLocale(locale, () =>
        buildInteractiveHtml(clean, options.theme ?? clean.theme),
      );
      return { bytes: Buffer.from(html, "utf8"), warnings: [] };
    }
    case "md":
      return {
        bytes: Buffer.from(toMarkdown(clean), "utf8"),
        warnings: ["Markdown export contains topic hierarchy only (notes/tasks/styles omitted)."],
      };
    case "opml":
      return {
        bytes: Buffer.from(toOpml(clean), "utf8"),
        warnings: ["OPML export preserves hierarchy/notes/links only."],
      };
    case "mmd":
      return {
        bytes: Buffer.from(toMermaid(clean), "utf8"),
        warnings: ["Mermaid mindmap export contains topic hierarchy only."],
      };
    case "mm":
      return {
        bytes: Buffer.from(toFreemind(clean), "utf8"),
        warnings: ["FreeMind .mm export is lossy for Mindloom-specific metadata."],
      };
    case "xmind":
      return {
        bytes: toXmind(clean),
        warnings: ["XMind export is lossy for Mindloom-specific metadata."],
      };
    case "tsv":
      return {
        bytes: Buffer.from(mapToTsv(clean), "utf8"),
        warnings: ["TSV export flattens the map into tabular rows."],
      };
  }
}

/** Persist an edited document safely, preventing silent lossy overwrites of `.mmap` or foreign files. */
export function saveEditedDoc(params: {
  sourcePath: string;
  sourceFormat: InputFormat;
  doc: MindMapDoc;
  outputPath?: string;
  allowLossyMmapOverwrite?: boolean;
  ctx: McpFileContext;
}): { savedPath: string; format: ExportFormat; bytesWritten: number; warnings: string[] } {
  const { sourcePath, sourceFormat, outputPath, allowLossyMmapOverwrite, ctx } = params;
  const targetPath = outputPath ? resolveSafePath(outputPath, ctx) : sourcePath;
  const isSameFile = targetPath === sourcePath;

  if (isSameFile && sourceFormat === "mmap" && !allowLossyMmapOverwrite) {
    throw new Error(
      `Refusing to overwrite original .mmap file "${sourcePath}" in place because .mmap export can drop unknown MindManager XML/resources. Pass a separate outputPath (recommended: a lossless .mindloom file), or explicitly set allowLossyMmapOverwrite: true.`,
    );
  }
  if (isSameFile && sourceFormat !== "mindloom" && sourceFormat !== "mmap") {
    throw new Error(
      `Refusing to overwrite foreign "${sourceFormat}" source file "${sourcePath}" in place. Pass outputPath (e.g. ending in .mindloom) to save your edits losslessly.`,
    );
  }

  const targetFormat = inferExportFormat(targetPath);
  const stamped: MindMapDoc = normalizeDoc({
    ...params.doc,
    meta: {
      ...params.doc.meta,
      updatedAt: Date.now(),
    },
  });
  const { bytes, warnings } = exportDocToBytes(stamped, targetFormat);
  const bytesWritten = atomicWriteFile(targetPath, bytes, { overwrite: true });
  return { savedPath: targetPath, format: targetFormat, bytesWritten, warnings };
}
