/* 換頁的接縫：上一頁最後那一格畫面先抄下來蓋著，底下拆舊的、搬新的、編材質都看不到；搬好了蓋的那張淡掉，鏡頭從上一頁停著的地方滑過去。
   以前這段是一片黑：上一頁一拆畫面就空了，新的還要編材質，只好先遮黑再亮起來，看的人像換了一個地方。
   不認得上一頁是什麼（等待的畫面有好幾種，還會再換）：只拿兩樣東西，一張圖、一個鏡頭 */

/* 抓位那個銅盤要的口多大（半徑，牌的寬）：盤子外緣 9.3 再讓一條縫。上一頁先把口打開的話要開一樣大，盤子才接得上。住這裡：這一支 node 測試載得動，不能碰 three */
export const MOUTH = 9.42;

/* 鏡頭換成「看著哪一點、多遠、多斜、偏左右多少、鏡頭多長」。直接把兩個位置連成直線的話，中途會斜著看出去，桌子在畫面裡先滑走再滑回來。
   看著哪一點＝視線上離桌心最近的那一點：平視的鏡頭（視線碰不到桌面）也算得出來 */
export function eye(p, q, fov){
  const [x, y, z, w] = q, dx = -2 * (x * z + w * y), dy = -2 * (y * z - w * x), dz = -(1 - 2 * (x * x + y * y)), d = Math.max(2, -(p[0] * dx + p[1] * dy + p[2] * dz));
  return {at:[p[0] + dx * d, p[1] + dy * d, p[2] + dz * d], d, el:Math.asin(Math.max(-1, Math.min(1, -dy))), az:Math.atan2(-dx, -dz), fov};
}
export function between(a, b, k){
  const m = (x, y) => x + (y - x) * k, t = Math.atan2(Math.sin(b.az - a.az), Math.cos(b.az - a.az));
  return {at:a.at.map((v, i) => m(v, b.at[i])), d:m(a.d, b.d), el:m(a.el, b.el), az:a.az + t * k, fov:m(a.fov, b.fov)};
}
/* 換回位置：鏡頭站在哪裡 */
export const stand = e => { const c = Math.cos(e.el); return [e.at[0] + Math.sin(e.az) * c * e.d, e.at[1] + Math.sin(e.el) * e.d, e.at[2] + Math.cos(e.az) * c * e.d]; };
/* 牌桌平常用多長的鏡頭（table.js 的 fit）。滑到一半鏡頭是別的長度，要知道該還成多少 */
export const lens = () => innerWidth / innerHeight < 1.02 ? 40 : 34;

const calm = () => matchMedia("(prefers-reduced-motion:reduce)").matches;
let pic = null, from = null, folk = [], who = null, open = false, held = false, late = 0, TB = null, bare = false;      /* bare＝沒有圖，蓋著的是大廳那塊石板灰 */
let thin = null, seen = -1e9;      /* thin＝正在淡掉的那張圖；seen＝上一次掀開是什麼時候（圖或石板灰） */
const LOOK = 400;                  /* 掀開之後這麼久才算看清楚了 */
const wipe = p => { if(!p) return; p.remove(); p.width = p.height = 0;      /* 手機的記憶體小，一整張畫面大的圖不等瀏覽器自己收 */ };
const read = cam => eye(cam.position.toArray(), cam.quaternion.toArray(), cam.fov);
/* 上一頁的鏡頭繞到桌子對面去了（換角色）：滑回來等於半圈，整間房間在眼前掃過去，誰坐哪裡也跟著轉暈。偏超過這麼多就不滑，直接淡過去。
   坐在自己位子上是零度、繞到對面是一百八十度，中途就按了的偏到七十度以內還照滑 */
const WIDE = 1.2, aside = cam => Math.abs(read(cam).az) > WIDE;

