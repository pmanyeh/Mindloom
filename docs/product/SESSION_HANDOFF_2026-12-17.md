# Mindloom Session Handoff (2026-12-17)

本文件用於銜接下一個開發對話 Session，完整記錄目前 Git 分支狀態、已完成進度、關鍵工程限制、待使用者確認事項與下一步實作計畫。

---

## 1. 目前 Git 狀態與分支政策

- **目前所在分支**：`feature/p3-b3-shell-polish`（從 `main` `1ea52c1` 分出）
- **`main` 與 `origin/main` 最新 commit**：`1ea52c1`（`feat(p3-b2): dock bottom StatusBar with live zoom slider and fit controls`）
- **本分支狀態**：包含完整 **P3-B3（Phase 3 收尾）** 變更與本份 handoff 文件，已於本地 Commit，**尚未合併回 `main`、尚未 Push 至 `origin`**（待使用者確認 P3-B3 最新修復手感後，再以 `--ff-only` 併入 `main` 並只推送 `origin`）。
- **Remote 政策（`AGENTS.md` 強制規範）**：
  - 僅允許 Push 至 `origin`（`https://github.com/pmanyeh/Mindloom.git`）。
  - **嚴禁 Push 至 `upstream`**（保持 `remote.pushDefault=origin` 與 `remote.upstream.pushurl=DISABLED`）。
- **本機開發伺服器**：前次對話曾啟動 `corepack pnpm dev`（`http://localhost:5173/`）；新 Session 若需預覽可先確認連接埠或重新啟動。

---

## 2. 開發路線圖進度（對照 `MINDLOOM_MASTER_PLAN.md` v2.0）

| 階段 | 內容 | 狀態 | 關鍵 Commit / 證據 |
|---|---|---|---|
| Phase 0–2 | 基線盤點、MMAP 靜態檢視器、v2 產品對齊矩陣與觀測協議 | 完成 | `c9f802d` 等歷史紀錄 |
| **Phase 4** | 核心編輯／鍵盤／選取／拖曳對齊（`MM-BEH-001`、`MM-BEH-002`、單幀原子收合展開、四向 `+` 選取框、靜態樹 Ghost 拖曳、左鍵框選＋右鍵平移＋拖曳抑止右鍵選單、`.mmap` 匯出相容性與左側順時針順序修正） | **已完成（已併 `main` 並推 `origin`）** | `9da939c` → `4afc23c` → `fd08108` → `1f01bed` → `37ed205` → `f612cdd` |
| **Phase 3 (P3-B1)** | 2-row MindManager 風格分頁 Ribbon（`Home \| Format` 就地切換零抖動）、底部 32px Workbook `DocumentTabs`、Lazy `zh-TW`／`EN` 語系切換 | **已完成（已併 `main` 並推 `origin`）** | `60f0018` |
| **Phase 3 (P3-B2)** | 28px 底部停駐 `<footer class="mm-statusbar">`＋Fit、`−`、20–300% 即時縮放滑桿、`+`、百分比／縮覽圖選單 | **已完成（已併 `main` 並推 `origin`）** | `1ea52c1` |
| **Phase 3 (P3-B3)** | 5 區段分組主題右鍵選單（含 `插入母層主題` 與跨語系快捷鍵提示）、44px 精簡左側 Rail、繁中面板／右鍵選單補齊、`新增備註（便箋）` 自動聚焦文字區、`新增標註氣泡` 修復 `pointer-events` 並補齊拖曳移動與自動編輯 | **本分支已 Commit，待使用者確認後併 `main` 推 `origin`** | `feature/p3-b3-shell-polish` |
| **插隊優先功能** | **MindManager 風格單檔離線互動式 HTML5 匯出**（升級 `src/io/interactiveHtml.ts`） | **下一步立即開始** | 詳見第 4 節 |
| Phase 5 | 主題內容與格式（備註、連結、附件、圖片、標記、標籤） | 待排程 | `MINDMANAGER_PARITY_MATRIX.md` Area G |
| Phase 6 | 結構物件（關聯線、邊界框、摘要括號、**MindManager 完整可長子節點之 Callout 主題**、浮動主題） | 待排程 | Area F（已記錄 MindManager 20.1.231 Callout 實機截圖觀測） |
| Phase 7–9 | 版面／樣式繼承、任務／視圖、MMAP Compatibility Envelope & Preserve Unknown | 未授權／後續 | 依 `MINDLOOM_MASTER_PLAN.md` v2.0 |

