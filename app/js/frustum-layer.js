// 攝影棚編輯器 — 視錐層（frustum-layer）
//
// 職責：喺編輯場景（自由視角）入面畫出每部攝影機「照到邊」——
// 半透明視錐（錐體＋邊線），形狀跟返嗰部機嘅畫幅比例同焦距（視場角）
// 即時計出嚟。呢個係 Ryo 本人提出嘅需求（「個 cam 可唔可以顯示到
// 射出嘅範圍、照到嘅範圍？我哋個版本都有顯示到個射出角度」），
// Inori 補充細節：揀中高亮、焦距畫幅更新要跟、睇到咩入鏡／出框／
// 俾牆擋住；同一個 chunk 順手做埋俯視小地圖（2D canvas，唔開多個
// WebGL pass）。
//
// 設計決定（寫明，唔好當冇講）：
//   1. 視錐長度：去到嗰部機嘅對準目標距離 ×1.25（睇埋主體後面少少
//      背景覆蓋），夾喺 2–7 米之間（房間 6×6 米尺度，唔好射出界）。
//   2. 遮擋點處理（三重）：
//      a. 逐角截斷：視錐四隻角各射一條 raycast，第一件撞到嘅場景
//         物件（牆／傢俬／人物）就喺嗰度停（×0.98 唔好貼面）——
//         幾何本身唔會穿牆，唔同角可以停喺唔同深度（例如左角俾
//         牆擋、右角去到老遠），遠端面因此可以唔係平面，砌嗰陣
//         拆兩個三角形就得。
//      b. 畫面遮擋：填充同邊線材質都開 depthTest（唔寫 depth）——
//         畫面角度上，近處實物會遮住後面嘅視錐部分，唔會透出嚟。
//      c. 房界上限（2026-12-28 查修加，Inori 回報視錐射出房外）：
//         房殼得兩幅牆（後＋左，而且有限闊／高），開放嗰兩邊、牆
//         高以上、牆闊以外嘅射線冇嘢截，會一路去到全長（最勁
//         8.5 米），角點落喺房外幾米——3D 同小地圖都係咁「穿牆」。
//         所以每隻角再計多一樣：射線「離開房界」（範圍經輪五
//         改用房殼，見 (f)）嘅距離，角點唔准長過佢。呢個係顯示約定嚟：
//         間房就係個舞台，視錐係俾你睇房入面嘅覆蓋，唔係物理
//         光線模擬；房外鏡頭（街外望入）就停喺房界遠邊，唔會
//         截斷喺入房嗰面牆（入口段照出，係啱嘅）。
//      d. 角點夾入房界（2026-12-28 查修輪二加，Inori 再回報）：
//         (c) 嗰招有個窿——apex 喺房盒「外面」嗰陣（高度滑桿去到
//         3.0 米、高過盒頂 2.6；拖鏡頭範圍 ±5.5 米、遠出盒外），
//         唔穿過個盒嘅射線 rayBoxExit 回傳 null、完全冇上限，
//         14mm 廣角嗰陣房外機四隻角全部 miss 個盒，角點出界
//         最勁 7.7 米（實測 D/E/F 案）。所以最後一步：角點計完
//         距離之後逐軸夾返入房間盒——保證「遠端角點喺房界之內」
//         無條件成立，唔理部機企喺邊。代價老實講：miss 個盒嘅
//         射線，角點會俾人拉去最近嘅盒面，遠端面唔再嚴格垂直
//         於射線——呢個係顯示約定（睇房入面覆蓋）嘅取捨，唔係
//         物理模擬。口徑要講準：保證嘅係「角點唔出房界」；
//         房外鏡頭嘅錐身由房外嘅 apex 入房嗰段必然喺房外空間
//         （鏡頭喺街，錐要入房就必經條街），唔好講成「成個視
//         錐唔出房」。
//      e. 體積求交（2026-12-29 查修輪四加，Inori 第三輪回報）：
//         (d) 只夾到四隻角點本身——角同角之間嘅直線邊（包括
//         apex→角嘅四條腿）、側面填充、小地圖扇形足跡，喺兩隻
//         角夾去唔同盒面嗰陣會穿出盒外。實測（房外機位＋14mm
//         幾案）：角點出界 0.000，但腿邊最高 2.375 米、側面
//         1.500 米、小地圖扇形 2.250 米。所以砌幾何嗰陣改行
//         體積求交：視錐 6 個原始三角逐個用 Sutherland–Hodgman
//         對房盒 6 個平面裁剪（clipFrustumToRoom），填充、邊線、
//         小地圖足印全部用裁剪後嘅三角砌。保證升級做：「成個
//         畫出嚟嘅視錐形狀（填充＋邊線＋小地圖足印）都喺房界
//         之內」——(d) 嗰句「唔好講成成個視錐唔出房」由呢版起
//         唔再適用。代價老實講：房外機位嗰陣，視錐由房界表面
//         先開始畫（入房嗰截先有形狀），房外嗰段唔畫——呢個
//         先係「睇房入面覆蓋」顯示約定嘅一致畫法；鏡頭標記
//         本身仍然喺真位置（房外），唔受影響。
//      f. 房界改用房殼（2026-12-29 查修輪五，Inori 第四輪回報，
//         確實序列：揀 cam_1 → 面板 Z 輸入 5.5 → 焦距 14mm）：
//         (e) 嘅裁剪本身冇錯，但佢用嚟裁嗰個「房盒」唔等於畫面
//         入面間房——地板係 ±3，但後牆企喺 z=-2（闊 5 米、x 只
//         去到 ±2.5）、左牆企喺 x=-2.5（長 4 米、z 只去到 -2..2），
//         兩幅牆都係半透明。角點射線俾真牆截停，但視錐身體
//         （側面填充）只裁到盒界：橫截面闊過幅牆嗰陣，身體由
//         牆嘅兩端掃過去，填滿牆平面同盒面之間嗰層——實測
//         Inori 序列末態：填充穿後牆平面 1.000 米（去到 z=-3）、
//         穿左牆平面 0.500 米；35mm 嗰陣都已經穿左牆 0.500 米。
//         隔住半透明牆同牆端空位，睇落就係「視錐出咗後牆／
//         左牆／地板範圍」。舊量度口徑（對 ±3 盒抽樣）結構性
//         量唔到：幾何真係喺盒入面，錯嘅係個盒唔係間房。
//         修法：房界改用房殼——後／左以牆平面為界並延伸
//         （z ≥ -2、x ≥ -2.5），前／右先用地板邊（z ≤ 3、
//         x ≤ 3），頂牆高 2.6、底地板 0；rayBoxExit、角點夾、
//         體積裁剪、小地圖足印共用呢一界。保證口徑跟住改：
//         「成個畫出嚟嘅視錐形狀都喺房殼之內（後／左唔過牆
//         平面）」。代價老實講：牆平面延伸出去嗰啲角落（後牆
//         兩端以外、左牆前段以外嘅地板條）視錐唔再覆蓋到——
//         嗰啲位置喺牆線以外，本來就唔算房入面，顯示約定
//         一致。
//      老實講埋：畫面正中穿過幼身障礙物（角與角之間）嗰種情況，
//      逐角截斷截唔到，要靠 (b) 喺畫面度遮返——幾重加埋先夠。
//   3. 高亮邊部（2026-12-28 查修改）：優先序係「編輯層而家揀中
//      嗰部鏡頭」（撳標記／鏡頭面板揀嗰部——用家編緊邊部，邊部
//      就要高亮，呢個係 Inori 原始規格「揀中高亮」）→「最近入過
//      去睇嗰部」（視角掣撳過嗰部，鏡頭層有記低）→ 場景 JSON 嘅
//      activeCameraId → 第一部。舊版冇鏡頭揀選嗰陣用「最近睇過」
//      頂住，鏡頭編輯 UI 落地之後冇跟住改，揀咗另一部都唔高亮，
//      俾 Inori 捉到（「冇高亮」）。高亮用 accent 橙（vertex
//      colors，見決定 5），同攝影機標記同一隻色系。
//   4. 顯隱規則：視錐係編輯輔助，只喺自由視角出。鏡頭視角／出圖
//      擷取／全螢幕預覽嗰陣要隱藏——跟攝影機標記同一條路：鏡頭層
//      getRenderCamera() 每幀（同每次擷取）都會嗌 onViewApplied，
//      呢層嗰陣按目前視角同步 group.visible，唔靠人手記狀態。
//   5. 效能：全部視錐合併做 2 個 mesh（一個填充＋一組邊線，
//      高亮靠 vertex colors 分——橙 vs 藍，唔開多份材質），
//      唔理幾多部機都係 +2 draw calls（示範場景自由視角
//      20→22，喺 ≤25 預算入面；分開高亮／普通兩組材質要 +4，
//      會食埋多人物場景嘅預算頭寸，所以唔咁做）。輪七決定 7 嘅
//      房殼稜線框另加 +1（共用邊線材質），視錐全開嗰陣總共
//      +3（示範場景 20→23，仍喺 ≤25 綠線入面）。重砌只喺場景
//      套用／高亮轉換嗰陣行（唔係逐幀），raycast 每部機 4 條
//      射線，成本可忽略。俯視小地圖係 2D canvas 靜態重畫
//      （場景變先重畫），零 WebGL 開銷。
//   6. 總開關：控制列「視錐顯示」掣，預設開（呢個功能係俾排戲
//      睇覆蓋範圍用，開 app 就要用，唔好收埋）。
//   6b. 平面圖獨立開關（2026-12-31 查修輪九，阿大拍板「平面圖
//      都改收摺——預設唔顯示，要用先撳出嚟」）：查修輪八之前
//      平面圖跟視錐開關一齊出（開 app 就佔住右上角）；輪九起
//      拆開做獨立開關「平面圖」掣，預設關、唔跨場景保存（每次
//      開 app 都係關）。揀獨立而唔係「視錐開先有得開」嘅理由：
//      平面圖畫嘅係成間房嘅企位關係（房殼／物件／人物／鏡頭位
//      ＋視錐足跡），視錐 3D 形狀關咗都唔影響佢有用；足跡數據
//      喺 entries 入面計好晒，唔靠 3D 視錐 group 顯隱。顯隱
//      其餘條件同舊版一樣：自由視角＋有場景＋冇 sheet 面板
//      開住（讓位）先出。
//   7. 房殼稜線框（2026-12-30 查修輪七，阿大拍板）：殼界有三面
//      （前 z=3、右 x=3、頂 2.6）喺 3D 場景入面冇實物——得地板
//      同兩幅半透明牆。視錐裁剪後有成塊面貼住嗰啲隱形界，透視
//      投影之後出「地板＋實牆」輪廓最多約 370px，肉眼就係
//      「視錐伸出房外好遠」（阿瑤 v0.10.7 實測回報；幾何對房殼
//      量度出界 0.000 冇矛盾——出咗「畫出嚟嗰間房」，冇出殼）。
//      輪六嗰陣驚加框誤導＋食 draw call 而只喺小地圖畫殼矩形，
//      3D 嗰邊冇跟，結果測試者繼續當溢出。修法：3D 畫返房殼
//      12 條稜做一個 LineSegments（+1 draw call），用色跟小地圖
//      琥珀殼矩形同一視覺語言；3D 線用實線（LineDashedMaterial
//      要逐段預計距離，唔值嗰個複雜度）。跟視錐同一個 group、
//      同一組顯隱規則（視錐關／鏡頭視角／出圖擷取一齊收起）：
//      佢係視錐顯示嘅註腳，唔係場景傢俬，常駐會漏入乾淨圖同
//      預覽；出圖嗰邊再有像素核實做雙保險（測試套件）。
//   8. 開放殼面淡出（2026-12-31 查修輪八，阿大拍板）：稜線框
//      加咗之後，阿瑤同 Inori 仍然先後俾「貼開放殼面嗰啲視錐
//      面」絆住——前（z=3）／右（x=3）／頂（y=2.6）三幅殼面冇
//      實物，得框線，視錐成塊面貼住嗰陣投影出實房（地板＋兩幅
//      實牆）輪廓外，肉眼仍然似溢出（輪七量過最遠約 370px）。
//      幾何裁剪冇問題（出界 0.000），問題係顯示唔分「貼實面」
//      同「貼隱形面」。修法：裁剪後嘅三角按貼住邊幅面分兩組——
//      貼開放殼面（前／右／頂）嗰組淡出（vertex alpha 約實色組
//      1/3），貼實面（後牆／左牆／地板）同唔貼面嗰啲保持實色。
//      分組準則（寫明）：一個三角若有 ≥2 個頂點（多數）落喺
//      同一幅開放殼面嘅容差（1mm）之內，成個三角入淡出組；
//      邊線跟同一邏輯——一段邊兩個端點同貼一幅開放面先淡出，
//      跨組邊（例如實面同開放面交界嗰條殼稜）保持實色，唔好
//      令個界消失。實作唔開多份 mesh：填充同邊線各保持一個
//      mesh，靠 vertex color 嘅 alpha 通道（itemSize 4）逐角
//      寫透明度，draw call +0（決定 5 嘅合併原則不變）；稜線框
//      因為 color 屬性係 itemSize 3，改用自己一份線材質（材質
//      唔計 draw call）。小地圖足印唔跟淡出：嗰邊有琥珀虛線
//      殼矩形做界，足跡本身就係俾人睇覆蓋，淡咗反而難讀。
//   9. 高亮主次用 alpha 拉開（2026-12-31 查修輪九，Draya 回報
//      「揀中機位唔突出」）：查修輪八之前高亮同普通只差色相
//      （橙 vs 冷藍），兩邊 alpha 完全一樣，多機嗰陣邊部係
//      揀中嗰部唔夠一眼睇得出。修法：逐角 alpha 再乘一個主次
//      係數——高亮嗰部 ×1（全實），其餘填充 ×0.55、邊線 ×0.6
//      （DIM 係數，見下面常數）；同淡出分組（決定 8）相乘共存
//      （淡出×非高亮 = 最淡嗰角）。平面圖足跡同步拉開：高亮
//      填充不透明度 0.35→0.5。draw call +0（同一組 mesh／
//      同一份 vertex alpha 機制）。
//   10. 裁剪盒跟場景走（2027-01-01 v0.2 使能輪）：舊版 ROOM_BOX
//       係寫死常數；今輪改為 setScene 嗰陣按場景 bounds 定盒
//       （scene-bounds.js：冇 bounds = 預設房殼，數字同舊
//       ROOM_BOX 逐位一樣）。連帶跟住行嘅：rayBoxExit／角點
//       夾／體積求交平面組／開放面組／殼稜線框／小地圖窗口，
//       全部用同一盒——保證口徑跟住改做「成個畫出嚟嘅視錐
//       形狀都喺嗰個場景自己嘅 bounds 之內」，室內場景嗰句
//       保證同舊版逐位同義（盒 = 房殼）。視錐長度上限改跟
//       bounds 長邊縮放（frustumLengthMax，室內計返 7）。室外
//       場景嘅截斷主力係 raycast 撞真幾何（門面／車身），盒
//       只做最後上限——呢個口徑係評估文件第 2.3 節定落嘅，
//       唔好將室外盒講成「房殼延伸」。
//   11. 邊線淡出跟填充三角行（2027-01-01 查修輪十，阿瑤 v0.11.0
//       回報「填充淡咗但邊線仲伸出殼外好遠」）：決定 8 嗰陣邊線
//       用自己一套準則（兩端點同貼一幅開放面先淡）——但淡出三角
//       嘅斜邊（一端貼開放面、一端喺錐身）唔合嗰個準則，保持
//       全實：嗰啲邊由開放面拉返去 apex 方向，投影出實房輪廓
//       之外，肉眼就係一條條實線伸出殼外（填充明明已經淡咗）。
//       幾何本身冇出界（邊全部嚟自裁剪後三角），問題同決定 8
//       一樣係顯示分組唔一致。修法：邊線分組改跟填充——一段邊
//       只要係「任何一個淡出三角嘅邊」，就跟住淡出（同一個
//       FADE_ALPHA、再乘決定 9 嘅主次係數）。呢個準則包埋舊
//       準則（兩端點同貼開放面嗰段邊，佢所屬嘅三角必然有 ≥2
//       頂點貼嗰幅面＝淡出三角），唔會令之前淡開嗰啲變實；
//       殼界本身由稜線框（決定 7，實色琥珀）標示，唔靠視錐邊
//       線留界，淡晒貼面邊都唔會令間房冇咗界。小地圖足印照舊
//       唔跟淡出（決定 8）。
//   12. 平面圖開關跟用家設定行（2027-01-01 查修輪十，阿瑤問
//       「重設場景之後平面圖仲開住，係咪預期」——係，寫明）：
//       平面圖開關係「用家嘅顯示偏好」，唔係場景資料——場景
//       重設／切換場景／匯入都唔准食咗佢：開住就繼續開住，關
//       住就繼續關住（實作本身就係咁：minimapOn 係呢層自己嘅
//       狀態，setScene 唔掂佢；輪十加咗回歸斷言鎖住呢個行為）。
//       決定 6b 講嘅「唔跨場景保存」澄清返：意思係唔寫入儲存、
//       唔跨 app 重開（每次開 app 都係關，嗰句不變）；同一個
//       session 入面換場景就跟用家設定行，兩句唔矛盾。
//
// 呢層唔改場景資料、唔入 undo、唔觸發自動儲存——純顯示。
import * as THREE from '../vendor/three.module.js';
import { posOf, resolveTarget } from './scene-builder.js';
import { fovFromFocal, aspectOf } from './camera-layer.js';
import { ASSET_SIZE } from './asset-catalog.js';
import { DEFAULT_BOUNDS, boundsOf, hasCustomBounds, frustumLengthMax } from './scene-bounds.js';

