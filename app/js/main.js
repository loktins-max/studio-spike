// 攝影棚編輯器 — 入口（main）
//
// 將各層接埋：
//   渲染層（render-layer）：開 WebGL、按需渲染、context 丟失處理；
//   鏡頭層（camera-layer）：自由視角／場景攝影機切換、畫幅、安全框；
//   場景服務（scene-service）：載入／驗證／套用場景 JSON（真源出入境）；
//   編輯層（editor-layer）：揀選、拖移、旋轉預覽（齋郁節點，唔掂真源）；
//   編輯面板（edit-panel）：工具列／物件清單／加入面板（齋 DOM）；
//   鏡頭面板（camera-panel）：鏡頭工具列／加入鏡頭掣（齋 DOM）；鏡頭
//     嘅改動（增刪改名／擺位／焦距／畫幅）同實體一樣行下面唯一通路；
//   輸出層（output-layer）：鏡頭靜圖輸出（乾淨圖／通訊圖／總覽圖）
//     ＋全螢幕預覽（階段 2）；只讀現況渲染，唔改資料、唔入 undo。
//   視錐層（frustum-layer）：攝影機視錐＋俯視小地圖（階段 2）；
//     純顯示，唔改資料、唔入 undo。
//
// 編輯嘅唯一通路喺呢度：任何改動（移／轉／縮放／刪／加／複製／
// 人物姿勢／身高／鎖定／隱藏開關／undo／redo／重置）都係「clone 現況 → 改 clone →
// scene-service 驗證＋原子套用 → 記 undo → 自動儲存（存之前再
// 驗證一次）」。編輯層同面板都唔准繞過呢條路直接改資料，唔係
// 驗證同 undo 就會漏。
import * as THREE from '../vendor/three.module.js';
import { createRenderLayer, BUDGET } from './render-layer.js';
import { createCameraLayer, fovFromFocal, aspectOf } from './camera-layer.js';
import { createSceneService } from './scene-service.js';
import { createEditorLayer } from './editor-layer.js';
import { createEditPanel } from './edit-panel.js';
import { createCameraPanel } from './camera-panel.js';
import { createOutputLayer } from './output-layer.js';
import { createFrustumLayer } from './frustum-layer.js';
import { createHistory } from './history.js';
import { createSceneStorage } from './storage.js';
import { createSceneLibrary } from './scene-library.js';
import { createLibraryPanel } from './library-panel.js';
import { ASSET_LABEL, ASSET_SIZE, CHARACTER_LABEL, ASSET_TIERS, ASSET_TIER_ORDER } from './asset-catalog.js';
import { aimAnglesOf, targetPointForAim, resolveTarget, posOf, setAssetTier, getAssetTier, assetTierFallbacks } from './scene-builder.js';
import { hasCustomBounds, boundsOf, entityDragRange, cameraRange, cameraSpawnArea } from './scene-bounds.js';
import { markBootStep, recordError, noteEvent, registerReportProvider, buildDiagnosticReport, downloadBlobFile, markAppReady, closeReportBox } from './diagnostics.js';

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
const camBarEl = document.getElementById('camBar');
const listPanelEl = document.getElementById('listPanel');
const addPanelEl = document.getElementById('addPanel');
const addCharPanelEl = document.getElementById('addCharPanel');
const libraryPanelEl = document.getElementById('libraryPanel');
const storageWarnEl = document.getElementById('storageWarn');
const bootMaskEl = document.getElementById('bootMask');

// 載入遮罩收尾：第一幀出咗（成功）或者開機失敗（俾 #err 講明）嗰陣
// 收起。遮罩本身喺 index.html 靜態存在，主模組行唔到嗰陣佢會留低
// 繼續寫「載入中」——嗰陣診斷層看門狗橫額（z-20 高過遮罩）會喺
// 上面出聲，兩者唔互相干涉（查修輪三）。
function hideBootMask() { if (bootMaskEl) bootMaskEl.style.display = 'none'; }

function showError(msg) {
  errEl.style.display = 'block';
  errEl.textContent = msg;
  recordError(msg); // 同步記入診斷層，診斷報告先至齊全
}
function hideError() { errEl.style.display = 'none'; }
// 紅橫額撳得走（查修輪七）：真錯誤要掛住等用家處理，但唔好變成
// 封死畫面嘅死牌——讀完撳一下就收（診斷層看門狗共用同一個元素，
// 同一規矩）。錯誤本身已經入咗診斷記錄，收起唔等於冇發生過。
errEl.addEventListener('click', hideError);

// 短暫提示（toast）：操作提示類（「先切去鏡頭視角」「得返一部唔刪得」
// 嗰種俾拒＋指引）專用，4.5 秒自動消退。唔好用 showError 出呢類——
// #err 紅橫額係俾真錯誤嘅，唔會自動收，提示掛喺中間幾分鐘會遮住
// 面板（Inori 回報，查修輪二）；toast 亦唔入診斷錯誤記錄（唔係錯誤）。
// 連環提示嗰陣計時重新開始，唔會俾前一個嘅計時提早收走——但要
// 有總上限（查修輪四，Inori 回報「toast 10 秒未消退」）：連環撳
// 唔同出圖掣（乾淨圖→通訊圖→…）每下都重置 4.5 秒，10 秒後仲
// 掛住。修法：連續顯示總長封頂 9 秒（由第一次顯示起計），到頂
// 即收；中途換訊息照換字，唔延長個頂。另外分頁切去背景嗰陣
// 計時器會俾瀏覽器節流遲行，切返嚟嗰刻如果已過頂即刻補收。
const TOAST_MS = 4500;
const TOAST_CAP_MS = 9000;
const toastEl = document.getElementById('toast');
let toastTimer = null;
let toastFirstShownAt = 0;
function hideToast() {
  if (toastEl) toastEl.style.display = 'none';
  toastFirstShownAt = 0;
}
function showToast(msg) {
  if (!toastEl) return;
  const now = Date.now();
  const visible = toastEl.style.display === 'block' && toastFirstShownAt > 0;
  if (!visible) toastFirstShownAt = now;
  toastEl.textContent = msg;
  toastEl.style.display = 'block';
  const deadline = Math.min(now + TOAST_MS, toastFirstShownAt + TOAST_CAP_MS);
  clearTimeout(toastTimer);
  toastTimer = setTimeout(hideToast, Math.max(0, deadline - now));
}
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && toastEl &&
      toastEl.style.display === 'block' && toastFirstShownAt > 0 &&
      Date.now() > toastFirstShownAt + TOAST_CAP_MS) hideToast();
});

// 驗證拒絕專用通道（查修輪七，Inori 回報「驗證錯誤停留 >10 秒
// 撳唔消失」）：場景資料俾驗證擋返（匯入嘅 JSON 唔合格、編輯／
// 切換套用唔過）唔係 app 壞咗——係嗰份資料要改。舊版呢類一律
// 行 showError 紅橫額，橫額唔自動收又冇關閉掣，驗證訊息（可以
// 好長）就掛喺畫面遮住面板，撳極唔走。分返類：驗證拒絕行
// toast（9 秒總上限自動消退），同時 recordError 入診斷記錄留痕
// （報告查得返）；#err 紅橫額留俾真失敗（儲存寫入失敗、WebGL、
// 讀檔失敗嗰啲要掛住等用家處理嘅），嗰類而家亦撳得走（見上）。
function showValidationNotice(msg) {
  recordError(msg);
  showToast(msg);
}

// 彈出框共用背景（#modalBackdrop）：出圖預覽框同診斷報告框開嗰陣
// 一齊出（各層自己開），撳背景 = 閂晒兩個框（同撳各自「關閉」掣
// 一樣）。冇呢塊背景嗰陣，啲框喺闊桌面尺寸會成塊蓋住控制列，
// 撳落去冇反應又冇提示（查修輪四問題四複現到）；有咗背景，蓋住
// 係明示嘅 modal 行為，撳邊度都閂到，唔會再有「死撳」。
const modalBackdropEl = document.getElementById('modalBackdrop');
if (modalBackdropEl) {
  modalBackdropEl.addEventListener('click', () => {
    const img = document.getElementById('imageBox');
    if (img) img.style.display = 'none';
    // 報告框經診斷層嘅 closeReportBox 閂：嗰度會順手清埋報告
    // 狀態字——自己喺度齋收框會漏低狀態字（Draya 頁腳殘留，
    // 查修輪十第 4 項）。
    closeReportBox();
  });
}

// 場景 JSON 入面嘅座標修到小數後兩位：拖移計出嚟嘅浮點數唔好成串尾數存入檔
const round2 = (v) => Math.round(v * 100) / 100;

// ---------- 渲染層＋鏡頭層 ----------
let renderLayer;
try {
  renderLayer = createRenderLayer(stageEl);
} catch (e) {
  // WebGL 開唔到：出清楚錯誤，唔好靜靜黑屏（階段 0 教訓）
  hideBootMask(); // 已知失敗：收起載入遮罩，唔好同錯誤橫額打架
  showError('WebGL 開唔到，3D 畫面出唔到（' + e.message + '）。' +
    '呢部裝置／瀏覽器可能唔支援 WebGL，或者俾省電模式／瀏覽器設定擋咗。');
  hudEl.textContent = 'WebGL 初始化失敗';
  throw e;
}
markBootStep('WebGL 探測通過，renderer 已建立');

// 視錐層喺鏡頭層之後先起得（要用鏡頭層查視角），但鏡頭層建立嗰陣
// 就要俾 onViewApplied 鈎——用 let 預留，鈎入面 null 檢查；視錐層
// 起好之後，第一次 getRenderCamera 先會真同步（嗰陣已經唔係 null）。
let frustumLayer = null;
const cameraLayer = createCameraLayer({
  stageEl,
  safeFrameEl: document.getElementById('safeFrame'),
  gridLinesEl: document.getElementById('gridLines'),
  onDirty: () => renderLayer.markDirty(),
  onViewApplied: () => {
    if (frustumLayer) frustumLayer.syncVisibility();
    // 視角一轉（用戶撳掣／程式路徑／預覽還原都經呢度）就刷新
    // 對位 UI：視角掣高亮＋「編輯此鏡頭」掣顯隱要跟返現行視角，
    // 唔好留喺上一個視角嗰陣嘅狀態（查修輪十第 2 項補漏：
    // 淨係喺 syncUi 刷新嘅話，程式 setView 之後個掣會 stale）。
    refreshViewButtonStates();
    syncEditViewedCamBtn();
  },
});

// ---------- 場景服務（onSceneChanged 係所有層嘅同步點） ----------
const sceneService = createSceneService({
  threeScene: renderLayer.scene,
  onSceneChanged: (data, camMarkers) => {
    sceneNameEl.textContent = data.name + '（' + data.template + '）';
    cameraLayer.setScene(data, camMarkers);
    if (frustumLayer) frustumLayer.setScene(data); // 視錐跟新場景重砌（焦距／畫幅／企位都喺資料度）
    makeViewButtons(data);
    makeEnvButtons(data);
    editor.refreshScene({ group: sceneService.getGroup(), data });
    syncUi();
    doLayout();
  },
});

// ---------- 視錐層（階段 2 第四塊：攝影機覆蓋範圍顯示） ----------
// 純顯示層：喺自由視角畫每部機嘅視錐（逐角 raycast 截斷＋體積
// 同房盒求交，成個視錐形狀唔出房界）＋俯視小地圖；唔改資料、唔入 undo。raycast 要
// 攞場景物件樹同攝影機標記（避開自己），經 scene-service 嘅
// getter 即時攞。高亮要跟編輯層嘅鏡頭揀選行，但編輯層喺呢層
// 之後先起——用 editorRef 預留，起好編輯層嗰陣先填（getter 喺
// 填好之前回傳 null，視錐層會自動跳過嗰級優先序）。
let editorRef = null;
frustumLayer = createFrustumLayer({
  threeScene: renderLayer.scene,
  cameraLayer,
  getSceneGroup: () => sceneService.getGroup(),
  getCamMarkers: () => sceneService.getCamMarkers(),
  getSelectedCameraId: () => (editorRef ? editorRef.getSelectedCameraId() : null),
  onDirty: () => renderLayer.markDirty(),
  minimapEl: document.getElementById('minimap'),
});

