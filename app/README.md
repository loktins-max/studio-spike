# 攝影棚編輯器（app/）— 階段 1 起步骨架

階段 1「場景編輯器核心」嘅正式 app，以階段 0 spike 已驗證嘅
載入／渲染／鏡頭代碼為底，分層結構。**目前做到**：載入場景出畫面、
自由視角、切場景攝影機（畫幅／安全框／格線）、驗證匯入場景 JSON、
診斷包（診斷層＋一鍵報告＋版本標記），同埋**編輯操作本體**：
點按揀選（光環＋亮邊＋名牌）、拖移（地面平面、跟 schema 座標寫入）、
旋轉滑桿、刪除、由 44 件目錄加入物件、物件清單面板（同 3D 雙向
同步）、undo/redo、IndexedDB 自動儲存（重開自動還原；另有
「回到示範場景」重置，經 undo 通路可復原），同**編輯器收尾細節**：
複製物件（偏移 0.3 米、id 唯一、自動揀中）、縮放滑桿（0.5–2.0，
只對物件）、鎖定／隱藏開關（schema 本身有 locked／hidden 欄；
隱藏咗 3D 唔出但清單見到兼標明，揀選保留先撳得返顯示），同
**第一批真素材入庫**（2026-12-27 第五塊）：24 件物件＋2 個人物有
真 GLB（Kenney CC0 19 件＋自製 7 件，授權登記喺 `../assets/LICENCES.md`），
場景砌圖行「範本＋clone」載入（幾何／材質共用、逐件 1 個 draw call），
人物係蒙皮模型（17 條骨），外觀按 appearance 換色、姿勢用骨骼旋轉
數據套用（10 個預設，近似位有記低）；未入庫嘅 20 件物件同 6 個
人物基底繼續用佔位幾何。幼身物件加咗隱形點選代理盒，揀選行
「真幾何優先、代理兜底」兩段制。

**階段 2 第一塊（v0.5.0-stage2）**：鏡頭靜圖輸出＋全螢幕預覽
（新檔 `js/output-layer.js`）。出圖三種——乾淨圖（跟鏡頭畫幅、
橫幅 1600／直幅 1280 闊、冇 UI／安全框／編輯標示）、通訊圖（同
角度燒入安全框／三分格＋底部標籤條：場景名＋鏡頭名＋畫幅＋焦距）、
總覽圖（全部鏡頭縮圖排一張、連鏡頭名標籤）。方法係離屏 render
target 按目標像素渲染＋讀像素加工（唔郁畫面 canvas、尺寸唔受
DPR 影響；Three 對 render target 唔做 sRGB 轉換，輸出層用 LUT
補返）。派送跟診斷報告嗰套：下載＋預覽框顯示成品（iOS 長撳存圖）。
全螢幕預覽：撳掣收起成個編輯 UI，淨睇揀咗嗰部鏡頭嘅即時畫面，
撳任意位／Esc 退出，視角同揀選原樣還原。出圖同預覽都唔改資料、
唔入 undo、唔觸發自動儲存。

**階段 2 第二塊（v0.6.0-stage2）**：場景庫＋版本紀錄＋匯出 JSON
（新檔 `js/scene-library.js`＋`js/library-panel.js`）。場景庫：多個
命名場景存 IndexedDB（同自動儲存同一個庫、另一套 key）——清單連
最後修改時間、最近使用排序；開啟／新增／複製／改名／刪除齊全，
切換場景之前會先落實目前場景（寫唔入就取消切換，唔好唔見嘢）；
刪除係軟刪除，入「最近刪除」還原得返，徹底刪除要再撳一次先真刪；
刪目前場景會先自動切去另一個先刪。版本紀錄：每個場景可手動
「存一個版本」（連自填標籤），回復版本之前會自動存返目前狀態做
一個版本，回復本身亦經編輯通路入 undo——兩重保障，唔會回復到
冇咗現行狀態。匯出 JSON：目前場景一撳下載（schema v0.1 真源格式）
＋全文框後備（iOS 下載唔可靠嗰陣全選複製）；匯入行返既有嗰條
驗證先套用嘅路。儲存失敗退路：IndexedDB 寫唔入嗰陣（自動儲存
失敗／場景庫初始化失敗），控制列上面出紅色警告條連「匯出 JSON」
掣，俾用家即刻保住手頭場景，唔好靜靜唔見咗。

