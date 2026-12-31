/* ============================================================
   桌子與椅子的木工、布料（table.js 的 build 來拿）
   ------------------------------------------------------------
   11 那一套的桌沿、椅子是給圓桌、遠鏡頭用的：木紋貼在小零件上重複太多次變成斑馬，軟包沒有織紋像塑膠，桌面底下是空的。
   這裡只做麻將桌自己的一套。椅子的外形高度、位置跟 stage11.js 的 chair() 一樣（人坐在上面，差一點就浮起來或陷進去）。

   做法：每個零件先做成一堆頂點（模子 mold），同一種料倒進同一個模子，最後一種料一塊形狀——顯示卡畫一次就好。
   貼圖座標一律用「一張牌的寬」當單位，木紋的粗細照實際大小走，零件大小不同也不會被拉長或擠成斑馬。
   頂點帶深淺：縫裡、釘扣的凹、背光的底板直接畫暗，不必多一張貼圖。
   ============================================================ */
import * as THREE from "three";
import * as X from "./stage11.js";
import { rim } from "./soft_rim.js";

const Q = Math.PI / 2, U = .36, clamp = (x, a, b) => Math.max(a, Math.min(b, x)), mix = (a, b, k) => a + (b - a) * k, soft = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

/* ================= 模子 ================= */
const mold = () => ({p:[], n:[], t:[], c:[], i:[]});
/* 一個頂點。c＝深淺（1＝料本來的顏色） */
const vert = (M, p, n, t, c) => { M.p.push(p[0], p[1], p[2]); M.n.push(n[0], n[1], n[2]); M.t.push(t[0], t[1]); M.c.push(c, c, c); return M.p.length / 3 - 1; };
/* 三角形的正反看法線自己決定，做零件的時候不必管繞的方向 */
function tri(M, a, b, c){
  const p = M.p, n = M.n, ax = p[b*3] - p[a*3], ay = p[b*3+1] - p[a*3+1], az = p[b*3+2] - p[a*3+2], bx = p[c*3] - p[a*3], by = p[c*3+1] - p[a*3+1], bz = p[c*3+2] - p[a*3+2];
  const s = (ay * bz - az * by) * (n[a*3] + n[b*3] + n[c*3]) + (az * bx - ax * bz) * (n[a*3+1] + n[b*3+1] + n[c*3+1]) + (ax * by - ay * bx) * (n[a*3+2] + n[b*3+2] + n[c*3+2]); if(s === 0) return; if(s > 0) M.i.push(a, b, c); else M.i.push(a, c, b);
}
const quad = (M, a, b, c, d) => { tri(M, a, b, c); tri(M, a, c, d); };
/* 把一個零件擺到定位倒進大模子：m＝擺在哪，k＝整塊深淺，du dv＝從木頭的哪一段鋸下來（不錯開的話每一塊的花紋一模一樣） */
const v3 = new THREE.Vector3(), n3 = new THREE.Matrix3();
function pour(M, P, m, k, du, dv){
  const o = M.p.length / 3; n3.getNormalMatrix(m); for(let i = 0; i < P.p.length; i += 3){ v3.fromArray(P.p, i).applyMatrix4(m); M.p.push(v3.x, v3.y, v3.z); v3.fromArray(P.n, i).applyMatrix3(n3).normalize(); M.n.push(v3.x, v3.y, v3.z); M.c.push(P.c[i] * k, P.c[i] * k, P.c[i] * k); }
  for(let i = 0; i < P.t.length; i += 2) M.t.push(P.t[i] + (du || 0), P.t[i + 1] + (dv || 0)); for(const i of P.i) M.i.push(i + o); return M;
}
function cast(M){
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(M.p, 3)); g.setAttribute("normal", new THREE.Float32BufferAttribute(M.n, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(M.t, 2)); g.setAttribute("color", new THREE.Float32BufferAttribute(M.c, 3)); g.setIndex(M.i); return g;
}
const mm = new THREE.Matrix4(), me = new THREE.Euler(), mq = new THREE.Quaternion(), ms = new THREE.Vector3(1, 1, 1), mp = new THREE.Vector3();
const at = (x, y, z, rx, ry, rz) => new THREE.Matrix4().compose(mp.set(x, y, z), mq.setFromEuler(me.set(rx || 0, ry || 0, rz || 0, "YXZ")), ms);
/* 現成的形狀也能倒進來。grain＝貼圖座標改成 [沿長, 繞圈] 各多長 */
function from(g, grain){ const M = mold(), p = g.attributes.position, n = g.attributes.normal, t = g.attributes.uv; for(let i = 0; i < p.count; i++) vert(M, [p.getX(i), p.getY(i), p.getZ(i)], [n.getX(i), n.getY(i), n.getZ(i)], grain ? [t.getY(i) * grain[0], t.getX(i) * grain[1]] : [t.getX(i), t.getY(i)], 1); M.i.push(...g.index.array); g.dispose(); return M; }

/* 圓角方塊：每一面先鋪格子，再把靠邊的往內縮成圓角。法線是算出來的，光順著圓角走，沒有折面。
   o.div＝要鼓、要凹的那幾面（o.on，面的編號）中間再切幾段，其他面不切；o.bend(x, y, z) 回 [往內凹多少, 深淺]；o.k＝貼圖座標的倍率；o.grain＝木紋順著哪一軸 */
