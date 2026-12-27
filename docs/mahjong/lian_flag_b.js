/* 乙 帥旗：戲台上大將的旗。一面月白綢的帥旗打橫桿挑開，四周一圈朱紅的火焰旗牙，上面一行「連莊」、底下一個斗大的數字；
   連二在旁邊張開兩支三角靠旗，連三再張開兩支，像扇子一樣從同一個銅座散開 */
import { THREE, V, E, NUM, clamp, mix, run, still, orm } from "./lian_kit.js";
import { flags } from "./lian_flags.js";
import { Cloth, Cord, grid, teeth, join, fabric, board, dress, stitch, ring, rod, lathe, cloud } from "./lian_flag_kit.js";

const GOLD = ["#eeb63c", "#e6e6e6", orm(.34, .55)];
/* 銅槍頭 */
const spear = (M, r) => { const g = new THREE.Group(); g.add(lathe([[r, 0], [r * 1.7, r * .5], [r * 1.7, r * 1.4], [r * .8, r * 2], [r * .8, r * 2.6]], M.brass)); const b = lathe([[r * .7, 0], [r * 2.0, r * 1.7], [r * 1.3, r * 3.4], [0, r * 6.2]], M.brass, 4); b.position.y = r * 2.4; b.scale.z = .38; g.add(b); return g; };
const pole = (M, r, len) => { const g = new THREE.Group(); g.add(lathe([[r * 1.15, 0], [r, len * .3], [r * .9, len]], M.black)); for(const q of [.30, .55, .985]) g.add(ring(M, r * 1.18, len * q, r * .9)); const s = spear(M, r); s.position.y = len; g.add(s); return g; };

