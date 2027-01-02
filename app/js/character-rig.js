// 攝影棚編輯器 — 人物骨骼模組（character-rig）
//
// 職責：自製人物 GLB（assets/characters/，17 條骨共用骨架）嘅兩件事——
//   1. 外觀換色：GLB 頂點色係「哨兵色」（每個身體部位一隻固定色，
//      同 tools/build_selfbuilt.py 嘅 ROLE 常量一對一），入場嗰陣按
//      場景 JSON 嘅 appearance 逐頂點換返做膚色／衫色／褲色／髮色／鞋色。
//   2. 姿勢：schema 10 個姿勢預設，全部係骨骼旋轉數據（角度），冇動畫檔。
//      逐個姿勢嘅完成度同近似位寫喺下面姿勢表註解同 NOTES，唔好當係
//      逐格動畫級數嘅姿勢。
//
// 骨名陷阱（實測）：GLTFLoader 載入嗰陣會剝走骨名入面嘅「.」
// （upperArm.R → upperArmR），所以搵骨一律用 stripName() 兩邊剝走
// 非英數字先比對；姿勢表就可以照返建模名寫（upperArm.R）。
import { colorOf } from './asset-catalog.js';

// ---------- 哨兵色（同 build_selfbuilt.py 一致，改一邊要改另一邊） ----------
const SENTINEL = {
  skin: [232, 195, 154], top: [217, 74, 74], bottom: [42, 58, 106],
  hair: [122, 74, 42], shoe: [240, 240, 240],
};
// 膚色階（appearance.skinTone 係 tone_1..tone_4，唔係色名）
const SKIN_TONE = { tone_1: 0xf6d7b8, tone_2: 0xe8c39a, tone_3: 0xc68e5e, tone_4: 0x8a5a34 };

