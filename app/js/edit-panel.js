// 攝影棚編輯器 — 編輯面板（edit-panel）
//
// 職責：編輯功能嘅 DOM 介面——
//   揀中工具列（實體名＋旋轉滑桿＋複製／鎖定／隱藏／刪除掣，
//     喺底部控制列上面嗰條；縮放滑桿只對物件出，身高滑桿＋姿勢
//     掣組只對人物出，複製／鎖定／隱藏兩邊都有）；
//   物件清單面板（列晒場景物件／人物，撳邊行就揀邊件，同 3D 雙向同步）；
//   加入物件面板（44 件素材目錄，一撳即加）；
//   加入人物面板（8 個基底，一撳即加；成年男女同小男孩／小女孩
//     有真模型，年輕／年長基底係佔位人物，面板有註明）；
//   控制列上面嘅復原／重做／回到示範場景掣同儲存狀態字。
// 呢版只管顯示同收用家輸入：所有實際改動（移／轉／刪／加／複製／
// 姿勢／身高／undo）全部經 callbacks 交返 main.js 行唯一通路
// （驗證→套用→記 undo→自動儲存），唔好喺呢度直接改場景資料，
// 唔係就會繞過晒啲關卡。
//
// UX 規矩（mobile_app_ux）：掣最少 48px 高兼有文字標籤；面板係底部
// 實色 sheet，最多佔 40% 螢幕高；旋轉用滑桿，唔用兩指扭轉；
// 刪除單件實體唔使確認對話框（undo 係安全網）。
import { ASSET_LABEL, CHARACTER_BASES, CHARACTER_HEIGHT, CHARACTER_LABEL } from './asset-catalog.js';
import { POSE_IDS, POSE_LABEL } from './character-rig.js';

// 旋轉角度正規化去 0–359（schema 收 -360..360，顯示同滑桿用 0–359 最直觀）
export const normalizeDeg = (deg) => ((Math.round(deg) % 360) + 360) % 360;
// 滑桿 5 度一格；近住 0／45／90／180 嗰啲正位嗰陣吸埋過去（±3 度內）
function snapDeg(deg) {
  const d = normalizeDeg(deg);
  for (const target of [0, 45, 90, 135, 180, 225, 270, 315]) {
    if (Math.abs(d - target) <= 3) return target;
  }
  return d;
}

