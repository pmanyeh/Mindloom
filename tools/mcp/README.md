# Mindloom Local MCP Server (`tools/mcp/`)

零新增相依、本機 stdio JSON-RPC 2.0 的 Model Context Protocol（MCP）伺服器，讓 AI Agent（Antigravity、Claude Desktop、Cursor 等）能將結構化資料（網站架構表、功能規格、專案 WBS、Markdown 大綱）直接產出、檢視、迭代編輯並匯出為可於 **Mindloom** 開啟的 `.mindloom`（無損原生）、`.mmap`（MindManager）或單檔離線互動式 `.html`。

> 設計原則：完全獨立於 Vite 前端 bundle（**0.0 kB 首載 JS 影響**），直接複用 `src/model/*`、`src/io/*`、`src/import/mmap.ts`、`src/mindmap/flow/ops.ts`、`calloutTree.ts`、`search.ts` 與 `stats.ts`。

---

## 快速啟動

需求：**Node.js 22.15+ / 24+**（本專案開發環境為 Node 24）。

```powershell
# 查看說明
corepack pnpm mcp -- --help

# 啟動並限制讀寫範圍於指定資料夾（建議開啟沙箱）
corepack pnpm mcp -- --root "D:\maps"
```

---

## AI 用戶端 MCP 設定範例

### Antigravity / Cursor / Claude Desktop（`mcpServers` JSON）

```json
{
  "mcpServers": {
    "mindloom": {
      "command": "node",
      "args": ["D:/git/Mindloom/tools/mcp/server.mjs", "--root", "D:/maps"]
    }
  }
}
```

亦可使用環境變數 `MINDLOOM_MCP_ROOT` 取代 `--root`。

---

## 提供之 7 支工具

| 工具 | 用途 |
|---|---|
| `create_map` | 從 `tree`（完整 JSON 樹）、`outline`（Markdown／縮排大綱）或 `table`（多欄階層表／CSV／TSV）建立心智圖；支援 `alsoExport: ["mmap", "html"]` 一次產出多檔 |
| `read_map` | 讀取 `.mindloom`/`.json`/`.mmap`/`.md`/`.opml`/`.xmind`/`.mm` 等檔案，提供 `summary`、`outline`（含節點 `[id]`）、`tree` 視圖，支援 `nodeId` 分支裁切與 `maxDepth` |
| `search_map` | 搜尋節點（支援 `tag:`、`marker:`、`priority:`、`due:overdue\|soon\|dated`、`has:note\|task\|link`、`level:` 等語法），回傳 `nodeId`、路徑與摘要 |
| `add_topics` | 在指定 `parentId`（預設 root，或 `"__floating__"` 浮動主題）新增子樹，或掛載 `callouts` 標註氣泡（會自動擴展所屬邊界框／摘要範圍） |
| `update_topic` | 批次修改主樹、浮動主題或 Callout 的文字、備註、標籤、標記、超連結、任務（工期／負責人／日期／優先級／進度）、樣式、收合、搬移或刪除 |
| `edit_overlays` | 對既有地圖單筆或批次新增／修改／刪除關聯線（`link`）、邊界框（`boundary`）與摘要括號（`summary`） |
| `export_map` | 匯出為 `.mindloom`、`.mmap`、單檔離線互動式 `.html`（自動推斷或指定 `zh-TW`/`en` 與主題）、`.md`、`.opml`、`.mmd`、`.mm`、`.xmind`、`.tsv` |

---

## 網站架構表建圖範例（`create_map` + `table`）

```json
{
  "outputPath": "D:/maps/website-ia.mindloom",
  "title": "品牌官網架構圖",
  "alsoExport": ["mmap", "html"],
  "table": {
    "hierarchyColumns": ["主選單", "子頁面", "功能模組"],
    "records": [
      {
        "主選單": "產品介紹",
        "子頁面": "功能總覽",
        "功能模組": "互動式 Demo",
        "負責人": "Alice, Bob",
        "工期": "4d",
        "優先級": "高",
        "標籤": "MVP, Frontend",
        "連結": "https://example.com/demo",
        "標註": "需提供手機版預覽"
      }
    ]
  }
}
```

---

## 資料安全保護

- **目錄沙箱**：透過 `--root <dir>` 或 `MINDLOOM_MCP_ROOT` 限制所有讀寫（含 symlink 檢查）。
- **原子寫入**：寫入同目錄暫存檔後再 `rename`，避免中斷造成檔案損毀。
- **預設不覆蓋**：`create_map` / `export_map` 預設 `overwrite: false`。
- **`.mmap` 唯讀防誤覆蓋**：直接編輯 `.mmap` 時預設拒絕就地覆寫（防遺失未解析之原始 MindManager XML/資源），須另存無損 `.mindloom`（推薦）或明確設定 `allowLossyMmapOverwrite: true`。