---

## 3. 本次 P3-B3 最後一輪修復摘要（待使用者確認）

1. **`新增備註（便箋）` 自動聚焦**（`src/mindmap/FlowMindMap.tsx`）：
   - 新增 `openAndFocusNote`，從右鍵選單、節點 📝 圖示或 `/note` 觸發時，開啟右側面板切到備註分頁並以雙 rAF 將鍵盤焦點與游標直接移入 `.mm-note-editor` 字尾。
2. **`新增標註氣泡` 互動修復＋拖曳移動＋去混淆命名**（`src/mindmap/flow/Callouts.tsx`、`src/mindmap/FlowMindMap.tsx`、`src/i18n/zh-TW.ts`）：
   - 修復 React Flow `.react-flow__viewport { pointer-events: none }` 導致氣泡完全無法互動的 Bug（補上 `pointerEvents: "auto"` 與 `zIndex`）。
   - 支援建立後自動選取並進入全選編輯、滑鼠左鍵拖曳自由移動 `(dx, dy)`（單次 Undo）、雙擊編輯、點 `×` 或按 `Delete` 刪除、右鍵選單換色／刪除（補 `e.stopPropagation()`）。
   - 繁體中文改為「新增備註（便箋）」與「新增標註氣泡」避免混淆。
   - 另已將 MindManager 20.1.231 實機截圖中「標註可再長子主題與巢狀標註」的差異誠實記錄至 `docs/product/MINDMANAGER_PARITY_MATRIX.md`（Area F，列為 Phase 6 目標）。
3. **驗證基線**：
   - `corepack pnpm gate` 全綠：`tsc --noEmit`、`biome check .`、`knip`、`check-feature-coverage`、`vitest run --coverage`（**223/223 測試檔、2598 passed、3 skipped**）、`vite build`、`size-budget`。
   - **First-load JS：`183.9 kB gz <= 184 kB`**（`zh-TW` lazy chunk `5.0 kB gz`，`FlowMindMap` lazy chunk `108.9 kB gz`）。

---

## 4. 下一步重點任務：單檔離線互動式 HTML5 匯出

使用者明確要求在 Phase 3 收尾後，優先插入「**像 MindManager HTML5 的單一離線互動式 `.html` 匯出**」，並提供其先前開發的參考專案 `D:\git\xmind_to_HTML`（僅參考其模板架構與互動功能，**嚴禁把該資料夾內任何客戶檔案或隱私資料複製或提交到 Mindloom**）。

