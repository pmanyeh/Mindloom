import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { strFromU8, unzipSync } from "fflate";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { parseMmap } from "../src/import/mmap";
import { parseDoc } from "../src/io/json";
import type { McpFileContext } from "../tools/mcp/fsSafe";
import { MCP_TOOLS, executeMcpTool } from "../tools/mcp/handlers";
import { handleJsonRpcMessage, processJsonRpcLine } from "../tools/mcp/protocol";

const REPO_ROOT = resolve(process.cwd());

describe("Mindloom Local MCP Server MVP (tools/mcp)", () => {
  let workDir: string;
  let ctx: McpFileContext;

  beforeEach(() => {
    workDir = mkdtempSync(join(tmpdir(), "mindloom-mcp-test-"));
    ctx = { rootDir: workDir };
  });

  afterEach(() => {
    rmSync(workDir, { recursive: true, force: true });
  });

  it("exposes all 7 MVP tools with valid JSON schemas", () => {
    const names = MCP_TOOLS.map((t) => t.name);
    expect(names).toEqual([
      "create_map",
      "read_map",
      "search_map",
      "add_topics",
      "update_topic",
      "edit_overlays",
      "export_map",
    ]);
    for (const tool of MCP_TOOLS) {
      expect(tool.description.length).toBeGreaterThan(20);
      expect(tool.inputSchema.type).toBe("object");
    }
  });

  it("create_map (tree): writes .mindloom, .mmap, and zh-TW interactive .html with overlays", () => {
    const outPath = join(workDir, "project-plan.mindloom");
    const res = executeMcpTool(
      "create_map",
      {
        outputPath: outPath,
        title: "官網改版專案",
        theme: "ocean",
        connectorStyle: "elbow",
        topicSpacing: "spacious",
        alsoExport: ["mmap", "html"],
        tree: {
          id: "root",
          topic: "官網改版專案",
          children: [
            {
              id: "ia",
              topic: "資訊架構",
              branchColor: "#2563eb",
              tags: ["planning"],
              icons: ["🎯"],
              task: {
                start: "2026-04-01",
                due: "2026-04-10",
                durationDays: 5,
                progress: 50,
                priority: 1,
                resources: ["Alice", "Bob"],
              },
              hyperlink: "https://example.com/ia",
              hyperlinks: ["https://example.com/spec", "javascript:alert(1)"],
              callouts: [{ id: "c-ia", text: "需先經客戶簽核", tags: ["review"] }],
              children: [{ id: "sitemap", topic: "網站地圖", note: "涵蓋所有一二級頁面" }],
            },
            {
              id: "dev",
              topic: "前端開發",
              side: "left",
              lineDash: "dashed",
              task: { durationDays: 10, priority: 2, resources: ["Carol"] },
              children: [{ id: "fe-ui", topic: "元件庫建置" }],
            },
          ],
        },
        floatingTopics: [{ id: "flt-1", topic: "風險備忘" }],
        links: [{ from: "ia", to: "dev", label: "先決條件", type: "depends-on" }],
        boundaries: [{ nodeIds: ["ia", "sitemap"], label: "規劃階段", shape: "roundRect" }],
        summaries: [{ nodeIds: ["dev", "fe-ui"], label: "開發交付" }],
      },
      ctx,
    ) as {
      ok: boolean;
      files: { path: string; format: string; bytes: number; warnings: string[] }[];
      map: { stats: { topics: number; tasks: number; links: number; boundaries: number } };
    };

    expect(res.ok).toBe(true);
    expect(res.files.map((f) => f.format)).toEqual(["mindloom", "mmap", "html"]);
    expect(res.map.stats.topics).toBe(5);
    expect(res.map.stats.tasks).toBe(2);
    expect(res.map.stats.links).toBe(1);
    expect(res.map.stats.boundaries).toBe(1);

    // 1. Verify .mindloom lossless native file
    const doc = parseDoc(readFileSync(outPath, "utf8"));
    expect(doc.title).toBe("官網改版專案");
    expect(doc.meta?.connectorStyle).toBe("elbow");
    expect(doc.meta?.topicSpacing).toBe("spacious");
    const ia = doc.root.children[0];
    expect(ia.task?.progress).toBe(0.5);
    expect(ia.task?.durationDays).toBe(5);
    expect(ia.task?.resources).toEqual(["Alice", "Bob"]);
    expect(ia.hyperlinks).toEqual(["https://example.com/spec"]); // dangerous url stripped
    expect(ia.callouts?.[0].text).toBe("需先經客戶簽核");
    expect(doc.floatingTopics?.[0].topic).toBe("風險備忘");
    expect(doc.links?.[0].type).toBe("depends-on");
    expect(doc.summaries?.[0].label).toBe("開發交付");

    // 2. Verify .mmap round-trip + honest Summary warning
    const mmapFile = res.files.find((f) => f.format === "mmap");
    expect(mmapFile?.warnings.some((w) => w.includes("Summary"))).toBe(true);
    const mmapBytes = readFileSync(join(workDir, "project-plan.mmap"));
    const parsedMmap = parseMmap(
      new Uint8Array(mmapBytes.buffer, mmapBytes.byteOffset, mmapBytes.byteLength),
    );
    expect(parsedMmap.doc.root.topic).toBe("官網改版專案");
    expect(parsedMmap.doc.root.children[0].task?.durationDays).toBe(5);
    // MindManager Application/2003 XSD requires DurationHours/DurationMinutes (not invalid Duration="")
    const docXml = strFromU8(
      unzipSync(new Uint8Array(mmapBytes.buffer, mmapBytes.byteOffset, mmapBytes.byteLength))[
        "Document.xml"
      ],
    );
    expect(docXml).toContain(
      'DurationUnit="urn:mindjet:Day" DurationHours="40" DurationMinutes="2400"',
    );
    expect(docXml).not.toMatch(/<ap:Task\b[^>]*\sDuration="/);

    // 3. Verify interactive HTML5 single-file output (auto-inferred zh-TW locale)
    const html = readFileSync(join(workDir, "project-plan.html"), "utf8");
    expect(html).toContain('<script type="application/json" id="map-data">');
    expect(html).toContain("官網改版專案");
    expect(html).toContain('lang="zh-TW"');

    // 4. overwrite: false guard rejects replacing existing file
    expect(() =>
      executeMcpTool(
        "create_map",
        {
          outputPath: outPath,
          outline: "# Duplicate",
        },
        ctx,
      ),
    ).toThrow(/already exists/i);
  });

  it("create_map (table & outline): converts hierarchical website architecture sheet into multi-level tree", () => {
    const tablePath = join(workDir, "sitemap.mindloom");
    executeMcpTool(
      "create_map",
      {
        outputPath: tablePath,
        title: "電商網站架構表",
        table: {
          hierarchyColumns: ["主選單", "子頁面", "功能模組"],
          records: [
            {
              主選單: "商品中心",
              子頁面: "商品列表",
              功能模組: "篩選排序",
              負責人: "Alice, Bob",
              工期: "3d",
              優先級: "高",
              進度: "50%",
              標籤: "MVP, Frontend",
              連結: "https://shop.example.com/list",
              備註: "支援價格與分類過濾",
              標註: "需對接搜尋 API",
            },
            {
              主選單: "商品中心",
              子頁面: "商品列表",
              功能模組: "分頁載入",
              負責人: "Alice",
              工期: "1",
              優先級: "P2",
            },
            {
              主選單: "商品中心",
              子頁面: "商品詳情",
              功能模組: "規格選擇器",
              負責人: "Carol",
              截止日期: "2026-05-01",
            },
            {
              主選單: "會員中心",
              子頁面: "訂單管理",
              功能模組: "退換貨申請",
              標籤: "Phase2",
            },
          ],
        },
      },
      ctx,
    );

    const doc = parseDoc(readFileSync(tablePath, "utf8"));
    expect(doc.root.topic).toBe("電商網站架構表");
    expect(doc.root.children.map((c) => c.topic)).toEqual(["商品中心", "會員中心"]);
    const productCenter = doc.root.children[0];
    expect(productCenter.children.map((c) => c.topic)).toEqual(["商品列表", "商品詳情"]);
    const productList = productCenter.children[0];
    expect(productList.children.map((c) => c.topic)).toEqual(["篩選排序", "分頁載入"]);

    const filterNode = productList.children[0];
    expect(filterNode.task).toEqual({
      resources: ["Alice", "Bob"],
      durationDays: 3,
      priority: 1,
      progress: 0.5,
    });
    expect(filterNode.tags).toEqual(["MVP", "Frontend"]);
    expect(filterNode.hyperlink).toBe("https://shop.example.com/list");
    expect(filterNode.note).toBe("支援價格與分類過濾");
    expect(filterNode.callouts?.[0].text).toBe("需對接搜尋 API");

    // Outline mode with checkboxes and links
    const outlinePath = join(workDir, "outline.mindloom");
    executeMcpTool(
      "create_map",
      {
        outputPath: outlinePath,
        outline: [
          "# Launch Checklist",
          "## Backend",
          "- [x] Deploy API",
          "- [ ] [Runbook](https://docs.example.com/runbook)",
        ].join("\n"),
      },
      ctx,
    );
    const outDoc = parseDoc(readFileSync(outlinePath, "utf8"));
    expect(outDoc.root.topic).toBe("Launch Checklist");
    expect(outDoc.root.children[0].topic).toBe("Backend");
    expect(outDoc.root.children[0].children[0].task?.progress).toBe(1);
    expect(outDoc.root.children[0].children[1].hyperlink).toBe("https://docs.example.com/runbook");
  });

  it("read_map, search_map, add_topics, update_topic, edit_overlays, export_map full lifecycle", () => {
    const mapPath = join(workDir, "lifecycle.mindloom");
    executeMcpTool(
      "create_map",
      {
        outputPath: mapPath,
        tree: {
          id: "root",
          topic: "Product Roadmap",
          children: [
            { id: "q1", topic: "Q1 Foundation", tags: ["core"] },
            { id: "q2", topic: "Q2 Growth", tags: ["growth"] },
          ],
        },
        boundaries: [{ id: "b1", nodeIds: ["q1"], label: "Phase 1" }],
      },
      ctx,
    );

    // read_map with outline + maxDepth
    const readOut = executeMcpTool(
      "read_map",
      { filePath: mapPath, view: "outline", maxDepth: 1 },
      ctx,
    ) as { outline: string };
    expect(readOut.outline).toContain("[q1] Q1 Foundation");
    expect(readOut.outline).toContain("[q2] Q2 Growth");

    // add_topics: child subtree + callout + floating topic
    const addRes = executeMcpTool(
      "add_topics",
      {
        filePath: mapPath,
        parentId: "q1",
        nodes: [
          {
            topic: "Auth Service",
            tags: ["security"],
            task: { priority: 1, durationDays: 4, resources: ["Dan"] },
            children: [{ topic: "OAuth2 Flow" }],
          },
        ],
        callouts: [{ text: "Security audit required", tags: ["audit"] }],
      },
      ctx,
    ) as {
      addedNodes: { id: string; topic: string }[];
      addedCallouts: { id: string; text: string }[];
    };
    expect(addRes.addedNodes.map((n) => n.topic)).toEqual(["Auth Service", "OAuth2 Flow"]);
    expect(addRes.addedCallouts).toHaveLength(1);
    const authId = addRes.addedNodes[0].id;
    const calloutId = addRes.addedCallouts[0].id;

    // Boundary b1 should auto-expand to include the newly added children under q1
    const afterAddDoc = parseDoc(readFileSync(mapPath, "utf8"));
    expect(afterAddDoc.boundaries?.[0].nodeIds).toContain(authId);

    // Floating topic via __floating__
    executeMcpTool(
      "add_topics",
      { filePath: mapPath, parentId: "__floating__", nodes: [{ topic: "Parking Lot" }] },
      ctx,
    );

    // search_map with structured query
    const searchRes = executeMcpTool(
      "search_map",
      { filePath: mapPath, query: "tag:security priority:1" },
      ctx,
    ) as { totalMatches: number; hits: { nodeId: string; topic: string }[] };
    expect(searchRes.totalMatches).toBe(1);
    expect(searchRes.hits[0].nodeId).toBe(authId);

    // update_topic on main node
    executeMcpTool(
      "update_topic",
      {
        filePath: mapPath,
        nodeId: authId,
        topic: "Auth & SSO Service",
        note: "Supports SAML + OIDC",
        addTags: ["sso"],
        removeTags: ["security"],
        icons: ["🔴", "⭐"],
        hyperlink: "https://auth.example.com",
        addHyperlinks: ["https://sso.example.com"],
        task: { progress: 0.75, due: "2026-06-15", durationDays: 6, resources: ["Dan", "Eve"] },
        branchColor: "#16a34a",
        lineDash: "dotted",
        collapsed: true,
      },
      ctx,
    );

    // update_topic on callout
    executeMcpTool(
      "update_topic",
      {
        filePath: mapPath,
        nodeId: calloutId,
        topic: "External pen-test required",
        task: { priority: 1, durationDays: 2, resources: ["SecTeam"] },
      },
      ctx,
    );

    // edit_overlays: batch add link + summary + update boundary
    const overlayRes = executeMcpTool(
      "edit_overlays",
      {
        filePath: mapPath,
        operations: [
          {
            kind: "link",
            action: "add",
            from: authId,
            to: "q2",
            label: "unlocks",
            type: "supports",
          },
          { kind: "summary", action: "add", nodeIds: ["q2"], label: "Growth Track" },
          { kind: "boundary", action: "update", id: "b1", label: "Core Delivery", dash: "dashed" },
        ],
      },
      ctx,
    ) as {
      affected: { kind: string; action: string; id?: string }[];
      overlays: {
        links: { id: string; label?: string }[];
        boundaries: { id: string; label?: string }[];
        summaries: { id: string; label?: string }[];
      };
    };
    expect(overlayRes.overlays.links).toHaveLength(1);
    expect(overlayRes.overlays.summaries).toHaveLength(1);
    expect(overlayRes.overlays.boundaries[0].label).toBe("Core Delivery");

    // Delete link via edit_overlays
    const linkId = overlayRes.overlays.links[0].id;
    executeMcpTool(
      "edit_overlays",
      { filePath: mapPath, kind: "link", action: "delete", id: linkId },
      ctx,
    );

    // Verify all edits persisted
    const finalDoc = parseDoc(readFileSync(mapPath, "utf8"));
    const authNode = finalDoc.root.children[0].children[0];
    expect(authNode.topic).toBe("Auth & SSO Service");
    expect(authNode.tags).toEqual(["sso"]);
    expect(authNode.task?.progress).toBe(0.75);
    expect(authNode.task?.durationDays).toBe(6);
    expect(authNode.task?.resources).toEqual(["Dan", "Eve"]);
    expect(authNode.collapsed).toBe(true);
    expect(finalDoc.root.children[0].callouts?.[0].text).toBe("External pen-test required");
    expect(finalDoc.root.children[0].callouts?.[0].task?.durationDays).toBe(2);
    expect(finalDoc.links ?? []).toHaveLength(0);
    expect(finalDoc.summaries?.[0].label).toBe("Growth Track");

    // export_map to English HTML, Markdown, OPML, and TSV
    const enHtmlPath = join(workDir, "roadmap-en.html");
    executeMcpTool(
      "export_map",
      { filePath: mapPath, outputPath: enHtmlPath, locale: "en", theme: "dark" },
      ctx,
    );
    const enHtml = readFileSync(enHtmlPath, "utf8");
    expect(enHtml).toContain('lang="en"');
    expect(enHtml).toContain("Auth &amp; SSO Service");

    const mdPath = join(workDir, "roadmap.md");
    executeMcpTool("export_map", { filePath: mapPath, outputPath: mdPath }, ctx);
    expect(readFileSync(mdPath, "utf8")).toContain("# Product Roadmap");
  });

  it("enforces data safety: root sandbox, dangerous URL rejection, and .mmap overwrite guard", () => {
    // 1. Path traversal blocked
    expect(() =>
      executeMcpTool(
        "create_map",
        { outputPath: join(workDir, "..", "escape.mindloom"), outline: "# Nope" },
        ctx,
      ),
    ).toThrow(/Access denied/i);

    // 2. Create a .mmap file, then verify in-place edit is blocked unless outputPath or allowLossyMmapOverwrite is set
    const mmapPath = join(workDir, "source.mmap");
    executeMcpTool("create_map", { outputPath: mmapPath, outline: "# Original\n- Branch A" }, ctx);

    expect(() =>
      executeMcpTool("add_topics", { filePath: mmapPath, nodes: [{ topic: "Branch B" }] }, ctx),
    ).toThrow(/Refusing to overwrite original \.mmap/i);

    // Saving edits to a separate lossless .mindloom succeeds cleanly
    const losslessOut = join(workDir, "edited.mindloom");
    executeMcpTool(
      "add_topics",
      { filePath: mmapPath, outputPath: losslessOut, nodes: [{ topic: "Branch B" }] },
      ctx,
    );
    expect(existsSync(losslessOut)).toBe(true);
    const editedDoc = parseDoc(readFileSync(losslessOut, "utf8"));
    expect(editedDoc.root.children).toHaveLength(2);

    // 3. Unsafe hyperlink rejected in update_topic
    expect(() =>
      executeMcpTool(
        "update_topic",
        { filePath: losslessOut, nodeId: editedDoc.root.id, hyperlink: "javascript:alert(1)" },
        ctx,
      ),
    ).toThrow(/unsafe hyperlink/i);
  });

  it("handles JSON-RPC 2.0 protocol requests, notifications, and error codes", () => {
    const init = handleJsonRpcMessage(
      { jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } },
      ctx,
    );
    expect(init?.result).toMatchObject({
      protocolVersion: "2025-03-26",
      serverInfo: { name: "mindloom-mcp" },
    });

    // Notification emits no response
    expect(
      handleJsonRpcMessage({ jsonrpc: "2.0", method: "notifications/initialized" }, ctx),
    ).toBeNull();

    // tools/list returns all 7 tools
    const list = handleJsonRpcMessage({ jsonrpc: "2.0", id: 2, method: "tools/list" }, ctx);
    expect((list?.result as { tools: unknown[] }).tools).toHaveLength(7);

    // Malformed JSON -> -32700
    const parseErr = JSON.parse(processJsonRpcLine("{bad json", ctx) ?? "{}");
    expect(parseErr.error.code).toBe(-32700);

    // Unknown method -> -32601
    const notFound = handleJsonRpcMessage({ jsonrpc: "2.0", id: 3, method: "unknown/method" }, ctx);
    expect(notFound?.error?.code).toBe(-32601);

    // Tool runtime error returns MCP isError: true payload rather than crashing transport
    const toolErr = handleJsonRpcMessage(
      {
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: { name: "read_map", arguments: { filePath: join(workDir, "missing.mindloom") } },
      },
      ctx,
    );
    expect((toolErr?.result as { isError: boolean }).isError).toBe(true);
  });

  it("runs real Node stdio MCP subprocess end-to-end (initialize -> tools/list -> create_map -> read_map)", async () => {
    const entryPath = join(REPO_ROOT, "tools", "mcp", "server.mjs");
    const child = spawn(process.execPath, [entryPath, "--root", workDir], {
      cwd: REPO_ROOT,
      stdio: ["pipe", "pipe", "pipe"],
    });

    const responses: Record<string, unknown>[] = [];
    let stderr = "";
    let stdoutBuf = "";

    const waitForResponses = (count: number) =>
      new Promise<void>((resolvePromise, rejectPromise) => {
        const timer = setTimeout(
          () =>
            rejectPromise(
              new Error(
                `Timed out waiting for ${count} responses (got ${responses.length}). stderr=${stderr}`,
              ),
            ),
          15000,
        );
        const check = () => {
          if (responses.length >= count) {
            clearTimeout(timer);
            resolvePromise();
          }
        };
        child.stdout.on("data", (chunk: Buffer) => {
          stdoutBuf += chunk.toString("utf8");
          let idx = stdoutBuf.indexOf("\n");
          while (idx !== -1) {
            const line = stdoutBuf.slice(0, idx).trim();
            stdoutBuf = stdoutBuf.slice(idx + 1);
            if (line) responses.push(JSON.parse(line) as Record<string, unknown>);
            idx = stdoutBuf.indexOf("\n");
          }
          check();
        });
        child.stderr.on("data", (chunk: Buffer) => {
          stderr += chunk.toString("utf8");
        });
        child.on("error", (err) => {
          clearTimeout(timer);
          rejectPromise(err);
        });
      });

    const done = waitForResponses(4);
    const mapFile = join(workDir, "e2e-demo.mindloom");

    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26" } })}\n`,
    );
    child.stdin.write(
      `${JSON.stringify({ jsonrpc: "2.0", method: "notifications/initialized" })}\n`,
    );
    child.stdin.write(`${JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list" })}\n`);
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 3,
        method: "tools/call",
        params: {
          name: "create_map",
          arguments: {
            outputPath: mapFile,
            title: "E2E 網站規劃",
            outline: "# E2E 網站規劃\n- 首頁\n- 產品介紹\n  - 方案比較",
            alsoExport: ["mmap", "html"],
          },
        },
      })}\n`,
    );
    child.stdin.write(
      `${JSON.stringify({
        jsonrpc: "2.0",
        id: 4,
        method: "tools/call",
        params: {
          name: "read_map",
          arguments: { filePath: mapFile, view: "summary" },
        },
      })}\n`,
    );
    child.stdin.end();

    await done;
    expect(responses).toHaveLength(4);
    expect(responses[0].id).toBe(1);
    expect((responses[1].result as { tools: unknown[] }).tools.length).toBe(7);

    const createPayload = JSON.parse(
      (responses[2].result as { content: { text: string }[] }).content[0].text,
    );
    expect(createPayload.ok).toBe(true);
    expect(existsSync(mapFile)).toBe(true);
    expect(existsSync(join(workDir, "e2e-demo.mmap"))).toBe(true);
    expect(existsSync(join(workDir, "e2e-demo.html"))).toBe(true);

    const readPayload = JSON.parse(
      (responses[3].result as { content: { text: string }[] }).content[0].text,
    );
    expect(readPayload.summary.stats.topics).toBe(4);
    expect(stderr).toContain("[mindloom-mcp]");
  });
});