function rbox(w, h, d, r, o){
  o = o || {}; const M = mold(), H = [w / 2, h / 2, d / 2], n = o.n || 3, k = o.k || 1, one = [1, 1, 1]; r = Math.min(r, ...H);
  const line = (L, m) => { const a = []; for(let i = 0; i <= n; i++) a.push(-L + r - r * Math.tan((1 - i / n) * Math.PI / 4)); for(let i = 1; i < m; i++) a.push(mix(-L + r, L - r, i / m)); for(let i = 0; i <= n; i++) a.push(L - r + r * Math.tan(i / n * Math.PI / 4)); return a; };
  for(let c = 0; c < 3; c++) for(const s of [-1, 1]){
    const f0 = c * 2 + (s > 0 ? 1 : 0), div = o.on && o.on.includes(f0) ? o.div : one, bend = div === one ? null : o.bend, a = (c + 1) % 3, b = (c + 2) % 3, A = line(H[a], div[a]), B = line(H[b], div[b]), g = o.grain, al = g === undefined ? (c === 1 ? 2 : c === 0 ? 2 : 0) : g === c ? (H[a] > H[b] ? a : b) : g, ac = al === a ? b : a, id = [], end = g === c ? .22 : 1;
    const point = (x, y) => { const q = [0, 0, 0], e = [0, 0, 0]; q[a] = x; q[b] = y; q[c] = s * H[c]; let l = 0; for(let j = 0; j < 3; j++){ const f = clamp(q[j], -H[j] + r, H[j] - r); e[j] = q[j] - f; q[j] = f; l += e[j] * e[j]; } l = Math.sqrt(l) || 1; for(let j = 0; j < 3; j++){ e[j] /= l; q[j] += e[j] * r; } const f = bend && bend(q[0], q[1], q[2]); if(f) q[c] -= s * f[0]; return [q, e, f ? f[1] : 1]; };
    for(const x of A) for(const y of B){
      const [q, e, t] = point(x, y); let nn = e; if(bend){ const z = 1e-3, p1 = point(x + z, y)[0], p2 = point(x, y + z)[0], u = p1.map((v, j) => v - q[j]), v = p2.map((w2, j) => w2 - q[j]); nn = [(u[1] * v[2] - u[2] * v[1]) * s, (u[2] * v[0] - u[0] * v[2]) * s, (u[0] * v[1] - u[1] * v[0]) * s]; const l = Math.hypot(...nn) || 1; nn = nn.map(v => v / l); if(!nn.every(Number.isFinite) || l < 1e-9) nn = e; }
      id.push(vert(M, q, nn, [q[al] * k * end + c * 3.1, q[ac] * k + c * 1.37 + s * .4], t));
    }
    for(let i = 0; i < A.length - 1; i++) for(let j = 0; j < B.length - 1; j++){ const p = i * B.length + j; quad(M, id[p], id[p + 1], id[p + B.length + 1], id[p + B.length]); }
  }
  return M;
}
/* 平面上的圓角長方形，一圈點，每點帶朝外的方向 */
function ring(w, d, r, n){ const R = []; for(let c = 0; c < 4; c++) for(let i = 0; i <= n; i++){ const a = (c + i / n) * Q, x = Math.cos(a), z = Math.sin(a); R.push([[1, -1, -1, 1][c] * (w / 2 - r) + x * r, [1, 1, -1, -1][c] * (d / 2 - r) + z * r, x, z]); } R.push(R[0]); return R; }
/* 剖面：一串 [往外, 高, 深淺]，轉角大於 40 度的地方斷開（硬邊），其他磨圓 */
function profile(L){
  const S = [], N = []; for(let i = 1; i < L.length; i++){ const x = L[i][0] - L[i - 1][0], y = L[i][1] - L[i - 1][1], l = Math.hypot(x, y) || 1; N.push([-y / l, x / l, l]); } let arc = 0;
  for(let i = 0; i < L.length; i++){ const a = N[i - 1], b = N[i], c = L[i][2] === undefined ? 1 : L[i][2]; if(a) arc += a[2]; const put = (x, y) => { const l = Math.hypot(x, y) || 1; S.push([L[i][0], L[i][1], x / l, y / l, c, arc]); };
    if(a && b && a[0] * b[0] + a[1] * b[1] < .766){ put(a[0], a[1]); S.push(null); put(b[0], b[1]); } else put((a ? a[0] : 0) + (b ? b[0] : 0), (a ? a[1] : 0) + (b ? b[1] : 0)); }
  return S;
}
/* 剖面沿著一圈點掃過去。剖面一定要讓外皮在左手邊（桌沿＝從裡面往外走），反過來每一面都翻成朝裡，乍看還是木頭，看到的其實是板子的底；uv(x, z, 高, 走了多長, 第幾點) */
function sweep(M, R, L, uv, tint){
  const P = profile(L); let was = null; for(const q of P){ if(!q){ was = null; continue; } const row = R.map((r, j) => vert(M, [r[0] + r[2] * q[0], q[1] - (r[4] || 0), r[1] + r[3] * q[0]], [r[2] * q[2], q[3], r[3] * q[2]], uv(r[0] + r[2] * q[0], r[1] + r[3] * q[0], q[1], q[5], j), q[4] * (tint ? tint(j) : 1))); if(was) for(let j = 0; j < row.length - 1; j++) quad(M, was[j], row[j], row[j + 1], was[j + 1]); was = row; }
  return M;
}
/* 平放的木板：平面四角是圓的、上下邊倒圓。長邊是 x */
function slab(w, h, d, rp, re, k){
  const M = mold(), R = ring(w, d, rp, 6), L = [], n = 5, uv = (x, z, y) => [x * k, (z + (z > 0 ? 1 : -1) * (h / 2 - y)) * k];
  for(let i = 0; i <= n; i++){ const a = i / n * Q; L.push([-re + Math.sin(a) * re, h / 2 - re + Math.cos(a) * re]); } for(let i = 0; i <= n; i++){ const a = i / n * Q; L.push([-re + Math.cos(a) * re, -h / 2 + re - Math.sin(a) * re]); }
  sweep(M, R, L, uv); for(const s of [1, -1]){ const o = vert(M, [0, s * h / 2, 0], [0, s, 0], [0, s > 0 ? 0 : 1], 1), e = R.map(r => { const x = r[0] - r[2] * re, z = r[1] - r[3] * re; return vert(M, [x, s * h / 2, z], [0, s, 0], [x * k, z * k], 1); }); for(let j = 0; j < e.length - 1; j++) tri(M, o, e[j], e[j + 1]); }
  return M;
}
/* 滾邊：縫在兩片布接縫上的一條細繩 */
const welt = (w, h, r, t, seg) => { const R = ring(w, h, r, 5); R.pop(); return from(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(R.map(q => new THREE.Vector3(q[0], 0, q[1])), true), seg || 44, t, 5, true), [.05, 8]); };

