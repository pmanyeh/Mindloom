# Mindloom Session Handoff (更新日期：2026-12-30)

本文件用於銜接下一個開發對話 Session，完整記錄目前 Git 狀態、**Phase 7（主題內容功能）** 全部 3 個批次之完成項目、最新品質門檻基線（含首載 JS 體積與測試覆蓋率），以及下一步建議方向（Phase 8 或獨立 MCP Server MVP）。

> 歷史交接文件：[SESSION_HANDOFF_2026-12-29.md](file:///d:/git/Mindloom/docs/product/SESSION_HANDOFF_2026-12-29.md)（Phase 5–6 完成時點）、[SESSION_HANDOFF_2026-12-17.md](file:///d:/git/Mindloom/docs/product/SESSION_HANDOFF_2026-12-17.md)（Phase 5 Batch 1 時點）。

---

## 1. 目前 Git 狀態與分支政策

- **目前所在分支**：`main`（已全部 `--ff-only` 合併並推送至 `origin/main`）
- **最新功能 Commit**：`7254a1c` — `feat(p7-b3): add canvas marker group cycling, Callout/bulk marker & tag parity, context-menu tag creation, and zh-TW polish`
- **已完成里程碑**：**Phase 0–7 全部完成**（Stage A 只剩最後一個階段 Phase 8）。
- **Remote 政策（`AGENTS.md` 強制規範）**：
  - 僅允許 Push 至 `origin`（`https://github.com/pmanyeh/Mindloom.git`）。
  - **嚴禁 Push 至 `upstream`**（保持 `remote.pushDefault=origin` 與 `remote.upstream.pushurl=DISABLED`，推送前必檢 `git remote -v`）。
- **本機開發伺服器**：開發預覽使用 `corepack pnpm dev --host`（預設 `http://localhost:5173/`）。
- **公司靜態測試站備註**：使用者另有靜態測試站（`demo.thinkyes.tw/pmanyeh/mindloom/`）；執行 `corepack pnpm build` 後上傳 `dist/` 時，**務必排除**上游 `CNAME`、`Thinking-in-Maps.pdf`、`Thinking-in-Maps.epub` 三個檔案（書本為 CC BY-NC 4.0 授權，詳見 `AGENTS.md`）。

---

## 2. 開發路線圖進度（對照 `MINDLOOM_MASTER_PLAN.md` v2.0）

| 階段 | 內容 | 狀態 | 關鍵 Commit / 證據 |
|---|---|---|---|
| Phase 0–2 | 基線盤點、MMAP 靜態檢視器、v2 產品對齊矩陣與觀測協議 | 完成 | `c9f802d`、`ce8b8ac` |
| **Phase 3 (P3-B1 ~ B3)** | 分頁 Ribbon、底部 Workbook `DocumentTabs`、28px `StatusBar`、`zh-TW`/`EN` 語系、5 區段右鍵選單、44px 左側 Rail、浮動 Toast | **已完成** | `60f0018` → `c087565` |
| **Phase 4** | 核心編輯／鍵盤／IME／選取／靜態樹拖曳／單幀原子收合展開／展開層級／四向 `+` 選取框／互動式 HTML5 匯出 | **已完成** | `9da939c` → `a1edb0f` |
| **Phase 5 (P5-B1 ~ B5)** | 地圖物件完整對齊：遞迴 Callout 主題樹＋貼上矩陣、雙貝茲控制把關聯線、邊界框、摘要括號、浮動主題、全視窗拖曳匯入、`.mindloom` 副檔名 | **已完成 (5/5)** | `bc372a8` → `5de0860` |
| **Phase 6 (P6-B1 ~ B2)** | 樣式／格式／版面：格式刷、複製貼上格式、套用同層／子主題、邊框線型、`U`/`S` 修正、分支線繼承＋子節點覆寫、整圖間距、`.mmap` 主題樣式往返、頁籤捲軸與全繁中化 | **已完成 (2/2)** | `9f105a7`、`e5fbaed` |
| **Phase 7 (P7-B1 ~ B3)** | **主題內容功能完整對齊**：圖片貼上為子主題＋畫布即時拖曳縮放（32–800px）＋四向位置、`.mmap` 附件（P0）與多重超連結往返、Callout 附件／連結／標記互斥／多選同步、互動式 HTML5 圖片與附件抽屜、畫布群組標記點擊循環、單／多選右鍵常駐新增標籤 | **已完成 (3/3)** | `a155628`、`195b6df`、`7254a1c` |
| **Phase 8** | **任務與專案工作流（Task & Project Workflow）**：任務欄位（優先級／進度／起迄日／工期／資源）、進度彙總（Roll-up）、進階篩選（Power Filter）、待辦議程（Agenda）與看板（Kanban） | **下一階段（主線候選 A）** | `MINDMANAGER_PARITY_MATRIX.md` Area I–J |
| Phase 9–10 | MMAP Compatibility Envelope、Preserve Unknown 與 Oracle 驗證 | 未授權／後續 | `MINDLOOM_MASTER_PLAN.md` v2.0 |
| Stage C / Phase 11 | 未來發想：`IDEA-001` 共筆機制、`IDEA-002` **獨立 `tools/mcp/` Local MCP Server MVP**（AI Agent 將網站架構／文件轉為 `.mindloom`/`.mmap`/互動式 HTML5）、`IDEA-003` 部署方案 | 已建檔追蹤（**候選 B**） | `docs/product/FEATURE_IDEAS_BACKLOG.md` |

---

## 3. 本次完成摘要（Phase 7 全 3 批次：`a155628` → `7254a1c`）

### 3.1 Phase 7 Batch 1 — 圖片貼上、即時拖曳縮放與四向位置（`a155628`）
- **`Ctrl + V` 貼上圖片改為建立子主題（MindManager 手感）**：[useClipboardImagePaste.ts](file:///d:/git/Mindloom/src/hooks/useClipboardImagePaste.ts) 貼圖時於所選節點下一層建立純圖片子主題並自動選取（立即浮現縮放手把）；純圖片節點於 [TopicNode.tsx](file:///d:/git/Mindloom/src/mindmap/flow/TopicNode.tsx)、[layout.ts](file:///d:/git/Mindloom/src/mindmap/flow/layout.ts) 與 [interactiveHtmlEngine.ts](file:///d:/git/Mindloom/src/io/interactiveHtmlEngine.ts) 緊貼圖片四周、無底部多餘空白條。
- **畫布即時拖曳縮放＋解除 `200×140` 限制**：放寬圖片顯示上限至 `32px–800px`（解除 `maxWidth: 320` 裁切），右下角縮放手把支援縮放倍率補償等比例拖曳（含即時 `寬 × 高` 標籤與方向鍵微調），放開滑鼠為單次 Undo 並自動重排周邊節點。
- **四向位置與右鍵預設**：`MapImage` 新增 `position?: "top" | "bottom" | "left" | "right"`；右鍵選單提供尺寸預設（小／中／大／特大）、四向位置與移除圖片；同步支援主樹、浮動主題、Callout、SVG／PNG／PDF、`.mmap`（含 `JpegImage` 與 `800px` 上限）及互動式 HTML5。

### 3.2 Phase 7 Batch 2 — 附件 P0 資料安全、多重超連結與 HTML5 抽屜（`195b6df`）
- **補齊 `.mmap` 附件匯出 P0 缺口**：[src/io/mmap.ts](file:///d:/git/Mindloom/src/io/mmap.ts) 寫入 `<ap:AttachmentGroup>` 並封裝 `bin/att-*.bin` 位元組（支援主樹、浮動主題與 Callout），[test/phase0-mmap-audit.test.ts](file:///d:/git/Mindloom/test/phase0-mmap-audit.test.ts) 正式升級為附件位元組往返驗證。
- **多重超連結往返與 Callout 完整支援**：[src/io/mmap.ts](file:///d:/git/Mindloom/src/io/mmap.ts) 與 [src/import/mmap.ts](file:///d:/git/Mindloom/src/import/mmap.ts) 支援單一與多重 `<ap:Hyperlink>`（保留 XSS 過濾）；[calloutTree.ts](file:///d:/git/Mindloom/src/mindmap/flow/calloutTree.ts) 新增 `addAttachmentAny`、`removeAttachmentAny`、`addHyperlinkAny`、`removeHyperlinkAny`。
- **互動式 HTML5 圖片預覽、附件下載與 Callout 抽屜**：[interactiveHtml.ts](file:///d:/git/Mindloom/src/io/interactiveHtml.ts) 與 [interactiveHtmlEngine.ts](file:///d:/git/Mindloom/src/io/interactiveHtmlEngine.ts) 新增主題圖片大圖預覽、附件清單一鍵下載（`📎` 標記＋檔案大小），並讓標註氣泡可直接點擊開啟右側資訊抽屜。

### 3.3 Phase 7 Batch 3 — 畫布群組標記循環、Callout／多選同步與右鍵快速標籤（`7254a1c`）
- **畫布群組標記點擊循環**：[TopicNode.tsx](file:///d:/git/Mindloom/src/mindmap/flow/TopicNode.tsx) 與 [calloutTree.ts](file:///d:/git/Mindloom/src/mindmap/flow/calloutTree.ts) 讓單選群組標記（狀態 `🔴🟡🟢🔵🟠🟣`、優先數字 `1️⃣..9️⃣`、心情 `🙂😐🙁`、投票 `👍👎`）可在畫布直接點擊循環切換至下一個或移除，自由標記保持靜態防誤刪。
- **Callout 標記互斥與多選同步**：修正 Callout 標記未遵守 `MARKER_GROUPS` 單選互斥之缺陷，新增 `bulkToggleIconAny`、`bulkToggleTagAny`、`collectAllTags`，讓多選批次操作、行內 `#tag` 自動完成與 `/marker-star` 全面支援 Callout。
- **單選／多選右鍵選單常駐「標籤」＋繁中補齊**：抽出共用 `MenuTagsSection`（[BulkNodeMenu.tsx](file:///d:/git/Mindloom/src/mindmap/flow/BulkNodeMenu.tsx)），無論圖中是否已有標籤，右鍵選單皆常駐 `#標籤` 切換鈕與「輸入標籤後按 Enter / ＋」即時新增欄位；同步補齊多選右鍵選單（`Group in a boundary` →「為選取項目加入邊界框」）、右側主題資訊面板與標記／標籤面板共 40+ 組繁中翻譯。

### 3.4 最新驗證基線（`7254a1c`）
- `corepack pnpm gate` 全綠通過：
  - `tsc --noEmit`：0 errors
  - `biome check .`：549 files checked, 0 issues
  - `knip` / `check-feature-coverage`：通過
  - `vitest run --coverage`：**225 / 225 測試檔、2,637 passed**（3 skipped），Statements/Lines **89.91%**（門檻 `≥ 89.6%`）、Branches **86.50%**、Functions **78.84%**
  - `vite build` & `size-budget.mjs`：**First-load JS `183.5 kB gz <= 184.0 kB`**（較 Phase 6 結案再省下 `0.3 kB`，`lazy 448.8 kB gz`）

---

## 4. 下一步建議方向（待使用者擇一啟動）

1. **選項 A（主線）：Phase 8 — 任務與專案工作流（Task & Project Workflow）**
   - Stage A 最後一個階段：先盤點現有任務欄位（Priority 1–9、Progress 進度、Start/Due 日期、Duration 工期、Resources 資源）、Roll-up 進度彙總、Power Filter 篩選、Agenda 待辦議程與 Kanban 看板，分類 `KEEP / ADAPT / EXTEND` 後拆 2–3 小批次補齊手感、Callout 同步、`.mmap` / HTML5 一致性與繁中翻譯。
2. **選項 B（獨立支線）：Mindloom Local MCP Server MVP（`IDEA-002`）**
   - 獨立建立於 `tools/mcp/`（不進入 Vite 前端 bundle，**零首載 JS 體積影響**），讓 AI Agent 直接將結構化資料（如網站架構圖、專案企劃）產出可於 Mindloom 開啟編輯的 `.mindloom`、`.mmap` 或離線互動式 `.html` 心智圖。

---

## 5. 新 Session 必守工程地雷與規範

1. **First-load JS 預算剩餘 `0.5 kB`（`183.5 / 184.0 kB`）**：
   - 盡量**不要**在 eager entry 路徑新增邏輯或英文鍵值（`src/App.tsx`、`src/components/Toolbar.tsx`、`src/Panels.tsx`、`src/i18n/core.ts`）。
   - 新純函式與互動邏輯優先放在 lazy-only 模組（`src/mindmap/flow/calloutTree.ts`、`src/mindmap/FlowMindMap.tsx`、`src/mindmap/flow/messages.ts`、`src/io/*`、`src/i18n/zh-TW.ts`、`src/design/editor.css`）。
   - 若未來 Phase 8 確實需要在 eager 路徑加新 UI，先評估把次要對話框（如 `SettingsDialog` / `ShortcutsDialog`）改為 `React.lazy` 釋出預算，絕不放寬 `184 kB` 門檻。
2. **Windows PowerShell 5.1 語法**：不可使用 `&&` 或 `||`，一律用 `;` 並檢查 `$LASTEXITCODE`。
3. **全域測試覆蓋率門檻 `89.6%`（目前 `89.91%`）**：將純邏輯抽入 `calloutTree.ts` 並補齊單元測試 + `flowmindmap.test.tsx` 互動測試。
4. **i18n 測試守衛**：
   - `test/setup.ts` 固定 `setLocale("en")`；`src/components/Breadcrumb.tsx` 為 `test/i18n-pseudo-render.test.tsx` 負對照組，切勿更動。
   - `CORE_EN`／`CANVAS_EN`／`IO_EN` 禁止重複英文值與未引用鍵值；繁中翻譯放 lazy `src/i18n/zh-TW.ts`（零首載成本）。
5. **`src/io/mmap.ts` 含合法 NUL byte (`\0`)**：`read_file` 會視為二進位檔，編修時以 PowerShell UTF-8（no-BOM）讀寫並保留 `oidFor("\0mindmap-studio:map")`，切勿對它跑 `biome check --write`（僅跑 `biome check src/io/mmap.ts`）。
6. **隱私、授權與 Remote 規範**：
   - 嚴禁提交任何真實使用者 `.mmap`／`.html`／`.xmind` 檔案、本機路徑或私人資訊；Summary `.mmap` 編碼維持 `pending-format-evidence`。
   - 僅推送 `origin`（`pmanyeh/Mindloom`），永不推送 `upstream`。每次提交前皆須通過完整 `corepack pnpm gate`。