**階段 2 第三塊（v0.7.0-stage2）**：人物姿勢 UI。「加入人物」面板
揀基底即加人入場（8 個基底；成年男／女有真模型，其餘暫時佔位，
面板有誠實註腳，真模型喺素材批次補）——加入／複製／刪除同物件
嗰套共用編輯通路（忠實複製連姿勢／supportId／外觀，偏移 0.3 米）。
揀中人物嗰陣工具列出姿勢掣組：一撳套用現有 10 個姿勢（骨骼旋轉
數據；坐姿行返既有 supportId 座高邏輯，冇 supportId 用預設坐面
高度 0.45 米）；仲有身高滑桿（0.9–1.1 倍微調）——行 schema v0.1
本身有嘅人物 `heightScale` 欄，**冇改 schema**；郁嗰陣齋預覽
（editor.heightScaleLive），鬆手先寫入，undo/redo 照跟。小朋友
真模型同手持道具（電話／書／波）當時係素材缺口，留素材批次——
素材第二批（2026-12-28）已補：小男孩／小女孩獨立比例真模型＋
手持道具上骨，面板註腳已同步更新（2026-12-29 查證阿瑤回報時發現
註腳未跟上，一併修正）。人物每加一個 +1 draw call：示範場景去到 4 個人物嗰陣 27，
超預算 2，HUD 會出警告（同壓力場景嗰筆一樣照實記低）。

編輯只喺自由視角生效（鏡頭視角唔改物件，跟 UX 模式紀律）；
拖物件嗰陣 orbit 會停（落點認領分工，見 editor-layer 註解）。

## 開法

要用 http server 開（fetch 場景／schema，file:// 會俾瀏覽器擋）：

```
cd ~/workspace/goals/luis/studio-app
python3 -m http.server 8000
```

再開 http://localhost:8000/app/

## 結構（三層＋共用）

