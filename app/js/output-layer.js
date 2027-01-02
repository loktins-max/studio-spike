// 攝影棚編輯器 — 輸出層（output-layer）
//
// 職責：將場景攝影機嘅畫面俾用家睇／攞走——三種靜圖出圖（階段 2
// 第一塊）＋全螢幕預覽（阿大 2026-12-28 批准追加，同一塊做埋）：
//   1) 乾淨圖（clean PNG）：跟選定鏡頭嘅視角＋畫幅出圖——冇 UI、
//      冇安全框／格線、冇編輯標示（揀選光環／亮邊／攝影機標記／
//      人物面向箭頭收起——箭頭係 editorOnly 指示物，編輯層擷取嗰陣
//      一併收，唔好漏入圖，查修輪三）；
//   2) 通訊圖（comm image）：同一個角度，喺圖上燒入安全框／三分格
//      （跟返嗰部機自己 safeFrame／gridLines 開關，同畫面顯示一致）
//      ＋底部標籤條（場景名＋鏡頭名＋畫幅＋焦距），俾溝通對稿用；
//   3) 總覽圖（contact sheet）：全部鏡頭各出一張縮圖排成一張大圖，
//      每格連鏡頭名標籤，一眼睇晒成個場景有邊啲鏡頭。
//
// 出圖方法（唔郁畫面嗰塊 canvas）：
//   - 用離屏 WebGLRenderTarget 按目標像素渲染一次，再用
//     readRenderTargetPixels 讀返像素、逐行翻轉（WebGL 原點喺左下、
//     2D canvas 喺左上）落 2D canvas 加工／下載。畫面 canvas 嘅尺寸
//     同視角完全唔受影響，出完圖標 dirty 畫返正常一幀就還原。
//   - render target 嘅 viewport 唔乘 pixelRatio（Three r160 原碼），
//     所以出圖尺寸係精確嘅目標像素，唔受裝置 DPR 影響。
//   - 顏色：渲染去 render target 嗰陣 Three 唔做 sRGB 輸出轉換
//     （outputColorSpace 只對主畫布生效——r160 原碼入面渲染目標
//     一律行 LinearSRGB），讀返嚟係線性值；呢層用 LUT 做返 sRGB
//     轉換先落 PNG，唔係張圖會比畫面偏暗。
//   - 成個擷取要同步做晒先還原視角：中間唔好 await，唔係渲染迴圈
//     會喺半路畫一幀「出圖視角」出嚟，畫面會閃一閃。
//   - 背景色唔使呢層理：scene-builder 按環境預設已經 set 咗
//     scene.background，離屏渲染同畫面用同一個背景。
//
// 派送跟診斷報告嗰套：downloadBlobFile 下載（iOS 安全做法）＋同時
// 喺預覽框顯示成品圖——iOS 下載靜靜失敗嗰陣，長撳張圖都存到。
//
// 效能：呢層唔加任何常駐場景物件、唔開迴圈；render target 只喺
// 出圖嗰一刻用（重用同一個、按需要改尺寸），draw calls 零常駐開銷。
//
// 呢層唔改場景資料：出圖唔經編輯通路、唔入 undo、唔觸發自動儲存。
import * as THREE from '../vendor/three.module.js';
import { downloadBlobFile } from './diagnostics.js';

// ---- 出圖尺寸規則 ----
// 乾淨／通訊圖：橫幅（畫幅 ≥ 1）闊 1600px；直幅闊 1280px（高按畫幅
// 計，會過 2000px，一次性渲染手機 GPU 冇問題）。兩種都 ≥1280 闊。
// 總覽圖：每格縮圖闊 640px。
const WIDTH_WIDE = 1600;
const WIDTH_TALL = 1280;
const THUMB_WIDTH = 640;
const PAGE_BG = '#14161a';   // 總覽圖底色，同 css body 底色一致
const PANEL_BG = '#2b2f36';  // 標籤條底色，跟 UI 面板色
const TEXT_COLOR = '#e8e9eb';