/* ================= 料 ================= */
/* 胡桃木：一張貼圖＝16×4 張牌寬的一塊板。紋路順著長邊走：細年輪（一圈一圈疏密不同、晚材那一線深、過了線馬上變淺）＋一段一段的底色＋導管孔。
   11 那張年輪太粗，只有七圈，貼在椅子扶手上就是斑馬 */
const WL = 16, WH = 4;
function walnut(){
  const W = 1024, H = 512, cv = document.createElement("canvas"), hv = document.createElement("canvas"); cv.width = hv.width = W; cv.height = hv.height = H; const g = cv.getContext("2d"), q = hv.getContext("2d"), im = g.createImageData(W, H), hm = q.createImageData(W, H), d = im.data, e = hm.data, rnd = X.mulberry32(41);
  const low = X.sampler(X.noiseField(256, 4, 3, 21), 256), hi = X.sampler(X.noiseField(256, 32, 2, 22), 256), RN = 46, F = [], S = Array.from({length:RN}, () => .35 + rnd() * .65); let s = 0; for(let y = 0; y < H; y++){ s += .35 + low(.37, y / H) * low(.71, y / H * 2) * 3; F.push(s); } for(let y = 0; y < H; y++) F[y] *= RN / s;
  const A = [0x33, 0x1e, 0x12], B = [0x74, 0x4c, 0x30];
  for(let y = 0; y < H; y++) for(let x = 0; x < W; x++){
    const u = x / W, v = y / H, p = F[y] + (low(u, v) - .5) * 9, n = Math.floor(p), t = p - n, line = t * t * t * (t > .93 ? (1 - t) / .07 : 1) * S[((n % RN) + RN) % RN], fib = hi(u, v * 6) - .5;
    const k = clamp(.60 + (low(u + .4, v * 2) - .5) * .75 - line * .52 + fib * .46, 0, 1), i = (y * W + x) * 4; for(let c = 0; c < 3; c++) d[i + c] = mix(A[c], B[c], k); d[i + 3] = e[i + 3] = 255; e[i] = e[i + 1] = e[i + 2] = 150 - line * 26 + fib * 30;
  }
  g.putImageData(im, 0, 0); q.putImageData(hm, 0, 0); g.lineWidth = q.lineWidth = 1; g.strokeStyle = "rgba(24,12,6,.34)"; q.strokeStyle = "rgba(0,0,0,.5)"; g.beginPath(); q.beginPath();
  for(let i = 0; i < 3600; i++){ const x = rnd() * W, y = rnd() * H, L = 4 + rnd() * 14; for(const c of [g, q]){ c.moveTo(x, y); c.lineTo(x + L, y + (rnd() - .5) * .6); } } g.stroke(); q.stroke();
  const map = new THREE.CanvasTexture(cv), nor = X.heightToNormal(hv, 1.2); map.colorSpace = THREE.SRGBColorSpace; for(const t of [map, nor]){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(1 / WL, 1 / WH); } return {map, nor};
}
/* 高低圖變成法線圖，alpha 留著原本的高低：絨毛的尖比根亮，讀同一張就有了，不必多一張貼圖 */
function relief(h, n, k){
  const o = new Uint8Array(n * n * 4); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const f = (a, b) => h[((b + n) % n) * n + (a + n) % n], dx = (f(x - 1, y) - f(x + 1, y)) * k, dy = (f(x, y - 1) - f(x, y + 1)) * k, l = Math.hypot(dx, dy, 1), i = (y * n + x) * 4; o[i] = (dx / l * .5 + .5) * 255; o[i + 1] = (dy / l * .5 + .5) * 255; o[i + 2] = (1 / l * .5 + .5) * 255; o[i + 3] = clamp(h[y * n + x], 0, 1) * 255; }
  const t = new THREE.DataTexture(o, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
/* 高低同時管深淺：尖的亮、根的暗。amt＝差多少 */
const tipped = (m, amt) => { m.onBeforeCompile = s => { s.fragmentShader = s.fragmentShader.replace("#include <color_fragment>", `#include <color_fragment>\n diffuseColor.rgb *= ${(1 - amt / 2).toFixed(3)} + ${amt.toFixed(3)} * texture2D(normalMap, vNormalMapUv).a;`); }; m.customProgramCacheKey = () => "tip" + amt; return m; };
/* 上了漆的木頭（桌子、椅子、牌尺）。
   補光（table.js 的 fill）是從我背後照過去、把大家的臉和牌提亮用的，沒有影子，房間裡也沒有這盞燈。平常鏡頭跟它同一邊，木頭上看不到它的倒影；
   換角色的鏡頭繞到對面回頭看我，剛好逆著它：扶手和桌沿的平面角度正對，漆面把整盞燈映出來，深木頭變成一片灰白，而且左右差很多（量到左 177、右 101，牌桌上是 56）。
   所以：逆著補光看的時候，木頭不映它的倒影，照亮的那一份照舊。看過去的方向跟燈越相反收得越多，鏡頭繞過去的時候是慢慢淡掉的；同一邊的時候一點都沒動。
   three 升版、對不上那一段，就不收，照原本的畫 */
const lacquer = m => {
  rim(m); const was = m.onBeforeCompile, key = m.customProgramCacheKey();
  m.onBeforeCompile = (s, r) => { was.call(m, s, r); const f = s.fragmentShader.replace("#include <lights_fragment_begin>", () => THREE.ShaderChunk.lights_fragment_begin), at = "getDirectionalLightInfo( directionalLight, directLight );", i = f.indexOf(at) + at.length, end = f.indexOf("#pragma unroll_loop_end", i), j = f.lastIndexOf("}", end); if(i < at.length || end < 0 || j < i){ console.warn("木頭逆著補光：對不上"); return; }
    s.fragmentShader = f.slice(0, i) + `
      vec3 spec0 = reflectedLight.directSpecular, coat0 = clearcoatSpecularDirect; float facing = smoothstep( .35, .65, - dot( inverseTransformDirection( geometryViewDir, viewMatrix ).xz, inverseTransformDirection( directLight.direction, viewMatrix ).xz ) );` + f.slice(i, j) + `
      reflectedLight.directSpecular = mix( reflectedLight.directSpecular, spec0, facing ); clearcoatSpecularDirect = mix( clearcoatSpecularDirect, coat0, facing );
    ` + f.slice(j); };
  m.customProgramCacheKey = () => "lacquer" + key; return m; };
/* 絨毛：短毛一撮一撮倒向同一邊 */
const NAP = 4;
function nap(){
  const n = 512, px = X.napHeight().getContext("2d").getImageData(0, 0, n, n).data, f = X.sampler(X.noiseField(256, 40, 2, 31), 256), h = new Float32Array(n * n); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++) h[y * n + x] = (px[(y * n + x) * 4] / 255 - .5) * 1.1 + f(x / n, y / n * .5) ; return relief(h, n, 2.6);
}
/* 椅子的布：平紋，一上一下。紗線粗細不勻，才像織出來的 */
const WV = 1.1;
function weave(){
  const n = 256, T = 32, c = n / T, f = X.sampler(X.noiseField(64, 32, 1, 9), 64), h = new Float32Array(n * n); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const i = x / c | 0, j = y / c | 0, a = (x % c + .5) / c, b = (y % c + .5) / c, up = (i + j) & 1, r = Math.sin((up ? a : b) * Math.PI), l = Math.sin((up ? b : a) * Math.PI); h[y * n + x] = .14 + .62 * Math.sqrt(r) * (.55 + .45 * l) + (f((i + .5) / T * .5 + (up ? 0 : .5), (j + .5) / T) - .5) * .42; } return relief(h, n, 1.5);
}

