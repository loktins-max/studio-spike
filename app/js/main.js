// 攝影棚編輯器 — 入口（main）
//
// 將各層接埋：
//   渲染層（render-layer）：開 WebGL、按需渲染、context 丟失處理；
//   鏡頭層（camera-layer）：自由視角／場景攝影機切換、畫幅、安全框；
//   場景服務（scene-service）：載入／驗證／套用場景 JSON（真源出入境）；
//   編輯層（editor-layer）：揀選、拖移、旋轉預覽（齋郁節點，唔掂真源）；
//   編輯面板（edit-panel）：工具列／物件清單／加入面板（齋 DOM）；
//   輸出層（output-layer）：鏡頭靜圖輸出（乾淨圖／通訊圖／總覽圖）
//     ＋全螢幕預覽（階段 2）；只讀現況渲染，唔改資料、唔入 undo。
//
// 編輯嘅唯一通路喺呢度：任何改動（移／轉／縮放／刪／加／複製／
// 鎖定／隱藏開關／undo／redo／重置）都係「clone 現況 → 改 clone →
// scene-service 驗證＋原子套用 → 記 undo → 自動儲存（存之前再
// 驗證一次）」。編輯層同面板都唔准繞過呢條路直接改資料，唔係
// 驗證同 undo 就會漏。
import { createRenderLayer, BUDGET } from './render-layer.js';
import { createCameraLayer } from './camera-layer.js';
import { createSceneService } from './scene-service.js';
import { createEditorLayer } from './editor-layer.js';
import { createEditPanel } from './edit-panel.js';
import { createOutputLayer } from './output-layer.js';
import { createHistory } from './history.js';
import { createSceneStorage } from './storage.js';
import { ASSET_LABEL, ASSET_SIZE } from './asset-catalog.js';
import { markBootStep, recordError, registerReportProvider, buildDiagnosticReport } from './diagnostics.js';

markBootStep('主模組開始執行');

// ---------- DOM ----------
const stageEl = document.getElementById('stage');
const hudEl = document.getElementById('hud');
const errEl = document.getElementById('err');
const ctxEl = document.getElementById('ctxLost');
const sceneNameEl = document.getElementById('sceneName');
const viewBtnsEl = document.getElementById('viewBtns');
const fileInputEl = document.getElementById('fileInput');
const editBarEl = document.getElementById('editBar');
const listPanelEl = document.getElementById('listPanel');
const addPanelEl = document.getElementById('addPanel');

function showError(msg) {
  errEl.style.display = 'block';
  errEl.textContent = msg;
  recordError(msg); // 同步記入診斷層，診斷報告先至齊全
}
function hideError() { errEl.style.display = 'none'; }

// 場景 JSON 入面嘅座標修到小數後兩位：拖移計出嚟嘅浮點數唔好成串尾數存入檔
const round2 = (v) => Math.round(v * 100) / 100;

// ---------- 渲染層＋鏡頭層 ----------
let renderLayer;
try {
  renderLayer = createRenderLayer(stageEl);
} catch (e) {
  // WebGL 開唔到：出清楚錯誤，唔好靜靜黑屏（階段 0 教訓）
  showError('WebGL 開唔到，3D 畫面出唔到（' + e.message + '）。' +
    '呢部裝置／瀏覽器可能唔支援 WebGL，或者俾省電模式／瀏覽器設定擋咗。');
  hudEl.textContent = 'WebGL 初始化失敗';
  throw e;
}
markBootStep('WebGL 探測通過，renderer 已建立');

const cameraLayer = createCameraLayer({
  stageEl,
  safeFrameEl: document.getElementById('safeFrame'),
  gridLinesEl: document.getElementById('gridLines'),
  onDirty: () => renderLayer.markDirty(),
});

// ---------- 場景服務（onSceneChanged 係所有層嘅同步點） ----------
const sceneService = createSceneService({
  threeScene: renderLayer.scene,
  onSceneChanged: (data, camMarkers) => {
    sceneNameEl.textContent = data.name + '（' + data.template + '）';
    cameraLayer.setScene(data, camMarkers);
    makeViewButtons(data);
    editor.refreshScene({ group: sceneService.getGroup(), data });
    syncUi();
    doLayout();
  },
});

