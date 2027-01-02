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

## 《午夜電車》Shot 2 缺位道具批次（2027-01-01）：老人入庫＋兩件道具（同日已入庫）

阿大拍板「先加齊道具先開 Shot 2，唔准用替代品頂」。生成器
`tools/build_shot2_props.py`（自家程式化幾何，冇用任何外部素材，
授權＝本專案所有），逐件數字／sha256／幾何雜湊喺
`tools/shot2-props-manifest.json`（三數驗真 6／6／6）。

**即刻入庫（用既有目錄 ID，唔使新 ID）：**

| assetId | 內容 | 三角形 | 實測尺寸（米） | 檔案 |
|---|---|---|---|---|
| elderly_male（高質，assets/characters/） | 老人基底真模型：窄膊／幼肢／肚腩／骨位砌入輕微寒背／灰白髮（固定非哨兵色，appearance 髮色覆寫唔到，取捨見生成器檔頭）／白眉；17 骨共用骨架、現有姿勢全套得返 | 7,772 | 高 1.6800（＝目錄定義值逐位一致） | 298.0 KB |
| elderly_male（輕巧，assets-light/characters/） | 同上，盒砌輕巧版 | 240 | 高 1.6795 | 15.6 KB |

**待入庫（要新 assetId，等 schema v0.2 一次升版批次登記——本批
唔自己升版；檔案先存待入庫區，唔喺 assets/ 正式路徑）：**

| 候選 assetId | 內容 | 三角形 | 實測尺寸（米） | 待入庫檔案 |
|---|---|---|---|---|
| newspaper（高質） | 展開大報雙版（0.76 闊紙面、中摺 V 形開 10°）：紙白底＋頭條／文字欄／相片格頂點色版面、零貼圖、真法線 | 192 | 0.749×0.540×0.070（包圍盒；紙面展開闊 0.76） | assets-pending/objects/newspaper.glb（8.3 KB） |
| newspaper（輕巧） | 同上，簡化版面浮貼件 | 168 | 0.749×0.540×0.070 | assets-pending-light/objects/newspaper.glb（4.7 KB） |
| handrail_slim（高質） | 車廂扶手直柱：不銹鋼管 Ø35mm×高 2.10m＋地盤 Ø100mm＋頂帽＋中段箍環（現有 pillar Ø0.42m 係建築柱，唔合用） | 304 | 0.100×2.100×0.100 | assets-pending/objects/handrail_slim.glb（10.9 KB） |
| handrail_slim（輕巧） | 同上 | 224 | 0.100×2.100×0.099 | assets-pending-light/objects/handrail_slim.glb（5.5 KB） |

命名註：扶手柱候選 ID 跟返 v0.2 批次協調名 `handrail_slim`
（唔係最初草名 grab_pole），報紙 `newspaper` 兩邊一致；
v0.2 落地嗰陣將四個待入庫檔搬入 assets/／assets-light/ 對應
路徑、喺 asset-catalog 補登記即成，唔使重砌。

**入庫完成（2027-01-01，v0.2 使能輪收尾）：** 四個檔已經搬入
`assets/objects/`＋`assets-light/objects/` 正式路徑（pending
嗰邊已移走）；asset-catalog 三處補齊（ASSET_SIZE 換實測值：
newspaper w0.749／h0.540／d0.070、handrail_slim w0.100／
h2.100／d0.100；OBJECT_GLB 加兩條；ASSET_LABEL 本輪早段已
加）。入庫嗰陣再實測一次包圍盒，同上表數字逐位一致；兩件
都係單 primitive（1 draw call）＋vertex color，高質版有真
法線、輕巧版冇（跟輕巧套既有造法）。授權不變：自家程式化
幾何，本專案所有。

**耳機（2027-01-01，v0.2 使能輪）：** 唔係 GLB 檔案——係
`app/js/headphones.js` 嘅程序幾何（圓柱耳罩＋紅蓋碟＋軟墊
圈＋橢圓頭帶，合併成單一 mesh、vertex color），掛喺人物頭
骨。自家代碼生成，冇外部素材，授權＝本專案所有。

## 街景素材批次（2027-01-01，《午夜電車》內部街景；入庫完成）

來源：全部自己用程式砌（`tools/build_street_assets.py`，逐件
尺寸依據＋設計註喺檔頭），唔係下載素材，冇第三方授權成分。
逐件數字（三數驗真 10／10／10）喺
`tools/street-assets-manifest.json`。

**入庫完成（2027-01-01 整合輪）：10 件已搬入 `assets/objects/`**
（搬檔後 sha256 同 manifest 逐件核對一致）；目錄登記齊——
`ASSET_SIZE` 換實測包圍盒（tram_body 另登記 seat 下層 1.17／
seatUpper 上層 2.93）、`OBJECT_GLB` 加 10 件、`ASSET_LABEL`
一早齊。**輕巧版未起**：`assets-light/` 冇呢 10 件檔，唔好
當有——app 缺檔嗰陣行 scene-builder 既有佔位幾何兜底。
待入庫區 `assets-pending/objects/` 原檔保留作對照。

