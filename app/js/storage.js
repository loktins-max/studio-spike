// 攝影棚編輯器 — 本地儲存（storage）
//
// 用 IndexedDB 存「目前編輯緊嗰份場景 JSON」，等用家閂 app 再開返
// 唔會唔見咗啲擺位（本地優先，唔靠伺服器——studio_app_build 規矩）。
// 只存一份（key 固定 'current'）：專案多份管理係之後嘅事，呢度唔好
// 偷步。所有函數都唔 throw：儲存失敗（私密模式、配額滿、瀏覽器唔俾）
// 一律回傳 false／null，由呼叫方出返「未能儲存」狀態俾用家睇，
// 唔好靜靜唔見咗嘢（mobile_app_ux 嘅儲存狀態規矩）。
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

export function createSceneStorage() {
  let dbPromise = null; // 開一次就 cache，唔好每次儲存都重開庫
  function db() {
    if (!dbPromise) {
      dbPromise = openDb().catch((e) => { dbPromise = null; throw e; });
    }
    return dbPromise;
  }

  return {
    // 存低一份場景 JSON。成功回傳 true，任何失敗回傳 false。
    // 注意：驗證喺呼叫方（main）做——存之前要過 schema 驗證先准存，
    // 呢層只負責落庫，唔好喺呢度扮驗證。
    async save(data) {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readwrite');
        await requestDone(tx.objectStore(STORE_NAME).put(data, CURRENT_KEY));
        return true;
      } catch {
        return false;
      }
    },
    // 攞返上次存低嗰份；冇存過／讀唔到一律回傳 null（呼叫方跌返示範場景）。
    async load() {
      try {
        const conn = await db();
        const tx = conn.transaction(STORE_NAME, 'readonly');
        const data = await requestDone(tx.objectStore(STORE_NAME).get(CURRENT_KEY));
        return data || null;
      } catch {
        return null;
      }
    },
  };
}
