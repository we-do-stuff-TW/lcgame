/* 讓手真的拿著牌。牌局怎麼走全由牌桌自己決定（table.js），這裡做兩件事：
   一、看牌桌剛發生什麼事，叫坐在那裡的人做對應的動作，其他人看過去。
   二、動作進行中的那幾張牌改由手帶著走：牌桌照樣把自己那份位置算好、寫好，畫面要畫之前（K.draw）這裡再把那幾張的位置蓋掉。
      牌桌的帳完全沒碰過，所以牌局不會等人、也不會算錯；放手時牌剛好在牌桌要它在的地方，蓋掉的那一層拿開，看不出交接。
      中途被打斷（下一件事來了）就很快滑回牌桌自己的位置。
   別家的牌只看得到背面、每張都一樣，所以「從哪一格抽」「插到哪一格」可以挑手搆得到的地方演，演完再把編號對回去。
   連線的時候別家的牌是假的編號，翻開來那一刻牌桌會把兩張的編號對調（swap 事件），這裡記著的也要跟著換。
   系統開了減少動態、手機直拿的左右兩家（牌不在他們面前）：只看、只比動作，不拿牌。 */
import { THREE, U, reduced } from "./show_kit.js";
import * as W from "./motion.js";
const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), HX = .5, HY = .67, HZ = .42;
const io = k => k * k * k * (10 - 15 * k + 6 * k * k), tx = [0, 0, 0], ty = [0], tv = [0, 0, 0], tw = [0], xyz = v => [v.x, v.y, v.z];
const PAN = [0, .55, 0, -.55], FAR = [0, .35, .6, .35];

