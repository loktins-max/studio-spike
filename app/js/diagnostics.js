// 攝影棚編輯器 — 診斷層（diagnostics）
//
// 職責：app 出事嗰陣都有人出聲，講得清發生咩事、去到邊步死。三部分：
//   1) 全域錯誤捕捉＋開機里程碑：未捕捉錯誤、Promise 拒絕、資源載入
//      失敗全部記低（window.__appBootErrors）兼出紅色橫額，唔好靜靜
//      黑屏（階段 0 Tab A9 黑屏事件嘅教訓：冇診斷層就真機齋估）。
//   2) 看門狗：兩段式——10 秒未 ready 先出琥珀色「載入中」提示
//      （唔當錯誤），15 秒都未 ready 先轉紅當失敗；初始化一成功，
//      看門狗自己嗰塊橫額自動消退，唔等用家以為部機死咗、亦唔會
//      喺慢載入嗰陣誤報（詳見下面看門狗嗰段註解）。
//   3) 一鍵診斷報告：主程式正常嗰陣用佢註冊嘅 provider 砌完整報告；
//      主程式死咗就出後備報告（得診斷層自己知嘅嘢，未有嘅項目老實
//      寫「未取得／未載入」，唔扮有）。
//
// 點解 index.html 要用另一個 <script type="module"> 載入呢個檔、而且
// 排喺 main.js 之前：兩個係獨立模組，main.js 載入失敗（import 斷、
// 語法出錯）嗰陣，呢層已經行咗、照樣出聲。main.js 本身亦會 import
// 呢度嘅 markBootStep／registerReportProvider 嚟接線——同一個模組
// 喺頁面入面只會執行一次，唔會雙份。
//
// 效能：呢層只有 DOM 監聽＋兩個計時器，唔掂 renderer、唔加任何
// draw calls、唔開常駐迴圈，唔會破效能預算。
import { APP_NAME, APP_VERSION, APP_BUILD_DATE, APP_VERSION_LINE } from './version.js';

// ---------- 記錄（同時放 window，方便自動測試同真機查閱） ----------
const bootLog = [];      // 開機里程碑：行到邊步，一步一行
const bootErrors = [];   // 錯誤記錄：捕捉到嘅錯誤＋主程式報嘅錯誤
const bootNotes = [];    // 提示記錄：唔係錯誤、但值得留痕嘅操作提示
                         //（例如自由視角撳出圖俾人引去揀鏡頭——嗰下
                         // 提示如果唔留痕，測試者覆述唔返，查修輪十）
window.__appBootLog = bootLog;
window.__appBootErrors = bootErrors;
window.__appBootNotes = bootNotes;

// 主程式每行到一個關鍵位就嗌一聲；出事嗰陣睇返記錄就知去到邊步死
export function markBootStep(step) { bootLog.push(step); }
window.__appMark = markBootStep; // 俾非模組代碼（例如日後 inline 處理）用

// 記低一條錯誤（main.js 嘅 showError 會經呢度，報告先齊全）
export function recordError(message) { bootErrors.push(String(message)); }

// 記低一條提示（唔係錯誤，唔出橫額）：值得留痕嘅操作提示用，
// 報告「提示記錄」一行會列出，唔好同錯誤混埋（錯誤記錄要保持
// 「真係出事」嗰個意思，唔好俾提示沖淡）。
export function noteEvent(message) { bootNotes.push(String(message)); }

// ---------- 紅色橫額（同 main.js 共用 #err 嗰個元素） ----------
// 真錯誤出聲嗰陣要摘走看門狗「載入中」嗰個琥珀色 class，唔好俾
// 一條真錯誤頂住慢載入提示嘅色嚟顯示（v0.10.2 查修）。
function showBanner(message) {
  const el = document.getElementById('err');
  if (el) {
    el.style.display = 'block';
    el.textContent = message;
    el.classList.remove('watchdog-loading');
  }
}
const HOW_TO_REPORT = '唔該撳底部「顯示報告全文」，將報告全文複製返去 chat（入面有完整診斷記錄）。';

