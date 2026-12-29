/* 等待畫面 a（wait_a.js）桌邊的人：走進來坐下、起來走掉、砌自己面前那排牌。
   人不准憑空出現：從畫面外面走進來，椅子往後拉、坐上去、椅子靠進來。走路和腿是抓位那一份（grab_walk.js），不另外寫；它認得的是「從第幾個位子繞到第幾個位子」，
   所以進來＝從隔壁那個位子的外面（離桌子很遠，畫面看不到的地方）繞過來，走掉＝倒過來。
   換角色時我自己也用這支（第 0 個位子）：那是同一個人換衣服，不走路，坐下去震一下就好。
   模型載不到：這一位沒有人，wait_a.js 改用紙板。動作與長相是同一支 actor.js。 */
import { THREE, PPL, reduced, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { hand } from "./actor_acts.js";
import { CHAIR as TABLE, wall } from "./people.js";
import { trip, legs, tall, plant, sink, shade, OUT } from "./grab_walk.js";

const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), lim = (a, x, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, sm = k => { k = lim(0, k, 1); return k * k * (3 - 2 * k); }, near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;
/* 橫的跟牌桌同一張表，進牌桌的時候人才不會忽大忽小。直拿時三家排在對面，坐得開一點、大一點：這裡桌上沒有牌要讓 */
export const CHAIR = {
  wide:Object.assign({0:{p:[0, -.88, 6.85], face:Math.PI, to:0, k:1}}, TABLE.wide),
  port:{top:TABLE.port.top, 0:{p:[0, -.88, 6.85], face:Math.PI, to:0, k:1}, 1:{p:[3.45, -.82, -7.0], face:0, to:-.12, k:.98}, 2:{p:[0, -.82, -7.0], face:0, to:0, k:.98}, 3:{p:[-3.45, -.82, -7.0], face:0, to:.12, k:.98}}
};
const LATE = 2600 /* 立體的人這麼久還沒到，先讓紙板坐著 */, SOON = 650 /* 本來就坐著的人：這麼快載好就當他一直在那裡，再晚才到的走進來 */;

/* o：chairs(r) 第 r 張椅子；card(r, on) 紙板要不要出來；sat(r) 他坐好了；eye(r) 坐在 r 的人看哪個鏡頭；me() 我自己現在要不要畫；out(x, y, z) 這一點在畫面外面嗎；step(p) 踩一步的聲音 */
export function folk(K, o){
  const S = K.S, FLOOR = -K.TB.debug().X.TABLE_H + .03, on = {}, gone = new Set(), push = [0, 0, 0, 0], t00 = performance.now(); let idle = 4200, dirty = false, last = 0, beatAt = 0;
  const seatOf = x => CHAIR[x.port ? "port" : "wide"][x.r];
  /* 坐好：臉朝著鏡頭 */
  const face = x => { const {g, a, port, r} = x, c = seatOf(x); g.visible = r > 0 || o.me(); g.position.set(...c.p); g.rotation.set(0, c.face + c.to, 0); g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = r && (r === 2 || !port) ? wall(g, r, o.eye(r)) : null; a.rebase({}); a.rebase(Object.assign(port && r ? {lean:2} : {}, facing(g, a, {position:o.eye(r)}))); dirty = true; };
  /* 先在背後把他的著色器編好才請他出來，不然他出現的那一格整桌停住（people.js 的 come 同一招） */
  const warm = async g => { const {comp} = K.TB.fps(), r = S.r; r.setRenderTarget(comp ? comp.renderTarget1 : null); const m = [...r.compile(g, S.camera, S.scene)]; r.setRenderTarget(null); const raw = q => { const p = r.properties.get(q).currentProgram; return !p || !p.isReady(); }; for(let i = 0; i < 24 && m.some(raw); i++) await sleep(30);
    /* 貼圖也先送上顯示卡：留到出現那一格才送，一次一百多毫秒 */ const T = new Set(); g.traverse(q => { for(const n of [q.material].flat()) if(n) for(const k of ["map", "normalMap", "roughnessMap", "emissiveMap", "alphaMap"]) if(n[k]) T.add(n[k]); }); for(const t of T){ if(K.dead) return; r.initTexture(t); await sleep(16); } };
  const seen = new THREE.Color(), tint = x => { if(!x.a) return; x.a.mats.forEach(m => m.color.copy(m.userData.c || (m.userData.c = m.color.clone())).multiply(seen.setScalar(x.dim ? .42 : 1))); dirty = true; };
  const drop = x => { if(x.off) x.off(); if(x.foot) x.foot.g.visible = false; gone.delete(x); };

  /* ---- 走 ---- 直拿時三家排在對面，都當成走去對面那個位子，再整條路往旁邊挪 */
  const route = (x, away) => { const {r, port} = x, me = port ? 2 : r, c = seatOf(x), far = [7.0, 4.6, 0], wide = {1:0, 2:port && r === 3 ? 3 : 1, 3:0}[r], d = ((me - wide + 4) % 4) === 1 ? 1 : -1; x.dx = port ? c.p[0] : 0; return away ? [me, wide, {d:-d, lane:far.slice().reverse()}] : [wide, me, {d, lane:far}]; };
  const begin = (x, away) => { const [p, to, r] = route(x, away), l = legs(x), k = seatOf(x).k; x.trip = trip(x, p, to, r, {leg:(l.a + l.b) * k, k, pace:.86}); x.away = away; x.foot = x.foot || shade(K); x.was = Object.assign({}, x.a.cur); x.a.wall = null; x.t = away ? 0 : x.trip.UP; if(!away){ /* 還在畫面外面的那一段不用演 */ for(let t = x.trip.end; t > x.trip.UP; t -= 40){ const q = x.trip.at(t); if(o.out(q.x + x.dx, 1.6, q.z)){ x.t = t; break; } } } };
  const stroll = (x, ms) => {
    x.t += ms; const w = x.trip, c = seatOf(x), g = x.g, t = Math.min(x.t, w.all), q = w.at(t), e = q.stand, k = c.k, lx = Math.cos(q.h), lz = -Math.sin(q.h), px = q.x + x.dx, pz = q.z; g.visible = true; g.scale.setScalar(k);
    /* 走路的時候照路線，坐下去那一下漸漸換成椅子上的位置 */
    g.position.set(mix(c.p[0], px, e) + lx * q.sway * e, mix(c.p[1], FLOOR + k * tall(x), e) + q.lift * k, mix(c.p[2], pz, e) + lz * q.sway * e); const yw = q.yaw; g.rotation.y = yw + near(c.face + c.to - yw) * (1 - e);
    const P = Object.assign({}, q.pose), b = x.away ? 1 - lim(0, t / 150, 1) : 0; if(b) for(const n in P) if(x.was[n] !== undefined) P[n] = mix(P[n], x.was[n], b * b); x.a.set(P); x.a.tick(ms);
    if(q.feet){ const F = q.feet.map(n => Object.assign({}, n, {x:n.x + x.dx})); g.position.y -= sink(x, g.position.x, g.position.y, g.position.z, yw, k, F, FLOOR) * e; g.updateMatrixWorld(true); F.forEach((n, i) => { plant(x, i ? "Right" : "Left", n, FLOOR, e); const m = x.foot.foot[i]; m.position.set(n.x, FLOOR + .012, n.z); m.rotation.y = n.yaw; m.material.opacity = e * .5 * (1 - lim(0, n.up * 2.4, .8)); }); }
    x.foot.g.visible = e > .02; x.foot.body.position.set(g.position.x, FLOOR + .006, g.position.z); x.foot.body.material.opacity = e * .45; push[x.r] = x.away ? q.chair[0] : Math.max(1 - q.chair[1], 0) * sm((x.t - x.trip.UP) / 300 + 1); if(q.step) o.step(g.position);
    if(x.away){ if(t > w.UP && o.out(px, 1.6, pz) || t >= w.all) drop(x); }
    else if(!x.hit && t > w.hit){ x.hit = true; o.sat(x.r); } if(!x.away && t >= w.all){ x.trip = null; x.foot.g.visible = false; const cur = Object.assign({}, x.a.cur); face(x); x.a.set(cur); if(x.todo) { const f = x.todo; x.todo = null; f(); } else x.a.play("rest", {T:460}); }
  };
  /* 砌牌的手：兩手伸出去、往中間攏、推齊，來回幾次 */
  const stack = x => { const a = x.a; if(!a || reduced) return; if(x.trip){ x.todo = () => stack(x); return; } const y = a.desk + .30, n = 4, one = 440, L = [], R = [], b = []; for(let i = 0; i < n; i++){ const t = 120 + i * one, w = .92 - i * .06, up = i === n - 1 ? .05 : .18; L.push([t + 150, [w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 380, [.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); R.push([t + 176, [-w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 400, [-.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); b.push([t + 150, 15], [t + 390, 11]); }
    const T = 120 + n * one + 420, B = a.base, calm = c => ({p:B[c + "p"], w:B[c + "w"], r:B[c + "r"], c:B[c + "c"]}); a.play("stack", {T, b:{lean:b.concat([[T, 0]]), nod:[[200, 13], [T - 500, 12], [T, 0]], look:[[200, -B.look * .55], [T - 460, -B.look * .55], [T, 0]]}, L:hand([...L, [T, [B.lx, B.ly, B.lz], calm("l")]]), R:hand([...R, [T, [B.rx, B.ry, B.rz], calm("r")]])}); dirty = true; };

  /* 換人很快時，先叫的那位後到：只認最後一次。walk＝剛進來的，走進來；不是的話就是本來就坐著 */
  const set = async (r, ch, port, walk) => {
    const old = on[r], key = ch ? ch + port : ""; if(old && old.key === key) return; if(old){ delete on[r]; o.card(r, false); if(old.a && !reduced && r && walk !== null && !old.trip && old.port === port){ gone.add(old); begin(old, true); } else drop(old); } if(!ch) return;
    const x = on[r] = {key, r, port, ch}; if(r) K.later(LATE, () => { if(on[r] === x && !x.a){ o.card(r, true); o.sat(r); } });
    const a = await actor(ch); if(K.dead || on[r] !== x){ if(a) a.dispose(); return; } if(!a){ if(r){ o.card(r, true); o.sat(r); } return; }
    const g = new THREE.Group(); g.add(a.root); S.scene.add(g); x.off = K.own(() => { a.dispose(); g.removeFromParent(); }); g.visible = false; await warm(g); if(K.dead || on[r] !== x){ if(!K.dead) x.off(); return; }
    x.A = x.a = a; x.g = g; tint(x); face(x); o.card(r, false);
    const come = r && !reduced && (walk || walk === false && performance.now() - t00 > SOON); if(come){ x.legs = null; begin(x, false); } else{ o.sat(r); if(!r && !reduced && g.visible) x.bump = 1; } dirty = true; K.wake();
  };
  K.tick((s, ms) => {
    const dt = Math.min(50, last ? ms - last : 16); last = ms; let any = dirty; dirty = false; const gap = K.slow ? 34 : 0, L = Object.values(on).filter(x => x.a && (x.r || x.g.visible)), beat = ms - beatAt > (gap ? 95 : 48); if(beat) beatAt = ms;
    for(const x of [...gone]){ stroll(x, dt); any = true; }
    for(const x of L){ x.a.gap = gap; /* 幾個人同一拍呼吸：各數各的，加起來每一格都有人在動，畫面就停不下來 */ x.a.beat = x.trip ? undefined : beat; if(x.trip){ stroll(x, dt); any = true; continue; } if(x.bump){ x.bump = Math.max(0, x.bump - dt / 260); x.g.position.y = seatOf(x).p[1] + .34 * x.bump * x.bump; any = true; } if(x.a.tick(dt)) any = true; }
    /* 椅子：有人要坐就往後拉，坐進去就靠回來；人走了慢慢靠回原位 */
    for(const r of [1, 2, 3]){ const c = o.chairs(r); if(!c) continue; const w = [on[r], ...gone].some(x => x && x.r === r && x.trip && !(x.away && x.t > x.trip.UP + 420)); if(!w && push[r]){ push[r] = Math.max(0, push[r] - dt / 420); any = true; } const d = 7.55 + OUT * .8 * sm(push[r]); if(any){ c.position.x = Math.sin(c.rotation.y - Math.PI) * d + (c.userData.dx || 0); c.position.z = Math.cos(c.rotation.y - Math.PI) * d; } }
    const F = L.filter(x => !x.trip && x.r); if(!reduced && F.length && (idle -= dt) < 0){ const a = F[Math.floor(Math.random() * F.length)].a; if(!a.acting) a.go(Math.random() < .7 ? "idle" : "think"); idle = 4500 + Math.random() * 5500; }
    return any;
  });
  return {set, warm, stack:r => { if(on[r]) stack(on[r]); }, at:r => on[r], has:r => !!(on[r] && on[r].a), away:(r, v) => { const x = on[r]; if(x && !!x.dim !== v){ x.dim = v; tint(x); } }, face:() => { for(const x of Object.values(on)) if(x.a && !x.trip) face(x); }, keep:() => [...gone].map(x => x.ch)};
}
