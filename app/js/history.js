// 攝影棚編輯器 — 撤銷／重做記錄（history）
//
// 做法係「成份場景快照」：每次編輯落實之前，將改之前嗰份場景 JSON
// 深拷貝一份壓入 undo 棧；撤銷嗰陣將現況壓入 redo 棧、彈返上一份
// 出嚟套用。場景而家得幾 KB，快照平過逐個操作寫反向指令好多，而且
// 唔會漏（移／轉／刪／加／重置全部同一條路，唔使逐樣諗點逆轉）。
// 快照之間唔共用參照（structuredClone 深拷貝），改新嗰份唔會污染舊嗰份。
const HISTORY_LIMIT = 50; // 棧深上限：夠用有餘，又唔會食太多記憶體

export function createHistory(limit = HISTORY_LIMIT) {
  let undoStack = []; // 改之前嘅場景快照，最新喺尾
  let redoStack = []; // 撤銷之後可以重做嘅快照，最新喺尾

  const clone = (data) => structuredClone(data);

  return {
    // 一次編輯「落實之前」叫：記低改之前嗰份，同埋清走 redo
    // （行咗新一步，舊嘅重做路就唔再成立——編輯器通行規矩）。
    pushBefore(data) {
      if (!data) return;
      undoStack.push(clone(data));
      if (undoStack.length > limit) undoStack.shift();
      redoStack = [];
    },
    // 撤銷：入參係現況，回傳應該套用嘅上一份；冇得撤銷回傳 null。
    undo(currentData) {
      if (!undoStack.length) return null;
      redoStack.push(clone(currentData));
      return undoStack.pop();
    },
    // 重做：入參係現況，回傳應該套用嘅下一份；冇得重做回傳 null。
    redo(currentData) {
      if (!redoStack.length) return null;
      undoStack.push(clone(currentData));
      return redoStack.pop();
    },
    canUndo() { return undoStack.length > 0; },
    canRedo() { return redoStack.length > 0; },
    // 換咗成份場景（匯入檔案）嗰陣叫：舊場景嘅編輯記錄唔好帶去新場景。
    clear() { undoStack = []; redoStack = []; },
  };
}
