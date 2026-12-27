/* 三種旗子共用：會動的布、布的料子、畫布、架子、繩和穗 */
import { THREE, V, clamp, mix, canvas, word, tex, relief, orm, gold, still } from "./lian_kit.js";

/* ---- 布 ----
   一塊布＝一堆點，每一點記自己在布上的位置 (u, v)，可以超出 0–1：旗牙、流蘇就是從布邊再長出去的。
   f(u, v, o) 說那一點現在在哪：o＝[x, y, z, 明暗]。
   外形一律用三角形切出來，不用透明圖挖：牆角陰影那一步會用自己的材質重畫、不認透明，挖出來的洞會變成一塊髒的方形。
   那一步也只畫正面：往左邊掛的布（flip）三角形要跟著反過來，不然整塊被當成背面跳過，後面書櫃的陰影就印到布上 */
export class Cloth {
  constructor(part, mat, f, o){
    o = o || {}; const n = part.at.length / 2, g = new THREE.BufferGeometry(), a = (k, d) => { const b = new THREE.BufferAttribute(d, k); b.setUsage(THREE.DynamicDrawUsage); return b; };
    this.at = part.at; this.f = f; this.n = n; this.P = new Float32Array(n * 3); this.N = new Float32Array(n * 3); this.C = new Float32Array(n * 3).fill(1); this.tint = part.tint;
    g.setAttribute("position", a(3, this.P)); g.setAttribute("normal", a(3, this.N)); g.setAttribute("color", a(3, this.C)); const uv = new Float32Array(n * 2); for(let i = 0; i < n; i++){ uv[i * 2] = o.mirror ? 1 - part.at[i * 2] : part.at[i * 2]; uv[i * 2 + 1] = 1 - part.at[i * 2 + 1]; } g.setAttribute("uv", new THREE.BufferAttribute(uv, 2)); const I = o.flip ? part.I.map((_, i, L) => L[i % 3 === 1 ? i + 1 : i % 3 === 2 ? i - 1 : i]) : part.I; g.setIndex(I); this.I = I;
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = o.cast !== false; /* 不收影子：燈在桌子正上方，布幾乎跟光平行，那種角度的軟影子會變成一條一條的髒紋 */
  }
  draw(){
    const {P, N, C, at, I, n, f, tint} = this, o = [0, 0, 0, 1]; for(let i = 0; i < n; i++){ o[3] = 1; f(at[i * 2], at[i * 2 + 1], o); const j = i * 3, k = o[3] * (tint ? tint[i] : 1); P[j] = o[0]; P[j + 1] = o[1]; P[j + 2] = o[2]; C[j] = C[j + 1] = C[j + 2] = k; }
    N.fill(0); for(let t = 0; t < I.length; t += 3){ const a = I[t] * 3, b = I[t + 1] * 3, c = I[t + 2] * 3, ux = P[b] - P[a], uy = P[b + 1] - P[a + 1], uz = P[b + 2] - P[a + 2], vx = P[c] - P[a], vy = P[c + 1] - P[a + 1], vz = P[c + 2] - P[a + 2], x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx; for(const q of [a, b, c]){ N[q] += x; N[q + 1] += y; N[q + 2] += z; } }
    for(let j = 0; j < N.length; j += 3){ const l = Math.hypot(N[j], N[j + 1], N[j + 2]) || 1; N[j] /= l; N[j + 1] /= l; N[j + 2] /= l; }
    const A = this.mesh.geometry.attributes; A.position.needsUpdate = A.normal.needsUpdate = A.color.needsUpdate = true;
  }
}
/* 一整片：每一直排從 lo(u) 到 hi(u)，下緣想切成什麼形狀都可以 */
export const grid = (nx, ny, hi, lo) => { const at = [], I = []; for(let j = 0; j <= ny; j++) for(let i = 0; i <= nx; i++){ const u = i / nx, a = lo ? lo(u) : 0, b = hi ? hi(u) : 1; at.push(u, a + (b - a) * j / ny); } for(let j = 0; j < ny; j++) for(let i = 0; i < nx; i++){ const a = j * (nx + 1) + i, b = a + nx + 1; I.push(a, b, a + 1, a + 1, b, b + 1); } return {at, I}; };
/* 流蘇：沿著下緣 hi(u) 一根一根往下長 len，粗細長短差一點，深淺也差一點 */
export const fringe = (n, len, hi, rnd, m) => { const at = [], I = [], tint = []; m = m || 3; for(let i = 0; i < n; i++){ const u = (i + .5) / n, w = .60 / n, v = hi(u), L = len * (.92 + rnd() * .12), k = .62 + rnd() * .5, b = at.length / 2; for(let j = 0; j <= m; j++){ const t = j / m, d = w * (.5 - t * .12); at.push(u - d, v + L * t, u + d, v + L * t); tint.push(k * (1 - t * .22), k * (1 - t * .22)); } for(let j = 0; j < m; j++){ const a = b + j * 2; I.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); } } return {at, I, tint}; };
/* 旗牙：沿著一條邊一片一片的火焰形。edge(t) 回邊上的點，out＝往外的方向，都是布上的座標；asp＝布的高寬比，斜的才不會歪 */
export const teeth = (n, edge, out, size, lean) => { const at = [], I = [], tint = [], M = 5; for(let k = 0; k < n; k++){ const a = edge(k / n), b = edge((k + 1) / n), base = at.length / 2; for(let j = 0; j <= M; j++){ const t = j / M, w = (1 - Math.pow(t, 1.35)), c = t * t * (lean || 0), px = q => a[0] + (b[0] - a[0]) * (.5 + q * w * .5 + c) + out[0] * size * t, py = q => a[1] + (b[1] - a[1]) * (.5 + q * w * .5 + c) + out[1] * size * t; at.push(px(-1), py(-1), px(1), py(1)); tint.push(.72 + .28 * t, .72 + .28 * t); } for(let j = 0; j < M; j++){ const q = base + j * 2; if(out[0] * (b[1] - a[1]) - out[1] * (b[0] - a[0]) < 0) I.push(q, q + 2, q + 1, q + 1, q + 2, q + 3); else I.push(q, q + 1, q + 2, q + 1, q + 3, q + 2); } } return {at, I, tint}; };
export const join = (...L) => { const at = [], I = [], tint = []; for(const p of L){ const b = at.length / 2; at.push(...p.at); I.push(...p.I.map(i => i + b)); tint.push(...(p.tint || p.at.filter((_, i) => i % 2).map(() => 1))); } return {at, I, tint}; };
/* 滾邊的繩：沿著布上的一條路走，一圈亮一圈暗就是搓過的 */
export class Cord {
  constructor(path, r, mat, f, o){ this.path = path; this.r = r; this.f = f; const n = path.length, S = this.S = 6, I = [], g = new THREE.BufferGeometry(), C = new Float32Array(n * S * 3); this.P = new Float32Array(n * S * 3); this.N = new Float32Array(n * S * 3); for(let i = 0; i < n; i++) for(let s = 0; s < S; s++){ const k = .62 + .38 * (.5 + .5 * Math.sin(i * 1.9 + s * Math.PI * 2 / S)); C.fill(k, (i * S + s) * 3, (i * S + s) * 3 + 3); if(i < n - 1){ const a = i * S + s, b = i * S + (s + 1) % S; I.push(a, b, a + S, a + S, b, b + S); } }
    g.setAttribute("position", new THREE.BufferAttribute(this.P, 3)); g.setAttribute("normal", new THREE.BufferAttribute(this.N, 3)); g.setAttribute("color", new THREE.BufferAttribute(C, 3)); g.setIndex(I); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.castShadow = !(o && o.cast === false); }
  draw(){ const {path, P, N, S, r, f} = this, n = path.length, o = [0, 0, 0, 1], Q = []; for(const p of path){ f(p[0], p[1], o); Q.push(o[0], o[1], o[2]); }
    for(let i = 0; i < n; i++){ const a = Math.max(0, i - 1) * 3, b = Math.min(n - 1, i + 1) * 3; let tx = Q[b] - Q[a], ty = Q[b + 1] - Q[a + 1], tz = Q[b + 2] - Q[a + 2], l = Math.hypot(tx, ty, tz) || 1; tx /= l; ty /= l; tz /= l; let ex = ty, ey = -tx, el = Math.hypot(ex, ey) || 1; ex /= el; ey /= el; const fx = -tz * ey, fy = tz * ex, fz = tx * ey - ty * ex; for(let s = 0; s < S; s++){ const t = s / S * Math.PI * 2, c = Math.cos(t), d = Math.sin(t), x = ex * c + fx * d, y = ey * c + fy * d, z = fz * d, j = (i * S + s) * 3; N[j] = x; N[j + 1] = y; N[j + 2] = z; P[j] = Q[i * 3] + x * r; P[j + 1] = Q[i * 3 + 1] + y * r; P[j + 2] = Q[i * 3 + 2] + z * r; } }
    this.mesh.geometry.attributes.position.needsUpdate = this.mesh.geometry.attributes.normal.needsUpdate = true; }
}

