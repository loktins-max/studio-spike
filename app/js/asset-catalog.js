// 攝影棚編輯器 — 素材目錄（尺寸／顏色／GLB 對應）
//
// 呢份表係「邊件素材幾大、咩色、有冇真 GLB」嘅唯一出處：場景砌圖
// （scene-builder）只查呢度，唔好將尺寸散落喺其他檔案入面。
//
// 畫質三級（2027-01-01 查修輪十）：同一套素材有三個精細度版本，
// 目錄路徑（OBJECT_GLB／CHARACTER_GLB）永遠指住高質嗰套
// （assets/，ultra）；精緻（assets-refined/）／輕巧
// （assets-light/）由 scene-builder 載入嗰陣按現行級別換路徑
// 段（/assets/ → /assets-refined/ 或 /assets-light/），唔好喺
// 呢度起多兩套表。級別定義同三角形預算線喺下面 ASSET_TIERS。
// 缺件老實記：精緻級冇 newspaper／handrail_slim／10 件街景、
// 輕巧級冇 10 件街景——嗰啲件喺嗰級會自動跌返高質級嗰件嚟用
// （scene-builder 記低喺 assetTierFallbacks，唔係靜靜換咗）。
//
// 鑄造採用（2027-01-02，v0.14.0；阿大拍板）：高質級嘅「人物」
// 改用鑄造套（assets-cast/characters/，MPFB 離線鑄造、我哋
// 格式，見 ASSET_TIERS.high.characterDirSegment）——幾何版
// ultra 人物塊面阿大判咗核突，鑄造正正取代佢；高質級「物件」
// 維持 assets/ ultra 幾何套不變。精緻／輕巧兩級人物同物件
// 全部不變。跟住人物換套走嘅兩張數字表（坐姿瞄準／耳機
// fit）都有鑄造版，按級別揀數（見下面兩張 _CAST 表）。

// 畫質級別：id → { label（用家可見名）, dirSegment（路徑段）,
//   triBudget（嗰級嘅三角形預算線；null = 唔設線、數字照實記錄） }
// 預算口徑（阿大查修輪十定）：精緻級要過返舊線 25,000；輕巧級
// 本身遠低過條線，同一條線；高質級係 ultra 全套，數字大係佢嘅
// 本質，照實寫入 HUD／診斷報告，唔當 FAIL——阿大未正式收高質
// 做主套之前，app 預設用精緻級（main.js 嘅 qualityTier 初值）。
export const ASSET_TIERS = {
  // characterDirSegment（只得高質級有）：嗰級「人物」唔跟
  // dirSegment，改行呢段（鑄造套 assets-cast/）；「物件」照行
  // dirSegment。換段邏輯喺 scene-builder tierUrl，按 kind 分。
  high:    { label: '高質', dirSegment: '/assets/',         triBudget: null, characterDirSegment: '/assets-cast/' },
  refined: { label: '精緻', dirSegment: '/assets-refined/', triBudget: 25000 },
  light:   { label: '輕巧', dirSegment: '/assets-light/',   triBudget: 25000 },
};
export const ASSET_TIER_ORDER = ['high', 'refined', 'light']; // 自動降級嘅次序（高→低）
// 尺寸單位一律米：w=闊(x)、h=高(y)、d=深(z)；seat=可坐面高度（坐姿人物對位用）。
// 2026-12-27 第一批真素材入庫：有 GLB 嗰 24 件，尺寸已換成 GLB 實測值
// （量度記錄喺 tools/intake-manifest.json／tools/selfbuilt-manifest.json，
// 授權登記喺 assets/LICENCES.md）；未入庫嗰啲保留草案估值＋佔位色，
// 之後逐件入庫嗰陣照樣核實取代。
// 2026-12-28 第二批入庫：餘下 20 件物件全部有真 GLB（目錄 44/44 齊），
// 另加 boy／girl 小朋友人物基底；量度記錄喺 tools/batch2-manifest.json。

