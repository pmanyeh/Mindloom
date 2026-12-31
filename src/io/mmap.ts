import { strToU8, zipSync } from "fflate";
import { emojiToMindManagerIcon } from "../icons";
import type {
  Boundary,
  Callout,
  CrossLink,
  MapNode,
  MindMapDoc,
  NodeId,
  NodeStyle,
} from "../model/types";
import { isDangerousUrl } from "./urlSafety";
import { escapeXmlAttr } from "./xml";

// MindManager `.mmap` writer — the inverse of `src/import/mmap.ts`.
//
// A `.mmap` is a ZIP whose map lives in `Document.xml` (namespace
// http://schemas.mindjet.com/MindManager/Application/2003). We emit the exact element/attribute
// shapes the importer reads, so a Studio map exported here re-imports faithfully, and — with the
// `side` field — a two-sided map round-trips MindManager -> Studio -> MindManager.
//
// IMPORTANT — validation boundary: the importer parses with `removeNSPrefix: true`, so the
// programmatic `parseMmap(toMmap(doc))` round-trip proves our FIELD MAPPING but NOT that real
// MindManager will OPEN the file (it is strict about the schema/scaffolding). The MindManager-open
// scaffolding below (the `<ap:Map>` namespace block, `<ap:StyleGroup>`, per-topic Dirty/Gen) is kept
// in named constants so it can be tuned during a manual MindManager validation pass without touching
// the mapping logic. Until that pass passes, treat the output as "Studio-faithful", not
// "MindManager-verified".
//
// Emitted (round-trips via the importer): topic tree + text (Text@PlainText), notes
// (NotesGroup>NotesXhtmlData@PreviewPlainText), hyperlinks (Hyperlink@Url, dangerous schemes
// dropped), stock icons (curated emoji -> Icon@IconType), the two-sided side (Offset@CX sign on a
// depth-1 main + the root's SubTopicsShape LeftAndRight), relationships
// (Relationships>Relationship>2x ObjectReference@OIdRef), boundaries (Topic>OneBoundary, only when a
// boundary's node set equals a topic's full subtree — else dropped), and floating topics.
// Now also round-trips (Phase 8, item 8): tags (Topic>TextLabels), task info (Task@TaskPriority /
// TaskPercentage / StartDate / DeadlineDate / Resources), and embedded PNG/JPEG images (Topic>OneImage
// + a bin/ archive entry) — each matched to the importer's own extractor.
// Write-only (emitted but the importer doesn't read back): collapsed state. Dropped: rich text,
// attachments, per-node style, callouts, freeform pos, per-branch layout, summaries, conditional
// rules, backdrop, theme — none have a round-trip path today.

// Pinned so the ZIP is byte-reproducible (same pattern as src/io/ooxml.ts).
const FIXED_MTIME = Date.parse("1980-01-01T00:00:00Z");

const XML_DECL = '<?xml version="1.0" encoding="UTF-8" standalone="no"?>';
const XML_CLIENT = '<?xml-client name="MindManager" version="20.0.0" platform="Windows"?>';

// The <ap:Map> namespace + schemaLocation block, copied verbatim from a real MindManager export so
// MindManager recognises the document. Treated as an opaque constant — do not paraphrase.
const MAP_NS = [
  'xmlns:ap="http://schemas.mindjet.com/MindManager/Application/2003"',
  'xmlns:cor="http://schemas.mindjet.com/MindManager/Core/2003"',
  'xmlns:pri="http://schemas.mindjet.com/MindManager/Primitive/2003"',
  'xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"',
  'xsi:schemaLocation="http://schemas.mindjet.com/MindManager/Application/2003 http://schemas.mindjet.com/MindManager/Application/2003 http://schemas.mindjet.com/MindManager/Core/2003 http://schemas.mindjet.com/MindManager/Core/2003 http://schemas.mindjet.com/MindManager/Primitive/2003 http://schemas.mindjet.com/MindManager/Primitive/2003"',
].join(" ");

// Change-tracking metadata MindManager stamps on every element. The importer ignores it; included as
// constants so exported files look native.
const META = 'Dirty="0000000000000001" Gen="0000000000000000"';

// Compatibility flags telling MindManager this map already uses modern schema conventions
// (prevents legacy 2004 migration passes on open).
const UPDATE_COMPAT =
  '<cor:Custom Index="0" Uri="http://schemas.mindjet.com/MindManager/UpdateCompatibility/2004" Dirty="0000000000000000" cst0:UpdatedCategories="true" cst0:UpdatedTextLabelSetIds="true" cst0:UpdatedVisibilityStyle="true" cst0:UpdatedDuration="true" cst0:UpdatedBusinessTasks="true" cst0:UpdatedGanttViewProperties="true" cst0:UpdatedNamedView="true" cst0:UpdatedMainTopicsOrder="true" cst0:UpdatedTopicLineWeights="true" cst0:UpdatedSmartFillToConditionalFormatting="true" cst0:UpdatedTaskHighlightingToConditionalFormatting="true" xmlns:cst0="http://schemas.mindjet.com/MindManager/UpdateCompatibility/2004"/>';

// Complete neutral defaults for `<ap:StyleGroup>` so MindManager's layout/rendering engine has
// valid shape, layout, font, spacing, and structure defaults for every topic level and overlay.
const DEFAULT_SUBTOPICS_SHAPE =
  '<ap:DefaultSubTopicsShape SubTopicsAlignment="urn:mindjet:Center" SubTopicsConnectionPoint="urn:mindjet:Outside" SubTopicsConnectionStyle="urn:mindjet:RoundedElbow" SubTopicsGrowth="urn:mindjet:Horizontal" SubTopicsGrowthDirection="urn:mindjet:AutomaticHorizontal" SubTopicsShape="urn:mindjet:Vertical" SubTopicsVerticalAlignment="urn:mindjet:Middle" SubTopicsVerticalGrowthDirection="urn:mindjet:AutomaticVertical" Dirty="0000000000000000" DistanceFromParent="2." VerticalDistanceFromParent="2." DistanceBetweenSiblings="2." VerticalDistanceBetweenSiblings="2." SubTopicsAlignmentDualVertical="urn:mindjet:Bottom" SubTopicsTreeConnectionPoint="urn:mindjet:Inside" VerticalSubTopicsConnectionStyle="urn:mindjet:RoundedElbow" VerticalSubTopicsConnectionPoint="urn:mindjet:Outside" VerticalSubTopicsTreeConnectionPoint="urn:mindjet:Inside"/>';

