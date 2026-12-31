#!/usr/bin/env node
// Mindloom Local MCP Server CLI (stdio JSON-RPC 2.0).
// Run via: `node tools/mcp/server.mjs [--root <dir>]`
import { resolve } from "node:path";
import type { McpFileContext } from "./fsSafe";
import { MCP_SERVER_INFO, serveMcpStdio } from "./protocol";

function parseCliArgs(argv: readonly string[]): { help: boolean; rootDir?: string } {
  let rootDir = process.env.MINDLOOM_MCP_ROOT?.trim() || undefined;
  let help = false;

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--") continue;
    if (arg === "-h" || arg === "--help") {
      help = true;
    } else if (arg === "--root") {
      const next = argv[i + 1];
      if (!next || next.startsWith("-")) {
        throw new Error("--root requires a directory path argument.");
      }
      rootDir = resolve(next);
      i++;
    } else if (arg.startsWith("--root=")) {
      const val = arg.slice("--root=".length).trim();
      if (!val) throw new Error("--root= requires a non-empty directory path.");
      rootDir = resolve(val);
    } else {
      throw new Error(`Unknown CLI argument: "${arg}". Use --help for usage.`);
    }
  }
  return { help, rootDir };
}

try {
  const { help, rootDir } = parseCliArgs(process.argv.slice(2));
  if (help) {
    process.stderr.write(
      [
        `${MCP_SERVER_INFO.name} v${MCP_SERVER_INFO.version} — Mindloom Local MCP Server (stdio)`,
        "Usage:",
        "  pnpm mcp -- --root <workspace-dir>",
        "  node tools/mcp/server.mjs [--root <workspace-dir>]",
        "",
        "Environment:",
        "  MINDLOOM_MCP_ROOT   Optional sandbox root directory restricting all map reads/writes.",
        "",
      ].join("\n"),
    );
    process.exit(0);
  }

  const ctx: McpFileContext = rootDir ? { rootDir } : {};
  process.stderr.write(
    `[${MCP_SERVER_INFO.name}] v${MCP_SERVER_INFO.version} ready on stdio${
      rootDir ? ` (root sandbox: ${rootDir})` : " (no root sandbox)"
    }\n`,
  );

  serveMcpStdio(process.stdin, process.stdout, ctx, (err) => {
    process.stderr.write(
      `[${MCP_SERVER_INFO.name}] stream error: ${err instanceof Error ? err.message : String(err)}\n`,
    );
  });
} catch (err) {
  process.stderr.write(
    `[${MCP_SERVER_INFO.name}] startup error: ${err instanceof Error ? err.message : String(err)}\n`,
  );
  process.exit(2);
}
