/* 甲 繡帳：廟裡掛的朱紅緞繡帳。從黑漆橫桿上垂下來，墨綠滾邊、盤金的字、海水江崖、底下一排厚流蘇。
   連一次就有新的一幅從桿上抖開、蓋在舊的前面；連三再掛一道墨綠的帳楣。連四以後加的東西看 lian_more.js */
import { THREE, E, NUM, clamp, mix, run, still, mulberry32, orm } from "./lian_kit.js";
import { flags } from "./lian_flags.js";
import { Cloth, Cord, grid, fringe, fabric, board, dress, stitch, post, rod, tassel, cloud, waves, flower, breathe } from "./lian_flag_kit.js";
import { more, rank, HEAD } from "./lian_more.js";

/* 下緣三個弧，中間那個最長。回傳 0–1 裡的 v */
const lobe = u => { const x = Math.abs(u - .5) * 2, c = x < .42 ? Math.sqrt(Math.max(0, 1 - Math.pow(x / .46, 2))) : 0, s = x >= .36 ? Math.sqrt(Math.max(0, 1 - Math.pow((x - .70) / .34, 2))) : 0; return Math.max(.84 + c * .16, .84 + s * .075); };
const GOLD = ["#eeb63c", "#e6e6e6", orm(.34, .55)], CORD = ["#f4c654", "#ffffff", orm(.30, .6)];

/* 兩色緞：紅底盤金，連七起一面一面換成明黃底、朱紅的字 */
const SILK = {
  red:{base:"#7d0c14", dark:"rgba(158,24,30,.6)", hem:"#0b3a2b", rim:["#4a050a", "#4c4c4c", orm(.6, 0)], fill:["#f7c049", "#f4f4f4", orm(.30, .42)], hi:"rgba(255,232,160,.42)", ink:GOLD, line:CORD, lit:[.05, .70, .60], gloss:0xff6a4a},
  gold:{base:"#c07408", dark:"rgba(255,206,96,.34)", hem:"#8a0f18", rim:["#ffe9a6", "#5c5c5c", orm(.45, 0)], fill:["#a30d18", "#f0f0f0", orm(.40, 0)], hi:"rgba(255,120,90,.45)", ink:["#b3161d", "#e6e6e6", orm(.40, 0)], line:["#8a0f18", "#ffffff", orm(.40, 0)], lit:[.10, .72, .55], gloss:0xffd070}
};