// ---------- 編輯層＋記錄＋儲存 ----------
const history = createHistory();
const storage = createSceneStorage();

const editor = createEditorLayer({
  canvas: renderLayer.canvas,
  threeScene: renderLayer.scene,
  labelEl: document.getElementById('selLabel'),
  // 名牌投影要用「而家渲染緊嗰部」鏡頭：自由視角用 editorCam，鏡頭視角用 shotCam
  getCamera: () => (cameraLayer.getActiveView() === 'free' ? cameraLayer.editorCam : cameraLayer.shotCam),
  isEditViewActive: () => cameraLayer.getActiveView() === 'free',
  onDirty: () => renderLayer.markDirty(),
  onSelectChange: () => syncUi(),
  onMoveCommit: (id, x, z) => { void commitMove(id, x, z); },
});

// 鏡頭層手勢接線：pointerdown 先問編輯層認唔認領（認領 = 拖物件，
// 唔 orbit）；捏合開始就叫編輯層取消拖移。詳見 editor-layer 註解。
cameraLayer.attachControls(renderLayer.canvas, {
  claimPointer: (e) => editor.claimPointer(e),
  onPinchStart: () => editor.cancelDrag(),
});

// ---------- 編輯面板 ----------
const panel = createEditPanel({
  onSelect: (id) => editor.selectById(id),
  onAdd: (assetId) => { void addObject(assetId); },
  onDelete: () => { void deleteSelected(); },
  onDuplicate: () => { void duplicateSelected(); },
  onRotateLive: (deg) => editor.rotateLive(deg),
  onRotateCommit: (deg) => { void commitRotate(deg); },
  onScaleLive: (scale) => editor.scaleLive(scale),
  onScaleCommit: (scale) => { void commitScale(scale); },
  onToggleLock: () => { void toggleSelectedFlag('locked'); },
  onToggleHidden: () => { void toggleSelectedFlag('hidden'); },
  onUndo: () => { void doUndo(); },
  onRedo: () => { void doRedo(); },
  onReset: () => { void doReset(); },
  onLayoutChange: () => doLayout(),
});

// ---------- 輸出層（階段 2：靜圖輸出＋全螢幕預覽） ----------
// 出圖／預覽唔經編輯通路（唔改資料、唔入 undo、唔觸發自動儲存）——
// 只讀現況渲染；掣由輸出層自己接（跟診斷層嗰套）。版面重計要經
// doLayout（預覽入／出嗰陣控制列顯隱會變，畫布大細要跟住變）。
const outputLayer = createOutputLayer({
  renderLayer,
  cameraLayer,
  editor,
  getSceneData: () => sceneService.getData(),
  onError: (msg) => showError(msg),
  onStatus: (msg) => {
    const el = document.getElementById('outputStatus');
    if (el) el.textContent = msg;
  },
  requestLayout: () => doLayout(),
});

// 面板（清單／工具列／undo 掣）同場景現況對齊——每次改動完都嗌一次
function syncUi() {
  panel.refresh(sceneService.getData(), editor.getSelectionId(), {
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    isLocked: (id) => editor.isLocked(id),
  });
}

// ---------- 編輯唯一通路 ----------
// 入參係「改好嘅新場景 clone」。驗證唔過：出錯誤＋rebuild 還原畫面
// （編輯層嘅即時預覽可能已經郁咗節點），現有資料同 undo 棧冇郁。
// 過到：記低改之前嗰份入 undo 棧、視乎需要轉揀選、排自動儲存。
async function commitEdit(newData, { selectAfter } = {}) {
  const before = structuredClone(sceneService.getData());
  const result = await sceneService.applyData(newData);
  if (!result.ok) {
    showError(result.message);
    sceneService.rebuild();
    return false;
  }
  hideError();
  history.pushBefore(before);
  if (selectAfter !== undefined) editor.selectById(selectAfter);
  syncUi();
  scheduleAutosave();
  return true;
}

async function commitMove(id, x, z) {
  const data = sceneService.getData();
  if (!data) return;
  const newData = structuredClone(data);
  const ent = [...newData.objects, ...newData.characters].find((e) => e.id === id);
  if (!ent) return;
  ent.position.x = round2(x);
  ent.position.z = round2(z); // y 唔郁：拖移只喺水平面，高度跟返原資料
  await commitEdit(newData);
}

