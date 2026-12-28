// 攝影棚編輯器 — 本地儲存（storage）
//
// 用 IndexedDB 存「目前編輯緊嗰份場景 JSON」，等用家閂 app 再開返
// 唔會唔見咗啲擺位（本地優先，唔靠伺服器——studio_app_build 規矩）。
// 只存一份（key 固定 'current'）：專案多份管理係之後嘅事，呢度唔好
// 偷步。所有函數都唔 throw：儲存失敗（私密模式、配額滿、瀏覽器唔俾）
// 由呼叫方出返「未能儲存」狀態俾用家睇，唔好靜靜唔見咗嘢
// （mobile_app_ux 嘅儲存狀態規矩）；同時要將真錯誤（DOMException
// 名＋訊息）原樣交返呼叫方記入診斷報告——Inori 事件（2026-12-28）
// 教訓：舊版 save() 吞晒錯誤淨回傳 false，報告得返 app 自己估嗰句
// 「可能儲存空間不足或者私密模式」，配額／封鎖／檔案系統問題完全
// 分唔開，隔空斷唔到症。
const DB_NAME = 'studio-app';
const DB_VERSION = 1;
const STORE_NAME = 'scenes';
const CURRENT_KEY = 'current';

function openDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      // 第一次開庫先建 store；之後升版要喺呢度寫遷移，唔好改舊路徑
      if (!req.result.objectStoreNames.contains(STORE_NAME)) {
        req.result.createObjectStore(STORE_NAME);
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// 將一個 IDB request 包成 Promise，失敗 reject 俾外層 catch
function requestDone(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// 等成個 transaction 真係完成先算數：request 成功唔等於寫入落實——
// transaction 之後 abort（配額喺 commit 嗰刻先爆、瀏覽器中途收庫）
// 會將已經「成功」咗嘅 request 一齊回滾。淨等 request 會出「已儲存」
// 假成功（重現測試 render-test-storage-bug 情景 3 證實）。
function transactionDone(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error || new Error('IndexedDB transaction 出錯'));
    tx.onabort = () => reject(tx.error ||
      new DOMException('IndexedDB transaction 被中止（寫入已回滾）', 'AbortError'));
  });
}

// 將任何例外轉成 { errorName, errorMessage }，俾呼叫方原樣記入
// 診斷報告（分得出 QuotaExceededError／SecurityError／UnknownError
// 先至隔空斷到症）
function describeError(e) {
  return {
    errorName: (e && e.name) || 'Error',
    errorMessage: (e && e.message) || String(e),
  };
}

export function createSceneStorage() {
  let dbPromise = null; // 開一次就 cache，唔好每次儲存都重開庫
  let lastError = null;  // 最近一次失敗嘅 { errorName, errorMessage }；成功即清
  function db() {
    if (!dbPromise) {
      dbPromise = openDb().catch((e) => { dbPromise = null; throw e; });
    }
    return dbPromise;
  }

  return {
    // 存低一份場景 JSON。回傳 { ok: true } 或者
    // { ok: false, errorName, errorMessage }——失敗要帶真錯誤返去，
    // 唔好喺呢層吞咗（見檔頭 Inori 事件註解）。
    // 注意：驗證喺呼叫方（main）做——存之前要過 schema 驗證先准存，
    // 呢層只負責落庫，唔好喺呢度扮驗證。
    async save(data) {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readwrite');
        const txDone = transactionDone(tx);
        txDone.catch(() => {}); // request 同 transaction 雙重 reject 嗰陣唔好漏出未處理拒絕
        await Promise.all([
          requestDone(tx.objectStore(STORE_NAME).put(data, CURRENT_KEY)),
          txDone, // 等埋 transaction 完成先算存好，防 abort 回滾假成功
        ]);
        lastError = null;
        return { ok: true };
      } catch (e) {
        lastError = describeError(e);
        return { ok: false, ...lastError };
      }
    },
    // 攞返上次存低嗰份；冇存過／讀唔到一律回傳 null（呼叫方跌返示範場景）。
    // 讀唔到嗰陣 lastError() 會留低真錯誤，呼叫方分得出「冇存過」
    // 同「讀失敗」——舊版兩者一樣靜靜返 null，開庫失敗冇人知。
    async load() {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readonly');
        const data = await requestDone(tx.objectStore(STORE_NAME).get(CURRENT_KEY));
        lastError = null;
        return data || null;
      } catch (e) {
        lastError = describeError(e);
        return null;
      }
    },
    // ---------- 通用 KV 入口（場景庫用，2026-12-28 階段 2 第二塊） ----------
    // 場景庫（scene-library）要喺同一個 store 入面存索引／各場景快照／
    // 版本紀錄，key 由嗰層定。呢三個函數係俾佢用嘅原語：回傳格式同
    // save() 一致（{ ok: true, value? } 或者 { ok: false, errorName,
    // errorMessage }），失敗帶真錯誤，唔好學舊版 load() 咁吞咗返 null
    // ——分唔清「冇呢條 key」同「讀唔到」嗰陣，上層冇得斷症。
    // save()/load() 係自動儲存專用路徑，唔經呢度、唔好改去行呢度
    // （自動儲存錯誤處理係另一條線啱啱修好，唔好撞車）。
    async getValue(key) {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readonly');
        const value = await requestDone(tx.objectStore(STORE_NAME).get(key));
        lastError = null;
        return { ok: true, value: value === undefined ? null : value };
      } catch (e) {
        lastError = describeError(e);
        return { ok: false, ...lastError };
      }
    },
    async putValue(key, value) {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readwrite');
        const txDone = transactionDone(tx);
        txDone.catch(() => {}); // 同 save() 一樣：防雙重 reject 漏出未處理拒絕
        await Promise.all([
          requestDone(tx.objectStore(STORE_NAME).put(value, key)),
          txDone, // 等埋 transaction 完成先算寫好，防 abort 回滾假成功
        ]);
        lastError = null;
        return { ok: true };
      } catch (e) {
        lastError = describeError(e);
        return { ok: false, ...lastError };
      }
    },
    async removeValue(key) {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readwrite');
        const txDone = transactionDone(tx);
        txDone.catch(() => {});
        await Promise.all([
          requestDone(tx.objectStore(STORE_NAME).delete(key)),
          txDone,
        ]);
        lastError = null;
        return { ok: true };
      } catch (e) {
        lastError = describeError(e);
        return { ok: false, ...lastError };
      }
    },
    // 最近一次儲存層失敗嘅真錯誤（冇失敗過／上次成功回傳 null）
    lastError() { return lastError; },
  };
}
