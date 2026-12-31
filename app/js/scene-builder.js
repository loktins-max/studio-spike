// 攝影棚編輯器 — 場景砌圖層
//
// 職責：將場景 JSON（真源）砌成 Three.js 物件樹，同埋換場景嗰陣
// 將舊樹成組拆走（dispose GPU 資源）。呢層唔理渲染迴圈、唔理鏡頭、
// 唔掂 DOM——俾 scene JSON 就出物件樹，方便獨立測試同日後換素材。
//
// 座標規格跟 schema/README.md 定死嗰套：
//   單位米、y=高度（地面 0）、rotationY 0 度 = 面向 +Z、順時針增加；
//   Three.js 嘅 rotation.y 方向相反，轉換要加負號（見 rotY）。
import * as THREE from '../vendor/three.module.js';
import { GLTFLoader } from '../vendor/GLTFLoader.js';
import { clone as cloneSkinned } from '../vendor/SkeletonUtils.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';
import { ASSET_SIZE, CHARACTER_HEIGHT, OBJECT_GLB, CHARACTER_GLB, colorOf, SEATED_HEAD_ABOVE_SEAT, PLACEHOLDER_SEATED_HEAD_Y } from './asset-catalog.js';
import { remapAppearance, applyPose, POSE_PROP, attachHeldProp, DEFAULT_SEAT_Y } from './character-rig.js';

// 場景方位角（度）→ Three.js rotation.y（弧度，反號）
export const rotY = (deg) => -(deg || 0) * Math.PI / 180;
// 場景座標 {x, y, z} → Three.js Vector3（y 冇填當 0）
export const posOf = (p) => new THREE.Vector3(p.x, p.y || 0, p.z);

// ---------- GLB 範本快取 ----------
// 真素材行「範本＋clone」：GLB 抓一次、解析一次，之後每個實例 clone
// 範本（幾何／材質共用，唔重複佔 GPU）。砌圖（buildSceneGraph）係同步
// 嘅，所以套用場景之前要先 await preloadAssets() 將會用到嘅範本入晒
// 快取（scene-service 負責）；快取冇嗰件就自動跌返佔位幾何，唔會白屏。
// 範本網格會標 userData.sharedGeo／sharedMat，dispose嗰陣跳過唔好殺
// 共用資源（見 disposeSceneGraph）。
const gltfLoader = new GLTFLoader();
const templates = new Map(); // "object:<assetId>" / "character:<base>" → 範本根節點
const templateLoading = new Map(); // 同上 key → 進行中嘅 Promise，唔好重複抓
export const assetLoadErrors = []; // 載入失敗記錄（自動測試同診斷報告查呢度）

function loadTemplate(kind, id, url) {
  const key = kind + ':' + id;
  if (templates.has(key)) return Promise.resolve(true);
  if (!templateLoading.has(key)) {
    templateLoading.set(key, gltfLoader.loadAsync(url).then((gltf) => {
      gltf.scene.traverse((n) => {
        if (n.isMesh) { n.userData.sharedGeo = true; n.userData.sharedMat = true; }
      });
      templates.set(key, gltf.scene);
      return true;
    }).catch((err) => {
      // 載入失敗唔好拖垮成個場景：記低邊件出事，砌圖嗰陣嗰件用佔位
      assetLoadErrors.push(key + '：' + err.message);
      return false;
    }));
  }
  return templateLoading.get(key);
}

// 將一份場景資料會用到嘅 GLB 全部預載入快取（套用之前叫，見 scene-service）
export function preloadAssets(data) {
  const jobs = [];
  (data.objects || []).forEach((o) => {
    if (OBJECT_GLB[o.assetId]) jobs.push(loadTemplate('object', o.assetId, OBJECT_GLB[o.assetId]));
  });
  (data.characters || []).forEach((c) => {
    if (CHARACTER_GLB[c.base]) jobs.push(loadTemplate('character', c.base, CHARACTER_GLB[c.base]));
    // 持物姿勢嘅道具範本都要預載（character-rig 嘅 POSE_PROP 表）
    const prop = POSE_PROP[c.pose];
    if (prop && OBJECT_GLB[prop.assetId]) {
      jobs.push(loadTemplate('object', prop.assetId, OBJECT_GLB[prop.assetId]));
    }
  });
  return Promise.all(jobs);
}

