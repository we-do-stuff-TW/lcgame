/* 抓位怎麼演：銅盤轉風。桌子中間嵌一個銅盤，盤上刻著東南西北，字永遠是正的，盤轉到哪、那個風就坐哪。
   從天花板往下看，四個人都看得到，包括我自己；大家照盤上指的位子走過去，鏡頭最後落進我的新位子。
   起莊時銅盤再轉一次，東轉到莊家面前。

   「抓到的風決定坐哪」和「莊家變成東」用的是同一個東字，沒打過的人會愣一下。分開的辦法是兩件事各用各的東西演：
   坐哪裡＝白牌找盤上同一個字，亮的是金色；誰是莊＝紅色的莊牌先落在他面前，盤子才轉、把東送過去，這時候東才變紅。
   所以紅色在這一段只出現一次，出現就是莊；門風也等到這時候才寫上名牌 */
import { stage, dice, wash, THREE, V, Q, E, U, WIND, mix, clamp, reduced, sum } from "./grab_base.js";
import { canvas, word, tex, reliefIn, gold, orm } from "./lian_kit.js";
import { seam } from "./seam.js";

const RI = 3.75, RO = 9.0, RM = 6.45, TS = 1.75;
/* 盤面：拉絲的銅、兩道刻線、四個放牌的凹槽、一圈刻度。
   盤子這三支都是做一點讓一次手（yield）：grab_ready.js 在等待的畫面閒著的時候一格做一點，來不及的進來才一口氣做完 */
