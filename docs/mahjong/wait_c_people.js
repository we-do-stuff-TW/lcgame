/* 坐下來等（wait_c.js）的人：走過來、拉開椅子坐下、起身走掉，還有換角色時坐到對面給我看的那一位。
   人是 actor.js，步伐借抓位那一套（grab_walk.js）：腳踩在哪先排好，身體從上面過去。從畫面外面走進來、走出畫面外面才收掉，看不到的那一段不演。
   人永遠是實心的：不淡進淡出（半透明的人看得到後面的書，像鬼影）。要嘛走進來，要嘛一直坐在那裡；同一張椅子換人是同一格換掉。
   模型還沒到、拿不到：平面照片先坐著（room_board.js 的紙板，跟甲案同一套），牌牆照樣疊，立體的到了再換 */
import { THREE, U, PPL, reduced, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { CHAIR as TABLE, chair as table, wall } from "./people.js";
import { entry, carry } from "./folk.js";
import { seam, lens } from "./seam.js";
import { trip, legs, tall, plant, sink, OUT } from "./grab_walk.js";
import { tex } from "./room_board.js";
import { Q, io } from "./room_set.js";

/* 直拿：左右兩邊的椅子會在畫面外，三張椅子一起搬到對面排一列，三位都跟我面對面。坐得比牌桌直拿那一排（TABLE.port）近一點、大一點：這一頁看的就是人，臉要看得清楚。
   按了開始、鏡頭站起來的路上才換成那一排（下面的 join）。橫的跟牌桌同一張表，不用換 */
export const ROW = 3.0, SEAT = {wide:TABLE.wide, port:{1:{p:[ROW, -1.18, -6.72], face:0, to:-.10, k:1.0}, 2:{p:[0, -1.18, -6.72], face:0, to:0, k:1.0}, 3:{p:[-ROW, -1.18, -6.72], face:0, to:.10, k:1.0}}};
const LATE = 2600 /* 立體的人這麼久還沒到，先讓照片坐著 */, SLOW = 700 /* 換角色的時候等得比較短：手指已經選了，對面不能還是上一位 */, SOON = 900 /* 我剛進房間、燈還沒全亮：這麼快載好的就是本來就坐著，再晚才到的走進來 */;
const mix = (a, b, k) => a + (b - a) * k, near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;

/* eye()＝我的眼睛在哪（鏡頭停好的那個位置，不是正在滑的）。sat(r)＝他坐下的那一刻。out(x, z)＝站在那裡的人在畫面外面嗎 */
export function folk(K, R, {eye, sat, snd, out}){
  const S = K.S, FLOOR = -R.X.TABLE_H + .03, on = {1:null, 2:null, 3:null}, leaving = new Set(), chair = {}, born = performance.now(); let port = false, guest = null, last = 0, idle = 5200;
  for(const r of [1, 2, 3]){ const c = R.chair(r); if(c){ R.keep(c, "position"); R.keep(c, "visible"); chair[r] = {g:c, out:0, back:0, y:c.position.y, yaw:c.rotation.y}; K.on(() => { c.rotation.y = chair[r].yaw; }); } }
  const spec = r => SEAT[port ? "port" : "wide"][r];
  const side = r => ({x:Math.sin(r * Q) * 7.55, z:Math.cos(r * Q) * 7.55, yaw:r * Q + Math.PI}), home = r => { if(!port) return side(r); const a = {x:spec(r).p[0], z:-7.55, yaw:0}, k = chair[r].back; if(!k) return a; const b = side(r); return {x:mix(a.x, b.x, k), z:mix(a.z, b.z, k), yaw:near(b.yaw) * k}; };      /* 直拿的椅子是從桌子兩邊搬過來的；back＝開局的時候搬回去幾成 */
  const pull = r => { const c = chair[r]; if(!c) return; const h = home(r), d = c.out * OUT * .8; c.g.position.set(h.x - Math.sin(h.yaw) * d, c.y, h.z - Math.cos(h.yaw) * d); c.g.rotation.y = h.yaw; K.wake(); };
  const slide = (r, v, ms) => { const c = chair[r]; if(!c) return; const a = c.out; R.run("chair" + r, ms, k => { c.out = a + (v - a) * k; pull(r); }, io); };

  /* ---- 擺好坐姿 ---- */
  const place = (x, keepPose) => {
    const {a, g, r} = x, c = spec(r), cur = {...a.cur}; g.position.set(...c.p); g.rotation.y = c.face + c.to; g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = null; const at = eye(); if(r === 2 || !port) a.wall = wall(g, r, at);
    a.rebase({}); a.rebase(facing(g, a, {position:at})); if(keepPose) a.set(cur);
  };
  const show = (x, v) => { if(x.g.visible !== v){ x.g.visible = v; K.wake(); } };

  /* ---- 平面照片 ---- 一張椅子一塊；直的跟橫的接法不一樣（橫的左右兩位要收掉跨在桌沿上的手），各做一塊。對面那張有人在給我看角色的時候，照片是他的 */
  const lit = {1:1, 2:1, 3:1} /* 每張椅子現在亮幾成：人、照片誰先到都照這個，不是到了之後才想起來要暗 */, flat = {1:{ch:""}, 2:{ch:""}, 3:{ch:""}};
  const paint = r => { const q = flat[r], c = spec(r), ch = r === 2 && guest ? guest.a ? "" : guest.card || q.ch : q.ch, me = q[port ? "tall" : "wide"], other = q[port ? "wide" : "tall"]; q.now = ch; if(other) other.visible = false; if(!ch){ if(me && me.visible){ me.visible = false; K.wake(); } return; }
    tex(ch).then(t => { if(K.dead || q.now !== ch || !t) return; const k = port ? "tall" : "wide", m = q[k] || (q[k] = R.add(R.person(1, {side:r !== 2 && !port, bare:port}))); m.position.set(c.p[0] * .97, c.p[1] + 2.5 * c.k, c.p[2] * .97); m.scale.setScalar(4.2 * c.k); m.quaternion.copy(R.cam.quaternion); m.material.color.set(0xe9dcc8).multiplyScalar(r === 2 && guest ? 1 : lit[r]); m.wear(t); }); };
  const card = (r, ch) => { if(flat[r].ch !== ch){ flat[r].ch = ch; paint(r); } };

  /* 變暗：臉是另外投上去的一張畫，不吃材質的顏色，在上光之前把整張顏色一起乘才會真的退後（跟 grab_base.js 的 dimmer 同一段，連記號都一樣，兩邊共用編好的著色器） */
  const dimmer = x => { x.dim = {value:1}; x.a.root.traverse(n => { if(!n.isMesh || !n.material.isMeshBasicMaterial || n.material.colorWrite === false) return; const m = n.material; if(m.userData.dim){ x.dim = m.userData.dim; return; } const f = m.onBeforeCompile, key = m.customProgramCacheKey(), D = m.userData.dim = x.dim; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.uniforms.uDim = D; s.fragmentShader = "uniform float uDim;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uDim;"); }; m.customProgramCacheKey = () => "grab-dim" + key; m.needsUpdate = true; }); };
  const tone = (x, v) => { x.lit = x.dim.value = v; }, tint = (x, v) => { if(x.lit === v) return; const a = x.dim.value; x.lit = v; R.run("dim" + x.g.id, 260, k => { x.dim.value = a + (v - a) * k; }); };
  /* 第一次畫他之前先在背後編好著色器、貼圖也先送上顯示卡：不做的話，他出現的那一格整桌停住 */
  const fresh = async (ch, r) => {
    const a = await actor(ch); if(K.dead){ if(a) a.dispose(); return null; } if(!a) return null; const g = new THREE.Group(); g.add(a.root); g.visible = false; const x = {a, g, r, ch, lit:1, trip:null}; dimmer(x);
    const {comp} = K.TB.fps(); S.r.setRenderTarget(comp ? comp.renderTarget1 : null); const L = [...S.r.compile(g, S.camera, S.scene)], raw = m => { const p = S.r.properties.get(m).currentProgram; return !p || !p.isReady(); }; S.r.setRenderTarget(null); for(let i = 0; i < 24 && L.some(raw); i++) await sleep(40);
    const M = new Set(); g.traverse(n => { for(const m of [n.material].flat()) if(m) for(const k of ["map", "normalMap", "roughnessMap", "emissiveMap", "alphaMap"]) if(m[k]) M.add(m[k]); }); for(const t of M){ if(K.dead) break; S.r.initTexture(t); await sleep(16); }
    if(K.dead){ a.dispose(); return null; } S.scene.add(g); x.off = K.own(() => { a.dispose(); g.removeFromParent(); }); return x;
  };
  const drop = x => { if(!x) return; leaving.delete(x); if(x.off){ x.off(); x.off = null; hold(); } };
  /* 模型的圖只留用得到的（手機放不下）。正在走掉的也算：名單先拿掉的話，他走到一半會變成一團黑 */
  const want = {1:"", 2:"", 3:""}; let extra = []; const hold = l => { if(l) extra = l; if(!K.dead) PPL.keepOnly("room", [...new Set([...Object.values(want), ...[...Object.values(on), ...leaving, guest].map(x => x && x.ch), ...extra].filter(Boolean))]); };

  /* ---- 走路 ---- in＝走進來坐下，不然就是起身走掉。橫的左右兩位從我這邊的畫面外面沿著桌邊過去；對面那位、直拿的三位從旁邊繞過桌角。
     路離桌子遠一點（lane）：不從已經坐著的人身上穿過去 */
  const FAR = [7.0, 4.6, 0], route = (r, inn) => { const me = port ? 2 : r, side = port ? r === 3 ? 3 : 1 : r === 2 ? 1 : 0, d = (me - side + 4) % 4 === 1 ? 1 : -1, dx = port ? spec(r).p[0] : 0; return inn ? {p:side, to:me, d, lane:FAR, dx} : {p:me, to:side, d:-d, lane:FAR.slice().reverse(), dx}; };
  const walk = (x, inn, done) => {
    const c = spec(x.r), n = route(x.r, inn), M = {A:x.a, g:x.g}; x.g.scale.setScalar(c.k); x.M = M; const l = legs(M), make = () => trip(M, n.p, n.to, {d:n.d, lane:n.lane}, {leg:(l.a + l.b) * c.k * .93, k:c.k, pace:.86}), w = make(), try1 = make();      /* 找路的那一份跟走的那一份分開：它問過的步子就不出聲了 */
    let from = inn ? w.UP : 0, end = w.all; for(let t = w.UP; t < w.end; t += 40){ const q = try1.at(t), off = out(q.x + n.dx, q.z); if(inn){ if(off) from = t; } else if(off){ end = t; break; } }
    x.trip = {w, n, inn, done, was:{...x.a.cur}, t0:performance.now() - from, end, c, sat:false};
  };
  const stroll = (x, ms, dt) => {
    const T = x.trip; if(T.fast) T.t0 -= dt * (T.fast - 1); const {w, c, n, inn, M} = Object.assign(T, {M:x.M}), t = ms - T.t0, o = w.at(Math.min(t, w.all)), {a, g} = x, e = o.stand, yaw = o.yaw, k = c.k;
    const seat = c.p, lx = Math.cos(o.h), lz = -Math.sin(o.h);
    g.position.set(mix(seat[0], o.x + n.dx, e) + lx * o.sway * e, mix(seat[1], FLOOR + k * tall(M), e) + o.lift * k, mix(seat[2], o.z, e) + lz * o.sway * e); g.rotation.y = yaw + near(c.face + c.to - yaw) * (1 - e);
    const b = inn ? 0 : 1 - Math.min(1, t / 150), P = {}; for(const q in o.pose) P[q] = mix(o.pose[q], T.was[q] === undefined ? o.pose[q] : T.was[q], b * b); a.set(P); a.tick(dt);
    if(o.feet){ const F = o.feet.map(f => ({...f, x:f.x + n.dx, up:f.up * k})); g.updateMatrixWorld(true); g.position.y -= sink(M, g.position.x, g.position.y, g.position.z, g.rotation.y, k, F, FLOOR) * e; g.updateMatrixWorld(true); F.forEach((f, i) => plant(M, i ? "Right" : "Left", f, FLOOR, e)); }
    show(x, true);
    if(chair[x.r]){ const v = inn ? 1 - o.chair[1] : 1 - o.chair[0]; if(inn ? o.chair[1] > 0 : true){ chair[x.r].out = v; pull(x.r); } }
    if(o.step) snd("puck", {gain:.06, far:.5, pan:Math.max(-.5, Math.min(.5, g.position.x / 12))});
    if(inn && !T.sat && t > w.hit){ T.sat = true; sat(x.r); }
    if(t >= T.end){ x.trip = null; T.done(); }
  };

  /* ---- 誰坐哪 ---- how：walk 走進來、fade 本來就坐在那裡（我剛進來、同一位換了樣子） */
  const no = {1:0, 2:0, 3:0}, busy = r => r === 2 && !!guest;
  const set = async (r, ch, how) => {
    const old = on[r], me = ++no[r], live = () => no[r] === me && !K.dead; want[r] = ch; if(old && old.ch === ch && ch) return hold(); const walks = how === "walk" && !reduced; let sits = false; const down = () => { if(!sits){ sits = true; sat(r); } };
    if(!ch || walks){ on[r] = null; card(r, ""); if(old) go(old, !!ch); } hold(); if(!ch) return void (old || slide(r, 0, 300)) /* 人還沒走到就取消了：椅子靠回去 */; if(walks) slide(r, 1, 360);      /* 同一張椅子換樣子：新的好了才換，中間不空著 */
    const flatOne = () => { drop(on[r]); on[r] = null; card(r, ch); slide(r, 0, 300); down(); }; K.later(LATE, () => { if(live() && !(on[r] && on[r].ch === ch)) flatOne(); });
    const x = await fresh(ch, r); if(!live()) return drop(x); if(!x) return flatOne();
    const was = on[r]; on[r] = x; drop(was); card(r, ""); tone(x, lit[r]); x.hid = busy(r); place(x); if(shut && !was){ x.hid = x.late = true; return down(); }
    if(!sits && !was && !x.hid && !reduced && (walks || performance.now() - born > SOON)){ if(!walks) slide(r, 1, 360); walk(x, true, () => { place(x, true); x.a.play("sit", {T:520}); slide(r, 0, 120); K.later(520, () => { if(on[r] === x && !x.a.acting) x.a.go("talk"); }); }); stroll(x, performance.now(), 16); }      /* sit＝從走路最後那個姿勢慢慢回到自己平常的坐姿，手不會跳 */
    else{ slide(r, 0, 1); show(x, !x.hid); if(was) bump(x); down(); }
  };
  /* 同一張椅子換一位：坐下去震一下 */
  const bump = x => { if(!reduced) x.bump = 1; };
  /* 走掉。還在走進來的路上就被請走：先坐下再起來；椅子馬上有別人要坐的，讓他 */
  const go = (x, soon) => { if(reduced || x.hid || x.trip && (soon || !x.trip.inn)){ drop(x); if(!soon) slide(x.r, 0, 300); return; } leaving.add(x); const off = () => { x.a.relax(); walk(x, false, () => { drop(x); if(!on[x.r]) slide(x.r, 0, 420); }); }; if(x.trip){ const f = x.trip.done; x.trip.done = () => { f(); off(); }; } else off(); };

  /* ---- 換角色：他坐到對面給我看 ---- 對面本來有人的話先讓一下，看完再回來。
     關掉的那一刻我的樣子可能還沒載到（guest 只有名字、沒有人）：先把對面那位請回來，再收我的 */
  let ask = 0, pose = 0;
  const aside = () => { const y = on[2]; if(!y || y.hid) return; y.hid = true; if(y.trip){ const t = y.trip; y.trip = null; slide(2, 0, 200); if(!t.sat) sat(2); } show(y, false); };
  const view = async ch => {
    const me = ++ask; if(!ch){ const g = guest, y = on[2]; guest = null; if(y && y.hid){ y.hid = false; place(y); show(y, true); } if(g && g.a) drop(g); paint(2); return; }
    if(!guest) guest = {none:true}; const flatOne = () => { aside(); const g = guest; guest = {none:true, card:ch}; if(g.a) drop(g); paint(2); }; K.later(SLOW, () => { if(me === ask && guest && guest.ch !== ch) flatOne(); });
    const x = await fresh(ch, 2); if(me !== ask || !guest) return void drop(x); if(!x){ flatOne(); return false; }
    aside(); const g = guest; guest = x; if(g.a) drop(g); paint(2); tone(x, 1); place(x); show(x, true); bump(x); if(!reduced && ++pose % 3 === 1) K.later(300, () => { if(guest === x) x.a.go("talk"); }); return true;
  };

  /* ---- 開局，交給下一頁 ---- 抄畫面的那一刻才問每個人在哪、什麼樣子（folk.js） */
  K.own(seam.people(() => [1, 2, 3].map(r => on[r]).filter(x => x && x.a && !x.hid && !x.trip && x.g.visible).map(x => entry(x.r, x.ch, x.g, x.a))));
  /* 按了開始還有人在走過來：走快一點坐好，最多 most 毫秒，回還要多久。走到一半就換頁的話，那邊只有坐著的他，畫面上會有兩個。這之後才載好的不走進來了，下一頁坐著等 */
  let shut = false; const hurry = most => { shut = true; let ms = 0; for(const r of [1, 2, 3]){ const T = on[r] && on[r].trip; if(!T || !T.inn) continue; const rest = T.end - (performance.now() - T.t0); T.fast = Math.max(1.8, rest / most); ms = Math.max(ms, rest / T.fast); } return ms; };
  /* 沒開成：照常 */
  const again = () => { shut = false; for(const r of [1, 2, 3]){ const x = on[r]; if(!x) continue; if(x.trip) x.trip.fast = 0; if(x.late){ x.late = false; x.hid = busy(r); place(x); show(x, !x.hid); } } };
  /* 直拿：換成牌桌、抓位直拿的那一排（位置、大小、往桌心轉多少、手放哪），左右兩張椅子搬回桌子兩邊。k＝換了幾成，跟著鏡頭走；k 回到 0 就是這一頁的坐法。at＝那一頁的鏡頭在哪，臉朝著它。中途才坐下的從那時候開始換 */
  const join = (k, at) => { if(!port) return; for(const r of [1, 2, 3]){
    const x = on[r], c = chair[r], sits = x && !x.hid; if(sits && x.trip) continue;
    if(sits && k && !x.go){ const f = entry(r, x.ch, x.g, x.a); x.bump = 0; table(x.g, x.a, r, true, at); x.a.rebase({}); x.a.rebase({lean:2, ...facing(x.g, x.a, {position:at})}); x.to = entry(r, x.ch, x.g, x.a); x.k0 = k < .1 ? 0 : k; x.go = carry(f, x.a); }
    const e = sits && x.go ? Math.max(0, (k - x.k0) / (1 - x.k0)) : k; if(c && r !== 2){ c.back = Math.min(1, e * 1.2); pull(r); }
    if(!sits || !x.go) continue; const q = x.go(x.to, e); x.g.position.set(q.x, q.y, q.z); x.g.rotation.y = q.yaw; x.g.scale.setScalar(q.k); if(!k){ x.go = null; place(x, true); }
  } };

  K.tick((s, ms) => {
    const dt = Math.min(50, last ? ms - last : 16); last = ms; let any = false; const gap = K.slow ? 34 : 0, L = [on[1], on[2], on[3], guest, ...leaving].filter(x => x && x.a);
    for(const x of L){ if(x.trip){ stroll(x, ms, dt); any = true; continue; } if(!x.g.visible) continue; if(x.bump){ x.bump = Math.max(0, x.bump - dt / 260); x.g.position.y = spec(x.r).p[1] + .34 * x.bump * x.bump; any = true; } x.a.gap = gap; if(x.a.tick(dt)) any = true; }
    /* 等的時候：隔幾秒有一個人動一下，看看旁邊、摸摸下巴 */
    const calm = [on[1], on[2], on[3], guest].filter(x => x && x.a && !x.trip && x.g.visible && !x.a.acting); if(!reduced && calm.length && (idle -= dt) < 0){ calm[Math.floor(Math.random() * calm.length)].a.go(Math.random() < .72 ? "idle" : "think"); idle = 4200 + Math.random() * 5200; }
    return any;
  });
  return {set, view, hold, spec, hurry, again, join, tint:(r, v) => { lit[r] = v; if(on[r]) tint(on[r], v); if(flat[r].now) paint(r); },
    /* 鏡頭換了位置、手機轉方向：全部重新坐好 */
    seat(p){ const turned = port !== p; port = p; if(turned) for(const x of [...leaving]) drop(x); for(const r of [1, 2, 3]){ if(turned && chair[r]) chair[r].out = chair[r].back = 0; pull(r); const x = on[r]; if(x){ x.go = null; if(x.trip){ const t = x.trip; x.trip = null; show(x, true); if(!t.sat) sat(r); } place(x); } if(flat[r].now) paint(r); } if(guest && guest.a) place(guest); }};
}

