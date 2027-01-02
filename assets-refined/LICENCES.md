# 素材授權登記（Asset Licence Register）

> 規矩（`asset_production_3d` skill）：冇授權記錄嘅素材唔准入庫；唔肯定授權就唔好用，
> 唔好靠印象講授權——每批入庫前要開返來源授權頁／授權檔原文核實。
> 本登記覆蓋 `assets/objects/` 同 `assets/characters/` 全部檔案。
> 入庫日期：第一批 2026-12-27、第二批 2026-12-28。逐件嘅三角形／實測
> 尺寸／檔案大小／sha256 喺 `tools/intake-manifest.json`（Kenney 件）、
> `tools/selfbuilt-manifest.json`（第一批自製件）同
> `tools/batch2-manifest.json`（第二批自製件）。

## 來源一：Kenney — Furniture Kit（CC0）

- 來源頁：https://kenney.nl/assets/furniture-kit （頁面標明 "Free to use in personal,
  educational and commercial projects"，授權欄連結去 CC0）
- 授權：**CC0**（Creative Commons Zero）——套件 zip 內附 `License.txt` 原文：
  "you can use the assets in personal, educational and commercial projects";
  署名唔強制（"Credit (www.kenney.nl) would be nice but is not mandatory"）。
  授權全文：https://creativecommons.org/publicdomain/zero/1.0/
- 作者：Kenney（kenney.nl）。下載日期：2026-12-27（官方 download link 直出 zip）。
- 套件版本：Furniture Kit，2018-10-20 發佈，共 140 件；今批入 19 件（下表）。
- 我哋做過嘅改動（每件相同）：統一 ×2.0 縮放（套件內部單位約半米）、
  XZ 移去包圍盒中心、Y 貼地、多個子網格合併成單一網格（一件一個 draw call）、
  原始 PBR 基色烘焙入頂點色（套件冇貼圖，顏色無損）。
  CC0 容許改作同商用，冇署名義務；本登記仍列明出處以便追溯。

| assetId | 來源檔名 | 三角形 | 實測尺寸（米，寬×高×深） | 檔案 |
|---|---|---|---|---|
| sofa_1seat | loungeChair | 128 | 0.98×0.92×0.82 | 8.7 KB |
| sofa_2seat | loungeSofa | 128 | 1.96×0.92×0.82 | 8.7 KB |
| table_dining | tableCross | 178 | 1.70×0.70×0.90 | 7.3 KB |
| table_round | tableRound | 80 | 1.39×0.73×1.60（橢圓枱面） | 4.0 KB |
| desk | desk | 198 | 1.47×0.77×0.79 | 9.3 KB |
| chair_dining | chairCushion | 198 | 0.40×0.92×0.40 | 11.5 KB |
| bed_single | bedSingle | 214 | 1.14×0.75×2.25 | 15.5 KB |
| bed_double | bedDouble | 264 | 1.91×0.75×2.25 | 17.6 KB |
| bookshelf | bookcaseOpen | 320 | 0.80×1.76×0.50 | 11.0 KB |
| shelf | bookcaseOpenLow | 184 | 0.80×0.80×0.50 | 7.0 KB |
| fridge | kitchenFridge | 250 | 0.86×1.84×0.58 | 19.2 KB |
| plant | pottedPlant | 60 | 0.42×1.31×0.48 | 4.7 KB |
| lamp_floor | lampRoundFloor | 76 | 0.30×1.72×0.35 | 5.7 KB |
| bench | bench | 170 | 0.80×0.94×0.40 | 6.6 KB |
| rug | rugRectangle | 28 | 3.14×0.02×1.84 | 2.4 KB |
| book | books | 62 | 0.30×0.21×0.19 | 8.4 KB |
| laptop | laptop | 68 | 0.53×0.32×0.48 | 5.4 KB |
| cardboard_box | cardboardBoxClosed | 60 | 0.43×0.56×0.43 | 4.5 KB |
| trash_bin | trashcan | 68 | 0.42×0.86×0.47 | 5.4 KB |

