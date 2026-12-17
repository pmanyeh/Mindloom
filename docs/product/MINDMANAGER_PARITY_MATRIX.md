# MindManager Product Parity Matrix

日期：2026-12-17；v2.0 Phase 2 規劃基線＋Phase 4（P4-B1／P4-B2）與 Phase 3（P3-B1／P3-B2／P3-B3）觀測與實作更新（`MM-BEH-001`、`MM-BEH-002`）。已觀測參考環境：**MindManager 20.1.231 (64-bit, 2020-01-24) / Windows 11 / zh-CN UI（`MM-BEH-001`, `MM-BEH-002`, 單次 trial T1，repeatability 尚待 T2 複測，依 protocol 不標 `VERIFIED`）**；其餘未涵蓋項目仍維持 `UNKNOWN`。

Evidence 中 E00–E14 指向 [能力基線的 source／test 索引](MINDMAP_STUDIO_CAPABILITY_BASELINE.md)，`MM-BEH-001` 指向 [MM-BEH-001 觀測紀錄](../../research/mindmanager/MM-BEH-001-topic-create/observations.md)，`MM-BEH-002` 指向 [MM-BEH-002 觀測紀錄](../../research/mindmanager/MM-BEH-002-nav-delete-selection/observations.md)。未經實機觀測的項目不作跨產品推定。

## 狀態與優先順序

| Status | 使用條件 |
|---|---|
| UNKNOWN | 參考或現有能力證據不足，不能判斷 |
| OBSERVED | 有具版本、初始狀態、步驟、結果的 MindManager 參考觀測 |
| BASELINE_EXISTS | 本專案已有可追溯 source／tests；不表示 parity |
| PARTIAL | 指明哪部分能力已存在、哪部分未確認；不宣稱參考產品差異已證實 |
| PARITY_TARGET | 觀測後接受為對齊目標，尚未實作 |
| IMPLEMENTED | 已完成對應改動，但尚未完成雙端驗證 |
| VERIFIED | 有指定版本、案例與測試的雙端對照通過；本版無此狀態 |
| DEFERRED | 明確延後，附階段／條件 |
| NOT_PLANNED | 有理由排除；不是因未觀測就排除 |

P0＝資料安全／授權前置；P1＝高頻編輯、選取、焦點、檔案基礎；P2＝結構／內容／版面／命令表面；P3＝進階任務、互通與後續階段。優先順序是候選實作／研究排序，不授權全數研究。先解決首批決策所需問題，其他 UNKNOWN 可保留。

