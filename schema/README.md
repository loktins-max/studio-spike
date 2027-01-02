# 場景 JSON Schema — 設計說明（現行 v0.2）

檔案：

- `scene-schema-v0.2.json` — JSON Schema（draft 2020-12），場景資料嘅格式合約（現行）
- `scene-schema-v0.1.json` — 上一版合約（保留作對照；app 已改用 v0.2 驗證，v0.1 場景靠 v0.2 嘅相容窗照常通過）
- `example-scene.json` — 示範場景（客飯廳子集），已通過驗證（見最底）

場景 JSON 係成個 app 嘅**真源**（研究報告第 2／4 節定落）：編輯器、本機儲存（IndexedDB）、JSON 匯出入、AI prompt 橋樑全部用同一份格式；GLB 只係幾何交換格式，唔係真源。

## 座標同單位（定死，唔再改）

跟 `command-syntax-v1.md` 嘅定義，喺度落實成數值規格：

| 項目 | 定義 |
|---|---|
| 單位 | 米（m）；成人約 1.7 米、門約 2.1 米做比例參考 |
| 座標 | `x` 左右（+x 向右）、`y` 高度（地面 y=0）、`z` 前後（+z 向預設鏡頭方向） |
| 方位角 `rotationY` | 度；**0 = 面向 +Z**；90 = 面向 −X；180 = 面向 −Z；270 = 面向 +X——即由上望落**順時針**增加（語法文件要求開發時定死並寫入 README，就係呢行） |
| 面向向量 | `(−sin θ, 0, cos θ)` |
| Three.js 轉換 | `object.rotation.y = −θ × π/180`（Three.js 本身係右手則反方向，所以要加負號；spike 已跟呢條式實作） |
| 焦距 | mm（`focalLengthMm`），常用 24／35／50／85 |
| 縮放 | 統一倍數 `scale`（1 = 原大），v0.1 唔做逐軸縮放 |

## 欄位點嚟：同三份草案嘅對應

| Schema 部分 | 來源草案 | 對應內容 |
|---|---|---|
| 頂層 `template`（6 個） | MVP 草案「場景 6 個」 | 客飯廳、睡房、咖啡店／小店、辦公室／工作室、街道、空白攝影棚；香港特色場景唔入 enum（遲啲素材包先加） |
| `objects[].assetId`（v0.1 44 個 → v0.2 63 個） | MVP 草案「物件 44 件」＋v0.2 增補 | 家具 12＋店舖辦公 8＋街景 8＋小道具 10＋建築組件 6；編號用英文蛇形（`sofa_2seat` 格式跟 AI README 範本嘅目錄格式範例）。v0.2 新增 19 件見最底變更記錄 |
| `characters[].base`（8 個） | MVP 草案「人物 8 個基底」 | 小朋友基底（boy／girl）頭身比例同成人分開，唔係成人縮細 |
| `characters[].pose`（12 個） | 語法 v1 人物指令 | 企／行／坐／指住／拎電話／拎書／拎波／抱袋／回頭／蹲低／坐住睇報紙／坐住瞓低挨頭 |
| `appearance` | 語法 v1「外觀」指令 | 膚色 5 種用 `tone_1`–`tone_5` id；髮型 6 種；其餘顏色用色名或 `#RRGGBB`（`colorValue`）；校服只限小朋友基底（schema 層面只記錄，基底限制由 app 邏輯把關） |
| `cameras[]` | MVP 草案攝影機節＋語法 v1 鏡頭指令 | 位置（y=高度）、targetId／targetPoint／direction 三種對準方式、預設 5 種（全景／中景／近景／過肩／俯視）、角度 3 種、焦距、畫幅 3 種、安全框、格線；每部機即一個鏡頭書籤 |
| `card`（人物／物件／場景三款） | MVP 草案文字卡＋語法 v1 文字卡指令 | 人物卡：名／動作／情緒／對白／備註；物件卡同場景卡：名／說明／備註。對白屬私隱開關範圍 |
| `environment` | 語法 v1 環境指令 | 時間（日／黃昏／夜）×天氣（晴／陰／雨／霧）×燈光（明亮／柔和／昏暗） |
| `style` | MVP 草案三風格 | `realistic` 寫實／`clean` 乾淨／`chibi` Q版；風格係表現層 preset（研究報告第 3 節），切換唔郁座標，所以只係一個欄位加 `styleOverrides` 預留 |
| `anchors[]` | 語法 v1「場景錨點」 | 模板提供錨點，寫入場景實例方便指令／AI 用相對位置引用 |
| `locked`（場景級＋物件／人物級） | MVP 草案＋AI README 範本 | 鎖定對象唔俾指令同 AI 覆寫 |
| `supportId` | 語法 v1 範例 D 註腳 | 「喺枱上面」嘅支撐面參照。措辭 v0.2 修正（Stage 0 review should-fix #4）：人物側已經唔係「只記錄」——pose=sit 嗰陣 app 按支撐物目錄 `seat` 值計坐面高度（第一步實作，只計坐高，水平對位靠場景資料）；物件側仍然只記錄、唔計疊放高度。兩邊語義喺 schema 描述入面分開寫明 |
| `labelText` | 語法 v1「文字」指令 | 招牌／路牌／書封／白板文字，預設空白避商標 |
| `syntaxVersion` + `catalogVersion` | AI README 範本「版本同步規則」 | README、語法、素材目錄、scene.json 四者版本要一致；app 產生 prompt 包時自動寫入 |