async function commitRotate(deg) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = [...newData.objects, ...newData.characters].find((e) => e.id === id);
  if (!ent) return;
  ent.rotationY = deg;
  await commitEdit(newData);
}

// 複製揀中物件：原位偏移 0.3 米生一份（唔好疊正），id 唯一、
// 新嗰份自動揀中。複本係忠實複製——scale／旋轉／鎖定／隱藏狀態
// 照跟原物（鎖定咗嗰件複出嚟都係鎖定，用家喺新嗰份度解鎖就得）。
// 只做物件：複製人物牽涉基底／姿勢，留返人物嗰塊（面板嗰邊
// 人物揀選嗰陣根本唔出複製掣）。
async function duplicateSelected() {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data) return;
  const src = data.objects.find((o) => o.id === id);
  if (!src) return;
  const taken = (x) => data.objects.some((o) => o.id === x) ||
    data.characters.some((c) => c.id === x);
  let newId = id + '_copy';
  for (let n = 2; taken(newId); n += 1) newId = id + '_copy' + n;
  const clampFloor = (v) => Math.max(-2.9, Math.min(2.9, v)); // 同編輯層拖移範圍一致
  const copy = structuredClone(src);
  copy.id = newId;
  copy.name = (src.name || src.assetId) + '（複本）';
  copy.position = {
    x: round2(clampFloor(src.position.x + 0.3)),
    y: src.position.y || 0,
    z: round2(clampFloor(src.position.z + 0.3)),
  };
  const newData = structuredClone(data);
  newData.objects.push(copy);
  await commitEdit(newData, { selectAfter: newId });
}

// 縮放寫入：滑桿鬆手嗰刻先行呢度（郁緊嗰陣齋預覽，見 editor.scaleLive）。
// scale 欄只喺物件——人物冇呢欄（身高係 heightScale，唔喺今塊範圍）。
async function commitScale(scale) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = newData.objects.find((o) => o.id === id);
  if (!ent) return;
  ent.scale = round2(scale);
  await commitEdit(newData);
}

// 鎖定／隱藏開關：兩邊（物件＋人物）共用同一條路，撳一下反轉個旗。
// 呢度唔好加 isLocked 擋——「解鎖」本身就係經呢條路返嚟；隱藏亦唔係
// 移動，鎖定咗都准開關（鎖定管嘅係拖拉同改參數）。
async function toggleSelectedFlag(flag) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data) return;
  const newData = structuredClone(data);
  const ent = [...newData.objects, ...newData.characters].find((e) => e.id === id);
  if (!ent) return;
  ent[flag] = !ent[flag];
  await commitEdit(newData);
}

async function deleteSelected() {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  newData.objects = newData.objects.filter((o) => o.id !== id);
  newData.characters = newData.characters.filter((c) => c.id !== id);
  // 唔使確認對話框：undo 係安全網（UX 規矩）。揀選會喺套用後
  // 發現件嘢唔見咗而自動取消（editor.refreshScene 處理）。
  await commitEdit(newData);
}

async function addObject(assetId) {
  const data = sceneService.getData();
  if (!data) return;
  const label = ASSET_LABEL[assetId] || assetId;
  const sameKind = data.objects.filter((o) => o.assetId === assetId);
  // id 要場景內唯一：obj_<素材>_<序號>，撞咗就逐個試落去
  let n = sameKind.length + 1;
  let id = 'obj_' + assetId + '_' + n;
  while (data.objects.some((o) => o.id === id) || data.characters.some((c) => c.id === id)) {
    n += 1;
    id = 'obj_' + assetId + '_' + n;
  }
  const name = sameKind.length ? label + (sameKind.length + 1) : label;
  // 擺位：場景中心附近（鏡頭前方少少），按現有物件數行一個細螺旋，
  // 唔好件件新嘢疊死喺同一個位；掛牆類（window）y 要俾返中心高度。
  const idx = data.objects.length + data.characters.length;
  const angle = idx * 2.4, radius = 0.3 + 0.15 * (idx % 4);
  const size = ASSET_SIZE[assetId];
  const newObject = {
    id, assetId, name,
    position: {
      x: round2(Math.cos(angle) * radius),
      y: size && size.centerY ? 1.4 : 0,
      z: round2(0.6 + Math.sin(angle) * radius),
    },
    rotationY: 0, scale: 1,
  };
  const newData = structuredClone(data);
  newData.objects.push(newObject);
  // 新物件一入場就揀中，方便即刻拖去想擺嘅位（UX 規矩）
  await commitEdit(newData, { selectAfter: id });
}