const STYLE_GROUP = [
  "<ap:StyleGroup>",
  "<ap:RootTopicDefaultsGroup>",
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="ffecf4fa" LineColor="ff3283c0"/>',
  '<ap:DefaultText TextAlignment="urn:mindjet:Center" TextCapitalization="urn:mindjet:SentenceStyle" VerticalTextAlignment="urn:mindjet:Top" Dirty="0000000000000000" ReadOnly="false">',
  '<ap:Font Size="14." Color="ff000000" Name="Segoe UI" Bold="false" Italic="false" Underline="false" Strikethrough="false"/></ap:DefaultText>',
  '<ap:DefaultSubTopicShape SubTopicShape="urn:mindjet:RoundedRectangle" Dirty="0000000000000000" LeftMargin="4." RightMargin="4." TopMargin="4." BottomMargin="4." VerticalLeftMargin="4." VerticalRightMargin="4." VerticalTopMargin="4." VerticalBottomMargin="4." VerticalSubTopicShape="urn:mindjet:RoundedRectangle"/>',
  '<ap:DefaultLabelFloatingTopicShape LabelFloatingTopicShape="urn:mindjet:None" Dirty="0000000000000000" LeftMargin="0." RightMargin="0." TopMargin="0." BottomMargin="0." VerticalLeftMargin="2.5" VerticalRightMargin="2.5" VerticalTopMargin="2.5" VerticalBottomMargin="2.5" VerticalLabelFloatingTopicShape="urn:mindjet:None"/>',
  '<ap:DefaultCalloutFloatingTopicShape CalloutFloatingTopicShape="urn:mindjet:None" Dirty="0000000000000000" LeftMargin="0." RightMargin="0." TopMargin="0." BottomMargin="0." VerticalLeftMargin="2.5" VerticalRightMargin="2.5" VerticalTopMargin="2.5" VerticalBottomMargin="2.5" VerticalCalloutFloatingTopicShape="urn:mindjet:None"/>',
  '<ap:DefaultTopicLayout TopicLayoutHorizontalAlignment="urn:mindjet:Center" TopicLayoutVerticalAlignment="urn:mindjet:Center" TopicTextAndImagePosition="urn:mindjet:TextRightImageLeft" TopicWidthControl="urn:mindjet:AutoWidth" Dirty="0000000000000000" Width="80." MinimumHeight="5." Padding="2." IsUsingFixedSize="false" FixedWidth="75." FixedHeight="25." IsTidy="false"/>',
  '<ap:DefaultSubTopicsShape SubTopicsAlignment="urn:mindjet:Center" SubTopicsConnectionPoint="urn:mindjet:Outside" SubTopicsConnectionStyle="urn:mindjet:RoundedElbow" SubTopicsGrowth="urn:mindjet:Horizontal" SubTopicsGrowthDirection="urn:mindjet:LeftAndRight" SubTopicsShape="urn:mindjet:Vertical" SubTopicsShapeWidthFactor="1." SubTopicsVerticalAlignment="urn:mindjet:Middle" SubTopicsVerticalGrowthDirection="urn:mindjet:UpAndDown" Dirty="0000000000000000" DistanceFromParent="2." VerticalDistanceFromParent="2." DistanceBetweenSiblings="2." VerticalDistanceBetweenSiblings="2." SubTopicsDepth="1" SubTopicsAlignmentDualVertical="urn:mindjet:Bottom" SubTopicsTreeConnectionPoint="urn:mindjet:Inside" VerticalSubTopicsConnectionStyle="urn:mindjet:RoundedElbow" VerticalSubTopicsConnectionPoint="urn:mindjet:Outside" VerticalSubTopicsTreeConnectionPoint="urn:mindjet:Inside"/>',
  '<ap:DefaultSubTopicsVisibility Dirty="0000000000000000" Hidden="false"/>',
  '<ap:DefaultImageThumbnailSize ThumbnailSize="20." Dirty="0000000000000000" MaxFullSize="300."/>',
  "</ap:RootTopicDefaultsGroup>",
  '<ap:RootSubTopicDefaultsGroup Level="0">',
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="ffecf4fa" LineColor="ff3283c0"/>',
  '<ap:DefaultText TextAlignment="urn:mindjet:Left" TextCapitalization="urn:mindjet:None" Dirty="0000000000000000" ReadOnly="false"><ap:Font Size="12." Color="ff000000" Name="Segoe UI" Bold="false" Italic="false" Underline="false" Strikethrough="false"/></ap:DefaultText>',
  '<ap:DefaultSubTopicShape SubTopicShape="urn:mindjet:Capsule" Dirty="0000000000000000" LeftMargin="0.5" RightMargin="0.5" TopMargin="2." BottomMargin="2." VerticalLeftMargin="0.5" VerticalRightMargin="0.5" VerticalTopMargin="2." VerticalBottomMargin="2." VerticalSubTopicShape="urn:mindjet:Capsule"/>',
  '<ap:DefaultTopicLayout TopicLayoutHorizontalAlignment="urn:mindjet:Center" TopicLayoutVerticalAlignment="urn:mindjet:Center" TopicTextAndImagePosition="urn:mindjet:TextRightImageLeft" Dirty="0000000000000000" Width="120." Padding="2." IsUsingFixedSize="false" IsTidy="false"/>',
  DEFAULT_SUBTOPICS_SHAPE,
  '<ap:DefaultSubTopicsVisibility Dirty="0000000000000000" Hidden="false"/>',
  "</ap:RootSubTopicDefaultsGroup>",
  '<ap:RootSubTopicDefaultsGroup Level="1">',
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="00000000"/>',
  '<ap:DefaultText TextAlignment="urn:mindjet:Left" TextCapitalization="urn:mindjet:None" Dirty="0000000000000000" ReadOnly="false"><ap:Font Size="10." Color="ff000000" Name="Segoe UI" Bold="false" Italic="false" Underline="false" Strikethrough="false"/></ap:DefaultText>',
  '<ap:DefaultSubTopicShape SubTopicShape="urn:mindjet:Line" Dirty="0000000000000000" LeftMargin="0.8" RightMargin="0.8" TopMargin="0.8" BottomMargin="0.8" VerticalLeftMargin="0.8" VerticalRightMargin="0.8" VerticalTopMargin="0.8" VerticalBottomMargin="0.8" VerticalSubTopicShape="urn:mindjet:Line"/>',
  '<ap:DefaultTopicLayout TopicLayoutHorizontalAlignment="urn:mindjet:Center" TopicLayoutVerticalAlignment="urn:mindjet:Center" TopicTextAndImagePosition="urn:mindjet:TextRightImageLeft" Dirty="0000000000000000" Width="60." Padding="1." IsUsingFixedSize="false" IsTidy="false"/>',
  DEFAULT_SUBTOPICS_SHAPE,
  '<ap:DefaultSubTopicsVisibility Dirty="0000000000000000" Hidden="false"/>',
  "</ap:RootSubTopicDefaultsGroup>",
  "<ap:CalloutTopicDefaultsGroup>",
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="fffbd1bc" LineColor="ffcf4d0c"/>',
  '<ap:DefaultText TextAlignment="urn:mindjet:Left" TextCapitalization="urn:mindjet:None" Dirty="0000000000000000" ReadOnly="false"><ap:Font Size="10." Color="ff000000" Name="Segoe UI" Bold="false" Italic="false" Underline="false" Strikethrough="false"/></ap:DefaultText>',
  '<ap:DefaultCalloutFloatingTopicShape CalloutFloatingTopicShape="urn:mindjet:Capsule" Dirty="0000000000000000" LeftMargin="0.5" RightMargin="0.5" TopMargin="2." BottomMargin="2." VerticalLeftMargin="0.5" VerticalRightMargin="0.5" VerticalTopMargin="2." VerticalBottomMargin="2." VerticalCalloutFloatingTopicShape="urn:mindjet:Capsule"/>',
  '<ap:DefaultTopicLayout TopicLayoutHorizontalAlignment="urn:mindjet:Center" TopicLayoutVerticalAlignment="urn:mindjet:Center" TopicTextAndImagePosition="urn:mindjet:TextRightImageLeft" Dirty="0000000000000000" Width="61." Padding="2." IsUsingFixedSize="false" IsTidy="false"/>',
  DEFAULT_SUBTOPICS_SHAPE,
  '<ap:DefaultSubTopicsVisibility Dirty="0000000000000000" Hidden="false"/>',
  "</ap:CalloutTopicDefaultsGroup>",
  "<ap:LabelTopicDefaultsGroup>",
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="ffecf4fa" LineColor="ff3283c0"/>',
  '<ap:DefaultText TextAlignment="urn:mindjet:Left" TextCapitalization="urn:mindjet:None" Dirty="0000000000000000" ReadOnly="false"><ap:Font Size="12." Color="ff000000" Name="Segoe UI" Bold="false" Italic="false" Underline="false" Strikethrough="false"/></ap:DefaultText>',
  '<ap:DefaultLabelFloatingTopicShape LabelFloatingTopicShape="urn:mindjet:Capsule" Dirty="0000000000000000" LeftMargin="0.5" RightMargin="0.5" TopMargin="2." BottomMargin="2." VerticalLeftMargin="0.5" VerticalRightMargin="0.5" VerticalTopMargin="2." VerticalBottomMargin="2." VerticalLabelFloatingTopicShape="urn:mindjet:Capsule"/>',
  '<ap:DefaultTopicLayout TopicLayoutHorizontalAlignment="urn:mindjet:Center" TopicLayoutVerticalAlignment="urn:mindjet:Center" TopicTextAndImagePosition="urn:mindjet:TextRightImageLeft" Dirty="0000000000000000" Width="90." Padding="2." IsUsingFixedSize="false" IsTidy="false"/>',
  DEFAULT_SUBTOPICS_SHAPE,
  '<ap:DefaultSubTopicsVisibility Dirty="0000000000000000" Hidden="false"/>',
  "</ap:LabelTopicDefaultsGroup>",
  "<ap:RelationshipDefaultsGroup>",
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="00000000" LineColor="ffcf4d0c"/>',
  '<ap:DefaultLineStyle LineDashStyle="urn:mindjet:Dash" Dirty="0000000000000000" LineWidth="1.5"/>',
  '<ap:DefaultConnectionStyle ConnectionShape="urn:mindjet:NoArrow" Index="0" Dirty="0000000000000000"/>',
  '<ap:DefaultConnectionStyle ConnectionShape="urn:mindjet:Arrow" Index="1" Dirty="0000000000000000"/>',
  '<ap:DefaultRelationshipLineShape LineShape="urn:mindjet:Bezier" Dirty="0000000000000000"/>',
  "</ap:RelationshipDefaultsGroup>",
  "<ap:BoundaryDefaultsGroup>",
  '<ap:DefaultLineStyle LineDashStyle="urn:mindjet:Solid" Dirty="0000000000000000" LineWidth="1.5"/>',
  '<ap:DefaultBoundaryShape BoundaryShape="urn:mindjet:CurvedLine" Dirty="0000000000000000" Margin="0."/>',
  '<ap:DefaultColor Dirty="0000000000000000" FillColor="fffbd1bc" LineColor="ffcf4d0c"/>',
  "</ap:BoundaryDefaultsGroup>",
  '<ap:Structure StructureGrowthDirection="urn:mindjet:Automatic" Dirty="0000000000000000" UseAutoLayout="true" MinimumMainTopicsHeight="12." FadeNotSelectedObjects="true" UseCurveAntialiasing="true" UseTextAntialiasing="true" MainTopicLineWidth="0.529" VerticalMainTopicLineWidth="0.529" SiblingSpacing="0." ParentChildSpacing="0." UseOrganicLines="false" HideCollapseSign="false" UseLineWidthForAllTopics="true"/>',
  '<ap:BackgroundFill Dirty="0000000000000000" FillColor="ffffffff"/>',
  "</ap:StyleGroup>",
].join("");

