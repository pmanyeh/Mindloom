// Bootstrap Mindloom's i18n catalogues for Node execution (outside Vite/browser).
// Importing `src/i18n/index`, `src/io/messages`, and `src/i18n/zh-TW` registers every message key
// used by `src/io/*` (including `buildInteractiveHtml`, `parseDoc`, `parseMmap`, etc.) so `t()`
// resolves cleanly in both English and Traditional Chinese without touching `src/`.
import "../../src/i18n/index";
import "../../src/io/messages";
import "../../src/i18n/zh-TW";
import { type Locale, getLocale, setLocale } from "../../src/i18n/registry";
import type { MapNode, MindMapDoc } from "../../src/model/types";

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

/** Run a synchronous callback under a specific locale, always restoring the prior locale. */
export function withLocale<T>(locale: Locale, fn: () => T): T {
  const prev = getLocale();
  if (prev === locale) return fn();
  setLocale(locale);
  try {
    return fn();
  } finally {
    setLocale(prev);
  }
}

/** Heuristic default locale for HTML5 exports when the caller didn't specify one explicitly:
 *  returns "zh-TW" if the title or top-level topics contain CJK characters, else "en". */
export function inferHtmlLocale(doc: MindMapDoc): Locale {
  const sample = (node: MapNode): boolean =>
    CJK_RE.test(node.topic) || CJK_RE.test(node.note ?? "");
  if (CJK_RE.test(doc.title) || sample(doc.root)) return "zh-TW";
  for (const child of doc.root.children.slice(0, 12)) {
    if (sample(child)) return "zh-TW";
  }
  return "en";
}