## A. Application shell

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| A | Top command surface | 20.1.231 截圖與使用回饋：頂部精簡分頁工具列（常用／格式）＋不遮擋節點 | 2-row MindManager 風格分頁 Ribbon（`Home \| Format`，~76px）、EN／繁中 lazy 切換、command palette（P3-B1） | 易找到熟悉的命令群組且最大化畫布高度 | E01 | 進階分頁與細部停用條件待後續觀測 | P2 | IMPLEMENTED |
| A | Ribbon／toolbar behavior | 20.1.231 使用回饋：就地切換分頁不導致畫布上下跳動 | Row 2 依 `Home \| Format` 就地切換（零高度抖動）、既有 Menu／submenu、mobile sheet（P3-B1） | 依觀測對齊展開／停用／focus | E01、E04 | 參考 contextual tabs／overflow 行為待後續 | P2 | IMPLEMENTED |
| A | Tabs | 20.1.231 截圖對照：底部多檔工作簿分頁列（與側邊面板分頁分離） | 底部 32px Workbook `DocumentTabs`（P3-B1）＋左側 PanelDock 面板分頁 | 清楚區分面板切換與多文件工作簿分頁 | E01、E02 | 頁籤拖曳排序／關閉確認待後續 | P2 | IMPLEMENTED |
| A | Side panels | 20.1.231 使用回饋：精簡側邊功能條＋可收合屬性面板＋繁中一致標籤 | 44px 精簡左側 Rail＋PanelDock＋右側 Inspector（完整 `zh-TW` 分頁與區段標籤，P3-B3） | 上下文切換、選取同步與畫布空間平衡 | E02 | 參考停駐／浮動面板次序待後續 | P2 | IMPLEMENTED |
| A | Status bar | 20.1.231 截圖對照：底部停駐常駐狀態列（不浮在畫布上遮擋節點） | 28px 底部停駐 `<footer class="mm-statusbar">`（視圖切換、主題／選取計數、縮放列，P3-B2） | 適量狀態與常用檢視控制，不遮擋畫布 | E01、E03 | 細部狀態指標待後續補充 | P2 | IMPLEMENTED |
| A | Canvas | 20.1.231 (T1): 左鍵拖曳框選、右鍵拖曳平移、5 區段右鍵選單 | React Flow 畫布＋5 區段分組 Topic Context Menu（含 `Add parent topic` 與跨語系快捷鍵提示，P3-B3） | 保留 renderer、對齊操作與右鍵命令發現性 | E03、E09 | 尺度與細部子選單參考待後續 | P1 | IMPLEMENTED |
| A | File commands | UNKNOWN | Open／native Save／Save As／Export | 清楚區分原生保存與有損匯出 | E12、E14 | MMAP 儲存安全限制仍在 | P0 | BASELINE_EXISTS |
| A | Recent files | UNKNOWN | 本機 library recent／pinned | 快速重開、失敗回饋清楚 | E01、E12 | Recent maps 不等於 OS recent files | P2 | BASELINE_EXISTS |
| A | Zoom | 20.1.231 截圖對照：狀態列右側 Fit、`−`、即時滑桿、`+`、百分比與縮覽圖 | 底部狀態列整合 `⊡` Fit、`−`、20–300% 即時縮放滑桿、`+` 與百分比／縮覽圖選單（P3-B2） | 依觀測對齊縮放操作區與錨點 | E03、E04 | 參考滑鼠滾輪步長／錨點細節待後續 | P2 | IMPLEMENTED |
| A | View modes | UNKNOWN | Outline、presentation、focus、view-only、board | 模式切換保留使用者狀態 | E01、E10、E11 | 參考模式集合／切換語義未知 | P2 | BASELINE_EXISTS |

## B. Topic editing

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| B | Central topic | 20.1.231 (T1): 選取按 Enter 建子節點並選取（不直接出游標）；Tab 移至第一個 child | 單 root；新增 sibling 轉 child，建立後為選取狀態並帶預設字 | 對齊 root 特例且保護資料 | E00、E03、MM-BEH-001 | 已依 T1 對齊；Root Shift+Enter 仍待查 | P1 | IMPLEMENTED |
| B | Main topic | 20.1.231 (T1): Root 下新建帶預設字且為選取狀態，直接打字即覆蓋 | root 的 child，預設字 Main Topic，選取待打字 | 以最小 ops 達成插入位置／focus 規格 | E03、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| B | Subtopic | 20.1.231 (T1): Insert／Ctrl+Enter 於下一層新增並選取（帶預設字） | addChild 尾端新增並展開，預設字 Subtopic，選取待打字 | 建立後立即可直接打字覆蓋 | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| B | Sibling | 20.1.231 (T1): Enter 於下方建同層、Shift+Enter 於上方建同層並選取 | addSibling / addSiblingBefore，建立後選取帶預設字 | 依觀測保持順序／選取 | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| B | Floating topic | UNKNOWN | floating tree、新增／detach、canvas 入口 | 不與 callout 混淆 | E03、E07 | 巡覽／落點／parent 規則未知 | P2 | BASELINE_EXISTS |
| B | Text editing | 20.1.231 (T1): 編輯中 Enter 只提交留選取；Shift+Enter 換行；blur 提交並清空選取 | contentEditable、rich/plain、IME guard、Shift+Enter 換行、Enter 提交留選取 | 編輯／輸入法／提交契約可測試 | E03、E04、MM-BEH-001 | 已依 T1 對齊；中文 IME 實機仍待查 | P1 | IMPLEMENTED |
| B | Rename | 20.1.231 (T1): F2 與雙擊進入編輯皆全選文字；直接打字覆蓋 | F2、雙擊全選、type-to-edit 覆蓋 | 對齊 seed／selection／focus | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| B | Delete | 20.1.231 (T1): 刪中間 B→選 C、刪末 C→選 B、刪唯一子節點→選母節點；Backspace 為返回上次焦點 | deleteNode 同側優先（C→B→parent）、多選 deleteNodes、Backspace 走 navBack | 可復原、不遺失非目標資料 | E03、E13、MM-BEH-002 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| B | Duplicate | UNKNOWN | branch clipboard／duplicate branch | 複製範圍、ID／選取規則可測試 | E03、E13 | 參考涵蓋物件與位置未知 | P2 | BASELINE_EXISTS |
| B | Reparent | UNKNOWN | pure move／indent／outdent | 保留 tree invariant 與內容 | E03、E06 | 參考 cycle／root／multi 規則未知 | P1 | BASELINE_EXISTS |
| B | Reorder | UNKNOWN | 同層移動、drop before／after、outline drag | 順序與回饋一致 | E03、E06 | 參考命令及插入指示未知 | P1 | BASELINE_EXISTS |