| assetId | 內容 | 三角形 | 實測尺寸（米） | 入庫檔案 |
|---|---|---|---|---|
| tram_body | 雙層電車車身：真車比例（車體 9.7×2.4×4.4m 級）、通用簡潔、冇標誌冇廣告；真窗洞／真門洞、車廂地板／座位／樓梯／扶手柱、轉向架 | 1,936 | 9.813×4.390×2.456（包圍盒連保險槓／電弓等附件） | assets/objects/tram_body.glb（250.6 KB） |
| tram_door | 車門（方案 A）：原點＝鉸邊下角，rotationY 轉開即開門；兩門鉸都喺門洞前緣（前 x=3.02／後 x=−3.94） | 112 | 0.928×1.580×0.053 | assets/objects/tram_door.glb（15.5 KB） |
| facade_tonglau_a | 唐樓門面 A（騎樓型）：成排 6 間合併一件；地舖玻璃＋招牌帶＋3 層窗格＋露台 | 3,492 | 18.360×13.580×1.615 | assets/objects/facade_tonglau_a.glb（451.2 KB） |
| facade_tonglau_b | 唐樓門面 B（平面型）：成排 5 間合併一件；鐵閘／地舖＋突出招牌箱＋直立空白招牌＋3 層密窗 | 3,780 | 18.300×13.950×0.850 | assets/objects/facade_tonglau_b.glb（488.3 KB） |
| track | 路軌段 12m：雙軌（軌距 1067mm＝真港島電車軌距）＋枕木＋基座板，併接延長 | 228 | 12.000×0.148×3.000 | assets/objects/track.glb（30.4 KB） |
| overhead_wire | 架空電線段 12m：接觸線（高 5.80m，座標自帶高度、擺位 y=0）＋懸索＋吊線，細管唔係線段 | 224 | 12.001×0.645×0.028（幾何包圍盒） | assets/objects/overhead_wire.glb（29.9 KB） |
| tram_stop_sign | 電車站牌：柱＋紅圈＋空白圓牌，總高 2.61m | 696 | 0.580×2.610×0.280 | assets/objects/tram_stop_sign.glb（90.8 KB） |
| neon_frame | 霓虹燈框：粉紅外框＋暖白內框頂點色扮發光（唔開真光源）＋空白面板＋撐臂 | 316 | 2.456×0.858×0.638 | assets/objects/neon_frame.glb（41.8 KB） |
| pavement | 行人路段 12m：路緣石（向 +Z）＋盲人引導徑＋渠蓋 | 444 | 12.000×0.158×2.600 | assets/objects/pavement.glb（58.3 KB） |
| road | 路面段 12m：瀝青面＋兩邊白線；唔畫中線（畀路軌壓住） | 72 | 12.000×0.058×7.000 | assets/objects/road.glb（10.3 KB） |

法線註：本批用逐面法線（flat shading）出檔——實測證明
trimesh 盒得 8 個焊接頂點，`build_refined.export_object` 寫入
嘅角位平均法線會令大平面（門面牆身）出圖斜角一半暗一半光；
本批生成器內有 `export_object_flat` 專用出檔，唔改共用出檔器
（現行主套點處理另行報告）。檔案因此較大（逐三角湯），仍喺
單件預算內。

## 來源三：MakeHuman／MPFB（2027-01-01 試版評估，未入庫）

本節係 MPFB 路線試版嘅授權登記——試版 GLB 只放喺
`tools/mpfb-trial/` 做評估，**未入 `assets/`**；日後邊條路線邊件
素材真入庫，嗰陣再喺呢度逐件補行。

- **工具（唔隨 app 發佈，純建置用）**：
  - Blender 4.2.23 LTS（官方鏡像 mirrors.dotsrc.org，GPL）——
    裝喺 `~/workspace/tools/blender-4.2.23-linux-x64/`。
  - MPFB 擴充 2.0.19（MakeHuman Community；插件本體 **GPLv3**，
    官方 extensions.blender.org／官方檔案伺服器
    files.makehumancommunity.org/plugins/mpfb2-latest.zip，
    45,009,750 B）——裝喺 Blender user_default extension repo。
    插件係 GPL 只影響插件本體；官方 LICENSE.md（mpfb2 repo）明言
    MPFB 嘅 assets 已 CC0 釋出、output（匯出檔）唔含 program
    logic、官方對 output 唔主張任何權利。
- **核心素材（CC0）**：MakeHuman 系統素材包
  `makehuman_system_assets_cc0.zip`（280,737,770 B，
  files.makehumancommunity.org/asset_packs/makehuman_system_assets/，
  2027-01-01 下載）——成包 **CC0**（包名同包內 .mhmat 標示一致；
  例：toon01.mhmat 原文寫明 "explicitly released as CC0"）。
  內含 skins／eyes／eyebrows／eyelashes／hair／clothes／teeth／
  tongue／proxymeshes。本輪試版用咗：young_asian_female 皮膚、
  eyes/high-poly、eyebrow001、hair/long01、
  clothes/female_casualsuit01（留意：嗰件衫身有 MakeHuman 標誌
  印刷，正式入庫前要換衫或者遮咗佢）。
