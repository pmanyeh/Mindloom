// Zero-dependency MCP JSON-RPC 2.0 stdio transport & request dispatcher.
// Conforms to the Model Context Protocol stdio specification (newline-delimited JSON-RPC 2.0
// messages over stdin/stdout; diagnostics strictly on stderr).
import type { Readable, Writable } from "node:stream";
import type { McpFileContext } from "./fsSafe";
import { MCP_TOOLS, executeMcpTool } from "./handlers";

export const MCP_SERVER_INFO = {
  name: "mindloom-mcp",
  version: "0.1.0",
} as const;

const SUPPORTED_PROTOCOL_VERSIONS = ["2025-06-18", "2025-03-26", "2024-11-05"] as const;
const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

export interface JsonRpcRequest {
  jsonrpc?: unknown;
  id?: string | number | null;
  method?: unknown;
  params?: unknown;
}

export interface JsonRpcResponse {
  jsonrpc: "2.0";
  id: string | number | null;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
}

function isObject(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

function okResponse(id: string | number | null, result: unknown): JsonRpcResponse {
  return { jsonrpc: "2.0", id, result };
}

function errResponse(
  id: string | number | null,
  code: number,
  message: string,
  data?: unknown,
): JsonRpcResponse {
  return {
    jsonrpc: "2.0",
    id,
    error: data === undefined ? { code, message } : { code, message, data },
  };
}

/** Handle one parsed JSON-RPC 2.0 request/notification. Returns null for notifications. */
export function handleJsonRpcMessage(
  msg: unknown,
  ctx: McpFileContext = {},
): JsonRpcResponse | null {
  if (!isObject(msg)) {
    return errResponse(null, -32600, "Invalid Request: expected JSON object.");
  }

  const hasId = "id" in msg && msg.id !== undefined;
  const id =
    typeof msg.id === "string" || typeof msg.id === "number" || msg.id === null ? msg.id : null;
  const method = typeof msg.method === "string" ? msg.method : null;

  if (msg.jsonrpc !== "2.0" || !method) {
    if (!hasId) return null;
    return errResponse(id, -32600, 'Invalid Request: expected jsonrpc "2.0" and string "method".');
  }

  // Notifications carry no `id` and must not emit a response.
  if (!hasId) {
    return null;
  }

  const params = isObject(msg.params) ? msg.params : {};

  switch (method) {
    case "initialize": {
      const requested = typeof params.protocolVersion === "string" ? params.protocolVersion : "";
      const protocolVersion = (SUPPORTED_PROTOCOL_VERSIONS as readonly string[]).includes(requested)
        ? requested
        : DEFAULT_PROTOCOL_VERSION;
      return okResponse(id, {
        protocolVersion,
        capabilities: {
          tools: { listChanged: false },
        },
        serverInfo: MCP_SERVER_INFO,
        instructions:
          "Mindloom Local MCP Server. Create, inspect, search, edit, and export Mindloom mind maps (.mindloom lossless native, .mmap MindManager, and single-file offline interactive .html). Prefer .mindloom as the canonical editable source and export .mmap/.html as derived deliverables.",
      });
    }

    case "ping":
      return okResponse(id, {});

    case "tools/list":
      return okResponse(id, { tools: MCP_TOOLS });

    case "tools/call": {
      const name = typeof params.name === "string" ? params.name : "";
      if (!name) {
        return errResponse(id, -32602, 'Invalid params: "name" must be a non-empty string.');
      }
      if (!MCP_TOOLS.some((t) => t.name === name)) {
        return errResponse(id, -32602, `Unknown tool: "${name}"`);
      }
      const toolArgs = isObject(params.arguments) ? params.arguments : {};
      try {
        const result = executeMcpTool(name, toolArgs, ctx);
        return okResponse(id, {
          content: [{ type: "text", text: JSON.stringify(result, null, 2) }],
          isError: false,
        });
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        return okResponse(id, {
          content: [{ type: "text", text: JSON.stringify({ ok: false, error: message }, null, 2) }],
          isError: true,
        });
      }
    }

    case "resources/list":
      return okResponse(id, { resources: [] });

    case "prompts/list":
      return okResponse(id, { prompts: [] });

    default:
      return errResponse(id, -32601, `Method not found: "${method}"`);
  }
}

/** Process a single newline-delimited JSON line and return the serialized response (or null). */
export function processJsonRpcLine(line: string, ctx: McpFileContext = {}): string | null {
  const trimmed = line.trim();
  if (!trimmed) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Invalid JSON";
    return JSON.stringify(errResponse(null, -32700, `Parse error: ${message}`));
  }
  const response = handleJsonRpcMessage(parsed, ctx);
  return response ? JSON.stringify(response) : null;
}

/** Wire a Readable/Writable stdio stream pair to the MCP JSON-RPC 2.0 loop. */
export function serveMcpStdio(
  input: Readable,
  output: Writable,
  ctx: McpFileContext = {},
  onError?: (err: unknown) => void,
): void {
  let buffer = "";
  input.setEncoding("utf8");

  const flushLine = (rawLine: string) => {
    try {
      const reply = processJsonRpcLine(rawLine, ctx);
      if (reply !== null) {
        output.write(`${reply}\n`);
      }
    } catch (err) {
      onError?.(err);
    }
  };

  input.on("data", (chunk: string) => {
    buffer += chunk;
    let idx = buffer.indexOf("\n");
    while (idx !== -1) {
      const line = buffer.slice(0, idx);
      buffer = buffer.slice(idx + 1);
      flushLine(line);
      idx = buffer.indexOf("\n");
    }
  });

  input.on("end", () => {
    if (buffer.trim()) {
      flushLine(buffer);
      buffer = "";
    }
  });
}