// ---------- 1) 全域錯誤捕捉 ----------
window.addEventListener('error', (e) => {
  const m = '未捕捉錯誤：' + (e.message || e.type) +
    (e.filename ? '（' + e.filename + ':' + e.lineno + '）' : '');
  bootErrors.push(m);
  showBanner(m + '\n' + HOW_TO_REPORT);
});
window.addEventListener('unhandledrejection', (e) => {
  const r = e.reason;
  const m = '未處理嘅 Promise 拒絕：' + (r && r.message ? r.message : String(r));
  bootErrors.push(m);
  showBanner(m + '\n' + HOW_TO_REPORT);
});
// 資源／script 載入錯誤唔會 bubble，要 capture 先捉到（module script
// 喺 WebKit 載入失敗嗰陣，window.onerror 經常靜靜冇聲——階段 0 iPhone
// 嗰次懷疑就係咁）。runtime 錯誤嘅 target 係 window，由上面 bubble
// 版處理，呢度見到就跳過，唔好重複記。
window.addEventListener('error', (e) => {
  const t = e.target;
  if (!t || t === window || !t.tagName) return;
  const m = '資源載入失敗：' + t.tagName + ' ' + (t.src || t.href || '');
  bootErrors.push(m);
  showBanner(m + '\n' + HOW_TO_REPORT);
}, true);

// ---------- 報告砌字（完整版同後備版共用一條路） ----------
// state 入面冇嘅欄位一律填老實字眼，唔留空、唔扮有：
//   glInfo／stats 未有 → 主程式未啟動到嗰步；scene 未有 → 未載入。
function composeReport({ title, state }) {
  const lines = [];
  lines.push('【' + title + '】');
  lines.push('版本：' + APP_VERSION + '（' + APP_BUILD_DATE + '）');
  lines.push('時間：' + formatLocalTime(new Date()) + '（裝置本地時間）');
  lines.push('裝置／瀏覽器：' + navigator.userAgent);
  lines.push('螢幕：' + window.innerWidth + '×' + window.innerHeight +
    '（CSS px）；原生 devicePixelRatio ' + (window.devicePixelRatio || 1) +
    '；app 使用 pixelRatio ' + (state.stats ? state.stats.pixelRatio : '未取得') + '（上限 2）');
  lines.push('WebGL：' + (state.glInfo || '未取得（主程式未完成 WebGL 初始化）'));
  // 效能口徑（查修輪十跟畫質三級改）：draw calls 行分級政策
  // （≤25 綠／26–40 黃／>40 紅，輪九拍板冇變）；三角形預算線
  // 跟畫質級別——精緻／輕巧級沿用舊線 25,000，高質級（物件
  // ultra＋人物鑄造套）數字照實記錄、唔設線（嗰級嘅數字大係
  // 本質，唔好當 FAIL 咁寫）。級別標籤由 main 嘅 provider 供應
  // （state.stats.triBudgetLabel），冇供應嗰陣用返舊寫法兜底。
  lines.push(state.stats
    ? '效能讀數：draw calls ' + state.stats.drawCalls +
      '（分級：≤25 綠／26–40 黃／>40 紅）；三角形 ' +
      state.stats.triangles + '（' +
      (state.stats.triBudgetLabel || '預算 ≤25,000') + '）'
    : '效能讀數：未有（主程式未完成初始化）');
  const ctx = state.contextCounts;
  lines.push(!ctx || ctx.lost === 0
    ? 'WebGL context 丟失：未發生'
    : 'WebGL context 丟失：發生 ' + ctx.lost + ' 次、恢復 ' + ctx.restored + ' 次' +
      (state.contextLost ? '（目前仍處於丟失狀態）' : ''));
  lines.push('目前視角：' + (state.viewLabel || '未取得（主程式未完成初始化）'));
  lines.push(state.scene
    ? '目前場景：' + state.scene.name + '（' + state.scene.template + '）；物件 ' +
      state.scene.objects + ' 件；人物 ' + state.scene.characters + ' 位；鏡頭 ' +
      state.scene.cameras + ' 部'
    : '目前場景：未載入');
  // 儲存狀態（Inori 事件 2026-12-28 後加）：自動儲存失敗嗰陣，要有
  // 真錯誤名／訊息＋配額估計先隔空斷到症；得 app 自己估嗰句冇用。
  const st = state.storage;
  if (st) {
    lines.push('儲存狀態：最近一次自動儲存' + st.lastSave +
      (st.sceneBytes > 0 ? '（場景 JSON 約 ' + st.sceneBytes + ' bytes）' : ''));
    if (st.lastErrorName) {
      lines.push('最近儲存錯誤：' + st.lastErrorName + '：' + st.lastErrorMessage +
        '（連續失敗 ' + st.consecutiveFailures + ' 次）');
    }
    lines.push('瀏覽器儲存配額：' + (st.estimate
      ? '已用約 ' + st.estimate.usage + ' bytes／配額約 ' + st.estimate.quota + ' bytes'
      : '未取得'));
  } else {
    lines.push('儲存狀態：未取得（主程式未完成初始化）');
  }
  lines.push('開機記錄：' + (bootLog.join(' ＞ ') || '冇'));
  lines.push('錯誤記錄：' + (bootErrors.length ? bootErrors.join('；') : '未有'));
  lines.push('提示記錄：' + (bootNotes.length ? bootNotes.join('；') : '未有'));
  return lines.join('\n');
}