## C. Keyboard workflow（canvas 與編輯中分開）

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| C | Enter | 20.1.231 (T1): 畫布於下方建同層（Root 建 child）並選取；編輯中只提交留選取；Ctrl+Enter 建 child | 畫布 sibling／Root child（選取不進編輯）；編輯中只提交；Ctrl/⌘+Enter 建 child | 建立／提交／focus 契約 | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| C | Shift+Enter | 20.1.231 (T1): 畫布於上方建同層；編輯中主題內換行 | 畫布 addSiblingBefore；編輯中插入 `<br>`／`\n` 換行 | 區分畫布與編輯修飾鍵語義 | E04、MM-BEH-001 | 已依 T1 對齊；Root Shift+Enter 待查 | P1 | IMPLEMENTED |
| C | Tab | 20.1.231 (T1): 畫布巡覽至子／下一節點（Root→A、A→A1）；編輯中無反應 | 畫布可見樹前序前進巡覽；編輯中消費按鍵不離焦 | 跨狀態結果一致可解釋 | E03、E04、MM-BEH-001 | 已依 T1 對齊；葉節點邊界待查 | P1 | IMPLEMENTED |
| C | Shift+Tab | 20.1.231 (T1): 畫布往上方節點或上層巡覽；編輯中無反應 | 畫布可見樹前序往回巡覽；編輯中消費按鍵不離焦（outdent 保留 Alt+Shift+←） | 依觀測對齊巡覽且不誤觸 outdent | E04、MM-BEH-001 | 已依 T1 對齊；展開分支前兄弟邊界待查 | P1 | IMPLEMENTED |
| C | Insert | 20.1.231 (T1): 畫布建子節點；編輯中提交並建子節點 | 畫布 addChild；編輯中 commitAndAddChild（皆選取新節點） | 依觀測補齊子節點建立快捷鍵 | E04、MM-BEH-001 | 已依 T1 對齊；編輯中 Insert Undo 深度待查 | P1 | IMPLEMENTED |
| C | Delete | 20.1.231 (T1): Delete 刪節點（焦點 C→B→parent）；未編輯按 Backspace 回到上次焦點 | Delete 刪除選取；Backspace 走 navBack（編輯中仍為退格） | 刪除與文字輸入隔離 | E03、E04、MM-BEH-002 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| C | F2 | 20.1.231 (T1): 進入編輯並全選文字 | rename 進入編輯並全選 | 進入編輯後的文字選取／focus | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| C | Escape | 20.1.231 (T1): 編輯既有還原原字、編輯新建還原預設字並保留節點、未編輯新建保留節點，皆留選取 | cancelEdit 還原既有／預設字並阻擋 unmount blur；未編輯新建維持保留 | 取消不刪新建節點、不誤存取消文字 | E03、E04、E13、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| C | Arrow keys | 20.1.231 (T1): 視覺方向巡覽、Root 左右入各半、外側展開收合節點、↑↓不跨左右半 | `arrowNavigate` 視覺方向＋自動展開＋跨分支採使用者核可「同開啟層級／無則往上一層」規則 | 視覺方向與展開一致 | E03、E04、MM-BEH-002 | 已依 T1 實作（Q5-4 採刻意優化規則；待 T2 複測） | P1 | IMPLEMENTED |
| C | Ctrl+C | 實機使用對齊 | Canvas 複製 branch（含 OS 剪貼簿純文字大綱同步）；editor 原生文字 | clipboard 範圍與feedback 明確 | E04、E13 | 已支援單選／多選複製並同步純文字大綱 | P1 | IMPLEMENTED |
| C | Ctrl+X | 實機使用對齊 | Canvas 剪下 branch（複製＋單次 Undo 刪除，阻擋剪下 root）；editor 原生剪下 | 結構／文字意圖分流 | E04、E13 | 已支援單選／多選剪下 | P1 | IMPLEMENTED |
| C | Ctrl+V | 實機使用對齊 | Window paste 依新鮮度分流內部 branch 貼上、圖片與外部大綱；IME standby 不誤攔 | 依內容型別與狀態決定路徑 | E08、E13 | 已支援無損貼上與外部貼上並行 | P1 | IMPLEMENTED |
| C | Ctrl+Z | 20.1.231 (T1): 新建+輸入+Enter 後第1次退回預設字留選取、第2次刪節點回原選取；既有改字1次還原 | 兩段式 snapshot history（建立與改字分離），還原 doc 與 anchor | 文字／結構歷史邊界明確 | E04、E13、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| C | Ctrl+Y | 20.1.231 (T1): Ctrl+Y 恢復輸入文字與選取；Windows 上 Ctrl+Shift+Z 無效 | Canvas redo 支援 Ctrl/⌘+Y（並保留跨平台 Ctrl/⌘+Shift+Z 不衝突別名） | 恢復內容與必要選取 | E04、E13、MM-BEH-001 | 已依 T1 對齊（保留跨平台別名） | P1 | IMPLEMENTED |