export const seam = {
  /* 蓋著，還沒有人接手 */ get on(){ return held; },
  /* 上一頁那張圖還看得到：蓋著，或正在淡。這一頁的人要等它整張不見了才准動：早一步，臉就是兩層。淡多久只有 lift 知道，別處不要自己算 */
  get up(){ return held || !!thin; },
  /* 還蓋著，或剛掀開：人還沒看清楚換到哪裡了，這時候按下去的是上一頁那顆鈕 */
  get blur(){ return held || hush.on || performance.now() - seen < LOOK; },
  /* 這個鏡頭偏得太開，接下來不會滑。上一頁拿來決定要不要費工夫把桌子收好、鏡頭走回來 */ aside,
  /* 上一頁自己加在桌子上面的字先淡掉（底下的畫面還是活的），不然字會比桌子早一步不見。old＝一直都在的那幾塊，不碰 */
  async fade(old){
    const L = [...document.body.children].filter(n => !old.has(n) && n.offsetWidth && n.tagName !== "DIALOG" && +getComputedStyle(n).opacity > .01 /* 自己先收掉的不用再等一次 */).map(n => n.animate({opacity:0}, {duration:130, easing:"ease-out", fill:"forwards"})); if(!L.length) return;
    await new Promise(r => setTimeout(r, 130)); setTimeout(() => L.forEach(a => a.cancel()), 60);      /* 拆不掉的（整頁共用的）還它原來的樣子 */
  },
  /* 蓋上。已經蓋著就沿用：從等待畫面一路蓋到抓位搬好，中間經過好幾支程式，誰先叫都一樣 */
  hold(tb, near){
    if(held) return true; TB = tb; const S = tb.debug().S; if(!S) return false;
    const p = tb.still(), far = aside(S.camera); wipe(pic); pic = p; from = far ? null : read(S.camera); folk = !far && who ? who() : []; open = !far && S.hole.visible && S.hole.gap > .99 && Math.abs(S.hole.scale.x - MOUTH) < .01; held = true; bare = false; document.body.classList.add("seamed"); clearTimeout(late); late = setTimeout(() => seam.land(), 7000);      /* 沒有人來接（伺服器一直沒有回）：不能一直給人看一張不會動的圖 */
    /* 圖只是蓋著好看的。抄不到（手機的記憶體不夠，要不到一張新的畫布）就換石板灰那塊蓋，換頁照走。以前抄不到就丟例外，按「開始」沒有反應，朋友開打了自己還停在房間 */
    if(!p){ slate(); return true; } p.className = "seam"; S.canvas.after(p);
    /* 底下編材質的那半秒到一秒，那張圖是死的：很慢很慢往桌心靠近，接下來鏡頭就是往那裡去。這一段由顯示卡自己放大，程式忙也不會停。接下來不是往前的（跳過、直接回到座位、淡過去）不要 */
    if(near && !far && !calm()) p.animate({transform:["none", "scale(1.045)"]}, {duration:1800, easing:"cubic-bezier(.45,0,.7,.7)", fill:"forwards"});
    /* 手機轉方向：那張圖的形狀不對了，底下又還沒擺好，換石板灰那塊蓋著。網址列收起來那種只差一點點的不算，圖自己裁一條邊（mahjong.css 的 .seam） */
    const shape = innerWidth / innerHeight, turn = () => { if(pic !== p) return removeEventListener("resize", turn); if(Math.abs(Math.log(innerWidth / innerHeight / shape)) < .2) return; removeEventListener("resize", turn); if(held){ slate(); pic = null; from = null; folk = []; /* 人和鏡頭的位置也是舊方向的 */ } wipe(p); }; addEventListener("resize", turn);
    return true;
  },
  /* 搬好了，淡掉 */
  lift(ms){
    if(!held) return; held = false; clearTimeout(late); document.body.classList.remove("seamed"); const p = pic; pic = null; seen = performance.now(); if(bare){ bare = false; hush.up(ms || 260); } if(!p) return;
    const a = p.animate({opacity:0}, {duration:ms || 260, easing:"cubic-bezier(.4,0,.6,1)", fill:"forwards"}); thin = p; a.onfinish = a.oncancel = () => { if(thin === p) thin = null; wipe(p); };
  },
  /* 上一頁的鏡頭停在哪。拿走就沒了：只滑一次 */
  take(){ const f = from; from = null; return calm() ? null : f; },
  /* 上一頁的鏡頭偏左右多少。底下的桌子自己轉了 a（直拿的抓位），起點連同看著的那一點繞著桌心跟著轉，兩邊的畫面才接得上 */
  get az(){ return from ? from.az : 0; },
  /* 上一頁坐著誰、什麼樣子（folk.js）。f 在抄圖的那一刻才問；這一頁的人自己擺成那樣再開始動，淡過去才不會疊成兩層。也是拿走就沒了 */
  people(f){ who = f; return () => { if(who === f) who = null; }; },
  meet(){ const l = folk; folk = []; return calm() ? [] : l; },
  /* 上一頁把桌子中間的口打開了才交過來（S.hole 開到 MOUTH 那麼大、口蓋全退）：銅盤直接從裡面升上來，不要關起來再開一次 */
  pit(){ const o = open; open = false; return o; },
  turn(a){ if(!from) return; const [x, y, z] = from.at, c = Math.cos(a), s = Math.sin(a); from.at = [x * c + z * s, y, z * c - x * s]; from.az += a; for(const f of folk) [f.x, f.z, f.yaw] = [f.x * c + f.z * s, f.z * c - f.x * s, f.yaw + a]; },
  /* 現在的鏡頭往起點拉回去一點：k＝0 還在起點、1 到了 */
  lead(cam, a, k){
    const e = between(a, eye(cam.position.toArray(), cam.quaternion.toArray(), lens()), k), p = stand(e); cam.position.set(...p); cam.lookAt(...e.at);
    if(cam.fov !== e.fov){ cam.fov = e.fov; cam.updateProjectionMatrix(); } cam.updateMatrixWorld();
  },
  /* 中間沒有演出，直接坐到牌桌前 */
  land(){ if(!held) return; const a = seam.take(); if(a) TB.arrive((cam, k) => seam.lead(cam, a, k)); seam.lift(300); },
  drop(){ clearTimeout(late); held = bare = false; from = null; folk = []; open = false; wipe(pic); pic = null; document.body.classList.remove("seamed"); }
};

