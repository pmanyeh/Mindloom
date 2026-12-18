# Mindloom Session Handoff (更新日期：2026-12-18)

本文件用於銜接下一個開發對話 Session，完整記錄目前 Git 狀態、已完成進度、關鍵工程限制、剛修復之 `.mmap` 相容性項目與下一步實作計畫。

---

## 1. 目前 Git 狀態與分支政策

- **目前所在分支**：`main`（已將 `feature/p5-b1-callout-topics` 以 `--ff-only` 併入並推送至 `origin/main`）
- **最新工作內容**：Phase 5 Batch 1（MindManager 完整遞迴 Callout 主題樹＋貼上轉換矩陣＋`.mmap` 匯出／匯入保真修復）與未來功能發想清單 `docs/product/FEATURE_IDEAS_BACKLOG.md`。
- **Remote 政策（`AGENTS.md` 強制規範）**：
  - 僅允許 Push 至 `origin`（`https://github.com/pmanyeh/Mindloom.git`）。
  - **嚴禁 Push 至 `upstream`**（保持 `remote.pushDefault=origin` 與 `remote.upstream.pushurl=DISABLED`）。
- **本機開發伺服器**：開發預覽使用 `corepack pnpm dev`（預設 `http://localhost:5173/`）。

---

## 2. 開發路線圖進度（對照 `MINDLOOM_MASTER_PLAN.md` v2.0）

| 階段 | 內容 | 狀態 | 關鍵 Commit / 證據 |
|---|---|---|---|
| Phase 0–2 | 基線盤點、MMAP 靜態檢視器、v2 產品對齊矩陣與觀測協議 | 完成 | `c9f802d` 等歷史紀錄 |
| **Phase 4** | 核心編輯／鍵盤／選取／拖曳對齊（`MM-BEH-001`、`MM-BEH-002`、單幀原子收合展開、四向 `+` 選取框、靜態樹 Ghost 拖曳、左鍵框選＋右鍵平移＋拖曳抑止右鍵選單、`.mmap` 左側順時針順序修正） | **已完成** | `9da939c` → `f612cdd` |
| **Phase 3 (P3-B1 ~ P3-B3)** | MindManager 風格分頁 Ribbon、Workbook `DocumentTabs`、`zh-TW`/`EN` 語系、28px 底部 StatusBar、5 區段右鍵選單、44px 左側 Rail、備註自動聚焦、標註氣泡上緣錨點與自動讓位、浮動 Toast（零頁面跳動） | **已完成** | `60f0018` → `1ea52c1` → `b5954f8` → `c087565` |
| **插隊功能：互動式 HTML5 匯出** | 單檔 100% 離線互動式 HTML5（與編輯器一致之向量樹枝樣式與配色主題、點擊節點立即滑出右側 Inspector 抽屜、抽屜開啟時小地圖自動左移避讓、全文搜尋、大綱、下鑽聚焦、安全 XSS 防護） | **已完成** | `5119a13` |
| **插隊功能：展開層級＋版面穩健性** | MindManager 分支展開層級右鍵選單與 `Shift+Alt+0/1/2/./,` 快捷鍵；修正修改中心主題／輸入長文字即時編輯時的實測尺寸保留與即時重排 | **已完成** | `0845a37` → `a1edb0f` |
| **Phase 5 (P5-B1)** | **完整遞迴 Callout 主題樹**＋**MindManager 貼上矩陣**＋**`.mmap` 實機保真修復**（詳見第 3 節） | **已完成（本次提交）** | `feature/p5-b1-callout-topics` 併入 `main` |
| **Phase 5 (P5-B2)** | **關聯線（Relationship）完整性**（建立／選取／標籤編輯／雙向箭頭／線型線色／貝茲控制點拖曳與自動重算） | **下一步建議批次** | 詳見第 4 節 |
| **Phase 5 (P5-B3 ~ B5)** | 邊界框（Boundary）、摘要括號（Summary）、浮動主題（Floating Topic） | 待排程 | `MINDMANAGER_PARITY_MATRIX.md` Area F |
| Phase 6 | 主題樣式、格式與版面（Style Inheritance、Layout Variants） | 待排程 | `MINDLOOM_MASTER_PLAN.md` v2.0 |
| Phase 7 | 主題內容功能（備註、連結、附件、圖片、圖示標記、標籤） | 待排程 | Area G |
| Phase 8 | 任務／專案資訊與視圖（Task Info、Filter、Outline、Presentation） | 待排程 | Area H–J |
| Phase 9–10 | MMAP Compatibility Envelope、Preserve Unknown 與 Oracle 驗證 | 未授權／後續 | 依 `MINDLOOM_MASTER_PLAN.md` v2.0 |
| Stage C / Phase 11 | 未來功能發想清單：`IDEA-001` 共筆機制（RBAC／紀錄／預覽／Commit）、`IDEA-002` MCP 端口 | 已建檔追蹤 | `docs/product/FEATURE_IDEAS_BACKLOG.md` |

