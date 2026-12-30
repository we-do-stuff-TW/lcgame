// 牌的移動（docs/mahjong/motion.js）：node scripts/mahjong_motion_test.mjs
//   查：到得了、中間的點都經過、全程速度沒有一格突然變、被打斷接得上、拍下去那一下帶著速度、彈簧不甩過頭而且跟螢幕更新率無關、轉動走近的那一邊。
//   提起來的高度不准超過設定；插牌不准從隔壁的牌中間穿過去。
// 抓不到的：好不好看、插牌以外的動作有沒有穿過別的牌（那要看畫面）。
import { spline, lift, slotIn, spring, follow, tame, thrown, speed, mul, inv, log, exp, spin, STIFF } from "../docs/mahjong/motion.js";
import { between, eye, stand } from "../docs/mahjong/seam.js";
import { carry } from "../docs/mahjong/folk.js";
let bad = 0; const ok = (c, m) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const near = (a, b, e = 1e-6) => a.every((x, i) => Math.abs(x - b[i]) < e);
/* 算出來的速度要等於真的走出來的速度，而且相鄰兩格差不多：回傳最大的不對與最大的跳 */
const walk = (f, step = .5) => { let wrong = 0, jump = 0, top = 0, last = null; const x = [], v = [], y = [], u = []; for (let t = 0; t + step <= f.dur; t += step) { f.at(t, x, v); f.at(t + step, y, u); for (let c = 0; c < x.length; c++) { wrong = Math.max(wrong, Math.abs((y[c] - x[c]) / step - (v[c] + u[c]) / 2)); if (last) jump = Math.max(jump, Math.abs(v[c] - last[c])); top = Math.max(top, Math.abs(v[c])); } last = v.slice(); } return { wrong, jump, top }; };

const T = [0, 140, 300, 430], X = [[0, 0, 0], [1, 2, -1], [6, 2.2, 3], [8, .4, 4]], f = spline(T, X, [0, 0, 0], null, null), x = [], v = [], a = [];
ok(T.every((t, i) => { f.at(t, x); return near(x, X[i]); }), "四個點都準時經過");
let w = walk(f); ok(w.wrong < 1e-3 && w.jump < w.top * .03, `全程沒有突然變快變慢（相鄰半毫秒最多差峰值的 ${(w.jump / w.top * 100).toFixed(2)}%）`);
f.at(140, x, v); ok(Math.hypot(...v) > .005, "經過中間的點不停下來"); f.at(430, x, v, a); ok(near(v, [0, 0, 0]) && near(a, [0, 0, 0], 1e-7), "到終點剛好停");
{ let j = 0; for (const t of [140, 300]) { const p = [], q = [], r = [], s = [], z = []; f.at(t - 1e-4, z, p, r); f.at(t + 1e-4, z, q, s); j = Math.max(j, ...p.map((k, i) => Math.abs(k - q[i])), ...r.map((k, i) => Math.abs(k - s[i]) * 100)); } ok(j < 1e-5, "過中間的點時速度、加速度都接得上"); }
const one = spline([0, 200], [[0], [1]]); let mono = true, l = 0; for (let t = 0; t <= 200; t++) { one.at(t, x); if (x[0] < l - 1e-9 || x[0] > 1 + 1e-9) mono = false; l = x[0]; } ok(mono, "兩點之間不甩過頭、不倒退"); one.at(100, x); ok(Math.abs(x[0] - .5) < 1e-9, "一半的時間走一半的路");

/* 走到一半改主意 */
f.at(200, x, v, a); const g = spline([0, 260], [x.slice(), [-2, 1, 0]], v.slice(), a.slice()), v2 = [], x2 = []; g.at(0, x2, v2); ok(near(x2, x) && near(v2, v), "半路改去別的地方，從原本的位置和速度接著走");
const sp = spring(x.slice(), [-2, 1, 0], v.slice()); sp.at(0, x2, v2); ok(near(x2, x) && near(v2, v, 1e-9), "半路改成彈簧也接得上"); sp.at(sp.dur, x2); ok(near(x2, [-2, 1, 0], .02), "彈簧時間到剩不到千分之幾");
const hit = spline([0, 60], [[.3], [0]], null, null, [-.01]); hit.at(60, x, v); ok(Math.abs(v[0] + .01) < 1e-9, "拍下去那一下帶著速度到"); let low = 0; for (let t = 0; t <= 60; t++) { hit.at(t, x); low = Math.min(low, x[0]); } ok(low > -1e-9, "不會陷進桌子裡");