const DOC_GROUP =
  '<ap:DocumentGroup><ap:Version Dirty="0000000000000000" Major="1"/><ap:LayoutOptions FloatingTopicLayout="urn:mindjet:NewLayout" Dirty="0000000000000000"/></ap:DocumentGroup>';

// Sanitise + escape a user string for an XML attribute. Two things `escapeXmlAttr` alone doesn't do:
// (1) normalise CRLF/CR to LF — a bare CR is folded to LF by XML end-of-line normalisation, so an
// unescaped CR would silently drop on re-import; (2) strip the C0 control chars XML 1.0 cannot
// represent (NUL etc.), which would otherwise make the document non-well-formed for a strict reader
// like MindManager. TAB and LF are kept. Done char-by-char to avoid a control-char regex (biome's
// noControlCharactersInRegex), matching urlSafety.ts.
function sanitizeText(s: string): string {
  let out = "";
  for (let i = 0; i < s.length; i++) {
    const code = s.charCodeAt(i);
    if (code === 0x0d) {
      out += "\n"; // CR / CRLF -> single LF
      if (s.charCodeAt(i + 1) === 0x0a) i++;
    } else if (code === 0x09 || code === 0x0a || code >= 0x20) {
      out += s[i];
    }
    // else: an XML-1.0-illegal C0 control char — dropped
  }
  return out;
}

