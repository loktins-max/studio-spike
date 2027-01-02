// 攝影棚編輯器 — 編輯層（editor-layer）
//
// 職責：喺 3D 畫面上面「揀邊件、拖去邊」呢一層互動——
//   揀選：點中場景物件／人物（raycast），揀中標示三樣齊（地面光環＋
//     材質亮邊＋名牌），唔靠齋變色（mobile_app_ux 規矩）；點空地取消。
//   拖移：拖拽喺水平面（用物件本身 y 高度嗰層平面，窗呢類掛牆物件
//     先唔會俾人拖到貼地）移動 x／z，y 永遠跟返資料原值。拖嗰陣
//     直接郁 Three 節點出即時反應，鬆手先經 onMoveCommit 交返主程式
//     寫入場景資料——驗證／undo／自動儲存全部喺嗰邊做，呢層唔掂真源。
//   旋轉預覽：滑桿郁嗰陣直接轉節點（rotateLive），鬆手先 commit。
//   鏡頭揀選／拖移（階段 2 第五塊）：攝影機標記都俾揀俾拖——同實體
//     揀選互斥（揀咗鏡頭就冇實體揀選，反之亦然），共用同一隻光環＋
//     名牌。拖鏡頭只郁 x／z（平面跟返鏡頭自己高度），高度 y 由鏡頭
//     面板滑桿改，唔喺拖移度混埋。落實一樣係鬆手先經 callback 交返
//     主程式行唯一通路，呢層唔掂真源。
//
// 同 orbit 嘅分工（點樣唔打架，NOTES 有記）：
//   鏡頭層 pointerdown 嗰陣會先經 claimPointer 問呢層——落點喺物件
//   身上就「認領」嗰隻手指，鏡頭層唔攞嚟 orbit，拖移歸呢層；落點
//   係空地就歸鏡頭層 orbit，而呢層只記低做「輕點候選」，鬆手嗰陣
//   郁動少過門檻先當輕點空地 → 取消揀選（拖空地轉鏡頭唔會誤取消）。
//   第二隻手指落嚟（捏合）嗰陣鏡頭層會嗌 cancelDrag，進行中嘅拖移
//   即刻取消兼還原節點位置——捏合永遠歸鏡頭，冇兩指扭轉呢回事。
//
// 編輯只喺自由視角生效：攝影機視角係「睇人哋部機」嘅模式，
// 嗰陣 claimPointer 一律放行俾鏡頭層，唔揀唔拖（UX 模式紀律）。
//
// 效能：光環係一個常駐 mesh（揀中先顯示，+1 draw call，總數 23 ≤25）；
// 亮邊係改現有材質 emissive，零額外 draw calls。按需渲染照舊——
// 拖移／旋轉期間每個 pointermove 都標 dirty，靜止就唔畫。
import * as THREE from '../vendor/three.module.js';
import { rotY } from './scene-builder.js';
import { ASSET_SIZE, CHARACTER_HEIGHT } from './asset-catalog.js';
import { entityDragRange, cameraRange } from './scene-bounds.js';
import { noteEvent } from './diagnostics.js';

const TAP_SLOP_PX = 6;    // 鬆手嗰陣郁動少過呢個距離當輕點，唔當拖移
// 拖移夾位（v0.2 使能輪起跟場景 bounds 走，scene-bounds.js）：
// 冇 bounds 嗰陣 entityDragRange／cameraRange 回返舊常數——實體
// ±2.9（地面 6×6 米留邊）、鏡頭 ±5.5（俾企出間房喺街外望入嚟），
// 逐位照舊；有 bounds 就跟場景盒（實體入縮 0.1、鏡頭向外放寬）。
const HIGHLIGHT_EMISSIVE = 0x7a3c0d; // 揀中亮邊：深橙（同 accent 橙同系，又唔會遮晒原色）
const RING_COLOR = 0xd97b29;         // 地面光環：同 app accent 橙一致

