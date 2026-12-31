/* 書房的樣子（桌椅以外）。11 的 buildRoom 把房間拼好，這支接著把看得到的東西換成細的：地板、護牆板、書櫃和書、壁爐、窗。
   stage11.js 是抄來的不能改，所以在這裡對做好的房間動手（先例：rug.js 的 squareRug）。

   三件事是整間房共用的規矩：
   一、背景永遠比桌子暗。mood() 在每一種材質最後乘一道暗：離桌子越遠、越靠近天花板越沉。燈照到太近的地方（爐框、火前面的地板）先壓，不准燒白。
   二、細節用形狀做，不用貼圖。線板、倒角、書櫃的格子是真的有厚度，燈從哪邊來都對；一面牆上同一種材質的併成一塊，畫一次就好，比原本一片一片畫還省（為什麼一面牆一塊：flank）。
   三、房間會跟著座位轉，四面牆都會當背景：書櫃、壁爐、掛畫、窗，每一面都要有東西看，也都不准搶。

   ⚠️ 房間裡這幾樣別的檔會照長相去找，換了要留著：地板（grab_disc.js：第一塊躺平的 PlaneGeometry，往外會再接同一塊，所以木板的貼圖一定要整數倍）、
   前牆的踢腳板（同一支：從上面看的時候收掉，前牆的窗和護牆板都掛在它底下，一起收）、四面牆（grab_base.js：照大小找那四片 PlaneGeometry，往上再接兩段）、立燈（room_scene.js、grab_disc.js）。 */
import * as THREE from "three";
import { mulberry32, noiseField, sampler, TABLE_H } from "./stage11.js";
const F = -TABLE_H, RX = 14, ZB = -13, ZF = 14, TOP = 8.7, Q = Math.PI / 2;      /* 地板多高、三面牆在哪、天花板多高：照 buildRoom */
const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
const lin = c => new THREE.Color(c);

/* ================= 貼圖 ================= */
/* 木紋：年輪切開是一條一條順著木板走的細線，間距不一、慢慢飄；粗的深淺另外疊一層。上下左右都接得起來，木板隨便從哪裡裁都對。
   原本那張一公尺只有兩三圈，拉到地板上每一圈有手掌寬，看起來像水波 */
function woodSheet(W, H){
  const [c, g] = cv(W, H), im = g.createImageData(W, H), d = new Uint32Array(im.data.buffer), rnd = mulberry32(12), N = 1024, line = new Float32Array(N), low = noiseField(64, 3, 3, 8), sm = sampler(low, 64);
  let v = .5; for(let i = 0; i < N; i++){ v = v * .55 + rnd() * .45; line[i] = v; } for(let i = 0; i < 24; i++){ const k = i / 24; line[N - 24 + i] = line[N - 24 + i] * (1 - k) + line[i] * k; }      /* 頭尾接起來 */
  const A = [46, 27, 15], B = [114, 73, 43], ramp = new Uint32Array(256); for(let i = 0; i < 256; i++){ const k = i / 255; ramp[i] = 255 << 24 | (A[2] + (B[2] - A[2]) * k) << 16 | (A[1] + (B[1] - A[1]) * k) << 8 | (A[0] + (B[0] - A[0]) * k); }
  const step = 8, nx = W / step, ny = H / step, warp = new Float32Array((nx + 1) * (ny + 1)), tone = new Float32Array((nx + 1) * (ny + 1));
  for(let y = 0; y <= ny; y++) for(let x = 0; x <= nx; x++){ const i = y * (nx + 1) + x, u = x / nx, w = y / ny; warp[i] = (sm(u, w * 2) - .5) * 210 + (sm(u * 3 + .3, w * 5) - .5) * 26; tone[i] = (sm(u + .5, w * 4 + .2) - .5) * .5; }
  const pr = new Int32Array(4096); for(let i = 0; i < 4096; i++) pr[i] = (rnd() - .5) * 26;
  for(let y = 0; y < H; y++){ const fy = y / step, y0 = fy | 0, ty = fy - y0, base = y * (N / H); let run = 0, dark = 0;
    for(let x = 0; x < W; x++){ const fx = x / step, x0 = fx | 0, tx = fx - x0, i = y0 * (nx + 1) + x0, j = i + nx + 1, a = (1 - tx) * (1 - ty), b = tx * (1 - ty), e = (1 - tx) * ty, f = tx * ty;
      const p = base + warp[i] * a + warp[i + 1] * b + warp[j] * e + warp[j + 1] * f, q = p | 0, t = p - q, k = line[q & 1023] * (1 - t) + line[(q + 1) & 1023] * t;
      if(run-- <= 0){ run = 14 + (pr[(x * 7 + y * 131) & 4095] & 31); dark = pr[(x * 13 + y * 57) & 4095]; }      /* 木孔：一小段一小段的深淺 */
      let o = (.42 + (k - .5) * .95 + tone[i] * a + tone[i + 1] * b + tone[j] * e + tone[j + 1] * f) * 255 + dark; d[y * W + x] = ramp[o < 0 ? 0 : o > 255 ? 255 : o | 0]; } }
  g.putImageData(im, 0, 0); return c;
}
/* 地板：一塊一塊從木紋上裁，長短錯開，每塊深淺、冷暖差一點；板縫是一條暗、旁邊一絲亮（木板的邊有倒角）。畫 14×13.5，正好四張鋪滿 */
function planks(wood, W, rows, ph){
  const H = rows * ph, [c, g] = cv(W, H), rnd = mulberry32(9), k = W / 14, sk = wood.width / 5;
  for(let r = 0; r < rows; r++){ const y = r * ph; let x = -rnd() * 4 * k; const cuts = [];
    while(x < W){ let w = (3.2 + rnd() * 3.4) * k; if(W - x - w < 1.4 * k) w = W - x; const sw = Math.min(wood.width, w / k * sk), sx = rnd() * (wood.width - sw), sy = rnd() * (wood.height - 126 * wood.height / 512); cuts.push([x, w]);
      g.save(); if(rnd() < .5){ g.translate(0, y * 2 + ph); g.scale(1, -1); } g.drawImage(wood, sx, sy, sw, 126 * wood.height / 512, x, y, w, ph); g.restore();
      const t = rnd(); g.fillStyle = t < .55 ? `rgba(8,4,2,${.06 + rnd() * .30})` : t < .8 ? `rgba(150,96,52,${.05 + rnd() * .13})` : `rgba(74,60,44,${.10 + rnd() * .14})`; g.fillRect(x, y, w, ph); x += w; }
    g.fillStyle = "rgba(255,214,160,.10)"; g.fillRect(0, y + 1.5 * ph / 48, W, 1.6 * ph / 48); g.fillStyle = "rgba(0,0,0,.20)"; g.fillRect(0, y + ph - 4 * ph / 48, W, 3 * ph / 48); g.fillStyle = "rgba(4,2,1,.86)"; g.fillRect(0, y + ph - 1.5 * ph / 48, W, 2.4 * ph / 48);
    for(const [a] of cuts){ const e = 1.4 * W / 2048; if(a > 0){ g.fillStyle = "rgba(4,2,1,.82)"; g.fillRect(a - e, y, e * 1.6, ph); g.fillStyle = "rgba(255,214,160,.08)"; g.fillRect(a + e * .6, y, e * 1.4, ph); } } }
  return c;
}
/* 石頭、磚、樹皮、布共用的一張：亂的顆粒，中間調。顏色由頂點給 */
function gritSheet(N){
  const [c, g] = cv(N, N), im = g.createImageData(N, N), f = noiseField(N, 6, 4, 31), rnd = mulberry32(6); f.forEach((v, i) => { const x = 206 + (v - .5) * 120 + (rnd() - .5) * 34; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = x; im.data[i * 4 + 3] = 255; }); g.putImageData(im, 0, 0); return c;
}
/* 書背三十種：紅＝皮面的明暗，綠＝燙金，藍＝紙。顏色由每本書自己給，燙金不跟著染。最右邊那一直條上面是封面、下面是書口 */
const COLS = 16, CW = 64, CH = 256;
function spines(){
  const [c, g] = cv(COLS * CW, CH * 2), rnd = mulberry32(27), G = a => `rgba(120,255,0,${a})`, L = v => `rgb(${v | 0},0,0)`; g.fillStyle = L(200); g.fillRect(0, 0, COLS * CW, CH * 2);
  for(let n = 0; n < COLS * 2; n++){
    const x = n % COLS * CW, y = (n / COLS | 0) * CH, W = CW, H = CH;
    if(n % COLS === COLS - 1){ if(y){ g.fillStyle = L(170); g.fillRect(x, y, W, H); g.fillStyle = "rgb(150,0,190)"; g.fillRect(x + 7, y + 10, W - 14, H); for(let i = 9; i < W - 8; i += 2){ g.fillStyle = `rgba(60,0,40,${rnd() * .7})`; g.fillRect(x + i, y + 10, 1, H); } } else { g.fillStyle = L(196); g.fillRect(x, y, W, H); } continue; }
    /* 書背是圓的：兩邊沉、中間亮；上下有磨白的邊 */
    const s = g.createLinearGradient(x, 0, x + W, 0); s.addColorStop(0, L(66)); s.addColorStop(.16, L(172)); s.addColorStop(.46, L(228)); s.addColorStop(.84, L(168)); s.addColorStop(1, L(58)); g.fillStyle = s; g.fillRect(x, y, W, H);
    for(let i = 0; i < 26; i++){ g.fillStyle = rnd() < .5 ? "rgba(255,0,0,.10)" : "rgba(0,0,0,.12)"; g.fillRect(x + rnd() * W, y + rnd() * H, 2 + rnd() * 14, 1 + rnd() * 5); }
    const a = 9, w = W - 18, kind = n % 5, rule = (yy, h, o) => { g.fillStyle = G(o || .85); g.fillRect(x + a - 5, y + yy, w + 10, h); }, words = (y0, y1, z, o) => { for(let yy = y0; yy < y1; yy += z + 4){ const ww = w * (.35 + rnd() * .6); let xx = x + (W - ww) / 2; const end = xx + ww; g.fillStyle = o; while(xx < end){ const l = 2 + rnd() * 5; g.fillRect(xx, y + yy, Math.min(l, end - xx), z); xx += l + 1.6; } } };
    if(kind === 0){ /* 竹節：五道凸起的線圈，每道上下夾金線，第二格是書名 */ for(const p of [.13, .30, .47, .64, .81]){ const yy = p * H; g.fillStyle = "rgba(0,0,0,.55)"; g.fillRect(x, y + yy + 5, W, 4); g.fillStyle = "rgba(255,0,0,.55)"; g.fillRect(x, y + yy - 2, W, 4); rule(yy - 7, 1.6, .7); rule(yy + 11, 1.6, .7); } words(.345 * H, .44 * H, 5, G(.95)); words(.70 * H, .74 * H, 5, G(.8)); g.fillStyle = G(.7); for(const p of [.215, .555]){ g.beginPath(); g.arc(x + W / 2, y + p * H, 5, 0, 7); g.fill(); } }
    else if(kind === 1){ /* 一塊深色的標題皮 */ g.fillStyle = "rgba(0,0,0,.52)"; g.fillRect(x + 3, y + .16 * H, W - 6, .20 * H); rule(.16 * H, 2); rule(.36 * H - 2, 2); words(.195 * H, .32 * H, 6, G(1)); rule(.07 * H, 1.6, .6); rule(.90 * H, 2, .7); rule(.93 * H, 1.4, .6); words(.80 * H, .84 * H, 4, G(.7)); }
    else if(kind === 2){ /* 貼紙條的線裝、布面：直的書名 */ const pw = 20; g.fillStyle = "rgb(190,0,205)"; g.fillRect(x + (W - pw) / 2, y + .10 * H, pw, .42 * H); g.fillStyle = "rgba(20,0,10,.85)"; for(let i = 0, m = 4 + (rnd() * 3 | 0); i < m; i++){ const yy = y + (.13 + i * .37 / m) * H, z = 10; for(let j = 0; j < 4; j++){ g.fillRect(x + W / 2 - z / 2 + rnd() * 2, yy + j * 3.2, z * (.6 + rnd() * .4), 1.4); } g.fillRect(x + W / 2 - 1, yy - 1, 1.6, 12); } }
    else if(kind === 3){ /* 布面精裝：只有上下兩道線和書名 */ rule(.06 * H, 2.4, .8); rule(.085 * H, 1.2, .7); rule(.925 * H, 2.4, .8); words(.14 * H, .27 * H, 7, G(.95)); if(rnd() < .6) words(.86 * H, .89 * H, 4, G(.75)); }
    else { /* 素的舊書：只剩一行磨掉的字 */ words(.2 * H, .30 * H, 5, G(.34)); g.fillStyle = "rgba(0,0,0,.30)"; g.fillRect(x, y + .04 * H, W, 2); g.fillRect(x, y + .95 * H, W, 2); }
    /* 站在書架上：腳邊沾灰、最下面一截在前面那條木沿的影子裡，上面在上一層的影子裡 */
    const t = g.createLinearGradient(0, y, 0, y + H); t.addColorStop(0, "rgba(0,0,0,.42)"); t.addColorStop(.18, "rgba(0,0,0,.05)"); t.addColorStop(.86, "rgba(0,0,0,0)"); t.addColorStop(1, "rgba(0,0,0,.40)"); g.fillStyle = t; g.fillRect(x, y, W, H);
  }
  return c;
}
/* 窗外：半夜的巷子。對面樓只剩輪廓，四五戶還亮著。沒有月亮沒有星星，玻璃上也不畫反光：畫過一團屋裡的燈，看起來就是月亮。
   ⚠️ 這幾個顏色看起來偏灰偏亮是故意的：色調曲線會把暗處最弱的顏色扣掉，照肉眼想要的深藍直接給，畫面上會變成一塊寶藍 */