/* 提起來多高：不鼓、不陷、不倒退 */
{ const k = [0], u = [0]; let over = 0, sink = 0, still = 0; for (const [T, X, d] of [[[0, 118, 391, 517], [0, 1.5, 1.5, 0], -.0045], [[0, 125, 280, 400], [0, 1.35, .66, 0], -.0032], [[0, 92, 257, 335], [0, 1.12, .62, 0], -.0105], [[0, 190, 425, 520], [0, 1.9, 1.35, 0], -.02]]) { const f = lift(T, X, d), m = Math.max(...X), w = walk(f); if (w.wrong > 1e-3) still++; for (let t = 0; t <= f.dur; t++) { f.at(t, k, u); over = Math.max(over, k[0] - m); sink = Math.min(sink, k[0]); if (X[1] > X[2] && Math.abs(t - T[2]) < 1 && u[0] > -.0005) still++; } T.forEach((t, i) => { f.at(t, k); if (Math.abs(k[0] - X[i]) > 1e-9) still++; }); }
  ok(over < 1e-9, `提起來的高度不會超過設定（超過 ${over.toFixed(3)}）`); ok(sink > -1e-9, "放下來不會陷進桌子"); ok(!still, "高度準時到，一路往下的中間點不停"); }
/* 插牌：橫著碰到隔壁那張的範圍時，一定要已經比牌高；要插進去的那一格也一樣 */
{ const TH = 1.34, STEP = 1.022; let low = 9, at = ""; for (const s of [1, .6]) for (let n = 1.3; n <= 16; n += .5) { const w = slotIn(n, s, TH), f = spline([0, w.move[1] - w.move[0]], [[0], [n * STEP * s]]), g = lift([0, ...w.rise.map((x) => x[0]), w.dur], [0, ...w.rise.map((x) => x[1]), 0], w.drop), x = [0], y = [0];
  for (let t = 0; t <= w.dur; t++) { f.at(Math.max(0, t - w.move[0]), x); g.at(t, y); const a = x[0] / s, b = n * STEP - a; if (a > .06 && b > .06 && y[0] / s - TH < low) { low = y[0] / s - TH; at = `隔 ${n} 張、第 ${t} 毫秒`; } } }
  ok(low > 0, `插牌不從隔壁的牌中間穿過去（最低的時候${low < 0 ? "還差" : "高出"} ${Math.abs(low).toFixed(2)}，${at}）`); ok(slotIn(15, 1, TH).dur < 460 && slotIn(3, 1, TH).dur > 300, "插一張牌三分之一秒到不到半秒"); }

/* 彈簧：從停著出發不甩過頭；一秒 60 格和 120 格走到同一個地方 */
const s = spring([0], [1]); let over = 0; for (let t = 0; t < s.dur; t++) { s.at(t, x); over = Math.max(over, x[0] - 1); } ok(over < 1e-9, "彈簧不甩過頭");
const run = (dt) => { let p = 0, q = 0; for (let t = 0; t < 200 - 1e-6; t += dt) [p, q] = follow(p, q, 1, dt); return p; }, a60 = run(200 / 12), a120 = run(200 / 24); s.at(200, x); ok(Math.abs(a60 - a120) < 1e-9 && Math.abs(a60 - x[0]) < 1e-9, `60 格和 120 格一樣快（200 毫秒走到 ${(a60 * 100).toFixed(1)}%）`);

/* 手指推牌：放手那一刻 */
{ const ok2 = (L, now, up) => { const [, vy] = speed(L, now); return thrown(up, -vy); }, line = (y0, y1, ms, n = 6) => Array.from({ length: n }, (_, i) => [i * ms / (n - 1), 0, y0 + (y1 - y0) * i / (n - 1)]);
  ok(ok2(line(0, -60, 400), 405, 60), "慢慢推出去六十像素：打"); ok(!ok2(line(0, -30, 400), 405, 30), "慢慢推三十像素：不打"); ok(ok2(line(0, -30, 60), 64, 30), "一甩三十像素：打"); ok(!ok2(line(-130, -60, 80), 84, 60), "推出去又往回收：不打"); ok(speed(line(0, -200, 80), 400)[1] === 0, "停住了才放手：速度算零"); ok(speed([], 9)[1] === 0 && speed([[5, 1, 1]], 6)[1] === 0, "只有一個點也不會算壞"); }
{ let worst = 0; for (const T of [335, 392]) for (const d of [1, 5, 12]) for (const s of [0, .01, .2, 3]) { const v = tame([s, 0, 0], [0, 0, 0], [d, 0, 0], T), f = spline([0, T], [[0, 0, 0], [d, 0, 0]], v), p = []; let last = 0; for (let t = 0; t <= T; t++) { f.at(t, p); worst = Math.max(worst, last - p[0], p[0] - d); last = p[0]; } } ok(worst < 1e-9, "再快的一甩也不會衝過頭再倒回來"); ok(tame([.001, 0, 0], [0, 0, 0], [5, 0, 0], 335)[0] === .001, "不快的照原本的速度走");
  let past = 0; for (const s of [.01, .5]) { const v = tame([s], [0], [2], 2.4 / STIFF), f = spring([0], [2], v), p = []; for (let t = 0; t < f.dur; t++) { f.at(t, p); past = Math.max(past, p[0] - 2); } } ok(past < 1e-9, "收回來也不甩過頭"); }