export const ASSET_SIZE = {
  sofa_1seat:    { w: 0.98, h: 0.92, d: 0.82, seat: 0.46, color: 0x7a9e7e },
  sofa_2seat:    { w: 1.96, h: 0.92, d: 0.82, seat: 0.46, color: 0x7a9e7e },
  table_dining:  { w: 1.70, h: 0.70, d: 0.90, color: 0xa9743f },
  table_round:   { w: 1.39, h: 0.73, d: 1.60, color: 0xa9743f },
  desk:          { w: 1.47, h: 0.77, d: 0.79, color: 0x8a6a45 },
  chair_dining:  { w: 0.40, h: 0.92, d: 0.40, seat: 0.45, color: 0xb08954 },
  chair_office:  { w: 0.58, h: 1.10, d: 0.58, seat: 0.53, color: 0x5a6a7a },
  stool:         { w: 0.38, h: 0.45, d: 0.37, seat: 0.45, color: 0xb08954 },
  bed_single:    { w: 1.14, h: 0.75, d: 2.25, seat: 0.50, color: 0x9a8ab0 },
  bed_double:    { w: 1.91, h: 0.75, d: 2.25, seat: 0.50, color: 0x9a8ab0 },
  wardrobe:      { w: 1.26, h: 2.02, d: 0.68, color: 0x77644a },
  bookshelf:     { w: 0.80, h: 1.76, d: 0.50, color: 0x77644a },
  counter:       { w: 1.90, h: 1.05, d: 0.68, color: 0x6a7a8a },
  shelf:         { w: 0.80, h: 0.80, d: 0.50, color: 0x77644a },
  fridge:        { w: 0.86, h: 1.84, d: 0.58, color: 0xc8ccd2 },
  whiteboard:    { w: 1.24, h: 1.27, d: 0.09, color: 0xe8e9eb },
  cabinet_file:  { w: 0.90, h: 1.31, d: 0.48, color: 0x8a8f98 },
  cash_register: { w: 0.39, h: 0.37, d: 0.36, color: 0x44484f },
  plant:         { w: 0.42, h: 1.31, d: 0.48, color: 0x4a7a4a },
  lamp_floor:    { w: 0.30, h: 1.72, d: 0.35, color: 0xd9b23f },
  bench:         { w: 0.80, h: 0.94, d: 0.40, seat: 0.46, color: 0x77644a },
  street_lamp:   { w: 0.22, h: 3.23, d: 0.94, color: 0x555a61 },
  bus_stop_sign: { w: 0.50, h: 2.40, d: 0.06, color: 0x3f7ad9 },
  road_sign:     { w: 0.60, h: 2.20, d: 0.06, color: 0xc8ccd2 },
  trash_bin:     { w: 0.42, h: 0.86, d: 0.47, color: 0x4a7a4a },
  traffic_cone:  { w: 0.30, h: 0.51, d: 0.30, color: 0xd96a29 },
  bicycle:       { w: 0.42, h: 0.96, d: 1.82, color: 0x3f7ad9 },
  car_simple:    { w: 1.79, h: 1.35, d: 4.21, color: 0x7a4a4a },
  phone:         { w: 0.08, h: 0.02, d: 0.16, color: 0x22242a },
  laptop:        { w: 0.53, h: 0.32, d: 0.48, color: 0x8a8f98 },
  book:          { w: 0.30, h: 0.21, d: 0.19, color: 0xa44a4a },
  cup:           { w: 0.08, h: 0.10, d: 0.08, color: 0xe8e9eb },
  paper_bag:     { w: 0.24, h: 0.35, d: 0.15, color: 0xc2a878 },
  cardboard_box: { w: 0.43, h: 0.56, d: 0.43, color: 0xb08d57 },
  backpack:      { w: 0.30, h: 0.47, d: 0.26, color: 0x4a6aa4 },
  ball:          { w: 0.21, h: 0.21, d: 0.22, color: 0xd94a4a },
  umbrella:      { w: 0.90, h: 0.27, d: 0.90, color: 0x4a4a8a },
  camera:        { w: 0.15, h: 0.13, d: 0.11, color: 0x22242a },
  door:          { w: 0.9,  h: 2.1,  d: 0.14, color: 0x8a6a45 },
  window:        { w: 1.2,  h: 1.2,  d: 0.07, color: 0x9fc8e8, centerY: true }, // window 嘅 y 係中心高度，唔係貼地
  partition:     { w: 1.5,  h: 2.2,  d: 0.08, color: 0xb9bec7 },
  pillar:        { w: 0.42, h: 2.6,  d: 0.42, color: 0x9a9ea6 },
  sign_blank:    { w: 1.26, h: 0.54, d: 0.05, color: 0xe8e9eb },
  rug:           { w: 3.14, h: 0.02, d: 1.84, color: 0x8a4a5a },
  // v0.2 新入冊（2027-01-01）：ID 先入冊、GLB 後補。街景 10 件
  // 已入庫（2027-01-01 整合輪，見下面 OBJECT_GLB）——嗰十行係
  // GLB 包圍盒實測值（量度記錄喺 tools/street-assets-manifest.json，
  // 軸向跟返生成器約定：x 沿街／沿車長、z 橫街；tram_body 例外
  // 註明喺行尾）。newspaper／handrail_slim 同日較早入庫（道具批
  // 交收），都係實測值。剩低 glass_door 起嗰 7 件仍然係佔位尺寸
  // （按真物量級估，俾佔位幾何同小地圖／出生位計數用），逐件
  // 起真模型嗰陣照批次一／二規矩換返實測值，唔好當真數用。
  // 街景 10 件未起輕巧版（assets-light 冇呢 10 件檔）——app 缺檔
  // 嗰陣行 scene-builder 既有佔位幾何兜底，唔好當輕巧版存在。
  tram_body:      { w: 9.813, h: 4.390, d: 2.456, seat: 1.17, seatUpper: 2.93, color: 0x7a4a3a }, // 雙層電車車身入庫實測（包圍盒連泵把／門踏板；車體本體 9.7×2.4、長沿 x）；seat=下層長凳座面（相對車身原點，未計車身擺位 y）、seatUpper=上層座面——雙層點揀見 scene-builder seatLocalYFor
  tram_door:      { w: 0.928, h: 1.580, d: 0.053, color: 0x8a6a45 }, // 電車車門入庫實測（原點＝鉸邊下角，擺位 y 要落車地板面）
  track:          { w: 12.0, h: 0.148, d: 3.00, color: 0x555a61 }, // 路軌段入庫實測（12 米一段、軌距 1067mm；疊喺 road 上面擺位 y=0.05）
  overhead_wire:  { w: 12.001, h: 0.645, d: 0.028, color: 0x33373d }, // 架空電線入庫實測（檔案座標自帶高度：接觸線 5.80、懸索最高 6.42，擺位 y=0；包圍盒 h 只係線組本身厚度，唔係離地高）
  facade_tonglau_a: { w: 18.36, h: 13.58, d: 1.615, color: 0x9a8a76 }, // 唐樓門面 A 入庫實測（騎樓型，一排 6 間合併一件；正面 +Z、牆身向 −Z 伸）
  facade_tonglau_b: { w: 18.30, h: 13.95, d: 0.850, color: 0x8a7a6a }, // 唐樓門面 B 入庫實測（平舖面型，一排 5 間合併一件；正面 +Z）
  pavement:       { w: 12.0, h: 0.158, d: 2.60, color: 0x8a8f98 }, // 行人路入庫實測（12 米一段；路緣喺 +Z 邊，擺位嗰陣 +Z 朝馬路）
  road:           { w: 12.0, h: 0.058, d: 7.00, color: 0x3d434c }, // 路面入庫實測（12 米一段；頂面 0.05）
  tram_stop_sign: { w: 0.58, h: 2.61, d: 0.28, color: 0x3f7ad9 }, // 電車站牌入庫實測（圓牌面朝 +Z）
  neon_frame:     { w: 2.456, h: 0.858, d: 0.638, color: 0xd94a6a }, // 霓虹燈框入庫實測（齋框，文字屬文字卡增量；正面 +Z、掛臂向 −Z 伸）
  newspaper:      { w: 0.749, h: 0.540, d: 0.070, color: 0xe8e6df }, // 報紙（Shot 2 道具；2027-01-01 入庫實測：企版 sheet，原點喺底邊中）
  handrail_slim:  { w: 0.100, h: 2.100, d: 0.100, color: 0x9a9ea6 }, // 幼扶手柱（Shot 2 道具；2027-01-01 入庫實測；pillar 太粗唔合用）
  glass_door:     { w: 1.00, h: 2.20, d: 0.08, color: 0x9fc8e8 }, // 玻璃門（欠資產）
  fridge_drinks:  { w: 0.90, h: 1.90, d: 0.65, color: 0xc8ccd2 }, // 飲品雪櫃（欠資產）
  shelf_retail:   { w: 1.20, h: 1.80, d: 0.45, color: 0x77644a }, // 零售層架（欠資產）
  table_lamp:     { w: 0.18, h: 0.40, d: 0.18, color: 0xd9b23f }, // 枱燈（通用缺口）
  pendant_light:  { w: 0.30, h: 0.50, d: 0.30, color: 0xd9b23f }, // 吊燈（通用缺口）
  nightstand:     { w: 0.45, h: 0.50, d: 0.40, color: 0x77644a }, // 床頭櫃（通用缺口）
  curtains:       { w: 1.40, h: 2.00, d: 0.10, color: 0x8a4a5a }, // 窗簾（通用缺口）
};