// ---------- 編輯層＋記錄＋儲存 ----------
const history = createHistory();
const storage = createSceneStorage();
// 場景庫（多場景＋版本紀錄）：同 storage 共用一個 IndexedDB，但行
// 另一套 key；開機嗰陣先 init（要等第一份場景套用咗先有底稿起索引）
const library = createSceneLibrary(storage);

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
  onCameraSelectChange: () => syncUi(),
  onCameraMoveCommit: (id, x, z) => { void commitCameraMove(id, x, z); },
});
editorRef = editor; // 視錐層高亮跟揀選行，要攞到編輯層（見視錐層接線註）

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
  onAddCharacter: (base) => { void addCharacter(base); },
  onDelete: () => { void deleteSelected(); },
  onDuplicate: () => { void duplicateSelected(); },
  onRotateLive: (deg) => editor.rotateLive(deg),
  onRotateCommit: (deg) => { void commitRotate(deg); },
  onScaleLive: (scale) => editor.scaleLive(scale),
  onScaleCommit: (scale) => { void commitScale(scale); },
  onHeightLive: (scale) => editor.heightScaleLive(scale),
  onHeightCommit: (scale) => { void commitHeightScale(scale); },
  onPose: (poseId) => { void commitPose(poseId); },
  onToggleLock: () => { void toggleSelectedFlag('locked'); },
  onToggleHidden: () => { void toggleSelectedFlag('hidden'); },
  onUndo: () => { void doUndo(); },
  onRedo: () => { void doRedo(); },
  onReset: () => onResetPressed(),
  onLayoutChange: () => doLayout(),
  onPanelOpen: () => { libraryPanel.close(); collapseConsoleForPanel(); }, // 開清單／加入面板嗰陣閂埋場景庫面板（一 at a time）＋窄屏收起控制台讓位（查修輪九）
});

// ---------- 鏡頭面板 ----------
// 齋 DOM：鏡頭嘅增刪改名／擺位／參數全部經下面啲 action 行唯一通路，
// 唔喺面板度繞過關卡。高度滑桿郁緊嗰陣齋搬標記（editor.cameraHeightLive）。
const cameraPanel = createCameraPanel({
  onAddCamera: () => { void addCamera(); },
  onRename: (name) => { void renameSelectedCamera(name); },
  onHeightLive: (y) => editor.cameraHeightLive(y),
  onHeightCommit: (y) => { void commitSelectedCameraHeight(y); },
  onPositionCommit: (x, z) => { void commitSelectedCameraPosition(x, z); },
  onAimCommit: (yawDeg, pitchDeg) => { void commitSelectedCameraAim(yawDeg, pitchDeg); },
  onAimTarget: (characterId) => { void commitSelectedCameraAimTarget(characterId); },
  onAimManual: () => { void commitSelectedCameraAimManual(); },
  onAimPoint: (point) => { void commitSelectedCameraAimPoint(point); },
  onAimFree: () => { void commitSelectedCameraAimFree(); },
  onFocalCommit: (mm) => { void commitSelectedCameraFocal(mm); },
  onAspect: (ratio) => { void commitSelectedCameraAspect(ratio); },
  onDuplicate: () => { void duplicateSelectedCamera(); },
  onDelete: () => { void deleteSelectedCamera(); },
  onLayoutChange: () => doLayout(),
});

// ---------- 場景庫面板 ----------
// 齋 DOM：實際讀寫經下面啲 action 行 scene-library＋scene-service，
// 唔喺面板度繞過關卡（切換前落實、回復前自動存檔都喺 action 入面做）
const libraryPanel = createLibraryPanel({
  onOpen: (id) => { void switchToScene(id); },
  onCreate: () => { void createLibraryScene(); },
  onDuplicate: (id) => { void duplicateLibraryScene(id); },
  onRename: (id, name) => { void renameLibraryScene(id, name); },
  onTrash: (id) => { void trashLibraryScene(id); },
  onRestoreTrashed: (id) => { void restoreTrashedScene(id); },
  onPurge: (id) => { void purgeTrashedScene(id); },
  onSaveVersion: (label) => { void saveSceneVersion(label); },
  onRestoreVersion: (vid) => { void restoreSceneVersion(vid); },
  onDeleteVersion: (vid) => { void deleteSceneVersion(vid); },
  onExport: () => exportSceneJson(),
  onLayoutChange: () => doLayout(),
  onOpenPanel: () => { panel.closePanels(); collapseConsoleForPanel(); }, // 開場景庫嗰陣閂埋清單／加入面板＋窄屏收起控制台讓位（查修輪九）
});

// ---------- 輸出層（階段 2：靜圖輸出＋全螢幕預覽） ----------
// 出圖／預覽唔經編輯通路（唔改資料、唔入 undo、唔觸發自動儲存）——
// 只讀現況渲染；掣由輸出層自己接（跟診斷層嗰套）。版面重計要經
// doLayout（預覽入／出嗰陣控制列顯隱會變，畫布大細要跟住變）。
let outputStatusSeq = 0; // 出圖狀態字自動清計時序號（見 onStatus）
// 自由視角出圖嘅持久提示（查修輪十第 8 項）：齋靠 4 秒 toast 唔
// 留痕，測試者會當個掣冇反應（Inori v0.11.0）。呢句提示寫入
// #outputStatus 之後唔自動清——去到用家真係切咗去鏡頭視角
// （doLayout 嗰陣清，見下面）或者出到一張圖（onStatus 覆寫）
// 先走。sticky 旗同自動清序號分開管，唔好俾 12 秒計時清走佢。
let outputNoticeSticky = false;
function setOutputNoticeSticky(text) {
  outputNoticeSticky = true;
  outputStatusSeq++; // 作廢排緊隊嘅自動清，唔好俾佢清走呢句
  const el = document.getElementById('outputStatus');
  if (el) el.textContent = text;
}
function clearOutputNoticeSticky() {
  if (!outputNoticeSticky) return;
  outputNoticeSticky = false;
  outputStatusSeq++;
  const el = document.getElementById('outputStatus');
  if (el) el.textContent = '';
}
const outputLayer = createOutputLayer({
  renderLayer,
  cameraLayer,
  editor,
  getSceneData: () => sceneService.getData(),
  onError: (msg) => showError(msg),
  onNotice: (msg) => showToast(msg), // 操作提示（唔係錯誤）：短暫 toast，唔好掛紅橫額
  onFreeViewOutput: (actionLabel) => {
    showToast('出' + actionLabel + '之前，請先切去一個鏡頭視角' +
      '（而家係自由視角，唔知你想出邊部機）');
    setOutputNoticeSticky('⚠ 而家係自由視角——出圖之前要先揀一部鏡頭：' +
      '撳控制台上面嗰部機嘅名（視角列），入咗佢個視角再撳出圖。');
    noteEvent('出圖提示：自由視角撳咗「出' + actionLabel + '」，已出持久提示引去揀鏡頭');
  },
  onStatus: (msg) => {
    outputNoticeSticky = false; // 出到圖＝提示已完成使命，狀態字行返正常自動清
    const el = document.getElementById('outputStatus');
    if (el) el.textContent = msg;
    // 狀態字唔好長掛（查修輪九，Draya「頁腳長掛」批次）：出圖
    // 完成訊息睇完就算，12 秒後自動清走；有新訊息就重新計時，
    // 唔會清走啱啱出嗰句。計時器序號防舊計時清新字。
    const seq = ++outputStatusSeq;
    setTimeout(() => {
      if (seq === outputStatusSeq && el) el.textContent = '';
    }, 12000);
  },
  requestLayout: () => doLayout(),
});

// 面板（清單／工具列／undo 掣）同場景現況對齊——每次改動完都嗌一次
function syncUi() {
  const data = sceneService.getData();
  panel.refresh(data, editor.getSelectionId(), {
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    isLocked: (id) => editor.isLocked(id),
  });
  cameraPanel.refresh(data, editor.getSelectedCameraId(), {
    canDelete: !!data && (data.cameras || []).length > 1, // 至少留一部（deleteSelectedCamera 會再擋）
  });
  syncEditViewedCamBtn(); // 揀選變咗，「編輯此鏡頭」掣嘅顯隱要跟
  refreshViewButtonStates(); // 視角掣高亮跟返現行視角（程式化切視角之後都要對返）
}