// ---------- 單件砌圖 ----------

function buildObjectNode(obj) {
  const size = ASSET_SIZE[obj.assetId] || { w: 0.5, h: 0.5, d: 0.5, color: 0x999999 };
  const group = new THREE.Group();
  const template = templates.get('object:' + obj.assetId);
  if (template) {
    // 真 GLB：clone 範本（幾何／材質共用）。GLB 幾何本身已經貼地、
    // 置中（入庫嗰陣處理好，window 係中心原點——同 JSON 嘅 y 語義一致），
    // 所以唔使再加偏移。場景 JSON 嘅 color 欄喺真素材之下唔再生效
    // （外觀由 GLB 頂點色決定），只影響佔位路徑。
    group.add(template.clone(true));
    // 點選代理：幼身物件（座地燈枝桿、盆栽）嘅真幾何好幼，手指／滑鼠
    // 好難點中——加返個跟足 ASSET_SIZE 嘅隱形盒做 raycast 目標。
    // visible=false 嘅網格渲染層會跳過（零 draw call），但 Three.js
    // 嘅 Raycaster 照樣命中（實測：編輯測試拖得郁座地燈先算數）。
    const proxy = new THREE.Mesh(
      new THREE.BoxGeometry(size.w, size.h, size.d),
      new THREE.MeshLambertMaterial({ color: 0x000000 }),
    );
    proxy.position.y = size.centerY ? 0 : size.h / 2;
    proxy.visible = false;
    proxy.userData.hitProxy = true;
    group.add(proxy);
  } else {
    const box = new THREE.Mesh(
      new THREE.BoxGeometry(size.w, size.h, size.d),
      new THREE.MeshLambertMaterial({ color: colorOf(obj.color, size.color) }),
    );
    box.position.y = size.centerY ? 0 : size.h / 2; // window：JSON 嘅 y 已係中心高度
    group.add(box);
  }
  group.position.copy(posOf(obj.position));
  group.rotation.y = rotY(obj.rotationY);
  group.scale.setScalar(obj.scale || 1);
  group.userData.label = obj.name || obj.assetId;
  group.userData.sceneId = obj.id;
  return group;
}

// 坐姿人物嘅坐面高度（人物本地座標）：有 supportId 就查支撐物嘅 seat
// 高度（跟支撐物自己嘅位置同縮放計），冇就回傳 null，由 character-rig
// 用預設坐面。呢個係 supportId 嘅第一步實作——只計「坐喺幾高」，
// 支撐物嘅旋轉唔影響高度；人物同支撐物嘅水平對位仍然靠場景資料本身。
function seatLocalYFor(sceneData, ch) {
  if (!ch.supportId || !sceneData) return null;
  const support = (sceneData.objects || []).find((o) => o.id === ch.supportId);
  if (!support) return null;
  const seat = ASSET_SIZE[support.assetId]?.seat;
  if (seat == null) return null;
  return (support.position.y || 0) + seat * (support.scale || 1) - (ch.position.y || 0);
}

function buildCharacterNode(ch, sceneData) {
  const template = templates.get('character:' + ch.base);
  if (template) return buildRigCharacterNode(ch, sceneData, template);
  return buildPlaceholderCharacterNode(ch);
}