// deps：
//   canvas（raycast 座標基準＋收 pointer 事件）
//   threeScene（光環要掛喺場景根，唔好掛入場景組——換場景嗰陣會俾 dispose 清走）
//   labelEl（名牌 DOM 元素）
//   getCamera()（名牌投影要用目前渲染緊嗰部鏡頭）
//   isEditViewActive()（係咪自由視角——唔係就唔編輯）
//   onDirty()（畫面有變 → 通知渲染層）
//   onSelectChange(idOrNull)（實體揀選變咗，俾主程式同步面板）
//   onMoveCommit(id, x, z)（拖移鬆手：交返主程式寫入資料；回傳 Promise<boolean>，
//     失敗嗰陣主程式會 rebuild 還原畫面，呢層唔使自己還原）
//   onCameraSelectChange(idOrNull)（鏡頭揀選變咗，俾主程式同步鏡頭面板）
//   onCameraMoveCommit(id, x, z)（鏡頭拖移鬆手：同 onMoveCommit 同一條路，
//     y 唔喺度郁——高度係面板滑桿嘅事）
export function createEditorLayer(deps) {
  const { canvas, threeScene, labelEl } = deps;
  const raycaster = new THREE.Raycaster();
  const ndc = new THREE.Vector2();

  let sceneData = null;        // 目前場景 JSON（查實體／鏡頭資料用，唯讀）
  let entityNodes = new Map(); // id → Three 節點（只含物件＋人物，唔含攝影機標記）
  let cameraNodes = new Map(); // id → Three 節點（攝影機標記，同實體分開裝）
  let selectedId = null;
  let selectedCameraId = null; // 鏡頭揀選：同 selectedId 互斥，唔會同時有值
  let highlightedMats = [];    // 俾亮邊改過 emissive 嘅材質（連原值），取消揀選嗰陣還原
  let captureHiddenNodes = []; // 出圖嗰陣俾 hideSelectionVisuals 收起咗嘅 editorOnly
                               // 指示物（面向箭頭），showSelectionVisuals 照單還原

  // ---------- 地面光環（常駐一個，揀中先顯示） ----------
  // 材質唔好用 DoubleSide：three r160 對「雙面＋透明」嘅物件會分
  // 正／背面行兩遍渲染（實測 +2 draw calls／雙倍三角形），光環齋喺
  // 地面俾人由上面望，FrontSide 夠用，成本 1 call／80 三角形。
  const ring = new THREE.Mesh(
    new THREE.RingGeometry(0.86, 1, 40),
    new THREE.MeshBasicMaterial({ color: RING_COLOR, transparent: true, opacity: 0.9, depthWrite: false }),
  );
  ring.rotation.x = -Math.PI / 2;
  ring.position.y = 0.025; // 啱啱高過地毯面（0.02），唔好打架閃爍
  ring.visible = false;
  threeScene.add(ring);

  // ---------- 實體查表 ----------
  function entityOf(id) {
    if (!sceneData || !id) return null;
    const obj = (sceneData.objects || []).find((o) => o.id === id);
    if (obj) return { kind: 'object', data: obj };
    const ch = (sceneData.characters || []).find((c) => c.id === id);
    if (ch) return { kind: 'character', data: ch };
    return null;
  }
  function isLocked(id) {
    const ent = entityOf(id);
    return !!(ent && ent.data.locked);
  }
  // 鏡頭查表：回傳場景 JSON 入面嗰部機嘅資料（唯讀），冇就 null
  function cameraOf(id) {
    if (!sceneData || !id) return null;
    return (sceneData.cameras || []).find((c) => c.id === id) || null;
  }
  // 光環半徑：物件跟佔位尺寸闊／深較大嗰邊，人物用固定腳下半徑。
  // scaleOverride 係縮放滑桿預覽嗰陣用（資料未寫入，半徑要跟預覽值行）
  function footprintRadius(ent, scaleOverride) {
    if (ent.kind === 'character') return 0.34;
    const size = ASSET_SIZE[ent.data.assetId] || { w: 0.5, d: 0.5 };
    return Math.max(size.w, size.d) / 2 * (scaleOverride ?? ent.data.scale ?? 1);
  }
  // 名牌企喺實體頭頂：物件用全高，人物用身高
  function topHeight(ent) {
    if (ent.kind === 'character') {
      return (CHARACTER_HEIGHT[ent.data.base] || 1.7) * (ent.data.heightScale || 1);
    }
    const size = ASSET_SIZE[ent.data.assetId] || { h: 0.5 };
    return size.centerY ? size.h / 2 : size.h * (ent.data.scale || 1);
  }

  // ---------- 揀中標示（光環＋亮邊＋名牌） ----------
  // 光環擺位憑證（查修輪十，Draya 選取圈錯位回報嘅結構性修法）：
  // 光環嘅位置／大細只有 refreshSelectionVisual（同拖移／縮放
  // 預覽嗰幾條跟節點行嘅路）先准寫；但 updateOverlay 每幀都會
  // 按揀選狀態將光環 visible=true——佢唔擺位。兩者之間只要有
  // 任何一條路令「揀選／節點表」變咗而擺位未跟（或者擺位嗰陣
  // 用嘅節點已經唔係而家嗰個），updateOverlay 就會將一隻停喺
  // 舊位（最壞係出廠預設位）嘅光環顯示出嚟——呢個正正係
  // 「大橙圈喺錯嘅地面位、draw calls 多咗 1」嗰個病徵形狀。
  // 我哋兩輪深序列＋輪十 300 步模糊測試都重現唔到實例，但
  // 結構上嘅窿喺度：修法係俾擺位留憑證——refreshSelectionVisual
  // 每次擺位記低 {kind, id, node}；updateOverlay 顯示光環之前
  // 要核對憑證同而家嘅揀選＋節點表係同一個節點先准顯示，
  // 對唔上就收起兼喺診斷提示記錄留痕（下次真機再現，報告
  // 會自己講返發生咩事，唔使再靠估）。
  let ringPlacedFor = null; // { kind: 'camera'|'entity', id, node } | null
  let ringGateTripped = false; // 憑證唔對而收起嗰陣，留痕一次就夠（逐幀唔好洗版）
  function ringGateOk(kind, id, node) {
    const ok = !!ringPlacedFor && ringPlacedFor.kind === kind &&
      ringPlacedFor.id === id && ringPlacedFor.node === node;
    if (!ok && !ringGateTripped) {
      ringGateTripped = true;
      noteEvent('選取圈憑證唔對（' + kind + '：' + id + '）——光環已收起，冇顯示喺未擺位嘅位置');
    }
    if (ok) ringGateTripped = false;
    return ok;
  }
  function clearHighlight() {
    highlightedMats.forEach(({ mat, emissive }) => mat.emissive.setHex(emissive));
    highlightedMats = [];
  }
  function applyHighlight(node) {
    clearHighlight();
    node.traverse((child) => {
      if (!child.isMesh) return;
      // GLB 範本共用材質唔好改 emissive：一改會全場同款素材一齊著燈，
      // 而且 dispose 唔到就冇得乾淨還原。嗰啲實體靠光環＋名牌標示
      // （三樣標示中嘅兩樣），唔靠亮邊。
      if (child.userData.sharedMat) return;
      const mats = Array.isArray(child.material) ? child.material : [child.material];
      mats.forEach((mat) => {
        // MeshBasicMaterial（人物面向箭頭嗰類）冇 emissive，跳過唔好硬改
        if (mat && mat.emissive && !highlightedMats.some((h) => h.mat === mat)) {
          highlightedMats.push({ mat, emissive: mat.emissive.getHex() });
          mat.emissive.setHex(HIGHLIGHT_EMISSIVE);
        }
      });
    });
  }
  function refreshSelectionVisual() {
    // 鏡頭揀選行先（同實體互斥，唔會兩邊同時有值）：光環落喺標記
    // 腳下（地面），半徑固定；名牌寫鏡頭名。標記材質係共用嘅，
    // applyHighlight 會自己跳過 sharedMat，所以鏡頭冇亮邊，靠
    // 光環＋名牌兩樣標示（同 GLB 實體嗰個取捨一致）。
    if (selectedCameraId) {
      const camNode = cameraNodes.get(selectedCameraId);
      const cam = cameraOf(selectedCameraId);
      if (!camNode || !cam) {
        ring.visible = false;
        ringPlacedFor = null;
        labelEl.style.display = 'none';
        return;
      }
      ring.scale.setScalar(0.34 + 0.12);
      ring.position.x = camNode.position.x;
      ring.position.z = camNode.position.z;
      ringPlacedFor = { kind: 'camera', id: selectedCameraId, node: camNode };
      ring.visible = deps.isEditViewActive();
      labelEl.textContent = cam.name || cam.id;
      return;
    }
    const node = selectedId ? entityNodes.get(selectedId) : null;
    const ent = selectedId ? entityOf(selectedId) : null;
    if (!node || !ent) {
      ring.visible = false;
      ringPlacedFor = null;
      labelEl.style.display = 'none';
      return;
    }
    applyHighlight(node);
    const r = footprintRadius(ent) + 0.12;
    ring.scale.setScalar(r);
    ring.position.x = node.position.x;
    ring.position.z = node.position.z;
    ringPlacedFor = { kind: 'entity', id: selectedId, node };
    ring.visible = deps.isEditViewActive();
    labelEl.textContent = ent.data.name || ent.data.id;
  }

  function setSelection(id, { notify = true } = {}) {
    // 揀實體嗰陣鏡頭揀選要讓路（互斥）：有值先清，兼通知面板收起
    if (selectedCameraId !== null) {
      selectedCameraId = null;
      if (notify && deps.onCameraSelectChange) deps.onCameraSelectChange(null);
    }
    if (selectedId === id) { refreshSelectionVisual(); return; }
    clearHighlight();
    selectedId = id;
    refreshSelectionVisual();
    deps.onDirty();
    if (notify) deps.onSelectChange(id);
  }

  // 揀鏡頭（撳標記／入鏡頭視角／面板路徑共用）：實體揀選讓路（互斥）
  function selectCamera(id, { notify = true } = {}) {
    if (id !== null && !cameraOf(id)) id = null; // 唔存在嘅機唔好揀
    if (selectedId !== null) {
      clearHighlight();
      selectedId = null;
      if (notify) deps.onSelectChange(null);
    }
    if (selectedCameraId === id) { refreshSelectionVisual(); return; }
    selectedCameraId = id;
    refreshSelectionVisual();
    deps.onDirty();
    if (notify && deps.onCameraSelectChange) deps.onCameraSelectChange(id);
  }

  // ---------- 揀選（raycast） ----------
  function pickAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, deps.getCamera());
    const nodes = [...entityNodes.values()];
    const hits = raycaster.intersectObjects(nodes, true);
    // 兩段揀選：真幾何優先，點選代理（scene-builder 嘅隱形盒）兜底。
    // 點解要分：坐喺梳化上面嘅人物成個俾梳化個代理盒包住，齋計距離
    // 永遠梳化贏——真幾何命中（人物身體）要行先；幼身物件（座地燈）
    // 真幾何點唔中嗰陣，先至用代理盒嗰啲命中。
    for (const wantProxy of [false, true]) {
      for (const hit of hits) {
        if (!!hit.object.userData.hitProxy !== wantProxy) continue;
        // 命中嘅可能係 group 入面嘅子 mesh，要沿父鏈爬返上實體節點
        let node = hit.object;
        while (node && !entityNodes.has(node.userData.sceneId || '')) node = node.parent;
        if (node && node.userData.sceneId) return { id: node.userData.sceneId, node };
      }
    }
    return null;
  }

  // 揀鏡頭標記：同實體分開射（實體優先，喺 claimPointer 度排先後）；
  // 命中子 mesh 就沿父鏈爬返去標記 group（group 先有 sceneId）。
  function pickCameraAt(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, deps.getCamera());
    const hits = raycaster.intersectObjects([...cameraNodes.values()], true);
    for (const hit of hits) {
      let node = hit.object;
      while (node && !cameraNodes.has(node.userData.sceneId || '')) node = node.parent;
      if (node && node.userData.sceneId) return { id: node.userData.sceneId, node };
    }
    return null;
  }

  // ---------- 拖移狀態 ----------
  let drag = null;        // { pointerId, id, node, planeY, offsetX, offsetZ, startX, startY, moved }
  let camDrag = null;     // 鏡頭版拖移狀態（形狀同 drag 一樣，落實行另一條 callback）
  let tapCandidate = null; // { pointerId, x, y }：落喺空地嘅 pointerdown，等鬆手分輕點定 orbit 拖
  const dragPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const planeHit = new THREE.Vector3();

  function planePoint(clientX, clientY, planeY) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(((clientX - rect.left) / rect.width) * 2 - 1,
      -((clientY - rect.top) / rect.height) * 2 + 1);
    raycaster.setFromCamera(ndc, deps.getCamera());
    dragPlane.constant = -planeY; // 平面 y = planeY（法線 +Y，constant = -y）
    return raycaster.ray.intersectPlane(dragPlane, planeHit) ? planeHit : null;
  }

  function onWindowPointerMove(e) {
    // 實體拖同鏡頭拖共用同一套平面數學，邊個進行中就行邊個
    const active = (drag && e.pointerId === drag.pointerId) ? drag
      : (camDrag && e.pointerId === camDrag.pointerId) ? camDrag : null;
    if (!active) return;
    const p = planePoint(e.clientX, e.clientY, active.planeY);
    if (!p) return;
    if (Math.abs(e.clientX - active.startClientX) > TAP_SLOP_PX ||
        Math.abs(e.clientY - active.startClientY) > TAP_SLOP_PX) active.moved = true;
    // 只郁 x／z：y 永遠係資料原值（拖移平面本身就喺嗰個高度），唔會拖到物件離地或者沉落去
    const range = active === camDrag ? cameraRange(sceneData) : entityDragRange(sceneData); // 鏡頭企位唔受場地限制（街外望入）
    active.node.position.x = THREE.MathUtils.clamp(p.x - active.offsetX, range.minX, range.maxX);
    active.node.position.z = THREE.MathUtils.clamp(p.z - active.offsetZ, range.minZ, range.maxZ);
    ring.position.x = active.node.position.x;
    ring.position.z = active.node.position.z;
    deps.onDirty(); // 拖移期間逐個 move 標 dirty —— 按需渲染之下等於連續出幀
  }

  function onWindowPointerUp(e) {
    if (tapCandidate && e.pointerId === tapCandidate.pointerId) {
      const moved = Math.abs(e.clientX - tapCandidate.x) > TAP_SLOP_PX ||
        Math.abs(e.clientY - tapCandidate.y) > TAP_SLOP_PX;
      tapCandidate = null;
      if (!moved) setSelection(null); // 輕點空地先取消（setSelection 會連鏡頭揀選一齊清）；拖空地轉鏡頭嗰種唔好誤取消
    }
    if (camDrag && e.pointerId === camDrag.pointerId) {
      const finished = camDrag;
      camDrag = null;
      if (finished.moved && deps.onCameraMoveCommit) {
        deps.onCameraMoveCommit(finished.id, finished.node.position.x, finished.node.position.z);
      }
      deps.onDirty();
      return;
    }
    if (!drag || e.pointerId !== drag.pointerId) return;
    const finished = drag;
    drag = null;
    if (finished.moved) {
      // 鬆手先寫入資料：主程式負責驗證／套用／undo／儲存；
      // 失敗嗰陣佢會 rebuild，畫面自動還原，呢層唔使做啲乜。
      deps.onMoveCommit(finished.id, finished.node.position.x, finished.node.position.z);
    }
    deps.onDirty();
  }

  window.addEventListener('pointermove', onWindowPointerMove);
  window.addEventListener('pointerup', onWindowPointerUp);
  window.addEventListener('pointercancel', onWindowPointerUp);

  return {
    getSelectionId() { return selectedId; },
    isLocked,

    // 換場景／編輯套用之後叫：重建實體節點表；揀選嗰件仲喺資料入面
    // 就保留（隱藏咗嘅實體冇 3D 節點都要保留揀選，用家先至喺工具列
    // 撳得返「顯示返」）；真係冇咗（俾人刪咗／undo 返去冇嗰件）
    // 先自動取消揀選。
    refreshScene({ group, data }) {
      sceneData = data;
      entityNodes = new Map();
      cameraNodes = new Map();
      if (group) {
        group.children.forEach((child) => {
          // 場景組嘅直接子節點入面，有 sceneId 嘅係物件／人物／攝影機標記；
          // 攝影機標記冇 label（砌圖嗰陣冇俾），用呢樣分開裝去鏡頭表
          if (!child.userData.sceneId) return;
          if (child.userData.label) entityNodes.set(child.userData.sceneId, child);
          else if (cameraOf(child.userData.sceneId)) cameraNodes.set(child.userData.sceneId, child);
        });
      }
      clearHighlight(); // 舊節點已經 dispose 咗，唔好再掂佢哋啲材質
      if (selectedId && !entityOf(selectedId)) selectedId = null;
      if (selectedCameraId && !cameraOf(selectedCameraId)) selectedCameraId = null;
      refreshSelectionVisual();
      deps.onDirty();
    },

    // 鏡頭層 pointerdown 嗰陣問：呢隻手指係咪俾編輯層認領？
    // 認領 = 落點喺物件／人物身上（即刻揀中＋預備拖移）；唔認領 =
    // 落點空地（記低輕點候選，歸鏡頭層 orbit）或者而家唔係編輯視角。
    claimPointer(e) {
      if (!deps.isEditViewActive() || e.isPrimary === false) return false;
      const hit = pickAt(e.clientX, e.clientY);
      if (!hit) {
        // 實體冇中就試鏡頭標記（實體優先：標記細件，唔好搶咗物件嘅拖）
        const camHit = pickCameraAt(e.clientX, e.clientY);
        if (!camHit) {
          tapCandidate = { pointerId: e.pointerId, x: e.clientX, y: e.clientY };
          return false;
        }
        tapCandidate = null;
        selectCamera(camHit.id);
        const cam = cameraOf(camHit.id);
        const planeY = cam ? (cam.position.y || 0) : 0; // 拖移平面跟返鏡頭自己高度，標記唔會俾拖到沉落地面
        const p = planePoint(e.clientX, e.clientY, planeY);
        camDrag = {
          pointerId: e.pointerId, id: camHit.id, node: camHit.node, planeY,
          offsetX: p ? p.x - camHit.node.position.x : 0,
          offsetZ: p ? p.z - camHit.node.position.z : 0,
          startClientX: e.clientX, startClientY: e.clientY,
          startNodeX: camHit.node.position.x, startNodeZ: camHit.node.position.z,
          moved: false,
        };
        return true;
      }
      tapCandidate = null;
      setSelection(hit.id);
      if (isLocked(hit.id)) return true; // 鎖定物件：揀得嚟睇，但唔俾拖（認領咗唔好變 orbit）
      const ent = entityOf(hit.id);
      const planeY = ent ? (ent.data.position.y || 0) : 0;
      const p = planePoint(e.clientX, e.clientY, planeY);
      drag = {
        pointerId: e.pointerId, id: hit.id, node: hit.node, planeY,
        offsetX: p ? p.x - hit.node.position.x : 0,
        offsetZ: p ? p.z - hit.node.position.z : 0,
        startClientX: e.clientX, startClientY: e.clientY,
        startNodeX: hit.node.position.x, startNodeZ: hit.node.position.z,
        moved: false,
      };
      return true;
    },

    // 捏合開始（鏡頭層通知）：取消進行中嘅拖移，節點還原去拖之前嘅位。
    cancelDrag() {
      const active = drag || camDrag;
      if (!active) return;
      active.node.position.x = active.startNodeX;
      active.node.position.z = active.startNodeZ;
      ring.position.x = active.startNodeX;
      ring.position.z = active.startNodeZ;
      drag = null;
      camDrag = null;
      deps.onDirty();
    },

    // 俾面板／清單嗰邊揀選（同點 3D 同一條路）
    selectById(id) { setSelection(id); },

    // 鏡頭揀選（俾視角掣／鏡頭面板嗰邊用；同點標記同一條路）
    selectCameraById(id) { selectCamera(id); },
    getSelectedCameraId() { return selectedCameraId; },

    // 高度滑桿郁緊嗰陣嘅即時預覽：齋搬標記節點去新高度，唔寫資料
    //（鬆手先 commit）。x／z 跟返而家節點位置，唔好同拖移打架。
    cameraHeightLive(y) {
      const node = selectedCameraId ? cameraNodes.get(selectedCameraId) : null;
      if (!node) return;
      node.position.y = y;
      deps.onDirty();
    },

    // 旋轉滑桿郁緊嗰陣嘅即時預覽：直接轉節點，唔寫資料（鬆手先 commit）
    rotateLive(deg) {
      const node = selectedId ? entityNodes.get(selectedId) : null;
      if (!node) return;
      node.rotation.y = rotY(deg);
      deps.onDirty();
    },

    // 縮放滑桿郁緊嗰陣嘅即時預覽：直接縮節點＋光環跟住大細，
    // 唔寫資料（鬆手先 commit）。scale 欄只喺物件，人物唔行呢條。
    scaleLive(scale) {
      const node = selectedId ? entityNodes.get(selectedId) : null;
      const ent = selectedId ? entityOf(selectedId) : null;
      if (!node || !ent || ent.kind !== 'object') return;
      node.scale.setScalar(scale);
      ring.scale.setScalar(footprintRadius(ent, scale) + 0.12);
      deps.onDirty();
    },

    // 身高滑桿郁緊嗰陣嘅即時預覽：人物節點齋拉高／壓矮（scale.y），
    // 唔寫資料（鬆手先 commit）。跟砌圖層 buildRigCharacterNode 嘅
    // 套用方式一致（真人物本身就係 group.scale.y = heightScale）；
    // 佔位人物砌圖嗰陣係按身高計段落比例，預覽齋拉 scale.y 頭部闊度
    // 唔跟住變——預覽同落實重砌之間可能有輕微出入，落實嗰份先係真。
    // 腳下光環唔使跟：身高唔影響企位半徑。
    heightScaleLive(scale) {
      const node = selectedId ? entityNodes.get(selectedId) : null;
      const ent = selectedId ? entityOf(selectedId) : null;
      if (!node || !ent || ent.kind !== 'character') return;
      node.scale.y = scale;
      deps.onDirty();
    },

    // 出圖專用：暫時收起揀選標示（光環＋亮邊＋名牌）＋全部 editorOnly
    // 編輯指示物（人物腳邊支面向箭頭＋場景格線，scene-builder 砌嗰陣
    // 標記咗 userData.editorOnly），出完圖叫返 showSelectionVisuals 還原。
    // 靜圖輸出唔可以有編輯標示，但光環／箭頭係場景入面嘅真 mesh、
    // 亮邊係材質狀態——由擁有標示嘅呢層負責收起同還原，唔好等輸出層
    // 伸手入嚟改（佢唔知邊啲材質改過、邊啲節點係指示物）。
    // ⚠ 面向箭頭唔止揀中嗰個人物有——全場人物都有，所以要行勻全部
    // 實體節點收，唔好淨收揀中嗰個（v0.10.3 之前就係冇收呢樣，
    // 箭頭漏入晒三種出圖，Inori 補充測試捉到，查修輪三修）。
    hideSelectionVisuals() {
      ring.visible = false;
      clearHighlight();
      labelEl.style.display = 'none';
      captureHiddenNodes = [];
      // 行勻成個渲染場景收 editorOnly：面向箭頭喺實體節點入面、
      // 格線喺場景組根層（scene-builder 砌圖嗰陣標記），兩邊都係
      // 呢度一網打盡（查修輪十：格線之前唔喺實體節點入面，齋行
      // 實體表會漏咗佢——街景整合嗰陣就係咁漏入出圖）。光環唔係
      // editorOnly（上面已經收咗）、視錐組都唔係（佢哋靠視角
      // 顯隱，唔喺呢度掂）。只收「而家見到」嗰啲，還原嗰陣先唔會
      // 將本來收起嘅嘢誤開返。
      threeScene.traverse((child) => {
        if (child.userData.editorOnly && child.visible) {
          child.visible = false;
          captureHiddenNodes.push(child);
        }
      });
    },
    showSelectionVisuals() {
      captureHiddenNodes.forEach((child) => { child.visible = true; });
      captureHiddenNodes = [];
      const node = selectedId ? entityNodes.get(selectedId) : null;
      if (node) applyHighlight(node);
      deps.onDirty(); // 光環顯隱同名牌由下一幀 updateOverlay 對返
    },

    // 名牌定位：主程式每幀畫完嗌一次（updateHud 嗰條路），
    // 將揀中實體嘅頭頂位置投影返去螢幕座標擺個名牌。
    updateOverlay() {
      // 鏡頭揀選：名牌浮喺標記上面（標記本身細，+0.35 米夠位）
      if (selectedCameraId) {
        const camNode = cameraNodes.get(selectedCameraId);
        if (!camNode || !deps.isEditViewActive()) {
          labelEl.style.display = 'none';
          ring.visible = false;
          return;
        }
        // 顯示之前核對擺位憑證（見 ringPlacedFor 註）：對唔上
        // 就收起，唔好將未擺位嘅光環顯示喺舊位／預設位。
        if (!ringGateOk('camera', selectedCameraId, camNode)) {
          labelEl.style.display = 'none';
          ring.visible = false;
          return;
        }
        ring.visible = true;
        const rect = canvas.getBoundingClientRect();
        const v = new THREE.Vector3(
          camNode.position.x, camNode.position.y + 0.35, camNode.position.z);
        v.project(deps.getCamera());
        if (v.z > 1) { labelEl.style.display = 'none'; return; }
        labelEl.style.display = 'block';
        labelEl.style.left = (rect.left + (v.x * 0.5 + 0.5) * rect.width) + 'px';
        labelEl.style.top = (rect.top + (-v.y * 0.5 + 0.5) * rect.height) + 'px';
        return;
      }
      const node = selectedId ? entityNodes.get(selectedId) : null;
      const ent = selectedId ? entityOf(selectedId) : null;
      if (!node || !ent || !deps.isEditViewActive()) {
        labelEl.style.display = 'none';
        ring.visible = false;
        return;
      }
      if (!ringGateOk('entity', selectedId, node)) {
        labelEl.style.display = 'none';
        ring.visible = false;
        return;
      }
      ring.visible = true;
      const rect = canvas.getBoundingClientRect();
      const v = new THREE.Vector3(
        node.position.x, (ent.data.position.y || 0) + topHeight(ent) + 0.15, node.position.z);
      v.project(deps.getCamera());
      if (v.z > 1) { labelEl.style.display = 'none'; return; } // 喺鏡頭後面，唔好擺
      labelEl.style.display = 'block';
      labelEl.style.left = (rect.left + (v.x * 0.5 + 0.5) * rect.width) + 'px';
      labelEl.style.top = (rect.top + (-v.y * 0.5 + 0.5) * rect.height) + 'px';
    },

    // 測試／除錯用：光環擺位憑證狀態（查修輪十）——測試要核實
    // 「圈顯示嗰陣憑證一定對得上」，唔好齋睇位置事後冇事就算。
    debugRing() {
      return {
        placedFor: ringPlacedFor
          ? { kind: ringPlacedFor.kind, id: ringPlacedFor.id } : null,
        gateTripped: ringGateTripped,
        visible: ring.visible,
        position: [ring.position.x, ring.position.z],
        scale: ring.scale.x,
      };
    },

    // 測試／除錯用：將一個實體嘅中心投影去螢幕 client 座標
    // （自動測試要知撳邊個位先點中件物件，同名牌定位共用同一套投影）。
    screenPointOf(id) {
      const node = entityNodes.get(id);
      const ent = entityOf(id);
      if (!node || !ent) return null;
      const rect = canvas.getBoundingClientRect();
      const v = new THREE.Vector3(node.position.x, (ent.data.position.y || 0) + topHeight(ent) / 2, node.position.z);
      v.project(deps.getCamera());
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
      };
    },

    // 測試／除錯用：鏡頭標記中心投影去螢幕 client 座標（同 screenPointOf 同一套）
    cameraScreenPointOf(id) {
      const node = cameraNodes.get(id);
      if (!node) return null;
      const rect = canvas.getBoundingClientRect();
      const v = new THREE.Vector3(node.position.x, node.position.y + 0.05, node.position.z);
      v.project(deps.getCamera());
      return {
        x: rect.left + (v.x * 0.5 + 0.5) * rect.width,
        y: rect.top + (-v.y * 0.5 + 0.5) * rect.height,
      };
    },
  };
}