/* ================= 桌子 ================= */
/* 圓角方框沿著剖面掃一圈（銅線、中央的銅框）：prof 每點是 [往外多少, 高度] */
export function frameGeo(half, rc, prof, n){ const M = mold(), R = ring(half * 2, half * 2, rc, n || 14); sweep(M, R, prof, (x, z, y, l, j) => [j, l]); return cast(M); }
export function rrect(half, rc){ const s = new THREE.Shape(), k = half; s.moveTo(-k + rc, -k); s.lineTo(k - rc, -k); s.absarc(k - rc, -k + rc, rc, -Q, 0); s.lineTo(k, k - rc); s.absarc(k - rc, k - rc, rc, 0, Q); s.lineTo(-k + rc, k); s.absarc(-k + rc, k - rc, rc, Q, 2 * Q); s.lineTo(-k, -k + rc); s.absarc(-k + rc, -k + rc, rc, 2 * Q, 3 * Q); return s; }

/* 桌布大範圍的深淺（細毛在 nap 那張）：中間亮、往四角暗；手常常掃過的地方毛倒向另一邊，差一點點；四道牌牆升降的口蓋著同一塊布，看得到一圈縫。
   slot＝我這邊那道口的 [左, 前, 右, 後]（牌的寬當單位）；四道排成風車，一道的頭頂著下一道的腰，縫才不會交叉 */
