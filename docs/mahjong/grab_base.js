/* 抓位的底：桌子清空、時鐘（按一下就快轉、可以一下跳到結果）、鏡頭、會離開座位的人、骰子、四張風牌、輪到我抓、念給螢幕閱讀器聽的話。
   誰抓到什麼、換去哪、誰起莊，進來之前就定好了（cast.js 的 grabSeats；連線是伺服器抽的）。這裡和 grab_disc.js 只負責演，走路在 grab_walk.js。
   人是跟桌邊那一組借的（people.js 的 K.bag.sit），還沒到的那位先只有名牌，人到了再出來；一個都沒到也演得完。 */
import { THREE, U, SEATQ, glyph, glyphPath, reduced, Gone } from "./show_kit.js";
import { chair, CHAIR } from "./people.js";
import { ACTS, actor, facing } from "./actor.js";
import { routes, track, trip, legs, tall, plant, sink, shade, OUT } from "./grab_walk.js";
import { mulberry32 } from "./stage11.js";
import { seam, lens } from "./seam.js";
import { carry as join } from "./folk.js";
export { THREE, U, SEATQ, glyph, glyphPath, reduced, mulberry32 };
const quit = e => { if(!(e instanceof Gone)) throw e; };

export const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k;
export const E = {out:t => 1 - Math.pow(1 - t, 3), out5:t => 1 - Math.pow(1 - t, 5), in2:t => t * t, io:t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, sine:t => .5 - .5 * Math.cos(Math.PI * t), lin:t => t};
export const TW = 1, TH = 1.34, TD = .84, WIND = "東南西北";
export const sum = d => d[0] + d[1] + d[2];
/* 抽好的結果 → 一份劇本。g 是從我這邊看出去的（人 0～3＝原本坐在那個位子的人，0 是我）。
   哪一格蓋著哪張風、誰先拿哪一格，都不影響結果，用結果當種子算：同一場每次演都一樣 */