/* ---- 料子 ----
   書房那一角很暗，布放過去只剩一塊黑。整片自己發光又會把褶子洗平，所以發光的那一份也照著褶子算明暗：
   等於在每面旗的左上方掛一盞只照它的小燈。緞面的反光只看褶子往左往右轉多少（絲是直的，光順著絲拉成一條一條），
   照一般的算法，從上往下看的鏡頭永遠對不到那一道光，緞子就變成一塊色紙。
   lit＝[底, 受光, 反光]、sheen＝緞面反光的顏色 */
export function fabric(o){
  const lit = {value:V(...(o.lit || [.10, .75, .5]))}, sheen = {value:new THREE.Color(o.gloss === undefined ? 0xffffff : o.gloss)}, key = {value:o.key || V(-.5, .6, .75)}, up = {value:o.up || V(0, 1, 0)}, p = Object.assign({vertexColors:true, side:THREE.DoubleSide, metalness:0, roughness:.6, envMapIntensity:.8}, o.mat), m = new THREE.MeshPhysicalMaterial(p); m.userData.u = {lit, sheen, key, up}; m.customProgramCacheKey = () => "lianflag";
  m.onBeforeCompile = s => { Object.assign(s.uniforms, {uLit:lit, uGloss:sheen, uKey:key, uUp:up}); s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nuniform vec3 uLit, uGloss, uKey, uUp;\n#ifdef USE_COLOR\n#define SHADE vColor.r\n#else\n#define SHADE 1.\n#endif").replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
    { vec3 kl = normalize((viewMatrix * vec4(uKey, 0.)).xyz), ke = normalize(vViewPosition), ku = normalize((viewMatrix * vec4(uUp, 0.)).xyz), kh = kl + ke; kh = normalize(kh - ku * dot(kh, ku)); vec3 kn = normal - ku * dot(normal, ku) * .85; kn = normalize(kn); float kw = max(dot(normal, kl) * .62 + .38, 0.), ks = 1. - clamp(roughnessFactor, 0., 1.);
      totalEmissiveRadiance += diffuseColor.rgb * (uLit.x + uLit.y * kw * kw) + mix(uGloss * .30 + diffuseColor.rgb * 2.2, diffuseColor.rgb * 2.4, metalnessFactor) * pow(max(dot(kn, kh), .0001), mix(4., 110., ks * ks)) * ks * uLit.z * SHADE; }`); };
  return m;
}
/* 一塊畫布三張圖一起畫：顏色、高低、粗糙＋金屬 */
export function board(w, h, ppu, base){
  const W = Math.round(w * ppu), H = Math.round(h * ppu), [cc, c] = canvas(W, H), [hc, g] = canvas(W, H), [oc, o] = canvas(W, H), P = {W, H, u:ppu, w, h, cc, hc, oc, c, g, o};
  P.ink = (st, f) => { [[c, st[0]], [g, st[1]], [o, st[2]]].forEach(([G, s]) => { if(s === undefined || s === null) return; G.save(); G.fillStyle = G.strokeStyle = s; f(G); G.restore(); }); }; P.ink(base, G => G.fillRect(0, 0, W, H));
  P.all = f => [c, g, o].forEach(f);
  /* 布紋：一小塊紋樣鋪滿，乘上去 */
  P.weave = (n, cell, k, only) => { const [q, G] = canvas(n, n); for(let y = 0; y < n; y++) for(let x = 0; x < n; x++){ const v = cell(x, y); G.fillStyle = v > 0 ? `rgba(255,255,255,${v * k})` : `rgba(0,0,0,${-v * k})`; G.fillRect(x, y, 1, 1); } for(const D of only || [c, g]){ D.save(); D.fillStyle = D.createPattern(q, "repeat"); D.fillRect(0, 0, W, H); D.restore(); } };
  return P;
}
export const dress = (K, P, m, k, rad) => { const old = [m.map, m.normalMap, m.roughnessMap]; m.map = tex(K, P.cc, true); m.normalMap = relief(K, P.hc, k || 2.4, rad === undefined ? 1 : rad); m.roughnessMap = m.metalnessMap = tex(K, P.oc); m.roughness = m.metalness = 1; if(old[0]) for(const t of old) t.dispose(); m.needsUpdate = true; return m; };
/* 畫一幅布要幾十毫秒，四幅擠在同一格就會卡一下：每畫完一幅讓畫面先走一格 */
export const breathe = () => still() ? null : new Promise(r => requestAnimationFrame(r));
/* 字：先鋪一圈襯底（鼓起來的影子），再填繡線。line＝繡線的走向（弧度） */
export function stitch(P, ch, x, y, s, o){
  const {sy, fat, rim, rimFat, fill, hi, line, step} = Object.assign({sy:1, fat:34, rimFat:110, step:7}, o); if(rim) P.ink([rim[0], rim[1], rim[2]], G => word(G, ch, x, y, s, {sy, fat:rimFat}));
  const L = Math.ceil(s * 1.3), M = Math.ceil(s * sy * 1.3); [[P.c, fill[0], hi], [P.g, fill[1], null], [P.o, fill[2], null]].forEach(([G, st, light]) => { const [q, D] = canvas(L, M); D.fillStyle = D.strokeStyle = st; word(D, ch, L / 2, M / 2, s, {sy, fat}); if(line !== undefined && G !== P.o){ D.globalCompositeOperation = "source-atop"; D.translate(L / 2, M / 2); D.rotate(line); D.strokeStyle = G === P.c ? (light || "rgba(255,240,190,.5)") : "rgba(0,0,0,.42)"; D.lineWidth = step * .36; const R = Math.max(L, M); D.beginPath(); for(let i = -R; i < R; i += step){ D.moveTo(-R, i); D.lineTo(R, i); } D.stroke(); } G.drawImage(q, x - L / 2, y - M / 2); });
}

/* ---- 架子 ---- */
export const lathe = (pts, mat, n) => { const m = new THREE.Mesh(new THREE.LatheGeometry(pts.map(p => new THREE.Vector2(p[0], p[1])), n || 20), mat); m.castShadow = true; return m; };
export const parts = () => ({black:new THREE.MeshPhysicalMaterial({color:0x1a0d09, roughness:.26, clearcoat:1, clearcoatRoughness:.08, envMapIntensity:2.2, emissive:0x140805, emissiveIntensity:.6}), brass:gold({roughness:.26, emissiveIntensity:.75})});
/* 一支黑漆柱：腳、銅箍、柱頭。r＝粗、H＝到橫桿多高 */
export function post(M, r, H, top){
  const g = new THREE.Group(); g.add(lathe([[0, 0], [r * 3.1, 0], [r * 3.1, r * .5], [r * 2.6, r * .9], [r * 1.25, r * 1.5], [r, r * 2.4], [r, H]], M.black)); for(const y of [r * 2.6, H * .5, H - r * 2.4]) g.add(ring(M, r * 1.12, y, r * .8));
  const cap = lathe([[r * 1.05, 0], [r * 1.5, r * .25], [r * 1.5, r * .6], [r * .7, r], [r * .7, r * 1.4], [r * 1.35, r * 2.1], [r * 1.5, r * 2.9], [r * 1.05, r * 3.8], [r * .3, r * 4.5], [0, r * 4.9]], M.brass); cap.position.y = H + (top || 0); g.add(cap); return g;
}
export const ring = (M, r, y, h) => { const m = lathe([[r * .9, 0], [r * 1.06, h * .12], [r * 1.06, h * .88], [r * .9, h]], M.brass); m.position.y = y - h / 2; return m; };
export const rod = (mat, r, len) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, 1, 16), mat); m.rotation.z = Math.PI / 2; m.scale.y = len; m.castShadow = true; return m; };
/* 穗子：結、珠、一把絲。原點在繩頭，往下掛；s＝全長 */
export function tassel(silk, bead, s, r){
  const g = new THREE.Group(), L = new THREE.LatheGeometry([[0, 0], [.02, 0], [.02, -.16], [.075, -.18], [.10, -.24], [.075, -.30], [.05, -.31], [.115, -.36], [.125, -.42], [.105, -.46], [.135, -.62], [.155, -.84], [.165, -1], [0, -.985]].map(p => new THREE.Vector2(p[0] * r / .165, p[1])).reverse(), 22), C = new Float32Array(L.attributes.position.count * 3), p = L.attributes.position; for(let i = 0; i < p.count; i++){ const y = p.getY(i), a = Math.atan2(p.getX(i), p.getZ(i)); C.fill(y < -.44 ? .66 + .34 * Math.cos(a * 11) : 1, i * 3, i * 3 + 3); } L.setAttribute("color", new THREE.BufferAttribute(C, 3)); const m = new THREE.Mesh(L, silk); m.castShadow = true; g.add(m); if(bead){ const b = new THREE.Mesh(new THREE.SphereGeometry(r * .78, 18, 12), bead); b.position.y = -.22; b.scale.y = .8 / 1; g.add(b); } g.scale.set(1, s, 1); if(bead) g.children[1].scale.y = .8 / s; return g;
}

/* ---- 紋樣 ---- */
/* 如意雲：兩個往內捲的鉤加一條尾巴 */
export const cloud = (G, x, y, s, flip, lw) => { G.save(); G.translate(x, y); G.scale(flip ? -s : s, s); G.lineWidth = lw || .12; G.lineCap = "round"; G.lineJoin = "round"; const spiral = (cx, cy, r, a0, d) => { G.beginPath(); for(let i = 0; i <= 30; i++){ const t = i / 30, a = a0 + d * t * 8.2, q = r * (1 - t * .86); G[i ? "lineTo" : "moveTo"](cx + Math.cos(a) * q, cy + Math.sin(a) * q); } G.stroke(); }; spiral(-.36, 0, .36, .2, -1); spiral(.36, 0, .36, Math.PI - .2, 1); spiral(0, -.42, .30, 1.4, 1); G.beginPath(); G.moveTo(.70, .12); G.quadraticCurveTo(1.05, .42, 1.62, .22); G.moveTo(-.70, .12); G.quadraticCurveTo(-.9, .36, -1.2, .30); G.stroke(); G.restore(); };
/* 海水江崖的水：一層一層的弧，cols 由外往內 */
export const waves = (P, y0, r, cols, line) => { const {W, H} = P; for(let y = y0, k = 0; y < H + r * 2; y += r * .52, k++) for(let x = (k % 2) * r - r; x < W + r * 2; x += r * 2) cols.forEach((c, i) => { const q = r * (1 - i / cols.length * .92); P.ink(c, G => { G.beginPath(); G.arc(x, y + r, q, Math.PI, 0); G.fill(); }); if(line && !(i % 2)) P.ink(line, G => { G.lineWidth = Math.max(1, r * .055); G.beginPath(); G.arc(x, y + r, q, Math.PI, 0); G.stroke(); }); }); };
/* 團花：一圈一圈的花瓣，每瓣由深到淺疊四層（繡花的暈色）。rows 由外到內：[幾瓣, 錯開, 外半徑, 內半徑, 瓣寬, 四個顏色] */
export const flower = (P, x, y, r, rows, line, heart) => { for(const [n, a, ro, ri, w, cols] of rows) for(let k = 0; k < n; k++) cols.forEach((c, i) => P.ink([c, ["#8c8c8c", "#a4a4a4", "#bababa", "#cccccc"][i], orm(.40, 0)], G => { const q = 1 - i * .23; G.translate(x, y); G.rotate((k + a) / n * Math.PI * 2); const o = -(ri + (ro - ri) * (1 - q) * .10) * r, e = -(ri + (ro - ri) * (1 - (1 - q) * .75)) * r, m = w * r * q; G.beginPath(); G.moveTo(0, o); G.bezierCurveTo(m, o, m * 1.25, e + (o - e) * .22, 0, e); G.bezierCurveTo(-m * 1.25, e + (o - e) * .22, -m, o, 0, o); G.fill(); if(!i){ G.strokeStyle = G === P.c ? line[0] : G === P.g ? line[1] : line[2]; G.lineWidth = Math.max(1.2, r * .035); G.stroke(); } })); if(heart) P.ink(heart, G => { G.beginPath(); G.arc(x, y, r * .15, 0, 7); G.fill(); }); };