async function doUndo() {
  const current = sceneService.getData();
  if (!current) return;
  const prev = history.undo(current);
  if (!prev) return;
  const result = await sceneService.applyData(prev);
  if (!result.ok) { showError(result.message); return; }
  hideError();
  syncUi();
  scheduleAutosave();
}

async function doRedo() {
  const current = sceneService.getData();
  if (!current) return;
  const next = history.redo(current);
  if (!next) return;
  const result = await sceneService.applyData(next);
  if (!result.ok) { showError(result.message); return; }
  hideError();
  syncUi();
  scheduleAutosave();
}

// 回到示範場景：經正常編輯通路落實（入 undo、可復原），
// 唔好直接套用——直接套用會冇咗 undo 同自動儲存嗰兩關。
async function doReset() {
  try {
    const demo = await sceneService.fetchDemoData();
    await commitEdit(demo, { selectAfter: null });
  } catch (e) {
    showError('回到示範場景失敗：' + e.message);
  }
}

// ---------- 自動儲存（IndexedDB） ----------
// 每次編輯落實後排一次（防抖 400ms，連環改都唔會下下寫庫）。
// 存之前再驗證一次：唔合格寧願唔存＋出「未能儲存」，唔好存低一份
// 下次開 app 還原唔返嘅嘢（storage 層唔扮驗證，關卡喺呢度）。
let saveTimer = null;
// 儲存狀態（俾診斷報告用）：最近一次結果、連續失敗次數、最近真錯誤、
// 場景大小、瀏覽器配額估計。Inori 事件（2026-12-28）教訓：失敗原因
// 要記低真錯誤名／訊息，唔好得 app 自己估嗰句——估句分唔出配額爆、
// 瀏覽器封鎖定檔案系統問題，隔空冇得斷症。
const storageStatus = {
  lastSave: '未有紀錄',
  lastErrorName: '',
  lastErrorMessage: '',
  consecutiveFailures: 0,
  sceneBytes: 0,
  estimate: null, // { usage, quota }，由 refreshStorageEstimate 更新
};
// 瀏覽器儲存配額估計（navigator.storage.estimate）：非同步攞，cache
// 住俾報告即時讀；唔支援就留 null，報告老實寫未取得。
function refreshStorageEstimate() {
  if (!navigator.storage || !navigator.storage.estimate) return;
  navigator.storage.estimate()
    .then((est) => { storageStatus.estimate = { usage: est.usage || 0, quota: est.quota || 0 }; })
    .catch(() => { /* 攞唔到就留舊值／null，報告會老實寫未取得 */ });
}
refreshStorageEstimate();

function scheduleAutosave() {
  panel.setSaveState('儲存中…');
  clearTimeout(saveTimer);
  saveTimer = setTimeout(async () => {
    const data = sceneService.getData();
    if (!data) return;
    try { storageStatus.sceneBytes = JSON.stringify(data).length; }
    catch { storageStatus.sceneBytes = -1; }
    let errors;
    try {
      errors = await sceneService.validateData(data);
    } catch (e) {
      // 驗證本身出錯都要記低——舊版呢個 catch 靜靜出「未能儲存」，
      // 診斷報告一條痕都冇（重現測試 render-test-storage-bug 情景 4
      // 證實），隔空冇得查。
      panel.setSaveState('未能儲存');
      storageStatus.lastSave = '失敗（儲存前驗證出錯）';
      recordError('自動儲存前驗證出錯，冇存：' + (e && e.message ? e.message : String(e)));
      return;
    }
    if (errors.length) {
      panel.setSaveState('未能儲存');
      storageStatus.lastSave = '失敗（儲存前驗證唔合格）';
      recordError('自動儲存前驗證唔合格，冇存：' + errors[0]);
      return;
    }
    const result = await storage.save(data);
    if (result.ok) {
      storageStatus.consecutiveFailures = 0;
      storageStatus.lastSave = '成功';
      storageStatus.lastErrorName = '';
      storageStatus.lastErrorMessage = '';
      panel.setSaveState('已儲存');
    } else {
      storageStatus.consecutiveFailures += 1;
      storageStatus.lastSave = '失敗（寫入 IndexedDB）';
      storageStatus.lastErrorName = result.errorName;
      storageStatus.lastErrorMessage = result.errorMessage;
      panel.setSaveState('未能儲存');
      recordError('自動儲存寫入 IndexedDB 失敗（連續第 ' + storageStatus.consecutiveFailures +
        ' 次）：' + result.errorName + '：' + result.errorMessage +
        '（場景 JSON 約 ' + storageStatus.sceneBytes + ' bytes）');
      refreshStorageEstimate(); // 失敗嗰刻嘅配額數最有斷症價值，刷新一次俾報告用
    }
  }, 400);
}