// 真 GLB 對應表：有列到嘅先至有真模型，冇列到嘅繼續用佔位幾何。
// 路徑以本模組位置計（同 scene-service 抓 schema 同一個做法），
// 檔案本體喺 studio-app/assets/，授權登記喺 assets/LICENCES.md。
const glbUrl = (rel) => new URL('../../assets/' + rel, import.meta.url).href;

export const OBJECT_GLB = {
  sofa_1seat: glbUrl('objects/sofa_1seat.gltf'),
  sofa_2seat: glbUrl('objects/sofa_2seat.gltf'),
  table_dining: glbUrl('objects/table_dining.gltf'),
  table_round: glbUrl('objects/table_round.gltf'),
  desk: glbUrl('objects/desk.gltf'),
  chair_dining: glbUrl('objects/chair_dining.gltf'),
  chair_office: glbUrl('objects/chair_office.gltf'),
  stool: glbUrl('objects/stool.gltf'),
  bed_single: glbUrl('objects/bed_single.gltf'),
  bed_double: glbUrl('objects/bed_double.gltf'),
  wardrobe: glbUrl('objects/wardrobe.gltf'),
  bookshelf: glbUrl('objects/bookshelf.gltf'),
  shelf: glbUrl('objects/shelf.gltf'),
  fridge: glbUrl('objects/fridge.gltf'),
  plant: glbUrl('objects/plant.gltf'),
  lamp_floor: glbUrl('objects/lamp_floor.gltf'),
  bench: glbUrl('objects/bench.gltf'),
  rug: glbUrl('objects/rug.gltf'),
  door: glbUrl('objects/door.gltf'),
  window: glbUrl('objects/window.gltf'),
  book: glbUrl('objects/book.gltf'),
  laptop: glbUrl('objects/laptop.gltf'),
  cardboard_box: glbUrl('objects/cardboard_box.gltf'),
  trash_bin: glbUrl('objects/trash_bin.gltf'),
  // 第二批（2026-12-28）：便利店／街道／手提道具，自製，登記同上
  counter: glbUrl('objects/counter.gltf'),
  cash_register: glbUrl('objects/cash_register.gltf'),
  sign_blank: glbUrl('objects/sign_blank.gltf'),
  partition: glbUrl('objects/partition.gltf'),
  whiteboard: glbUrl('objects/whiteboard.gltf'),
  cabinet_file: glbUrl('objects/cabinet_file.gltf'),
  street_lamp: glbUrl('objects/street_lamp.gltf'),
  bus_stop_sign: glbUrl('objects/bus_stop_sign.gltf'),
  road_sign: glbUrl('objects/road_sign.gltf'),
  traffic_cone: glbUrl('objects/traffic_cone.gltf'),
  pillar: glbUrl('objects/pillar.gltf'),
  bicycle: glbUrl('objects/bicycle.gltf'),
  car_simple: glbUrl('objects/car_simple.gltf'),
  phone: glbUrl('objects/phone.gltf'),
  cup: glbUrl('objects/cup.gltf'),
  paper_bag: glbUrl('objects/paper_bag.gltf'),
  backpack: glbUrl('objects/backpack.gltf'),
  ball: glbUrl('objects/ball.gltf'),
  umbrella: glbUrl('objects/umbrella.gltf'),
  camera: glbUrl('objects/camera.gltf'),
  // v0.2 跟進（2027-01-01，道具批交收）：Shot 2 道具入庫——
  // newspaper 係企版攞住睇嘅報紙（原點喺底邊中，配合 sit_read
  // 持物掛位），handrail_slim 係落地 2.1 米幼扶手柱。兩件都係
  // 自製、單 primitive（1 draw call）、vertex color；尺寸實測
  // 見 ASSET_SIZE 嗰邊（同 pending 交收數一致）。
  newspaper: glbUrl('objects/newspaper.gltf'),
  handrail_slim: glbUrl('objects/handrail_slim.gltf'),
  // 街景批（2027-01-01 整合輪入庫）：《午夜電車》街景 10 件，
  // 全部自製、單 primitive（1 draw call）、vertex color、逐面
  // 法線；尺寸實測見 ASSET_SIZE，量度／授權見
  // tools/street-assets-manifest.json 同 assets/LICENCES.md 街景節。
  // 輕巧版未起（assets-light 冇呢 10 件）——缺檔行佔位幾何兜底。
  tram_body: glbUrl('objects/tram_body.gltf'),
  tram_door: glbUrl('objects/tram_door.gltf'),
  track: glbUrl('objects/track.gltf'),
  overhead_wire: glbUrl('objects/overhead_wire.gltf'),
  facade_tonglau_a: glbUrl('objects/facade_tonglau_a.gltf'),
  facade_tonglau_b: glbUrl('objects/facade_tonglau_b.gltf'),
  pavement: glbUrl('objects/pavement.gltf'),
  road: glbUrl('objects/road.gltf'),
  tram_stop_sign: glbUrl('objects/tram_stop_sign.gltf'),
  neon_frame: glbUrl('objects/neon_frame.gltf'),
};

