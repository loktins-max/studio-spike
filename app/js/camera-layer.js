// 攝影棚編輯器 — 鏡頭層
//
// 職責：兩部「眼」——自由視角（orbit 環繞睇全場）同場景攝影機（跟返
// 場景 JSON 入面每部機嘅位置／焦距／畫幅嚟睇）；視角切換；按畫幅計
// 畫布大細（layout）；安全框／三分格疊加嘅顯隱；自由視角嘅拖／捏合／
// 滾輪操作。呢層唔理場景點砌、唔理渲染器點開——佢只係決定「用邊隻眼、
// 企喺邊、望向邊」。
import * as THREE from '../vendor/three.module.js';
import { posOf, resolveTarget } from './scene-builder.js';

// 焦距（mm）→ 垂直 FOV（度）：全片幅 36×24mm；
// 直幅 9:16 當感光面旋轉咗，垂直邊用 36mm。
// 匯出俾視錐層共用：視錐形狀必須同呢部機真出圖嗰陣嘅視場角一致，
// 唔好兩邊各寫一份公式，改焦距換算嗰陣一齊跟。
export function fovFromFocal(focalMm, aspectRatio) {
  const vMm = aspectRatio === '9:16' ? 36 : 24;
  return 2 * Math.atan((vMm / 2) / focalMm) * 180 / Math.PI;
}
export function aspectOf(ratio) {
  const [w, h] = (ratio || '16:9').split(':').map(Number);
  return w / h;
}