// ---------- 診斷報告 provider ----------
// 診斷層個掣撳嗰一刻先嚟攞活讀數（唔係開機嗰陣嘅舊數）：WebGL 資訊、
// 效能讀數、context 計數、目前視角同場景摘要，砌成完整報告。
function currentViewLabel() {
  const view = cameraLayer.getActiveView();
  if (view === 'free') return '自由視角';
  const data = sceneService.getData();
  const cam = data && data.cameras.find((c) => c.id === view);
  return cam ? (cam.name || cam.id) : view;
}
function currentSceneSummary() {
  const data = sceneService.getData();
  if (!data) return null;
  return {
    name: data.name,
    template: data.template,
    objects: (data.objects || []).length,
    characters: (data.characters || []).length,
    cameras: (data.cameras || []).length,
  };
}
registerReportProvider(() => buildDiagnosticReport({
  glInfo: renderLayer.glInfo,
  stats: renderLayer.stats(),
  contextCounts: renderLayer.contextCounts(),
  contextLost: renderLayer.isContextLost(),
  viewLabel: currentViewLabel(),
  scene: currentSceneSummary(),
  storage: { ...storageStatus }, // 儲存狀態快照（最近結果／真錯誤／配額估計）
}));

// ---------- 視角掣 ----------
function makeViewButtons(data) {
  viewBtnsEl.innerHTML = '';
  const mk = (view, label) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.view = view;
    b.textContent = label;
    if (cameraLayer.getActiveView() === view) b.classList.add('active');
    b.addEventListener('click', () => {
      cameraLayer.setView(view);
      [...viewBtnsEl.querySelectorAll('button')].forEach((x) =>
        x.classList.toggle('active', x.dataset.view === view));
      doLayout();
    });
    viewBtnsEl.appendChild(b);
  };
  mk('free', '自由視角');
  data.cameras.forEach((cam) => mk(cam.id, cam.name || cam.id));
}

// ---------- 版面（畫布大細跟視角畫幅） ----------
const controlsEl = document.getElementById('controls');
function doLayout() {
  const availW = document.documentElement.clientWidth;
  // 揀中工具列出咗嗰陣會食高度，畫布要讓位；面板就貼住工具列上面開
  const editBarH = editBarEl.style.display === 'flex' ? editBarEl.offsetHeight : 0;
  const availH = document.documentElement.clientHeight - controlsEl.offsetHeight - editBarH;
  editBarEl.style.bottom = controlsEl.offsetHeight + 'px';
  const panelBottom = (controlsEl.offsetHeight + editBarH + 8) + 'px';
  listPanelEl.style.bottom = panelBottom;
  addPanelEl.style.bottom = panelBottom;
  const { w, h } = cameraLayer.layout(availW, availH);
  renderLayer.setSize(w, h);
  renderLayer.markDirty();
}
window.addEventListener('resize', doLayout);
// 手機轉向／網址列收起嗰陣 clientWidth 會變，visualViewport 先捉得準
if (window.visualViewport) window.visualViewport.addEventListener('resize', doLayout);