// 人物基底 GLB（自製蒙皮模型，17 條骨共用骨架；姿勢點擺見 character-rig.js）
export const CHARACTER_GLB = {
  adult_female: glbUrl('characters/adult_female.gltf'),
  adult_male: glbUrl('characters/adult_male.gltf'),
  // 第二批（2026-12-28）：小朋友比例獨立砌（約 5 個頭高），骨架同成年共用
  boy: glbUrl('characters/boy.gltf'),
  girl: glbUrl('characters/girl.gltf'),
  // 2027-01-01（《午夜電車》Shot 2 道具批）：老人基底真模型——
  // 用返 v0.1 既有基底 ID，唔使新 ID；體型同成人分家（窄膊／
  // 幼肢／肚腩／骨位砌入輕微寒背／灰白髮），高 1.68 米＝本表
  // CHARACTER_HEIGHT 既有定義值逐位一致。生成器
  // tools/build_shot2_props.py，登記見 assets/LICENCES.md。
  elderly_male: glbUrl('characters/elderly_male.gltf'),
};

// 素材顯示名（中文）：加入物件面板同物件清單用。呢度只係顯示層標籤，
// assetId 先係資料真源入面嘅編號，唔好掉轉（schema 規矩：中文名只活喺顯示層）。
export const ASSET_LABEL = {
  sofa_1seat: '單人梳化', sofa_2seat: '雙人梳化', table_dining: '餐枱', table_round: '圓枱',
  desk: '書枱', chair_dining: '餐椅', chair_office: '辦公椅', stool: '凳',
  bed_single: '單人床', bed_double: '雙人床', wardrobe: '衣櫃', bookshelf: '書櫃',
  counter: '櫃檯', shelf: '層架', fridge: '雪櫃', whiteboard: '白板',
  cabinet_file: '文件櫃', cash_register: '收銀機', plant: '盆栽', lamp_floor: '座地燈',
  bench: '長凳', street_lamp: '街燈', bus_stop_sign: '巴士站牌', road_sign: '路牌',
  trash_bin: '垃圾桶', traffic_cone: '雪糕筒', bicycle: '單車', car_simple: '汽車',
  phone: '電話', laptop: '手提電腦', book: '書', cup: '杯',
  paper_bag: '紙袋', cardboard_box: '紙箱', backpack: '背囊', ball: '波',
  umbrella: '遮', camera: '相機', door: '門', window: '窗',
  partition: '間隔板', pillar: '柱', sign_blank: '空白招牌', rug: '地毯',
  tram_body: '電車車身', tram_door: '電車車門', track: '路軌', overhead_wire: '架空電線',
  facade_tonglau_a: '唐樓門面A', facade_tonglau_b: '唐樓門面B', pavement: '行人路', road: '路面',
  tram_stop_sign: '電車站牌', neon_frame: '霓虹燈框', newspaper: '報紙', handrail_slim: '幼扶手柱',
  glass_door: '玻璃門', fridge_drinks: '飲品雪櫃', shelf_retail: '零售層架', table_lamp: '枱燈',
  pendant_light: '吊燈', nightstand: '床頭櫃', curtains: '窗簾',
};