- **第三方素材包（未下載）**：AssetPacks 頁其他作者嘅包授權逐包
  唔同（CC0／CC-BY 混雜，例如 bodyparts06 係 CC-BY）——本輪
  一包都冇下載；日後用任何一包，逐包開原文核實、先登記、先入庫，
  唔好當成 CC0 一概而論。
- MPFB 基礎網格同內置 targets 屬核心素材（CC0）；試版人物
  （macro 參數＋上述 CC0 素材生成）嘅 output 按官方講法無權利主張。

### 路線 C 鑄造入庫（2027-01-01，阿大拍板行 C）

阿大 2027-01-01 16:41 拍板行路線 C（離線鑄造）後，首件鑄造
成品入庫，位置同現行四套（高質／面紋／精緻／輕巧）分開，
唔覆寫任何一套：

- **成品**：`assets-cast/characters/adult_female.glb`
  （4,994,568 B；30,976 三角；2 primitives；逐件數字＋sha256
  見 `tools/manifest-cast.json`）。
- **鑄模來源（全部 CC0，同試版同一批）**：MPFB 2.0.19 生成
  young_asian_female（macro：gender 0.0／age 0.52／asian 1.0）
  ＋系統素材包 CC0 件：young_asian_female 皮膚、eyes/high-poly、
  eyebrow001、hair/long01、clothes/female_casualsuit01。
  生成器：`tools/mpfb_cast_source.py`；打包器：
  `tools/build_cast.py`。
- **鑄造點樣改咗啲素材（照直記）**：幾何轉去我哋 17 骨＋平滑
  權重轉移；手臂由 A-pose 轉返垂手；皮膚紋理裁入自製 2048²
  圖集（面島做比率烘焙，等 app 膚色覆寫行得返）；眼球角膜層
  （透明件）剔除 980 面；衫褲改行我哋哨兵色（純色，**冇**
  MakeHuman 標誌）；鞋冇入（官方 shoes01–06 實測會踩扁個身，
  見 NOTES）。
- **授權結論不變**：用嘅全部係 CC0 核心素材＋官方對 output
  唔主張權利；MPFB 插件（GPLv3）只係建置工具、唔隨成品發佈。
  第三方素材包仍然一包未用。

### 鑄造完成輪（2027-01-01 晚，阿大判試版收＋補鞋／駝背）

成套五基底鑄造完成，全部入 `assets-cast/characters/`，逐件
數字＋sha256 見 `tools/manifest-cast.json`：

- **新增四基底**（鑄模來源全部 CC0，同試版同一批系統素材包）：
  - `adult_male.glb`：young_asian_male 皮膚、eyes/high-poly、
    eyebrow001、hair/short01、clothes/male_casualsuit01。
  - `boy.glb`：young_asian_male 皮膚、eyes/high-poly、
    eyebrow001、hair/short02、clothes/male_casualsuit02。
  - `girl.glb`：young_asian_female 皮膚、eyes/high-poly、
    eyebrow001、hair/bob01、clothes/female_casualsuit02。
  - `elderly_male.glb`：old_asian_male 皮膚、eyes/high-poly、
    eyebrow001、hair/short03、clothes/male_casualsuit03；
    髮色改固定灰白（非哨兵色，同自製老人底座同一取捨）、
    眉紋理向灰混合 55%；駝背喺骨架／姿勢層加（位移場烘焙
    入 bind pose，參數源自我哋自製老人底座嘅骨位差）。
  - `adult_female.glb` 同步以完成輪管線重鑄（加鞋）。
- **自製鞋（授權：我哋自製，唔係 MPFB 素材）**：MPFB 官方鞋
  （mhclo）會踩扁個身（根因見 NOTES），冇用。鞋由打包器
  `tools/build_cast.py` 喺我哋格式內生成：逐截面支撐函數
  鞋楦（腳本地坐標 30 站，凸包等距外擴＋覆蓋保證）起鞋面、
  逐站左右伸展起扁盒鞋底，鞋哨兵色（可 appearance 改色）。
  幾何係量度自 CC0 基礎網格嘅衍生 output（官方對 output
  唔主張權利）；鞋形構造本身係我哋嘅生成器邏輯。
- 五件成品同試版一樣：角膜層剔除 980 面／件、衫褲行哨兵色
  （冇 MakeHuman 標誌）、17 骨平滑權重轉移。

## 備註

- 全部檔案都遠低過單件 GLB 0.5–1.5 MB 預算（精緻版最大 67.0 KB）；全部冇貼圖
  （頂點色），所以冇貼圖尺寸預算問題。
- 三角形全部喺 `asset_production_3d` 類別上限之內（逐件數字見上表／manifest）。
- 之後每入新素材：先核實授權原文 → 補本登記一行 → 先至入 `assets/`。
