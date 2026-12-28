// 攝影棚編輯器 — 場景庫面板（library-panel）
//
// 職責：場景庫嘅 DOM 介面——場景清單（名＋最後修改時間＋最近使用
// 排序，目前嗰個標明「編輯中」）、開啟／新增／複製／改名／刪除、
// 版本紀錄（存版本＋標籤輸入、回復、刪除）、最近刪除（還原／
// 徹底刪除）、匯出 JSON 掣。
// 呢版同 edit-panel 一樣只管顯示同收輸入：所有實際讀寫（IndexedDB、
// 驗證、套用場景）全部經 callbacks 交返 main.js／scene-library 行，
// 唔好喺呢度直接掂資料，唔係就會繞過晒啲關卡（切換前落實目前場景、
// 回復版本前自動存檔嗰啲都係 main 嗰邊嘅事）。
//
// UX 規矩（mobile_app_ux）：掣最少 48px 高兼有文字標籤；面板係底部
// 實色 sheet，最多佔 40% 螢幕高；刪除場景行軟刪除（入「最近刪除」
// 還原得返），徹底刪除要喺最近刪除入面再撳一次先真刪——唔一撳即冇。
//
// callbacks：onOpen(id)、onCreate()、onDuplicate(id)、
//   onRename(id, name)、onTrash(id)、onRestoreTrashed(id)、
//   onPurge(id)、onSaveVersion(label)、onRestoreVersion(vid)、
//   onDeleteVersion(vid)、onExport()、onLayoutChange()、
//   onOpenPanel()（開呢個面板嗰陣，主程式要閂埋其他面板）
export function createLibraryPanel(callbacks) {
  const $ = (id) => document.getElementById(id);
  const els = {
    panel: $('libraryPanel'), sceneList: $('sceneList'),
    versionList: $('versionList'), trashSection: $('trashSection'),
    trashList: $('trashList'), currentName: $('libCurrentName'),
    versionLabelInput: $('versionLabelInput'),
  };

  let lastState = { entries: [], trashed: [], activeId: null, versions: [] };
  let renamingId = null; // 改名緊嗰條場景 id（面板本地狀態，refresh 就重置）

  // ISO 時間 → 「12-28 10:24」短格式；讀唔到就空字串，唔好出 Invalid Date
  function fmtTime(iso) {
    if (!iso) return '';
    const d = new Date(iso);
    if (Number.isNaN(d.getTime())) return '';
    const p = (n) => String(n).padStart(2, '0');
    return p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
  }

  function smallBtn(label, onClick) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'libSmallBtn';
    b.textContent = label;
    b.addEventListener('click', (e) => { e.stopPropagation(); onClick(); });
    return b;
  }

  function renderScenes() {
    els.sceneList.innerHTML = '';
    const { entries, activeId } = lastState;
    const active = entries.find((e) => e.id === activeId);
    els.currentName.textContent = active ? active.name : '（未有）';
    if (!entries.length) {
      const empty = document.createElement('div');
      empty.className = 'listEmpty';
      empty.textContent = '場景庫係空嘅。';
      els.sceneList.appendChild(empty);
      return;
    }
    entries.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'libRow' + (entry.id === activeId ? ' active' : '');
      row.dataset.sceneId = entry.id;
      if (renamingId === entry.id) {
        // 改名模式：成行變輸入框＋確定／取消，唔好用 prompt()（手機難用又易俾擋）
        const input = document.createElement('input');
        input.type = 'text';
        input.className = 'libRenameInput';
        input.value = entry.name;
        input.setAttribute('aria-label', '場景名');
        row.appendChild(input);
        row.appendChild(smallBtn('確定', () => {
          const name = input.value.trim();
          renamingId = null;
          if (name && name !== entry.name) callbacks.onRename(entry.id, name);
          else renderScenes();
        }));
        row.appendChild(smallBtn('取消', () => { renamingId = null; renderScenes(); }));
        els.sceneList.appendChild(row);
        input.focus();
        input.select();
        return;
      }
      const main = document.createElement('button');
      main.type = 'button';
      main.className = 'libRowMain';
      main.textContent = entry.name +
        (entry.id === activeId ? '（編輯中）' : '') +
        (entry.updatedAt ? '　改：' + fmtTime(entry.updatedAt) : '');
      // 撳行 = 開啟（目前嗰個撳嚟冇嘢發生，主程式嗰邊會就咁閂面板）
      main.addEventListener('click', () => callbacks.onOpen(entry.id));
      row.appendChild(main);
      row.appendChild(smallBtn('複製', () => callbacks.onDuplicate(entry.id)));
      row.appendChild(smallBtn('改名', () => { renamingId = entry.id; renderScenes(); }));
      row.appendChild(smallBtn('刪除', () => callbacks.onTrash(entry.id)));
      els.sceneList.appendChild(row);
    });
  }

  function renderVersions() {
    els.versionList.innerHTML = '';
    const { versions } = lastState;
    if (!versions.length) {
      const empty = document.createElement('div');
      empty.className = 'listEmpty';
      empty.textContent = '未有版本——擺好一個定案位，撳「存一個版本」記低佢，之後隨時回復返嚟。';
      els.versionList.appendChild(empty);
      return;
    }
    versions.forEach((v) => {
      const row = document.createElement('div');
      row.className = 'libRow';
      row.dataset.versionId = v.vid;
      const main = document.createElement('span');
      main.className = 'libRowLabel';
      main.textContent = (v.label || '（冇標籤）') + '　' + fmtTime(v.savedAt);
      row.appendChild(main);
      row.appendChild(smallBtn('回復', () => callbacks.onRestoreVersion(v.vid)));
      row.appendChild(smallBtn('刪除', () => callbacks.onDeleteVersion(v.vid)));
      els.versionList.appendChild(row);
    });
  }

  function renderTrashed() {
    const { trashed } = lastState;
    els.trashSection.style.display = trashed.length ? '' : 'none';
    els.trashList.innerHTML = '';
    trashed.forEach((entry) => {
      const row = document.createElement('div');
      row.className = 'libRow';
      row.dataset.sceneId = entry.id;
      const main = document.createElement('span');
      main.className = 'libRowLabel';
      main.textContent = entry.name + '　刪：' + fmtTime(entry.trashedAt);
      row.appendChild(main);
      row.appendChild(smallBtn('還原', () => callbacks.onRestoreTrashed(entry.id)));
      row.appendChild(smallBtn('徹底刪除', () => callbacks.onPurge(entry.id)));
      els.trashList.appendChild(row);
    });
  }

  function render() { renderScenes(); renderVersions(); renderTrashed(); }

  // ---------- 面板開關（跟 edit-panel 一 at a time 慣例） ----------
  function close() {
    if (els.panel.style.display !== 'none' && els.panel.style.display !== '') {
      els.panel.style.display = 'none';
      callbacks.onLayoutChange();
    }
  }
  function toggle() {
    const willOpen = els.panel.style.display !== 'flex';
    els.panel.style.display = willOpen ? 'flex' : 'none';
    if (willOpen) callbacks.onOpenPanel();
    callbacks.onLayoutChange();
  }
  $('libraryBtn').addEventListener('click', toggle);
  $('libraryCloseBtn').addEventListener('click', close);

  // ---------- 固定掣 ----------
  $('libExportBtn').addEventListener('click', () => callbacks.onExport());
  $('libNewSceneBtn').addEventListener('click', () => callbacks.onCreate());
  $('libSaveVersionBtn').addEventListener('click', () => {
    const label = els.versionLabelInput.value.trim();
    els.versionLabelInput.value = '';
    callbacks.onSaveVersion(label);
  });

  render(); // 起始空狀態，init 完 main 會 refresh 返真數據

  return {
    // 主程式每次場景庫狀態變（開機 init、切換、改名、存版本…）就嗌：
    // state = { entries, trashed, activeId, versions }
    refresh(state) {
      lastState = state;
      renamingId = null;
      render();
    },
    close,
  };
}