const WORLD_UP = new THREE.Vector3(0, 1, 0);
const LENGTH_PAST_TARGET = 1.25; // 視錐去到目標距離嘅倍數
const LENGTH_MIN = 2;            // 最短（米）：近景機都睇到個範圍形狀
const HIT_PULLBACK = 0.98;       // 截斷位唔好貼正障礙物表面（留 2%）
const LENGTH_FLOOR = 0.15;       // 截斷下限：部機貼住障礙物嗰陣視錐唔好塌成一點
// 房界（見檔頭決定 2f）：唔係地板嘅 ±3 盒，係「房殼」——後牆
// 平面 z=-2、左牆平面 x=-2.5（scene-builder 砌嗰兩幅牆嘅位置，
// 牆平面延伸做界，唔理幅牆本身闊幾多）、開放嗰兩邊先用地板邊
// x/z +3、頂係牆高 2.6、底係地板 0。
// v0.2 使能輪（2027-01-01）起，個盒跟場景走：場景冇自帶
// bounds 就用 scene-bounds 嘅預設房殼（同上面嗰組數逐位一樣，
// 室內行為不變）；有 bounds（室外／大場景）就成盒用場景嗰個。
// 視錐長度上限同樣跟 bounds 縮放（frustumLengthMax：室內計返
// 舊常數 7，逐位不變）。開放殼面（決定 8）嘅定義跟住盒行：
// 前／右／頂（maxZ／maxX／maxY）三幅冇實物面——室外場景一樣
// 冇呢三幅面（得地板係實面，後／左靠真幾何 raycast 截斷），
// 所以同一套淡出邏輯照用，唔使分兩套。
function openPlanesOf(b) {
  return [
    { axis: 'z', value: b.maxZ }, // 前
    { axis: 'x', value: b.maxX }, // 右
    { axis: 'y', value: b.maxY }, // 頂
  ];
}
function roomPlanesOf(b) {
  return [
    { axis: 'x', value: b.minX, keepAbove: true },
    { axis: 'x', value: b.maxX, keepAbove: false },
    { axis: 'y', value: b.minY, keepAbove: true },
    { axis: 'y', value: b.maxY, keepAbove: false },
    { axis: 'z', value: b.minZ, keepAbove: true },
    { axis: 'z', value: b.maxZ, keepAbove: false },
  ];
}
function shellCornersOf(b) {
  return [
    [b.minX, b.minY, b.minZ], [b.maxX, b.minY, b.minZ],
    [b.maxX, b.minY, b.maxZ], [b.minX, b.minY, b.maxZ],
    [b.minX, b.maxY, b.minZ], [b.maxX, b.maxY, b.minZ],
    [b.maxX, b.maxY, b.maxZ], [b.minX, b.maxY, b.maxZ],
  ];
}
const PLANE_TOL = 1e-3;  // 「貼住幅面」嘅容差（米）：裁剪交點係插值計出嚟，留 1mm 鬆動
const FADE_ALPHA = 0.33; // 淡出組 vertex alpha（實色組 = 1）——約 1/3，形狀仲睇得見
// 高亮主次係數（決定 9）：非高亮視錐嘅逐角 alpha 乘呢個數，
// 等揀中嗰部一眼跳出嚟；填充壓多啲（0.55），邊線留多啲
// （0.6）——邊線係形狀輪廓，壓太盡成個覆蓋圖會散。
const DIM_FILL = 0.55;
const DIM_LINE = 0.6;