// 真人物：範本要用 SkeletonUtils.clone（普通 clone 唔識複製骨骼綁定）。
function buildRigCharacterNode(ch, sceneData, template) {
  const group = new THREE.Group();
  const inner = cloneSkinned(template);
  inner.traverse((n) => {
    if (!n.isMesh) return;
    // 外觀換色係逐實例嘅：幾何要自己一份（細網格，成本低），
    // 材質繼續共用（外觀活喺頂點色，唔喺材質）。
    n.geometry = n.geometry.clone();
    n.userData.sharedGeo = false;
    n.frustumCulled = false; // 蒙皮網格嘅包圍盒唔跟姿勢郁，唔好俾視錐剔除誤殺
  });
  remapAppearance(inner, ch.appearance);
  applyPose(inner, ch.pose, { seatLocalY: seatLocalYFor(sceneData, ch) });
  // 持物姿勢：道具範本 clone 一份掛上手骨（範本幾何／材質共用，
  // dispose 規則同物件範本一樣；每件道具 +1 draw call）
  const propSpec = POSE_PROP[ch.pose];
  if (propSpec) {
    const propTemplate = templates.get('object:' + propSpec.assetId);
    if (propTemplate) attachHeldProp(inner, ch.pose, propTemplate.clone(true));
  }
  group.add(inner);
  group.add(buildFacingArrow());
  group.position.copy(posOf(ch.position));
  group.rotation.y = rotY(ch.rotationY);
  if (ch.heightScale && ch.heightScale !== 1) group.scale.y = ch.heightScale;
  group.userData.label = ch.name || ch.base;
  group.userData.sceneId = ch.id;
  return group;
}

// 面向指示箭頭（地面圓錐指向 +Z = 人物面向）：真人物同佔位人物共用。
// 呢支箭係編輯指示物，唔係人物模型嘅一部分：標記 userData.editorOnly，
// 出圖擷取嗰陣編輯層會收起（hideSelectionVisuals），唔好漏入乾淨圖
// （Inori 補充測試 v0.10.2 回報：乾淨圖人物腳邊有黃色箭嘴，查修輪三修）。
function buildFacingArrow() {
  const arrow = new THREE.Mesh(
    new THREE.ConeGeometry(0.09, 0.32, 4),
    new THREE.MeshBasicMaterial({ color: 0xffd23f }),
  );
  arrow.rotation.x = Math.PI / 2;
  arrow.position.set(0, 0.03, 0.42);
  arrow.userData.editorOnly = true;
  return arrow;
}

function buildPlaceholderCharacterNode(ch) {
  const height = (CHARACTER_HEIGHT[ch.base] || 1.7) * (ch.heightScale || 1);
  const group = new THREE.Group();
  const topMat = new THREE.MeshLambertMaterial({ color: colorOf(ch.appearance?.topColor, 0x3f7ad9) });
  const bottomMat = new THREE.MeshLambertMaterial({ color: colorOf(ch.appearance?.bottomColor, 0x44484f) });
  const skinMat = new THREE.MeshLambertMaterial({ color: 0xe8c39a });
  if (ch.pose === 'sit') {
    // 坐姿佔位：patpat 喺 0.45 米坐面高度 + 上身 + 頭，大髀向前一嚿
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.55, 10), topMat);
    torso.position.y = 0.45 + 0.28;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 12, 10), skinMat);
    head.position.y = 0.45 + 0.55 + 0.16;
    const thighs = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.11, 0.38), bottomMat);
    thighs.position.set(0, 0.42, 0.22);
    group.add(torso, head, thighs);
  } else {
    const legH = height * 0.48, torsoH = height * 0.34, headR = height * 0.075;
    const legs = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.15, legH, 10), bottomMat);
    legs.position.y = legH / 2;
    const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, torsoH, 10), topMat);
    torso.position.y = legH + torsoH / 2;
    const head = new THREE.Mesh(new THREE.SphereGeometry(headR, 12, 10), skinMat);
    head.position.y = legH + torsoH + headR;
    group.add(legs, torso, head);
  }
  // 面向指示：同真人物共用同一支箭（editorOnly 標記喺 buildFacingArrow 度）
  group.add(buildFacingArrow());

  group.position.copy(posOf(ch.position));
  // 註：坐姿佔位模型本身以 0.45 米坐面高度起；同 supportId 嗰件家具嘅精確
  // 坐面對位，要等素材支撐面規格定版（schema v0.1 supportId 只記錄唔計算）先做。
  group.rotation.y = rotY(ch.rotationY);
  group.userData.label = ch.name || ch.base;
  group.userData.sceneId = ch.id;
  return group;
}