## D. Selection

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| D | Click | 20.1.231 (T1): 單選顯示藍色外框與四向 `+` 標籤（不因 hover 彈出） | 單選顯示 `.mm-sel-frame` 與四向 `+`、清 edge／overlay 等 | 單選與 inspector 同步 | E05、MM-BEH-002 | 已依實機截圖與操作對齊 | P1 | IMPLEMENTED |
| D | Ctrl-click | 20.1.231 (T1): 點 A 再 Ctrl+點 C 只選 A 與 C | React Flow Ctrl/⌘-click 單顆切換 | 多選 anchor 與集合明確 | E05、MM-BEH-002 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| D | Shift-click | 20.1.231 (T1): 同層 [A,B,C,D] 點 A 再 Shift+點 C 連選 A,B,C | `siblingRangeIds` 支援同層連續區間選取（雙側主分支分半） | 連選區間與 anchor 穩定 | E05、MM-BEH-002 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| D | Rubber-band | 20.1.231 (T1): 空白處左鍵拖曳框選（碰到即選）、右鍵拖曳平移畫布 | `selectionOnDrag`＋`SelectionMode.Partial`＋右鍵拖曳平移（拖曳抑止右鍵選單，純右鍵保留選單） | 框選與平移不衝突 | E05、E06、MM-BEH-002 | 已依 T1 對齊（待 T2 複測） | P2 | IMPLEMENTED |
| D | Multi-selection | 20.1.231 (T1): 支援框選／Shift 連選／Ctrl 切換，批次操作與右鍵選單 | selectedIds 與 anchor；bulk inspector／剪貼／刪除／拖曳 | 批次操作不誤改未選物件 | E03、E05、MM-BEH-002 | 已完成多選主流程（待 T2 複測） | P1 | IMPLEMENTED |
| D | Parent／child navigation | 20.1.231 (T1): 視覺左右出入、自動展開收合節點、↑↓不跨左右半 | `arrowNavigate`（支援雙側／單側／組織圖／自動展開） | 展開／折疊／分支方向有規格 | E03、E04、MM-BEH-002 | 已依 T1 實作（浮動跨樹待後續） | P1 | IMPLEMENTED |
| D | Selection after create／delete | 20.1.231 (T1): 建立選新節點；刪除選下一個同側兄弟→上一個→母節點 | create 選新節點；deleteNode 同側優先 C→B→parent | 記錄每次操作後的選取 | E03、E13、MM-BEH-001、MM-BEH-002 | create／delete 均已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |
| D | Focus after edit | 20.1.231 (T1): Enter／Escape 退出編輯留原節點選取；點空白 blur 提交並無選取 | Inline／canvas／panel 事件協調，阻擋 unmount blur 競態 | 輸入不落入錯誤表面 | E03、E04、MM-BEH-001 | 已依 T1 對齊（待 T2 複測） | P1 | IMPLEMENTED |

