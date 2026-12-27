/* 甲 繡帳：廟裡掛的朱紅緞繡帳。從黑漆橫桿上垂下來，墨綠滾邊、盤金的字、海水江崖、底下一排厚流蘇。
   連一次就有新的一幅從桿上抖開、蓋在舊的前面；連三再掛一道墨綠的帳楣 */
import { THREE, E, NUM, clamp, mix, run, still, mulberry32, orm } from "./lian_kit.js";
import { flags } from "./lian_flags.js";
import { Cloth, Cord, grid, fringe, fabric, board, dress, stitch, post, rod, tassel, cloud, waves, flower, breathe } from "./lian_flag_kit.js";

/* 下緣三個弧，中間那個最長。回傳 0–1 裡的 v */
const lobe = u => { const x = Math.abs(u - .5) * 2, c = x < .42 ? Math.sqrt(Math.max(0, 1 - Math.pow(x / .46, 2))) : 0, s = x >= .36 ? Math.sqrt(Math.max(0, 1 - Math.pow((x - .70) / .34, 2))) : 0; return Math.max(.84 + c * .16, .84 + s * .075); };
const GOLD = ["#eeb63c", "#e6e6e6", orm(.34, .55)], CORD = ["#f4c654", "#ffffff", orm(.30, .6)];

