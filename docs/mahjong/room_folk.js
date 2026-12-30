/* 等待畫面（room_scene.js）桌邊的人：走進來坐下、起來走掉、砌自己面前那排牌。
   人不准憑空出現：從畫面外面走進來，椅子往後拉、坐上去、椅子靠進來。走路和腿是抓位那一份（grab_walk.js），不另外寫；它認得的是「從第幾個位子繞到第幾個位子」，
   所以進來＝從隔壁那個位子的外面（離桌子很遠，畫面看不到的地方）繞過來，走掉＝倒過來。
   只有兩種不用走：本來就坐著的（這一頁還沒給人看之前就擺好，見 room_scene.js 的 show），和同一個位子換樣子（電腦讓出角色、朋友換角色、我自己換）。換樣子的時候舊的先坐著，新的好了同一格換過去，中間不會空一下。
   按了開始：還在走過來的走快一點，桌子收好的時候剛好坐定（hurry）。換頁抄最後那一格的時候，把每個人坐在哪、多大、手放哪交給下一頁（seam.people），它從同一個樣子開始動，臉才不會疊成兩層。
   接回打到一半的那一桌（繼續）沒有人來接這份資料，牌桌一上來大家就在自己的椅子上：這裡先坐到那個位置去（desk）。
   模型載得慢、載不到：room_scene.js 用平面照片頂著。照片已經坐著了，立體的到了就在原地換，不再走進來一次。動作與長相是同一支 actor.js。 */