## E. Drag/drop

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| E | Sibling placement | UNKNOWN | 命中盒上／下區帶 before／after | 經觀測調整落點與顯示 | E06 | 參考插入區未知 | P1 | BASELINE_EXISTS |
| E | Child placement | UNKNOWN | 中間區帶 child；root 特例 | parent 候選清楚 | E06 | 參考門檻／延遲未知 | P1 | BASELINE_EXISTS |
| E | Reparent | UNKNOWN | tree move 保護 root／自身子孫 | 安全且可 Undo | E03、E06 | 參考展開／focus 規則未知 | P1 | BASELINE_EXISTS |
| E | Reorder | UNKNOWN | Canvas／Outline 都有 before／after | 兩種表面順序語義一致 | E03、E06 | 參考跨左右分支規則未知 | P1 | BASELINE_EXISTS |
| E | Drop zones | UNKNOWN | dragged node 中心命中目標 rect | 可重現區域測試 | E06 | 閾值／重疊優先序需觀測 | P2 | BASELINE_EXISTS |
| E | Insertion indicators | 20.1.231 截圖對照：靜態樹＋半透明 Ghost＋藍色目標環與分支插槽提示 | `DragGhost`＋`DropPreview`（樹狀拖曳期間原節點與線段不動，放開才整組搬移） | 指示與實際操作一致 | E03、E06 | 已依截圖對齊 | P2 | IMPLEMENTED |
| E | Invalid drop | UNKNOWN | 無有效目標回復 projection；cycle guard | 不變更內容／tree | E03、E06 | 參考回彈／feedback 未知 | P1 | BASELINE_EXISTS |
| E | Multi-selection drag | UNKNOWN | tree selection move／freeform group position | 按模式記錄 maximal branches | E03、E06 | group 與 single 語義待比對 | P2 | PARTIAL |

## F. Structural objects

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| F | Relationship | UNKNOWN | CrossLink、label、arrow、curve、grip、keyboard | endpoint／snap／label workflow | E07 | 參考 snap／路由未知 | P2 | BASELINE_EXISTS |
| F | Boundary | UNKNOWN | nodeIds 邊界、label、style | 覆蓋範圍與巢狀契約 | E07 | 參考 range 不明 | P2 | BASELINE_EXISTS |
| F | Summary | UNKNOWN | 已有 Summary model／括號／label UI | 先觀測產品覆蓋規則 | E00、E07、E14 | MMAP encoding 仍 pending；本次不研究 | P2 | BASELINE_EXISTS |
| F | Callout | 20.1.231 截圖對照：依附於節點的獨立標註主題，可再長出子節點與巢狀標註 | 單層可拖曳／雙擊編輯／選取／刪除／右鍵換色之標註氣泡（已修 pointer-events 互動阻擋） | 短期確保氣泡完整互動；Phase 6 升級為可掛子主題之完整標註分支 | E07 | 尚未支援標註下長子主題與巢狀標註（列為 Phase 6 結構物件目標） | P2 | PARTIAL |
| F | Floating Topic | UNKNOWN | 獨立 floating tree | 單獨巡覽與移動規則 | E03、E07 | 不能與 callout 合併規格 | P2 | BASELINE_EXISTS |