// 人物基底清單（順序同 schema characterBase enum 一致）＋中文顯示名：
// 加入人物面板用。邊啲基底有真 GLB 睇 CHARACTER_GLB——冇嗰啲砌出嚟
// 係佔位人物（身高跟 CHARACTER_HEIGHT，但比例係佔位嗰套，唔係真模型）。
export const CHARACTER_BASES = ['adult_male', 'adult_female', 'young_adult_male',
  'young_adult_female', 'elderly_male', 'elderly_female', 'boy', 'girl'];
export const CHARACTER_LABEL = {
  adult_male: '成年男', adult_female: '成年女', young_adult_male: '年輕男',
  young_adult_female: '年輕女', elderly_male: '年長男', elderly_female: '年長女',
  boy: '小男孩', girl: '小女孩',
};

// 人物基底身高（米）：有真 GLB 嗰四個跟返模型幾何包圍盒實測值
// （查修輪七）：boy 1.3050、girl 1.2849、adult_male 1.7449、
// adult_female 1.6451。舊常數用設計名義值（boy 1.30／girl 1.28，
// 唔包頭頂髮蓋嗰 5mm 凸出；成人就反方向差 5mm），面板寫住「實際」
// 嗰陣同對外宣稱嘅包圍盒數字對唔返——阿瑤 v0.10.7 實測面板讀數
// 1.280／1.300 對宣稱 1.285／1.305，查證後係我哋口徑混雜，唔係
// 佢測錯。呢個常數只用於面板讀數、名牌高度同佔位人物砌形，
// 改佢唔會縮放真模型本體。年輕／年長四個係佔位基底（冇真模型），
// 數字本身就係定義值，照舊。
export const CHARACTER_HEIGHT = {
  adult_male: 1.745, adult_female: 1.645, young_adult_male: 1.72, young_adult_female: 1.62,
  elderly_male: 1.68, elderly_female: 1.58, boy: 1.305, girl: 1.285,
};

