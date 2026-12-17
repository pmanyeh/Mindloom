# MindManager UI Surface Map

日期：2026-12-17；Phase 2 規劃基線＋Phase 3（P3-B1／P3-B2／P3-B3）應用外殼對齊更新。未經實機觀測之 MindManager 參考行為仍標 `UNKNOWN`；已依使用者實機截圖／回饋完成的外殼改動記錄為本專案 `IMPLEMENTED`（非 pixel-perfect 複刻，亦不宣稱跨版本 `VERIFIED`）。

```text
Application（候選觀測分區）
├─ Top command area（2-row MindManager 風格分頁 Ribbon：`Home | Format`）
│  ├─ Row 1：檔名／檔案庫／Undo-Redo／搜尋／匯出／語系切換（EN／繁中）
│  └─ Row 2：依分頁就地切換常用命令或 Format 格式條（零高度抖動）
├─ Slim left icon rail（44px 精簡側邊功能條）
├─ File workflow
│  ├─ Start / recent / library
│  └─ Open / Save / Save As / Import / Export
├─ Canvas
│  ├─ Topics / text editor / selection / drag feedback
│  └─ Relationship / Boundary / Summary / Callout / Floating
├─ Context menu（5 區段分組＋跨語系快捷鍵提示＋Add parent topic）
├─ Left / right panels
│  ├─ Outline / search / filter / index
│  └─ Notes / content / style / task details
├─ Docked status / zoom bar（28px 底部常駐狀態列＋即時縮放滑桿）
├─ Bottom workbook document tabs（32px 底部多檔分頁列）
├─ Navigation / alternative views
└─ Modal / dialog surfaces
```

## 表面紀錄

「明顯缺口」指這次可確認的資料／對照不足，不將未觀測的參考外觀當成必須改寫的 UX。欄位中的命令是**要調查的意圖**，不是已確認 MindManager 提供的名稱或所在位置。