## 來源二：自製（本專案自己砌，授權＝本專案所有）

生成工具：`tools/build_selfbuilt.py`（trimesh／pygltflib 程式化幾何，冇用任何外部素材）。
點解自製：對應目錄件喺 Kenney 套件入面冇（衣櫃、凳）、形狀唔合用（窗——套件
wallWindow 係成幅牆連窗；門——doorwayOpen 得框冇板）、或者減面會破壞
（辦公椅，見剔除記錄）。人物：套件冇人物，兩個基礎人物都係自製蒙皮模型
（17 條骨共用骨架，姿勢由 app 骨骼旋轉數據驅動，唔係動畫檔）。

| assetId | 內容 | 三角形 | 實測尺寸（米） | 檔案 |
|---|---|---|---|---|
| wardrobe | 衣櫃（雙門＋門柄＋頂線） | 140 | 1.26×2.02×0.68 | 4.0 KB |
| window | 窗（框＋十字＋半透明玻璃，原點喺中心） | 84 | 1.20×1.20×0.07 | 2.8 KB |
| stool | 圓凳（坐面 0.45 米高） | 232 | 0.38×0.45×0.37 | 5.7 KB |
| chair_office | 辦公椅（坐墊／椅背／扶手／中央柱／圓盤底） | 224 | 0.58×1.10×0.58 | 5.7 KB |
| door | 門（框＋門板＋凹板＋門柄） | 328 | 0.90×2.10×0.14 | 7.6 KB |
| adult_female | 成年女性基礎（1.65 米，長髮＋裙） | 244 | 高 1.65 | 15.5 KB |
| adult_male | 成年男性基礎（1.75 米） | 216 | 高 1.75 | 14.2 KB |

## 第二批（2026-12-28）：便利店包優先＋街道／道具／小朋友——全批自製

入庫日期：2026-12-28。逐件數字喺 `tools/batch2-manifest.json`，生成工具
`tools/build_batch2.py`（同第一批同一套 trimesh／pygltflib 程式化幾何，
冇用任何外部素材，授權＝本專案所有）。

點解全批自製（入庫前逐項評估過）：
- Kenney Furniture Kit（第一批已核實 CC0 嗰包）冇呢批任何一件嘅對應件——
  包入面未入庫嗰啲係廚房／浴室變體，唔喺目錄 44 件 enum 入面。
- Kenney Car Kit（CC0，kenney.nl/assets/car-kit，2026-12-28 查核）：車款
  實測 1,952–3,124 三角形，超 `car_simple` ≤1,500 上限，仲綁一張共用
  palette 貼圖（本庫出貨規格係頂點色、零貼圖）；減面有 chairDesk 塌壞
  先例，唔冒險——車同雪糕筒都自製（見剔除記錄）。
- 呢批全部係簡單幾何，自製風格同第一批自製件一致（平色盒／柱組裝、
  單一網格、頂點色、原點貼地置中）。