// callbacks：onSelect(id)、onAdd(assetId)、onAddCharacter(base)、
//   onDelete()、onDuplicate()、
//   onRotateLive(deg)（滑桿郁緊，齋預覽）、onRotateCommit(deg)（鬆手寫入）、
//   onScaleLive(scale)／onScaleCommit(scale)（物件縮放，同旋轉同一套規矩）、
//   onHeightLive(scale)／onHeightCommit(scale)（人物身高，同一套規矩）、
//   onPose(poseId)（人物姿勢：一撳即經唯一通路套用）、
//   onToggleLock()、onToggleHidden()、
//   onUndo()、onRedo()、onReset()、onLayoutChange()（面板／工具列
//   顯隱變咗，主程式要重新計畫布大細同面板位置）
export function createEditPanel(callbacks) {
  const $ = (id) => document.getElementById(id);
  const els = {
    editBar: $('editBar'), selName: $('selName'), rotSlider: $('rotSlider'),
    rotVal: $('rotVal'), deleteBtn: $('deleteBtn'), lockNote: $('lockNote'),
    scaleLabel: $('scaleLabel'), scaleSlider: $('scaleSlider'), scaleVal: $('scaleVal'),
    heightLabel: $('heightLabel'), heightSlider: $('heightSlider'), heightVal: $('heightVal'),
    heightMeters: $('heightMeters'),
    poseGroup: $('poseGroup'), poseBtns: $('poseBtns'),
    duplicateBtn: $('duplicateBtn'), lockBtn: $('lockBtn'), hideBtn: $('hideBtn'),
    listPanel: $('listPanel'), objList: $('objList'), addPanel: $('addPanel'),
    addGrid: $('addGrid'), addCharPanel: $('addCharPanel'), addCharGrid: $('addCharGrid'),
    undoBtn: $('undoBtn'), redoBtn: $('redoBtn'),
    saveState: $('saveState'),
  };

  let currentData = null;      // 最近一次 refresh 嘅場景資料（唯讀，用嚟查揀中實體）
  let currentSelectedId = null;
  let editBarWasVisible = false;

  function entityOf(id) {
    if (!currentData || !id) return null;
    const obj = (currentData.objects || []).find((o) => o.id === id);
    if (obj) return { kind: '物件', data: obj };
    const ch = (currentData.characters || []).find((c) => c.id === id);
    if (ch) return { kind: '人物', data: ch };
    return null;
  }

  // ---------- 加入物件面板：44 件目錄砌一次就夠（目錄係常數） ----------
  Object.entries(ASSET_LABEL).forEach(([assetId, label]) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.assetId = assetId;
    b.textContent = label;
    b.addEventListener('click', () => {
      closePanels();
      callbacks.onAdd(assetId);
    });
    els.addGrid.appendChild(b);
  });

  // ---------- 加入人物面板：8 個基底砌一次就夠（基底清單係常數） ----------
  CHARACTER_BASES.forEach((base) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.base = base;
    b.textContent = CHARACTER_LABEL[base] || base;
    b.addEventListener('click', () => {
      closePanels();
      callbacks.onAddCharacter(base);
    });
    els.addCharGrid.appendChild(b);
  });

  // ---------- 姿勢掣組：10 個姿勢砌一次（清單出處喺 character-rig） ----------
  // 一撳即套用（經 main 唯一通路寫入 pose 欄）；而家套用緊嗰個姿勢
  // 喺 refresh 嗰陣加 .active 標明，唔好要人估邊個生效緊。
  const poseBtnById = new Map();
  POSE_IDS.forEach((poseId) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.pose = poseId;
    b.textContent = POSE_LABEL[poseId] || poseId;
    b.addEventListener('click', () => callbacks.onPose(poseId));
    els.poseBtns.appendChild(b);
    poseBtnById.set(poseId, b);
  });

  // ---------- 面板開關（一 at a time，開一個就閂另一個） ----------
  function closePanels() {
    els.listPanel.style.display = 'none';
    els.addPanel.style.display = 'none';
    els.addCharPanel.style.display = 'none';
  }
  function togglePanel(panel) {
    // 初始 inline display 係空字串（CSS 嗰邊先寫 none），唔好用 === 'none' 判斷
    const willOpen = panel.style.display !== 'flex';
    closePanels();
    panel.style.display = willOpen ? 'flex' : 'none';
    if (willOpen && callbacks.onPanelOpen) callbacks.onPanelOpen(); // 其他面板（場景庫）要跟住閂
    callbacks.onLayoutChange();
  }
  $('listBtn').addEventListener('click', () => togglePanel(els.listPanel));
  $('addBtn').addEventListener('click', () => togglePanel(els.addPanel));
  $('addCharBtn').addEventListener('click', () => togglePanel(els.addCharPanel));
  $('listCloseBtn').addEventListener('click', () => { closePanels(); callbacks.onLayoutChange(); });
  $('addCloseBtn').addEventListener('click', () => { closePanels(); callbacks.onLayoutChange(); });
  $('addCharCloseBtn').addEventListener('click', () => { closePanels(); callbacks.onLayoutChange(); });

  // ---------- 控制列掣 ----------
  els.undoBtn.addEventListener('click', () => callbacks.onUndo());
  els.redoBtn.addEventListener('click', () => callbacks.onRedo());
  $('resetBtn').addEventListener('click', () => callbacks.onReset());
  els.deleteBtn.addEventListener('click', () => callbacks.onDelete());
  els.duplicateBtn.addEventListener('click', () => callbacks.onDuplicate());
  els.lockBtn.addEventListener('click', () => callbacks.onToggleLock());
  els.hideBtn.addEventListener('click', () => callbacks.onToggleHidden());
  window.addEventListener('keydown', (e) => {
    // 桌面鍵盤捷徑（加分項，唔係唯一路徑——UX 規矩）：Ctrl/⌘+Z 復原，
    // 加 Shift 或者 Ctrl+Y 重做。喺輸入框打字嗰陣唔好攔截。
    if (!(e.ctrlKey || e.metaKey)) return;
    if (e.target && (e.target.tagName === 'INPUT' && e.target.type === 'text' ||
        e.target.tagName === 'TEXTAREA')) return;
    const key = e.key.toLowerCase();
    if (key === 'z' && !e.shiftKey) { e.preventDefault(); callbacks.onUndo(); }
    else if ((key === 'z' && e.shiftKey) || key === 'y') { e.preventDefault(); callbacks.onRedo(); }
  });

  // ---------- 旋轉滑桿 ----------
  // input = 郁緊（齋轉節點預覽）；change = 鬆手（先寫入資料嗰刻）
  els.rotSlider.addEventListener('input', () => {
    const deg = snapDeg(Number(els.rotSlider.value));
    els.rotVal.textContent = deg + '°';
    callbacks.onRotateLive(deg);
  });
  els.rotSlider.addEventListener('change', () => {
    callbacks.onRotateCommit(snapDeg(Number(els.rotSlider.value)));
  });

  // ---------- 縮放滑桿（只對物件；人物冇 scale 欄，refresh 嗰陣會收起） ----------
  // 跟旋轉同一套：input = 郁緊（齋縮節點預覽）；change = 鬆手（先寫入）
  const formatScale = (v) => Number(v).toFixed(2) + '×';
  els.scaleSlider.addEventListener('input', () => {
    els.scaleVal.textContent = formatScale(els.scaleSlider.value);
    callbacks.onScaleLive(Number(els.scaleSlider.value));
  });
  els.scaleSlider.addEventListener('change', () => {
    callbacks.onScaleCommit(Number(els.scaleSlider.value));
  });

  // ---------- 身高滑桿（只對人物；跟人物 heightScale 欄，refresh 嗰陣先出） ----------
  // 跟旋轉／縮放同一套：input = 郁緊（齋拉節點預覽）；change = 鬆手（先寫入）。
  // 範圍 0.9–1.1 係微調（schema 本身收 0＜x≤2）：唔好用縮放扮小朋友——
  // 小朋友基底係獨立身形，唔係成人壓矮（schema characterBase 描述定死）。
  // 實際身高讀數（米，三位小數）：基底身高 × heightScale——齋出
  // 「1.00×」測試者驗證唔到基底係咪真係嗰個數（阿瑤 v0.10.6
  // 回報）。用三位小數唔用兩位：小朋友基底本身係 1.305／1.285
  // 米，兩位小數會出 1.30／1.28，同宣稱值對唔上，反而似呃人；
  // 三位先至原樣對得返（成人 1.650 咁出，冇粉飾）。
  const formatMeters = (base, scale) => {
    const h = CHARACTER_HEIGHT[base];
    return h ? '實際 ' + (h * scale).toFixed(3) + ' 米' : '';
  };
  els.heightSlider.addEventListener('input', () => {
    els.heightVal.textContent = formatScale(els.heightSlider.value);
    const ent = entityOf(currentSelectedId);
    if (ent && ent.kind === '人物') {
      els.heightMeters.textContent = formatMeters(ent.data.base, Number(els.heightSlider.value));
    }
    callbacks.onHeightLive(Number(els.heightSlider.value));
  });
  els.heightSlider.addEventListener('change', () => {
    callbacks.onHeightCommit(Number(els.heightSlider.value));
  });

  return {
    // 場景或者揀選一變就叫：重砌清單、工具列、undo/redo 掣狀態。
    // data 係目前場景資料（唯讀），selectedId 係目前揀中嘅實體 id。
    refresh(data, selectedId, { canUndo, canRedo, isLocked }) {
      currentData = data;
      currentSelectedId = selectedId;

      // undo/redo 掣：做唔做到要老實灰咗佢，唔好撳落去先知冇反應
      els.undoBtn.disabled = !canUndo;
      els.redoBtn.disabled = !canRedo;

      // --- 物件清單（物件＋人物一齊列；撳行 = 揀嗰件） ---
      els.objList.innerHTML = '';
      const rows = [
        ...(data ? data.objects || [] : []).map((o) => ({ kind: '物件', data: o })),
        ...(data ? data.characters || [] : []).map((c) => ({ kind: '人物', data: c })),
      ];
      if (!rows.length) {
        const empty = document.createElement('div');
        empty.className = 'listEmpty';
        empty.textContent = '場景冇任何物件——撳「加入物件」加第一件。';
        els.objList.appendChild(empty);
      }
      rows.forEach(({ kind, data: ent }) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.dataset.entityId = ent.id;
        b.className = 'objRow' + (ent.id === selectedId ? ' active' : '');
        b.textContent = (ent.name || ent.id) + '（' + kind + '）' +
          (ent.locked ? ' 🔒' : '') + (ent.hidden ? '（隱藏）' : '');
        b.addEventListener('click', () => callbacks.onSelect(ent.id));
        els.objList.appendChild(b);
      });

      // --- 揀中工具列：有揀選先出 ---
      const ent = entityOf(selectedId);
      const visible = !!ent;
      els.editBar.style.display = visible ? 'flex' : 'none';
      if (visible) {
        els.selName.textContent = (ent.data.name || ent.data.id) + '（' + ent.kind + '）';
        const deg = normalizeDeg(ent.data.rotationY || 0);
        els.rotSlider.value = String(deg);
        els.rotVal.textContent = deg + '°';
        const locked = isLocked(ent.data.id);
        els.lockNote.style.display = locked ? 'inline' : 'none';
        els.rotSlider.disabled = locked;
        els.deleteBtn.disabled = locked;

        // 邊組控件出，睇揀中嗰件係物件定人物：
        //   縮放滑桿只對物件（跟物件 scale 欄；人物冇呢欄）；
        //   身高滑桿＋姿勢掣組只對人物（跟人物 heightScale／pose 欄）；
        //   複製兩邊都有（人物複製跟物件同一套忠實複製慣例）。
        // 唔啱用嗰組收起，唔好出個死掣。
        const isObject = ent.kind === '物件';
        const objOnlyDisplay = isObject ? '' : 'none';
        const charOnlyDisplay = isObject ? 'none' : '';
        els.scaleLabel.style.display = objOnlyDisplay;
        els.scaleSlider.style.display = objOnlyDisplay;
        els.scaleVal.style.display = objOnlyDisplay;
        els.heightLabel.style.display = charOnlyDisplay;
        els.heightSlider.style.display = charOnlyDisplay;
        els.heightVal.style.display = charOnlyDisplay;
        els.heightMeters.style.display = charOnlyDisplay;
        els.poseGroup.style.display = charOnlyDisplay;
        if (isObject) {
          const scale = ent.data.scale || 1;
          els.scaleSlider.value = String(scale);
          els.scaleVal.textContent = formatScale(scale);
          els.scaleSlider.disabled = locked;
        } else {
          const hs = ent.data.heightScale || 1;
          els.heightSlider.value = String(hs);
          els.heightVal.textContent = formatScale(hs);
          els.heightMeters.textContent = formatMeters(ent.data.base, hs);
          els.heightSlider.disabled = locked;
          // 姿勢掣：而家嗰個加 .active；鎖定嗰陣成組 disable（姿勢都係改參數）
          const currentPose = ent.data.pose || 'stand';
          poseBtnById.forEach((btn, poseId) => {
            btn.classList.toggle('active', poseId === currentPose);
            btn.disabled = locked;
          });
        }

        // 鎖定／隱藏開關：掣面文字講明「撳落去會變成咩狀態」——
        // 鎖定中出「解鎖」、顯示中出「隱藏」，唔使估而家係邊個狀態
        els.lockBtn.textContent = locked ? '解鎖' : '鎖定';
        els.hideBtn.textContent = ent.data.hidden ? '顯示返' : '隱藏';
      }
      if (visible !== editBarWasVisible) {
        editBarWasVisible = visible;
        callbacks.onLayoutChange(); // 工具列出／收會改變可用高度，主程式要重計
      }
    },

    // 儲存狀態字（頂欄位）：已儲存／儲存中…／未能儲存，三態老實顯示
    setSaveState(text) { els.saveState.textContent = text; },
    closePanels,
  };
}
