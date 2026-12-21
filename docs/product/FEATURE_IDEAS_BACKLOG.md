# Mindloom 未來功能發想清單（Feature Ideas Backlog）

> 定位：本文件集中紀錄使用者提出的 **Stage C（Phase 11 — Mindloom Differentiation）** 專屬能力與未來延伸發想，避免與現行 **Stage A（MindManager 產品行為對齊，Phase 3–8）** 或 **Stage B（`.mmap` 相容強化，Phase 9–10）** 混雜。
> 狀態說明：所有條目預設為 `IDEA / BACKLOG`，僅作需求保存與後續選題參考，尚未進入實作排程，未來需另行評估架構、驗證並授權後才啟動。

---

## IDEA-001：共筆機制（Collaboration & Governance）

- **紀錄日期**：2026-12-17
- **歸屬階段**：Stage C / Phase 11（Differentiation — Collaboration）
- **狀態**：`IDEA / BACKLOG`
- **核心需求發想**：
  1. **細粒度權限劃分（RBAC / Branch-level Permissions）**：
     - 區分不同協作角色與權限（例如：擁有者／管理員、可編輯、僅可建議／批註、唯讀檢視；後續可評估是否細分至「指定分支可編輯」）。
  2. **修改紀錄（Audit Trail / Change History）**：
     - 完整追蹤誰在何時修改了哪些主題、內容、結構或屬性，支援依時間軸與作者檢視變更明細。
  3. **變更預覽（Preview / Diff Review）**：
     - 在正式套用或合併修改前，可先視覺化預覽差異（新增／刪除／移動／改字節點的高亮對照）。
  4. **類 Git Commit / 版本提交工作流**：
     - 支援顯式 `Commit`（撰寫提交摘要、建立具名檢查點）、分支／草稿提案、審核合併（Review / Merge）與安全回溯（Revert）。
- **備註與前置考量**：
  - 須維持 Mindloom「Data Safety > Correctness」原則，並確保純本機離線單人模式不受影響（協作同步層與 canonical model 分離）。

---

## IDEA-002：MCP 端口（Model Context Protocol Endpoint）

- **紀錄日期**：2026-12-17
- **歸屬階段**：Stage C / Phase 11（Differentiation — Automation / AI Integration）
- **狀態**：`IDEA / BACKLOG`
- **核心需求發想**：
  1. **標準 MCP Server / Bridge 端口**：
     - 對外暴露符合 Model Context Protocol（MCP）的端口／介面，讓外部 AI 代理（如 Antigravity、Claude、IDE Agent、自動化流程）能以標準工具與資源協議與 Mindloom 互動。
  2. **潛在能力範圍（待後續設計界定）**：
     - **讀取（Resources / Read Tools）**：讀取心智圖目錄、樹狀大綱、指定節點／分支詳情、備註、標籤、標註、任務狀態與搜尋結果。
     - **寫入（Mutation Tools）**：新增／編輯／移動／收合節點、批次生成分支、掛載備註／標註／關聯線、套用模板，並完整走現有 Undo/Redo 與資料安全檢查。
     - **權限與安全邊界**：須考量本機綁定（`127.0.0.1`）、顯式授權／Token、唯讀 vs 可寫模式切換，以及與未來 `IDEA-001` 修改紀錄／Commit 機制的整合（標記 AI 修改來源與可預覽回溯）。


---

## IDEA-003：測試站與部署方案（Staging / Hosting Options）

- **紀錄日期**：2026-12-18
- **歸屬階段**：基礎設施／部署決策（開發期先採本機方案 A，未來評估對外測試站時再選型）
- **狀態**：`IDEA / BACKLOG`（**開發期目前採用：方案 A**）
- **前置技術條件**：Mindloom 為純前端靜態 PWA（無後端），`vite.config.ts` 已設定 `base: "./"`，編譯產物 `dist/` 可直接託管於任意靜態主機或子路徑。
- **備選方案一覽**：
  1. **方案 A-1：本機／區網開發模式（即時熱更新）** — *開發中優先使用*
     - 指令：`corepack pnpm dev --host`（連 `http://<本機IP>:5173/`）
     - 優點：免帳號、即時 HMR 更新，適合日常開發與區網快速驗證。
  2. **方案 A-2：本機／區網正式編譯預覽（含 PWA 與 CSP）** — *開發中驗證上線狀態使用*
     - 指令：`corepack pnpm build; corepack pnpm preview --host`（連 `http://<本機IP>:4173/`）
     - 優點：實際跑生產版 bundle、Content-Security-Policy 與 Service Worker，最貼近真實部署環境。
  3. **方案 B：GitHub Pages（直接掛於 `pmanyeh/Mindloom`）**
     - 步驟：GitHub Repo **Settings → Pages → Source** 改選 **GitHub Actions**，並調整 `.github/workflows/deploy.yml` 第 30 行之 repository 條件為 `pmanyeh/Mindloom`（或手動 `workflow_dispatch` 觸發）。
     - 優點：免額外平台帳號、推送 `main` 通過 `pnpm gate` 即自動更新固定測試網址（`https://pmanyeh.github.io/Mindloom/`）。
  4. **方案 C：Cloudflare Pages / Vercel / Netlify**
     - 建置參數：Build command `pnpm build`、Output directory `dist`、Node `22`。
     - 優點：每個分支／PR 自動產生獨立 Preview URL，且易於加上存取保護（例如 Cloudflare Access 登入限制）。
- **授權與發布提醒（`AGENTS.md`）**：
  - 目前預設 `dist/` 包含上游 CC BY-NC 4.0 授權之電子書檔案；個人非商業測試站需保留 `LICENSE-BOOK`，若未來要對外公開發行或商用，須先於建置／部署流程排除書籍產物。