| assetId | 內容 | 三角形 | 實測尺寸（米，寬×高×深） | 檔案 |
|---|---|---|---|---|
| counter | 櫃檯（櫃身＋檯面＋三塊前板＋踢腳） | 72 | 1.90×1.05×0.68 | 2.5 KB |
| cash_register | 收銀機（錢箱＋機身＋鍵盤面＋顯示屏） | 72 | 0.39×0.37×0.36 | 2.5 KB |
| sign_blank | 空白招牌（框＋面版，見下面結構註） | 24 | 1.26×0.54×0.05 | 1.5 KB |
| partition | 玻璃間隔／店面玻璃（金屬框＋玻璃） | 72 | 1.50×2.20×0.08 | 2.5 KB |
| whiteboard | 白板（板面＋框＋腳架＋筆盤） | 60 | 1.24×1.27×0.09 | 2.3 KB |
| cabinet_file | 文件櫃（三格抽屜＋拉手） | 96 | 0.90×1.31×0.48 | 3.1 KB |
| street_lamp | 街燈（柱＋斜臂＋暖色燈頭） | 132 | 0.22×3.23×0.94 | 3.7 KB |
| bus_stop_sign | 巴士站牌（柱＋藍牌＋白帶） | 64 | 0.50×2.40×0.06 | 2.3 KB |
| road_sign | 路牌（柱＋灰牌＋紅頂帶） | 64 | 0.60×2.20×0.06 | 2.3 KB |
| traffic_cone | 雪糕筒（底板＋三級錐身＋白帶） | 196 | 0.30×0.51×0.30 | 5.0 KB |
| pillar | 柱（柱身＋頂底飾線） | 36 | 0.42×2.60×0.42 | 1.7 KB |
| bicycle | 單車（圓環轆＋管架車身，長向 Z） | 628 | 0.42×0.96×1.82 | 13.6 KB |
| car_simple | 簡單汽車（車身＋玻璃艙＋四輪＋燈） | 504 | 1.79×1.35×4.21 | 11.4 KB |
| phone | 電話（機身＋屏幕面；兼 hold_phone 道具） | 24 | 0.08×0.02×0.16 | 1.5 KB |
| cup | 外賣杯（杯身＋紙套＋咖啡面） | 160 | 0.08×0.10×0.08 | 4.2 KB |
| paper_bag | 紙袋（袋身＋摺口） | 24 | 0.24×0.35×0.15 | 1.5 KB |
| backpack | 背囊（主袋＋前袋＋孭帶） | 60 | 0.30×0.47×0.26 | 2.3 KB |
| ball | 波（紅白帶球；兼 hold_ball 道具） | 144 | 0.21×0.21×0.22 | 3.8 KB |
| umbrella | 遮（八角錐布面＋桿） | 80 | 0.90×0.27×0.90 | 2.6 KB |
| camera | 相機（機身＋鏡頭＋快門掣） | 164 | 0.15×0.13×0.11 | 4.3 KB |
| boy | 小男孩基礎（1.30 米，小朋友比例） | 216 | 高 1.30 | 14.1 KB |
| girl | 小女孩基礎（1.28 米，長後髮＋裙） | 244 | 高 1.28 | 15.5 KB |

招牌結構註（`sign_blank`）：守 1 draw call 規矩，框同面版係同一個網格；
面版頂點用標記色 RGB(245,245,238)（常數 `SIGN_PANEL_COLOR` 喺
`tools/build_batch2.py`，同 manifest 一齊記錄），同框身 RGB(70,74,80)
分得開——日後 app 要俾招牌貼字／改色，照人物哨兵色嗰套機制按色揀返
面版頂點就得，唔使改 GLB 結構。做到嘅程度：結構已預留（色分區），
貼字／改色功能本身未做（歸文字卡／增量功能）。

小朋友比例註（boy／girl）：唔係成年模型縮細——成年頭闊佔身高 ~10.9%，
等比縮細點縮都唔變；小朋友獨立按約 5.2 個頭高砌（頭闊佔身高實測
16.1%），骨架同成年共用同一套 17 骨名＋階層，姿勢數據直接套用。
驗證：`render-test-stage2-assets.mjs`（身高／頭闊佔比／17 骨逐項實測）。

需求對應註（Inori 便利店試用缺口）：「玻璃門」目錄冇獨立 assetId——
`partition` 玻璃間隔可做店面玻璃幕牆，配第一批 `door` 用；獨立玻璃門
要加 assetId＝schema 改版事項，唔喺素材批度做。「玻璃門飲品雪櫃」同
「連貨品層架」：`fridge`／`shelf` 第一批已入庫嘅係廚房雪櫃／矮書架，
唔係零售款——零售雪櫃／貨架要新 assetId，一樣係 schema v0.2 候選，
冇喺呢批偷換現有 id 嘅模型（會令已存場景變樣）。