function night(){
  const W = 256, H = 336, [c, g] = cv(W, H), rnd = mulberry32(19), s = g.createLinearGradient(0, 0, 0, H); s.addColorStop(0, "#2a2c31"); s.addColorStop(.62, "#383c45"); s.addColorStop(1, "#40444c"); g.fillStyle = s; g.fillRect(0, 0, W, H);
  const roof = (y, col, st) => { g.fillStyle = col; let x = -10; while(x < W){ const w = 26 + rnd() * 44, h = y + (rnd() - .5) * st; g.fillRect(x, h, w + 1, H); if(rnd() < .5) g.fillRect(x + w * .3, h - 9, 11, 10); x += w; } };
  roof(178, "#303339", 46); roof(222, "#292b2f", 34);
  for(const [x, y, w, h, col] of [[54, 214, 9, 11, "#a07c50"], [66, 214, 9, 11, "#8a6e4c"], [172, 244, 10, 12, "#aa8456"], [206, 206, 8, 10, "#746450"], [112, 282, 9, 11, "#8c6f4a"]]){ g.shadowColor = "rgba(170,120,70,.7)"; g.shadowBlur = 7; g.fillStyle = col; g.fillRect(x, y, w, h); g.shadowBlur = 0; g.fillStyle = "rgba(38,38,40,.55)"; g.fillRect(x + w / 2 - .5, y, 1, h); }
  g.fillStyle = "#242527"; for(let i = 0; i < 150; i++){ const a = rnd() * 6.3, r = Math.sqrt(rnd()); g.beginPath(); g.ellipse(238 + Math.cos(a) * r * 52, 206 + Math.sin(a) * r * 70, 3 + rnd() * 5, 2 + rnd() * 3, a, 0, 7); g.fill(); } g.fillRect(234, 230, 7, 110); g.lineWidth = 3; g.strokeStyle = "#242527"; for(const [x, y] of [[206, 190], [222, 160], [254, 176]]){ g.beginPath(); g.moveTo(237, 262); g.quadraticCurveTo((x + 237) / 2, 220, x, y); g.stroke(); }
  return c;
}
/* 牆上那張油畫：傍晚的山和水。先鋪底、山是一整片，筆觸順著底色輕輕疊上去；只有筆觸沒有底，遠看是一堆碎屑 */
function canvas(){
  const W = 512, H = 384, [c, g] = cv(W, H), rnd = mulberry32(3), f = sampler(noiseField(64, 3, 3, 5), 64), rgb = (a, d) => `rgb(${a.map(v => v + (rnd() - .5) * d | 0).join()})`;
  const far = u => .46 - (f(u * .8, .2) - .42) * .42, near = u => .60 - (f(u * 1.2 + .4, .7) - .46) * .34, b = g.createLinearGradient(0, 0, 0, H); for(const [k, col] of [[0, "#454852"], [.40, "#9a7e5e"], [.60, "#8a7258"], [.64, "#5a5244"], [1, "#2a2824"]]) b.addColorStop(k, col); g.fillStyle = b; g.fillRect(0, 0, W, H);
  const hill = (h, y1, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(0, y1 * H); for(let x = 0; x <= W; x += 6) g.lineTo(x, h(x / W) * H); g.lineTo(W, y1 * H); g.fill(); }; hill(far, .64, "#5e5a52"); hill(near, .66, "#37362c");
  g.lineCap = "round"; for(let i = 0; i < 900; i++){ const x = rnd() * W, y = rnd() * H, u = x / W, k = y / H, F1 = far(u), N1 = near(u), slope = h => Math.atan2((h(u + .02) - h(u - .02)) * H, .04 * W); let col, a = 0, l = 14 + rnd() * 26, w = 3 + rnd() * 6;
    if(k > .65){ const lit = Math.max(0, 1 - Math.abs(u - .56) / (.05 + (k - .65) * .4)); col = rgb([44 + lit * 84, 42 + lit * 62, 37 + lit * 34], 14); w *= .6; } else if(k > N1 + .015){ col = rgb([50, 49, 38], 16); a = slope(near); l *= .6; } else if(k > F1 + .015 && k < N1 - .02){ col = rgb([92, 86, 76], 16); a = slope(far); l *= .6; } else if(k < F1 - .02){ const q = Math.min(1, k / .42); col = rgb([72 + q * 86, 74 + q * 54, 82 + q * 12], 16); a = .08; } else continue;
    g.strokeStyle = col; g.globalAlpha = .34; g.lineWidth = w; g.beginPath(); g.moveTo(x - Math.cos(a) * l / 2, y - Math.sin(a) * l / 2); g.lineTo(x + Math.cos(a) * l / 2, y + Math.sin(a) * l / 2); g.stroke(); }
  g.globalAlpha = 1; return c;
}

