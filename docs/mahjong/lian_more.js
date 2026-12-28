/* 連三以後：旗子最多三面，再往上連是在帳子前面加東西。三面輪一圈升一級，所以不用讀字，看加到第幾個、什麼顏色就知道：
     連四到連六　每面旗旁邊的柱子各掛一件（這個檔的 lamp／ling／ball 三選一）
     連七到連九　紅緞一面一面換成明黃緞（lian_flag_a.js）
     連十起　　　帳楣換成大紅的，每多一次掛一面金牌，掛到九面為止
   要換掛的東西只改 MORE：lamp 燈籠（一盞一盞點亮，暗的書房裡最遠看得到）、ling 令旗（插在柱頭上）、ball 繡球披紅。
   每一件要有：go() 演進場、put(k) 收起來幾成（1＝全開）、sway(a, ph) 風吹的時候 */
import { THREE, V, E, clamp, mix, run, orm } from "./lian_kit.js";
import { Cloth, grid, teeth, fabric, board, dress, lathe, rod, tassel, cloud } from "./lian_flag_kit.js";

export const MORE = "ball";
/* 令旗插在柱頭上面，帳子要先矮一截讓出來。讓太多的話字跟著小，跟別的掛法比就輸在大小：旗桿短一點，讓不到兩成，旗尖差不多就在原本柱頭那麼高 */
export const HEAD = MORE === "ling" ? .18 : 0;
/* 連幾次加到哪：掛幾件、幾面黃緞、幾面金牌 */
export const rank = n => ({hang:clamp(n - 3, 0, 3), gold:clamp(n - 6, 0, 3), medal:clamp(n - 9, 0, 9)});

/* 掛著的東西落下來：先掉到底、繩子一繃，再左右晃兩下停住。回 [掉了幾成, 歪幾度（弧度）] */
const plumb = t => { const u = clamp((t - .34) / .66, 0, 1), d = t < .34 ? Math.pow(t / .34, 2) : 1 + .07 * Math.sin(u * 9.4) * Math.pow(1 - u, 3); return [d, t < .34 ? .10 * (t / .34) : (.10 * Math.cos(u * 8.6) + .16 * Math.sin(u * 8.6)) * Math.pow(1 - u, 2)]; };
const paint = (m, k) => { const g = m.geometry, n = g.attributes.position.count, C = new Float32Array(n * 3); for(let i = 0; i < n; i++) C.fill(k ? k(i, g.attributes.position) : 1, i * 3, i * 3 + 3); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); return m; };

