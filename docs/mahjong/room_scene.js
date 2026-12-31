/* ============================================================
   等待畫面（連線的房間、一個人打的開場）：砌牌等人
   ------------------------------------------------------------
   等牌搭子的時候真的會做的事：先到的人洗牌、砌牌。桌上的牌就是「還缺誰」：
   空著的那一邊是散牌和空椅子；誰坐下，他面前那一排就一張張砌起來；四排都砌好就往內一推、合成一圈。人走了那一排散回去。
   最後一個位子有人的那一刻（here），房號就用不到了：翻回牆上，中間「開始」兩個字變大變亮，不等他走過來、也不等牌砌好。
   全程同一副牌：房號是我那排抽出來的四張，立在我面前；人到齊了翻回去，牆才補滿。換角色用的十八張臉是我那排的上層，一張一位。

   按「開始」：字、房號、本子先收掉，牌牆從縫裡降下去、還散著的牌滑進還空著的那幾條縫，鏡頭同時一路往桌子中間落下去。四條縫都關好了，桌子中間那個口才打開，留著不關：換頁抄走的那一格（seam.js）是一張開著口的桌子，抓位的銅盤直接從裡面升上來。
   口要等確定會換頁了才開（單機按下去就確定了，連線要等伺服器說好）：送出去了還沒回話，看到的是收乾淨的桌子，不是一個空的洞。
   別人按的也一樣收，只是反過來：先聽到開局了，收完才換頁（gate "leave"）。正在對面換角色就不收了，直接淡過去。
   送出去一秒半還沒換頁（斷線、很慢）：上面那排和現在怎麼了放回來，離開按得到，桌子維持收著。

   鏡頭就是我坐的地方，所以平常看不到我自己，只看得到我面前的牌和印在布上的名字。換角色時鏡頭繞到對面，看坐在椅子上的我。
   印在布上的字：米白是資訊，金色才能按。HTML 只在上面放一層看不見的按鈕（滑鼠、鍵盤、報讀都靠它）。

   牌在 room_tiles.js，人在 room_folk.js，桌上的字擺哪裡在 room_fit.js。

   這支只管長怎樣、按了叫誰。現在坐著誰、能不能按、送出去成不成，全部問 A：
   連線的 A 在 show_room.js（背後是 lobby.js 那一份判斷），單機的在 show_start.js。東西變了就叫回傳的那支 sync()。

     A.seats()   [我, 右手邊, 對面, 左手邊]，每個 {kind:"open"|"human"|"ai", ch, name, pid, away, busy, keep, plain}
                 keep＝不能移除，plain＝電腦的名字後面不加「AI」
     A.boss()    我能不能改規則、放電腦、開始        A.code() 房號，沒有就 ""（單機）
     A.busy()    按了開始還沒有結果                  A.ready  true＝一開始就到齊（單機）
     A.wait()    不是房主時桌上那行字                A.msg()  出錯、斷線那句話
     A.talk()    有沒有人可以聊                      A.host   聊天的節點（搬到本子上），A.bye() 拆掉時放回去
     A.word      桌子中間刻哪兩個字：「開始」以外的＝接回打到一半的那一桌
     A.rule()    {brief:[字…], edit, show, sums, picks}   A.link 規則底下那行金字，沒給就是「改規則」「看規則」
     A.pick(ch)  換角色，回空的＝成了、字＝為什麼不行。沒有這支就是不能換
     A.ai(r) A.kick(r) A.start() A.copy(f) A.share(f) A.leave() A.records() A.change(patch) A.again()
   ============================================================ */
import { THREE, PPL, U, reduced } from "./show_kit.js";
import { CAST } from "./cast.js";
import { headOf, tex } from "./room_board.js";
import { real, fonts, carve, V, Q, SERIF, io, out3, follow } from "./room_set.js";
import { hud, pad } from "./room_hud.js";
import { START, DRY } from "./room_glyph.js";
import { tiles, OUT, IN, LID } from "./room_tiles.js";
import { folk, CHAIR } from "./room_folk.js";
import { desk } from "./room_desk.js";
import { overdue } from "./room_late.js";
import { seam, eye as spot, between, stand } from "./seam.js";
import { fitter, shade as cover, from as peek, inked, GAP, LEAST, HIGH, DEEP, lying } from "./room_fit.js";

const CREAM = "#e9e4cf", GOLD = "#f2cf86", INK = "#1d1a17", RED = "#a3231f", DIM = "#a7a593", START_WORD = "開始", N = CAST.length, F = 96;
const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x)), sm = k => { k = lim(0, k, 1); return k * k * (3 - 2 * k); };
const HALF = .67 /* 半張牌高 */, LIE = .94 /* 印在布上的字壓成幾成（room_fit.js 的 lying） */, CODE = [10, 9, 8, 7];      /* 房號是我那排上層中間這四張 */