/* ================= 材質 ================= */
/* 暗的規矩寫在這裡，一支程式整間房共用（顯示卡只要編一次）。y＝離桌面多高；離桌心越遠越沉，天花板那頭幾乎看不見。
   hot：太靠近火、壁燈的地方，照度超過一個門檻就壓平（壓的是光，不是顏色，石頭跟石頭之間的深淺還在）。
   顏色先擋在零以上：深淺畫在頂點上，零件只蓋到這個畫素一角的時候，顯示卡拿畫素正中央的那一份，在零件外面，往外推可以推成負的。負的顏色過了色調曲線變成全白，木柴和書緣上就冒出一粒白點。
   最後往暖灰收一成多：這張桌子的色調曲線（Neutral）會把暗處最弱的那個顏色扣掉，深綠、深藍在暗處會變成很純的綠和藍，書架就成了一排色塊 */
const LIB = [["#include <common>", "#include <common>\nvarying vec3 vRoom;"]];
function mood(m, more){
  m.customProgramCacheKey = () => "room" + (more ? more.key : ""); m.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace(...LIB[0]).replace("#include <project_vertex>", `#include <project_vertex>
      { vec4 rp = vec4(transformed, 1.);
      #ifdef USE_INSTANCING
        rp = instanceMatrix * rp;
      #endif
        vRoom = (modelMatrix * rp).xyz; }`);
    s.fragmentShader = s.fragmentShader.replace(...LIB[0]).replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
      { vec3 on = reflectedLight.directDiffuse / max(diffuseColor.rgb, vec3(.004)); float hot = max(on.r, max(on.g, on.b)); reflectedLight.directDiffuse /= 1. + max(0., hot - .60) * .60; hot = max(reflectedLight.directSpecular.r, reflectedLight.directSpecular.g); reflectedLight.directSpecular /= 1. + max(0., hot - .012) * 42.; }`)
      .replace("#include <normal_fragment_begin>", "diffuseColor.rgb = max(diffuseColor.rgb, vec3(0.));\n#include <normal_fragment_begin>")
      .replace("#include <opaque_fragment>", `outgoingLight *= 1.12 * mix(1., .46, smoothstep(.2, 6.8, vRoom.y)) * mix(1., .74, smoothstep(9.5, 17., length(vRoom.xz)));
      outgoingLight = mix(dot(outgoingLight, vec3(.32, .52, .16)) * vec3(1.16, 1., .78), outgoingLight, .84);
      #include <opaque_fragment>`);
    if(more) more.f(s);
  }; return m;
}
const tex = (c, aniso, o) => { o = o || {}; const t = new THREE.CanvasTexture(c); if(!o.raw) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; if(o.rep) t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; };

/* ================= 形狀 =================
   heap：一塊一塊往裡丟，最後併成一個。su、sv＝貼圖順著紋路、橫著紋路一單位走多少。每一塊從貼圖上隨便一個地方裁，不會兩片板子長一樣的紋 */
function heap(su, sv, seed){
  const P = [], N = [], T = [], K = [], I = [], rnd = mulberry32(seed), v = new THREE.Vector3(), nm = new THREE.Matrix3(), a3 = new THREE.Vector3(), b3 = new THREE.Vector3(), n3 = new THREE.Vector3(); let M = new THREE.Matrix4(), col = [1, 1, 1];
  const H = {rnd, get count(){ return I.length / 3; }, at(m){ M = m; nm.getNormalMatrix(m); return H; }, tint(c){ col = c; return H; } };
  /* 一個面：點照哪個方向給都行，朝 n 的那一面朝外。k＝每個角的明暗 */
  const face = H.face = (pts, n, uv, k) => {
    const s = P.length / 3; a3.set(...pts[1]).sub(v.set(...pts[0])); b3.set(...pts[2]).sub(v.set(...pts[0])); const flip = a3.cross(b3).dot(n3.set(...n)) < 0; n3.applyMatrix3(nm).normalize();
    pts.forEach((p, i) => { v.set(...p).applyMatrix4(M); P.push(v.x, v.y, v.z); N.push(n3.x, n3.y, n3.z); T.push(...uv[i]); const q = typeof k === "number" ? k : k[i]; K.push(col[0] * q, col[1] * q, col[2] * q); });
    for(let i = 1; i < pts.length - 1; i++) flip ? I.push(s, s + i + 1, s + i) : I.push(s, s + i, s + i + 1);
  };
  /* 一塊木板。b＝倒角（邊會吃到一絲光，沒有的話像紙箱）；g＝紋路順著哪一邊，不給就順著最長的；skip＝看不到的面不做 */
  H.box = (w, h, d, x, y, z, o) => {
    o = o || {}; const D = [w / 2, h / 2, d / 2], c = [x, y, z], b = o.b || 0, g = o.g !== undefined ? o.g : w >= h && w >= d ? 0 : h >= d ? 1 : 2, ox = rnd(), oy = rnd(), k = (o.k || 1) * (.90 + rnd() * .20), skip = o.skip || "";
    const uv = (q, ax) => { const e = [0, 1, 2].filter(i => i !== g && i !== ax); return g === ax ? [q[e[0]] * sv * .5 + ox, q[e[1]] * sv + oy] : [q[g] * su + ox, q[e[0]] * sv + oy + ax * .37]; };
    const pt = (s, ax) => s.map((q, i) => q * (D[i] - (i === ax ? 0 : b))), put = q => q.map((e, i) => e + c[i]), NAME = ["lr", "du", "bf"];
    for(let ax = 0; ax < 3; ax++) for(const s of [-1, 1]){ if(skip.includes(NAME[ax][s < 0 ? 0 : 1])) continue; const p = (ax + 1) % 3, r = (ax + 2) % 3, L = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([i, j]) => { const q = [0, 0, 0]; q[ax] = s; q[p] = i; q[r] = j; return pt(q, ax); }), n = [0, 0, 0]; n[ax] = s; face(L.map(put), n, L.map(q => uv(q, ax)), g === ax ? k * .8 : k); }
    if(!b) return H;
    for(let e = 0; e < 3; e++){ const p = (e + 1) % 3, r = (e + 2) % 3; for(const i of [-1, 1]) for(const j of [-1, 1]){ if(skip.includes(NAME[p][i < 0 ? 0 : 1]) || skip.includes(NAME[r][j < 0 ? 0 : 1])) continue; const q = m => { const o = [0, 0, 0]; o[e] = m; o[p] = i; o[r] = j; return o; }, L = [pt(q(-1), p), pt(q(1), p), pt(q(1), r), pt(q(-1), r)], n = [0, 0, 0]; n[p] = i; n[r] = j; face(L.map(put), n, L.map(z => uv(z, p)), k * 1.12); } }
    return H;
  };
  const rect = (x0, x1, y0, y1, z) => [[x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z]];
  /* 一片平的，朝 +z。up＝紋路直的 */
  H.flat = (x0, x1, y0, y1, z, up, k) => { const ox = rnd(), oy = rnd(), L = rect(x0, x1, y0, y1, z); face(L, [0, 0, 1], L.map(p => up ? [p[1] * su + ox, p[0] * sv + oy] : [p[0] * su + ox, p[1] * sv + oy]), k === undefined ? .92 + rnd() * .16 : k); return H; };
  /* 一圈斜的：外面那個框在 z0、裡面那個框在 z1 */
  const ring = (a, z0, b, z1, k0, k1) => { const A = rect(...a, z0), B = rect(...b, z1), n = [[0, 1], [-1, 0], [0, -1], [1, 0]], ox = rnd(), oy = rnd(); for(let i = 0; i < 4; i++){ const j = (i + 1) % 4, w = Math.abs(i % 2 ? b[0] - a[0] : b[2] - a[2]), t = z0 - z1, m = Math.hypot(w, t), up = i % 2; face([A[i], A[j], B[j], B[i]], [n[i][0] * t / m, n[i][1] * t / m, w / m], [A[i], A[j], B[j], B[i]].map((p, q) => [(up ? p[1] : p[0]) * su + ox, oy + (q > 1 ? .04 : 0)]), [k0, k0, k1, k1]); } };
  /* 一面框加芯板：直的橫的木框、往裡一道斜口、中間一塊邊上削薄的板。護牆板和櫃門都是它。s＝框多寬、dp＝凹多深 */
  H.panel = (x0, x1, y0, y1, z, s, dp, o) => {
    o = o || {}; const st = o.st === undefined ? s : o.st, a = [x0 + st, x1 - st, y0 + s, y1 - (o.top || s)], q = (e, f) => [e[0] + f, e[1] - f, e[2] + f, e[3] - f], bv = dp * 1.1, w = Math.min(.26, (a[1] - a[0]) * .13);
    H.flat(x0, a[0], y0, y1, z, true); H.flat(a[1], x1, y0, y1, z, true); H.flat(a[0], a[1], y0, a[2], z, false); H.flat(a[0], a[1], a[3], y1, z, false);
    ring(a, z, q(a, bv), z - dp, 1.05, .42); ring(q(a, bv), z - dp, q(a, bv + w), z - dp * .28, .42, 1.02); const f = q(a, bv + w); H.flat(f[0], f[1], f[2], f[3], z - dp * .28, a[3] - a[2] >= (a[1] - a[0]) * .7); return H;
  };
  /* 車出來的圓東西：[半徑, 高]… */
  H.lathe = (prof, seg, x, y, z, k) => { for(let i = 0; i < prof.length - 1; i++){ const [r0, y0] = prof[i], [r1, y1] = prof[i + 1], dy = y1 - y0, dr = r1 - r0, m = Math.hypot(dy, dr) || 1; for(let j = 0; j < seg; j++){ const a = j / seg * Q * 4, b = (j + 1) / seg * Q * 4, s = P.length / 3, q = typeof k === "function" ? k(i) : k || 1; for(const [t, r, h, u, w] of [[a, r0, y0, j, i], [b, r0, y0, j + 1, i], [b, r1, y1, j + 1, i + 1], [a, r1, y1, j, i + 1]]){ v.set(x + Math.cos(t) * r, y + h, z + Math.sin(t) * r).applyMatrix4(M); P.push(v.x, v.y, v.z); n3.set(Math.cos(t) * dy / m, -dr / m, Math.sin(t) * dy / m).applyMatrix3(nm).normalize(); N.push(n3.x, n3.y, n3.z); T.push(u / seg * 2, w * .2); K.push(col[0] * q, col[1] * q, col[2] * q); } I.push(s, s + 2, s + 1, s, s + 3, s + 2); } } return H; };
  H.raw = (p, n, t, k, idx) => { const s = P.length / 3; p.forEach((q, i) => { v.set(...q).applyMatrix4(M); P.push(v.x, v.y, v.z); n3.set(...n[i]).applyMatrix3(nm).normalize(); N.push(n3.x, n3.y, n3.z); T.push(...t[i]); K.push(...k[i]); }); for(const i of idx) I.push(s + i); return H; };
  H.geo = (q, k) => { const a = q.attributes, n = a.position.count, s = P.length / 3; for(let i = 0; i < n; i++){ v.fromBufferAttribute(a.position, i).applyMatrix4(M); P.push(v.x, v.y, v.z); n3.fromBufferAttribute(a.normal, i).applyMatrix3(nm).normalize(); N.push(n3.x, n3.y, n3.z); T.push(a.uv.getX(i), a.uv.getY(i)); K.push(col[0] * (k || 1), col[1] * (k || 1), col[2] * (k || 1)); } for(let i = 0; i < q.index.count; i++) I.push(s + q.index.getX(i)); return H; };
  /* 到目前為止丟進來的併成一個，接著丟的算下一個（一面牆一個）。亂數接著走，木紋不會因為分開做就換一套 */
  H.mesh = (mat, cast) => { const g = new THREE.BufferGeometry(); for(const [k, a, n] of [["position", P, 3], ["normal", N, 3], ["uv", T, 2], ["color", K, 3]]){ g.setAttribute(k, new THREE.Float32BufferAttribute(a, n)); a.length = 0; } g.setIndex(I.splice(0)); const m = new THREE.Mesh(g, mat); m.castShadow = !!cast; m.receiveShadow = true; m.matrixAutoUpdate = false; return m; };
  return H;
}
const place = (x, y, z, ry) => new THREE.Matrix4().makeRotationY(ry || 0).setPosition(x, y, z);
/* 靠著一面牆的東西一組。⚠️ 鏡頭會退到牆外面往裡看：直拿抓位、大家走去換位子的時候在左牆和前牆外面，電腦抓位落座時房間轉過去，左牆、後牆都退得出去。
   牆是單面的，從背後看不到；護牆板的線、書櫃、茶几是立體的，背後也看得到，地板上就冒出一堆細線和半張桌子。鏡頭在牆外就整組不畫。
   inside(鏡頭在房間裡的位置)＝還在牆裡面。用 LOD 是因為它在畫之前會拿到鏡頭，每一道（陰影、描邊那幾道）都問同一次。
   ⚠️ 燈不准放進來：少一盞燈，顯示卡就要把整間房的程式重編一次，畫面會停一下 */
