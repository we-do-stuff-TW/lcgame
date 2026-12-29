/* 連莊的旗子共用：畫布、浮雕、金料、補間 */
import { THREE, glyphPath, reduced } from "./show_kit.js";
export { mulberry32, noiseField, sampler } from "./stage11.js";
export { THREE, reduced };
export const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (a, b, c) => Math.max(b, Math.min(c, a)), mix = (a, b, k) => a + (b - a) * k;
/* 連幾：十、十一、二十、二十一……引擎連莊沒有上限，寫到九十九（牌上的五寫作「伍」，毛筆字也只有這一個） */
export const NUM = n => { const D = "一二三四伍六七八九", m = clamp(n, 1, 99), t = Math.floor(m / 10), o = m % 10; return (t > 1 ? D[t - 1] : "") + (t ? "十" : "") + (o ? D[o - 1] : ""); };
export const E = {out:t => 1 - Math.pow(1 - t, 3), in2:t => t * t, io:t => t < .5 ? 4 * t * t * t : 1 - Math.pow(2 - 2 * t, 3) / 2, lin:t => t};
export const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = Math.round(w); c.height = Math.round(h); return [c, c.getContext("2d", {willReadFrequently:true})]; };
/* 毛筆字（沒有現成的「十」，拿「一」橫豎各寫一筆）。s＝字高（畫布的點）、fat＝筆畫加粗、sy＝拉高（字躺著、立著看都會被壓扁，先拉回來） */
export const word = (g, ch, x, y, s, o) => { o = o || {}; if(ch.length > 1){ /* 兩個字以上擠進一個字的格子：上下疊、各自縮小 */ const k = ch.length, q = s / k * 1.12, dy = s * (o.sy || 1) / k; for(let i = 0; i < k; i++) word(g, ch[i], x, y + (i - (k - 1) / 2) * dy, q, Object.assign({}, o, {sy:(o.sy || 1) / 1.12})); return; }
  const p = new Path2D(ch === "十" ? undefined : glyphPath(ch)); if(ch === "十"){ const one = new Path2D(glyphPath("一")); p.addPath(one, {a:1, b:0, c:0, d:1, e:0, f:-90}); p.addPath(one, {a:0, b:1.02, c:.92, d:0, e:0, f:20}); } g.save(); g.translate(x, y); g.scale(s / 1000, s / 1000 * (o.sy || 1)); g.lineJoin = "round"; g.lineWidth = o.fat === undefined ? 30 : o.fat; if(o.line){ g.stroke(p); } else{ g.fill(p); g.stroke(p); } g.restore(); };
export const tex = (K, c, srgb) => { const t = new THREE.CanvasTexture(c); if(srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = K.S.maxAniso || 8; t.generateMipmaps = true; K.on(() => t.dispose()); return t; };
/* 灰階高度→法線。先糊開再算差分，浮雕的邊才是圓的。不用 canvas 的 filter（iPhone 不認）。
   一張一千點見方的要算四五十毫秒：reliefIn 每算幾十列就讓一次手，等待的畫面一格算一點（grab_ready.js）；急著要的用 relief，一口氣算完 */
export function* reliefIn(K, c, k, rad){
  const w = c.width, h = c.height, src = c.getContext("2d").getImageData(0, 0, w, h).data; yield; let a = new Float32Array(w * h), b = new Float32Array(w * h); for(let i = 0; i < a.length; i++) a[i] = src[i * 4] / 255; yield;
  const r = rad === undefined ? 2 : rad, n = 1 / (r * 2 + 1); if(r) for(let pass = 0; pass < 2; pass++){
    for(let y = 0; y < h; y++){ const o = y * w; let s = 0; for(let x = -r; x <= r; x++) s += a[o + clamp(x, 0, w - 1)]; for(let x = 0; x < w; x++){ b[o + x] = s * n; s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]; } if(y % 64 === 63) yield; }
    for(let x = 0; x < w; x++){ let s = 0; for(let y = -r; y <= r; y++) s += b[clamp(y, 0, h - 1) * w + x]; for(let y = 0; y < h; y++){ a[y * w + x] = s * n; s += b[Math.min(h - 1, y + r + 1) * w + x] - b[Math.max(0, y - r) * w + x]; } if(x % 64 === 63) yield; } }
  const [o, g] = canvas(w, h), im = g.createImageData(w, h), d = im.data;
  for(let y = 0; y < h; y++){ for(let x = 0; x < w; x++){ const i = y * w + x, dx = (a[y * w + Math.max(0, x - 1)] - a[y * w + Math.min(w - 1, x + 1)]) * k, dy = (a[Math.min(h - 1, y + 1) * w + x] - a[Math.max(0, y - 1) * w + x]) * k, L = 1 / Math.sqrt(dx * dx + dy * dy + 1), j = i * 4; d[j] = (dx * L * .5 + .5) * 255; d[j + 1] = (dy * L * .5 + .5) * 255; d[j + 2] = (L * .5 + .5) * 255; d[j + 3] = 255; } if(y % 64 === 63) yield; }
  g.putImageData(im, 0, 0); return tex(K, o);
}
/* 一格做一點的那種，一口氣做完 */
export const rush = g => { let r; do r = g.next(); while(!r.done); return r.value; };
export const relief = (K, c, k, rad) => rush(reliefIn(K, c, k, rad));
/* 粗糙度放綠、金屬放藍（three 讀的就是這兩格） */
export const orm = (rough, metal) => `rgb(0,${Math.round(rough * 255)},${Math.round(metal * 255)})`;
/* 書房的環境光很暗，純金屬只照得出一片褐色；留一點漫射，燈打下來才是金的 */
export const gold = o => new THREE.MeshPhysicalMaterial(Object.assign({color:0xffbe3c, metalness:.78, roughness:.22, envMapIntensity:3.4, emissive:0x6a3600, emissiveIntensity:.6, clearcoat:.5, clearcoatRoughness:.1}, o));
/* 視窗大小變了要重擺：直接到終點，不要再演一次 */
export const quick = {on:false}, still = () => reduced || quick.on;
/* 演一段：f(0→1)。只有在演的時候牌桌才一直重畫，演完就停 */
export const run = (K, ms, f, o) => new Promise(ok => { o = o || {}; const e = o.ease || E.out; if(still()){ f(1, 1); K.wake(); return ok(); } const t0 = performance.now() + (o.delay || 0), off = K.tick((_, t) => { const k = clamp((performance.now() - t0) / ms, 0, 1); if(performance.now() < t0) return; f(e(k), k); if(k >= 1){ off(); ok(); } }); });
export const pan = r => ({pan:[0, .55, 0, -.55][r], far:[0, .3, .5, .3][r]});