| 檔案 | 職責 |
|---|---|
| `index.html` | 頁面骨架：stage、HUD、版本標記、揀中名牌／工具列、清單／加入面板、錯誤／context 提示、診斷報告框、底部控制列 |
| `css/app.css` | 樣式（沿用 spike 視覺語言：實色面板、底部大掣） |
| `js/version.js` | 版本資料唯一出處：版號＋日期；版本標記同診斷報告都讀呢度，升版只改呢版 |
| `js/diagnostics.js` | 診斷層：全域錯誤捕捉、開機里程碑、看門狗、紅色橫額、一鍵診斷報告（完整／後備）；用獨立 script tag 排喺 main.js 之前載入，主模組死咗都起到 |
| `js/main.js` | 入口：各層接線、視角掣、版面、匯入、開機流程、診斷報告 provider、**編輯唯一通路**（clone→改→驗證套用→記 undo→自動儲存） |
| `js/render-layer.js` | 渲染層：WebGL 探測＋renderer、燈光底盤、按需渲染迴圈、context 丟失／恢復、效能讀數；效能預算常數喺呢度 |
| `js/camera-layer.js` | 鏡頭層：自由視角 orbit、場景攝影機（焦距／畫幅）、layout、安全框／格線、拖／捏合／滾輪；pointerdown 會先問編輯層認領（claimPointer），捏合開始會通知取消拖移 |
| `js/scene-service.js` | 場景服務：載入示範場景、匯入文字 → 解析＋schema 驗證 → 預載 GLB 範本 → 原子套用；公開 validateData／applyData／rebuild；舊場景 dispose |
| `js/scene-builder.js` | 場景砌圖：JSON → Three 物件樹（物件／人物／攝影機標記／環境）；真 GLB 行範本快取＋clone（共用資源 dispose 嗰陣跳過），未入庫素材跌返佔位；幼身物件附隱形點選代理；同 disposeSceneGraph。v0.9.0 起鏡頭標記（機身＋錐）合併做一個網格＋共用材質，每部機恰好 1 draw call |
| `js/character-rig.js` | 人物骨骼：外觀換色（哨兵色 → appearance 五部位）＋10 個姿勢預設（骨骼旋轉數據）＋POSE_IDS／POSE_LABEL 匯出俾工具列姿勢掣組用；骨名要剝走「.」先比對（GLTFLoader 會剝） |
| `js/editor-layer.js` | 編輯層：raycast 揀選（真幾何優先、點選代理兜底；光環＋名牌，共用材質唔改亮邊）、地面平面拖移、旋轉／縮放／人物身高即時預覽、輕點空地取消、捏合取消拖移；齋郁節點，唔掂資料真源；另有 hide/showSelectionVisuals 一對俾輸出層出圖／預覽嗰陣收起同還原揀選標示。v0.9.0 起兼管鏡頭標記揀選／拖移（同實體互斥；拖移平面跟鏡頭自己高度、範圍 ±5.5 米俾「街外望入」；高度唔喺拖移度改，係鏡頭面板滑桿嘅事） |
| `js/output-layer.js` | 輸出層：鏡頭靜圖輸出（乾淨圖／通訊圖／總覽圖——離屏 render target 擷取＋sRGB LUT＋2D 合成）＋全螢幕預覽（收起編輯 UI 淨睇鏡頭即時畫面）；只讀現況，唔改資料；掣自己接線（跟診斷層嗰套） |
| `js/edit-panel.js` | 編輯面板：揀中工具列（名＋旋轉滑桿；物件出縮放滑桿、人物出身高滑桿＋姿勢掣組；複製／鎖定／隱藏／刪除兩邊共用）、物件清單、加入物件面板（44 件目錄）、加入人物面板（8 基底）、復原／重做掣、儲存狀態字；齋 DOM，改動經 callbacks 出去 |
| `js/camera-panel.js` | 鏡頭面板（v0.9.0）：鏡頭工具列（改名／高度滑桿／位置 X・Z 數字／焦距滑桿＋快掣／畫幅掣／複製／刪除）＋控制列「加入鏡頭」掣；齋 DOM，改動經 callbacks 出去行主程式唯一通路。畫幅只出 schema 合法嗰三個（16:9／9:16／1:1）——4:3 要等 schema v0.2 |
| `js/scene-library.js` | 場景庫服務：多場景索引／快照／版本紀錄（經 storage 通用 KV 存 IndexedDB）；落實目前場景、開啟／新增／複製／改名、軟刪除／還原／徹底刪除、存／回復／刪版本；寫入失敗帶真錯誤回傳，唔扮存好 |
| `js/library-panel.js` | 場景庫面板：場景清單（名＋修改時間、目前嗰個標明）、開啟／新增／複製／改名（行內輸入）／刪除、版本紀錄（標籤輸入＋存版本、回復、刪除）、最近刪除（還原／徹底刪除）、匯出 JSON 掣；齋 DOM，改動經 callbacks 出去 |
| `js/history.js` | 撤銷／重做：成份場景快照棧（上限 50），移／轉／刪／加／重置共用同一條路 |
| `js/storage.js` | 本地儲存：IndexedDB 存目前場景一份（自動儲存／開機還原）＋通用 KV 入口（getValue／putValue／removeValue）俾場景庫用；失敗回傳真錯誤（DOMException 名＋訊息）唔吞 |
| `js/asset-catalog.js` | 素材目錄：尺寸（有 GLB 嗰啲係實測值）、基底身高、顏色名、顯示名、GLB 對應表（OBJECT_GLB／CHARACTER_GLB）、CHARACTER_BASES 基底清單（俾加入人物面板用） |
| `../shared/scene-validator.js` | 共用驗證器（spike 同 app 共用）：schema v0.1 子集驗證，錯誤訊息人類睇得明 |
| `vendor/three.module.js` | Three.js r160 本地副本（同 spike 嗰份逐 byte 相同；唔靠 CDN、版本釘死） |
| `vendor/GLTFLoader.js`＋`vendor/utils/BufferGeometryUtils.js` | Three.js r160 官方 GLB 載入器（本地副本，載真素材用） |
| `vendor/SkeletonUtils.js` | Three.js r160 官方骨骼 clone 工具（人物範本複製要用，普通 clone 唔識綁骨） |
| `../assets/` | 真素材本體：`objects/` 24 件＋`characters/` 2 件 GLB，連 `LICENCES.md` 授權登記（冇登記唔准入庫） |
| `../tools/` | 素材入庫工具：`intake_kenney.py`（Kenney 件正規化入庫）、`build_selfbuilt.py`（自製件生成）、兩份 manifest（逐件三角形／尺寸／sha256） |
| `../qa/` | 素材 QA 頁：`assets-lineup.html`（陣容總覽）、`turntable.html`（逐件轉台，驗面向／比例／蒙皮） |

場景真源仍然係 `../schema/` 嗰份 JSON schema v0.1 ＋ example scene：
app 執行時直接 fetch 嗰兩份，冇複製多份喺 app 入面（真源得一份）。

## 規矩（寫 code 嗰陣要跟）

- **code 要整理好、人类睇得明**（阿大 2026-12-27 定）：結構清楚、
  命名有意思、唔明顯嘅意圖寫註解；呢套 code Ryo 嗰邊會睇、會維護。
- 效能預算：draw calls ≤25、三角形 ≤25,000、pixelRatio 上限 2、
  按需渲染；加新嘢嗰陣留意合併幾何／共用材質，唔好嘥 draw calls
  （Inori 階段 0 評估：簡單場景已用 22/25）。
- 場景 JSON 套用之前一定要過驗證（scene-service 已做），唔合格成份
  擋住，唔套半截；換場景一定要 dispose 舊嗰組（scene-builder 已做）。
- 版本號只准喺 `js/version.js` 改；診斷層唔准掂 renderer、唔准加
  draw calls 或者常駐迴圈（佢係出事嗰陣出聲用，唔係功能層）。