function formatLocalTime(d) {
  const p = (n) => String(n).padStart(2, '0');
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
    p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

// 完整報告：state 由 main.js 經 registerReportProvider 供應（活讀數，
// 撳掣嗰一刻先攞，唔係開機嗰陣嘅舊數）。
export function buildDiagnosticReport(state) {
  return composeReport({ title: APP_NAME + ' 診斷報告', state: state || {} });
}

// 後備報告：主程式未完成初始化嗰陣用，得診斷層自己知嘅資料
export function buildFallbackReport() {
  return composeReport({ title: APP_NAME + ' 診斷報告 — 後備版（主程式未完成初始化）', state: {} });
}

// ---------- 3) 一鍵報告：provider 接線＋掣 ----------
let reportProvider = null;
// main.js 初始化好就註冊一個「砌完整報告」嘅函數；未註冊（或者註冊咗
// 但砌嗰陣出錯）就自動跌返後備報告，個掣永遠有反應。
export function registerReportProvider(fn) { reportProvider = fn; }
function currentReport() {
  if (reportProvider) {
    try { return reportProvider(); } catch { /* 跌返後備報告 */ }
  }
  return buildFallbackReport();
}
window.__appBuildReport = currentReport; // 自動測試／真機查閱用

function reportFilename() {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return 'studio-app-diagnostic-' + d.getFullYear() + p(d.getMonth() + 1) + p(d.getDate()) +
    '-' + p(d.getHours()) + p(d.getMinutes()) + p(d.getSeconds()) + '.txt';
}

// 通用 blob 下載（診斷文字檔同輸出層嘅 PNG 共用同一套做法）：
// 個 <a> 要入 DOM 先 click、延遲先 revokeObjectURL（即刻 revoke 喺
// Safari 可能令下載靜靜失敗）；成段包 try/catch，失敗 return false。
export function downloadBlobFile(blob, filename) {
  try {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 4000);
    return true;
  } catch { return false; }
}

function downloadTextFile(text) {
  return downloadBlobFile(new Blob([text], { type: 'text/plain' }), reportFilename());
}

