/* 書房裡的四個人和四張椅子（wait_b.js 用）。
   椅子講得出「這裡有沒有人」：空位的椅子拉開、歪一點；人來了從畫面外走進來、坐上去，椅子跟著收進桌邊；人走了就起身走出去，椅子留在拉開的地方。
   走路、坐下、腳步踩在哪，是抓位換座位那一套（grab_walk.js 的 trip），這裡只借一段來走：
   從隔壁那一家外側很遠的地方起步，走到半路才進畫面，所以看到的只有「走過來、坐下」。
   沒有自己的路線的原因：腳會溜就是因為身體和腿各走各的，那邊已經把腳釘在地上了，再寫一份一定會漂。 */
import { THREE, reduced } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { trip, legs, tall, sink, plant, shade, OUT, UP } from "./grab_walk.js";
import { tex } from "./room_board.js";
import { chair, CHAIR } from "./people.js";

const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), lim = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, sm = k => { k = lim(k, 0, 1); return k * k * (3 - 2 * k); }, near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;
const SIT = {r:6.86, y:-.88, k:.9};                   /* 坐著的時候離桌心多遠、多高、多大。跟牌桌上左右兩家同一組，手才剛好擱在桌沿 */
export const SEATED = SIT.r;
const FAR = [9, 5.2, 0], HALFWAY = .40;               /* 起點往外讓多遠、走到幾成才算進場（之前都在畫面外） */
const LATE = 3200;                                    /* 立體的人這麼久還沒到，先讓平面的那張坐著 */
export const HEAD = 3.72;                             /* 坐著時頭頂在桌面上多高（最高的那位），取景和按鈕都認這個 */
/* 下一頁大家坐在哪、多大（第 s 個座位）。鏡頭升上去的路上從等待的樣子慢慢換成那一組，換頁的時候交過去的就是移完的樣子（folk.js）。
   grab、slant：抓位（grab_base.js 的 where；直拿的桌子斜著擺，四個人一樣大）。table、row：單機「繼續」直接回牌桌（people.js 的 CHAIR；直拿三家在上面排成一排）。
   back＝連人帶椅子再往後退多少，只有我自己：下一頁從我的眼睛看，桌邊沒有我。鏡頭到位的時候還看得到一隻鞋、一頂帽子的話，換頁那一下就在原地淡掉 */
const SAT = ([x, y, z], yaw, k) => ({p:[x, y, z], yaw, k}), row = l => [1, 2, 3].map(r => SAT(l[r].p, l[r].face + l[r].to, l[r].k));
const NEXT = {
  grab:[{r:7.05, k:.86, back:.5}, {r:6.95, k:1, dz:.1, turn:.30}, {r:6.75, k:.86}, {r:6.95, k:1, dz:.1, turn:-.30}],
  slant:[{r:7, turn:.212, back:1.6}, {r:6.85, turn:.212}, {r:6.85, turn:-.212}, {r:7, turn:-.212}].map(n => ({...n, k:.93, dx:-.035, dz:.035})),
  table:[{r:SIT.r, k:SIT.k, back:3}, ...row(CHAIR.wide)],
  row:[{r:SIT.r, k:SIT.k}, ...row(CHAIR.port)]
};
/* 直拿「繼續」：左右兩位從桌邊換到上面那一排，從外面繞過桌角。鏡頭這時候在轉，兩位本來就會從畫面兩邊出去：看不到了才在外面繞，再從同一邊的上面進來。[幾成開始, 幾成到] */
const ROUND = {1:[.25, 1], 3:[.36, 1]}, OUTSIDE = [[11, -3], [10.5, -8.5]], bend = (a, b, c, d, t) => { const u = 1 - t; return a * u * u * u + 3 * b * u * u * t + 3 * c * u * t * t + d * t * t * t; };