// 射線離開房間盒嘅距離（slab 法）：apex 喺盒入面就係出界位；喺盒
// 外面、射線穿過個盒就係遠邊出口位（街外望入嗰種，唔好截喺入口）；
// 成條射線唔經過個盒（喺盒外指向出面）就回傳 null，唔夾。
function rayBoxExit(origin, dir, box) {
  let tmin = -Infinity, tmax = Infinity;
  const axes = [
    [origin.x, dir.x, box.minX, box.maxX],
    [origin.y, dir.y, box.minY, box.maxY],
    [origin.z, dir.z, box.minZ, box.maxZ],
  ];
  for (const [o, d, lo, hi] of axes) {
    if (Math.abs(d) < 1e-9) {
      if (o < lo || o > hi) return null; // 同嗰軸平行又喺盒外，成條唔入盒
    } else {
      let t1 = (lo - o) / d, t2 = (hi - o) / d;
      if (t1 > t2) { const t = t1; t1 = t2; t2 = t; }
      tmin = Math.max(tmin, t1);
      tmax = Math.min(tmax, t2);
      if (tmin > tmax) return null;
    }
  }
  return tmax < 0 ? null : tmax; // 盒喺射線後面 = 冇經過
}

// 角嘅符號順序（右、上）：右上→右下→左下→左上（繞一圈，砌面用）
const CORNER_SIGNS = [[1, 1], [1, -1], [-1, -1], [-1, 1]];

