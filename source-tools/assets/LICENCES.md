# 素材授權登記（Asset Licence Register）

> 規矩（`asset_production_3d` skill）：冇授權記錄嘅素材唔准入庫；唔肯定授權就唔好用，
> 唔好靠印象講授權——每批入庫前要開返來源授權頁／授權檔原文核實。
> 本登記覆蓋 `assets/objects/` 同 `assets/characters/` 全部檔案。
> 入庫日期：2026-12-27。逐件嘅三角形／實測尺寸／檔案大小／sha256 喺
> `tools/intake-manifest.json`（Kenney 件）同 `tools/selfbuilt-manifest.json`（自製件）。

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

## 剔除／冇入庫記錄（連原因）

| 來源件 | 處置 | 原因 |
|---|---|---|
| Kenney chairDesk（辦公椅） | 冇入庫，chair_office 改自製 | 原件 588 三角形，超小型家具 ≤400 上限；用 quadric decimation 減去 380 嗰陣體積唔見 46%、椅背同支架塌壞（QA 轉台圖驗過係爛嘅）——減面路線唔成立，自製代替 |
| Kenney doorwayOpen（門） | 冇入庫，door 改自製 | 嗰件得門框冇門板，擺位圖讀唔出係「門」；自製連板連柄 |
| Kenney wallWindow（窗） | 冇入庫，window 改自製 | 嗰件係成幅牆連窗框，唔係獨立可擺嘅窗；自製獨立窗 |
| Kenney 套件其餘 ~117 件 | 未入庫（唔係剔除） | 今批只入子集；之後按場景需要逐批入，入之前照本登記格式補記錄 |
| Quaternius 等其他 CC0 庫 | 未採用 | 今批 Kenney＋自製已補齊子集；其他庫留返之後擴充嗰陣再核實授權先用 |

## 備註

- 全部檔案都遠低過單件 GLB 0.5–1.5 MB 預算（最大 19.2 KB）；全部冇貼圖
  （頂點色），所以冇貼圖尺寸預算問題。
- 三角形全部喺 `asset_production_3d` 類別上限之內（逐件數字見上表／manifest）。
- 之後每入新素材：先核實授權原文 → 補本登記一行 → 先至入 `assets/`。