// ---------- 編輯唯一通路 ----------
// 入參係「改好嘅新場景 clone」。驗證唔過：出錯誤＋rebuild 還原畫面
// （編輯層嘅即時預覽可能已經郁咗節點），現有資料同 undo 棧冇郁。
// 過到：記低改之前嗰份入 undo 棧、視乎需要轉揀選、排自動儲存。
// ---------- 編輯提交序列化（查修輪十） ----------
// commitEdit 係 async（applyData 要等驗證＋砌場景）；兩個提交
// 背靠背嚟嗰陣（實測：改完手動點 XYZ 即刻撳瞄準人物掣），
// 完成次序可以掉轉——先落實嗰個俾後落實嗰個用舊快照覆蓋
// （lost update：撳完人物掣，targetPoint 返嚟、targetId 唔見
// 咗）。修法：所有經 commitEdit 嘅提交排隊逐個行；mutateCamera
// 嘅 clone＋改寫入埋隊入面做（唔好喺排隊之前 clone，唔係排
// 到嗰陣資料已經舊咗一截）。undo／redo 嗰兩條直行 applyData
// 嘅路冇入隊——嗰啲係用家逐下撳嘅慢動作，同面板連發唔同級，
// 暫時唔郁，邊界記喺 NOTES 輪十節。
let editChain = Promise.resolve();
function enqueueEdit(step) {
  const run = editChain.then(step);
  editChain = run.then(() => undefined, () => undefined);
  return run;
}
async function commitEdit(newData, opts = {}) {
  return enqueueEdit(() => commitEditNow(newData, opts));
}
async function commitEditNow(newData, { selectAfter, coalesceKey } = {}) {
  const before = structuredClone(sceneService.getData());
  // 內容修改時間跟編輯走：唔刷新嘅話，匯出 JSON 入面嘅 updatedAt
  // 永遠停喺場景建立嗰刻，測試者對唔到「最後改動係幾時」（Draya
  // v0.10.6 回報）。undo 快照 before 保留舊值——復原連時間一齊返
  // 轉頭，語意一致。
  newData.updatedAt = new Date().toISOString();
  const result = await sceneService.applyData(newData);
  if (!result.ok) {
    showValidationNotice(result.message);
    sceneService.rebuild();
    return false;
  }
  hideError();
  history.pushBefore(before, coalesceKey);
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

// ---------- 鏡頭編輯（階段 2 第五塊：增刪改名／擺位／參數） ----------
// 全部經 commitEdit 唯一通路（clone → 改 → 驗證＋原子套用 → undo →
// 自動儲存），同實體編輯同一套關卡。鏡頭資料本身冇 locked 欄，
// 唔使鎖定檢查。改完參數（焦距／畫幅／企位）嗰陣，視錐、出圖、
// 預覽、安全框全部跟資料喺套用嗰刻重計——共用鏡頭層嗰條 FOV
// 公式，唔會各計各（onSceneChanged 一次過同步晒各層）。
async function mutateCamera(id, fn, coalesceKey) {
  // clone＋改寫＋套用成個入隊（見 commitEdit 序列化註）：面板
  // 連發（滑桿／輸入／掣）係 lost update 嘅來源，唔好喺隊外
  // clone 定先。
  return enqueueEdit(() => {
    const data = sceneService.getData();
    if (!data || !id) return false;
    const newData = structuredClone(data);
    const cam = (newData.cameras || []).find((c) => c.id === id);
    if (!cam) return false;
    fn(cam, newData);
    return commitEditNow(newData, { coalesceKey });
  });
}

// 改機位之後嘅瞄準提示（查修輪九，Draya 回報「改位置靜靜
// 重瞄」）：冇釘死目標點（direction）嘅鏡頭，改位置嗰陣瞄準
// 會跟住重計（目標唔郁、部機郁咗，方向必然變）——行為本身
// 啱（唔係就變咗改位＝改埋目標），但唔出聲就係「靜靜雞變
// 咗」。所以落實之後比較前後瞄準角，郁過 1° 以上就出 toast
// 講明新角度；部機出咗房殼（房外望入）嗰陣順手講埋，唔好
// 俾用家對住個黑畫面估。出唔出聲嘅準則寫明：角度郁 ≤1°
// （輸入夾值／湊整嗰種微動）唔嘈，費事拖兩下彈十次。
async function noteAimAfterMove(id, beforeSnapshot, beforeData) {
  if (!id || !beforeSnapshot || !beforeData) return;
  const afterData = sceneService.getData();
  const afterCam = afterData && afterData.cameras.find((c) => c.id === id);
  if (!afterCam) return;
  const before = aimAnglesOf(beforeData, beforeSnapshot);
  const after = aimAnglesOf(afterData, afterCam);
  const moved = Math.abs(after.yawDeg - before.yawDeg) > 1 ||
    Math.abs(after.pitchDeg - before.pitchDeg) > 1;
  const p = afterCam.position;
  // 房殼界（同 frustum-layer 房殼口徑一致：後牆 z=-2、左牆
  // x=-2.5、前／右 +3、頂 2.6）——出咗呢個範圍即係房外望入
  const outside = p.x < -2.5 || p.x > 3 || p.z < -2 || p.z > 3 || p.y > 2.6;
  if (!moved && !outside) return;
  let msg = '';
  if (moved) {
    msg = '鏡頭位置改咗，瞄準方向已跟住更新（水平 ' + Math.round(after.yawDeg) +
      '°／垂直 ' + Math.round(after.pitchDeg) + '°）——想改方向用瞄準滑桿。';
  }
  if (outside) msg += (msg ? ' ' : '') + '留意：鏡頭而家喺房外（望入嚟）。';
  if (msg) showToast(msg);
}
// 拖之前攞定嗰部機嘅快照（mutate 會改埋舊 data 入面嗰份，
// 要比較前後就要先 clone 一份出嚟）
function cameraSnapshot(id) {
  const data = sceneService.getData();
  const cam = data && data.cameras.find((c) => c.id === id);
  return { data, snapshot: cam ? structuredClone(cam) : null };
}

// 拖鏡頭標記鬆手：x／z 寫入（y 唔郁——拖移平面跟返鏡頭自己高度，
// 高度係面板滑桿嘅事，兩條路唔好混埋）
async function commitCameraMove(id, x, z) {
  const { data, snapshot } = cameraSnapshot(id);
  await mutateCamera(id, (cam) => {
    cam.position.x = round2(x);
    cam.position.z = round2(z);
  });
  await noteAimAfterMove(id, snapshot, data);
}

// 加入鏡頭嘅出生範圍：房殼（同 frustum-layer 房殼口徑一致——後牆
// 平面 z=-2、左牆平面 x=-2.5、前／右地板邊 +3、頂 2.6）向內縮
// 0.3 米邊距。查修輪六根因：舊版用半徑 3 米螺旋出機，第三部新機
// 已經出 (0.26, 1.6, -2.99)——喺後牆後面；第五部出 (-2.95, ·, -0.52)
// ——喺左牆後面；切入嗰部機視角成幅黑牆（阿瑤＋Draya 兩邊獨立
// 撞到）。新機一定要生喺房殼之內，唔好生喺任何牆後面。
// v0.2 起出生範圍唔再寫死常數：addCamera 嗰陣按場景經
// scene-bounds.cameraSpawnArea(data) 計——冇 bounds 就計返
// { minX: -2.2, maxX: 2.7, minZ: -1.7, maxZ: 2.7 } 逐位照舊。
// 出生候補（查修輪七改）：以基準鏡頭為心，環形半徑逐圈加大
// （0.85／1.7／2.55 米），每圈 8 個方向。輪六嗰套固定 4 個偏移
// 循環有疊位缺陷——阿瑤實測連加到鏡頭 6 同鏡頭 1 完全重位、
// 鏡頭 7 同鏡頭 3 重位：疊住嗰部喺畫面完全隱形，揀唔到又唔知
// 佢存在。搜尋規則見 addCamera 入面。
const CAM_SPAWN_RINGS = [0.85, 1.7, 2.55];
const CAM_SPAWN_MIN_GAP = 0.3; // 新機同任何現有鏡頭嘅最小平面距離（米）

// 加入鏡頭：預設企位要「出得嚟即刻用得」——喺現行鏡頭（揀中嗰部，
// 冇揀就場景選用嗰部，再冇就第一部）附近偏移少少，再夾入房殼出生
// 範圍（基準機就算俾人拖咗出房外，新機都唔會跟出牆後）；冇任何
// 鏡頭嗰陣用房內預設位。高度 1.6 米平視、望住場景中心
// （targetPoint (0,1,0)），35mm／16:9／安全框＋格線開。加完自動
// 揀中，新嗰部即刻喺鏡頭工具列改得名、改得參數。
async function addCamera() {
  const data = sceneService.getData();
  if (!data) return;
  const taken = (x) => data.objects.some((o) => o.id === x) ||
    data.characters.some((c) => c.id === x) || data.cameras.some((c) => c.id === x);
  let n = data.cameras.length + 1;
  let id = 'cam_' + n;
  while (taken(id)) { n += 1; id = 'cam_' + n; }
  const clampSpawn = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
  const base = data.cameras.find((c) => c.id === editor.getSelectedCameraId()) ||
    data.cameras.find((c) => c.id === data.activeCameraId) || data.cameras[0] || null;
  const spawnArea = cameraSpawnArea(data); // 出生範圍跟場景 bounds（冇 bounds = 舊房殼範圍，逐位照舊）
  let spawnX = Math.max(spawnArea.minX, Math.min(spawnArea.maxX, 2.2)),
      spawnZ = Math.max(spawnArea.minZ, Math.min(spawnArea.maxZ, 2.2)); // 一部鏡頭都冇嗰陣嘅場內預設位（夾入出生範圍）
  if (base) {
    // 候補搜尋（查修輪七）：逐圈逐方向試，夾入出生範圍之後，
    // 同任何現有鏡頭平面距離 <0.3 米嘅位跳過（疊位缺陷，見
    // CAM_SPAWN_RINGS 註解）；全部候補都俾人佔晒（或者基準機
    // 喺房外、夾完啲位塌埋一齊）就攞成輪入面「離現有鏡頭最遠」
    // 嗰個候補兜底——點都唔好正疊，但亦唔好因為冇位就加唔到機。
    let chosen = null, fallback = null, fallbackClear = -Infinity;
    for (const r of CAM_SPAWN_RINGS) {
      for (let k = 0; k < 8 && !chosen; k++) {
        const a = k * Math.PI / 4;
        const cx = clampSpawn(base.position.x + Math.cos(a) * r, spawnArea.minX, spawnArea.maxX);
        const cz = clampSpawn(base.position.z + Math.sin(a) * r, spawnArea.minZ, spawnArea.maxZ);
        const clear = Math.min(...data.cameras.map((c) =>
          Math.hypot(c.position.x - cx, c.position.z - cz)));
        if (clear > fallbackClear) { fallbackClear = clear; fallback = { x: cx, z: cz }; }
        if (clear >= CAM_SPAWN_MIN_GAP) chosen = { x: cx, z: cz };
      }
      if (chosen) break;
    }
    const pick = chosen || fallback;
    if (pick) { spawnX = pick.x; spawnZ = pick.z; }
  }
  const newCam = {
    id,
    name: '鏡頭' + n,
    position: {
      x: round2(spawnX),
      y: 1.6,
      z: round2(spawnZ),
    },
    targetPoint: { x: 0, y: 1, z: 0 },
    focalLengthMm: 35,
    aspectRatio: '16:9',
    angle: 'eye_level',
    safeFrame: true,
    gridLines: true,
  };
  const newData = structuredClone(data);
  newData.cameras.push(newCam);
  if (await commitEdit(newData)) {
    editor.selectCameraById(id);
    // 喺鏡頭視角嗰陣加機：新機俾人揀中嚟編輯，預覽要跟住去
    // 新機——唔跟嘅話面板編緊新機、畫面仲係舊機嗰個視角，又
    // 係阿瑤回報嗰種「三處唔同機」（查修輪十第 2 項）。
    if (cameraLayer.getActiveView() !== 'free') {
      cameraLayer.setView(id);
      refreshViewButtonStates();
    }
  }
}

// 複製揀中鏡頭：忠實複製（焦距／畫幅／對準照跟），偏移 (0.4, 0.4)
// 唔好疊正，新嗰部自動揀中
async function duplicateSelectedCamera() {
  const id = editor.getSelectedCameraId();
  const data = sceneService.getData();
  if (!id || !data) return;
  const src = data.cameras.find((c) => c.id === id);
  if (!src) return;
  const taken = (x) => data.objects.some((o) => o.id === x) ||
    data.characters.some((c) => c.id === x) || data.cameras.some((c) => c.id === x);
  let newId = id + '_copy';
  for (let k = 2; taken(newId); k += 1) newId = id + '_copy' + k;
  const camRange = cameraRange(data); // 同編輯層拖鏡頭範圍一致（跟場景 bounds；冇 bounds = ±5.5 照舊）
  const clampCam = (v, axis) => Math.max(axis === 'x' ? camRange.minX : camRange.minZ, Math.min(axis === 'x' ? camRange.maxX : camRange.maxZ, v));
  const copy = structuredClone(src);
  copy.id = newId;
  copy.name = (src.name || src.id) + '（複本）';
  copy.position = {
    x: round2(clampCam(src.position.x + 0.4, 'x')),
    y: src.position.y || 0,
    z: round2(clampCam(src.position.z + 0.4, 'z')),
  };
  const newData = structuredClone(data);
  newData.cameras.push(copy);
  if (await commitEdit(newData)) {
    editor.selectCameraById(newId);
    // 同 addCamera：鏡頭視角嗰陣複製，預覽跟去新嗰部（查修輪十）
    if (cameraLayer.getActiveView() !== 'free') {
      cameraLayer.setView(newId);
      refreshViewButtonStates();
    }
  }
}

// 刪除揀中鏡頭：至少留一部（得返一部嗰陣出聲唔刪，面板嗰邊亦已
// disable）；刪咗嗰部係場景 activeCameraId 嗰陣，改指去剩下第一部，
// 唔好留個懸空 id（視錐高亮嗰邊本身有 fallback，呢度再做實啲）。
// 唔使確認對話框：undo 係安全網（同實體刪除一致）。
async function deleteSelectedCamera() {
  const id = editor.getSelectedCameraId();
  const data = sceneService.getData();
  if (!id || !data) return;
  if ((data.cameras || []).length <= 1) {
    showToast('得返呢一部鏡頭，唔刪得——至少留一部鏡頭喺場景。');
    return;
  }
  const newData = structuredClone(data);
  newData.cameras = newData.cameras.filter((c) => c.id !== id);
  if (newData.activeCameraId === id) {
    newData.activeCameraId = newData.cameras[0] ? newData.cameras[0].id : undefined;
    if (newData.activeCameraId === undefined) delete newData.activeCameraId;
  }
  await commitEdit(newData); // 揀選會喺套用後發現部機唔見咗而自動取消（editor.refreshScene 處理）
}

async function renameSelectedCamera(name) {
  const id = editor.getSelectedCameraId();
  if (!id) return;
  const trimmed = String(name || '').trim();
  if (!trimmed) {
    showToast('鏡頭名唔可以係空白，今次改名取消。');
    // 輸入框要即刻還原返現名（查修輪九，Draya 實測回報「改名
    // 留空變空欄」）：舊寫法淨係嗌 syncUi 靠面板 refresh 還原，
    // 但 refresh 有「輸入框 focus 中唔覆寫」嘅打字保護——用家
    // 清空嗰陣輸入框多數仲 focus 緊，refresh 會跳過佢，空欄
    // 就咁留低（意圖啱、機制漏咗呢一步）。拒絕嗰陣喺呢度直接
    // 寫返現名入框，唔經 refresh；syncUi 照嗌（其他 UI 對齊）。
    const data = sceneService.getData();
    const cam = data && data.cameras.find((c) => c.id === id);
    const input = document.getElementById('camNameInput');
    if (input && cam) input.value = cam.name || cam.id;
    syncUi();
    return;
  }
  await mutateCamera(id, (cam) => { cam.name = trimmed; });
}

// 高度滑桿鬆手：position.y 寫入（街外望入嗰種高低角度靠呢度改；
// 拖移唔郁 y，兩條路分工喺 editor-layer 檔頭寫明）
async function commitSelectedCameraHeight(y) {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam) => {
    cam.position.y = round2(y);
  }, 'cam-height:' + id); // 滑桿連續調整合併做一個 undo 步（history 合併鍵）
}

