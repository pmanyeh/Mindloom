# Mindloom Session Handoff (更新日期：2026-12-30)

本文件用於銜接下一個開發對話 Session，完整記錄目前 Git 狀態、**Phase 7（主題內容功能）** 與 **Phase 8（任務與專案工作流）** 完成項目（**Stage A 全數達標！**）、最新品質門檻基線（含首載 JS 體積與測試覆蓋率），以及下一步已確認方向（**Phase 11 — Mindloom Local MCP Server MVP**）。

> 歷史交接文件：[SESSION_HANDOFF_2026-12-29.md](file:///d:/git/Mindloom/docs/product/SESSION_HANDOFF_2026-12-29.md)（Phase 5–6 完成時點）、[SESSION_HANDOFF_2026-12-17.md](file:///d:/git/Mindloom/docs/product/SESSION_HANDOFF_2026-12-17.md)（Phase 5 Batch 1 時點）。

---

## 1. 目前 Git 狀態與分支政策

- **目前所在分支**：`main`（已全部 `--ff-only` 合併並推送至 `origin/main`）
- **最新功能 Commit**：`5c57201` — `feat(p8): task duration/resources UI, MMAP duration RT, resource Kanban, Callout task parity & zh-TW`
- **已完成里程碑**：**Stage A（Phase 0–8）全數完成！**（MindManager 核心功能與操作手感對齊達成）。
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
| **Phase 8** | **任務與專案工作流（Task & Project Workflow）**：工期（Duration）與負責人／資源（Resources）編輯 UI、`.mmap` 工期往返、標註氣泡納入進度彙總／待辦／進階篩選／日期平移、看板「依負責人分組」與全欄位中文化、主題資訊面板展開與 Callout 檢視修復、進階篩選／條件格式／歷史版本完整繁中化 | **已完成（Stage A 達標！）** | `5c57201` |
| Phase 9–10 | MMAP Compatibility Envelope、Preserve Unknown 與 Oracle 驗證 | 暫緩／視需求啟動 | `MINDLOOM_MASTER_PLAN.md` v2.0 |
| **Stage C / Phase 11** | **獨立 `tools/mcp/` Local MCP Server MVP（`IDEA-002`）**：讓 AI Agent 直接讀寫 `.mindloom`/`.mmap`/互動式 HTML5（把結構化表格／網站架構轉成心智圖）；另含 `IDEA-001` 共筆機制、`IDEA-003` 部署方案 | **下一階段（已確認優先）** | `docs/product/FEATURE_IDEAS_BACKLOG.md` |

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

### 3.4 Phase 8 — 任務與專案工作流（`5c57201`，Stage A 正式結案）
- **工期（Duration）與負責人／資源（Resources）編輯＋`.mmap` 往返**：
  - [Panels.tsx](file:///d:/git/Mindloom/src/Panels.tsx) 於「主題資訊 → 詳細資料」新增 **工期（天數，支援小數）** 與 **負責人／資源**（支援 `,`、`，`、`、` 分隔多位負責人）欄位；純函式 `setDurationAny`、`setResourcesAny`、`setIconsAny`、`shiftDatesAny` 置於 lazy [calloutTree.ts](file:///d:/git/Mindloom/src/mindmap/flow/calloutTree.ts)，全面支援主圖、浮動主題、標註氣泡與多選批量套用。
  - [src/io/mmap.ts](file:///d:/git/Mindloom/src/io/mmap.ts) 與 [src/import/mmap.ts](file:///d:/git/Mindloom/src/import/mmap.ts) 完成 `<ap:Task Duration="..." DurationUnit="urn:mindjet:Day"/>` 雙向往返（支援天／週／月／小時／分鐘換算）。
- **標註氣泡（Callout）任務工作流全面對齊**：
  - [progress.ts](file:///d:/git/Mindloom/src/progress.ts) 新增 `progressMapDoc` 獨立彙總 Callout 子樹進度；[agenda.ts](file:///d:/git/Mindloom/src/agenda.ts)（待辦）、[filter.ts](file:///d:/git/Mindloom/src/filter.ts)（進階篩選）與 `shiftDatesAny`（平移整圖／分支日期）全面納入 Callout 任務。
- **看板（Kanban）「依負責人／資源分組」與全欄位中文化**：
  - [board.ts](file:///d:/git/Mindloom/src/board.ts) 與 [Kanban.tsx](file:///d:/git/Mindloom/src/Kanban.tsx) 新增 `resource` 分組模式（卡片顯示 `@負責人`、支援跨欄拖曳改派負責人，並修正多標籤／多負責人卡片拖曳移除精準來源欄位），所有欄位標題皆中文化並納入 Callout 卡片。
- **主題資訊面板展開與 Callout 檢視體驗修復**：
  - 修正 [Toolbar.tsx](file:///d:/git/Mindloom/src/components/Toolbar.tsx) 與 [editorCommands.ts](file:///d:/git/Mindloom/src/components/editorCommands.ts) 在收合狀態（`infoMinimized`）下點擊「面板 → 主題資訊」無法直接展開的問題；修正 [App.tsx](file:///d:/git/Mindloom/src/App.tsx) `selectedNode` 漏查 `callouts` 導致選中標註氣泡時面板無填寫欄位之缺陷；右鍵點「主題資訊」自動切回「詳細資料」分頁。
  - 將 `ShortcutsDialog` 改為 `React.lazy` 延遲載入，維持首載預算充裕；補齊 **進階篩選、條件格式規則、待辦、看板、主題資訊（標記／標籤標題）、歷史版本與導覽列** 共 115+ 筆 `zh-TW` 翻譯，並將重複 `"Today"` 收斂為 `common.today`。

### 3.5 最新驗證基線（`5c57201`）
- `corepack pnpm gate` 全綠通過：
  - `tsc --noEmit`：0 errors
  - `biome check .`：549 files checked, 0 issues
  - `knip` / `check-feature-coverage`：通過
  - `vitest run --coverage`：**225 / 225 測試檔、2,640 passed**（3 skipped），全數覆蓋率門檻達標（`≥ 89.6%`）
  - `vite build` & `size-budget.mjs`：**First-load JS `183.6 kB gz <= 184.0 kB`**（`lazy 447.6 kB gz`）

---

## 4. 下一步已確認方向（Stage C 啟動）

1. **首選下一步：Phase 11 — Mindloom Local MCP Server MVP（`tools/mcp/`，`IDEA-002`）**
   - 獨立建立於 `tools/mcp/`（不進入 Vite 前端 bundle，**零首載 JS 體積影響**），透過標準 stdio MCP 介面讓 Claude / Cursor / Antigravity 等 AI Agent 直接建立、讀取、修改與匯出 Mindloom 心智圖：
     - 建議首版工具集：`create_map_from_outline` / `create_map_from_tree`（直接將網站架構、功能規格表或專案任務樹轉為 `.mindloom` / `.mmap` / 離線互動式 `.html`）、`read_map`、`add_topics`、`update_topic`（含標記／標籤／任務欄位／備註／Callout）、`export_map`。
     - 複用既有核心模組（`src/model/types.ts`、`src/io/mmap.ts`、`src/import/mmap.ts`、`src/io/interactiveHtml.ts` 等），免重複造輪。
2. **附帶小幫手（可隨時併做）**：新增 `pnpm build:site` 腳本，打包靜態測試站 `dist/` 時自動排除上游 `CNAME`、`Thinking-in-Maps.pdf`、`Thinking-in-Maps.epub`，方便一鍵部署至公司靜態站。
3. **後續視需求再啟動**：Phase 9–10（`.mmap` `Preserve Unknown` / Oracle 驗證）與 `IDEA-001`（共筆機制與權限／預覽／Commit）。

---

## 5. 新 Session 必守工程地雷與規範

1. **First-load JS 預算剩餘 `0.4 kB`（`183.6 / 184.0 kB`）**：
   - `ShortcutsDialog` 已改為 `React.lazy`；若後續前端仍需在 eager entry 路徑（`src/App.tsx`、`src/Panels.tsx`、`src/i18n/core.ts`）加新 UI，可將 `SettingsDialog` 或 `CommandPalette` 改為 `React.lazy` 釋出預算，絕不放寬 `184 kB` 門檻。
   - 新純函式與互動邏輯優先放在 lazy-only 模組（`src/mindmap/flow/calloutTree.ts`、`src/mindmap/FlowMindMap.tsx`、`src/Kanban.tsx`、`src/io/*`、`src/i18n/zh-TW.ts`）；**`tools/mcp/` 完全獨立於前端 bundle，零預算消耗**。
2. **Windows PowerShell 5.1 語法**：不可使用 `&&` 或 `||`，一律用 `;` 並檢查 `$LASTEXITCODE`。
3. **全域測試覆蓋率門檻 `89.6%`（目前 `89.91%`）**：將純邏輯抽入 `calloutTree.ts` 並補齊單元測試 + `flowmindmap.test.tsx` 互動測試。
4. **i18n 測試守衛**：
   - `test/setup.ts` 固定 `setLocale("en")`；`src/components/Breadcrumb.tsx` 為 `test/i18n-pseudo-render.test.tsx` 負對照組，切勿更動。
   - `CORE_EN`／`CANVAS_EN`／`IO_EN` 禁止重複英文值與未引用鍵值；繁中翻譯放 lazy `src/i18n/zh-TW.ts`（零首載成本）。
5. **`src/io/mmap.ts` 含合法 NUL byte (`\0`)**：`read_file` 會視為二進位檔，編修時以 PowerShell UTF-8（no-BOM）讀寫並保留 `oidFor("\0mindmap-studio:map")`，切勿對它跑 `biome check --write`（僅跑 `biome check src/io/mmap.ts`）。
6. **隱私、授權與 Remote 規範**：
   - 嚴禁提交任何真實使用者 `.mmap`／`.html`／`.xmind` 檔案、本機路徑或私人資訊；Summary `.mmap` 編碼維持 `pending-format-evidence`。
   - 僅推送 `origin`（`pmanyeh/Mindloom`），永不推送 `upstream`。每次提交前皆須通過完整 `corepack pnpm gate`。
