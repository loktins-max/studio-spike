// 攝影棚編輯器 — 頭戴式耳機（headphones）
//
// 職責：appearance.headphones 開咗嗰陣，俾人物戴返副頭戴式耳機
// （schema v0.2，2027-01-01；阿大追加要求：唔係齋留槽，要真戴到
// 上頭、出到圖）。Navi 招牌款：黑色耳罩＋紅色點綴（外蓋紅碟＋
// 頭帶頂紅條），尺寸跟真頭戴耳機比例（耳罩 Ø 約 10–11cm、厚
// 4cm、頭帶離髮頂約 12mm）。
//
// 做法（點解唔起 GLB）：
//   - 程序幾何即場砌（圓柱耳罩＋紅蓋碟＋軟墊圈＋橢圓頭帶弧＋
//     頭帶頂紅條），全部合併成一個 geometry、一個 vertexColors
//     材質——每位戴耳機嘅人物只 +1 draw call。
//   - 唔係 GLB 就冇雙軌問題：三級人物模型共用同一副耳機
//     代碼；fit 數字按級別揀（asset-catalog：高質級鑄造人物
//     用 HEADPHONE_FIT_CAST 實測數、精緻／輕巧用 HEADPHONE_FIT
//     ——嗰張攞兩套頭部量度嘅大嗰邊，保兩套都唔穿頭；揀數喺
//     scene-builder 經 headphoneFit() 按現行級別行）。
//   - 掛位：成副耳機係頭骨（head bone）嘅子節點，位置用頭骨
//     本地座標（fit 表）——轉頭（look_back 等姿勢郁頭骨）／
//     坐企姿勢變，耳機跟頭行，唔浮空唔穿頭。佔位人物冇骨，
//     掛 group（嗰條路喺 scene-builder，限制寫喺嗰邊）。
//   - 外觀換色（remapAppearance）唔掂呢副耳機：佢冇行哨兵色
//     系統，材質係自己一份共用 Lambert（vertexColors），砌嗰陣
//     喺 scene-builder 嗰邊係 remap 之後先掛，次序上亦唔會俾
//     換色掃到。
//
// 頭頂量度點計（寫明，唔好含糊）：耳機頭帶頂高過髮頂約 22mm
// （頭帶離髮頂 12mm＋帶身約 10mm）——即係戴咗耳機之後，人物
// 喺畫面入面嘅「頂」係耳機頂，唔係髮頂。頭頂空間（headroom）
// 量度一律以畫面可見最高點為準、即計埋耳機：緊鏡頭（例如
// ep04 H1 嗰種鎖死 8–10% 帶嘅機位）戴耳機之後頭頂空間會縮
// 嗰 22mm 折算嘅百分比，要重新鎖位，唔好當冇變。數字實測
// 見 NOTES（v0.12.0 驗收段）。
import * as THREE from '../vendor/three.module.js';
import { mergeGeometries } from '../vendor/utils/BufferGeometryUtils.js';

// 配色（Navi 招牌紅黑）：黑耳罩／頭帶、紅外蓋碟＋頭帶頂紅條、
// 深灰軟墊圈。逐隻色同人物哨兵色距離夠遠（最近：紅 (217,43,43)
// 對 top 哨兵 (217,74,74) 綠通道差 31）——雖然耳機唔經換色
// 系統， keep 住呢個距離第日就算有人將耳機幾何併入人物 GLB
// 都唔會俾 remap 誤傷。
const COLOR_BLACK = [0.09, 0.09, 0.10];
const COLOR_RED = [217 / 255, 43 / 255, 43 / 255];
const COLOR_CUSHION = [0.18, 0.18, 0.20];

// 材質全 app 共用一份（dispose 嗰陣靠節點 userData.sharedMat
// 跳過，同攝影機標記同一套規矩）；幾何就逐副砌（fit 唔同），
// 逐實例 dispose 冇問題。
let sharedMaterial = null;
function headphoneMaterial() {
  if (!sharedMaterial) {
    sharedMaterial = new THREE.MeshLambertMaterial({ vertexColors: true });
  }
  return sharedMaterial;
}