function showReportBox(text) {
  const box = document.getElementById('reportBox');
  const ta = document.getElementById('reportText');
  if (!box || !ta) return;
  ta.value = text;
  box.style.display = 'flex';
  // 同出圖預覽框共用 modal 背景（查修輪四，同一套蓋掣陷阱）
  const backdrop = document.getElementById('modalBackdrop');
  if (backdrop) backdrop.style.display = 'block';
  try { ta.focus(); ta.select(); } catch { /* iOS 唔俾程式選取都唔緊要，長撳選到 */ }
}
// 報告狀態字（#diagStatus）：寫入之後要有清走嘅路——舊版寫完
// 冇人清，閂咗報告都仲長掛喺控制台（Draya v0.10.8／v0.11.0
// 兩次回報「頁腳殘留」，查修輪九嗰陣誤會咗係出圖狀態字嗰邊，
// 今輪對返真身：係呢句）。清法兩道：(1) 閂報告嗰陣即刻清
// （closeReportBox）；(2) 寫入 12 秒後自動清（同出圖狀態字
// 同一個政策），序號防舊計時清走新字。
let diagStatusSeq = 0;
function setDiagStatus(msg) {
  const s = document.getElementById('diagStatus');
  if (!s) return;
  s.textContent = msg;
  const seq = ++diagStatusSeq;
  if (msg) {
    setTimeout(() => {
      if (seq === diagStatusSeq) s.textContent = '';
    }, 12000);
  }
}
function clearDiagStatus() {
  diagStatusSeq++; // 作廢排緊隊嗰個自動清，唔好俾佢之後清走新字
  const s = document.getElementById('diagStatus');
  if (s) s.textContent = '';
}

// 閂報告框（唯一正路）：收框＋收共用 modal 背景＋清狀態字。
// main.js 撳背景閂 modal 嗰條路都要經呢度，唔好各閂各——舊版
// 兩條路都淨係收框，狀態字就係咁漏低（第 4 項根因）。
export function closeReportBox() {
  const box = document.getElementById('reportBox');
  if (box) box.style.display = 'none';
  const backdrop = document.getElementById('modalBackdrop');
  if (backdrop) backdrop.style.display = 'none';
  clearDiagStatus();
}

function wireReportButtons() {
  const on = (id, fn) => {
    const el = document.getElementById(id);
    if (el) el.addEventListener('click', fn);
  };
  // 下載掣：iOS／WKWebView 嘅 blob 下載可能靜靜冇反應又偵測唔到，
  // 所以下載之餘同時顯示全文（spike 嗰邊嘅教訓）：有檔傳檔、
  // 冇檔就複製段文字，兩條路都返到 chat。
  on('diagDownloadBtn', () => {
    const text = currentReport();
    downloadTextFile(text);
    showReportBox(text);
    setDiagStatus('已嘗試下載報告檔；如果冇檔案下載到，上面就係報告全文，長撳全選複製貼返去 chat');
  });
  on('diagShowBtn', () => {
    showReportBox(currentReport());
    setDiagStatus('上面係報告全文：長撳全選複製，貼返去 chat 就得');
  });
  on('reportDownloadBtn', () => {
    downloadTextFile(document.getElementById('reportText').value);
    setDiagStatus('已嘗試下載 .txt；如果冇檔案，上面全文長撳全選複製貼返去 chat');
  });
  on('reportCloseBtn', () => { closeReportBox(); });
}

// ---------- 2) 看門狗（兩段式：10 秒提示，15 秒先當失敗） ----------
// 舊版 5 秒未 ready 就出紅橫額＋記一條錯誤：冷載入 ~7 秒（v0.5.0
// live 實測）會誤報，而且初始化成功之後橫額唔識自己收、bootErrors
// 留低一條假警報（v0.10.2 查修，缺陷二）。新版兩段式：
//   第一段（10 秒）：琥珀色「載入中」提示——唔係錯誤，唔入
//     bootErrors；純粹話俾用家知仲載入緊、唔好以為部機死咗
//     （階段 0「等到以為死機」嗰個教訓仍然要守）。
//   第二段（15 秒）：先當真失敗——轉紅橫額（內容砌齊已知錯誤＋
//     開機記錄＋點樣回報）＋記一條看門狗錯誤，兼改 HUD 雙重可見。
//   邊一段都好，初始化一成功（main.js 嗌 markAppReady），看門狗
//   自己出嗰塊橫額自動消退；慢載入嗰段冇入 bootErrors，所以報告
//   唔會留低假警報。第二段已經記低嗰條唔會刪——嗰次真係超過
//   15 秒先完成，係事實記錄，唔係誤報。
// 認返自己塊橫額：#err 係同 main.js 真錯誤共用嘅元素，所以看門狗
// 寫入嗰陣記低成段文字；消退嗰陣要逐字對返係自己嗰段先收，俾真
// 錯誤覆寫咗就唔准誤收人哋嗰塊。同一道理，看門狗出聲嗰陣如果
// 橫額已經俾真錯誤佔住，就唔覆寫佢（佢已經出咗聲），淨係記低
// 自己嗰份記錄同改 HUD。
let watchdogStage = 0;         // 0 未出聲／1 載入中提示／2 已當失敗
let watchdogBannerText = null; // 看門狗最近寫入 #err 嗰段文字