export function watch(K, live){
  const S = K.S, ov = new Map(), pool = new Map(), rigs = {}, mtx = new THREE.Matrix4(), sc = V(), a = V(), b = V(), f = V(), n = V(), c = V(), q = Q(), q2 = Q(), e = new THREE.Euler(), deg = Math.PI / 180;
  let paused = false, now = 0, last = 0, rate = 1, clk = K.TB.clock(), at = 0, view = K.D, idle = 3500 + Math.random() * 3000, over = false, beatAt = 0, still = 0;      /* still＝牌局停著的時候已經動過幾次：在等人想牌，大家越來越不動 */

  /* ---- 蓋掉的那一層 ---- */
  const hold = id => { let o = ov.get(id); if(!o){ o = pool.get(id); if(!o) pool.set(id, o = {id, p:V(), q:Q(), s:1, p0:V(), q0:Q(), s0:1, tp:V(), tq:Q(), q1:Q(), ts:1, tt:V(), was:V(), v:[0, 0, 0], vt:0}); const t = K.tile(id); o.p.copy(t.p); o.q.copy(t.q); o.s = t.s; o.own = null; ov.set(id, o); o.v = t.v.slice(); o.vt = now; } o.p0.copy(o.p); o.q0.copy(o.q); o.s0 = o.s; o.t0 = now; o.mode = "stay"; o.rig = null; o.goal = false; o.end = null; o.arc = 0; o.delay = 0; o.ms = 1; o.rt = 0; o.on = o.met = false; o.ease = "io"; o.path = null; return o; };
  const free = id => { if(ov.delete(id)) S.moved.add(K.tile(id)); };
  /* 走到某個位置；沒給位置就是牌桌自己要它去的地方，到了就交還 */
  const go = (id, ms, k) => { const o = hold(id); k = k || {}; o.mode = "to"; o.ms = Math.max(1, ms); o.delay = k.delay || 0; o.arc = k.arc || 0; o.ease = k.ease || "io"; o.end = k.end || null; if(k.to){ o.tp.copy(k.to.p); o.tq.copy(k.to.q); o.ts = k.to.s || 1; } else o.goal = true; return o; };
  /* 動作做到一半被打斷（剛離手就被碰走、還在半路就要打下一張）：牌可能離要去的地方很遠，照距離給時間，不要一格飛過半張桌子 */
  const pace = (from, to, ms) => Math.max(ms, Math.min(340, 90 + from.distanceTo(to) * 13));
  const back = (id, ms) => { const o = ov.get(id), t = K.tile(id); return go(id, o && t.goal ? pace(o.p, t.goal.p, ms) : ms); };
  /* 從現在的位置、現在的速度算一條路到 tp（motion.js）：手放開的那一刻牌帶著手的速度飛出去，不會先頓一下。
     ease：in 越來越快、拍下去；fly 丟出去、落地時還在往前；其他＝到了慢慢停 */
  const plan = (o, ms) => {
    const A = xyz(o.p), B = xyz(o.tp), d = B.map((x, i) => (x - A[i]) / ms), hit = o.ease === "in" ? d.map(x => x * 2) : o.ease === "fly" ? [d[0] * .35, 0, d[2] * .35] : null;
    o.path = W.spline([0, ms], [A, B], o.v, null, hit); const rise = h => h ? W.spline([0, ms * .42, ms], [[0], [h], [0]], [0], [0], [o.ease === "io" ? 0 : -h * 3.4 / ms]) : null; o.up = rise(o.arc);
    /* 拍到一半被打斷：往下的速度是真的，剩下的高度不夠它煞車，會鑽進桌布再浮上來。比頭尾兩端都低就把往下的起步速度壓到剛好不過頭
       （頭尾加速度 0、尾速 0 的五次曲線，上限是 2.5 × 高度差 ÷ 時間）。沒有鑽下去的路一個數字都不動 */
    const y = Math.min(A[1], B[1]) - .02; for(let i = 1; i < 12; i++){ o.path.at(ms * i / 12, tx); ty[0] = 0; if(o.up) o.up.at(ms * i / 12, ty); if(tx[1] + ty[0] < y){ o.path = W.spline([0, ms], [A, B], [o.v[0], Math.max(o.v[1], -2.5 * Math.max(0, A[1] - B[1]) / ms), o.v[2]], null, hit); break; } }
    /* 邊走邊翻面：上面只看牌心多高，牌轉到一半角會往下伸。補花翻到一半就輪到下一個動作，牌從低處放開，角陷進桌布 .29（電腦卡一下才遇得到，2026-12-31）。
       比頭尾兩端都陷得深就把這段路拱起來，剛好讓角離開桌布；不會陷的路一個數字都不動 */
    const deep = (y, r, s) => y - s * [HX, HY, HZ].reduce((m, h, i) => m + Math.abs(b.set(+(i === 0), +(i === 1), +(i === 2)).applyQuaternion(r).y) * h, 0), least = Math.min(0, deep(A[1], o.q, o.s), deep(B[1], o.tq, o.ts));
    for(let n = 0, h = o.arc; n < 3; n++){
      let dip = 0; for(let i = 1; i < 16; i++){ const k = i / 16; o.path.at(ms * k, tx); ty[0] = 0; if(o.up) o.up.at(ms * k, ty); dip = Math.max(dip, least - deep(tx[1] + ty[0], q2.slerpQuaternions(o.q, o.tq, io(Math.min(1, k * 1.2))), o.s + (o.ts - o.s) * io(k))); }
      if(dip < .08) break; o.up = rise(h += dip * 1.3);
    }
    o.arc = 0; o.pt = now - o.vt < 60 ? o.vt : now; /* 位置是上一格的，時間也從上一格算起，不然換手的那一格牌會原地停一下 */ o.pms = ms; o.tt.copy(o.tp); o.q0.copy(o.q); o.s0 = o.s;
  };
  const step = o => {
    const t = K.tile(o.id); if(o.mode === "stay"){ o.v = [0, 0, 0]; o.vt = now; return; }
    if(o.mode === "hand"){
      const k = Math.min(1, Math.max(0, (now - o.t0 - o.delay) / o.ms)), h = io(k); o.was.copy(o.p); if(o.rt){ const g = Math.min(1, (now - o.rt) / o.rms); o.q.slerpQuaternions(o.q1, o.tq, io(g)); } grasp(o.rig, o.side, o.q, a);
      /* 手還沒到、牌還離得遠（連線打得快的時候）：照距離給時間，不要一格吸進手裡 */
      if(k > 0 && !o.met){ o.met = true; const d = o.p0.distanceTo(a); if(d > 2.5 && 40 + d * 13 > o.ms){ o.ms = 40 + d * 13; o.p.copy(o.p0); return; } }
      o.p.lerpVectors(o.p0, a, h); if(o.arc) o.p.y += Math.sin(k * Math.PI) * o.arc; o.s = 1; o.on = k >= 1;
      const dt = now - o.vt; if(dt > 0){ const w = 1 - Math.exp(-dt / 14); o.v = [(o.p.x - o.was.x) / dt, (o.p.y - o.was.y) / dt, (o.p.z - o.was.z) / dt].map((x, i) => o.v[i] + (x - o.v[i]) * w); o.vt = now; } return;
    }
    if(o.goal){ const g = t.goal; if(!g){ free(o.id); return; } o.tp.copy(g.p); o.tq.copy(g.q); o.ts = g.s || 1; }
    if(now < o.t0 + o.delay){ o.v = [0, 0, 0]; o.vt = now; return; }
    /* 還在路上，牌桌又要它去別的地方（剛打出去就被碰走、剛摸進來就打掉、整排又往旁邊讓一格）：從現在的速度轉過去 */
    if(!o.path) plan(o, o.ms); else if(o.tt.distanceToSquared(o.tp) > 1e-6){ const far = o.tt.distanceToSquared(o.tp) > .04; if(far) o.ease = "io"; plan(o, far ? pace(o.p, o.tp, o.pt + o.pms - now) : Math.max(60, o.pt + o.pms - now)); }
    /* 走完就是停住，速度歸零：不歸零的話每一格還在回報落地那一刻往下的速度，碰牌拍下去之後要往旁邊推，就從那個速度起步，整組沉進桌布 0.15 秒 */
    const u = Math.min(o.pms, now - o.pt), k = u / o.pms; o.path.at(u, tx, tv); o.p.set(tx[0], tx[1], tx[2]); if(o.up){ o.up.at(u, ty, tw); o.p.y += ty[0]; tv[1] += tw[0]; } o.v = k < 1 ? tv.slice() : [0, 0, 0]; o.vt = now;
    const h = io(Math.min(1, k * 1.2)); o.q.slerpQuaternions(o.q0, o.tq, h); o.s = o.s0 + (o.ts - o.s0) * io(k);
    if(k >= 1){ if(o.end){ const x = o.end; o.end = null; x(); } if(o.goal && (!t.busy || t.p.distanceToSquared(o.tp) < 1e-4)) free(o.id); }
  };
  /* 牌桌一格的順序：牌走完 → K.tick → 畫。拿在手上的牌，牌桌走的時候寫了它自己以為的位置，畫之前最後一刻蓋成手上的；剛好這一格才開始拿的也在這裡認，晚一格會看到牌往上跳、旁邊一道黑縫 */
  K.draw(() => { sync(); if(!ov.size) return;
    /* 剛打出去那張的銅框：牌桌以為牌已經落地，其實還在飛，框先不要亮 */
    if(ov.has(K.D.last)){ S.ring.visible = false; S.ringOn = 0; }
    for(const o of ov.values()) S.im.setMatrixAt(o.id, mtx.compose(o.p, o.q, sc.setScalar(o.s))); S.im.instanceMatrix.needsUpdate = true; });
  K.on(() => { for(const id of [...ov.keys()]) free(id); });
  /* 兩張牌對調編號：手上拿著的、記著的都換過去 */
  K.hear("swap", ({a, b}) => {
    const x = ov.get(a), y = ov.get(b), f = id => id === a ? b : id === b ? a : id; ov.delete(a); ov.delete(b); pool.delete(a); pool.delete(b); if(x){ x.id = b; ov.set(b, x); pool.set(b, x); } if(y){ y.id = a; ov.set(a, y); pool.set(a, y); }
    for(const r in rigs){ const w = rigs[r].w; w.ids = w.ids.map(f); w.dr = f(w.dr); if(rigs[r].key) rigs[r].key = rigs[r].key.split(",").map(v => f(+v)).join(); if(rigs[r].look) rigs[r].look.id = f(rigs[r].look.id);
      /* 正在做的那個動作也記著編號（等一下要抓哪張、放哪張），直接改在它手上那一份 */
      const x = rigs[r].x; if(x){ if(x.id !== undefined) x.id = f(x.id); if(x.ids) x.ids.forEach((v, i) => { x.ids[i] = f(v); }); } if(rigs[r].mix) rigs[r].mix.forEach((v, i) => { rigs[r].mix[i] = f(v); }); }
  });
  /* 手掌蓋著牌拿：牌心在手腕往指尖六成的地方、掌心下面剛好一個牌的厚度（牌怎麼轉，厚度就跟著變）。回傳牌桌座標 */
  const thick = (rig, qr, nr) => { let s = 0; for(const [x, h] of [[0, HX], [1, HY], [2, HZ]]){ b.set(+(x === 0), +(x === 1), +(x === 2)).applyQuaternion(qr); s += Math.abs(b.dot(nr)) * h; } return s * rig.u; };
  const grasp = (rig, side, qw, out) => { const H = rig.A.palm(side); f.set(0, 0, 1).applyQuaternion(H); n.set(0, -1, 0).applyQuaternion(H); q2.copy(rig.qi).multiply(qw); return out.copy(rig.A.at(side + "Hand")).addScaledVector(f, rig.A.len[side] * .60).addScaledVector(n, thick(rig, q2, n) + rig.A.thick[side] * .75).applyMatrix4(rig.A.root.matrixWorld).multiplyScalar(1 / U); };

  /* ---- 聲音：牌桌照自己的時間叫，牌還在手上的先收著，真的碰到那一格才放 ---- */
  const seatOf = o => !o || o.pan === undefined ? -1 : o.pan > .1 ? 1 : o.pan < -.1 ? 3 : o.far > .3 ? 2 : 0; let ours = false;
  for(const k of ["grab", "stand", "discard", "place", "clack"]) K.sfx(k, (o, next) => { const g = ours ? null : rigs[seatOf(o)], m = g && g.mute[k]; if(m === 1){ g.mute[k] = 2; return; } if(m === 3){ g.mute[k] = 0; return; } if(g && g.carry()){ g.mute[k] = 2; return; } return next(o); });
  /* 牌還在人手上、還在飛：牌桌以為落地的那一下先不要震，真的碰到才震 */
  K.TB.setCarried(id => ov.has(id)); K.on(() => K.TB.setCarried(null));
  const sound = (r, k, g) => { const h = K.SND.sfx[k]; if(!h) return; ours = true; try{ h({pan:PAN[r], far:FAR[r], gain:g === undefined ? 1 : g}); }finally{ ours = false; } };

  /* ---- 一個座位：動作從這裡問牌在哪、拿牌、放牌。位置一律是那個人自己的座標 ---- */
  const make = (r, A) => {
    const rig = {r, A, mute:{}, qi:Q(), u:U, w:{ids:[], pose:[], n:0, dr:null, rv:0, md:0, fl:0, mt:0}, slots:null, dir:V(), think:0};
    const loc = (p, out) => A.root.worldToLocal(out.copy(p).multiplyScalar(U)), arr = v => [v.x, v.y, v.z], vis = id => ov.get(id) || K.tile(id), carry = () => !reduced && !!A.wall;
    const place = () => { A.root.updateWorldMatrix(true, false); A.root.getWorldQuaternion(rig.qi).invert(); rig.u = U / A.size; }; place();
    const row = () => { const D = K.D; return D.drawn[r] === null ? D.hand[r].slice() : D.hand[r].concat(D.drawn[r]); };
    /* 牌排往他右手邊的方向（牌桌座標） */
    const right = () => { const h = K.D.hand[r]; if(h.length > 1) rig.dir.subVectors(K.tile(h[h.length - 1]).goal.p, K.tile(h[0]).goal.p).normalize(); return rig.dir; };
    const T = {
      rig, here:id => arr(loc(vis(id).p, c)), quat:id => vis(id).q, goal:id => arr(loc(K.tile(id).goal.p, c)), goalQ:id => K.tile(id).goal.q, ms:x => x / rate,
      /* 要這樣拿那張牌，手腕得在哪 */
      grip(side, P, qw, h, floor){ const sg = side === "Left" ? 1 : -1; let x = P[0], z = P[2] - .3, y = P[1]; for(let i = 0; i < 3; i++){ q.setFromEuler(e.set(h.p * deg, A.yaw(side, x, z) - sg * h.w * deg, -sg * h.r * deg, "YXZ")); f.set(0, 0, 1).applyQuaternion(q); n.set(0, -1, 0).applyQuaternion(q); q2.copy(rig.qi).multiply(qw); const d = thick(rig, q2, n) + A.thick[side] * .75; x = P[0] - f.x * A.len[side] * .6 - n.x * d; y = P[1] - f.y * A.len[side] * .6 - n.y * d; z = P[2] - f.z * A.len[side] * .6 - n.z * d; } return [x, floor === undefined ? y : Math.max(y, floor), z]; },
      /* 手掌貼在一張躺著的牌上面。牌就在自己立著的那排前面，掌根一定要從那排的頂上過去，所以手掌要斜多少是算出來的，寫回 h.p */
      palm(side, P, h){ const sg = side === "Left" ? 1 : -1, w = A.yaw(side, P[0], P[2]) - sg * h.w * deg, l = A.len[side] * .55, y0 = P[1] + HZ * rig.u + A.thick[side] + .02, at = s => { const k = Math.cos(s) * l; return [P[0] - Math.sin(w) * k, y0 + Math.sin(s) * l, P[2] - Math.cos(w) * k]; }; let s = h.p * deg, o = at(s); if(A.wall){ const lo = A.wall.top + A.thick[side] + .03, d = A.wall.n.x * o[0] + A.wall.n.z * o[2]; if(d < A.wall.d + .42 && o[1] < lo){ s = Math.asin(Math.min(.8, (lo - y0) / l)); o = at(s); o[1] = Math.max(o[1], lo); } } h.p = s / deg; return o; },
      /* 往椅背靠最多能靠多少度：鏡頭在高處，人往後倒頭頂反而往畫面上緣跑，對面那位尤其頂著邊 */
      back(m){ const cam = K.S.camera, top = 1 - 8 / innerHeight; for(let l = m; l > 2; l -= 1.5){ const p = {lean:-l, nod:-5, push:l * .006}; if(A.root.localToWorld(A.crown(p)).project(cam).y < top) return l; } return 2; },
      /* 搆得到就原地；搆不到就沿著肩膀的方向收回來。b＝身體要跟著傾多少 */
      reach(side, W){ const v = V(...W), x = A.body(side, v), m = x.miss; if(m > 0){ c.subVectors(x.sh, v).normalize(); v.addScaledVector(c, m); if(A.wall && v.y < A.wall.top + .1 && A.wall.n.dot(v) > A.wall.d - .5) v.y = A.wall.top + .1; } return {w:arr(v), b:{lean:x.lean, side:x.side, turn:x.turn, push:x.push, rise:x.rise}, miss:m}; },
      /* 剛打的那張還在他手上就被別人碰走：牌已經是別人在拿，他手上剩下的動作不准再碰它 */
      mine:id => { const o = ov.get(id); return !o || !o.own || o.own === rig; },
      take(id, side, k){ if(!T.mine(id)) return; const o = hold(id); o.mode = "hand"; o.rig = rig; o.side = side; o.ms = k.ms || 60; o.delay = k.delay || 0; o.arc = k.arc || 0; },
      turn(id, qw, ms){ const o = ov.get(id); if(!o || o.mode !== "hand") return; o.q1.copy(o.q); o.tq.copy(qw); o.rt = now; o.rms = ms; },
      put(id, ms, k){ if(ov.has(id) && T.mine(id)) go(id, ms, k); }, toss(id, ms, arc, end){ const o = ov.get(id), g = K.tile(id).goal; if(!o || !T.mine(id)) return end(); go(id, g && o.p.distanceTo(g.p) > 11 ? pace(o.p, g.p, ms) : ms, {arc, ease:"fly", end}); },
      /* 牌真的碰到桌子：聲音、旁邊的牌跟著一震 */
      land(id, k, g, h, reach){ const o = vis(id); T.touch(k, g); K.TB.jolt({p:o.p, h, reach, but:id}); },
      touch(k, g){ const m = rig.mute[k]; rig.mute[k] = m === 1 ? 3 : 0; if(m) sound(r, k, g); }, play:(k, g) => sound(r, k, g),
      /* 出哪一格：摸什麼打什麼就拿最右邊那張，其他時候從手邊抽 */
      pick(id, drawn, only){
        const w = rig.w, o = ov.get(id), i = w.ids.indexOf(id); if(o && o.mode === "hand" && now - o.t0 > o.delay + o.ms * .7){ if(!only) lineup(w, i); return {held:true, at:arr(loc(o.p, c)), q:o.q}; }
        if(only || i < 0) return {at:arr(loc(vis(id).p, c)), q:vis(id).q, far:true};
        let j = i; if(!drawn){ let best = 9; for(let k = 0; k < w.n - (w.dr === null ? 0 : 1); k++){ const x = loc(w.pose[k].p, c).x, d = Math.abs(x + .55) + Math.random() * .55; if(d < best){ best = d; j = k; } } }
        /* 按住的時候就記是誰按的：手還沒拿走就被打斷（放槍後馬上有人胡），cut 才認得它。不記的話沒有人負責，它會站在他面前到下一局 */
        lineup(w, j); const h = hold(id), g = w.pose[j]; h.rig = rig; h.p.copy(g.p); h.q.copy(g.q); return {at:arr(loc(g.p, c)), q:h.q, far:drawn};
      },
      /* 牌排靠右那一頭，手要推的地方 */
      end(){ const h = K.D.hand[r]; loc(K.tile(h[h.length - 1] === undefined ? 0 : h[h.length - 1]).goal.p, c); return [c.x + .12, A.wall.top + Math.max(A.thick.Right + .03, A.drop("Right", 12, .1) + .02), c.z - .30]; },
      close(ms){ if(!rig.slots) return; rig.slots = null; for(const id of row()) if(ov.has(id) && !ov.get(id).goal) back(id, ms); },
      /* 理牌：a 格那張移到 b 格，中間的讓一格。都是看起來而已，最後每一格都還是有一張牌，一起交還就看不出來 */
      shuffle(){
        if(!carry()) return null; const ids = row(), m = ids.length - (K.D.drawn[r] === null ? 0 : 1); if(m < 5 || rig.slots || ids.some(id => ov.has(id) || K.tile(id).busy)) return null;
        const near = []; for(let k = 0; k < m; k++){ const x = loc(K.tile(ids[k]).goal.p, c).x; if(x > -1.5 && x < .55) near.push(k); } if(near.length < 3) return null;
        const w = Math.min(near.length - 1, 2 + Math.floor(Math.random() * 3)), s = Math.floor(Math.random() * (near.length - w)), fl = Math.random() < .5, i = near[fl ? s : s + w], j = near[fl ? s + w : s], pose = ids.map(id => K.tile(id).goal); let dead = false; rig.mix = ids;
        return {a:arr(loc(pose[i].p, c)), b:arr(loc(pose[j].p, c)), q:pose[i].q, take(){ T.take(ids[i], "Right", {ms:60}); }, shift(ms){ const d = i < j ? 1 : -1; for(let k = i + d, x = 0; k !== j + d; k += d) go(ids[k], ms, {to:pose[k - d], delay:x++ * 25}); }, put(ms){ if(ov.has(ids[i])) go(ids[i], ms, {to:pose[j], ease:"in"}); }, done(){ if(dead) return; dead = true; rig.mix = null; tidy(100); }};
      },
      /* 碰：三張先聚到手掌下面的半空、一起拍下去、再推到右手邊的定位。拍在哪裡挑手搆得到的地方 */
      gather(ids){
        const d = right().clone(), to = ids.map(id => K.tile(id).goal), m = ids[1] === undefined ? 0 : 1; let k = 1.5, at_, best = 9; for(let i = 1.5; i < 7.6; i += .5){ const p = arr(loc(c.copy(to[m].p).addScaledVector(d, -i), c)), x = T.reach("Right", T.palm("Right", p, {p:12, w:6})), y = x.miss * 5 + x.b.lean * .012 + i * .05; if(y < best){ best = y; k = i; at_ = p; } }
        const near = to.map((g, i) => ({p:g.p.clone().addScaledVector(d, -k + (i < 3 ? (i - 1) * -.1 : 0)), q:g.q.clone(), s:1})), far = Math.max(...near.map((g, i) => vis(ids[i]).p.distanceTo(g.p))), hit = Math.max(260, T.ms(538 - 170), 75 + far * 10.5); /* 打得快也要等最遠那張飛到：被碰的那張可能在對面，不到兩百毫秒飛過半張桌子，一格會跳四張牌寬。10.5＝一格最多走三張寬 */ let dead = false;
        return {at:at_, to:arr(loc(to[m].p, c)), hit, lift(ms){ ids.forEach((id, i) => { go(id, ms - i * 12, {delay:i * 12, arc:.9, ease:"io", to:{p:near[i].p.clone().add(V(0, 1.15, 0)), q:near[i].q.clone().multiply(q.setFromAxisAngle(b.set(1, 0, 0), -.35)), s:1}}).own = rig; }); }, slam(ms){ ids.forEach((id, i) => go(id, ms, {to:near[i], ease:"in"})); }, push(ms){ dead = true; ids.forEach(id => go(id, ms, {ease:"out"})); }, done(){ if(!dead){ dead = true; ids.forEach(id => back(id, 110)); } }};
      }
    };
    /* 抽掉第 j 格之後，剩下的照順序站在剩下的格子上。牌桌過一會兒會把摸進來那張插進去、整排重排（lay），順序變了就照新的順序再站一次 */
    const lineup = (w, j) => { rig.slots = []; for(let k = 0; k < w.n; k++) if(k !== j) rig.slots.push({p:w.pose[k].p, q:w.pose[k].q}); stand(80); };
    const stand = ms => { const l = row(); if(l.length !== rig.slots.length) return; rig.key = l.join(); l.forEach((id, k) => { const s = rig.slots[k], v = vis(id); if(v.p.distanceToSquared(s.p) < 1e-4 || !ov.has(id)){ const o = hold(id); o.p.copy(s.p); o.q.copy(s.q); o.p0.copy(s.p); o.q0.copy(s.q); } else if(v.mode !== "hand") go(id, pace(v.p, s.p, ms), {to:s}); }); };
    /* 收拾：這一排上還被蓋著的牌，照現在看起來的左右順序對回真的那一張，再滑回定位 */
    const tidy = ms => { rig.slots = null; const l = row().filter(id => ov.has(id) && !ov.get(id).goal); if(!l.length) return; const d = right(), g = l.map(id => { const o = ov.get(id); return {p:o.p.clone(), q:o.q.clone(), x:o.p.dot(d)}; }).sort((x, y) => x.x - y.x); l.sort((x, y) => K.tile(x).goal.p.dot(d) - K.tile(y).goal.p.dot(d)).forEach((id, k) => { const o = hold(id); o.p.copy(g[k].p); o.q.copy(g[k].q); if(o.p.distanceToSquared(K.tile(id).goal.p) < 1e-4) free(id); else back(id, ms); }); };
    rig.T = T; rig.tidy = tidy; rig.carry = carry; rig.place = place; rig.loc = loc;
    rig.follow = () => { if(rig.slots){ const l = row(); if(l.length === rig.slots.length && l.join() !== rig.key){ rig.key = l.join(); l.forEach((id, k) => { const s = rig.slots[k], o = hold(id); o.p.copy(s.p); o.q.copy(s.q); }); } } };
    /* 還抓在手上的、按住還沒拿走的（動作被打斷）送回牌桌。後面那種是從自己那排牌裡出去，要越過牌牆（兩層高 1.68），所以提高 1.9 */
    rig.cut = next => { hush(next);  for(const o of ov.values()) if(o.rig === rig && o.mode !== "to" && o.id !== rig.keep){ const wait = o.mode === "stay", b = back(o.id, 110); if(wait) b.arc = 1.9; } tidy(110); };
    /* 牌桌叫聲音的那一刻，這裡還不知道發生什麼事（同一格稍後才看得到），所以先收下；沒有動作要接手就馬上補放 */
    const hush = rig.hush = next => { for(const k in rig.mute) if(rig.mute[k] && !(next && next.includes(k))){ if(rig.mute[k] === 2) sound(r, k); rig.mute[k] = 0; } rig.arm = next; };
    snap(rig); return rig;
  };
  const snap = g => { const D = K.D, r = g.r, w = g.w; let i = 0, m = 0; for(const id of D.hand[r]){ w.ids[i] = id; w.pose[i++] = K.tile(id).goal; } if(D.drawn[r] !== null){ w.ids[i] = D.drawn[r]; w.pose[i++] = K.tile(D.drawn[r]).goal; } w.n = i; w.ids.length = i; w.dr = D.drawn[r]; w.rv = D.river[r].length; w.md = D.melds[r].length; w.fl = D.flowers[r].length; for(const l of D.melds[r]) m += l.length; w.mt = m; };

  /* ---- 發生什麼事 ---- */
  const act = (g, name, x, mute) => { g.keep = x.id === undefined ? -1 : x.id; if(!g.carry()) mute = null; g.cut(mute); g.keep = -1; g.A.T = g.carry() ? g.T : null; for(const k of mute || []) if(g.mute[k] !== 2) g.mute[k] = 1; g.think = 0; g.x = x; return g.A.go(name, x); };
  /* 其他人看過去：不會同時轉頭，也不是每次都看 */
  const others = (r, id, k, ms) => { if(reduced) return; for(const x of [1, 2, 3]){ const g = rigs[x]; if(!g || x === r || Math.random() > .85) continue; const t = 90 + Math.random() * 260; g.look = {t:now + t, id, k:k * (.8 + Math.random() * .4), ms:ms * (.8 + Math.random() * .5)}; } };
  /* 有人喊吃碰槓：事件比牌桌動手早，這時候 D 還是喊之前的樣子 */
  const shout = r => { const D = K.D, g = rigs[r]; if(!g || !D || D.last === null) return; act(g, "ready", {at:g.rig_at(D.last)}); others(r, D.last, .5, 700); };
  let wonAt = 0; const won = W => {
    over = true; wonAt = performance.now(); const r = W[0]; for(const x of [1, 2, 3]){ const g = rigs[x]; if(!g) continue; if(W.includes(x)) act(g, "hu", {table:true});
      else{ const h = r ? rigs[r] && rigs[r].A.root.localToWorld(V(0, 2.4, .4)) : V(0, .4, 5.6); act(g, "lose", {at:h && (h => [h.x, h.y, h.z])(g.A.root.worldToLocal(h)), wait:Math.random() * 260, hold:4600}); } } };
  K.hear("chi pong kong", e => { if(e.seat) shout(e.seat); }); K.hear("over", e => { if(e.result.wins.length) won(e.result.wins.map(w => w.seat)); else over = true; });
  const see = g => {
    const D = K.D, r = g.r, w = g.w; let m = 0; for(const l of D.melds[r]) m += l.length;
    if(D.river[r].length < w.rv) w.rv = D.river[r].length;      /* 剛打的被吃碰走了：下一張才認得出是新的 */
    if(m > w.mt){ const l = D.melds[r].length > w.md ? D.melds[r][D.melds[r].length - 1] : null, x = l ? l.slice() : null; act(g, "call", x ? {ids:x} : {}, x ? ["place", "clack"] : []); }
    else if(D.river[r].length > w.rv){ const id = D.river[r][D.river[r].length - 1]; act(g, "discard", {id, drawn:id === w.dr}, ["grab", "discard"]); others(r, id, .5, 900); }
    else if(D.flowers[r].length > w.fl){ const l = D.flowers[r], id = l[l.length - 1]; act(g, "flower", l.length - w.fl === 1 && id === w.dr ? {id} : {}, id === w.dr ? ["place"] : []); }
    else if(D.drawn[r] !== w.dr && D.drawn[r] !== null){ const id = D.drawn[r], t = K.tile(id); if(t.goal && t.p.distanceTo(t.goal.p) > 1.5){ act(g, "draw", {id}, ["grab", "stand"]); if(Math.random() < .4) others(r, id, .35, 600); } }
    else return; still = 0; snap(g);
  };
  /* 整副重來（換一局、跳到別的牌面）：全部交還，重新認一次 */
  const renew = () => { view = K.D; over = false; for(const id of [...ov.keys()]) free(id); wonAt = 0; for(const r in rigs){ const g = rigs[r]; g.slots = null; g.mute = {}; g.look = null; g.think = 0; g.A.relax(); g.place(); g.slots = null; for(const id of [...ov.keys()]) free(id); snap(g); } K.wake(); };
  const sync = () => { if(!K.D) return; if(K.D !== view) renew(); for(const r of [1, 2, 3]) if(rigs[r] && rigs[r].A === live[r]) see(rigs[r]); };
  K.tick((s, ms) => {
    const dt = last ? Math.min(80, ms - last) : 16; last = ms; if(!K.D || paused) return false; now += dt; if(now - at > 400){ const x = K.TB.clock(); if(x > clk) rate = Math.min(3, Math.max(.3, (x - clk) / (now - at))); clk = x; at = now; }
    sync();
    /* 只有呼吸：這一格畫一次就好。手上有牌、在做動作：連著畫 */
    let any = ov.size > 0, busy = 0, air = false; const slow = K.slow ? 34 : 0, beat = now - beatAt > (slow ? 95 : 48); if(beat) beatAt = now;
    for(const r of [1, 2, 3]){
      const A = live[r]; if(!A){ if(rigs[r]){ rigs[r].cut(); delete rigs[r]; } continue; } if(!rigs[r] || rigs[r].A !== A){ if(rigs[r]) rigs[r].cut(); rigs[r] = make(r, A); rigs[r].rig_at = id => { const v = rigs[r].loc(K.tile(id).p, c); return [v.x, v.y, v.z]; }; }
      const g = rigs[r]; g.follow(); if(!A.acting && !g.slots) snap(g); g.hush(A.acting ? g.arm : null);
      if(g.look && now > g.look.t){ const l = g.look; g.look = null; A.eye(A.v(g.rig_at(l.id)), l.k, l.ms); }
      A.gap = slow; A.beat = beat; if(A.tick(dt)) air = true; if(A.acting){ busy++; any = true; }
      /* 輪到他、摸完還沒打：想一下 */
      if(!reduced && !over && !A.acting && K.D.drawn[r] !== null && K.G && K.G.turn === r){ g.think += dt; if(g.think > 700){ g.think = -5000; g.A.T = g.carry() ? g.T : null; A.go(Math.random() < .7 ? "think" : "sort"); } }
    }
    for(const o of ov.values()) step(o);
    /* 沒事的時候：一次一個人動，另外兩位只有呼吸 */
    if(!reduced && !over && (idle -= dt) < 0){ idle = (2600 + Math.random() * 4200) * (1 + Math.min(4, still++ * .7)); const l = [1, 2, 3].filter(r => rigs[r] && !rigs[r].A.acting && !(K.G && K.G.turn === r)); if(l.length && busy < 2){ const g = rigs[l[Math.floor(Math.random() * l.length)]]; g.A.T = g.carry() ? g.T : null; const x = Math.random(); g.A.go(x < .55 ? "idle" : x < .8 ? "sort" : "think"); } }
    /* 只有呼吸的時候，兩拍中間那幾格不必再疊細（S.air，table.js）：不然桌子從來不會停，筆電會一直燙 */
    if(any) S.dirty = Math.max(S.dirty, 2); else if(air){ S.dirty = Math.max(S.dirty, 1); S.air = ms + 250; } return false;
  });
  return {
    rigs, ov, renew,
    /* 結算頁蓋著的時候看不到桌子：停 */
    pause:on => { paused = on; },
    /* 胡的那一刻到現在幾毫秒（沒有就是 0）、胡的人還在不在高興 */
    since:() => wonAt ? performance.now() - wonAt : 0, cheer:() => [1, 2, 3].some(r => rigs[r] && rigs[r].A.acting === "hu")
  };
}