const make = X => {
  const {K, G, M, W, H, sg, max, sy, low, key, up, ppu} = X, R = W * (low ? .020 : .022), d = sg;
  const silk = o => fabric({key, up, lit:[.12, .85, .34], gloss:0xfff2d8, mat:Object.assign({sheen:.25, sheenRoughness:.5, sheenColor:new THREE.Color(0xffe8c0)}, o)}), red = fabric({key, up, lit:[.10, 1.0, .40], gloss:0xff9a80, mat:{color:0xb3141c, roughness:.46}}), gilt = fabric({key, up, lit:[.14, .85, .5], mat:{color:0xe9a92e, roughness:.4, metalness:.35}});
  /* ---- 帥旗 ---- */
  const ph = H * .985 - R * 6.2, fw = W * .86, /* 直拿時下半截被椅子扶手擋住，旗子短一點才看得到整面 */ fh = H * (X.port && X.who ? .60 : .70), top = ph - R * 1.5, st = {yaw:0, lag:1, wave:0, ph:0, sway:0}, X0 = d * R * 2.2, Y = new Float32Array(33), Z = new Float32Array(33);
  /* 旗桿轉過來，靠桿的先到、旗尾後到：沿著旗面一格一格把方向疊上去 */
  const turn = () => { let x = 0, z = 0; for(let i = 0; i < 33; i++){ Y[i] = x; Z[i] = z; const a = st.yaw * mix(1, st.lag, i / 32); x += Math.cos(a) / 32; z += Math.sin(a) / 32; } }; turn();
  const flag = (u, v, o) => { const q = clamp(u, 0, 1) * 32, i = Math.min(31, Math.floor(q)), t = q - i, ext = u < 0 ? u : u > 1 ? u - 1 : 0, uu = clamp(u, 0, 1.1), x = mix(Y[i], Y[i + 1], t) + ext * Math.cos(st.yaw * st.lag), z = mix(Z[i], Z[i + 1], t), p = uu * 6.6 + v * 1.9 - .7, w = (Math.sin(p + st.ph) + .38 * Math.sin(uu * 13 - v * 3.2 + 2 + st.ph * 1.4)) * (.4 + .6 * uu) * Math.min(1, uu * 5), hang = .30 + .70 * clamp(v * 1.6, 0, 1);
    const amp = fw * (.052 + st.wave * .11 + st.sway * .012); o[0] = X0 + d * x * fw; o[1] = top - v * fh - fh * .035 * uu * uu * v; o[2] = z * fw + w * amp * hang + fw * .03; o[3] = (.62 + .38 * clamp(w * .75 * hang + .58, 0, 1)) * (1.08 - .16 * v); };
  const paint = n => {
    const P = board(fw, fh, ppu, ["#ece0c4", "#7a7a7a", orm(.50, 0)]), {W:w, H:h} = P, st = w * .26; for(let y = 0, r = 0; y < h + st; y += st * .60, r++) for(let x = (r % 2) * st * .5; x < w + st; x += st) P.ink(["rgba(250,243,224,.75)", "#868686", orm(.30, 0)], T => cloud(T, x, y, st * .23, r % 2, .13)); P.weave(4, (x, y) => (x + y) % 4 ? 0 : -1, .05);
    /* 靠邊一道朱紅鑲邊，壓一條金線 */
    const b = w * .055, box = (T, i, lw) => { T.lineWidth = lw; T.strokeRect(i, i, w - i * 2, h - i * 2); }; P.ink(["#a3121a", "#8a8a8a", orm(.46, 0)], T => box(T, b * .5, b)); P.ink(GOLD, T => box(T, b * 1.06, b * .22));
    const RED = {sy, fat:46, fill:["#a8121a", "#d8d8d8", orm(.55, 0)], hi:"rgba(230,90,80,.4)", line:.62}, INK = {sy, fat:56, rimFat:96, rim:GOLD, fill:["#17110f", "#c4c4c4", orm(.62, 0)], hi:"rgba(96,80,70,.22)", line:.62}, /* 自己坐莊時旗桿那一側被桌沿擋掉一條，字往外讓 */ off = X.side ? sg * .05 : X.shift * .7, mx = w * (.5 + off), room = w * (.86 - Math.abs(off) * 1.86);
    /* 旗子窄的時候「連莊」會小到看不清：改成一紅一黑兩個大字，跟萬子牌一樣的配色。
       很矮的手機上自己坐莊，旗子會變得比高還寬，疊著放字只剩一點點：那時改成左右並排 */
    if(X.small || h / w > 1.9){ const s = Math.min(room, (h - b * 4) / 2.06 / sy), y = h * (X.side || low ? .5 : .455), flat = Math.min((w - b * 4) / 2.1, (h - b * 4) / 1.08 / sy);
      if(flat > s * 1.15){ stitch(P, "連", w / 2 - flat * .52, h / 2, flat, Object.assign({step:Math.max(3, flat * .035)}, RED, {fat:52})); stitch(P, NUM(n), w / 2 + flat * .52, h / 2, flat, Object.assign({step:Math.max(3, flat * .03)}, INK)); return P; }
      stitch(P, "連", mx, y - s * sy * .51, s, Object.assign({step:Math.max(3, s * .035)}, RED, {fat:52})); stitch(P, NUM(n), mx, y + s * sy * .53, s, Object.assign({step:Math.max(3, s * .03)}, INK)); return P; }
    const hs = Math.min(w * .30, h * .20 / sy), y1 = b * 1.7 + hs * sy * .5; [["連", -1], ["莊", 1]].forEach(([ch, q]) => stitch(P, ch, w / 2 + q * hs * .62, y1, hs, Object.assign({step:Math.max(3, hs * .06)}, RED)));
    const s = Math.min(w * .80, (h - y1 - hs * sy * .5 - b * 1.6) / sy * .98), y = (y1 + hs * sy * .5 + h - b * 1.4) / 2; stitch(P, NUM(n), w / 2, y, s, Object.assign({step:Math.max(3, s * .03)}, INK)); return P;
  };
  const F = new THREE.Group(), mat = silk(); F.visible = false; G.add(F); const main = pole(M, R * 1.15, ph); F.add(main); { const foot = lathe([[0, 0], [R * 5, 0], [R * 5, R], [R * 3.4, R * 2], [R * 2, R * 4], [R * 1.3, R * 5]], M.brass, 28); F.add(foot); }
  const arm = rod(M.black, R * .62, fw * 1.04); arm.position.set(0, top + R * .3, 0); const armG = new THREE.Group(); armG.add(arm); arm.position.x = d * fw * .52 + X0; F.add(armG); const tip = lathe([[0, -R], [R * .9, -R * .5], [R * 1.2, R * .4], [0, R * 1.5]], M.brass); tip.rotation.z = -d * Math.PI / 2; tip.position.set(X0 + d * fw * 1.05, top + R * .3, 0); armG.add(tip);
  const body = new Cloth(grid(34, 26), mat, flag, {flip:d < 0, mirror:d < 0}), asp = fw / fh, ts = .095, nx = 6, ny = Math.round(nx / asp * .92), edge = new Cloth(join(teeth(ny, t => [1, t], [1, 0], ts, .5), teeth(nx, t => [t, 1], [0, 1], ts * asp, .5)), red, flag, {flip:d < 0}), hem = new Cord([...Array.from({length:40}, (_, i) => [i / 40, 1]), ...Array.from({length:40}, (_, i) => [1, 1 - i / 39])], R * .30, gilt, flag); F.add(body.mesh, edge.mesh, hem.mesh);
  const drawMain = () => { turn(); armG.rotation.y = -d * st.yaw; body.draw(); edge.draw(); hem.draw(); };
  /* ---- 三角靠旗 ---- */
  /* 每種擺法看得到的地方不一樣大，擠在同一個角度會疊成一把傘。n＝連一二三各幾支、hub＝銅座離起點幾幅、
     tip＝最裡面和最外面那支的槍頭指到哪（幾幅、幾成高）、big＝旗面多寬 */
  const fan = max < 2 ? {n:[0, 0, 0], hub:1, tip:[1, 1, 1, 1], big:.6} /* 只有一幅的地方：不插靠旗 */ : X.side && low ? {n:[0, 0, 2], hub:1.10, tip:[1.12, .95, 1.50, .74], big:.50} /* 畫面不夠寬、立在桌角前面：外面沒有多的地方，收攏一點 */ : X.side ? {n:[0, 0, 2], hub:1.10, tip:[1.10, .93, 1.66, .70], big:.60} : low ? {n:[0, 2, 4], hub:1.24, tip:[1.40, .93, 2.78, .74], big:.74} : X.who === 2 && !X.port ? {n:[0, 2, 4], hub:1.42, tip:[1.76, .93, 3.78, .62], big:.74} : X.port && X.who === 2 ? {n:[0, 1, 2], hub:2.46, tip:[2.44, 1.04, 3.02, .90], big:.66} : X.port ? {n:[0, 1, 2], hub:2.12, tip:[2.10, 1.02, 2.44, .86], big:.62} : {n:[0, 2, 3], hub:1.42, tip:[1.62, .95, 2.66, .72], big:.70};
  const wing = [], piv = V(d * W * fan.hub, H * .16, -R * 4), hub = new THREE.Group(); hub.visible = false; hub.position.copy(piv); hub.add(lathe([[0, -piv.y], [R * 6, -piv.y], [R * 6, -piv.y + R * 1.2], [R * 2, -piv.y + R * 4], [R * 1.6, -R * 3], [R * 3.4, -R * 1.4], [R * 3.4, R * 1.4], [R * 2, R * 2.6], [0, R * 2.6]], M.brass, 28)); G.add(hub);
  const tri = (k, tone) => {
    const s = {a:0, len:H * .7, lag:0, sway:0, ph:0}, fl = Math.min(H * .42, W * fan.big), g = new THREE.Group(), P = board(1, 1, 256, tone ? ["#0b4632", "#7a7a7a", orm(.50, 0)] : ["#94101a", "#7a7a7a", orm(.50, 0)]); { const w = P.W; P.weave(4, (x, y) => (x + y) % 4 ? 0 : 1, .05); const inset = (T, q, lw) => { T.lineWidth = lw * w; T.beginPath(); T.moveTo(q * w, q * w); T.lineTo((1 - q * 2.41) * w, q * w); T.lineTo(q * w, (1 - q * 2.41) * w); T.closePath(); T.stroke(); }; P.ink(["#f0dcae", "#9a9a9a", orm(.5, 0)], T => inset(T, .02, .04)); P.ink(GOLD, T => inset(T, .052, .016)); P.ink(GOLD, T => { cloud(T, w * .30, w * .27, w * .115, 0, .20); cloud(T, w * .20, w * .52, w * .07, 0, .24); cloud(T, w * .56, w * .17, w * .055, 0, .26); }); }
    /* 桿子斜著，旗子在桿子下面這一側往外撇，尾巴自己垂下去 */
    const f = (u, v, o) => { const c = Math.cos(s.a), n = Math.sin(s.a), al = s.len * .985 - v * fl * 1.36, out = u * fl, w = (Math.sin(u * 6.4 + v * 4.2 + s.ph + k) + .4 * Math.sin(u * 12 - v * 5 + k * 2)) * Math.min(1, u * 1.6); const lx = n * al + c * out, ly = c * al - n * out; o[0] = piv.x + d * (lx + u * s.lag * fl * .25); o[1] = piv.y + ly - fl * .40 * u * u; o[2] = piv.z + R * 1.4 + (4 - k) * fl * .20 + w * fl * (.115 + s.sway * .025) + Math.abs(s.lag) * u * fl * .3; o[3] = (.52 + .48 * clamp(w * .8 + .55, 0, 1)); };
    const at = [], I = [], N = 14; for(let j = 0; j <= N; j++) for(let i = 0; i <= N - j; i++) at.push(i / N, j / N); const id = (i, j) => j * (N + 1) - j * (j - 1) / 2 + i; for(let j = 0; j < N; j++) for(let i = 0; i < N - j; i++){ I.push(id(i, j), id(i, j + 1), id(i + 1, j)); if(i < N - j - 1) I.push(id(i + 1, j), id(i, j + 1), id(i + 1, j + 1)); }
    const b = new Cloth({at, I}, dress(K, P, silk(), 2.2, 1), f, {flip:d < 0}), e = new Cloth(teeth(9, t => [1 - t, t], [1.1, .62], .115, .3), tone ? red : gilt, f, {flip:d < 0}), p = pole(M, R * .72, 1); g.add(b.mesh, e.mesh, p); G.add(g); s.g = g; s.draw = () => { b.draw(); e.draw(); p.position.copy(piv); p.rotation.z = -d * s.a; p.scale.set(1, s.len, 1); p.children.forEach(q => { if(q.type === "Group") q.scale.y = 1 / s.len; }); }; return s;
  };
  /* 每一支旗桿的頭指到哪：幾支就把那一段分掉，最裡面的最高。還沒開滿就只開到一半多 */
  const aim = k => { const n = wing.length, far = n < fan.n[2] ? .68 : 1, t = n > 1 ? k / (n - 1) * far : 0, [x0, y0, x1, y1] = fan.tip, x = mix(x0, x1, t) * W - Math.abs(piv.x), y = H * mix(y0, y1, t * t) - piv.y; return [Math.atan2(x, y), Math.hypot(x, y)]; };
  let hoisted = false;
  const swing = async (n, first) => {
    const put = () => { dress(K, paint(n), mat, 2.4, 1); }; if(still()){ put(); st.yaw = 0; st.wave = 0; st.lag = 1; return drawMain(); }
    if(hoisted) await run(K, 230, k => { st.yaw = -1.42 * k; st.lag = 1 - .35 * k; st.wave = k * .6; drawMain(); }, {ease:E.in2}); put();
    await run(K, 460, (k, t) => { st.yaw = -1.42 * (1 - k); st.lag = 1 + (1 - k) * .3; st.wave = Math.sin(Math.min(1, t * 1.15) * Math.PI) * .75 + (1 - t) * .25; st.ph = (1 - k) * 5; drawMain(); }, {ease:t => 1 - Math.pow(1 - t, 2.6)}); X.land(); await run(K, 420, k => { st.wave = .12 * (1 - k); drawMain(); }); st.yaw = st.wave = 0; st.lag = 1; drawMain();
  };
  return {
    async to(n, c, first){
      const jobs = [], k0 = wing.length; F.visible = true; jobs.push(swing(n, first)); hoisted = true;
      const want = fan.n[clamp(n, 1, 3) - 1], from = wing.map(s => [s.a, s.len]); while(wing.length < want){ wing.push(tri(wing.length, wing.length % 2)); }
      if(want > k0){ hub.visible = true; const to = wing.map((_, k) => aim(k)); jobs.push(run(K, 520, (k, t) => { wing.forEach((s, i) => { const [a, l] = from[i] || [.05, Math.min(to[i][1], H * .74)]; s.a = mix(a, to[i][0], k); s.len = mix(l, to[i][1], k); s.lag = Math.sin(t * Math.PI) * .9; s.draw(); }); }, {delay:still() ? 0 : 140, ease:t => 1 - Math.pow(1 - t, 3)})); }
      await Promise.all(jobs);
    },
    open(k){ st.yaw = -1.42 * (1 - k); drawMain(); wing.forEach((s, i) => { s.a = aim(i)[0] * k; s.draw(); }); },
    breeze(k){ const a = Math.sin(k * Math.PI); st.sway = a; st.ph = a * .55; drawMain(); for(const s of wing){ s.ph = a * .6; s.sway = a; s.draw(); } }
  };
};
export default flags(make, .92);