// XML 1.0 §3.3.3 attribute-value normalization turns literal LF/TAB into spaces in compliant
// parsers (including MindManager); encode them as character references so multi-line topics survive.
const esc = (s: string): string =>
  escapeXmlAttr(sanitizeText(s)).replace(/\n/g, "&#xA;").replace(/\t/g, "&#x9;");

// --- deterministic OId (no time/randomness so the export is byte-stable) ----------------------------

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

// 16 bytes -> 24-char base64 (the MindManager OId form). Local encoder because `btoa` is DOM-only and
// absent on the node/vitest path.
function base64Of(bytes: Uint8Array): string {
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i];
    const b1 = i + 1 < bytes.length ? bytes[i + 1] : 0;
    const b2 = i + 2 < bytes.length ? bytes[i + 2] : 0;
    out += B64[b0 >> 2];
    out += B64[((b0 & 3) << 4) | (b1 >> 4)];
    out += i + 1 < bytes.length ? B64[((b1 & 15) << 2) | (b2 >> 6)] : "=";
    out += i + 2 < bytes.length ? B64[b2 & 63] : "=";
  }
  return out;
}

// A 16-byte value derived purely from the node id (four FNV-1a streams), shaped as an RFC-4122 v4
// GUID, then base64 — the importer reads this back as the node id, and relationships/boundaries
// reference the same value. Deterministic: identical input -> identical OId -> byte-stable export.
function oidFor(id: string): string {
  const bytes = new Uint8Array(16);
  for (let k = 0; k < 4; k++) {
    let h = (0x811c9dc5 ^ Math.imul(k + 1, 0x01000193)) >>> 0;
    for (let i = 0; i < id.length; i++) {
      h ^= id.charCodeAt(i);
      h = Math.imul(h, 0x01000193);
    }
    bytes[k * 4] = (h >>> 24) & 0xff;
    bytes[k * 4 + 1] = (h >>> 16) & 0xff;
    bytes[k * 4 + 2] = (h >>> 8) & 0xff;
    bytes[k * 4 + 3] = h & 0xff;
  }
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant
  return base64Of(bytes);
}

// --- image binaries (Phase 8: writer fidelity) -----------------------------------------------------

// Reverse of base64Of — decode a standard-alphabet base64 string to bytes (no btoa/atob: DOM-only,
// absent on the node/vitest path). Ignores whitespace + trailing '='.
const B64_INV = (() => {
  const inv = new Int16Array(128).fill(-1);
  for (let i = 0; i < B64.length; i++) inv[B64.charCodeAt(i)] = i;
  return inv;
})();
function base64Decode(b64: string): Uint8Array {
  const clean = b64.replace(/[^A-Za-z0-9+/]/g, "");
  const n = Math.floor((clean.length * 3) / 4);
  const out = new Uint8Array(n);
  let o = 0;
  for (let i = 0; i < clean.length; i += 4) {
    const c0 = B64_INV[clean.charCodeAt(i)] ?? 0;
    const c1 = B64_INV[clean.charCodeAt(i + 1)] ?? 0;
    const c2 = i + 2 < clean.length ? (B64_INV[clean.charCodeAt(i + 2)] ?? 0) : 0;
    const c3 = i + 3 < clean.length ? (B64_INV[clean.charCodeAt(i + 3)] ?? 0) : 0;
    if (o < n) out[o++] = (c0 << 2) | (c1 >> 4);
    if (o < n) out[o++] = ((c1 & 15) << 4) | (c2 >> 2);
    if (o < n) out[o++] = ((c2 & 3) << 6) | c3;
  }
  return out;
}

/** Parse a `data:<mime>;base64,<payload>` URL into its mime + bytes, or null if not a base64 data URL. */
function parseDataUrl(url: string): { mime: string; bytes: Uint8Array } | null {
  const m = url.match(/^data:([^;,]*);base64,(.*)$/s);
  if (!m) return null;
  try {
    return { mime: m[1], bytes: base64Decode(m[2]) };
  } catch {
    return null;
  }
}

/** MindManager's XSD ImageType for a data-URL mime — only PngImage is both browser-renderable and
 *  in MindManager's `pri:ImageType` enum (`JpegImage` is not a valid enum member in XSD). */
function imageTypeFor(mime: string): string | null {
  if (mime === "image/png") return "PngImage";
  return null;
}

/** Deterministic archive filename for a node's embedded image (a hex FNV-1a of the node id) — so the
 *  export stays byte-stable and the Uri matches the bin entry. */
function binNameFor(id: string, prefix = "img"): string {
  let h = 0x811c9dc5 >>> 0;
  for (let i = 0; i < id.length; i++) {
    h ^= id.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return `bin/${prefix}-${(h >>> 0).toString(16).padStart(8, "0")}.bin`;
}

interface AttachmentEntry {
  binName: string;
  name: string;
}

function attachmentGroupXml(id: string, atts?: AttachmentEntry[]): string {
  if (!atts?.length) return "";
  const items = atts
    .map(
      (a, i) =>
        `<ap:AttachmentData ${META} OId="${oidFor(` att:${id}:${i}`)}" FileName="${esc(a.name)}" Type="urn:mindjet:File"><cor:Uri>mmarch://${a.binName}</cor:Uri></ap:AttachmentData>`,
    )
    .join("");
  return `<ap:AttachmentGroup>${items}</ap:AttachmentGroup>`;
}

function hyperlinksXml(primary?: string, extras?: string[]): string {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of [primary, ...(extras ?? [])]) {
    if (!raw || isDangerousUrl(raw) || seen.has(raw)) continue;
    seen.add(raw);
    out.push(`<ap:Hyperlink Url="${esc(raw)}"/>`);
  }
  return out.join("");
}

// --- tree helpers ----------------------------------------------------------------------------------

function collectCalloutIds(callout: Callout, into: Set<string>): void {
  into.add(callout.id);
  for (const c of callout.children ?? []) collectIds(c, into);
  for (const nc of callout.callouts ?? []) collectCalloutIds(nc, into);
}

function collectIds(node: MapNode, into: Set<string>): void {
  into.add(node.id);
  for (const c of node.children) collectIds(c, into);
  for (const co of node.callouts ?? []) collectCalloutIds(co, into);
}

/** Convert CSS #rgb / #rrggbb to MindManager 8-hex AARRGGBB (opaque ff prefix). */
function hexToArgb(hex?: string): string | null {
  if (!hex) return null;
  const m6 = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (m6) return `ff${m6[1].toLowerCase()}`;
  const m3 = /^#([0-9a-f])([0-9a-f])([0-9a-f])$/i.exec(hex.trim());
  if (m3) return `ff${m3[1]}${m3[1]}${m3[2]}${m3[2]}${m3[3]}${m3[3]}`.toLowerCase();
  return null;
}