const make = X => {
  const {K, G, M, W, H, sg, max, sy, low, key, up} = X, R = W * (low ? .022 : .026), bar = H - R * 3.2, bw = W * .90, L = bar * (low ? .82 : .79), flen = .085, rnd = mulberry32(7), ppu = X.ppu;
  /* 褶子往前鼓，從上面看就變成往下掉：鏡頭越高，圓的銅錢越像一顆心、「三」越像波浪。看得越斜褶子越淺 */
  const deep = clamp(.68 / X.slope, .45, 1);
  /* 帳楣掛在字的前面，從上面看會往下蓋。先算好它蓋到布的哪裡，連三的字從那裡以下開始排 */
  const vh = H * .092, lift = R * 1.6, out = bw * .10, under = (vh * 1.44 - lift - R * 1.35 + (R * .35 + out) * X.slope) / L;
  const silk = (lit, gloss) => fabric({key, up, lit:lit || [.05, .70, .60], gloss:gloss || 0xff6a4a, mat:{sheen:.5, sheenRoughness:.4, sheenColor:new THREE.Color(gloss || 0xff7a62)}}), thread = fabric({key, up, lit:[.16, .85, .5], mat:{color:0xe9a92e, roughness:.42, metalness:.35}}), jade = new THREE.MeshPhysicalMaterial({color:0x2f8a5c, roughness:.22, clearcoat:1, envMapIntensity:2, emissive:0x0c3a24, emissiveIntensity:.8});
  const paint = (kind, n, top, i) => {
    const P = board(bw, L, ppu, ["#7d0c14", "#777777", orm(.40, 0)]), {W:w, H:h} = P, edge = (T, inset) => { T.beginPath(); T.moveTo(inset, -99); for(let i = 0; i <= 60; i++) T.lineTo(clamp(i / 60 * w, inset, w - inset), lobe(i / 60) * h - inset); T.lineTo(w - inset, -99); };
    /* 暗花：同一個紅，滑一點 */
    const st = w * .30; for(let y = 0, r = 0; y < h; y += st * .62, r++) for(let x = (r % 2) * st * .5; x < w + st; x += st) P.ink(["rgba(158,24,30,.6)", "#838383", orm(.28, 0)], T => cloud(T, x, y, st * .24, r % 2, .13));
    P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .05);
    /* 海水江崖。遠看的時候浪小到糊成一片灰綠，那時換大一點的浪 */
    const wr = w * (ppu * bw < 260 ? .17 : .115); waves(P, h * (kind === "text" ? .925 : .77), wr, [["#0f3a4a", "#8a8a8a", orm(.42, 0)], ["#1f5f66", "#989898", orm(.4, 0)], ["#5a9a8c", "#a6a6a6", orm(.4, 0)], ["#cfd8b8", "#b4b4b4", orm(.42, 0)]], GOLD);
    /* 滾邊：墨綠一道、金線兩條、聯珠一排，沿著下緣的弧走 */
    const b = w * .066; P.ink(["#0b3a2b", "#8c8c8c", orm(.5, 0)], T => { edge(T, 0); T.lineWidth = b * 2; T.stroke(); }); for(const [q, lw] of [[b, .16], [b * .12, .16]]) P.ink(CORD, T => { edge(T, q); T.lineWidth = b * lw; T.stroke(); }); P.ink(["#ffe2a0", "#ffffff", orm(.3, .3)], T => { edge(T, b * .55); T.lineWidth = b * .30; T.lineCap = "round"; T.setLineDash([.01, b * .62]); T.stroke(); });
    if(kind === "text"){
      const y0 = h * top, room = h * .885 - y0, s = Math.min((w - b * 2) * .94 - w * Math.abs(X.shift) * 1.5, room / 1.90 / sy), y = y0 + room / 2; [["連", -1], [NUM(n), 1]].forEach(([ch, d]) => stitch(P, ch, w * (.5 + X.shift * .6), y + d * s * sy * .505, s, {sy, fat:52, rimFat:140, rim:["#4a050a", "#4c4c4c", orm(.6, 0)], fill:["#f7c049", "#f4f4f4", orm(.30, .42)], hi:"rgba(255,232,160,.42)", line:.62, step:Math.max(3, s * .034)}));
    } else {
      const r = Math.min(w * .36, h * .20), y = h * .37;
      /* 兩種團花輪著掛：寶相花、如意雲圍著一枚銅錢 */
      if(i % 2){ for(let k = 0; k < 8; k++) P.ink(GOLD, T => { T.translate(w / 2, y); T.rotate(k * Math.PI / 4); cloud(T, 0, -r * .74, r * .25, 0, .20); }); for(const [q, lw] of [[.42, .11], [.30, .035]]) P.ink(CORD, T => { T.lineWidth = r * lw; T.beginPath(); T.arc(w / 2, y, r * q, 0, 7); T.stroke(); }); P.ink(CORD, T => { T.lineWidth = r * .05; T.strokeRect(w / 2 - r * .13, y - r * .13, r * .26, r * .26); }); P.ink(CORD, T => { for(let k = 0; k < 4; k++){ T.save(); T.translate(w / 2, y); T.rotate(k * Math.PI / 2 + Math.PI / 4); T.beginPath(); T.arc(0, -r * .215, r * .03, 0, 7); T.fill(); T.restore(); } }); }
      else flower(P, w / 2, y, r, [[8, 0, 1, .46, .27, ["#0b3a2f", "#1c6650", "#4f9478", "#a9c79c"]], [8, .5, .80, .30, .22, ["#6a3a08", "#a86a14", "#d99a2c", "#f0c25a"]], [8, 0, .52, .14, .15, ["#4a0510", "#8a1220", "#c0382e", "#e8855a"]]], GOLD, CORD); for(const [dx, dy, f] of [[-.24, -.27, 0], [.24, -.27, 1], [-.24, .27, 0], [.24, .27, 1]]) P.ink(GOLD, T => cloud(T, w / 2 + dx * w, y + dy * h * .92, w * .10, f, .17));
    }
    return P;
  };
  const pics = [];
  /* 一幅：緞面、流蘇、滾邊繩、三顆穗子。drop 0→1 從桿上抖開，kick＝落到底那一下往下傳的一道浪 */
  const make1 = (i, kind, n, top, z) => {
    const st = {z, drop:1, kick:0, wp:0, sway:0, ph:0}, cx = sg * W * (i + .5), full = L * (1 + flen + .05), seed = i * 1.7 + (kind === "text" ? 0 : .8), push = X.who === 2 && i === 1 ? .06 : .24; /* 正好在椅背後面的那一幅，浪不能打到椅背前面來 */
    const f = (u, v, o) => {
      const s = v * L, D = st.drop * full, q = Math.max(0, s - D), hung = Math.min(s, D), vv = hung / L, x = u - .5;
      const fold = Math.sin(u * 9.4 + seed) * .55 + Math.sin(u * 16.5 + 1.2 + seed * 2 + vv * 1.1) * .34, bulge = fold * deep, wave = st.kick * Math.exp(-Math.pow((vv - st.wp) / .17, 2)), z = R + (st.z + bw * (.036 + .050 * Math.pow(vv, 1.1)) * bulge) * Math.min(1, vv * 9) + bw * .16 * Math.pow(Math.abs(x) * 2, 4) * (.25 + .75 * vv) + wave * bw * push + st.sway * bw * .05 * vv * Math.sin(st.ph + u * 2.2 - vv * 1.6) + (q ? Math.sin(q / L * 58) * bw * .10 * Math.min(1, q / L * 14) : 0);
      o[0] = cx + x * bw * (1 - .035 * vv) + st.sway * bw * .012 * vv * Math.sin(st.ph * .8 - vv); o[1] = bar - R * .3 - hung - q * .13 - wave * L * .012; o[2] = z; o[3] = (.50 + .50 * clamp(fold * .95 + .55, 0, 1)) * (1.12 - .26 * vv) - (q ? .18 : 0) + wave * .08; /* 浪頭只亮一點點，再亮整幅紅緞會發白 */
    };
    const mat = kind === "text" ? dress(K, paint(kind, n, top, i), silk(), 2.6, 1) : pics[i % 2] || (pics[i % 2] = dress(K, paint(kind, n, top, i), silk(), 2.6, 1)), g = new THREE.Group(), body = new Cloth(grid(30, 40, lobe), mat, f), fr = new Cloth(fringe(low ? 40 : 58, flen, lobe, rnd), thread, f), path = []; for(let a = 0; a <= 26; a++) path.push([.0, a / 26 * lobe(0)]); for(let a = 1; a <= 70; a++) path.push([a / 70, lobe(a / 70)]); for(let a = 25; a >= 0; a--) path.push([1, a / 26 * lobe(1)]);
    const cord = new Cord(path, bw * .016, thread, f), tas = [.20, .5, .80].map(u => { const t = tassel(thread, jade, L * (u === .5 ? .20 : .16), bw * .042); g.add(t); return [t, u]; });
    g.add(body.mesh, fr.mesh, cord.mesh); G.add(g); const o = [0, 0, 0, 1];
    const off = () => { g.removeFromParent(); g.traverse(q => { if(q.geometry) q.geometry.dispose(); }); for(const q of [mat.map, mat.normalMap, mat.roughnessMap]) q.dispose(); mat.dispose(); };
    return {g, st, mat, off, draw(){ body.draw(); fr.draw(); cord.draw(); for(const [t, u] of tas){ f(u, lobe(u) - .005, o); t.position.set(o[0], o[1], o[2] + bw * .03); t.rotation.set(-st.kick * .35, 0, st.sway * .06 * Math.sin(st.ph)); t.visible = st.drop > .5; } }};
  };
  /* 帳楣：連三才掛，墨綠緞、如意頭的下緣 */
  let vmat = null; const val = i => { const st = {drop:1}, e = u => .62 + .38 * Math.pow(Math.abs(Math.sin(u * Math.PI * 4)), .55), cx = sg * W * (i + .5), f = (u, v, o) => { const a = Math.sin(u * Math.PI * 8) * .5; o[0] = cx + (u - .5) * W; /* 一幅接一幅不留縫，縫裡會露出後面的柱子 */ o[1] = bar + R * 1.05 + lift - v * vh * st.drop; o[2] = R * 1.35 + out * Math.min(1, v * 2.4) + bw * .030 * a * v; o[3] = .74 + .26 * (a + .5); };
    if(!vmat){ const P = board(W, vh, ppu, ["#0a3d2d", "#7c7c7c", orm(.50, 0)]); P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .06); for(let k = 0; k < 4; k++) P.ink(GOLD, T => cloud(T, P.W * (k + .5) / 4, P.H * .50, P.W * .062, k % 2, .2)); P.ink(CORD, T => { T.lineWidth = P.H * .06; T.beginPath(); for(let q = 0; q <= 120; q++) T.lineTo(q / 120 * P.W, e(q / 120) * P.H - P.H * .10); T.stroke(); T.fillRect(0, P.H * .05, P.W, P.H * .05); }); /* 跟紅緞用同一組材質開關：少開一個，顯示卡就要在這一刻編一支新的著色器，畫面卡兩三百毫秒 */ vmat = dress(K, P, silk([.06, .80, .22], 0x5a9a7c), 2.4, 1); }
    const g = new THREE.Group(), body = new Cloth(grid(64, 8, e), vmat, f), fr = new Cloth(fringe(low ? 48 : 70, .42, e, rnd), thread, f); g.add(body.mesh, fr.mesh); G.add(g); return {g, st, draw(){ body.draw(); fr.draw(); }}; };
  /* 架子：黑漆柱、黑漆橫桿、銅頭。柱子跟著幅數往外多立一支 */
  const posts = [], bars = []; for(let i = 0; i <= max; i++){ const p = post(M, R, bar + R); p.position.x = sg * W * i; p.visible = false; G.add(p); posts.push(p); }
  const beam = rod(M.black, R * .92, 1); beam.position.y = bar; beam.visible = false; G.add(beam); let have = 0, cur = null; const hung = [], vals = [];
  const frame = c => { for(let i = 0; i <= max; i++){ posts[i].visible = c > 0 && (i <= Math.ceil(c - .001)); posts[i].position.x = sg * W * Math.min(i, c); } beam.visible = c > 0; beam.scale.y = Math.max(.001, c * W); beam.position.x = sg * c * W / 2; };
  /* 掉得快、到底停住，剩下一道浪從上往下走完就沒了。新的一幅從舊的前面掉下來，完全蓋住了才拿掉舊的（over），再貼回原位：
     兩幅站在同一個深度的話，舊的金字會一點一點從新的布上冒出來 */
  const fall = async (b, delay, over) => { b.st.drop = .04; b.draw(); await run(K, 430, k => { b.st.drop = mix(.04, 1, k); b.st.kick = k; b.st.wp = mix(.1, .75, k); b.draw(); }, {delay, ease:t => 1 - Math.pow(1 - t, 2.4)}); X.land(); if(over) over(); const z0 = b.st.z; await run(K, 520, (k, t) => { b.st.z = z0 * (1 - t); b.st.kick = 1 - E.out(t); b.st.wp = mix(.75, 1.25, t); b.draw(); }); b.st.kick = 0; b.draw(); };
  const live = () => [...(cur ? [cur] : []), ...hung, ...vals];
  return {
    async to(n, c, first){
      const jobs = [], c0 = have; if(c > have){ have = c; if(!still()) await run(K, 260, k => frame(mix(c0, c, k))); frame(c); }
      for(let i = X.text ? 1 : 0; i < c; i++) if(!hung[X.text ? i - 1 : i]){ const b = make1(i, "pic", 0, 0, 0); hung[X.text ? i - 1 : i] = b; b.st.drop = .04; b.draw(); jobs.push([b, jobs.length * 70 + 90]); await breathe(); }
      const old = cur; if(X.text){ cur = make1(0, "text", n, n > 2 ? under + .02 : .06, old ? bw * .07 : 0); cur.st.drop = .04; cur.draw(); jobs.unshift([cur, 0]); await breathe(); }
      await Promise.all(jobs.map(([b, d]) => fall(b, d, b === cur && old ? () => old.off() : null)));
      if(n > 2 && !vals.length){ for(let i = 0; i < c; i++){ const v = val(i); v.st.drop = .02; v.draw(); vals.push(v); } await run(K, 320, k => { for(const v of vals){ v.st.drop = mix(.02, 1, k); v.draw(); } }); }
      for(const b of live()) b.draw();
    },
    open(k){ for(const b of live()){ b.st.drop = mix(.03, 1, k); b.draw(); } },
    breeze(k){ const a = Math.sin(k * Math.PI); for(const b of [cur, ...hung]) if(b){ b.st.sway = a; b.st.ph = k * 9; b.draw(); } }
  };
};
export default flags(make);