// 攝影機標記嘅幾何／材質（全場共用一份）：機身盒＋前方錐體合併做
// 一個 geometry、一個 mesh——每部機只佔 1 個 draw call。舊版係
// 盒＋錐兩個 mesh（2 calls／部），鏡頭一多就食晒預算（階段 2 第五塊
// 鏡頭編輯 UI 嗰陣計過：示範場景 2 部機合併後慳 2 calls，加機嗰陣
// 每部 +1 唔係 +2）。錐體舊版係 wireframe 線框，而家改實心
// Lambert（同機身同色）——外觀分別細，換嚟一半 draw calls，值。
// 共用資源唔可以俾 disposeSceneGraph 殺：mesh 會標 sharedGeo／
// sharedMat，嗰邊會跳過（同 GLB 範本同一套規矩）。
let markerGeometry = null;
let markerMaterial = null;
function cameraMarkerAssets() {
  if (!markerGeometry) {
    const body = new THREE.BoxGeometry(0.22, 0.15, 0.3);
    body.translate(0, 0.05, 0);
    const cone = new THREE.ConeGeometry(0.16, 0.45, 4, 1, true);
    cone.rotateX(-Math.PI / 2); // 錐尖向外（+Z 方向張開）
    cone.translate(0, 0.05, 0.35);
    markerGeometry = mergeGeometries([body, cone]);
    markerMaterial = new THREE.MeshLambertMaterial({ color: 0xd97b29, side: THREE.DoubleSide });
  }
  return { geometry: markerGeometry, material: markerMaterial };
}

function buildCameraMarker(cam, targetPos) {
  const group = new THREE.Group();
  const { geometry, material } = cameraMarkerAssets();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.sharedGeo = true;  // 共用幾何：dispose 嗰陣跳過
  mesh.userData.sharedMat = true;  // 共用材質：同上
  group.add(mesh);
  group.position.copy(posOf(cam.position));
  if (targetPos) group.lookAt(targetPos.x, group.position.y, targetPos.z); // 水平對準目標
  group.userData.sceneId = cam.id;
  return group;
}

// 坐姿人物嘅瞄準高度（世界座標，要加落人物原點 y 嘅偏移）：
// 回傳「頭部中心」嘅高度偏移，等 targetId 瞄坐姿人物嗰陣預設
// 瞄頭，唔再切頭（查修輪九；Inori 提出、阿大 2026-12-31 採納）。
// 舊版一律 +0.95（約胸口位）：企姿冇事，但坐姿頭頂去到坐面
// ＋約 0.90，焦距一長／距離一近就切頭——實測（頭骨投影量法，
// 查修輪九套件）：85mm 喺 1.05 米距離瞄坐姿人物，頭頂出界
// −89.1%（成個頭喺畫面外）；50mm 中景（睡房結尾鏡 cam_1）
// 頭頂空間得 10.9%，貼近上沿、冇險切但冇餘量。修後同一量法：
// 85mm +9.23%（入 8–10% 目標帶）、睡房 cam_1 40.1%。
// （註：本輪第一版探針未刷新鏡頭逆矩陣，量過 −7.3% 嗰啲假數，
// 已用修正探針重錄基線，假數冇入任何記錄——量法見套件檔頭。）
// 真模型：坐面高度跟砌圖同一出處（supportId 查支撐物 seat、
// 冇就預設 0.45）＋頭中心高出坐面（asset-catalog
// SEATED_HEAD_ABOVE_SEAT，骨骼表推算），再乘 heightScale——
// 砌圖嗰邊 group.scale.y 就係咁縮，瞄準跟返同一套先對得返
// 畫出嚟嗰個頭。佔位人物：幾何本身寫死（頭中心 1.16、唔計
// supportId、唔食 heightScale），瞄準照跟嗰個數，唔扮精確。
export function seatedHeadAimOffsetY(sceneData, ch) {
  if (!CHARACTER_GLB[ch.base]) return PLACEHOLDER_SEATED_HEAD_Y;
  const seatLocalY = seatLocalYFor(sceneData, ch) ?? DEFAULT_SEAT_Y;
  return (seatLocalY + (SEATED_HEAD_ABOVE_SEAT[ch.base] ?? 0.78)) * (ch.heightScale || 1);
}