// ---------- HUD（效能讀數，對返預算）＋名牌定位 ----------
function updateHud() {
  const s = renderLayer.stats();
  const dcWarn = s.drawCalls > BUDGET.drawCalls ? ' ⚠超預算' : '';
  const triWarn = s.triangles > BUDGET.triangles ? ' ⚠超預算' : '';
  hudEl.textContent =
    'draw calls ' + s.drawCalls + '（預算 ≤' + BUDGET.drawCalls + '）' + dcWarn +
    '\n三角形 ' + s.triangles + '（預算 ≤' + BUDGET.triangles + '）' + triWarn +
    '\npixelRatio ' + s.pixelRatio + '（上限 ' + BUDGET.pixelRatioCap + '）';
  editor.updateOverlay(); // 名牌跟鏡頭／揀選郁，逐幀畫完順手更新
}

// ---------- Context 丟失提示 ----------
renderLayer.onContextChange((kind) => {
  if (kind === 'lost') {
    ctxEl.style.display = 'block';
  } else {
    ctxEl.style.display = 'none';
    doLayout(); // 恢復後重新 layout，確保尺寸同投影啱
  }
});
document.getElementById('ctxReloadBtn').addEventListener('click', () => location.reload());

// ---------- 匯入場景 JSON ----------
fileInputEl.addEventListener('change', async (e) => {
  const f = e.target.files[0];
  e.target.value = ''; // 清返，同一檔案再揀都觸發到 change
  if (!f) return;
  let text;
  try {
    text = await f.text();
  } catch (err) {
    showError('讀唔到個檔案：' + err.message + '（現有場景冇郁到）');
    return;
  }
  const result = await sceneService.importSceneFromText(text);
  if (!result.ok) {
    showError(result.message);
    return;
  }
  hideError();
  history.clear(); // 換咗成份場景：舊場景嘅 undo 記錄唔好帶過嚟
  syncUi();
  scheduleAutosave(); // 匯入嗰份都係「目前場景」，重開 app 要還原到佢
  renderLayer.markDirty();
});

// ---------- 開機：還原自動儲存（冇就示範場景）→ 第一幀 → 開始迴圈 ----------
renderLayer.start(() => cameraLayer.getRenderCamera(), updateHud);
bootScene()
  .then((data) => {
    markBootStep('場景已載入：' + data.name);
    doLayout();
    renderLayer.renderNow(); // 同步第一幀，唔好齋等 rAF（背景分頁會拖）
    markBootStep('第一幀已渲染');
    window.__appReady = true; // 自動測試用：初始化完成旗（診斷層看門狗都係睇呢支旗）
    markBootStep('初始化完成');
  })
  .catch((e) => {
    showError('載入場景失敗：' + e.message +
      '多數係用 file:// 直接開（fetch 俾瀏覽器擋咗）——請喺 studio-app 目錄行 ' +
      'python3 -m http.server 8000，再開 http://localhost:8000/app/');
    hudEl.textContent = '場景載入失敗';
  });

// 開機載入次序：上次自動儲存嗰份（驗證過先用）→ 跌返示範場景。
// 還原嗰份唔入 undo（冇「改之前」好記）、唔觸發自動儲存（佢本身就係存檔）。
async function bootScene() {
  const stored = await storage.load();
  if (!stored) {
    // 分清楚「冇存過」同「讀失敗」：開庫失敗（瀏覽器封鎖、檔案系統
    // 問題）舊版會靜靜當冇存檔，報告冇痕——寫入嗰邊跟住都會全滅，
    // 呢條記錄係成個儲存故障最早嘅線索，要出聲。
    const loadError = storage.lastError();
    if (loadError) {
      recordError('讀取自動儲存失敗，當冇存檔咁載入示範場景：' +
        loadError.errorName + '：' + loadError.errorMessage);
    }
  }
  if (stored) {
    const result = await sceneService.applyData(stored);
    if (result.ok) {
      markBootStep('已還原上次編輯狀態（自動儲存）');
      return result.data;
    }
    recordError('自動儲存嗰份驗證唔合格，改載示範場景：' + result.message);
  }
  return sceneService.loadDemoScene();
}

// ---------- 自動測試／除錯鈎（跟 __disposeStats 嗰套先例，俾測試核實狀態） ----------
window.__sceneService = sceneService;
window.__editor = editor;
window.__cameraLayer = cameraLayer;
window.__history = history;
window.__outputLayer = outputLayer;
