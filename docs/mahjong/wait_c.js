/* ============================================================
   等待畫面丙案：坐下來等（?wait=c）
   ------------------------------------------------------------
   鏡頭就是我坐在椅子上的眼睛，朋友坐下來是跟我面對面。面前那條牌尺就是等一下打牌的那一條：
   房號是尺上的四張牌，「開始」是右邊隔一點的兩張（剛摸進來的），最左邊那張是我自己。人到齊了房號往前倒、往兩邊讓開，「開始」站到中間、變大。
   還沒有人坐的那一邊牌散在桌上，誰坐下來，他那一面牆就疊起來；四面都疊好就是人到齊。
   按「開始」：牌倒下、四面牆沉回桌子裡，中間的口打開，鏡頭繞著桌子站起來，停在抓位第一眼看桌子的地方。

   這支只管長怎樣、按了叫誰，問的都是 A（一條一條寫在 room_scene.js 檔頭），網頁的骨架和 class 也照那一份，兩邊的測試是同一支。
   桌上的東西在 wait_c_set.js，人怎麼走進來在 wait_c_people.js。
   ============================================================ */
import { THREE, PPL, U, reduced } from "./show_kit.js";
import { CAST } from "./cast.js";
import { headOf, tex } from "./room_board.js";
import { real, fonts, follow, carve, V, Q, SERIF, io, out3 } from "./room_set.js";
import { hud, pad } from "./room_hud.js";
import { START, DRY as RAW } from "./room_glyph.js";
import { fitter, from, GAP, LEAST } from "./wait_fit.js";
import { folk, ROW } from "./wait_c_people.js";
import { desk, arc } from "./room_desk.js";
import { overdue } from "./room_late.js";
import { rack, tiles, sheet, tea, chips, word, over, push, pushed, fall, FALL, LIP, GONE } from "./wait_c_set.js";
import { lens } from "./seam.js";

const CREAM = "#efe8d2", GOLD = "#f2cf86", INK = "#1d1a17", RED = "#a3231f", DIM = "#aaa392", SOFT = "#d3c8ab", N = CAST.length;
const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x)), mod = (a, n) => ((a % n) + n) % n, soft = k => k * k * (3 - 2 * k);