const make = X => {
  const {K, G, M, W, sg, max, sy, low, key, up} = X, H = X.H * (1 - HEAD), R = W * (low ? .022 : .026), bar = H - R * 3.2, bw = W * .90, L = bar * (low ? .82 : .79), flen = .085, rnd = mulberry32(7), ppu = X.ppu;
  /* 褶子往前鼓，從上面看就變成往下掉：鏡頭越高，圓的銅錢越像一顆心、「三」越像波浪。看得越斜褶子越淺 */
  const deep = clamp(.68 / X.slope, .45, 1);
  /* 帳楣掛在字的前面，從上面看會往下蓋。先算好它蓋到布的哪裡，連三的字從那裡以下開始排 */
  const vh = H * .092, lift = R * 1.6, out = bw * .10, under = (vh * 1.44 - lift - R * 1.35 + (R * .35 + out) * X.slope) / L;
  const silk = (lit, gloss) => fabric({key, up, lit:lit || [.05, .70, .60], gloss:gloss || 0xff6a4a, mat:{sheen:.5, sheenRoughness:.4, sheenColor:new THREE.Color(gloss || 0xff7a62)}}), thread = fabric({key, up, lit:[.16, .85, .5], mat:{color:0xe9a92e, roughness:.42, metalness:.35}}), jade = new THREE.MeshPhysicalMaterial({color:0x2f8a5c, roughness:.22, clearcoat:1, envMapIntensity:2, emissive:0x0c3a24, emissiveIntensity:.8});
  const paint = (kind, n, top, i, dye) => {
    const P = board(bw, L, ppu, [dye.base, "#777777", orm(.40, 0)]), {W:w, H:h} = P, edge = (T, inset) => { T.beginPath(); T.moveTo(inset, -99); for(let i = 0; i <= 60; i++) T.lineTo(clamp(i / 60 * w, inset, w - inset), lobe(i / 60) * h - inset); T.lineTo(w - inset, -99); };
    /* 暗花：同一個底色，滑一點 */
    const st = w * .30; for(let y = 0, r = 0; y < h; y += st * .62, r++) for(let x = (r % 2) * st * .5; x < w + st; x += st) P.ink([dye.dark, "#838383", orm(.28, 0)], T => cloud(T, x, y, st * .24, r % 2, .13));
    P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .05);
    /* 海水江崖。遠看的時候浪小到糊成一片灰綠，那時換大一點的浪 */
    const wr = w * (ppu * bw < 260 ? .17 : .115); waves(P, h * (kind === "text" ? .925 : .77), wr, [["#0f3a4a", "#8a8a8a", orm(.42, 0)], ["#1f5f66", "#989898", orm(.4, 0)], ["#5a9a8c", "#a6a6a6", orm(.4, 0)], ["#cfd8b8", "#b4b4b4", orm(.42, 0)]], GOLD);
    /* 滾邊：墨綠（黃緞配朱紅）一道、金線兩條、聯珠一排，沿著下緣的弧走 */
    const b = w * .066; P.ink([dye.hem, "#8c8c8c", orm(.5, 0)], T => { edge(T, 0); T.lineWidth = b * 2; T.stroke(); }); for(const [q, lw] of [[b, .16], [b * .12, .16]]) P.ink(CORD, T => { edge(T, q); T.lineWidth = b * lw; T.stroke(); }); P.ink(["#ffe2a0", "#ffffff", orm(.3, .3)], T => { edge(T, b * .55); T.lineWidth = b * .30; T.lineCap = "round"; T.setLineDash([.01, b * .62]); T.stroke(); });
    if(kind === "text"){
      /* 連十一是三個字、連二十一是四個字：字多就一起縮小，照樣從上排到下。旁邊掛了東西，字往裡側讓一點 */
      const L = "連" + NUM(n), k = L.length, by = n > 3 && max > 1 ? .04 : 0, y0 = h * top, room = h * .885 - y0, s = Math.min((w - b * 2) * .94 * (by ? .92 : 1), room / k / .95 / sy), y = y0 + room / 2; [...L].forEach((ch, j) => stitch(P, ch, w * (.5 - sg * by), y + (j - (k - 1) / 2) * s * sy * 1.01, s, {sy, fat:52, rimFat:140, rim:dye.rim, fill:dye.fill, hi:dye.hi, line:.62, step:Math.max(3, s * .034)}));
    } else {
      const r = Math.min(w * .36, h * .20), y = h * .37;
      /* 兩種團花輪著掛：寶相花、如意雲圍著一枚銅錢 */
      if(i % 2){ for(let k = 0; k < 8; k++) P.ink(dye.ink, T => { T.translate(w / 2, y); T.rotate(k * Math.PI / 4); cloud(T, 0, -r * .74, r * .25, 0, .20); }); for(const [q, lw] of [[.42, .11], [.30, .035]]) P.ink(dye.line, T => { T.lineWidth = r * lw; T.beginPath(); T.arc(w / 2, y, r * q, 0, 7); T.stroke(); }); P.ink(dye.line, T => { T.lineWidth = r * .05; T.strokeRect(w / 2 - r * .13, y - r * .13, r * .26, r * .26); }); P.ink(dye.line, T => { for(let k = 0; k < 4; k++){ T.save(); T.translate(w / 2, y); T.rotate(k * Math.PI / 2 + Math.PI / 4); T.beginPath(); T.arc(0, -r * .215, r * .03, 0, 7); T.fill(); T.restore(); } }); }
      else flower(P, w / 2, y, r, [[8, 0, 1, .46, .27, ["#0b3a2f", "#1c6650", "#4f9478", "#a9c79c"]], [8, .5, .80, .30, .22, ["#6a3a08", "#a86a14", "#d99a2c", "#f0c25a"]], [8, 0, .52, .14, .15, ["#4a0510", "#8a1220", "#c0382e", "#e8855a"]]], GOLD, CORD); for(const [dx, dy, f] of [[-.24, -.27, 0], [.24, -.27, 1], [-.24, .27, 0], [.24, .27, 1]]) P.ink(dye.ink, T => cloud(T, w / 2 + dx * w, y + dy * h * .92, w * .10, f, .17));
    }
    return P;
  };
  /* 掛在前面的東西；燈亮了會照到布上（shine） */
  const live = () => [...slot.filter(Boolean), ...vals], slot = [], vals = [], things = [], D = more(X, {R, bar, vh, out, thread, jade, silk, GOLD, lit:() => { for(const b of live()) b.draw(); }});
  /* 一幅：緞面、流蘇、滾邊繩、三顆穗子。drop 0→1 從桿上抖開，kick＝落到底那一下往下傳的一道浪 */
  const make1 = (i, n, top, z, gold) => {
    const id = X.ids[i], kind = id ? "pic" : "text", dye = SILK[gold ? "gold" : "red"], st = {z, drop:1, kick:0, wp:0, sway:0, ph:0}, cx = sg * W * (i + .5), full = L * (1 + flen + .05), seed = id * 1.7 + (id ? .8 : 0);
    const f = (u, v, o) => {
      const s = v * L, D_ = st.drop * full, q = Math.max(0, s - D_), hung = Math.min(s, D_), vv = hung / L, x = u - .5;
      const fold = Math.sin(u * 9.4 + seed) * .55 + Math.sin(u * 16.5 + 1.2 + seed * 2 + vv * 1.1) * .34, bulge = fold * deep, wave = st.kick * Math.exp(-Math.pow((vv - st.wp) / .17, 2)), z = R + (st.z + bw * (.036 + .050 * Math.pow(vv, 1.1)) * bulge) * Math.min(1, vv * 9) + bw * .16 * Math.pow(Math.abs(x) * 2, 4) * (.25 + .75 * vv) + wave * bw * .24 + st.sway * bw * .05 * vv * Math.sin(st.ph + u * 2.2 - vv * 1.6) + (q ? Math.sin(q / L * 58) * bw * .10 * Math.min(1, q / L * 14) : 0);
      o[0] = cx + x * bw * (1 - .035 * vv) + st.sway * bw * .012 * vv * Math.sin(st.ph * .8 - vv); o[1] = bar - R * .3 - hung - q * .13 - wave * L * .012; o[2] = z; o[3] = (.50 + .50 * clamp(fold * .95 + .55, 0, 1)) * (1.12 - .26 * vv) - (q ? .18 : 0) + wave * .08 /* 浪頭只亮一點點，再亮整幅紅緞會發白 */ + D.shine(o[0], o[1]) * .8;
    };
    const mat = dress(K, paint(kind, n, top, id, dye), silk(dye.lit, dye.gloss), 2.6, 1), g = new THREE.Group(), body = new Cloth(grid(30, 40, lobe), mat, f), fr = new Cloth(fringe(low ? 40 : 58, flen, lobe, rnd), thread, f), path = []; for(let a = 0; a <= 26; a++) path.push([.0, a / 26 * lobe(0)]); for(let a = 1; a <= 70; a++) path.push([a / 70, lobe(a / 70)]); for(let a = 25; a >= 0; a--) path.push([1, a / 26 * lobe(1)]);
    const cord = new Cord(path, bw * .016, thread, f), tas = [.20, .5, .80].map(u => { const t = tassel(thread, jade, L * (u === .5 ? .20 : .16), bw * .042); g.add(t); return [t, u]; });
    g.add(body.mesh, fr.mesh, cord.mesh); G.add(g); const o = [0, 0, 0, 1];
    return {g, st, mat, gold, off:() => shed(g, mat), draw(){ body.draw(); fr.draw(); cord.draw(); for(const [t, u] of tas){ f(u, lobe(u) - .005, o); t.position.set(o[0], o[1], o[2] + bw * .03); t.rotation.set(-st.kick * .35, 0, st.sway * .06 * Math.sin(st.ph)); t.visible = st.drop > .5; } }};
  };
  const shed = (g, mat) => { g.removeFromParent(); g.traverse(q => { if(q.geometry) q.geometry.dispose(); }); if(mat) { for(const q of [mat.map, mat.normalMap, mat.roughnessMap]) q.dispose(); mat.dispose(); } };
  /* 帳楣：連三才掛，墨綠緞、如意頭的下緣。連十換成大紅的，蓋在舊的前面掉下來 */
  const val = (i, great) => { const st = {drop:1, z:great ? bw * .05 : 0 /* 一直站在前面一點：換下來的時候才不會跳一格 */}, e = u => .62 + .38 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4)), .55), cx = sg * W * (i + .5), f = (u, v, o) => { const a = Math.sin(u * Math.PI * 8) * .5; o[0] = cx + (u - .5) * W; /* 一幅接一幅不留縫，縫裡會露出後面的柱子 */ o[1] = bar + R * 1.05 + lift - v * vh * st.drop; o[2] = R * 1.35 + st.z + out * Math.min(1, v * 2.4) + bw * .030 * a * v; o[3] = .74 + .26 * (a + .5); };
    const P = board(W, vh, ppu, [great ? "#8e0a14" : "#0a3d2d", "#7c7c7c", orm(great ? .40 : .50, 0)]); P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .06); for(let k = 0; k < 4; k++) P.ink(GOLD, T => cloud(T, P.W * (k + .5) / 4, P.H * .50, P.W * .062, k % 2, great ? .26 : .2)); P.ink(CORD, T => { T.lineWidth = P.H * (great ? .10 : .06); T.beginPath(); for(let q = 0; q <= 120; q++) T.lineTo(q / 120 * P.W, e(q / 120) * P.H - P.H * .10); T.stroke(); T.fillRect(0, P.H * .05, P.W, P.H * (great ? .12 : .05)); });
    /* 跟紅緞用同一組材質開關：少開一個，顯示卡就要在這一刻編一支新的著色器，畫面卡兩三百毫秒 */
    const mat = dress(K, P, great ? silk([.06, .80, .40], 0xff5a3a) : silk([.06, .80, .22], 0x5a9a7c), 2.4, 1), g = new THREE.Group(), body = new Cloth(grid(64, 8, e), mat, f), fr = new Cloth(fringe(low ? 48 : 70, great ? .60 : .42, e, rnd), thread, f); g.add(body.mesh, fr.mesh); G.add(g); return {g, st, great, off:() => shed(g, mat), draw(){ body.draw(); fr.draw(); }}; };
  /* 架子：黑漆柱、黑漆橫桿、銅頭。柱子跟著幅數往外多立一支 */
  const posts = [], bars = []; for(let i = 0; i <= max; i++){ const p = post(M, R, bar + R); p.position.x = sg * W * i; p.visible = false; G.add(p); posts.push(p); }
  const beam = rod(M.black, R * .92, 1); beam.position.y = bar; beam.visible = false; G.add(beam); let have = 0;
  const frame = c => { for(let i = 0; i <= max; i++){ posts[i].visible = c > 0 && (i <= Math.ceil(c - .001)); posts[i].position.x = sg * W * Math.min(i, c); } beam.visible = c > 0; beam.scale.y = Math.max(.001, c * W); beam.position.x = sg * c * W / 2; };
  /* 掉得快、到底停住，剩下一道浪從上往下走完就沒了。新的一幅從舊的前面掉下來，完全蓋住了才拿掉舊的（over），再貼回原位：
     兩幅站在同一個深度的話，舊的金字會一點一點從新的布上冒出來 */
  const fall = async (b, delay, over) => { b.st.drop = .04; b.draw(); await run(K, 430, k => { b.st.drop = mix(.04, 1, k); b.st.kick = k; b.st.wp = mix(.1, .75, k); b.draw(); }, {delay, ease:t => 1 - Math.pow(1 - t, 2.4)}); X.land(); if(over) over(); const z0 = b.st.z; await run(K, 520, (k, t) => { b.st.z = z0 * (1 - t); b.st.kick = 1 - E.out(t); b.st.wp = mix(.75, 1.25, t); b.draw(); }); b.st.kick = 0; b.draw(); };
  /* 掛的東西排在第幾支柱子：第幾件就在第幾面的外側；那裡只立得下一兩幅的時候，多的掛到裡側那支、再多的往下排第二盞 */
  const pegs = X.all > 2 ? X.ids.map((id, i) => [id, i + 1, 0]) : [0, 1, 2].map(k => { const o = [...X.ids.map((_, i) => i + 1), 0]; return [k, o[k % o.length], Math.floor(k / o.length)]; });
  let last = 0;
  return {
    async to(n, c){
      const jobs = [], c0 = have, lv = rank(n), top = n > 2 ? under + .02 : .06; last = n; if(c > have){ have = c; if(!still()) await run(K, 260, k => frame(mix(c0, c, k))); frame(c); if(last !== n) return; /* 等柱子的時候又變了：讓後來那一次去掛，不然舊的字會蓋在新的上面 */ }
      /* 題字的那一面每次都換；其他的沒有就掛上、該換黃緞才換 */
      for(let i = 0; i < c; i++){ const old = slot[i], gold = X.ids[i] < lv.gold; if(old && X.ids[i] && old.gold === gold) continue; const b = slot[i] = make1(i, n, top, old ? bw * .07 : 0, gold); b.st.drop = .04; b.draw(); jobs.push(fall(b, jobs.length * 70 + (X.ids[i] && !old ? 90 : 0), old ? () => old.off() : null)); await breathe(); }
      for(const [k, p, y] of pegs) if(k < lv.hang && !things[k]){ things[k] = D.hang(p, y, k); jobs.push(things[k].go(240)); }
      const great = lv.medal > 0; if(n > 2 && (!vals.length || vals[0].great !== great)){ const old = vals.splice(0); for(let i = 0; i < c; i++){ const v = val(i, great); v.st.drop = .02; v.g.visible = false; v.draw(); vals.push(v); } jobs.push(run(K, 340, k => { for(const v of vals){ v.g.visible = true; v.st.drop = mix(.02, 1, k); v.draw(); } }, {delay:300}).then(() => { for(const v of old) v.off(); })); }
      /* 金牌掛在帳楣前面：每一面旗先掛正中間那一面，再往兩邊添 */
      for(let k = 0; k < lv.medal; k++){ const i = X.ids.indexOf(k % X.all), q = 3 + k; if(i < 0 || k >= X.all * 3 || things[q]) continue; things[q] = D.medal(sg * W * (i + [.5, .24, .76][Math.floor(k / X.all)])); jobs.push(things[q].go(420)); }
      await Promise.all(jobs);
      for(const b of live()) b.draw();
    },
    open(k){ for(const b of live()){ b.st.drop = mix(.03, 1, k); b.draw(); } for(const t of things) if(t) t.put(k); },
    breeze(k){ const a = Math.sin(k * Math.PI); for(const b of slot) if(b){ b.st.sway = a; b.st.ph = k * 9; b.draw(); } for(const t of things) if(t) t.sway(a, k * 9); }
  };
};
export default flags(make, 1, HEAD > 0);
