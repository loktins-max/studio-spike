// 攝影棚編輯器 — 場景庫（scene-library）
//
// 職責：多個命名場景嘅收藏同每個場景嘅版本紀錄（Ryo 需求原話：
// 「記錄我哋做完嘅嘢，方便我哋隨時用返」）。全部存喺 IndexedDB，
// 經 storage 層嘅通用 KV 入口（getValue／putValue／removeValue）出入，
// 唔直接掂 IDB；同自動儲存嗰條 'current' 路徑分開，互不干擾。
//
// 資料擺法（同一個 store，key 前綴分開）：
//   'library-index-v1'        索引：{ activeId, entries: [...] }
//   'library-scene-<id>'      每個場景嘅已落實快照（場景 JSON 一份）
//   'library-versions-<id>'   每個場景嘅版本清單：[{ vid, label, savedAt, data }]
// 索引入面嘅 entry：{ id, name, createdAt, updatedAt, lastOpenedAt,
// trashedAt }——updatedAt 係內容最後修改時間（俾清單顯示），
// lastOpenedAt 係最近開啟時間（清單排序用），trashedAt 非 null 即係
// 喺「最近刪除」入面（軟刪除：資料仲喺度，撳還原即返嚟；徹底刪除
// 先至真刪——唔好一撳即冇，呢個係 UX 規矩）。
//
// 邊個係「目前場景」嘅已落實版本：目前場景嘅即時狀態喺自動儲存
// 嗰條 'current' 路徑＋記憶體入面；場景庫嗰份快照喺「落實」嗰刻
// （切換場景前、複製目前場景前）先更新——main.js 負責喺啱嘅時機
// 嗌 commitActive，呢層只按吩咐讀寫，唔自己猜幾時落實。
//
// 所有寫入都回傳 storage 嗰種結果格式（{ ok: true, ... } 或者
// { ok: false, errorName, errorMessage }）：IndexedDB 寫唔入嗰陣
// （Inori 事件嗰種環境），呼叫方要即刻知，唔好靜靜當存好咗。
const INDEX_KEY = 'library-index-v1';
const sceneKey = (id) => 'library-scene-' + id;
const versionsKey = (id) => 'library-versions-' + id;

let idCounter = 0;
// 場景庫 id：時間戳＋序號＋隨機尾，唔同場景／版本唔會撞；
// 呢個 id 係場景庫內部用，唔入場景 JSON（場景本身嘅 id 係另一回事）
function newLibraryId(prefix) {
  idCounter += 1;
  return prefix + '_' + Date.now().toString(36) + '_' + idCounter + '_' +
    Math.floor(Math.random() * 1e6).toString(36);
}
const nowIso = () => new Date().toISOString();