## G. Topic content

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| G | Notes | UNKNOWN | Notes editor／render、格式工具 | 開啟／編輯／返回 focus | E02、E08 | 參考富文字與保存規則未知 | P2 | BASELINE_EXISTS |
| G | Hyperlinks | UNKNOWN | 主要／額外 link、safe URL、map/node links | 複數連結及開啟模式 | E08、E11 | 參考選取／安全提示未知 | P2 | BASELINE_EXISTS |
| G | Attachments | UNKNOWN | data URL 附件與 UI | 加入／開啟／移除且不丟資料 | E08、E12、E14 | MMAP writer 省略附件；未修復 | P0 | BASELINE_EXISTS |
| G | Images | UNKNOWN | raster／貼上／topic image／尺寸 | 加入與調整的最小流程 | E03、E08 | 參考位置／縮放／裁切未知 | P2 | BASELINE_EXISTS |
| G | Icons／Markers | UNKNOWN | palette／index／bulk markers | 自有資產下的分類與互斥行為 | E02、E08 | 不複製專有 icon；參考分類未知 | P2 | BASELINE_EXISTS |
| G | Tags | UNKNOWN | tag editor／index／bulk／search | 多選與索引保持同步 | E02、E03、E08 | 參考 tag set／互斥未知 | P2 | BASELINE_EXISTS |

## H. Style / Layout

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| H | Topic shape | UNKNOWN | round／rect／幾何 shapes | 選取與調整入口熟悉 | E00、E09 | 參考 shape 範圍未知 | P2 | BASELINE_EXISTS |
| H | Fill | UNKNOWN | flat／tint／gradient／fillImage | 明確的覆寫優先序 | E00、E09 | 參考 precedence 未知 | P2 | BASELINE_EXISTS |
| H | Border | UNKNOWN | per-topic border／outline | 套用與重設可預期 | E09 | 參考線寬／顏色規則未知 | P2 | BASELINE_EXISTS |
| H | Font | UNKNOWN | 字型／size／weight、inline marks | 文字及主題格式分層 | E00、E08、E09 | 參考繼承／選區語義未知 | P2 | BASELINE_EXISTS |
| H | Branch lines | UNKNOWN | branch color／dash、connector styles | 分支與relationship區分 | E00、E09 | 參考 branch 繼承未知 | P2 | BASELINE_EXISTS |
| H | Theme | UNKNOWN | theme／custom theme／Map panel | 最大重用已有引擎 | E09 | 參考 theme 切換／reset 未比對 | P2 | BASELINE_EXISTS |
| H | Map layout | UNKNOWN | 多種 layout、branch override、freeform | 用行為而非名稱比對 | E03、E09 | 參考幾何／方向規則未知 | P2 | BASELINE_EXISTS |
| H | Topic spacing | UNKNOWN | layout／style 幾何參數、尺寸估計 | 以可見擠壓／重疊案例驗收 | E09 | 參考間距與調整命令未知 | P2 | BASELINE_EXISTS |
| H | Auto-layout | UNKNOWN | 由 model 投影布局、動畫、freeform 另路徑 | 拖放後布局結果可重現 | E03、E09 | 參考觸發時機未知 | P2 | BASELINE_EXISTS |
| H | Style inheritance | UNKNOWN | theme／per-node／branch resolve | 先列 precedence 再調整 | E00、E09 | 不宣稱等同 MindManager | P2 | PARTIAL |

## I. Task / Project

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| I | Priority | UNKNOWN | TaskInfo、Info／bulk、1–9 快捷鍵 | 顯示／輸入／marker關係清楚 | E00、E02、E04、E10 | 參考等級及快捷鍵未觀測 | P3 | BASELINE_EXISTS |
| I | Progress | UNKNOWN | 0..1、pie／task toggle、bulk | 步長及唯讀derived結果 | E10 | 參考計算／切換未知 | P3 | BASELINE_EXISTS |
| I | Start date | UNKNOWN | Info 日期／自然語言輸入 | 日期操作與時區安全 | E02、E10 | 參考預設／格式未知 | P3 | BASELINE_EXISTS |
| I | Due date | UNKNOWN | Info、過期／近期判斷 | 清楚回饋並保護日期值 | E02、E10 | 參考工作日／deadline未知 | P3 | BASELINE_EXISTS |
| I | Duration | UNKNOWN | durationDays model／adapter欄位 | 先確認編輯／推導契約 | E00、E10、E14 | 未確認完整 task UI／計算 | P3 | PARTIAL |
| I | Resources | UNKNOWN | resources model／adapter欄位 | 確認欄位與資源管理邊界 | E00、E10、E14 | 欄位存在不等於完整 resource-PM | P3 | PARTIAL |
| I | Dependencies | UNKNOWN | relationship type depends-on | 先分關係標籤與排程引擎 | E00、E07、E10 | 未確認排程 propagation；不先新增 | P3 | UNKNOWN |
| I | Roll-up | UNKNOWN | leaf-task 平均進度；另有跨map roll-up | 分別記錄兩種功能 | E10 | 參考算法未知；不混同 | P3 | BASELINE_EXISTS |
| I | Filters | UNKNOWN | Power Filter 包含日期／完成／priority | 任務查詢與選取一致 | E10、E11 | 參考規則／隱藏或dim未知 | P3 | BASELINE_EXISTS |
| I | Task views | UNKNOWN | Agenda／Kanban／Info | 視圖切換保留資料 | E02、E10 | 參考 views 集合未知 | P3 | BASELINE_EXISTS |
| I | Gantt-related behavior | UNKNOWN | 未在盤點入口找到專用Gantt UI | Phase 8 先確認適用版本／需求 | E00、E01、E10 | 不把日期欄位稱為Gantt | P3 | DEFERRED |