### 規劃方向（直接升級現有 lazy chunk `src/io/interactiveHtml.ts`）
- **首屏預算影響：0 bytes**（`src/useMapExports.ts` 已以 `await import("./io/interactiveHtml")` 動態載入）。
- **核心功能對齊 `xmind_to_HTML` 並針對 Mindloom 強化**：
  1. **100% 單檔離線、零 CDN／外部網路請求**，內嵌 CSS、互動向量 SVG 引擎 JS 與心智圖 JSON。
  2. **即時向量畫布互動**：每個父節點外置 `−`／折疊子數徽章 `(N)` 開關；頂部 `L1`、`L2`、`L3`、`展開全部` 快捷層級控制。
  3. **保留 Mindloom 真實版面與資料**：
     - 保留第一層分支實際 `node.side`（`left`／`right`）與地圖目前方向（`side`／`right`／`left`），不硬套 `i % 2` 拆分。
     - 保留初始 `collapsed` 狀態、自訂分支色（`style.branchColor`）、多行換行文字（`<tspan>`）、備註（Markdown／富文字）、標籤、多組超連結、標記，以及任務資訊（優先級／進度／起訖日期）。
  4. **智慧全文搜尋（`Ctrl+F`）**：即時高亮、`1 / N` 計數、`Enter`／`Shift+Enter` 切換，自動展開折疊中的祖先節點並平滑居中聚焦。
  5. **滑鼠游標錨點縮放（25%–400%）＋平滑拖曳漫遊**：底部控制列（`−`／`%`／`+`／適應視窗／置中／小地圖）。
  6. **右側毛玻璃詳細資訊抽屜（Inspector Drawer）**：可點擊階層麵包屑、備註、標籤、超連結、任務資訊、子節點清單，以及 **🎯 聚焦下鑽模式（Focus / Drill-down）** 與頂部浮動麵包屑返回條。
  7. **互動浮動小地圖（Minimap，支援點擊／拖曳定位）**＋**大綱檢視模式（Outline View）**＋**版面切換（雙側平衡／向右邏輯圖）**＋**4 款配色主題（預設 MindManager 經典藍、現代暗黑玻璃、簡約明亮白、溫暖雅緻）**＋**內建匯出 PNG／SVG／複製 Markdown**。
  8. **嚴格安全性（XSS 防護）**：
     - 全面改用 DOM API（`createElement`／`textContent`／`addEventListener`）取代原始字串拼接 `innerHTML` 與 inline `onclick`。
     - 僅允許安全協定（`http:`／`https:`／`mailto:`），丟棄 `javascript:` 等危險協定。
     - JSON 內嵌區將 `<` 轉義為 `\u003c`，確保 `<script>`／`</script>` 無法跳脫。
     - 保留並擴充 `test/interactive-html.test.ts` 的安全性與離線零外部資源斷言。

### 開始實作前需向使用者確認的 2 個小問題
1. P3-B3 的「新增備註（便箋）」與「新增標註氣泡」測試是否 OK？可否現在將 `feature/p3-b3-shell-polish` 以 `--ff-only` 併入 `main` 並 Push 到 `origin`？
2. 在匯出的互動式 HTML 中，偏向「**點任意節點立即滑出右側詳細資訊抽屜**」（同 `xmind_to_HTML`），還是「**僅在點備註／資訊圖示或雙擊節點時開啟抽屜**」？

---

## 5. 新 Session 必守工程地雷與規範

1. **First-load JS 預算只剩 `0.1 kB`（`183.9 / 184.0 kB`）**：
   - **絕對不要**在 eager entry 路徑新增程式碼（`src/App.tsx`、`src/components/Toolbar.tsx`、`src/Panels.tsx`、`src/mindmap/flow/ops.ts`、`src/i18n/core.ts`）。
   - 新功能務必放在 lazy chunk（`src/io/interactiveHtml.ts`、`src/mindmap/FlowMindMap.tsx`、`src/mindmap/flow/*.ts`、`src/i18n/zh-TW.ts`、`src/design/editor.css`）。
2. **Windows PowerShell 5.1 語法**：不可使用 `&&` 或 `||`，一律用 `;` 並檢查 `$LASTEXITCODE`。
3. **i18n 測試守衛**：
   - `test/setup.ts` 固定 `setLocale("en")`，避免繁中 Windows 的 `navigator.languages` 導致測試漂移。
   - `src/components/Breadcrumb.tsx` 是 `test/i18n-pseudo-render.test.tsx` 的負對照組，切勿更動。
   - `CORE_EN`／`CANVAS_EN` 禁止重複英文字串與未引用鍵值；繁中翻譯放在 lazy `src/i18n/zh-TW.ts`。
4. **`src/io/mmap.ts` 含合法 NUL byte (`\0`)**：讀取請用 PowerShell UTF-8，切勿破壞 `oidFor("\0mindmap-studio:map")`。
5. **React Flow `<ViewportPortal>` 互動元素**：因 `.react-flow__viewport` 設了 `pointer-events: none`，任何可互動覆蓋物都必須明確設定 `pointerEvents: "auto"`。
6. **品質門檻**：每次提交前必須完整通過 `corepack pnpm gate`，禁止弱化任何測試、覆蓋率門檻或預算上限。