/* 大廳那塊石板灰（index.html 的 #hush），蓋在最上面。剛打開網頁、從大廳走進來，桌子還在搬、材質還在編：底下那幾步（空桌、原本那一頁、等待的畫面）一步一步露出來就是一直跳，
   所以蓋到站好了才一次淡掉 */
const cover = () => document.getElementById("hush");
let fading = null;
/* 換頁換到一半，沒有圖可以蓋了：這一塊當場鋪滿（不淡進來，底下還沒擺好），掀開的時候一起收 */
const slate = () => { bare = true; hush.now(); };
export const hush = {
  get on(){ const e = cover(); return !!e && !e.hidden && !fading; },
  now(){ const e = cover(); if(!e || hush.on) return false; if(fading){ fading.onfinish = null; fading.cancel(); fading = null; } e.hidden = false; e.style.pointerEvents = ""; return true; },
  /* 鋪上來。字在它底下，所以看起來是大廳的字先收掉、底沒有動 */
  async down(){
    const e = cover(); if(!hush.now() || calm()) return;
    e.animate({opacity:[0, 1]}, {duration:140, easing:"ease-out"}); await new Promise(r => setTimeout(r, 150));
  },
  up(ms){
    const e = cover(); if(!e || e.hidden || fading) return; seen = performance.now(); if(!ms || calm()){ e.hidden = true; return; } e.style.pointerEvents = "none";
    const a = fading = e.animate({opacity:[1, 0]}, {duration:ms, easing:"cubic-bezier(.4,0,.6,1)", fill:"forwards"}); a.onfinish = () => { fading = null; e.hidden = true; a.cancel(); };
  }
};
