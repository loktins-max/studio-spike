// 攝影棚編輯器 — 渲染層
//
// 職責：WebGL renderer 嘅建立（先探測、失敗出清楚錯誤）、燈光底盤、
// 按需渲染迴圈、WebGL context 丟失／恢復處理、效能讀數。
// 呢層唔知場景入面有咩、唔知用邊部鏡頭——每幀畫咩由呼叫方經
// drawFrame 回調決定（回調回傳要用嘅 camera，呢層負責 render）。
//
// 效能預算（項目定落，唔准改）：draw calls 分級（≤25 流暢保證、
// 26–40 密場景黃級、過 40 先算超預算紅級——阿大 2026-12-30 拍板
// 嘅分級顯示，HUD 跟呢套，見 main.js updateHud）、pixelRatio 上限 2、
// 按需渲染（冇嘢變就唔畫，唔好開全速迴圈食電）。
import * as THREE from '../vendor/three.module.js';

export const BUDGET = {
  drawCalls: 25,       // draw calls 流暢保證線（綠級上限）
  drawCallsDense: 40,  // 密場景黃級上限；過呢條先係超預算（紅級）
  triangles: 25000,    // 場景三角形上限
  pixelRatioCap: 2,    // pixel ratio 上限
};

// 建立渲染層。WebGL 唔得嗰陣會 throw 一個講得明嘅 Error，
// 由呼叫方顯示俾用家（唔好喺呢層靜靜死——階段 0 黑屏事件嘅教訓）。
export function createRenderLayer(stageEl) {
  // ---- WebGL 探測：先用臨時 canvas 試攞 context，唔得就即刻出聲 ----
  let glInfo = '未取得';
  const probeCanvas = document.createElement('canvas');
  const probeCtx = probeCanvas.getContext('webgl2') || probeCanvas.getContext('webgl');
  if (!probeCtx) throw new Error('呢部裝置／瀏覽器攞唔到 WebGL context（webgl2／webgl 都冇）');
  const loseExt = probeCtx.getExtension('WEBGL_lose_context');
  if (loseExt) loseExt.loseContext(); // 即刻放返探測用 context，唔好佔住裝置配額

  const renderer = new THREE.WebGLRenderer({ antialias: true });
  try {
    const gl = renderer.getContext();
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    const vendor = dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR);
    const rend = dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER);
    glInfo = '版本 ' + gl.getParameter(gl.VERSION) + '；供應商 ' + vendor + '；渲染器 ' + rend;
  } catch { glInfo = '取得失敗'; }
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, BUDGET.pixelRatioCap));
  stageEl.prepend(renderer.domElement);

  // ---- 場景同燈光底盤（燈光恆常存在，強度由 scene-builder 按環境預設調） ----
  const threeScene = new THREE.Scene();
  threeScene.add(new THREE.HemisphereLight(0xffffff, 0x444455, 0.85));
  const sun = new THREE.DirectionalLight(0xffffff, 1.0);
  sun.position.set(3, 5, 2);
  threeScene.add(sun);

  // ---- 按需渲染迴圈 ----
  let dirty = true;               // 有嘢變先畫；開頭 true 保證第一幀
  let drawFrame = null;           // 呼叫方俾嘅回調：回傳今幀用邊部 camera
  let afterRender = null;         // 每畫完一幀嘅回調（例如更新 HUD）
  let firstFrameDone = false;

  // 幀時間戳（畫質自動降級用，查修輪十）：齋記最近 240 幀嘅
  // 渲染時刻。按需渲染之下，靜止嗰陣冇幀係正常，唔係慢——所以
  // fpsEstimate 只喺最近 2 秒入面有夠多幀（≥10，即係用家真係
  // 郁緊畫面）嗰陣先俾數，唔夠就回 null（冇得判，唔好亂降級）。
  const frameTimes = [];
  function renderOnce() {
    if (!drawFrame) return;
    const camera = drawFrame();
    if (!camera) return;
    renderer.render(threeScene, camera);
    firstFrameDone = true;
    dirty = false;
    frameTimes.push(performance.now());
    if (frameTimes.length > 240) frameTimes.shift();
    if (afterRender) afterRender();
  }

  function animate() {
    if (contextLost) return; // 丟失期間停迴圈，唔好對住死畫布空轉；restored 會重新啟動
    requestAnimationFrame(animate);
    if (dirty) renderOnce();
  }

  // ---- WebGL context 丟失／恢復 ----
  // 手機記憶體壓力／切 app 會令 context 丟失：lost 嗰陣 preventDefault
  // （唔做瀏覽器唔會俾恢復機會）＋停迴圈＋通知呼叫方出提示；
  // restored 嗰陣 Three.js r160 會自己重建 GL 狀態，我哋通知呼叫方
  // 重新 layout＋標 dirty，再重啟迴圈（原地恢復）。
  let contextLost = false;
  const contextCounts = { lost: 0, restored: 0 };
  let contextListener = null;
  renderer.domElement.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    contextLost = true;
    contextCounts.lost++;
    if (contextListener) contextListener('lost', contextCounts);
  });
  renderer.domElement.addEventListener('webglcontextrestored', () => {
    if (!contextLost) return;
    contextLost = false;
    contextCounts.restored++;
    dirty = true;
    if (contextListener) contextListener('restored', contextCounts);
    requestAnimationFrame(animate);
  });

  return {
    renderer,
    scene: threeScene,
    canvas: renderer.domElement,
    glInfo,
    // 標記「有嘢變」：下一個 rAF 會畫一幀
    markDirty() { dirty = true; },
    // 開始迴圈：drawFrame() 回傳今幀 camera；onAfterRender 每幀畫完回調
    start(draw, onAfter) {
      drawFrame = draw;
      afterRender = onAfter || null;
      requestAnimationFrame(animate);
    },
    // 同步畫一幀（唔等 rAF）：開頁第一幀保證——背景分頁／慳電會拖 rAF，
    // 齋靠迴圈畫布可能一直黑住（spike 嗰邊嘅同一個教訓）。
    renderNow() { renderOnce(); },
    isFirstFrameDone() { return firstFrameDone; },
    setSize(w, h) { renderer.setSize(w, h); },
    // 訂閱 context 事件：cb('lost' | 'restored', { lost, restored })
    onContextChange(cb) { contextListener = cb; },
    isContextLost() { return contextLost; },
    contextCounts() { return { ...contextCounts }; },
    // 效能讀數（HUD／測試用）：嚟自 renderer 嘅真實統計
    stats() {
      const info = renderer.info.render;
      return {
        drawCalls: info.calls,
        triangles: info.triangles,
        geometries: renderer.info.memory.geometries,
        textures: renderer.info.memory.textures,
        pixelRatio: renderer.getPixelRatio(),
      };
    },
    // 最近 2 秒嘅實際渲染幀率估算（幀數 ÷ 2）：幀太少（畫面
    // 靜止、冇嘢好判）回 null。俾畫質自動降級嗰邊用（main.js）。
    fpsEstimate() {
      const now = performance.now();
      const recent = frameTimes.filter((t) => now - t <= 2000);
      if (recent.length < 10) return null;
      return recent.length / 2;
    },
  };
}