const plan = g => {
  const seed = 1 + g.thrower * 4 + g.east * 16 + g.dealer * 64 + (sum(g.dice1) * 19 + sum(g.dice2)) * 256 + (g.wind[0] * 4 + g.wind[1]) * 65536, r = mulberry32(seed), mix = () => { const a = [0, 1, 2, 3]; for(let i = 3; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return {seed, thrower:g.thrower, dice1:g.dice1, dice2:g.dice2, east:g.east, order:[0, 1, 2, 3].map(i => (g.east + i) % 4), wind:g.wind, tiles:mix(), pref:mix()};
};
/* 換好之後，從我新的位子看：first 誰起莊、at[r] 坐在那裡的是原本的誰、own[r] 他的門風 */
const settle = g => { const me = g.seat[0], rel = s => (s - me + 4) % 4, at = [0, 0, 0, 0], first = rel(g.dealer); g.seat.forEach((s, p) => { at[rel(s)] = p; }); return {wind:g.wind, seat:g.seat, me, dealer:g.dealer, east:rel(g.east), first, at, own:[0, 1, 2, 3].map(r => (r - first + 4) % 4)}; };

/* 伸手到桌子中間、把牌蓋著搓、擲骰、翻自己面前那張。別題沒有這四個動作 */
Object.assign(ACTS, {      /* 名字都是 grab_ 開頭，跟別的動作不會撞 */
  /* 伸手拿：x.out 伸出去多久、x.stay 手停在牌上面猶豫多久、x.back 收回來多久、x.side 牌在他的左前（1）還是右前（-1） */
  grab_reach:(A, x) => { const o = x.out || 260, h = x.stay || 0, b = x.back || 420, w = (x.side || 0) * 9, far = {rx:-.2 + (x.side || 0) * .35, ry:1.45, rz:3.6, lean:36, rise:.42, nod:12, ro:.2, turn:w, lx:.75, ly:1.02, lz:1.35}; return [[o * .45, {...far, rz:2.4, ry:1.9, lean:20, rise:.2}], [o * .55, far, E.out], ...(h ? [[h * .5, {...far, turn:w - 9, look:-6, lean:38}], [h * .5, {...far, turn:w + 6, look:5, lean:37}]] : []), [b * .7, {rx:-.25, ry:1.2, rz:2.3, lean:14, nod:14}], [b * .3 + 120, {rx:-.25, ry:1.06, rz:2.2, lean:11, nod:13}], [320, {}]]; },
  grab_wash:() => [[200, {lx:.5, ly:1.2, lz:3.5, rx:-.5, ry:1.2, rz:3.5, lean:28, rise:.35, nod:13}, E.out], ...[0, 1, 2, 3].map(i => [170, {lx:i & 1 ? .15 : .95, ly:1.2, lz:i & 1 ? 3.8 : 3.2, rx:i & 1 ? -.95 : -.15, ry:1.2, rz:i & 1 ? 3.2 : 3.8, lean:28, rise:.35, nod:13, turn:i & 1 ? 5 : -5}]), [320, {}]],
  /* 擲骰：先往回收、甩出去、手停在前面看點數 */
  grab_throw:() => [[230, {rx:-.70, ry:2.35, rz:1.5, lean:1, nod:2, ro:.35, turn:-8}, E.out], [130, {rx:-.25, ry:1.55, rz:3.5, lean:25, nod:12, turn:8}, E.in2], [620, {rx:-.25, ry:1.45, rz:3.35, lean:21, nod:15, turn:5}], [380, {}]],
  grab_sit:() => [[300, {}]],
  /* 翻牌：手指勾起牌的邊、翻過去、低頭看清楚 */
  grab_flip:() => [[140, {rx:-.3, ry:1.12, rz:2.6, lean:16, nod:14}, E.out], [200, {rx:-.05, ry:1.85, rz:2.5, lean:13, nod:12}], [620, {rx:-.45, ry:1.05, rz:2.0, lean:12, nod:16}], [380, {}]],
  /* 把牌往銅盤推過去 */
  grab_push:() => [[150, {rx:-.2, ry:1.05, rz:2.1, lean:13, nod:14}, E.out], [260, {rx:-.12, ry:1.05, rz:2.95, lean:24, nod:13}], [420, {}]]
});

/* 變暗。臉是另外投上去的一張畫，不吃材質的顏色（actor_skin.js）：直接調顏色只會暗到身體，四張臉照樣一樣亮，看不出現在是誰，髮際還多一圈貼上去的邊。
   在上光之前把整張顏色（含臉）一起乘，暗的人才真的退後。D＝{value:暗到幾成} */
export const dimmable = (m, D) => { const f = m.onBeforeCompile, key = m.customProgramCacheKey(); m.userData.dim = D; m.onBeforeCompile = (s, r) => { f.call(m, s, r); s.uniforms.uDim = D; s.fragmentShader = "uniform float uDim;\n" + s.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\ndiffuseColor.rgb *= uDim;"); }; m.customProgramCacheKey = () => "grab-dim" + key; m.needsUpdate = true; return m; };
/* 淡掉的時候先畫的那一次：只畫深度 */
export const veil = () => new THREE.MeshBasicMaterial({colorWrite:false, transparent:true, polygonOffset:true, polygonOffsetFactor:1, polygonOffsetUnits:1});

/* K＝這一次抓位自己的工具箱（show_grab.js 做的：演完整個收掉，桌邊的別題還在）；g＝抽好的結果；names＝四個人的名字；ch＝我坐哪一位 */
export function stage(K, {g, names, ch, t0}){
  K.css(CSS); K.cls("grab"); seam.hold(K.TB);
  const S = K.S, X0 = K.TB.debug().X, T = [], sfx = new Proxy(K.SND.sfx, {get:(o, n) => a => { if(!R.jump && o[n]) o[n](a || {}); }});
  /* 桌子清空：牌全部沉到桌面底下，帳也歸零，接著開局就不演收牌那一段 */
  K.TB.empty();
  const vis = (x, v) => { const w = x.visible; x.visible = v; K.on(() => { x.visible = w; }); }; vis(S.rack, false); vis(S.con, false); S.marker.removeFromParent(); K.on(() => { if(!S.marker.parent) S.deck.add(S.marker); });
  /* 直拿時燈剛好照在莊家牌上，紅的會白掉一半，先收一點亮面 */
  S.marker.traverse(m => { if(m.material){ const c = m.material.clearcoat, i = m.material.specularIntensity; m.material.clearcoat = .15; m.material.specularIntensity = .25; K.on(() => { m.material.clearcoat = c; m.material.specularIntensity = i; }); } });
  /* 燈剛好在我正前方，抓到的那張墨字會反光變灰，偏偏那張最要緊。這一段先收掉牌的亮面，開局前還回去 */
  const im = S.im.material, gloss = im.specularIntensity, shiny = () => { im.specularIntensity = gloss; for(const t of S.tiles) t.wdim = t.wglow = 0; }; im.specularIntensity = .12; K.on(shiny);
  const R = {K, S, sfx, T, over:false, mine:false, jump:false, P:plan(g), R:settle(g), took:[null, null, null, null], nameOf:p => names[p]}; K.bag.grab = R; K.on(() => { if(K.bag.grab === R) K.bag.grab = null; });
  /* 哪一格是他的：別人拿的就是蓋著他那張風的那一格。我自己沒按就照事先排好的順序拿還在的第一格 */
  R.auto = p => p ? R.P.tiles.indexOf(g.wind[p]) : R.P.pref.find(k => !R.took.includes(k));
  /* 我按的那一格底下要剛好是我的風。蓋著的牌背面都一樣，跟真的蓋著我那張的那一格對調，看不出來，結果也就不會被按哪一格改變 */
  R.deal = k => { const L = R.P.tiles, j = L.indexOf(g.wind[0]); if(k === j) return; const a = T[L[k]], b = T[L[j]]; for(const n of ["slot", "x", "z", "h", "h0", "ry", "lift"]){ const x = a[n]; a[n] = b[n]; b[n] = x; } [L[k], L[j]] = [L[j], L[k]]; put(a); put(b); };

  /* ---- 時鐘。全部的動作走同一個，按一下整段一起快 ---- */
  const C = R.C = {t:0, k:1, jobs:new Set(), each:new Set()}; let last = 0;
  const off = K.tick((_, ms) => { const d = Math.min(200, last ? ms - last : 16) * C.k; last = ms; if(R.jump || R.over) return; C.t += d; for(const j of [...C.jobs]) j(C.t); for(const f of C.each) f(d); });
  /* 一下跳到某個時候：同一套劇本在幕後一口氣跑完，不畫、不出聲。先後順序跟平常演的一模一樣，所以跳過去的結果一定等於看完的結果 */
  R.ff = async until => { R.jump = true; C.k = 1; try{ for(let i = 0; i < 4000 && !until() && !K.dead; i++){ C.t += 40; for(const j of [...C.jobs]) j(C.t); for(let n = 0; n < 24; n++) await null; } for(let i = 0; i < 3 && !K.dead; i++) for(const f of C.each) f(700); } finally{ R.jump = false; } };
  R.run = (ms, f, x) => new Promise(ok => { x = x || {}; if(reduced && !x.keep) ms = 1; const t0 = C.t + (x.delay || 0), e = x.ease || E.out, j = t => { if(t < t0) return; const k = Math.min(1, (t - t0) / ms); f(e(k), k); if(k >= 1){ C.jobs.delete(j); ok(); } }; C.jobs.add(j); });
  R.wait = ms => R.run(ms, () => {}, {keep:1}); R.at = (ms, f) => { R.wait(ms).then(() => { if(!K.dead) f(); }); }; R.at2 = (ms, f) => R.wait(ms).then(() => { K.live(); return f(); });
  const pan = r => ({pan:[0, .55, 0, -.55][r], far:[0, .3, .5, .3][r]}); R.snd = (n, r, g) => sfx[n](Object.assign(pan(r || 0), {gain:g === undefined ? 1 : g}));

  /* ---- 四張風牌。直接用牌桌那副真的牌（影子、材質、收牌都一樣）；位置記成幾個數字，才能翻面轉過 180 度 ----
     rx：π/2 蓋著、−π/2 朝上；ry 在桌面上轉多少；h 離桌面多高 */
  const qa = new THREE.Quaternion(), qb = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
  for(let w = 0; w < 4; w++) T.push({w, id:(27 + w) * 4, x:0, z:0, h:-9, rx:-Q, ry:0, s:1, on:false});
  const put = t => K.tile(t.id).put({p:V(t.x, t.h + (Math.abs(Math.sin(t.rx)) * TD / 2 + Math.abs(Math.cos(t.rx)) * TH / 2) * t.s, t.z), q:qa.setFromAxisAngle(Y, t.ry).multiply(qb.setFromAxisAngle(X, t.rx)).clone(), s:t.s});
  R.put = put; R.pre = []; R.warm = []; C.each.add(() => { for(const f of R.pre) f(); for(const t of T) if(t.on) put(t); });
  R.mv = (t, to, ms, x) => { x = x || {}; const a = {}; let first = true; t.on = true; return R.run(ms, (e, k) => { if(first){ first = false; for(const n in to) a[n] = t[n]; } for(const n in to) t[n] = mix(a[n], to[n], e); if(x.arc) t.h = (to.h === undefined ? 0 : mix(a.h, to.h, e)) + Math.sin(k * Math.PI) * (reduced ? 0 : x.arc); }, x); };

  /* ---- 鏡頭：仰角、離桌面那一點多遠、那一點的 z。home＝牌局平常的取景 ---- */
  const cam = S.camera, dir = V(); let home = null, shot = null, from = null, k = 1; R.home = () => home; R.read = () => read();
  /* 牌局平常的取景（table.js 現在真的在用的那一個，坐了人會退一點）換成這裡的寫法 */
  const read = () => { const h = S.shot, ce = Math.cos(h.el), se = Math.sin(h.el), y = h.cv * ce + h.d * se, t = y / se; home = {el:h.el, d:t, z:-h.cv * se + h.d * ce - ce * t}; }; read(); K.hear("size", read);
  const aim = c => { const ce = Math.cos(c.el), se = Math.sin(c.el); cam.position.set(c.x || 0, c.d * se, c.z + c.d * ce); cam.lookAt(c.x || 0, 0, c.z); cam.updateMatrixWorld(); };
  /* 讓這幾個點剛好裝進畫面的這一塊：pts 房間座標，box [左, 上, 右, 下] 像素 */
  R.frame = (el, pts, box) => { const W = innerWidth, H = innerHeight, ty = Math.tan(lens() * Math.PI / 360) /* 取景永遠照牌桌的鏡頭算：從上一頁滑過來的路上，鏡頭還是別的長度 */, tx = ty * W / H, ce = Math.cos(el), se = Math.sin(el); let d = 16, z = 0, x = 0 /* 只有一邊有人走到外圈的時候，鏡頭往那邊挪，不必整個退遠 */; for(let i = 0; i < 60; i++){ let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for(const p of pts){ const a = p[1] - d * se, b = p[2] - z - d * ce, w = -(a * se + b * ce), sx = ((p[0] - x) / w / tx * .5 + .5) * W, sy = (.5 - (a * ce - b * se) / w / ty * .5) * H; x0 = Math.min(x0, sx); x1 = Math.max(x1, sx); y0 = Math.min(y0, sy); y1 = Math.max(y1, sy); } d *= 1 + (Math.max((x1 - x0) / (box[2] - box[0]), (y1 - y0) / (box[3] - box[1])) - 1) * .6; z += ((y0 + y1) / 2 - (box[1] + box[3]) / 2) * 2 * d * ty / H / se * .7; x += ((x0 + x1) / 2 - (box[0] + box[2]) / 2) * 2 * d * tx / W * .7; } return {el, d, z, x}; };
  const now = () => { const b = shot ? shot() : home; return from && k < 1 ? {el:mix(from.el, b.el, k), d:mix(from.d, b.d, k), z:mix(from.z, b.z, k), x:mix(from.x || 0, b.x || 0, k)} : b; };
  R.up = () => R.a * Q;      /* 桌子轉了多少，字就轉回來多少 */
  R.look = (f, ms, x) => { from = now(); shot = f; k = 0; if(!ms || reduced){ k = 1; return Promise.resolve(); } return R.run(ms, e => { k = e; }, Object.assign({ease:E.io}, x)); };
  /* 牌桌自己有時候也會動鏡頭（開場從高處落下來、有人到了重新取景）：畫之前再擺一次，這一段一律聽這裡的 */
  let led = null; R.shoot = () => { if(R.over) return; aim(now()); if(led) seam.lead(cam, led.from, led.k); }; C.each.add(R.shoot); K.on(K.draw(R.shoot));
  /* 從上一頁的鏡頭停著的地方滑進來（seam.js）。沒有上一頁可以接就直接到 */
  R.glide = ms => { const f = seam.take(); if(!f) return Promise.resolve(); const me = led = {from:f, k:0}; R.shoot(); return R.run(ms, e => { me.k = e; if(e >= 1 && led === me) led = null; }, {ease:E.io}); }; K.on(() => { led = null; if(cam.fov !== lens()){ cam.fov = lens(); cam.updateProjectionMatrix(); } });

  /* ---- 桌子與房間一起轉：我換到別邊坐，畫面上就是整個世界轉過來 ---- */
  const chairs = [0, 1, 2, 3].map(i => S.scene.children.find(c => c.isGroup && c !== S.deck && c !== S.room.g && Math.abs(c.position.y + X0.TABLE_H) < .01 && Math.hypot(c.position.x - Math.sin(i * Q) * 7.55, c.position.z - Math.cos(i * Q) * 7.55) < .5)).map((g, i) => ({g, a:i, out:0, show:true}));
  S.room.g.rotation.y = 0; K.house(() => { S.room.g.rotation.y = 0; }); K.on(() => { K.TB.reframe(0); S.deck.rotation.y = 0; if(!R.over) S.room.g.rotation.y = 0; /* 演到一半收掉：房間可能轉到一半，直接轉正 */ chairs.forEach((c, i) => { c.g.position.set(Math.sin(i * Q) * 7.55, c.g.position.y, Math.cos(i * Q) * 7.55); c.g.rotation.y = i * Q + Math.PI; c.g.visible = i > 0; }); });
  R.chairs = chairs; R.a = 0;
  /* 走路換位時鏡頭退得比天花板還高，牆頂外面就露出一塊黑，寬螢幕兩邊特別大。把四面牆照原樣再往上接兩段（同一份形狀和材質，不多佔記憶體） */
  { const room = S.room.g, up = new THREE.Group(), b = new THREE.Box3(), d = V(); room.updateMatrixWorld(true); const inv = room.matrixWorld.clone().invert(), walls = [];
    room.traverse(m => { if(!m.isMesh || m.geometry.type !== "PlaneGeometry") return; /* 牆是一片平的；護牆板一面一塊，也是這麼長這麼高、薄薄一層，跟著往上接就多出兩排木線浮在半空 */ if(!m.geometry.boundingBox) m.geometry.computeBoundingBox(); const at = inv.clone().multiply(m.matrixWorld); b.copy(m.geometry.boundingBox).applyMatrix4(at); b.getSize(d); if(d.y > 9 && Math.max(d.x, d.z) > 20 && Math.min(d.x, d.z) < .2) walls.push([m, at, d.y]); });
    for(const [m, at, h] of walls) for(let k = 1; k < 3; k++){ const c = new THREE.Mesh(m.geometry, m.material); at.decompose(c.position, c.quaternion, c.scale); c.position.y += h * k; up.add(c); } room.add(up); K.on(() => up.removeFromParent()); }
  C.each.add(R.turn = () => { S.deck.rotation.y = -R.a * Q; S.room.g.rotation.y = -R.a * Q; for(const c of chairs){ const f = (c.f ? c.f() : c.a) - R.a, r = 7.55 + c.out + OUT * (c.lv || 0) * (1 - (c.ar || 0)), m = ((f % 4) + 4) % 4; c.g.position.x = Math.sin(f * Q) * r; c.g.position.z = Math.cos(f * Q) * r; c.g.rotation.y = f * Q + Math.PI; c.g.visible = c.show && (R.sky || (R.landing ? c !== R.landing || R.M[0].show : Math.min(m, 4 - m) > .42)); /* 正在落座：別人的椅子跟著轉過去，只有我那一張等我淡掉才收。一開始轉就照角度收的話，坐在畫面下方那位會懸空坐著 */ } });

  /* ---- 人 ---- */
  const v = V();
  R.M = [0, 1, 2, 3].map(p => ({p, name:names[p], f:p, at:p, lane:0, hop:0, walk:0, step:0, yaw:0, lean:0, lit:1, show:true, A:null, fade:1}));
  const dimmer = M => { M.dim = {value:1}; M.A.root.traverse(n => { if(!n.isMesh || !n.material.isMeshBasicMaterial || n.material.colorWrite === false) return; const m = n.material; if(m.userData.dim){ m.userData.dim.value = 1; M.dim = m.userData.dim; return; } dimmable(m, M.dim); }); };
  /* 人到了。還在演就等他那個位子沒有在走路的時候才出來，慢慢浮出來，不會憑空多一個人 */
  const enter = M => { const x = M.come; M.come = null; M.g = x.g; M.A = x.a; M.plain = !R.live /* 先照平常的樣子畫過一次，收場還原時才不用再編譯 */; dimmer(M); if(R.live){ M.fade = 0; R.run(320, e => { M.fade = e; }, {ease:E.lin, keep:1}); } R.shape = null; };
  R.join = (p, x) => { const M = R.M[p]; if(M.A || K.dead) return; M.come = x; if(!R.live) enter(M); };
  const sit = K.bag.sit; R.give = () => { if(sit){ sit.sit(R.R.at); sit.back(); } }; if(sit){ K.on(R.give) /* 演到一半收掉也一樣要還，還的是換好之後的座位 */; sit.lend((p, x) => R.join(p, x), ch); }
  /* 要落座了：桌邊那一組先照新的座位量好，鏡頭才知道要落在哪 */
  R.seated = () => { if(sit) sit.sit(R.R.at); read(); };
  /* 我自己也坐在桌邊：從天花板看下去才看得到。這一位是另外載的，落座之後就收掉 */
  if(ch) actor(ch).then(a => { if(!a) return; if(K.dead || R.over) return a.dispose(); const w = new THREE.Group(); w.add(a.root); w.visible = false; S.scene.add(w); K.on(() => { a.dispose(); w.removeFromParent(); }); chair(w, a, 2, K.port); a.rebase({}); R.join(0, {g:w, a}); });
  /* 位子 f（0 我、1 右、2 對面、3 左，可以在中間）換成站在哪裡。wide 繞著方桌走，直拿時三家排在對面，換位＝在那一排裡換 */
  const where = (M, port) => {
    const a = M.f * Q, sn = Math.sin(a), cs = Math.cos(a), s2 = sn * sn; if(port){ const c = CHAIR.port[1]; return {x:c.p[0] * sn, y:c.p[1], z:c.p[2] - M.lane * 1.5, yaw:c.to * sn, k:c.k}; }
    /* 繞著方桌的那條路是照桌子自己的方向算的，再跟著桌子一起轉。直接照畫面的方向算的話，桌子斜著擺的時候人會被推到桌角外面去（直拿俯瞰左右被切就是這樣） */
    const ta = M.at * Q, n = Math.pow(Math.pow(Math.abs(Math.sin(ta)), 8) + Math.pow(Math.abs(Math.cos(ta)), 8), -1 / 8), r = mix(cs > 0 ? 7.05 : 6.75, 6.95, s2) + M.lane;
    return {x:sn * n * r, y:-.88, z:cs * n * r + .1 * s2, yaw:a + Math.PI + .30 * sn, k:mix(.86, 1, s2)};
  };
  /* 立體的人淡掉。直接調透明會看穿頭髮看到後腦的皮膚，用灑點的又一臉雜訊；先只畫一次深度，再畫顏色，就只看得到最外面那一層 */
  const ghost = M => { if(!M.skin){ const l = []; M.A.root.traverse(n => { if(n.isSkinnedMesh) l.push(n); }); M.skin = l; M.veil = []; const dm = veil(); K.on(() => dm.dispose()); for(const n of l){ const d = new THREE.SkinnedMesh(n.geometry, dm); d.bind(n.skeleton, n.bindMatrix); d.bindMode = n.bindMode; d.frustumCulled = false; d.renderOrder = 1; n.add(d); M.veil.push(d); n.renderOrder = 2; n.material.transparent = true; n.material.needsUpdate = true; } } for(const n of M.skin) n.material.opacity = M.fade; };
  /* 淡入淡出用完了，把人還原成平常的樣子（打牌時牆角陰影那一步認得的是原本那種）。會重新編譯材質，挑大家都不動的時候做 */
  R.solid = () => { for(const M of R.M) if(M.skin){ for(const d of M.veil) d.removeFromParent(); for(const n of M.skin){ n.renderOrder = 0; n.material.opacity = 1; n.material.transparent = false; n.material.needsUpdate = true; } M.skin = null; M.fade = 1; M.plain = true; } for(const M of R.M) if(M.dim) M.dim.value = 1; }; K.on(R.solid);
  const near = a => a - Math.round(a / Math.PI / 2) * Math.PI * 2;
  const pose = (M, d) => {
    if(M.come && !M.trip && !M.going) enter(M); M.f = M.at - R.a; if(M.trip){ stroll(M, d); return; }
    if(!M.A) return; const w = R.blend === undefined ? where(M, K.port) : null; let o = w; if(!w){ const a = where(M, false), b = where(M, K.port); o = {}; if(a.yaw !== undefined) a.yaw = b.yaw + near(a.yaw - b.yaw); /* 走近的那一邊轉，不然直拿落座時左右兩位會自轉一圈 */ /* 直拿落座：從圍著桌子坐換成三家排在上面。直線過去會從桌子中間穿過來（坐在下面那位正好壓過銅盤）：還在下面的先跟著桌子轉到旁邊，再繞過桌角上去 */
      const near0 = Math.cos(M.f * Q), sd = Math.sin(M.f * Q), g = clamp(near0 / .4, 0, 1), bl = R.blend * (1 - g * g * (3 - 2 * g)), out = Math.sin(bl * Math.PI) * 1.9; for(const n in a) o[n] = mix(a[n], b[n], bl); o.x += sd * out; o.z -= Math.abs(sd) * out; }
    if(M.from) o = M.from.go(o, M.from.e);
    { const g = M.g; g.visible = M.show && !(M.fade < .02); if(!M.show) return; g.scale.setScalar(o.k * (M.big || 1)); g.position.set(o.x, o.y + M.hop, o.z); g.rotation.y = o.yaw + M.yaw; if(!M.plain) ghost(M); M.A.tick(M.held ? 0 : d) /* held：這一格的姿勢別人已經整個給好了（落座），彈簧不要再拉，不然頭會跟著每一格的快慢抖 */; M.held = false; M.dim.value = M.lit; }
  };
  /* 大家先擺成上一頁最後那一格的樣子（folk.js）。上一頁那張圖整張淡掉才開始換，ms 到的時候剛好換完：鏡頭、桌子也是那時候停。那張椅子現在坐的不是同一位就不接。
     按了跳過會再蓋一次，幕後照樣要走完，不等那張圖 */
  R.greet = ms => { const t0 = C.t, clear = new Promise(ok => { const j = () => { if(seam.up && !R.jump) return; C.jobs.delete(j); ok(); }; C.jobs.add(j); });
    for(const f of seam.meet()){ const M = R.M[f.r], P = (K.bag.people || {})[f.r]; if(!M || !M.A || !P || P.ch !== f.ch) continue; R.met = true; const me = M.from = {go:join(f, M.A, true), e:0}, end = () => { if(M.from !== me) return; me.e = 1; pose(M, 0); M.from = null; };
      /* 換到一半整段收掉：姿勢要還成他自己的，不然他回到桌邊還歪著上一頁的頭 */ K.on(() => { if(M.from === me){ M.from = null; me.go(f, 1); } }); clear.then(() => R.run(Math.max(400, ms - C.t + t0), e => { me.e = e; }, {ease:E.io})).then(end); } };
  /* 走去新的座位（步伐在 grab_walk.js）。M.tile＝他手上拿著的那張牌，一路帶著走 */
  const FLOOR = -X0.TABLE_H + .03, turnY = (x, z, a) => [x * Math.cos(a) + z * Math.sin(a), -x * Math.sin(a) + z * Math.cos(a)], hw = V();
  const carry = (M, t) => { const w = M.trip; return E.io(clamp((t - 30) / (w.UP - 60), 0, 1)) * (1 - E.io(clamp((t - w.end + 170) / 380, 0, 1))); };      /* 牌拿在手上幾成：起身時從桌上拿起來，坐下時放回桌上 */
  const stroll = (M, d) => {
    const w = M.trip, t = C.t - M.t0, o = w.at(clamp(t, 0, w.all)), va = -R.a * Q, [px, pz] = turnY(o.x, o.z, va), s2 = px * px / (px * px + pz * pz), k = mix(.86, 1, s2), f = M.f; M.f = o.sit - R.a; const z = where(M, false); M.f = f;
    const e = o.stand, lx = Math.cos(o.h + va), lz = -Math.sin(o.h + va), ck = mix(z.k, k, e), g = M.g; g.visible = M.show; if(!M.plain) ghost(M); g.scale.setScalar(ck); g.position.set(mix(z.x, px, e) + lx * o.sway * e, mix(z.y, FLOOR + ck * tall(M), e) + o.lift * ck, mix(z.z, pz, e) + lz * o.sway * e); const yw = o.yaw + va; g.rotation.y = yw + near(z.yaw - yw) * (1 - e);
    /* 剛起身那一下從他原本的姿勢接過來，不跳 */
    const b = 1 - clamp(t / 150, 0, 1), P = {}; for(const n in o.pose) P[n] = mix(o.pose[n], M.was[n] === undefined ? o.pose[n] : M.was[n], b * b); if(M.tile && M.was.rr !== undefined){ const h = carry(M, t); P.rr = mix(M.was.rr, 168, h); P.rw = mix(M.was.rw, 6, h); P.rp = mix(M.was.rp, 2, h); P.rc = mix(M.was.rc, .12, h); } /* 手心朝上托著牌走 */ M.A.set(P); M.A.tick(0) /* 不給時間：給了彈簧會往坐姿拉，那一格越慢拉越多，卡一下頭就彈一下（room_folk.js 同一條） */; M.dim.value = M.lit;
    if(o.feet){ const F = o.feet.map(n => { const [x, y] = turnY(n.x, n.z, va); return {x, z:y, yaw:n.yaw + va, up:n.up * k, pitch:n.pitch, on:n.on, w:n.w}; }), low = sink(M, g.position.x, g.position.y, g.position.z, yw, ck, F, FLOOR) * e; g.position.y -= low; g.updateMatrixWorld(true); F.forEach((n, i) => { const x = n.x, y = n.z; plant(M, i ? "Right" : "Left", n, FLOOR, e); const m = M.dark.foot[i]; m.position.set(x + Math.sin(n.yaw) * .1, FLOOR + .012, y + Math.cos(n.yaw) * .1); m.rotation.y = n.yaw; m.material.opacity = e * .55 * (1 - clamp(n.up * 2.4, 0, .8)); }); }
    M.dark.g.visible = e > .02 && M.show; M.dark.body.position.set(g.position.x, FLOOR + .006, g.position.z); M.dark.body.rotation.y = yw; M.dark.body.material.opacity = e * .5;
    R.chairs[w.p].lv = o.chair[0]; R.chairs[w.to].ar = o.chair[1]; if(o.step && !R.jump){ const p = M.g.position; R.sfx.puck({gain:.085 + (o.step & 1) * .025, pan:clamp(p.x / 12, -.6, .6), far:clamp(.3 - p.z / 24, 0, .6)}); }
    if(M.tile){ const n = M.tile, up = clamp((t - 30) / (w.UP - 60), 0, 1), dn = clamp((t - w.end + 170) / 380, 0, 1), h = carry(M, t), a = R.lay(up < 1 ? w.p : w.to); g.updateMatrixWorld(true); g.localToWorld(M.A.hand("Right", hw)); const [x, y] = turnY(hw.x, hw.z, -va); n.x = mix(a.x, (x + Math.sin(o.yaw) * .28) / U, h); n.z = mix(a.z, (y + Math.cos(o.yaw) * .28) / U, h); n.h = mix(0, hw.y / U + .1, h) + (dn > 0 ? Math.sin(dn * Math.PI) * .5 : 0); n.s = mix(a.s, a.s * .56, h); n.ry = R.up(); put(n); if(dn >= 1 && !M.down){ M.down = true; if(!R.jump) R.snd("place", 0, .9); } }
    if(t > w.hit && !M.sat){ M.sat = true; if(!R.jump) R.snd("seat", 0, .32); } if(t >= w.all) M.trip.done();
  };
  /* 這一次大家會走到哪些地方（取景用） */
  R.paths = seat => routes(seat).flatMap((r, p) => { if(!r.d) return []; const t = track(p, r), l = []; for(let i = 0; i <= 12; i++) l.push(t.at(t.len * i / 12)); return l; });
  /* 四個人一起換。回傳一個人一個 promise：他坐好了 */
  R.stroll = (seat, late) => { const L = routes(seat); R.last = 0; return R.M.map((M, p) => { const r = L[p]; if(!r.d) return null; if(!M.A || reduced){ const a = M.at; M.going = true; return R.run(reduced ? 1 : 1900, (e, k) => { M.at = a + r.d * e; M.walk = M.A ? 0 : Math.sin(Math.PI * k); M.step = e * Math.abs(r.d) * 9; if(M.tile) Object.assign(M.tile, R.lay(M.at), {h:0}); }, {ease:E.io}).then(() => { M.at = seat[p]; M.walk = 0; M.going = false; reseat(M); }); }
    legs(M); M.dark = M.dark || shade(K); return R.wait(late[p]).then(() => new Promise(ok => { const t = trip(M, p, seat[p], r, {leg:(legs(M).a + legs(M).b) * .93, k:.93, pace:[1, .96, 1.03, 1.01][p]}); t.p = p; R.last = Math.max(R.last, C.t + t.end); t.to = seat[p]; M.was = {...M.A.cur}; M.t0 = C.t; M.sat = M.down = false; M.low = 0; M.trip = t; t.done = () => { M.trip = null; M.dark.g.visible = false; M.at = seat[p]; reseat(M); M.A.go("grab_sit"); if(M.tile) Object.assign(M.tile, R.lay(seat[p]), {h:0}); ok(); };
      /* 幕後跑的時候不畫人，坐好這件事要自己到點 */ R.wait(t.all + 1).then(() => { if(M.trip === t) t.done(); }); })); }); };
  R.pose = pose; C.each.add(d => { for(const M of R.M) if(M) pose(M, d); });
  R.act = (M, name, x) => { if(M && M.A) M.A.go(name, x); };
  /* 手（立體的人）跟著牌走。root 座標 */
  R.follow = (M, t, ms) => { if(M && M.A) M.A.chase("Right", () => { const p = K.tile(t.id).p; return M.g.worldToLocal(v.copy(p).applyAxisAngle(Y, S.deck.rotation.y).multiplyScalar(U).clone()); }, ms); };
  /* 手照著桌面上的點走（牌的單位）。f(過了幾毫秒) 回 {x, y, z}；開頭從手現在的位置漸漸過去，最後漸漸還給姿勢，不會一格就跳到牌上 */
  R.hand = (M, f, ms) => { if(!M || !M.A) return; const t0 = C.t, a = M.A.hand("Right", V()); M.A.chase("Right", () => { const t = C.t - t0, p = f(t), [x, z] = turnY(p.x * U, p.z * U, -R.a * Q), q = M.g.worldToLocal(v.set(x, p.y * U, z).clone()), c = M.A.cur, i = E.io(clamp(t / 170, 0, 1)), o = E.io(clamp((ms - t) / 170, 0, 1)); q.lerpVectors(a, q, i); return q.lerp(hw.set(c.rx, c.ry - .12, c.rz), 1 - o); }, ms); };
  /* 暫時把人放到某個位子上量一下，量完放回去 */
  const sitAt = (M, z, f) => { const g = M.g, A = M.A, p = g.position.clone(), y = g.rotation.y, k = g.scale.x, cur = {...A.cur}; g.position.set(z.x, z.y, z.z); g.rotation.y = z.yaw; g.scale.setScalar(z.k); g.updateMatrixWorld(true); const b = f(A, g); g.position.copy(p); g.rotation.y = y; g.scale.setScalar(k); g.updateMatrixWorld(true); A.set(cur); /* 骨頭也要當場擺回來：set 只改數字，等下一格的話，量的那個姿勢會被畫出來一格，坐定那一刻像閃了一下。手是從 base 拿的，借一下再還 */ const was = {...A.base}; Object.assign(A.base, cur); A.tick(0); Object.assign(A.base, was); return b; };
  /* 換了椅子，桌面的高度和桌沿離他多遠都不一樣（對面的人小一號），手要重新量過才會剛好擱在桌上。桌子斜著擺也照正的量 */
  const reseat = M => { if(!M || !M.A || !M.A.place) return; const a = R.a, f = M.f, {look, nod, tilt, lean} = M.A.base; R.a = 0; M.f = M.at; const z = where(M, false); R.a = a; M.f = f; sitAt(M, z, A => A.rebase({look, nod, tilt, lean})); }; R.reseat = () => R.M.forEach(reseat);
  /* 面對平常那個鏡頭（跟 people.js 的 seat 同一個算法），直接照他坐定的地方算 */
  R.face = M => { if(!M.A) return null; const ce = Math.cos(S.el), se = Math.sin(S.el), h = S.home, cm = {position:V(0, h.cv * ce + h.d * se, -h.cv * se + h.d * ce)}; return sitAt(M, where(M, K.port), (A, g) => { const was = {...A.base}; A.rebase({}); A.rebase(Object.assign(K.port ? {lean:2} : {}, facing(g, A, cm))); const to = {...A.base}; Object.assign(A.base, was); return to; }); };
  R.lit = (p, ms) => { for(const M of R.M) if(M && M.show){ const a = M.lit, b = p === null || M.p === p ? 1 : .42; R.run(ms || 140, e => { M.lit = mix(a, b, e); }, {keep:1}); } };

  /* ---- 名牌：跟著人走 ---- */
  const bar = document.querySelector("#bar .now"); R.title = K.add(`<b class="gr-t">抓位</b>`, bar);
  const box = K.add(`<div class="gr-ns" aria-hidden="true"></div>`), N = names.map((name, p) => { const n = document.createElement("div"); n.className = "gr-n" + (p ? "" : " me"); n.innerHTML = `<s></s><b></b>`; n.lastChild.textContent = p ? name : "你"; box.append(n); return n; }); R.N = N;
  R.tag = (p, w, boss) => { N[p].firstChild.innerHTML = w === undefined ? "" : glyph(WIND[w], 40); N[p].classList.toggle("w", w !== undefined); N[p].classList.toggle("boss", !!boss); };
  R.on = p => N.forEach((n, i) => n.classList.toggle("on", i === p)); R.names = on => box.classList.toggle("no", !on);
  /* 坐著的人真的佔多大（往座位正前方看的座標，取十四個方向最外面的點）。取景照這個算，換了別的人物檔也不會被切 */
  R.hull = () => { if(R.shape) return R.shape; const l = [], D = [[1, 0, 0], [0, 1, 0], [0, 0, 1], [1, 1, 0], [1, -1, 0], [1, 0, 1], [1, 0, -1], [0, 1, 1], [0, 1, -1]].flatMap(d => [d, d.map(x => -x)]), q = V(); for(const M of R.M) if(M && M.A){ const a = (M.at - R.a) * Q, c = Math.cos(-a), n = Math.sin(-a), top = D.map(() => [-1e9, null]), f = M.from; M.from = null; pose(M, 0); /* 桌子剛轉過、人還沒跟上，先擺好再量 */ M.from = f; M.g.updateMatrixWorld(true); M.A.root.traverse(o => { if(o.isSkinnedMesh) for(let i = 0; i < o.geometry.attributes.position.count; i += 43){ o.getVertexPosition(i, q); o.localToWorld(q); const p = [q.x * c + q.z * n, q.y, -q.x * n + q.z * c]; D.forEach((d, j) => { const k = p[0] * d[0] + p[1] * d[1] + p[2] * d[2]; if(k > top[j][0]) top[j] = [k, p]; }); } }); l.push(...top.map(t => t[1])); } return R.shape = l.length ? l : [[-1, 2.9, 6.7], [1, 2.9, 6.7], [-1.6, 2, 7.2], [1.6, 2, 7.2], [0, .5, 8.4]]; };
  const spot = M => { if(M.A){ M.g.updateMatrixWorld(true); return M.g.localToWorld(v.set(0, K.port ? 1.45 : .1, K.port ? 1.6 : 1.25)); } /* 人還沒到：放在他那張椅子前面 */ const w = where(M, K.port && !R.sky); ghostAt.position.set(w.x, w.y, w.z); ghostAt.rotation.y = w.yaw; ghostAt.scale.setScalar(w.k); ghostAt.updateMatrixWorld(true); return ghostAt.localToWorld(v.set(0, .1, 1.25)); }, ghostAt = new THREE.Object3D();
  C.each.add(() => { const W = innerWidth, H = innerHeight, at = N.map((n, p) => {
    const M = R.M[p], w = n.offsetWidth, h = n.offsetHeight; let x, y;
    if(!p && !R.sky){ x = (W - w) / 2; y = Math.min(H - h - (K.port ? 14 : 6), R.px(0, 0, 6.05)[1] - (K.port ? -12 : h / 2)); }
    else { const q = spot(M).project(cam); x = (q.x * .5 + .5) * W - w / 2; y = (.5 - q.y * .5) * H - h / 2; if(K.port && !R.sky) y = Math.max(58, y - 8); else { const c = Math.max(0, -Math.cos(M.f * Q)), e = K.port ? 0 : Math.max(0, Math.cos(M.f * Q)); x += c * c * (w / 2 + H * (K.port ? .045 : .072)) + e * e * (w / 2 + H * .075) /* 背對鏡頭的那位也放旁邊，不然牌子貼在後腦勺上 */; y -= c * c * H * (K.port ? .012 : .03); if(K.port){ /* 直拿從上面看，面前就是牌：後面兩位放在頭頂上，前面兩位放在背後 */ const far = Math.cos(M.f * Q) < 0, a = M.f * Q, e = far ? R.px(Math.sin(a) * 7.0, 3.5, Math.cos(a) * 7.0) : R.px(Math.sin(a) * 8.2, .3, Math.cos(a) * 8.2); x = e[0] - w / 2; y = far ? e[1] - h - 2 : e[1] + 8; } } }
    return {n, x, y, w, h}; });
    /* 矮的手機三家靠得近，名牌會疊在一起：中間的不動，兩邊往外讓 */
    if(K.port && !R.sky){ const l = at.slice(1).sort((a, b) => a.x + a.w / 2 - b.x - b.w / 2); l[0].x = Math.min(l[0].x, l[1].x - l[0].w - 4); l[2].x = Math.max(l[2].x, l[1].x + l[1].w + 4); }
    for(const {n, x, y, w, h} of at){ n.style.transform = `translate(${clamp(x, 8, W - w - 8).toFixed(1)}px,${clamp(y, 8, H - h - 4).toFixed(1)}px)`; n.style.visibility = w ? "" : "hidden"; } });
  R.px = (x, y, z) => { v.set(x, y, z).project(cam); return [(v.x * .5 + .5) * innerWidth, (.5 - v.y * .5) * innerHeight]; };
  /* 桌面上的點（牌的單位、桌子自己的座標）→ 畫面 */
  R.dpx = (x, y, z) => { const p = v.set(x, y, z).applyAxisAngle(Y, S.deck.rotation.y).multiplyScalar(U); return R.px(p.x, p.y, p.z); };

  const cn = V(); R.box = t => { const o = K.tile(t.id), l = []; for(const x of [-.5, .5]) for(const y of [-.67, .67]) for(const z of [-.42, .42]){ cn.set(x, y, z).multiplyScalar(o.s).applyQuaternion(o.q).add(o.p); l.push(R.dpx(cn.x, cn.y, cn.z)); } return l; };

  /* ---- 點數：一格一格數到誰，數字走到那裡 ---- */
  const num = K.add(`<div class="gr-c" aria-hidden="true"></div>`);
  R.count = async (start, n, f, at, o) => { const ms = o.ms, x = []; for(let i = 0; i < n; i++){ const p = (i + 1) / n; x.push(ms * (.35 * p + .65 * Math.pow(p, 2.2))); }      /* 越數越慢。原本那條曲線是反的：越到後面越快，最後停在誰反而最看不清楚 */ let i = -1; num.classList.add("on"); num.classList.toggle("sky", !!R.sky && K.port); const step = i => { const r = (start + i) % 4; num.textContent = i + 1; num.classList.toggle("two", i > 8); num.dataset.r = r; f(r, i); sfx.tick({i:Math.min(7, Math.floor(i * 8 / n)), gain:.55, pan:pan(((r - R.a) % 4 + 4) % 4 | 0).pan}); };
    const where = () => { const [a, b] = at(num.dataset.r | 0), w = num.offsetWidth / 2 + 8; num.style.transform = `translate(${clamp(a, w, innerWidth - w).toFixed(1)}px,${b.toFixed(1)}px) translate(-50%,-50%)`; }; C.each.add(where); await R.run(ms, (_, k) => { while(i < n - 1 && k * ms >= (i < 0 ? 0 : x[i])) step(++i); }, {keep:1, ease:E.lin}); num.classList.add("hit"); sfx.sum({gain:.7}); await R.wait(o.hold); num.classList.remove("on", "hit"); R.at(160, () => C.each.delete(where)); return (start + n - 1) % 4; };

  /* ---- 輪到我：桌上那幾張真的可以按。按鈕透明，跟著牌的位置走，鍵盤也按得到 ----
     不趕他：那條線燒二十秒。原本六秒，還在看是哪幾張就被替他抓走了；完全不設限的話，離開手機的人會讓一桌人卡在這裡 */
  /* 整段最多演 LIMIT（真的時間）：機器慢、前面拖太久的話，等他的時間跟著縮，後面那段（大約十五秒）一定留得下來 */
  const LIMIT = 43000, REST = 15500; let FUSE = 20000;
  R.pick = async (slots, at) => {
    if(R.skip){ const k = R.auto(0); R.deal(k); return k; } FUSE = clamp(LIMIT - REST - (performance.now() - t0), 5000, 20000); R.mine = true; R.on(0); C.k = 1; sfx.tick({i:5}); const wrap = K.add(`<div class="gr-p" role="group" aria-label="抓一張">${slots.map(([k], i) => `<button data-k="${k}" aria-label="第${"一二三四"[i]}張"></button>`).join("")}<i></i></div>`), bs = [...wrap.querySelectorAll("button")], fuse = wrap.lastChild; let hot = null, got = null; const c0 = C.t;
    const live = d => { let x0 = 1e9, x1 = -1e9, y1 = -1e9; slots.forEach(([k, t], i) => { const b = R.box(t), xs = b.map(p => p[0]), ys = b.map(p => p[1]), pad = 9, l = Math.min(...xs) - pad, tp = Math.min(...ys) - pad, w = Math.max(44, Math.max(...xs) - l + pad), h = Math.max(44, Math.max(...ys) - tp + pad); bs[i].style.cssText = `left:${l.toFixed(1)}px;top:${tp.toFixed(1)}px;width:${w.toFixed(1)}px;height:${h.toFixed(1)}px`; x0 = Math.min(x0, l); x1 = Math.max(x1, l + w); y1 = Math.max(y1, tp + h); const up = hot === k ? .80 : .34 + .20 * Math.sin(C.t / 330 + i * 1.4) * (reduced ? 0 : 1); t.lift = (t.lift || 0) + (up - (t.lift || 0)) * Math.min(1, d / 70); t.h = (t.h0 || 0) + t.lift; const o = K.tile(t.id); o.wglow = hot === k ? .8 : .45; o.wdim = hot === k ? -.75 : reduced ? -.4 : -.38 - .14 * Math.sin(C.t / 330 + i * 1.4); });
      const [m, y, w] = at ? at() : [(x0 + x1) / 2, y1 + 12, Math.min(220, x1 - x0)]; fuse.style.cssText = `left:${(m - w / 2).toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;transform:scaleX(${clamp(1 - (C.t - c0) / FUSE, 0, 1).toFixed(4)})`; };
    C.each.add(live); bs.forEach((b, i) => { const k = slots[i][0], on = () => { if(hot !== k){ hot = k; sfx.hover({}); } }, no = () => { if(hot === k) hot = null; }; b.onpointerenter = on; b.onfocus = () => { if(b.matches(":focus-visible")) on(); }; b.onpointerleave = b.onblur = no; });
    R.say("輪到你，抓一張"); got = await new Promise(ok => { bs.forEach((b, i) => { b.onclick = e => { e.stopPropagation(); ok(slots[i][0]); }; }); R.giveup = () => ok(R.auto(0)); const j = () => { if(C.t - c0 > FUSE){ C.each.delete(j); ok(R.auto(0)); } }; C.each.add(j); });
    C.each.delete(live); wrap.remove(); R.giveup = null; R.deal(got); for(const [, t] of slots){ K.tile(t.id).wglow = K.tile(t.id).wdim = 0; const a = t.lift || 0; if(t.w !== R.P.tiles[got]) R.run(120, e => { t.h = (t.h0 || 0) + a * (1 - e); t.lift = 0; }); else t.lift = 0; } R.mine = false; R.gotAt = performance.now(); R.on(null); sfx.tap({}); return got;
  };
  /* 按一下加快：輪到我的時候不算 */
  const OWN = "#bar,dialog,.gr-p,.gr-skip,.talk,.ch,.ch-box,.pad,input,textarea,a,button"; const fast = e => { if(R.mine || R.over || performance.now() - R.gotAt < 600 /* 抓牌時手快點了兩下：第二下不算加快，不然後面整段飛過去，自己抓到什麼都沒看到 */ || e.target.closest && e.target.closest(OWN) || e.type === "keydown" && !/^( |Enter)$/.test(e.key)) return; C.k = 3; K.SND.unlock(); };
  const eat = e => { const own = e.target.closest && e.target.closest(OWN); if(document.querySelector("dialog[open]") || own && !own.closest(".gr-p") /* 焦點在牌上的時候，最近的是那顆按鈕，不是外面那一層 */) return; if(/^(Arrow|Enter| )/.test(e.key) && !R.over){ fast(e); const b = [...document.querySelectorAll(".gr-p button")], i = b.indexOf(document.activeElement); if(b.length && /^Arrow(Left|Right)$/.test(e.key)){ e.preventDefault(); b[i < 0 ? 0 : (i + (e.key === "ArrowLeft" ? -1 : 1) + b.length) % b.length].focus(); } if(!(e.target.closest && e.target.closest("button,a,input"))) e.preventDefault(); e.stopPropagation(); } };
  K.listen(window, "pointerdown", fast, true); K.listen(window, "keydown", eat, true);

  /* 新的道具第一次畫要編譯材質，會卡住幾百毫秒。先在幕後畫過兩格，亮起來才開始算時間。quick＝等待的畫面已經先備好了（grab_ready.js），人平常的樣子、淡掉的樣子各畫一格就夠 */
  R.ready = async quick => { const [a, b] = quick ? [2, 3] : [3, 5]; let n = 0; for(const g of R.warm) g.visible = true; S.deck.add(S.marker); S.marker.visible = true; /* 骰子和莊家牌要到一半才出場，也先畫過，不然擲出去那一下會頓 */ await new Promise(ok => { const t = K.tick(() => { if(++n === a) for(const M of R.M) M.plain = false; if(n > b){ t(); ok(); } }); }); K.live(); for(const g of R.warm) g.visible = false; S.marker.removeFromParent(); C.jobs.clear(); from = null; };
  const begun = new Promise(ok => { R.reveal = () => { R.live = true; if(!R.skip) seam.lift(R.met ? 160 : 280 /* 人和桌子都對得上，兩張幾乎是同一張畫：淡得快，底下已經在動了 */); /* 還沒開演就按了跳過：一路蓋到結果出來 */ ok(); }; });

  /* ---- 念給螢幕閱讀器 ---- 一次一句，前一句留夠久才換下一句：四張牌一張接一張翻，直接換字的話只念得到最後一張 */
  const voice = K.add(`<div class="gr-live" role="status" aria-live="polite"></div>`), lines = []; let talking = false;
  const next = () => { const t = lines.shift(); talking = !!t; if(t){ voice.textContent = t; K.later(700 + t.length * 170, next); } };
  R.say = (t, only) => { if(R.jump) return; if(only) lines.length = 0; lines.push(t); if(!talking) next(); }; R.late = () => lines.length > 0;      /* 按著加快的時候，念的會落在演的後面 */

  /* ---- 跳過 ---- 按下去直接到「大家坐好、莊家定了」，還沒抓的就替他抓。離開分頁一陣子才回來也走這裡 */
  R.sum = () => "" /* 結果念成一句，由演的人填 */; const skip = K.add(`<button type="button" class="gr-skip">跳過</button>`);
  R.leap = async () => { if(R.skip || R.over || R.fin) return; R.skip = true; skip.remove(); K.SND.unlock(); await begun; K.live(); /* 手快、機器慢：還沒準備好就按了。等它開演才跳得過去，不然鈕沒了、整段還是要看完 */ seam.hold(K.TB); R.names(false); if(R.giveup) R.giveup(); for(let i = 0; i < 12; i++) await null; await R.ff(() => R.fin); R.say(R.sum(), true); /* 中間那幾句不必補念，直接念結果 */ /* 按下去那一刻的畫面蓋著，淡成結果，鏡頭順著滑到座位上：不黑，也看得出來是同一張桌子 */ led = null; R.glide(640); await K.wait(40); seam.lift(320); if(!R.over){ R.names(true); sfx.puck({}); } };
  R.done = () => skip.remove(); skip.onclick = e => { e.stopPropagation(); R.leap().catch(quit); };
  /* 搬進來的時候人就已經切出去了（等人等到一半去看別的 App，朋友按了開始）：從這一刻算起。只聽「切走」的話聽不到，回來會從頭演一遍，別人早就在打了 */
  let left = document.hidden ? performance.now() : 0; K.listen(document, "visibilitychange", () => { if(document.hidden) left = performance.now(); else if(left && performance.now() - left > 3000) R.leap().catch(quit); });
  /* 莊家牌：跟牌局裡同一塊。先放大落在莊家面前（他的左手邊），一眼看得出是誰的；字朝著我。開局時才滑到牌局裡它平常待的桌角、轉向莊家，
     直接落在桌角的話離我比離莊家還近，手機上還會貼到畫面邊。r 是從我看的位子 */
  R.puck = async (r, x) => { x = x || {}; const m = S.marker, sm = S.rv > 1, p = V(-5.5, 0, 9.4).applyQuaternion(SEATQ[r]).applyAxisAngle(Y, R.a * Q); S.deck.add(m); m.visible = true; m.rotation.y = R.a * Q; const z = sm ? 1.7 : 2, a = x.from || V(0, 6, 0); await R.run(x.ms || 420, (e, k) => { m.position.lerpVectors(a, p, e); m.position.y = mix(a.y, 0, k * k) + Math.sin(k * Math.PI) * (x.arc === undefined ? 2.5 : x.arc); m.scale.setScalar(mix(x.s0 || z * 1.5, z, k)); }, {ease:E.io}); R.snd("puck", r); R.snd("slam", r, .8); };

  /* ---- 接到開局 ---- 人還給桌邊那一組（位置、姿勢、鏡頭都跟現在畫面上的一樣，看不出交接），中間的盤子升上來。
     莊家牌現在放大落在莊家面前，開局時才滑到它平常待的桌角。洗牌、發牌是牌桌自己的事 */
  R.close = () => {
    R.over = true; C.jobs.clear(); C.each.clear(); R.solid(); S.deck.rotation.y = 0; R.give(); im.specularIntensity = gloss;
    if(!reduced){ const con = S.con, rack = S.rack, well = S.well, low = S.rows === 2 ? 2.6 : 1.4; con.position.y = -3.3; rack.position.y = -low; K.TB.anim(620, k => { con.position.y = -3.3 * (1 - k); well.visible = k < 1; }, {keep:true});
      /* 桌子中間那個方的口先開，盤子再從裡面上來。盤子剛好把口塞滿。口要在上面那一句每一格重開：馬上就開局了，開局那一步（table.js 的 cut）會把桌上的口全部收掉，只開一次的話骰子是從布裡冒出來的 */ well.gap = 0; K.TB.anim(210, k => { well.gap = k; }, {ease:E.io, keep:true}); K.TB.anim(420, k => { rack.position.y = -low * (1 - k); }, {keep:true}); }
    const m = S.marker, p0 = m.position.clone().applyAxisAngle(Y, -R.a * Q), z0 = m.scale.x, b0 = m.rotation.y - R.a * Q; m.position.copy(p0); m.rotation.y = b0;
    if(reduced) return; const off = K.root.hear("deal restore", (_, type) => { off(); if(type === "deal") queueMicrotask(() => { const p1 = m.position.clone(), z1 = m.scale.x, b1 = m.rotation.y, d = b1 - b0 - Math.round((b1 - b0) / Math.PI / 2) * Math.PI * 2, go = t => { const k = E.io(t); m.position.lerpVectors(p0, p1, k); m.position.y += Math.sin(t * Math.PI) * 2.2 /* 牌牆正從它底下升上來：拿起來越過去，不要從牌裡穿過 */; m.scale.setScalar(mix(z0, z1, k)); m.rotation.y = b0 + d * k; }; go(0); K.TB.anim(520, go, {ease:E.lin, keep:true}); }); });
  };
  return R;
}
/* ---- 骰子：先把整段滾動算完，看最後哪一面朝上，再把點數轉到那一面。滾的過程是真的在撞，停下來一定是事先定好的點數 ----
   o：a 邊長、from／to 桌面上的點（牌的單位）、ring 圍欄 {x, z, r}（骰盅）、ms、parent */
export function dice(R, o){
  const X = R.K.TB.debug().X, a = o.a, H = a / 2, g = new THREE.Group(); (o.parent || R.S.deck).add(g); R.K.on(() => g.removeFromParent()); g.position.y = o.y || 0; g.visible = false; R.warm.push(g);
  const D = [0, 1, 2].map(() => { const d = X.dieMesh(1); d.scale.setScalar(a / X.DIE_A); g.add(d); return d; }), api = {g, D};
  api.roll = (vals, p) => {
    p = Object.assign({}, o, p); const r = mulberry32(p.seed || 7), dt = 1 / 120, N = p.n || 108, G = 60 * a, B = D.map((d, i) => { const t = i * 2.1 + r() * .6; return p.ring ? p.toss ? {p:V(p.ring.x - p.toss[0] * p.ring.r * .45 + Math.sin(t) * a * .7, 3.2 * a + r() * a, p.ring.z - p.toss[1] * p.ring.r * .45 + Math.cos(t) * a * .7), v:V(p.toss[0] * 9 * a, 1.2 * a, p.toss[1] * 9 * a), q:new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), w:V((r() - .5) * 40, (r() - .5) * 30, (r() - .5) * 40), f:[]} : {p:p.keep ? d.position.clone() : V(p.ring.x + Math.sin(t) * a * .9, H, p.ring.z + Math.cos(t) * a * .9), v:V(), q:d.quaternion.clone(), w:V(), f:[]} : {p:V(p.from[0] + Math.sin(t) * a * .7, 2.6 * a + r() * a, p.from[1] + Math.cos(t) * a * .7), v:V((p.to[0] - p.from[0]) * (1.5 + r() * .5), 2.5 * a, (p.to[1] - p.from[1]) * (1.5 + r() * .5)), q:new THREE.Quaternion().setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)), w:V((r() - .5) * 40, (r() - .5) * 30, (r() - .5) * 40), f:[]}; });
    const hits = [], ax = V(), q = new THREE.Quaternion(); for(let n = 0; n < N; n++){
      for(const b of B){ if(p.ring && !p.toss && n < N * .5 && b.p.y <= H + .02 && r() < .2){ b.v.set((r() - .5) * 9 * a, (7 + r() * 5) * a, (r() - .5) * 9 * a); b.w.set((r() - .5) * 50, (r() - .5) * 30, (r() - .5) * 50); }
        b.v.y -= G * dt; b.p.addScaledVector(b.v, dt); if(b.p.y < H){ if(b.v.y < -2 * a) hits.push([n * dt * 1000, Math.min(1, -b.v.y / 12 / a)]); b.p.y = H; b.v.y *= -.36; b.v.x *= .8; b.v.z *= .8; b.w.multiplyScalar(.72); }
        if(p.ring){ const dx = b.p.x - p.ring.x, dz = b.p.z - p.ring.z, d = Math.hypot(dx, dz) || .001, m = p.ring.r - H * 1.2; if(d > m){ const nx = dx / d, nz = dz / d, k = b.v.x * nx + b.v.z * nz; b.p.x = p.ring.x + nx * m; b.p.z = p.ring.z + nz * m; if(k > 0){ b.v.x -= 1.6 * k * nx; b.v.z -= 1.6 * k * nz; hits.push([n * dt * 1000, .4]); } } }
        const L = b.w.length(); if(L > .01) b.q.premultiply(q.setFromAxisAngle(ax.copy(b.w).multiplyScalar(1 / L), L * dt)); }
      for(let i = 0; i < 3; i++) for(let j = i + 1; j < 3; j++){ const A = B[i], C = B[j], d = A.p.clone().sub(C.p), L = d.length() || .01, m = a * 1.32; if(L < m){ d.multiplyScalar((m - L) / L / 2); A.p.add(d); C.p.sub(d); A.p.y = Math.max(H, A.p.y); C.p.y = Math.max(H, C.p.y); } } for(const b of B) b.f.push([b.p.clone(), b.q.clone()]); }
    /* 停在要的那一塊：把整段平移過去 */
    const c = V(); B.forEach(b => c.add(b.p)); c.multiplyScalar(1 / 3); const go = p.ring ? [p.ring.x, p.ring.z] : p.to, ox = go[0] - c.x, oz = go[1] - c.z, up0 = V(0, 1, 0);
    B.forEach((b, i) => { const e = b.f[N - 1][1], up = V(0, 1, 0).applyQuaternion(e.clone().invert()), m = [Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)], k = m.indexOf(Math.max(...m)), x = V(); x.setComponent(k, Math.sign(up.getComponent(k))); const end = new THREE.Quaternion().setFromUnitVectors(x.clone().applyQuaternion(e), up0).multiply(e), s = Math.floor(N * .62);
      for(let n = 0; n < N; n++){ const u = n / (N - 1); b.f[n][0].x += ox * u; b.f[n][0].z += oz * u; if(n >= s){ const w = E.io((n - s) / (N - 1 - s)); b.f[n][1].slerp(end, w); b.f[n][0].y = mix(b.f[n][0].y, H, w); } }
      const uq = X.DIE_UP[vals[i]], inner = D[i].children[0]; inner.quaternion.setFromEuler(new THREE.Euler(uq[0], uq[1], uq[2] || 0)).premultiply(new THREE.Quaternion().setFromUnitVectors(up0, x)); });
    g.visible = true; for(const d of D) d.visible = true; const ms = p.ms || 860; /* 三顆幾乎同時落地的那一下只響一聲，疊在一起會爆音 */
    let heard = -99; hits.map(h => [h[0] / (N * dt * 1000) * ms, h[1]]).filter(h => h[0] - heard > 34 && (heard = h[0], true)).slice(0, 18).forEach(h => R.at(h[0], () => R.snd("die", 0, h[1] * 1.15)));
    return R.run(ms, (_, u) => { const n = Math.min(N - 1, u * (N - 1)), i = n | 0, f = n - i; B.forEach((b, j) => { const x = b.f[i], y = b.f[Math.min(N - 1, i + 1)]; D[j].position.lerpVectors(x[0], y[0], f); D[j].quaternion.slerpQuaternions(x[1], y[1], f); }); }, {ease:E.lin});
  };
  return api;
}
/* 牌在桌上搓：一把一把的碰撞，搓多久響多久 */
export const wash = (R, ms, g) => { const r = mulberry32(5); for(let t = 0; t < ms; t += 38 + r() * 34) R.at(t, () => R.sfx.tumble({pan:(r() - .5) * .8, gain:(g || 1) * (.7 + r() * .9)})); };
const CSS = `
.gr-live{position:fixed;left:0;top:0;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.gr-skip{position:fixed;left:calc(24px + var(--sal));bottom:calc(24px + var(--sab));z-index:22;height:44px;padding:0 20px;border-radius:99px;background:var(--smoke);color:var(--ink);font-size:15px;font-weight:600;touch-action:manipulation;transition:background-color .15s,scale .18s var(--e-out)}.gr-skip:active{scale:.96}@media (hover:hover){.gr-skip:hover{background:oklch(.27 .012 90/.86)}}
body.grab :is(.seats,.wait,.act,.calls){visibility:hidden!important}
body.grab .now>:not(.gr-t){display:none}
.gr-ns{position:fixed;inset:0;z-index:10;pointer-events:none;transition:opacity .16s var(--e-std)}.gr-ns.no{opacity:0}body.seamed .gr-ns{opacity:0;transition:none}
.gr-n{position:absolute;left:0;top:0;display:flex;align-items:center;gap:8px;height:34px;padding:0 14px;border-radius:99px;background:var(--smoke);white-space:nowrap;transition:box-shadow .2s,opacity .2s}
.gr-n b{font-weight:600;font-size:14px;line-height:1}.gr-n b:empty{display:none}
.gr-n s{display:none;text-decoration:none;width:24px;height:24px;margin-left:-3px}.gr-n s svg{display:block;width:100%;height:100%;overflow:visible;fill:currentColor;stroke:currentColor}
.gr-n.w{height:40px}.gr-n.w s{display:block;animation:grw .34s var(--e-out) both}@keyframes grw{from{opacity:0;transform:scale(.7)}}
.gr-n:not(.w):has(b:empty){opacity:0}
.gr-n.on b{color:var(--brass)}.gr-n.on::before{content:"";width:6px;height:6px;border-radius:9px;background:var(--brass);margin-right:-2px}
.gr-n.boss{color:var(--brass)}
.gr-c{position:fixed;left:0;top:0;z-index:16;pointer-events:none;opacity:0;font:700 62px/1 "Bodoni Moda",Georgia,serif;font-variation-settings:"opsz" 11;font-variant-numeric:lining-nums tabular-nums;color:#fff6df;text-shadow:0 2px 3px rgb(0 0 0/.7),0 8px 26px rgb(0 0 0/.75);transition:opacity .15s var(--e-std)}
.gr-c.on{opacity:1}.gr-c.hit{color:var(--brass);font-size:84px}
.gr-p button{position:fixed;z-index:22;border-radius:12px;touch-action:manipulation}.gr-p button:focus-visible{outline:2px solid var(--brass);outline-offset:2px}
.gr-p i{position:fixed;z-index:21;height:2px;border-radius:2px;background:var(--brass);opacity:.8;pointer-events:none}
/* 高的視窗（他的 Zen 是 2574×1056）整張桌子跟著變大，名牌和點數還是原來那麼小就找不到 */
@media (min-height:1000px) and (min-width:1200px){.gr-skip{height:52px;padding:0 24px;font-size:18px}.gr-n{height:40px;padding:0 17px;gap:10px}.gr-n b{font-size:17px}.gr-n.w{height:46px}.gr-n s{width:28px;height:28px}.gr-n.on::before{width:8px;height:8px}.gr-c{font-size:76px}.gr-c.hit{font-size:102px}}
/* 直拿湊近看盤的時候，上緣是有花的地毯：暗得深一點，頂列的字才讀得到 */
@media (max-width:760px){body.grab .table::after{height:100px;background:linear-gradient(rgb(6 5 4/.9) 34%,rgb(6 5 4/.62) 62%,transparent)}.gr-skip{left:16px;bottom:calc(16px + var(--sab))}.gr-n{height:32px;padding:0 12px}.gr-c{font-size:50px}.gr-c.hit{font-size:58px}.gr-c.sky{font-size:36px}.gr-c.sky.hit{font-size:46px}}
@media (max-height:520px){.gr-n{height:28px;padding:0 11px}.gr-n.w{height:32px}.gr-n s{width:20px;height:20px}.gr-c{font-size:42px}.gr-c.hit{font-size:54px}.gr-c.two{font-size:32px}.gr-c.two.hit{font-size:38px}}
`;
