/* 表情動作的身體怎麼動：八個，加進 actor_acts.js 的 ACTS，寫法跟那邊一樣（軌道、相對平常的角度）。道具在 emote_props.js，誰來叫、從哪裡冒出來在 show_emote.js。
   每一個都是「吸一口氣 → 使出來 → 定住讓人看懂 → 收」。好笑的地方在定住那一下和收得太快，所以停的時間寫得比真人長。
   大頭公仔的頭比身體寬，手要繞著頭走：頭多寬、鼻子嘴巴在哪從模型量（shape），頭低下去、仰起來之後那一點在哪用算的（on）。
   A.fx＝這一次表演用的東西（show_emote.js 給）：sound／jolt 聲音和震桌子、finger／incense…拿道具、side＝只用一隻手的動作用哪一隻（1 左 -1 右）、low＝自己那一位：身體站在牌後面，低於 low 的地方被自己的牌擋住 */
import * as THREE from "three";
import { ACTS, hand } from "./actor_acts.js";
const V = (x, y, z) => new THREE.Vector3(x, y, z), deg = Math.PI / 180, arr = v => [v.x, v.y, v.z], up = (p, x, y, z) => [p[0] + x, p[1] + y, p[2] + z], mid = (a, b, k) => a.map((v, i) => v + (b[i] - v) * k);
const KEY = ["lean", "side", "turn", "push", "rise", "nod", "look", "tilt", "shrug"];
const body = l => { const r = {}; for(const [t, p] of l) for(const k of KEY) if(p && k in p) (r[k] = r[k] || []).push([t, p[k]]); return r; };
/* 用哪一隻手：由 show_emote.js 挑（看得到、伸出去不會跑出畫面的那一隻） */
const near = A => A.fx.side > 0 ? ["L", "l", 1] : ["R", "r", -1];
const home = (A, c) => [A.base[c + "x"], A.base[c + "y"], A.base[c + "z"]], rest = (A, c) => ({p:A.base[c + "p"], w:A.base[c + "w"], r:A.base[c + "r"], c:A.base[c + "c"], t:A.base[c + "t"], o:A.base[c + "o"], f:0});

/* 頭的形狀（以脖子那根骨頭為原點、正面朝 +z）：W 半寬、T 頭頂、F 臉最前面、N 鼻頭、M 嘴、E 眼睛、rim 臉的正面一整片 */
const known = new WeakMap();
export function shape(A){
  if(known.has(A)) return known.get(A); let mesh = null; A.root.traverse(n => { if(n.isSkinnedMesh) mesh = mesh || n; }); A.settle();
  const hi = mesh.skeleton.bones.indexOf(A.B.Head), si = mesh.geometry.attributes.skinIndex, sw = mesh.geometry.attributes.skinWeight, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(A.cur.nod * deg, (A.cur.turn + A.cur.look) * deg, A.cur.tilt * deg, "YXZ")).invert(), h = A.at("Head"), v = V(), P = [];
  for(let i = 0; i < si.count; i += 4) if(sw.getX(i) > .6 && si.getX(i) === hi) P.push(A.root.worldToLocal(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)).sub(h).applyQuaternion(q).clone());
  const T = Math.max(.6, ...P.filter(p => Math.abs(p.x) < .3).map(p => p.y)), ch = A.chin.y, mx = l => l.length ? l.sort((a, b) => a - b)[Math.floor(l.length * .97)] : .7, W = mx(P.filter(p => p.y > T * .25 && p.y < T * .6).map(p => Math.abs(p.x)));
  let N = V(0, ch + .5, .6); for(const p of P) if(Math.abs(p.x) < .09 && p.y > ch + .16 && p.y < ch + (T - ch) * .46 && p.z > N.z) N = p.clone(); N.x = 0;
  const front = (x, y) => Math.max(.3, ...P.filter(p => Math.abs(p.x - x) < .1 && Math.abs(p.y - y) < .1).map(p => p.z)), my = ch + (N.y - ch) * .52, ey = N.y + (N.y - ch) * .72, s = {W, T, N, F:N.z, M:V(0, my, front(0, my)), E:V(W * .42, ey, front(W * .42, ey)), chin:A.chin, rim:[]}; for(let y = ch; y < T * .95; y += .16) for(const x of [-.36, 0, .36]) s.rim.push(V(x, y, front(x, y))); known.set(A, s); return s;
}
/* 身體擺成 p 的時候，頭上那一點 v 跑到哪（root 座標） */
export function on(A, p, v){ A.crown({lean:p.lean || 0, push:p.push || 0, rise:p.rise || 0, nod:p.nod || 0}); const b = A.base; return V(v.x, v.y, v.z).applyEuler(new THREE.Euler((b.nod + (p.nod || 0)) * deg, (b.turn + b.look + (p.turn || 0) + (p.look || 0)) * deg, (b.tilt + (p.tilt || 0)) * deg, "YXZ")).add(A.at("Head")); }
const sh = (A, s) => A.body(s > 0 ? "Left" : "Right", V(0, 1.2, .5)).sh;
/* 從肩膀算的位置：x 往外、y 往上、z 往前，單位是手臂長。每個人手長不一樣，寫死會被拉直 */
const from = (A, s, x, y, z) => { const j = sh(A, s), n = A.reach(); return [j.x + s * x * n, j.y + y * n, j.z + z * n]; };
const both = f => ({L:hand(f(1, "l", 0)), R:hand(f(-1, "r", 1))});
const desk = A => A.desk + .10, flat = (A, on) => { if(A.fingers) for(const s of ["Left", "Right"]) A.fingers.to(s, on ? "攤平" : null, 1, 180); };