function* plate(K){
  const N = 1024, k = N / 2 / RO, [c, g] = canvas(N, N), [o, og] = canvas(N, N), [z, zg] = canvas(N, N); for(const x of [g, og, zg]) x.translate(N / 2, N / 2);
  g.fillStyle = "#c08a35"; g.fillRect(-N, -N, N * 2, N * 2); og.fillStyle = orm(.36, .85); og.fillRect(-N, -N, N * 2, N * 2); zg.fillStyle = "#999"; zg.fillRect(-N, -N, N * 2, N * 2);
  let n = 0; for(let r = RI * k; r < RO * k; r += 1.1){ if(++n % 40 === 0){ g.getImageData(0, 0, 1, 1); /* 畫布會把筆畫存著，等有人要看才一次畫完：先叫它畫掉這一段 */ yield; } const v = Math.random(); g.strokeStyle = v < .5 ? `rgb(255 226 150 / ${.05 + v * .16})` : `rgb(70 36 6 / ${(v - .5) * .3})`; g.lineWidth = 1.2; g.beginPath(); g.arc(0, 0, r, 0, 7); g.stroke(); }
  const line = (r, w) => { for(const [x, col] of [[g, "#6b430f"], [zg, "#333"]]){ x.strokeStyle = col; x.lineWidth = w; x.beginPath(); x.arc(0, 0, r * k, 0, 7); x.stroke(); } }; line(RI + .34, 5); line(RO - .34, 5); line(RO - .92, 2.5);
  for(let i = 0; i < 72; i++){ const a = i / 72 * Math.PI * 2, L = i % 18 === 0 ? 0 : i % 6 === 0 ? .5 : .32; if(!L) continue; for(const [x, col] of [[g, "#6b430f"], [zg, "#333"]]){ x.strokeStyle = col; x.lineWidth = i % 6 ? 2.4 : 4.5; x.beginPath(); x.moveTo(Math.sin(a) * (RO - .40) * k, Math.cos(a) * (RO - .40) * k); x.lineTo(Math.sin(a) * (RO - .40 - L) * k, Math.cos(a) * (RO - .40 - L) * k); x.stroke(); } }
  for(let i = 0; i < 4; i++) for(const [x, col] of [[g, "#160a06"], [og, orm(.5, 0)], [zg, "#000"]]){ x.save(); x.rotate(Math.PI / 4 + i * Q); x.translate(0, RM * k); x.beginPath(); x.roundRect(-TS * .60 * k, -TS * .76 * k, TS * 1.2 * k, TS * 1.52 * k, .22 * k); x.fillStyle = col; x.fill(); if(x === g){ x.strokeStyle = "#ffe2a0"; x.lineWidth = 3; x.stroke(); } x.restore(); } yield;
  const om = tex(K, o), nor = yield* reliefIn(K, z, 1.8, 1); return new THREE.MeshPhysicalMaterial({map:tex(K, c, true), roughnessMap:om, metalnessMap:om, roughness:1, metalness:1, normalMap:nor, normalScale:new THREE.Vector2(.7, .7), envMapIntensity:3.2, emissive:0x3a1c00, emissiveIntensity:.5, clearcoat:.4, clearcoatRoughness:.15});
}
/* 四個風各一塊黑漆圓牌，字是描金浮雕；起莊的那一塊換成硃紅、升起來 */
function* medal(K, ch){
  const N = 320, [c, g] = canvas(N, N), [o, og] = canvas(N, N), [z, zg] = canvas(N, N); g.fillStyle = "#fff"; g.fillRect(0, 0, N, N); og.fillStyle = orm(.34, 0); og.fillRect(0, 0, N, N); zg.fillStyle = "#000"; zg.fillRect(0, 0, N, N);
  const [e, eg] = canvas(N, N); eg.fillStyle = "#000"; eg.fillRect(0, 0, N, N); for(const [x, col] of [[g, "#1c1206"], [og, orm(.36, .55)], [zg, "#fff"], [eg, "#ffc65a"]]){ x.fillStyle = x.strokeStyle = col; word(x, ch, N / 2, N / 2, N * .74, {fat:44}); x.lineWidth = 7; x.beginPath(); x.arc(N / 2, N / 2, N * .455, 0, 7); x.stroke(); }
  yield; const om = tex(K, o), mask = tex(K, e, true), nor = yield* reliefIn(K, z, 1.7, 2), mat = new THREE.MeshPhysicalMaterial({color:0x140705, map:tex(K, c, true) /* 字底下是暗的：紅底疊上金光會變粉紅 */, roughnessMap:om, metalnessMap:om, roughness:1, metalness:1, normalMap:nor, normalScale:new THREE.Vector2(.9, .9), specularIntensity:.22, envMapIntensity:1.5, emissive:0xffffff, emissiveMap:mask, emissiveIntensity:.62}), rim = new THREE.MeshPhysicalMaterial({color:0x140705, roughness:.3, clearcoat:1, clearcoatRoughness:.1, envMapIntensity:1.6});
  const G = new THREE.Group(), top = new THREE.Mesh(new THREE.CircleGeometry(2.12, 64), mat), edge = new THREE.Mesh(new THREE.LatheGeometry([[2.28, -.5], [2.28, .16], [2.22, .24], [2.12, .26]].map(a => new THREE.Vector2(...a)), 64), rim); top.rotation.x = -Q; top.position.y = .261; edge.castShadow = top.receiveShadow = true; G.add(top, edge); G.tint = (k, red) => { mat.color.setHex(0x140705).lerp(WARM, k).lerp(RED, red); rim.color.setHex(0x140705).lerp(BRASS, k).lerp(RED, red); rim.emissive.copy(BRASS).multiplyScalar(.34 * k * (1 - red)); const m = Math.max(k * .95, red * .55); mat.emissiveIntensity = .62 + m; mat.specularIntensity = .22 * (1 - Math.max(k, red)); mat.envMapIntensity = 1.5 - 1.1 * Math.max(k, red); };      /* 燈照在我面前那一塊上會反白：亮起來的時候把亮面收掉 */ return G;
}
const RED = new THREE.Color(0xc0170f), WARM = new THREE.Color(0x301404), BRASS = new THREE.Color(0xd9a03c);
/* 整組道具，還沒放到桌上；做的、丟的都是 grab_ready.js。K 只用到 on（丟掉的時候叫誰）和 S.maxAniso */
export function* props(K){
  const g = new THREE.Group(), side = gold({color:0xe0a644, roughness:.26, metalness:.9, envMapIntensity:3.6}), face = yield* plate(K), H = .42;
  const ring = new THREE.Mesh(new THREE.RingGeometry(RI, RO, 160, 1), face), p = ring.geometry.attributes.position, u = ring.geometry.attributes.uv; for(let i = 0; i < p.count; i++) u.setXY(i, p.getX(i) / RO / 2 + .5, p.getY(i) / RO / 2 + .5); ring.rotation.x = -Q; ring.position.y = H; ring.receiveShadow = true;
  const lathe = pr => { const m = new THREE.Mesh(new THREE.LatheGeometry(pr.map(a => new THREE.Vector2(a[0], a[1])), 160), side); m.castShadow = true; side.side = THREE.DoubleSide; return m; }; const spin = new THREE.Group(), rims = [lathe([[RO + .30, 0], [RO + .30, H - .02], [RO + .20, H + .10], [RO + .04, H + .10], [RO, H]]), lathe([[RI, H], [RI - .02, H + .16], [RI - .14, H + .20], [RI - .28, H + .14], [RI - .34, .10]])]; spin.add(ring); g.add(spin, ...rims);
  const bowl = new THREE.Mesh(new THREE.CircleGeometry(RI - .3, 80), new THREE.MeshPhysicalMaterial({color:0x4a0d10, roughness:.95, sheen:1, sheenRoughness:.5, sheenColor:new THREE.Color(0xff5a50)})); bowl.rotation.x = -Q; bowl.position.y = .10; bowl.receiveShadow = true; g.add(bowl);
  yield; const word = []; for(let w = 0; w < 4; w++){ const m = yield* medal(K, WIND[w]); g.add(m); word.push(m); yield; } const red0 = bowl.material.color.clone();
  /* 盤子進出桌上的洞：盤面和洞口差不多高的時候，兩層會互相咬成一圈鋸齒。洞（table.js 的 S.hole）為了不讓桌布透上來往前拉了一點，盤子不在定位的時候也往前拉一樣多，高低才比得準。
     整片過了洞口才畫，剛出洞口是暗的、再上來才亮；收下去倒過來 */
  const lay = [face, bowl.material], dim = (h, up) => .12 + .88 * Math.max(0, Math.min(1, h / up)); for(const m of lay){ m.polygonOffsetFactor = -2; m.polygonOffsetUnits = -8; }
  const skim = h => { const a = h + H - .02, b = h + .10 - .02, v = dim(a, .36); for(const m of lay) m.polygonOffset = h < 0; ring.visible = a > 0; bowl.visible = b > 0; rims.forEach((m, i) => { m.visible = h + H + [.10, .20][i] > .10; });      /* 兩圈金邊是立起來的，往前拉會從布裡透出來：等它真的高過洞口再畫 */ face.color.setScalar(v); face.emissiveIntensity = .5 * v; face.envMapIntensity = 3.2 * v; const u = dim(b, .075); bowl.material.color.copy(red0).multiplyScalar(u); bowl.material.sheen = u; /* 絨布的紅大半是絨毛那一層的 */ };
  return {g, spin, word, H, side, skim};
}

/* ---- 每一拍多長（毫秒）----
   以前整段九秒，過場佔掉大半，要看懂的三件事反而一閃就過：翻開的字只停了四分之一秒。
   現在只有三個地方是停住給人看的：骰子停了（誰）、牌翻開了（什麼風）、莊牌落下（誰是莊）。其他都是過場，維持俐落 */