/* 換頁的鏡頭（seam.js）：兩頭要剛好是原本那兩個鏡頭，中間不倒退、不繞遠路、桌子一直在畫面中間 */
{ const cam = (el, az, d, at) => { const p = [at[0] + Math.sin(az) * Math.cos(el) * d, at[1] + Math.sin(el) * d, at[2] + Math.cos(az) * Math.cos(el) * d]; return { p, q: mul(exp([0, az, 0]), exp([-el, 0, 0])) }; }, dir = (q) => { const r = mul(mul(q, [0, 0, -1, 0]), inv(q)); return r.slice(0, 3); };
  let end = 0, look = 0, turn = 0, off = 0; for (const [a, b] of [[cam(.60, 0, 21, [0, 0, 1]), cam(1.05, 0, 11.5, [0, 0, .4])], [cam(.05, .5, 16, [1, 1.5, 0]), cam(1.13, 0, 26, [0, 0, 0])], [cam(-.02, -3, 12, [0, 2, 0]), cam(.9, 3, 15, [0, 0, 0])]]) { const A = eye(a.p, a.q, 30), B = eye(b.p, b.q, 34), n = (x, y) => Math.hypot(...x.map((k, i) => k - y[i])); end = Math.max(end, n(stand(between(A, B, 0)), a.p), n(stand(between(A, B, 1)), b.p));
    let last = null; for (let k = 0; k <= 1.0001; k += .01) { const e = between(A, B, k), p = stand(e), t = e.at.map((x, i) => (x - p[i]) / e.d); if (last) { turn = Math.max(turn, Math.hypot(...t.map((x, i) => x - last[i]))); } last = t; off = Math.max(off, Math.hypot(...e.at) - Math.max(Math.hypot(...A.at), Math.hypot(...B.at))); } look = Math.max(look, n(dir(a.q), A.at.map((x, i) => (x - a.p[i]) / A.d))); }
  ok(end < 1e-9, "滑鏡頭：起點終點剛好是原本那兩個鏡頭"); ok(look < 1e-9, "看出去的方向算對"); ok(turn < .02 && off < 1e-9, `中間不繞遠路，桌子不會滑出畫面（一百分之一段最多轉 ${(turn * 57.3).toFixed(2)} 度）`); }

/* 轉動 */
const q0 = exp([1.9, 0, 0]), q1 = exp([0, .3, 0]), e = log(mul(q0, inv(q1))); ok(near(mul(exp(e), q1), q0, 1e-9), "差多少轉回去就是原本的姿勢"); ok(Math.hypot(...log(mul(exp([3.5, 0, 0]), inv(exp([0, 0, 0]))))) < Math.PI + 1e-9, "永遠走近的那一邊");
{ const q2 = exp([-.4, .2, .9]), de = [.002, -.001, .003], [e2, d2] = spin(e, de, q1, q2), A = mul(exp(e.map((k, i) => k + de[i])), q1), B = mul(exp(e2.map((k, i) => k + d2[i])), q2); ok(near(mul(exp(e2), q2), q0, 1e-9) && near(A, B, 1e-9) || near(A, B.map((k) => -k), 1e-9), "轉到一半換終點，姿勢和轉速都接得上"); }
ok(Math.abs(STIFF - Math.sqrt(335) / 1000) < 1e-4, "跟 App 的卡片同一條彈簧");
/* 換頁接人接到一半轉了手機：people.js 重新擺他，只重寫手和頭。身體歪的那幾欄要還給他，不然整局坐歪 */
{ const own = {side:0, turn:0, lean:2, look:3, lz:1}, a = {base:{...own}, cur:{...own}, desk:0, breathe:true, set(c){ Object.assign(this.cur, c); }}, f = {x:0, y:0, z:0, yaw:0, k:1, cur:{side:4, turn:9, lean:15, look:-20, lz:5}}, go = carry(f, a, true), o = {x:1, y:0, z:0, yaw:0, k:1};
  go(o, .3, 0); const half = a.base.turn; Object.assign(a.base, {look:7, lz:2}); go.quit(); ok(half > 1 && a.base.side === 0 && a.base.turn === 0 && a.base.lean === 2 && a.base.look === 7 && a.base.lz === 2 && a.breathe, `接到一半重新坐：身體回到自己的樣子（轉到一半是 ${half.toFixed(1)} 度，後來 ${a.base.turn}），重新算好的頭和手不碰`); }
console.log(bad ? `\n${bad} 條沒過` : "\n全過"); process.exit(bad ? 1 : 0);