function setEq(a: Set<string>, b: Set<string>): boolean {
  if (a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}

// The importer turns a `<ap:OneBoundary>` into a boundary over the topic's WHOLE subtree, so the
// inverse is only faithful when a boundary's node set equals some topic's full subtree. Returns that
// topic's id, or null (the boundary is then dropped — an arbitrary cross-branch selection has no
// lossless representation in MindManager's subtree model).
function collectTreeIds(node: MapNode, into: Set<string>): void {
  into.add(node.id);
  for (const c of node.children) collectTreeIds(c, into);
}

function boundaryXml(nodeId: string, b: Boundary): string {
  const bParts: string[] = [];
  const argb = hexToArgb(b.color);
  if (argb) {
    bParts.push(`<ap:Color FillColor="26${argb.slice(2)}" LineColor="${argb}"/>`);
  }
  if (b.dash) {
    const dashMap = { solid: "Solid", dashed: "Dash", dotted: "RoundDot" } as const;
    bParts.push(`<ap:LineStyle LineDashStyle="urn:mindjet:${dashMap[b.dash]}"/>`);
  }
  if (b.shape) {
    const shapeMap = {
      roundRect: "CurvedRectangle",
      rect: "Rectangle",
      ellipse: "CurvedLine",
      cloud: "Scallops",
      polygon: "Zigzag",
    } as const;
    bParts.push(`<ap:BoundaryShape BoundaryShape="urn:mindjet:${shapeMap[b.shape]}"/>`);
  }
  const inner = bParts.join("");
  return inner
    ? `<ap:OneBoundary><ap:Boundary ${META} OId="${oidFor(` boundary:${nodeId}`)}">${inner}</ap:Boundary></ap:OneBoundary>`
    : `<ap:OneBoundary><ap:Boundary ${META} OId="${oidFor(` boundary:${nodeId}`)}"/></ap:OneBoundary>`;
}

function findSubtreeMatch(roots: MapNode[], target: Set<string>): NodeId | null {
  const stack = [...roots];
  while (stack.length > 0) {
    const n = stack.pop() as MapNode;
    const sub = new Set<string>();
    collectTreeIds(n, sub);
    if (setEq(sub, target)) return n.id;
    for (const c of n.children) stack.push(c);
  }
  return null;
}

// --- XML emit --------------------------------------------------------------------------------------

/** A node's embedded image, resolved to its archive entry (the bin bytes live in `bins`). */
interface ImageEntry {
  binName: string;
  imageType: string;
  /** Display size in mm (from the model's px at 96dpi), or 0 when unspecified. */
  widthMm: number;
  heightMm: number;
}

/** MindManager lays out depth-1 left-side main topics clockwise (bottom → top) inside the central
 *  topic's <ap:SubTopics>, while our layout stacks both sides top → bottom. Reverse only the
 *  left-side slots in-place so visual order matches MindManager and pairs with parseMmap. */
function reverseLeftMains(children: readonly MapNode[]): MapNode[] {
  const lefts = children.filter((c) => c.side === "left");
  if (lefts.length < 2) return [...children];
  let li = lefts.length - 1;
  return children.map((c) => (c.side === "left" ? lefts[li--] : c));
}

function fontXml(style: NodeStyle | undefined): string {
  if (!style) return "<ap:Font/>";
  const attrs: string[] = [];
  const color = hexToArgb(style.color);
  if (color) attrs.push(`Color="${color}"`);
  if (style.fontFamily) attrs.push(`Name="${esc(style.fontFamily)}"`);
  if (style.fontSize) {
    const sz = Number.parseFloat(style.fontSize);
    if (Number.isFinite(sz) && sz > 0) attrs.push(`Size="${sz}"`);
  }
  if (style.fontWeight === "bold" || style.fontWeight === "700") attrs.push(`Bold="true"`);
  if (style.fontStyle === "italic") attrs.push(`Italic="true"`);
  if (style.textDecoration?.includes("underline")) attrs.push(`Underline="true"`);
  if (style.textDecoration?.includes("line-through")) attrs.push(`Strikethrough="true"`);
  return attrs.length > 0 ? `<ap:Font ${attrs.join(" ")}/>` : "<ap:Font/>";
}

function topicColorXml(style: NodeStyle | undefined): string {
  if (!style) return "";
  const attrs: string[] = [];
  const fill = hexToArgb(style.background);
  if (fill) attrs.push(`FillColor="${fill}"`);
  const borderMatch = style.border?.match(/#[0-9a-fA-F]{3,6}/)?.[0];
  const line = hexToArgb(borderMatch);
  if (line) attrs.push(`LineColor="${line}"`);
  return attrs.length > 0 ? `<ap:Color ${attrs.join(" ")}/>` : "";
}

function calloutXml(
  callout: Callout,
  oid: (id: string) => string,
  boundaryHeads: Map<NodeId, Boundary>,
  imageInfo: Map<string, ImageEntry>,
  attachmentInfo: Map<string, AttachmentEntry[]>,
): string {
  // Emit Callout Topic strictly in MindManagerApplication.xsd `<ap:Topic>` xsd:sequence order:
  // SubTopics → FloatingTopics → OneBoundary → OneImage → TopicViewGroup → Text → Color →
  // NotesGroup → Offset → IconsGroup → CalloutFloatingTopicShape → Hyperlink → AttachmentGroup →
  // Task → TextLabels.
  const parts = [`<ap:Topic ${META} OId="${oid(callout.id)}">`];
  if (callout.children?.length) {
    const kids = callout.children
      .map((c) => topicXml(c, 2, oid, boundaryHeads, false, imageInfo, attachmentInfo))
      .join("");
    parts.push(`<ap:SubTopics>${kids}</ap:SubTopics>`);
  }
  if (callout.callouts?.length) {
    const nested = callout.callouts
      .map((nc) => calloutXml(nc, oid, boundaryHeads, imageInfo, attachmentInfo))
      .join("");
    parts.push(`<ap:FloatingTopics>${nested}</ap:FloatingTopics>`);
  }
  const coBnd = boundaryHeads.get(callout.id);
  if (coBnd) parts.push(boundaryXml(callout.id, coBnd));
  const img = imageInfo.get(callout.id);
  if (img) {
    const size =
      img.widthMm > 0 && img.heightMm > 0
        ? `<ap:ImageSize Width="${img.widthMm.toFixed(2)}" Height="${img.heightMm.toFixed(2)}"/>`
        : "";
    parts.push(
      `<ap:OneImage><ap:Image ${META} OId="${oidFor(` image:${callout.id}`)}"><ap:ImageData ImageType="urn:mindjet:${img.imageType}"><cor:Uri>mmarch://${img.binName}</cor:Uri></ap:ImageData>${size}</ap:Image></ap:OneImage>`,
    );
  }
  parts.push(
    `<ap:TopicViewGroup ViewIndex="0"><ap:Collapsed Collapsed="${callout.collapsed ? "true" : "false"}"/></ap:TopicViewGroup>`,
  );
  parts.push(
    `<ap:Text PlainText="${esc((callout.text ?? "").replace(/\r?\n+$/, ""))}" ReadOnly="false"><ap:Font/></ap:Text>`,
  );
  const argb = hexToArgb(callout.color);
  if (argb) {
    parts.push(`<ap:Color FillColor="${argb}" LineColor="${argb}"/>`);
  }
  if (callout.note) {
    parts.push(
      `<ap:NotesGroup><ap:NotesXhtmlData PreviewPlainText="${esc(callout.note)}"/></ap:NotesGroup>`,
    );
  }
  // MindManager callout offsets are in mm with screen Y (+Y down, -Y up; verified on MindManager 20.1.231).
  const cxMm = ((callout.dx * 25.4) / 96).toFixed(2);
  const cyPx = callout.dy <= 0 ? callout.dy - 18 : callout.dy + 18;
  const cyMm = ((cyPx * 25.4) / 96).toFixed(2);
  parts.push(`<ap:Offset CX="${cxMm}" CY="${cyMm}"/>`);
  const iconTypes = (callout.icons ?? [])
    .map(emojiToMindManagerIcon)
    .filter((t): t is string => t !== null);
  if (iconTypes.length > 0) {
    const icons = iconTypes
      .map((t) => `<ap:Icon xsi:type="ap:StockIcon" IconType="urn:mindjet:${t}"/>`)
      .join("");
    parts.push(`<ap:IconsGroup><ap:Icons>${icons}</ap:Icons></ap:IconsGroup>`);
  }
  parts.push(
    '<ap:CalloutFloatingTopicShape CalloutFloatingTopicShape="urn:mindjet:Capsule" VerticalCalloutFloatingTopicShape="urn:mindjet:Capsule"/>',
  );
  const coLinks = hyperlinksXml(callout.hyperlink, callout.hyperlinks);
  if (coLinks) parts.push(coLinks);
  const coAtts = attachmentGroupXml(callout.id, attachmentInfo.get(callout.id));
  if (coAtts) parts.push(coAtts);
  if (callout.task) {
    const t = callout.task;
    const attrs: string[] = [];
    if (t.priority !== undefined) attrs.push(`TaskPriority="urn:mindjet:Prio${t.priority}"`);
    if (t.progress !== undefined)
      attrs.push(`TaskPercentage="${Math.round(Math.max(0, Math.min(1, t.progress)) * 100)}"`);
    if (t.start) attrs.push(`StartDate="${t.start}T00:00:00"`);
    if (t.due) attrs.push(`DeadlineDate="${t.due}T00:00:00"`);
    if (
      typeof t.durationDays === "number" &&
      Number.isFinite(t.durationDays) &&
      t.durationDays > 0
    ) {
      const mins = Math.max(1, Math.round(t.durationDays * 480));
      const hrs = Math.round(mins / 60);
      attrs.push(`DurationUnit="urn:mindjet:Day" DurationHours="${hrs}" DurationMinutes="${mins}"`);
    }
    if (t.resources?.length) attrs.push(`Resources="${esc(t.resources.join(","))}"`);
    if (attrs.length) parts.push(`<ap:Task ${attrs.join(" ")}/>`);
  }
  if (callout.tags?.length) {
    const labels = callout.tags.map((t) => `<ap:TextLabel TextLabelName="${esc(t)}"/>`).join("");
    parts.push(`<ap:TextLabels>${labels}</ap:TextLabels>`);
  }
  parts.push("</ap:Topic>");
  return parts.join("");
}

function topicXml(
  node: MapNode,
  depth: number,
  oid: (id: string) => string,
  boundaryHeads: Map<NodeId, Boundary>,
  central: boolean,
  imageInfo: Map<string, ImageEntry>,
  attachmentInfo: Map<string, AttachmentEntry[]>,
  extraFloatingInner = "",
): string {
  // Emit child elements strictly in MindManagerApplication.xsd `<ap:Topic>` xsd:sequence order:
  // SubTopics → FloatingTopics → OneBoundary → OneImage → TopicViewGroup → Text → Color →
  // NotesGroup → Offset → IconsGroup → SubTopicsShape → Hyperlink → AttachmentGroup → Task → TextLabels.
  const parts = [`<ap:Topic ${META} OId="${oid(node.id)}">`];
  if (node.children.length > 0) {
    const ordered = central && depth === 0 ? reverseLeftMains(node.children) : node.children;
    const kids = ordered
      .map((c) => topicXml(c, depth + 1, oid, boundaryHeads, central, imageInfo, attachmentInfo))
      .join("");
    parts.push(`<ap:SubTopics>${kids}</ap:SubTopics>`);
  }
  const calloutInner = (node.callouts ?? [])
    .map((c) => calloutXml(c, oid, boundaryHeads, imageInfo, attachmentInfo))
    .join("");
  const floatingInner = `${extraFloatingInner}${calloutInner}`;
  if (floatingInner) {
    parts.push(`<ap:FloatingTopics>${floatingInner}</ap:FloatingTopics>`);
  }
  // A child element is required: an empty self-closing <ap:OneBoundary/> parses to "" (falsy), which
  // the importer's `if (topic.OneBoundary)` would skip — the real file nests an <ap:Boundary>.
  const bnd = boundaryHeads.get(node.id);
  if (bnd) parts.push(boundaryXml(node.id, bnd));
  // Embedded image → OneImage referencing the bin entry (bytes added to the zip by the caller). The
  // ImageSize (mm) lets MindManager + our importer restore the display size.
  const img = imageInfo.get(node.id);
  if (img) {
    const size =
      img.widthMm > 0 && img.heightMm > 0
        ? `<ap:ImageSize Width="${img.widthMm.toFixed(2)}" Height="${img.heightMm.toFixed(2)}"/>`
        : "";
    parts.push(
      `<ap:OneImage><ap:Image ${META} OId="${oidFor(` image:${node.id}`)}"><ap:ImageData ImageType="urn:mindjet:${img.imageType}"><cor:Uri>mmarch://${img.binName}</cor:Uri></ap:ImageData>${size}</ap:Image></ap:OneImage>`,
    );
  }
  parts.push(
    `<ap:TopicViewGroup ViewIndex="0"><ap:Collapsed Collapsed="${node.collapsed ? "true" : "false"}"/></ap:TopicViewGroup>`,
  );
  parts.push(
    `<ap:Text PlainText="${esc((node.topic ?? "").replace(/\r?\n+$/, ""))}" ReadOnly="false">${fontXml(node.style)}</ap:Text>`,
  );
  const colorXml = topicColorXml(node.style);
  if (colorXml) parts.push(colorXml);
  if (node.note) {
    parts.push(
      `<ap:NotesGroup><ap:NotesXhtmlData PreviewPlainText="${esc(node.note)}"/></ap:NotesGroup>`,
    );
  }
  // Two-sided side marker — central main branches only (depth 1). MindManager records the half as the
  // sign of the horizontal offset; the magnitude is just a nudge. `side` is meaningless on a floating
  // subtree (no central axis), so it's gated to the central tree.
  if (central && depth === 1 && (node.side === "left" || node.side === "right")) {
    parts.push(`<ap:Offset CX="${node.side === "left" ? "-2." : "2."}" CY="0."/>`);
  } else if (!central && depth === 0 && node.pos) {
    const cx = ((node.pos.x * 25.4) / 96).toFixed(2);
    const cy = ((node.pos.y * 25.4) / 96).toFixed(2);
    parts.push(`<ap:Offset CX="${cx}" CY="${cy}"/>`);
  }
  const iconTypes = (node.icons ?? [])
    .map(emojiToMindManagerIcon)
    .filter((t): t is string => t !== null);
  if (iconTypes.length > 0) {
    const icons = iconTypes
      .map((t) => `<ap:Icon xsi:type="ap:StockIcon" IconType="urn:mindjet:${t}"/>`)
      .join("");
    parts.push(`<ap:IconsGroup><ap:Icons>${icons}</ap:Icons></ap:IconsGroup>`);
  }
  // The central root carries the two-sided growth direction when any main branch has a side, so
  // MindManager honours the left/right split instead of auto-balancing. (The importer only needs
  // Offset@CX.) Not emitted for floating roots, which have no two-sided axis.
  if (
    central &&
    depth === 0 &&
    node.children.some((c) => c.side === "left" || c.side === "right")
  ) {
    parts.push('<ap:SubTopicsShape SubTopicsGrowthDirection="urn:mindjet:LeftAndRight"/>');
  }
  const topicLinks = hyperlinksXml(node.hyperlink, node.hyperlinks);
  if (topicLinks) parts.push(topicLinks);
  const topicAtts = attachmentGroupXml(node.id, attachmentInfo.get(node.id));
  if (topicAtts) parts.push(topicAtts);
  // Task info → the Task attrs the importer reads: priority (Prio1..9), % complete, start / deadline
  // (ISO local dateTime), resources (comma-joined). Only present fields are written.
  if (node.task) {
    const t = node.task;
    const attrs: string[] = [];
    if (t.priority !== undefined) attrs.push(`TaskPriority="urn:mindjet:Prio${t.priority}"`);
    if (t.progress !== undefined)
      attrs.push(`TaskPercentage="${Math.round(Math.max(0, Math.min(1, t.progress)) * 100)}"`);
    if (t.start) attrs.push(`StartDate="${t.start}T00:00:00"`);
    if (t.due) attrs.push(`DeadlineDate="${t.due}T00:00:00"`);
    if (
      typeof t.durationDays === "number" &&
      Number.isFinite(t.durationDays) &&
      t.durationDays > 0
    ) {
      const mins = Math.max(1, Math.round(t.durationDays * 480));
      const hrs = Math.round(mins / 60);
      attrs.push(`DurationUnit="urn:mindjet:Day" DurationHours="${hrs}" DurationMinutes="${mins}"`);
    }
    if (t.resources?.length) attrs.push(`Resources="${esc(t.resources.join(","))}"`);
    if (attrs.length) parts.push(`<ap:Task ${attrs.join(" ")}/>`);
  }
  // Tags → TextLabels (round-trips through the importer's extractTags).
  if (node.tags?.length) {
    const labels = node.tags.map((t) => `<ap:TextLabel TextLabelName="${esc(t)}"/>`).join("");
    parts.push(`<ap:TextLabels>${labels}</ap:TextLabels>`);
  }
  parts.push("</ap:Topic>");
  return parts.join("");
}

function relationshipXml(link: CrossLink, index: number, oid: (id: string) => string): string {
  // Supply non-zero Bezier tangent handles (CX/CY in mm) + AutoRoute + Bezier LineShape so
  // MindManager curves the relationship smoothly instead of collapsing it into a straight line.
  const hasExplicitHandles = Boolean(link.c1 || link.c2);
  const hasExplicitCurve = link.curve !== undefined && Number.isFinite(link.curve);
  const pxToMm = (px: number) => ((px * 25.4) / 96).toFixed(2);
  const bowMm = hasExplicitCurve ? pxToMm(link.curve as number) : "18.";
  const arrowFor = (connIdx: number): string => {
    if (!link.arrow) return "";
    const on =
      connIdx === 0
        ? link.arrow === "from" || link.arrow === "both"
        : link.arrow === "to" || link.arrow === "both";
    return `<ap:ConnectionStyle ConnectionShape="urn:mindjet:${on ? "Arrow" : "NoArrow"}" Index="${connIdx}"/>`;
  };
  const conn = (id: string, connIdx: number) => {
    const h = connIdx === 0 ? link.c1 : link.c2;
    const cx = h ? pxToMm(h.x) : bowMm;
    const cy = h ? pxToMm(h.y) : "0.";
    return `<ap:ConnectionGroup Index="${connIdx}"><ap:Connection CX="${cx}" CY="${cy}"><ap:ObjectReference OIdRef="${oid(id)}"/></ap:Connection>${arrowFor(connIdx)}</ap:ConnectionGroup>`;
  };
  const label = link.label
    ? `<ap:FloatingTopics><ap:Topic ${META} OId="${oidFor(` rel-label:${index}:${link.id}`)}"><ap:Text PlainText="${esc(link.label)}" ReadOnly="false"><ap:Font/></ap:Text></ap:Topic></ap:FloatingTopics>`
    : "";
  const styleAttrs: string[] = [];
  if (link.dash) {
    const dashMap = { solid: "Solid", dashed: "Dash", dotted: "RoundDot" } as const;
    styleAttrs.push(`LineDashStyle="urn:mindjet:${dashMap[link.dash]}"`);
  }
  if (link.width && link.width > 0) styleAttrs.push(`LineWidth="${link.width}"`);
  const colorArgb = hexToArgb(link.color);
  const colorEl = colorArgb ? `<ap:Color LineColor="${colorArgb}"/>` : "";
  const lineStyle = styleAttrs.length > 0 ? `<ap:LineStyle ${styleAttrs.join(" ")}/>` : "";
  const autoRoute = `<ap:AutoRoute AutoRouting="${hasExplicitHandles || hasExplicitCurve ? "false" : "true"}"/>`;
  const lineShape = '<ap:RelationshipLineShape LineShape="urn:mindjet:Bezier"/>';
  // Strictly follows MindManagerApplication.xsd Relationship sequence:
  // ConnectionGroup → FloatingTopics → Color → LineStyle → AutoRoute → RelationshipLineShape.
  return `<ap:Relationship ${META} OId="${oidFor(` rel:${index}:${link.id}`)}">${conn(link.from, 0)}${conn(link.to, 1)}${label}${colorEl}${lineStyle}${autoRoute}${lineShape}</ap:Relationship>`;
}

/** Canonical model -> a MindManager `.mmap` ZIP (`Document.xml`). Pure + deterministic. */
export function toMmap(doc: MindMapDoc): Uint8Array {
  // One OId per node id (root subtree + every floating subtree), so relationships and boundaries
  // reference the same OId the topic emits.
  const oidCache = new Map<string, string>();
  const oid = (id: string): string => {
    const hit = oidCache.get(id);
    if (hit !== undefined) return hit;
    const v = oidFor(id);
    oidCache.set(id, v);
    return v;
  };

  const allRoots = [doc.root, ...(doc.floatingTopics ?? [])];

  // Boundaries -> the topic whose full subtree they enclose (others dropped).
  const boundaryHeads = new Map<NodeId, Boundary>();
  for (const b of doc.boundaries ?? []) {
    if (!b.nodeIds?.length) continue;
    const head = findSubtreeMatch(allRoots, new Set(b.nodeIds));
    if (head && !boundaryHeads.has(head)) boundaryHeads.set(head, b);
  }

  // Embedded images: decode each node's data-URL picture to bin bytes (deterministic filename), and
  // record the OneImage element info for topicXml. px→mm at 96dpi (the inverse of the importer's
  // mm→px). Non-png/jpeg images are skipped (the importer can't render them anyway).
  const imageInfo = new Map<string, ImageEntry>();
  const attachmentInfo = new Map<string, AttachmentEntry[]>();
  const bins: Record<string, [Uint8Array, { mtime: number }]> = {};
  const recordImage = (id: string, image?: MapNode["image"]) => {
    if (!image?.url) return;
    const parsed = parseDataUrl(image.url);
    const type = parsed && imageTypeFor(parsed.mime);
    if (parsed && type) {
      const binName = binNameFor(id);
      bins[binName] = [parsed.bytes, { mtime: FIXED_MTIME }];
      imageInfo.set(id, {
        binName,
        imageType: type,
        widthMm: image.width ? (image.width * 25.4) / 96 : 0,
        heightMm: image.height ? (image.height * 25.4) / 96 : 0,
      });
    }
  };
  const recordAttachments = (id: string, attachments?: MapNode["attachments"]) => {
    if (!attachments?.length) return;
    const entries: AttachmentEntry[] = [];
    attachments.forEach((a, idx) => {
      const parsed = a?.dataUrl ? parseDataUrl(a.dataUrl) : null;
      if (!parsed) return;
      const binName = binNameFor(`${id}:${idx}:${a.name}`, "att");
      bins[binName] = [parsed.bytes, { mtime: FIXED_MTIME }];
      entries.push({ binName, name: a.name || `attachment-${idx + 1}` });
    });
    if (entries.length > 0) attachmentInfo.set(id, entries);
  };
  const collectCalloutBinaries = (co: Callout) => {
    recordImage(co.id, co.image);
    recordAttachments(co.id, co.attachments);
    for (const c of co.children ?? []) collectBinaries(c);
    for (const nc of co.callouts ?? []) collectCalloutBinaries(nc);
  };
  const collectBinaries = (n: MapNode) => {
    recordImage(n.id, n.image);
    recordAttachments(n.id, n.attachments);
    for (const c of n.children) collectBinaries(c);
    for (const co of n.callouts ?? []) collectCalloutBinaries(co);
  };
  for (const r of allRoots) collectBinaries(r);

  const floats = doc.floatingTopics ?? [];
  const floatInner = floats
    .map((f) => topicXml(f, 0, oid, boundaryHeads, false, imageInfo, attachmentInfo))
    .join("");

  const rootXml = topicXml(
    doc.root,
    0,
    oid,
    boundaryHeads,
    true,
    imageInfo,
    attachmentInfo,
    floatInner,
  );

  // Relationships — only links whose endpoints both exist (mirror the importer's >=2-ref rule).
  const ids = new Set<string>();
  for (const r of allRoots) collectIds(r, ids);
  const links = (doc.links ?? []).filter((l) => ids.has(l.from) && ids.has(l.to));
  const relXml =
    links.length > 0
      ? `<ap:Relationships>${links.map((l, i) => relationshipXml(l, i, oid)).join("")}</ap:Relationships>`
      : "";

  // The map element's own OId is seeded from a space-prefixed sentinel (no node id realistically
  // begins with a space) and is NOT routed through `oid`, so it can't collide with any node's OId,
  // keeping every OId in the exported file unique.
  const mapOid = oidFor(" mindmap-studio:map");
  const mapOpen = `<ap:Map ${META} OId="${mapOid}" ${MAP_NS}>`;
  // `<ap:Map>` xsd:sequence order: Custom → OneTopic → Relationships → StyleGroup → MapViewGroup → DocumentGroup.
  const mapView = `<ap:MapViewGroup ViewContext="urn:mindjet:Map" ViewIndex="0" RowIndex="0" ColumnIndex="0"><ap:ZoomFactor ZoomFactor="1." Dirty="0000000000000000"/><ap:Selection Dirty="0000000000000001"><ap:ObjectReference OIdRef="${oid(doc.root.id)}"/></ap:Selection></ap:MapViewGroup>`;
  const xml = `${XML_DECL}${XML_CLIENT}${mapOpen}${UPDATE_COMPAT}<ap:OneTopic>${rootXml}</ap:OneTopic>${relXml}${STYLE_GROUP}${mapView}${DOC_GROUP}</ap:Map>`;

  return zipSync({ "Document.xml": [strToU8(xml), { mtime: FIXED_MTIME }], ...bins }, { level: 6 });
}
