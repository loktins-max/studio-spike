// 攝影棚編輯器 — 鏡頭面板（camera-panel）
//
// 職責：鏡頭編輯嘅 DOM 介面（階段 2 第五塊）——
//   鏡頭工具列（#camBar，揀中一部鏡頭先出，喺控制列上面）：改名、
//     高度滑桿、位置 X／Z 數字輸入、瞄準滑桿（水平／垂直）、
//     焦距滑桿＋常用焦距快掣、畫幅掣組、複製／刪除；
//   控制列嘅「加入鏡頭」掣。
// 呢版只管顯示同收用家輸入：所有實際改動全部經 callbacks 交返
// main.js 行唯一通路（clone → 驗證 → 原子套用 → undo → 自動儲存），
// 唔好喺呢度直接改場景資料。
//
// 同其他滑桿一致嘅規矩：
//   高度滑桿：input = 郁緊（齋搬標記節點預覽）、change = 鬆手寫入。
//   焦距滑桿：input 嗰陣淨係更新數字顯示——焦距嘅畫面效果（視錐／
//     鏡頭視角）跟資料行，預覽要嚟就係成套重砌，唔值得逐格做；
//     鬆手 commit 一落實，視錐、出圖、預覽即刻跟住變（共用鏡頭層
//     嗰條 fovFromFocal 公式，唔會各計各）。呢點同旋轉／高度嗰種
//     「節點即時預覽」唔同，係有意嘅取捨，唔好當漏做。
//   畫幅掣：同姿勢掣一樣，一撳即寫入（離散揀，冇「郁緊」狀態）。
//     畫幅出 schema 合法嗰四個（16:9／9:16／1:1／4:3；4:3 喺
//     schema v0.2 入冊）。
//   瞄準選擇（查修輪十）：瞄準對象本身都要有 UI 入口——之前
//     targetId／targetPoint 齋靠改場景 JSON，UI 完全冇得揀
//     （Inori v0.11.0 回報「揀邊個人嚟瞄冇入口」）。掣組用返
//     控制台分類目錄嗰種樣式（一列細掣、揀中高亮，阿大
//     2027-01-01 拍板）：每個人物一個掣（寫入 targetId）、
//     「手動點」（寫入 targetPoint，XYZ 數字輸入跟住出）、
//     「自由方向」（兩樣都清，用 direction）。三種係同一部機
//     嘅三種瞄準模式，互斥；顯示邊個揀中跟 resolveTarget 嘅
//     優先序（targetPoint 行先，見 scene-builder）。
//   焦距數字輸入（查修輪十，Inori 點名）：滑桿隔離加一個數字
//     輸入框可以直接打毫米數；同滑桿雙向同步（打字嗰陣齋更新
//     顯示，change 先寫入，同滑桿同一套規矩）。
//
// UX 規矩（mobile_app_ux）：掣最少 48px 高兼有文字標籤；刪除唔使
// 確認對話框（undo 係安全網）；得返一部鏡頭嗰陣刪除掣 disable
// （至少留一部，main 嗰邊都會再擋一次）。
// 焦距滑桿範圍：常用鏡頭段（schema 本身收 8–300，滑桿俾 14–135 呢段
// 實際排戲用開嘅；要極端值行場景 JSON 改，唔好拉到滑桿兩頭都係廢位）
//
// 瞄準滑桿（查修輪六加，兩個測試者都冇得重新瞄準貼邊人物）：
// 水平（方位角 −180..180）＋垂直（俯仰 −60..60），跟焦距嗰套：
// input 淨更新數字顯示，change 先寫入。寫入唔係新狀態——main 嗰邊
// 按角度＋原瞄準距離換算返 targetPoint（換算公式喺 scene-builder
// 嘅 targetPointForAim，同 resolveTarget 同一出處）；顯示就由
// aimAnglesOf 按現行瞄準（targetId／targetPoint／預設點）反算，
// 所以部機用緊邊一級瞄準，滑桿都指住真方向。留意：用家一改瞄準，
// 部機就由「跟住人物（targetId）」變「固定望住嗰點（targetPoint）」
// ——係有意嘅烘焙（bake），唔係 bug，理由見 main.js
// commitSelectedCameraAim。
import { aimAnglesOf, resolveTarget } from './scene-builder.js';
import { cameraRange, cameraHeightRange } from './scene-bounds.js';