export function scene(K, A){
  const R = real(K), {S, cam} = R, snd = (n, o) => { const f = K.SND.sfx[n]; if(f) f(o || {}); }, img = [];
  K.cls("r2in"); K.css(CSS);
  const got = {0:Math.max(0, CAST.indexOf(A.seats()[0].ch)), 1:-1, 2:-1, 3:-1}, seated = [{}, {}, {}, {}], nameOf = i => PPL.nameOf(CAST[i]), owner = i => [1, 2, 3].find(r => got[r] === i && seated[r].kind === "human");
  const page = document.createElement("template"); page.innerHTML = `<section class="r2" tabindex="-1" aria-label="${A.code() ? "房間" : "開場"}"><header class="r2-top"><b>台灣麻將</b><span>${A.records ? '<button class="r2-t" data-t="records">戰績</button>' : ""}<button class="r2-t" data-t="leave">${A.code() ? "離開房間" : "回大廳"}</button></span></header>
<p class="r2-msg" role="alert" hidden></p>
<button class="hit" data-k="code"></button><button class="hit" data-k="share" aria-label="分享連結"></button>
${[1, 3, 2].map(r => `<button class="hit" data-k="ai${r}" hidden></button><div class="r2-who" data-r="${r}" hidden><button class="r2-kick"></button></div>`).join("")}
<button class="hit" data-k="go"></button><button class="hit" data-k="rule"></button><button class="hit" data-k="me" tabindex="-1" aria-hidden="true"></button><button class="hit" data-k="sw" aria-label="換角色"></button><div class="sr" aria-live="polite"></div>
<div class="r2-pk" hidden><div class="r2-ln"></div><div role="radiogroup" aria-label="角色">${CAST.map((c, i) => `<button class="hit tl" role="radio" data-i="${i}"></button>`).join("")}</div><button class="hit" data-k="ok" aria-label="好了"></button></div>
<section class="r2-ch" aria-label="聊天"></section>
<div class="r2-veil" hidden></div><section class="r2-rule" role="dialog" aria-modal="true" aria-labelledby="r2RuleT" tabindex="-1" hidden></section></section>`; const D = page.content.firstElementChild; document.body.append(D);
  /* 晚一步才拆：聊天的節點要先還回去，不然跟著這一頁不見 */
  K.on(() => queueMicrotask(() => { if(A.bye) A.bye(); D.remove(); })); K.on(() => PPL.keepOnly("room", null));
  const $ = q => D.querySelector(q), hit = {}; for(const b of D.querySelectorAll("[data-k]")) hit[b.dataset.k] = b;
  const who = {}; for(const e of D.querySelectorAll(".r2-who")) who[e.dataset.r] = e;
  const pk = $(".r2-pk"), ln = $(".r2-ln"), tl = [...D.querySelectorAll(".tl")], ch = $(".r2-ch"), tell = t => { $(".sr").textContent = t; }, pending = overdue(K, A, D);
  if(A.host) for(const n of A.host) ch.append(n);

  /* ---- 狀態 ---- 都是 0–1：grow 換角色、here 四個位子都有人了、full 四排合起來、dive 按了開始往桌子中間去、mute 字和房號收掉、come 剛進來坐下。
     swept 按了開始之後桌上收到第幾毫秒；stop 收到第幾毫秒算收完；mouth 中間的口開幾成；starting 1 正在收、2 送出去了、3 沒開成正在退回來（這時候再按，從半路接著收）；sure 確定會換頁了；plan 桌上怎麼收（B.pack），clean 收好了要跟誰說，settled 三個人直接坐到牌桌的位子（接回去的那一桌） */
  let o = null, ease = null, grow = 0, here = 0, full = 0, dive = 0, mute = 0, swept = 0, stop = 0, mouth = 0, come = reduced ? 1 : 0, chat = 0, talk = A.talk(), boss = A.boss(), starting = 0, sure = false, tidied = null, plan = null, clean = null, settled = null, again = false, tuck = false;
  /* 這一桌已經開打了（按的人不一定是我）。這時候外面的字全部會換成「牌局進行中」那一套，不能照抄 */
  const played = () => { const r = K.MJ.NET.room; return !!A.code() && !!r && r.phase !== "lobby"; };

  /* ---- 鏡頭 ----
     三個機位都先算好，動的時候在中間走。坐著的和換角色的隔著桌子對看：繞著桌子過去，一路看著桌子中間，不是在原地轉身 */
  const pv = V(), fit = (p, W, h) => {
    const yaw = p.yaw || 0, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-p.el, yaw, 0, "YXZ")), fw = V(0, 0, 1).applyQuaternion(q), rt = V(1, 0, 0).applyQuaternion(q), up = V(0, 1, 0).applyQuaternion(q), ty = Math.tan(p.fov * Math.PI / 360), C = V(0, 0, 0), [l, t, r, b] = p.box; let d = 14, wide = 1;
    for(let i = 0; i < 80; i++){ let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for(const s of p.pts){ pv.copy(s).sub(C); const z = d - pv.dot(fw), x = (pv.dot(rt) / z / ty * h / W * .5 + .5) * W, y = (.5 - pv.dot(up) / z / ty * .5) * h; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const u = 2 * d * ty / h; wide = (x1 - x0) / (r - l) / ((y1 - y0) / (b - t)); C.addScaledVector(rt, ((x0 + x1) / 2 - (l + r) / 2) * u * .8).addScaledVector(up, -((y0 + y1) / 2 - (t + b) / 2) * u * .8); d *= 1 + (Math.max((x1 - x0) / (r - l), (y1 - y0) / (b - t)) - 1) * .7; }
    return {eye:C.addScaledVector(fw, d), el:p.el, yaw, fov:p.fov, wide};
  };
  /* 直拿：廣角開到左右和上下剛好都裝滿。桌子近的這一頭就大，一路鋪到畫面最下面 */
  const fill = (p, a, b, W, h) => { let f = null; for(let i = 0; i < 12; i++){ const m = (a + b) / 2; f = fit(Object.assign({}, p, {fov:m}), W, h); f.wide > 1 ? a = m : b = m; } return f; };
  const safe = () => { const c = getComputedStyle(D); return [c.paddingLeft, c.paddingRight, c.paddingBottom, c.paddingTop].map(parseFloat); };      /* 瀏海和下面那條橫槓 */
  const rows = f => f * 7.5 + 46;      /* 本子剛好四行，不要切到半個字 */
  function measure(W, h){
    if(o && (o.W !== W || o.h !== h)) ease = null;      /* 滑到一半轉了方向：起點是另一個形狀的，不滑了，直接到位 */
    const port = W / h < 1.02, low = h < 520, f = port ? lim(15, W * .0225, 19) : low ? 14 : lim(15, h * .0175, 19), turned = o && o.port !== port, [sl, sr, sb, st] = safe(); o = {W, h, port, low, f, sl, sr, sb, st, snug:!!o && !turned && !!o.snug};
    o.pw = port ? W - 32 : low ? lim(146, W * .263, 222) : lim(240, W * .19, 400); o.ph = port ? mix(f * 4 + 46, Math.min(h * .44, f * 14 + 46), chat) : low ? f * 4 + 46 : rows(f); o.py = h - Math.max(sb, port ? 12 : low ? 10 : 26) - o.ph;
    const c = CHAIR[port ? "port" : "wide"], top = r => V(c[r].p[0], c[r].p[1] + c.top[r] * c[r].k, c[r].p[2]), low1 = port && talk ? h - Math.max(sb, 12) - 4 - f * 4 - 46 - 18 : h - sb;
    o.home = port ? fill({el:h / W > 1.9 ? .80 : .84, box:[-4, 50 + st, W + 4, low1 - 6], pts:[V(-4.95, 1.2, -6.9), V(4.95, 1.2, -6.9), top(2), V(0, 0, 5.62)]}, 30, 78, W, h)
      : fit({el:low ? .68 : .63, fov:low ? 44 : 46, box:[W * .02 + sl, low ? 6 : 16, low && talk ? W - o.pw * .62 - sr : W * .98 - sr, h * (low ? 1.0 : .985)], pts:[V(-7.7, 2.4, .1), V(7.7, 2.4, .1), top(2), V(0, 0, 5.42)]}, W, h);
    /* 換角色：鏡頭在對面那位的前面，看著我的椅子。電腦十八張臉一排看完；直拿一次看得到七張，跟著左右滑 */
    const y1 = 1.26 * U, half = (port ? 3.45 : 9.4) * U; o.pick = fit({yaw:Math.PI, el:port ? .30 : low ? .20 : .24, fov:port ? 44 : 36, box:[port ? 0 : low ? 5 + sl : W * .07, (low ? 14 : port ? 58 : 34) + st, W - (port ? 0 : low ? 5 + sr : W * .07), h - sb - (port ? h * .10 : low ? 4 : h * .03)], pts:[V(-half, y1, OUT * U), V(half, y1, OUT * U), V(0, 4.55, 6.85), V(0, 0, 2.66)]}, W, h);
    /* 按了開始：往抓位那個銅盤的畫面去（grab_disc.js 的 close，數字一樣）。那邊接手的時候，桌子中間差不多就在同一個地方 */
    const r3 = 3.4, big = W / h > 1.7; o.over = fit({el:1.05, fov:port ? 40 : 34, box:big ? [W * .01, h * .10, W * .99, h * .93] : port ? [W * .03, h * .2, W * .97, h * .8] : [W * .2, h * .10, W * .8, h * .93], pts:[V(-r3, 0, 0), V(r3, 0, 0), V(0, 0, -r3), V(0, 0, r3)].concat(big ? [V(-8.4, 2.2, 0), V(8.4, 2.2, 0)] : [], big && low ? V(0, 2.75, -7) : [])}, W, h); if(starting) o.goal = again ? desk(S, port) : o.over;
    if(turned){ for(const r of [1, 2, 3]) if(got[r] >= 0) P.set(r, CAST[got[r]], port, null); law(); marks(); }
    /* 橫拿的手機：左右兩排一開始就砌在合起來的位置，名字才寫得下（對面那排跟著往外，兩排的頭才不會撞在一起，那位的名字寫到牌牆裡面） */
    furniture(); sconce(); B.outs[0] = o.snug ? 9.35 : port ? 9.9 : OUT; B.outs[1] = B.outs[3] = low ? IN : 9.9; B.outs[2] = low ? 9.9 : 9.2; B.wide = low ? 13.6 : 10 /* 橫拿的手機字佔的地方大，散牌擠的時候可以一直攤到金線旁邊，不然七十幾張擠不下，會疊進去、互相推個不停 */; B.lay();      /* 直拿的時候下面這條布最擠（房號、規則、名字都在），我那一排往裡面一點 */
  }
  /* 有人進來，桌子讓出聊天那一條：在兩個位子中間走。終點每次都跟 o.home 拿，不先抄下來 */
  const home = () => ease ? Object.assign({}, o.home, {eye:ease.from.eye.clone().lerp(o.home.eye, ease.k), fov:mix(ease.from.fov, o.home.fov, ease.k)}) : o.home;
  const shot = (W, h) => {
    if(!o || o.W !== W || o.h !== h || o.chat !== chat || o.talk !== talk){ measure(W, h); o.chat = chat; o.talk = talk; }
    const a = home(), k = io(grow), b = o.pick, s = Math.sin(Math.PI * k) ** 2, e = 1 - come, az = Math.PI * k, r = mix(a.eye.z, -b.eye.z, k); let eye = V(Math.sin(az) * r + a.eye.x * (1 - k), mix(a.eye.y, b.eye.y, k) + 2.4 * s + e * .8, Math.cos(az) * r + e * 1.2), el = mix(a.el, b.el, k) + .34 * s, fov = mix(a.fov, b.fov, k);
    if(dive){ const a = view({eye, el, yaw:az, fov}), b = view(o.goal), e = between(a, b, dive), p = stand(e), w = v => v.d * Math.tan(v.fov * Math.PI / 360); return {eye:V(...p), el:e.el, yaw:e.az, fov:Math.atan(w(a) ** (1 - dive) * w(b) ** dive / e.d) * 360 / Math.PI}; } return {eye, el, yaw:az, fov};
  };
  /* 往下落的那條路跟換頁之後接著走的是同一種算法（seam.js：看著哪一點、多遠、多斜）：每一樣都只往一個方向走，不會先遠再近。
     鏡頭多寬不能也照直線走：直拿等人的鏡頭很廣，退後和收窄各走各的，桌子會先縮一成再放大回來。改成照「桌子在畫面上多大」走，鏡頭多寬倒推 */
  const eu = new THREE.Euler(), qt = new THREE.Quaternion(), view = p => spot(p.eye.toArray(), qt.setFromEuler(eu.set(-p.el, p.yaw || 0, 0, "YXZ")).toArray(), p.fov);
  const aim = () => { R.shoot(shot); };
  /* 字和按鈕照「停好之後」的鏡頭排，不管現在走到哪：排一次就好，鏡頭還在動的時候不用每一格重算 */
  const from = (p, f) => peek(cam, p, o.W / o.h, f), fit3 = fitter(R);

  /* ---- 桌上 ---- */
  const T = R.add(new THREE.Group()), H = hud(R), pads = pad(R, H), hole = {x:0, z:0, rx:3.3, rz:2.2}, nook = [1, 2, 3].map(() => ({x:0, z:0, rx:0, rz:0})), B = tiles(K, R.own, snd, [hole, ...nook]); T.add(B.mesh);
  /* 立燈站到書櫃旁邊；燈罩還是被左邊切到的話就不畫它（光留著），不然那半個白燈罩比桌上還亮 */
  let lamp = null; for(const g of S.room.g.children) if(g.isGroup && Math.abs(g.position.z - 6) < .01 && g.position.x < -9){ R.keep(g, "position", V(-12.6, -R.X.TABLE_H, -2.1)); lamp = cover(R, g); }
  const shade = () => { if(lamp) lamp.draw(lamp.whole(4) || grow > 0); };
  /* 書櫃兩邊的壁燈也一樣：坐著看出去剛好在標題那一列，白燈罩貼在「台灣麻將」「離開房間」後面，或被上緣切成半個。照坐著的那個鏡頭決定一次，不跟著鏡頭跳 */
  const wall = S.room.g.children.filter(g => g.isGroup && g.children.some(c => c.isPointLight && c.distance === 9)).map(g => cover(R, g));
  const sconce = () => from(o.home, () => { for(const w of wall) w.draw(w.whole(4, o.low ? 66 : 88)); });
  const cut = (t, i) => t.face(g => carve(g, [...A.code()][i], 150, 212, 262, INK, {squeeze:236}));
  const code = [...A.code()].map((c, i) => { const t = R.tile(1); cut(t, i); T.add(t); return t; });

  /* 印在桌布上的字。lines：[字, 顏色]；字高用畫面上的點指定，遠近都一樣清楚。
     桌子兩邊的字照透視會歪成斜體，往回扳到幾乎正的；遠的那一排會被壓扁，照那個位置真正的壓縮量補回來 */
  const prints = [], print = () => { const m = R.print(6, 1.5, 200, null, .46); m.matrixAutoUpdate = false; T.add(m); prints.push(m); m.w = .1; m.n = 1;
    m.say = (...l) => { const key = JSON.stringify(l); if(m.key === key) return false; m.key = key; m.lines = l; m.w = 0; m.n = l.length; m.redraw((g, w, h) => { g.textAlign = "center"; g.textBaseline = "middle"; m.full = m.least = 0; g.font = `700 ${F}px ${SERIF}`; const L = l.map(([t, , tail]) => t + (tail || "")); m.ink = inked(g, F, L); m.real = inked(g, F, L, [0, 0]); l.forEach(([t, c, tail], i) => { g.font = `700 ${F}px ${SERIF}`; const top = F * (m.cap || 8), all = tail || ""; let x = g.measureText(t + all).width; m.full = Math.max(m.full, Math.min(x, top) / F); m.least = Math.max(m.least, Math.min(x, top, g.measureText([...t][0] + "…" + all).width) / F); if(m.cut && x > F * m.cut){ let s = [...t]; while(s.length > 1 && x > F * m.cut){ s.pop(); x = g.measureText(s.join("") + "…" + all).width; } t = s.join("") + "…"; } t += all; if(x > top){ g.font = `700 ${F * top / x}px ${SERIF}`; x = top; } m.w = Math.max(m.w, x / 200); g.fillStyle = c; g.fillText(t, w / 2, h / 2 + (i - (l.length - 1) / 2) * F * 1.42); }); }); m.w = m.w || .1; return true; };
    /* 長名字：放不下 max 點就截短加「…」（字高 px）。full＝整行有幾個字高那麼長，不看現在截了沒，才不會越截越短；least＝截到只剩一個字的時候多長 */
    m.clip = cut => { if((m.cut || 0) === cut || !m.lines) return; m.cut = cut; m.key = ""; m.say(...m.lines); };
    m.trim = (px, max) => m.clip(m.full * px > max ? Math.max(2, Math.floor(max / px * 4) / 4) : 0);
    m.set = (x, z, px) => { plot(m, m.matrix, x, z, px / F, lying(LIE, px)); m.updateMatrixWorld(true); };
    m.box = () => { const x = m.w / 2, y = m.n * F * .71 / 200; return R.rect(m, [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]]); }; return m; };
  /* 平躺在 x,z 的一塊字要多大，畫布上一個點才等於畫面上 s 個點 */
  const plot = (m, M, x, z, s, f = LIE) => { const a = R.px(V(x - .5, 0, z)), b = R.px(V(x + .5, 0, z)), up = R.px(V(x, 0, z - 1))[0] - (a[0] + b[0]) / 2, w1 = R.px(V(x + 1, 0, z - 1))[0] - R.px(V(x, 0, z - 1))[0], k = s * (m.ppu || 200) / (b[0] - a[0]), ky = k * f * (b[0] - a[0]) / (R.px(V(x, 0, z + .5))[1] - R.px(V(x, 0, z - .5))[1]); M.makeBasis(V(k, 0, 0), V(-up / w1 * ky * .85, 0, -ky), V(0, Math.abs(k), 0)).setPosition(x, .012, z); };
  const share = print(), rule = Object.assign(print(), {cap:12}), wait = print(), nam = [0, 1, 2, 3].map(() => Object.assign(print(), {cap:12})), mine = print(), done = print(); done.say(["好了", GOLD]);
  /* 開始：毛筆字寫在桌子正中間。還沒到齊是小的、還沒上漆，到齊了變大、填上金漆。兩個大小各算一次擺法，中間直接走。
     暗的那一個是換顏色，不是調不透明度：有後處理的機器是疊好了才壓亮度（stage11.js 的 fxTier：寬 820 以上），六成六的不透明壓完看起來還有八成多，跟到齊的分不出來；直拿手機沒有後處理，才是真的六成六 */
  const go = Object.assign(R.print(4.2, 2.1, 260, null, .5), {ppu:260, w:0, m0:new THREE.Matrix4(), m1:new THREE.Matrix4()}); go.matrixAutoUpdate = false; T.add(go);
  for(const [k, m] of Object.entries({分享連結:share, 規則:rule, 等:wait, 我:nam[0], 右:nam[1], 對面:nam[2], 左:nam[3], 開始:go})) m.name = "字:" + k;      /* 場景裡認得出哪塊是哪塊（scripts/mahjong_room.ts 量它們有沒有碰到東西） */
  const brush = () => { const w = A.word; if(go.key === w) return; go.key = w; go.redraw((g, W, h) => { [...w].forEach((c, i) => { g.save(); g.translate(W / 2 + (i - .5) * 500, h / 2); g.scale(.49, .49); g.fillStyle = "#fff"; g.fill(new Path2D(START[c])); g.restore(); }); }); };
  const dry = new THREE.Color(DRY), gold = new THREE.Color(GOLD);
  const ink = () => { const k = sm(here), a = go.m0.elements, b = go.m1.elements, e = go.matrix.elements; for(let i = 0; i < 16; i++) e[i] = mix(a[i], b[i], k); go.updateMatrixWorld(true); go.material.emissive.lerpColors(dry, gold, k); go.material.emissiveIntensity = mix(1.5, .5, k) * (go.lit || 1) /* 同一個顏色在牌面上是深的、在暗的桌布上要自己亮一點才讀得到：四種螢幕都在 5 上下，到齊是 8.8 */; go.material.color.copy(go.material.emissive).multiplyScalar(go.lit || 1); go.material.opacity = (1 - sm(grow * 3)) * (1 - sm(mute)); go.visible = boss && go.material.opacity > .01; };

  /* 四張椅子先記住：R.chair 是照位置找的，拉開之後就找不到了 */
  const seats = [0, 1, 2, 3].map(r => R.chair(r)); for(const c of seats) if(c){ R.keep(c, "visible"); R.keep(c, "position"); }
  /* 三家和換角色時的我：立體的人在 room_folk.js。載得慢、載不到的用平面照片頂著 */
  const flat = {}, card = (r, on) => { let m = flat[r]; if(m) m.on = on; if(!on){ if(m) m.visible = false; return; } const i = got[r]; if(i < 0) return; if(!m){ m = flat[r] = R.person(1, {side:r === 1 || r === 3 ? !K.port : false}); m.on = true; T.add(m); } const c = CHAIR[K.port ? "port" : "wide"][r]; m.visible = r > 0 || grow > .12; m.position.set(c.p[0] * .97, c.p[1] + 2.5 * c.k, c.p[2] * .97); m.scale.setScalar(4.2 * c.k); m.quaternion.copy(cam.quaternion); if(!r && o.code) table(); tex(CAST[i]).then(t => { if(K.dead || got[r] !== i || P.has(r) || !m.on || !t) return; m.wear(t); if(!r) table(); /* 貼上圖就會自己亮出來，而我只有在換角色的時候才看得到 */ }); };
  const P = folk(K, {chairs:r => seats[r], card, sat, seen:() => live, me:() => grow > .12, eye:r => o ? r ? o.home.eye : o.pick.eye : cam.position, out:(x, y, z) => { let v = false; from(o.home, () => { const [a] = R.px(V(x, y, z)); v = a < -90 || a > o.W + 90 || z > o.home.eye.z - 2; }); return v; }, step:p => snd("puck", {gain:.15 + Math.random() * .04, pan:lim(-.6, p.x / 12, .6), far:lim(0, .3 - p.z / 24, .6)})});
  const law = () => { const x = A.rule(), l = o && o.tight ? [] : [[(K.port || innerHeight < 520 ? x.brief.join(" ").replace(/(\D) (?=\d)/g, "$1") : x.brief.join("　")), CREAM]], b = A.link || (x.edit ? "改規則" : "看規則"); hit.rule.setAttribute("aria-label", b === "改規則" || b === "看規則" ? b + "：" + x.brief.join("，") : b); return rule.say(...l, [b, GOLD]); };

  /* ---- 十八張臉 ---- 我那排的上層。一口氣做完會停一下（一張要量頭在哪、畫一次），平常在背後一次做一張（最下面的「坐好」）。n＝做到第幾張，不給就全部：等不及了，換角色已經按下去 */
  const rack = [], shelf = new THREE.Group(), tileset = (n = N) => { if(rack.length >= n) return; R.res = 260; while(rack.length < n){ const t = R.tile(U), m = t.front.material; m.emissive.set(0xffffff); m.emissiveMap = m.map; m.emissiveIntensity = .2;      /* 立起來之後臉朝對面，背著吊燈：自己亮一點才認得出是誰 */ t.visible = false; shelf.add(t); rack.push(t); } R.res = 0; marks(); }; T.add(shelf);
  const looks = new Set(); K.on(() => looks.forEach(i => tex(CAST[i]).then(t => t && t.dispose())));      /* 上了牌桌就不用這十八張大頭了，顯示卡先還它 */
  const look = i => { if(i < 0 || looks.has(i)) return; looks.add(i); tex(CAST[i]).then(t => { if(K.dead) return; if(!t){ looks.delete(i); return; } img[i] = t.image; if(rack[i]) rack[i].k = null; marks(); K.wake(); }); };
  /* 牌面上的頭：放大到臉。被選走的整張暗掉、灰骨子 */
  const head = (g, i, off) => { g.save(); g.beginPath(); g.roundRect(15, 15, 270, 372, 24); g.clip(); const b = g.createRadialGradient(150, 150, 20, 150, 200, 260); b.addColorStop(0, "#46957a"); b.addColorStop(1, "#164a39"); g.fillStyle = b; g.fillRect(0, 0, 300, 402); const m = img[i]; if(m){ const f = m.at || (m.at = headOf(m)), z = 262 / f.h, l = 150 - f.x * z, y = 42 - f.t * z; g.drawImage(m, l, y, z, z); if(y + z < 392) g.drawImage(m, 0, m.naturalHeight - 3, m.naturalWidth, 2, l, y + z - 1, z, 394 - y - z); } if(off){ g.fillStyle = "rgba(12,12,10,.62)"; g.fillRect(0, 0, 300, 402); } g.restore(); };
  function marks(){ CAST.forEach((c, i) => { const off = !!owner(i), k = off + (img[i] ? 4 : 0); if(rack[i] && rack[i].k !== k){ rack[i].k = k; rack[i].face(g => head(g, i, off)); rack[i].body.material = off ? R.skin.off : R.skin.on; } tl[i].setAttribute("aria-label", (nameOf(i) || "第 " + (i + 1) + " 位") + (off ? "，被選走了" : "")); tl[i].setAttribute("aria-checked", i === got[0]); tl[i].setAttribute("aria-disabled", off); tl[i].tabIndex = i === got[0] ? 0 : -1; }); }
  const furniture = () => { for(const r of [0, 1, 2, 3]){ const c = seats[r]; if(c) c.visible = r ? !o.port || r === 2 : grow > .12; } };

  /* ---- 桌上會動的這幾樣，照現在的狀態擺一次 ---- */
  const e0 = new THREE.Euler(), q0 = new THREE.Quaternion(), q1 = new THREE.Quaternion(), FLIP = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, Math.PI, 0)); let masked = -1;
  function table(){
    const c = o.code, back = Math.max(here, sm(grow * 2.2), sm(swept / 340), tuck ? sm(mute) : 0), word = 1 - sm(mute);
    code.forEach((t, i) => { const k = sm(lim(0, back * 1.36 - i * .12, 1)), s = B.slot(0, CODE[i], 1, B.shut), up = Math.sin(k * Math.PI) * .5; t.position.set(mix((i - 1.5) * c.s * 1.05, s.x * U, k), mix(c.s * .67 * Math.cos(c.lean) + .02, s.h * U, k) + up + (t.hop || 0), mix(c.z, s.z * U, k)); t.rotation.x = mix(-c.lean, Q, k); t.scale.setScalar(mix(c.s, U, k)); t.visible = k < 1 || swept > 0 && back < 1 /* 四張是一張接一張翻回去的，牆要等最後一張到了才補畫那四格：先到的留著，不然收桌的時候我那排會缺三張、過一下又冒出來 */; });
    const rise = grow > .30 && rack.length === N, m = (rise ? 2 : 0) + (code.length && back < 1 ? 1 : 0); if(m !== masked){ masked = m; B.mask((r, j, y) => r === 0 && y === 1 && (m > 1 || m === 1 && CODE.includes(j))); }
    rack.forEach((t, i) => { t.visible = rise; if(!rise) return; const k = sm(lim(0, (grow - .34) / .66 * 1.5 - Math.abs(i - 8.5) * .05, 1)), s = B.slot(0, i, 1, B.shut), w = lift[i]; t.front.material.emissiveIntensity = .2 + .22 * w; t.position.set(mix(s.x, o.port ? (x - i) * 1.05 : s.x, k) * U, mix(s.h, .84 + .67 + w * .34, k) * U, mix(s.z, s.z - .1 - w * .26, k) * U); q0.setFromEuler(e0.set(mix(Q, -.16, k), 0, 0)); t.quaternion.copy(q1.copy(FLIP).multiply(q0)); });
    if(swept) B.leave(swept);      /* 房號那四張翻回牆上之後才跟著降，所以排在它後面 */
    const a = 1 - sm(grow * 3); share.material.opacity = (1 - sm(here * 2)) * a * word; share.visible = code.length > 0 && share.material.opacity > .01; for(const p of [rule, wait, ...nam]){ p.material.opacity = a * word; p.visible = a * word > .01 && (p !== wait || !boss); } for(const p of [mine, done]){ p.material.opacity = sm((grow - .7) / .3) * word; p.visible = grow > .7; }
    ink();
    /* 換角色的鏡頭就是我的眼睛離開座位：我和椅子從鏡頭後面坐進來，鏡頭繞到旁邊的時候剛好坐定。原地冒出來的話，第一格就是一顆後腦勺擋住房號 */
    const in_ = grow > .12, d = in_ ? Math.max(0, o.home.eye.z + 1.6 - 6.85) * (1 - sm(io(grow) / .5)) : 0, c0 = seats[0], me = P.mine, pic = flat[0]; if(c0){ c0.visible = in_; c0.position.z = 7.55 + d; } if(me){ me.visible = in_; me.position.z = 6.85 + d; } if(pic){ pic.visible = in_ && pic.on; pic.position.z = 6.65 + d; pic.quaternion.copy(cam.quaternion); }
  }

  /* ---- 選到哪一位 ---- x＝排到第幾張（滑到一半是小數） */
  const free = i => i >= 0 && i < N && !owner(i); let x = got[0], to = x, vel = 0, shown = got[0]; const lift = CAST.map((_, i) => i === got[0] ? 1 : 0), aimed = lift.slice();
  /* 離 t 最近、沒被選走的那一張。dir＝往哪邊找 */
  const pickAt = (t, dir) => { const i = lim(0, Math.round(t), N - 1); if(free(i)) return i; for(let n = 1; n < N; n++) for(const s of dir ? [dir, -dir] : [1, -1]) if(free(i + s * n)) return i + s * n; return got[0]; };
  /* 認「要去哪」不認「現在多高」：滑很快時一張牌還沒抬就被滑過去，只看高度會以為不用放下，最後停在半空 */
  const raise = () => { const i = lim(0, Math.round(x), N - 1); if(i !== shown){ shown = i; if(grow){ snd("hover"); name(); } } lift.forEach((_, j) => { const b = j === shown ? 1 : 0, a = lift[j]; if(aimed[j] === b) return; aimed[j] = b; R.run("up" + j, 170, k => { lift[j] = a + (b - a) * k; table(); }); }); };
  const title = i => nameOf(i) || A.seats()[0].name, name = () => { if(mine.say([title(shown), CREAM])) sign(); };      /* 沒有名字的那幾位：寫玩家自己的名字 */

  /* ---- 字 ---- */
  const body = r => { const c = CHAIR[o.port ? "port" : "wide"][r], a = R.px(V(c.p[0], c.p[1] + 1.1 * c.k, c.p[2])), b = R.px(V(c.p[0], c.p[1] + 4.7 * c.k, c.p[2])), w = (a[1] - b[1]) * (o.port ? .36 : .42); return [a[0] - w, b[1], a[0] + w, a[1]]; };
  const padX = () => Math.min(o.W - o.pw - (o.low ? 12 + o.sr : 30), Math.max(o.W / 2, R.px(V(8.6, 0, .1))[0] + 10));
  function words(){
    for(const r of [1, 2, 3]) nam[r].say(...label(r, seated[r])); const {f, port, low, W} = o, big = f * (port ? 1.12 : low ? 1.0 : 1.3), per = z => R.px(V(1, 0, z))[0] - R.px(V(0, 0, z))[0]; o.big = big;
    /* 我面前那條布：牌牆外緣到桌布的邊。立著的房號、底下一行字 */
    const back = (y, h, a, b) => { for(let i = 0; i < 16; i++){ const m = (a + b) / 2; R.px(V(0, h, m))[1] < y ? a = m : b = m; } return a; };      /* 畫面上的高度 y 是桌上（離桌面 h）的哪裡 */
    const zb = port ? Math.min(5.16, back(R.px(V(0, 0, 5.42))[1] - f * 1.2, 0, 4.4, 5.4)) : low ? Math.min(4.98, back(R.S.boxH - GAP - f * 1.2, 0, 4.4, 5.4)) /* 最矮的手機，下面那行不能貼著畫面的底 */ : 5.0, pz = per(4.6), snug = port && zb < 5.1; o.code = {s:port ? lim(.60, W * .132 / pz, .95) : lim(.50, (low ? 40 : 74) / pz, .74), z:port ? 4.26 : 4.48, lean:port ? .52 : .40};
    /* 矮的手機，這條布剛好兩行高，房號那四張的底邊不能壓到規則的第一行：我那一排退進去一點、牌跟著往裡站，再不夠就縮小一點。都做了還是放不下（開著鍵盤）才只留「改規則」，規則寫什麼在那張紙裡 */
    if(o.snug !== snug){ o.snug = snug; B.outs[0] = snug ? 9.35 : port ? 9.9 : OUT; B.lay(); } let tight = false;
    if(snug && code.length && !everyone()){ const c = o.code, top = R.px(V(0, 0, zb))[1] - f * 1.2 - 1, z0 = (B.outs[0] + HALF) * U + .24, s0 = c.s * .8, foot = () => R.px(V(0, c.s * .21, c.z + c.s * .7))[1]; while(foot() > top && c.z > z0) c.z -= .02; while(foot() > top && c.s > s0) c.s -= .01; tight = foot() > top; }
    if(o.tight !== tight){ o.tight = tight; law(); }
    const right = !port && talk ? padX() - (low ? 38 : 26) : W - 10; let nx = port ? 0 : 3.45, mx = port ? 0 : 3.45; const m0 = port ? f : big * .94;
    if(port){ const half = m => m.w * 200 / F * m0 / 2; const in_ = (m, e) => Math.min(W / 2 - e - half(m), 5.3 * per(zb) - half(m)) / per(zb); mx = -in_(rule, 16); nx = in_(nam[0], 16); } else{ nam[0].trim(m0, 1e4); const over = R.px(V(nx, 0, zb))[0] + nam[0].full * m0 / 2 - right; if(over > 0) nx -= over / per(zb); }
    const zs1 = port ? back(R.px(V(0, 0, 5.42))[1] - big * .75, 0, 4.4, 5.4) : zb + .1; rule.set(-Math.abs(mx), tight ? zs1 : zb, m0); nam[0].set(nx, zb, m0);
    share.set(0, tight ? zs1 : zb + (port ? .06 : low ? .16 : .1), big);
    /* 立著的房號，底邊不能壓到下面那行字的頭上（直拿的房號比兩邊的字寬，還有規則那一行）：先往後站，後面是牌牆，退不了就縮小一點 */
    if(!snug){ const c = o.code, y = Math.min(port ? rule.box()[1] : 1e9, share.box()[1]) - 1, foot = () => R.px(V(0, c.s * .21, c.z + c.s * .7))[1]; while(port && foot() > y && c.z > 4.06) c.z -= .02; for(const s0 = c.s * .8; foot() > y && c.s > s0;) c.s -= .01; }
    wait.set(0, 0, big * 1.15); const g0 = lim(46, o.h * .062, 62), g1 = Math.min(port ? W * .25 : low ? 88 : lim(96, o.h * .165, 176), per(0) * 2.45); plot(go, go.m0, 0, 0, g0 / 490); plot(go, go.m1, 0, port ? -.1 : .1, g1 / 490); go.g = [g0, g1]; go.at = go.g.map((g, i) => { const [x, y] = R.px(V(0, 0, i ? port ? -.1 : .1 : 0)); return [x - g * .98, y - g * .42, x + g * .98, y + g * .42]; }) /* 字的墨真的佔到哪 */; ink();
    seating(big);
    /* 中間寫字的那塊散牌讓開：照字真的有多大。人到齊了字變大，還沒砌完的那幾張跟著退；兩邊有牌牆，退到還有地方站為止 */
    Object.assign(hole, fit3.clear(boss ? go.at[+everyone()] : wait.box())); if(everyone()) hole.rx = Math.min(hole.rx, 6.8); if(masked >= 0) B.clear();
  }
  /* 三家的名字（空位＝「放一個 AI」）。左右兩家寫在他手邊、靠我這一頭的那條布上，對面那位寫在他和牌牆中間；那條布不夠寬、不夠高（橫拿的手機），就寫到牌牆裡面，還是靠他那一邊。直拿三家都在對面，排成一列。
     這裡只說想放在哪，碰到東西怎麼讓、多小、截不截，在 room_fit.js */
  function seating(big){
    const {port, low, W} = o, none = r => seated[r].kind === "open", all = everyone(), px = (x, y, z) => R.px(V(x, y, z)), top = (h, z) => px(0, h, z)[1], felt = fit3.felt();
    /* 四個人都到了，牌牆等一下會往中間推（IN）：推之前、推之後都不能碰到，不然名字要跟著跳一下 */
    const outs = r => all ? [B.outs[r], IN] : [B.outs[r]], face = r => (Math.min(...outs(r)) - DEEP) * U, lo = r => none(r) ? 10.84 * U : face(r) /* 散牌最遠推到哪（room_tiles.js 的 edge，再加一張牌的半個對角線） */;
    const men = [1, 2, 3].filter(r => !none(r)), bricks = r => [fit3.wall(r, B.outs[r])].concat(all ? fit3.wall(r, IN, true) : []), folks = r => port ? fit3.person(2, CHAIR.port[r].p[0]) : fit3.person(r), near = [0, ...men].flatMap(bricks).concat(men.flatMap(folks), fit3.rect(rule.box()), fit3.rect(nam[0].box()), fit3.rect(boss ? go.at[+all] : wait.box()), talk ? fit3.pad(port ? (W - o.pw) / 2 : o.px, o.py, o.pw, o.ph) : []);
    const word = (r, at, y) => ({r, at, y, wide:nam[r].full, ink:port ? nam[r].real : nam[r].ink, n:nam[r].n, line:1.42, keep:none(r) ? 0 : Math.max(3, nam[r].least)}), put = (homes, size, solids, gap) => { const s = fit3.settle(homes.map(L => [L]), size, solids, felt, gap); homes[0].forEach((w, i) => { const q = s.spots[0][i], p = fit3.ground(q.x, q.y), m = nam[w.r]; m.clip(q.cut); m.set(p.x, p.z, s.px); }); };
    /* 對面那條布多高：上面（a）是金線和他擱在桌沿的手，下面（b）是牌牆的頂，還沒有人坐就是散牌。量的就是等一下不准碰的那幾塊，不另外寫一份數字。
       直拿三個人排一列，每個人各量各的：右邊那面牆的頭比對面那面多伸出來一點，以前只算對面的，字高算得剛剛好就塞不下，被推到旁邊去，印在兩個人中間 */
    const lie = port ? LIE : 1, lanes = (port ? [1, 2, 3] : [2]).map(r => { const [up, low] = nam[r][port ? "real" : "ink"], on = [2, r].filter(q => !none(q)); return {up, low, a:Math.max(felt.y0, ...none(r) ? [] : folks(r).map(s => s.y1)), b:Math.min(none(2) ? top(.84 * U, -lo(2)) : 1e9, ...on.flatMap(bricks).map(s => s.y0))}; });
    /* 一排字的高低一樣：誰的頭、誰的尾巴最先碰到，兩兩都算 */
    const least = f => Math.min(...lanes.flatMap(p => lanes.map(q => f(q.b - p.a, p.up + q.low)))), tall = least((h, ink) => (h - GAP * 2) / ink) / lie /* 放得下多大的字 */, size = Math.max(LEAST, Math.min(big, tall)), t0 = lanes[0].a, high = size * (port ? lying(lie, size) : 1), mid = (Math.max(...lanes.map(l => l.a + l.up * high)) + Math.min(...lanes.map(l => l.b - l.low * high))) / 2;
    /* 直拿：名字在他那雙手的正下方（畫面上同一條直線），塞不下就縮小，不往旁邊挪：挪開一點就像是隔壁那位的。
       那條布連最小的字都留不出 GAP（摺疊手機、開著聊天的矮手機）：名字還是在他面前，上下剩多少縫就平分 */
    if(port) put([[3, 2, 1].map(r => ({...word(r, [px(CHAIR.port[r].p[0], 0, -5.8)[0], mid]), lie, stay:true}))], size, near, Math.min(GAP, least((h, ink) => (h - LEAST * ink) / 2)));
    else{
      /* 對面。空位沒有牌牆：字照樣靠著他那邊的金線寫 */
      const thin = tall < big, y2 = !thin ? mid : none(2) ? t0 + GAP + big * .5 : top(0, -face(2)) + GAP + big * .5; put([[word(2, [px(0, 0, fit3.ground(W / 2, y2).z)[0] /* 桌子的中線：旁邊開著聊天的時候桌子往左讓，不在畫面正中間 */, y2])]], big, near); near.push(fit3.rect(nam[2].box()));
      /* 左右。寫在牌牆外面，放不下寫到裡面。兩邊都坐了人就放在同一種地方；空位沒有牌牆，留在外面 */
      const zs = low ? 1.9 : 1.5, side = r => r === 1 ? 1 : -1, edge = (r, inn) => (y, p) => { const z = fit3.ground(W / 2, y).z; return px(side(r) * (inn ? face(r) : ((none(r) ? lo(r) : (B.outs[r] + DEEP) * U) + 5.48) / 2), 0, z)[0] - (inn ? side(r) * (nam[r].full * p / 2 + GAP * 2) : 0); };
      put([[0, 0], [+!none(3), +!none(1)], [1, 1]].map(q => [3, 1].map((r, i) => word(r, edge(r, q[i]), top(0, zs)))), big, near);
    }
    [1, 2, 3].forEach((r, i) => Object.assign(nook[i], fit3.clear(nam[r].box())));      /* 散牌讓開這三塊字 */
  }
  /* 換角色那一頁印在布上的字 */
  function sign(){ if(!o) return; from(o.pick, () => { const z = Math.min(3.02, (B.outs[0] - HALF) * U - .29) /* 我那一排往前挪了，字跟著它，不然上半截被牌擋住 */, p = o.port ? 26 : o.low ? 19 : lim(26, o.h * .038, 38); mine.trim(p, o.W * (o.port ? .5 : .4)); mine.set(0, z, p); done.set(o.port ? -(o.W / 2 - 46) / Math.abs(R.px(V(.5, 0, z))[0] - R.px(V(-.5, 0, z))[0]) : -2.6, z, p * (o.port ? .8 : .86)); }); }
  const box = (el, b, p) => R.fit(el, b, p === undefined ? 4 : p, 44), join = l => l.map(t => R.rect(t, R.corners)).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]);
  function hits(){
    const k = here > .5 ? 1 : 0, g = go.g[k], c = R.px(V(0, 0, 0)); hit.go.hidden = !boss; R.fit(hit.go, [c[0] - g * 1.12, c[1] - g * .56, c[0] + g * 1.12, c[1] + g * .56], 6);
    hit.code.hidden = hit.share.hidden = !code.length || here > .01; if(code.length && here < .01){ const q = join(code), s = share.box(), y0 = Math.min(q[3] + 2, (q[3] + s[1]) / 2 + 2), y = Math.min(y0, o.h - 44) /* 矮的手機那行字貼著畫面的底：往上借房號的下半截，不然有一半在畫面外面按不到 */; R.fit(hit.code, [q[0] - 6, Math.min(q[1] - 4, y - 44), q[2] + 6, y < y0 ? y : Math.max(y, q[1] + 40)]); R.fit(hit.share, [Math.min(s[0] - 10, q[0]), y, Math.max(s[2] + 10, q[2]), Math.max(s[3] + 8, y + 44)]); }
    box(hit.rule, rule.box(), 6); hit.sw.hidden = hit.me.hidden = !A.pick; const m = nam[0].box(); box(hit.sw, m, 6); box(hit.me, [m[0], m[1] + 2, m[2], m[3]], 0);
    for(const r of [1, 2, 3]){ const q = nam[r].box(), b = body(r); if(!hit["ai" + r].hidden) box(hit["ai" + r], b.map((v, i) => (i < 2 ? Math.min : Math.max)(v, q[i]))); if(!who[r].hidden) R.fit(who[r], b); }
  }
  function pickHits(){ from(o.pick, () => { const top = (o.low ? 44 : 70) + o.st, y = R.px(V(0, 1.9 * U, OUT * U))[1]; ln.style.cssText = `top:${top}px;height:${(o.port ? o.h - top - o.sb : y - top).toFixed(0)}px;width:${o.W}px`; const w = Math.abs(R.px(V(1.05 * U, 0, OUT * U))[0] - R.px(V(0, 0, OUT * U))[0]); tl.forEach((t, i) => { const q = R.rect(rack[i], R.corners.slice(0, 4)), c = (q[0] + q[2]) / 2; R.fit(t, [c - w / 2, q[1] - 4, c + w / 2, Math.max(q[3], q[1] + 44)]); }); box(hit.ok, done.box(), 12); }); }
  function note(){ const px = o.port ? (o.W - o.pw) / 2 : o.px, y = mix(o.py, o.h + 40, Math.max(sm(grow * 2), sm(mute))), on = talk && y < o.h + 30; pads(px, y, o.pw, o.ph, on); ch.style.cssText = `width:${o.pw}px;height:${o.ph}px;transform:translate(${px.toFixed(1)}px,${y.toFixed(1)}px)`; ch.hidden = !on && !(talk && mute) /* 開打的時候不藏：正在打的字要帶到牌桌上，藏起來游標就掉了 */; }
  /* 全部重排：畫面大小變了、誰換了、字換了 */
  const lay = () => { if(!o || K.dead) return; from(o.home, () => { o.px = padX(); words(); table(); hits(); }); sign(); if(pk.on) pickHits(); table(); note(); K.wake(); };
  let faced = ""; R.after.push(() => { shade(); if(o.px === undefined){ D.style.setProperty("--f", o.f + "px"); D.classList.toggle("port", o.port); D.classList.toggle("low", o.low); lay(); } else note(); if(faced !== o.W + "|" + o.h){ faced = o.W + "|" + o.h; P.face(); } });

  /* ---- 誰坐哪 ---- */
  /* 第三個＝名字截短也要留著的那一截，跟名字同一行 */
  const label = (r, s) => { if(s.kind === "open") return [boss ? ["放一個 AI", GOLD] : ["空位", CREAM]]; const c = s.away ? DIM : CREAM, t = s.kind === "ai" && !s.plain ? " AI" : s.away ? " 離線" : ""; return [[s.name, c, t]]; };
  const me = () => nam[0].say([A.seats()[0].name, CREAM], ...(A.pick ? [["換角色", GOLD]] : []));
  let live = false; const early = [], need = new Set(), letters = t => { for(const c of t) need.add(c); };
  /* 他坐好了：砌他面前那一排 */
  function sat(r){ if(K.dead || starting || got[r] < 0) return; if(B.built[r]) return gather();      /* 同一刻有人走、有人進來：那一排還沒散就換了主人，不用重砌，但四排可能就這樣齊了 */ const ms = B.build(r, 120); P.stack(r); snd("seat", {pan:[0, .5, 0, -.5][r], gain:.5}); K.later(ms, gather); }
  function sit(r, i, how){ got[r] = i; if(i >= 0) look(i); marks(); const p = P.set(r, i < 0 ? "" : CAST[i], K.port, how); if(how === null) p.then(() => { if(!K.dead && o) keep(); }); if(how === false && i >= 0) early.push(p); if(i < 0 && B.built[r]){ gather(); K.later(160, () => { if(got[r] < 0 && !starting) B.scatter(r); }); } }
  /* 四個位子都有人了（或有人走了） */
  const everyone = () => [1, 2, 3].every(r => seated[r].kind !== "open");
  function crowd(now){ const v = +everyone(); if(crowd.at === v) return; crowd.at = v; const a = here; if(now){ here = v; return; } const kb = document.activeElement; hit.code.hidden = hit.share.hidden = true; follow(kb, hit.go, D); if(code.length) snd("place", {gain:.5}); R.run("here", v ? 640 : 460, (_, k) => { here = a + (v - a) * io(k); table(); if(k >= 1){ here = v; lay(); } }); }
  /* 四排都砌好了：一起往內推。有人走了就先退開；換角色的時候也退開，不然我那排臉的兩頭會被左右兩家的牌擋住、名字被我自己那排擋住 */
  function gather(now){
    if(starting) return; const v = !pk.on && everyone() && B.built.every(Boolean) ? 1 : 0; if(gather.at === v) return; if(v && B.busy && !now){ K.later(140, gather); return; } gather.at = v; const a = full;
    if(now){ full = v; B.close(v); return; } if(v) K.later(330, () => { snd("clack", {gain:.55}); snd("place", {gain:.4}); }); R.run("full", v ? 760 : 420, (_, k) => { full = a + (v - a) * io(k); B.close(full); table(); if(k >= 1){ full = v; B.close(v); lay(); } });
  }
  /* 照 A 現在說的重擺。沒變的不動 */
  function sync(now){
    if(K.dead || !o && !now) return; pending.say(); const kb = document.activeElement;
    /* 開局的路上：桌上正在收，外面說什麼都不改字。別人按的：字和房號先收，桌上的等換頁來叫（gate "leave"） */
    if(!now && played()){ if(!mute){ tuck = true; hush(110); } told(); return; } if(starting === 1 || starting === 2 && A.busy()) return;
    if(starting !== 3 && (starting === 2 || tuck)) undo();      /* 沒開成 */
    const L = A.seats(), old0 = boss; boss = A.boss(); let moved = old0 !== boss;
    for(const r of [1, 2, 3]){
      const s = L[r], old = seated[r]; seated[r] = s; const i = s.kind === "open" ? -1 : CAST.indexOf(s.ch); if(i !== got[r] || old.kind !== s.kind) sit(r, i, now ? false : old.kind === "open" || i < 0 || s.kind === "human" && old.pid !== s.pid ? true : null);
      P.away(r, !!s.away); if(nam[r].say(...label(r, s))) moved = true; const ai = hit["ai" + r], w = who[r], kick = w.firstChild; ai.hidden = s.kind !== "open" || !boss; ai.setAttribute("aria-label", ["", "右手邊", "對面", "左手邊"][r] + "空位，放一個 AI"); ai.setAttribute("aria-disabled", !!s.busy);
      w.hidden = s.kind === "open" || !boss || !!s.keep; if(w.hidden || old.pid !== s.pid) w.classList.remove("on"); kick.textContent = "移除"; kick.setAttribute("aria-label", "移除 " + s.name); kick.setAttribute("aria-disabled", !!s.busy); if(kb === ai || kb === kick) follow(kb, kick, ai, D);
      if(!now && old.kind && (old.kind !== s.kind || old.pid !== s.pid)) tell(s.kind === "open" ? old.name + "離開了" : s.name + "坐下了");
    }
    /* 我自己：正在挑、還有沒送到的就先不管伺服器說什麼 */
    const m0 = CAST.indexOf(L[0].ch); if(!pk.on && !pend && m0 >= 0 && m0 !== got[0]){ got[0] = m0; look(m0); x = to = m0; vel = 0; raise(); marks(); moved = true; }
    if(me()) moved = true; if(law()) moved = true; if(hit.go.getAttribute("aria-label") !== A.word){ hit.go.setAttribute("aria-label", A.word); moved = true; } brush(); if(wait.say([A.wait() || "　", CREAM])) moved = true; hit.code.setAttribute("aria-label", "複製房號 " + A.code());
    keep(); hit.go.setAttribute("aria-disabled", !!starting && starting !== 3); if(gather.at === undefined) gather.at = 0; crowd(now); if([1, 2, 3].some(r => seated[r].kind === "open")) gather(); if(ruleOn) paper();
    for(const s of L) letters(s.name); font(); talk = A.talk(); if(!now && o){ if(o.talk !== talk) slide(); if(moved) lay(); }
  }
  /* 換過的那幾位的模型丟掉，手機放不下。還畫著的（正在走出去的、換樣子換到一半的）folk 自己會說 */
  const keep = () => PPL.keepOnly("room", [1, 2, 3].filter(r => got[r] >= 0).map(r => CAST[got[r]]).concat(P.keep(), pk.on || grow ? CAST[got[0]] : A.seats()[0].ch));
  /* 有人可以聊了（或沒有了）：手機的桌子要讓出本子那一塊，滑過去 */
  function slide(){ if(!(o.port || o.low) || reduced){ aim(); lay(); return; } const from = home(); ease = {from, k:0}; R.run("slide", 360, k => { if(ease) ease = k < 1 ? {from, k} : null; aim(); if(k >= 1) lay(); }); }
  /* 字型是用到哪個字才載哪個：名字裡的字到了，把印好的字重印一次 */
  let had = 0; function font(){ if(need.size === had) return; had = need.size; fonts([...need].join("")).then(() => { if(K.dead) return; for(const m of prints) if(m.lines){ m.key = ""; m.say(...m.lines); } code.forEach(cut); lay(); }); }

  /* ---- 換角色 ---- 停在哪就是誰，馬上算數；「好了」只是坐回去 */
  let pend = false, sending = false, timer = 0, dress = 0; K.on(() => { clearTimeout(timer); clearTimeout(dress); });
  const wear = ms => { clearTimeout(dress); dress = setTimeout(() => { if(!K.dead && pk.on) P.set(0, CAST[got[0]], K.port, null).then(() => { if(!K.dead) keep(); }); }, ms); };
  function open(on){
    if(!A.pick || !!pk.on === on || starting || mute) return; pk.on = on; const kb = document.activeElement; if(on){ tileset(); for(let i = 0; i < N; i++) look(i); x = to = got[0]; vel = 0; chat = 0; raise(); pk.hidden = false; name(); wear(0); } else{ if(pend) flush(); lay(); }
    D.classList.toggle("pick", on); gather(); const a = grow, b = +on; R.run("grow", Math.max(1, (on ? 900 : 760) * Math.abs(b - a)), (_, k) => { grow = a + (b - a) * k; furniture(); table(); aim(); if(k >= 1){ grow = b; table(); aim(); if(on) pickHits(); else{ pk.hidden = true; sync(); lay(); } } }); snd(on ? "rise" : "lift");
    if(on) pickHits(); if(on && kb === hit.sw) tl[got[0]].focus({preventScroll:true}); if(!on && pk.contains(kb)) hit.sw.focus({preventScroll:true});
  }
  function go2(t, dir){ const i = pickAt(t, dir); to = i; if(i !== got[0]){ got[0] = i; look(i); marks(); snd("clack", {gain:.7}); tell(title(i)); K.MJ.wish = CAST[i]; pend = true; clearTimeout(timer); timer = setTimeout(flush, 360); wear(150); } spin(); K.wake(); }
  /* 送出去：滑過去的不送，停下來的才送。等回話的時候又換了，回來再送最新的那一位 */
  async function flush(){
    clearTimeout(timer); if(K.dead || sending) return; const i = got[0]; if(CAST[i] === A.seats()[0].ch){ pend = false; return sync(); }
    sending = true; const no = await A.pick(CAST[i]); sending = false; if(K.dead) return; if(got[0] !== i) return flush();
    pend = false; if(no){ const m = CAST.indexOf(A.seats()[0].ch); if(m >= 0){ got[0] = m; K.MJ.wish = CAST[m]; to = m; spin(); marks(); wear(0); } } sync();
  }
  let drag = null, off = null; const step = () => o.port ? Math.max(40, Math.abs(from1())) : Math.max(54, o.W * .045), from1 = () => { let w = 0; from(o.pick, () => { w = R.px(V(-1.05 * U, 0, OUT * U))[0] - R.px(V(0, 0, OUT * U))[0]; }); return w; };
  const roll = () => { raise(); table(); if(o.port && pk.on) pickHits(); };
  /* 滑到定位的彈簧（臨界阻尼，不甩過頭）。停了就把這一格收掉，不空轉 */
  const spin = () => { if(off) return; off = K.tick((s, ms, dt) => { if(drag || x === to){ if(!drag){ off(); off = null; } return false; } dt = Math.min(.033, dt || .016); if(reduced || Math.abs(to - x) < .002 && Math.abs(vel) < .01){ x = to; vel = 0; } else{ vel += (260 * (to - x) - 32.3 * vel) * dt; x += vel * dt; } roll(); }); };
  K.listen(ln, "pointerdown", e => { drag = {id:e.pointerId, x0:e.clientX, s:x, px:e.clientX, t:e.timeStamp, v:0, moved:false, w:step()}; ln.setPointerCapture(e.pointerId); });
  K.listen(ln, "pointermove", e => { if(!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x0; if(Math.abs(dx) > 6) drag.moved = true; if(!drag.moved) return; const dt = Math.max(1, e.timeStamp - drag.t); drag.v = .6 * drag.v + .4 * (e.clientX - drag.px) / dt; drag.px = e.clientX; drag.t = e.timeStamp; const n = drag.s - dx / drag.w; x = n < 0 ? n * .3 : n > N - 1 ? N - 1 + (n - N + 1) * .3 : n; roll(); K.wake(); });
  const up = e => { if(!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if(!d.moved){ from(o.pick, () => { /* 點臉：量離哪一張最近 */ let b = -1, v = 1e9; rack.forEach((t, i) => { const q = R.rect(t, R.corners.slice(0, 4)), z = Math.hypot((q[0] + q[2]) / 2 - e.clientX, (q[1] + q[3]) / 2 - e.clientY); if(z < v){ v = z; b = i; } }); if(v < 60 && free(b)) go2(b); }); return; } vel = -d.v * 1000 / d.w; go2(x + lim(-3, vel * .13, 3), Math.sign(vel)); };
  K.listen(ln, "pointerup", up); K.listen(ln, "pointercancel", up);
  let acc = 0; K.listen(pk, "wheel", e => { e.preventDefault(); acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if(Math.abs(acc) > 70){ go2(to + Math.sign(acc), Math.sign(acc)); acc = 0; } }, {passive:false});
  tl.forEach((t, i) => K.listen(t, "click", () => { if(!owner(i)) go2(i); }));

  /* ---- 規則那張紙 ---- */
  let ruleOn = false, backTo = null; const sheet = $(".r2-rule"), veil = $(".r2-veil");
  function paper(){
    const q = A.rule(), row = ([k, v]) => `<div class="rw"><span>${k}</span><b>${v}</b></div>`, h = `<i class="clip" aria-hidden="true"></i><h2 id="r2RuleT">這一桌的規則</h2>${q.edit ? q.picks.map(([n, key, l], j) => `<div class="pk" role="group" aria-label="${n}"><span>${n}</span><div>${l.map(([v, t, on]) => `<button data-p="${j}" data-v="${v}" aria-pressed="${!!on}">${t}</button>`).join("")}</div></div>`).join("") : q.show.map(row).join("")}<div class="sm">${q.sums.map(row).join("")}</div><button class="dn">好了</button>`;
    if(sheet.__h === h) return; sheet.__h = h; const a = document.activeElement, k = a && sheet.contains(a) && a.dataset.p !== undefined ? `[data-p="${a.dataset.p}"][data-v="${a.dataset.v}"]` : ""; sheet.innerHTML = h; if(k){ const b = sheet.querySelector(k); if(b) b.focus({preventScroll:true}); }
  }
  function rules(on){
    if(ruleOn === on) return; ruleOn = on; if(on){ backTo = document.activeElement; paper(); } sheet.hidden = veil.hidden = !on; for(const e of D.children) if(e !== sheet && e !== veil) e.inert = on; if(on) sheet.focus({preventScroll:true}); else if(backTo && D.contains(backTo)) backTo.focus({preventScroll:true});
  }
  K.listen(veil, "click", () => rules(false));
  K.listen(sheet, "click", e => { const b = e.target.closest("button"); if(!b) return; snd("tap"); if(b.className === "dn") return rules(false); if(b.dataset.p !== undefined) A.change(A.rule().picks[+b.dataset.p][3](b.dataset.v)); });

  /* ---- 按 ---- */
  const hop = () => { snd("place"); code.forEach((t, i) => R.run("hop" + i, 260, (_, k) => { t.hop = Math.sin(k * Math.PI) * .10; table(); }, null, i * 45)); };
  /* 按完在原地換字。成了 1.8 秒後換回來；不成的不換回，會自己消失的錯誤等於沒講 */
  const said = okay => { if(K.dead) return; share.say([okay ? "複製好了" : "複製不了", GOLD]); tell(okay ? "複製好了" : "複製不了"); lay(); clearTimeout(said.t); if(okay) said.t = K.later(1800, () => { share.say(["分享連結", GOLD]); lay(); }); };
  /* 印在布上的金字：按下去那一刻就暗一下 */
  const dark = (m, v) => { if(m === go){ go.lit = v; ink(); } else{ m.material.color.setScalar(v); m.material.emissiveIntensity = .46 * v; } K.wake(); };
  for(const [k, m] of [["share", share], ["rule", rule], ["ai1", nam[1]], ["ai2", nam[2]], ["ai3", nam[3]], ["sw", nam[0]], ["ok", done], ["go", go]]){ K.listen(hit[k], "pointerdown", () => dark(m, .5)); for(const e of ["pointerup", "pointerleave", "pointercancel"]) K.listen(hit[k], e, () => dark(m, 1)); }
  K.listen(hit.code, "click", () => { hop(); A.copy(said); }); K.listen(hit.share, "click", () => { hop(); A.share(said); });
  for(const b of [hit.me, hit.sw]) K.listen(b, "click", () => open(true)); K.listen(hit.ok, "click", () => { snd("place"); open(false); });
  K.listen(hit.rule, "click", () => { snd("tap"); A.again && A.link ? A.again() : rules(true); });
  for(const r of [1, 2, 3]){
    K.listen(hit["ai" + r], "click", e => { if(e.currentTarget.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.ai(r); } });
    /* 手指點一下那個人，「移除」才出來；滑鼠移過去就出來 */
    K.listen(who[r], "click", e => { if(e.target.closest("button")){ if(e.target.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.kick(r); } return; } for(const q of [1, 2, 3]) who[q].classList.toggle("on", q === r && !who[q].classList.contains("on")); });
  }
  K.listen(D, "pointerdown", e => { if(!e.target.closest(".r2-who")) for(const r of [1, 2, 3]) who[r].classList.remove("on"); });
  /* ---- 開始 ----
     字收掉、桌上收乾淨、鏡頭往桌子中間落下去，三件事同一刻開始。換頁的時候抄走的是最後那一格（seam.js），上面還有什麼，就會一直留到下一頁搬好：所以等桌上空了、中間的口開到底了，才說收好了。
     鏡頭起步快、後面越走越慢，不停死：抄下來的那張圖會很慢地往前靠，剛好接上。只走到九成，剩下的換頁之後由抓位接著走，全程都是往前。
     接回打到一半的那一桌（again）沒有下一段，走到底停好。ease(幾秒, 多快, 全程幾秒) */
  const hush = ms => { const a = mute; D.classList.add("off"); R.run("mute", ms, k => { mute = a + (1 - a) * k; table(); note(); }, k => k); }, FALL = 2600, DESK = 760, SEND = 170 /* 縫關好之前多久就先送出去：回話到的時候口剛好可以開 */;
  const fall = (t, w, T) => (1 - (1 + w * t) * Math.exp(-w * t)) / (1 - (1 + w * T) * Math.exp(-w * T));
  /* 確定會換頁了，四條縫也都關好了：口打開。只開這一次 */
  const lids = () => { if(!sure || again || reduced || mouth || !plan || swept < plan.pit) return; mouth = .001; R.run("mouth", LID, (_, k) => { mouth = Math.max(.001, k); B.mouth(mouth); fin(); }); };
  /* 都收好了：縫關了，口開到底了（接回去的那一桌：鏡頭站好了） */
  const fin = () => { if(!clean || swept < stop || (again ? dive < 1 : mouth < 1)) return; const f = clean; clean = null; f(); };
  /* 伺服器說開了（或單機按下去）。還掛著的「連線中」跟著收掉 */
  const told = () => { if(sure) return; sure = true; pending.done(); lids(); jump(); };
  /* 確定要換頁了，人卻不在這個分頁：瀏覽器一格都不給畫，收桌停在半路，game.js 等不到還是照樣抄圖，回來先看到一整圈還沒收的牌，再溶成空桌子。反正沒有人在看，直接擺成收好的樣子。
     還沒說好的先不動：說不行的話，回來才看得到桌子怎麼擺回去 */
  const jump = () => {
    if(!document.hidden || !sure || !clean) return; for(const k of ["mute", "fall", "mouth", "grow"]) R.run(k, 1, () => {}) /* 走到一半的不要再走 */; mute = 1; if(grow){ grow = 0; pk.hidden = true; furniture(); }
    if(plan) swept = Math.max(1, stop); dive = again ? 1 : .9; if(again) settled(); else{ mouth = 1; B.mouth(1); } table(); note(); aim(); fin();
  }; K.listen(document, "visibilitychange", jump);
  /* 收過了不收第二次，自己按的人換頁的時候還會再被問一次。上一次沒開成、退到一半又按了：從半路接著收，不從頭來 */
  const tidy = () => tidied || (tidied = new Promise(ok => {
    const s0 = swept, d0 = dive; clean = ok; o.goal = again ? desk(S, o.port) /* 接的不是抓位，是牌局平常的取景 */ : o.over; hush(220); if(reduced){ if(!again){ swept = stop = B.pack().all; table(); } clean = null; return ok(); }
    /* 換角色才剛要去、快回來了：一邊坐回去一邊收 */
    if(pk.on || grow){ const a = grow; pk.on = false; D.classList.remove("pick"); R.run("grow", 420, (_, k) => { grow = a * (1 - k); furniture(); if(k >= 1) pk.hidden = true; }); }
    /* 接回打到一半的那一桌：桌上本來就有牌，四面牆留著。牆還沒合起來就按的照樣收，只是口不開，縫關好就算收完 */
    plan = again && gather.at === 1 && full === 1 ? null : B.pack(); stop = !plan ? 0 : again ? plan.pit : plan.all; const T = again ? Math.max(DESK, stop) : FALL; if(plan && plan.loose.some(Boolean)) for(const t of [240, 380, 520, 650]) K.later(t, () => snd("tumble", {gain:.5})); if(plan) K.later(plan.a0 + 20, () => snd("rise", {gain:.5}));
    if(again) settled = P.desk(o.goal.eye, DESK * .9); else P.hurry(stop - s0);
    R.run("fall", T, k => { const t = k * T; dive = again ? d0 + (1 - d0) * fall(Math.min(t, DESK) / 1000, 9, DESK / 1000) : d0 + (.9 - d0) * fall(t / 1000, 6.5, FALL / 1000); if(plan) swept = Math.max(1, s0 + t); table(); aim(); lids(); fin(); }, k => k);
  }));
  /* 單機按下去就算數，要四分之一秒才會來換頁（show_start.js），那段拿來收桌。連線的先收，快收好了才送：早送的話回話先到，桌子還沒收完 */
  K.listen(hit.go, "click", () => {
    if(starting && starting !== 3 || pk.on || played()) return; again = A.word !== START_WORD; starting = 1; hit.go.setAttribute("aria-disabled", true); snd("slam"); const s0 = swept, me = tidy(), send = () => { if(tidied !== me || starting !== 1) return; starting = 2; if(played()) return; pending.wait(); A.start(); };
    if(!A.code()){ send(); told(); } else if(reduced) me.then(send); else K.later(Math.max(0, plan.pit - s0 - SEND), send);
  });
  /* 別人按的。正在對面看自己：桌子在背後，收了也看不到，鏡頭回來還要轉半圈，字淡掉就走 */
  K.gate("leave", () => { if(tidied) return tidied; if(seam.aside(cam)) return; starting = 2; const w = tidy(); jump(); return w; });
  /* 沒開成（連不上、有人先走了）：口先關上，牌原路回來、鏡頭退回座位、字再出來 */
  function undo(){
    starting = 3; tidied = null; sure = false; pending.done(); D.classList.remove("off"); pending.say(); hit.go.setAttribute("aria-disabled", false); if(clean) clean(); /* 還在等的那一次換頁不要卡著：它自己會看牌局還在不在 */ clean = null;
    const m = mute, d = dive, s = Math.min(swept, stop), u = mouth; const back = () => { starting = mute = dive = swept = stop = 0; tuck = false; plan = null; if(s){ B.leave(0); B.close(full); } }, due = () => { /* 收著的時候有人走了、有人坐好了：現在補 */ P.hurry(0); for(const r of [1, 2, 3]) if(got[r] < 0){ if(B.built[r]) B.scatter(r); } else if(P.down(r)) sat(r); gather(); lay(); }; if(reduced){ back(); due(); return; }
    R.run("mute", 1, () => {}); R.run("mouth", Math.max(1, u * 180) /* 開多少關多少：縫一往回走就會打開，口要在那之前關好 */, (_, k) => { mouth = k < 1 ? u * (1 - k) : 0; B.mouth(mouth); }); R.run("fall", 760, (_, k) => { const e = io(k); mute = m * (1 - sm(k * 2 - 1)); dive = d * (1 - e); swept = s && Math.max(1, s * (1 - e)); if(k >= 1) back(); table(); note(); aim(); if(k >= 1) due(); });
  }
  for(const b of D.querySelectorAll(".r2-t")) K.listen(b, "click", () => { snd("tap"); A[b.dataset.t](); });
  /* 平板直拿：點到紀錄或打字框，把本子拉上來看多一點 */
  const slip = b => { if(!o.port || pk.on || chat === b || !ch.querySelector(".ch-list")) return; const a = chat; R.run("chat", 260, k => { chat = a + (b - a) * k; aim(); if(k >= 1) lay(); }); };
  K.listen(ch, "focusin", () => slip(1)); K.listen(D, "pointerdown", e => { if(chat && !ch.contains(e.target)) slip(0); });
  /* 手從散牌上面推過去。滑鼠移過去就推，手機用手指 */
  let hand = null; const ray = new THREE.Raycaster(), cloth = new THREE.Plane(V(0, 1, 0), -.15), pt = V(), nd = new THREE.Vector2();
  K.listen(D, "pointermove", e => { if(grow > .01 || starting || ruleOn || !o || e.target.closest(".r2-ch,.r2-rule")){ hand = null; return; } ray.setFromCamera(nd.set(e.clientX / o.W * 2 - 1, 1 - e.clientY / o.h * 2), cam); if(!ray.ray.intersectPlane(cloth, pt)){ hand = null; return; } const hx = pt.x / U, hz = pt.z / U, t = e.timeStamp, h0 = hand; hand = {x:hx, z:hz, t}; if(!h0 || t - h0.t > 120 || Math.max(Math.abs(hx), Math.abs(hz)) > 11) return; const dt = Math.max(4, t - h0.t) / 1000; B.push(hx, hz, (hx - h0.x) / dt, (hz - h0.z) / dt); });
  for(const e of ["pointerleave", "pointerup", "pointercancel"]) K.listen(D, e, () => { hand = null; });
  K.listen(window, "keydown", e => {
    if(e.metaKey || e.ctrlKey || e.altKey || e.isComposing || document.querySelector("dialog[open]")) return; const t = e.target, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if(e.repeat && e.key === "Enter" && D.contains(t) && t.closest("button")) return stop();      /* 按住 Enter 會連發：放一個 AI 之後焦點落在別顆，連發就變成放了又拿掉 */
    if(ruleOn){ if(e.key === "Escape"){ stop(); rules(false); } return; }
    if(!pk.on) return; const d = {ArrowRight:1, ArrowDown:1, ArrowLeft:-1, ArrowUp:-1}[e.key];
    if(d || e.key === "Home" || e.key === "End"){ d ? go2(to + d, d) : e.key === "Home" ? go2(0, 1) : go2(N - 1, -1); if(tl.includes(document.activeElement)) tl[got[0]].focus({preventScroll:true}); } else if(e.key === "Escape" || e.key === "Enter" && !(t.closest && t.closest("button"))) open(false); else return; stop();
  }, true);

  /* ---- 坐好 ---- */
  letters("房號分享連結複製好了不開始等空位放一個換角色改看規則圈將底台牌重新打離線ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  share.say(["分享連結", GOLD]); measure(S.boxW, S.boxH); o.talk = talk; o.chat = chat; if(code.length) B.mask((r, j, y) => r === 0 && y === 1 && CODE.includes(j)); masked = code.length ? 1 : 0; look(got[0]); sync(true);
  /* 進來的時候已經到齊了：四排早就砌好、合起來了，不從頭砌一次給人看 */
  const set = everyone() || reduced; B.start([0, 1, 2, 3].map(r => r ? seated[r].kind !== "open" : set)); if(set) gather(true); aim(); marks();
  /* 給人看。本來就坐著的那幾位先坐好才露出來，不然是一張張空椅子，然後人一個一個冒出來。網路慢就不等了，晚到的走進來。
     game.js 等 body.r2on 才把蓋著的那塊底淡掉，它自己最多等一秒半 */
  function show(){ if(live || K.dead) return; live = true; K.cls("r2on"); if(!document.querySelector("dialog[open]")) D.focus({preventScroll:true}); if(reduced) return; R.run("come", 1100, (_, k) => { come = out3(k); aim(); }); if(!set) K.later(B.build(0, 260, 34), () => gather()); }
  if(early.length) Promise.race([Promise.all(early), new Promise(r => setTimeout(r, 600))]).then(show); else show();
  K.tick((s, ms, dt) => B.tick(dt));
  /* 沒有人動的時候，偶爾洗一下還攤著的牌 */
  if(!reduced){ const stir = () => { const L = B.heap(); if(L.length > 20 && !B.busy && grow < .01 && !starting && !document.hidden && !K.slow){ const t = L[Math.random() * L.length | 0], k = lim(.4, 5.4 / (Math.hypot(t.x, t.z) || 1), 1.2); B.wash(t.x * k, t.z * k, 2300 + Math.random() * 900, Math.random() < .5 ? 1 : -1); } K.later(5200 + Math.random() * 4200, stir); }; K.later(5200, stir); }
  K.hear("names", () => { name(); marks(); sync(); });
  /* 其他人的臉、我自己的模型隨後在背後拿：按「換角色」的時候就都在了。
     十八張臉等桌上沒有東西在走才做，一次一張。按了「開始」整串都停：以前只看牌有沒有在走，收桌不算，剛好這時候按的話，十八張一口氣做在收桌的半路上，畫面停兩百毫秒，牌像一下子全不見。沒開成的話桌子擺回來再接著做 */
  let ahead = -1; const next = () => {
    if(K.dead) return; if(starting){ K.later(300, next); return; } if(ahead < 0){ ahead = 0; if(A.pick) PPL.model(A.seats()[0].ch); }
    if(ahead < N){ look(ahead++); K.later(120, next); return; } if(!A.pick || pk.on || P.at(0)) return; if(B.busy){ K.later(300, next); return; }
    if(rack.length < N){ tileset(rack.length + 1); K.later(30, next); return; } P.warm(shelf); P.set(0, CAST[got[0]], K.port, null); table();
  }; K.later(1500, next);
  return {sync, open, get picking(){ return !!pk.on; }};
}

const CSS = `
/* 原本那一頁等立體的站好了（r2on）才收：搭到一半（r2in）就收，檔案晚到的時候會先看到一張空桌子 */
body.r2on::before{display:none!important}
body.r2on>.room{display:none!important}
body.r2on>.table{visibility:visible!important;animation:r2in .6s ease-out}@keyframes r2in{from{opacity:0}}
body.r2in>:is(.seats,.calls,.bar,.wait,.act,.res),body.r2on>.start,body:not(.r2on)>.r2{visibility:hidden!important}
.r2{--f:15px;touch-action:none;position:fixed;inset:0;box-sizing:border-box;padding:var(--sat) var(--sar) var(--sab) var(--sal);z-index:50;overflow:hidden;outline:0;font-size:var(--f);line-height:1.5;color:var(--ink)}
.r2 [hidden]{display:none!important}
.r2 .hit{position:absolute;display:block;z-index:2;cursor:pointer;border-radius:10px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.r2 .hit:focus-visible{outline:3px solid var(--brass);outline-offset:4px}
.r2-top{position:absolute;z-index:6;left:calc(26px + var(--sal));right:calc(14px + var(--sar));top:calc(12px + var(--sat));display:flex;align-items:center;justify-content:space-between;min-height:44px;pointer-events:none}
.r2-top b{font:700 calc(var(--f)*1.34)/1 var(--serif);letter-spacing:.06em;text-shadow:0 1px 6px rgb(0 0 0/.8)}
.r2-t{pointer-events:auto;min-height:44px;padding:0 12px;text-shadow:0 1px 5px rgb(0 0 0/.9);border-radius:8px;transition:scale .18s var(--e-out)}.r2-t:active{scale:.96;transition-duration:.07s}
.r2-msg{position:absolute;z-index:7;top:calc(58px + var(--sat));left:50%;translate:-50% 0;margin:0;padding:8px 18px;max-width:calc(100% - 48px);border-radius:99px;font-size:max(14px,calc(var(--f)*.9));color:var(--ink);background:rgb(96 20 14/.94);box-shadow:0 6px 20px rgb(0 0 0/.45)}
/* 螢幕夠寬就放在標題那一列中間；往下放會蓋在對面那位的頭上 */
@media (min-width:700px){.r2-msg{top:calc(15px + var(--sat));max-width:calc(100% - 460px)}}
.r2.pick>:is(.hit,.r2-who){visibility:hidden}
/* 開打了：字跟著桌上的一起收。整層一起淡掉，換頁的時候就不用再等字淡一次（seam.js 的 fade）。按鈕留在原地只是按不到，藏起來的話打字打到一半的游標會掉 */
.r2.off{opacity:0;transition:opacity .13s linear}
.r2-top,.r2-msg,.r2-rule{transition:opacity .2s ease-out}.r2.off>:is(.r2-top,.r2-msg,.r2-rule){opacity:0}.r2.off .r2-kick{opacity:0!important}.r2.off :is(button,.r2-who){pointer-events:none;outline-color:transparent!important}
.r2 [aria-disabled=true]{cursor:default}
.r2-who{position:absolute;z-index:2;display:grid;place-items:end center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.r2-kick{min-height:44px;margin-bottom:-16px;padding:0 20px;font:700 max(15px,calc(var(--f)*1.02))/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 5px 14px rgb(0 0 0/.5);opacity:0;pointer-events:none;transition:opacity .14s,scale .18s var(--e-out)}
.r2-who.on .r2-kick,.r2-kick:focus-visible{opacity:1;pointer-events:auto}
@media (hover:hover){.r2-who:hover .r2-kick{opacity:1;pointer-events:auto}}
/* 還在等回話：只把字變暗。用透明度的話，剛放一個 AI 的那一瞬間沒有人點，它也會半透明地閃一下 */
.r2-kick:active{scale:.96}.r2-kick[aria-disabled=true]{color:rgb(255 233 184/.42)}
.r2-ln{position:absolute;left:0;touch-action:pan-y;cursor:grab;z-index:1}.r2-ln:active{cursor:grabbing}
/* 夾板上的聊天：話、重送、跳到最新、打字框都是 chat.js 那一份，這裡只換成寫在紙上的樣子 */
.r2-ch{position:absolute;left:0;top:0;z-index:4;box-sizing:border-box;padding:calc(var(--f)*.5) calc(var(--f)*1) 0;color:${INK};--r:calc(var(--f)*1.75)}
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
/* 規則：同一塊夾板上的一張紙，直接放在桌上，後面不蓋暗。veil 只是接「點旁邊＝收起來」 */
.r2-veil{position:absolute;inset:0;z-index:8}
.r2-rule{position:absolute;z-index:9;left:50%;top:50%;translate:-50% -46%;box-sizing:border-box;width:min(400px,calc(100% - 40px));max-height:calc(100% - 64px);overflow:visible;padding:34px 24px 18px;color:${INK};font-size:16px;background:linear-gradient(170deg,#f2e5c0,#e6d5a5);outline:0;box-shadow:0 0 0 12px #3a2112,0 0 0 13px #1d0f07,0 24px 60px rgb(0 0 0/.6)}
.r2-rule,.r2-rule:focus-visible{border-radius:3px;outline:0}      /* mahjong.css 的焦點框會順手把圓角改掉 */
.r2-rule .clip{position:absolute;left:50%;top:-22px;translate:-50% 0;width:104px;height:26px;border-radius:5px;background:linear-gradient(#f0d089,#b98a35 55%,#8a6220);box-shadow:0 3px 8px rgb(0 0 0/.4)}
.r2-rule h2{margin:0 0 12px;font:700 21px/1.3 var(--serif);letter-spacing:.04em}
.r2-rule :is(.rw,.pk){display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:44px;border-top:1px solid rgb(90 60 26/.3)}
.r2-rule :is(.rw,.pk)>span{flex:none}.r2-rule .pk{flex-wrap:wrap;column-gap:14px;row-gap:0}.r2-rule .pk>div{margin-left:auto}
.r2-rule .rw b{font-weight:600;font-variant-numeric:tabular-nums}.r2-rule .pk>div{display:flex;gap:2px}
.r2-rule .pk button{position:relative;min-height:44px;padding:0 9px;color:#54452c;white-space:nowrap}.r2-rule .pk button[aria-pressed=true]{color:${RED};font-weight:700}
.r2-rule .pk button[aria-pressed=true]::after{content:"";position:absolute;left:9px;right:9px;bottom:8px;height:2px;background:${RED}}
.r2-rule .sm{margin-top:10px;font-size:14px}.r2-rule .sm .rw{min-height:34px}
.r2-rule .dn{display:block;min-height:46px;margin:14px auto 0;padding:0 34px;font:700 17px/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 4px 10px rgb(60 20 8/.4)}
.r2-rule :is(button,h2):focus-visible{outline:2px solid ${RED};outline-offset:2px}
.r2.port .r2-top{left:16px;right:4px;top:calc(2px + var(--sat))}.r2.port .r2-t{padding:0 10px}.r2.low .r2-top{top:0}.r2.low .r2-msg{top:calc(5px + var(--sat));max-width:calc(100% - 340px)} /* 橫拿放標題那一行：再往下就蓋到人的臉 */
.r2.low .r2-rule{padding:20px 22px 10px;width:min(640px,calc(100% - 60px));overflow:auto}.r2.low .r2-rule h2{font-size:18px;margin-bottom:2px}.r2.low .r2-rule .clip{display:none}.r2.low .r2-rule .rw{min-height:32px}.r2.low .r2-rule .dn{margin-top:4px;min-height:44px}
.r2.low .r2-rule :is(.sm){margin-top:0;display:grid;grid-template-columns:1fr 1fr;column-gap:26px}
@media (max-width:440px){.r2-rule .pk button{padding:0 6px;font-size:15px}.r2-rule .pk button[aria-pressed=true]::after{left:6px;right:6px}}
@media (max-width:380px){.r2-rule{padding-inline:16px}}
`;