/* D＝帳子的尺寸與料子：{R 柱粗, bar 橫桿多高, vh 帳楣多高, out 帳楣往前多少, thread 金線, jade 玉, silk(lit, gloss) 緞, GOLD, lit() 重畫布} */
export function more(X, D){
  const {K, G, M, W, H, sg} = X, {R, bar, vh, out, thread, jade, silk, GOLD} = D, red = fabric({key:X.key, up:X.up, lit:[.16, .85, .5], mat:{color:0xc0121c, roughness:.40, metalness:.35}}), front = R * 1.35 + out;
  /* 第 p 支柱子前面。最外面兩支往裡站一點，才不會掛到畫面外、碰到他的頭 */
  const at = (p, r) => sg * (W * p + (p ? p === X.max ? -r * .55 : 0 : r * .55));
  /* 燈照在緞子上：每一盞在哪、多亮。布的明暗自己來問 */
  const lamps = [], shine = (x, y) => { let s = 0; for(const l of lamps) if(l.k){ const a = (x - l.x) / l.r, b = (y - l.y) / l.r, d = a * a + b * b * .7; if(d < 9) s += l.k * Math.exp(-d * .5); } return s; };

  /* ---- 燈籠 ---- 紙燈：十六根骨、上下一圈紅、中間最亮。跟帳子用同一種料子的開關，第一次掛出來不用重編著色器 */
  const lamp = (p, lv) => {
    const r = Math.max(W * .155, 5.5 / X.dot), h = r * 1.72, cord = vh * .95 + lv * (h + r * 1.5), P = board(1, .34, 420, ["#ffb648", "#808080", orm(.62, 0)]), {W:w, H:q} = P;
    const glow = P.c.createLinearGradient(0, 0, 0, q); [[0, "#e0701a"], [.22, "#ffc23e"], [.5, "#fff0a0"], [.78, "#ffc23e"], [1, "#e0701a"]].forEach(c => glow.addColorStop(...c)); P.c.fillStyle = glow; P.c.fillRect(0, 0, w, q);
    for(let i = 0; i < 16; i++) P.ink(["rgba(150,60,10,.55)", "#d8d8d8", null], T => T.fillRect((i + .5) / 16 * w - w * .003, 0, w * .006, q)); for(const y of [0, .86]) P.ink(["#a5121a", "#a0a0a0", orm(.45, 0)], T => T.fillRect(0, y * q, w, q * .14)); for(const y of [.14, .845]) P.ink(GOLD, T => T.fillRect(0, y * q, w, q * .022)); for(let i = 0; i < 8; i++) P.ink(["#b3161d", "#b0b0b0", null], T => cloud(T, (i + .5) / 8 * w, q * .54, w * .026, i % 2, .22));
    const g = new THREE.Group(), tilt = new THREE.Group(), body = new THREE.Group(), pts = []; for(let i = 0; i <= 14; i++){ const t = i / 14; pts.push([r * (.44 + .56 * Math.pow(Math.sin(Math.PI * t), .62)), -h * (1 - t)]); }
    const mat = dress(K, P, silk([.10, .30, .25], 0xffe0a0), 2.2, 1), paper = paint(lathe(pts, mat, 32)), cap = lathe([[0, -r * .02], [r * .52, -r * .02], [r * .52, r * .10], [r * .34, r * .20], [r * .10, r * .24], [0, r * .24]], M.brass, 24), cup = lathe([[0, -r * .14], [r * .30, -r * .14], [r * .50, -r * .02], [r * .50, r * .04], [0, r * .04]], M.brass, 24), tail = tassel(thread, jade, r * 1.5, r * .30), string = paint(rod(thread, R * .20, 1)); paper.castShadow = false;
    string.rotation.z = 0; body.add(paper, cap, cup, tail); tilt.add(string, body); g.add(tilt); g.position.set(at(p, r), bar - R * .4, front + r * .55); G.add(g);
    const L = {x:g.position.x, y:g.position.y - cord - h * .5, r:W * .30, k:0}, st = {d:1, a:0, k:1, o:1}; lamps.push(L);
    /* 紙燈籠收著的時候是扁的一疊：往下掉的同時一節一節拉開（o） */
    const draw = () => { const c = cord * st.d, q = h * st.o; paper.scale.y = st.o; cup.position.y = -q; tail.position.y = -q - r * .10; body.scale.setScalar(Math.min(1, .35 + st.o * 1.6)); body.position.y = -c; string.position.y = -c / 2; string.scale.y = Math.max(.001, c - r * .2); tilt.rotation.z = st.a; mat.userData.u.lit.value.set(mix(.06, .8, st.k), mix(.26, .8, st.k), .3) /* 紙要偏黃，亮起來才是燈色：原本偏橘，一亮就洗成粉桃色 */; L.k = Math.max(0, st.k) * .95; };
    draw(); return {go:delay => { st.d = .02; st.k = 0; g.visible = false; draw(); return run(K, 1000, (_, t) => { g.visible = true; [st.d, st.a] = plumb(t); st.o = mix(.06, 1, E.out(clamp(t / .40, 0, 1))); const u = clamp((t - .42) / .20, 0, 1), v = clamp((t - .62) / .30, 0, 1); st.k = u < 1 ? 1.30 * u * u : 1.30 - .30 * E.io(v); draw(); D.lit(); }, {delay, ease:E.lin}); }, put(k){ g.visible = k > .06; g.scale.setScalar(Math.max(.01, k)); L.k = .95 * k; }, sway(a, ph){ st.a = a * .05 * Math.sin(ph + p); draw(); }};
  };

  /* ---- 令旗 ---- 五營的旗色：青、白、黃。從柱子後面抽起來，甩一下站定。旗面往他那邊飄：往外飄的話，最外面那支會伸到右上角三顆鈕底下、直拿時躲到隔壁的頭後面 */
  const ling = (p, lv, id) => {
    const [base, edge] = [["#12604a", "#f0c860"], ["#e8e2d0", "#b3161d"], ["#d89a1a", "#a5121a"]][id], len = H * .195, fw = Math.min(W * .54, H * .17), fh = fw * .92, P = board(1, 1, 240, [base, "#7a7a7a", orm(.42, 0)]), w = P.W, N = 12, I = [], pt = []; P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .05); P.ink(GOLD, T => { cloud(T, w * .30, w * .40, w * .15, 0, .18); T.lineWidth = w * .035; T.beginPath(); T.moveTo(w * .05, w * .05); T.lineTo(w * .88, w * .5); T.lineTo(w * .05, w * .95); T.closePath(); T.stroke(); });
    for(let j = 0; j <= N; j++) for(let i = 0; i <= 6; i++){ const u = j / N, v = .5 + (i / 6 - .5) * (1 - u); pt.push(u, v); } for(let j = 0; j < N; j++) for(let i = 0; i < 6; i++){ const a = j * 7 + i; I.push(a, a + 1, a + 7, a + 1, a + 8, a + 7); }
    const st = {a:0, up:1, w:0, ph:0}, g = new THREE.Group(), lean = sg * (.10 + .03 * p), foot = V(at(p, W * .1), bar + R * 1.4 + lv * H * .05, -R * 2.4), pole = rod(M.brass, R * .42, 1), tip = lathe([[0, 0], [R * .7, R * .5], [R * .55, R * 1.2], [R * 1.05, R * 2.2], [0, R * 6]], M.brass, 16);
    const f = (u, v, o) => { const s = Math.sin(lean + st.a), c = Math.cos(lean + st.a), al = len * st.up - R * 1.4 - v * fh, q = -u * fw * sg, z = (Math.sin(u * 5.2 - st.ph) * .5 + Math.sin(u * 10 + v * 3 - st.ph * 1.6) * .22) * u * fw * (.16 + st.w * .30); o[0] = foot.x + s * al + c * q; o[1] = foot.y + c * al - s * q - u * u * fh * .10; o[2] = foot.z + R * .6 + z; o[3] = .62 + .38 * clamp(Math.sin(u * 5.2 - st.ph) * .9 + .5, 0, 1); };
    const hem = fabric({key:X.key, up:X.up, lit:[.16, .85, .5], mat:{color:edge, roughness:.42, metalness:.35}}), body = new Cloth({at:pt, I}, dress(K, P, silk([.06, .75, .5], 0xfff0c0), 2.2, 1), f, {flip:sg > 0}), rim = [0, 1].map(k => new Cloth(teeth(7, t => [t * .96, k ? 1 - t * .48 : t * .48], [.02, k ? 1 : -1], .11, .4), hem, f, {flip:sg > 0})); g.add(body.mesh, rim[0].mesh, rim[1].mesh, pole, tip); G.add(g);
    const draw = () => { body.draw(); rim.forEach(x => x.draw()); const a = lean + st.a, L = len * st.up; pole.rotation.z = tip.rotation.z = -a; pole.scale.y = Math.max(.001, L); pole.position.set(foot.x + Math.sin(a) * L / 2, foot.y + Math.cos(a) * L / 2, foot.z); tip.position.set(foot.x + Math.sin(a) * L, foot.y + Math.cos(a) * L, foot.z); };
    draw(); return {go:delay => { g.visible = false; return run(K, 1000, (_, t) => { g.visible = true; const u = clamp(t / .36, 0, 1), q = clamp((t - .30) / .70, 0, 1); st.up = mix(.12, 1, E.out(u)); st.a = -sg * .20 * Math.cos(q * 10) * Math.pow(1 - q, 2.2) * u; st.w = Math.pow(1 - q, 1.6); st.ph = 9 * E.out(q); draw(); }, {delay, ease:E.lin}); }, put(k){ g.visible = k > .06; st.up = Math.max(.05, k); draw(); }, sway(a, ph){ st.w = a * .35; st.ph = 9 + a * Math.sin(ph * .5) * 1.2; draw(); }};
  };

  /* ---- 繡球披紅 ---- 一球一段紅綵，從前一支柱子拉過來 */
  const ball = (p, lv) => {
    const r = Math.max(W * .135, 6 / X.dot), x1 = at(p, r), x0 = p ? at(p - 1, r) : x1, y = bar - vh * .30 - lv * r * 2.2, z = front + r * .5, st = {k:1, s:1, d:1, ph:0, a:0}, g = new THREE.Group(), pom = new THREE.Group();
    const S = new THREE.SphereGeometry(r, 40, 28), A = S.attributes.position, C = new Float32Array(A.count * 3), v = V(); for(let i = 0; i < A.count; i++){ v.fromBufferAttribute(A, i).normalize(); const a = Math.atan2(v.x, v.z), b = Math.asin(clamp(v.y, -1, 1)), q = Math.pow(Math.abs(Math.sin(a * 5 + Math.sin(b * 6) * .8) * Math.cos(b * 5)), .6); v.multiplyScalar(r * (.86 + .20 * q)); A.setXYZ(i, v.x, v.y, v.z); C.fill(.35 + .75 * q, i * 3, i * 3 + 3); } S.setAttribute("color", new THREE.BufferAttribute(C, 3)); S.computeVertexNormals(); const orb = new THREE.Mesh(S, red); orb.castShadow = true; const knot = lathe([[0, -r * .1], [r * .24, 0], [r * .24, r * .06], [0, r * .16]], M.brass, 20); knot.rotation.x = Math.PI / 2; knot.position.z = r * .98; pom.add(orb, knot); pom.position.set(x1, y, z); g.add(pom);
    /* 紅綵：中間垂下去的一段布，自己有三道褶 */
    const swag = x0 === x1 ? null : new Cloth(grid(26, 6), red, (u, v, o) => { const q = u * st.k, s = 4 * q * (1 - q), h = vh * (.34 + .52 * s); o[0] = mix(x0, x1, q); o[1] = bar + R * .6 - s * vh * .50 - v * h; o[2] = front + r * .12 + Math.sin(v * 9.4 + .6) * vh * .10 + s * vh * .10; o[3] = .50 + .55 * clamp(Math.sin(v * 9.4 + .6) * .8 + .45, 0, 1); }, {flip:sg < 0});
    const tails = [-1, 1].map(d => new Cloth(grid(4, 16), red, (u, v, o) => { const l = H * (d > 0 ? .30 : .24) * v * st.d; o[0] = x1 + d * r * (.30 + .30 * v) + (u - .5) * r * .62 + Math.sin(v * 5 + st.ph) * r * .10 * (1 + st.a * 2) + st.a * r * v; o[1] = y - r * .5 - l - (u - .5) * d * r * .5 * (v > .93 ? 1 : 0); o[2] = z - r * .2 + Math.sin(v * 7 + d + st.ph) * r * .12; o[3] = .62 + .38 * Math.cos((u - .5) * 3 + Math.sin(v * 7 + d)); })); for(const c of [swag, ...tails]) if(c) g.add(c.mesh); G.add(g);
    const draw = () => { for(const c of [swag, ...tails]) if(c) c.draw(); for(const c of tails) c.mesh.visible = st.s > .3; pom.scale.setScalar(Math.max(.01, st.s)); pom.rotation.z = st.a; };
    draw(); return {go:delay => { g.visible = false; return run(K, 1000, (_, t) => { g.visible = true; st.k = Math.max(.02, E.io(clamp(t / .42, 0, 1))); const q = clamp((t - .36) / .26, 0, 1), u = clamp((t - .50) / .50, 0, 1); st.s = q < 1 ? 1.12 * E.out(q) : 1 + .12 * Math.pow(1 - clamp((t - .62) / .2, 0, 1), 2); st.d = .04 + .96 * E.out(clamp((t - .44) / .34, 0, 1)); st.a = .22 * Math.sin(u * 9.4) * Math.pow(1 - u, 2); draw(); }, {delay, ease:E.lin}); }, put(k){ g.visible = k > .06; g.scale.setScalar(Math.max(.01, k)); g.position.y = (1 - k) * bar; }, sway(a, ph){ st.a = a * .05 * Math.sin(ph); st.ph = a * Math.sin(ph) * .6; draw(); }};
  };

  /* ---- 金牌 ---- 廟裡信徒謝神掛的那種，一面一面別在大紅帳楣上，下面一撮紅穗。
     湊過來、按上去、穗子晃三下。掛在帳楣下面的話會蓋到題字 */
  const medal = x => {
    const r = Math.max(vh * .36, 3 / X.dot), g = new THREE.Group(), disc = paint(lathe([[0, 0], [r, 0], [r, r * .20], [r * .88, r * .26], [r * .80, r * .10], [r * .62, r * .10], [r * .54, r * .18], [r * .30, r * .16], [r * .24, r * .30], [0, r * .34]], thread, 30), (i, p) => { const q = Math.hypot(p.getX(i), p.getZ(i)) / r; return q > .78 ? 1.25 : q > .58 ? .62 : 1.05; }), tail = tassel(red, null, r * 1.7, r * .42), st = {k:1, a:0, s:1}, z = front + W * .045 + r * .12;
    disc.rotation.x = Math.PI / 2; tail.position.y = -r * .8; g.add(disc, tail); G.add(g);
    const draw = () => { const k = 1 - st.k; g.position.set(x, bar + R * 1.05 + R * 1.6 - vh * .46 + k * r * .8, z + k * r * 7); g.scale.setScalar((1 + k * .5) * st.s); g.rotation.x = k * .5; tail.rotation.z = st.a; };
    draw(); return {go:delay => { g.visible = false; return run(K, 760, (_, t) => { g.visible = true; const u = clamp((t - .42) / .58, 0, 1); st.s = Math.max(.02, E.out(clamp(t / .18, 0, 1))); st.k = Math.pow(clamp(t / .42, 0, 1), 1.8); st.a = .5 * Math.sin(u * 10) * Math.pow(1 - u, 2); draw(); }, {delay, ease:E.lin}); }, put(k){ g.visible = k > .06; g.scale.setScalar(Math.max(.01, k)); }, sway(a, ph){ st.a = a * .12 * Math.sin(ph * 1.3 + x); draw(); }};
  };
  return {shine, hang:{lamp, ling, ball}[MORE], medal};
}