/* 中指有兩種：hand 自己的手、foam 掏出一隻比頭還大的泡棉手。手指沒有分開的人（A.fingers 是 null）一律泡棉手 */
export const FINGER = "hand";
/* 中指：一隻手握拳舉到你面前，另一隻手在旁邊搖把手。搖一圈中指上來一截、整隻手脹大一號；搖到頂，下巴抬起來看你，往前頂一下，再漏氣縮回去 */
const flip = A => {
  const [H, c, s] = near(A), F = A.fx, G = shape(A), o = H === "L" ? "R" : "L", oc = o === "L" ? "l" : "r", h = home(A, c), ho = home(A, oc), hs = s > 0 ? "Left" : "Right", g = A.fingers, T = 3050, t0 = 470, turn = 280, n = 3, t1 = t0 + turn * n, big = 2.5, far = Math.abs(A.base.look) > 14, bk = far ? -16 : 0;
  /* 手腕站在臉旁邊、伸到前面：脹大之後手指尖差不多到眼睛的高度，不蓋住臉。左右兩家往桌子那邊伸，人往後讓 */
  const a = far ? from(A, s, .20, .22, .82) : from(A, s, F.low ? .52 : .46, .20, .62), k0 = up(a, -s * .52, -.10, .06), R = .15, P = {...F.show(H, a), c:1, t:1, o:.6, f:1}, C = {p:-20, w:46, r:58, c:.95, t:.9, o:.6, f:1}, crank = []; if(F.low){ a[1] = Math.max(a[1], F.low + .30); k0[1] = Math.max(k0[1], F.low + .34); }
  for(let i = 0; i <= n * 4; i++){ const e = i / 4 * Math.PI * 2; crank.push([t0 + i * turn / 4, up(k0, -s * Math.sin(e) * R, Math.cos(e) * R, 0), i ? {} : C]); }
  const jolt = [...Array(n)].flatMap((_, i) => [[t0 + turn * (i + .35), up(a, 0, -.03, 0)], [t0 + turn * (i + .75), up(a, 0, .03 + i * .02, 0)]]);
  return {q:1, T, still:t1 + 420, b:body([[240, {lean:4, nod:9, shrug:.2}], [t0, {lean:3 + bk, nod:11, look:s * 6, tilt:s * 3}], ...[...Array(n)].flatMap((_, i) => [[t0 + turn * (i + .4), {lean:4 + bk, nod:13, side:-s * 2, shrug:.5}], [t0 + turn * (i + .9), {lean:2 + bk, nod:10, side:s * 1, shrug:.1}]]), [t1 + 170, {lean:-6 + bk, nod:-9, look:0, tilt:-s * 9, side:-s * 3, shrug:.6}], [t1 + 460, {lean:-4 + bk, nod:-7, tilt:-s * 10, shrug:.2}], [t1 + 680, {lean:5 + bk, nod:-1, tilt:-s * 11, push:.06}], [t1 + 860, {lean:-2 + bk, nod:-7, tilt:-s * 11, push:0}], [T - 480, {lean:-2 + bk, nod:-6, tilt:-s * 9}], [T - 40, {}]]),
    [H]:hand([[230, up(mid(h, a, .55), s * .12, .02, .06), {p:-44, w:0, r:120, c:.8, f:1}], [t0 - 30, a, P], ...jolt, [t1 + 130, up(a, s * .02, .14, 0), {p:P.p - 4}], [t1 + 460, up(a, s * .02, .10, 0), {p:P.p - 2}], [t1 + 680, up(a, 0, .04, .20), {p:P.p + 10}], [t1 + 860, up(a, s * .02, .12, .01), {p:P.p - 4}], [T - 480, up(a, s * .02, .10, 0), {...P, p:P.p - 2}], [T - 250, up(mid(h, a, .5), s * .10, .03, .06), {p:-40, r:90, c:.6}], [T - 20, h, rest(A, c)]]),
    [o]:hand([[230, up(mid(ho, k0, .55), -s * .10, .02, .05), {p:-10, w:30, r:30, c:.6, f:1}], ...crank, [t1 + 180, up(k0, -s * .30, -.10, -.10), {p:10, c:.2, r:20}], [t1 + 560, ho, rest(A, oc)], [T - 40, ho]]),
    e:[...[...Array(n)].map((_, i) => [t0 + turn * i + 70, () => { F.sound("squeak", .6); g.to(hs, "中指", [.42, .72, 1][i], turn * .7); g.swell(hs, 1 + (big - 1) * (i + 1) / n, turn * .9); }]), [t1 + 40, () => F.sound("pop", 1)], [T - 480, () => { F.sound("whoosh", .5); g.swell(hs, 1, 300); }], [T - 330, () => g.to(hs, null, 0, 200)]]};
};
/* 比中指：低頭往底下掏，掏出一隻比頭還大的泡棉手，慢慢推到你面前，還挑一下 */
const foam = A => {
  const [H, c, s] = near(A), F = A.fx, G = shape(A), o = H === "L" ? "R" : "L", oc = o === "L" ? "l" : "r", h = home(A, c), low = [s * .70, F.low ? F.low - .75 : A.desk - .55, F.low ? .16 : .42], T = 2850,
    /* 左右兩家：手往桌子那邊伸、人往後讓，泡棉手才會在臉旁邊，不是蓋在臉上 */
    far = Math.abs(A.base.look) > 14, a = far ? from(A, s, .16, .20, .93) : [s * Math.max(1.02, G.W + .42), sh(A, s).y + .06, .72], bk = far ? -21 : 0, aw = s * (far ? 11 : 2);
  const P = {p:-78, w:0, r:150, c:1, t:.9, o:.35, f:1}, st = [[260, {lean:9, side:-s * 5, nod:15, look:s * 14}], [560, {lean:10, side:-s * 6, nod:17, look:s * 16}], [720, {lean:-6 + bk, nod:-6, look:0, side:aw, shrug:.6}], [1000, {lean:-3 + bk, nod:-3, tilt:-s * 9, shrug:.2}], [1450, {lean:3 + bk, nod:2, tilt:-s * 11, push:.05}], [1620, {lean:-1 + bk, nod:-4, tilt:-s * 11, push:.03}], [1790, {lean:4 + bk, nod:2, tilt:-s * 11, push:.06}], [2350, {side:aw, lean:2 + bk, nod:0, tilt:-s * 9, push:.05}], [2760, {}]];
  return {q:1, T, still:1250, b:body(st), [H]:hand([[240, mid(h, low, .7), {p:30, c:.3, f:1, w:0, r:20}], [420, low, {p:40, c:.8}], [590, up(low, 0, -.05, 0), P], [800, up(a, s * .06, .20, .04), {p:-88}], [950, a, {p:-78}], [1450, up(a, 0, .05, .16), {p:-74}], [1620, up(a, 0, .20, .02), {p:-84}], [1790, up(a, 0, .04, .18), {p:-72}], [2330, up(a, 0, .05, .16), {p:-74}], [2600, up(low, s * .10, -.05, 0), {p:-78}], [T - 20, h, rest(A, c)]]),
    [o]:hand([[420, home(A, oc), rest(A, oc)], [900, [-s * .40, home(A, oc)[1] + .05, home(A, oc)[2] - .08], {w:52, f:1}], [2400, [-s * .40, home(A, oc)[1] + .05, home(A, oc)[2] - .08], {w:52}], [T - 40, home(A, oc), rest(A, oc)]]),
    e:[[330, () => F.sound("rummage", .8)], [635, () => { F.finger(s); F.sound("pop", 1); }], [800, () => F.sound("whoosh", .5)], [1455, () => F.sound("squeak", .7)], [1795, () => F.sound("squeak", .7)], [2530, () => F.put()]]};
};