// 坐姿頭部中心高出坐面幾多（米，人物本地座標、heightScale=1）：
// 鏡頭用 targetId 瞄坐姿人物嗰陣，瞄準點要落喺頭部先唔切頭
// （查修輪九，Inori 建議、阿大採納）。數字由建模骨骼表推返出嚟，
// 唔係估：坐姿 hips 俾 character-rig 降到「坐面＋0.07 大髀餘量」，
// 頭部部件中心喺 hips 之上嘅距離——成年（tools/build_selfbuilt.py
// 骨骼表，身高 1.7 米基準）：頭中心 1.57 − hips 0.84 = 0.73，再按
// 各基底 s=身高/1.7 縮放（adult_female s=1.65/1.7 → 0.7085、
// adult_male s=1.75/1.7 → 0.7515）；小朋友（build_batch2.py 設計
// 高度 1.30）：頭中心 1.175 − hips 0.66 = 0.515，girl 再按
// 1.28/1.30 縮（→ 0.5072）。四個數 = 0.07 ＋ 上面距離。
// 佔位基底（冇真 GLB）唔用呢張表：佔位坐姿幾何本身就係固定
// 數砌（坐面 0.45、頭中心 1.16，見 scene-builder
// buildPlaceholderCharacterNode），瞄準跟返嗰個數，見
// PLACEHOLDER_SEATED_HEAD_Y。
export const SEATED_HEAD_ABOVE_SEAT = {
  adult_male: 0.821, adult_female: 0.779, boy: 0.585, girl: 0.577,
  // elderly_male（2027-01-01）：同一公式——0.07 ＋（頭中心設計
  // 1.530 − hips 設計 0.820）× s（1.68/1.7）＝ 0.07 ＋ 0.7016
  // ＝ 0.7716 → 0.772。骨位／頭中心出處：tools/build_shot2_props.py
  // 嘅 ELDER_BONE_POS 同頭骨橢球中心（寒背骨位前移唔影響 Y 計法）。
  elderly_male: 0.772,
};
// 鑄造版坐姿瞄準數（2027-01-02 採用輪）：高質級人物係鑄造套，
// 骨骼比例同幾何版唔同，瞄準數要跟返鑄造實測——出處
// tools/manifest-cast.json 每基底 seated_head_above_seat_cast
// （鑄造 QA 頁用 app 本體模組實測，唔係估）。精緻／輕巧兩級
// 人物冇變，照用上面原表，一個數字都唔郁。
export const SEATED_HEAD_ABOVE_SEAT_CAST = {
  adult_male: 0.7712, adult_female: 0.7466, elderly_male: 0.7175,
  boy: 0.6057, girl: 0.5767,
};
// 按級別揀坐姿瞄準數：高質級＋鑄造表有嗰個基底 → 鑄造數；
// 其餘（精緻／輕巧／佔位基底）→ 原表（冇就 undefined，呼叫方
// 自己有預設值兜底）。
export function seatedHeadAboveSeat(base, tier) {
  if (tier === 'high' && SEATED_HEAD_ABOVE_SEAT_CAST[base] != null) {
    return SEATED_HEAD_ABOVE_SEAT_CAST[base];
  }
  return SEATED_HEAD_ABOVE_SEAT[base];
}
// 佔位人物坐姿嘅頭部中心高度（人物本地座標）：佔位幾何寫死
// 坐面 0.45 ＋ 上身 0.55 ＋ 頭中心 0.16 = 1.16，同 supportId 無關
// （佔位砌法本身唔計 supportId，係既有限制，唔喺呢度扮有）。
export const PLACEHOLDER_SEATED_HEAD_Y = 1.16;

