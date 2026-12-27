/* 動作：每個都是「從現在的樣子出發，各部位照自己的時間表」。先想一遍真人怎麼做，再分給身體、頭、手、手指，誰先動誰後動都寫在時間上：
   頭先看過去，身體跟著傾，手才到，手腕慢半拍，手指最後。收的時候倒過來，手先放、身體慢慢坐回去。
   回傳 {T 總長, b:{身體和頭：比平常多幾度}, L／R:hand([[毫秒, 手腕在哪, 手掌手指, 撞]]), e:[[毫秒, 做什麼]]}；沒寫到的部位自己回平常。
   A.me＝這個人的習慣（用 id 算的，固定），A.desk 桌面多高，A.T＝牌桌上真的牌（actor_table.js；房間裡、手機直拿的左右兩家沒有，就只比動作）。
   別的檔可以往 ACTS 加動作；舊寫法（一串 [毫秒, 姿勢]）actor.js 也收。 */
export const hand = l => { const o = {}; for(const [t, p, x, hit] of l){ if(p) ["x", "y", "z"].forEach((k, i) => (o[k] = o[k] || []).push([t, p[i], hit])); for(const k in x || {}) (o[k] = o[k] || []).push([t, x[k]]); } return o; };
const BODY = ["lean", "side", "turn", "push", "rise", "nod", "look", "tilt", "shrug"];
const body = l => { const r = {}; for(const [t, p, more] of l) for(const k of BODY){ const v = (p && p[k] || 0) + (more && more[k] || 0); if(p && k in p || more && k in more) (r[k] = r[k] || []).push([t, v]); } return r; };
const up = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z], mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k), cap = (v, a, b) => Math.min(b, Math.max(a, v));
/* 平常那隻手：放哪、手掌怎麼擺。動作的最後一格都是它 */
const home = (A, c) => [A.base[c + "x"], A.base[c + "y"], A.base[c + "z"]], calm = (A, c) => ({p:A.base[c + "p"], w:A.base[c + "w"], r:A.base[c + "r"], c:A.base[c + "c"], t:A.base[c + "t"], o:A.base[c + "o"]});
/* 自己那排牌：頂多高、離椅子多遠（沒有牌的地方就當桌上什麼都沒有） */
const rack = A => A.wall ? {top:A.wall.top, z:A.wall.d / A.wall.n.z} : {top:A.desk + .1, z:1.75}, zAt = (A, x) => A.wall ? (A.wall.d - A.wall.n.x * x) / A.wall.n.z : 1.75;
/* 手放在自己那排牌的頂上：手指彎多少、手掌斜多少，手腕就要高多少 */
const over = (A, s, p, c) => rack(A).top + Math.max(A.thick[s] + .03, A.drop(s, p, c) + .02);
/* 收手：從牌頂上面繞回來，不能直直穿過自己的牌 */
const back = (A, c, p, t0, t1) => { const h = home(A, c); return [[t0 + (t1 - t0) * .52, [p[0] + (h[0] - p[0]) * .55, Math.max(h[1] + .24, A.wall ? A.wall.top + .16 : 0), h[2] + (p[2] - h[2]) * .22], {p:14, f:0}], [t1, h, Object.assign(calm(A, c), {f:0})]]; };
/* 伸手：先抬到牌頂上面、往前伸，到了正上方才往下落（最後那一下才准碰牌）。直直伸過去，手指會從自己那排牌的背面穿出來 */
const over_ = (A, c, p, t, x) => { const h = home(A, c), y = Math.max(p[1] + .10, A.wall ? A.wall.top + .34 : 0); return [[t * .46, [h[0] + (p[0] - h[0]) * .5, y, Math.min(h[2], p[2]) - .02], {p:12, c:.06, f:0}], [t * .80, up(p, 0, .15, -.03), {p:x && x.p ? x.p - 10 : 26, f:0}]]; };
const soft = b => ({lean:b.lean * .65, side:b.side, turn:b.turn, push:b.push, rise:(b.rise || 0) * .65});
const eye = (p, k, ms) => A => A.eye(A.v(p), k, ms), mine = (A, x) => [x || 0, rack(A).top - .2, zAt(A, x || 0)];