Object.assign(ACTS, {
  /* 拍桌：吸氣、兩手舉過頭，停半拍，一起砸下去；人跟著往前撲，瞪著你不動，然後若無其事坐回去 */
  slam:A => {
    const t1 = 640, t2 = 1650, F = A.fx, y = desk(A), z = F.low ? .30 : home(A, "r")[2] + .10, hi = F.low ? .30 : .12;
    return {q:1, T:2300, still:t1 + 300, b:body([[170, {lean:5, nod:9, shrug:-.3, rise:-.05}], [420, {lean:-17, nod:-13, shrug:1.3, rise:hi, push:-.08}], [t1 - 60, {lean:-19, nod:-15, shrug:1.4, rise:hi + .04, push:-.10}], [t1 + 25, {lean:20, nod:13, shrug:-.6, rise:-.16, push:.12}], [t1 + 190, {lean:17, nod:-6, shrug:.9, rise:-.04, push:.10}], [t1 + 330, {lean:17, nod:-4, tilt:6, shrug:.8, push:.10}], [t2 - 330, {lean:17, nod:-5, tilt:6, shrug:.8, push:.10}], [t2 - 60, {lean:15, nod:-5, tilt:-6, shrug:.7, push:.08}], [2200, {}]]),
      ...both((s, c, i) => { const a = from(A, s, .42, .98, .12), d = [s * (F.low ? .84 : .66 + .08 * (1 - i)), y, z]; return [[150, up(home(A, c), s * .10, -.02, -.10), {p:4, c:.9, f:1}], [420, a, {p:-84, w:-6, r:0, c:-.10, t:-.2, o:.7}], [t1 - 95, up(a, s * .03, .07, -.10), {p:-92}], [t1 + i * 16, d, {p:2, w:F.low ? 58 : 16, r:0, c:-.14, t:-.2, o:.35}, 1], [t2, d, {p:2}], [2230, home(A, c), rest(A, c)]]; }),
      e:[[190, () => F.sound("gasp", .8)], [330, () => flat(A, 1)], [t2 + 60, () => flat(A, 0)], [t1 - 8, () => { F.sound("bang", 1); F.jolt(1); }], [t1 + 28, () => F.dust()]]};
  },

  finger:A => (FINGER === "hand" && A.fingers ? flip : foam)(A),

  /* 拜牌：三炷香舉到額頭，恭恭敬敬拜三下，睜一隻眼偷看有沒有靈 */
  pray:A => {
    const F = A.fx, G = shape(A), T = 3050, fwd = {look:-A.base.look, turn:-A.base.turn}, P0 = {...fwd, lean:-2, nod:-4}, P1 = {...fwd, lean:11, nod:17}, P2 = {...fwd, lean:-3, nod:-9}, half = A.thick.Left * .5 + .035;
    /* 手在胸口前面；香差不多直的，前後退到從下巴到鼻子都不會戳到的地方 */
    const at = (p, e) => { const c = on(A, p, G.chin), n = on(A, p, G.N), y = c.y - .52, k = 1 / Math.tan(e * deg), z = Math.max(.6, c.z + .16 - (c.y - y) * k, n.z + .20 - (n.y - y) * k); return s => [s * half, F.low ? Math.max(y, F.low + z - .16) : y, z]; };
    const H = {p:-80, w:-24, r:90, c:0, t:0, o:.75, f:1}, u = at(P0, 80), d = at(P1, 60), e = at(P2, 80), dip = t => [[t, P0], [t + 230, P1], [t + 350, P1]], bow = (s, t) => [[t, u(s)], [t + 230, d(s), {p:-60}], [t + 350, d(s)], [t + 560, u(s), {p:-80}]];
    return {q:1, T, still:900, b:body([[240, {...fwd, lean:3, nod:6}], ...dip(560), ...dip(1120), ...dip(1680), [2200, {...P2, tilt:0}], [2420, {...P2, tilt:7, look:P2.look * .5 + 7}], [2700, {...P2, tilt:-6, look:P2.look * .2 - 7}], [T - 60, {}]]),
      ...both((s, c) => [[220, [s * .34, u(s)[1] - .16, u(s)[2] - .06], {...H, p:-40}], [440, up(u(s), 0, .05, 0), H], ...bow(s, 560), ...bow(s, 1120), ...bow(s, 1680), [2300, e(s), {p:-80}], [2620, e(s)], [T - 20, home(A, c), rest(A, c)]]),
      e:[[300, () => { F.incense(); F.sound("strike", .6); }], [780, () => F.sound("bell", .8)], [1340, () => F.sound("bell", .6)], [1900, () => F.sound("bell", .45)], [2650, () => F.put()]]};
  },

  /* 崩潰：兩手抱頭，眼淚像水管一樣兩邊噴，頭一直甩，最後整個人垮下去 */
  wail:A => {
    const F = A.fx, G = shape(A), T = 2900, p0 = {lean:-6, nod:-6}, g = (s, p, dy) => arr(on(A, p, V(s * (G.W * .97 + .05), G.T * .40 + (dy || 0), G.F * .12))), H = {p:-58, w:22, r:84, c:.42, t:.1, o:.7, f:1}, shake = []; for(let i = 0; i < 9; i++) shake.push([620 + i * 125, {lean:-6 + i * 1.2, nod:-7 + i * .8, look:(i % 2 ? 11 : -11) * (1 - i * .04), tilt:(i % 2 ? -4 : 4), rise:(i % 2) * .04, shrug:1}]);
    const E = {lean:12, nod:16};
    return {q:1, T, still:900, b:body([[200, {lean:4, nod:8, shrug:-.3}], [470, {...p0, shrug:1.1}], ...shake, [1960, {...E, look:0, tilt:0, rise:-.06, shrug:.4}], [2160, {...E, nod:19, rise:-.10}], [2400, {...E, nod:18, rise:-.10}], [T - 60, {}]]),
      ...both((s, c, i) => [[250, up(mid(home(A, c), g(s, {}, 0), .62), s * .34, .06, .10), {p:-34, w:10, r:60, c:-.05, f:1, o:.7}], [440, g(s, p0, .06), H], [820, g(s, p0, -.02)], [1100, g(s, p0, .06)], [1380, g(s, {lean:0, nod:-1}, -.02)], [1700, g(s, {lean:5, nod:4}, .04)], [1960, g(s, E, 0)], [2360, g(s, E, -.02), H], [2560 + i * 40, up(mid(g(s, E, 0), home(A, c), .55), s * .30, .02, .12), {p:0, r:30, c:.1}], [T - 20, home(A, c), rest(A, c)]]),
      e:[[380, () => { F.tears(1650, 1); F.sound("sob", 1); }], [2010, () => F.sound("sniff", .8)]]};
  },

  /* 狂笑：兩手抱著肚子前仰後合，眼淚噴出來，笑到趴下去，兩個拳頭輪流捶桌子 */
  laugh:A => {
    const F = A.fx, T = 3000, y = desk(A), b = [[190, {lean:11, nod:14, shrug:-.4, rise:-.06}]], ha = [420, 690, 940, 1170, 1380], hits = [1700, 1860, 2020, 2180, 2340, 2500], u = F.low ? .16 : .08, B = (F.low || A.desk) + .20;
    /* 一聲「哈」：猛往後仰、整個人彈起來，再縮回去。越笑越密 */
    ha.forEach((t, i) => { const e = i % 2 ? 1 : -1; b.push([t, {lean:-25, nod:-30, rise:u, shrug:1.5, tilt:e * 10, side:e * 6, push:-.12}], [t + 120, {lean:-3, nod:-3, rise:-.10, shrug:0, tilt:e * 6, side:e * 3, push:0}]); });
    hits.forEach((t, i) => { const e = i % 2 ? 1 : -1; b.push([t, {lean:21, nod:22, rise:-.12, shrug:-.2, tilt:e * 13, look:-e * 9, side:e * 5, push:.10}]); });
    return {q:1, T, still:430, b:body([...b, [2660, {lean:4, nod:0, tilt:0, look:0, side:0, rise:.02, shrug:.9}], [T - 50, {}]]),
      ...both((s, c, i) => { const z = F.low ? .30 : home(A, c)[2] + .05, belly = [s * .17, B, .54], x = s * .74, my = hits.filter((_, j) => j % 2 === i); return [[330, belly, {p:4, w:58, r:64, c:.25, f:1, o:.75}], ...ha.flatMap(t => [[t + 40, up(belly, 0, .05, -.05)], [t + 140, up(belly, 0, -.03, .03)]]), [1560, up(belly, s * .1, .05, 0)], ...my.flatMap(t => [[t - 80, [x, y + .74, z - .06], {p:-46, w:12, c:1, r:20, t:.9, o:.4}], [t, [x, y + .03, z], {p:2, c:1}, 1], [t + 90, [x, y + .05, z]]]), [2620, [x, y + .03, z], {p:2}], [T - 20, home(A, c), rest(A, c)]]; }),
      e:[[380, () => F.sound("haha", 1)], [640, () => F.tears(1000, .6)], ...hits.map(t => [t - 8, () => { F.sound("place", 1); F.jolt(.28); }])]};
  },

  /* 裝睡：頭一點一點，鼻涕泡泡越吹越大，咚一聲撞在桌上，泡泡破掉，嚇醒假裝沒事 */
  sleep:A => {
    const F = A.fx, G = shape(A), T = 3000, hit = 1880, W = A.wall, D = F.low ? {lean:10, nod:26, rise:-1.35, push:-.10} : {lean:24, nod:20, rise:-.04, push:0, look:-A.base.look * .8};
    /* 臉趴到剛好碰到：低到桌面或自己那排牌的上緣為止，頭大的人趴得淺。自己那一位是下巴磕在牌頂上，不准蓋到牌面的字 */
    if(F.low) while(D.rise < 0 && G.rim.some(v => F.over(on(A, D, v)))) D.rise += .05;
    else while(D.nod < 84 && G.rim.every(v => { const p = on(A, {...D, nod:D.nod + 3}, v); return p.y > (W && W.n.dot(p) > W.d - .32 ? W.top : p.z > A.edge0 - .1 ? A.desk : 0) + .02; })) D.nod += 3;
    return {q:1, T, still:1300, b:body([[320, {lean:3, nod:9, tilt:6, shrug:-.5}], [700, {lean:6, nod:15, tilt:9, shrug:-.2}], [900, {lean:4, nod:8, tilt:7, shrug:-.3}], [1240, {lean:8, nod:18, tilt:11, shrug:-.1}], [1460, {lean:5, nod:10, tilt:8, shrug:-.4, look:0}], [1590, {lean:3, nod:6, tilt:8, shrug:-.5}], [hit - 130, {...D, tilt:4, shrug:-.8}], [hit + 120, {...D, tilt:4}], [hit + 330, {...D, tilt:3}], [hit + 520, {lean:-9, nod:-7, rise:F.low ? .34 : .14, push:-.06, tilt:0, look:0, shrug:1.4}], [hit + 700, {lean:-6, nod:-3, look:-15, rise:0, push:0, shrug:.8}], [hit + 890, {lean:-3, nod:-3, look:15, shrug:.4}], [T - 40, {}]]),
      ...both((s, c) => [[400, home(A, c), rest(A, c)], [hit + 330, home(A, c)], [hit + 500, up(home(A, c), s * .20, .46, .04), {p:-40, c:-.15, t:-.2, f:1}], [hit + 760, up(home(A, c), s * .16, .40, .02), {p:-34}], [T - 20, home(A, c), rest(A, c)]]),
      e:[[380, () => { F.bubble(hit - 380); F.sound("snore", .9); }], [1180, () => F.sound("snore", 1)], [F.low ? hit - 190 : hit - 5, () => { F.put(true); F.sound("pop", .7); }], [hit - 5, () => { F.sound("bonk", 1); F.jolt(.65); }], [hit + 430, () => F.sound("gasp", .9)]]};
  },

  /* 飛吻：手按在嘴上啾一下，往前一送，愛心一家一顆 */
  kiss:A => {
    const [H, c, s] = near(A), F = A.fx, G = shape(A), h = home(A, c), T = 2250, p0 = {lean:2, nod:3, tilt:-s * 7}, m = arr(on(A, p0, G.M)), l = A.len[H === "L" ? "Left" : "Right"], k = [m[0] + s * l * .62, m[1] - l * .46, m[2] + .13], out = from(A, s, .30, .34, .80), o = H === "L" ? "R" : "L", oc = o === "L" ? "l" : "r";
    return {q:1, T, still:1120, b:body([[260, {lean:3, nod:5, tilt:-s * 3}], [520, {...p0, shrug:.5}], [700, {lean:4, nod:6, tilt:-s * 9, shrug:.8}], [930, {lean:9, nod:-5, tilt:s * 4, push:.06, shrug:0}], [1500, {lean:8, nod:-4, tilt:s * 9, push:.05}], [1700, {lean:7, nod:-2, tilt:s * 11, shrug:.6, push:.04}], [T - 60, {}]]),
      [H]:hand([[200, up(mid(h, k, .5), s * .22, .02, .14), {p:-30, w:40, r:110, f:1, o:.5}], [470, k, {p:-44, w:62, r:158, c:.06, t:.1, o:.55}], [690, up(k, -s * .01, .01, -.03), {p:-44}], [930, out, {p:-14, w:6, r:176, c:-.10, t:-.1, o:.2}], [1550, up(out, 0, -.04, 0), {p:-10}], [T - 20, h, rest(A, c)]]),
      [o]:hand([[500, home(A, oc), rest(A, oc)], [T - 30, home(A, oc)]]),
      e:[[660, () => F.sound("mwah", 1)], [880, () => { F.hearts(H === "L" ? "Left" : "Right"); F.sound("whoosh", .5); }]]};
  },

  /* 灑錢：一手托著一疊，另一手一張一張往外撥，下巴抬高看都不看 */
  rain:A => {
    const [H, c, s] = near(A), F = A.fx, G = shape(A), T = 3000, o = H === "L" ? "R" : "L", oc = o === "L" ? "l" : "r", y = Math.max(F.low ? F.low + .55 : 0, sh(A, s).y - .02), z = Math.max(.70, G.F * .5 + .42), a = [s * .26, y, z], fl = [], st = 640, gap = 150, n = 11; for(let i = 0; i < n; i++){ const t = st + i * gap; fl.push([t, [-s * .16, y + .22, z - .02], {p:-14, w:44, r:6, c:.12}], [t + 72, [-s * .34, y + .34, z + .26], {p:-30, w:-6, r:10, c:-.12}]); }
    return {q:1, T, still:1300, b:body([[280, {lean:2, nod:5}], [560, {lean:-8, nod:-9, tilt:s * 6, shrug:.5}], [1300, {lean:-9, nod:-10, tilt:-s * 5, look:-s * 8, shrug:.3}], [2050, {lean:-9, nod:-10, tilt:s * 5, look:s * 8, shrug:.3}], [2400, {lean:-4, nod:-5, tilt:0, look:0, shrug:.9}], [T - 60, {}]]),
      [H]:hand([[230, [s * .5, F.low ? F.low - .5 : A.desk - .1, .5], {p:10, r:60, f:1, c:.3}], [540, a, {p:-6, w:52, r:176, c:.35, t:.5, o:.3}], [st + n * gap, up(a, 0, .03, 0), {p:-6}], [T - 20, home(A, c), rest(A, c)]]),
      [o]:hand([[340, home(A, oc), rest(A, oc)], ...fl, [st + n * gap + 60, [-s * .42, y + .40, z + .10], {p:-40, w:-10, r:30, c:-.15, f:1}], [T - 20, home(A, oc), rest(A, oc)]]),
      e:[[330, () => F.wad(H === "L" ? "Left" : "Right")], [st, () => { F.cash(o === "L" ? "Left" : "Right", n * 2, gap / 2); F.sound("cash", 1); }], [st + n * gap, () => F.put()]]};
  }
});
/* 名字表：入口那一排照這個順序，連線收到的也只認這裡有的 */
export const EMOTES = [["slam", "拍桌"], ["finger", "中指"], ["laugh", "狂笑"], ["wail", "崩潰"], ["pray", "拜牌"], ["kiss", "飛吻"], ["rain", "灑錢"], ["sleep", "裝睡"]];
