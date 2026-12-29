# Mindloom Session Handoff (更新日期：2026-12-29)

本文件用於銜接下一個開發對話 Session，完整記錄目前 Git 狀態、Phase 5 與 Phase 6 全部完成項目、關鍵工程限制（特別是 First-load JS 體積預算與 `.mmap` 規範）、公司靜態測試站部署注意事項，以及下一步建議方向。

> 歷史交接文件：[SESSION_HANDOFF_2026-12-17.md](file:///d:/git/Mindloom/docs/product/SESSION_HANDOFF_2026-12-17.md)（保留為 Phase 5 Batch 1 時點之歷史紀錄）。

---

## 1. 目前 Git 狀態與分支政策

- **目前所在分支**：`main`（已全部 `--ff-only` 合併並推送至 `origin/main`）
- **最新功能 Commit**：`e5fbaed` — `feat(p6-b2): add MMAP topic style round-trip, cascading branch lineDash, map spacing, tab scroll polish, and zh-TW modal/palette i18n`
- **已完成里程碑**：**Phase 0–6 全部完成**（含 Phase 5 完整 5 個批次與 Phase 6 完整 2 個批次）。
- **Remote 政策（`AGENTS.md` 強制規範）**：
  - 僅允許 Push 至 `origin`（`https://github.com/pmanyeh/Mindloom.git`）。
  - **嚴禁 Push 至 `upstream`**（保持 `remote.pushDefault=origin` 與 `remote.upstream.pushurl=DISABLED`，推送前必檢 `git remote -v`）。
- **本機開發伺服器**：開發預覽使用 `corepack pnpm dev --host`（預設 `http://localhost:5173/`）。
- **靜態測試站備註**：使用者另建置公司內部靜態測試站（`demo.thinkyes.tw/pmanyeh/mindloom/`）；執行 `corepack pnpm build` 後上傳 `dist/` 時，**務必排除**上游 `CNAME`、`Thinking-in-Maps.pdf`、`Thinking-in-Maps.epub` 三個檔案（書本為 CC BY-NC 4.0 授權，詳見 `AGENTS.md`）。

---

## 2. 開發路線圖進度（對照 `MINDLOOM_MASTER_PLAN.md` v2.0）

| 階段 | 內容 | 狀態 | 關鍵 Commit / 證據 |
|---|---|---|---|
| Phase 0–2 | 基線盤點、MMAP 靜態檢視器、v2 產品對齊矩陣與觀測協議 | 完成 | `c9f802d`、`ce8b8ac` |
| **Phase 3 (P3-B1 ~ B3)** | 分頁 Ribbon、底部 Workbook `DocumentTabs`、28px `StatusBar`、`zh-TW`/`EN` 語系、5 區段右鍵選單、44px 左側 Rail、浮動 Toast | **已完成** | `60f0018` → `c087565` |
| **Phase 4** | 核心編輯／鍵盤／IME／選取／靜態樹拖曳／單幀原子收合展開／展開層級／四向 `+` 選取框／互動式 HTML5 匯出 | **已完成** | `9da939c` → `a1edb0f` |
| **Phase 5 (P5-B1 ~ B5)** | **地圖物件完整對齊**：遞迴 Callout 主題樹＋貼上矩陣、MindManager 雙貝茲控制點關聯線（邊框滑動錨點）、邊界框（含 Callout 包覆＋行內改名＋防重疊留白）、摘要括號（`{`/`}` SVG 括號＋多選＋HTML5）、浮動主題（空間定位＋1:1 自由拖曳＋`.mmap` `Offset` 往返）、全視窗檔案拖曳匯入、`.mindloom` 副檔名 | **已完成 (5/5)** | `bc372a8`、`0e5d13d`、`261a80a`、`dd1c61b`、`09e5c8c`、`bcbae72`、`5de0860` |
| **Phase 6 (P6-B1 ~ B2)** | **樣式、格式與版面行為**：格式刷（單擊一次／雙擊鎖定／`Esc` 取消）、複製／貼上格式、套用樣式至同層／子主題、節點邊框線型（實／虛／點線）、`U`/`S` 底線與刪除線修正、分支連線樣式往下繼承＋子節點覆寫回實線、整圖節點間距（緊湊／標準／寬鬆）、`.mmap` 主題樣式往返、檔案頁籤捲軸與滾輪橫移、完整繁中翻譯（新手提示／設定／快捷鍵／`Ctrl+K` 命令選擇區） | **已完成 (2/2)** | `9f105a7`、`e5fbaed` |
| **Phase 7** | **主題內容功能（Content Features）**：Notes、Hyperlinks、Images、Markers、Tags、Attachments 盤點與 MindManager 手感／匯出對齊 | **下一階段（主線候選 A）** | `MINDMANAGER_PARITY_MATRIX.md` Area G |
| Phase 8 | 任務／專案資訊與視圖（Task Info、Filter、Outline、Presentation） | 待排程 | Area H–J |
| Phase 9–10 | MMAP Compatibility Envelope、Preserve Unknown 與 Oracle 驗證 | 未授權／後續 | `MINDLOOM_MASTER_PLAN.md` v2.0 |
| Stage C / Phase 11 | 未來發想：`IDEA-001` 共筆機制、`IDEA-002` **MCP 端口**（已討論優先做獨立於 `tools/mcp/` 的檔案型 Local MCP MVP，支援將網站架構等資料轉為 `.mindloom`/`.mmap`/互動式 HTML5）、`IDEA-003` 部署方案 | 已建檔追蹤（**候選 B**） | `docs/product/FEATURE_IDEAS_BACKLOG.md` |

---

## 3. 自 2026-12-18 以來已完成的核心交付摘要

### 3.1 產品打磨與 `.mindloom` 品牌化（`0e5d13d`）
- 檔案存檔預設副檔名與檔案選擇器改為 **`.mindloom`**（向下相容讀取 `.mmst` / `.json`）。
- 修正 Color Picker 與 Slider 拖曳卡頓（改用 rAF 節流＋uncontrolled-while-focused `<input type="color">`，解決 Chromium 關閉取色器後無法再次叫出的問題）。
- 修正 `.mmap` Callout Y 軸方向（確保在 MindManager 開啟於節點上方）與多行文字多出空白行的問題。
- 補齊起始頁、教學導覽、工具列 tooltips 繁體中文翻譯，並修正右側主題資訊面板在新開地圖消失與 Toast 配色對比度問題。

### 3.2 Phase 5 完整收官（`261a80a` → `5de0860`）
- **P5-B2 關聯線（Relationships）**：MindManager 風格雙貝茲控制把＋起終點沿節點外框自動滑動（避免過度折彎）、切線箭頭、反轉方向／重設弧度選單、支援連結 Callout、`.mmap` 線色／曲線與 SVG／互動式 HTML5 完整同步。
- **P5-B3 邊界框（Boundaries）**：雙擊標籤行內改名、包覆宿主之 Callout 子樹、自動計算與相鄰分支之垂直間距留白避免重疊、`.mmap` 樣式與 HTML5 匯出同步。
- **P5-B4 摘要括號（Summaries）＋全視窗拖曳匯入**：SVG `{` / `}` 捲曲括號（點擊／雙擊／右鍵命中）、Callout 包覆、多選群組摘要、新增子節點自動延伸摘要範圍、全視窗拖曳任意支援格式檔案直接匯入（lazy-only `src/io/importExt.ts`）、完整 15 條 `io.warn.*` 與匯入提示繁中翻譯。
- **P5-B5 浮動主題（Floating Topics）**：空白處雙擊建立浮動主題、拖離主樹成為浮動主題、`filterTreePositionChanges` 與 `findDirectHitNode` 確保 1:1 自由拖曳不被 84px 吸附光環劫持、`layoutTidyTree` 重寫浮動子樹排版、`.mmap` `<ap:Offset CX/CY>` 雙向往返與 HTML5 匯出。
  - *(保留原則：Summary 之 `.mmap` XML 編碼維持 `pending-format-evidence`，未自行臆造。)*

### 3.3 Phase 6 完整收官（`9f105a7` → `e5fbaed`）
- **P6-B1 格式工具與樣式複製**：
  - 格式刷（`Format Painter`：單擊套用一次、雙擊鎖定連續套用、`Esc` 取消、上方提示條與 `copy` 游標）＋複製／貼上格式。
  - 一鍵「套用樣式至全同層」（保留各分支獨立配色）與右鍵「套用樣式至子主題」。
  - 節點邊框線型（`實線 / 虛線 / 點線`）同步支援幾何形狀 SVG `strokeDasharray`、SVG 匯出與互動式 HTML5。
  - 修正格式列 `U`（底線）與 `S`（刪除線）因內層 `span` 設 `display: inline-block` 無法繼承 `text-decoration` 導致無效的問題，並同步輸出至互動式 HTML5。
- **P6-B2 `.mmap` 主題樣式＋分支線繼承＋間距＋UI 細節與全繁中化**：
  - `.mmap` 匯出寫入符合 XSD 順序之 `<ap:Font>`（顏色、字型、字級、粗／斜／底／刪）與 `<ap:Color>`（`FillColor` / `LineColor`），實現主題樣式往返並更新 `test/phase0-mmap-audit.test.ts`。
  - 格式工具列新增 **分支連線樣式（實線／虛線／點線）** 與 **整圖節點間距（緊湊 0.7×／標準 1.0×／寬鬆 1.45×）**（`doc.meta.topicSpacing`）。
  - 分支線樣式（`lineDash`）比照 `branchColor` 改為**來源線＋整條子分支往下繼承**，並支援子節點顯式覆寫回 `"solid"`（`effectiveLineDash`／`setLineDash`／`project.ts`／SVG／互動式 HTML5 全同步）。
  - 修正底部檔案頁籤列（`DocumentTabs`）右側異常直向捲軸，加入 `flex-shrink: 0`、滑鼠滾輪左右捲動與懸停細水平捲軸，並同步修正格式列 `形狀` 換行與下拉選單寬度裁切。
  - 補齊左下角三個按鈕（新手提示卡片、設定對話框、快捷鍵說明對話框）與 `Ctrl + K` 命令選擇區共 150+ 組繁體中文翻譯。

### 3.4 最新驗證基線（`e5fbaed`）
- `corepack pnpm gate` 全綠通過：
  - `tsc --noEmit`：0 errors
  - `biome check .`：549 files checked, 0 issues
  - `knip` / `check-feature-coverage`：通過
  - `vitest run --coverage`：**225 / 225 測試檔、2,632 passed**（3 skipped），Statements/Lines **89.74%**（門檻 `≥ 89.6%`）、Branches **86.73%**、Functions **78.54%**
  - `vite build` & `size-budget.mjs`：**First-load JS `183.8 kB gz <= 184.0 kB`**（`lazy 443.3 kB gz`）

---

## 4. 下一步建議方向（待使用者擇一啟動）

1. **選項 A（主線）：Phase 7 — 主題內容功能（Content Features）**
   - 先盤點既有程式碼並以 `KEEP / ADAPT / EXTEND / REPLACE` 分類：Notes（備註編輯體驗與 HTML/Markdown 呈現）、Hyperlinks（連結編輯／安全／多連結檢視）、Images（拖曳／貼上／縮放與匯出）、Markers & Tags（標記與標籤挑選與檢視）、Attachments（附件管理）。
   - 依差距拆分為 2–3 個乾淨小批次，每批完整驗證 `pnpm gate` 與互動式 HTML5／`.mmap` 一致性。
2. **選項 B（獨立支線）：Mindloom Local MCP Server MVP（`IDEA-002`）**
   - 獨立建立於 `tools/mcp/`（不進入 Vite 前端 bundle，**零首載 JS 體積影響**）。
   - 讓外部 AI Agent 可將結構化資料（例如網站架構調查、簡報大綱）直接轉成可於 Mindloom 開啟編輯之 `.mindloom`、`.mmap` 或離線互動式 `.html` 心智圖。

---

## 5. 新 Session 必守工程地雷與規範

1. **First-load JS 預算僅剩 `0.2 kB`（`183.8 / 184.0 kB`）**：
   - **絕對避免**在 eager entry 路徑新增邏輯或字串（`src/App.tsx`、`src/components/Toolbar.tsx`、`src/components/DocumentTabs.tsx`、`src/Panels.tsx`、`src/i18n/core.ts`）。
   - **避免跨 chunk 共用匯入陷阱**：若 lazy chunk（如 `StartScreen`、`FlowMindMap`）從 eager 模組（如 `src/io/importDispatch.ts`）匯入 helper，Rollup 會切出新的 preloaded sibling chunk 吃掉預算。新 helper 一律放 lazy-only 模組（如 `calloutTree.ts`、`importExt.ts`、`messages.ts`、`zh-TW.ts`、`editor.css`）。
   - 若未來 Phase 7 確實需要在 eager 路徑加新 UI，應先檢視是否可將 `SettingsDialog` / `ShortcutsDialog` / `DocumentTabs` 等次要對話框改為 `React.lazy` 釋出 2–4 kB 預算，絕不可放寬 `184 kB` 門檻。
2. **Windows PowerShell 5.1 語法**：不可使用 `&&` 或 `||`，一律用 `;` 並檢查 `$LASTEXITCODE`。
3. **全域測試覆蓋率門檻為 `89.6%`（目前 `89.74%`）**：新增 UI handler 時優先將純邏輯抽入 `calloutTree.ts`／`ops.ts` 並補齊單元測試，確保覆蓋率穩居門檻之上。
4. **i18n 測試守衛**：
   - `test/setup.ts` 固定 `setLocale("en")`；`src/components/Breadcrumb.tsx` 為 `test/i18n-pseudo-render.test.tsx` 負對照組，切勿更動。
   - `CORE_EN`／`CANVAS_EN` 禁止重複英文值與未引用鍵值；繁體中文翻譯一律放在 lazy `src/i18n/zh-TW.ts`（零首載成本）。
5. **`src/io/mmap.ts` 含合法 NUL byte (`\0`)**：`read_file` 會視為二進位檔，編修時務必以 PowerShell UTF-8（no-BOM）讀寫並保留 `oidFor("\0mindmap-studio:map")`，再用 `git diff` 與 `biome check src/io/mmap.ts` 確認。
6. **隱私、授權與 Remote 規範**：
   - 嚴禁提交任何真實使用者 `.mmap`／`.html`／`.xmind` 檔案、本機路徑或私人資訊；Summary `.mmap` 編碼維持 `pending-format-evidence`。
   - 僅推送 `origin`（`pmanyeh/Mindloom`），永不推送 `upstream`。
   - 每次提交前皆須完整通過 `corepack pnpm gate`，禁止弱化任何測試或預算門檻。