const flank = inside => { const o = new THREE.LOD(), eye = new THREE.Vector3(); o.update = cam => { const on = inside(o.worldToLocal(eye.setFromMatrixPosition(cam.matrixWorld))); for(const m of o.children) m.visible = on; }; o.hang = m => { m.updateMatrix(); o.add(m); return m; }; return o; };

/* ================= 書 ================= */
/* 書背微微鼓出來，兩邊才會暗下去、書跟書之間才有縫；上面看得到書口的紙。1×1×1，書背朝 +z */
function bookGeo(){
  const P = [], N = [], T = [], K = [], W = [], I = [], n = 4, u0 = (COLS - 1) / COLS, zz = x => .5 - .045 * 4 * x * x, quad = (p, nn, t, k, part) => { const s = P.length / 3; p.forEach((q, i) => { P.push(...q); N.push(...nn[i]); T.push(...t[i]); K.push(k[i], k[i], k[i]); W.push(part); }); I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  for(let i = 0; i < n; i++){ const a = i / n - .5, b = (i + 1) / n - .5, na = [.36 * a, 0, 1], nb = [.36 * b, 0, 1]; quad([[a, -.5, zz(a)], [b, -.5, zz(b)], [b, .5, zz(b)], [a, .5, zz(a)]], [na, nb, nb, na], [[a + .5, 0], [b + .5, 0], [b + .5, 1], [a + .5, 1]], [1, 1, 1, 1], 0);
    quad([[a, .5, zz(a)], [b, .5, zz(b)], [b, .5, -.5], [a, .5, -.5]], Array(4).fill([0, 1, 0]), [[u0 + (a + .5) / COLS, .46], [u0 + (b + .5) / COLS, .46], [u0 + (b + .5) / COLS, .02], [u0 + (a + .5) / COLS, .02]], [1, 1, .5, .5], 1); }
  for(const s of [-1, 1]) quad(s > 0 ? [[.5, -.5, zz(.5)], [.5, -.5, -.5], [.5, .5, -.5], [.5, .5, zz(.5)]] : [[-.5, -.5, -.5], [-.5, -.5, zz(.5)], [-.5, .5, zz(.5)], [-.5, .5, -.5]], Array(4).fill([s, 0, 0]), Array(4).fill([u0 + .5 / COLS, .75]), s > 0 ? [.5, .3, .4, .8] : [.3, .5, .8, .4], 1);
  const g = new THREE.BufferGeometry(); for(const [k, a, m] of [["position", P, 3], ["normal", N, 3], ["uv", T, 2], ["color", K, 3], ["aPart", W, 1]]) g.setAttribute(k, new THREE.Float32BufferAttribute(a, m)); g.setIndex(I); return g;
}
const bookSkin = {key:"book", f:s => {
  s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nattribute float aPart; attribute vec2 aCell;").replace("#include <uv_vertex>", `#include <uv_vertex>\nvMapUv = aPart > .5 ? uv : (aCell + vec2(.03 + uv.x * .94, uv.y)) * vec2(1. / ${COLS}., .5);`);
  s.fragmentShader = s.fragmentShader.replace("#include <map_fragment>", "vec3 bk = texture2D(map, vMapUv).rgb;").replace("#include <color_fragment>", "diffuseColor.rgb = mix(mix(vColor.rgb * bk.r * 1.25, vec3(.42, .27, .085) * (.35 + bk.r * .8), bk.g), vec3(.40, .33, .22) * (bk.r * 1.1), bk.b);");
}};
const CLOTH = ["#55281f", "#63322a", "#45211e", "#4a2a20", "#2f4034", "#28352e", "#2c3445", "#39424f", "#4a3527", "#5f4531", "#3b2b21", "#54402c", "#72583a", "#665238", "#29241f", "#45474a", "#472a2e", "#7f6c4c"];
/* 一格書架塞滿：一套一套的（同色同高、書號連著），夾幾本零散的、一疊橫放的、偶爾一本歪著靠 */
function shelve(B, M, x0, x1, y, h, z){
  const {rnd} = B, m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(), pick = () => { const c = lin(CLOTH[rnd() * CLOTH.length | 0]); return c.multiplyScalar(.8 + rnd() * .5); }, cell = () => { let i; do i = rnd() * COLS * 2 | 0; while(i % COLS === COLS - 1); return i; };
  const put = (px, py, pz, w, hh, d, rz, ry, c, i) => { q.setFromEuler(e.set(0, ry, rz)); m.compose(p.set(px, py, pz), q, s.set(w, hh, d)).premultiply(M); B.mats.push(m.clone()); B.cols.push(c); B.cells.push(i % COLS, 1 - (i / COLS | 0)); };
  let x = x0 + .02 + rnd() * .05; while(x < x1 - .14){
    const r = rnd(), left = x1 - x;
    if(r < .07 && left > 1.15){ const n = 2 + (rnd() * 3 | 0); let yy = y; const w0 = .84 + rnd() * .12; for(let i = 0; i < n && yy < y + h * .7; i++){ const t = .13 + rnd() * .10, l = w0 - i * .05 * rnd(); put(x + w0 / 2 + (rnd() - .5) * .05, yy + t / 2, z - .36, t, l, .70, Q, (rnd() - .5) * .14, pick(), cell()); yy += t; } x += w0 + .05; continue; }
    if(r < .13 && left > .8){ x += .10 + rnd() * .30; const w = .13 + rnd() * .08, hh = h * (.66 + rnd() * .16), a = .16 + rnd() * .08; put(x + Math.sin(a) * hh / 2 + w / 2, y + Math.cos(a) * hh / 2 + Math.sin(a) * w / 2, z - .42, w, hh, .76, a * 1, 0, pick(), cell()); x += Math.sin(a) * hh + w * 1.05; continue; }
    const set = r < .34, n = set ? 3 + (rnd() * 5 | 0) : 1, w = .12 + rnd() * (set ? .10 : .17), hh = h * (.64 + rnd() * .29), c = pick(), i = cell(), d = .72 + rnd() * .14, zz = z - .05 - rnd() * .10;
    for(let j = 0; j < n && x + w < x1 - .02; j++){ put(x + w / 2, y + hh / 2, zz - d / 2 - rnd() * .02, w * .97, hh * (1 - rnd() * .006), d, 0, 0, set ? c.clone().multiplyScalar(.93 + rnd() * .14) : c, i); x += w + .004; if(!set && rnd() < .3) x += .02; } }
}
/* 書櫃：下面一排有門的矮櫃，往前凸一截；上面是書架，每隔一段有直板。原本是二十格寬的一條長板，真的木頭會塌 */
function bookcase(K, B, brass, M, w, h, d, bays, rows){
  K.at(M); const cab = 1.62, out = .34, bw = (w - .16) / bays, y0 = cab + .11, sh = (h - .42 - y0) / rows;
  /* 矮櫃 */
  K.box(w + .02, .20, d + out - .10, 0, .10, (d + out - .10) / 2, {skip:"bd", k:.62}); for(const s of [-1, 1]) K.box(.10, cab - .2, d + out, s * (w / 2 - .05), .2 + (cab - .2) / 2, (d + out) / 2, {skip:"bdu"});
  for(let i = 0; i < bays; i++){ const x0 = -w / 2 + .08 + i * bw; K.box(.16, cab - .2, .08, x0, .2 + (cab - .2) / 2, d + out - .02, {b:.012, skip:"bdu"}); for(let j = 0; j < 2; j++){ const a = x0 + .09 + j * (bw - .18) / 2, b = a + (bw - .18) / 2; K.panel(a + .012, b - .012, .24, cab - .03, d + out - .03, .15, .055); brass.push([j ? a + .10 : b - .10, .24 + (cab - .27) * .60, d + out - .02, M]); } }
  K.box(.16, cab - .2, .08, w / 2 - .08, .2 + (cab - .2) / 2, d + out - .02, {b:.012, skip:"bdu"}); K.box(w + .16, .11, d + out + .10, 0, cab + .055, (d + out + .10) / 2, {b:.025, skip:"b"});
  /* 書架 */
  for(let i = 0; i <= bays; i++){ const x = -w / 2 + .08 + i * bw; K.box(.10, h - y0, d - .05, x, (h + y0) / 2, (d - .05) / 2, {skip:"bdu", k:.8}); K.box(.17, h - y0 - .34, .06, x, y0 + (h - y0 - .34) / 2, d - .02, {b:.018, skip:"bdu"}); }
  for(let i = 0; i < bays; i++) for(let r = 0; r < rows; r++){ const a = -w / 2 + .08 + i * bw + .05, b = a + bw - .10, y = y0 + r * sh; K.face([[a, y, .02], [b, y, .02], [b, y + sh, .02], [a, y + sh, .02]], [0, 0, 1], [[0, a * .4], [0, b * .4], [.25, b * .4], [.25, a * .4]], [.46, .46, .16, .16]);
    if(r) K.box(b - a, .07, d - .05, (a + b) / 2, y - .035, (d - .05) / 2, {skip:"blr", k:.72}).box(b - a, .115, .05, (a + b) / 2, y - .045, d - .045, {b:.014, skip:"blr"}); shelve(B, M, a, b, y, sh - .13, d - .06); }
  /* 簷板：一階一階往外 */
  K.box(w, .24, d + .02, 0, h - .30, (d + .02) / 2, {skip:"bu"}); K.box(w + .12, .09, d + .10, 0, h - .135, (d + .10) / 2, {b:.02, skip:"b"}); K.box(w + .28, .09, d + .20, 0, h - .045, (d + .20) / 2, {b:.03, skip:"b"});
}
/* 一面牆的護牆板：踢腳、下半截一排板、腰線、上半截一排高板、天花板下的線板。gaps＝被書櫃、壁爐、窗擋住的地方，不做 */
function wainscot(K, M, len, gaps){
  K.at(M); const spans = []; let x = -len / 2; for(const [a, b] of gaps.concat([[len / 2, len / 2]])){ if(a - x > .3) spans.push([x, a]); x = b; }
  for(const [a, b] of spans){ const n = Math.max(1, Math.round((b - a) / 2.9)), w = (b - a) / n; for(let i = 0; i < n; i++){ const p = a + i * w; K.panel(p, p + w, .42, 3.02, .05, .30, .06, {st:.21}); K.panel(p, p + w, 3.02, 10.62, .05, .42, .06, {st:.21, top:.5}); }
    K.box(b - a, .44, .10, (a + b) / 2, .22, .05, {b:.02, skip:"bd"}).box(b - a, .07, .14, (a + b) / 2, .455, .07, {b:.02, skip:"b"}).box(b - a, .16, .12, (a + b) / 2, 3.08, .06, {b:.02, skip:"b"}).box(b - a, .07, .19, (a + b) / 2, 3.19, .095, {b:.025, skip:"b"}).box(b - a, .30, .16, (a + b) / 2, 10.75, .08, {b:.05, skip:"bu"}); }
}

/* ================= 火 ================= */
/* 一片畫一整叢火：往上捲的雜訊決定每一條火舌多高、在哪裡斷。兩片前後錯開，走動時看得出有厚度；底下的炭、柴縫裡的光是同一支程式。
   疊法是「濾色」不是直接相加：兩片火疊在一起，紅的早就滿了、綠的還在加，會爆成純黃。
   三片水滴形的貼圖換成這個，一次畫完，火佔的畫面又小，不比原本貴 */
function flames(noise){
  const u = {t:{value:4.2}, tex:{value:noise}}, g = new THREE.BufferGeometry(), P = [], T = [], A = [], I = [], quad = (p, k, sd) => { const s = P.length / 3; for(const q of p) P.push(...q); T.push(0, 0, 1, 0, 1, 1, 0, 1); for(let i = 0; i < 4; i++) A.push(k, sd); I.push(s, s + 1, s + 2, s, s + 2, s + 3); };
  quad([[-1.45, .20, .30], [1.45, .20, .30], [1.45, .20, -.40], [-1.45, .20, -.40]], 1, .4); quad([[-1.28, .34, -.22], [1.18, .34, -.22], [1.18, 2.35, -.24], [-1.28, 2.35, -.24]], 0, .13); quad([[-1.18, .30, .06], [1.12, .30, .06], [1.12, 1.95, .04], [-1.18, 1.95, .04]], 0, .61); for(const x of [-2.05, 2.05]){ quad([[x - .08, 5.40, .30], [x + .08, 5.40, .30], [x + .08, 5.70, .30], [x - .08, 5.70, .30]], 2, x); quad([[x, 5.40, .22], [x, 5.40, .38], [x, 5.70, .38], [x, 5.70, .22]], 2, x); }
  g.setAttribute("position", new THREE.Float32BufferAttribute(P, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(T, 2)); g.setAttribute("aF", new THREE.Float32BufferAttribute(A, 2)); g.setIndex(I);
  const m = new THREE.Mesh(g, new THREE.ShaderMaterial({uniforms:u, transparent:true, depthWrite:false, side:THREE.DoubleSide, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcColorFactor, vertexShader:"attribute vec2 aF; varying vec2 vP; varying vec2 vF; void main(){ vP = uv; vF = aF; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader:`uniform float t; uniform sampler2D tex; varying vec2 vP; varying vec2 vF; float n(vec2 p){ return texture2D(tex, p).r; }
    void main(){ vec2 p = vP; float s = vF.y, a; vec3 c;
      if(vF.x < .5){ float x = p.x * 2. - 1.; float sway = (n(vec2(s + p.y * .22 - t * .16, s)) - .5) * p.y * .55; float px = p.x + sway;
        float lick = n(vec2(px * .85 + s, p.y * .24 - t * .34)), fine = n(vec2(px * 2.1 - s, p.y * .55 - t * .72));
        float tall = (1. - x * x * .92) * (.42 + .85 * n(vec2(px * .62 + s * 3., t * .055)));      /* 每一條火舌自己多高，慢慢換 */
        float k = tall - p.y * 1.06 + (lick - .5) * .95 * (.25 + p.y) + (fine - .5) * .42 * (.2 + p.y);
        k -= 1.5 * smoothstep(.6, 1., abs(x + (lick - .5) * .5));      /* 靠邊的地方火自己矮下去、收成尖的。只把邊淡掉的話，底下那截還很旺，會看到一道直直的切邊 */
        a = smoothstep(.0, .20, k) * smoothstep(0., .10, p.y) * smoothstep(1., .55, p.y) * smoothstep(1., .8, abs(x)); c = mix(vec3(.62, .07, .008), vec3(.98, .33, .035), smoothstep(.03, .26, k)); c = mix(c, vec3(1., .74, .30), smoothstep(.24, .62, k)); c *= 1.15; }
      else if(vF.x > 1.5){ vec2 q = vec2((p.x - .5 + (n(vec2(t * .35, s)) - .5) * .25 * p.y) * 2., p.y); float k = 1. - abs(q.x) / (.05 + .85 * sin(3.1416 * pow(q.y, .62))); a = smoothstep(0., .7, k); c = mix(vec3(1., .40, .07), vec3(1., .82, .46), smoothstep(.2, .8, k)); }
      else { float e = n(p * vec2(2.2, .55) + s), f = n(p * vec2(4.7, 1.3) - s); a = smoothstep(.40, .74, e * .55 + f * .5) * (.55 + .45 * n(vec2(p.x * .7, t * .09))); vec2 q = p * 2. - 1.; a *= smoothstep(1., .35, abs(q.x)) * smoothstep(1., .4, abs(q.y)); c = mix(vec3(.75, .06, .005), vec3(1.2, .42, .06), a); }
      gl_FragColor = vec4(min(c * a, 1.), 1.);
      #include <tonemapping_fragment>
      #include <colorspace_fragment>
    }`})); m.renderOrder = 2; return {m, u};
}
/* 爐子：石頭一塊一塊疊，爐膛是燻黑的磚，鐵架上三根柴。x 沿著牆、z 朝房間裡，跟原本那座同一個位置、同一個開口 */
function hearth(S, K, M){
  S.at(M); const st = [.205, .176, .140], rnd = S.rnd, W = 1.9, stone = k => { const q = (.80 + rnd() * .34) * (k || 1), w = (rnd() - .5) * .10; return S.tint([st[0] * q * (1 + w), st[1] * q, st[2] * q * (1 - w)]); };
  for(const s of [-1, 1]) for(let i = 0; i < 5; i++){ const two = i % 2; if(two){ stone().box(.42, .60, .95, s * (W + .22), .33 + i * .62, 0, {b:.028}); stone().box(.45, .60, .95, s * (W + .67), .33 + i * .62, 0, {b:.028}); } else stone().box(.89, .60, .97, s * (W + .455), .33 + i * .62, .01, {b:.028}); }
  /* 平拱：楔形石往中間夾，拱心石凸出來一點 */
  { const n = 7, y0 = 3.14, y1 = 4.02, X = i => -W - .90 + (W * 2 + 1.8) * i / n, L = i => i % n ? X(i) * .86 : X(i);      /* 頭尾兩塊外緣是直的，不然兩邊會露出一塊黑三角 */
     for(let i = 0; i < n; i++){ const key = i === 3, z = key ? .55 : .49, a = [L(i) + .012, L(i + 1) - .012], b = [X(i) + .012, X(i + 1) - .012], t = key ? .06 : 0; stone(key ? 1.12 : 1); const e = .028, q = [[a[0], y0], [a[1], y0], [b[1], y1 + t], [b[0], y1 + t]], r = [[a[0] + e, y0 + e], [a[1] - e, y0 + e], [b[1] - e, y1 + t - e], [b[0] + e, y1 + t - e]], uv = p => [p[0] * .35, p[1] * .35]; S.face(r.map(p => [...p, z]), [0, 0, 1], r.map(uv), 1); for(let j = 0; j < 4; j++){ const k = (j + 1) % 4, dx = q[k][0] - q[j][0], dy = q[k][1] - q[j][1]; S.face([[...q[j], z - e], [...q[k], z - e], [...r[k], z], [...r[j], z]], [dy, -dx, Math.hypot(dx, dy)], [q[j], q[k], r[k], r[j]].map(uv), 1.1); } if(i < n) S.face([[a[0], y0, -.45], [a[1], y0, -.45], [a[1], y0, z - e], [a[0], y0, z - e]], [0, -1, 0], [[0, 0], [.2, 0], [.2, .3], [0, .3]], .55); } }
  /* 拱的兩頭：上面那排石頭只做了正面，從側面看是空的，會看到後面的牆板。各補一塊到牆的，再墊一面灰縫 */
  for(const s of [-1, 1]) stone().box(.34, .87, .937, s * (W + .73), 3.585, -.0065, {b:.028, skip:"b"});
  S.tint([.03, .026, .022]); for(const s of [-1, 1]) S.face([[s * (W + .872), .02, -.48], [s * (W + .872), .02, .44], [s * (W + .872), 4.08, .44], [s * (W + .872), 4.08, -.48]], [s, 0, 0], [[0, 0], [.3, 0], [.3, 1], [0, 1]], 1);
  for(const s of [-1, 1]) S.flat(s < 0 ? -W - .9 : W, s < 0 ? -W : W + .9, .02, 3.14, .45, false, 1); S.flat(-W - .9, W + .9, 3.14, 4.05, .45, false, 1);      /* 灰縫 */
  for(const s of [-1, 1]) stone(1).box(1.0, .30, 1.02, s * 2.35, 4.20, .02, {b:.03}); stone(.96).box(3.72, .28, .98, 0, 4.20, 0, {b:.03});
  stone(.8).box(5.9, .20, 1.75, 0, .06, .46, {b:.035});
  K.at(M).box(6.3, .13, 1.30, 0, 4.42, .14, {b:.03, skip:"b"}).box(6.55, .13, 1.46, 0, 4.545, .20, {b:.035, skip:"b"}).box(6.1, .10, 1.14, 0, 4.31, .08, {b:.02, skip:"bu"});
  /* 磚：越往上越黑，中間被火燻得最深 */
  const brick = (P, w, rows) => { for(let r = 0; r < rows; r++) for(let x = -w - (r % 2) * .23; x < w; x += .46){ const a = Math.max(-w, x + .012), b = Math.min(w, x + .448); if(b - a < .05) continue; const y = .15 + r * .205, v = .6 + rnd() * .5, k = q => Math.max(.16, .95 - q / 3.4 - .25 * (1 - Math.min(1, Math.abs(x) / w))) * v; S.tint([.115, .062, .042]).face([P(a, y), P(b, y), P(b, y + .182), P(a, y + .182)], P(0, 0, 1), [[a, y], [b, y], [b, y + .18], [a, y + .18]], [k(y), k(y), k(y + .2), k(y + .2)]); } };
  S.tint([.012, .010, .009]); S.flat(-W, W, .1, 3.2, -.449, false, 1); brick((x, y, n) => n ? [0, 0, 1] : [x, y, -.44], W, 15); for(const s of [-1, 1]) { S.tint([.012, .010, .009]).face([[s * (W - .012), .1, -.45], [s * (W - .012), .1, .45], [s * (W - .012), 3.2, .45], [s * (W - .012), 3.2, -.45]], [-s, 0, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], 1); brick((z, y, n) => n ? [-s, 0, 0] : [s * (W - .024), y, z], .45, 15); } S.face([[-W, 3.14, -.45], [W, 3.14, -.45], [W, 3.14, .4], [-W, 3.14, .4]], [0, -1, 0], [[0, 0], [1, 0], [1, 1], [0, 1]], .5); S.tint([.035, .03, .027]).box(W * 2, .04, .9, 0, .165, 0, {skip:"bd"});
  /* 鐵架 */
  S.tint([.018, .017, .017]); for(const x of [-.82, .82]){ S.box(.07, .09, .88, x, .36, -.02).box(.09, .30, .08, x, .24, .36).box(.07, .20, .06, x, .24, -.36).box(.08, .52, .08, x, .60, .40, {b:.02}); S.lathe([[.03, 0], [.045, .02], [.03, .04], [.072, .065], [.088, .11], [.075, .155], [.04, .185], [0, .195]], 16, x, .85, .40); }
  /* 柴：皮是裂的、不圓，中間燒黑，斷面看得到年輪 */
  for(const [x, y, z, len, r, rz, ry, sd] of [[-.05, .55, -.18, 2.5, .205, .02, .05, 1], [.08, .53, .20, 2.25, .185, -.04, -.10, 2], [.04, .86, .04, 1.95, .165, .10, .05, 3]]){
    S.at(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0, ry, rz)).setPosition(x, y, z).premultiply(M)); const n = 30, m = 20, q = mulberry32(sd * 91), plate = Array.from({length:4}, (_, h) => Array.from({length:n}, (_, j) => ((j + h * 2) % 3 === 0 ? -.13 : 0) + (q() - .5) * .14)), knot = [q() * m, q() * n], R = [];
    for(let i = 0; i <= m; i++) R.push(plate[0].map((_, j) => { const h = (i + (j / 3 | 0) * 2) / 5, e = plate[(h | 0) & 3][j] - (h % 1 < .15 ? .07 : 0);      /* 樹皮一片一片裂開，直的縫每隔一段就錯開；一條縫從頭到尾看起來像浪板 */
      const w = Math.min(Math.abs(j - knot[1]), n - Math.abs(j - knot[1])); return r * (1 + e + (q() - .5) * .06 + .16 * Math.exp(-((i - knot[0]) ** 2) / 1.2 - w * w / 5)); }));
    const rr = (i, j) => R[Math.max(0, Math.min(m, i))][(j + n) % n], p = [], nn = [], t = [], k = [], idx = [];
    for(let i = 0; i <= m; i++) for(let j = 0; j <= n; j++){ const a = j / n * Q * 4, e = rr(i, j), px = (i / m - .5) * len, burn = Math.max(0, 1 - Math.abs(px) / (len * .42)), dr = (rr(i, j + 1) - rr(i, j - 1)) / (2 * Q * 4 / n * e), ca = Math.cos(a), sa = Math.sin(a), g = (1 - burn * .84) * Math.max(.18, 1 + (e / r - 1) * 6.5) * (.8 + q() * .4), ash = burn * .30 * Math.max(0, (e / r - 1) * 8);
      p.push([px, ca * e, sa * e]); nn.push([-(rr(i + 1, j) - rr(i - 1, j)) / (2 * len / m), ca + sa * dr * 1.5, sa - ca * dr * 1.5]); t.push([px * .5, j / n * 1.6]); k.push([.115 * g + .10 * ash, .074 * g + .095 * ash, .046 * g + .09 * ash]); if(i < m && j < n){ const s = i * (n + 1) + j; idx.push(s, s + 1, s + n + 1, s + 1, s + n + 2, s + n + 1); } } S.raw(p, nn, t, k, idx);
    for(const e of [0, m]) for(let f = 0; f < 4; f++){ const p = [], nn = [], t = [], k = [], idx = [], c = [[.075, .05, .032], [.20, .135, .078], [.135, .088, .05], [.18, .12, .07]][f], f0 = [1, .90, .55, .26][f], f1 = [.90, .55, .26, 0][f]; for(let j = 0; j <= n; j++){ const a = j / n * Q * 4; for(const w of [f0, f1]){ const d = R[e][j % n] * (w < 1 ? w * .5 + .5 : 1) * w; p.push([(e / m - .5) * len, Math.cos(a) * d, Math.sin(a) * d]); nn.push([e ? 1 : -1, 0, 0]); t.push([Math.cos(a) * w * .2, Math.sin(a) * w * .2]); k.push(c); } if(j < n) e ? idx.push(j * 2, j * 2 + 2, j * 2 + 1, j * 2 + 1, j * 2 + 2, j * 2 + 3) : idx.push(j * 2, j * 2 + 1, j * 2 + 2, j * 2 + 1, j * 2 + 3, j * 2 + 2); } S.raw(p, nn, t, k, idx); } }
  /* 爐台：中間一座小座鐘，兩邊各一支蠟燭 */
  S.at(M); for(const s of [-1, 1]){ S.tint([.23, .16, .07]).lathe([[.17, 0], [.17, .03], [.06, .06], [.045, .22], [.09, .26], [.05, .29]], 14, s * 2.05, 4.61, .30); S.tint([.50, .43, .32]).lathe([[.052, 0], [.050, .52], [.03, .55], [0, .54]], 10, s * 2.05, 4.90, .30); }
  K.at(M).box(1.02, .10, .42, 0, 4.66, .26, {b:.02}).box(.84, .74, .32, 0, 5.08, .26, {b:.03}).box(.96, .08, .40, 0, 5.49, .26, {b:.025}); S.at(new THREE.Matrix4().makeRotationX(Q).setPosition(0, 5.09, .42).premultiply(M)); S.tint([.23, .16, .07]).lathe([[.30, 0], [.30, .03], [.26, .035]], 28, 0, 0, 0); S.tint([.42, .37, .27]).lathe([[.262, .02], [0, .02]], 28, 0, 0, 0); S.at(M).tint([.02, .018, .016]); for(const [a, l, w] of [[.9, .15, .022], [-1.05, .21, .015]]) S.at(new THREE.Matrix4().makeRotationZ(a).setPosition(0, 5.09, .446).premultiply(M)).box(w, l, .004, 0, l / 2 - .02, 0);
}

/* 掛畫底下一張窄條桌：一盤剛泡好的茶，一把紫砂壺、三個杯子 */
function teaside(K, S, Z, M){
  K.at(M).box(3.9, .10, 1.10, 0, 2.95, .60, {b:.025}).box(3.6, .09, .98, 0, 2.86, .58, {b:.02, skip:"u"}); for(const s of [-1, 1]) for(const z of [.18, .98]) K.box(.17, 2.30, .17, s * 1.70, 1.66, z, {b:.02}).box(.13, .52, .13, s * 1.70, .26, z, {b:.02}); K.box(3.3, .42, .04, 0, 2.62, 1.00, {skip:"b"}).box(3.36, .42, .04, 0, 2.62, .16, {skip:"b"}); for(const s of [-1, 1]){ K.box(.04, .42, .80, s * 1.70, 2.62, .58); K.panel(s * .84 - .74, s * .84 + .74, 2.44, 2.80, 1.03, .05, .02); } K.box(3.3, .06, .80, 0, .56, .58, {b:.015});
  const y = 3.0; K.box(1.50, .045, .78, -.15, y + .03, .60, {b:.012, k:.6}).box(1.50, .05, .03, -.15, y + .07, .98, {k:.7}).box(1.50, .05, .03, -.15, y + .07, .22, {k:.7});
  const clayC = [.150, .062, .038], pot = -.42; Z.at(M).tint(clayC).lathe([[.15, 0], [.24, .06], [.30, .17], [.28, .28], [.19, .36], [.12, .375]], 26, pot, y + .06, .60).lathe([[.135, 0], [.10, .035], [.03, .05], [.028, .07], [.05, .10], [0, .125]], 18, pot, y + .43, .60);
  Z.geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[-.26, .16], [-.42, .20], [-.47, .32], [-.40, .40], [-.27, .34]].map(p => new THREE.Vector3(pot + p[0], y + .06 + p[1], .60))), 14, .026, 8)).geo(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([[.24, .13], [.36, .19], [.41, .30], [.47, .34]].map(p => new THREE.Vector3(pot + p[0], y + .06 + p[1], .60))), 10, .038, 8));
  Z.tint([.52, .49, .41]); for(const [x, z] of [[.18, .74], [.42, .60], [.20, .42]]){ Z.lathe([[.045, 0], [.05, .02], [.10, .10], [.115, .14], [.105, .14], [.09, .10], [0, .06]], 18, x, y + .06, z); }
  S.at(M).tint([.050, .062, .050]).lathe([[.20, 0], [.215, .04], [.215, .46], [.19, .50], [.19, .56], [.10, .58], [0, .58]], 20, 1.25, y, .56);
}

/* ================= 換上去 ================= */
/* room＝buildRoom 回來的那一包；o.low＝手機（貼圖小一號）。找不到要換的東西就不換，房間照原本的樣子 */
export function dressRoom(room, o){
  const g = room.g, L = g.children, low = o && o.low, aniso = L.find(x => x.isMesh).material.map.anisotropy, is = (x, t) => x.isMesh && x.geometry.type === t, size = x => x.geometry.parameters;
  const floor = L.find(x => is(x, "PlaneGeometry") && size(x).height === ZF - ZB), old = L.find(x => x.isInstancedMesh), fp = L.find(x => x.isGroup && x.children.some(c => c.isPointLight && c.distance === 26)), kick = L.find(x => is(x, "BoxGeometry") && Math.abs(x.position.z - (ZF - .04)) < .01), walls = L.filter(x => is(x, "PlaneGeometry") && size(x).height === TOP - F && size(x).height > 10);
  if(!floor || !old || !fp || !kick || walls.length !== 4) return; const gone = x => { x.removeFromParent(); }, add = (m, p) => { (p || g).add(m); m.updateMatrix(); return m; };
  for(const x of L.slice()){ if(x === kick || x === floor) continue; if(x === old || is(x, "BoxGeometry") || is(x, "CylinderGeometry") || is(x, "SphereGeometry")) gone(x);      /* 三面踢腳板、書、爐台上的蠟燭和時鐘：重做 */
    else if(x.isGroup && x !== fp && x.children.every(c => is(c, "BoxGeometry"))) gone(x); }      /* 兩座書櫃 */
  const pic = L.find(x => x.isGroup && x.children.length === 2 && is(x.children[1], "PlaneGeometry") && size(x.children[1]).width === 5.2);

  const sheet = woodSheet(low ? 512 : 1024, low ? 256 : 512), woodT = tex(sheet, aniso, {rep:1}), gritC = gritSheet(128), gritT = tex(gritC, aniso, {rep:1});
  const wood = mood(new THREE.MeshStandardMaterial({map:woodT, vertexColors:true, roughness:.52, metalness:0})), clay = mood(new THREE.MeshStandardMaterial({map:gritT, vertexColors:true, roughness:.92, metalness:0})), glaze = mood(new THREE.MeshStandardMaterial({map:gritT, vertexColors:true, roughness:.28, metalness:0}));
  /* 地板 */
  { const t = tex(planks(sheet, low ? 1024 : 2048, 22, low ? 24 : 48), aniso, {rep:1}); t.repeat.set(3, 3); const m = floor.material; floor.material = mood(new THREE.MeshStandardMaterial({map:t, vertexColors:true, roughness:.50, metalness:0})); m.dispose(); const {width:w, height:h} = size(floor);
    /* 往左、往前各多鋪半間：等人的那個鏡頭站在房間左前方的牆外往裡看，畫面越寬、左下角看得越外面，地板只做到牆的話那裡是一塊黑。多出來的剛好是貼圖的一輪，木板接得上；其他地方從房裡看，被牆擋著 */
    floor.geometry = new THREE.PlaneGeometry(w * 1.5, h * 1.5).translate(-w / 4, -h / 4, 0); floor.geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(12).fill(.92), 3)); }
  { const rug = L.find(x => is(x, "PlaneGeometry") && x !== floor && x.position.y < F + .1); if(rug){ mood(rug.material); rug.material.color.setScalar(.90); } }      /* 地毯也照同一套暗的規矩，火那一邊才不會自己亮成一塊 */
  /* 牆：原本那四片留著（往上接的時候要用），換成沒有花的深木頭；看得到的護牆板另外做，貼在前面 */
  const bare = mood(new THREE.MeshStandardMaterial({map:woodT, vertexColors:true, roughness:.7, metalness:0})); for(const w of walls){ w.material = bare; w.geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(12).fill(.35), 3)); }
  const K = heap(1 / 5, 1 / 2.5, 51), C = heap(1 / 5, 1 / 2.5, 52), W2 = heap(1 / 5, 1 / 2.5, 53), S = heap(.35, .35, 54), B = {rnd:mulberry32(303), mats:[], cols:[], cells:[]}, knobs = [];
  const back = flank(p => p.z > ZB), left = flank(p => p.x > -RX), right = flank(p => p.x < RX); add(back); add(left); add(right);
  /* 書、銅把手：一排一種形狀，每面牆各一批（從上一批排到哪裡接著排） */
  let books = 0, pulls = 0; const bookT = tex(spines(), aniso, {raw:1}), bookM = mood(new THREE.MeshStandardMaterial({map:bookT, vertexColors:true, roughness:.62, metalness:0}), bookSkin), brass = new THREE.MeshStandardMaterial({color:0x8f7238, metalness:.8, roughness:.38}), ball = new THREE.SphereGeometry(.045, 10, 8);
  const shelf = o => { const b0 = books, n = B.mats.length - b0, geo = bookGeo(); books += n; geo.setAttribute("aCell", new THREE.InstancedBufferAttribute(new Float32Array(B.cells.slice(b0 * 2)), 2)); const im = new THREE.InstancedMesh(geo, bookM, n); for(let i = 0; i < n; i++){ im.setMatrixAt(i, B.mats[b0 + i]); im.setColorAt(i, B.cols[b0 + i]); } im.castShadow = im.receiveShadow = true; o.hang(im);
    const L = knobs.slice(pulls), k = new THREE.InstancedMesh(ball, brass, L.length), m = new THREE.Matrix4(); pulls = knobs.length; L.forEach(([x, y, z, M], i) => k.setMatrixAt(i, m.makeTranslation(x, y, z + .035).premultiply(M))); o.hang(k); };
  bookcase(C, B, knobs, place(0, F, ZB + .02, 0), 20.4, 8.6, 1.25, 5, 5); back.hang(C.mesh(wood, true)); shelf(back); bookcase(C, B, knobs, place(-RX + .02, F, -6.5, Q), 6.2, 8.6, 1.2, 2, 5); shelf(left);
  wainscot(K, place(0, F, ZB, 0), 28, [[-10.2, 10.2]]); back.hang(K.mesh(wood)); wainscot(K, place(-RX, F, .5, Q), 27, [[3.9, 10.1]]); left.hang(K.mesh(wood)); wainscot(K, place(RX, F, .5, -Q), 27, [[-5.5, .1]]);
  { const M = place(RX, F, -2.2, -Q); K.at(M); K.panel(-2.8, 2.8, 4.6, 10.62, .46, .55, .07); /* 木頭從爐台上面才開始：一路做到地的話，跟石頭的側面在同一個平面上，兩塊料搶著畫 */ for(const s of [-1, 1]) K.face([[s * 2.8, 4.4, 0], [s * 2.8, 11, 0], [s * 2.8, 11, .46], [s * 2.8, 4.4, .46]], [s, 0, 0], [[.8, 0], [2, 0], [2, .2], [.8, .2]], .8); K.box(5.8, .30, .16, 0, 10.75, .54, {b:.05, skip:"bu"}); }
  const Z2 = heap(.5, .5, 56); teaside(C, S, Z2, place(-RX + .02, F, 2.2, Q)); left.hang(C.mesh(wood, true)); left.hang(S.mesh(clay)); left.hang(Z2.mesh(glaze)); if(pic) left.hang(pic);
  hearth(S, K, fp.matrix.compose(fp.position, fp.quaternion, fp.scale).clone()); right.hang(K.mesh(wood)); right.hang(S.mesh(clay));
  /* 前牆：一扇窗、兩片垂到地的厚窗簾。全部掛在踢腳板底下（檔頭那一條）。鏡頭在牆外的時候不收的話，窗框、窗簾桿會橫在自己那個人胸口 */
  { const M = place(0, F, ZF, Math.PI), hw = 2.7, y0 = 1.25, y1 = 8.3; wainscot(W2, M, 28, [[-hw - .25, hw + .25]]); W2.at(M); W2.panel(-hw - .25, hw + .25, .42, y0 - .05, .05, .28, .05); W2.flat(-hw - .25, hw + .25, y1 + .2, 11, .05, false); W2.box(hw * 2 + .5, .44, .10, 0, .22, .05, {b:.02, skip:"bd"});
    for(const s of [-1, 1]) W2.box(.26, y1 - y0 + .3, .20, s * (hw + .12), (y0 + y1) / 2 + .05, .10, {b:.03, skip:"b"}); W2.box(hw * 2 + .9, .30, .24, 0, y1 + .15, .12, {b:.04, skip:"b"}).box(hw * 2 + .9, .10, .22, 0, y0 - .02, .11, {b:.03, skip:"b"});      /* 窗台不能比窗簾厚，會從布裡戳出來 */
    W2.box(.13, y1 - y0, .13, 0, (y0 + y1) / 2, .095, {b:.02, skip:"b"}); for(const x of [-hw / 2, hw / 2]) W2.box(.05, y1 - y0, .08, x, (y0 + y1) / 2, .06, {b:.012, skip:"b"}); for(let i = 1; i < 5; i++) W2.box(hw * 2, .05, .08, 0, y0 + (y1 - y0) * i / 5, .06, {b:.012, skip:"b"});
    const n = new THREE.Mesh(new THREE.PlaneGeometry(hw * 2, y1 - y0), new THREE.MeshBasicMaterial({map:tex(night(), aniso)})); const inv = kick.matrix.compose(kick.position, kick.quaternion, kick.scale).clone().invert(), front = flank(p => p.z < ZF), hang = front.hang; front.applyMatrix4(inv); kick.add(front); n.applyMatrix4(new THREE.Matrix4().makeTranslation(0, (y0 + y1) / 2, .03).premultiply(M)); hang(n);
    const Z = heap(1, 1, 55).at(M), rnd = Z.rnd; for(const s of [-1, 1]){ const cols = 44, rows = 6, w = 1.75, p = [], nn = [], t = [], k = [], idx = [], top = 8.75, ph = rnd() * 6, X = i => s * (hw + .75 - w / 2 + i / cols * w), wave = (i, r) => { const u = i / cols * Q * 4 * 5.5 + ph; return Math.sin(u + Math.sin(u * .37) * .9) * (.085 + .035 * r / rows); }; for(let r = 0; r <= rows; r++) for(let i = 0; i <= cols; i++){ const y = top - r / rows * (top - .06), z = .36 + wave(i, r), dz = (wave(i + .5, r) - wave(i - .5, r)) / (w / cols); p.push([X(i), y, z]); nn.push([-dz * s, 0, 1]); t.push([i / cols * 1.4, y * .5]); const q = .42 + .58 * Math.min(1, Math.max(0, (wave(i, r) + .12) / .22)); k.push([.105 * q, .115 * q, .088 * q]); if(r < rows && i < cols){ const a = r * (cols + 1) + i, b = a + cols + 1; s > 0 ? idx.push(a, b, a + 1, a + 1, b, b + 1) : idx.push(a, a + 1, b, a + 1, b + 1, b); } } Z.raw(p, nn, t, k, idx); }
    W2.at(new THREE.Matrix4().makeRotationZ(Q).setPosition(0, 8.80, .36).premultiply(M)).lathe([[0, -3.8], [.13, -3.75], [.13, -3.62], [.055, -3.55], [.055, 3.55], [.13, 3.62], [.13, 3.75], [0, 3.8]], 12, 0, 0, 0); hang(W2.mesh(wood)); hang(Z.mesh(clay)); kick.material = wood; kick.geometry.setAttribute("color", new THREE.Float32BufferAttribute(Array(72).fill(.7), 3)); }
  /* 火：原本那三片水滴、兩根圓柱拿掉，只留那盞光 */
  const light = fp.children.find(c => c.isPointLight); for(const c of fp.children.slice()) if(c !== light) gone(c); const nz = noiseField(64, 8, 3, 23), nd = new Uint8Array(64 * 64 * 4); nz.forEach((v, i) => { nd[i * 4] = Math.max(0, Math.min(255, (.5 + (v - .5) * 1.5) * 255)); }); const nt = new THREE.DataTexture(nd, 64, 64); nt.wrapS = nt.wrapT = THREE.RepeatWrapping; nt.magFilter = nt.minFilter = THREE.LinearFilter; nt.needsUpdate = true; const fire = flames(nt); fire.m.applyMatrix4(fp.matrix); right.hang(fire.m);
  /* 火光的跳：慢慢起伏帶一點小抖。以前是三個固定的拍子疊起來，看久了像燈泡接觸不良 */
  room.tick = t => { const s = t / 1000; fire.u.t.value = s; light.intensity = 104 * (1 + .07 * Math.sin(s * 2.3) + .05 * Math.sin(s * 5.1 + 1.3 * Math.sin(s * .9)) + .03 * Math.sin(s * 11.7 + 2. * Math.sin(s * 1.7))); };
  for(const x of L) if(x.isGroup && x.children.some(c => c.isPointLight && c.distance === 9)) for(const m of x.children) if(is(m, "ConeGeometry")){ m.geometry = new THREE.CylinderGeometry(.20, .37, .46, 28, 1, true); m.material.emissiveIntensity = .75; }      /* 壁燈原本的罩子是一個尖頂的圓錐 */
  for(const x of L) if(x.isPointLight && x.distance === 5) x.position.set(RX - 1.5, F + 5.9, -2.2);      /* 兩支蠟燭共用一盞，擺中間 */
  if(pic) pic.children[1].material = new THREE.MeshStandardMaterial({map:tex(canvas(), aniso), roughness:.6});
  /* 桌子、人、椅子先畫，房間最後補（table.js 的 setOpaqueSort 是近的先畫，看的是東西的原點）。整間房併成幾塊之後原點都在桌子正中央，
     會被當成很近、整面牆先上完色再被人和桌子蓋掉，中檔的電腦量得出慢一成 */
  g.traverse(m => { if(m.isMesh && !m.material.transparent) m.renderOrder = 1; });
}
