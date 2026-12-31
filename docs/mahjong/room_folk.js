/* 等待畫面（room_scene.js）桌邊的人：走進來坐下、起來走掉、砌自己面前那排牌。
   人不准憑空出現：從畫面外面走進來，在椅子旁邊停一下、伸手把椅子往後拉、坐上去、椅子靠進來。椅子只跟著人動：人還沒到，椅子不准先開（2026-12-31 Francis：「人還沒進來椅子就被拉開了」）。
   走路和腿是抓位那一份（grab_walk.js），不另外寫；它認得的是「從第幾個位子繞到第幾個位子」，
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
/* 拉椅子：走到離椅子中間 BY 遠（剛好在扶手外面）停下來，BRAKE 慢下來、HOLD 站著、再花 BRAKE 走起來；手搭著椅子往後帶，DRAG 拉到底 */
const BY = 1.72, BRAKE = 240, HOLD = 260, DRAG = 430, BACK = 700 /* 人走了，椅子多久靠回去 */, GRIP = {back:[.80, 2.93, -.98], arm:[.99, 1.80, .35]} /* 手搭哪裡，椅子自己的座標（table_set.js 的 buildChairs）：對面那位搭椅背的角；左右兩家的椅背貼著畫面邊，去搭椅背頭就探出畫面，改搭扶手前面 */;
const ramp = (t, ms) => t <= 0 ? 0 : t >= ms ? t - ms / 2 : ((k => k * k * k - k * k * k * k / 2)(t / ms)) * ms;      /* 速度從 0 緩緩到 1，走了多少 */