export function scene(K, A){
  const R = real(K), {S} = R, snd = (n, o) => { const f = K.SND.sfx[n]; if(f) f(o || {}); }, img = [], SIDE = ["", "右手邊", "對面", "左手邊"];
  K.cls("r2on"); K.css(CSS);
  const seated = [{}, {}, {}, {}], got = {0:Math.max(0, CAST.indexOf(A.seats()[0].ch)), 1:-1, 2:-1, 3:-1}, nameOf = i => PPL.nameOf(CAST[i]), owner = i => [1, 2, 3].find(r => got[r] === i && seated[r].kind === "human");
  const page = document.createElement("template"); page.innerHTML = `<section class="r2 r2c" tabindex="-1" aria-label="${A.code() ? "房間" : "開場"}"><header class="r2-top"><b>台灣麻將</b><span>${A.records ? '<button class="r2-t" data-t="records">戰績</button>' : ""}<button class="r2-t" data-t="leave">${A.code() ? "離開房間" : "回大廳"}</button></span></header>
<p class="r2-msg" role="alert" hidden></p>
<button class="hit" data-k="code"></button><button class="hit" data-k="share" aria-label="分享連結"></button>
${[1, 3, 2].map(r => `<button class="hit" data-k="ai${r}" hidden></button><div class="r2-who" data-r="${r}" hidden><button class="r2-kick"></button></div>`).join("")}
<button class="hit" data-k="go"></button><button class="hit" data-k="rule"></button><button class="hit" data-k="me" tabindex="-1" aria-hidden="true"></button><button class="hit" data-k="sw" aria-label="換角色"></button><div class="sr" aria-live="polite"></div>
<div class="r2-pk" hidden><div class="r2-ln"></div><div class="r2-nm sr"><b></b></div><div role="radiogroup" aria-label="角色">${CAST.map((c, i) => `<button class="hit tl" role="radio" data-i="${i}"></button>`).join("")}</div><button class="hit" data-k="ok" aria-label="好了"></button></div>
<section class="r2-ch" aria-label="聊天"></section>
<div class="r2-veil" hidden></div><section class="r2-rule" role="dialog" aria-modal="true" aria-labelledby="r2RuleT" tabindex="-1" hidden></section></section>`; const D = page.content.firstElementChild; document.body.append(D); if(!document.querySelector("dialog[open]")) D.focus({preventScroll:true});
  /* 晚一步才拆：聊天的節點要先還回去，不然跟著這一頁不見 */
  K.on(() => queueMicrotask(() => { if(A.bye) A.bye(); D.remove(); })); K.on(() => PPL.keepOnly("room", null));
  const $ = q => D.querySelector(q), hit = {}; for(const b of D.querySelectorAll("[data-k]")) hit[b.dataset.k] = b;
  const who = {}; for(const e of D.querySelectorAll(".r2-who")) who[e.dataset.r] = e;
  const pk = $(".r2-pk"), ln = $(".r2-ln"), nmB = $(".r2-nm b"), tl = [...D.querySelectorAll(".tl")], ch = $(".r2-ch"), tell = t => { $(".sr[aria-live]").textContent = t; }, pending = overdue(K, A, D);
  if(A.host) for(const n of A.host) ch.append(n);

  /* ---- 桌上 ---- */
  let o = null, boss = A.boss(), grow = 0, full = A.ready ? 1 : 0, rise = 0, come = reduced ? 0 : 1, talk = A.talk(), starting = false, tidied = null, freed = null, no = 0, undoing = false /* 沒開成，桌子正倒著放回來：放好才能再收一次，牌還沉在半路的時候算不出要怎麼收 */, undone = null, stay = false /* 接回打到一半的那一桌：桌上的牌不收 */, chat = 0, gone = 0, mute = 0;      /* grow 0 坐著 → 1 換角色；full 0 等人 → 1 到齊；rise 1＝站起來到打牌的高度；come 1＝還站著，正要坐下 */
  const bar = rack(R), deck = tiles(K, R), H = hud(R), pads = pad(R, H), note = sheet(R, 1.34, .92), cup = tea(K, R, .37), chip = chips(R, .27, ["#7d1f1a", "#7d1f1a", "#20304f", "#7d1f1a", "#20304f"]); R.add(note);
  /* 疊牌的聲音：好幾張同時到的只響一下，隔著桌子，很小聲 */
  let tapped = 0; deck.tap = r => { const t = performance.now(); if(t - tapped < 55) return; tapped = t; snd("grab", {gain:.34, far:.45, pan:[0, .4, 0, -.4][r]}); };
  const say = {1:word(R), 2:word(R), 3:word(R)}, wait = word(R, {over:true});
  const code = [...A.code()].map(c => { const t = R.tile(1, g => carve(g, c, 150, 212, 262, INK, {squeeze:236})); R.add(t); t.c = c; return t; });
  const DRY = new THREE.Color(RAW), WET = new THREE.Color(RED), ink = (g, c, k) => { const p = new Path2D(START[c]), f = (x, y, col) => { g.save(); g.translate(150 + x, 200 + y); g.scale(.285, .285); g.fillStyle = col; g.fill(p); g.restore(); }; f(4, 5, "rgba(255,255,255,.85)"); f(-2, -3.4, "rgba(40,10,6,.5)"); f(0, 0, "#" + DRY.clone().lerp(WET, k).getHexString()); };
  const go = [0, 1].map(i => { const t = R.tile(1); R.add(t); t.ink = k => { const c = A.word[i]; if(t.k !== c + k){ t.k = c + k; t.face(g => ink(g, c, k)); } }; return t; });

  /* ---- 桌沿木頭上的金字 ---- 平平地嵌在我面前那條桌沿上。照那個位置真正的壓縮量補高，坐著看剛好是正的 */
  const F = 96, inlay = () => { const m = R.print(5.4, .72, 200, null, {glow:.5}); m.matrixAutoUpdate = false; R.add(m); m.w = .1;
    m.say = l => { const key = JSON.stringify(l); if(m.key === key) return false; m.key = key; m.l = l; m.redraw((g, w, h) => { g.textAlign = "left"; g.textBaseline = "middle"; g.font = `700 ${F}px ${SERIF}`; const gap = F * .55, wid = l.map(x => g.measureText(x[0]).width), all = wid.reduce((a, b) => a + b, 0) + gap * (l.length - 1); m.w = all / 200; m.parts = []; let x = w / 2 - all / 2; l.forEach(([t, c], i) => { g.fillStyle = "rgba(20,8,2,.75)"; g.fillText(t, x + 2, h / 2 + 3); g.fillStyle = c; g.fillText(t, x, h / 2); m.parts.push([(x - w / 2) / 200, (x - w / 2 + wid[i]) / 200]); x += wid[i] + gap; }); }); return true; };
    /* x＝對齊哪裡（side -1 左緣、0 中間、1 右緣），px＝字高幾個點 */
    m.at = (sx, z, px, side) => { const c = R.px(V(0, o.ry, z))[0]; m.set((sx - c) / (R.px(V(1, o.ry, z))[0] - c), z, px, side); };
    m.set = (x, z, px, side) => { const at = (a, b) => R.px(V(a, o.ry, b)), u = at(x + .5, z)[0] - at(x - .5, z)[0], d = (at(x, z + .1)[1] - at(x, z - .1)[1]) / .2, k = px / (F / 200 * u), c = x - (side || 0) * m.w * k / 2, sh = (at(c, z - .5)[0] - at(c, z + .5)[0]) / u, ky = Math.min(k * u / d, .40 / (F * 1.15 / 200)); m.k = k; m.matrix.makeBasis(V(k, 0, 0), V(-sh * ky, 0, -ky), V(0, k, 0)).setPosition(c, o.ry + .004, z); m.updateMatrixWorld(true); };
    m.box = i => { const y = F * .6 / 200, [a, b] = i === undefined ? [-m.w / 2, m.w / 2] : m.parts[i]; return R.rect(m, [[a, -y, 0], [b, -y, 0], [b, y, 0], [a, y, 0]]); }; m.lit = v => { m.material.color.setScalar(v); m.material.emissiveIntensity = .5 * v; K.wake(); }; return m; };
  const mine = inlay(), share = inlay(), done = inlay(), nick = inlay();
  for(const [k, m] of Object.entries({分享連結:share, 我:mine, 等:wait, 右:say[1], 對面:say[2], 左:say[3]})) m.name = "字:" + k; note.name = "物:便條"; for(const t of go) t.name = "開始"; for(const t of code) t.name = "房號";      /* 場景裡認得出哪塊是哪塊（scripts/mahjong_room.ts 量它們有沒有碰到東西） */
  share.say([["分享連結", GOLD]]); done.say([["好了", GOLD]]);

  /* ---- 十八張臉 ---- 我那張一開始就在尺上，其他十七張是按了「換角色」才從右邊一整排推進來 */
  const faces = [], head = (g, i, off) => { g.save(); g.beginPath(); g.roundRect(15, 15, 270, 372, 24); g.clip(); const b = g.createRadialGradient(150, 150, 20, 150, 200, 260); b.addColorStop(0, "#46957a"); b.addColorStop(1, "#164a39"); g.fillStyle = b; g.fillRect(0, 0, 300, 402); if(img[i]){ const m = img[i], f = m.at || (m.at = headOf(m)), z = 262 / f.h, l = 150 - f.x * z, y = 42 - f.t * z; g.drawImage(m, l, y, z, z); if(y + z < 392) g.drawImage(m, 0, m.naturalHeight - 3, m.naturalWidth, 2, l, y + z - 1, z, 394 - y - z); } if(off){ g.fillStyle = "rgba(12,12,10,.62)"; g.fillRect(0, 0, 300, 402); } g.restore(); };
  const make = i => { if(faces[i]) return faces[i]; R.res = 300; const t = R.tile(1); R.res = 0; t.visible = false; R.add(t); faces[i] = t; mark(i); return t; };
  function mark(i){ const off = !!owner(i), t = faces[i], k = off + (img[i] ? 2 : 0); if(t && t.k !== k){ t.k = k; t.face(g => head(g, i, off)); t.body.material = off ? R.skin.off : R.skin.on; } tl[i].setAttribute("aria-label", (nameOf(i) || "第 " + (i + 1) + " 位") + (off ? "，被選走了" : "")); tl[i].setAttribute("aria-checked", i === got[0]); tl[i].setAttribute("aria-disabled", off); tl[i].tabIndex = i === got[0] ? 0 : -1; }
  const marks = () => CAST.forEach((_, i) => mark(i));
  const looks = new Set(); K.on(() => looks.forEach(i => tex(CAST[i]).then(t => t && t.dispose())));
  const look = i => { if(i < 0 || looks.has(i)) return; looks.add(i); tex(CAST[i]).then(t => { if(K.dead) return; if(!t){ looks.delete(i); return; } img[i] = t.image; mark(i); K.wake(); }); };

  /* ---- 鏡頭 ----
     坐著：眼睛跟對面的人一樣高。桌沿貼著畫面下緣、對面的頭頂留一點天，左右兩位都在畫面裡——三件事定出椅子要離多遠、鏡頭多廣、低頭幾度，什麼螢幕都一樣算 */
  const safe = () => { const c = getComputedStyle(D); return [c.paddingLeft, c.paddingRight, c.paddingBottom, c.paddingTop].map(parseFloat); };
  const seat = (W, h) => {
    const {port, low} = o, ey = port ? 4.9 : low ? 3.8 : 4.4, T = Math.tan, D2 = Math.PI / 360, py = (y, z, ez, el, f) => h / 2 * (1 + T(Math.atan2(ey - y, ez - z) - el) / T(f * D2));
    const tilt = (ez, f, foot) => Math.atan2(ey + (port ? .10 : .13), ez - 5.97) - Math.atan((2 * (h - (foot === undefined ? o.foot : foot)) / h - 1) * T(f * D2));      /* 桌沿外側那一面切掉一半：整面露出來的話底下會漏一條地毯 */
    const solve = (ez, sky, foot) => { let a = 20, b = 72, f = 0; for(let i = 0; i < 26; i++){ f = (a + b) / 2; py(port ? 3.9 : 4.0, -6.75, ez, tilt(ez, f, foot), f) > sky ? b = f : a = f; } return f; }, out = (ez, f, foot) => ({eye:V(0, ey, ez), el:tilt(ez, f, foot), fov:f});
    /* 近：換角色的時候，眼睛不動、看窄一點，對面那一位才大得看得清楚。聊天的本子那時候是收下去的，不用替它留位子 */
    if(port){ let ez = 9.6, f = 0; for(; ez < 13; ez += .1){ f = lim(46, solve(ez, o.sky), 60); if(h / (2 * (ez + 6.7) * T(f * D2)) * 4.05 <= W / 2 + 2) break; } const low0 = o.sb * .5; o.near = out(ez, Math.max(f * .74, solve(ez, o.st + 96, low0)), low0); return out(ez, f); }
    /* 橫的：左右兩位要在畫面裡，這件事定出鏡頭多廣；很寬的螢幕改由上下定 */
    const ez = low ? 11.2 : 10.8, el = tilt(ez, 44), f = Math.max(2 * Math.atan(7.9 / (Math.cos(el) * (ez - .1) + Math.sin(el) * (ey - 2.4)) * h / W) / Math.PI * 180, solve(ez, o.sky)); o.near = out(ez, Math.max(f * .72, solve(ez, low ? 14 : 70))); return out(ez, f);
  };
  /* 站起來：往抓位那一幕第一眼的機位走（銅盤剛好裝進畫面，跟 grab_disc.js 的 close 同一個取景），走到只剩最後一點點（TO）交給它接著走完，整條是同一條路。
     以前停在桌心正上方：比它近、比它斜，掀開之後鏡頭是往後退回去的 */
  const play = () => {
    const {W, h, port, low} = o, wide = W / h > 1.7, r = 3.4, box = wide ? [.01, .10, .99, .93] : port ? [.03, .2, .97, .8] : [.2, .10, .8, .93], pts = [[-r, 0, 0], [r, 0, 0], [0, 0, -r], [0, 0, r], ...(wide ? [[-8.4, 2.2, 0], [8.4, 2.2, 0], ...(low ? [[0, 2.75, -7]] : [])] : [])];
    const el = 1.05, fov = lens(), ty = Math.tan(fov * Math.PI / 360), tx = ty * W / h, c = Math.cos(el), s = Math.sin(el); let d = 16, z = 0;
    for(let i = 0; i < 60; i++){ let x1 = 0, y0 = 9, y1 = -9; for(const p of pts){ const a = p[1] - d * s, b = p[2] - z - d * c, w = -(a * s + b * c), y = .5 - (a * c - b * s) / w / ty * .5; x1 = Math.max(x1, Math.abs(p[0] / w / tx)); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } d *= 1 + (Math.max(x1 / (box[2] - box[0]), (y1 - y0) / (box[3] - box[1])) - 1) * .6; z += ((y0 + y1) / 2 - (box[1] + box[3]) / 2) * 2 * d * ty / s * .7; }
    return {eye:V(0, d * s, z + d * c), el, fov};
  };
  const TO = .985;
  const blend = (a, b, k) => ({eye:a.eye.clone().lerp(b.eye, k), el:mix(a.el, b.el, k), fov:mix(a.fov, b.fov, k)});
  /* 朋友來了，直拿的鏡頭讓位給聊天那一條：只記從哪裡來、讓了幾成，要去的地方永遠問現在的 o.seat。記兩頭的話，滑到一半手機轉方向，滑完會停回舊方向的位置 */
  let yard = null; const sitting = () => yard && yard.k < 1 ? blend(yard.a, o.seat, yard.k) : o.seat;
  const shot = (W, h) => { let s = sitting(); if(come > 0) s = {eye:s.eye.clone().add(V(0, 1.5 * come, 1.5 * come)), el:s.el + .075 * come, fov:s.fov}; if(grow > 0) s = blend(s, o.near, grow); return rise > 0 ? arc(s, o.up || (o.up = stay ? desk(S, o.port) : play()), rise * (stay ? 1 : TO)) : s; };
  const aim = () => R.shoot(shot, 0);
  const eye = () => o.seat.eye;

  function plan(){
    const W = S.boxW, h = S.boxH, port = W / h < 1.02, low = h < 520, [sl, sr, sb, st] = safe(), f = port ? lim(15, W * .0215, 18) : low ? 14 : lim(15, h * .0175, 19), turned = !o || o.port !== port;
    o = {W, h, port, low, f, sl, sr, sb, st, ry:.024}; o.strip = f * 4 + 46; o.pw = port ? W - 32 : low ? lim(146, W * .25, 214) : lim(240, W * .19, 360); o.ph = port ? mix(o.strip, Math.min(h * .44, f * 14 + 46), chat) : low ? f * 5.4 + 46 : f * 7.5 + 46;
    o.px = port ? (W - o.pw) / 2 : W - o.pw - (low ? 12 + sr : 30); o.py = h - Math.max(sb, port ? 12 : low ? 8 : 24) - o.ph; o.foot = port && talk ? h - o.py + (chat ? 0 : 6) : port ? sb * .5 : 0; if(chat) o.foot = Math.max(sb, 12) + o.strip + 6; o.sky = port ? st + h * .27 : low ? 34 : 60;
    o.seat = seat(W, h);
    /* 牌尺：橫的就是牌桌上那一條。直的牌局是疊兩排，這裡只要一排，牌大到八張剛好排滿 */
    /* 牌往後靠幾度：背後屋裡的燈在三十幾度高的地方，照鏡子的角度一對上，「開始」就糊成一片白。靠到反光從頭頂上面過去 */
    const al = (.77 + Math.atan2(o.seat.eye.y - .3, o.seat.eye.z - 5.1)) / 2; let hs = S.hs; for(let i = 0; i < 4; i++){ const p = o.seat, c = Math.cos(p.el) * (p.eye.z - bar.z(hs)) + Math.sin(p.el) * (p.eye.y - .2), u = h / 2 / Math.tan(p.fov * Math.PI / 360) / c; o.u = u; hs = port ? (W - 26) / 8.35 / 1.022 / U / u : low ? 1.3 : 1.24; }
    /* 換角色：十八張一排，放得下就整排不動，放不下就跟著手指滑。畫面拉近了，牌跟著縮小，看起來還是同一條尺 */
    { const p = o.near, c = Math.cos(p.el) * (p.eye.z - bar.z(hs)) + Math.sin(p.el) * (p.eye.y - .2), u = h / 2 / Math.tan(p.fov * Math.PI / 360) / c, w = Math.min(84, (W - sl - sr - 28) / 18.3); o.still = !port && w >= 44; o.step = o.still ? w : port ? Math.min(84, W / 7.7) : 52; o.hs2 = o.step / 1.022 / U / u; }
    o.hs = hs; o.pitch = 1.022 * U * hs * o.u; o.al = al; o.len = port ? 14.4 : 18.6; lean();
    { const p = o.seat; o.gap = ROW * h / 2 / Math.tan(p.fov * Math.PI / 360) / (Math.cos(p.el) * (p.eye.z + 6.72) + Math.sin(p.el) * p.eye.y); o.say = port ? lim(13, o.gap / 6.6, f) : low ? 14 : f * 1.12; }      /* 三個名字排在一列：窄的手機字小一點 */
    if(turned) crew.seat(port);
    /* 桌上少少幾樣，照真的大小：一張寫規則的紙靠在我自己那面牆上、一杯茶（杯口兩張牌寬）、一疊籌碼。
       牌牆外面到牌尺之間只有三張牌深，茶碟放不進去，所以茶放左手邊的桌角（右邊那個角朋友一來就被聊天的本子蓋住），籌碼放右邊那道牆外面；橫拿手機只放茶，直拿看不到桌角，兩樣都不擺 */
    /* 紙的位置：尺上的牌（我那張、到齊之後倒下來的房號、變大的「開始」）在畫面上比紙的底邊高的話，紙往左讓到它們左邊，左邊不夠寬就縮小一點 */
    { const p = o.seat, c = Math.cos(p.el), s = Math.sin(p.el), m = h / 2 / Math.tan(p.fov * Math.PI / 360), at = (x, y, z) => { const a = p.eye.y - y, b = p.eye.z - z, w = b * c + a * s; return [W / 2 + x * m / w, h / 2 + (a * c - b * s) / w * m]; }, u = U * hs, l = slot(), zb = LIP + .19, k0 = port ? .84 : .90;
      /* top＝立著的牌、牌面的左上角（b＝放大幾倍）。以前少算了牌的厚度，差十個點，紙的底邊就被蓋住 */
      const top = (x, b) => at(x * 1.022 * u, (.13 + .84 * Math.sin(al) + 1.34 * b * Math.cos(al)) * u, bar.z(hs) + (.42 * Math.cos(al) - 1.34 * b * Math.sin(al)) * u), foot = at(0, 0, zb)[1], over = [top(l.me - .5, 1), ...(A.code() ? [at((Math.min(l.code, ...(boss ? OPEN.code : [])) - .5) * 1.022 * u, .84 * u, bar.z(hs) - 2.09 * u)] : []), ...(boss ? [top((A.code() ? OPEN.go : 0) - OPEN.big, OPEN.big)] : [])].filter(q => q[1] < foot - 1), edge = Math.min(9e3, ...over.map(q => q[0])) - 5, px = at(1, 0, zb)[0] - W / 2;
      const k = lim(.7, Math.min(k0, (edge - sl - 7) / px / 1.34), 1), x = Math.min(port ? -.86 : -2.32, (edge - W / 2) / px - .67 * k); note.lean(x, k, .24); }
    cup.position.set(-4.42, 0, 4.0); chip.position.set(4.52, 0, 2.3); o.none = {[cup.id]:port, [chip.id]:port || low}; for(const x of [cup, chip, note]) x.at = x.position.clone();
    D.style.setProperty("--f", f + "px"); D.classList.toggle("port", port); D.classList.toggle("low", low);
  }

  /* 尺跟牌多大：坐著是 hs，換角色的時候是 hs2。離桌心多遠不變 */
  const lean = () => { const k = soft(grow); o.now = mix(o.hs, o.hs2, k); bar.fit(o.now, bar.z(o.hs) / U, o.al, o.len * mix(1, o.hs / o.hs2, k)); };

  /* ---- 誰在哪 ---- */
  /* 站在那裡的人整個在畫面外面嗎：左右各留一個人寬 */
  const out = (x, z) => { if(z > R.cam.position.z - 2) return true; const a = R.px(V(x, 1.4, z))[0], u = Math.abs(R.px(V(x + 1.5, 1.4, z))[0] - a); return a < -u || a > o.W + u; };
  const crew = folk(K, R, {eye, snd, out, sat:r => { snd("seat", {pan:[0, .4, 0, -.4][r], gain:.5}); deck.build(r, seated[r].kind && seated[r].kind !== "open"); settled(r); }});

  /* ---- 尺上的牌 ---- 單位是一張牌的間距，0 是正中間 */
  const slot = () => A.code() ? {me:-3.55, code:-2.05, go:[2.6, 3.6]} : {me:-2.4, code:0, go:[-.5, .5]}, OPEN = {code:[-2.46, -1.44, 2.76, 3.78], go:.66, big:1.5} /* 人到齊了：倒下來的房號左右各兩張，「開始」站在它們中間 */, st = V(), flat = new THREE.Quaternion().setFromEuler(new THREE.Euler(-Q, 0, 0));
  /* 現在尺上每一張在第幾格、「開始」多大。到齊的時候一件接一件：房號先倒，倒平了右邊兩張往右讓，「開始」從它們前面滑到中間，站定的時候剛好變大。單機沒有房號，本來就在中間 */
  const row = () => { const l = slot(), go1 = boss ? full : 0, m = io(lim(0, (go1 - .34) / .56, 1)), b = mix(1, OPEN.big, io(lim(0, (go1 - .5) / .5, 1))), c = mix((l.go[0] + l.go[1]) / 2, A.code() ? OPEN.go : 0, m); return {me:l.me, code:code.map((_, i) => mix(l.code + i, OPEN.code[i], io(lim(0, (go1 - .3) / .5, 1)))), go:[c - b / 2, c + b / 2], big:b}; };
  /* 站著 → 往前推倒躺在布上（跟攤牌同一個手勢）。k＝倒了幾成、big＝牌面放大幾倍（底邊落在同一條線上） */
  const put = (t, x, k, up, big) => { const b = t.big = big || 1, p = 1.022 * U * o.now, a = bar.at(x * p, up, b), s = bar.s; t.scale.set(s * b, s * b, s); if(k <= 0){ t.position.copy(a.p); t.quaternion.copy(a.q); return; } st.set(x * p, .42 * s, bar.position.z - (.75 + .67 * b) * s); const e = soft(lim(0, k, 1)); t.position.lerpVectors(a.p, st, e); t.position.y += Math.sin(Math.PI * e) * .30 * s; t.quaternion.slerpQuaternions(a.q, flat, e); };
  /* 開局收桌子（gone＝收了幾毫秒）：牌往前倒下，貼著桌布滑進我這邊那道口，重心過了口邊才一頭栽下去（跟桌上散牌同一支 over），栽進去就照重力掉。
     t.n＝第幾張走：按下去的那兩張先，房號從中間往兩邊，我自己最後。中間那個大口是從正中間往兩邊打開的，靠中間的要先下去。
     口上本來站著我那面牆：等它沉到桌布以下，牌的前緣才到口邊（cue）。口只有一張半牌寬、就那麼長，尺上的牌比較大：滑過去的路上收小到放得下（nar；1.04 是翻到一半、斜斜卡在口裡最寬的那一刻量出來的，比站直的時候寬）。「開始」放大過，要收得更小才進得去，所以每一種大小自己算 */
  const TIP = 220, GO = 330, NEXT = 14, BACK = V(0, 0, -1), ROLL = V(-1, 0, 0); let cut = null;
  const aimCut = () => {
    hand(); const s = bar.s, L = [...go, ...code, ...faces].filter(t => t && t.visible), n = L.reduce((m, t) => Math.max(m, Math.abs(t.position.x) + s * t.big / 2), 0), slim = 2.9 / Math.max(n, .1), z = bar.position.z, lane = b => { const nar = Math.min(1, 1.04 / o.now / b, slim), e = z - (.75 + .67 * b) * s - LIP; return {nar, e, far:e + .67 * s * b * nar + .03}; };
    let cue = 90; for(const t of L){ const {e, far} = lane(t.big); while(cue < 900 && far * push(lim(0, (GONE - cue) / GO, 1)) > Math.max(0, e - .67 * s * t.big) /* 牌很大的時候（平板直拿的「開始」）躺平前緣就過了口邊：等牆沉下去就走，不要一直等到上限 */) cue += 10; } cut = {nar:Math.min(1, slim), cue, lane} /* lane 照牌多大現算，不記在牌身上：從換角色那一排開局，有的牌這一刻還沒露出來，等一下才跟著倒進去 */; return L.map(t => { const {nar, far} = lane(t.big); return {x:Math.abs(t.position.x) * cut.nar, w:s * t.big * nar / 2, t:cue + GO * pushed(1 - .03 / far) + t.n * NEXT}; });
  };
  const tuck = t => { const ms = cut ? gone - cut.cue - t.n * NEXT : 0, k = lim(0, ms / GO, 1); if(k <= 0) return; const q = push(k), {nar, far} = cut.lane(t.big), f = mix(1, nar, q), s = bar.s * t.big * f, thick = mix(1, Math.min(nar * t.big, 1), q); t.scale.set(s, s, bar.s * thick); t.position.x *= mix(1, cut.nar, q); t.position.y *= thick; over({p:t.position, q:t.quaternion}, BACK, ROLL, t.position.z - LIP, far * q, .67 * s); t.position.y -= fall(ms - GO); if(ms > GO + FALL) t.visible = false; }, tip = i => stay ? 0 : soft(lim(0, (gone - i * 20) / TIP, 1));
  const away = 19;      /* 換角色：右邊推一排進來，原本的就被推到左邊去。推多遠（幾張牌） */
  function hand(){
    lean(); const l = row(), g = soft(grow), late = (k, i) => lim(0, (boss ? k * 2.4 : k) * 1.36 - i * .09, 1) /* 後面還有「開始」要過去，房主那邊倒得快 */, n0 = boss ? 2 : 0;
    code.forEach((t, i) => { t.n = n0 + [3, 1, 0, 2][i]; put(t, l.code[i] - away * g, Math.max(late(full, i), tip(t.n)), t.hop || 0); t.visible = g < .96; tuck(t); });
    go.forEach((t, i) => { t.ink(starting ? 1 : Math.round(lim(0, full * 2 - 1, 1) * 5) / 5); t.n = i; put(t, l.go[i] - away * g, tip(i), t.hop || 0, l.big); t.visible = boss && g < .96; tuck(t); });
    /* 一排十八張臉。放得下就整排不動、選中的抬起來；放不下就整排跟著手指滑，選中的停在中間 */
    faces.forEach((t, i) => { if(!t) return; const own = i === got[0], n = t.n = n0 + code.length + (own ? 0 : Math.min(4, Math.abs(wrap(i - x)) * .5)) /* 換角色的時候開局：整排從我那張往兩邊一起倒 */, base = o.still ? i - (N - 1) / 2 : wrap(i - x), d = Math.min(1, Math.abs(o.still ? wrap(i - x) : base)), u = own ? mix(l.me, base, g) : base + away * (1 - g); t.visible = own || g > .004 && Math.abs(u) < 12; if(!t.visible) return; put(t, u, tip(n), (1 - d) * .26 * g + (own ? Math.sin(Math.PI * g) * .30 : 0) + (t.hop || 0)); tuck(t); });
    /* 尺跟著沉下去（牌局開打的時候它就是這樣升上來的）；茶、籌碼、那張紙收回我這邊。直拿的看得到桌沿外面的地毯，往我這邊收會飄在半空，所以貼著桌布往兩旁推出去 */
    const k = stay ? 0 : soft(lim(0, (gone - 220) / 400, 1)), m = io(lim(0, gone / (o.port ? 420 : 520), 1)), aside = Math.max(m, soft(lim(0, grow * 1.6, 1))); bar.position.y = -k * 1.5 * bar.s; bar.visible = k < 1; for(const x of [cup, chip, note]) if(x.at){ const e = x === note ? m : aside; x.position.copy(x.at); if(o.port) x.position.x += (x === note ? -4 : 4) * e; else{ x.position.z += e * 5.2; x.position.y += (x === note ? soft(lim(0, e * 3.2, 1)) : Math.sin(e * Q)) * .72 /* 紙要先抬過尺上的牌再往我這邊來 */; } if(x !== note) x.visible = e < 1 && !o.none[x.id]; }
  }
  const wrap = d => mod(d + N / 2, N) - N / 2;

  /* ---- 字 ---- */
  let cand = -1;
  /* 名字跟著人：人還在走過來，名字先亮在他的椅背上；坐定、牌疊起來、面前空出來了，才換到他面前的桌布。走的時候先等他起身。lit＝亮幾成、down＝已經在桌布上 */
  const lit = {1:1, 2:1, 3:1}, down = {1:true, 2:true, 3:true};
  const reveal = (r, wait) => { const a = lit[r]; R.run("name" + r, 240, (_, k) => { lit[r] = a + (1 - a) * k; fades(); }, null, reduced ? 0 : wait); };
  const settled = r => { if(down[r] || seated[r].kind === "open") return reveal(r, 0); const a = lit[r]; R.run("name" + r, reduced ? 1 : 160, (_, k) => { lit[r] = a * (1 - k); if(k >= 1 && !down[r]){ down[r] = true; place(); words(); K.later(0, () => reveal(r, 460)); } fades(); }); };
  const label = (r, s) => s.kind === "open" ? [boss ? "放一個 AI" : "空位", boss ? GOLD : SOFT] : [s.name, s.away ? DIM : CREAM, s.away ? " 離線" : s.kind === "ai" && !s.plain ? " AI" : ""];
  /* 名字寫在哪。空位的字在椅背上；有人坐就移到他面前的桌布：字壓在衣服上會跟著衣服的顏色忽明忽暗。橫的左右兩位永遠寫在桌布上（散牌不會丟到那裡）：以前立在空中，後面換成亮一點的護牆板，字就跟板子的線條疊在一起。
     桌布上的字碰到東西怎麼讓、多小、截不截，三案同一套（wait_fit.js）。站到坐著的機位量一次，記住在桌布上的哪一點；鏡頭在動的時候只把字轉過來正對著鏡頭（words） */
  const spots = {}, fit3 = fitter(R);
  function place(){
    if(!o || !seated[1].kind) return; from(R.cam, o.seat, o.W / o.h, () => {
      const {port, low} = o, on = r => seated[r].kind !== "open", down1 = r => on(r) && down[r], felt = fit3.felt(), at = (x, y, z) => R.px(V(x, y, z)), men = [1, 2, 3].filter(on), side = r => r === 1 ? 1 : -1, IN = 8.43 * U;
      const near = [fit3.wall(0, 9.12), ...[1, 2, 3].flatMap(r => on(r) ? [fit3.wall(r, 9.12)] : deck.pile(r).map(fit3.poly)), ...men.flatMap(r => port ? fit3.person(2, crew.spec(r).p[0]) : fit3.person(r))];
      if(talk) near.push(...fit3.pad(o.px, o.py, o.pw, o.ph));
      for(const [m, r] of [[cup, .6], [chip, .3]]) if(!o.none[m.id]) near.push(fit3.poly([-r, r].flatMap(x => [0, .6].flatMap(y => [-r, r].map(z => V(m.at.x + x, y, m.at.z + z))))));
      const word = (r, at) => ({at, wide:say[r].full, ink:say[r].ink, n:say[r].n, line:1.36, keep:on(r) ? Math.max(3, say[r].least) : 0}), put = (l, homes) => { const s = fit3.settle(homes, o.say, near, felt); s.spots.forEach((L, i) => L.forEach((q, j) => { const r = l[i][j], g = fit3.ground(q.x, q.y); say[r].cut = q.cut; say[r].say(say[r].raw, q.cut); spots[r] = {v:V(g.x, 0, g.z), px:s.px}; })); };
      /* 對著我的那幾位：緊貼著他那面牌牆的下緣。還沒坐定的先亮在椅背上 */
      const front = (port ? [3, 2, 1] : [2]).filter(r => { if(down1(r)) return true; const c = crew.spec(r).p, e = R.cam.position.z; spots[r] = {v:V(c[0] * (e + 5.3) / (e + 9.1), port ? .84 : .68, -5.3), px:o.say}; if(say[r].cut){ say[r].cut = 0; say[r].say(say[r].raw); } return false; });
      const first = front.map(r => { const c = crew.spec(r).p, e = R.cam.position.z, q = at(c[0] * (e + 3.03) / (e - c[2]), 0, -3.03); return word(r, [q[0], q[1] + o.say * .95]); });
      /* 左右兩位：牌牆和桌沿中間那一條；放不下寫到牌牆裡面，兩邊都坐了人就放在同一種地方 */
      if(port){ if(front.length) put([front], [[first]]); }
      else{ const y = at(0, 0, low ? .4 : .6)[1], x = (r, inn) => (y, p) => { const z = fit3.ground(o.W / 2, y).z; return inn ? at(side(r) * IN, 0, z)[0] - side(r) * (say[r].full * p / 2 + GAP * 2) : at(side(r) * (on(r) ? (LIP + 5.48) / 2 : 4.7), 0, z)[0]; }; put([front, [3, 1]], [[0, 0], [+on(3), +on(1)], [1, 1]].map(q => [first, [3, 1].map((r, i) => ({...word(r, x(r, q[i])), y}))])); }
      /* 桌沿那一行金字：上面離銅線、下面離木頭的邊一樣遠 */
      const a = at(0, o.ry, 5.53)[1], b = Math.min(o.h, at(0, o.ry, 5.95)[1]), px = o.line = lim(LEAST, b - a - GAP - 1, o.f); o.rim = fit3.ground(o.W / 2, Math.max((a + b) / 2, a + GAP + px * .45), o.ry).z;
    });
  }
  function words(){
    for(const r of [1, 2, 3]) if(spots[r]) say[r].stand(spots[r].v, spots[r].px);
    const l = slot(), p = 1.022 * U * o.now, z = o.rim, px = o.line, sx = x => R.px(bar.at(x * p).p)[0]; mine.at(sx(l.me - .46), z, px, -1); share.at(sx(l.code + (tight() ? 3.42 : 1.5)), z, px, tight() ? 1 : 0); nick.at(o.W / 2 - px * .7, z, px * 1.12, 1); done.at(o.W / 2 + px * .7, z, px * 1.12, -1);
    const a = bar.at((l.go[0] + l.go[1]) / 2 * p); wait.stand(a.p.clone().add(V(0, .02, .1)), o.port ? o.f : o.say);
  }
  const tight = () => o.port || o.low;      /* 窄的時候分享連結靠右，左邊讓給名字 */
  /* 桌沿左邊那行：我叫什麼、換角色。名字太長就截短，不要碰到分享連結 */
  const self = () => {
    const name = A.seats()[0].name || "", l = slot(), px = o.f, from = (l.me - .46) * o.pitch, to = A.code() ? tight() ? (l.code + 3.42) * o.pitch - px * 5 : (l.code + 1.5) * o.pitch - px * 3 : o.W / 2 - 24, wide = Math.min(7, (to - from) / px - (A.pick ? 3.6 : 0)), size = c => /[\x20-\x7e]/.test(c) ? .56 : 1, s = [...name]; let n = s.reduce((a, c) => a + size(c), 0); const cut = n > wide; while(n > wide - 1 && cut && s.length > 1) n -= size(s.pop());
    return mine.say([[cut ? s.join("") + "…" : name, CREAM], ...(A.pick ? [["換角色", GOLD]] : [])]);
  };
  const names = () => { let m = false; for(const r of [1, 2, 3]){ const s = seated[r]; if(!s.kind) continue; const l = label(r, s), w = say[r]; w.raw = [[l]]; m = w.say(w.raw, w.cut) || m; } return m; };
  const title = i => nameOf(i) || A.seats()[0].name;
  const law = () => { const q = A.rule(), b = A.link || (q.edit ? "改規則" : "看規則"), low = !!o && o.low, l = q.brief.map(s => s.replace(/(\D) (?=\d)/g, low ? "$1" : "$1 ")); hit.rule.setAttribute("aria-label", b === "改規則" || b === "看規則" ? b + "：" + q.brief.join("，") : b); const key = l.join("|") + b + low; if(note.key === key) return false; note.key = key; note.redraw((g, w, h) => { g.textBaseline = "middle"; g.textAlign = "left"; g.fillStyle = INK; const x = w * (low ? .06 : .09), line = (t, y, px) => { g.font = `700 ${px}px ${SERIF}`; const k = Math.min(1, w * (low ? .9 : .83) / g.measureText(t).width); g.font = `700 ${px * k}px ${SERIF}`; g.fillText(t, x, y); }; /* 橫拿的手機紙很小：字撐滿，數字前面不空，不然看不清楚 */ if(low){ line(l[0] || "", h * .19, h * .27); line(l.slice(1).join(" "), h * .50, h * .27); } else{ line(l[0] || "", h * .20, h * .215); line(l.slice(1).join("  "), h * .48, h * .205); } g.fillStyle = "#7d1410" /* 紙在暗處，RED 對紙不到 4.5 */; line(b, h * (low ? .81 : .78), h * (low ? .27 : .215)); }); return true; };
  /* 哪些字現在該看得到 */
  function fades(){
    const g = 1 - lim(0, grow * 2.2, 1), r = 1 - Math.max(lim(0, rise * 5, 1), mute), c = 1 - lim(0, come * 1.6 - .1, 1), op = (m, v) => { m.material.opacity = v; m.visible = v > .01; };
    say[1].fade(lit[1] * g * r * c); say[3].fade(lit[3] * g * r * c); say[2].fade(lit[2] * g * r * c); wait.fade(boss ? 0 : g * r * c); op(mine, g * r); op(share, code.length ? g * r * (1 - lim(0, full * 2.4, 1)) : 0); for(const m of [nick, done]) op(m, lim(0, grow * 2.4 - 1.4, 1) * r); op(note, (1 - lim(0, grow * 1.8, 1)) * (o.port ? +(gone < 420) : 1 - lim(0, (gone - 120) / 260, 1))); if(ruleOn) note.visible = false;
  }

  /* ---- 看不見的按鈕 ---- */
  const box = (el, b, p) => R.fit(el, b, p === undefined ? 4 : p, 44), join = l => l.map(t => R.rect(t, R.corners)).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]);
  const body = r => { const c = crew.spec(r), k = c.k, p = V(c.p[0], c.p[1], c.p[2]), t = R.px(p.clone().setY(c.p[1] + 4.75 * k)), b = R.px(V(p.x, o.port ? .45 : r === 2 ? 1.1 : .1, p.z)), w = (b[1] - t[1]) * (o.port ? .37 : .40); return [Math.max(0, t[0] - w), t[1], Math.min(o.W, t[0] + w), b[1]]; };
  /* 「開始」自己會走到中間：走的每一格按鈕都跟著，不然看到它到了、點下去是舊的那顆（那裡本來是「複製房號」） */
  const hitGo = () => { const g = boss && join(go), kb = document.activeElement; hit.go.hidden = !boss; if(g) R.fit(hit.go, [g[0] - 5, g[1] - 6, g[2] + 5, Math.max(g[3] + 6, g[1] + 48)]); hit.code.hidden = hit.share.hidden = !code.length || full > .01; if(kb === hit.code || kb === hit.share) follow(kb, hit.go, hit.sw, D); };
  function hits(){
    if(!o || K.dead) return; hitGo(); if(code.length && !hit.code.hidden){ const c = join(code), s = share.box(); box(hit.code, c, 3); R.fit(hit.share, [Math.min(s[0] - 6, (s[0] + s[2]) / 2 - 40), c[3] + 3, Math.max(s[2] + 6, (s[0] + s[2]) / 2 + 40), Math.min(o.h, Math.max(c[3] + 47, s[3] + 6))]); }
    hit.sw.hidden = hit.me.hidden = !A.pick; const f = faces[got[0]]; if(A.pick && f){ const m = join([f]), s = mine.box(); box(hit.me, m, 2); R.fit(hit.sw, [s[0] - 6, m[3] + 2, Math.max(s[2] + 8, s[0] + 60), Math.min(o.h, Math.max(m[3] + 46, s[3] + 6))]); }
    { const w = .67, h = .46; box(hit.rule, R.rect(note, [[-w, -h, 0], [w, -h, 0], [w, h, 0], [-w, h, 0]]), 2); }
    for(const r of [1, 2, 3]){ const q = say[r].box(), b = body(r); if(!hit["ai" + r].hidden){ const m = (b[0] + b[2]) / 2, w = Math.min(o.port ? 62 : 90, (b[2] - b[0]) / 2); R.fit(hit["ai" + r], [Math.max(0, Math.min(q[0] - 6, m - w)), b[1] + (b[3] - b[1]) * .35, Math.min(o.W, Math.max(q[2] + 6, m + w)), Math.max(q[3] + 8, b[3])]); } if(!who[r].hidden) R.fit(who[r], b); }
    if(pk.on) pickHits();
  }
  function pickHits(){
    const row = faces.filter(Boolean), y = row.length ? join([faces[got[0]] || row[0]]) : [0, o.h * .7, 0, o.h * .8]; ln.style.cssText = `top:${(o.st + 54).toFixed(0)}px;height:${Math.max(40, y[1] - o.st - 66).toFixed(0)}px;width:${o.W}px`;
    tl.forEach((t, i) => { if(!faces[i]) return; const q = join([faces[i]]), c = (q[0] + q[2]) / 2, w = Math.max(o.step / 2, 22); R.fit(t, [c - w, q[1] - 6, c + w, q[3] + 4]); }); const d = done.box(); R.fit(hit.ok, [d[0] - 26, y[3] + 5, d[2] + 26, Math.min(o.h, Math.max(y[3] + 49, d[3] + 8))]);
  }
  /* 聊天的本子：橫的在右下角，直的是最下面一條。換角色的時候先收下去，尺要整條 */
  function book(){ const px = o.px, y = mix(o.py, o.h + 40, soft(lim(0, grow * 1.4, 1))) + (o.h - o.py + 30) * Math.max(lim(0, rise * 2.5, 1), mute), on = talk && y < o.h; pads(px, y, o.pw, o.ph, on); ch.style.cssText = `width:${o.pw}px;height:${o.ph}px;transform:translate(${px.toFixed(1)}px,${y.toFixed(1)}px)`; /* 按了開始是滑出去、不藏：藏起來游標會掉，打到一半的字帶不到牌桌 */ ch.hidden = !(on || talk && (rise > 0 || mute)); }
  function draw(){ if(!o || K.dead) return; hand(); fades(); book(); K.wake(); }
  R.after.push(() => { if(!o) return; if(o.W !== S.boxW || o.h !== S.boxH) return; draw(); words(); if(!rise) hits(); });
  K.hear("size", () => { yard = null; plan(); self(); names(); law(); place(); aim(); });

  /* ---- 換角色 ---- */
  let x = got[0], to = x, vel = 0;
  let pend = false, sending = false, timer = 0, seen = 0; K.on(() => { clearTimeout(timer); clearTimeout(seen); });
  const free = (j, d) => { d = d || 1; for(let n = 0; n < N && owner(mod(j, N)); n++) j += d; return j; };
  function look3(dir){ const i = mod(Math.round(to), N); if(i === cand) return; const d = dir || Math.sign(wrap(i - Math.max(0, cand))) || 1; cand = i; nmB.textContent = title(i); nick.say([[title(i), CREAM]]); letters(title(i)); font(); words(); K.wake(); clearTimeout(seen); seen = setTimeout(() => { if(!pk.on || K.dead) return; crew.hold([CAST[i], CAST[mod(free(i + 1, 1), N)], CAST[mod(free(i - 1, -1), N)]]); crew.view(CAST[i]).then(() => { if(pk.on && cand === i && !K.dead) for(const q of [1, -1]) PPL.model(CAST[mod(free(i + q, q), N)]); }); }, seen && pk.warm ? 110 : 0); pk.warm = true; }
  function open(on){
    if(!A.pick || !!pk.on === on || starting) return; pk.on = on; const kb = document.activeElement;
    if(on){ for(let i = 0; i < N; i++){ make(i); look(i); } x = to = got[0]; vel = 0; cand = -1; pk.warm = false; pk.hidden = false; look3(1); } else{ if(pend) flush(); crew.view(""); crew.hold([CAST[got[0]]]); cand = -1; }
    D.classList.toggle("pick", on); for(const r of [1, 3]) crew.tint(r, on ? .38 : seated[r].away ? .5 : 1); const a = grow, b = +on; R.run("grow", on ? 520 : 380, k => { grow = a + (b - a) * k; if(k >= 1) grow = b; aim(); if(k >= 1){ if(!on){ pk.hidden = true; sync(); } hits(); } }, out3); snd(on ? "sort" : "lift");
    if(on && kb === hit.sw) tl[got[0]].focus({preventScroll:true}); if(!on && pk.contains(kb)) hit.sw.focus({preventScroll:true});
  }
  /* 停在哪就是誰，馬上算數；「好了」只是坐回去 */
  function go2(t, dir){ to = free(Math.round(t), dir || Math.sign(t - x) || 1); const i = mod(to, N); if(i !== got[0]){ got[0] = i; look(i); marks(); snd("clack", {gain:.6}); tell(title(i)); K.MJ.wish = CAST[i]; pend = true; clearTimeout(timer); timer = setTimeout(flush, 360); } look3(dir); spin(); K.wake(); }
  /* 送出去：滑過去的不送，停下來的才送。等回話的時候又換了，回來再送最新的那一位 */
  async function flush(){
    clearTimeout(timer); if(K.dead || sending) return; const i = got[0]; if(CAST[i] === A.seats()[0].ch){ pend = false; return sync(); }
    sending = true; const no = await A.pick(CAST[i]); sending = false; if(K.dead) return; if(got[0] !== i) return flush();
    pend = false; if(no){ const me = CAST.indexOf(A.seats()[0].ch); if(me >= 0){ got[0] = me; K.MJ.wish = CAST[me]; x = to = me; vel = 0; marks(); if(pk.on) look3(); draw(); } } sync();
  }
  const jump = i => { if(!owner(i)) go2(Math.round(x) + wrap(i - mod(Math.round(x), N)), Math.sign(wrap(i - mod(Math.round(x), N))) || 1); };
  let drag = null, off = null;
  /* 滑到定位的彈簧。停了就把這一格收掉，不空轉 */
  const spin = () => { if(off) return; off = K.tick((s, ms, dt) => { if(drag || x === to){ if(!drag){ off(); off = null; hits(); } return false; } dt = Math.min(.033, dt || .016); if(reduced || Math.abs(to - x) < .001 && Math.abs(vel) < .005){ x = to; vel = 0; } else{ vel += (190 * (to - x) - 27.5 * vel) * dt; x += vel * dt; } hand(); }); };
  let slid = false;
  K.listen(pk, "pointerdown", e => { if(e.target === hit.ok) return; drag = {id:e.pointerId, x0:e.clientX, s:x, px:e.clientX, t:e.timeStamp, v:0, moved:false, step:e.target.closest(".tl") && !o.still ? o.step : Math.max(96, Math.min(150, o.W * .28))}; slid = false; });
  K.listen(pk, "pointermove", e => { if(!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x0; if(!drag.moved && Math.abs(dx) > 7){ drag.moved = slid = true; drag.x0 = e.clientX; try{ pk.setPointerCapture(e.pointerId); }catch(e){} return; } if(!drag.moved) return; const dt = Math.max(1, e.timeStamp - drag.t); drag.v = .6 * drag.v + .4 * (e.clientX - drag.px) / dt; drag.px = e.clientX; drag.t = e.timeStamp; x = drag.s - dx / drag.step; hand(); K.wake(); });
  const up = e => { if(!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if(!d.moved){ if(e.type === "pointerup" && e.target === ln){ const q = (e.clientX - o.W / 2) / (o.W * .3); if(Math.abs(q) > .6) go2(Math.round(x) + Math.sign(q), Math.sign(q)); } return; } vel = -d.v * 1000 / d.step; const t = x + lim(-3, vel * .13, 3); go2(t, Math.sign(t - d.s)); };
  K.listen(pk, "pointerup", up); K.listen(pk, "pointercancel", up);
  let acc = 0; K.listen(pk, "wheel", e => { e.preventDefault(); acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if(Math.abs(acc) > 70){ go2(to + Math.sign(acc), Math.sign(acc)); acc = 0; } }, {passive:false});
  tl.forEach((t, i) => K.listen(t, "click", e => { if(slid){ slid = false; if(e.detail) return; } jump(i); }));

  /* ---- 規則那張紙 ---- 按下去就是把桌上那張拿到眼前 */
  let ruleOn = false, backTo = null; const paperEl = $(".r2-rule"), veil = $(".r2-veil");
  function paper(){
    const q = A.rule(), row = ([k, v]) => `<div class="rw"><span>${k}</span><b>${v}</b></div>`, h = `<h2 id="r2RuleT">這一桌的規則</h2>${q.edit ? q.picks.map(([n, key, l], j) => `<div class="pk" role="group" aria-label="${n}"><span>${n}</span><div>${l.map(([v, t, on]) => `<button data-p="${j}" data-v="${v}" aria-pressed="${!!on}">${t}</button>`).join("")}</div></div>`).join("") : q.show.map(row).join("")}<div class="sm">${q.sums.map(row).join("")}</div><button class="dn">好了</button>`;
    if(paperEl.__h === h) return; paperEl.__h = h; const a = document.activeElement, k = a && paperEl.contains(a) && a.dataset.p !== undefined ? `[data-p="${a.dataset.p}"][data-v="${a.dataset.v}"]` : ""; paperEl.innerHTML = h; if(k){ const b = paperEl.querySelector(k); if(b) b.focus({preventScroll:true}); }
  }
  const fly = on => { if(reduced || !paperEl.animate) return null; const a = hit.rule.getBoundingClientRect(), b = paperEl.getBoundingClientRect(), t = `translate(${(a.left + a.width / 2 - b.left - b.width / 2).toFixed(1)}px,${(a.top + a.height / 2 - b.top - b.height / 2).toFixed(1)}px) scale(${(a.width / b.width).toFixed(3)},${(a.height / b.height).toFixed(3)})`, k = [{transform:t, opacity:.0}, {opacity:1, offset:.22}, {transform:"none", opacity:1}]; return paperEl.animate(on ? k : [{transform:"none", opacity:1}, {opacity:1, offset:.7}, {transform:t, opacity:0}], {duration:on ? 300 : 210, easing:on ? "cubic-bezier(.22,.8,.3,1)" : "cubic-bezier(.4,0,.8,.6)"}); };
  function rules(on){
    if(ruleOn === on) return; ruleOn = on; const others = v => { for(const e of D.children) if(e !== paperEl && e !== veil) e.inert = v; };
    if(on){ backTo = document.activeElement; paper(); paperEl.hidden = veil.hidden = false; others(true); fades(); K.wake(); fly(true); paperEl.focus({preventScroll:true}); snd("grab"); }
    else{ veil.hidden = true; others(false); if(backTo && D.contains(backTo)) backTo.focus({preventScroll:true}); const z = fly(false), end = () => { if(ruleOn || K.dead) return; paperEl.hidden = true; fades(); K.wake(); }; z ? z.finished.then(end, end) : end(); }
  }
  K.listen(veil, "click", () => rules(false));
  K.listen(paperEl, "click", e => { const b = e.target.closest("button"); if(!b) return; snd("tap"); if(b.className === "dn") return rules(false); if(b.dataset.p !== undefined) A.change(A.rule().picks[+b.dataset.p][3](b.dataset.v)); });

  /* ---- 照 A 現在說的重擺 ---- 沒變的不動 */
  const need = new Set(), letters = t => { for(const c of t) need.add(c); };
  function gather(now){
    const v = A.ready || boss && [1, 2, 3].every(r => seated[r].kind !== "open") ? 1 : 0; if(gather.at === v) return; gather.at = v; const a = full; if(now){ full = v; return; }
    /* 最後一個人坐定、牆疊好了，才換「開始」 */
    R.run("full", 900, (_, k) => { full = a + (v - a) * k; if(k >= 1) full = v; draw(); if(k >= 1) hits(); else if(k > 0) hitGo(); }, null, v ? 900 : 0); if(v) K.later(980, () => { if(!tidied) snd("stand"); });
  }
  /* 開打了：伺服器說這一桌不在等人了（我按的、房主按的都一樣）。換頁的人馬上來接手，這裡停在大家坐著等的樣子，只把字收乾淨。
     照舊重擺的話，最後留住的那一格會是「牌局進行中」、「開始」不見、鏡頭還往回坐 */
  const begun = now => { const r = !now && K.MJ.NET && K.MJ.NET.room, on = !!r && r.phase !== "lobby"; if(on) pending.done(); if(on && !mute && !tidied){ D.classList.add("off"); R.run("mute", 110, (_, k) => { mute = k; fades(); book(); }); } else if(!on && (mute || tidied) && !starting){ R.run("mute", 1, () => { mute = 0; }); D.classList.remove("off"); if(tidied) settle(); } return on; };      /* 又不開了：收掉的東西擺回來。自己按的還在等回話，不歸這裡管。桌子已經在收了：字跟著鏡頭走掉，這裡不用再收一次 */
  function sync(now){
    if(K.dead || !o && !now) return; if(begun(now)) return; const kb = document.activeElement, L = A.seats(), was = boss; boss = A.boss(); let moved = was !== boss;
    for(const r of [1, 2, 3]){
      const s = L[r], old = seated[r]; seated[r] = s; const i = s.kind === "open" ? -1 : CAST.indexOf(s.ch), fresh = !now && s.kind !== "open" && (old.kind === "open" || old.pid !== s.pid);
      if(i !== got[r] || old.kind !== s.kind){ got[r] = i; if(i >= 0) look(i); marks(); crew.set(r, i < 0 ? "" : CAST[i], fresh ? "walk" : "fade"); if(now) deck.build(r, i >= 0, true); else if(i < 0) deck.build(r, false); }
      if(!pk.on) crew.tint(r, s.away ? .5 : 1); const ai = hit["ai" + r], w = who[r], kick = w.firstChild; ai.hidden = s.kind !== "open" || !boss; ai.setAttribute("aria-label", SIDE[r] + "空位，放一個 AI"); ai.setAttribute("aria-disabled", !!s.busy);
      w.hidden = s.kind === "open" || !boss || !!s.keep; if(w.hidden || old.pid !== s.pid) w.classList.remove("on"); kick.textContent = "移除"; kick.setAttribute("aria-label", "移除 " + s.name); kick.setAttribute("aria-disabled", !!s.busy);
      if(kb === ai || kb === kick) follow(kb, kick, ai, D);      /* 按完那顆就不見了：游標交給同一張椅子的另一顆 */
      if(!now && (fresh || old.kind !== "open" && s.kind === "open")){ lit[r] = 0; down[r] = !fresh || !(o.port || r === 2); reveal(r, fresh ? 120 : 760); }
      if(!now && old.kind && (old.kind !== s.kind || old.pid !== s.pid)) tell(s.kind === "open" ? old.name + "離開了" : s.name + "坐下了"); letters(s.name);
    }
    if(names()) moved = true; place();
    /* 我自己：正在挑、還有沒送到的就先不管伺服器說什麼 */
    const me = CAST.indexOf(L[0].ch); if(!pk.on && !pend && me >= 0 && me !== got[0]){ got[0] = me; make(me); look(me); x = to = me; vel = 0; marks(); moved = true; }
    letters(L[0].name); if(self()) moved = true; if(law()) moved = true; if(hit.go.getAttribute("aria-label") !== A.word){ hit.go.setAttribute("aria-label", A.word); moved = true; } { const t = A.wait() || "", m = /^等 (.+) 開始$/.exec(t); if(wait.say(m ? [[["等 " + m[1], CREAM]], [["開始", CREAM]]] : [[[t || "　", CREAM]]], 6)) moved = true; letters(t); } hit.code.setAttribute("aria-label", "複製房號 " + A.code());
    if(starting && !A.busy()) settle(); pending.say();
    hit.go.setAttribute("aria-disabled", !!(starting || undoing)); if(!tidied) gather(now); /* 正在收：桌上是什麼樣就那樣收 */ if(ruleOn) paper(); font();
    const t = A.talk(); if(t !== talk){ const p = o.port; talk = t; if(p){ const y = {a:sitting(), k:0}; plan(); place(); yard = y; R.run("foot", 360, k => { if(yard === y){ y.k = k; aim(); } }, io); } else{ moved = true; place(); } }
    if(!now){ draw(); if(moved){ words(); hits(); } }
  }
  /* 字型是用到哪個字才載哪個：名字裡的字到了，把印好的字重印一次 */
  let had = 0; function font(){ if(need.size === had) return; had = need.size; fonts([...need].join("")).then(() => { if(K.dead) return; for(const m of [say[1], say[2], say[3], wait]) if(m.lines){ const [l, c] = JSON.parse(m.key); m.key = ""; m.say(l, c); } place(); for(const m of [mine, share, done, nick]) if(m.l){ m.key = ""; m.say(m.l); } note.key = ""; law(); code.forEach(t => t.face(g => carve(g, t.c, 150, 212, 262, INK, {squeeze:236}))); words(); draw(); hits(); }); }

  /* ---- 按 ---- */
  const hop = l => { snd("place", {gain:.7}); l.forEach((t, i) => R.run("hop" + t.uuid, 260, (_, k) => { t.hop = Math.sin(k * Math.PI) * .20; hand(); }, null, i * 45)); };
  /* 按完在原地換字。成了 1.8 秒後換回來；不成的不換回，會自己消失的錯誤等於沒講 */
  const said = okay => { if(K.dead) return; share.say([[okay ? "複製好了" : "複製不了", GOLD]]); tell(okay ? "複製好了" : "複製不了"); words(); hits(); draw(); R.run("copied", 1800, (_, k) => { if(k >= 1 && okay){ share.say([["分享連結", GOLD]]); words(); hits(); draw(); } }); };
  const dim = v => m => { m.material.color.setScalar(v); K.wake(); }; for(const [k, l] of [["share", [share.lit]], ["me", [mine.lit]], ["sw", [mine.lit]], ["ok", [done.lit]], ...[1, 2, 3].map(r => ["ai" + r, [v => dim(v)(say[r])]])]) for(const [e, v] of [["pointerdown", .5], ["pointerup", 1], ["pointerleave", 1], ["pointercancel", 1]]) K.listen(hit[k], e, () => l.forEach(f => f(v)));
  K.listen(hit.code, "click", () => { hop(code); A.copy(said); }); K.listen(hit.share, "click", () => { hop(code); A.share(said); });
  for(const b of [hit.me, hit.sw]) K.listen(b, "click", () => open(true)); K.listen(hit.ok, "click", () => open(false));
  K.listen(hit.rule, "click", () => { if(A.again && A.link){ snd("tap"); A.again(); } else rules(true); });
  for(const r of [1, 2, 3]){
    K.listen(hit["ai" + r], "click", e => { if(e.currentTarget.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.ai(r); } });
    /* 手指點一下那個人，「移除」才出來；滑鼠移過去就出來 */
    K.listen(who[r], "click", e => { if(e.target.closest("button")){ if(e.target.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.kick(r); } return; } for(const q of [1, 2, 3]) who[q].classList.toggle("on", q === r && !who[q].classList.contains("on")); });
  }
  K.listen(D, "pointerdown", e => { if(!e.target.closest(".r2-who")) for(const r of [1, 2, 3]) who[r].classList.remove("on"); });
  /* 開始：牌倒下、滑進桌子，四面牆沉回升降的口，尺跟著下去，中間的大口接著打開；同時鏡頭繞著桌子站起來，停在抓位的第一眼。
     一按就叫開局，不等收完：伺服器來回那一下剛好拿來收桌子。換頁的人（game.js 的 depart）會問 gate("leave")，收好了才留住畫面，看到的是一個打開的口，銅盤直接從裡面升上來。
     收完要多久看桌上還有多少（deck.pack 算的，八百多毫秒）；問完到留住畫面之間還有淡掉別的東西的 130 毫秒，所以提早那麼多回話，收好的那一刻剛好接上，桌子不會空著發呆。
     鏡頭一按就動、越走越慢（蓄力、甩過頭都不要），最後還在很慢地往前，接手的那一頁從這裡接著走。
     接回打到一半的那一桌（stay）：下一頁桌上本來就有牌，四面牆、尺都留著，口也不開，只有鏡頭站起來停到牌桌的取景 */
  const W5 = 16, ease = k => 1 - (1 + W5 * k) * Math.exp(-W5 * k), LEAD = 130, STAY = 620;
  const clear = () => {
    o.up = null; const all = stay ? STAY + 20 : deck.pack(aimCut()), up = k => { rise = k; aim(); if(o.up) crew.join(k, o.up.eye); }; if(!stay) snd("rise", {gain:.6}); if(reduced){ mute = 1; book(); }
    const put = k => { gone = k * all; deck.sink(gone); hand(); fades(); }; R.run("clear", all, (_, k) => put(k), null);
    /* 桌子照每一格在走，留住畫面的那一刻是用時間算的：機器忙、最後幾格沒畫到，抄走的會是開到八成的口，下一頁只好重開一次。留住之前先走到底 */
    const me = no; if(!reduced) K.later(all - 8, () => { if(me === no) put(1); }); if(!reduced) R.run("rise", stay ? STAY : 2600, up, stay ? out3 : ease); return all;
  };
  /* 收好了回一聲。收過了不收第二次：自己按的人，換頁的時候還會再被問一次。
     別人按的（我是客人）：換頁的人先問這一聲再留住畫面，看到的才跟房主一樣。這一案的鏡頭從頭到尾對著桌子，換角色到一半也照收：對面換回真的坐在那裡的人，整排臉跟著尺一起倒。
     還有人在走過來就等他坐下（他會走快一點）：算好讓他坐穩的時候桌子也差不多收完。全部加起來要在 depart 肯等的一秒六以內 */
  const tidy = () => tidied || (tidied = new Promise(ok => {
    R.run("full", 1, () => {}); /* 「開始」正往中間走的話停在半路。讓它走完，兩邊都躺平了會從房號的牌裡面穿過去 */ if(full !== gather.at) gather.at = undefined;
    if(pk.on){ pk.on = pend = false; crew.view(""); crew.hold([]); cand = -1; for(const r of [1, 3]) crew.tint(r, seated[r].away ? .5 : 1); } freed = ok; stay = A.word === "繼續"; cut = null; D.classList.add("off");
    const me = ++no, wait = reduced ? 0 : crew.hurry(1000) - 460, run = () => { if(me !== no) return; if(undoing){ undone = run; return; } const all = clear(); K.later(reduced ? 60 : all - LEAD, ok); }; if(stay || wait > 0) hop(go); wait > 0 ? K.later(wait, run) : run();
  })); K.gate("leave", tidy);
  /* 沒開成：同一段倒著放，牌從口裡爬回來，牆升上來 */
  const settle = () => { starting = false; undoing = true; undone = null; pending.done(); no++; if(freed) freed(); tidied = null; crew.again(); if(grow && !pk.on){ pk.on = true; open(false); } R.run("mute", 1, () => { mute = 0; }); const a = rise, b = gone; R.run("clear", 460, (_, k) => { gone = b * (1 - k); deck.sink(gone); if(k >= 1) deck.back(); hand(); fades(); if(k >= 1){ undoing = false; const f = undone; undone = null; hit.go.setAttribute("aria-disabled", !!starting); if(f) f(); } }); R.run("rise", 420, k => { rise = a * (1 - k); if(k >= 1) rise = 0; aim(); if(o.up) crew.join(rise, o.up.eye); }, io); D.classList.remove("off"); };
  K.listen(hit.go, "click", () => { if(starting || undoing) return; starting = true; hit.go.setAttribute("aria-disabled", true); snd("clack"); pending.wait(); tidy(); A.start(); });
  for(const b of D.querySelectorAll(".r2-t")) K.listen(b, "click", () => { snd("tap"); A[b.dataset.t](); });
  /* 平板直拿：點到紀錄或打字框，把本子拉上來看多一點 */
  const slip = b => { if(!o.port || pk.on || chat === b || !ch.querySelector(".ch-list")) return; const a = chat; R.run("chat", 260, k => { chat = a + (b - a) * k; plan(); place(); draw(); if(k >= 1) hits(); }); };
  K.listen(ch, "focusin", () => slip(1)); K.listen(D, "pointerdown", e => { if(chat && !ch.contains(e.target)) slip(0); });
  K.listen(window, "keydown", e => {
    if(e.metaKey || e.ctrlKey || e.altKey || e.isComposing || document.querySelector("dialog[open]")) return; const t = e.target, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if(e.repeat && e.key === "Enter" && D.contains(t) && t.closest("button")) return stop();      /* 按住 Enter 會連發：放一個 AI 之後焦點落在別顆，連發就變成放了又拿掉 */
    if(ruleOn){ if(e.key === "Escape"){ stop(); rules(false); } return; }
    if(!pk.on) return; const d = {ArrowRight:1, ArrowLeft:-1, ArrowDown:1, ArrowUp:-1}[e.key];
    const end = {Home:free(0, 1), End:free(N - 1, -1)}[e.key];
    if(d || end !== undefined){ if(d) go2(to + d, d); else jump(mod(end, N)); if(tl.includes(document.activeElement)) tl[got[0]].focus({preventScroll:true}); } else if(e.key === "Escape" || e.key === "Enter" && !(t.closest && t.closest("button"))) open(false); else return; stop();
  }, true);

  /* ---- 坐下 ---- 從站著看桌子的高度坐到椅子上，屋裡的燈跟著亮起來。不是黑一秒之後整張圖跳出來 */
  letters("房號分享連結複製好了不開始等空位放一個換角色改看規則圈將底台牌重新打離線ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  plan(); make(got[0]); look(got[0]); sync(true); marks(); aim(); words(); hits();
  const lum = S.r.toneMappingExposure; K.on(() => { S.r.toneMappingExposure = lum; }); if(!reduced){ S.r.toneMappingExposure = 0; K.later(30, () => { R.run("lum", 760, k => { S.r.toneMappingExposure = lum * k; }, soft); R.run("come", 1250, k => { come = 1 - k; if(k >= 1) come = 0; aim(); }, out3); }); }
  K.hear("names", () => { if(cand >= 0){ nmB.textContent = title(cand); nick.say([[title(cand), CREAM]]); words(); } marks(); sync(); });
  /* 其他人的臉隨後在背後拿：按「換角色」的時候就都在了 */
  K.later(2200, () => { if(A.pick && !pk.on){ crew.hold([CAST[got[0]]]); PPL.model(CAST[got[0]]); }      /* 我自己的立體人也先拿：一按就坐在對面 */ let i = 0; const next = () => { if(K.dead || i >= N) return; look(i); make(i++); K.later(120, next); }; next(); });
  return {sync, open, get picking(){ return !!pk.on; }};
}

const CSS = `
body.r2on::before{display:none!important}
body.r2on>.room{display:none!important}
body.r2on>.table{visibility:visible!important}
body.r2on>:is(.seats,.calls,.bar,.wait,.act,.start,.res){visibility:hidden!important}
.r2{--f:15px;position:fixed;inset:0;box-sizing:border-box;padding:var(--sat) var(--sar) var(--sab) var(--sal);z-index:50;overflow:hidden;outline:0;font-size:var(--f);line-height:1.5;color:var(--ink)}
.r2 [hidden]{display:none!important}
.r2 .hit{position:absolute;display:block;z-index:2;cursor:pointer;border-radius:10px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.r2 .hit:focus-visible{outline:3px solid var(--brass);outline-offset:4px}
.r2-top{position:absolute;z-index:6;left:calc(26px + var(--sal));right:calc(14px + var(--sar));top:calc(12px + var(--sat));display:flex;align-items:center;justify-content:space-between;min-height:44px;pointer-events:none}
.r2-top b{font:700 calc(var(--f)*1.34)/1 var(--serif);letter-spacing:.06em;text-shadow:0 1px 6px rgb(0 0 0/.8)}
.r2-t{pointer-events:auto;min-height:44px;padding:0 12px;text-shadow:0 1px 5px rgb(0 0 0/.9);border-radius:8px;transition:scale .18s var(--e-out)}.r2-t:active{scale:.96;transition-duration:.07s}
.r2-msg{position:absolute;z-index:7;top:calc(60px + var(--sat));left:50%;translate:-50% 0;margin:0;width:max-content;max-width:calc(100% - 40px);text-align:center;font:700 max(16px,calc(var(--f)*1.12))/1.5 var(--serif);color:#ffc9ae;text-shadow:0 0 3px rgb(10 4 2),0 0 9px rgb(10 4 2/.95),0 0 22px rgb(10 4 2/.9)}
.r2.pick>:is(.hit,.r2-who),.r2.off>:is(.hit,.r2-who){visibility:hidden}
.r2.off>.r2-rule{opacity:0;transition:opacity .2s}      /* 上面那排不收：伺服器慢的時候要走得了、看得到為什麼 */
.r2 [aria-disabled=true]{cursor:default}
.r2-who{position:absolute;z-index:2;display:grid;place-items:end center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.r2-kick{min-height:44px;margin-bottom:-16px;padding:0 20px;font:700 max(15px,calc(var(--f)*1.02))/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 5px 14px rgb(0 0 0/.5);opacity:0;pointer-events:none;transition:opacity .14s,scale .18s var(--e-out)}
.r2-who.on .r2-kick,.r2-kick:focus-visible{opacity:1;pointer-events:auto}
@media (hover:hover){.r2-who:hover .r2-kick{opacity:1;pointer-events:auto}}
.r2-kick:active{scale:.96}.r2-kick[aria-disabled=true]{opacity:.4!important}
.r2-pk{touch-action:pan-y}
.r2-ln{position:absolute;left:0;cursor:grab;z-index:1}.r2-ln:active{cursor:grabbing}
.r2 .tl{touch-action:pan-y}
/* 夾板上的聊天：話、重送、跳到最新、打字框都是 chat.js 那一份，這裡只換成寫在紙上的樣子 */
.r2-ch{position:absolute;left:0;top:0;z-index:4;overflow:hidden;box-sizing:border-box;padding:calc(var(--f)*.5) calc(var(--f)*1) 0;color:${INK};--r:calc(var(--f)*1.75)}
.r2-ch>:is(.ch,.ch-bar){position:relative;inset:auto;display:flex!important;flex-direction:column;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;background:none;font-size:var(--f);pointer-events:auto}
.r2-ch>[hidden],.r2-ch>:empty{display:none!important}
.r2-ch .ch-hd{display:none}
.r2-ch .ch-list{padding:0;-webkit-mask-image:none;mask-image:none;scrollbar-width:none}
.r2-ch .ch-inner{display:block}
.r2-ch .ch-who{float:left;clear:left;margin:0 .6em 0 0!important;font-size:var(--f);line-height:var(--r);font-weight:600;color:#7a1d18}
.r2-ch .ch-m{max-width:none;margin:0!important;padding:0;border-radius:0;background:none!important;font-size:var(--f);line-height:var(--r);color:${INK}}
.r2-ch .ch-m.me{clear:left;color:#0b4a34}.r2-ch .ch-m.me.bad{color:#6a5a40}
.r2-ch .ch-fail{display:block;margin:0;padding:0;min-height:var(--r);font-size:calc(var(--f)*.94);line-height:var(--r);color:${RED}}
.r2-ch .ch-in{height:44px;padding:0;border-top:1px solid rgb(90 60 26/.42)}
.r2-ch .ch-box{height:42px;padding:0;border:0;border-radius:0;gap:0}.r2-ch .ch-in:focus-within{border-top:2px solid ${RED}}
.r2-ch .ch-box input{height:42px;font-size:max(16px,var(--f));color:${INK}}.r2-ch .ch-box input::placeholder{color:#54452c}
.r2-ch .ch-send{height:42px;line-height:42px;padding:0 0 0 10px;font-size:var(--f);color:${RED}}.r2-ch .ch-send:hover{background:none}
.r2-ch .ch-jump{right:0;bottom:50px;width:44px;height:44px;background:#e2d2a4;border:1px solid rgb(90 60 26/.4);box-shadow:0 3px 9px rgb(60 36 10/.35);color:${INK}}.r2-ch .ch-jump svg{width:18px;height:18px}
.r2-ch .ch-jump .ch-n{top:-6px;right:-6px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;font-size:12px;line-height:20px;color:#fff;background:${RED}}
.r2-ch .ch-cap{position:static;display:flex;flex:1;min-height:0;gap:0;justify-content:flex-end;overflow:hidden}
.r2-ch .ch-cap:empty{display:block!important}
.r2-ch .ch-l{gap:.6em;font-size:var(--f);line-height:var(--r);text-shadow:none}.r2-ch .ch-l :is(b,span){text-shadow:none;color:${INK}!important}.r2-ch .ch-l b{max-width:46%;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#7a1d18!important}
.r2-ch .ch-l.me b{display:none}.r2-ch .ch-l.me span{color:#0b4a34!important}.r2-ch .ch-l i{color:${RED}}
.r2-ch .ch-fake{position:static;flex:none;width:100%;height:44px;padding:0;border:0;border-radius:0;border-top:1px solid rgb(90 60 26/.42);font-size:max(16px,var(--f));color:#54452c}
/* 手機點開聊天：貼著鍵盤的那一張也是紙 */
body.r2on .ch-sheet .pad{background:#ecdcb0;border-color:rgb(90 60 26/.35);color:${INK}}
body.r2on .ch-sheet .pad :is(.ch-m,.ch-box input){color:${INK}}body.r2on .ch-sheet .pad .ch-m{background:rgb(90 60 26/.12)}body.r2on .ch-sheet .pad .ch-m.me{background:rgb(11 74 52/.16)}
body.r2on .ch-sheet .pad :is(.ch-who,.ch-x){color:#7a1d18}body.r2on .ch-sheet .pad :is(.ch-send,.ch-fail){color:${RED}}body.r2on .ch-sheet .pad .ch-m.me.bad{background:none;color:#6a5a40}
body.r2on .ch-sheet .pad .ch-box{border-color:rgb(90 60 26/.5)}body.r2on .ch-sheet .pad .ch-box input::placeholder{color:#54452c}body.r2on .ch-sheet .pad .ch-jump{background:#e2d2a4;color:${INK}}
/* 規則：桌上那張紙拿到眼前。後面不蓋灰，那一層只接「按旁邊＝放回去」 */
.r2-veil{position:absolute;inset:0;z-index:8}
.r2-rule{position:absolute;z-index:9;left:50%;top:50%;translate:-50% -50%;box-sizing:border-box;width:min(400px,calc(100% - 40px));max-height:calc(100% - 64px);overflow:visible;padding:22px 24px 16px;color:${INK};font-size:16px;background:linear-gradient(170deg,#f2e5c0,#e6d5a5);outline:0;box-shadow:0 1px 0 rgb(255 250 230/.7) inset,0 2px 5px rgb(0 0 0/.5),0 26px 70px 6px rgb(0 0 0/.72)}
.r2-rule,.r2-rule:focus-visible{border-radius:3px;outline:0}      /* mahjong.css 的焦點框會順手把圓角改掉 */
.r2-rule h2{margin:0 0 12px;font:700 21px/1.3 var(--serif);letter-spacing:.04em}
.r2-rule :is(.rw,.pk){display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:44px;border-top:1px solid rgb(90 60 26/.3)}
.r2-rule :is(.rw,.pk)>span{flex:none}.r2-rule .pk{flex-wrap:wrap;column-gap:14px;row-gap:0}.r2-rule .pk>div{margin-left:auto}
.r2-rule .rw b{font-weight:600;font-variant-numeric:tabular-nums}.r2-rule .pk>div{display:flex;gap:2px}
.r2-rule .pk button{position:relative;min-height:44px;padding:0 9px;color:#54452c;white-space:nowrap}.r2-rule .pk button[aria-pressed=true]{color:${RED};font-weight:700}
.r2-rule .pk button[aria-pressed=true]::after{content:"";position:absolute;left:9px;right:9px;bottom:8px;height:2px;background:${RED}}
.r2-rule .sm{margin-top:10px;font-size:14px}.r2-rule .sm .rw{min-height:34px}
.r2-rule .dn{display:block;min-height:46px;margin:14px auto 0;padding:0 34px;font:700 17px/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 4px 10px rgb(60 20 8/.4)}
.r2-rule :is(button,h2):focus-visible{outline:2px solid ${RED};outline-offset:2px}
.r2.port .r2-top{left:16px;right:4px;top:calc(2px + var(--sat))}.r2.port .r2-t{padding:0 10px}.r2.port .r2-msg{top:calc(46px + var(--sat))}.r2.low .r2-top{top:0}.r2.low .r2-msg{top:calc(10px + var(--sat));max-width:calc(100% - 380px)}
.r2.low .r2-rule{padding:20px 22px 10px;width:min(640px,calc(100% - 60px));overflow:auto}.r2.low .r2-rule h2{font-size:18px;margin-bottom:2px}.r2.low .r2-rule .rw{min-height:32px}.r2.low .r2-rule .dn{margin-top:4px;min-height:44px}
.r2.low .r2-rule :is(.sm){margin-top:0;display:grid;grid-template-columns:1fr 1fr;column-gap:26px}
@media (max-width:440px){.r2-rule .pk button{padding:0 6px;font-size:15px}.r2-rule .pk button[aria-pressed=true]::after{left:6px;right:6px}}
@media (max-width:380px){.r2-rule{padding-inline:16px}}
`;