// deps：threeScene（渲染層場景本體）、cameraLayer、getSceneGroup
// （攞目前場景物件樹嚟 raycast）、getCamMarkers（raycast 要避開
// 攝影機標記自己）、getSelectedCameraId（編輯層而家揀中邊部鏡頭，
// 高亮跟佢行；可選，冇就跳過嗰級）、onDirty、minimapEl（俯視
// 小地圖 canvas，可選）
export function createFrustumLayer({ threeScene, cameraLayer, getSceneGroup, getCamMarkers, getSelectedCameraId, onDirty, minimapEl }) {
  const group = new THREE.Group();
  group.name = 'frustumLayer';
  threeScene.add(group);

  // 共用材質（全層兩隻）：高亮／普通靠 vertex colors 分（見檔頭
  // 決定 5）——未高亮冷藍、高亮 accent 橙（同攝影機標記／揀選環
  // 同一色系）；主次除咗色相，仲靠逐角 alpha 拉開（決定 9：
  // 非高亮壓暗），材質自己嘅 opacity 係全體上限。
  const COLOR_NORMAL = [0.45, 0.65, 0.85];
  const COLOR_HI = [1.0, 0.58, 0.16];
  const fillMat = new THREE.MeshBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.16,
    depthWrite: false, side: THREE.FrontSide,
  });
  // 唔用 DoubleSide 嘅原因（實測，micro-test 對照）：Three r160 對
  // 「透明＋DoubleSide」會行兩遍（一遍背面、一遍正面，保透明排序），
  // 一個 fill mesh 即刻變 2 draw calls／雙倍三角形。視錐三角形嘅
  // 卷向本身一致向外（角序右上→右下→左下→左上繞視線方向），
  // FrontSide 一遍就畫得齊，慳返 1 call 俾多人物場景用。
  const lineMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false,
  });
  // 填充／邊線嘅幾何由輪八起用 itemSize 4 嘅 color 屬性（RGB＋
  // alpha，俾淡出分組用，見決定 8）——Three 見到 itemSize 4 會
  // 自動開 vertexAlphas，逐角 alpha × 材質 opacity 就係最終
  // 透明度。稜線框嘅 color 係 itemSize 3，同 itemSize 4 幾何
  // 唔可以共用同一份材質（shader 定義唔同），所以框用自己一份
  // 線材質（參數同 lineMat 一致）；材質唔計 draw call，唔影響
  // 決定 5 嘅合併成本。
  const frameMat = new THREE.LineBasicMaterial({
    vertexColors: true, transparent: true, opacity: 0.75, depthWrite: false,
  });

  let enabled = true;      // 總開關（預設開，理由見檔頭）
  let minimapOn = false;   // 平面圖獨立開關（預設關，理由見檔頭決定 6b；
                           // 唔跨場景／唔保存，每次開 app 都係關）
  let panelOpen = false;   // 有底部 sheet 面板開住（主程式 doLayout 通知）：
                           // 小地圖要讓位隱藏，唔好俾面板遮住（2026-12-28 查修）
  let sceneData = null;    // 目前場景 JSON
  // 目前場景嘅裁剪盒＋衍生平面組（setScene 嗰陣按場景 bounds
  // 更新；冇 bounds 嗰陣 = 預設房殼，全部計算同舊版逐位一致）
  let box = { ...DEFAULT_BOUNDS };
  let openPlanes = openPlanesOf(box);
  let roomPlanes = roomPlanesOf(box);
  function setBox(data) {
    box = boundsOf(data);
    openPlanes = openPlanesOf(box);
    roomPlanes = roomPlanesOf(box);
  }
  let builtHighlightId = null; // 而家砌緊嗰版嘅高亮係邊部（轉咗要重砌）
  let entries = new Map(); // camId → 計算結果（debug／小地圖共用）
  let lastFillPositions = []; // 最近一次砌出嘅填充頂點（debugInfo 用：
                              // 測試抽樣要量「真畫出嚟」嗰組幾何，唔好靠重算）
  let lastEdgePositions = []; // 同上，邊線段端點
  let lastFillAlphas = [];    // 填充逐角 alpha（同 lastFillPositions 逐角對位）：
                              // 淡出分組係真寫入去嗰組數，測試要攞得出嚟核實
  let lastEdgeAlphas = [];    // 同上，邊線逐端點 alpha
  const raycaster = new THREE.Raycaster();

  // ---------- 房殼稜線框（決定 7） ----------
  // 房殼 12 條稜嘅端點對（角位按目前場景嘅盒計，見 shellCornersOf）。
  const SHELL_EDGES = [[0, 1], [1, 2], [2, 3], [3, 0], [4, 5], [5, 6], [6, 7], [7, 4],
    [0, 4], [1, 5], [2, 6], [3, 7]];
  const SHELL_COLOR = [0.96, 0.77, 0.26]; // 琥珀 #f5c542，同小地圖殼矩形同一隻色
  function buildShellFrame() {
    const corners = shellCornersOf(box);
    const pos = [], colors = [];
    for (const [a, b] of SHELL_EDGES) {
      pos.push(...corners[a], ...corners[b]);
      colors.push(...SHELL_COLOR, ...SHELL_COLOR);
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    const frame = new THREE.LineSegments(geo, frameMat); // 自己一份材質（color itemSize 3，見上面註）
    frame.name = 'roomShellFrame';
    frame.renderOrder = 6;
    frame.frustumCulled = false;
    return frame;
  }

  // ---------- 幾何計算 ----------

  // 高亮係邊部：編輯層揀中嗰部 → 最近睇過嗰部 → 場景
  // activeCameraId → 第一部（優先序理由見檔頭決定 3）
  function highlightIdFor(data) {
    if (!data || !data.cameras.length) return null;
    const has = (id) => !!id && data.cameras.some((c) => c.id === id);
    const selected = getSelectedCameraId ? getSelectedCameraId() : null;
    if (has(selected)) return selected;
    const last = cameraLayer.getLastShotId();
    if (has(last)) return last;
    if (has(data.activeCameraId)) return data.activeCameraId;
    return data.cameras[0].id;
  }

  // raycast 目標清單：場景入面全部 mesh，但唔包攝影機標記自己
  // （部機企正喺標記入面，唔避開就會一射即中自己）。
  function collectOccluders() {
    const root = getSceneGroup();
    if (!root) return [];
    // 重要：raycast 靠各 mesh 嘅 matrixWorld，新場景啱啱砌好未渲染過
    // 嗰陣 matrixWorld 仲係 identity——唔先逼更新，射線會撞到未搬位
    // 嘅「原點版」牆同地板（實測頭兩隻角撞落 z=0 平面）。成棵樹
    // 逼更新一次，幾十個節點，成本可忽略。
    root.updateMatrixWorld(true);
    const markerSet = new Set(getCamMarkers() || []);
    const meshes = [];
    root.traverse((node) => {
      if (!node.isMesh) return;
      let n = node;
      while (n && n !== root) {
        if (markerSet.has(n)) return; // 喺標記入面，成件跳過
        n = n.parent;
      }
      meshes.push(node);
    });
    return meshes;
  }

  // 計一部機嘅視錐：回傳 { apex, corners[4], fullDistances[4],
  // hitDistances[4]（null=冇撞到）, boxDistances[4]（房界出口距離，
  // null=射線唔經過房間盒）, length, fovDeg }
  function computeFrustum(cam, data, occluders) {
    const apex = posOf(cam.position);
    const target = resolveTarget(data, cam);
    const fwd = target.clone().sub(apex);
    const distToTarget = fwd.length() || 1;
    fwd.normalize();
    const length = THREE.MathUtils.clamp(
      distToTarget * LENGTH_PAST_TARGET, LENGTH_MIN, frustumLengthMax(data));
    const fovDeg = fovFromFocal(cam.focalLengthMm || 35, cam.aspectRatio);
    const tanV = Math.tan(fovDeg * Math.PI / 360);
    const tanH = tanV * aspectOf(cam.aspectRatio);
    // 視錐基底：forward／right／trueUp（望正上／正落嗰陣 right 退化，
    // 用世界 X 軸做後備，唔好出 NaN）
    let right = new THREE.Vector3().crossVectors(fwd, WORLD_UP);
    if (right.lengthSq() < 1e-6) right = new THREE.Vector3(1, 0, 0);
    right.normalize();
    const trueUp = new THREE.Vector3().crossVectors(right, fwd);

    const corners = [];
    const fullDistances = [];
    const hitDistances = [];
    const boxDistances = [];
    const hitLabels = [];
    CORNER_SIGNS.forEach(([sr, su]) => {
      const full = apex.clone()
        .addScaledVector(fwd, length)
        .addScaledVector(right, sr * tanH * length)
        .addScaledVector(trueUp, su * tanV * length);
      const dir = full.clone().sub(apex);
      const fullDist = dir.length();
      dir.normalize();
      // 逐角截斷：第一件障礙物喺邊，隻角就停喺邊（見檔頭決定 2a）
      raycaster.set(apex, dir);
      raycaster.far = fullDist;
      const hits = raycaster.intersectObjects(occluders, false);
      const hit = hits.length ? hits[0].distance : null;
      let useDist = hit == null
        ? fullDist
        : Math.min(fullDist, Math.max(LENGTH_FLOOR, hit * HIT_PULLBACK));
      // 房界上限：射線經過房間盒嗰陣，唔准長過離開個盒嘅距離
      // （見檔頭決定 2c；同物件截斷取細嗰個，兩邊都唔穿）
      const boxExit = rayBoxExit(apex, dir, box);
      if (boxExit != null) useDist = Math.min(useDist, Math.max(LENGTH_FLOOR, boxExit));
      // 角點夾入房界（決定 2d）：apex 喺盒外、射線 miss 個盒嗰陣
      // 上面三重都截唔到，角點逐軸夾返入盒先至保證唔出界
      const cornerPoint = apex.clone().addScaledVector(dir, useDist);
      cornerPoint.x = THREE.MathUtils.clamp(cornerPoint.x, box.minX, box.maxX);
      cornerPoint.y = THREE.MathUtils.clamp(cornerPoint.y, box.minY, box.maxY);
      cornerPoint.z = THREE.MathUtils.clamp(cornerPoint.z, box.minZ, box.maxZ);
      corners.push(cornerPoint);
      fullDistances.push(fullDist);
      hitDistances.push(hit);
      boxDistances.push(boxExit);
      // 命中物體描述（診斷／測試用：撞到邊件嘢要查得返，唔好估）
      if (hits.length) {
        const obj = hits[0].object;
        const wp = new THREE.Vector3();
        obj.getWorldPosition(wp);
        hitLabels.push((obj.geometry ? obj.geometry.type : '?') + '@' +
          wp.x.toFixed(2) + ',' + wp.y.toFixed(2) + ',' + wp.z.toFixed(2));
      } else {
        hitLabels.push(null);
      }
    });
    const result = { apex, corners, fullDistances, hitDistances, boxDistances, hitLabels, length, fovDeg };
    // 體積求交（決定 2e）：填充／邊線／小地圖全部用呢組裁剪後三角
    result.clipped = clipFrustumToRoom(apex, corners);
    return result;
  }

  // ---------- 體積求交：視錐 ∩ 房間盒（決定 2e） ----------
  // 房盒 6 個平面喺 roomPlanes（按目前場景嘅盒計，見 setBox；
  // keepAbove=true 嗰面保留座標 ≥ 界值嗰邊）。
  // Sutherland–Hodgman：多邊形逐個平面裁剪。保留頂點次序（卷向
  // 唔變，填充材質 FrontSide 先至畫得啱）；交點用線性插值計。
  function clipPolygonToBox(poly) {
    let out = poly;
    for (const plane of roomPlanes) {
      if (!out.length) break;
      const dist = (p) => plane.keepAbove
        ? p[plane.axis] - plane.value
        : plane.value - p[plane.axis];
      const next = [];
      for (let i = 0; i < out.length; i++) {
        const cur = out[i];
        const prev = out[(i + out.length - 1) % out.length];
        const dCur = dist(cur), dPrev = dist(prev);
        if ((dCur >= 0) !== (dPrev >= 0)) {
          const t = dPrev / (dPrev - dCur);
          next.push(new THREE.Vector3().lerpVectors(prev, cur, t));
        }
        if (dCur >= 0) next.push(cur);
      }
      out = next;
    }
    return out;
  }
  // 視錐原始 6 個三角（側面 4 個：apex＋相鄰兩角；遠端 2 個：對角
  // 0-2，同舊 appendFill 嘅索引同一組）逐個裁剪，裁完嘅多邊形用
  // 扇形拆三角（[p0, pi, pi+1]，保卷向）。回傳三角陣列（每角三個
  // Vector3）。視錐完全唔掂個盒嗰陣回傳空陣列——嗰部機冇房內
  // 覆蓋，唔畫任何嘢（鏡頭標記唔受影響，唔喺呢層）。
  function clipFrustumToRoom(apex, corners) {
    const [c0, c1, c2, c3] = corners;
    const src = [];
    for (let i = 0; i < 4; i++) src.push([apex, corners[i], corners[(i + 1) % 4]]);
    src.push([c0, c2, c1], [c0, c3, c2]);
    const tris = [];
    for (const tri of src) {
      const poly = clipPolygonToBox(tri);
      for (let i = 1; i + 1 < poly.length; i++) tris.push([poly[0], poly[i], poly[i + 1]]);
    }
    return tris;
  }

  // ---------- 開放殼面淡出分組（決定 8） ----------
  // 點先算「貼住幅開放面」：嗰個座標同幅面嘅值差 ≤ PLANE_TOL。
  const onOpenPlane = (v, plane) => Math.abs(v[plane.axis] - plane.value) <= PLANE_TOL;
  // 三角分組（多數頂點準則）：同一幅開放面有 ≥2 個頂點貼住，
  // 成個三角入淡出組。點解用多數而唔係「有一個掂到就淡」：
  // 裁剪後貼面嗰塊蓋面三角，頂點必然全數或者多數喺幅面上面；
  // 得一個頂點掂到幅面嗰啲，多數係視錐自己嘅斜面啱啱掂到界
  // 角——嗰啲係實打實嘅錐身，淡咗會令成個錐身忽明忽暗。
  function triTouchesOpenPlane(tri) {
    for (const plane of openPlanes) {
      let n = 0;
      for (const v of tri) if (onOpenPlane(v, plane)) n++;
      if (n >= 2) return true;
    }
    return false;
  }
  // 邊分組（查修輪十改，決定 11）：一段邊只要係任何一個淡出
  // 三角嘅邊，就跟嗰個三角一齊淡出。舊準則（兩端點同貼一幅
  // 開放面先淡）分唔到淡出三角嘅斜邊——嗰啲邊一端貼開放面、
  // 一端喺錐身，保持全實嗰陣投影出實房輪廓外，睇落似線伸出
  // 殼外（阿瑤 v0.10.7／v0.11.0 兩次回報）。新準則包埋舊準則
  // （證明見決定 11），殼界由稜線框標示，唔靠視錐邊留界。
  function fadedEdgeKeys(e) {
    const keyOf = (v) => v.x.toFixed(4) + ',' + v.y.toFixed(4) + ',' + v.z.toFixed(4);
    const keys = new Set();
    e.clipped.forEach((tri, i) => {
      if (!e.clippedFade[i]) return;
      for (let k = 0; k < 3; k++) {
        const ka = keyOf(tri[k]), kb = keyOf(tri[(k + 1) % 3]);
        keys.add(ka < kb ? ka + '|' + kb : kb + '|' + ka);
      }
    });
    return keys;
  }

  // 填充：用裁剪後三角（決定 2e）逐角寫入（非索引三角形湯）。
  // 裁剪保卷向，FrontSide 材質照畫得啱。顏色 RGB 跟高亮分，
  // alpha = 淡出分組（決定 8）× 主次係數（決定 9）——colors
  // 逐角 4 個數（RGBA）。
  function appendClippedFill(positions, colors, e) {
    const rgb = e.highlighted ? COLOR_HI : COLOR_NORMAL;
    const dim = e.highlighted ? 1 : DIM_FILL;
    e.clipped.forEach((tri, i) => {
      const alpha = (e.clippedFade[i] ? FADE_ALPHA : 1) * dim;
      for (const v of tri) {
        positions.push(v.x, v.y, v.z);
        colors.push(...rgb, alpha);
      }
    });
  }
  // 邊線：裁剪後三角嘅邊（同一部機入面去重——相鄰三角共用邊唔好
  // 畫兩次，透明線疊色會深咗）。因為邊全部嚟自裁剪後幾何，每段
  // 線天然喺房界之內，唔再有 apex→角嗰種直穿出界嘅腿。alpha
  // 跟邊分組（決定 11，查修輪十）：係淡出三角嘅邊就跟住淡出；
  // 再乘主次係數（決定 9）。
  function appendClippedEdges(positions, colors, e) {
    const rgb = e.highlighted ? COLOR_HI : COLOR_NORMAL;
    const dim = e.highlighted ? 1 : DIM_LINE;
    const faded = fadedEdgeKeys(e);
    const keyOf = (v) => v.x.toFixed(4) + ',' + v.y.toFixed(4) + ',' + v.z.toFixed(4);
    const seen = new Set();
    for (const tri of e.clipped) {
      for (let i = 0; i < 3; i++) {
        const a = tri[i], b = tri[(i + 1) % 3];
        const ka = keyOf(a), kb = keyOf(b);
        const id = ka < kb ? ka + '|' + kb : kb + '|' + ka;
        if (seen.has(id)) continue;
        seen.add(id);
        const alpha = (faded.has(id) ? FADE_ALPHA : 1) * dim;
        positions.push(a.x, a.y, a.z, b.x, b.y, b.z);
        colors.push(...rgb, alpha, ...rgb, alpha);
      }
    }
  }

  function disposeChildren() {
    [...group.children].forEach((child) => {
      group.remove(child);
      if (child.geometry) child.geometry.dispose(); // 幾何係自己砌嘅，唔共用
    });
  }

  // 重砌全部視錐（場景套用／高亮轉換嗰陣行）
  function rebuild() {
    disposeChildren();
    entries = new Map();
    builtHighlightId = null;
    lastFillPositions = [];
    lastEdgePositions = [];
    lastFillAlphas = [];
    lastEdgeAlphas = [];
    if (!sceneData || !sceneData.cameras.length) { drawMinimap(); return; }
    const occluders = collectOccluders();
    const hiId = highlightIdFor(sceneData);
    builtHighlightId = hiId;
    const fillPos = [], fillColors = [], edgePos = [], edgeColors = [];
    sceneData.cameras.forEach((cam) => {
      const e = computeFrustum(cam, sceneData, occluders);
      e.highlighted = cam.id === hiId;
      // 淡出分組（決定 8）：逐個裁剪後三角定組，append 嗰陣跟住
      // 寫 alpha；兩組三角數留低俾 debugInfo／測試核實分組啱唔啱。
      e.clippedFade = e.clipped.map(triTouchesOpenPlane);
      e.fadeTriCount = e.clippedFade.filter(Boolean).length;
      e.solidTriCount = e.clipped.length - e.fadeTriCount;
      entries.set(cam.id, e);
      appendClippedFill(fillPos, fillColors, e);
      appendClippedEdges(edgePos, edgeColors, e);
    });
    lastFillPositions = fillPos;
    lastEdgePositions = edgePos;
    // alpha 就喺 RGBA color 陣列入面（逐角第 4 個數），抽返出嚟
    // 一維陣列俾 debugInfo 對位核實，唔好要測試自己拆 RGBA。
    lastFillAlphas = fillColors.filter((_, i) => i % 4 === 3);
    lastEdgeAlphas = edgeColors.filter((_, i) => i % 4 === 3);
    if (fillPos.length) {
      const fillGeo = new THREE.BufferGeometry();
      fillGeo.setAttribute('position', new THREE.Float32BufferAttribute(fillPos, 3));
      fillGeo.setAttribute('color', new THREE.Float32BufferAttribute(fillColors, 4));
      const fill = new THREE.Mesh(fillGeo, fillMat);
      fill.renderOrder = 5; // 喺實物之後畫，透明混合先啱次序
      fill.frustumCulled = false; // 合併幾何橫跨成個場景，唔好俾包圍球誤殺
      group.add(fill);
      const edgeGeo = new THREE.BufferGeometry();
      edgeGeo.setAttribute('position', new THREE.Float32BufferAttribute(edgePos, 3));
      edgeGeo.setAttribute('color', new THREE.Float32BufferAttribute(edgeColors, 4));
      const edges = new THREE.LineSegments(edgeGeo, lineMat);
      edges.renderOrder = 6;
      edges.frustumCulled = false;
      group.add(edges);
    }
    // 房殼稜線框（決定 7）：有鏡頭就畫，同視錐同 group、同顯隱；
    // 就算全部視錐都唔掂間房（fillPos 空），個框都要喺——佢標示
    // 嘅係間房本身嘅界，唔係邊部機嘅覆蓋。
    group.add(buildShellFrame());
    drawMinimap();
    onDirty();
  }

  // ---------- 俯視小地圖（2D canvas 靜態重畫） ----------
  // 平面圖：北（-Z，後牆嗰邊）向上；畫房間範圍、兩幅牆、物件平面
  // 佔位（跟旋轉嘅長方形）、人物圓點、每部機嘅視錐平面足跡
  // （裁剪後三角投影去 XZ——同 3D 幾何同一組數，唔出房界）。
  function drawMinimap() {
    if (!minimapEl) return;
    const ctx = minimapEl.getContext('2d');
    const W = minimapEl.width, H = minimapEl.height, PAD = 10;
    // 世界→畫布映射：冇自帶 bounds 嗰陣係舊版嗰套（窗口 −3..3、
    // 地面 6×6，逐位照舊）；有 bounds 就成個窗口 fit 落 bounds
    // 矩形（等比、置中），長街嗰種長條形都成條入到畫（評估
    // 第 2.3 節：小地圖要按 bounds 長闊比縮放）。
    const custom = hasCustomBounds(sceneData);
    let scale, px, py;
    if (!custom) {
      scale = (W - PAD * 2) / 6; // 地面 6×6 米
      px = (x) => PAD + (x + 3) * scale;
      py = (z) => PAD + (z + 3) * scale;
    } else {
      const bw = box.maxX - box.minX, bd = box.maxZ - box.minZ;
      scale = Math.min((W - PAD * 2) / bw, (H - PAD * 2) / bd);
      const ox = PAD + ((W - PAD * 2) - bw * scale) / 2;
      const oz = PAD + ((H - PAD * 2) - bd * scale) / 2;
      px = (x) => ox + (x - box.minX) * scale;
      py = (z) => oz + (z - box.minZ) * scale;
    }
    ctx.clearRect(0, 0, W, H);
    ctx.fillStyle = '#2b2f36';
    ctx.fillRect(0, 0, W, H);
    // 地面範圍（有 bounds 嗰陣 = bounds 矩形，同 scene-builder
    // 按 bounds 砌嗰塊地面一致）
    ctx.fillStyle = '#3d434c';
    if (!custom) ctx.fillRect(px(-3), py(-3), 6 * scale, 6 * scale);
    else ctx.fillRect(px(box.minX), py(box.minZ), (box.maxX - box.minX) * scale, (box.maxZ - box.minZ) * scale);
    if (!sceneData) return;
    if (!custom) {
      // 牆（跟 scene-builder 嗰兩幅：後牆 z=-2 闊 5、左牆 x=-2.5 長 4）
      ctx.strokeStyle = '#9aa1ab';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(px(-2.5), py(-2)); ctx.lineTo(px(2.5), py(-2));
      ctx.moveTo(px(-2.5), py(-2)); ctx.lineTo(px(-2.5), py(2));
      ctx.stroke();
    }
    // 房殼邊界矩形（視錐裁剪跟嘅有限邊界）：牆身本身得兩段
    // （後牆去到 x=2.5、左牆去到 z=2），殼界喺牆段以外係平面
    // 延伸——冇畫出嚟嗰陣，裁到界邊嘅視錐睇落似溢出牆外
    // （Draya v0.10.6 建議：畫返房殼邊界等用家知嗰度係延伸
    // 界）。琥珀虛線同灰色實牆分開，一眼分到邊段係真牆、邊
    // 段係裁剪界。有 bounds 嗰陣矩形 = bounds 本身（室外冇
    // 實牆，成個矩形都係界）。
    ctx.strokeStyle = 'rgba(245,197,66,0.75)';
    ctx.lineWidth = 1.5;
    ctx.setLineDash([4, 3]);
    ctx.strokeRect(px(box.minX), py(box.minZ), (box.maxX - box.minX) * scale, (box.maxZ - box.minZ) * scale);
    ctx.setLineDash([]);
    // 物件平面佔位
    (sceneData.objects || []).filter((o) => !o.hidden).forEach((o) => {
      const size = ASSET_SIZE[o.assetId];
      if (!size) return;
      ctx.save();
      ctx.translate(px(o.position.x), py(o.position.z));
      ctx.rotate((o.rotationY || 0) * Math.PI / 180);
      ctx.fillStyle = 'rgba(232,233,235,0.5)';
      const w = size.w * (o.scale || 1) * scale, d = size.d * (o.scale || 1) * scale;
      ctx.fillRect(-w / 2, -d / 2, w, d);
      ctx.restore();
    });
    // 人物：圓點＋面向短線（面向向量 (-sinθ, cosθ)，同 schema 規格）
    (sceneData.characters || []).filter((c) => !c.hidden).forEach((c) => {
      const cx = px(c.position.x), cy = py(c.position.z);
      const th = (c.rotationY || 0) * Math.PI / 180;
      ctx.strokeStyle = '#ffd23f';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(cx, cy);
      ctx.lineTo(cx - Math.sin(th) * 0.45 * scale, cy + Math.cos(th) * 0.45 * scale);
      ctx.stroke();
      ctx.fillStyle = '#ffd23f';
      ctx.beginPath();
      ctx.arc(cx, cy, 3.2, 0, Math.PI * 2);
      ctx.fill();
    });
    // 視錐足跡＋鏡頭位：足跡 = 裁剪後三角（決定 2e）投影去 XZ 逐個
    // 填（一個 Path2D 一次填晒，唔會疊色）——同 3D 嗰組幾何同一
    // 來源，足跡天然唔出房界。舊版用 apex＋四角極角排序砌扇形，
    // 房外 apex 嗰陣成個扇掃出房外（實測出界 2.25 米），已廢。
    sceneData.cameras.forEach((cam) => {
      const e = entries.get(cam.id);
      if (!e) return;
      const ax = px(e.apex.x), ay = py(e.apex.z);
      const path = new Path2D();
      for (const tri of e.clipped) {
        path.moveTo(px(tri[0].x), py(tri[0].z));
        path.lineTo(px(tri[1].x), py(tri[1].z));
        path.lineTo(px(tri[2].x), py(tri[2].z));
        path.closePath();
      }
      ctx.fillStyle = e.highlighted ? 'rgba(217,123,41,0.5)' : 'rgba(127,178,217,0.25)';
      ctx.fill(path);
      ctx.fillStyle = e.highlighted ? '#ffa04d' : '#7fb2d9';
      ctx.beginPath();
      ctx.arc(ax, ay, 3.5, 0, Math.PI * 2);
      ctx.fill();
    });
  }

  // ---------- 顯隱同步 ----------
  // 鏡頭層每次 getRenderCamera（主迴圈每一幀＋出圖擷取每一張）都嗌
  // 一次：視錐只喺「總開關開＋自由視角」嗰陣出——鏡頭視角、出圖、
  // 預覽（預覽行鏡頭視角）自動隱藏，唔使輸出層逐處記得收。
  // 順手檢查高亮有冇轉（用家睇完另一部機返嚟自由視角）：轉咗就重砌。
  function syncVisibility() {
    if (sceneData && builtHighlightId !== highlightIdFor(sceneData)) rebuild();
    const show = enabled && !!sceneData && cameraLayer.getActiveView() === 'free';
    if (group.visible !== show) { group.visible = show; onDirty(); }
    if (minimapEl) {
      // 平面圖顯隱（決定 6b）：自己開關開＋有場景＋自由視角＋
      // 冇 sheet 面板開住（讓位：窄畫面嗰陣面板同平面圖爭位，
      // 遮住咗等於冇咗個參考，Inori 回報）。唔跟視錐總開關——
      // 視錐關咗，平面圖（企位關係圖）照出。
      const want = minimapOn && !!sceneData && cameraLayer.getActiveView() === 'free' && !panelOpen ? 'block' : 'none';
      if (minimapEl.style.display !== want) minimapEl.style.display = want;
    }
  }

  // ---------- 總開關掣（跟輸出層嗰套：邊個層嘅掣由邊個層自己接） ----------
  const btn = document.getElementById('frustumBtn');
  function syncBtn() { if (btn) btn.classList.toggle('active', enabled); }
  if (btn) {
    btn.addEventListener('click', () => {
      enabled = !enabled;
      syncBtn();
      syncVisibility();
      onDirty();
    });
  }
  syncBtn();

  // 平面圖開關掣（決定 6b）：同視錐掣同一套接法，狀態唔保存
  const minimapBtn = document.getElementById('minimapBtn');
  function syncMinimapBtn() { if (minimapBtn) minimapBtn.classList.toggle('active', minimapOn); }
  if (minimapBtn) {
    minimapBtn.addEventListener('click', () => {
      minimapOn = !minimapOn;
      syncMinimapBtn();
      syncVisibility();
      onDirty();
    });
  }
  syncMinimapBtn();

  return {
    // 換場景／編輯落實嗰陣叫（main 嘅 onSceneChanged）：成批重砌
    setScene(data) {
      sceneData = data;
      setBox(data); // 裁剪盒跟場景 bounds 走（冇就預設房殼）
      rebuild();
      syncVisibility();
    },
    syncVisibility,
    setEnabled(v) { enabled = !!v; syncBtn(); syncVisibility(); onDirty(); },
    // 主程式版面通知：有冇底部 sheet 面板開住（小地圖讓位用）
    setPanelOpen(v) {
      const next = !!v;
      if (next === panelOpen) return;
      panelOpen = next;
      syncVisibility();
    },
    isEnabled() { return enabled; },
    isVisible() { return group.visible; },
    // 平面圖開關（決定 6b）：俾主程式／測試用嘅編程開關，
    // 跟撳掣同一條路（狀態＋掣面＋顯隱一齊同步）
    setMinimapOn(v) {
      minimapOn = !!v;
      syncMinimapBtn();
      syncVisibility();
      onDirty();
    },
    isMinimapOn() { return minimapOn; },
    isMinimapVisible() { return !!minimapEl && minimapEl.style.display === 'block'; },
    // 自動測試／除錯用：每部機嘅視錐計算結果（角係截斷後嘅真座標），
    // 外加最近一次真砌出嚟嘅幾何頂點（fillPositions／linePositions）
    // ——查修輪四起，界限測試要抽樣「實際畫出嚟」嗰組頂點／邊／面，
    // 唔准淨用角點或者自己重算一個理想視錐嚟量（嗰種量法放過咗
    // 邊／面穿界三輪）。
    debugInfo() {
      const out = {
        enabled, visible: group.visible, highlightId: builtHighlightId,
        minimapOn, minimapVisible: !!minimapEl && minimapEl.style.display === 'block',
        meshCount: group.children.length, frustums: [],
        // 房殼稜線框（決定 7）：測試要核實佢真係喺 group 入面（唔好
        // 淨係影相睇——同視錐幾何嗰套一樣，要有數攞得出嚟對）
        shellFrame: {
          present: group.children.some((c) => c.name === 'roomShellFrame'),
          segments: SHELL_EDGES.length,
          box: { ...box },
        },
        fillPositions: [...lastFillPositions],
        linePositions: [...lastEdgePositions],
        // 淡出分組（決定 8）：逐角／逐端點 alpha，同 positions
        // 逐個對位——測試要核實「邊啲三角真係淡咗」嗰陣攞呢組
        // 對返 fillPositions 自己分類，唔好淨睇截圖估。
        fillAlphas: [...lastFillAlphas],
        lineAlphas: [...lastEdgeAlphas],
      };
      entries.forEach((e, id) => {
        out.frustums.push({
          id,
          highlighted: e.highlighted,
          length: e.length,
          fovDeg: e.fovDeg,
          apex: { x: e.apex.x, y: e.apex.y, z: e.apex.z },
          corners: e.corners.map((p) => ({ x: p.x, y: p.y, z: p.z })),
          clipped: e.clipped.map((tri) => tri.map((v) => ({ x: v.x, y: v.y, z: v.z }))),
          // 淡出分組數（決定 8）：solidTris＋fadeTris = clipped 總數
          solidTris: e.solidTriCount || 0,
          fadeTris: e.fadeTriCount || 0,
          fullDistances: [...e.fullDistances],
          hitDistances: [...e.hitDistances],
          boxDistances: [...e.boxDistances],
          hitLabels: [...e.hitLabels],
        });
      });
      return out;
    },
  };
}
