#!/usr/bin/env node
// Cross-platform entry point for Mindloom Local MCP Server.
// Registers the Node 22.15+/24 extensionless TypeScript hook before importing `cli.ts`,
// avoiding Windows `--import` file:// URL quirks in MCP client configs.
import "./register-ts.mjs";
await import("./cli.ts");