function aspectOf(ratio) {
  const [w, h] = (ratio || '16:9').split(':').map(Number);
  return w / h;
}
function cleanWidthFor(camera) {
  return aspectOf(camera.aspectRatio) >= 1 ? WIDTH_WIDE : WIDTH_TALL;
}
function stamp() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
    '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds());
}
function camLabel(camera) {
  return (camera.name || camera.id) + '（畫幅 ' + camera.aspectRatio +
    '・焦距 ' + (camera.focalLengthMm || 35) + 'mm）';
}

// sRGB 轉換 LUT（線性 0..1 → sRGB 0..255）：同 Three 主畫布輸出用
// 嘅 IEC 61966-2-1 分段曲線一致，起一次全層共用。
const SRGB_LUT = (() => {
  const lut = new Uint8Array(256);
  for (let i = 0; i < 256; i++) {
    const v = i / 255;
    lut[i] = Math.round(255 * (v <= 0.0031308 ? v * 12.92 : 1.055 * Math.pow(v, 1 / 2.4) - 0.055));
  }
  return lut;
})();

// deps：renderLayer／cameraLayer／editor（各層本體）、getSceneData
// （攞目前場景 JSON）、onError（出錯誤橫額——真失敗先用）、
// onNotice（操作提示 toast，幾秒自動消退——「未切去鏡頭視角」嗰種
// 俾拒＋指引唔係錯誤，唔好掛紅橫額遮面板，Inori 回報查修輪二）、
// onStatus（控制列狀態字）、requestLayout（預覽入／出嗰陣 UI 顯隱
// 變咗，請主程式重計版面）
export function createOutputLayer({ renderLayer, cameraLayer, editor, getSceneData, onError, onNotice, onStatus, onFreeViewOutput, requestLayout }) {
  const notice = onNotice || onError; // 後備：冇接 onNotice 嗰陣唔好靜靜冇聲
  const { renderer, scene } = renderLayer;
  let target = null;        // 重用嘅離屏 render target（出圖嗰刻先用）
  let previewUrl = null;    // 預覽框而家顯示嗰張圖嘅 object URL
  let previewBlob = null;   // 預覽框「下載」掣要用嘅 blob
  let previewFilename = ''; // 同上，檔名

  function ensureTarget(w, h) {
    if (!target) target = new THREE.WebGLRenderTarget(w, h);
    else if (target.width !== w || target.height !== h) target.setSize(w, h);
    return target;
  }

  // 核心：按指定鏡頭＋目標闊度渲染一張，返 2D canvas（已 sRGB 轉換、
  // 已翻正）。同步做晒先還原視角（見檔頭註解）。
  function captureCameraImage(camera, width) {
    const w = width;
    const h = Math.round(width / aspectOf(camera.aspectRatio));
    ensureTarget(w, h);
    const prevView = cameraLayer.getActiveView();
    editor.hideSelectionVisuals();
    let pixels;
    try {
      cameraLayer.setView(camera.id);
      // getRenderCamera 會順手按鏡頭設定企位／焦距／畫幅，兼收起攝影機標記
      const cam = cameraLayer.getRenderCamera();
      renderer.setRenderTarget(target);
      renderer.render(scene, cam);
      pixels = new Uint8Array(w * h * 4);
      renderer.readRenderTargetPixels(target, 0, 0, w, h, pixels);
    } finally {
      renderer.setRenderTarget(null);
      cameraLayer.setView(prevView);
      editor.showSelectionVisuals();
      renderLayer.markDirty(); // 畫返正常視角一幀（順便還原 HUD 讀數）
    }
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    const img = ctx.createImageData(w, h);
    const rowBytes = w * 4;
    for (let y = 0; y < h; y++) {
      const srcRow = pixels.subarray((h - 1 - y) * rowBytes, (h - y) * rowBytes);
      const dst = y * rowBytes;
      for (let i = 0; i < rowBytes; i += 4) {
        img.data[dst + i] = SRGB_LUT[srcRow[i]];
        img.data[dst + i + 1] = SRGB_LUT[srcRow[i + 1]];
        img.data[dst + i + 2] = SRGB_LUT[srcRow[i + 2]];
        img.data[dst + i + 3] = srcRow[i + 3];
      }
    }
    ctx.putImageData(img, 0, 0);
    return canvas;
  }

  // ---- 派送：下載＋預覽框同時出（跟診斷報告嗰套 iOS 後備邏輯） ----
  function deliver(canvas, filename, title) {
    canvas.toBlob((blob) => {
      if (!blob) { onError('出圖失敗：瀏覽器整唔到 PNG 檔（' + title + '）'); return; }
      downloadBlobFile(blob, filename);
      showPreview(blob, filename, title);
      onStatus('已出圖：' + title + '（已嘗試下載；如果冇檔案，長撳預覽圖儲存）');
    }, 'image/png');
  }
  function showPreview(blob, filename, title) {
    const box = document.getElementById('imageBox');
    const img = document.getElementById('imagePreview');
    const titleEl = document.getElementById('imageTitle');
    if (!box || !img) return;
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    previewUrl = URL.createObjectURL(blob);
    previewBlob = blob;
    previewFilename = filename;
    img.src = previewUrl;
    if (titleEl) titleEl.textContent = title;
    box.style.display = 'flex';
    // 共用 modal 背景一齊出（查修輪四）：個框會蓋住控制列嗰陣，
    // 背景令「而家係 modal 狀態」一眼睇得出，撳背景就閂到
    const backdrop = document.getElementById('modalBackdrop');
    if (backdrop) backdrop.style.display = 'block';
  }

  // ---- 三種出圖 ----
  function activeCamera() {
    const data = getSceneData();
    if (!data) return null;
    const view = cameraLayer.getActiveView();
    return (data.cameras || []).find((c) => c.id === view) || null;
  }
  function requireActiveCamera(actionLabel) {
    const cam = activeCamera();
    if (!cam) {
      // 自由視角出圖：唔好齋出一個 4 秒 toast 就算（Inori v0.11.0
      // 實測「撳咗冇反應」——toast 太短、又唔入任何記錄，過咗
      // 就冇痕）。有接 onFreeViewOutput 嗰陣行嗰邊：toast 照出，
      // 加一個持久提示留喺出圖狀態位（去到揀咗鏡頭先清）＋入
      // 診斷提示記錄；冇接先跌返齋 notice 兜底（查修輪十）。
      if (onFreeViewOutput) onFreeViewOutput(actionLabel);
      else {
        notice('出' + actionLabel + '之前，請先切去一個鏡頭視角' +
          '（而家係自由視角，唔知你想出邊部機）');
      }
      return null;
    }
    return cam;
  }

  function exportCleanPng() {
    const cam = requireActiveCamera('乾淨圖');
    if (!cam) return;
    const canvas = captureCameraImage(cam, cleanWidthFor(cam));
    deliver(canvas, 'studio-shot-' + cam.id + '-' + stamp() + '.png',
      '乾淨圖 — ' + (cam.name || cam.id));
  }

  function exportCommImage() {
    const cam = requireActiveCamera('通訊圖');
    if (!cam) return;
    const data = getSceneData();
    const base = captureCameraImage(cam, cleanWidthFor(cam));
    const w = base.width, h = base.height;
    const barH = Math.max(56, Math.round(h * 0.085));
    const out = document.createElement('canvas');
    out.width = w;
    out.height = h + barH;
    const ctx = out.getContext('2d');
    ctx.drawImage(base, 0, 0);
    // 安全框／三分格：跟返嗰部機自己嘅開關，同 app 畫面顯示嗰套一致
    // （安全框 inset 5% 黃色、三分格半透明白線），開咗先燒入。
    if (cam.safeFrame) {
      ctx.strokeStyle = 'rgba(255, 210, 63, 0.85)';
      ctx.lineWidth = Math.max(2, Math.round(w * 0.003));
      const ix = w * 0.05, iy = h * 0.05;
      ctx.strokeRect(ix, iy, w - ix * 2, h - iy * 2);
    }
    if (cam.gridLines) {
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = Math.max(1, Math.round(w * 0.0015));
      ctx.beginPath();
      for (const f of [1 / 3, 2 / 3]) {
        ctx.moveTo(w * f, 0); ctx.lineTo(w * f, h);
        ctx.moveTo(0, h * f); ctx.lineTo(w, h * f);
      }
      ctx.stroke();
    }
    // 底部標籤條：實色（跟 UI 面板色），加喺圖下面，唔遮畫面內容
    ctx.fillStyle = PANEL_BG;
    ctx.fillRect(0, h, w, barH);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = Math.round(barH * 0.36) + 'px system-ui, -apple-system, "PingFang HK", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText((data ? data.name : '') + ' — ' + camLabel(cam), Math.round(w * 0.02), h + barH / 2);
    deliver(out, 'studio-comm-' + cam.id + '-' + stamp() + '.png',
      '通訊圖 — ' + (cam.name || cam.id));
  }

  function exportContactSheet() {
    const data = getSceneData();
    const cams = (data && data.cameras) || [];
    if (!cams.length) { notice('呢個場景冇任何鏡頭，冇總覽圖好出'); return; }
    // 格仔佈局（2026-12-31 查修輪九重排；Draya v0.10.8 回報
    // 「總覽圖多機位版面爛」＋阿瑤 v0.10.4 舊帳：唔同畫幅並排
    // 嗰陣 9:16 格過大、16:9 太細）：舊版每格一律 THUMB_WIDTH
    // 闊、高度跟各自畫幅（9:16 = 640×1138、16:9 = 640×360），
    // 行高俾嗰行最高嗰格定死，橫鏡格嘅標籤浮喺半空、成張圖
    // 又長又唔齊。改法：每格固定 CELL×CELL 方格，縮圖按格入面
    // 嘅圖像區（CELL 闊 × IMG_H 高）contain 等比置中（唔拉伸、
    // 唔裁走），標籤帶固定貼格底（每格同位同高）——邊部打直
    // 邊部打橫一眼睇得出，版面唔再俾最極端嗰個畫幅綁架。
    const CELL = THUMB_WIDTH;      // 格邊長（640，同舊版縮圖闊度一致）
    const LABEL_H = 88;            // 標籤帶高（貼格底）
    const IMG_H = CELL - LABEL_H;  // 圖像區高（552）
    const cols = cams.length <= 2 ? cams.length : cams.length <= 4 ? 2 : 3;
    const gap = 16, pad = 16, headerH = 56;
    // 逐部機出縮圖（capture 自己會還原視角，逐部行冇問題）：
    // capture 只收闊度、高跟畫幅等比——闊度取「格闊」同「圖像
    // 區高 × 畫幅比」較細嗰個，保證成張縮圖入得晒圖像區。
    const thumbs = cams.map((cam) => {
      const w = Math.max(2, Math.round(Math.min(CELL, IMG_H * aspectOf(cam.aspectRatio))));
      return { cam, img: captureCameraImage(cam, w) };
    });
    const rows = Math.ceil(thumbs.length / cols);
    const totalW = pad * 2 + cols * CELL + (cols - 1) * gap;
    const totalH = pad + headerH + rows * CELL + (rows - 1) * gap + pad;
    const out = document.createElement('canvas');
    out.width = totalW;
    out.height = totalH;
    const ctx = out.getContext('2d');
    ctx.fillStyle = PAGE_BG;
    ctx.fillRect(0, 0, totalW, totalH);
    ctx.fillStyle = TEXT_COLOR;
    ctx.font = '26px system-ui, -apple-system, "PingFang HK", sans-serif';
    ctx.textBaseline = 'middle';
    ctx.fillText(data.name + ' — 全部鏡頭總覽（' + cams.length + ' 部）', pad, pad + headerH / 2);
    thumbs.forEach((t, i) => {
      const x = pad + (i % cols) * (CELL + gap);
      const y = pad + headerH + Math.floor(i / cols) * (CELL + gap);
      // 格底（面板色）：方格邊界企理，contain 留白都睇得出係格位
      ctx.fillStyle = PANEL_BG;
      ctx.fillRect(x, y, CELL, CELL);
      // 縮圖置中放入圖像區（格頂落 IMG_H 高嗰截）
      ctx.drawImage(t.img,
        x + Math.round((CELL - t.img.width) / 2),
        y + Math.round((IMG_H - t.img.height) / 2));
      // 標籤帶：固定貼格底（比格底深一級），字企返帶中間
      ctx.fillStyle = '#202329';
      ctx.fillRect(x, y + CELL - LABEL_H, CELL, LABEL_H);
      ctx.fillStyle = TEXT_COLOR;
      ctx.font = '20px system-ui, -apple-system, "PingFang HK", sans-serif';
      ctx.fillText(camLabel(t.cam), x + 12, y + CELL - LABEL_H / 2);
    });
    deliver(out, 'studio-contact-sheet-' + stamp() + '.png', '總覽圖 — ' + data.name);
  }

  // ---- 全螢幕預覽（阿大 2026-12-28 批准追加） ----
  // 收起成個編輯 UI，淨返嗰部鏡頭喺佢畫幅入面睇到嘅畫面：冇安全框
  // ／格線（body.previewing 嗰陣 CSS 強制隱藏埋鏡頭層開嗰兩個 DOM
  // 疊加框）、冇揀選標示（editor 收起）、冇攝影機標記（鏡頭視角
  // 本身就唔顯示）。渲染行返平時嗰條路（cameraLayer 視角＋
  // renderLayer 迴圈）——係即時畫面，唔係出圖檔案、唔係擷取圖。
  // 撳任意位／退出掣／Esc 退出；退出還原入預覽之前嘅視角，揀選同
  // 其他編輯狀態冇掂過，唔會亂。對象跟出圖掣同一慣例：而家揀咗
  // 嗰部鏡頭（自由視角撳會出提示）。
  let preview = null; // { cameraId, prevView }
  function enterPreview() {
    if (preview) return;
    const cam = requireActiveCamera('全螢幕預覽');
    if (!cam) return;
    preview = { cameraId: cam.id, prevView: cameraLayer.getActiveView() };
    editor.hideSelectionVisuals();
    document.body.classList.add('previewing');
    const nameEl = document.getElementById('previewName');
    if (nameEl) nameEl.textContent = cam.name || cam.id;
    requestLayout();
    renderLayer.markDirty();
  }
  function exitPreview() {
    if (!preview) return;
    const { prevView } = preview;
    preview = null;
    document.body.classList.remove('previewing');
    cameraLayer.setView(prevView);
    editor.showSelectionVisuals();
    requestLayout();
    renderLayer.markDirty();
  }

  // ---- 掣接線（跟診斷層嗰套：邊個層嘅掣由邊個層自己接） ----
  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  on('cleanPngBtn', exportCleanPng);
  on('commImgBtn', exportCommImage);
  on('contactSheetBtn', exportContactSheet);
  on('previewBtn', enterPreview);
  on('imageDownloadBtn', () => {
    if (previewBlob) downloadBlobFile(previewBlob, previewFilename);
  });
  on('imageCloseBtn', () => {
    const box = document.getElementById('imageBox');
    if (box) box.style.display = 'none';
    const backdrop = document.getElementById('modalBackdrop');
    if (backdrop) backdrop.style.display = 'none';
  });
  // 預覽退出：成個 overlay 都係退出區（撳任意位），退出掣喺入面，
  // 撳佢一樣 bubble 到呢度；Esc 都得。
  const overlayEl = document.getElementById('previewOverlay');
  if (overlayEl) overlayEl.addEventListener('click', exitPreview);
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') exitPreview();
  });

  return {
    captureCameraImage, exportCleanPng, exportCommImage, exportContactSheet,
    enterPreview, exitPreview, isPreviewing: () => !!preview,
  };
}