// deps：stageEl（畫布容器）、safeFrameEl／gridLinesEl（疊加框）、
// onDirty（畫面有變 → 通知渲染層標 dirty）、onViewApplied（可選——
// 每次 getRenderCamera 定好今幀用邊隻眼之後嗌一次，俾視錐層嗰類
// 「跟視角顯隱」嘅輔助顯示同步；主迴圈同出圖擷取都經呢度，唔漏）
export function createCameraLayer({ stageEl, safeFrameEl, gridLinesEl, onDirty, onViewApplied }) {
  const editorCam = new THREE.PerspectiveCamera(50, 1, 0.1, 100); // 自由視角
  const shotCam = new THREE.PerspectiveCamera(35, 1, 0.1, 100);   // 場景攝影機（切換時設定焦距）
  let sceneData = null;        // 目前場景 JSON（查攝影機設定用）
  let camMarkers = [];         // 攝影機標記（只喺自由視角顯示）
  let activeView = 'free';     // 'free' 或攝影機 id
  let lastShotId = null;       // 最近入過去睇嗰部攝影機（視錐高亮跟佢）

  // 自由視角 orbit（自己寫，唔使 OrbitControls 額外模組）：球面座標圍住 target
  const orbit = { target: new THREE.Vector3(0, 0.8, 0), radius: 6.5, theta: 0.6, phi: 1.05 };
  function applyOrbit() {
    const { target, radius, theta, phi } = orbit;
    editorCam.position.set(
      target.x + radius * Math.sin(phi) * Math.sin(theta),
      target.y + radius * Math.cos(phi),
      target.z + radius * Math.sin(phi) * Math.cos(theta),
    );
    editorCam.lookAt(target);
  }

  function activeShot() {
    return sceneData?.cameras.find((c) => c.id === activeView) || null;
  }

  return {
    editorCam,
    shotCam,
    // 換場景嗰陣叫：鏡頭層要知新場景嘅攝影機清單同標記
    setScene(data, markers) {
      sceneData = data;
      camMarkers = markers || [];
      if (activeView !== 'free' && !activeShot()) activeView = 'free'; // 舊鏡頭唔喺新場景就返自由視角
    },
    getActiveView() { return activeView; },
    getLastShotId() { return lastShotId; },
    setView(view) {
      activeView = view;
      if (view !== 'free') lastShotId = view; // 記低最近睇過邊部（視錐高亮用）
      onDirty();
    },
    // 按目前視角計畫布大細：攝影機視角要跟返嗰部機嘅畫幅，
    // 自由視角用盡可用空間。回傳 { w, h } 俾呼叫方 set 落 renderer。
    layout(availW, availH) {
      let w = availW, h = availH;
      const shot = activeView !== 'free' ? activeShot() : null;
      if (shot) {
        const a = aspectOf(shot.aspectRatio);
        if (availW / availH > a) w = Math.floor(availH * a); else h = Math.floor(availW / a);
      }
      stageEl.style.width = w + 'px';
      stageEl.style.height = h + 'px';
      const cam = shot ? shotCam : editorCam;
      cam.aspect = w / h;
      cam.updateProjectionMatrix();
      // 安全框／格線只喺攝影機視角出現，跟返嗰部機自己嘅開關
      safeFrameEl.style.display = shot && shot.safeFrame ? 'block' : 'none';
      gridLinesEl.style.display = shot && shot.gridLines ? 'block' : 'none';
      onDirty();
      return { w, h };
    },
    // 渲染層每幀問：「今幀用邊隻眼？」——順手設定好位置／朝向／焦距，
    // 同埋攝影機標記嘅顯隱（入咗鏡頭視角唔好見到自己部機）。
    getRenderCamera() {
      camMarkers.forEach((m) => { m.visible = activeView === 'free'; });
      const shot = activeView !== 'free' ? activeShot() : null;
      let cam;
      if (!shot) {
        applyOrbit();
        cam = editorCam;
      } else {
        shotCam.position.copy(posOf(shot.position));
        shotCam.lookAt(resolveTarget(sceneData, shot));
        shotCam.fov = fovFromFocal(shot.focalLengthMm || 35, shot.aspectRatio);
        shotCam.aspect = aspectOf(shot.aspectRatio);
        shotCam.updateProjectionMatrix();
        cam = shotCam;
      }
      // 跟視角顯隱嘅輔助顯示（視錐層）喺呢度同步：主迴圈每一幀、
      // 出圖擷取每一次都會經呢度，視角一轉就即刻跟，唔會漏出圖嗰陣
      if (onViewApplied) onViewApplied(activeView);
      return cam;
    },
    // 自由視角操作：拖=轉、雙指捏合=縮放、滾輪=縮放。
    // 攝影機視角嗰陣唔郁（睇緊人哋部機，唔好亂改人哋企位）；
    // 冇雙指扭轉轉物件嗰種手勢（項目 UX 規矩）。
    //
    // hooks（編輯層同 orbit 嘅分工，mobile_app_ux 模式紀律）：
    //   claimPointer(e)：pointerdown 嗰陣先問編輯層——落點喺物件身上
    //     就由編輯層認領嗰隻手指（claimed），呢層唔好攞嚟 orbit，
    //     唔係就會「想搬物件點知轉咗鏡頭」。認領係逐隻手指計嘅。
    //   onPinchStart()：第二隻手指落嚟、捏合開始嗰陣通知編輯層，
    //     等佢即刻取消進行中嘅物件拖移——捏合永遠歸鏡頭。
    attachControls(canvas, hooks = {}) {
      const pointers = new Map();
      let pinchDist = 0;
      canvas.addEventListener('pointerdown', (e) => {
        const claimed = hooks.claimPointer ? hooks.claimPointer(e) === true : false;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, claimed });
        canvas.setPointerCapture(e.pointerId);
        if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          pinchDist = Math.hypot(a.x - b.x, a.y - b.y);
          if (hooks.onPinchStart) hooks.onPinchStart();
        }
      });
      canvas.addEventListener('pointermove', (e) => {
        if (!pointers.has(e.pointerId)) return;
        const prev = pointers.get(e.pointerId);
        const dx = e.clientX - prev.x, dy = e.clientY - prev.y;
        pointers.set(e.pointerId, { x: e.clientX, y: e.clientY, claimed: prev.claimed });
        if (activeView !== 'free') return;
        if (pointers.size === 1) {
          if (prev.claimed) return; // 呢隻手指俾編輯層認領咗嚟拖物件，唔好 orbit
          orbit.theta -= dx * 0.005;
          orbit.phi = THREE.MathUtils.clamp(orbit.phi - dy * 0.005, 0.15, 1.5);
          onDirty();
        } else if (pointers.size === 2) {
          const [a, b] = [...pointers.values()];
          const d = Math.hypot(a.x - b.x, a.y - b.y);
          if (pinchDist > 0) {
            orbit.radius = THREE.MathUtils.clamp(orbit.radius * pinchDist / d, 2, 15);
            onDirty();
          }
          pinchDist = d;
        }
      });
      const endPointer = (e) => { pointers.delete(e.pointerId); };
      canvas.addEventListener('pointerup', endPointer);
      canvas.addEventListener('pointercancel', endPointer);
      canvas.addEventListener('wheel', (e) => {
        e.preventDefault();
        if (activeView !== 'free') return;
        orbit.radius = THREE.MathUtils.clamp(orbit.radius * (1 + e.deltaY * 0.001), 2, 15);
        onDirty();
      }, { passive: false });
    },
  };
}
