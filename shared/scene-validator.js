// 攝影棚 — 場景 JSON 驗證器（spike 同編輯器 app 共用）
//
// 用途：任何場景 JSON 喺「套用」之前（匯入檔案、貼上 AI 回覆、開舊檔）
// 都要先過呢關，對照場景 schema（schema/scene-schema-v0.1.json）逐項檢查。
// 唔合格就成份擋住、出清楚嘅錯誤訊息，唔好套用半截場景——呢個係項目
// 定落嘅「驗證咗先套用」原則（階段 0 review should-fix #2）。
//
// 點解自己寫一個精簡版，唔用現成 JSON Schema 函式庫：
//   1) 項目冇 build step、唔靠 CDN，函式庫冇位擺（AJV 嗰類太大）；
//   2) schema v0.1 用到嘅關鍵字只係一個子集（見下面清單），細驗證器夠用；
//   3) 細就易審：邊啲規則有驗、邊啲冇驗，一眼睇晒，唔好扮全支援。
//
// 支援嘅關鍵字（schema v0.1 實際用到嘅）：
//   $ref（只限本檔內 #/$defs/... 參照）、type、properties、required、
//   additionalProperties（false／true／子 schema）、items（單一 schema）、
//   enum、const、pattern、minLength、minimum、maximum、
//   exclusiveMinimum、exclusiveMaximum（2020-12 數字寫法）
// 唔支援／當註解忽略：description、title、default、format、$schema、$id。
// （format 唔驗同 Python jsonschema 預設行為一致；default 只係註解，
// 驗證器唔會幫手填值——填預設值係套用嗰邊嘅事。）
//
// 用法：
//   const errors = validateScene(sceneData, schemaJson);
//   errors 係人類睇得明嘅錯誤字串陣列（帶路徑），空陣列 = 合格。

// 一次最多收幾多個錯誤：擋壞檔唔使列晒幾百行，收夠就停，
// 之後 formatValidationErrors 會註明「仲有 N 個」。
const MAX_ERRORS = 20;

// JSON 值類型 → 中文名（錯誤訊息用）
function typeNameOf(value) {
  if (value === null) return 'null';
  if (Array.isArray(value)) return '陣列';
  return { object: '物件', string: '字串', number: '數字', boolean: '布林值' }[typeof value] || typeof value;
}

// 路徑拼法：根係「場景」，之後 場景.objects[2].assetId 咁落去
function joinPath(base, key) {
  return base === '場景' ? '場景.' + key : base + '.' + key;
}

// 解析本檔內 $ref（例如 #/$defs/vec3）→ 對應嘅子 schema
function resolveRef(ref, rootSchema) {
  if (!ref.startsWith('#/')) return null;
  let node = rootSchema;
  for (const part of ref.slice(2).split('/')) {
    if (node == null || typeof node !== 'object') return null;
    node = node[part];
  }
  return node || null;
}