export function createSceneLibrary(storage) {
  let index = null; // 索引嘅記憶體副本；init 成功先有，之後每次改動即寫返落庫

  async function persistIndex() {
    return storage.putValue(INDEX_KEY, index);
  }

  function entryOf(id) {
    return index ? index.entries.find((e) => e.id === id) || null : null;
  }

  // 將一份場景資料正規化做新場景庫條目嘅快照：換新嘅場景 id（唔好
  // 兩份匯出檔撞同一 id）、名跟條目名、時間戳用而家。原份唔郁。
  function snapshotForNewEntry(name, data) {
    const snap = structuredClone(data);
    const ts = nowIso();
    snap.id = newLibraryId('scene');
    snap.name = name;
    snap.createdAt = ts;
    snap.updatedAt = ts;
    return snap;
  }

  return {
    // 開機初始化：讀索引；冇索引（第一次用場景庫）就用目前場景
    // 起第一條條目。fallbackData 係開機已經套用咗嗰份場景（自動
    // 儲存還原嗰份或者示範場景）。讀庫失敗回傳 { ok: false, ... }，
    // 呼叫方要降級（場景庫用唔到，但編輯同匯出 JSON 照行）。
    async init(fallbackData) {
      const read = await storage.getValue(INDEX_KEY);
      if (!read.ok) return read;
      if (read.value && Array.isArray(read.value.entries)) {
        index = read.value;
        return { ok: true, created: false };
      }
      const id = newLibraryId('lib');
      const ts = nowIso();
      index = {
        activeId: id,
        entries: [{
          id,
          name: (fallbackData && fallbackData.name) || '未命名場景',
          createdAt: ts, updatedAt: ts, lastOpenedAt: ts, trashedAt: null,
        }],
      };
      const putSnap = await storage.putValue(sceneKey(id), structuredClone(fallbackData));
      if (!putSnap.ok) { index = null; return putSnap; }
      const putIndex = await persistIndex();
      if (!putIndex.ok) { index = null; return putIndex; }
      return { ok: true, created: true };
    },

    isReady() { return !!index; },
    activeId() { return index ? index.activeId : null; },
    entry(id) { return entryOf(id); },
    // 清單：未刪除嘅，按最近開啟排先（最近用過嘅喺上面）
    entries() {
      if (!index) return [];
      return index.entries.filter((e) => !e.trashedAt)
        .slice().sort((a, b) => (b.lastOpenedAt || '').localeCompare(a.lastOpenedAt || ''));
    },
    trashedEntries() {
      if (!index) return [];
      return index.entries.filter((e) => e.trashedAt)
        .slice().sort((a, b) => (b.trashedAt || '').localeCompare(a.trashedAt || ''));
    },

    // 落實目前場景：將手頭最新資料寫入目前條目嘅快照，兼更新
    // 條目名（跟場景資料個名）同修改時間。切換場景之前必嗌。
    async commitActive(data) {
      const entry = entryOf(index.activeId);
      if (!entry) return { ok: false, errorName: 'Error', errorMessage: '場景庫未初始化' };
      const put = await storage.putValue(sceneKey(entry.id), structuredClone(data));
      if (!put.ok) return put;
      if (data && data.name) entry.name = data.name;
      entry.updatedAt = nowIso();
      entry.lastOpenedAt = entry.updatedAt;
      return persistIndex();
    },

    // 新增場景：data 係底稿（主程式俾示範場景），名由呢度起
    // （未命名場景 N，N 避開現有同名）。回傳新條目；唔自動開啟，
    // 開唔開由主程式決定（佢要先落實目前場景先切得過去）。
    async createScene(data) {
      const names = new Set(index.entries.map((e) => e.name));
      let n = index.entries.length + 1;
      let name = '未命名場景 ' + n;
      while (names.has(name)) { n += 1; name = '未命名場景 ' + n; }
      const id = newLibraryId('lib');
      const ts = nowIso();
      const snap = snapshotForNewEntry(name, data);
      const put = await storage.putValue(sceneKey(id), snap);
      if (!put.ok) return put;
      const entry = { id, name, createdAt: ts, updatedAt: ts, lastOpenedAt: ts, trashedAt: null };
      index.entries.push(entry);
      const saved = await persistIndex();
      if (!saved.ok) return saved;
      return { ok: true, entry, data: snap };
    },

    // 讀一個場景嘅已落實快照
    async readScene(id) {
      const read = await storage.getValue(sceneKey(id));
      if (!read.ok) return read;
      return { ok: true, data: read.value };
    },

    // 複製場景：快照照抄，名加「（複本）」，場景 id 換新。
    // 複製目前場景嗰陣，呼叫方要先 commitActive，呢度讀到嘅先係最新。
    async duplicateScene(id) {
      const src = entryOf(id);
      if (!src) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要複製嘅場景' };
      const read = await storage.getValue(sceneKey(id));
      if (!read.ok) return read;
      if (!read.value) return { ok: false, errorName: 'Error', errorMessage: '嗰個場景嘅資料讀唔到' };
      const newId = newLibraryId('lib');
      const ts = nowIso();
      const name = src.name + '（複本）';
      const snap = snapshotForNewEntry(name, read.value);
      const put = await storage.putValue(sceneKey(newId), snap);
      if (!put.ok) return put;
      const entry = { id: newId, name, createdAt: ts, updatedAt: ts, lastOpenedAt: ts, trashedAt: null };
      index.entries.push(entry);
      const saved = await persistIndex();
      if (!saved.ok) return saved;
      return { ok: true, entry, data: snap };
    },

    // 改名：條目名同快照入面嘅場景名一齊改（匯出檔個名先一致）。
    // 回傳改好嘅快照——如果改嘅係目前場景，主程式要將佢套用返
    // （畫面標題同手頭資料先跟住轉）。
    async renameScene(id, name) {
      const entry = entryOf(id);
      if (!entry) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要改名嘅場景' };
      const read = await storage.getValue(sceneKey(id));
      if (!read.ok) return read;
      let snap = read.value || null;
      if (snap) {
        snap = structuredClone(snap);
        snap.name = name;
        snap.updatedAt = nowIso();
        const put = await storage.putValue(sceneKey(id), snap);
        if (!put.ok) return put;
      }
      entry.name = name;
      const saved = await persistIndex();
      if (!saved.ok) return saved;
      return { ok: true, data: snap };
    },

    // 設目前場景（開啟一個場景嗰陣嗌）：記低邊個係目前＋最近開啟時間
    async setActive(id) {
      const entry = entryOf(id);
      if (!entry) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要開啟嘅場景' };
      index.activeId = id;
      entry.lastOpenedAt = nowIso();
      return persistIndex();
    },

    // 軟刪除：淨係喺條目度標記，資料同版本全部留返，還原即返嚟
    async trashScene(id) {
      const entry = entryOf(id);
      if (!entry) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要刪除嘅場景' };
      entry.trashedAt = nowIso();
      return persistIndex();
    },
    async restoreScene(id) {
      const entry = entryOf(id);
      if (!entry) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要還原嘅場景' };
      entry.trashedAt = null;
      return persistIndex();
    },
    // 徹底刪除：條目、快照、版本清單一齊刪——呢步冇得返轉頭，
    // 只會喺「最近刪除」入面俾用家再撳先行（兩段制，唔一撳即冇）
    async purgeScene(id) {
      const at = index.entries.findIndex((e) => e.id === id);
      if (at < 0) return { ok: false, errorName: 'Error', errorMessage: '搵唔到要徹底刪除嘅場景' };
      index.entries.splice(at, 1);
      if (index.activeId === id) index.activeId = null;
      const saved = await persistIndex();
      if (!saved.ok) return saved;
      // 刪資料嗰兩步都要查結果：舊版唔理回傳值，刪唔乾淨（孤兒
      // key 留低）都報成功——條目已經出咗索引，呢度失敗要老實
      // 出聲俾呼叫方出警告，唔好扮刪乾淨（查修輪二）
      const rmScene = await storage.removeValue(sceneKey(id));
      if (!rmScene.ok) return rmScene;
      const rmVersions = await storage.removeValue(versionsKey(id));
      if (!rmVersions.ok) return rmVersions;
      return { ok: true };
    },

    // ---------- 版本紀錄（每個場景一份清單） ----------
    async listVersions(sceneId) {
      const read = await storage.getValue(versionsKey(sceneId));
      if (!read.ok) return read;
      const versions = Array.isArray(read.value) ? read.value : [];
      // 新嘅排先；回傳唔好帶埋 data（清單顯示唔使，慳記憶體）
      return {
        ok: true,
        versions: versions.slice()
          .sort((a, b) => (b.savedAt || '').localeCompare(a.savedAt || ''))
          .map((v) => ({ vid: v.vid, label: v.label, savedAt: v.savedAt })),
      };
    },
    async addVersion(sceneId, label, data) {
      const read = await storage.getValue(versionsKey(sceneId));
      if (!read.ok) return read;
      const versions = Array.isArray(read.value) ? read.value : [];
      const version = {
        vid: newLibraryId('ver'),
        label: label || '',
        savedAt: nowIso(),
        data: structuredClone(data),
      };
      versions.push(version);
      const put = await storage.putValue(versionsKey(sceneId), versions);
      if (!put.ok) return put;
      return { ok: true, version: { vid: version.vid, label: version.label, savedAt: version.savedAt } };
    },
    async getVersion(sceneId, vid) {
      const read = await storage.getValue(versionsKey(sceneId));
      if (!read.ok) return read;
      const versions = Array.isArray(read.value) ? read.value : [];
      const version = versions.find((v) => v.vid === vid) || null;
      return { ok: true, version };
    },
    async removeVersion(sceneId, vid) {
      const read = await storage.getValue(versionsKey(sceneId));
      if (!read.ok) return read;
      const versions = (Array.isArray(read.value) ? read.value : [])
        .filter((v) => v.vid !== vid);
      return storage.putValue(versionsKey(sceneId), versions);
    },
  };
}