// 俾一件幾何上返單色（vertex color attribute，merge 嘅前提：
// 全部件 attributes 要齊——position／normal／uv／color）
function paint(geo, rgb) {
  const n = geo.attributes.position.count;
  const arr = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { arr[i * 3] = rgb[0]; arr[i * 3 + 1] = rgb[1]; arr[i * 3 + 2] = rgb[2]; }
  geo.setAttribute('color', new THREE.BufferAttribute(arr, 3));
  return geo;
}

// 砌一副耳機，回傳一個 Mesh（原點 = 頭中心，+Z = 人物面向）。
// fit：{ centreY, centreZ, earY, cupX, bandRx, bandRy, cupR }
// （頭骨本地座標，見 asset-catalog HEADPHONE_FIT；centreY／earY
// 係相對頭骨原點，呢度先換返做相對頭中心嚟砌）。
export function buildHeadphoneNode(fit) {
  const earDY = fit.earY - fit.centreY; // 耳位相對頭中心（負數 = 耳喺中心之下少少）
  const parts = [];
  const CUP_T = 0.04; // 耳罩厚（真頭戴耳機量級）

  for (const side of [-1, 1]) {
    // 耳罩本體：圓柱軸向 X（圓柱預設軸 Y，轉 z 90°）
    const cup = new THREE.CylinderGeometry(fit.cupR, fit.cupR * 0.94, CUP_T, 20);
    cup.rotateZ(Math.PI / 2);
    cup.translate(side * fit.cupX, earDY, 0);
    parts.push(paint(cup, COLOR_BLACK));
    // 外蓋紅碟：貼喺耳罩外側面
    const cap = new THREE.CylinderGeometry(fit.cupR * 0.62, fit.cupR * 0.62, 0.006, 16);
    cap.rotateZ(Math.PI / 2);
    cap.translate(side * (fit.cupX + CUP_T / 2 + 0.002), earDY, 0);
    parts.push(paint(cap, COLOR_RED));
    // 軟墊圈：耳罩內側面（向頭嗰面）嘅環
    const cushion = new THREE.TorusGeometry(fit.cupR * 0.78, 0.009, 8, 20);
    cushion.rotateY(Math.PI / 2); // 環面由向 Z 轉做向 X
    cushion.translate(side * (fit.cupX - CUP_T / 2 - 0.002), earDY, 0);
    parts.push(paint(cushion, COLOR_CUSHION));
  }

  // 頭帶：半圓 torus（半徑 1）非均勻縮放做橢圓弧——x 跟耳罩外
  // 緣、y 清開髮頂；管徑跟住縮放後約 10mm。弧由 +X 軸逆時針
  // 上半圈（0..π），兩端落喺 (±bandRx, 0)，啱啱喺耳罩頂外側。
  const band = new THREE.TorusGeometry(1, 0.075, 8, 28, Math.PI);
  band.scale(fit.bandRx, fit.bandRy, fit.bandRx);
  parts.push(paint(band, COLOR_BLACK));
  // 頭帶頂紅條：細盒貼喺弧頂（Navi 款嘅紅點綴）
  const stripe = new THREE.BoxGeometry(0.055, 0.006, 0.026);
  stripe.translate(0, fit.bandRy + 0.075 * fit.bandRy * 0.7, 0);
  parts.push(paint(stripe, COLOR_RED));

  const geo = mergeGeometries(parts);
  parts.forEach((g) => g.dispose());
  const mesh = new THREE.Mesh(geo, headphoneMaterial());
  mesh.position.set(0, fit.centreY, fit.centreZ);
  mesh.userData.headphones = true;  // 測試／診斷認件用
  mesh.userData.sharedMat = true;   // 材質共用：disposeSceneGraph 跳過（幾何照 dispose）
  mesh.frustumCulled = false;       // 跟頭骨郁，包圍球唔好誤殺（同持物道具同一處理）
  return mesh;
}