// 攝影機對準邊度：targetPoint（用家手動定落嘅點）行先 →
// targetId 指住嘅實體（人物跟姿勢計瞄準高度、物件用中心
// 高度）→ 場景中心。
// 優先序（查修輪九改）：targetPoint 係明確手動指定，手動永遠
// 優先過自動跟隨——舊版 targetId 行先，兩欄同場嗰陣手寫嘅
// targetPoint 會俾 targetId 遮住，改極都唔生效。app 自己嘅
// 流程唔會兩欄同場（瞄準滑桿寫入嗰陣會清走 targetId，見
// main.js commitSelectedCameraAim），翻轉只影響手寫 JSON 嗰啲
// 兩欄齊全嘅機，語義以「手動優先」為準，Inori 四點驗收 (b)。
export function resolveTarget(sceneData, cam) {
  if (cam.targetPoint) return posOf(cam.targetPoint);
  if (cam.targetId && sceneData) {
    const ent = [...sceneData.characters, ...sceneData.objects].find((x) => x.id === cam.targetId);
    if (ent) {
      const p = posOf(ent.position);
      if (ent.base) {
        p.y += ent.pose === 'sit' ? seatedHeadAimOffsetY(sceneData, ent) : 1.35;
      } else {
        p.y += (ASSET_SIZE[ent.assetId]?.h || 0.5) / 2;
      }
      return p;
    }
  }
  return new THREE.Vector3(0, 1, 0);
}

// ---------- 鏡頭瞄準角（方位／俯仰）⇄ targetPoint ----------
// 瞄準嘅真源始終係上面嗰三級（targetPoint → targetId → 預設點，
// 查修輪九起手動點行先，見 resolveTarget 註），
// 唔另立平行狀態：鏡頭面板嘅水平／垂直滑桿（查修輪六加）顯示嗰陣
// 用 aimAnglesOf 由現行瞄準點反算角度；用家改嗰陣用
// targetPointForAim 按新角度＋原距離寫返 targetPoint（寫入嗰陣
// main.js 會清走 targetId／direction，唔係俾高優先級嗰級遮住）。
// 方位角跟 schema rotationY 定義：面向向量 = (−sin θ, 0, cos θ)，
// θ 收到 (−180, 180]；俯仰角正數 = 望上、負數 = 望落。
export function aimAnglesOf(sceneData, cam) {
  const p = posOf(cam.position);
  const t = resolveTarget(sceneData, cam);
  const dx = t.x - p.x, dy = t.y - p.y, dz = t.z - p.z;
  const distance = Math.max(0.3, Math.hypot(dx, dy, dz)); // 距離下限：瞄準點同機身重疊嗰陣都唔好除出怪數
  let yawDeg = Math.atan2(-dx, dz) * 180 / Math.PI;
  if (yawDeg <= -180) yawDeg += 360;
  const pitchDeg = Math.atan2(dy, Math.hypot(dx, dz)) * 180 / Math.PI;
  return { yawDeg, pitchDeg, distance };
}

export function targetPointForAim(cam, yawDeg, pitchDeg, distance) {
  const p = posOf(cam.position);
  const yaw = yawDeg * Math.PI / 180, pitch = pitchDeg * Math.PI / 180;
  const cp = Math.cos(pitch);
  return {
    x: p.x - Math.sin(yaw) * cp * distance,
    y: p.y + Math.sin(pitch) * distance,
    z: p.z + Math.cos(yaw) * cp * distance,
  };
}

// ---------- 成個場景 ----------

// 環境預設（日／黃昏／夜＋霧）→ 背景色同燈光強度。
// 燈光本體由渲染層建立（恆常存在），呢度只係按場景設定調佢哋。
export function applyEnvironment(threeScene, env) {
  const conf = {
    day:   { bg: 0xbfd9e8, hemi: 0.85, sun: 1.0,  sunColor: 0xffffff },
    dusk:  { bg: 0xe0aa7a, hemi: 0.6,  sun: 0.7,  sunColor: 0xffb37a },
    night: { bg: 0x1c2733, hemi: 0.3,  sun: 0.25, sunColor: 0x9ab8e8 },
  }[env?.timeOfDay || 'day'];
  threeScene.background = new THREE.Color(conf.bg);
  threeScene.children.filter((x) => x.isHemisphereLight)
    .forEach((l) => { l.intensity = conf.hemi; });
  threeScene.children.filter((x) => x.isDirectionalLight)
    .forEach((l) => { l.intensity = conf.sun; l.color.setHex(conf.sunColor); });
  threeScene.fog = env?.weather === 'fog' ? new THREE.Fog(conf.bg, 9, 22) : null;
}