## 設計決定（同點解）

1. **id 用英文蛇形、顯示名分開**：`assetId`／`base`／`pose` 等列舉值用英文 id（AI 同程式都穩陣），中文名只放 `name`／顯示層。素材目錄升級嗰陣 id 唔改名，只加新值。
2. **assetId 用 enum 寫死 44 件**：v0.1 階段「只可以用目錄入面嘅素材」係 AI 橋樑嘅安全底線（防 AI 發明素材），enum 令驗證器即刻捉到。代價：加素材要升 schema 版本——呢個係刻意嘅，同 `catalogVersion` 機制一齊用。
3. **人物唔入 objects 陣列**：人物有姿勢／外觀／基底，欄位同物件差太遠，分開 `characters[]` 令 schema 同指令解析都簡單啲。
4. **攝影機 target 三揀一**：`targetId`（跟人／物，移動跟住走）優先，其次 `targetPoint`（固定點），最後 `direction`（純方位角）。三者都冇嗰陣 app 預設望向場景中心。
5. **`additionalProperties: false` 全面封口**：欄位打錯字即刻驗證失敗，唔好靜靜吞咗——對 AI 貼返 JSON 嘅把關尤其重要。
6. **冇入 v0.1 嘅嘢**（刻意留白，唔係漏）：走位路徑／關鍵幀（第二級）、燈光獨立陣列（v0.1 用環境預設＋風格 preset 住先，研究報告第 4 節嘅 `lights[]`／`shots[]` 留返增量）、逐軸縮放、支撐面計算、場景配方。加任何一樣都要升版號並寫入本文件。

## v0.2 變更記錄（2027-01-01，使能輪：電車街景＋耳機）

一次升版入齊（唔分兩次升，理由：升版固定成本每次相若，分開升要驗兩次；見街景評估文件第 3 節）：

1. **素材目錄 44 → 63 件**（assetId enum 只加唔改，舊 ID 逐個不變）：
   - 電車街景 10 件：`tram_body`（電車車身）、`tram_door`（車門）、`track`（路軌）、`overhead_wire`（架空電線）、`facade_tonglau_a`／`facade_tonglau_b`（唐樓門面兩款）、`pavement`（行人路段）、`road`（路面段）、`tram_stop_sign`（電車站牌）、`neon_frame`（霓虹燈框）。同評估文件清單嘅命名出入（照直記）：評估嗰邊叫 `tram_track`／`road_surface`／`pavement_strip`／`sign_neon_frame`，今次跟現行目錄嘅短名風格（對照 `road_sign`、`sign_blank`）改短；評估有但今次冇入嘅：`shopfront`（店面，同 facade 取捨未定，唔入住）、`sign_hanging`（直掛招牌，可由 `sign_blank` 改裝，唔急入冊）。
   - 《午夜電車》Shot 2 道具 2 件：`newspaper`（報紙）、`handrail_slim`（幼扶手柱）——ID 喺 schema 統一登記，模型由道具嗰邊另行起。
   - 欠資產 3 件：`glass_door`（玻璃門）、`fridge_drinks`（飲品雪櫃）、`shelf_retail`（零售層架）。
   - 通用缺口 4 件：`table_lamp`（枱燈）、`pendant_light`（吊燈）、`nightstand`（床頭櫃）、`curtains`（窗簾）。
   - 咖啡機今次唔入（阿大排期：耳機槽排咖啡機之前，咖啡機押後）。
   - 新 ID 先入冊、GLB 後補：app 目錄（asset-catalog）俾咗佔位尺寸＋顯示名，未有模型嗰啲行佔位幾何（先例：批次一人物基底）。
