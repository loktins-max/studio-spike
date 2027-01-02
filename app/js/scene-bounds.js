// 攝影棚編輯器 — 場景邊界（scene-bounds）
//
// 職責：場景「有幾大」嘅唯一出處（schema v0.2 使能輪，2027-01-01）。
// v0.1 年代間房嘅尺寸寫死喺五處（scene-builder 地面／牆、frustum-
// layer ROOM_BOX、editor-layer 拖移夾位、main 出生位、camera-panel
// 範圍），各寫各嘅常數——室內冇事，但電車街景嗰種長 40 米嘅場景
// 連擺都擺唔入（評估文件第 2 節）。今輪改成「殼跟場景走」：場景
// JSON 選填 bounds（schema v0.2），五處一律經呢度攞數；冇填就用
// 返現行房殼常數，室內場景行為逐位不變（硬要求——全套室內回歸
// 要照舊 PASS，視錐 overshoot 0.000 嗰啲套件係把尺）。
//
// 設計決定（寫明）：
//   1. 預設房殼 = v0.1 年代嘅房殼：x −2.5..3、z −2..3、高 2.6
//      （後牆平面 z=−2、左牆平面 x=−2.5、地板邊前／右 +3、牆高
//      2.6、地面 0）——同 frustum-layer 舊 ROOM_BOX 一字不差，
//      所以冇 bounds 嗰陣視錐裁剪／淡出分組／殼框全部計返同一組數。
//   2. 有 bounds 就成盒跟場景：地面按 bounds 砌（唔起室內嗰兩幅
//      牆——室外冇牆，邊界靠 frustum 層嘅殼稜線框標示）；拖移／
//      面板／出生位嘅範圍全部由 bounds 推，唔再用室內常數。
//   3. bounds 唔合規（缺數、min≥max、maxY≤0）就當冇填、用返預設
//      ——schema 只擋到形狀（五個數齊、maxY>0），跨欄關係要呢度
//      把關；唔好靜靜用壞盒砌場景。
//   4. 鏡頭範圍（拖移／面板／複製）喺 bounds 之外再放寬一截：
//      鏡頭本來就興企出間房喺街外望入嚟（室內 CAM_LIMIT ±5.5 嘅
//      由來），街景一樣要俾機企出街段兩頭望返入嚟——放寬量 =
//      max(5.5, bounds 長邊一半)，室內有冇 bounds 都唔受呢條
//      影響（冇 bounds 行返舊 ±5.5 常數路徑）。

// 現行室內房殼（v0.1 年代五處寫死嗰組數嘅合一版，逐位照舊）
export const DEFAULT_BOUNDS = Object.freeze({
  minX: -2.5, maxX: 3, minY: 0, maxY: 2.6, minZ: -2, maxZ: 3,
});

// 場景有冇自帶（合規）bounds——「有冇填」同「填得啱唔啱」分開：
// 填咗但唔合規嗰陣 boundsOf 會跌返預設，hasCustomBounds 跟住
// boundsOf 嘅結果行，唔好俾壞盒走「有 bounds」嗰條路。
export function hasCustomBounds(data) {
  const b = data && data.bounds;
  if (!b) return false;
  const nums = [b.minX, b.maxX, b.minZ, b.maxZ, b.maxY];
  return nums.every((v) => typeof v === 'number' && Number.isFinite(v)) &&
    b.minX < b.maxX && b.minZ < b.maxZ && b.maxY > 0;
}

// 成盒邊界（連 minY=0）：冇自帶 bounds 就回傳預設房殼副本
export function boundsOf(data) {
  if (!hasCustomBounds(data)) return { ...DEFAULT_BOUNDS };
  const b = data.bounds;
  return { minX: b.minX, maxX: b.maxX, minY: 0, maxY: b.maxY, minZ: b.minZ, maxZ: b.maxZ };
}

// 實體（物件／人物）拖移同複製偏移嘅夾位範圍：
// 冇 bounds 行返舊常數 ±2.9（地面 6×6 留邊，逐位照舊）；
// 有 bounds 就用 bounds 內縮 0.1 米（唔好俾人拖到正貼界）。
export function entityDragRange(data) {
  if (!hasCustomBounds(data)) return { minX: -2.9, maxX: 2.9, minZ: -2.9, maxZ: 2.9 };
  const b = boundsOf(data);
  const m = 0.1;
  return { minX: b.minX + m, maxX: b.maxX - m, minZ: b.minZ + m, maxZ: b.maxZ - m };
}

// 鏡頭企位範圍（拖鏡頭／面板輸入／複製鏡頭共用）：
// 冇 bounds 行返舊常數 ±5.5（逐位照舊）；有 bounds 就成盒向外
// 放寬（決定 4）——鏡頭可以企出街段範圍望返入嚟。
export function cameraRange(data) {
  if (!hasCustomBounds(data)) return { minX: -5.5, maxX: 5.5, minZ: -5.5, maxZ: 5.5 };
  const b = boundsOf(data);
  const margin = Math.max(5.5, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2);
  return { minX: b.minX - margin, maxX: b.maxX + margin, minZ: b.minZ - margin, maxZ: b.maxZ + margin };
}

// 鏡頭高度範圍：冇 bounds 照舊 0.2–3.0 米；有 bounds 嗰陣上限
// 跟 bounds 高度（街景要影唐樓／高角度，3 米唔夠；但都唔好低過
// 舊上限，免得細 bounds 場景反而窄咗）。
export function cameraHeightRange(data) {
  if (!hasCustomBounds(data)) return { min: 0.2, max: 3 };
  return { min: 0.2, max: Math.max(3, boundsOf(data).maxY) };
}

// 視錐長度上限（米）：舊常數 7 係房尺度定嘅（對角都唔好射出界
// 太遠）；街口全景隔成 20 米，夾死 7 米會睇唔到覆蓋。改跟
// bounds 長邊縮放：max(7, 長邊一半)——室內長邊 5.5 → 計返 7，
// 逐位不變；40 米街 → 20，啱返全景距離嘅量級。
export function frustumLengthMax(data) {
  const b = boundsOf(data);
  return Math.max(7, Math.max(b.maxX - b.minX, b.maxZ - b.minZ) / 2);
}

// 新鏡頭出生範圍：bounds 內縮 0.3 米。冇 bounds 嗰陣計返出嚟
// 啱啱係舊 CAM_SPAWN_AREA（−2.2..2.7／−1.7..2.7），所以呢度
// 唔使分兩條路——舊行為由預設房殼數字本身保證。
export function cameraSpawnArea(data) {
  const b = boundsOf(data);
  return { minX: b.minX + 0.3, maxX: b.maxX - 0.3, minZ: b.minZ + 0.3, maxZ: b.maxZ - 0.3 };
}