import { THREE, reduced, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { hand } from "./actor_acts.js";
import { CHAIR as TABLE, wall, chair } from "./people.js";
import { entry, carry } from "./folk.js";
import { seam } from "./seam.js";
import { trip, legs, tall, plant, sink, shade, OUT } from "./grab_walk.js";

const lim = (a, x, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, sm = k => { k = lim(0, k, 1); return k * k * (3 - 2 * k); }, near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;
/* 橫的跟牌桌同一張表，進牌桌的時候人才不會忽大忽小。直拿時三家排在對面，坐得開一點、大一點：這裡桌上沒有牌要讓 */
export const CHAIR = {
  wide:Object.assign({0:{p:[0, -.88, 6.85], face:Math.PI, to:0, k:1}}, TABLE.wide),
  port:{top:TABLE.port.top, 0:{p:[0, -.88, 6.85], face:Math.PI, to:0, k:1}, 1:{p:[3.45, -.82, -7.0], face:0, to:-.12, k:.98}, 2:{p:[0, -.82, -7.0], face:0, to:0, k:.98}, 3:{p:[-3.45, -.82, -7.0], face:0, to:.12, k:.98}}
};
const LATE = 2600 /* 立體的人這麼久還沒到，先讓紙板坐著 */, MINE = 420 /* 換角色的時候我自己：正看著那張椅子，不能等那麼久 */, STEP = 880;

/* o：chairs(r) 第 r 張椅子；card(r, on) 紙板要不要出來；sat(r) 他坐好了；eye(r) 坐在 r 的人看哪個鏡頭；me() 我自己現在要不要畫；out(x, y, z) 這一點在畫面外面嗎；step(p) 踩一步的聲音；seen() 這一頁給人看了沒 */
export function folk(K, o){
  const S = K.S, FLOOR = -K.TB.debug().X.TABLE_H + .03, on = {}, gone = new Set(), push = [0, 0, 0, 0], feet = []; let idle = 4200, dirty = false, last = 0, beatAt = 0, due = 0 /* 桌子什麼時候收好（performance.now 的時間），0＝沒有在收 */;
  const seatOf = x => CHAIR[x.port ? "port" : "wide"][x.r];
  /* 坐好：臉朝著鏡頭 */
  const face = x => { const {g, a, port, r} = x, c = seatOf(x); g.visible = r > 0 || o.me(); g.position.set(...c.p); g.rotation.set(0, c.face + c.to, 0); g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = r && (r === 2 || !port) ? wall(g, r, o.eye(r)) : null; a.rebase({}); a.rebase(Object.assign(port && r ? {lean:2} : {}, facing(g, a, {position:o.eye(r)}))); dirty = true; };
  /* 先在背後把他的著色器編好才請他出來，不然他出現的那一格整桌停住（people.js 的 come 同一招） */
  const warm = async g => { const {comp} = K.TB.fps(), r = S.r; r.setRenderTarget(comp ? comp.renderTarget1 : null); const m = [...r.compile(g, S.camera, S.scene)]; r.setRenderTarget(null); const raw = q => { const p = r.properties.get(q).currentProgram; return !p || !p.isReady(); }; for(let i = 0; i < 24 && m.some(raw); i++) await sleep(30);
    /* 貼圖也先送上顯示卡：留到出現那一格才送，一次一百多毫秒 */ const T = new Set(); g.traverse(q => { for(const n of [q.material].flat()) if(n) for(const k of ["map", "normalMap", "roughnessMap", "emissiveMap", "alphaMap"]) if(n[k]) T.add(n[k]); }); for(const t of T){ if(K.dead) return; r.initTexture(t); await sleep(16); } };
  const seen = new THREE.Color(), tint = x => { if(!x.a) return; x.a.mats.forEach(m => m.color.copy(m.userData.c || (m.userData.c = m.color.clone())).multiply(seen.setScalar(x.dim ? .42 : 1))); dirty = true; };
  /* 腳下的影子：走完就放回來，下一個走的人接著用。每個人做一份、走了只藏起來的話，待越久積越多 */
  feet.push(shade(K)); S.r.initTexture(feet[0].body.material.map);      /* 先備一份：影子那張圖全站共用、留著不丟，第一次有人走路才送上顯示卡的話，那一格會頓 */
  const rest = x => { if(!x.foot) return; x.foot.g.visible = false; feet.push(x.foot); x.foot = null; };
  const drop = x => { if(x.off) x.off(); rest(x); gone.delete(x); };

  /* ---- 走 ---- 直拿時三家排在對面，都當成走去對面那個位子，再整條路往旁邊挪：左邊那位從左邊繞、另外兩位從右邊繞（從我這一側繞的話，會從桌子上面穿過去） */
  const route = (x, away) => { const {r, port} = x, me = port ? 2 : r, c = seatOf(x), far = [7.0, 4.6, 0], wide = {1:0, 2:port && r === 3 ? 3 : 1, 3:0}[me], d = ((me - wide + 4) % 4) === 1 ? 1 : -1; x.dx = port ? c.p[0] : 0; return away ? [me, wide, {d:-d, lane:far.slice().reverse()}] : [wide, me, {d, lane:far}]; };
  const begin = (x, away) => { const [p, to, r] = route(x, away), l = legs(x), k = seatOf(x).k; x.away = away;
    /* 左右兩家的椅子就在畫面邊邊，看得到的只有最後兩三步；照整條路的速度走，不到半秒就坐在那裡，等於憑空冒出來。看得到的那一段至少走 STEP 毫秒 */
    const go = pace => { const w = x.trip = trip(x, p, to, r, {leg:(l.a + l.b) * k, k, pace}), out = t => { const q = w.at(t); return o.out(q.x + x.dx, 1.6, q.z); }; let t = away ? w.UP : w.end; if(away) while(t < w.end && !out(t)) t += 40; else while(t > w.UP && !out(t)) t -= 40; return t; };
    let from = go(.86); const vis = away ? from - x.trip.UP : x.trip.end - from; if(vis < STEP) from = go(.86 * Math.min(1.9, STEP / Math.max(1, vis)));
    x.foot = x.foot || feet.pop() || shade(K); x.was = Object.assign({}, x.a.cur); x.a.wall = null; x.t = away ? 0 : from;      /* 進來的：還在畫面外面的那一段不用演 */ };
  const stroll = (x, ms) => {
    x.t += ms; const w = x.trip, c = seatOf(x), g = x.g, t = Math.min(x.t, w.all), q = w.at(t), e = q.stand, k = c.k, lx = Math.cos(q.h), lz = -Math.sin(q.h), px = q.x + x.dx, pz = q.z; g.visible = true; g.scale.setScalar(k);
    /* 走路的時候照路線，坐下去那一下漸漸換成椅子上的位置 */
    g.position.set(mix(c.p[0], px, e) + lx * q.sway * e, mix(c.p[1], FLOOR + k * tall(x), e) + q.lift * k, mix(c.p[2], pz, e) + lz * q.sway * e); const yw = q.yaw; g.rotation.y = yw + near(c.face + c.to - yw) * (1 - e);
    const P = Object.assign({}, q.pose), b = x.away ? 1 - lim(0, t / 150, 1) : 0; if(b) for(const n in P) if(x.was[n] !== undefined) P[n] = mix(P[n], x.was[n], b * b); x.a.set(P); x.a.tick(ms);
    if(q.feet){ const F = q.feet.map(n => Object.assign({}, n, {x:n.x + x.dx})); g.position.y -= sink(x, g.position.x, g.position.y, g.position.z, yw, k, F, FLOOR) * e; g.updateMatrixWorld(true); F.forEach((n, i) => { plant(x, i ? "Right" : "Left", n, FLOOR, e); const m = x.foot.foot[i]; m.position.set(n.x, FLOOR + .012, n.z); m.rotation.y = n.yaw; m.material.opacity = e * .5 * (1 - lim(0, n.up * 2.4, .8)); }); }
    x.foot.g.visible = e > .02; x.foot.body.position.set(g.position.x, FLOOR + .006, g.position.z); x.foot.body.material.opacity = e * .45; push[x.r] = x.away ? q.chair[0] : Math.max(1 - q.chair[1], 0) * sm((x.t - x.trip.UP) / 300 + 1); if(q.step) o.step(g.position);
    if(x.away){ if(t > w.UP && o.out(px, 1.6, pz) || t >= w.all) drop(x); }
    else if(!x.hit && t > w.hit){ x.hit = true; o.sat(x.r); } if(!x.away && t >= w.all){ x.trip = null; rest(x); const cur = Object.assign({}, x.a.cur); face(x); x.a.set(cur); if(x.todo) { const f = x.todo; x.todo = null; f(); } else x.a.play("rest", {T:460}); }
  };
  /* 砌牌的手：兩手伸出去、往中間攏、推齊，來回幾次 */
  const stack = x => { const a = x.a; if(!a || reduced) return; if(x.trip){ x.todo = () => stack(x); return; } const y = a.desk + .30, n = 4, one = 440, L = [], R = [], b = []; for(let i = 0; i < n; i++){ const t = 120 + i * one, w = .92 - i * .06, up = i === n - 1 ? .05 : .18; L.push([t + 150, [w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 380, [.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); R.push([t + 176, [-w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 400, [-.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); b.push([t + 150, 15], [t + 390, 11]); }
    const T = 120 + n * one + 420, B = a.base, calm = c => ({p:B[c + "p"], w:B[c + "w"], r:B[c + "r"], c:B[c + "c"]}); a.play("stack", {T, b:{lean:b.concat([[T, 0]]), nod:[[200, 13], [T - 500, 12], [T, 0]], look:[[200, -B.look * .55], [T - 460, -B.look * .55], [T, 0]]}, L:hand([...L, [T, [B.lx, B.ly, B.lz], calm("l")]]), R:hand([...R, [T, [B.rx, B.ry, B.rz], calm("r")]])}); dirty = true; };

  /* 走到一半手機轉了方向：路線是照原本的位子排的，直接坐好 */
  const settle = x => { if(!x.trip) return face(x); x.trip = null; rest(x); push[x.r] = 0; face(x); if(!x.hit){ x.hit = true; o.sat(x.r); } const f = x.todo; x.todo = null; if(f) f(); else x.a.play("rest", {T:300}); };
  /* 換人很快時，先叫的那位後到：只認最後一次。walk：true 剛進來的，走進來；false 本來就坐著；null 同一個位子換樣子。
     回傳的 Promise＝他坐好了、開始走了，或確定拿不到 */
  const set = async (r, ch, port, walk) => {
    const old = on[r], key = ch ? ch + port : ""; if(old && old.key === key) return;
    if(old && old.ch === ch){ Object.assign(old, {key, port}); if(old.prev){ old.prev.port = port; face(old.prev); } if(old.a) settle(old); else if(old.flat) o.card(r, true); return; }
    const was = old && (old.prev || (old.a ? old : null)), stay = walk === null && !!ch && !reduced; delete on[r];
    if(old && !(stay && (was || old.flat))){ o.card(r, false); if(old.prev) drop(old.prev); if(old.a && !reduced && r && walk !== null && !old.trip && old.port === port){ gone.add(old); begin(old, true); } else drop(old); } if(!ch) return;
    const x = on[r] = {key, r, port, ch, prev:stay ? was : null, flat:!!(stay && old && old.flat)}; if(x.prev && x.prev.trip) settle(x.prev); if(x.flat) o.card(r, true);
    const flat = () => { if(K.dead || on[r] !== x || x.a || x.flat) return; x.flat = true; if(x.prev){ drop(x.prev); x.prev = null; } o.card(r, true); if(r) o.sat(r); }; K.later(r ? LATE : MINE, flat);
    const a = await actor(ch); if(K.dead || on[r] !== x){ if(a) a.dispose(); return; } if(!a) return flat();
    const g = new THREE.Group(); g.add(a.root); S.scene.add(g); x.off = K.own(() => { a.dispose(); g.removeFromParent(); }); g.visible = false; await warm(g); if(K.dead || on[r] !== x){ if(!K.dead) x.off(); return; }
    x.A = x.a = a; x.g = g; tint(x); const here = !!(x.prev || x.flat); if(x.prev){ drop(x.prev); x.prev = null; } x.flat = false; face(x); o.card(r, false);
    if(r && !reduced && !here && (walk || o.seen())){ x.legs = null; /* 桌子快收好了模型才到：走不完，衝進來像閃了一下。先不出來，下一頁他會在；沒開成再走進來 */ if(due && due - performance.now() < 420){ x.g.visible = false; x.wait = true; } else begin(x, false); } else{ o.sat(r); if(!r && !reduced && g.visible) x.bump = 1; } dirty = true; K.wake();
  };
  /* ---- 換頁 ---- 換樣子換到一半的，交現在畫著的那一個。照片沒有骨頭，交不了 */
  const seen3 = () => [1, 2, 3].map(r => on[r] && (on[r].prev || on[r])).filter(x => x && x.a && x.g.visible);
  K.own(seam.people(() => seen3().map(x => entry(x.r, x.ch, x.g, x.a))));
  /* 這一格走多少：收桌的時候照剩下的路和剩下的時間分，慢的人快一點。正在走掉的不用坐，快到兩倍半為止 */
  const pace = (x, dt, ms) => { if(!due) return dt; const k = (x.trip.all - x.t) / Math.max(dt, due - ms); return dt * lim(1, k, x.away ? 2.5 : 1e4); };
  const hurry = ms => { due = ms ? performance.now() + ms : 0; for(const x of seen3()) if(ms && x.a.acting === "stack") x.a.play("rest", {T:460}); /* 牌都收走了，手不要還在推 */ if(!ms) for(const r of [1, 2, 3]){ const x = on[r]; if(x && x.wait){ x.wait = false; begin(x, false); } } };
  /* 坐到牌桌上那張椅子去（people.js 的 seat 同一套擺法），用 folk.js 那一支換過去。eye＝牌桌的鏡頭。回傳的那支＝不演了，直接坐好 */
  const desk = (eye, ms) => { if(reduced) return () => {}; const L = seen3().map(x => {
      if(x.trip) settle(x); const {g, a, r, port} = x, f = entry(r, x.ch, g, a); chair(g, a, r, port, eye); a.rebase({}); a.rebase(Object.assign(port ? {lean:2} : {}, facing(g, a, {position:eye})));
      const to = {x:g.position.x, y:g.position.y, z:g.position.z, yaw:g.rotation.y, k:g.scale.x}, go = carry(f, a); return e => { if(!g.parent) return; const p = go(to, e); g.position.set(p.x, p.y, p.z); g.rotation.y = p.yaw; g.scale.setScalar(p.k); };
    }), t0 = performance.now(), off = K.tick(() => { const k = lim(0, (performance.now() - t0) / ms, 1); for(const put of L) put(sm(k)); if(k >= 1) off(); }); for(const put of L) put(0); return () => { off(); for(const put of L) put(1); }; };
  K.tick((s, ms) => {
    const dt = Math.min(50, last ? ms - last : 16); last = ms; let any = dirty; dirty = false; const gap = K.slow ? 34 : 0, L = Object.values(on).flatMap(x => x.prev ? [x.prev] : x).filter(x => x.a && (x.r || x.g.visible)), beat = ms - beatAt > (gap ? 95 : 48); if(beat) beatAt = ms;
    for(const x of [...gone]){ stroll(x, pace(x, dt, ms)); any = true; }
    for(const x of L){ x.a.gap = gap; /* 幾個人同一拍呼吸：各數各的，加起來每一格都有人在動，畫面就停不下來 */ x.a.beat = x.trip ? undefined : beat; if(x.trip){ stroll(x, pace(x, dt, ms)); any = true; continue; } if(x.bump){ x.bump = Math.max(0, x.bump - dt / 260); x.g.position.y = seatOf(x).p[1] + .34 * x.bump * x.bump; any = true; } if(x.a.tick(dt)) any = true; }
    /* 椅子：有人要坐就往後拉，坐進去就靠回來；人走了慢慢靠回原位 */
    for(const r of [1, 2, 3]){ const c = o.chairs(r); if(!c) continue; const w = [on[r], ...gone].some(x => x && x.r === r && x.trip && !(x.away && x.t > x.trip.UP + 420)); if(!w && push[r]){ push[r] = Math.max(0, push[r] - dt / 420); any = true; } const d = 7.55 + OUT * .8 * sm(push[r]); if(any){ c.position.x = Math.sin(c.rotation.y - Math.PI) * d + (c.userData.dx || 0); c.position.z = Math.cos(c.rotation.y - Math.PI) * d; } }
    const F = L.filter(x => !x.trip && x.r); if(!reduced && F.length && (idle -= dt) < 0){ const a = F[Math.floor(Math.random() * F.length)].a; if(!a.acting) a.go(Math.random() < .7 ? "idle" : "think"); idle = 4500 + Math.random() * 5500; }
    return any;
  });
  return {set, warm, hurry, desk, stack:r => { if(on[r]) stack(on[r]); }, at:r => on[r], has:r => !!(on[r] && on[r].a), /* 坐在椅子上了（照片也算） */ down:r => !!on[r] && (on[r].flat || !!on[r].a && (!on[r].trip || !!on[r].hit)), /* 我自己現在畫著的那一個 */ get mine(){ const x = on[0], m = x && (x.prev || x); return m && m.g || null; }, away:(r, v) => { const x = on[r]; if(x && !!x.dim !== v){ x.dim = v; tint(x); } }, face:() => { for(const x of [...gone]) if(x.port !== K.port) drop(x); for(const x of Object.values(on)) for(const q of [x, x.prev]) if(q && q.a && !q.trip) face(q); }, /* 現在畫得到的、正在拿的，全部。換樣子的時候舊的還坐著、走掉的還在走，模型先丟掉的話他會變成一個黑影 */ keep:() => [...gone, ...Object.values(on).flatMap(x => x.prev ? [x, x.prev] : x)].map(x => x.ch)};
}