## 剔除／冇入庫記錄（連原因）

| 來源件 | 處置 | 原因 |
|---|---|---|
| Kenney chairDesk（辦公椅） | 冇入庫，chair_office 改自製 | 原件 588 三角形，超小型家具 ≤400 上限；用 quadric decimation 減去 380 嗰陣體積唔見 46%、椅背同支架塌壞（QA 轉台圖驗過係爛嘅）——減面路線唔成立，自製代替 |
| Kenney doorwayOpen（門） | 冇入庫，door 改自製 | 嗰件得門框冇門板，擺位圖讀唔出係「門」；自製連板連柄 |
| Kenney wallWindow（窗） | 冇入庫，window 改自製 | 嗰件係成幅牆連窗框，唔係獨立可擺嘅窗；自製獨立窗 |
| Kenney 套件其餘 ~117 件 | 未入庫（唔係剔除） | 今批只入子集；之後按場景需要逐批入，入之前照本登記格式補記錄 |
| Kenney Car Kit 車款／雪糕筒（CC0） | 冇入庫，car_simple／traffic_cone 改自製（第二批） | 車款 1,952–3,124 三角形超 ≤1,500 上限＋綁共用 palette 貼圖（本庫零貼圖規格）；雪糕筒 172 三角形本身合規，但同包同規格一齊評估後，成批自製風格更一致、唔使為一件開貼圖入庫路線 |
| Quaternius 等其他 CC0 庫 | 未採用 | 今批 Kenney＋自製已補齊子集；其他庫留返之後擴充嗰陣再核實授權先用 |

## 精緻化批次（2026-12-31）：雙軌制——輕巧版保留＋精緻版自製重砌

阿大拍板畫質雙軌：現行成套保留做「輕巧版」，另砌「精緻版」。

- **輕巧版**：覆寫之前成套複製去 `assets-light/`（44 物件＋4 人物，
  連本登記副本），內容同覆寫前一字不變——入面 Kenney 件嘅 CC0
  出處照上文各表。逐件數字：`tools/manifest-light.json`
  （48 檔／7,338 三角形／330,332 bytes）。
- **精緻版**（放返 `assets/` 正式路徑）：14 件由
  `tools/build_refined.py` 自家程式化幾何重砌（授權＝本專案所有，
  冇用任何外部素材）：人物 4 個（adult_female／adult_male／boy／girl）
  ＋常用物件 10 件（sofa_1seat／sofa_2seat／chair_dining／chair_office／
  table_round／table_dining／desk／bed_single／bookshelf／lamp_floor）。
  其中 9 件物件原本係 Kenney 件——精緻版改自製，Kenney 原件只留喺
  輕巧版；chair_office 本來就係自製，今次再精緻化。
- 精緻版物件 GLB 首次帶真 NORMAL（舊出檔管線冇寫法線，app 一路用
  平面衍生著色頂住；橢球面碎兼偏暗——今批修正，盒用面法線、
  曲面用平滑法線）。人物本來就有法線，唔受影響。
- 逐件新舊對照（三角形／尺寸／bytes／sha）：`tools/manifest-refined.json`。
  精緻版全套 48 檔合計 17,130 三角形／664,068 bytes。
- app 點切換兩套（自動偵測 FPS／手動掣）係下一輪 app 工作，唔喺呢批。

## 備註

- 全部檔案都遠低過單件 GLB 0.5–1.5 MB 預算（精緻版最大 67.0 KB）；全部冇貼圖
  （頂點色），所以冇貼圖尺寸預算問題。
- 三角形全部喺 `asset_production_3d` 類別上限之內（逐件數字見上表／manifest）。
- 之後每入新素材：先核實授權原文 → 補本登記一行 → 先至入 `assets/`。
