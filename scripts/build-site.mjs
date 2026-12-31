// Prepare `dist/` for clean Mindloom static-site deployment:
// removes upstream CNAME and CC BY-NC 4.0 book artifacts (Thinking-in-Maps.pdf / .epub)
// so only Apache-2.0 software build output is deployed. See AGENTS.md.
import { existsSync, rmSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const DIST = resolve(ROOT, "dist");

const EXCLUDED_FILES = ["CNAME", "Thinking-in-Maps.pdf", "Thinking-in-Maps.epub"];

if (!existsSync(DIST)) {
  console.error("build-site: dist/ directory not found. Run `vite build` first.");
  process.exit(1);
}

const removed = [];
for (const name of EXCLUDED_FILES) {
  const full = resolve(DIST, name);
  if (existsSync(full)) {
    rmSync(full, { force: true });
    removed.push(name);
  }
}

// Verify none of the excluded artifacts remain.
const remaining = EXCLUDED_FILES.filter((name) => existsSync(resolve(DIST, name)));
if (remaining.length > 0) {
  console.error(`build-site: failed to remove excluded files: ${remaining.join(", ")}`);
  process.exit(1);
}

console.log(
  `build-site: clean static bundle ready in dist/ (excluded: ${
    removed.length > 0 ? removed.join(", ") : "already absent"
  })`,
);