// 位置數字輸入：x／z 一次過寫入（範圍喺面板嗰邊夾好，同拖鏡頭一致）
async function commitSelectedCameraPosition(x, z) {
  const id = editor.getSelectedCameraId();
  const { data, snapshot } = cameraSnapshot(id);
  await mutateCamera(id, (cam) => {
    cam.position.x = round2(x);
    cam.position.z = round2(z);
  });
  await noteAimAfterMove(id, snapshot, data);
}

// 瞄準滑桿鬆手：按新方位／俯仰角＋原瞄準距離，換算返 targetPoint
// 寫入（換算喺 scene-builder，同 resolveTarget 同一出處，唔另立
// 平行狀態）。寫入嗰陣清走 targetId 同 direction：查修輪九起
// resolveTarget 係 targetPoint 行先（手動優先），唔清 targetId
// 技術上都生效——但清走先係啱嘅語義：部機由「跟住人物」烘焙
// （bake）成「固定望住嗰點」，唔好留住一個唔再生效嘅 targetId
// 喺資料入面誤導之後嘅人（同 JSON 匯出）。用家撳得瞄準滑桿，
// 就係要嗰一刻嗰個方向，烘焙係唯一一致嘅語義。
// 距離照原瞄準距離保留：淨轉方向，唔好順手拉近拉遠。
async function commitSelectedCameraAim(yawDeg, pitchDeg) {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam, data) => {
    const { distance } = aimAnglesOf(data, cam);
    const tp = targetPointForAim(cam, yawDeg, pitchDeg, distance);
    cam.targetPoint = { x: round2(tp.x), y: round2(tp.y), z: round2(tp.z) };
    delete cam.targetId;
    delete cam.direction;
  }, 'cam-aim:' + id); // 方向鍵逐度撳嗰串合併做一個 undo 步（阿瑤回報逐 1° 計）
}

// 瞄準選擇（查修輪十）：三種模式互斥，全部經 mutateCamera 唯一
// 通路。三種都清埋另外兩種瞄準欄——resolveTarget 嘅優先序係
// 「手動點行先」，留住舊欄位會令模式表面轉咗、實際冇轉（同
// commitSelectedCameraAim 烘焙嗰陣清 targetId 同一個道理）。
// 跟人（targetId）：部機跟住嗰個人郁，坐姿嗰陣自動瞄頭
// （scene-builder resolveTarget 嘅坐姿規則，查修輪九）。
async function commitSelectedCameraAimTarget(characterId) {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam) => {
    cam.targetId = characterId;
    delete cam.targetPoint;
    delete cam.direction;
  });
}
// 手動點：將「而家實際瞄緊嗰點」烘焙成 targetPoint（同瞄準
// 滑桿嗰套烘焙一致）——撳嗰下畫面唔跳，之後部機固定望嗰點，
// 想再改就打 XYZ 或者拉滑桿。
async function commitSelectedCameraAimManual() {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam, data) => {
    const t = resolveTarget(data, cam);
    cam.targetPoint = { x: round2(t.x), y: round2(t.y), z: round2(t.z) };
    delete cam.targetId;
    delete cam.direction;
  });
}
// 手動點 XYZ 直接改：用家打嘅點就係 targetPoint。
async function commitSelectedCameraAimPoint(point) {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam) => {
    cam.targetPoint = { x: round2(point.x), y: round2(point.y), z: round2(point.z) };
    delete cam.targetId;
    delete cam.direction;
  });
}
// 自由方向：清 targetId／targetPoint，部機跟返 direction
// （冇 direction 嗰陣 resolveTarget 有預設方向兜底）。
async function commitSelectedCameraAimFree() {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam) => {
    delete cam.targetId;
    delete cam.targetPoint;
  });
}

// 焦距寫入：schema 收 8–300，面板滑桿俾 14–135＋快掣 24/35/50/85
async function commitSelectedCameraFocal(mm) {
  const id = editor.getSelectedCameraId();
  await mutateCamera(id, (cam) => {
    cam.focalLengthMm = Math.round(mm);
  }, 'cam-focal:' + id); // 滑桿連續調整合併做一個 undo 步
}

// 畫幅寫入：一撳即落實（離散揀，同姿勢掣同一套）；值域由面板限制
// 做 schema 合法嗰三個，驗證嗰關會再擋一次
async function commitSelectedCameraAspect(ratio) {
  await mutateCamera(editor.getSelectedCameraId(), (cam) => {
    cam.aspectRatio = ratio;
  });
}

async function commitRotate(deg) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = [...newData.objects, ...newData.characters].find((e) => e.id === id);
  if (!ent) return;
  ent.rotationY = deg;
  await commitEdit(newData, { coalesceKey: 'rotate:' + id }); // 滑桿連續調整合併做一個 undo 步
}

// 複製揀中實體（物件＋人物共用）：原位偏移 0.3 米生一份（唔好疊正），
// id 唯一、新嗰份自動揀中。複本係忠實複製——scale／旋轉／鎖定／
// 隱藏／姿勢／外觀／supportId 照跟原物（鎖定咗嗰件複出嚟都係鎖定，
// 用家喺新嗰份度解鎖就得）。人物複本跟返 offset 之後同支撐物嘅
// 水平對位靠用家自己拖返，supportId 只計坐面高度（砌圖層既有限制）。
async function duplicateSelected() {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data) return;
  const srcObj = data.objects.find((o) => o.id === id);
  const srcChar = srcObj ? null : data.characters.find((c) => c.id === id);
  const src = srcObj || srcChar;
  if (!src) return;
  const taken = (x) => data.objects.some((o) => o.id === x) ||
    data.characters.some((c) => c.id === x);
  let newId = id + '_copy';
  for (let n = 2; taken(newId); n += 1) newId = id + '_copy' + n;
  const floorRange = entityDragRange(data); // 同編輯層拖移範圍一致（跟場景 bounds；冇 bounds = ±2.9 照舊）
  const clampFloor = (v, axis) => Math.max(axis === 'x' ? floorRange.minX : floorRange.minZ, Math.min(axis === 'x' ? floorRange.maxX : floorRange.maxZ, v));
  const copy = structuredClone(src);
  copy.id = newId;
  copy.name = (src.name || src.assetId || src.base) + '（複本）';
  copy.position = {
    x: round2(clampFloor(src.position.x + 0.3, 'x')),
    y: src.position.y || 0,
    z: round2(clampFloor(src.position.z + 0.3, 'z')),
  };
  const newData = structuredClone(data);
  if (srcObj) newData.objects.push(copy);
  else newData.characters.push(copy);
  await commitEdit(newData, { selectAfter: newId });
}

// 縮放寫入：滑桿鬆手嗰刻先行呢度（郁緊嗰陣齋預覽，見 editor.scaleLive）。
// scale 欄只喺物件——人物身高行下面 commitHeightScale 嗰條（heightScale 欄）。
async function commitScale(scale) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = newData.objects.find((o) => o.id === id);
  if (!ent) return;
  ent.scale = round2(scale);
  await commitEdit(newData, { coalesceKey: 'scale:' + id }); // 滑桿連續調整合併做一個 undo 步
}

// 身高寫入：滑桿鬆手嗰刻先行呢度（郁緊嗰陣齋預覽，見
// editor.heightScaleLive）。heightScale 係 schema v0.1 本身有嘅
// 人物欄（0＜x≤2），滑桿範圍 0.9–1.1 只係微調；套用嗰陣砌圖層
// 會按新值重砌（真人物 group.scale.y、佔位人物按身高計比例）。
async function commitHeightScale(scale) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = newData.characters.find((c) => c.id === id);
  if (!ent) return;
  ent.heightScale = round2(scale);
  await commitEdit(newData, { coalesceKey: 'height:' + id }); // 滑桿連續調整合併做一個 undo 步
}

