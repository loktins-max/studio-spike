// 攝影棚編輯器 — 場景服務層
//
// 職責：場景 JSON 嘅「出入境」——載入（示範場景／匯入檔案）、驗證
// （schema v0.1，套用之前必過）、套用（砌圖、換入、舊場景 dispose）。
// 場景 JSON 係成個 app 嘅真源；呢層保證入到嚟嘅每一份都係驗證合格
// 嘅，套用係原子的：新場景砌好先換入，失敗就成份擋住、舊場景冇郁。
import { validateScene, formatValidationErrors } from '../../shared/scene-validator.js';
import { buildSceneGraph, disposeSceneGraph, applyEnvironment, preloadAssets } from './scene-builder.js';

// 路徑以本模組位置計（唔好用頁面相對路徑，搬頁面嗰陣唔會斷）
const SCHEMA_URL = new URL('../../schema/scene-schema-v0.2.json', import.meta.url);
const DEMO_SCENE_URL = new URL('../../schema/example-scene.json', import.meta.url);

// deps：threeScene（渲染層嘅場景本體）、onSceneChanged(data, camMarkers)
export function createSceneService({ threeScene, onSceneChanged }) {
  let sceneSchema = null;      // 已載入嘅 schema（抓一次就 cache）
  let schemaLoading = null;    // 進行中嘅 fetch，唔好重複抓
  let currentData = null;      // 目前場景 JSON（真源）
  let currentGroup = null;     // 目前場景砌出嚟嘅物件樹
  let camMarkers = [];         // 目前場景嘅攝影機標記
  // GPU 釋放累計計數：寫去 window 俾自動測試核實（同 spike 同一個名）
  const disposeStats = { calls: 0, geometries: 0, materials: 0, textures: 0 };
  window.__disposeStats = disposeStats;

  function ensureSchema() {
    if (sceneSchema) return Promise.resolve(sceneSchema);
    if (!schemaLoading) {
      schemaLoading = fetch(SCHEMA_URL)
        .then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.json(); })
        .then((s) => { sceneSchema = s; return s; })
        .catch((e) => { schemaLoading = null; throw e; }); // 失敗清返，下次可以再試
    }
    return schemaLoading;
  }

  // 驗證一份場景資料：合格回傳 []，唔合格回傳錯誤字串陣列
  async function validate(data) {
    return validateScene(data, await ensureSchema());
  }

  // 原子套用：新場景成組砌好，先至拆舊換新（舊嗰組 dispose 釋放 GPU 資源）
  function applyScene(data) {
    const built = buildSceneGraph(data);
    if (currentGroup) {
      threeScene.remove(currentGroup);
      disposeSceneGraph(currentGroup, disposeStats);
    }
    currentGroup = built.group;
    camMarkers = built.camMarkers;
    threeScene.add(currentGroup);
    applyEnvironment(threeScene, data.environment);
    currentData = data;
    onSceneChanged(data, camMarkers);
  }

  return {
    getData() { return currentData; },
    getCamMarkers() { return camMarkers; },
    // 目前場景砌出嚟嘅物件樹（編輯層 raycast 揀物件要用）；未載入回傳 null
    getGroup() { return currentGroup; },
    disposeStats() { return { ...disposeStats }; },

    // 公開驗證：俾編輯／自動儲存嗰邊喺「郁手之前」問一句呢份得唔得。
    // 回傳錯誤字串陣列（空 = 合格）；schema 本身載入失敗會 throw，
    // 由呼叫方決定點出聲（冇 schema 就唔准當合格）。
    validateData(data) { return validate(data); },

    // 套用一份現成資料（編輯落實、undo/redo、開機還原自動儲存都行呢條路）：
    // 先驗證，合格先原子套用；唔合格回傳 { ok: false, message }，
    // 目前場景完全冇郁。回傳格式同 importSceneFromText 一致。
    async applyData(data) {
      let errors;
      try {
        errors = await validate(data);
      } catch (err) {
        return { ok: false, message: '載入唔到場景 schema，冇辦法驗證，今次套用取消（' + err.message + '）。現有場景冇郁到。' };
      }
      if (errors.length) {
        return { ok: false, message: '場景 JSON 驗證唔合格，冇套用（現有場景冇郁到）：\n' + formatValidationErrors(errors) };
      }
      // 砌圖係同步嘅，真 GLB 要先預載入範本快取先砌得出真模型；
      // 載入失敗嗰幾件會自動跌返佔位（scene-builder 記低喺 assetLoadErrors）
      await preloadAssets(data);
      applyScene(data);
      return { ok: true, data };
    },

    // 用目前資料原地重砌一次畫面（編輯預覽郁過節點但落實失敗嗰陣，
    // 還原返去同資料一致嘅樣）。資料冇變，唔好當編輯、唔好入 undo。
    rebuild() { if (currentData) applyScene(currentData); },

    // 攞示範場景資料但唔套用（「回到示範場景」重置要用：經正常編輯
    // 通路落實，先至入到 undo 同自動儲存，唔好喺呢度偷步套用）。
    async fetchDemoData() {
      const res = await fetch(DEMO_SCENE_URL);
      if (!res.ok) throw new Error('載入示範場景失敗（HTTP ' + res.status + '）');
      const data = await res.json();
      const errors = await validate(data);
      if (errors.length) {
        throw new Error('示範場景驗證唔合格：\n' + formatValidationErrors(errors));
      }
      return data;
    },

    // 開 app 預設載入嘅示範場景（都行驗證——自己嘅檔都要過自己嘅關）
    async loadDemoScene() {
      const data = await this.fetchDemoData();
      await preloadAssets(data);
      applyScene(data);
      return data;
    },

    // 匯入：入參係檔案文字。回傳 { ok: true, data } 或者
    // { ok: false, message }（解析失敗／驗證唔合格／schema 載入失敗）。
    // 失敗嗰陣完全唔掂目前場景——套用與否由呢個回傳值一刀切。
    async importSceneFromText(text) {
      let data;
      try {
        data = JSON.parse(text);
      } catch (err) {
        return { ok: false, message: '場景 JSON 解析失敗：' + err.message + '（現有場景冇郁到）' };
      }
      const result = await this.applyData(data);
      if (!result.ok) {
        // applyData 嘅訊息講「今次套用取消」，匯入語境改返做匯入取消先啱
        return { ok: false, message: result.message.replace('今次套用取消', '今次匯入取消') };
      }
      return result;
    },
  };
}