/* 接回打到一半的那一桌（「繼續」）：下一頁就是牌桌，沒有抓位那一段鏡頭可以接，所以直接停在牌桌坐了人的取景，掀開才是同一張畫。
   跟 people.js 的 frame 同一套算法，那一支包在裡面拿不出來：改那邊的要一起改這裡 */
export function desk(S, port){
  const short = S.boxH < 520, {sin, cos, tan} = Math, ty = tan(lens() * Math.PI / 360), t = TABLE[port ? "port" : "wide"], heads = [1, 2, 3].map(r => [t[r].p[1] + t.top[r] * t[r].k, t[r].p[2]]), rack = [0, (S.mz + .75 * S.hs) * U], top = port ? 46 : short ? 6 : 14; let y = 0, z = 0, e = S.el;
  const aim = (d, cv, el) => { e = el; y = cv * cos(e) + d * sin(e); z = d * cos(e) - cv * sin(e); }, px = p => { const a = p[0] - y, b = p[1] - z; return (1 + (a * cos(e) - b * sin(e)) / (a * sin(e) + b * cos(e)) / ty) / 2 * S.boxH; };
  aim(S.home.d, S.home.cv, S.el); const tb = px(rack), d0 = S.home.d * (port ? 1 : 1.124), el = S.el - (port ? 0 : short ? .22 : .175); let d = d0, cv = S.home.cv + (port ? 0 : .62); aim(d, cv, el);
  for(let i = 0; i < 40; i++){ d = Math.max(d0, d * (1 + ((px(rack) - Math.min(...heads.map(px))) / (tb - top) - 1) * .7)); aim(d, cv, el); cv += (tb - px(rack)) * 2 * d * ty / S.boxH * .8; aim(d, cv, el); }
  return {eye:new THREE.Vector3(0, y, z), el, fov:lens()};
}