// 姿勢套用：工具列姿勢掣一撳即寫入 pose 欄，套用後砌圖層按
// character-rig 嘅姿勢數據重砌（骨骼旋轉＋坐姿坐面高度行返既有
// 邏輯）。supportId 唔郁：佢只影響坐姿嘅坐面高度，企姿嗰陣唔生效，
// 留返喺資料度唔會出錯；坐姿冇 supportId 就用預設坐面高度 0.45 米
// （同標準餐椅面一致，擺落餐椅／凳前面視覺上就對位）。
async function commitPose(poseId) {
  const id = editor.getSelectionId();
  const data = sceneService.getData();
  if (!id || !data || editor.isLocked(id)) return;
  const newData = structuredClone(data);
  const ent = newData.characters.find((c) => c.id === id);
  if (!ent) return;
  ent.pose = poseId;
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

// 加入人物：揀一個基底即入場——企立姿勢、生喺空地板位（見
// 下 findCharacterSpawn）、自動揀中方便即刻拖位同轉姿勢。
// 外觀唔填（砌圖層用返 GLB 出廠色／佔位預設色），之後要改色
// 行場景 JSON 或者日後嘅外觀 UI，唔喺今塊。
// ---------- 新人物出生位：揀空地板位 ----------
// 舊法用場景中心細螺旋（半徑 ≤0.75 米圍住 (0, 0.6)）——中心有
// 傢俬嗰陣人物直接生喺傢俬入面／同其他人重疊（阿瑤 v0.10.6
// 回報：女孩同梳化扶手相交、男孩俾成人遮住）。改法：房殼內預
// 設一格格候補位，逐格計「淨空」＝到最近阻擋物中心距 − 對方
// 佔位半徑，揀淨空最大嗰格。第一個人去全場最空嗰度；之後嗰啲
// 因為前人已成阻擋，自然去第二空嘅位——唔使隨機都自動錯開。
// 傢俬佔位半徑＝目錄平面尺寸半對角線＋0.3 米邊距（保守：寧願
// 企遠啲都唔好相交）；地毯平貼地面、企上去好正常，唔計阻擋。
// 人物阻擋半徑 0.3 米——兩個人中心距要 ≥ 淨空＋0.3，先唔會疊。
// 鏡頭障礙（查修輪七加，阿瑤 v0.10.7 實測）：舊版淨空冇計鏡頭
// ——男孩生喺鏡頭 1 視錐入面，喺中景前景擋咗大半個畫面；第 4 人
// 又生到貼住前人。修法兩樣：(a) 鏡頭點本身＋視錐近段（出鏡頭
// 2.5 米內嗰截，前景擋鏡最勁嗰段）當障礙——沿視線每 0.6 米放
// 一個佔位圓，半徑跟嗰點嘅錐體橫闊（tanH × 距離）＋0.25 米邊距；
// (b) 人物之間 0.55 米改硬性下限：候補位同任何現有人物近過
// 0.55 米直出局，唔理淨空幾大；全部出局先跌返淨空最大嗰格
// 兜底（場景塞滿嗰陣都要生到人，唔好靜靜唔加）。
// 分散計分（查修輪九加，Draya v0.10.8 回報「連續加入嗰陣出
// 生鏈漂入角落、人物壓人物」）：候補位得 30 格、淨空最大嗰
// 幾格往往貼埋同一邊，淨計淨空嗰陣連加幾個人會順住同一個
// 角落排隊（前人成阻擋之後，隔籬嗰格又變最大）。修法：計分
// 加分散項——「去到最近現有人物嘅距離」（封頂 2 米）× 0.6，
// 令人傾向散開成間房；硬下限同障礙規則唔變，分散只係同分
// 附近嘅傾向，唔會為咗散而企入傢俬／鏡頭前面（淨空始終係
// 主項）。冇現有人物嗰陣分散項劃一 0，第一個人行為同舊版
// 完全一樣。
const CHAR_SPAWN_SPOTS = [];
for (const sx of [-1.9, -1.0, -0.1, 0.8, 1.7, 2.5]) {
  for (const sz of [-1.4, -0.5, 0.4, 1.3, 2.2]) CHAR_SPAWN_SPOTS.push({ x: sx, z: sz });
}
// 出生格網跟場景走（v0.2 使能輪）：冇自帶 bounds 就用上面
// 房內寫死格網（逐位照舊）；有 bounds 就按 bounds 內縮 0.6 米
// 生一個約 1.1 米間距嘅格網，出生位唔會出界。
function characterSpawnSpots(data) {
  if (!hasCustomBounds(data)) return CHAR_SPAWN_SPOTS;
  const b = boundsOf(data);
  const minX = b.minX + 0.6, maxX = b.maxX - 0.6, minZ = b.minZ + 0.6, maxZ = b.maxZ - 0.6;
  const spots = [];
  if (maxX > minX && maxZ > minZ) {
    for (let x = minX; x <= maxX + 1e-9; x += 1.1) {
      for (let z = minZ; z <= maxZ + 1e-9; z += 1.1) {
        spots.push({ x: Math.round(x * 100) / 100, z: Math.round(z * 100) / 100 });
      }
    }
  }
  return spots.length ? spots : [{ x: (b.minX + b.maxX) / 2, z: (b.minZ + b.maxZ) / 2 }];
}
const CHAR_MIN_GAP = 0.55;      // 人物之間硬性最小中心距（米）
const CAM_NEAR_FRUSTUM_LEN = 2.5; // 視錐近段障礙計到出鏡頭幾遠（米）
// 出生位要喺「而家睇得到」嘅範圍（查修輪十，阿瑤 v0.11.0 回報
// 新人物生喺前景底部、俾控制台遮住）：候補位投影去而家自由
// 視角嘅畫布，入到畫面（左右／頂留少少邊）＋唔落入開住嘅 sheet
// 面板（加入人物面板本身就蓋住畫布下段）遮住嗰部分，先算
// 「睇得到」。控制台唔使另計——版面本身已經將畫布讓咗出嚟
// （doLayout），畫布矩形唔包控制台。呢個只係偏好：硬規則
// （淨空／視錐障礙／人物下限距）行先，睇得到嗰啲位冇一個合
// 格嗰陣，跌返全格網嗰套舊結果，唔好為咗「睇得到」而企入
// 傢俬或者貼住人。
function spawnSpotVisible(spot) {
  const cam = cameraLayer.editorCam;
  const rect = renderLayer.canvas.getBoundingClientRect();
  if (!cam || !rect.width || !rect.height) return false;
  cam.updateMatrixWorld();
  const v = new THREE.Vector3(spot.x, 0.9, spot.z).project(cam); // 用人物中段高度判，唔齋睇腳點
  if (v.z > 1 || v.z < -1) return false; // 鏡頭後面或者遠平面之外
  if (Math.abs(v.x) > 0.92 || v.y > 0.92) return false; // 左右／頂出框（留邊）
  // 底部留帶（NDC −0.80 以下唔用）：嗰度係畫布最貼近控制台
  // 嗰截，人物生喺度視覺上就係「俾控制台遮住」（阿瑤原回報）。
  // 唔好齋靠下面嘅面板矩形判——加入人物面板嘅掣係先閂面板
  // 先嗌加人（edit-panel 既定流程），計出生位嗰陣面板已經
  // 閂咗，矩形判唔到；底部留帶先係實際守得住嗰條線。面板
  // 矩形檢查保留，俾其他「面板開住嗰陣加人」嘅路徑兜底。
  if (v.y < -0.80) return false;
  const screenY = rect.top + (1 - (v.y + 1) / 2) * rect.height;
  for (const p of document.querySelectorAll('.sheetPanel')) {
    if (p.style.display === 'flex' && screenY > p.getBoundingClientRect().top - 6) return false;
  }
  return true;
}
function findCharacterSpawn(data, viewFilter = null) {
  const blockers = [];
  for (const o of data.objects || []) {
    if (o.assetId === 'rug') continue; // 地毯企得人，唔計阻擋
    const s = ASSET_SIZE[o.assetId];
    if (!s) continue;
    const sc = o.scale || 1;
    blockers.push({ x: o.position.x, z: o.position.z, r: 0.5 * Math.hypot(s.w * sc, s.d * sc) + 0.3 });
  }
  for (const c of data.characters || []) {
    blockers.push({ x: c.position.x, z: c.position.z, r: 0.3 });
  }
  for (const cam of data.cameras || []) {
    // 鏡頭點：人物唔好生正喺部機前面／隔籬（會成個前景俾佢食晒）
    blockers.push({ x: cam.position.x, z: cam.position.z, r: 0.55 });
    // 視錐近段：沿視線（投影去平面）逐段放佔位圓，半徑＝嗰段
    // 錐體橫闊＋邊距。視線近乎垂直嗰陣平面投影好短，佔位圓
    // 自然聚喺鏡頭點附近——嗰種機位冇「前方地板」可言，咁計啱。
    const apex = posOf(cam.position);
    const dir = resolveTarget(data, cam).sub(apex);
    const distToTarget = dir.length() || 1;
    dir.normalize();
    const tanH = Math.tan(fovFromFocal(cam.focalLengthMm || 35, cam.aspectRatio) * Math.PI / 360) *
      aspectOf(cam.aspectRatio);
    const nearLen = Math.min(CAM_NEAR_FRUSTUM_LEN, distToTarget);
    for (let t = 0.6; t <= nearLen + 1e-6; t += 0.6) {
      blockers.push({ x: apex.x + dir.x * t, z: apex.z + dir.z * t, r: tanH * t + 0.25 });
    }
  }
  const tooCloseToPerson = (spot) => (data.characters || []).some((c) =>
    Math.hypot(spot.x - c.position.x, spot.z - c.position.z) < CHAR_MIN_GAP);
  // 分散項（查修輪九）：去到最近現有人物嘅距離，封頂 2 米
  const dispersionOf = (spot) => {
    const chars = data.characters || [];
    if (!chars.length) return 0;
    let nearest = Infinity;
    for (const c of chars) {
      nearest = Math.min(nearest, Math.hypot(spot.x - c.position.x, spot.z - c.position.z));
    }
    return Math.min(nearest, 2.0);
  };
  const spots = characterSpawnSpots(data);
  const clearOf = (spot) => {
    let clear = Infinity;
    for (const b of blockers) {
      clear = Math.min(clear, Math.hypot(spot.x - b.x, spot.z - b.z) - b.r);
    }
    return clear;
  };
  // 一輪計分：回傳嗰批位入面過到硬下限嘅最佳位（冇就 null）
  const bestOf = (list) => {
    let best = null, bestScore = -Infinity;
    for (const spot of list) {
      if (tooCloseToPerson(spot)) continue; // 硬性下限：近過 0.55 米直出局
      const score = clearOf(spot) + 0.6 * dispersionOf(spot);
      if (score > bestScore) { bestScore = score; best = spot; }
    }
    return best;
  };
  // 先試「而家睇得到」嗰批（查修輪十）：有合格位就用嗰邊，
  // 冇先跌返全格網——硬規則唔為可見性讓路（見 spawnSpotVisible 註）。
  if (viewFilter) {
    const visibleBest = bestOf(spots.filter(viewFilter));
    if (visibleBest) return visibleBest;
  }
  let fallback = spots[0], fallbackClear = -Infinity;
  for (const spot of spots) {
    const clear = clearOf(spot);
    if (clear > fallbackClear) { fallbackClear = clear; fallback = spot; }
  }
  return bestOf(spots) || fallback;
}

async function addCharacter(base) {
  const data = sceneService.getData();
  if (!data) return;
  const label = CHARACTER_LABEL[base] || base;
  const sameBase = data.characters.filter((c) => c.base === base);
  // id 要場景內唯一：char_<基底>_<序號>，撞咗就逐個試落去
  let n = sameBase.length + 1;
  let id = 'char_' + base + '_' + n;
  while (data.objects.some((o) => o.id === id) || data.characters.some((c) => c.id === id)) {
    n += 1;
    id = 'char_' + base + '_' + n;
  }
  const name = sameBase.length ? label + (sameBase.length + 1) : label;
  const spawn = findCharacterSpawn(data, spawnSpotVisible);
  const newChar = {
    id, base, name,
    position: { x: spawn.x, y: 0, z: spawn.z },
    rotationY: 0, pose: 'stand', heightScale: 1,
  };
  const newData = structuredClone(data);
  newData.characters.push(newChar);
  // 新人物一入場就揀中，方便即刻拖去想擺嘅位（同加入物件一致）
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

// 回到示範場景要兩步確認（Draya v0.10.6 回報：而家一撳即重置，
// 撳錯冇得返轉頭——雖然有 undo，都唔應該要人自己發現）。
// 第一下：掣面變確認字句＋toast 講明後果，5 秒內冇第二下就自動
// 取消；第二下先真重置。唔用原生 confirm()：自動測試同 app 內
// 其餘流程都唔使處理系統對話框，風格亦同 app 一致。
let resetArmed = false;
let resetArmTimer = null;
function disarmReset() {
  resetArmed = false;
  if (resetArmTimer) { clearTimeout(resetArmTimer); resetArmTimer = null; }
  const btn = document.getElementById('resetBtn');
  if (btn) btn.textContent = '回到示範場景';
}
function onResetPressed() {
  if (!resetArmed) {
    resetArmed = true;
    const btn = document.getElementById('resetBtn');
    if (btn) btn.textContent = '真係重置？再撳一次確認';
    showToast('重置會以示範場景取代目前編輯（之後仍可 undo 復原）——5 秒內再撳一次「回到示範場景」先會執行');
    resetArmTimer = setTimeout(disarmReset, 5000);
    return;
  }
  disarmReset();
  void doReset();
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

// ---------- 場景庫（多場景＋版本紀錄＋匯出 JSON） ----------
// 儲存失敗旗：IndexedDB 寫唔入嗰陣（自動儲存失敗／場景庫操作失敗）
// 升起，控制列上面出警告條＋匯出掣——手頭場景可能邊度都未存低，
// 匯出 JSON 係最後退路，要一眼見到（Inori 事件教訓）。寫入成功就降返。
let storageFailed = false;
// 儲存失敗旗分來源記（autosave／library 各一面）：警告條喺任一
// 子系統仲失敗緊嗰陣都要留住，唔准俾另一個子系統嘅成功清走——
// Inori 假「已儲存」事件（查修輪二）：場景庫存版本寫唔入（警告
// 出咗），跟住一次自動儲存成功就將旗清埋、狀態出「已儲存」，
// 但嗰個版本根本冇落庫，reload 之後唔見咗。邊個子系統失敗，
// 就等邊個子系統下一次寫入成功先清返佢嗰面旗。
const storageFailures = { autosave: false, library: false };
function setStorageFailed(failed, source) {
  if (source) storageFailures[source] = failed;
  else { storageFailures.autosave = failed; storageFailures.library = failed; }
  const any = storageFailures.autosave || storageFailures.library;
  storageFailed = any;
  storageWarnEl.style.display = any ? 'flex' : 'none';
  doLayout(); // 警告條出／收會改變控制列高度，畫布要跟住計
}
// 場景庫寫入失敗嗰陣除咗升旗，儲存狀態字都要即刻改——佢平時淨係
// 跟自動儲存，唔郁佢就會留住上一次嘅「已儲存」呃人（同上事件）
function noteLibraryFailure() {
  setStorageFailed(true, 'library');
  panel.setSaveState('未能儲存');
}

// 場景庫面板內容跟返場景庫現況（版本清單要另外讀庫攞）
async function refreshLibraryPanel() {
  let versions = [];
  if (library.isReady() && library.activeId()) {
    const res = await library.listVersions(library.activeId());
    if (res.ok) versions = res.versions;
  }
  libraryPanel.refresh({
    entries: library.entries(),
    trashed: library.trashedEntries(),
    activeId: library.activeId(),
    versions,
  });
}

// 落實目前場景去場景庫（切換／複製目前場景之前必做）：寫唔入就
// 唔好繼續——繼續切換會唔見手頭嘢。出聲＋升儲存失敗旗，叫用家
// 先匯出 JSON 保住，回傳 false 俾呼叫方即刻停。
async function commitActiveOrWarn() {
  const data = sceneService.getData();
  if (!data || !library.isReady()) return true; // 未有場景／場景庫未起，冇嘢好落實
  const res = await library.commitActive(data);
  if (res.ok) { setStorageFailed(false, 'library'); return true; }
  noteLibraryFailure();
  recordError('場景庫落實目前場景失敗：' + res.errorName + '：' + res.errorMessage);
  showError('儲存唔到目前場景（' + res.errorName + '），今次操作取消，手頭場景冇郁到。' +
    '先撳控制列上面警告條嘅「匯出 JSON」保住手頭場景。');
  return false;
}

// 開啟另一個場景：先落實目前嗰個（唔好唔見嘢）→ 讀目標快照 →
// 經 scene-service 驗證＋原子套用 → 轉目前標記 → 清 undo（舊場景
// 嘅編輯記錄唔好帶過嚟，同匯入嗰套）→ 排自動儲存（'current' 跟住轉）
async function switchToScene(id) {
  if (!library.isReady()) return;
  if (id === library.activeId()) { libraryPanel.close(); return; }
  if (!(await commitActiveOrWarn())) return;
  const read = await library.readScene(id);
  if (!read.ok) {
    noteLibraryFailure();
    showError('讀唔到嗰個場景（' + read.errorName + '：' + read.errorMessage + '），冇切換到。');
    return;
  }
  if (!read.data) { showToast('嗰個場景嘅資料唔見咗，冇切換到。'); return; }
  const result = await sceneService.applyData(read.data);
  if (!result.ok) { showValidationNotice(result.message); return; } // 存檔資料唔合格＝驗證拒絕，行 toast 通道
  hideError();
  // 目前標記寫唔入要出聲：舊版唔理 setActive 結果，畫面切換咗、
  // 狀態又出「已儲存」，但重開 app 會返去舊場景（查修輪二）
  const act = await library.setActive(id);
  if (!act.ok) {
    noteLibraryFailure();
    recordError('切換場景後記低目前場景失敗：' + act.errorName + '：' + act.errorMessage);
    showError('場景切換咗，但「目前場景」標記寫唔入（' + act.errorName + '）——' +
      '重開 app 可能會返去舊場景，先撳警告條嘅「匯出 JSON」保住手頭場景。');
  } else {
    setStorageFailed(false, 'library');
  }
  history.clear();
  syncUi();
  scheduleAutosave();
  await refreshLibraryPanel();
}

// 新增場景：底稿用示範場景（保證過到 schema），名由場景庫起
// （未命名場景 N）；起好即刻開啟佢（switchToScene 會先落實目前嗰個）
async function createLibraryScene() {
  let demo;
  try {
    demo = await sceneService.fetchDemoData();
  } catch (e) {
    showError('新增場景失敗：' + e.message);
    return;
  }
  const res = await library.createScene(demo);
  if (!res.ok) {
    noteLibraryFailure();
    showError('新增場景寫唔入（' + res.errorName + '：' + res.errorMessage + '）。');
    return;
  }
  await switchToScene(res.entry.id);
}

async function duplicateLibraryScene(id) {
  // 複製目前場景嗰陣，場景庫入面嗰份快照要先跟返手頭最新狀態
  if (id === library.activeId() && !(await commitActiveOrWarn())) return;
  const res = await library.duplicateScene(id);
  if (!res.ok) {
    noteLibraryFailure();
    showError('複製場景失敗：' + res.errorMessage);
    return;
  }
  setStorageFailed(false, 'library');
  await refreshLibraryPanel();
}

async function renameLibraryScene(id, name) {
  const res = await library.renameScene(id, name);
  if (!res.ok) {
    noteLibraryFailure();
    showError('改名寫唔入：' + res.errorMessage);
    return;
  }
  setStorageFailed(false, 'library');
  // 改嘅係目前場景：手頭資料同畫面標題要跟住轉（經套用路，唔入 undo）
  if (id === library.activeId() && res.data) {
    const applied = await sceneService.applyData(res.data);
    if (applied.ok) { syncUi(); scheduleAutosave(); }
  }
  await refreshLibraryPanel();
}

// 刪除場景（軟刪除，入最近刪除）：刪目前嗰個嗰陣，要先切去
// 最近用過嘅另一個場景先刪得——得返一個嗰陣唔俾刪，唔好刪到冇場景用
async function trashLibraryScene(id) {
  if (id === library.activeId()) {
    const others = library.entries().filter((e) => e.id !== id);
    if (!others.length) {
      showToast('得返呢一個場景，唔刪得——先新增多一個場景，先刪到呢個。');
      return;
    }
    if (!(await commitActiveOrWarn())) return;
    const target = others[0];
    const read = await library.readScene(target.id);
    if (!read.ok || !read.data) { showError('切換唔到去另一個場景，今次刪除取消。'); return; }
    const applied = await sceneService.applyData(read.data);
    if (!applied.ok) { showValidationNotice(applied.message); return; } // 存檔資料唔合格＝驗證拒絕，行 toast 通道
    const act = await library.setActive(target.id);
    if (!act.ok) {
      noteLibraryFailure();
      recordError('刪除目前場景前切換標記寫入失敗：' + act.errorName + '：' + act.errorMessage);
    }
    history.clear();
    syncUi();
    scheduleAutosave();
  }
  const res = await library.trashScene(id);
  if (!res.ok) { noteLibraryFailure(); showError('刪除寫唔入：' + res.errorMessage); return; }
  setStorageFailed(false, 'library');
  hideError();
  await refreshLibraryPanel();
}

async function restoreTrashedScene(id) {
  const res = await library.restoreScene(id);
  if (!res.ok) { noteLibraryFailure(); showError('還原寫唔入：' + res.errorMessage); return; }
  setStorageFailed(false, 'library');
  await refreshLibraryPanel();
}

async function purgeTrashedScene(id) {
  const res = await library.purgeScene(id);
  if (!res.ok) { noteLibraryFailure(); showError('徹底刪除失敗：' + res.errorMessage); return; }
  setStorageFailed(false, 'library');
  await refreshLibraryPanel();
}

// 存一個版本：目前場景成份快照落庫，連用家填嘅標籤（冇填就時間分得出）
async function saveSceneVersion(label) {
  const data = sceneService.getData();
  if (!data || !library.activeId()) return;
  const res = await library.addVersion(library.activeId(), label, data);
  if (!res.ok) {
    noteLibraryFailure();
    recordError('存版本寫入失敗：' + res.errorName + '：' + res.errorMessage);
    showError('存版本寫唔入（' + res.errorName + '）——想保住呢個定案位，先匯出 JSON。');
    return;
  }
  setStorageFailed(false, 'library');
  await refreshLibraryPanel();
}

// 回復去一個舊版本，兩重保障（任務規格）：
//   一、回復之前自動將目前狀態存一個版本（標籤「回復前自動存檔」）；
//   二、回復本身經 commitEdit 行，目前狀態入埋 undo 棧。
// 自動存檔寫唔入嗰陣唔好靜靜照回復：出聲講明今次靠 undo 返轉頭。
async function restoreSceneVersion(vid) {
  const sceneId = library.activeId();
  if (!sceneId) return;
  const got = await library.getVersion(sceneId, vid);
  if (!got.ok) { noteLibraryFailure(); showError('讀唔到版本清單：' + got.errorMessage); return; }
  if (!got.version) { showToast('嗰個版本唔見咗，冇回復到。'); return; }
  const current = sceneService.getData();
  if (current) {
    const auto = await library.addVersion(sceneId, '回復前自動存檔', current);
    if (!auto.ok) {
      noteLibraryFailure();
      recordError('回復版本前自動存檔寫入失敗：' + auto.errorName + '：' + auto.errorMessage);
      showError('留意：回復前自動存檔寫唔入（' + auto.errorName + '），今次回復只靠「復原」掣返轉頭。');
    }
  }
  const ok = await commitEdit(structuredClone(got.version.data), { selectAfter: null });
  if (ok) { setStorageFailed(false, 'library'); await refreshLibraryPanel(); }
}

async function deleteSceneVersion(vid) {
  const sceneId = library.activeId();
  if (!sceneId) return;
  const res = await library.removeVersion(sceneId, vid);
  if (!res.ok) { noteLibraryFailure(); showError('刪除版本寫唔入：' + res.errorMessage); return; }
  setStorageFailed(false, 'library');
  await refreshLibraryPanel();
}

// ---------- 匯出／匯入 JSON ----------
// 匯出：目前場景成份 JSON 下載（跟 schema v0.1，就係真源嗰份格式），
// 同時出全文框（iOS 下載靜靜失敗嗰陣，全選複製都攞得返——跟診斷
// 報告嗰套後備路）。匯入行返上面 fileInput 嗰條既有路（驗證先套用）。
let lastExport = { text: '', filename: '' };
function exportSceneJson() {
  const data = sceneService.getData();
  if (!data) return;
  const text = JSON.stringify(data, null, 2);
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  const filename = 'studio-scene-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
    '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.json';
  lastExport = { text, filename };
  downloadBlobFile(new Blob([text], { type: 'application/json' }), filename);
  const box = document.getElementById('jsonBox');
  const textEl = document.getElementById('jsonText');
  textEl.value = text;
  box.style.display = 'flex';
  textEl.focus();
  textEl.select();
}
document.getElementById('jsonDownloadBtn').addEventListener('click', () => {
  if (lastExport.text) {
    downloadBlobFile(new Blob([lastExport.text], { type: 'application/json' }), lastExport.filename);
  }
});
document.getElementById('jsonCloseBtn').addEventListener('click', () => {
  document.getElementById('jsonBox').style.display = 'none';
});
document.getElementById('storageWarnExportBtn').addEventListener('click', () => exportSceneJson());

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
  // 初始字眼（查修輪七改，Inori 回報誤導）：舊版寫「未有紀錄」，
  // 報告成句係「最近一次自動儲存未有紀錄」——reload 成功還原
  // 咗嗰陣都會咁寫，睇落似上次冇存到／存檔唔見咗。其實呢個
  // 欄位只計「今次開機之後」嘅新儲存，开机還原嗰份唔經呢度。
  // 改到講明範圍；開機還原成功嗰陣 bootScene 會再寫準啲。
  lastSave: '未有新紀錄（今次開機後未儲存過；上次嗰份有冇讀返嚟，睇開機記錄）',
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
      setStorageFailed(false, 'autosave'); // 寫得返入：淨係清自動儲存嗰面旗，場景庫嗰面要等場景庫自己寫入成功先清（查修輪二）
    } else {
      storageStatus.consecutiveFailures += 1;
      storageStatus.lastSave = '失敗（寫入 IndexedDB）';
      storageStatus.lastErrorName = result.errorName;
      storageStatus.lastErrorMessage = result.errorMessage;
      panel.setSaveState('未能儲存');
      setStorageFailed(true, 'autosave'); // 警告條＋匯出 JSON 退路要即刻出（規格：儲存失敗嗰陣易見到）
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
  stats: { ...renderLayer.stats(), triBudgetLabel: triangleBudgetLabel() },
  contextCounts: renderLayer.contextCounts(),
  contextLost: renderLayer.isContextLost(),
  viewLabel: currentViewLabel(),
  scene: currentSceneSummary(),
  storage: { ...storageStatus }, // 儲存狀態快照（最近結果／真錯誤／配額估計）
}));