function feltMap(A, rc, slot, N){
  const cv = document.createElement("canvas"); cv.width = cv.height = N; const g = cv.getContext("2d"), rnd = X.mulberry32(5), px = N / A / 2, gray = v => `rgb(${v * 255 | 0},${v * 255 | 0},${v * 255 | 0})`;
  const r = g.createRadialGradient(N / 2, N / 2, 0, N / 2, N / 2, N * .72); for(let i = 0; i <= 8; i++) r.addColorStop(i / 8, gray(.975 - .225 * Math.pow(i / 8 * 1.44, 2) * .82)); g.fillStyle = r; g.fillRect(0, 0, N, N);
  /* 一塊一塊的深淺 */
  const f = X.noiseField(128, 5, 3, 11), m = document.createElement("canvas"); m.width = m.height = 128; const q = m.getContext("2d"), im = q.createImageData(128, 128); f.forEach((v, i) => { im.data[i * 4 + 3] = Math.abs(v - .5) * 120; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v > .5 ? 255 : 0; }); q.putImageData(im, 0, 0); g.imageSmoothingQuality = "high"; g.drawImage(m, 0, 0, N, N);
  g.translate(N / 2, N / 2); g.scale(px, px); g.lineCap = "round";
  /* 毛倒的方向：很多條細而長的淡痕，大致順著同一邊 */
  for(const [c, n, w] of [["rgba(255,255,255,.028)", 2600, .07], ["rgba(0,0,0,.038)", 2600, .06], ["rgba(255,255,255,.016)", 420, .34], ["rgba(0,0,0,.022)", 420, .30]]){ g.strokeStyle = c; g.lineWidth = w; for(let k = 0; k < 6; k++){ g.beginPath(); for(let i = 0; i < n / 6; i++){ const x = (rnd() * 2 - 1) * A, z = (rnd() * 2 - 1) * A, a = .10 + (rnd() - .5) * .22, L = .5 + rnd() * 1.6; g.moveTo(x, z); g.lineTo(x + Math.sin(a) * L, z + Math.cos(a) * L); } g.stroke(); } }
  for(let s = 0; s < 4; s++){ g.save(); g.rotate(s * Q);
    /* 每個人面前手來回掃的那一片：弧形的淡痕 */
    for(let i = 0; i < 26; i++){ const R = 9 + rnd() * 5, c = (rnd() - .5) * 1.1, w = .25 + rnd() * .35; g.strokeStyle = rnd() < .6 ? "rgba(255,255,255,.024)" : "rgba(0,0,0,.028)"; g.lineWidth = .16 + rnd() * .5; g.beginPath(); g.arc((rnd() - .5) * 3, 17.5, R * .62 + 1.2, -Q + c - w, -Q + c + w); g.stroke(); }
    /* 牌牆的口：布是另外一條，壓在口蓋上，縫很細 */
    const [x0, z0, x1, z1] = slot; g.lineWidth = .04; g.strokeStyle = "rgba(0,0,0,.34)"; g.strokeRect(x0, z0, x1 - x0, z1 - z0); g.restore(); }
  /* 靠桌沿一圈暗下去：布在那裡往下包 */
  for(let i = 0; i < 6; i++){ g.strokeStyle = "rgba(0,0,0,.085)"; g.lineWidth = .16 + i * .13; g.beginPath(); g.roundRect(-A, -A, A * 2, A * 2, rc); g.stroke(); }
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/* 桌面、桌沿、桌底下。o = {A 桌布半邊長, slot 牌牆的口}；做好的料掛在 S 上（feltMat、woodMat、brass）給別處用 */
export function buildTable(S, deck, o){
  const {A} = o, RC = 1.5, an = S.maxAniso;
  /* 桌布 */
  const fg = new THREE.ShapeGeometry(rrect(A, RC), 16), fp = fg.attributes.position, fu = fg.attributes.uv, nm = nap(), map = feltMap(A, RC, o.slot, X.FX.tier === "high" ? 2048 : 1024); for(let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / A / 2 + .5, fp.getY(i) / A / 2 + .5);
  nm.repeat.set(A * 2 / NAP, A * 2 / NAP); map.anisotropy = nm.anisotropy = Math.min(an, 8);
  S.feltMat = tipped(new THREE.MeshPhysicalMaterial({map, roughness:.97, metalness:0, normalMap:nm, normalScale:new THREE.Vector2(.6, .6), specularIntensity:.18, sheen:.46, sheenRoughness:.62}), .34);
  const felt = new THREE.Mesh(fg, S.feltMat); felt.rotation.x = -Q; felt.receiveShadow = true; deck.add(felt); S.felt = felt;
  /* 木頭。漆是薄薄一層半亮的：太亮的話燈的倒影會蓋過木紋 */
  const wd = walnut(); wd.map.anisotropy = wd.nor.anisotropy = an;
  S.woodMat = lacquer(new THREE.MeshPhysicalMaterial({map:wd.map, vertexColors:true, roughness:.46, metalness:0, normalMap:wd.nor, normalScale:new THREE.Vector2(.42, .42), envMapIntensity:1.1, clearcoat:.42, clearcoatRoughness:.24}));
  S.brass = new THREE.MeshStandardMaterial({color:0xC9A552, metalness:.92, roughness:.26, side:THREE.DoubleSide});
  /* 小五金用舊一點的銅：腳套、抽屜鈕、牌尺那一線。跟桌上那圈一樣亮的話，到處都是金的 */
  S.bronze = new THREE.MeshStandardMaterial({color:0x94733c, metalness:.88, roughness:.42});

  const W = .46 / U, D = .30 / U, LIP = .016 / U, T = LIP + .012, wood = mold(), dark = .3;
  /* 桌沿：四條板子，四角 45 度斜接。剖面＝裡面一小階、平的、一道細槽、外緣磨成拇指圓、底下再退一階（光在那裡斷一下，桌面看起來才有厚度） */
  const L = [[-.01, -.04, .5], [-.01, LIP - .02], [.03, T], [.80, T], [.825, T - .045, dark], [.86, T - .045, dark], [.885, T - .002]]; for(let i = 1; i <= 7; i++){ const a = i / 7 * Q; L.push([.885 + Math.sin(a) * (W - .885), T - .002 - (1 - Math.cos(a)) * .34]); } L.push([W, -D + .17], [W - .07, -D + .13, .55], [W - .07, -D + .02, .8], [W - .11, -D, .8], [-.8, -D, .5]);
  for(let s = 0; s < 4; s++){
    /* 一條板子：從左邊的斜接縫走到右邊的。縫本身是一道淺淺的 V：最靠縫的那一排低下去、畫黑 */
    const R = [], k = A - RC, n = 9, put = (cx, a, dip) => R.push([cx + Math.cos(a) * RC, k + Math.sin(a) * RC, Math.cos(a), Math.sin(a), dip]);
    const e = .011; put(k, Q / 2, .03); put(k, Q / 2 + e, 0); for(let i = 1; i <= n; i++) put(k, Q / 2 + i / n * Q / 2, 0); for(let i = 0; i < n; i++) put(-k, Q + i / n * Q / 2, 0); put(-k, Q * 1.5 - e, 0); put(-k, Q * 1.5, .03);
    const P = mold(); sweep(P, R, L, (x, z, y, l) => [x, z - y], j => j === 0 || j === R.length - 1 ? .28 : 1); pour(wood, P, at(0, 0, 0, 0, s * Q), [1, .93, 1.04, .97][s], s * 4.7, s * 1.3 - A);
  }
  /* 桌面底下：真的電動桌，機器裝在一個矮箱子裡，四邊各一個放籌碼的抽屜，四支腳。以前底下只有一根圓柱，桌面是空的一片，燈穿過去照在地毯上，整張桌子像飄著 */
  const B = 14.4, y0 = -D, h = 1.62, yc = y0 - h / 2;
  for(let s = 0; s < 4; s++){ const m = at(0, 0, 0, 0, s * Q), add = (P, x, y, z, k, du) => pour(wood, P, m.clone().multiply(at(x, y, z)), k, du + s * 3.3, s * 1.7 + du * .3);
    add(rbox(B * 2, h, .5, .06, {grain:0}), 0, yc, B - .25, .62, 0); add(rbox(8.16, 1.16, .1, .04, {grain:0, n:1}), 0, yc, B - .02, .12, 1); add(rbox(8, 1, .16, .05, {grain:0}), 0, yc, B + .01, .78, 2.4); }
  pour(wood, rbox(B * 2 - .6, .12, B * 2 - .6, .02, {grain:0, n:1}), at(0, y0 - h + .2, 0), .3); pour(wood, rbox(7, 1.1, 7, .1, {grain:0, n:2}), at(0, y0 - h - .4, 0), .26);
  const ly = -X.TABLE_H / U;
  for(const sx of [-1, 1]) for(const sz of [-1, 1]){ const P = mold(); sweep(P, ring(1, 1, .16, 3), [[-.08, ly + .52], [.24, y0 - h], [.24, y0 - .02]].reverse(), (x, z, y, l, j) => [y, j * .16]); pour(wood, P, at(sx * (B - .62), 0, sz * (B - .62)), .8, sx * 2 + 5, sz * 1.1); }
  const wm = new THREE.Mesh(cast(wood), S.woodMat); wm.castShadow = wm.receiveShadow = true; deck.add(wm);
  /* 地上暗一片：補光沒有影子，直接照進桌底下，桌子看起來就像浮在地毯上。平常打牌的鏡頭只看得到桌沿旁邊那一點 */
  const N = 64, cv = document.createElement("canvas"); cv.width = cv.height = N; const sg = cv.getContext("2d"), si = sg.createImageData(N, N); for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){ const a = Math.abs(x + .5 - N / 2) / N * 2, b = Math.abs(y + .5 - N / 2) / N * 2; si.data[(y * N + x) * 4 + 3] = 255 * .62 * soft(0, .34, 1 - a) * soft(0, .34, 1 - b); } sg.putImageData(si, 0, 0);
  const sh = new THREE.Mesh(new THREE.PlaneGeometry(A * 2 + 9, A * 2 + 9), new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cv), transparent:true, depthWrite:false})); sh.rotation.x = -Q; sh.position.y = ly + .07; sh.renderOrder = 1; deck.add(sh);
  /* 桌布和木頭之間壓一條細銅線 */
  const tube = []; for(let i = 0; i <= 8; i++){ const a = i / 8 * Math.PI; tube.push([-Math.cos(a) * .036 - .02, LIP - .012 + Math.sin(a) * .036]); } deck.add(new THREE.Mesh(frameGeo(A, RC, tube, 18), S.brass));
  const met = mold(); for(const sx of [-1, 1]) for(const sz of [-1, 1]) pour(met, sweep(mold(), ring(1, 1, .16, 3), [[-.10, ly], [-.055, ly + .5], [-.075, ly + .54]].reverse(), () => [0, 0]), at(sx * (B - .62), 0, sz * (B - .62)), 1);
  for(let s = 0; s < 4; s++) for(const x of [-1.9, 1.9]) pour(met, from(new THREE.SphereGeometry(.13, 12, 8)), at(0, 0, 0, 0, s * Q).multiply(at(x, yc, B + .2)), 1);
  const mt = new THREE.Mesh(cast(met), S.bronze); mt.receiveShadow = true; deck.add(mt);
}

