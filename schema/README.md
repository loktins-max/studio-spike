# 場景 JSON Schema v0.1 — 設計說明

檔案：

- `scene-schema-v0.1.json` — JSON Schema（draft 2020-12），場景資料嘅格式合約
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
| `objects[].assetId`（44 個） | MVP 草案「物件 44 件」 | 家具 12＋店舖辦公 8＋街景 8＋小道具 10＋建築組件 6；編號用英文蛇形（`sofa_2seat` 格式跟 AI README 範本嘅目錄格式範例） |
| `characters[].base`（8 個） | MVP 草案「人物 8 個基底」 | 小朋友基底（boy／girl）頭身比例同成人分開，唔係成人縮細 |
| `characters[].pose`（10 個） | 語法 v1 人物指令 | 企／行／坐／指住／拎電話／拎書／拎波／抱袋／回頭／蹲低 |
| `appearance` | 語法 v1「外觀」指令 | 膚色 5 種用 `tone_1`–`tone_5` id；髮型 6 種；其餘顏色用色名或 `#RRGGBB`（`colorValue`）；校服只限小朋友基底（schema 層面只記錄，基底限制由 app 邏輯把關） |
| `cameras[]` | MVP 草案攝影機節＋語法 v1 鏡頭指令 | 位置（y=高度）、targetId／targetPoint／direction 三種對準方式、預設 5 種（全景／中景／近景／過肩／俯視）、角度 3 種、焦距、畫幅 3 種、安全框、格線；每部機即一個鏡頭書籤 |
| `card`（人物／物件／場景三款） | MVP 草案文字卡＋語法 v1 文字卡指令 | 人物卡：名／動作／情緒／對白／備註；物件卡同場景卡：名／說明／備註。對白屬私隱開關範圍 |
| `environment` | 語法 v1 環境指令 | 時間（日／黃昏／夜）×天氣（晴／陰／雨／霧）×燈光（明亮／柔和／昏暗） |
| `style` | MVP 草案三風格 | `realistic` 寫實／`clean` 乾淨／`chibi` Q版；風格係表現層 preset（研究報告第 3 節），切換唔郁座標，所以只係一個欄位加 `styleOverrides` 預留 |
| `anchors[]` | 語法 v1「場景錨點」 | 模板提供錨點，寫入場景實例方便指令／AI 用相對位置引用 |
| `locked`（場景級＋物件／人物級） | MVP 草案＋AI README 範本 | 鎖定對象唔俾指令同 AI 覆寫 |
| `supportId` | 語法 v1 範例 D 註腳 | 「喺枱上面」嘅支撐面參照；v0.1 **只記錄唔計算**，疊放／座位高度要等素材支撐面規格（邊件可坐、可放嘢）定版先落實 |
| `labelText` | 語法 v1「文字」指令 | 招牌／路牌／書封／白板文字，預設空白避商標 |
| `syntaxVersion` + `catalogVersion` | AI README 範本「版本同步規則」 | README、語法、素材目錄、scene.json 四者版本要一致；app 產生 prompt 包時自動寫入 |

## 設計決定（同點解）

1. **id 用英文蛇形、顯示名分開**：`assetId`／`base`／`pose` 等列舉值用英文 id（AI 同程式都穩陣），中文名只放 `name`／顯示層。素材目錄升級嗰陣 id 唔改名，只加新值。
2. **assetId 用 enum 寫死 44 件**：v0.1 階段「只可以用目錄入面嘅素材」係 AI 橋樑嘅安全底線（防 AI 發明素材），enum 令驗證器即刻捉到。代價：加素材要升 schema 版本——呢個係刻意嘅，同 `catalogVersion` 機制一齊用。
3. **人物唔入 objects 陣列**：人物有姿勢／外觀／基底，欄位同物件差太遠，分開 `characters[]` 令 schema 同指令解析都簡單啲。
4. **攝影機 target 三揀一**：`targetId`（跟人／物，移動跟住走）優先，其次 `targetPoint`（固定點），最後 `direction`（純方位角）。三者都冇嗰陣 app 預設望向場景中心。
5. **`additionalProperties: false` 全面封口**：欄位打錯字即刻驗證失敗，唔好靜靜吞咗——對 AI 貼返 JSON 嘅把關尤其重要。
6. **冇入 v0.1 嘅嘢**（刻意留白，唔係漏）：走位路徑／關鍵幀（第二級）、燈光獨立陣列（v0.1 用環境預設＋風格 preset 住先，研究報告第 4 節嘅 `lights[]`／`shots[]` 留返增量）、逐軸縮放、支撐面計算、場景配方。加任何一樣都要升版號並寫入本文件。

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