/* at(r)＝坐在桌子的哪一邊（0～3，跟牌局的座位同一種數法）、turn(r)＝身體往畫面中間轉多少（換機位會變，人慢慢轉過去）、snug(r)＝椅子往桌子推近多少、see(r)＝臉往哪邊看（回給 rebase 的角度，或回一個點＝看著那裡）；from(r)＝從哪一邊的隔壁走過來（1 或 -1） */
export function folk(K, R, o){
  const {S} = R, FLOOR = -R.X.TABLE_H + .03, going = [], v = V(), w = V(), gate = {}; let beat = 0, rest = 3800, clock = 0;
  const M = [0, 1, 2, 3].map(r => ({r, s:o.at(r), id:0, ch:"", A:null, g:null, out:1, chair:null, dim:false, tw:o.turn(r)}));
  let gone = 0, next = NEXT.grab;                     /* gone：0 等待的位置 → 1 下一頁的位置 */

  /* ---- 椅子 ---- 位置和方向離開時要還：牌局裡的人坐在同一張椅子上 */
  for(const m of M){ const c = R.chairs.find(x => Math.hypot(x.position.x - Math.sin(m.s * Q) * 7.55, x.position.z - Math.cos(m.s * Q) * 7.55) < .5); if(!c) continue; const p = c.position.clone(), y = c.rotation.y, on = c.visible; m.chair = c; m.y = p.y; c.visible = true; K.on(() => { c.position.copy(p); c.rotation.y = y; c.visible = on; }); }
  const SKEW = [.30, -.16, .20, -.26];                /* 四張椅子歪得不一樣，才像是人拉開的 */
  /* 椅子收好的時候離桌心多遠 */ const home = m => 7.55 - (o.snug ? o.snug(m.r) : 0) * (1 - gone) + (next[m.s].back || 0) * gone;
  const put = m => { if(!m.chair) return; const a = m.s * Q, r = home(m) + OUT * m.out + (o.snug ? o.snug(m.r) : 0) * m.out * (1 - gone); m.chair.position.set(Math.sin(a) * r, m.y, Math.cos(a) * r); m.chair.rotation.y = a + Math.PI + SKEW[m.s] * m.out; };
  const seat = (m, to) => {
    const a = m.s * Q, n = next[m.s], w = next === NEXT.row && ROUND[m.s], g = to === undefined ? gone : to, e = w ? sm((g - w[0]) / (w[1] - w[0])) : g, tw = to === undefined ? m.tw : o.turn(m.r), y = a + Math.PI + tw, r = SIT.r, k = mix(SIT.k, n.k, e);
    if(n.p){ const x0 = Math.sin(a) * r, z0 = Math.cos(a) * r, sg = Math.sign(n.p[0]), at = w ? [bend(x0, sg * OUTSIDE[0][0], sg * OUTSIDE[1][0], n.p[0], e), bend(z0, OUTSIDE[0][1], OUTSIDE[1][1], n.p[2], e)] : [mix(x0, n.p[0], e), mix(z0, n.p[2], e)]; return {x:at[0], y:mix(SIT.y, n.p[1], e), z:at[1], yaw:y + near(n.yaw - y) * e, k}; }
    const d = mix(r, n.r + (n.back || 0), e); return {x:Math.sin(a) * d + (n.dx || 0) * e, y:SIT.y, z:Math.cos(a) * d + (n.dz || 0) * e, yaw:a + Math.PI + mix(tw, n.turn || 0, e), k};
  };
  const place = (m, to) => { const z = seat(m, to); m.g.position.set(z.x, z.y, z.z); m.g.rotation.y = z.yaw; m.g.scale.setScalar(z.k); m.g.updateMatrixWorld(true); };

  /* ---- 臉往哪邊 ---- 換機位的時候只改「平常的方向」，頭自己慢慢轉過去，不會一格就換臉 */
  const gazeOf = m => { const s = o.see(m.r); return s.isVector3 ? facing(m.g, m.A, {position:s}) : s; };
  const face = now => { for(const m of M) if(m.A && !m.trip){ const s = Object.assign({look:0, nod:4, tilt:0}, gazeOf(m)); now ? m.A.rebase(s) : Object.assign(m.A.base, s); } K.wake(); };
  const settle = m => { m.tw = o.turn(m.r); place(m); const s = Object.assign({look:0, nod:4, tilt:0}, gazeOf(m)); m.A.rebase({}); m.A.rebase(s); floor(m); };

  /* 坐著的人腳搆不到地（椅子的高度是照手擱得到桌沿定的）。近處這兩位整個人都在畫面裡，腳底下沒有影子就像飄著：地上補兩塊淡的 */
  const floor = m => { if(!o.snug || !o.snug(m.r)) return; const on = !!m.A && !m.trip; if(!m.floor){ if(!on) return; m.floor = shade(K); } const f = m.floor; f.g.visible = on && gone < .9; if(!on) return; const a = m.s * Q, r = home(m); f.body.position.set(Math.sin(a) * r, FLOOR + .006, Math.cos(a) * r); f.body.rotation.y = a; f.body.material.opacity = .62 * (1 - gone); f.foot.forEach((q, i) => { m.A.B[i ? "RightFoot" : "LeftFoot"].getWorldPosition(v); q.position.set(v.x + Math.sin(m.g.rotation.y) * .14, FLOOR + .012, v.z + Math.cos(m.g.rotation.y) * .14); q.rotation.y = m.g.rotation.y; q.material.opacity = .80 * (1 - gone); }); };
  /* 接下來要坐成另一個樣子（轉身、到下一頁那一組）：先站過去把手該放哪量好，再站回來，手和頭自己慢慢過去。做到一半的小動作、正在看誰都收掉。
     下一頁的手是這樣量出來的：先坐上牌桌那張椅子（面前立著一排牌，手擱近一點不去碰），再挪到抓位的位子，桌子擺正量一次。這裡照同一個順序量，掀開來手才在同一個地方；桌面多高認他真正坐的那裡（直拿四個人都是 .93） */
  const plan = (m, e) => {
    if(!m.A || m.trip) return; const A = m.A, was = {...A.cur}, to = next; A.eye(null); if(e && m.r) chair(m.g, A, m.r, K.port); if(e && next === NEXT.slant) next = NEXT.grab; place(m, e); next = to; const s = Object.assign({look:0, nod:4, tilt:0}, gazeOf(m)); if(next === NEXT.row && e && m.r) s.lean = 2;      /* 跟 people.js 一樣坐直一點 */ A.rebase({}); A.rebase(s); A.wall = null;
    place(m, e); const f = Object.assign({look:0, nod:4, tilt:0}, gazeOf(m)); Object.assign(A.base, f); A.desk = -m.g.position.y / m.g.scale.x; place(m); if(reduced) return; A.set(was); A.play("relax", {T:480});
  };
  const swing = r => { const m = M[r], a = m.tw, b = o.turn(r); if(Math.abs(a - b) < .001) return; plan(m, 0); R.run("turn" + r, 620, k => { m.tw = mix(a, o.turn(r), k); if(m.A && !m.trip){ place(m); floor(m); } }, sm); };
  /* k＝0 等待、1 下一頁。鏡頭在升的時候每一格叫一次 */
  const leave = k => { gone = k; for(const m of M){ if(m.A && !m.trip) place(m); put(m); floor(m); } };

  /* ---- 斷線的人暗下來 ---- */
  const tone = new THREE.Color(), tint = m => { if(m.A) m.A.mats.forEach(x => x.color.copy(x.userData.c || (x.userData.c = x.color.clone())).multiply(tone.setScalar(m.dim ? .40 : 1))); K.wake(); };

  /* ---- 平面的替身 ---- 模型拿不到、慢網路還沒到的時候坐著 */
  const card = (m, on) => { if(!on){ if(m.card) m.card.visible = false; return; } const id = m.id, ch = m.ch; if(!m.card){ m.card = R.person(1, {bare:true}); R.add(m.card); m.card.visible = false; } const z = seat(m), h = K.port ? 3.5 : 4.1; m.card.scale.setScalar(h); m.card.position.set(z.x * .97, h / 2 - .5, z.z * .97); tex(ch).then(t => { if(K.dead || m.id !== id || m.A || !t) return; m.card.wear(t); m.out = 0; put(m); if(o.home) o.home(m.r); }); };

  /* ---- 走路 ---- */
  /* 腳邊的影子用完放回來，下一位接著用。shade() 每叫一次就多做一份，要離開這一頁才丟：人進進出出一整晚，影子會越積越多 */
  const pool = [], borrow = x => { x.dark = x.dark || pool.pop() || shade(K); }, back = x => { if(x.dark){ x.dark.g.visible = false; pool.push(x.dark); x.dark = null; } };
  const drop = x => { if(x.off) x.off(); back(x); };
  const walk = (m, to, x) => {      /* to＝1 走進來坐下、-1 起身走出去 */
    x.legs || legs(x); borrow(x); const s = o.from(m.r), d = -s, p = (m.s - d + 4) % 4, L = {leg:(x.legs.a + x.legs.b) * .93, k:SIT.k, pace:1};
    x.trip = to > 0 ? trip(x, p, m.s, {d, lane:FAR}, L) : trip(x, m.s, p, {d:-d, lane:[...FAR].reverse()}, L); x.t = to > 0 ? UP + (x.trip.end - UP) * HALFWAY : 0; x.stop = to > 0 ? x.trip.all : UP + (x.trip.end - UP) * (1 - HALFWAY + .04); x.was = {...x.A.cur}; x.t0 = x.t; x.way = to; x.sat = false;
  };
  const stride = (m, x, ms) => {
    x.t = Math.min(x.stop, x.t + ms); const t = x.t, a = x.trip.at(t), e = a.stand, z = seat(m), g = x.g, k = SIT.k, lx = Math.cos(a.h), lz = -Math.sin(a.h), P = {}, b = 1 - lim((t - x.t0) / 150, 0, 1);
    g.position.set(mix(z.x, a.x, e) + lx * a.sway * e, mix(z.y, FLOOR + k * tall(x), e) + a.lift * k, mix(z.z, a.z, e) + lz * a.sway * e); g.rotation.y = a.yaw + near(z.yaw - a.yaw) * (1 - e); g.visible = true;
    for(const n in a.pose) P[n] = x.way < 0 && x.was[n] !== undefined ? mix(a.pose[n], x.was[n], b * b) : a.pose[n]; x.A.set(P); x.A.tick(ms);
    if(a.feet){ const low = sink(x, g.position.x, g.position.y, g.position.z, a.yaw, k, a.feet, FLOOR) * e; g.position.y -= low; g.updateMatrixWorld(true); a.feet.forEach((f, i) => { plant(x, i ? "Right" : "Left", f, FLOOR, e); const q = x.dark.foot[i]; q.position.set(f.x + Math.sin(f.yaw) * .1, FLOOR + .012, f.z + Math.cos(f.yaw) * .1); q.rotation.y = f.yaw; q.material.opacity = e * .55 * (1 - lim(f.up * 2.4, 0, .8)); }); }
    x.dark.g.visible = e > .02; x.dark.body.position.set(g.position.x, FLOOR + .006, g.position.z); x.dark.body.material.opacity = e * .45;
    if(x.way > 0){ m.out = 1 - a.chair[1]; if(!x.sat && t > x.trip.hit){ x.sat = true; if(o.sat) o.sat(m.r); } } else if(!m.A || m.A === x.A) m.out = Math.max(m.out, 1 - a.chair[0]); put(m);
    if(t < x.stop) return; x.trip = null; back(x); if(x.way < 0) return drop(x);
    /* 坐定：手要照坐好的地方重新量過才會剛好擱在桌上，量完從現在的姿勢慢慢放下去 */
    const cur = {...x.A.cur}; settle(m); x.A.set(cur); x.A.play("sit", {T:460}); if(o.home) o.home(m.r);
  };

  /* 換人：ch 空的＝沒有人。how："walk" 走進來、其他＝直接坐著（進房間時就在的人、自己換角色）。先叫的那位後到就不要，只認最後一次 */
  const set = async (r, ch, how) => {      /* how 給函式＝人到了才問，那時候房間可能已經開著了 */
    const m = M[r]; if(m.ch === ch) return; m.ch = ch; const id = ++m.id, old = m.A ? {A:m.A, ch:m.is, g:m.g, off:m.off, legs:m.legs, dark:m.dark} : null, half = m.trip;
    if(!ch){ card(m, false); m.A = m.g = m.off = m.legs = m.trip = null; floor(m); if(!old) { m.out = 1; put(m); K.wake(); return; } m.dark = null; if(reduced || half){ drop(old); m.out = 1; put(m); K.wake(); return; } going.push([m, old]); walk(m, -1, old); K.wake(); return; }
    if(!old) K.later(LATE, () => { if(m.id === id && !m.A) card(m, true); }); else if(o.swap) o.swap(r);
    const A = await actor(ch); if(K.dead || m.id !== id){ if(A) A.dispose(); return; } if(!A){ if(old){ drop(m); m.A = m.g = null; } return card(m, true); }
    const g = new THREE.Group(); g.add(A.root); g.scale.setScalar(SIT.k); S.scene.add(g); if(m.A) drop(m); const flat = m.card && m.card.visible; card(m, false); Object.assign(m, {A, g, is:ch, legs:null, trip:null, off:K.own(() => { A.dispose(); g.removeFromParent(); })}); A.beat = 0; tint(m);
    if(typeof how === "function") how = how(); settle(m); if(how === "walk" && !reduced && !old && !flat){ /* 兩個人從同一邊進來：後面那位等一下，不要疊在一起走 */ const s = o.from(r) > 0 ? m.s : (m.s + 3) % 4, t = Math.max(clock, gate[s] || 0); gate[s] = t + 780; g.visible = false; m.wait = t; legs(m); walk(m, 1, m); } else{ m.out = 0; put(m); if(!reduced && o.hello && o.hello(r)) A.go("idle"); if(o.home) o.home(r); } K.wake();
  };

  /* ---- 每一格 ---- 四個人一起呼吸：各數各的話，加起來每一格都有人在動，桌子停不下來 */
  const pair = () => {
    const l = M.filter(m => m.A && !m.trip && !m.dim && !m.A.acting); if(!l.length) return; const a = l[Math.floor(Math.random() * l.length)], f = l.filter(m => m !== a);
    if(f.length && Math.random() < .5){ const b = f[Math.floor(Math.random() * f.length)], at = (p, q) => { q.g.updateMatrixWorld(true); const h = q.A.at("Head"); p.A.eye(p.g.worldToLocal(q.g.localToWorld(v.set(h.x, h.y + .85, h.z))), .8, 2400); }; at(a, b); K.later(420, () => { if(b.A && a.A && !b.trip) at(b, a); }); if(Math.random() < .6) a.A.go("talk", {to:lim(near(Math.atan2(b.g.position.x - a.g.position.x, b.g.position.z - a.g.position.z) - a.g.rotation.y) * 57.3, -40, 40)}); return; }
    a.A.go(Math.random() < .7 ? "idle" : "think");
  };
  K.tick((s, t, dt) => {
    const ms = Math.min(50, dt * 1000); clock += ms; let any = false; beat += ms; const on = beat > (K.slow ? 120 : 80); if(on) beat = 0;
    for(let i = going.length - 1; i >= 0; i--){ const [m, x] = going[i]; stride(m, x, ms); any = true; if(!x.trip){ going.splice(i, 1); if(o.gone) o.gone(); } }
    for(const m of M){ if(!m.A) continue; if(m.trip){ any = true; if(clock >= m.wait) stride(m, m, ms); continue; } m.A.beat = on; if(m.A.tick(ms)) any = true; }
    if(!reduced && !o.still() && (rest -= ms) < 0){ rest = 4200 + Math.random() * 5200; pair(); }
    return any;
  });
  for(const m of M) put(m);
  return {set, face, swing, leave, ready(to){ next = NEXT[to]; for(const m of M) plan(m, 1); }, stay(){ for(const m of M) plan(m, 0); }, has:r => !!M[r].A, at:r => M[r], leaving:() => going.map(([, x]) => x.ch), busy:() => going.length > 0 || M.some(m => m.trip), dim(r, x){ const m = M[r]; if(m.dim === x) return; m.dim = x; tint(m); }, go:(r, n, x) => { const m = M[r]; if(m.A && !m.trip && !reduced) m.A.go(n, x); }};
}