const BEAT = {
  enter:1150,                     /* 從上一頁的鏡頭停著的地方滑到盤子上方。大東西，慢慢帶動、慢慢停 */
  face:500,                       /* 四張牌亮著給你看 */
  cover:[80, 250],                /* 一張接一張蓋上：隔多久、一張多久 */
  spin:1580,                      /* 銅盤轉一圈，蓋著的牌同時兩張兩張換位子 */
  up:620, wind:220, roll:650, pips:170,       /* 鏡頭拉高、手往回收、骰子滾、停著看點數 */
  count:[420, 30], who:240,       /* 數過去：起碼多久、每一點再加多久；停在那個人身上 */
  aim:[160, 110],                 /* 東轉過去對著他：起步、每轉四分之一圈再加（最後兩格另外算） */
  take:[{look:60, out:200, stay:0, fly:300}, {look:130, out:320, stay:0, fly:400}, {look:160, out:290, stay:380, fly:420}],      /* 三種抓法：手快的、照步來的、猶豫的 */
  me:420, back:440,               /* 我那張飛回來；鏡頭退回去、名牌回來了才輪下一個，不然下一個人抓的時候畫面還在動 */
  flip:320, next:480, read:1010,  /* 翻一張、隔多久翻下一張（一張看完才翻下一張）、最後一張翻完停多久 */
  push:260, match:860,            /* 坐好之後把牌推到盤邊、四張都對上之後停多久：「所以他坐這裡」就看這一眼 */
  land:1000, pips2:160, count2:[380, 27], who2:320,      /* 第二次數大家已經會看了，快一點 */
  puck:410, boss:430,             /* 莊牌落下、停著看是誰 */
  turn2:[260, 130], tag:85, end:120
}, NOTCH = {2:[130, 200], 3:[140, 190, 250]} /* 最後幾格各多久：一格比一格久，像重的東西快沒力了 */, tail = n => NOTCH[n].reduce((a, b) => a + b, 0);
/* 重的東西轉起來：慢慢帶動、勻速、慢下來，最後幾格一格一格喀進去。回傳轉到幾成 [0–1] 和喀在哪些時候 */
const SPD = (() => { const v = x => x < .30 ? E.sine(x / .30) : x < .60 ? 1 : mix(1, .34, E.sine((x - .60) / .40)), l = [0]; for(let i = 1; i <= 100; i++) l.push(l[i - 1] + v((i - .5) / 100)); return x => { const f = clamp(x, 0, 1) * 100, i = Math.min(99, f | 0); return mix(l[i], l[i + 1], f - i) / l[100]; }; })();
const drop = x => x < .42 ? .10 * E.sine(x / .42) : .10 + .90 * (1 - Math.pow(1 - (x - .42) / .58, 3)) + .05 * Math.sin((x - .42) / .58 * Math.PI) * (x - .42);