// ---------- 畫質三級（查修輪十；鑄造採用 2027-01-02） ----------
// 級別係顯示設定，唔入場景資料：高質（物件 assets/ ultra、
// 人物 assets-cast/ 鑄造套）／精緻（assets-refined/）／輕巧
// （assets-light/）。預設精緻——預設唔推最重嗰套俾弱機。
// 模式：手動三級（撳邊級行邊級）＋自動（跟幀率降級：開自動
// 嗰陣由現行級別出發，幀率持續偏低就逐級降，唔識升返——升降
// 搖擺先至煩；想升返用手撳）。切換即時生效：setAssetTier 之後
// 用同一份場景資料重新預載＋重砌（applyData 唔入 undo、唔觸發
// 自動儲存），場景資料逐位不變。
// 三角形預算跟級別（asset-catalog ASSET_TIERS）：精緻／輕巧
// 沿用舊線 25,000；高質唔設線，數字照實入 HUD／報告。
let qualityMode = 'refined'; // 'auto' | 'high' | 'refined' | 'light'（開機預設：手動精緻）
let qualityTier = 'refined'; // 而家實際行緊嗰級（自動模式嗰陣會俾降級改）
let lastAutoStepAt = 0;      // 上次自動降級時刻（冷卻，唔好連環跳）
const qualityBtnsEl = document.getElementById('qualityBtns');
function triangleBudgetLabel() {
  const t = ASSET_TIERS[qualityTier];
  return t.triBudget == null
    ? '畫質：' + t.label + '級——唔設預算線，數字照實記錄'
    : '畫質：' + t.label + '級，預算 ≤' + t.triBudget.toLocaleString('en-US');
}
function refreshQualityButtons() {
  if (!qualityBtnsEl) return;
  qualityBtnsEl.querySelectorAll('button').forEach((b) => {
    b.classList.toggle('active', b.dataset.quality === qualityMode);
  });
  const now = qualityBtnsEl.querySelector('.qualityNow');
  if (now) {
    now.textContent = '（而家：' + ASSET_TIERS[qualityTier].label +
      (qualityMode === 'auto' ? '，自動' : '') + '）';
  }
}
function makeQualityButtons() {
  if (!qualityBtnsEl) return;
  qualityBtnsEl.innerHTML = '';
  const label = document.createElement('span');
  label.className = 'sliderLabel';
  label.textContent = '畫質';
  qualityBtnsEl.appendChild(label);
  [['auto', '自動'], ['high', '高質'], ['refined', '精緻'], ['light', '輕巧']].forEach(([mode, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.quality = mode;
    b.textContent = text;
    b.addEventListener('click', () => { void setQualityMode(mode); });
    qualityBtnsEl.appendChild(b);
  });
  const now = document.createElement('span');
  now.className = 'qualityNow';
  now.style.fontSize = '12px';
  now.style.color = '#b9bec7';
  qualityBtnsEl.appendChild(now);
  refreshQualityButtons();
}
async function applyQualityTier(tier, { auto = false, fps = null } = {}) {
  if (tier === qualityTier) { refreshQualityButtons(); return; }
  qualityTier = tier;
  setAssetTier(tier);
  refreshQualityButtons();
  const data = sceneService.getData();
  if (data) await sceneService.applyData(data); // 重新預載（嗰級範本）＋重砌；資料冇變
  if (auto) {
    showToast('幀率偏低（約 ' + Math.round(fps) + ' FPS），畫質自動降到「' +
      ASSET_TIERS[tier].label + '」——想固定邊級就撳畫質掣揀手動。');
    noteEvent('畫質自動降級 → ' + ASSET_TIERS[tier].label + '（幀率約 ' + Math.round(fps) + ' FPS）');
  }
  renderLayer.markDirty();
}
async function setQualityMode(mode) {
  qualityMode = mode;
  if (mode !== 'auto') {
    await applyQualityTier(mode);
  } else {
    // 入自動：由現行級別開始守，唔即刻跳級（等幀率數據講嘢）
    lastAutoStepAt = Date.now();
    refreshQualityButtons();
  }
}
// 自動降級守望：每 2 秒睇一次；幀率估算冇數（畫面靜止）就唔判；
// 低過 30 先降一級，兩次降級之間至少隔 5 秒（俾新一級載完＋行順先再判）。
setInterval(() => {
  if (qualityMode !== 'auto') return;
  if (Date.now() - lastAutoStepAt < 5000) return;
  const fps = renderLayer.fpsEstimate();
  if (fps == null || fps >= 30) return;
  const idx = ASSET_TIER_ORDER.indexOf(qualityTier);
  if (idx < 0 || idx >= ASSET_TIER_ORDER.length - 1) return; // 已到最輕，冇得再降
  lastAutoStepAt = Date.now();
  void applyQualityTier(ASSET_TIER_ORDER[idx + 1], { auto: true, fps });
}, 2000);
makeQualityButtons();
// 測試／除錯鈎（同 __cameraActions 同一套先例）
window.__quality = {
  getMode: () => qualityMode,
  getTier: () => qualityTier,
  setMode: (mode) => setQualityMode(mode),
  applyTier: (tier) => applyQualityTier(tier),
  fallbacks: () => [...assetTierFallbacks],
};

// ---------- 視角掣 ----------
// 視角掣高亮跟返現行視角（程式化 setView——出圖還原／預覽出入——
// 都要跟，唔好齋靠 click 嗰陣先對：舊版 click 之外冇人更新啲掣，
// 出完圖還原視角之後啲掣可以指住第二部機）。
function refreshViewButtonStates() {
  const view = cameraLayer.getActiveView();
  [...viewBtnsEl.querySelectorAll('button')].forEach((x) =>
    x.classList.toggle('active', x.dataset.view === view));
}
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
      // 查修輪十改（阿瑤 v0.11.0 回報「編輯／預覽對唔上」，阿大
      // 要求三處同一部）：用家主動撳視角掣去睇一部機，就係「我
      // 而家搞緊呢部」嘅明確動作——揀選跟住過去，面板（跟揀選）／
      // 視錐高亮（跟揀選）／預覽（跟視角）三處先至同一部。舊規矩
      // 「切視角唔郁揀選」保護嘅係程式化切視角（出圖擷取會逐部
      // setView、出入預覽會還原視角）——嗰啲路唔經呢個 click
      // handler，照舊唔郁揀選，不變量冇破（output 測試繼續驗）。
      // 撳「自由視角」就唔郁揀選：自由視角冇「預覽緊邊部」呢回事，
      // 面板留返編輯緊嗰部係啱嘅。
      if (view !== 'free') editor.selectCameraById(view);
      refreshViewButtonStates();
      syncEditViewedCamBtn();
      doLayout();
    });
    viewBtnsEl.appendChild(b);
  };
  mk('free', '自由視角');
  data.cameras.forEach((cam) => mk(cam.id, cam.name || cam.id));
}