2. **頂層選填 `bounds`**（場景邊界盒）：`{minX, maxX, minZ, maxZ, maxY}` 五個數（minY 固定 0 唔入欄）。室外／大場景用；唔填＝現行室內房殼（x −2.5..3、z −2..3、高 2.6），室內場景行為逐位不變。跨欄關係（minX<maxX 等）JSON Schema 表達唔到，app 側 `scene-bounds.js` 驗過唔合就當冇填。app 五處（scene-builder 地面／牆、frustum-layer 裁剪盒、editor 拖移夾位、main 出生位、camera-panel 範圍）改讀 bounds，詳見 app 各檔決策註。
3. **參考圖 ID 欄位（原則一預留）**：頂層 `referenceImageId`＋人物 `referenceImageId`，都係選填字串。只留 ID 欄位俾將來 AI 參考圖庫增量；app 而家唔消費，參考圖本體唔入場景 JSON。
4. **`appearance.headphones`（人物耳機槽）**：布林開關，同 `glasses`／`hat` 同一機制。開咗 app 喺人物頭骨掛一副紅黑頭戴式耳機（程序幾何、跟頭郁；fit 數字喺 asset-catalog `HEADPHONE_FIT`，量自兩套 GLB 頭骨加權頂點）。唔再係齋留槽——今輪連資產同渲染一併落地（阿大追加要求）。
5. **`aspectRatio` 加 `4:3`**：v0.1 嗰陣刻意冇入（見下面設計決定），今次隨升版加入；app 側 `aspectOf` 本身係通用 W:H 解析，camera-panel 畫幅掣組合同輪加埋。
6. **`supportId` 措辭修正**：見上面對應表嗰行（人物側計坐高、物件側只記錄，兩邊分開寫明）。
7. **版本三件套**：`schemaVersion` 0.1 → 0.2、`catalogVersion` 0.1 → 0.2；兩個欄位都改用 enum `["0.1", "0.2"]` 做**向後相容窗**——v0.1 場景零改動照常驗證（硬要求，實測見下面驗證記錄），app／示範場景新存檔寫 "0.2"。`syntaxVersion` **維持 "v1"**：佢對應嘅係 command-syntax 語法版本，今輪冇改語法，改咗反而同語法文件對唔返（版本一致性規矩係「同出處一致」，唔係三個數字一齊跳）。
8. **姿勢 enum 10 → 12（同日跟進，道具批交收）**：尾加 `sit_read`（坐住睇報紙）、`sit_sleep`（坐住瞓低挨頭），次序跟 character-rig 嗰邊嘅追加次序（POSE_LABEL／SEATED_POSE_IDS 都係呢個序）。rig 姿勢數據同 sit_read 持物（newspaper）已經喺 character-rig 起好；`POSE_IDS` 同步由道具嗰邊跟手做，同步前兩姿勢喺面板唔會出（inert，唔影響舊場景）。連帶同日入庫：`newspaper`／`handrail_slim` 兩件 GLB 由 pending 搬入 `assets/`＋`assets-light/`，asset-catalog 尺寸換實測值（newspaper 0.749×0.540×0.070，企版原點喺底邊中；handrail_slim 0.100×2.100×0.100，落地原點）。

## v0.2 追補（2027-01-01，查修輪十：暖夜）

9. **`timeOfDay` 加 `night_warm`（暖夜）**：純加值，唔改版號（同第 8 點姿勢尾加同一處理）。原 `night` 係冷藍月光（app `applyEnvironment` 數值不變，室內舊場景預設完全冇郁）；`night_warm` 係暖光變體（背景深暖啡、主光暖橙——街燈／招牌嗰種夜光），俾室外夜景用：場景 JSON 寫 `timeOfDay: "night_warm"` 就揀得，app 控制台「場景」組亦有環境掣切得。舊場景零改動照常驗證（枚舉只加唔減）；舊版 app 讀到 `night_warm` 會驗證失敗——呢個係加值嘅已知代價，同姿勢尾加嗰陣一樣，接受（內部工具、四邊一齊升版）。電車街景場景 `scenes/tram-street-night.json` 已改用 `night_warm`（佢就係為呢個場景而加）。

## 驗證記錄（v0.2，2027-01-01）

方法：Python `jsonschema`（Draft202012Validator）＋ app 共用 JS 驗證器（test-validator.mjs 雙邊對照）。

- schema 本身通過 draft 2020-12 meta-schema 檢查 ✔
- `example-scene.json`（已升 0.2，兼行使新欄位：場景＋人物 referenceImageId、headphones:false）驗證 **PASS（0 個錯誤）** ✔
- **向後相容**：現存全部 v0.1 場景零改動對 v0.2 驗證 **PASS（0 個錯誤）**——cafe-ep04、cafe-ep04-h1、bedroom-desk-closing、sit-aim-verify、refine-lamp-diag、refine-lineup-chars、refine-lineup-objects、電車 blocking shot1／shot2 ✔
- 反向測試 18 案全過：非法畫幅 `21:9`、姿勢「跳舞」、素材 `neon_sign`、模板「茶餐廳」、`schemaVersion "0.3"`、bounds 欠 `maxY`、`maxY=0`、bounds 多 `minY` 欄、`headphones` 寫字串、`referenceImageId` 寫數字、多餘欄位——全部捉到；新合法案（4:3、tram_body、newspaper、bounds 齊全、headphones true、0.1 相容窗）全部放行 ✔

## 驗證記錄（2026-12-27）

方法：Python `jsonschema` 4.10.3（Draft202012Validator），一次性腳本跑完。

- schema 本身通過 draft 2020-12 meta-schema 檢查 ✔
- `example-scene.json` 驗證 **PASS（0 個錯誤）** ✔
- 反向測試：將示範場景改爛 4 處（畫幅 `4:3`、姿勢「跳舞」、素材 `neon_sign`、模板「茶餐廳」），schema 全部捉到（4 個錯誤）✔

重跑方法（項目根目錄）：

```bash
python3 -c "
import json
from jsonschema import Draft202012Validator
s = json.load(open('schema/scene-schema-v0.1.json'))
e = json.load(open('schema/example-scene.json'))
errs = list(Draft202012Validator(s).iter_errors(e))
print('PASS' if not errs else errs)
"
```