/* o：chairs(r) 第 r 張椅子；card(r, on) 紙板要不要出來；sat(r) 他坐好了；eye(r) 坐在 r 的人看哪個鏡頭；me() 我自己現在要不要畫；out(x, y, z) 這一點在畫面外面嗎；step(p) 踩一步的聲音；seen() 這一頁給人看了沒 */
export function folk(K, o){
  const S = K.S, FLOOR = -K.TB.debug().X.TABLE_H + .03, on = {}, gone = new Set(), push = [0, 0, 0, 0], feet = []; let idle = 4200, dirty = false, last = 0, hw = new THREE.Vector3(), beatAt = 0, due = 0 /* 桌子什麼時候收好（performance.now 的時間），0＝沒有在收 */;
  const seatOf = x => CHAIR[x.port ? "port" : "wide"][x.r];
  /* 坐好：臉朝著鏡頭 */
  const face = x => { const {g, a, port, r} = x, c = seatOf(x); g.visible = (r > 0 || o.me()) && !x.wait; g.position.set(...c.p); g.rotation.set(0, c.face + c.to, 0); g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = r && (r === 2 || !port) ? wall(g, r, o.eye(r)) : null; a.rebase({}); a.rebase(Object.assign(port && r ? {lean:2} : {}, facing(g, a, {position:o.eye(r)}))); dirty = true; };
  /* 先在背後把他的著色器編好才請他出來，不然他出現的那一格整桌停住（people.js 的 come 同一招） */
  const warm = async g => { const {comp} = K.TB.fps(), r = S.r; r.setRenderTarget(comp ? comp.renderTarget1 : null); const m = [...r.compile(g, S.camera, S.scene)]; r.setRenderTarget(null); const raw = q => { const p = r.properties.get(q).currentProgram; return !p || !p.isReady(); }; for(let i = 0; i < 24 && m.some(raw); i++) await sleep(30);
    /* 貼圖也先送上顯示卡：留到出現那一格才送，一次一百多毫秒 */ const T = new Set(); g.traverse(q => { for(const n of [q.material].flat()) if(n) for(const k of ["map", "normalMap", "roughnessMap", "emissiveMap", "alphaMap"]) if(n[k]) T.add(n[k]); }); for(const t of T){ if(K.dead) return; r.initTexture(t); await sleep(16); } };
  const seen = new THREE.Color(), tint = x => { if(!x.a) return; x.a.mats.forEach(m => m.color.copy(m.userData.c || (m.userData.c = m.color.clone())).multiply(seen.setScalar(x.dim ? .42 : 1))); dirty = true; };
  /* 腳下的影子：走完就放回來，下一個走的人接著用。每個人做一份、走了只藏起來的話，待越久積越多 */
  feet.push(shade(K)); S.r.initTexture(feet[0].body.material.map);      /* 先備一份：影子那張圖全站共用、留著不丟，第一次有人走路才送上顯示卡的話，那一格會頓 */
  const rest = x => { if(!x.foot) return; x.foot.g.visible = false; feet.push(x.foot); x.foot = null; };
  const drop = x => { if(x.off) x.off(); rest(x); gone.delete(x); };

  /* ---- 走 ---- 直拿時三家排在對面，都當成走去對面那個位子，再整條路往旁邊挪：左邊那位從左邊繞、另外兩位從右邊繞（從我這一側繞的話，會從桌子上面穿過去） */
  const route = (x, away) => { const {r, port} = x, me = port ? 2 : r, c = seatOf(x), far = [7.0, me === 2 ? 4.6 : 1.3 /* 左右兩家的椅子貼著畫面邊：靠桌子走，拉椅子的時候人才在畫面裡 */, 0], wide = {1:0, 2:port && r === 3 ? 3 : 1, 3:0}[me], d = ((me - wide + 4) % 4) === 1 ? 1 : -1; x.dx = port ? c.p[0] : 0; return away ? [me, wide, {d:-d, lane:far.slice().reverse()}] : [wide, me, {d, lane:far}]; };
  const begin = (x, away) => { const [p, to, r] = route(x, away), l = legs(x), k = seatOf(x).k, c = o.chairs(x.r); x.away = away; x.claim = 0; x.pull = !away && c && c.visible ? {} : null;
    /* 左右兩家的椅子就在畫面邊邊，看得到的只有最後兩三步；照整條路的速度走，不到半秒就坐在那裡，等於憑空冒出來。看得到的那一段至少走 STEP 毫秒 */
    let plan; const go = pace => { plan = () => trip(x, p, to, r, {leg:(l.a + l.b) * k, k, pace, turn:x.pull ? 2.4 : 0}); const w = x.trip = plan(), out = t => { const q = w.at(t); return o.out(q.x + x.dx, 1.6, q.z); }; let t = away ? w.UP : w.end; if(away) while(t < w.end && !out(t)) t += 40; else while(t > w.UP && !out(t)) t -= 40; return t; };
    let from = go(.86); const vis = away ? from - x.trip.UP : x.trip.end - from; if(vis < STEP) from = go(.86 * Math.min(1.9, STEP / Math.max(1, vis)));
    x.foot = x.foot || feet.pop() || shade(K); x.was = Object.assign({}, x.a.cur); x.a.wall = null; x.t = away ? 0 : from;      /* 進來的：還在畫面外面的那一段不用演 */
    x.exit = away ? from : 0; if(!away && queue(x)) x.g.visible = false;
    if(x.pull){ const w = x.trip; let t = w.end; while(t > from && beside(x, w.at(t)) < BY) t -= 10; x.pull.at = Math.max(from, t - BRAKE / 2); }
    /* 上面為了找路，把整趟都問過一遍，trip 就以為每一步都踩過了，腳步聲一聲都不響。真的要走的換一份新的；從半路開始的，前面沒演的那幾步先吞掉，不然一出現就多踩一聲 */ x.trip = plan(); x.trip.at(legsAt(x, x.t)); };
  /* 同一個位子的前一位還沒走出畫面：等他走了再進來，不然兩個人在同一張椅子前面疊在一起。回傳大約還要多久 */
  const queue = x => { let m = 0; if(!x.away && !x.quit) for(const y of gone) if(y !== x && y.r === x.r && y.trip) m = Math.max(m, 1, y.away ? y.exit - y.t : long(y) - y.t + 1500); return m; };
  /* 他離椅子的中線多遠（順著桌邊量） */
  const beside = (x, q) => { const a = (x.port ? 2 : x.r) * Math.PI / 2; return Math.abs(q.x * Math.cos(a) - q.z * Math.sin(a)); };
  /* x.t 是他自己的時間，拉椅子停下來的那一下也算在裡面；走路那一份（trip）不知道有停這回事，換算給它。long＝全程多久 */
  const legsAt = (x, t) => { const p = x.pull; if(!p) return t; const u = t - p.at; if(u <= 0) return t; return p.at + u - ramp(u, BRAKE) + ramp(u - BRAKE - HOLD, BRAKE); }, long = x => x.trip.all + (x.pull ? BRAKE + HOLD : 0);
  /* 椅子被他帶開幾成。進來：手搭上去才開始，坐下去就靠進來。走掉：站起來的時候往後推，走到扶手外面才放 */
  const claim = (x, q, t) => { if(x.away) return t < x.trip.UP || beside(x, q) < BY ? lim(0, (t - 30) / 260, 1) : 0; const p = x.pull; if(!p) return 0; const k = lim(0, (x.t - p.at - BRAKE * .8) / DRAG, 1); if(k && p.from === undefined) p.from = push[x.r]; return (k ? mix(p.from, 1, k) : 0) * (1 - q.chair[1]); };
  const stroll = (x, ms) => {
    if(queue(x)) return;
    /* 輪到他走出來了，桌子卻快收好：要快過三倍才走得完，衝進來像閃了一下。先不出來，下一頁他會在；沒開成再走進來（hurry）。要在這一格問：模型一到就問的話，排隊的時候才按開始就漏掉了 */
    if(!x.away && !x.g.visible && due && long(x) - x.t > 3 * (due - performance.now())){ x.trip = null; rest(x); x.wait = true; return; } x.t += ms; const w = x.trip, c = seatOf(x), g = x.g, t = Math.min(legsAt(x, x.t), w.all), q = w.at(t), e = q.stand, k = c.k, lx = Math.cos(q.h), lz = -Math.sin(q.h), px = q.x + x.dx, pz = q.z; g.visible = true; g.scale.setScalar(k);
    /* 走路的時候照路線，坐下去那一下漸漸換成椅子上的位置 */
    g.position.set(mix(c.p[0], px, e) + lx * q.sway * e, mix(c.p[1], FLOOR + k * tall(x), e) + q.lift * k, mix(c.p[2], pz, e) + lz * q.sway * e); const tw = twist(x, px, pz, q.yaw), yw = q.yaw + tw; g.rotation.y = yw + near(c.face + c.to - yw) * (1 - e);
    /* 跨著步的時候身體會低一截：先低下去再伸手，不然手會搆在椅背下面 */ const F = q.feet && q.feet.map(n => Object.assign({}, n, {x:n.x + x.dx, yaw:n.yaw + tw * .7})); if(F) g.position.y -= sink(x, g.position.x, g.position.y, g.position.z, yw, k, F, FLOOR) * e;
    const P = Object.assign({}, q.pose), b = x.away ? 1 - lim(0, t / 150, 1) : 0; if(b) for(const n in P) if(x.was[n] !== undefined) P[n] = mix(P[n], x.was[n], b * b); const back = reach(x, P); x.a.set(P); x.a.tick(0) /* 姿勢整個照路線來，不給時間：給了的話彈簧會往平常坐著的樣子拉，那一格畫得越久拉得越多，卡一下頭就彈一下 */; if(back) back();
    if(F){ g.updateMatrixWorld(true); F.forEach((n, i) => { plant(x, i ? "Right" : "Left", n, FLOOR, e); const m = x.foot.foot[i]; m.position.set(n.x, FLOOR + .012, n.z); m.rotation.y = n.yaw; m.material.opacity = e * .5 * (1 - lim(0, n.up * 2.4, .8)); }); }
    x.foot.g.visible = e > .02; x.foot.body.position.set(g.position.x, FLOOR + .006, g.position.z); x.foot.body.material.opacity = e * .45; x.claim = claim(x, q, t); if(q.step) o.step(g.position);
    if(x.away){ if(t > w.UP && o.out(px, 1.6, pz) || t >= w.all) drop(x); }
    else if(!x.hit && t > w.hit){ x.hit = true; if(!x.quit) o.sat(x.r); } if(!x.away && t >= w.all){ x.trip = null; rest(x); const cur = Object.assign({}, x.a.cur); face(x); x.a.set(cur); if(x.quit) begin(x, true); else if(x.todo){ const f = x.todo; x.todo = null; f(); } else x.a.play("rest", {T:460}); x.a.tick(0); /* face 為了量手放哪，把骨頭擺成平常坐著的樣子；set 只改數字，骨頭要等下一格才動。不在這裡擺回來，坐定那一格頭會抬起來一下又低回去，看起來像閃（2026-12-31 Francis） */ }
  };
  /* 他手搭的那一點在哪（房間的座標）。哪一邊、用哪隻手，第一次問的時候定下來 */
  const grip = x => { const p = x.pull, c = o.chairs(x.r); c.updateMatrixWorld(true); if(!p.side) p.side = Math.sign(c.worldToLocal(hw.copy(x.g.position)).x) || 1; const [a, b, d] = x.port || x.r === 2 ? GRIP.back : GRIP.arm; return c.localToWorld(hw.set(a * p.side, b, d)); };
  /* 拉的時候身體轉過去對著椅子，腳跟著轉大半；拉完再轉回來坐 */
  const twist = (x, px, pz, yaw) => { const p = x.pull; if(!p) return 0; const u = x.t - p.at, k = sm((u + 130) / (BRAKE + 90)) * (1 - sm((u - BRAKE * .8 - DRAG * .8) / 330)); if(k <= 0) return 0; const h = grip(x); let d = near(Math.atan2(h.x - px, h.z - pz) - yaw); if(p.d !== undefined) d += Math.round((p.d - d) / Math.PI / 2) * Math.PI * 2; p.d = d; /* 跟著上一格同一邊算：椅子繞到他正後面的時候，左邊半圈和右邊半圈對調，身體會有一格突然轉十幾度 */ const most = x.r === 2 ? 1.25 : .4 /* 左右兩家轉太多，頭就探到畫面外面去了 */; return k * lim(-most, d - Math.sign(d) * Math.min(.3, Math.abs(d)), most); };
  /* 手搭在椅子上，跟著椅子往後帶；快到底就放手，椅子自己滑完最後一點 */
  const reach = (x, P) => { const p = x.pull, A = x.a, B = A.base; if(!p) return; const u = x.t - p.at, k = sm((u + 90) / (BRAKE * .8 + 90)) * (1 - sm((u - BRAKE * .8 - DRAG * .78) / 240)); if(k <= 0) return; const v = grip(x); x.g.updateMatrixWorld(true); x.g.worldToLocal(v);
    const h = p.side > 0 ? "r" : "l" /* 臉朝椅子的時候，靠外面（牆那邊）的那隻手 */, at = {x:v.x, y:v.y + .14, z:v.z - .10, o:.1, p:14, w:0, r:0, c:.34, t:.2, f:1}, was = {}, desk = A.desk;
    /* 手在哪，actor.js 每一格都從 base（平常擱在桌上的樣子）重新拿，set() 給的不算：借 base 用這一格，畫完馬上還。桌面也借低一點：他是站著的，不借的話手會被頂到坐著時的桌面那麼高 */
    for(const n in at){ was[h + n] = B[h + n]; B[h + n] = P[h + n] = mix(B[h + n], at[n], k); } A.desk = mix(desk, Math.min(desk, at.y - .5), k); P.lean += (x.r === 2 ? 7 : 1) * k; P.nod += 9 * k; P.look *= 1 - k; return () => { Object.assign(B, was); A.desk = desk; }; };
  /* 砌牌的手：兩手伸出去、往中間攏、推齊，來回幾次 */
  const stack = x => { const a = x.a; if(!a || reduced) return; if(x.trip){ x.todo = () => stack(x); return; } const y = a.desk + .30, n = 4, one = 440, L = [], R = [], b = []; for(let i = 0; i < n; i++){ const t = 120 + i * one, w = .92 - i * .06, up = i === n - 1 ? .05 : .18; L.push([t + 150, [w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 380, [.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); R.push([t + 176, [-w, y + up, 2.02], {p:16, w:28, r:20, c:.10}], [t + 400, [-.40, y, 1.72], {p:10, w:52, r:52, c:.22}]); b.push([t + 150, 15], [t + 390, 11]); }
    const T = 120 + n * one + 420, B = a.base, calm = c => ({p:B[c + "p"], w:B[c + "w"], r:B[c + "r"], c:B[c + "c"]}); a.play("stack", {T, b:{lean:b.concat([[T, 0]]), nod:[[200, 13], [T - 500, 12], [T, 0]], look:[[200, -B.look * .55], [T - 460, -B.look * .55], [T, 0]]}, L:hand([...L, [T, [B.lx, B.ly, B.lz], calm("l")]]), R:hand([...R, [T, [B.rx, B.ry, B.rz], calm("r")]])}); dirty = true; };

  /* 走到一半手機轉了方向：路線是照原本的位子排的，直接坐好 */
  const settle = x => { if(!x.trip) return face(x); x.trip = null; rest(x); push[x.r] = 0; dirty = true; face(x); if(!x.hit){ x.hit = true; o.sat(x.r); } const f = x.todo; x.todo = null; if(f) f(); else x.a.play("rest", {T:300}); };
  /* 換人很快時，先叫的那位後到：只認最後一次。walk：true 剛進來的，走進來；false 本來就坐著；null 同一個位子換樣子。
     回傳的 Promise＝他坐好了、開始走了，或確定拿不到 */
  const set = async (r, ch, port, walk) => {
    const old = on[r], key = ch ? ch + port : ""; if(old && old.key === key) return;
    if(old && old.ch === ch){ Object.assign(old, {key, port}); if(old.prev){ old.prev.port = port; settle(old.prev); } if(old.a) settle(old); else if(old.flat) o.card(r, true); return; }
    let was = old && (old.prev || (old.a ? old : null)); const unseen = was && r && (was.wait || was.trip && !was.g.visible); delete on[r];
    /* 換樣子的時候人還沒走進來（在等前一位、在等桌子）：畫面上還沒有他，當成剛進來的，用新的樣子走進來 */
    if(unseen){ drop(was); was = null; if(walk === null) walk = true; } const stay = walk === null && !!ch && !reduced;
    if(old && !(stay && (was || old.flat))){ o.card(r, false); if(was && !reduced && r && walk !== null && was.port === port){ gone.add(was); /* 走進來走到一半的：走完坐下再起來走，不准一格不見 */ if(was.trip){ was.quit = true; was.todo = null; } else begin(was, true); } else if(was) drop(was); } if(!ch) return;
    const x = on[r] = {key, r, port, ch, prev:stay ? was : null, flat:!!(stay && old && old.flat)}; if(x.flat) o.card(r, true);
    const flat = () => { if(K.dead || on[r] !== x || x.a || x.flat) return; if(x.prev && x.prev.trip || [...gone].some(y => y.r === r && y.trip)) return void K.later(300, flat); /* 前一位還在：照片先不蓋上去，不然兩個人疊在同一張椅子上 */ x.flat = true; if(x.prev){ drop(x.prev); x.prev = null; } o.card(r, true); if(r) o.sat(r); }; K.later(r ? LATE : MINE, flat);
    const a = await actor(ch); if(K.dead || on[r] !== x){ if(a) a.dispose(); return; } if(!a) return flat();
    const g = new THREE.Group(); g.add(a.root); S.scene.add(g); x.off = K.own(() => { a.dispose(); g.removeFromParent(); }); g.visible = false; await warm(g); /* 舊的樣子還在走過來：等他坐好才換 */ while(x.prev && x.prev.trip && !K.dead && on[r] === x) await sleep(40); if(K.dead || on[r] !== x){ if(!K.dead) x.off(); return; }
    x.A = x.a = a; x.g = g; tint(x); const here = !!(x.prev || x.flat); if(x.prev){ drop(x.prev); x.prev = null; } x.flat = false; face(x); o.card(r, false);
    if(r && !reduced && !here && (walk || o.seen())){ x.legs = null; begin(x, false); x.g.visible = false; } else{ o.sat(r); if(!r && !reduced && g.visible) x.bump = 1; } dirty = true; K.wake();
  };
  /* ---- 換頁 ---- 換樣子換到一半的，交現在畫著的那一個。照片沒有骨頭，交不了 */
  const seen3 = () => [1, 2, 3].map(r => on[r] && (on[r].prev || on[r])).filter(x => x && x.a && x.g.visible);
  K.own(seam.people(() => seen3().map(x => entry(x.r, x.ch, x.g, x.a))));
  /* 這一格走多少：收桌的時候照剩下的路和剩下的時間分，慢的人快一點。正在走掉的不用坐，快到兩倍半為止 */
  const pace = (x, dt, ms) => { if(!due) return dt; const k = (queue(x) + long(x) - x.t) / Math.max(dt, due - ms); return dt * lim(1, k, x.away ? 2.5 : 1e4); };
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
    /* 椅子：照正在走的那幾個人現在帶開多少（同一張椅子有人剛走、有人要坐，聽帶得最開的那個）；沒有人帶著就慢慢靠回原位 */
    for(const r of [1, 2, 3]){ const c = o.chairs(r); if(!c) continue; const W = [on[r] && (on[r].prev || on[r]) /* 換樣子換到一半的，走的是舊的那個 */, ...gone].filter(x => x && x.r === r && x.trip), to = Math.max(0, ...W.map(x => x.claim || 0)), sit = W.some(x => !x.away && x.claim < 1 && x.t > x.pull?.at + BRAKE + HOLD + DRAG), was = push[r]; push[r] = Math.max(to, was - dt / (sit ? 120 : BACK)); if(push[r] !== was) any = true; const d = 7.55 + OUT * .8 * sm(push[r]); if(any){ c.position.x = Math.sin(c.rotation.y - Math.PI) * d + (c.userData.dx || 0); c.position.z = Math.cos(c.rotation.y - Math.PI) * d; } }
    const F = L.filter(x => !x.trip && x.r); if(!reduced && F.length && (idle -= dt) < 0){ const a = F[Math.floor(Math.random() * F.length)].a; if(!a.acting) a.go(Math.random() < .7 ? "idle" : "think"); idle = 4500 + Math.random() * 5500; }
    return any;
  });
  return {set, warm, hurry, desk, stack:r => { if(on[r]) stack(on[r]); }, at:r => on[r], has:r => !!(on[r] && on[r].a), /* 坐在椅子上了（照片也算） */ down:r => !!on[r] && (on[r].flat || !!on[r].a && (!on[r].trip || !!on[r].hit)), /* 我自己現在畫著的那一個 */ get mine(){ const x = on[0], m = x && (x.prev || x); return m && m.g || null; }, away:(r, v) => { const x = on[r]; if(x && !!x.dim !== v){ x.dim = v; tint(x); } }, face:() => { for(const x of [...gone]) if(x.port !== K.port) drop(x); for(const x of Object.values(on)) for(const q of [x, x.prev]) if(q && q.a && !q.trip) face(q); }, /* 現在畫得到的、正在拿的，全部。換樣子的時候舊的還坐著、走掉的還在走，模型先丟掉的話他會變成一個黑影 */ keep:() => [...gone, ...Object.values(on).flatMap(x => x.prev ? [x, x.prev] : x)].map(x => x.ch)};
}