function toRgb255(value, fallbackHex) {
  const v = colorOf(value, fallbackHex); // 色名／#hex → hex 數字或者 # 字串
  const n = typeof v === 'number' ? v : parseInt(String(v).replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

// appearance → 五個部位嘅目標色（0..255）。冇填嘅部位用返哨兵色本身，
// 即係 GLB 出廠個樣（紅衫藍褲啡髮），唔會變錯色。
export function appearanceColors(appearance) {
  const a = appearance || {};
  return {
    skin: toRgb255(SKIN_TONE[a.skinTone] ? '#' + SKIN_TONE[a.skinTone].toString(16).padStart(6, '0') : a.skinTone, 0xe8c39a),
    top: toRgb255(a.topColor, 0xd94a4a),
    bottom: toRgb255(a.bottomColor, 0x2a3a6a),
    hair: toRgb255(a.hairColor, 0x7a4a2a),
    shoe: toRgb255(a.shoeColor, 0xf0f0f0),
  };
}

// 逐頂點換色：喺邊個網格上面行都得（呼叫方負責俾一份逐實例 clone 嘅
// 幾何，唔好喺共用範本上面改——會改埋其他同基底人物）。
// 顏色 attribute 嘅值域視乎載入方式（0..255 或者 0..1），呢度自動偵測。
export function remapAppearance(root, appearance) {
  const targets = appearanceColors(appearance);
  const roles = Object.keys(SENTINEL);
  root.traverse((node) => {
    if (!node.isMesh) return;
    const attr = node.geometry?.attributes?.color;
    if (!attr) return;
    // 值域換算（實測釐清，唔好再估）：GLTFLoader 載入嘅正規化 UBYTE
    // 顏色，getX 讀出嚟係 0..1、setXYZ 要寫返 0..1（底層先係 0..255）；
    // 如果第日有 GLB 係未正規化嘅浮點顏色，getX 就會直接係 0..255。
    // 所以：成個 attribute 抽樣搵最大值，≤1.5 當正規化（讀寫都 ÷/× 255
    // 換返去 0..255 空間比對），>1.5 就原值域。抽樣唔可以齋睇頭段——
    // 人物幾何頭段係深色褲，抽唔到亮色頂點會誤判（第一版死喺呢度）。
    let max = 0;
    const step = Math.max(1, Math.floor(attr.count / 512));
    for (let i = 0; i < attr.count; i += step) {
      max = Math.max(max, attr.getX(i), attr.getY(i), attr.getZ(i));
    }
    const factor = max > 1.5 ? 1 : 255;
    for (let i = 0; i < attr.count; i++) {
      const r = attr.getX(i) * factor, g = attr.getY(i) * factor, b = attr.getZ(i) * factor;
      for (const role of roles) {
        const s = SENTINEL[role];
        if (Math.abs(r - s[0]) <= 6 && Math.abs(g - s[1]) <= 6 && Math.abs(b - s[2]) <= 6) {
          const t = targets[role];
          attr.setXYZ(i, t[0] / factor, t[1] / factor, t[2] / factor);
          break;
        }
      }
    }
    attr.needsUpdate = true;
  });
}

// ---------- 骨骼查表 ----------
const stripName = (s) => String(s).replace(/[^a-zA-Z0-9]/g, '');
const boneCache = new WeakMap(); // root → Map(stripName → { bone, bindY })

function collectBones(root) {
  let entry = boneCache.get(root);
  if (entry) return entry;
  entry = new Map();
  root.traverse((node) => {
    if (node.isBone) entry.set(stripName(node.name), { bone: node, bindY: node.position.y });
  });
  boneCache.set(root, entry);
  return entry;
}

// ---------- 姿勢表（角度；x=前後擺，y=扭轉，z=左右張開） ----------
// 骨骼向 -Y 伸展（手腳向下），所以 rotation.x 負數 = 向前（+Z）擺。
// 近似位（老實記低）：持物姿勢嘅道具第二批素材起真係入手（見下面
// POSE_PROP），但只掛一隻手、另一隻手係形狀近似；walk 係凍結咗嘅
// 中間步幅，唔係行走動畫。
const POSES = {
  stand: {},
  walk: {
    'thigh.L': [-25, 0, 0], 'shin.L': [10, 0, 0], 'foot.L': [8, 0, 0],
    'thigh.R': [22, 0, 0], 'shin.R': [28, 0, 0], 'foot.R': [-6, 0, 0],
    'upperArm.L': [16, 0, 0], 'upperArm.R': [-16, 0, 0], chest: [0, -4, 0],
  },
  sit: { // hips 處理見 applyPose 嘅 seat 分支
    'thigh.L': [-90, 0, 0], 'thigh.R': [-90, 0, 0],
    'shin.L': [88, 0, 0], 'shin.R': [88, 0, 0], 'foot.L': [2, 0, 0], 'foot.R': [2, 0, 0],
    'upperArm.L': [-10, 0, -4], 'upperArm.R': [-10, 0, 4],
    'forearm.L': [-14, 0, 0], 'forearm.R': [-14, 0, 0],
  },
  // 坐住睇報紙（2027-01-01，《午夜電車》Shot 2 道具批）：坐姿腿
  // ＋雙手向前攞住展開報紙（道具見 POSE_PROP sit_read）、頭微低。
  // 舊發現覆核：hold_book 唔降 hips（企姿拎書），坐住睇嘢一定要
  // 行坐姿分支——呢個姿勢同 sit／sit_sleep 一齊入 SEATED_POSE_IDS。
  sit_read: { // hips 處理見 applyPose 嘅 seat 分支（SEATED_POSE_IDS）
    'thigh.L': [-90, 0, 0], 'thigh.R': [-90, 0, 0],
    'shin.L': [88, 0, 0], 'shin.R': [88, 0, 0], 'foot.L': [2, 0, 0], 'foot.R': [2, 0, 0],
    'upperArm.L': [-42, 0, -14], 'upperArm.R': [-42, 0, 14],
    'forearm.L': [-55, 0, 0], 'forearm.R': [-55, 0, 0],
    head: [15, 0, 0], chest: [5, 0, 0],
  },
  // 坐住瞓低挨頭（2027-01-01，同批）：坐姿腿＋手臂鬆垂兩側、
  // 頭向前垂＋挨向人物左邊（head z 負數＝頭頂傾向 −X＝人物左側）、
  // 胸／腰跟住微微側彎。俾 boy 用（Shot 2 男童靠窗瞓覺），
  // 共用骨架其他基底照套得返（逐基底 QA 驗過，見 NOTES）。
  sit_sleep: { // hips 處理見 applyPose 嘅 seat 分支（SEATED_POSE_IDS）
    'thigh.L': [-90, 0, 0], 'thigh.R': [-90, 0, 0],
    'shin.L': [88, 0, 0], 'shin.R': [88, 0, 0], 'foot.L': [2, 0, 0], 'foot.R': [2, 0, 0],
    'upperArm.L': [-8, 0, -4], 'upperArm.R': [-8, 0, 4],
    'forearm.L': [-12, 0, 0], 'forearm.R': [-12, 0, 0],
    // z 符號實測（v0120 套件）：頭骨向上向量 x = −sin(z 合角)，
    // 正數先係挨向人物左邊（−X），唔好寫反
    head: [20, 0, 26], chest: [8, 0, 7], spine: [4, 0, 3],
  },
  point: {
    'upperArm.R': [-82, 0, 0], 'forearm.R': [-4, 0, 0],
    'upperArm.L': [6, 0, 0], head: [0, 10, 0],
  },
  hold_phone: {
    'upperArm.L': [-38, 0, 0], 'forearm.L': [-100, 0, 0],
    'upperArm.R': [-32, 0, 0], 'forearm.R': [-88, 0, 0], head: [14, 0, 0],
  },
  hold_book: {
    'upperArm.L': [-42, 0, 0], 'forearm.L': [-72, 0, 0],
    'upperArm.R': [-42, 0, 0], 'forearm.R': [-72, 0, 0], head: [12, 0, 0],
  },
  hold_ball: {
    'upperArm.L': [-48, 0, 8], 'forearm.L': [-58, 0, 0],
    'upperArm.R': [-48, 0, -8], 'forearm.R': [-58, 0, 0],
  },
  carry: {
    'upperArm.L': [-58, 0, 6], 'forearm.L': [-30, 0, 0],
    'upperArm.R': [-58, 0, -6], 'forearm.R': [-30, 0, 0], spine: [6, 0, 0],
  },
  look_back: { head: [0, 58, 0], chest: [0, 28, 0], spine: [0, 12, 0] },
  crouch: { // hips 處理見 applyPose 嘅 crouch 分支
    'thigh.L': [-108, 0, 0], 'thigh.R': [-108, 0, 0],
    'shin.L': [108, 0, 0], 'shin.R': [108, 0, 0],
    spine: [14, 0, 0], 'upperArm.L': [-24, 0, 0], 'upperArm.R': [-24, 0, 0],
  },
};
// 姿勢清單（順序同 schema poseId enum 一致）：編輯面板嘅姿勢預設掣
// 跟呢張表砌，唔好喺面板嗰邊自己再寫一份——加姿勢嗰陣改呢度就夠。
// 中文名只係顯示層標籤，poseId 先係資料真源入面嘅值。
// 註（2027-01-01）：sit_read／sit_sleep 兩款姿勢數據已起好＋驗好
// （POSES 表入面），但 poseId 係 schema enum 值，要等 schema v0.2
// 一次升版批次登記先入得 POSE_IDS——而家唔入，面板唔會出呢兩個掣、
// 手寫 JSON 用佢哋會俾 v0.1 驗證擋返，呢個係刻意嘅（唔好繞過驗證）。
// v0.2 落地嗰陣：schema poseId enum 尾加 sit_read、sit_sleep，
// 再將呢度 POSE_IDS 尾同步加返兩個，就齊。
export const POSE_IDS = ['stand', 'walk', 'sit', 'point', 'hold_phone',
  'hold_book', 'hold_ball', 'carry', 'look_back', 'crouch'];
export const POSE_LABEL = {
  stand: '企立', walk: '行走', sit: '坐下', point: '指示',
  hold_phone: '拎電話', hold_book: '拎書', hold_ball: '拎波',
  carry: '搬抱', look_back: '回頭', crouch: '蹲低',
  sit_read: '坐住睇報紙', sit_sleep: '坐住瞓低',
};
// 邊啲姿勢係「坐住」（applyPose 要降 hips 去坐面、鏡頭瞄準要行
// 坐姿頭高）：sit 同佢嘅坐姿衍生姿勢。scene-builder 嘅瞄準／
// 佔位砌形都查呢度，唔好各處自己寫死 'sit'。
export const SEATED_POSE_IDS = ['sit', 'sit_read', 'sit_sleep'];
export const isSeatedPose = (poseId) => SEATED_POSE_IDS.includes(poseId);

// ---------- 姿勢道具（第二批素材，2026-12-28） ----------
// 持物姿勢 → 道具 assetId＋掛邊隻手＋手骨本地偏移。道具 GLB 嘅原點
// 規格係「貼地中心」（同場景物件一致），掛手嗰陣 position 係由手骨
// 原點計、想件道具去到嘅位：偏移喺手骨本地座標（綁定姿勢下手骨軸向
// 同人物一致：-Y 沿手臂向下、+Z 向前；姿勢旋轉之後成個框跟住郁）。
// 逐件對 QA 截圖調過（render-test-stage2-assets）；每件道具 = +1 draw
// call（獨立網格掛喺骨上，冇得同人物合併）。
export const POSE_PROP = {
  // 電話：右手拎住、屏幕面向上前方（向住塊面），x 偏向身體中線
  hold_phone: { assetId: 'phone', hand: 'hand.R', position: [-0.055, -0.05, 0.045], rotation: [-55, 0, 0] },
  // 書：左手托住書脊，書面微微向前傾；書原點喺底中心，y 偏移計埋書高
  hold_book: { assetId: 'book', hand: 'hand.L', position: [0.10, -0.17, 0.05], rotation: [-30, 0, 0] },
  // 波：右手托波心，波原點喺底——偏移要扣返半徑先令波心對正手掌
  hold_ball: { assetId: 'ball', hand: 'hand.R', position: [-0.10, -0.13, 0.03], rotation: [0, 0, 0] },
  // 紙箱：右手掛住箱頂近身一側，箱身垂喺身前；箱高 0.56，y 偏移令箱頂貼手
  carry: { assetId: 'cardboard_box', hand: 'hand.R', position: [-0.135, -0.50, 0.05], rotation: [0, 0, 0] },
  // 報紙：左手攞住展開報紙（原點喺底邊中點），偏移令報紙置中
  // 身前、底邊近膝頭，兩手落喺下角附近。newspaper 係待入庫資產
  // （檔案喺 assets-pending/）——assetId 要等 schema v0.2 登記；
  // 呢條記錄而家喺 app 入面唔會被觸發（sit_read 本身未入
  // POSE_IDS／schema），v0.2 落地先一齊生效。偏移逐 QA 截圖調過
  // （render-test-v0120-props）。
  sit_read: { assetId: 'newspaper', hand: 'hand.L', position: [0.30, -0.28, 0.08], rotation: [-22, 0, 0] },
};

// 將一件道具節點掛上對應手骨（scene-builder 載好範本、clone 完先叫）。
// 冇道具嘅姿勢／搵唔到手骨就回傳 false，人物照常企，唔好成個場景死。
export function attachHeldProp(root, poseId, propNode) {
  const spec = POSE_PROP[poseId];
  if (!spec || !propNode) return false;
  const hit = collectBones(root).get(stripName(spec.hand));
  if (!hit) return false;
  propNode.position.set(...spec.position);
  propNode.rotation.set(...spec.rotation.map((d) => d * DEG));
  propNode.userData.heldProp = spec.assetId;
  propNode.traverse((n) => { if (n.isMesh) n.frustumCulled = false; });
  hit.bone.add(propNode);
  return true;
}

const DEG = Math.PI / 180;
// 坐姿預設坐面高度（冇 supportId 嗰陣用；同標準餐椅面 0.45 米一致）
export const DEFAULT_SEAT_Y = 0.45;
// 坐姿 hips 離坐面嘅餘量（大髀厚度約數）
const SEAT_HIP_CLEARANCE = 0.07;

// 套用姿勢：先將全部骨還原去綁定姿勢，再套旋轉（唔好疊加上一次）。
// opts.seatLocalY：坐面喺人物本地座標嘅高度（由 scene-builder 按
// supportId 查支撐物 seat 高度計出嚟）；坐姿嗰陣 hips 會降到坐面＋餘量。
export function applyPose(root, poseId, opts = {}) {
  const bones = collectBones(root);
  bones.forEach(({ bone, bindY }) => {
    bone.rotation.set(0, 0, 0);
    bone.position.y = bindY;
  });
  const hips = bones.get('hips');
  if (isSeatedPose(poseId) && hips) {
    hips.bone.position.y = (opts.seatLocalY ?? DEFAULT_SEAT_Y) + SEAT_HIP_CLEARANCE;
  }
  if (poseId === 'crouch' && hips) {
    hips.bone.position.y = hips.bindY - 0.42;
  }
  const table = POSES[poseId] || POSES.stand;
  for (const [name, [x, y, z]] of Object.entries(table)) {
    const hit = bones.get(stripName(name));
    if (hit) hit.bone.rotation.set(x * DEG, y * DEG, z * DEG);
  }
}