/* 演完整段才回來（R.close 之後桌子就是空的、人坐在新的位子上，接著洗牌）。o.kit＝備好的那一盒 */
export const play = async (K, o) => {
  const R = stage(K, o), {P, T, sfx, C, S} = R, low = innerHeight < 520, G = o.kit.props, B = BEAT, big = K.port ? 3.1 : 2.7;
  S.deck.add(G.g); K.on(() => G.g.removeFromParent());
  R.log = []; const mark = n => { R.log.push([n, C.t]); if(!R.jump) performance.mark("grab:" + n); };
  /* 直拿的手機：桌子斜著擺（轉八分之一圈），四個人在畫面的四個角，寬度才夠放大；正著擺的話左右兩位一定被切，或是全部縮小 */
  R.a = K.port ? -.5 : 0;
  /* 盤轉到哪：a＝東對著哪個座位（可以是小數）。盤面和凹槽一起轉，字的位置跟著轉、字本身不轉。glow 金色、red 紅色 */
  const b = {a:0, h:0}, glow = [0, 0, 0, 0], red = [0, 0, 0, 0], put = {k:0} /* 字牌收進盤子裡幾成（最後才用） */, LAY = K.port ? 11.5 : 12.2 /* 牌放在離桌心多遠。直拿的寬度緊，靠盤子近一點 */, pop = [0, 0, 0, 0], v = V(), pt = (f, r) => ({x:Math.sin(f * Q) * r, z:Math.cos(f * Q) * r}), Y = V(0, 1, 0), half = a => a - Math.round(a / Math.PI) * Math.PI;
  R.lay = f => Object.assign(pt(f, LAY), {s:big});      /* 每個人面前放牌的地方 */
  R.pre.push(() => { G.g.position.y = b.h; G.skim(S.hole.visible ? b.h : 0 /* 轉盤子停下來那一沉不算 */); G.spin.rotation.y = b.a * Q; for(let w = 0; w < 4; w++){ const q = pt(b.a + w, RM), m = G.word[w], k = Math.max(glow[w], red[w]); m.position.set(q.x, G.H + .45 * k + .5 * pop[w] - 1.5 * put.k, q.z); m.scale.setScalar(1 + .16 * glow[w] * (1 - red[w]) + .24 * red[w] + .08 * pop[w]); m.rotation.y = R.up(); m.tint(glow[w], red[w]); }
    for(const t of T) if(t.slot !== undefined){ const w = t.sw, f0 = b.a + t.slot + .5; let f = f0, q = pt(f, RM), up = 0; if(w){ const f1 = b.a + w.to + .5, q1 = pt(f1, RM), e = E.io(w.k), dx = q1.x - q.x, dz = q1.z - q.z, L = Math.hypot(dx, dz), o = Math.sin(e * Math.PI) * w.side * 1.25; q = {x:mix(q.x, q1.x, e) + dz / L * o, z:mix(q.z, q1.z, e) - dx / L * o}; up = Math.sin(e * Math.PI) * (L > 10 ? .55 : 1.5); f = f0 + half((f1 - f0) * Q) / Q * e; } t.x = q.x; t.z = q.z; t.h0 = b.h + G.H; t.h = t.h0 + (t.lift || 0) + (t.up || 0) + up; t.ry = f * Q; t.s = TS; } });
  T.forEach((t, w) => Object.assign(t, {slot:w, rx:-Q, on:true, up:0}));
  /* 一開始東南西北照順序擺；轉的時候兩張兩張對調，換完剛好是事先洗好的那一種（P.tiles）。真的在洗，不是蓋著轉一圈就算 */
  const swaps = (() => { const PAIR = [[0, 1], [2, 3], [0, 2], [1, 3], [0, 3], [1, 2]], goal = P.tiles.join(""), odd = P.tiles.reduce((n, x, i) => n + P.tiles.slice(i + 1).filter(y => y < x).length, 0) & 1; let got = null; const go = (a, l, n) => { if(got) return; if(!n){ if(a.join("") === goal) got = l; return; } const o = PAIR.map((_, i) => i).sort((x, y) => (x * 7 + l.length * 3 + P.seed) % 11 - (y * 7 + l.length * 3 + P.seed) % 11); for(const i of o){ if(l.length && l[l.length - 1] === PAIR[i]) continue; const c = a.slice(); [c[PAIR[i][0]], c[PAIR[i][1]]] = [c[PAIR[i][1]], c[PAIR[i][0]]]; go(c, [...l, PAIR[i]], n - 1); } }; go([0, 1, 2, 3], [], odd ? 3 : 4); return got; })();
  const D = dice(R, {a:1.05, y:.11, ring:{x:0, z:0, r:RI - .3}}), at = r => { const k = ((r - R.a) % 4 + 4) % 4, p = K.port && !R.sky && k % 2 ? V(k === 1 ? 9.4 : -9.4, 0, -8.6).applyAxisAngle(Y, R.a * Q) : pt(r, R.sky && K.port ? 13 : 11.2); return R.dpx(p.x, 1, p.z); };
  /* 銅盤轉到 to。最後 n 格（一格十二分之一圈）一格一格卡進去；每過一格響一下，轉得快就輕、快停了就重 */
  const turn = (to, ms, n) => {
    const a = b.a, d = to - a, tail = NOTCH[n], sumT = tail.reduce((x, y) => x + y, 0), m0 = ms - sumT, cut = d - n / 3; let last = 0; sfx.rise({gain:.5}); if(ms > 1200) R.at(520, () => sfx.rise({gain:.34}));
    let q = m0; tail.forEach((t, i) => { const z = i === n - 1; R.at(q + t * .74, () => { if(z){ sfx.puck({gain:.75}); sfx.die({gain:.7}); } else sfx.die({gain:.42 + i * .12}); }); q += t; });
    return R.run(ms, (_, k) => { const t = k * ms; if(k >= 1){ b.a = to; b.h = 0; return; } if(t < m0){ b.a = a + cut * SPD(t / m0); const i = Math.floor((b.a - a) * 3); if(i !== last){ last = i; sfx.die({gain:.16}); } return; } let u = t - m0, i = 0; while(i < n - 1 && u > tail[i]) u -= tail[i++]; const x = clamp(u / tail[i], 0, 1); b.a = a + cut + (i + drop(x)) / 3; b.h = i === n - 1 ? -.05 * Math.sin(clamp((x - .42) / .58, 0, 1) * Math.PI) : 0; }, {ease:E.lin});
  };
  /* 直拿從上面看，會看到地板的盡頭：往旁邊再接一樣的（斜著擺的時候左右也看得到） */
  { const f = S.room.g.children.find(o => o.isMesh && o.geometry.type === "PlaneGeometry" && Math.abs(o.rotation.x + Q) < .01 && o.position.y < -2.2); if(f){ const {width:w, height:h} = f.geometry.parameters; for(const [x, z] of [[0, 1], ...(K.port ? [[1, 0], [-1, 0], [1, 1], [-1, 1]] : [])]){ const c = f.clone(); c.position.x += x * w; c.position.z += z * h; S.room.g.add(c); K.on(() => c.removeFromParent()); } } const e = S.room.g.children.find(o => o.isMesh && Math.abs(o.position.z - 13.96) < .02 && o.position.y < -1.5); if(e){ e.visible = false; K.on(() => { e.visible = true; }); } }
  /* 落地燈從頭頂看下去只剩燈罩的一圈邊，像地板上懸著一彎月亮：鏡頭在上面的時候收掉（它照出來的光留著），落座時再現出來 */
  const lamp = S.room.g.children.find(o => o.isGroup && Math.abs(o.position.z - 6) < .01 && o.position.x < -11 && o.children.some(c => c.isPointLight)), lit = lamp ? lamp.children.filter(c => c.isMesh) : [], shade = lit.find(c => c.geometry.parameters.openEnded), lampOn = k => { for(const c of lit) c.visible = k > 0; if(shade){ shade.material.transparent = k < 1; shade.material.opacity = k; } }; lampOn(0); K.on(() => lampOn(1));
  /* 從天花板看：四個人的臉都在；湊近看盤；最後落進座位 */
  R.sky = true; R.blend = 0; R.chairs[0].show = true; const W = () => innerWidth, H = () => innerHeight;
  /* 桌子座標的一點（往外 r、高 y、往旁邊 w）轉成畫面座標 */
  const spot = (f, r, y, w) => { const a = (f - R.a) * Q; return [Math.sin(a) * r + Math.cos(a) * (w || 0), y, Math.cos(a) * r - Math.sin(a) * (w || 0)]; }, who = R.hull(), corners = [0, 1, 2, 3].flatMap(i => who.map(q => [i, q[2], q[1], q[0]]));
  const sky = () => K.port ? R.frame(1.13, corners.map(q => spot(...q)), [W() * .018, H() * .11, W() * .982, H() * .92]) : R.frame(1.13, [[-9, 2.2, 0], [9, 2.2, 0], [0, 2.7, -7.0], [0, -.2, 7.9]], [W() * .05, H() * (low ? .036 : .03), W() * .95, H() * .985]), r3 = RO * U * 1.05, wide = () => W() / H() > 1.7 /* 寬到兩邊的人會進畫面：整顆頭都進來，不要切掉半張臉。再窄一點就只看得到手，本來就好 */, heads = () => wide() ? [[-8.4, 2.2, 0], [8.4, 2.2, 0], ...(low ? [[0, 2.75, -7.0]] : [])] : [] /* 手機橫拿時對面那位也只剩身體，跟著退一點 */, close = () => R.frame(1.05, [[-r3, 0, 0], [r3, 0, 0], [0, 0, -r3], [0, 0, r3], ...heads()], wide() ? [W() * .01, H() * .10, W() * .99, H() * .93] : K.port ? [W() * .03, H() * .2, W() * .97, H() * .8] : [W() * .2, H() * .10, W() * .8, H() * .93]);
  /* 輪到我抓：盤子放大，別人已經抓走的那幾張也整張進來。以前只管裝下盤子，對面和左邊那張就被畫面邊切掉一半 */
  const pick = () => { const c = close(), h = big * .84, pts = [1, 2, 3].filter(p => R.took[p] !== null).flatMap(p => [-1, 1].flatMap(i => [-1, 1].flatMap(j => [0, .84 * h].flatMap(y => { const q = spot(p, (LAY + i * .67 * h) * U, y * U, j * .5 * h * U); return [q, [-q[0], q[1], q[2]]]; /* 左右對稱著裝，盤子才留在正中間 */ })))); if(!pts.length) return c;
    const t = R.frame(1.05, [[-r3, 0, 0], [r3, 0, 0], [0, 0, -r3], [0, 0, r3], ...pts, ...heads()], K.port ? [W() * .012, H() * .16, W() * .988, H() * .82] : [W() * .02, Math.max(12, H() * .03), W() * .98, H() * .92]); return t.d > c.d ? t : c; };
  /* 走路時會繞到桌子外圈。照每個人真的會走到的地方取景，剛好裝得下，不多退 */
  let far = []; const walk = () => R.frame(1.13, [...corners.map(q => spot(...q)), ...far.flatMap(([x, z]) => { const a = -R.a * Q, c = Math.cos(a), n = Math.sin(a), X = x * c + z * n, Z = -x * n + z * c; return [[X - .9, 2.2, Z], [X + .9, 2.2, Z], [X, 3.05, Z] /* 踩到最高那一下的頭頂 */, [X, -2.2, Z + .4]]; })], K.port ? [W() * .01, H() * .09, W() * .99, H() * .90] : [W() * .03, H() * (low ? .034 : .026), W() * .97, H() * .978]);
  R.reseat(); R.look(close); R.names(false);

  /* 輪到我抓會停很久。整顆頭進不來的人就先淡掉：以前直拿兩側的臉被螢幕邊切成一條，電腦上只剩幾隻斷手伸進來。寬到兩旁的人整個入鏡時才留著 */
  const whole = p => wide() && (p === 1 || p === 3 || low && p === 2), sides = v => { for(const p of [0, 1, 2, 3]){ const M = R.M[p]; if(M && (v || !(M.A && whole(p)))){ const a = M.fade === undefined ? 1 : M.fade; R.run(240, e => { M.fade = mix(a, v, e); }); } } };
  const name = p => p ? R.nameOf(p) + " " : "你";
  /* 盤上的字亮起來：金的 */
  const light = (w, to, ms) => { const a = glow[w]; return R.run(ms, e => { glow[w] = mix(a, to, e); }); }, bump = w => R.run(420, (_, k) => { pop[w] = Math.sin(k * Math.PI) * (1 - k * .4); }, {ease:E.lin}).then(() => { pop[w] = 0; });
  const throwBy = async (r, vals, seed, o) => { const p = R.M.findIndex(M => M && ((Math.round(M.at) % 4) + 4) % 4 === r), f = pt(r, 1); R.act(R.M[p], "grab_throw"); await R.wait(B.wind); mark(o.n + "擲出"); await D.roll(vals, {toss:[-f.x, -f.z], seed, ms:B.roll}); mark(o.n + "停"); await R.wait(o.still); };

  /* 一個人伸手拿一張。m＝哪一種抓法；猶豫的那個手會先停在別張上面 */
  const take = async (p, k, m, wrong) => {
    const t = T[P.tiles[k]], M = R.M[p], go = m.out + m.stay, rel = ((b.a + k + .5 - p) % 4 + 6) % 4 - 2, home = R.lay(p), a = {x:0, y:0, z:0}, slot = i => { const q = pt(b.a + i + .5, RM); return {x:q.x, y:1.6, z:q.z}; };
    R.act(M, "grab_reach", {out:m.out, stay:m.stay, back:m.fly, side:Math.sign(rel) * -1}); if(m.out) R.hand(M, u => { if(u < go){ const e = m.stay ? E.io(clamp((u - m.out - m.stay * .25) / (m.stay * .5), 0, 1)) : 1, q = slot(k), w = m.stay ? slot(wrong) : q; a.x = mix(w.x, q.x, e); a.z = mix(w.z, q.z, e); a.y = q.y + Math.sin(e * Math.PI) * .8; } else{ a.x = t.x; a.z = t.z; a.y = t.h + 1.1; } return a; }, go + m.fly + 160);
    await R.wait(Math.max(1, go - 40)); R.took[p] = k; t.slot = undefined; t.lift = 0; R.snd("grab", p, 1.3); const d = half(R.up() - t.ry);
    return R.mv(t, {x:home.x, z:home.z, h:0, ry:t.ry + d, s:big * .84}, m.fly, {arc:1.9, ease:E.io}).then(() => { R.snd("place", p, .8); t.ry = R.up(); mark("放下" + p); });
  };

  const body = async () => {
    /* 一、四張牌亮給你看，再一張一張蓋上 */
    mark("亮牌"); await R.wait(B.face); mark("蓋牌"); T.forEach((t, i) => R.at(i * B.cover[0], () => R.run(B.cover[1], (e, k) => { t.rx = mix(-Q, Q, e); t.up = Math.sin(k * Math.PI) * 1.5; }, {ease:E.io}).then(() => { t.up = 0; R.snd("place", 0, .8); }))); await R.wait(B.cover[0] * 3 + B.cover[1] + 20);
    /* 二、銅盤轉一圈，牌在上面兩張兩張換位子；最後三格一格一格喀進去 */
    mark("轉"); wash(R, B.spin * .72, .62); { const step = (B.spin - 430) / swaps.length; const now = T.slice(); swaps.forEach((w, i) => { const x = now[w[0]], y = now[w[1]]; [now[w[0]], now[w[1]]] = [y, x]; R.at(140 + i * step, () => { const sx = {to:w[1], k:0, side:1}, sy = {to:w[0], k:0, side:1}; x.slot = w[0]; y.slot = w[1]; x.sw = sx; y.sw = sy; R.run(step - 30, (_, k) => { sx.k = sy.k = k; }, {ease:E.lin}).then(() => { x.slot = w[1]; y.slot = w[0]; if(x.sw === sx) x.sw = undefined; if(y.sw === sy) y.sw = undefined; }); }); }); }
    await turn(4, B.spin, 3); b.a = 0; mark("喀住"); await R.wait(60);
    /* 三、拉高看四個人；擲骰、數到誰，誰先抓 */
    mark("拉高"); R.look(sky, B.up); R.at(B.up * .6, () => R.names(true)); await R.wait(B.up * .34); R.lit(P.thrower); R.on(P.thrower); await throwBy(P.thrower, P.dice1, P.seed, {n:"一", still:B.pips});
    mark("數"); await R.count(P.thrower, sum(P.dice1), r => { R.lit(r, 60); R.on(r); }, at, {ms:B.count[0] + B.count[1] * sum(P.dice1), hold:B.who}); mark("數到");
    if(P.east){ const ms = B.aim[0] + P.east * B.aim[1] + tail(2); turn(P.east, ms, 2); await R.wait(ms - 110); }
    /* 四、一人抓一張。三家各有各的手腳：一個手快、一個照步來、一個猶豫；只剩一張的時候沒得猶豫 */
    const kind = [0, 1, 2, 3].map(i => (i * 2 + P.seed) % 3), later = []; { const o = P.order.filter(p => p); const l = [0, 1, 2].sort((x, y) => (x * 5 + P.seed) % 7 - (y * 5 + P.seed) % 7); if(P.order[3] === o[2] && l[2] === 2) [l[1], l[2]] = [l[2], l[1]]; o.forEach((p, i) => { kind[p] = l[i]; }); }
    for(const p of P.order){
      R.lit(p); R.on(p); mark("輪到" + p); const left = [0, 1, 2, 3].filter(k => !R.took.includes(k));
      if(p === 0){
        await R.wait(80); mark("mine"); R.names(false); sides(0); for(const x of T) if(x.slot === undefined) K.tile(x.id).wdim = .34; /* 別人抓走的跟還能抓的都是綠背，暗下去才分得出哪幾張可以按 */ R.look(pick, 480); const k = await R.pick(left.map(k => [k, T[P.tiles[k]]]), () => { const y = R.dpx(0, 0, 0)[1] + (R.px(0, 0, RO * U + .2)[1] - R.px(0, 0, 0)[1]); return [R.dpx(0, 0, 0)[0], Math.min(H() - 20, y + 14), Math.min(260, W() * .5)]; }); mark("got"); for(const x of T) K.tile(x.id).wdim = 0; R.look(sky, 520); sides(1); R.at(300, () => R.names(true));
        later.push(take(0, k, {out:0, stay:0, fly:B.me})); await R.wait(B.back);
      } else{ const m = B.take[kind[p]], k = R.auto(p), w = left.find(x => x !== k && Math.abs(x - k) !== 2) ?? left.find(x => x !== k); await R.wait(m.look); const t = take(p, k, left.length > 1 ? m : {...m, stay:0}, w); later.push(t); await R.wait(m.out + (left.length > 1 ? m.stay : 0) + m.fly * .5); }
    }
    await Promise.all(later); R.lit(null); R.on(null); const r = R.R, tile = p => T[r.wind[p]];
    /* 五、照抓的順序一張一張翻。牌上是什麼風，盤上同一個字就亮；最後一張翻完全部停住，讓人讀 */
    await R.wait(60); for(const [i, p] of P.order.entries()){ const t = tile(p), w = r.wind[p]; R.on(p); R.lit(p); mark("翻" + p); R.act(R.M[p], "grab_flip"); { const f = pt(p, 13.4), h = {}; R.hand(R.M[p], () => Object.assign(h, {x:f.x, z:f.z, y:t.h + 1.2}), 420); }
      const f = R.mv(t, {rx:-Q, s:big}, B.flip, {arc:1.9, ease:E.io}).then(() => { mark("看" + p); R.snd("discard", p, .7); sfx.tick({i:[0, 2, 3, 5][w], gain:.55}); light(w, 1, 260); bump(w); R.say(name(p) + "抓到" + WIND[w]); }); if(i < 3) await R.wait(B.next); else await f; }
    R.lit(null); await R.wait(B.read); R.on(null);

    /* 六、拿著自己那張牌走到同一個字的前面，坐下，把牌推到盤邊跟那個字對上 */
    mark("換位"); const moved = r.seat.some((x, p) => x !== p); if(moved) R.names(false); const hit = p => { const t = tile(p), f = pt(r.seat[p], 11.25), w = r.wind[p]; mark("推" + p); R.act(R.M[p], "grab_push"); R.hand(R.M[p], () => ({x:t.x * 1.12, z:t.z * 1.12, y:t.h + 1.1}), 440); return R.at2(40, () => R.mv(t, {x:f.x, z:f.z}, B.push, {ease:E.io})).then(() => { mark("對上" + p); R.snd("stand", p, 1.6); sfx.tick({i:[0, 2, 3, 5][w], gain:1}); bump(w); K.tile(t.id).wglow = .55; }); };
    if(moved){
      far = R.paths(r.seat); if(!reduced) R.look(walk, 620); /* 減少動態時人直接換好，鏡頭也不要退出去又跳回來 */ R.M.forEach((M, p) => { M.tile = tile(p); }); const go = R.stroll(r.seat, [40, 140, 90, 0]), all = [];
      R.M.forEach((M, p) => { if(go[p]) all.push(go[p].then(() => { M.tile = null; return hit(p); })); else all.push(R.at2(420 + p * 90, () => hit(p))); });
      const back = R.at2(200, () => R.at2(Math.max(0, R.last - C.t - 60), () => R.look(sky, 620))); await Promise.all([...all, back]); for(const c of R.chairs) c.lv = c.ar = 0;
    } else await Promise.all([0, 1, 2, 3].map(p => R.at2(P.order.indexOf(p) * 130, () => hit(p))));
    mark("都坐好"); R.names(true); /* 剛換過位子，臉還認不熟：誰坐在哪個字前面要對得上名字 */ await R.wait(reduced ? 1500 /* 沒看到走路，多給一點時間認 */ : B.match);

    /* 七、鏡頭落進我的新位子：房間轉到從那裡看出去的方向，我自己淡掉。四張牌翻回去、收回盤上，金色收掉，「坐哪裡」這件事結束 */
    mark("落座"); R.title.textContent = "起莊"; const a0 = R.a, a1 = r.me + 4 * Math.round((a0 - r.me) / 4 + (K.port ? 0 : .001)), me = R.M[0]; R.names(false); R.seated(); R.landing = R.chairs[r.me]; R.sky = false; R.look(() => R.home(), K.port ? B.land * .62 : B.land);      /* 直拿退得遠，桌子轉到斜的時候會看到房間外面，先靠近 */
    let shut = false; for(const M of R.M) if(M.A && M.p){ const was = {...M.A.base}, f = M.f; M.f = M.at - a1; const to = R.face(M); M.f = f; Object.assign(M.A.base, to); /* 要去的方向一次給足：東在落座途中就開始擲骰，動作結尾會停在那一刻的方向，漸漸改的話臉就卡在半路 */ R.run(B.land * .8, e => { if(M.A.acting) return; const m = {}; for(const n in to) m[n] = mix(was[n] || 0, to[n], e); M.A.set(m); }, {ease:E.io, keep:1}); }
    const land = R.run(B.land, (_, k) => { const e = E.io(k); R.a = mix(a0, a1, e); R.blend = K.port ? E.io(clamp((k - .15) / .85, 0, 1)) : undefined; lampOn(clamp((k - .55) / .45, 0, 1)); if(k > .30 && !shut){ shut = true; R.run(230, e => { me.fade = 1 - e; }, {ease:E.lin}).then(() => { me.show = false; }); } }, {ease:E.lin}).then(() => { R.a = a1; R.blend = undefined; R.landing = null; R.names(true); });
    T.forEach((t, w) => { K.tile(t.id).wglow = 0; R.mv(t, {rx:Q}, 220, {arc:.9}); if(w) light(w, 0, 260); R.at(reduced ? 0 : 200, () => { const x0 = {...t}; R.run(430, (e, k) => { const f = b.a + w + .5, q = pt(f, RM); t.x = mix(x0.x, q.x, e); t.z = mix(x0.z, q.z, e); t.s = mix(x0.s, TS, e); t.h = G.H * e + Math.sin(k * Math.PI) * 1.6; t.ry = x0.ry + half(f * Q - x0.ry) * e; }, {ease:E.io, delay:reduced ? 0 : w * 45}).then(() => { t.slot = w; t.up = 0; R.snd("place", 0, .6); }); }); });
    /* 骰子收回東的手上。以前是三顆併到正中間停著，看起來像骰子只剩一顆 */ { const f = pt(P.east, 12.4); D.D.forEach((d, i) => { const a = d.position.clone(); R.run(300, (e, k) => { d.position.set(mix(a.x, f.x, e), a.y + Math.sin(k * Math.PI) * 2.2 + .5 * e, mix(a.z, f.z, e)); }, {ease:E.io, delay:reduced ? 0 : i * 35}).then(() => { d.visible = false; }); }); }  await R.wait(B.land * .42); R.lit(r.at[r.east]);
    /* 八、坐在東的人再擲一次，數到誰誰坐莊 */
    await throwBy(P.east, P.dice2, P.seed + 1, {n:"二", still:B.pips2}); await land; mark("再數"); await R.count(P.east, sum(P.dice2), w => { const p = r.seat.indexOf(w); R.lit(p, 60); R.on(p); }, at, {ms:B.count2[0] + B.count2[1] * sum(P.dice2), hold:B.who2}); mark("數到莊");
    /* 九、莊牌先落在他面前，看清楚是誰；然後銅盤才轉，把東送過去，到了才變紅；門風這時候才寫上名牌 */
    const boss = r.at[r.first]; await R.puck(r.first, {ms:B.puck}); mark("莊牌"); R.say(name(boss) + "坐莊"); if(r.first) R.act(R.M[boss], "talk"); await R.wait(B.boss);
    const n2 = (r.dealer - P.east + 4) % 4; mark("東轉過去"); if(n2) await turn(P.east + n2, B.turn2[0] + n2 * B.turn2[1] + tail(2), 2); mark("東到莊"); sfx.sum({gain:.8}); bump(0); R.run(280, e => { red[0] = e; }); R.lit(null); R.on(null); await R.wait(60);
    for(let i = 0; i < 4; i++){ const x = (r.first + i) % 4; R.tag(r.at[x], r.own[x], !i); sfx.tick({i:[0, 2, 3, 5][i], gain:.6}); await R.wait(B.tag); } const late = R.late(); if(late) R.say(R.sum(), true); else if(r.first) R.say("你是" + WIND[r.own[0]] + "風"); /* 念的還落在後面就不逐句補了，直接念結果，不然開局了還在念誰抓到什麼 */ await R.wait(B.end); mark("end"); R.fin = true;
  };
  R.sum = () => { const r = R.R, m = name(r.at[r.first]); return `你抓到${WIND[r.wind[0]]}，${m}坐莊${r.first ? "，你是" + WIND[r.own[0]] + "風" : ""}`; };
  /* 銅盤從桌子裡升上來，跟最後沉下去是同一套：洞先開、盤子上來、字牌和四張牌才從盤子裡浮出來。鏡頭同時從上一頁停著的地方滑到盤子上方 */
  const rise = () => {
    if(reduced) return;
    /* 直拿：上一頁的桌子是正的、三家排在對面。從那個樣子開始，一邊滑一邊轉成斜的、大家回到各自的那一邊（落座那一段倒過來）。一上來就是斜的話，淡掉那一下整個房間像跳了一格 */
    /* 上一頁本來就站在房間角落、斜斜看著桌子：桌子直接擺成斜的，鏡頭的起點跟著它轉，畫面一模一樣，大家也已經在自己那一邊。
       照舊從正的轉過去的話，遠處那個人會從左邊滑到右邊 */
    if(K.port && Math.abs(seam.az - R.a * Q) < .4) seam.turn(-R.a * Q);
    else if(K.port){ const a = R.a; R.a = 0; R.blend = 1; R.run(B.enter, e => { R.a = a * e; R.blend = 1 - e; }, {ease:E.io}); }
    const hole = S.hole, r = RO + .33; K.on(() => { hole.visible = false; hole.scale.setScalar(.001); }); b.h = -1; put.k = 1; for(const t of T) t.up = -1.7; hole.visible = true; hole.scale.setScalar(.001); R.M[0].show = R.chairs[0].show = false;      /* 我自己還沒出場：上一頁看到的是正面，直接換成後腦勺會嚇一跳，椅子空著也怪 */
    /* 洞全開了，盤邊才到洞口：早一點的話外圈會從還沒開的布裡穿出來 */ R.run(240, e => { hole.scale.setScalar(r * e + .001); }, {ease:E.io, delay:190}); R.at(350, () => R.snd("rise", 0, .8)); R.run(420, e => { b.h = e - 1; }, {delay:350}).then(() => { hole.visible = false; }); return R.run(330, e => { put.k = 1 - e; for(const t of T) t.up = -1.7 * (1 - e); }, {delay:640}).then(() => R.snd("place", 0, .5));
  };
  await R.ready(o.kit.done); performance.mark("grab:0"); const up = rise(); R.reveal(); await Promise.all([R.glide(B.enter), up]); R.M[0].show = R.chairs[0].show = true; await body(); C.k = 1; R.done(); await K.wait(R.skip ? 900 : 1500); R.names(false);
  /* 銅盤沉下去，換平常打牌的盤子升上來 */
  /* 牌、字牌、骰子先收進盤子裡，盤子再整塊沉進桌上的洞，洞合起來。直接往下沉的話，厚的東西會留在桌布上，看起來是盤子先不見 */
  if(!reduced){ const d0 = D.g.position.y, hole = S.hole, r = RO + .33; K.on(() => { hole.visible = false; hole.scale.setScalar(.001); }); R.snd("rise", 0, .8);
    await R.run(230, e => { put.k = e; for(const t of T) t.up = -1.7 * e; D.g.position.y = d0 - 1.3 * e; }, {ease:E.in2}); hole.scale.setScalar(r); hole.visible = true;
    R.run(250, e => { b.h = -e; D.g.position.y = d0 - 1.3 - e; }, {ease:E.in2}); await R.run(220, e => { hole.scale.setScalar(r * (1 - e) + .001); }, {ease:E.io, delay:180 /* 盤子剛好整個在桌面下 */}); hole.visible = false; }
  for(const t of T){ t.on = false; t.slot = undefined; t.h = -9; R.put(t); } G.g.visible = D.g.visible = false; R.close();
};