// ---------- 環境掣（時間段：日／黃昏／夜／暖夜） ----------
// 環境係場景資料（environment.timeOfDay），撳掣經 commitEdit
// 唯一通路寫入（入 undo／自動儲存，同其他場景改動一致）；天氣
// 同燈光強弱嗰兩個欄位唔喺呢度郁（保留場景原值）。暖夜
// （night_warm）係查修輪十加嘅變體：冷藍月光嗰個 night 俾
// 室內舊場景照用，暖夜俾室外夜景（街燈橙黃）——schema 枚舉
// 同步加咗值（v0.2 追補），舊場景唔受影響。
const ENV_PRESETS = [
  ['day', '日間'], ['dusk', '黃昏'], ['night', '夜晚'], ['night_warm', '暖夜'],
];
const envBtnsEl = document.getElementById('envBtns');
function makeEnvButtons(data) {
  if (!envBtnsEl) return;
  envBtnsEl.innerHTML = '';
  const label = document.createElement('span');
  label.className = 'sliderLabel';
  label.textContent = '環境';
  envBtnsEl.appendChild(label);
  const current = (data.environment && data.environment.timeOfDay) || 'day';
  ENV_PRESETS.forEach(([value, text]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.env = value;
    b.textContent = text;
    if (value === current) b.classList.add('active');
    b.addEventListener('click', () => { void commitEnvironment(value); });
    envBtnsEl.appendChild(b);
  });
}
async function commitEnvironment(timeOfDay) {
  const data = sceneService.getData();
  if (!data) return;
  if (((data.environment || {}).timeOfDay || 'day') === timeOfDay) return; // 冇變唔好入 undo
  const newData = structuredClone(data);
  newData.environment = { ...(newData.environment || {}), timeOfDay };
  await commitEdit(newData);
}

// 「編輯此鏡頭」掣：喺鏡頭視角嗰陣、而且揀選唔係睇緊嗰部
// （揀咗另一部，或者未有揀選）嗰陣出。背景（阿瑤 v0.10.6
// 回報）：入咗鏡頭視角想改嗰部機嘅 Z／焦距／瞄準，但鏡頭
// 面板跟「揀選」行——揀咗第二部就出第二部嘅參數，要返自由
// 視角撳標記先揀得返。俾一個明確掣：用家主動撳，先至揀返
// 而家睇緊嗰部嚟編輯——揀選變動嚟自明確動作，唔經程式化
// 切視角嗰啲路（嗰啲唔郁揀選嘅不變量冇破）。
// 查修輪十放寬埋「未有揀選」：舊版嗰陣唔出呢個掣（理由係
// 冇面板開住、冇混淆，同埋唔好食控制列一行，v0102 套件
// 實測）——但阿瑤 v0.11.0 實測嗰陣正正係冇揀選入咗鏡頭
// 視角，成個畫面冇一個入口俾佢編輯睇緊嗰部，唯有返自由
// 視角撳標記。輪十視角掣 click 已經會跟手揀埋（見
// makeViewButtons），冇揀選入鏡頭視角淨返程式化路徑嗰啲
// 情況，呢個掣就係嗰啲情況嘅補口，值得嗰一行。
const editViewedCamBtn = document.getElementById('editViewedCamBtn');
function syncEditViewedCamBtn() {
  if (!editViewedCamBtn) return;
  const view = cameraLayer.getActiveView();
  const sel = editor.getSelectedCameraId();
  const show = view !== 'free' && sel !== view;
  editViewedCamBtn.style.display = show ? '' : 'none';
  if (show) {
    const data = sceneService.getData();
    const cam = data && data.cameras.find((c) => c.id === view);
    editViewedCamBtn.textContent = '編輯此鏡頭（' + (cam ? (cam.name || cam.id) : view) + '）';
  }
}
if (editViewedCamBtn) {
  editViewedCamBtn.addEventListener('click', () => {
    const view = cameraLayer.getActiveView();
    if (view !== 'free') editor.selectCameraById(view);
    syncEditViewedCamBtn();
  });
}