// 檢查單一值對單一（子）schema，錯誤 push 入 ctx.errors。
// path 係俾人睇嘅路徑；rootSchema 用嚟解 $ref。
function checkValue(value, schema, path, rootSchema, errors) {
  if (errors.length >= MAX_ERRORS || !schema || typeof schema !== 'object') return;

  // $ref：解開參照，再同層嘅其他關鍵字（v0.1 只有 description）唔影響驗證
  if (typeof schema.$ref === 'string') {
    const target = resolveRef(schema.$ref, rootSchema);
    if (!target) {
      errors.push(path + '：schema 參照解唔到（' + schema.$ref + '），呢份 schema 本身有問題');
      return;
    }
    checkValue(value, target, path, rootSchema, errors);
    return;
  }

  // ---- type ----
  if (schema.type) {
    const t = schema.type;
    const ok =
      t === 'object' ? (value !== null && typeof value === 'object' && !Array.isArray(value)) :
      t === 'array' ? Array.isArray(value) :
      t === 'string' ? typeof value === 'string' :
      t === 'number' ? (typeof value === 'number' && Number.isFinite(value)) :
      t === 'integer' ? Number.isInteger(value) :
      t === 'boolean' ? typeof value === 'boolean' :
      true;
    if (!ok) {
      const want = { object: '物件', array: '陣列', string: '字串', number: '數字', integer: '整數', boolean: '布林值' }[t] || t;
      errors.push(path + '：應該係' + want + '，而家係' + typeNameOf(value));
      return; // 類型都錯埋，唔好再往下驗，免得出一堆連帶假錯誤
    }
  }

  // ---- const / enum ----
  if ('const' in schema && value !== schema.const) {
    errors.push(path + '：應該係「' + schema.const + '」，而家係「' + value + '」');
  }
  if (Array.isArray(schema.enum) && !schema.enum.includes(value)) {
    // 合法值太多（例如 44 件素材）就唔好成串列晒，俾頭幾個＋總數
    const list = schema.enum.length > 8
      ? schema.enum.slice(0, 8).join('、') + '…（共 ' + schema.enum.length + ' 個合法值）'
      : schema.enum.join('、');
    errors.push(path + '：「' + value + '」唔喺允許清單入面（合法值：' + list + '）');
  }

  // ---- 字串 ----
  if (typeof value === 'string') {
    if (schema.minLength != null && value.length < schema.minLength) {
      errors.push(path + '：字串太短（最少 ' + schema.minLength + ' 個字）');
    }
    if (schema.pattern && !(new RegExp(schema.pattern)).test(value)) {
      errors.push(path + '：「' + value + '」唔合格式要求（' + schema.pattern + '）');
    }
  }

  // ---- 數字範圍 ----
  if (typeof value === 'number') {
    if (schema.minimum != null && value < schema.minimum) {
      errors.push(path + '：' + value + ' 細過下限 ' + schema.minimum);
    }
    if (schema.maximum != null && value > schema.maximum) {
      errors.push(path + '：' + value + ' 大過上限 ' + schema.maximum);
    }
    if (schema.exclusiveMinimum != null && value <= schema.exclusiveMinimum) {
      errors.push(path + '：' + value + ' 要大過 ' + schema.exclusiveMinimum + '（唔包邊界）');
    }
    if (schema.exclusiveMaximum != null && value >= schema.exclusiveMaximum) {
      errors.push(path + '：' + value + ' 要細過 ' + schema.exclusiveMaximum + '（唔包邊界）');
    }
  }

  // ---- 物件 ----
  if (value !== null && typeof value === 'object' && !Array.isArray(value)) {
    const props = schema.properties || {};
    if (Array.isArray(schema.required)) {
      for (const key of schema.required) {
        if (!(key in value)) errors.push(joinPath(path, key) + '：必填欄位，唔可以冇');
      }
    }
    for (const key of Object.keys(value)) {
      const childPath = joinPath(path, key);
      if (key in props) {
        checkValue(value[key], props[key], childPath, rootSchema, errors);
      } else if (schema.additionalProperties === false) {
        errors.push(childPath + '：schema 冇呢個欄位（封閉格式，多咗嘅欄位會俾擋）');
      } else if (schema.additionalProperties && typeof schema.additionalProperties === 'object') {
        checkValue(value[key], schema.additionalProperties, childPath, rootSchema, errors);
      }
      // additionalProperties 冇寫／true = 唔限制，唔驗
    }
  }

  // ---- 陣列 ----
  if (Array.isArray(value) && schema.items && typeof schema.items === 'object') {
    value.forEach((item, i) => checkValue(item, schema.items, path + '[' + i + ']', rootSchema, errors));
  }
}

// 對外主函數：驗成份場景，回傳錯誤字串陣列（空 = 合格）
export function validateScene(sceneData, schema) {
  const errors = [];
  checkValue(sceneData, schema, '場景', schema, errors);
  return errors;
}

// 將錯誤陣列砌成人睇嘅多行文字：頭 limit 個逐行列，餘下註明數量
export function formatValidationErrors(errors, limit = 6) {
  const shown = errors.slice(0, limit).map((e) => '・' + e);
  if (errors.length > limit) shown.push('・…仲有 ' + (errors.length - limit) + ' 個錯誤');
  return shown.join('\n');
}
