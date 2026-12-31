// 攝影棚編輯器 — 版本資料（成個 app 嘅唯一出處）
//
// 升版嗰陣只改呢一版：頁面角落嘅版本標記、診斷報告第一行都係讀呢度，
// 唔會出現「頁面寫一個版、報告寫另一個版」嘅混亂。階段 0 試過幾個
// 版本同時存在（檔案連結版／Space 版／Pages 版），報錯嗰陣分唔清
// 邊個打邊個——呢個中央常數就係防嗰樣嘢。
export const APP_NAME = '攝影棚編輯器';
export const APP_VERSION = 'v0.11.0-stage2';
export const APP_BUILD_DATE = '2026-12-31';

// 一行版版本字串：版本標記同報告共用，唔好各自砌
export const APP_VERSION_LINE = APP_NAME + ' ' + APP_VERSION + '（' + APP_BUILD_DATE + '）';