| Surface | 目的 | 主命令／待查意圖 | 上下文敏感性 | MindMap Studio／Mindloom 現有對等表面 | 明顯缺口 | 觀測狀態 |
|---|---|---|---|---|---|---|
| Top command area | 找到常用操作與目前模式 | 檔案、編輯、插入、格式、檢視、工具 | 無文件／有文件、唯讀、選取物件、編輯中 | 2-row 分頁 Ribbon（`Home \| Format`，~76px）、command palette、EN／繁中切換（P3-B1）；E01 | 進階分頁（Task／Review／Advanced）尚未觀測；維持精簡雙分頁 | MindManager 部分截圖對照；本專案 IMPLEMENTED（P3-B1） |
| Ribbon／toolbar 展開行為 | 在固定空間中發現命令 | 展開、切換群組、鍵盤導覽、收合 | focus、選取、視窗大小 | Row 2 依 `Home \| Format` 就地切換（無高度跳動）、既有 Menu／submenu、mobile sheet；E01、E04 | 參考 contextual tabs／overflow 行為未知 | MindManager UNKNOWN；本專案 IMPLEMENTED（P3-B1） |
| File／Start／recent | 開始、切換、找回工作 | New、Open、recent、library、templates | 無文件、文件已開、找不到檔案 | StartScreen、library cards、Recent、map selector；E01、E12 | 本機 maps 與 OS files 的產品概念不可混為一談 | MindManager UNKNOWN；本專案 BASELINE_EXISTS |
| Save／import／export | 保存資料與格式交換 | Save、Save As、Import、Export、Backup／Restore | 已連結原生檔、格式、權限、變更、失敗 | Open／native `.mmst` save、format export menu、backup；E12、E14 | 參考流程未知；現有 MMAP 有損是確定限制，不能用熟悉的按鈕名稱掩飾 | MindManager UNKNOWN；本專案 BASELINE_EXISTS，有已知安全限制 |
| Canvas 的 topic 操作 | 建立與整理想法 | 新增 root／child／sibling／parent／floating、rename、delete、move | root／leaf、collapsed、選取／多選、inline edit、tree／freeform | TopicNode、選取藍框＋四向 `+`、靜態樹 Ghost 拖曳預覽、單幀原子收合展開；E03–E06、MM-BEH-001/002 | 浮動主題跨樹巡覽與部分 T2 複測待後續 | MindManager OBSERVED（T1）；本專案 IMPLEMENTED |
| Canvas 的文字編輯表面 | 專注文字並安全提交／取消 | 輸入、Enter、Tab、Escape、format、blur | existing／new／empty、IME、彈出建議開啟 | Inline rich topic editor、type-to-edit、Enter 提交／Shift+Enter 換行／Esc 還原不刪節點；E03、E04、E08、MM-BEH-001 | 中文 IME 實機邊界仍待複測 | MindManager OBSERVED（T1）；本專案 IMPLEMENTED |
| Canvas 的結構物件 | 表示關係與分組 | 連結端點、加 label、範圍調整、移除 | topic／edge／overlay、單選／多選、編輯中 | Relationships、Boundary、Summary bracket、Callout、floating topic；E07 | 範圍與吸附規則未知；已有 Summary UI 不等於 Summary MMAP 相容 | MindManager UNKNOWN；本專案 BASELINE_EXISTS |
| Context menu | 在目標旁提供有效操作 | 新增（含母層）、剪貼、內容結構、分支排列、刪除 | topic／blank pane／relationship／overlay／bulk selection | 5 區段分組 Topic Context Menu（含 `Add parent topic` 與跨語系快捷鍵提示）、pane／edge／overlay／BulkNodeMenu（P3-B3）；E01、E03、E05 | 右鍵拖曳已抑止選單、純右鍵彈出；跨版本子選單細項仍待查 | MindManager 部分實機回饋；本專案 IMPLEMENTED（P3-B3） |
| Panel dock／tabs | 管理不同工作資訊與多文件切換 | 開／關、切 tab、調整寬度、多檔切換 | 有無所選物件、開啟面板、窄螢幕 | 左側 44px 精簡 Rail（P3-B3）＋PanelDock、右側 Inspector（含 `zh-TW` 本地化）、底部 32px Workbook `DocumentTabs`（P3-B1）；E02 | 參考停駐／浮動面板細部互動未知 | MindManager 部分截圖對照；本專案 IMPLEMENTED（P3-B1/B3） |
| Outline／search／filter／index panels | 不靠畫布也能找與整理資料 | Outline edit／drag、Find、replace、filter、marker/tag index | 搜尋結果、篩選中、collapsed、跨 map | OutlinePanel、Search／Find overlay、FilterPanel、MarkerTagIndex；E02、E06、E11 | 參考是隱藏或 dim、搜尋後 focus／選取如何變化未知 | MindManager UNKNOWN；本專案 BASELINE_EXISTS |
| Notes／content／style／task detail | 編輯所選物件的屬性 | note、links、image、attachments、marker、tag、priority／progress／dates、style | 無選取、單／多選、mixed values、derived progress、edge／overlay | Info／Notes／Styles／Map panels（完整 `zh-TW` 分頁與區段標籤）、edge／overlay inspector；E02、E08–E10 | 參考欄位分組／預設面板／唯讀條件未知；duration/resources 不能只憑 model 宣稱完整 UX | MindManager UNKNOWN；本專案 PARTIAL |
| Status／zoom area | 呈現狀態與操控視野 | zoom 滑桿、fit、reset、minimap、視圖切換、主題／選取計數 | 畫布focus、selection、dirty／save 狀態 | 28px 底部停駐 `<footer class="mm-statusbar">`（視圖切換、計數、Fit、`−`、20–300% 滑桿、`+`、縮放與縮覽圖選單，P3-B2）；E01、E03、E12 | 參考縮放錨點與步長細節待後續複測 | MindManager 部分截圖對照；本專案 IMPLEMENTED（P3-B2） |
| Navigation／alternative views | 在同一內容換角度工作 | collapse／expand、focus／drill、Outline、board、agenda、presentation、saved views | 有文件、所選分支、filter／view state | 既有 view commands、nav history、saved views、Agenda／Kanban；E10、E11 | 參考 view 集合／返回狀態未知；Gantt 尚未確認完整對等入口 | MindManager UNKNOWN；本專案 PARTIAL |
| Modal／dialog surfaces | 需要集中決策的多步操作 | New／template、settings、style/theme、import/export 選項、確認 | 權限、錯誤、取消、尚未提交輸入 | SettingsDialog、ThemeDesignerDialog、editor dialogs、輸出對話框；E01、E09、E12 | 預設值、Enter／Escape、取消後回焦、破壞性命令確認需參考 | MindManager UNKNOWN；本專案 BASELINE_EXISTS |

## 首輪觀測邊界

先只觀測 canvas 的「建立／編輯／提交／取消」與 selection／focus；需要哪個入口就記那個入口，不先量測所有 ribbon、panel 或 dialog。對一個可驗收差距，記下畫面位置與命令路徑即可，不做 pixel-perfect 複製。

每筆觀測應能回答：使用者在什麼狀態下看得到／用得到什麼命令？執行後內容、選取、focus 與 Undo 發生什麼變化？對照案例放入 [Behavior Protocol](../research/MINDMANAGER_BEHAVIOR_PROTOCOL.md) 的結構；本文件只連結已審核的去識別證據，不收私人截圖或原始檔。