// 將成份場景 JSON 砌成一個 group（未加入 threeScene，俾呼叫方決定幾時換入）。
// 回傳 { group, camMarkers }：camMarkers 係攝影機標記，鏡頭層要嚟控制顯隱。
export function buildSceneGraph(sceneData) {
  const group = new THREE.Group();
  const camMarkers = [];

  // 地面：6×6 米，0.5 米格線（幫眼估距離，唔係正式場景）
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(6, 6),
    new THREE.MeshLambertMaterial({ color: 0x3d434c }),
  );
  floor.rotation.x = -Math.PI / 2;
  group.add(floor);
  const grid = new THREE.GridHelper(6, 12, 0x6a7280, 0x525963);
  grid.position.y = 0.001;
  group.add(grid);
  // 後牆＋左牆（半透明，提示室內範圍；兩幅牆共用一隻 material）
  const wallMat = new THREE.MeshLambertMaterial({
    color: 0x8a8f98, transparent: true, opacity: 0.25, side: THREE.DoubleSide,
  });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.6), wallMat);
  backWall.position.set(0, 1.3, -2);
  const leftWall = new THREE.Mesh(new THREE.PlaneGeometry(4, 2.6), wallMat);
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-2.5, 1.3, 0);
  group.add(backWall, leftWall);

  sceneData.objects.filter((o) => !o.hidden).forEach((o) => group.add(buildObjectNode(o)));
  sceneData.characters.filter((c) => !c.hidden).forEach((c) => group.add(buildCharacterNode(c, sceneData)));
  sceneData.cameras.forEach((cam) => {
    const marker = buildCameraMarker(cam, resolveTarget(sceneData, cam));
    camMarkers.push(marker);
    group.add(marker);
  });
  return { group, camMarkers };
}

// ---------- 資源釋放 ----------

// 成組拆走嗰陣，逐件 dispose geometry／material／texture，唔好漏 GPU 記憶體。
// stats 係累計計數物件 { calls, geometries, materials, textures }，
// 俾畫面讀數同自動測試核實真係有釋放（唔係齋講）。
export function disposeSceneGraph(root, stats) {
  // 同一件資源可能俾多個節點共用（例如兩幅牆共用 wallMat），用 Set 去重，
  // 唔好重複 dispose 又重複計數。
  const seenGeo = new Set(), seenMat = new Set(), seenTex = new Set();
  root.traverse((node) => {
    // GLB 範本共用嘅幾何／材質唔可以 dispose：範本快取仲要用嚟砌下一個
    // 實例，殺咗會成庫一齊爛。逐實例 clone 嘅人物幾何（sharedGeo=false）
    // 就照 dispose 返。
    if (node.geometry && !node.userData.sharedGeo && !seenGeo.has(node.geometry)) {
      seenGeo.add(node.geometry);
      node.geometry.dispose();
      stats.geometries++;
    }
    if (node.userData.sharedMat) return; // 材質共用：成組跳過（texture 同理喺範本度）
    const mats = node.material
      ? (Array.isArray(node.material) ? node.material : [node.material]) : [];
    mats.forEach((mat) => {
      if (seenMat.has(mat)) return;
      seenMat.add(mat);
      // material 掛住嘅 texture（map、normalMap 等）要另外逐件 dispose
      Object.values(mat).forEach((v) => {
        if (v && v.isTexture && !seenTex.has(v)) {
          seenTex.add(v);
          v.dispose();
          stats.textures++;
        }
      });
      mat.dispose();
      stats.materials++;
    });
  });
  stats.calls++;
}