// ---------- 版面（畫布大細跟視角畫幅） ----------
const controlsEl = document.getElementById('controls');
// 每塊 sheet 面板嘅固定部分高度（chromeH：標題列＋邊距；人物面板
// 仲有底部註腳，量過約 122px，其餘約 78px）同「最低可用高度」
// （minH＝固定部分＋捲動區 56px，一行 48px 掣完整見到仲有少少
// 空位）。兩個數點用，見 doLayout 入面面板上限嗰段註解
// （v0.10.2 查修）。
const sheetPanels = [
  { el: listPanelEl, chromeH: 78, minH: 134 },
  { el: addPanelEl, chromeH: 78, minH: 134 },
  { el: addCharPanelEl, chromeH: 122, minH: 178 },
  { el: libraryPanelEl, chromeH: 78, minH: 134 },
];
function doLayout() {
  const clientW = document.documentElement.clientWidth;
  const clientH = document.documentElement.clientHeight;
  // 窄畫面版面讓位（2026-12-28 查修，Inori 回報面板重疊）：360px
  // 闊嗰陣控制列＋工具列換行疊到成 800px 高，sheet 面板俾佢哋
  // 頂到成塊飛出畫面頂（實測 top=-416，關閉掣都撳唔到）。所以：
  // 有 sheet 面板開住嗰陣，工具列同小地圖一齊讓位（CSS class 收
  // 工具列、視錐層收小地圖），面板高度再加一道上限，保證面板頂
  // 唔過畫面頂 8px、關閉掣永遠撳得到。
  const anyPanelOpen = sheetPanels.some(({ el }) => el.style.display === 'flex');
  document.body.classList.toggle('sheet-open', anyPanelOpen);
  if (frustumLayer) frustumLayer.setPanelOpen(anyPanelOpen);
  syncEditViewedCamBtn(); // 視角變咗（切視角／預覽出入經呢度）掣要跟
  // 自由視角出圖嘅持久提示：真係入咗鏡頭視角就清走佢（使命
  // 完成）；仲係自由視角就留住，唔好俾其他 layout 觸發清走
  if (cameraLayer.getActiveView() !== 'free') clearOutputNoticeSticky();
  // 揀中工具列（實體／鏡頭，互斥唔會同時出）出咗嗰陣會食高度，
  // 畫布要讓位；面板就貼住工具列上面開。面板開住嗰陣工具列俾
  // CSS 收起（body.sheet-open），offsetHeight 自然係 0，唔使另計。
  const editBarH = editBarEl.style.display === 'flex' ? editBarEl.offsetHeight : 0;
  const camBarH = camBarEl.style.display === 'flex' ? camBarEl.offsetHeight : 0;
  const barsH = editBarH + camBarH;
  const controlsH = controlsEl.offsetHeight;
  const availW = Math.max(clientW, 200);
  const availH = Math.max(clientH - controlsH - barsH, 120); // 唔好俾負數／零高度畫布
  editBarEl.style.bottom = (controlsH + camBarH) + 'px';
  camBarEl.style.bottom = (controlsH + editBarH) + 'px';
  const panelBottomPx = controlsH + barsH + 8;
  // 面板高度上限：CSS 嘅 55vh（查修輪九由 40vh 放寬，控制台
  // 收摺後畫布多返空間）同「面板頂唔好遮住左上角 HUD」兩條
  // 取細嗰條（HUD 係效能預算讀數，俾面板成塊遮住就睇唔到超唔超
  // 預算），舊下限 100 照舊。但有一個救援情況（v0.10.2 查修）：
  // v0.10.1 live 實測出過事——出圖後控制列脹高，條公式計到得返
  // 70 → 100 下限夾住面板，但人物面板淨係固定部分已經 ~122px，
  // 捲動區（flex 入面唯一縮得嗰件）俾人壓到 0、人物掣溢出面板
  // 撳唔到。所以：如果上限計出嚟嘅捲動區細過 40px（即係塊面板
  // 實際上用唔到），就擒過 HUD 預留線、升到最低可用高度——擠迫
  // 到嗰個地步，寧願面板頂輕輕遮到 HUD（被動讀數、閂面板就冇
  // 事），都唔好成塊面板用唔到。正常緊湊狀態（捲動區 ≥ 40，
  // 例如 360×640 場景庫嗰 43px）唔觸發救援，HUD 條線照守。
  // 無論點計有一條硬界唔過得：面板頂至少留 8px（hardCap），
  // 關閉掣永遠喺畫面內。
  const topReserve = Math.ceil(hudEl.getBoundingClientRect().bottom) + 4;
  const panelMaxByHud = Math.min(Math.round(clientH * 0.55),
    clientH - panelBottomPx - topReserve);
  const hardCap = clientH - panelBottomPx - 8;
  sheetPanels.forEach(({ el, chromeH, minH }) => {
    let maxH = Math.max(100, panelMaxByHud);
    if (maxH - chromeH < 40) maxH = Math.max(maxH, Math.min(minH, hardCap));
    el.style.bottom = panelBottomPx + 'px';
    el.style.maxHeight = maxH + 'px';
  });
  const { w, h } = cameraLayer.layout(availW, availH);
  renderLayer.setSize(w, h);
  renderLayer.markDirty();
}
window.addEventListener('resize', doLayout);
// 手機轉向／網址列收起嗰陣 clientWidth 會變，visualViewport 先捉得準
if (window.visualViewport) window.visualViewport.addEventListener('resize', doLayout);

// ---------- 控制台收摺＋分類目錄（查修輪九） ----------
// 阿大 2026-12-31 拍板：底部控制台預設收起（留 slim bar），
// 掣按功能分類入目錄，要用先顯示。顯隱規則喺 CSS（跟
// #controls 嘅 data-console／data-active-group 屬性行），呢度
// 只管狀態同接線：
//   - 開機預設：窄屏收起、寬屏展開（桌面操作唔變）。窄屏定義
//     查修輪十擴闊（阿大拍板）：闊 ≤768 或者 高 ≤500——橫向矮屏
//     （915×412 嗰種）闊度唔窄但高度矮，行桌面版面嗰陣畫布剩
//     返 57%（阿瑤 v0.11.0 實測）；CSS 嗰邊同一條 query，兩邊
//     要一致（app.css #controls 嗰段註有寫）。
//   - 開關掣任何闊度都用得（寬屏收起埋 = Draya 回報「頁腳
//     長掛」嗰個常駐遮擋嘅出口）
//   - 分類掣只影響窄屏展開嗰陣出邊組（CSS 規則），寬屏撳咗
//     冇副作用
//   - 窄屏嗰陣開 sheet 面板會自動收起控制台（面板同控制台
//     爭底部空間，唔收嘅話畫布俾兩邊夾到冇咗——面板開嗰陣
//     畫布要保住六成呢條驗收線就靠呢下）
const narrowConsoleMq = window.matchMedia('(max-width: 768px), (max-height: 500px)');
const consoleToggleBtn = document.getElementById('consoleToggleBtn');
function setConsoleOpen(open) {
  controlsEl.dataset.console = open ? 'open' : 'closed';
  if (consoleToggleBtn) {
    consoleToggleBtn.textContent = open ? '收起控制台' : '開啟控制台';
  }
  doLayout();
}
function isConsoleOpen() { return controlsEl.dataset.console !== 'closed'; }
if (consoleToggleBtn) {
  consoleToggleBtn.addEventListener('click', () => setConsoleOpen(!isConsoleOpen()));
}
document.querySelectorAll('[data-group-tab]').forEach((tab) => {
  tab.addEventListener('click', () => {
    controlsEl.dataset.activeGroup = tab.dataset.groupTab;
    document.querySelectorAll('[data-group-tab]').forEach((t) => {
      t.classList.toggle('active', t === tab);
    });
    doLayout();
  });
});
// 面板回調用（宣告喺面板建立之後都冇問題：回調係撳掣嗰陣先行，
// 嗰陣成個模組已經行完）：窄屏開面板嗰陣收起控制台
function collapseConsoleForPanel() {
  if (narrowConsoleMq.matches && isConsoleOpen()) setConsoleOpen(false);
}
if (narrowConsoleMq.matches) setConsoleOpen(false);

// ---------- HUD（效能讀數，對返預算）＋名牌定位 ----------
// draw calls 分級顯示（阿大 2026-12-30 拍板，取代舊版「過 25 即紅」
// 一刀切）：≤25 綠＝流暢保證；26–40 黃＝密場景（弱機可能唔流暢，
// 要留意）；過 40 先紅＝超預算。舊版 26 就出紅警告，但密場景
// （便利店場景實測 33）根本係正常使用範圍，一超 25 就紅只會狼嚟
// 咗冇人理——分級先至分到「保證線」同「真係要驚」嘅界線。
// 三角形嗰行跟畫質級別（查修輪十）：精緻／輕巧級沿用舊線
// 25,000（過線先警告）；高質級唔設線——HUD 照實顯示數字＋級別，
// 唔出警告（嗰級嘅數字大係本質，唔係超預算）。
function updateHud() {
  const s = renderLayer.stats();
  const dc = s.drawCalls;
  const dcTier = dc > BUDGET.drawCallsDense
    ? ' <span class="hudBad">⚠超預算（過 ' + BUDGET.drawCallsDense + '）</span>'
    : dc > BUDGET.drawCalls
      ? ' <span class="hudWarn">⚠密場景（' + (BUDGET.drawCalls + 1) + '–' + BUDGET.drawCallsDense + '，弱機留意）</span>'
      : ' <span class="hudOk">✓流暢保證</span>';
  const tierDef = ASSET_TIERS[qualityTier];
  const triWarn = tierDef.triBudget != null && s.triangles > tierDef.triBudget
    ? ' <span class="hudWarn">⚠超預算</span>' : '';
  const triBudgetText = tierDef.triBudget == null
    ? '畫質 ' + tierDef.label + '，唔設線'
    : '畫質 ' + tierDef.label + '，預算 ≤' + tierDef.triBudget;
  hudEl.innerHTML =
    'draw calls ' + dc + '（預算 ≤' + BUDGET.drawCalls + '）' + dcTier +
    '\n三角形 ' + s.triangles + '（' + triBudgetText + '）' + triWarn +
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
    showValidationNotice(result.message); // 匯入檔唔合格＝驗證拒絕，行 toast 通道（Inori 回報嗰單就係呢度）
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
  .then(async (data) => {
    markBootStep('場景已載入：' + data.name);
    await initLibrary(data); // 場景庫 init 要喺 ready 之前做完，測試同面板先唔會撞空
    doLayout();
    renderLayer.renderNow(); // 同步第一幀，唔好齋等 rAF（背景分頁會拖）
    markBootStep('第一幀已渲染');
    hideBootMask(); // 第一幀出咗，載入遮罩退場（之後畫布唔會再係空黑）
    window.__appReady = true; // 自動測試用：初始化完成旗（診斷層看門狗都係睇呢支旗）
    markAppReady(); // 話俾診斷層知初始化完成：看門狗自己出嗰塊橫額自動消退
    markBootStep('初始化完成');
  })
  .catch((e) => {
    hideBootMask(); // 失敗都要收遮罩，唔好一邊寫載入中一邊出錯誤（#err 喺上面講明）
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
      // 診斷報告嘅儲存欄位講準啲（查修輪七）：還原成功但今次
      // 開機未有新儲存，唔好俾人誤會做儲存失敗／冇存過。
      storageStatus.lastSave = '未有新紀錄（今次開機後未儲存過；開機嗰陣已成功讀返上次自動儲存嗰份）';
      return result.data;
    }
    recordError('自動儲存嗰份驗證唔合格，改載示範場景：' + result.message);
  }
  return sceneService.loadDemoScene();
}

// 場景庫初始化：用開機套用咗嗰份場景做底稿起索引（第一次用嗰陣）。
// 失敗唔好拖垮開機——編輯同匯出 JSON 照行，淨係場景庫／版本用唔到，
// 要出聲＋升儲存失敗旗（警告條會出，俾用家知要靠匯出保平安）。
async function initLibrary(data) {
  const res = await library.init(data);
  if (!res.ok) {
    setStorageFailed(true, 'library');
    recordError('場景庫初始化失敗：' + res.errorName + '：' + res.errorMessage +
      '——場景庫同版本紀錄用唔到；手頭場景請用「匯出 JSON」保住。');
  }
  await refreshLibraryPanel();
}

// ---------- 自動測試／除錯鈎（跟 __disposeStats 嗰套先例，俾測試核實狀態） ----------
window.__sceneService = sceneService;
window.__editor = editor;
window.__cameraLayer = cameraLayer;
window.__history = history;
window.__outputLayer = outputLayer;
window.__frustumLayer = frustumLayer;
window.__sceneLibrary = library;
window.__libraryActions = {
  switchToScene, createLibraryScene, duplicateLibraryScene, renameLibraryScene,
  trashLibraryScene, restoreTrashedScene, purgeTrashedScene,
  saveSceneVersion, restoreSceneVersion, deleteSceneVersion, exportSceneJson,
};
window.__cameraActions = {
  addCamera, duplicateSelectedCamera, deleteSelectedCamera, renameSelectedCamera,
  commitSelectedCameraHeight, commitSelectedCameraPosition,
  commitSelectedCameraAim,
  commitSelectedCameraAimTarget, commitSelectedCameraAimManual,
  commitSelectedCameraAimPoint, commitSelectedCameraAimFree,
  commitSelectedCameraFocal, commitSelectedCameraAspect, commitCameraMove,
};