// ---------- 頭戴式耳機 fit（v0.2，appearance.headphones） ----------
// 每個真模型基底一組數，全部喺「頭骨（head bone）本地座標」入面
// （原點 = 頭骨綁定位，軸向同模型一致）——耳機掛喺頭骨上面，
// 轉頭／姿勢變嗰陣成副跟住郁（見 headphones.js／scene-builder）。
// 數字出處（2027-01-01 實測，唔係估）：用 pygltflib 讀兩套 GLB
// （assets/ 高質版＋assets-light/ 輕巧版），攞「主導骨 = head」
// 嘅頂點包圍盒同頭骨世界位逐基底量：
//   頭骨世界 Y：男 1.4824／女 1.3976／boy 1.0900／girl 1.0732
//   頭中心（建模頭橢球心 ×基底比例）：男 1.618／女 1.526／
//     小朋友 1.175（兩基底同值，建模表）
//   耳位（建模耳橢球 ×基底比例）：男 1.612／女 1.520／
//     小朋友 1.172
//   頭部 x 半闊（兩套攞大嗰個，保兩套都唔穿）：男 0.1076／
//     女 0.1087／boy 0.1100／girl 0.1132
//   髮頂（頭骨加權頂點最高位）：男 1.7449／女 1.6451／
//     boy 1.3050／girl 1.2849（girl 嗰個係蝴蝶結頂）
// centreY／earY = 世界值 − 頭骨世界 Y；cupX = x 半闊 + 0.024
// （耳罩厚 0.04，內側面離頭皮／髮面約 4mm）；bandRx = cupX +
// 0.003；bandRy = （髮頂 − 頭中心）+ 0.012（頭帶弧頂離髮頂
// 約 12mm——真頭戴耳機嘅量級；耳機頂會因此高過髮頂，頭頂
// 空間量度要計埋耳機，見 headphones.js 檔頭）。
// 佔位基底（冇真 GLB）唔用呢張表：fit 喺 scene-builder 按佔位
// 頭球幾何即場計（頭骨冇得掛，掛人物 group，唔跟頭轉——佔位
// 姿勢本身都唔轉頭，限制照直記喺嗰邊）。
export const HEADPHONE_FIT = {
  adult_male:   { centreY: 0.136, centreZ: -0.006, earY: 0.130, cupX: 0.132, bandRx: 0.135, bandRy: 0.139, cupR: 0.054 },
  adult_female: { centreY: 0.128, centreZ: -0.006, earY: 0.122, cupX: 0.133, bandRx: 0.136, bandRy: 0.131, cupR: 0.054 },
  boy:          { centreY: 0.085, centreZ: 0.004,  earY: 0.082, cupX: 0.134, bandRx: 0.137, bandRy: 0.142, cupR: 0.050 },
  girl:         { centreY: 0.102, centreZ: -0.004, earY: 0.099, cupX: 0.137, bandRx: 0.140, bandRy: 0.122, cupR: 0.050 },
};
// 鑄造版耳機 fit（2027-01-02 採用輪）：高質級鑄造人物頭形同
// 幾何版唔同，fit 要跟返鑄造實測——出處 tools/manifest-
// cast.json 每基底 headphone_fit_cast_computed（鑄造嗰陣按
// 鑄造頭幾何計出，QA 頁戴返正驗過）。欄位同上面原表一樣
// （頭骨本地座標，見 headphones.js）。精緻／輕巧照用原表。
export const HEADPHONE_FIT_CAST = {
  adult_male:   { centreY: 0.041, centreZ: -0.003, earY: 0.039, cupX: 0.126, bandRx: 0.129, bandRy: 0.150, cupR: 0.054 },
  adult_female: { centreY: 0.028, centreZ: 0.009,  earY: 0.026, cupX: 0.119, bandRx: 0.122, bandRy: 0.137, cupR: 0.054 },
  elderly_male: { centreY: 0.040, centreZ: 0.004,  earY: 0.038, cupX: 0.127, bandRx: 0.130, bandRy: 0.141, cupR: 0.054 },
  boy:          { centreY: 0.032, centreZ: -0.003, earY: 0.030, cupX: 0.102, bandRx: 0.105, bandRy: 0.120, cupR: 0.054 },
  girl:         { centreY: 0.032, centreZ: -0.001, earY: 0.030, cupX: 0.105, bandRx: 0.108, bandRy: 0.126, cupR: 0.054 },
};
// 按級別揀耳機 fit：高質級＋鑄造表有嗰個基底 → 鑄造數；
// 其餘 → 原表（冇 fit 嗰啲基底回傳 undefined，呼叫方唔掛耳機）。
export function headphoneFit(base, tier) {
  if (tier === 'high' && HEADPHONE_FIT_CAST[base] != null) {
    return HEADPHONE_FIT_CAST[base];
  }
  return HEADPHONE_FIT[base];
}

// 外觀顏色名 → 佔位色（正式版由素材材質處理，呢度只係俾佔位幾何上色）
export const COLOR_NAME = {
  '紅色': 0xd94a4a, '深藍色': 0x2a3a6a, '藍色': 0x3f7ad9, '啡色': 0x7a4a2a, '白色': 0xf0f0f0,
  '黑色': 0x22242a, '綠色': 0x4a7a4a, '黃色': 0xd9b23f, '粉紅色': 0xe89ab0, '灰色': 0x8a8f98,
};

// 場景 JSON 嘅顏色值（色名或者 #RRGGBB）→ Three.js 食得落嘅顏色
// （hex 數字或者 # 字串都得）；認唔到就用 fallback
export function colorOf(value, fallback) {
  if (!value) return fallback;
  if (value.startsWith('#')) return value;
  return COLOR_NAME[value] ?? fallback;
}