/* ================= 椅子 ================= */
/* 外形、高度、歪一點的角度都照 stage11.js 的 chair()：腳 .42、坐墊頂 1.42、椅背中心 1.98 後仰 .13、扶手頂 1.785。四張用同一組形狀（以前一張一份）。
   一張椅子三塊：木頭、布、銅 */
export function buildChairs(S, scene, dist){
  const K = 1 / U, LEG = .42, wood = mold(), cloth = mold(), met = mold(), back = at(0, LEG + 1.56, -.86, -.13), on = (x, y, z, rx, ry) => back.clone().multiply(at(x, y, z, rx, ry));
  /* 腳：上粗下細、銅腳套 */
  for(const sx of [-1, 1]) for(const sz of [-1, 1]){ pour(wood, from(new THREE.CylinderGeometry(.095, .058, LEG, 14), [LEG * K, 1.3]), at(sx * .82, LEG / 2, sz * .75), .9, sx * 3 + 7, sz); pour(met, from(new THREE.CylinderGeometry(.062, .056, .055, 14)), at(sx * .82, .028, sz * .75), 1); }
  /* 座框與前裙板 */
  pour(wood, rbox(1.80, .50, 1.76, .05, {k:K, grain:0}), at(0, LEG + .25, 0), .86, 2, 1.2); pour(wood, rbox(1.66, .30, .09, .035, {k:K, grain:0}), at(0, LEG + .25, .90), 1, 8, .4);
  /* 坐墊：中間鼓、往邊緩緩低下去；上下兩道滾邊 */
  const crown = (x, y, z) => [-.045 * soft(0, .3, .85 - Math.abs(x)) * soft(0, .3, .83 - Math.abs(z)), 1];
  pour(cloth, rbox(2.00, .475, 1.96, .15, {on:[3], div:[14, 1, 14], k:K, bend:crown}), at(0, LEG + .7175, .02), 1);
  for(const y of [.194, -.194]) pour(cloth, welt(1.922, 1.882, .107, .024), at(0, LEG + .7175 + y, .02), .86);
  /* 椅背：六顆釘扣把布拉進去，扣子之間拉出淺淺的溝，溝離扣子越遠越淺 */
  const BX = [-.52, 0, .52], BY = [-.02, .58], dent = (x, y) => { let h = 0, c = 0; for(const a of BX) for(const b of BY){ const d = Math.hypot(x - a, y - b); h += .085 * Math.exp(-d * d / .0045) + .035 * Math.exp(-d * d / .03); c += Math.exp(-d * d / .007); }
    const near = (v, l) => Math.min(...l.map(a => Math.abs(v - a))), fold = d => Math.exp(-d * d / .0006) + .35 * Math.exp(-d * d / .005), nx = near(x, BX), ny = near(y, BY); h += .020 * fold(nx) * (.35 + .65 * Math.exp(-ny / .16)) + .016 * fold(ny) * (.25 + .75 * Math.exp(-nx / .14)); c += .5 * fold(nx) * (.3 + .7 * Math.exp(-ny / .16)) + .4 * fold(ny) * (.2 + .8 * Math.exp(-nx / .14)); return [h, c]; };
  pour(cloth, rbox(2.00, 1.80, .46, .15, {on:[5], div:[60, 54, 1], k:K, bend:(x, y) => { const e = soft(0, .12, Math.min(.85 - Math.abs(x), .75 - Math.abs(y))), [h, c] = dent(x, y); return [h * e, 1 - .42 * Math.min(1, c) * e]; }}), back, 1);
  for(const z of [.185, -.185]) pour(cloth, welt(1.922, 1.722, .107, .024), on(0, 0, z, Q), .86);
  for(const x of BX) for(const y of BY){ const b = new THREE.SphereGeometry(.052, 14, 7, 0, Math.PI * 2, 0, Q); b.scale(1, .45, 1); pour(cloth, from(b, [.3, .6]), on(x, y, .118, Q), .8); }
  pour(wood, slab(2.06, .18, .52, .09, .075, K), on(0, .97, 0), 1, 3.4, 2.2);
  /* 扶手：軟包外側微微鼓、前後各一圈滾邊，上面一塊木蓋 */
  for(const sx of [-1, 1]){
    pour(cloth, rbox(.36, .70, 1.86, .10, {on:[0, 1], div:[1, 6, 10], k:K, bend:(x, y, z) => [-.02 * soft(0, .2, .25 - Math.abs(y)) * soft(0, .3, .83 - Math.abs(z)), 1]}), at(sx * .99, LEG + .94, -.06), 1, sx * .3, 0);
    for(const z of [.901, -.901]) pour(cloth, welt(.312, .652, .071, .022, 28), at(sx * .99, LEG + .94, -.06 + z, Q), .86);
    pour(wood, slab(1.92, .10, .44, .13, .045, K), at(sx * .99, LEG + 1.315, -.06, 0, Q), 1, sx * 4 + 6, sx * .9 + 1);
  }
  const wv = weave(); wv.repeat.set(1 / WV, 1 / WV); wv.anisotropy = Math.min(8, S.maxAniso);
  const wm = lacquer(S.woodMat.clone()); wm.color.setRGB(.62, .58, .55); wm.clearcoat = .28; wm.clearcoatRoughness = .36; wm.roughness = .52;
  const cm = rim(tipped(new THREE.MeshPhysicalMaterial({color:0x1d4034, vertexColors:true, roughness:.92, metalness:0, specularIntensity:.3, sheen:.55, sheenRoughness:.5, sheenColor:new THREE.Color(0x6a917c), normalMap:wv, normalScale:new THREE.Vector2(.55, .55)}), .7));
  const parts = [[cast(wood), wm], [cast(cloth), cm], [cast(met), S.bronze]];
  return [0, 1, 2, 3].map(i => {
    const c = new THREE.Group(), g = new THREE.Group(), rnd = X.mulberry32(3 + i * 17), a = i * Q; g.rotation.y = (rnd() - .5) * .13; g.position.x = (rnd() - .5) * .10; for(const [q, m] of parts){ const o = new THREE.Mesh(q, m); o.castShadow = o.receiveShadow = true; g.add(o); }
    c.add(g); c.position.set(Math.sin(a) * dist, -X.TABLE_H, Math.cos(a) * dist); c.rotation.y = a + Math.PI; scene.add(c); if(!i) c.visible = false; return c;
  });
}