function bannerHeldByOther() {
  const el = document.getElementById('err');
  return !!el && el.style.display === 'block' && !!el.textContent &&
    el.textContent !== watchdogBannerText;
}
function showWatchdogBanner(text, isFailure) {
  if (bannerHeldByOther()) return; // 真錯誤已經出咗聲，唔覆寫佢
  const el = document.getElementById('err');
  if (!el) return;
  el.textContent = text;
  el.style.display = 'block';
  el.classList.toggle('watchdog-loading', !isFailure);
  watchdogBannerText = text;
}
function setHudNote(text) {
  const hud = document.getElementById('hud');
  if (hud) hud.textContent = text;
}

function watchdogLoading() {
  if (window.__appReady) return;
  watchdogStage = 1;
  bootLog.push('看門狗：10 秒仍未完成初始化（慢載入，繼續等）');
  showWatchdogBanner('⏳ 載入中…（等咗 10 秒，主程式仲載入緊——慢網絡／' +
    '慢裝置會耐啲，唔使撳任何嘢）\n' +
    '開機記錄去到：' + (bootLog.join(' ＞ ') || '（冇）'), false);
  setHudNote('載入中…（已等 10 秒，主程式未完成——慢載入唔係出錯）');
}

function watchdogFailed() {
  if (window.__appReady) return;
  watchdogStage = 2;
  bootErrors.push('看門狗：15 秒後主程式仍未完成初始化');
  const known = bootErrors.slice(0, -1); // 唔好將看門狗自己嗰條當「已知錯誤」再列
  showWatchdogBanner('⚠ 初始化未完成（等咗 15 秒都未 ready）。\n' +
    (known.length ? '已知錯誤：' + known.join('；') + '\n' : '') +
    '開機記錄去到：' + (bootLog.join(' ＞ ') || '（冇）') + '\n' + HOW_TO_REPORT, true);
  setHudNote('載入未完成（15 秒）——請睇紅色橫額／撳「顯示報告全文」');
}
setTimeout(watchdogLoading, 10000);
setTimeout(watchdogFailed, 15000);

// 初始化成功嗰陣 main.js 嗌呢個：看門狗自己嗰塊橫額自動消退。
// 冇出過聲（快載入）就乜都唔做；橫額俾真錯誤覆寫咗就唔郁佢。
export function markAppReady() {
  if (!watchdogStage) return;
  watchdogStage = 0;
  const el = document.getElementById('err');
  if (el && watchdogBannerText !== null && el.textContent === watchdogBannerText) {
    el.style.display = 'none';
    el.classList.remove('watchdog-loading');
  }
  watchdogBannerText = null;
}

// ---------- 開機即做：標記、版本標記、HUD 提示、掣接線 ----------
markBootStep('診斷層已啟動');
const stampEl = document.getElementById('versionStamp');
if (stampEl) stampEl.textContent = APP_VERSION_LINE;
const hudEl = document.getElementById('hud');
if (hudEl) hudEl.textContent = '載入中…（診斷層已啟動，主程式載入緊）';
wireReportButtons();