---

## 3. 本次完成摘要（Phase 5 Batch 1 + `.mmap` 實機相容性修復）

### 3.1 MindManager 完整遞迴 Callout 主題樹（P5-B1）
- **資料模型（`src/model/types.ts`）**：以向下相容方式擴充 `Callout`，支援 `children`、`collapsed`、巢狀 `callouts`、備註、連結、圖片、圖示、標籤、附件、樣式、任務資訊與 `side`。
- **純函式遞迴引擎（`src/mindmap/flow/calloutTree.ts`）**：集中管理 Callout 樹之新增子主題／同層主題／巢狀 Callout、重新命名、刪除、收合展開、排序、縮排／凸排、拖曳換宿主、Inspector 屬性同步與剪貼簿轉換。
- **投影與視覺對齊（`project.ts`、`floating.ts`、`TopicNode.tsx`、`layout.ts`、`exportSvg.ts`、`interactiveHtml*.ts`）**：
  - 以真實 `TopicNode` 投影 Callout 及其子樹（移除舊版獨立覆蓋層 `Callouts.tsx`）。
  - 繼承宿主所在左／右方向（左側節點的 Callout 往左生長），Callout 根節點僅顯示單一外側 `＋` 鈕，子節點顯示四向 `＋` 鈕。
  - Callout 子樹連線樣式完全繼承地圖的 `connectorStyle`（`elbow`／`organic`／`curved`／`straight`），與主圖一致。
  - 遞迴量測 `measureCalloutExtent`＋自動抬升避開宿主子節點與鄰近兄弟節點，確保零重疊（附壓力測試驗證）。
  - SVG 與互動式 HTML5 匯出同步支援遞迴 Callout 樹。
- **MindManager 貼上矩陣（`FlowMindMap.tsx`、`keyIntent.ts`、`messages.ts`、`zh-TW.ts`）**：
  - `Ctrl/⌘+V`：維持原類型貼上（一般節點→一般節點；標註→標註）。
  - `Ctrl/⌘+Shift+V`（`pasteAlternate`）：轉換成另一種（一般節點↔標註氣泡）。
  - `Ctrl/⌘+Alt+V`（`pasteNextSibling`）：貼在同一層、緊接在目標節點正下方（支援主樹與 Callout 樹）。
  - 右鍵選單同步補齊「貼上為標註／貼上為主題／貼上為下一主題」與 Callout 內子節點剪下／複製／貼上／複製一份。

### 3.2 MindManager 20.1.231 實機 `.mmap` 匯出／匯入保真修復
針對實機開啟匯出 `.mmap` 發現的三項問題完成修復並補齊單元／語料庫測試（`src/io/mmap.ts`、`src/import/mmap.ts`、`test/mmap.test.ts`、`test/mmap-corpus.test.ts`）：
1. **標註氣泡匯出／匯入**：遞迴輸出符合 `MindManagerApplication.xsd` 順序之 `<ap:FloatingTopics>` 與 `<ap:CalloutFloatingTopicShape CalloutFloatingTopicShape="urn:mindjet:Capsule" .../>`（含偏移量、顏色、備註、圖示、連結、任務、標籤、子主題與巢狀標註）；匯入端同步遞迴還原。
2. **關係線曲線與樣式**：輸出正確 XSD 元素順序之 `<ap:ConnectionGroup>`（含非零貝茲切線向量 `CX`/`CY` 與 `<ap:ConnectionStyle>` 箭頭）、`<ap:LineStyle>`、`<ap:AutoRoute>` 與 `<ap:RelationshipLineShape LineShape="urn:mindjet:Bezier"/>`。
3. **節點與備註換行保留**：`esc()` 將 `\n` 編碼為 `&#xA;`、`\t` 編碼為 `&#x9;`（避免 XML 1.0 §3.3.3 屬性正規化將換行吞成空白），`parseMmap()` 開啟 `htmlEntities: true` 完整往返還原。