/* ================= 牌尺 ================= */
/* 我這邊的牌斜靠在一條胡桃木上：後面一道斜背托著牌背，前面一道矮唇擋住牌腳，兩頭各一塊擋頭把溝封起來。
   斜背和溝底的位置牌在用（handPose），不准動 */
export function buildRack(S, deck){
  const g = new THREE.Group(); deck.add(g); S.rack = g; S.rackBars = []; S.rackGeo = {};
  /* 平躺在燈正下方：桌沿那種漆會映出一整片燈，木紋變成灰的一條一條。漆收掉 */
  const m0 = lacquer(S.woodMat.clone()); m0.roughness = .62; m0.clearcoat = .12; m0.clearcoatRoughness = .5; m0.normalScale.set(.25, .25); m0.envMapIntensity = .8;
  const wire = new THREE.BoxGeometry(1, .022, .022);
  for(let i = 0; i < 2; i++){ const b = new THREE.Group(), m = new THREE.Mesh(wire, m0); m.castShadow = m.receiveShadow = true; b.add(m); const l = new THREE.Mesh(wire, S.bronze); b.add(l); g.add(b); S.rackBars.push({b, m, l}); }
}
/* foot＝墊高多少：直拿的時候後面那排架高，底下要有板子落到桌上，不然從旁邊看是浮在半空的一塊木頭，側板像插進旁邊的牌裡 */
function rackGeo(len, foot){
  const M = mold(), L = [[-.95, -foot, .6], [-.93, .16]]; for(let i = 1; i <= 8; i++){ const a = i / 8 * Q; L.push([-.93 + (1 - Math.cos(a)) * .16, .16 + Math.sin(a) * .345]); } L.push([-.70, .505], [-.655, .485], [-.62, .45], [-.44, .155, .7], [-.41, .13, .55], [-.34, .13, .8], [.30, .13, .85], [.36, .135, .55], [.385, .16, .6], [.40, .225], [.425, .258], [.46, .27], [.555, .27], [.595, .255], [.62, .215], [.62, .03], [.59, 0, .6]);
  /* 長的那一根：剖面拉直 */
  const R = [[-len / 2, 0, 0, 1], [len / 2, 0, 0, 1]]; sweep(M, R, L, (x, z, y, l) => [x + 3, l * 1 + 1.1]);
  /* 擋頭：照剖面的外形再大一圈，端面是另一塊木頭（紋路直的） */
  const s = new THREE.Shape([[-.97, -foot], [-.96, .22], [-.90, .44], [-.80, .56], [-.68, .57], [-.56, .50], [-.30, .33], [.10, .31], [.50, .32], [.62, .27], [.66, .18], [.66, 0], ...(foot ? [[.44, 0], [.44, -foot]] : [])].map(p => new THREE.Vector2(p[0], p[1])));      /* 往下只做到前面那排的背後，兩塊側板才不會疊在同一個平面上 */
  const ex = new THREE.ExtrudeGeometry(s, {depth:.10, bevelEnabled:true, bevelThickness:.035, bevelSize:.03, bevelOffset:-.03, bevelSegments:3}), p = ex.attributes.position; ex.setIndex(Array.from({length:p.count}, (_, i) => i)); const t = ex.attributes.uv; for(let i = 0; i < p.count; i++) t.setXY(i, p.getX(i) + 1, p.getY(i) + 1.9);
  const E = from(ex); for(const k of [-1, 1]) pour(M, E, at(k * (len / 2 + .05), 0, 0, 0, -Q).multiply(at(0, 0, -.05)), .82, k * 3 + 4, 0);
  return cast(M);
}
/* 視窗大小變了：牌尺跟著手牌放大。長度只有兩種（一排、兩排），各做一份，擋頭才不會被拉寬；兩排的後面那排多一截落地的板子 */
export function fitRack(S){
  const n = S.rows === 2 ? 9.5 : 18.1, geo = i => S.rackGeo[n + i] || (S.rackGeo[n + i] = rackGeo(n, i * S.tier)); S.rackBars.forEach((x, i) => { x.b.visible = i < S.rows; if(i < S.rows) x.m.geometry = geo(i); x.m.scale.setScalar(S.hs); x.l.scale.set(n * S.hs, S.hs, S.hs); x.l.position.set(0, .266 * S.hs, .51 * S.hs); x.b.position.set(0, i * S.tier * S.hs, S.mz - i * S.tz * S.hs); });
}