## J. Navigation / productivity

| Area | Feature | MindManager Reference | MindMap Studio Current | Mindloom Target | Evidence | Gap | Priority | Status |
|---|---|---|---|---|---|---|---|---|
| J | Search | UNKNOWN | Find／replace、跨map／note查詢 | 作用域與focus契約 | E01、E11 | 參考命中／替換規則未知 | P2 | BASELINE_EXISTS |
| J | Filter | UNKNOWN | Power Filter、saved filters、dim | 先確認dim／hide／selection互動 | E02、E11 | 參考filter語義未知 | P2 | BASELINE_EXISTS |
| J | Focus | UNKNOWN | focus／isolate／drill／fit | 分清三種視圖操作 | E03、E11 | 參考名稱／返回狀態未知 | P1 | BASELINE_EXISTS |
| J | Collapse／expand | 20.1.231 截圖對照：常駐外置分岔開關、單幀同步展開收合 | 節點外置常駐 `−`／`(N)` 膠囊、快取量測尺寸單幀原子收合展開 | 巡覽與可見性一致 | E03、E04 | 已依截圖與實機手感對齊 | P1 | IMPLEMENTED |
| J | Outline | UNKNOWN | editable Outline／drag／selection | 與canvas共享tree | E02、E06、E11 | 參考快捷鍵／selection同步未知 | P2 | BASELINE_EXISTS |
| J | Bookmarks（如適用） | UNKNOWN | saved views、pinned maps、nav history | 先辨識是否為同一產品概念 | E00、E01、E11 | 未確認等同參考bookmark | P3 | UNKNOWN |
| J | Map parts | UNKNOWN | MAP_PARTS builders／插入命令 | 重用templates與subtree操作 | E01、E03、E11 | 參考library／插入位置未知 | P2 | BASELINE_EXISTS |
| J | Shortcuts | UNKNOWN | shortcut sheet與binding map、palette | 單一命令來源與可用性 | E01、E04 | 參考組合鍵需按狀態觀測 | P1 | BASELINE_EXISTS |
| J | Context menus | UNKNOWN | node／pane／edge／overlay／bulk menus | 所選物件與停用命令一致 | E01、E03、E05 | 參考內容／右鍵選取規則未知 | P2 | BASELINE_EXISTS |
| J | Undo／Redo granularity | UNKNOWN | doc snapshots、anchor、600ms keyed coalesce | 一個使用者意圖的交易邊界 | E03、E13 | Enter commit+add、blur、取消需雙端觀測 | P1 | BASELINE_EXISTS |

## 工作規則與下一步

本矩陣是調查地圖，不能用 UNKNOWN 數量逼迫全面研究，也不能將 BASELINE_EXISTS 批次升為 VERIFIED。先採用報告建議的單一「主題建立／提交／取消與焦點」批次，按 [protocol](../research/MINDMANAGER_BEHAVIOR_PROTOCOL.md) 取得足夠的參考後，才形成最小 adaptation 規格。若既有行為已相符，保留實作、補足對照證據即可。
