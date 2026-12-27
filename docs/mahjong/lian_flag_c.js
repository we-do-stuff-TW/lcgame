/* 丙 暖簾：藍染的粗麻布，一條銅桿穿過布耳，從中間開叉，字是防染留下來的白，一片布一個字。
   連二往旁邊再拉開兩幅（筒子、索子），連三上面加一道柿色的短簾 */
import { THREE, E, NUM, clamp, mix, run, still, mulberry32, orm, word, canvas, noiseField, sampler } from "./lian_kit.js";
import { flags } from "./lian_flags.js";
import { Cloth, grid, fabric, board, dress, post, rod, breathe } from "./lian_flag_kit.js";

const WHITE = ["#f1e9d6", "#7c7c7c", orm(.86, 0)], PALE = ["#4a6590", "#7c7c7c", orm(.86, 0)];
const make = X => {
  const {K, G, M, W, H, sg, max, sy, low, key, up, ppu} = X, R = W * (low ? .022 : .021), bar = H - R * 3.4, L = H * (low ? .80 : .70), pw = W * .478, wide = W / H > .5, vh = L * .135, noise = sampler(noiseField(128, 6, 4, 12), 128);
  /* 連三的短簾掛在字前面，從上面看會往下蓋到字：連三的字從它下面開始排 */
  const under = (vh - R * .9 + (R * 2.6 + W * .02) * X.slope) / L;
  const hemp = o => fabric({key, up, lit:[.08, .92, .06], gloss:0xbfd4ff, mat:Object.assign({roughness:.9}, o)});
  const yarn = (() => { const n = 192, [q, G] = canvas(n, n), rnd = mulberry32(5), im = G.createImageData(n, n), run1 = () => { const a = new Float32Array(n); for(let i = 0; i < n; i++) a[i] = rnd() - .5; return a; }, ry = run1(), rx = run1(); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const t = ry[y] * (.5 + noise(x / n * 2, y / n * 9)) * 1.3 + rx[x] * (.5 + noise(x / n * 9, y / n * 2)) * 1.0, j = (y * n + x) * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = t > 0 ? 255 : 0; im.data[j + 3] = Math.min(255, Math.abs(t) * 34); } G.putImageData(im, 0, 0); return q; })();
  const dye = (() => { const n = 64, [q, G] = canvas(n, n), im = G.createImageData(n, n); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const t = noise(x / n, y / n * 1.6) - .5, j = (y * n + x) * 4; im.data[j] = im.data[j + 1] = im.data[j + 2] = t > 0 ? 190 : 0; im.data[j + 3] = Math.min(255, Math.abs(t) * (t > 0 ? 130 : 260)); } G.putImageData(im, 0, 0); return q; })(), pics = [];
  /* 防染：白的邊會暈一點點。先畫半透明胖一圈的，再畫實的 */
  const paint = (kind, n) => {
    const P = board(W * .97, L, ppu, ["#1f2c47", "#787878", orm(.86, 0)]), {W:w, H:h, c} = P; const T = c;
    if(kind === "text"){
      const top = h * (n > 2 ? Math.max(.13, under + .03) : .13), room = h * .94 - top; const put = (ch, x, y, s) => { T.fillStyle = T.strokeStyle = "rgba(150,170,196,.55)"; word(T, ch, x, y, s, {sy, fat:62}); P.ink(WHITE, D => word(D, ch, x, y, s, {sy, fat:20})); };
      if(wide){ /* 靠他那一側被椅背擋掉一條，兩個字都往外讓一點，才不會貼著邊 */ const s = w * .42, e = sy * 1.16; [["連", low ? .25 : .5 + sg * .235], [NUM(n), low ? .75 : .5 - sg * .245]].forEach(([ch, x]) => { T.fillStyle = T.strokeStyle = "rgba(150,170,196,.55)"; word(T, ch, w * x, h * .49, s, {sy:e, fat:62}); P.ink(WHITE, D => word(D, ch, w * x, h * .49, s, {sy:e, fat:20})); }); P.ink(WHITE, D => { D.lineWidth = w * .014; for(const y of [.845, .875]){ D.beginPath(); D.moveTo(0, h * y); D.lineTo(w, h * y); D.stroke(); } }); }
      else { const s = Math.min(w * (.84 - Math.abs(X.shift) * 1.2), room / 1.96 / sy); put("連", w * (.5 + X.shift * .7), top + s * sy * .50, s); put(NUM(n), w * (.5 + X.shift * .7), top + s * sy * 1.54, s); }
    } else if(kind % 2){
      /* 一筒：大圓中間開一朵 */
      const r = Math.min(w * .40, h * .30), y = h * .50; P.ink(PALE, D => { D.lineWidth = r * .13; D.beginPath(); D.arc(w / 2, y, r * .93, 0, 7); D.stroke(); for(let k = 0; k < 12; k++){ D.save(); D.translate(w / 2, y); D.rotate(k * Math.PI / 6); D.beginPath(); D.ellipse(0, -r * .60, r * .115, r * .19, 0, 0, 7); D.fill(); D.restore(); } D.lineWidth = r * .07; D.beginPath(); D.arc(w / 2, y, r * .32, 0, 7); D.stroke(); D.beginPath(); D.arc(w / 2, y, r * .15, 0, 7); D.fill(); });
    } else {
      /* 索子：三支竹 */
      P.ink(PALE, D => { for(const [x, y0, y1, q] of [[.20, .16, .92, .10], [.50, .10, .86, .12], [.78, .22, .95, .09]]){ const r = w * q * .62, m = 4; for(let k = 0; k < m; k++){ const a = mix(y0, y1, k / m) * h, b = mix(y0, y1, (k + 1) / m) * h - r * .34; D.beginPath(); D.moveTo(x * w - r * .92, a); D.quadraticCurveTo(x * w - r * .66, (a + b) / 2, x * w - r * .92, b); D.lineTo(x * w + r * .92, b); D.quadraticCurveTo(x * w + r * .66, (a + b) / 2, x * w + r * .92, a); D.closePath(); D.fill(); } } });
    }
    /* 粗麻：緯線經線粗細不一（一小塊鋪滿），染料吃得深淺不一（一張小圖放大疊上去） */
    c.drawImage(dye, 0, 0, w, h); for(const D of [c, P.g]){ D.fillStyle = D.createPattern(yarn, "repeat"); D.fillRect(0, 0, w, h); }
    return P;
  };
  /* 一幅兩片：上面一成連著，下面開叉。lift＝整片往後掀起幾度（越下面掀越多）、gap＝拉開幾成（0 擠成一把） */
  const curtain = (i, kind, n) => {
    const mat = kind === "text" ? dress(K, paint(kind, n), hemp(), 2.0, 0) : pics[kind % 2] || (pics[kind % 2] = dress(K, paint(kind, n), hemp(), 2.0, 0)), g = new THREE.Group(), halves = [0, 1].map(j => { const j0 = sg > 0 ? j : 1 - j, s = {lift:0, spread:1, sway:0, ph:0, seed:i * 2.1 + j * 1.3}, cx = sg * W * (i + .5), Q = 40, ys = new Float32Array(Q + 1), zs = new Float32Array(Q + 1);
      const bend = () => { let y = 0, z = 0; for(let k = 0; k <= Q; k++){ ys[k] = y; zs[k] = z; const v = k / Q, a = s.lift * Math.pow(Math.min(1, v * 1.5), .8) + s.sway * .05 * v * Math.sin(s.ph + s.seed); y += Math.cos(a) / Q; z -= Math.sin(a) / Q; } };
      /* u 是整幅的左右，左片 0–.5、右片 .5–1。
         直排的時候字剛好騎在開叉上，叉一開，後面亮的地毯就從字中間切過去：那種擺法左片多出一小條（more）疊在右片後面，叉只在字以下張開 */
      const more = !wide && !j ? .53 : .5;
      const f = (u, v, o) => { const t = clamp(v, 0, 1) * Q, k = Math.min(Q - 1, Math.floor(t)), e = t - k, y = mix(ys[k], ys[k + 1], e), z = mix(zs[k], zs[k + 1], e), q = (u - j * .5) * 2, slit = W * .010 * (wide ? clamp((v - .1) * 1.4, 0, 1) : clamp((v - .84) * 6, 0, 1)) * (j ? 1 : -1), far = sg > 0 ? u : 1 - u, w = Math.sin(q * 7.4 + s.seed) * .55 + Math.sin(q * 13.5 + s.seed * 2.3 + v) * .32, gather = 1 - s.spread;
        o[0] = cx + sg * W * .5 * -1 + sg * W * (.015 + far * .97) * mix(1, .13, gather) + slit * s.spread; o[1] = bar - R * 2.1 - y * L + (v < 0 ? -v * L : 0); o[2] = z * L + w * W * .030 * (.3 + .9 * v) * (1 + gather) + Math.sin(u * Math.PI * 22) * W * .045 * gather + Math.abs(q - .5) * W * .012 * v - (more > .5 ? W * .012 : 0); o[3] = (.42 + .62 * clamp(w * .95 + .52, 0, 1)) * (1.10 - .22 * v) - gather * .16 * (.5 - .5 * Math.sin(u * Math.PI * 22)) - (more > .5 && u > .46 ? .30 : 0) * v; };
      const part = grid(16, 26); for(let k = 0; k < part.at.length; k += 2) part.at[k] = j * .5 + part.at[k] * more; const b = new Cloth(part, mat, f); g.add(b.mesh);
      /* 布耳：三個，套在桿子上 */
      const tabs = [.09, .25, .41].map(q => { const m = new THREE.Mesh(new THREE.TorusGeometry(R * 1.75, W * .030, 4, 20), hemp({color:0x1c2d50, vertexColors:false})); m.scale.z = .9; m.rotation.y = Math.PI / 2; m.castShadow = true; g.add(m); return [m, j * .5 + q]; }), o = [0, 0, 0, 1];
      return {s, draw(){ bend(); b.draw(); for(const [m, u] of tabs){ f(u, 0, o); m.position.set(o[0], bar - R * .55, 0); } }}; }); G.add(g); return {g, halves, mat, draw(){ halves.forEach(h => h.draw()); }};
  };
  /* 連三的短簾：柿色，白的青海波 */
  const val = i => { const g = new THREE.Group(), s = {drop:1}, cx = sg * W * (i + .5), P = board(W, vh, ppu, ["#a3301a", "#787878", orm(.86, 0)]); P.ink(WHITE, D => { D.lineWidth = P.H * .055; D.beginPath(); D.moveTo(0, P.H * .80); D.lineTo(P.W, P.H * .80); D.stroke(); }); P.weave(3, (x, y) => y === 0 ? -1 : x === 0 ? .6 : 0, .10); const b = new Cloth(grid(48, 6), dress(K, P, hemp(), 2, 0), (u, v, o) => { const w = Math.sin((u - .5 + sg * (i + .5)) * 19) * .5; o[0] = cx + (u - .5) * W; o[1] = bar - R * 1.2 - v * vh * s.drop; o[2] = R * 2.6 + W * .02 + w * W * .014 * v; o[3] = .80 + .20 * (w + .5); }); g.add(b.mesh); G.add(g); return {s, draw(){ b.draw(); }}; };
  const posts = [], beam = rod(M.brass, R * .85, 1); beam.position.y = bar; beam.visible = false; G.add(beam); for(let i = 0; i <= max; i++){ const p = post(M, R, bar + R); p.visible = false; G.add(p); posts.push(p); }
  const frame = c => { for(let i = 0; i <= max; i++){ posts[i].visible = c > 0 && i <= Math.ceil(c - .001); posts[i].position.x = sg * W * Math.min(i, c); } beam.visible = c > 0; beam.scale.y = Math.max(.001, c * W); beam.position.x = sg * c * W / 2; };
  let have = 0, cur = null; const side = [], vals = [], live = () => [...(cur ? [cur] : []), ...side];
  /* 拉開：從桿子那一頭唰一下拉過來 */
  const draw1 = (b, delay) => { b.halves.forEach(h => { h.s.spread = .02; }); b.draw(); return run(K, 420, (k, t) => { if(t >= 1) X.land(); b.halves.forEach(h => { h.s.spread = mix(.02, 1, k); h.s.lift = Math.sin(t * Math.PI) * .10; }); b.draw(); }, {delay, ease:t => 1 - Math.pow(1 - t, 3)}); };
  /* 換字：一陣風把兩片往後掀到看不見正面，換好字垂下來 */
  const lift = (b, up, delay) => Promise.all(b.halves.map((h, i) => run(K, up ? 210 : 440, k => { h.s.lift = up ? 1.15 * k : 1.15 * (1 - k); h.draw(); }, {delay:delay + (sg > 0 ? i : 1 - i) * 60, ease:up ? E.out : t => 1 - Math.pow(1 - t, 2.4)})));
  return {
    async to(n, c, first){
      const c0 = have, jobs = []; if(c > have){ have = c; if(!still()) await run(K, 240, k => frame(mix(c0, c, k))); frame(c); }
      if(X.text){ if(!cur){ cur = curtain(0, "text", n); jobs.push(draw1(cur, 0)); } else if(still()){ dress(K, paint("text", n), cur.mat, 2, 0); } else jobs.push((async () => { await lift(cur, true, 0); dress(K, paint("text", n), cur.mat, 2, 0); await lift(cur, false, 40); X.land(); })()); }
      for(let i = X.text ? 1 : 0; i < c; i++){ const q = X.text ? i - 1 : i; if(!side[q]){ side[q] = curtain(i, i, 0); jobs.push(draw1(side[q], jobs.length * 80)); await breathe(); } }
      await Promise.all(jobs); if(n > 2 && !vals.length){ for(let i = 0; i < c; i++){ const v = val(i); v.s.drop = .02; v.draw(); vals.push(v); } await run(K, 300, k => { for(const v of vals){ v.s.drop = mix(.02, 1, k); v.draw(); } }); }
      for(const b of live()) b.draw();
    },
    open(k){ for(const b of live()){ b.halves.forEach(h => { h.s.spread = mix(.02, 1, k); }); b.draw(); } for(const v of vals){ v.s.drop = Math.max(.02, k); v.draw(); } },
    breeze(k){ const a = Math.sin(k * Math.PI); for(const b of live()){ b.halves.forEach((h, i) => { h.s.sway = a; h.s.ph = k * 8 + i; }); b.draw(); } }
  };
};
export default flags(make);
