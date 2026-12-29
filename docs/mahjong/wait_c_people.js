/* 坐下來等（wait_c.js）的人：走過來、拉開椅子坐下、起身走掉，還有換角色時坐到對面給我看的那一位。
   人是 actor.js，步伐借抓位那一套（grab_walk.js）：腳踩在哪先排好，身體從上面過去。這裡只挑路的後半段，從書櫃前面的暗處開始走，不用等他繞一整圈。
   模型還沒到、拿不到：椅子先拉開，名字照樣立著，拿不到就空著，不擋「開始」 */
import { THREE, PPL, reduced, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { CHAIR as TABLE, wall } from "./people.js";
import { trip, legs, tall, plant, sink, OUT } from "./grab_walk.js";
import { Q, io } from "./room_set.js";

/* 直拿：左右兩邊的椅子會在畫面外，三張椅子一起搬到對面排一列，三位都跟我面對面。橫的跟牌桌同一張表，進牌桌時人不會跳位子 */
export const ROW = 3.0, SEAT = {wide:TABLE.wide, port:{1:{p:[ROW, -1.18, -6.72], face:0, to:-.10, k:1.0}, 2:{p:[0, -1.18, -6.72], face:0, to:0, k:1.0}, 3:{p:[-ROW, -1.18, -6.72], face:0, to:.10, k:1.0}}};
const mix = (a, b, k) => a + (b - a) * k, near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;

/* eye()＝我的眼睛在哪（鏡頭停好的那個位置，不是正在滑的）。sat(r)＝他坐下的那一刻 */
export function folk(K, R, {eye, sat, snd}){
  const S = K.S, FLOOR = -R.X.TABLE_H + .03, on = {1:null, 2:null, 3:null}, leaving = new Set(), chair = {}; let port = false, guest = null, last = 0, idle = 5200;
  for(const r of [1, 2, 3]){ const c = R.chair(r); if(c){ R.keep(c, "position"); R.keep(c, "visible"); chair[r] = {g:c, out:0, y:c.position.y, yaw:c.rotation.y}; K.on(() => { c.rotation.y = chair[r].yaw; }); } }
  const spec = r => SEAT[port ? "port" : "wide"][r], home = r => port ? {x:spec(r).p[0], z:-7.55, yaw:0} : {x:Math.sin(r * Q) * 7.55, z:Math.cos(r * Q) * 7.55, yaw:r * Q + Math.PI};
  const pull = r => { const c = chair[r]; if(!c) return; const h = home(r), d = c.out * OUT * .8; c.g.position.set(h.x - Math.sin(h.yaw) * d, c.y, h.z - Math.cos(h.yaw) * d); c.g.rotation.y = h.yaw; K.wake(); };
  const slide = (r, v, ms) => { const c = chair[r]; if(!c) return; const a = c.out; R.run("chair" + r, ms, k => { c.out = a + (v - a) * k; pull(r); }, io); };

  /* ---- 擺好坐姿 ---- */
  const place = (x, keepPose) => {
    const {a, g, r} = x, c = spec(r), cur = {...a.cur}; g.position.set(...c.p); g.rotation.y = c.face + c.to; g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = null; const at = eye(); if(r === 2 || !port) a.wall = wall(g, r, at);
    a.rebase({}); a.rebase(facing(g, a, {position:at})); if(keepPose) a.set(cur);
  };
  /* 淡進淡出：先只畫一次深度再畫顏色，不然會看穿頭髮看到後腦（跟 grab_base.js 的 ghost 同一招） */
  const veil = x => { const l = []; x.a.root.traverse(n => { if(n.isSkinnedMesh) l.push(n); }); x.skin = l; const dm = new THREE.MeshBasicMaterial({colorWrite:false, transparent:true, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1}); x.dm = dm; for(const n of l){ const d = new THREE.SkinnedMesh(n.geometry, dm); d.bind(n.skeleton, n.bindMatrix); d.bindMode = n.bindMode; d.frustumCulled = false; d.renderOrder = 1; n.add(d); n.renderOrder = 2; n.material.transparent = true; } };
  const show = (x, v) => { x.see = v; x.g.visible = v > .01; for(const n of x.skin) n.material.opacity = v; K.wake(); };
  /* 變暗：臉是另外投上去的一張畫，不吃材質的顏色，在上光之前把整張顏色一起乘才會真的退後（跟 grab_base.js 的 dimmer 同一段，連記號都一樣，兩邊共用編好的著色器） */
  const dimmer = x => { x.dim = {value:1}; x.a.root.traverse(n => { if(!n.isMesh || !n.material.isMeshBasicMaterial || n.material.colorWrite === false) return; const m = n.material; if(m.userData.dim){ x.dim = m.userData.dim; return; } const f = m.onBeforeCompile, key = m.customProgramCacheKey(), D = m.userData.dim = x.dim; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.uniforms.uDim = D; s.fragmentShader = "uniform float uDim;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uDim;"); }; m.customProgramCacheKey = () => "grab-dim" + key; m.needsUpdate = true; }); };
  const tint = (x, v) => { if(x.lit === v) return; const a = x.dim.value; x.lit = v; R.run("dim" + x.g.id, 260, k => { x.dim.value = a + (v - a) * k; }); };
  /* 第一次畫他之前先在背後編好著色器：不編的話，他出現的那一格整桌停住 */
  const fresh = async (ch, r) => {
    const a = await actor(ch); if(K.dead){ if(a) a.dispose(); return null; } if(!a) return null; const g = new THREE.Group(); g.add(a.root); g.visible = false; const x = {a, g, r, ch, see:1, lit:1, trip:null}; dimmer(x); veil(x);
    const {comp} = K.TB.fps(); S.r.setRenderTarget(comp ? comp.renderTarget1 : null); const L = [...S.r.compile(g, S.camera, S.scene)], raw = m => { const p = S.r.properties.get(m).currentProgram; return !p || !p.isReady(); }; S.r.setRenderTarget(null); for(let i = 0; i < 24 && L.some(raw); i++) await sleep(40);
    if(K.dead){ a.dispose(); return null; } S.scene.add(g); x.off = K.own(() => { a.dispose(); x.dm.dispose(); g.removeFromParent(); }); return x;
  };
  const drop = x => { if(x && x.off){ x.off(); x.off = null; hold(); } };
  /* 模型的圖只留用得到的（手機放不下）。正在走掉的也算：名單先拿掉的話，他走到一半會變成一團黑 */
  const want = {1:"", 2:"", 3:""}; let extra = []; const hold = l => { if(l) extra = l; if(!K.dead) PPL.keepOnly("room", [...new Set([...Object.values(want), ...[...leaving].map(x => x.ch), guest && guest.ch, ...extra].filter(Boolean))]); };

  /* ---- 走路 ---- in＝走進來坐下，不然就是起身走掉。wide 的左右兩位沿著桌子從書櫃那頭過來，臉朝著我；對面那位（直拿的三位）從旁邊繞過桌角 */
  const route = (r, inn) => { const far = r === 2 || port, dx = port ? spec(r).p[0] : 0, side = port ? (r === 3 ? -1 : 1) : 1; if(far) return inn ? {p:side > 0 ? 1 : 3, to:2, d:side > 0 ? 1 : -1, dx} : {p:2, to:side > 0 ? 1 : 3, d:side > 0 ? -1 : 1, dx}; return inn ? {p:2, to:r, d:r === 1 ? -1 : 1, dx} : {p:r, to:2, d:r === 1 ? 1 : -1, dx}; };
  const walk = (x, inn, done) => {
    const c = spec(x.r), n = route(x.r, inn), M = {A:x.a, g:x.g}; x.g.scale.setScalar(c.k); x.M = M; delete M.legs; const l = legs(M), w = trip(M, n.p, n.to, {d:n.d, lane:[0, 0, 0]}, {leg:(l.a + l.b) * c.k * .93, k:c.k, pace:.92}), span = w.end - w.UP;
    x.trip = {w, n, inn, done, was:{...x.a.cur}, t0:performance.now() - (inn ? w.UP + span * .50 : 0), from:inn ? w.UP + span * .50 : 0, end:inn ? w.all : w.UP + span * .56, c, sat:false};
  };
  const stroll = (x, ms, dt) => {
    const T = x.trip, {w, c, n, inn, M} = Object.assign(T, {M:x.M}), t = ms - T.t0, o = w.at(Math.min(t, w.all)), {a, g} = x, e = o.stand, yaw = o.yaw, k = c.k;
    const seat = c.p, lx = Math.cos(o.h), lz = -Math.sin(o.h);
    g.position.set(mix(seat[0], o.x + n.dx, e) + lx * o.sway * e, mix(seat[1], FLOOR + k * tall(M), e) + o.lift * k, mix(seat[2], o.z, e) + lz * o.sway * e); g.rotation.y = yaw + near(c.face + c.to - yaw) * (1 - e);
    const b = inn ? 0 : 1 - Math.min(1, t / 150), P = {}; for(const q in o.pose) P[q] = mix(o.pose[q], T.was[q] === undefined ? o.pose[q] : T.was[q], b * b); a.set(P); a.tick(dt);
    if(o.feet){ const F = o.feet.map(f => ({...f, x:f.x + n.dx, up:f.up * k})); g.updateMatrixWorld(true); g.position.y -= sink(M, g.position.x, g.position.y, g.position.z, g.rotation.y, k, F, FLOOR) * e; g.updateMatrixWorld(true); F.forEach((f, i) => plant(M, i ? "Right" : "Left", f, FLOOR, e)); }
    /* 從暗處走出來、走回暗處 */
    const u = t - T.from; show(x, inn ? Math.min(1, u / 260) : Math.min(1, (T.end - t) / 300));
    if(chair[x.r]){ const v = inn ? 1 - o.chair[1] : 1 - o.chair[0]; if(inn ? o.chair[1] > 0 : true){ chair[x.r].out = v; pull(x.r); } }
    if(o.step) snd("puck", {gain:.06, far:.5, pan:Math.max(-.5, Math.min(.5, g.position.x / 12))});
    if(inn && !T.sat && t > w.hit){ T.sat = true; sat(x.r); }
    if(t >= T.end){ x.trip = null; T.done(); }
  };

  /* ---- 誰坐哪 ---- how：walk 走進來、fade 本來就坐在那裡（我剛進來） */
  const no = {1:0, 2:0, 3:0};
  const set = async (r, ch, how) => {
    const old = on[r], me = ++no[r]; want[r] = ch; if(old && old.ch === ch && ch) return hold(); if(old){ on[r] = null; ch && how !== "walk" ? swap(old) : go(old); } hold(); if(!ch) return;
    if(how === "walk" && !reduced) slide(r, 1, 360);
    const x = await fresh(ch, r); if(!x || no[r] !== me){ drop(x); if(!x && no[r] === me){ slide(r, 0, 300); sat(r); } return; }
    on[r] = x; x.hid = !!guest && r === 2;
    if(how === "walk" && !reduced && !x.hid){ walk(x, true, () => { place(x, true); show(x, 1); a_(x, "sit"); chair[r] && slide(r, 0, 120); K.later(520, () => { if(on[r] === x && !x.a.acting) x.a.go("talk"); }); }); stroll(x, performance.now(), 16); }
    else{ slide(r, 0, 1); place(x); show(x, 0); if(!x.hid) fade(x, 1, 260); sat(r); }
  };
  const a_ = (x, name) => x.a.play(name, {T:520});      /* 從走路最後那個姿勢慢慢回到自己平常的坐姿，手不會跳 */
  const fade = (x, v, ms, f) => { const a = x.see; R.run("see" + x.g.id, ms, (_, k) => { show(x, a + (v - a) * k); if(k >= 1 && f) f(); }); };
  const swap = x => { leaving.add(x); fade(x, 0, 160, () => { leaving.delete(x); drop(x); }); };
  const go = x => { if(reduced || x.hid) return swap(x); leaving.add(x); x.a.relax(); if(x.trip){ return swap(x); } walk(x, false, () => { leaving.delete(x); drop(x); if(!on[x.r]) slide(x.r, 0, 420); }); };

  /* ---- 換角色：他坐到對面給我看 ---- 對面本來有人的話先讓一下，看完再回來 */
  let ask = 0; const pose = {n:0};
  const view = async (ch, dir) => {
    const me = ++ask; if(!ch){ const g = guest; guest = null; if(g){ leaving.add(g); fade(g, 0, 200, () => { leaving.delete(g); drop(g); }); } const x = on[2]; if(x && x.hid){ x.hid = false; place(x); fade(x, 1, 300); } return; }
    if(!guest) guest = {none:true}; const y = on[2]; if(y && !y.hid){ y.hid = true; if(y.trip){ const t = y.trip; y.trip = null; slide(2, 0, 200); if(!t.sat) sat(2); } fade(y, 0, 200); }
    const x = await fresh(ch, 2); if(!x) return false; if(me !== ask || !guest){ drop(x); return; }
    const old = guest; guest = x; if(old.a){ leaving.add(old); fade(old, 0, 150, () => { leaving.delete(old); drop(old); }); }
    place(x); show(x, 0); const p0 = x.g.position.x; K.later(old.a ? 90 : 0, () => { if(guest !== x) return; fade(x, 1, 210); R.run("come", 300, k => { x.g.position.x = p0 + dir * .55 * (1 - k); }); if(!reduced && ++pose.n % 3 === 1) x.a.go("talk"); }); return true;
  };

  K.tick((s, ms) => {
    const dt = Math.min(50, last ? ms - last : 16); last = ms; let any = false; const gap = K.slow ? 34 : 0, L = [on[1], on[2], on[3], guest, ...leaving].filter(x => x && x.a);
    for(const x of L){ if(x.trip){ stroll(x, ms, dt); any = true; continue; } if(!x.g.visible) continue; x.a.gap = gap; if(x.a.tick(dt)) any = true; }
    /* 等的時候：隔幾秒有一個人動一下，看看旁邊、摸摸下巴 */
    const calm = [on[1], on[2], on[3], guest].filter(x => x && x.a && !x.trip && x.g.visible && !x.a.acting); if(!reduced && calm.length && (idle -= dt) < 0){ calm[Math.floor(Math.random() * calm.length)].a.go(Math.random() < .72 ? "idle" : "think"); idle = 4200 + Math.random() * 5200; }
    return any;
  });
  return {set, view, hold, spec, tint:(r, v) => { const x = on[r]; if(x) tint(x, v); },
    /* 鏡頭換了位置、手機轉方向：全部重新坐好 */
    seat(p){ const turned = port !== p; port = p; for(const r of [1, 2, 3]){ if(turned && chair[r]) chair[r].out = 0; pull(r); const x = on[r]; if(x){ if(x.trip){ const t = x.trip; x.trip = null; show(x, 1); if(!t.sat) sat(r); } place(x); } } if(guest && guest.a) place(guest); }};
}