export const FOCAL_MIN = 14;
export const FOCAL_MAX = 135;
export const FOCAL_PRESETS = [24, 35, 50, 85];
export const YAW_MIN = -180;
export const YAW_MAX = 180;
export const PITCH_MIN = -60;
export const PITCH_MAX = 60;
// 畫幅預設（schema aspectRatio enum 原班，順序跟用得多排先；
// 4:3 喺 schema v0.2 入冊，2027-01-01）
export const ASPECT_PRESETS = ['16:9', '9:16', '1:1', '4:3'];
// 高度滑桿範圍：0.2 米（貼地低角度）到 3 米（高過牆頭望入嚟）。
// 呢兩個常數係「冇自帶 bounds」嗰陣嘅預設範圍；有 bounds 嗰陣
// 上限跟場景 maxY 行（refresh 嗰陣經 scene-bounds 計，見下）。
export const HEIGHT_MIN = 0.2;
export const HEIGHT_MAX = 3;

// callbacks：onAddCamera()、onRename(name)、
//   onHeightLive(y)／onHeightCommit(y)、
//   onPositionCommit(x, z)（數字輸入改完一次過交）、
//   onAimCommit(yawDeg, pitchDeg)（瞄準滑桿鬆手，一對角度一次過交）、
//   onAimTarget(characterId)（瞄準選擇：跟住嗰個人）、
//   onAimManual()（瞄準選擇：轉手動點——main 按現行瞄準點烘焙）、
//   onAimPoint({x, y, z})（手動點 XYZ 改完一次過交）、
//   onAimFree()（瞄準選擇：自由方向，清 targetId／targetPoint）、
//   onFocalCommit(mm)、onAspect(ratio)、
//   onDuplicate()、onDelete()、
//   onLayoutChange()（工具列出／收，主程式要重計畫布大細）
export function createCameraPanel(callbacks) {
  const $ = (id) => document.getElementById(id);
  const els = {
    camBar: $('camBar'), nameInput: $('camNameInput'),
    heightSlider: $('camHeightSlider'), heightVal: $('camHeightVal'),
    posX: $('camPosX'), posZ: $('camPosZ'),
    yawSlider: $('camYawSlider'), yawVal: $('camYawVal'),
    pitchSlider: $('camPitchSlider'), pitchVal: $('camPitchVal'),
    focalSlider: $('camFocalSlider'), focalVal: $('camFocalVal'),
    focalNum: $('camFocalNum'),
    focalPresets: $('camFocalPresets'), aspectBtns: $('camAspectBtns'),
    aimBtns: $('camAimBtns'), aimPointInputs: $('camAimPointInputs'),
    aimX: $('camAimX'), aimY: $('camAimY'), aimZ: $('camAimZ'),
    duplicateBtn: $('camDuplicateBtn'), deleteBtn: $('camDeleteBtn'),
  };

  let barWasVisible = false;

  // ---------- 常用焦距快掣（砌一次） ----------
  FOCAL_PRESETS.forEach((mm) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.focal = String(mm);
    b.textContent = mm + 'mm';
    b.addEventListener('click', () => callbacks.onFocalCommit(mm));
    els.focalPresets.appendChild(b);
  });

  // ---------- 畫幅掣組（砌一次） ----------
  const aspectBtnByRatio = new Map();
  ASPECT_PRESETS.forEach((ratio) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.aspect = ratio;
    b.textContent = ratio;
    b.addEventListener('click', () => callbacks.onAspect(ratio));
    els.aspectBtns.appendChild(b);
    aspectBtnByRatio.set(ratio, b);
  });

  // ---------- 控制列：加入鏡頭 ----------
  $('addCamBtn').addEventListener('click', () => callbacks.onAddCamera());

  // ---------- 改名：輸入完（change）先寫入，逐字打嗰陣唔好下下入 undo ----------
  els.nameInput.addEventListener('change', () => {
    callbacks.onRename(els.nameInput.value);
  });

  // ---------- 高度滑桿：input 齋預覽（搬標記），change 先寫入 ----------
  const formatHeight = (v) => Number(v).toFixed(2) + ' 米';
  els.heightSlider.addEventListener('input', () => {
    els.heightVal.textContent = formatHeight(els.heightSlider.value);
    callbacks.onHeightLive(Number(els.heightSlider.value));
  });
  els.heightSlider.addEventListener('change', () => {
    callbacks.onHeightCommit(Number(els.heightSlider.value));
  });

  // ---------- 位置數字輸入：改完（change）一次過交 x／z ----------
  // 打字中途唔好郁場景；change 先至夾返範圍兼寫入。夾嘅範圍同
  // 編輯層拖鏡頭一致，跟目前場景經 scene-bounds 計（refresh
  // 嗰陣更新 posRange／heightRange）：冇 bounds 就 ±5.5 米（俾
  // 企出房外望入嚟）逐位照舊；有 bounds 就跟場景盒放寬。
  let posRange = { minX: -5.5, maxX: 5.5, minZ: -5.5, maxZ: 5.5 };
  let heightRange = { min: HEIGHT_MIN, max: HEIGHT_MAX };
  const clampCamPos = (v, axis) => Math.max(axis === 'x' ? posRange.minX : posRange.minZ,
    Math.min(axis === 'x' ? posRange.maxX : posRange.maxZ, v));
  // 座標顯示格式化（查修輪七，阿瑤 v0.10.7 實測）：position 原值
  // 可以係計出嚟嘅長尾浮點（佢見到 X 顯示 0.4000000059604645），
  // 直接入輸入框會成串俾用家睇。顯示一律去到 3 位小數（毫米級，
  // 排戲夠用有餘）；資料本身由 main 嗰邊 round2 落實，顯示格式
  // 同資料精度分開，唔好混埋。
  const formatCoord = (v) => String(Math.round(Number(v) * 1000) / 1000);
  function commitPositionFromInputs() {
    const x = Number(els.posX.value), z = Number(els.posZ.value);
    if (!Number.isFinite(x) || !Number.isFinite(z)) return; // 打到一半係空／唔係數字就唔好寫
    const cx = clampCamPos(x, 'x'), cz = clampCamPos(z, 'z');
    // 夾完即刻寫返入輸入框：唔寫返嘅話，框入面留住用家打嘅原值
    // （例如 99），要等其他動作觸發 refresh 先見效——而 refresh
    // 嗰陣焦點仲喺框入面又會跳過重寫，睇落似冇夾過（Draya
    // v0.10.6 回報）。數字一落實，框面即刻跟返夾正值。
    els.posX.value = formatCoord(cx);
    els.posZ.value = formatCoord(cz);
    callbacks.onPositionCommit(cx, cz);
  }
  els.posX.addEventListener('change', commitPositionFromInputs);
  els.posZ.addEventListener('change', commitPositionFromInputs);

  // ---------- 瞄準滑桿：input 淨更新顯示，change 一對角度一次過交 ----------
  // 兩支滑桿係一組（方位＋俯仰先定到一個方向），邊支鬆手都好，
  // 都係攞晒兩支嘅現值一齊交，唔好交一半留一半。
  const formatDeg = (v) => Math.round(Number(v)) + '°';
  els.yawSlider.addEventListener('input', () => {
    els.yawVal.textContent = formatDeg(els.yawSlider.value);
  });
  els.pitchSlider.addEventListener('input', () => {
    els.pitchVal.textContent = formatDeg(els.pitchSlider.value);
  });
  const commitAimFromSliders = () => {
    callbacks.onAimCommit(Number(els.yawSlider.value), Number(els.pitchSlider.value));
  };
  els.yawSlider.addEventListener('change', commitAimFromSliders);
  els.pitchSlider.addEventListener('change', commitAimFromSliders);

  // ---------- 焦距滑桿＋數字輸入：input 淨更新顯示，change 先寫入（理由見檔頭） ----------
  const formatFocal = (v) => Math.round(Number(v)) + 'mm';
  const clampFocal = (v) => Math.max(FOCAL_MIN, Math.min(FOCAL_MAX, Math.round(Number(v))));
  els.focalSlider.addEventListener('input', () => {
    els.focalVal.textContent = formatFocal(els.focalSlider.value);
    if (els.focalNum && document.activeElement !== els.focalNum) {
      els.focalNum.value = String(Math.round(Number(els.focalSlider.value)));
    }
  });
  els.focalSlider.addEventListener('change', () => {
    callbacks.onFocalCommit(Math.round(Number(els.focalSlider.value)));
  });
  if (els.focalNum) {
    els.focalNum.addEventListener('input', () => {
      const v = Number(els.focalNum.value);
      if (!Number.isFinite(v)) return; // 打到一半（空字串）唔好郁顯示
      const c = clampFocal(v);
      els.focalSlider.value = String(c);
      els.focalVal.textContent = formatFocal(c);
    });
    els.focalNum.addEventListener('change', () => {
      const v = Number(els.focalNum.value);
      if (!Number.isFinite(v)) return;
      const c = clampFocal(v);
      els.focalNum.value = String(c); // 夾完寫返，唔好留住打入嚟嘅出界值（同位置輸入同一規矩）
      callbacks.onFocalCommit(c);
    });
  }

  // ---------- 瞄準選擇（查修輪十）：目錄式掣組＋手動點輸入 ----------
  // 掣組每次 refresh 按場景人物重砌（人物會加會刪，唔好 cache）；
  // 樣式跟控制台分類目錄嗰套（細掣＋.active 高亮，CSS #camBar
  // .aimBtn 一段）。手動點 XYZ：change 先一次過交三個數（同位置
  // 輸入同一規矩：打字中途唔郁場景、唔係數字就唔寫）。
  function commitAimPointFromInputs() {
    // 殘留 change 防護（查修輪十實測重現）：用家改完 XYZ 即刻
    // 撳瞄準人物／自由方向掣嗰陣，輸入框失焦嘅 change 事件
    // 可能遲過掣嘅 click 先到——照寫就會將啱啱揀好嘅瞄準模式
    // 覆蓋返做手動點（targetId 唔見、targetPoint 返嚟）。XYZ
    // 框得手動點模式先顯示，隱藏嗰陣嚟嘅 change 一定係殘留
    // 事件，唔理佢；顯示嗰陣嘅正常改值唔受影響。
    if (els.aimPointInputs && els.aimPointInputs.style.display === 'none') return;
    const x = Number(els.aimX.value), y = Number(els.aimY.value), z = Number(els.aimZ.value);
    if (![x, y, z].every(Number.isFinite)) return;
    callbacks.onAimPoint({ x, y, z });
  }
  [els.aimX, els.aimY, els.aimZ].forEach((el) => {
    if (el) el.addEventListener('change', commitAimPointFromInputs);
  });
  function refreshAimControls(data, cam) {
    if (!els.aimBtns) return;
    els.aimBtns.innerHTML = '';
    // 模式判定跟 resolveTarget 優先序：有 targetPoint 就係手動點
    // （就算同時有 targetId 都係點行先）；冇點有 targetId 就跟人；
    // 兩樣都冇就自由方向。
    const mode = cam.targetPoint ? 'point' : cam.targetId ? 'target' : 'free';
    const mkBtn = (label, active, onClick) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'aimBtn' + (active ? ' active' : '');
      b.textContent = label;
      b.addEventListener('click', onClick);
      els.aimBtns.appendChild(b);
    };
    (data.characters || []).forEach((ch) => {
      mkBtn('瞄：' + (ch.name || ch.id), mode === 'target' && cam.targetId === ch.id,
        () => callbacks.onAimTarget(ch.id));
    });
    mkBtn('手動點', mode === 'point', () => callbacks.onAimManual());
    mkBtn('自由方向', mode === 'free', () => callbacks.onAimFree());
    // 手動點輸入：揀咗手動點先出；數值跟現行瞄準點（有 targetPoint
    // 就用佢，冇就用 resolveTarget 計出嗰點——撳「手動點」嗰下
    // main 都係烘焙呢個點，顯示同落實一致）。打緊字嗰陣唔覆寫。
    if (els.aimPointInputs) {
      els.aimPointInputs.style.display = mode === 'point' ? '' : 'none';
      if (mode === 'point') {
        const p = cam.targetPoint || (() => {
          const t = resolveTarget(data, cam);
          return { x: t.x, y: t.y, z: t.z };
        })();
        const typing = (el) => document.activeElement === el;
        if (!typing(els.aimX)) els.aimX.value = formatCoord(p.x);
        if (!typing(els.aimY)) els.aimY.value = formatCoord(p.y);
        if (!typing(els.aimZ)) els.aimZ.value = formatCoord(p.z);
      }
    }
  }

  // ---------- 複製／刪除 ----------
  els.duplicateBtn.addEventListener('click', () => callbacks.onDuplicate());
  els.deleteBtn.addEventListener('click', () => callbacks.onDelete());

  return {
    // 鏡頭揀選或者場景一變就叫：工具列跟返揀中嗰部機嘅現值。
    // 用家打緊字嗰啲輸入（改名／位置）唔好俾 refresh 蓋過——
    // 嗰啲欄位係「改完先交」，refresh 蓋咗會食咗佢打緊嘅嘢。
    refresh(data, selectedCameraId, { canDelete } = {}) {
      const cam = data && selectedCameraId
        ? (data.cameras || []).find((c) => c.id === selectedCameraId) || null
        : null;
      const visible = !!cam;
      els.camBar.style.display = visible ? 'flex' : 'none';
      if (data) {
        // 範圍跟目前場景走（v0.2）：夾位、輸入框 min/max、高度
        // 滑桿上限一齊更新；冇 bounds 嗰陣計返舊常數，逐位照舊。
        posRange = cameraRange(data);
        heightRange = cameraHeightRange(data);
        els.posX.min = String(posRange.minX); els.posX.max = String(posRange.maxX);
        els.posZ.min = String(posRange.minZ); els.posZ.max = String(posRange.maxZ);
        els.heightSlider.min = String(heightRange.min);
        els.heightSlider.max = String(heightRange.max);
      }
      if (visible) {
        const typing = (el) => document.activeElement === el;
        if (!typing(els.nameInput)) els.nameInput.value = cam.name || cam.id;
        const y = cam.position.y || 0;
        els.heightSlider.value = String(Math.max(heightRange.min, Math.min(heightRange.max, y)));
        els.heightVal.textContent = formatHeight(y);
        if (!typing(els.posX)) els.posX.value = formatCoord(cam.position.x);
        if (!typing(els.posZ)) els.posZ.value = formatCoord(cam.position.z);
        // 瞄準顯示：按現行瞄準點反算（targetId 瞄住人物嗰陣都計到真方向）
        const aim = aimAnglesOf(data, cam);
        const yaw = Math.max(YAW_MIN, Math.min(YAW_MAX, aim.yawDeg));
        const pitch = Math.max(PITCH_MIN, Math.min(PITCH_MAX, aim.pitchDeg));
        els.yawSlider.value = String(Math.round(yaw));
        els.yawVal.textContent = formatDeg(yaw);
        els.pitchSlider.value = String(Math.round(pitch));
        els.pitchVal.textContent = formatDeg(pitch);
        const focal = cam.focalLengthMm || 35;
        els.focalSlider.value = String(Math.max(FOCAL_MIN, Math.min(FOCAL_MAX, focal)));
        els.focalVal.textContent = formatFocal(focal);
        if (els.focalNum && document.activeElement !== els.focalNum) {
          els.focalNum.value = String(Math.round(focal));
        }
        refreshAimControls(data, cam);
        // 而家嗰個畫幅加 .active；焦距快掣如果啱值都標埋
        aspectBtnByRatio.forEach((btn, ratio) => {
          btn.classList.toggle('active', ratio === (cam.aspectRatio || '16:9'));
        });
        els.focalPresets.querySelectorAll('button').forEach((btn) => {
          btn.classList.toggle('active', Number(btn.dataset.focal) === focal);
        });
        // 至少留一部：得返一部嗰陣刪除掣 disable，唔好撳落去先知唔得
        els.deleteBtn.disabled = !canDelete;
      }
      if (visible !== barWasVisible) {
        barWasVisible = visible;
        callbacks.onLayoutChange(); // 工具列出／收會改變可用高度，主程式要重計
      }
    },
  };
}
