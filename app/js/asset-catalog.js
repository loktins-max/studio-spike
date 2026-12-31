// 攝影棚編輯器 — 素材目錄（尺寸／顏色／GLB 對應）
//
// 呢份表係「邊件素材幾大、咩色、有冇真 GLB」嘅唯一出處：場景砌圖
// （scene-builder）只查呢度，唔好將尺寸散落喺其他檔案入面。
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
};

// 人物基底 GLB（自製蒙皮模型，17 條骨共用骨架；姿勢點擺見 character-rig.js）
export const CHARACTER_GLB = {
  adult_female: glbUrl('characters/adult_female.gltf'),
  adult_male: glbUrl('characters/adult_male.gltf'),
  // 第二批（2026-12-28）：小朋友比例獨立砌（約 5 個頭高），骨架同成年共用
  boy: glbUrl('characters/boy.gltf'),
  girl: glbUrl('characters/girl.gltf'),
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
};
// 佔位人物坐姿嘅頭部中心高度（人物本地座標）：佔位幾何寫死
// 坐面 0.45 ＋ 上身 0.55 ＋ 頭中心 0.16 = 1.16，同 supportId 無關
// （佔位砌法本身唔計 supportId，係既有限制，唔喺呢度扮有）。
export const PLACEHOLDER_SEATED_HEAD_Y = 1.16;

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