### 3.3 驗證基線
- `corepack pnpm gate` 全綠：`tsc --noEmit`、`biome check .`（548 檔 0 問題）、`knip`、`check-feature-coverage`、`vitest run --coverage`（**225/225 測試檔全過**）、`vite build`、`size-budget`。
- **First-load JS：`183.7 kB gz <= 184.0 kB`**（仍保留 `0.3 kB` 餘裕）。

---

## 4. 下一步建議：Phase 5 Batch 2（關聯線 Relationship 完整性）

1. **請使用者驗證本次 `.mmap` 實機修復**：重新匯出含標註氣泡、關係線與多行換行文字的 `.mmap`，在 MindManager 20.1.231 開啟確認顯示是否正確。
2. **進入 Phase 5 Batch 2（關聯線 Relationship）**：
   - 先盤點現有關聯線實作（`src/mindmap/flow/Relationships.tsx`、`FlowMindMap.tsx`、`exportSvg.ts`、`interactiveHtml*.ts`）並依 `KEEP / ADAPT / EXTEND / REPLACE` 分類。
   - 補足 MindManager 常用關聯線操作：從右鍵選單／工具列啟動連線模式、選取關聯線顯示控制點並可拖曳調整貝茲曲線、雙擊線段直接編輯標籤、設定起迄箭頭／線型（實線／虛線／點線）／線色、支援連到 Callout 節點與刪除。
3. **後續批次順序**：P5-B3 邊界框（Boundary）→ P5-B4 摘要括號（Summary）→ P5-B5 浮動主題（Floating Topic）。

---

## 5. 新 Session 必守工程地雷與規範

1. **First-load JS 預算僅剩 `0.3 kB`（`183.7 / 184.0 kB`）**：
   - **絕對不要**在 eager entry 路徑新增程式碼（`src/App.tsx`、`src/components/Toolbar.tsx`、`src/Panels.tsx`、`src/mindmap/flow/ops.ts`、`src/i18n/core.ts`）。
   - 新功能務必放在 lazy chunk（`src/mindmap/FlowMindMap.tsx`、`src/mindmap/flow/*.ts`、`src/io/*.ts`、`src/i18n/zh-TW.ts`、`src/design/editor.css`）。
2. **Windows PowerShell 5.1 語法**：不可使用 `&&` 或 `||`，一律用 `;` 並檢查 `$LASTEXITCODE`。
3. **i18n 測試守衛**：
   - `test/setup.ts` 固定 `setLocale("en")`，避免繁中 Windows 的 `navigator.languages` 導致測試漂移。
   - `src/components/Breadcrumb.tsx` 是 `test/i18n-pseudo-render.test.tsx` 的負對照組，切勿更動。
   - `CORE_EN`／`CANVAS_EN` 禁止重複英文字串與未引用鍵值；繁中翻譯放在 lazy `src/i18n/zh-TW.ts`。
4. **`src/io/mmap.ts` 含合法 NUL byte (`\0`)**：切勿用會清除 NUL byte 的工具整檔覆寫，務必保留 `oidFor("\0mindmap-studio:map")`。
5. **隱私與授權**：嚴禁提交任何真實使用者 `.mmap`／`.html`／`.xmind` 檔案、本機路徑或個資；僅推送 `origin`，永不推送 `upstream`。
6. **品質門檻**：每次提交前必須完整通過 `corepack pnpm gate`，禁止弱化任何測試、覆蓋率門檻或預算上限。
