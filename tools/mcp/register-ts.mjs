// Node 22.15+ / 24 ESM resolution hook so `tools/mcp/*.ts` can directly import Vite-style
// extensionless TypeScript modules from `src/` with zero build step and zero extra packages.
import { existsSync, statSync } from "node:fs";
import { registerHooks } from "node:module";
import { dirname, extname, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const TS_CANDIDATES = [".ts", ".tsx", ".mts", "/index.ts", "/index.tsx", "/index.mts"];

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      (specifier.startsWith("./") || specifier.startsWith("../")) &&
      !extname(specifier) &&
      context.parentURL?.startsWith("file:")
    ) {
      const base = resolve(dirname(fileURLToPath(context.parentURL)), specifier);
      for (const suffix of TS_CANDIDATES) {
        const candidate = `${base}${suffix}`;
        if (existsSync(candidate) && statSync(candidate).isFile()) {
          return nextResolve(pathToFileURL(candidate).href, context);
        }
      }
    }
    return nextResolve(specifier, context);
  },
});