export const ACTS = {
  /* 等別人的時候。每個人有一種比較常做 */
  idle:A => {
    const m = A.me, n = Math.random() < .5 ? m.idle : Math.floor(Math.random() * 4), s = Math.random() < .5 ? 1 : -1, k = m.m, r = home(A, "r"), l = home(A, "l");
    /* 看看旁邊那位 */
    if(n === 0) return {T:2100, b:body([[260, {look:s * 15 * k, tilt:s * 3, nod:2}], [1300, {look:s * 17 * k, tilt:s * 4, nod:3, turn:s * 3}], [2000, {}]])};
    /* 看自己的牌，頭從這頭看到那頭 */
    if(n === 1) return {T:2300, b:body([[300, {lean:3}], [1500, {lean:4}], [2200, {}]]), e:[[0, eye(mine(A, .9 * s), .75, 700)], [650, eye(mine(A, -.8 * s), .75, 800)]]};
    /* 伸一下肩膀 */
    if(n === 2) return {T:1900, b:body([[320, {shrug:.9, lean:-4, nod:-4}], [800, {shrug:1, lean:-5, tilt:s * 6, nod:-3}], [1150, {shrug:-.3, lean:1, tilt:s * 2, nod:3}], [1800, {}]])};
    /* 搓搓手 */
    const z = Math.min(l[2], r[2]) - .06, y = A.desk + .30; return {T:1900, b:body([[250, {lean:3, nod:3}], [1300, {lean:3, nod:2}]]), L:hand([[260, [.14, y, z], {w:62, p:4, r:55, c:.2}], [520, [.16, y, z + .07]], [780, [.13, y, z - .03]], [1040, [.16, y, z + .06]], [1700, l, calm(A, "l")]]), R:hand([[260, [-.14, y + .04, z], {w:62, p:4, r:55, c:.2}], [520, [-.13, y + .04, z - .05]], [780, [-.16, y + .04, z + .07]], [1040, [-.13, y + .04, z - .04]], [1700, r, calm(A, "r")]])};
  },

  /* 摸牌：眼睛先到牌牆，手跨過自己的牌去接，收回來的路上把牌立起來、看一眼，放到最右邊。
     牌桌上那張牌要 .36 秒才到定位，這裡慢一拍，放下去的聲音也跟著慢 */
  draw:(A, x) => {
    const r = home(A, "r"), T = A.T, top = rack(A).top; if(!T || x.id === undefined){ const a = [-.55, top + .42, 1.75]; return {T:1000, b:body([[60, {lean:9, turn:4}], [260, {lean:10, turn:4}], [900, {}]]), R:hand([[230, a, {p:18, w:0, c:.1}], [290, null, {c:.6, t:.6}], [470, up(a, -.2, .1, -.5), {p:30}], [620, null, {c:.2, t:.1}], [940, r, calm(A, "r")]]), e:[[0, eye([-.3, A.desk, 3.6], .5, 260)], [300, eye(mine(A, -.8), .5, 420)]]}; }
    const P = T.here(x.id), G = T.goal(x.id), a = T.reach("Right", T.grip("Right", P, T.quat(x.id), {p:16, w:-4, r:0}, top + .34)), c = T.reach("Right", T.grip("Right", G, T.goalQ(x.id), {p:36, w:2, r:0}));
    /* 右家新摸的牌放在離我最遠的那一頭：照平常那樣趴過去，大頭剛好擋在手前面，那半秒看不出他在做什麼。他改成坐著、轉肩膀伸手 */
    if(T.rig.r === 1) c.b = {...c.b, lean:c.b.lean * .3, push:0, turn:c.b.turn + 6};
    const t1 = a.miss > 0 ? 235 : 255, t2 = t1 + 225, via = [mid(r, a.w, .45)[0], top + .50, Math.min(a.w[2], r[2] + .5)];
    return {q:1, T:t2 + 560, b:body([[30, a.b], [t1, a.b, {shrug:.1}], [t1 + 90, c.b, {lean:-2}], [t2 + 60, c.b], [t2 + 470, {lean:0, side:0, turn:0, push:0, shrug:0}]]),
      R:hand([[135, via, {p:6, c:.02, t:-.1, f:1}], [t1, a.w, {p:16, w:-4, r:0, c:.14, t:.05, o:.2}], [t1 + 50, null, {c:.5, t:.55}], [(t1 + t2) / 2, up(mid(a.w, c.w, .5), .12, .40, -.12), {p:22}], [t2, c.w, {p:36, w:2, r:0, c:.5, t:.5}], [t2 + 90, null, {c:.08, t:-.05}], [t2 + 130, up(c.w, .06, .20, -.05), {f:1}], ...back(A, "r", c.w, t2 + 130, t2 + 520)]),
      e:[[0, eye(P, .62, t1 - 20)], [0, () => T.take(x.id, "Right", a.miss > 0 ? {delay:30, ms:t1 - 10, arc:.5} : {delay:t1 - 25, ms:45, arc:0})], [t1, () => T.touch("grab", .8)], [t1 + 15, () => T.turn(x.id, T.goalQ(x.id), t2 - t1 - 40)], [t1 + 30, eye(G, .6, 500)], [t2 - 60, () => T.put(x.id, 130, {ease:"in", end:() => T.touch("stand", .8)})]]};
  },

  /* ⚠️ 下面每一個「放開」都排在手停下來之前幾十毫秒：等手停了才放，牌會在半空頓一格再走 */
  /* 出牌：從牌排裡抽一張（牌背都一樣，抽手搆得到的那一格），往前一送，牌自己滑出去落在河裡。
     手臂沒有牌那麼長，伸不到河，所以是「丟」不是「放」。丟完手回來把那排牌推攏 */
  discard:(A, x) => {
    const r = home(A, "r"), T = A.T, top = rack(A).top; if(!T || x.id === undefined){ const a = [-.5, top + .3, 1.35], b = [-.25, top + .5, 2.3]; return {T:1100, b:body([[50, {lean:6}], [230, {lean:17, turn:5, push:.1}], [380, {lean:15, turn:5, push:.08}], [980, {}]]), R:hand([[150, a, {p:38, w:4, c:.6, t:.6}], [240, up(a, .05, .5, .2)], [340, b, {p:12, c:.6}], [385, null, {c:-.15, t:-.1}], [460, up(b, .02, -.16, .1)], [1000, r, calm(A, "r")]]), e:[[0, eye([0, A.desk, 4.5], .5, 700)]]}; }
    const s = T.pick(x.id, x.drawn), G = T.goal(x.id), g = T.reach("Right", T.grip("Right", s.at, s.q, {p:38, w:2, r:0})), t1 = s.held ? 30 : s.far ? 290 : 270;
    const out = T.reach("Right", [cap(G[0] * .34 - .25, -.9, .45), Math.max(top + .34, A.desk + .62), zAt(A, 0) + .62]), t2 = t1 + 195, t3 = Math.max(t2 + 125, T.ms(432)), e0 = T.reach("Right", T.end(1)), e1 = T.reach("Right", up(T.end(1), .38, 0, .02)), t4 = t3 + 190;
    return {q:1, T:t4 + 640, b:body([[30, g.b], [t1 + 20, out.b, {lean:2 + 2 * A.me.m, turn:5}], [t2 + 40, out.b, {lean:3, turn:6}], [t3 + 60, e0.b, {lean:2}], [t4 + 170, e0.b], [t4 + 560, {lean:0, side:0, turn:0, push:0}]]),
      R:hand([...(s.held ? [] : [...over_(A, "r", g.w, t1, {p:38}), [t1, g.w, {p:38, w:2, r:0, c:.22, t:.1, f:1}], [t1 + 40, null, {c:.5, t:.55}]]), [t1 + 85, up(mid(s.held ? A.v2(A.hand("Right")) : g.w, out.w, .32), -.03, .36, -.05), {p:46}], [t2, out.w, {p:4, w:6, r:0, c:.35, t:.4}], [t2 + 25, null, {c:-.2, t:-.2}], [t2 + 95, up(out.w, .05, -.16, .13), {p:22}], [t4 - 40, up(e0.w, -.04, .02, 0), {p:12, w:20, r:8, c:.1, t:0}], [t4 + 150, e1.w, {p:14, w:16, f:1}], ...back(A, "r", e1.w, t4 + 170, t4 + 600)]),
      e:[[0, eye(s.at, .55, t1 + 40)], ...(s.held ? [] : [[Math.max(0, t1 - 40), () => T.take(x.id, "Right", {ms:55})], [t1, () => T.touch("grab", .5)]]), [t1 + 60, () => T.turn(x.id, T.goalQ(x.id), 150)], [t1 + 70, eye(G, .6, 520)], [t2 - 55, () => T.toss(x.id, t3 - t2 + 55, .55, () => T.land(x.id, "discard", 1, .035, 1.9))], [t4 - 35, () => T.close(175)]], end:() => T.close(110)};
  },

  /* 補花：摸到花直接往左手邊放，馬上要再摸一張，所以很短 */
  flower:(A, x) => {
    const T = A.T; if(!T || x.id === undefined) return ACTS.draw(A, {}); const s = T.pick(x.id, true, true), G = T.goal(x.id), t1 = s.held ? 20 : 220, g = T.reach("Right", T.grip("Right", s.at, s.q, {p:36, w:2, r:0})), out = T.reach("Right", [cap(G[0] * .5, -.2, .9), rack(A).top + .40, zAt(A, .4) + .35]), t2 = t1 + 150;
    return {q:1, T:t2 + 700, b:body([[30, out.b, {turn:6}], [t2 + 60, out.b, {turn:8}], [t2 + 560, {lean:0, side:0, turn:0, push:0}]]), R:hand([...(s.held ? [] : [...over_(A, "r", g.w, t1, {p:36}), [t1, g.w, {p:36, c:.45, t:.5, f:1}]]), [t2, out.w, {p:12, w:30, c:.35, t:.4, f:1}], [t2 + 25, null, {c:-.15, t:-.1}], [t2 + 100, up(out.w, .1, -.12, .08)], ...back(A, "r", out.w, t2 + 120, t2 + 620)]),
      e:[[0, eye(G, .6, 520)], ...(s.held ? [] : [[t1 - 40, () => T.take(x.id, "Right", {ms:50})]]), [t1 + 10, () => T.turn(x.id, T.goalQ(x.id), 130)], [t2 - 45, () => T.toss(x.id, Math.min(330, 155 + 34 * Math.hypot(G[0] - out.w[0], G[2] - out.w[2])), .3, () => T.land(x.id, "place", .8, .02, 1.5))]]};
  },

  /* 喊出來的那一刻：看那張牌、手抬起來。接著就是 call，兩段中間不停 */
  ready:(A, x) => { const r = home(A, "r"), top = rack(A).top; return {q:1, T:700, b:body([[40, {lean:-3, nod:-3, shrug:.7}], [260, {lean:-4, nod:-4, shrug:.8}]]), R:hand([[190, [r[0] - .25, top + .55, r[2] - .1], {p:-22, w:4, r:0, c:.05, t:0, o:.3}], [440, [r[0] - .30, top + .66, r[2] - .12], {p:-30}]]), e:x.at ? [[0, eye(x.at, .6, 500)]] : []}; },
  /* 碰、吃、槓：牌聚到手掌下面，一起拍下去，停一下，再推到自己右手邊 */
  call:(A, x) => {
    const r = home(A, "r"), T = A.T, top = rack(A).top; if(!T || !x.ids){ const a = [-.55, top + .16, zAt(A, 0) + .35], h = up(a, -.15, .95, -.75); return {T:1150, b:body([[80, {lean:-4, shrug:.8, nod:-4}], [250, {lean:14, shrug:0, nod:5, push:.08}], [520, {lean:12, nod:2, push:.06}], [1050, {}]]), R:hand([[170, h, {p:-28, w:4, r:0, c:.05, o:.5}], [230, up(h, .02, .06, .05)], [330, a, {p:8, c:-.1, o:.1}, 1], [560, a], [1060, r, calm(A, "r")]]), e:[[0, eye([0, A.desk, 4], .4, 500)]]}; }
    const p = T.gather(x.ids), t1 = p.hit, ha = {p:12, w:6, r:0}, hb = {p:12, w:-10, r:0}, c = T.reach("Right", T.palm("Right", p.at, ha)), f = T.reach("Right", T.palm("Right", p.to, hb)), h = up(c.w, .10, .62, -.30), t2 = t1 + 85, t3 = t2 + 210;
    return {q:1, T:t3 + 560, b:body([[0, {lean:-4, shrug:.8, nod:-4}], [t1 - 130, c.b, {shrug:.3}], [t1, c.b, {lean:3, shrug:-.2, nod:4}], [t2, c.b, {lean:2, nod:2}], [t3, f.b, {nod:0}], [t3 + 480, {lean:0, side:0, turn:0, push:0, nod:0}]]),
      R:hand([[t1 - 105, h, {p:-26, w:6, r:0, c:.0, t:-.1, o:.1, f:1}], [t1, c.w, {...ha, c:-.12, t:-.1}, 1], [t2, c.w, {p:ha.p}], [t3, f.w, {...hb, c:-.05}], [t3 + 60, up(f.w, .03, .14, -.05), {f:1}], ...back(A, "r", f.w, t3 + 80, t3 + 520)]),
      e:[[0, eye(p.at, .4, t1 + 260)], [0, () => p.lift(t1 - 75)], [t1 - 75, () => p.slam(75)], [t1, () => { T.land(x.ids[1], "place", 1, .05, 3); T.play("slam", .55); }], [t2, () => p.push(t3 - t2)], [t3, () => T.touch("clack", .8)]], end:() => p.done()};
  },

  /* 理牌：抽一張出來，越過旁邊幾張，插到另一格，兩手再從兩邊推齊 */
  sort:(A, x) => {
    const T = A.T, r = home(A, "r"), l = home(A, "l"), top = rack(A).top, s = T ? T.shuffle() : null, H = {p:38, w:2, r:0, f:1}, y = over(A, "Right", 14, .1), aw = s ? T.reach("Right", T.grip("Right", s.a, s.q, H)) : {w:[-.95, y, zAt(A, -.95) - .12], b:{lean:6, side:-3}}, bw = s ? T.reach("Right", T.grip("Right", s.b, s.q, H)) : {w:[-.2, y, zAt(A, -.2) - .12], b:{lean:6}}, lx = cap(s ? Math.max(s.a[0], s.b[0]) + .75 : .7, .35, 1.05), lw = T ? T.reach("Left", [lx, y, zAt(A, lx) - .16]) : {w:[lx, y, zAt(A, lx) - .16]};
    const sqL = [lw.w[0] + .25, y, zAt(A, lw.w[0] + .25) - .14], sqR = [cap(aw.w[0] - .3, -1.35, -.7), y, 0]; sqR[2] = zAt(A, sqR[0]) - .14;
    return {T:2050, b:body([[120, soft(aw.b)], [420, soft(aw.b)], [640, soft(bw.b)], [1100, soft(bw.b)], [1450, {lean:4, side:0, turn:0, push:0}], [1950, {lean:0}]]),
      R:hand([...over_(A, "r", aw.w, 310, H).map(([t, p, x]) => [t, p, {...x, w:2, r:0, t:0}]), [310, aw.w, H], [355, null, {c:.5, t:.55}], [490, up(aw.w, .04, .38, -.04), {p:44}], [750, up(bw.w, -.03, .36, -.03), {p:40}], [900, bw.w, H], [985, null, {c:.06, t:0}], [1050, up(bw.w, -.05, .16, -.06)], [1230, up(sqR, -.12, .02, 0), {p:14, w:24, r:10, c:.1}], [1420, up(sqR, .06, 0, .02), {w:30, f:1}], ...back(A, "r", sqR, 1440, 1900)]),
      L:hand([[250, up(mid(l, lw.w, .5), 0, .34, 0), {p:8, c:.08, f:0}], [420, up(lw.w, .03, .10, -.05), {p:14, w:14, r:6, c:.1, f:0}], [540, lw.w, {f:1}], [760, up(lw.w, .10, 0, 0)], [1050, up(lw.w, .10, .04, -.03)], [1230, up(sqL, .12, .02, 0), {p:14, w:24, r:10, c:.1}], [1420, up(sqL, -.06, 0, .02), {w:30, f:1}], ...back(A, "l", sqL, 1440, 1900)]),
      e:[[0, eye(s ? s.a : mine(A, -.6), .5, 640)], [560, eye(s ? s.b : mine(A, 0), .5, 900)], ...(s ? [[290, () => s.take()], [355, () => T.play("grab", .35)], [480, () => s.shift(220)], [905, () => s.put(80)], [985, () => T.play("stand", .5)], [1420, () => T.play("stand", .3)]] : [])], end:() => s && s.done()};
  },

  /* 想：每個人想事情的樣子不一樣。都在三秒以內 */
  think:(A, x) => {
    const n = x.kind === undefined ? (Math.random() < .7 ? A.me.think : Math.floor(Math.random() * 3)) : x.kind, r = home(A, "r"), l = home(A, "l"), top = rack(A).top, m = A.me.side;
    /* 手托下巴，頭靠過去一點；手貼著下巴走，頭怎麼動都不會分開 */
    if(n === 0){ const [c, s, h, o] = m > 0 ? ["l", "L", l, "R"] : ["r", "R", r, "L"], sg = m, q = o === "R" ? r : l; return {T:2700, b:body([[200, {lean:7, nod:4}], [520, {lean:9, nod:5, tilt:-sg * 5, look:-sg * 4}], [1500, {lean:9, nod:6, tilt:-sg * 6, look:sg * 5}], [2100, {lean:8, nod:3, tilt:-sg * 4, look:sg * 2}], [2600, {}]]),
      [s]:hand([[260, [h[0] + sg * .04, A.desk + .75, h[2] - .30], {p:-40, w:30, r:50, h:.15, o:-.3}], [500, null, {p:-72, w:34, r:96, c:.55, t:.2, h:1}], [2050, null, {p:-72, w:34, r:96, h:1}], [2200, null, {h:.3, p:-40}], [2560, h, Object.assign(calm(A, c), {h:0})]]),
      [o]:hand([[500, [q[0] * .5, q[1] + .05, q[2] - .04], {w:58}], [2100, null, {w:58}], [2600, q, calm(A, o === "R" ? "r" : "l")]]), e:[[500, eye(mine(A, -.5), .45, 700)], [1300, eye(mine(A, .6), .45, 700)]]}; }
    /* 手指一根一根敲臉頰。原本敲的是桌面：手在自己那排牌後面，從對面看等於沒動 */
    if(n === 1){ const [c, s, h] = m > 0 ? ["l", "L", l] : ["r", "R", r]; return {T:2700, b:body([[220, {lean:4, nod:-2}], [540, {lean:6, tilt:-m * 5, nod:-3}], [1500, {lean:7, tilt:-m * 7, nod:1}], [2150, {lean:5, tilt:-m * 3, nod:1}], [2600, {}]]),
      [s]:hand([[260, [h[0] + m * .04, A.desk + .75, h[2] - .30], {p:-40, w:30, r:50, h:.15, o:-.3}], [500, null, {p:-72, w:34, r:96, c:.34, t:.2, h:1, k:0}], [680, null, {k:1}], [1850, null, {k:1}], [2020, null, {p:-72, w:34, r:96, h:1, k:0}], [2180, null, {h:.3, p:-40}], [2560, h, Object.assign(calm(A, c), {h:0})]]), e:[[60, eye(mine(A, .8 * m), .6, 900)], [1050, eye(mine(A, -.6 * m), .6, 800)]]}; }
    /* 手懸在牌上猶豫：伸向一張、停、換另一張、又收回來 */
    const y = over(A, "Right", 24, .3) + .07, a = [-.35, y, zAt(A, -.35) - .15], b = [-.95, y, zAt(A, -.95) - .15]; return {T:2500, b:body([[240, {lean:6, nod:3}], [1900, {lean:6, nod:3, tilt:3}], [2400, {}]]), R:hand([[380, a, {p:24, w:4, r:0, c:.18, t:.2, f:1}], [560, up(a, 0, -.06, .02), {c:.3}], [760, up(a, -.02, .06, 0)], [1120, b, {c:.18}], [1320, up(b, 0, -.06, .02), {c:.3}], [1620, up(b, .02, .09, -.04), {c:.16}], [1800, up(b, .06, .07, -.06), {f:1}], ...back(A, "r", b, 1820, 2380)]), e:[[0, eye(mine(A, -.35), .65, 900)], [860, eye(mine(A, -.95), .65, 1000)]]};
  },

  /* 胡：先把自己的牌從中間往兩邊推倒（跟著牌桌倒牌的時間），再往後一靠、握拳。頭不能抬高，畫面上面就是頭頂 */
  hu:(A, x) => {
    const T = A.T, r = home(A, "r"), l = home(A, "l"), n = x.kind === undefined ? A.me.hu : x.kind, top = rack(A).top, t0 = T && x.table ? T.ms(380) : 330, tile = !!A.wall, y = A.desk, e = [], far = 1.25, wide = (s, x) => { const p = [x, top + .22, zAt(A, x) - .10]; return T ? T.reach(s, p).w : p; }, k = .9 + A.me.m * .1;
    const open = tile ? {L:[[t0 - 150, [.20, top + .34, zAt(A, .2) - .34], {p:10, w:4, r:0, c:.05, t:0}], [t0, [.22, over(A, "Left", 14, 0), zAt(A, .22) - .30], {p:14, c:-.05, f:1}], [t0 + 210, wide("Left", far), {p:22, w:-14}]], R:[[t0 - 150, [-.20, top + .34, zAt(A, -.2) - .34], {p:10, w:4, r:0, c:.05, t:0}], [t0, [-.22, over(A, "Right", 14, 0), zAt(A, -.22) - .30], {p:14, c:-.05, f:1}], [t0 + 210, wide("Right", -far), {p:22, w:-14}]]} : {L:[], R:[]}, t1 = tile ? t0 + 270 : 60;
    const lead = tile ? [[60, {lean:4, nod:2}], [t0, {lean:11, nod:5, push:.06}], [t0 + 170, {lean:14, nod:4, push:.10}]] : [];
    /* 拳頭舉多高照各人的肩膀和手臂長短算：寫死高度，手短的人手肘會被整個拉起來 */
    const N = A.reach(), at = (s, x, h, z) => { const j = A.at(s > 0 ? "LeftUpperArm" : "RightUpperArm"); return [j.x + s * x * N, (A.shY || j.y) + h * k * N, .1 + z * N]; }, T1 = t1 + 2150;
    /* 拳頭：手心朝自己，正面看到的是手背和指節。朝外像投降，側著像爪子。
       先把手收到胸前、握緊，再往上衝，然後「耶！」往下拉：拉下來那一下最快、當場煞住。
       G＝還握著：最後一個定住的地方要再寫一次，不寫的話拳頭會從頭到尾慢慢鬆開 */
    const F = {p:-72, w:4, r:150, c:1, t:1.1, f:1, o:.1}, G = p => ({p, w:4, r:150, c:1, t:1.1, f:1}), pump = (s, t, x, hi, lo, g) => [[t + 75, at(s, x * .8, lo - .02, .46), {...F, p:-44}], [t + 245, at(s, x, hi, .56), {p:-80}], [t + 330, at(s, x, hi + .03, .56), {p:-82}], [t + 440, at(s, x * .8, lo, .40), {p:-56}], ...(g ? [[t + 620, at(s, x, hi * g, .55), {p:-78}], [t + 690, at(s, x, hi * g + .02, .55)], [t + 800, at(s, x * .8, lo, .40), {p:-56}]] : [])];
    /* 身子：先往前縮一下，整個人往椅背彈出去，拉拳的時候跟著點下來。B＝這個位置最多能靠多少（頭頂不能出畫面）*/
    const B = T ? T.back(21 * k) : 21 * k, sh = B * .006, hop = (t, a, l) => [[t + 40, {lean:5, nod:5, shrug:-.2, push:0, rise:-.05}], [t + 250, {lean:-B * a, nod:-7 * a, shrug:1, push:sh * a, rise:.02, ...l[0]}], [t + 440, {lean:-B * a * .25, nod:8 * a, shrug:-.4, push:0, rise:-.05, ...l[1]}]], sit = (t, l) => [[t, {lean:-B * .72, nod:-3, shrug:.3, push:sh * .7, rise:0, ...l}], [t + 520, {lean:-B * .6, nod:-1, shrug:0, push:sh * .6, ...l}], [T1 - 100, {}]];
    /* 一：右拳衝上去、往下一拉，左拳夾在胸前一起使力 */
    if(n === 0) return {T:T1, b:body([...lead, ...hop(t1, 1, [{turn:-9, side:-4, tilt:-3}, {turn:5, side:4, tilt:3}]), ...hop(t1 + 370, .7, [{turn:-7, side:-3}, {turn:3, side:3}]).slice(1), ...sit(t1 + 1080, {turn:-3, side:0, tilt:-3})]), R:hand([...open.R, ...pump(-1, t1, .34, .50, -.04, .84), [t1 + 1080, at(-1, .20, .06, .48), {p:-72}], [t1 + 1560, at(-1, .20, .03, .48), G(-70)], [T1 - 180, r, Object.assign(calm(A, "r"), {f:0})]]), L:hand([...open.L, [t1 + 90, at(1, .12, -.12, .44), F], [t1 + 260, at(1, .16, .02, .46), {p:-74}], [t1 + 450, at(1, .10, -.18, .40), {p:-56}], [t1 + 640, at(1, .14, -.02, .45), {p:-72}], [t1 + 810, at(1, .10, -.18, .40), {p:-58}], [t1 + 1480, at(1, .11, -.14, .44), G(-66)], [T1 - 150, l, Object.assign(calm(A, "l"), {f:0})]]), e};
    /* 二：兩拳一起舉到臉旁邊，整個人往後彈，再一起往下拉 */
    if(n === 1) return {T:T1, b:body([...lead, ...hop(t1, 1, [{tilt:4}, {tilt:-4}]), ...hop(t1 + 370, .7, [{tilt:-4}, {tilt:3}]).slice(1), ...sit(t1 + 1080, {tilt:3})]), R:hand([...open.R, ...pump(-1, t1, .36, .50, -.04, .8), [t1 + 1080, at(-1, .22, .06, .50), {p:-74}], [t1 + 1540, at(-1, .21, .02, .50), G(-70)], [T1 - 200, r, Object.assign(calm(A, "r"), {f:0})]]), L:hand([...open.L, ...pump(1, t1 + 25, .36, .47, -.05, .8), [t1 + 1100, at(1, .22, .05, .50), {p:-74}], [t1 + 1570, at(1, .21, .01, .50), G(-70)], [T1 - 160, l, Object.assign(calm(A, "l"), {f:0})]]), e};
    /* 三：左手先拍一下桌子，右拳舉過肩膀，往後靠著、得意地停住，晃兩下 */
    return {T:T1, b:body([...lead, [t1 + 110, {lean:-2, nod:-3, shrug:.6, push:0}], [t1 + 280, {lean:6, nod:7, side:3, shrug:-.2}], [t1 + 540, {lean:-B, nod:-6, side:-5, turn:-7, tilt:-4, shrug:.8, push:sh}], [t1 + 760, {lean:-B * .8, nod:-3, side:-4, turn:-6, tilt:-5, shrug:.3, push:sh * .8}], [t1 + 960, {nod:3, tilt:-3}], [t1 + 1160, {nod:-3, tilt:-5}], [t1 + 1560, {lean:-B * .7, nod:-1, side:-3, turn:-4, tilt:-4, push:sh * .7}], [T1 - 100, {}]]), R:hand([...open.R, [t1 + 290, at(-1, .22, -.10, .42), {...F, p:-50}], [t1 + 530, at(-1, .36, .55, .54), {p:-82}], [t1 + 650, at(-1, .36, .48, .54), {p:-76}], [t1 + 960, at(-1, .36, .42, .54), {p:-70}], [t1 + 1160, at(-1, .37, .50, .54), {p:-80}], [t1 + 1520, at(-1, .34, .42, .54), G(-76)], [T1 - 170, r, Object.assign(calm(A, "r"), {f:0})]]), L:hand([...open.L, [t1 + 150, up(l, .14, .52, -.05), {p:-18, c:.02, w:20, r:4, f:1}], [t1 + 270, up(l, .14, 0, .02), {p:4, c:-.06}, 1], [t1 + 900, up(l, .14, 0, .02)], [t1 + 1650, l, Object.assign(calm(A, "l"), {f:0})]]), e:[[t1 + 270, () => A.T && A.T.play("place", .7)]]};
  },

  /* 輸：先看是誰，吸一口氣、肩膀垮下來，然後就算了，不演苦情。x.hold＝垮著多坐幾毫秒：牌桌上要撐到結算出來，不然一秒半就坐回去笑，像沒輸 */
  lose:(A, x) => {
    const H = x.hold || 0, stay = (at, p) => H ? [[at, p], [at + H * .3, {...p, look:(p.look || 0) * .4, nod:(p.nod || 0) + 2}], [at + H * .62, {...p, tilt:(p.tilt || 0) * .5}], [at + H, p]] : [], n = x.kind === undefined ? A.me.lose : x.kind, r = home(A, "r"), l = home(A, "l"), t = x.wait || 0, e = x.at ? [[t, eye(x.at, .55, 520)]] : [], s = A.me.side, m = .85 + A.me.m * .15;
    /* 一：兩手一攤，頭歪一邊：「好吧」 */
    if(n === 0) return {T:t + 1850 + H, b:body([[t, {}], [t + 330, {shrug:1.1, lean:-3, nod:-3}], [t + 620, {shrug:.9, lean:-2, nod:3, tilt:s * 9 * m, look:s * 8}], [t + 900, {shrug:.6, lean:0, nod:4, tilt:s * 9 * m, look:s * 7}], [t + 1200, {shrug:-.5, lean:4, nod:7, tilt:s * 4, look:s * 3}], ...stay(t + 1560, {shrug:-1, lean:12, nod:25, tilt:s * 7, look:s * 16}), [t + 1780 + H, {}]]), R:hand([[t + 180, r, calm(A, "r")], [t + 520, up(r, -.38, .56, .00), {r:135, w:-24, p:-6, c:.12, t:0, f:1}], [t + 900, up(r, -.40, .50, .02), {r:135, w:-24, c:.18}], [t + 1500, r, Object.assign(calm(A, "r"), {f:0})]]), L:hand([[t + 220, l, calm(A, "l")], [t + 560, up(l, .38, .54, .00), {r:135, w:-24, p:-6, c:.12, t:0, f:1}], [t + 930, up(l, .40, .48, .02), {r:135, w:-24, c:.18}], [t + 1540, l, Object.assign(calm(A, "l"), {f:0})]]), e};
    /* 二：整個人往椅背一倒，手從桌上滑下來，臉撇開吐一口氣 */
    if(n === 1) return {T:t + 1950 + H, b:body([[t, {}], [t + 280, {shrug:.9, lean:4}], [t + 640, {shrug:-.8, lean:-20 * m, nod:-6, push:-.16, rise:-.10, look:s * 8}], [t + 980, {shrug:-1, lean:-21 * m, nod:10, look:-s * 22, tilt:-s * 9, push:-.18, rise:-.15}], [t + 1340, {shrug:-.6, lean:-14 * m, nod:7, look:-s * 14, tilt:-s * 5, push:-.12, rise:-.08}], ...stay(t + 1500, {shrug:-1, lean:-15 * m, nod:18, look:-s * 25, tilt:-s * 9, push:-.14, rise:-.12}), [t + 1880 + H, {}]]), R:hand([[t + 240, r, calm(A, "r")], [t + 660, up(r, -.16, .02, -.36), {w:10, c:.2}], [t + 1300, up(r, -.16, .02, -.34)], ...(H ? [[t + 1300 + H, up(r, -.16, .02, -.34)]] : []), [t + 1800 + H, r, calm(A, "r")]]), L:hand([[t + 240, l, calm(A, "l")], [t + 690, up(l, .16, .02, -.36), {w:10, c:.2}], [t + 1300, up(l, .16, .02, -.34)], ...(H ? [[t + 1300 + H, up(l, .16, .02, -.34)]] : []), [t + 1800 + H, l, calm(A, "l")]]), e};
    /* 三：頭一垂、肩膀一垮，搖兩下，手往桌上一拍：「算了」 */
    return {T:t + 1900 + H, b:body([[t, {}], [t + 260, {shrug:.8, lean:-2, nod:-4}], [t + 560, {shrug:-1, lean:15 * m, nod:24 * m, look:0, rise:-.08}], [t + 740, {nod:22, look:-15}], [t + 920, {nod:21, look:15}], [t + 1100, {shrug:-.8, lean:13, nod:18, look:-7, rise:-.07}], [t + 1330, H ? {shrug:-1, lean:14, nod:26, look:-10, rise:-.08} : {shrug:-.3, lean:6, nod:8, look:0, rise:0}], ...stay(t + 1520, {shrug:-1, lean:15, nod:27, look:-12, rise:-.08}), [t + 1820 + H, {}]]), R:hand([[t + 420, r, calm(A, "r")], [t + 690, up(r, -.12, .42, .04), {p:-14, w:14, c:.02, f:1}], [t + 810, up(r, -.10, 0, .02), {p:4, c:-.05}, 1], [t + 1250, up(r, -.10, 0, .02)], [t + 1750, r, Object.assign(calm(A, "r"), {f:0})]]), e:[...e, [t + 810, () => A.T && A.T.play("place", .35)]]};
  },

  /* 對別人講話：手掌往那邊一攤，說兩句點兩下頭 */
  talk:(A, x) => { const y = x.to || 0, s = y >= 0 ? 1 : -1, r = home(A, "r"), a = [-.45 + s * .12, A.desk + .85, 1.45]; return {T:1750, b:body([[160, {turn:y * .3, look:y * .5, lean:4, nod:-3}], [420, {turn:y * .35, look:y * .5, lean:6, nod:3}], [660, {nod:-2, lean:5, turn:y * .35, look:y * .5}], [900, {nod:3, lean:6}], [1200, {nod:-1, turn:y * .3, look:y * .45, lean:5}], [1700, {turn:0, look:0, lean:0, nod:0}]]), R:hand([[270, a, {p:-8, w:0, r:110, c:.1, t:-.1}], [480, up(a, .02, -.14, .12), {p:6}], [700, up(a, 0, .02, .04), {p:-6}], [920, up(a, .02, -.12, .12), {p:6}], [1180, up(a, 0, -.05, .04), {p:0}], [1650, r, calm(A, "r")]])}; }
};
