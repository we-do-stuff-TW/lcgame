/* 毛筆字真的照筆順寫出來、底下一灘有厚度的漆墨。吃碰槓胡的按鈕（show_act.js）用；漆色、震桌子喊牌（show_call.js）也用。
   字的輪廓是 glyphPath；STROKE 是照同一個字描的筆順中線（同一套座標：原點在字心、1000＝全形字）。
   每個畫素找離它最近的那一筆：走到第幾成（什麼時候寫到它）、這一筆寫到哪（尾巴會乾、會飛白）、離中線多遠（筆毛的紋路順著筆走）。
   自己一塊小的 WebGL 畫布，不進牌桌的後處理：漆的顏色才不會被色調映射洗掉。 */
import { glyphPath } from "./show_kit.js";
import { LACQ, rgb, seeded } from "./brush.js";
export { LACQ, rgb, seeded };

export const STROKE = {
  "吃":["-440 -180 -375 -130 -370 0 -365 180", "-420 -165 -300 -195 -180 -225 -90 -195 -165 -50 -180 90", "-340 110 -230 100 -130 90", "0 -410 60 -340 20 -200 -60 -95", "60 -220 250 -245 400 -235", "-100 -60 100 -80 240 -80 150 20 40 160 0 290 90 380 280 385 420 340 370 240 310 140"],
  "碰":["-390 -290 -340 -230 -200 -260 -90 -260", "-260 -200 -270 -80 -340 80 -400 240 -450 350", "-330 20 -305 120 -300 380", "-290 50 -150 20 -90 30 -130 150 -130 330", "-280 320 -120 310", "40 -380 80 -310 110 -240", "270 -420 300 -350 220 -240", "-50 -200 0 -150 200 -190 330 -210 410 -180", "120 -140 125 100 125 310", "245 -150 240 100 235 310", "-30 10 20 100 40 190", "340 -55 380 0 340 90 300 170", "-80 330 -20 380 200 335 360 310 460 360"],
  "槓":["-430 -180 -360 -110 -200 -150 -90 -160", "-270 -440 -190 -370 -185 -100 -180 150 -180 350 -230 390 -300 330 -370 240", "-200 -90 -300 50 -400 150 -470 200", "-160 -90 -130 -40 -110 20", "-30 -330 60 -310 250 -360 390 -350", "190 -290 185 -190", "-80 -180 0 -140 250 -180 370 -200 490 -180", "0 -70 40 0 30 220", "60 -70 230 -90 330 -100 310 50 320 240", "80 30 240 20", "80 130 240 120", "40 230 180 215 270 210", "110 270 30 370 -50 400", "250 240 340 340 410 440"],
  "聽":["-420 -350 -330 -330 -180 -360 -80 -340", "-360 -320 -355 -150 -360 10", "-310 -210 -180 -230", "-310 -110 -180 -115", "-440 40 -350 45 -180 -10 -120 -20", "-160 -330 -160 0 -170 200 -170 420", "-410 110 -300 100 -200 90", "-310 130 -310 290", "-420 210 -300 210 -210 190", "-440 330 -320 310 -200 290", "-80 -265 100 -255 270 -275 360 -260", "70 -420 140 -360 130 -200", "-80 -130 -50 -60 -40 40", "-50 -150 120 -170 280 -180 380 -150 330 -60 290 20", "60 -130 70 -20", "170 -130 170 0", "-20 30 130 5 300 10", "-80 95 100 80 330 90", "-90 160 -80 260 -60 370", "-10 140 40 260 150 360 320 380 430 330 350 260 270 180", "110 140 180 180 220 230", "280 130 370 150 430 210"],
  "胡":["-450 -215 -360 -160 -150 -200 -40 -190", "-310 -430 -220 -330 -220 -150 -220 -10", "-440 20 -370 80 -360 200 -340 340", "-350 20 -150 0 -20 20 -100 120 -100 290", "-330 300 -90 280", "0 -300 70 -200 65 0 50 180 -30 380", "80 -280 280 -300 400 -310 330 -200 330 100 340 380 250 380 120 320", "110 -90 280 -90", "110 90 290 85"],
  "過":["-140 -390 -60 -360 -70 -120", "-60 -380 150 -410 270 -390 190 -270 190 -120", "20 -290 50 -130", "40 -280 160 -285", "-210 -80 -130 -60 -130 60 -150 190", "-130 -90 150 -120 380 -80 330 20 320 200 100 170", "-40 -20 0 60 0 150", "0 -20 150 -50 210 -20 160 100", "20 110 170 110", "-400 -360 -330 -300 -290 -240", "-450 -110 -380 -90 -230 -120 -330 20 -260 150 -290 210", "-440 200 -350 240 -100 230 150 340 400 370 460 350"]
};
export const HALF = 1150;                      /* 一塊畫布從字心往四邊各 1150 單位（字寬 1040）*/

/* 筆順圖：R 什麼時候寫到、G 這一筆寫到幾成、B 離中線多遠（有正負）、A 這裡是不是只有這一筆（筆畫交會的地方不飛白）*/
const N = 384, maps = {}, part = {};
/* 算一個字要八十毫秒，等到「碰」跳出來才算，那一下畫面就停住。做成一列一列算：warm 趁沒事的時候先算好；還沒算完就要用，剩下的當場算完 */
export function strokeMap(ch){ if(!maps[ch]) while(!line(ch)); return maps[ch]; }
const line = ch => (part[ch] = part[ch] || rows(ch)).next().done;
function* rows(ch){
  const pts = [], L = STROKE[ch].map(s => { const a = s.split(" ").map(Number), p = []; for(let i = 0; i < a.length; i += 2) p.push([a[i], a[i + 1]]); return p; });
  const len = L.map(p => p.reduce((s, q, i) => i ? s + Math.hypot(q[0] - p[i - 1][0], q[1] - p[i - 1][1]) : 0, 0)), HOP = 60, tot = len.reduce((a, b) => a + b, 0) + HOP * (L.length - 1); let at = 0;
  L.forEach((p, k) => { let s = 0; for(let i = 1; i < p.length; i++){ const [x0, y0] = p[i - 1], [x1, y1] = p[i], d = Math.hypot(x1 - x0, y1 - y0), n = Math.max(1, Math.ceil(d / 16)); for(let j = i === 1 ? 0 : 1; j <= n; j++){ const f = j / n; pts.push(x0 + (x1 - x0) * f, y0 + (y1 - y0) * f, (at + s + d * f) / tot, (s + d * f) / len[k], (x1 - x0) / d, (y1 - y0) / d, k); } s += d; } at += len[k] + HOP; });
  const c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", {willReadFrequently:true}); g.scale(N / 1040, N / 1040); g.translate(520, 520); g.lineWidth = 60; g.stroke(new Path2D(glyphPath(ch))); g.fill(new Path2D(glyphPath(ch)));
  const cov = g.getImageData(0, 0, N, N).data, out = new Uint8Array(N * N * 4), M = pts.length, near = new Float32Array(L.length);
  for(let y = 0; y < N; y++){ yield; for(let x = 0; x < N; x++){
    const o = (y * N + x) * 4; if(!cov[o + 3]) continue; const px = (x + .5) / N * 1040 - 520, py = (y + .5) / N * 1040 - 520; let b = 1e9, j = 0; near.fill(1e9);
    for(let i = 0; i < M; i += 7){ const dx = px - pts[i], dy = py - pts[i + 1], d = dx * dx + dy * dy, n = pts[i + 6]; if(d < near[n]) near[n] = d; if(d < b){ b = d; j = i; } }
    let b2 = 1e9; for(let n = 0; n < near.length; n++) if(n !== pts[j + 6] && near[n] < b2) b2 = near[n];
    const dx = px - pts[j], dy = py - pts[j + 1], side = pts[j + 4] * dy - pts[j + 5] * dx, along = pts[j + 4] * dx + pts[j + 5] * dy;
    out[o] = Math.max(0, Math.min(255, (pts[j + 2] + along / tot) * 255)); out[o + 1] = pts[j + 3] * 255; out[o + 2] = Math.max(0, Math.min(255, 127.5 + side * 1.3)); out[o + 3] = Math.max(0, Math.min(255, (Math.sqrt(b2) - Math.sqrt(b) - 14) * 4.2));
  } }
  maps[ch] = out;
}
/* 漆的厚薄：一顆一顆會黏在一起的球。splash＝砸開的一灘，往 +x 甩；bar＝筆鋒底下橫的一道 */
const FN = 256;
export function field(kind, seed){
  const R = seeded(seed), B = [], put = (x, y, r) => B.push(x, y, r);
  if(kind === "bar"){
    for(let i = 0; i <= 26; i++){ const f = i / 26, x = -560 + f * 1120; put(x, 330 + Math.sin(f * 3.1 + .4) * -34 + (R() - .5) * 16, 92 * Math.pow(Math.sin(Math.PI * Math.min(1, f * .86 + .13)), .55) * (1 - f * .32)); }
    for(let i = 0; i < 7; i++) put(480 + R() * 330, 300 + (R() - .5) * 190, 7 + R() * 17);
  } else {
    for(let i = 0; i < 15; i++){ const f = i / 14; if(i % 4 !== 3) put(-230 + f * 480, (R() - .5) * 330, 128 - Math.abs(f - .45) * 70 + R() * 46); }
    /* 甩出去的手指：根粗、頸細、頭上一滴。往前甩的長，往回濺的短 */
    for(let i = 0; i < 23; i++){ const a = (i + R() * .8) / 23 * Math.PI * 2, fwd = .5 + .5 * Math.cos(a), l = 50 + R() * R() * 330 + fwd * fwd * (30 + R() * 230), r0 = 330 + fwd * 60, w = 22 + R() * 34, n = 9;
      for(let j = 0; j < n; j++){ const f = j / (n - 1); put(Math.cos(a) * (r0 + l * f) + 20, Math.sin(a) * (r0 * .92 + l * .72 * f), w * (1 - f * .80) + 5); } put(Math.cos(a) * (r0 + l * 1.05) + 20, Math.sin(a) * (r0 * .92 + l * .76), 13 + R() * 21); }
    for(let i = 0; i < 34; i++){ const a = (R() - .5) * (R() < .7 ? 1.7 : 6), d = 520 + R() * 360; put(Math.cos(a) * d, Math.sin(a) * d * .78, 5 + Math.pow(R(), 3) * 30); }
  }
  const F = new Float32Array(FN * FN), cell = 2 * HALF / FN;
  for(let i = 0; i < B.length; i += 3){ const r = Math.max(B[i + 2], cell * .75) * 2, x0 = Math.max(0, Math.floor((B[i] - r + HALF) / cell)), x1 = Math.min(FN - 1, Math.ceil((B[i] + r + HALF) / cell)), y0 = Math.max(0, Math.floor((B[i + 1] - r + HALF) / cell)), y1 = Math.min(FN - 1, Math.ceil((B[i + 1] + r + HALF) / cell));
    for(let y = y0; y <= y1; y++) for(let x = x0; x <= x1; x++){ const dx = (x + .5) * cell - HALF - B[i], dy = (y + .5) * cell - HALF - B[i + 1], k = 1 - (dx * dx + dy * dy) / (r * r); if(k > 0) F[y * FN + x] += k * k; } }
  return F;
}

const VS = `#version 300 es
in vec2 a; out vec2 vP; uniform float uHalf; void main(){ vP = vec2(a.x, -a.y) * uHalf; gl_Position = vec4(a, 0., 1.); }`;
const FS = `#version 300 es
precision highp float; in vec2 vP; out vec4 o;
uniform sampler2D uCov, uMap, uFld; uniform vec2 uDir; uniform float uW, uE, uG, uTh, uA, uHot, uGold, uDry, uSplash, uSheen, uTail, uBar; uniform vec3 uC0, uC1, uInk;
float hs(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(hs(i), hs(i + vec2(1., 0.)), f.x), mix(hs(i + vec2(0., 1.)), hs(i + 1.), f.x), f.y); }
float fb(vec2 p){ return vn(p) * .55 + vn(p * 2.1 + 7.3) * .3 + vn(p * 4.3 + 3.1) * .15; }
/* 房間裡看得到的光：頭上一盞暖燈、一扇斜斜的窗、壁爐那邊一點紅 */
float lampK(vec3 n){ vec3 r = reflect(vec3(0., 0., -1.), n); return smoothstep(.55, .97, dot(r, normalize(vec3(-.32, -.62, .72)))); }
float glint(vec3 n){ vec3 h = normalize(vec3(-.24, -.46, 1.)); float d = max(dot(n, h), 0.); return pow(d, 220.) * 1.5 + pow(d, 26.) * .22; }
float fld(vec2 p){ vec2 q = vec2(dot(p, uDir), dot(p, vec2(-uDir.y, uDir.x))) / uG; float f = texture(uFld, q / ${(2 * HALF).toFixed(1)} + .5).r;
  /* 甩出去的那一頭墨不夠了：筆毛一條一條的 */
  float t = smoothstep(200., 620., q.x) * uTail; return f - t * smoothstep(.42, .75, vn(vec2(q.x * .0045, q.y * .06))) * 1.1; }
/* 金箔：亮的很亮、暗的偏褐，中間那段是金 */
vec3 foil(vec3 n, vec2 p, float lift){
  float v = lift + clamp(-n.y * .62 - n.x * .34, -.42, .55) + .17 * sin(p.y * .0105 + p.x * .0052 + fb(p * .005) * 5.) + (fb(p * .03) - .5) * .20;
  vec3 c = mix(vec3(.30, .13, .02), vec3(.74, .44, .10), smoothstep(.0, .36, v)); c = mix(c, vec3(.98, .74, .27), smoothstep(.32, .62, v)); return mix(c, vec3(1., .95, .76), smoothstep(.66, .98, v)); }
vec4 over(vec4 a, vec4 b){ return b + a * (1. - b.a); }
void main(){
  vec4 c = vec4(0.); vec2 uv = vP / 1040. + .5;
  /* 筆鋒底下一道墨：乾筆橫拖過去，頭重尾輕，筆毛一根一根散開 */
  if(uBar > 0.){
    float cy = 338. - 30. * sin((vP.x + 560.) * .0028), x = vP.x, w = 104. * mix(.80, 1., smoothstep(-580., -300., x)) * mix(1., .52, smoothstep(-60., 640., x)), d = (vP.y - cy - (vn(vec2(x * .006, 2.)) - .5) * 26.) / w;
    float ha = vn(vec2(d * 7. + 31., x * .0016)), hb = vn(vec2(d * 21. + 11., x * .0028 + 5.)), hr = ha * .62 + hb * .38, tip = -590. + 1330. * uBar;
    float ed = 1. - abs(d) - hr * .30, m = smoothstep(0., .10, ed) * smoothstep(-600. + hb * 70., -560. + hb * 70., x + (1. - d * d) * 40.) * (1. - smoothstep(tip - 40. - ha * 330., tip - ha * 330., x));
    float dr = smoothstep(-120., 620., x); m *= 1. - smoothstep(.50 - dr * .30, .66 - dr * .22, hr * .55 + vn(vec2(d * 34., x * .004)) * .45) * (.25 + .75 * dr);
    float wet = (1. - dr) * smoothstep(.1, .7, ed); vec3 col = mix(uC1, mix(uC0, uC1, .45), wet * .75 + (1. - hr) * .15) * (.90 + hb * .24); col += uC1 * .30 * smoothstep(.30, .0, abs(d + .52)) * wet;
    float sh = smoothstep(-.35, .6, 1. - abs((vP.y - 22. - cy) / w)) * smoothstep(-640., -480., x) * (1. - smoothstep(min(tip, 480.) - 260., min(tip, 480.), x)); c = vec4(0., 0., 0., sh * .42 * uSplash * (1. - uE));
    if(uGold > .5) col = mix(col, foil(vec3(0., (hb - .5) * .9, 1.), vP, .52), smoothstep(.56, .64, hb) * smoothstep(-.9, .2, d) * .95);
    c = over(c, vec4(col, 1.) * m * uSplash * (1. - uE));
    if(all(greaterThan(uv, vec2(.002))) && all(lessThan(uv, vec2(.998)))) c = over(c, vec4(0., 0., 0., 1.) * textureLod(uCov, uv - vec2(0., .012), 5.).r * .55 * (1. - uE) * smoothstep(0., .4, uW));
  } else if(uSplash > .01){
    float e = 7., f = fld(vP), aa = max(fwidth(f), .02), m = clamp((f - uTh) / aa + .5, 0., 1.);
    float sh = smoothstep(uTh - .42, uTh + .5, fld(vP - vec2(10., 34.))) * .5; c = vec4(0., 0., 0., sh * uSplash);
    if(m > 0.){
      #define H(q) (1. - exp(-max(fld(q) - uTh, 0.) * 2.1))
      float h = H(vP), hx = H(vP + vec2(e, 0.)) - H(vP - vec2(e, 0.)), hy = H(vP + vec2(0., e)) - H(vP - vec2(0., e)); vec2 w = vP * .0042; float wv = fb(w), wx = fb(w + vec2(.06, 0.)) - wv, wy = fb(w + vec2(0., .06)) - wv;
      vec3 n = normalize(vec3(-hx * 2.6 - wx * 1.5, -hy * 2.6 - wy * 1.5, 1.)); vec3 col = mix(uC0, uC1, clamp(.18 + .75 * wv * h + .25 * (-n.y), 0., 1.));
      col = mix(uC1 * 1.12, col * (.55 + .45 * h), smoothstep(.05, .75, h)); col += vec3(1., .93, .8) * (glint(n) * .95 + lampK(n) * .07); col += uC1 * pow(1. - n.z, 2.) * .45;
      if(uGold > .5){ vec2 q = vec2(dot(vP, uDir), dot(vP, vec2(-uDir.y, uDir.x))); float vein = vn(vec2(q.x * .0024 + fb(vP * .004) * 1.2, q.y * .016)), far = smoothstep(400., 640., length(vP));
        float gm = smoothstep(.60, .72, vein * mix(.62, 1., far) + far * .40); vec3 gc = foil(n, vP, .5); col = mix(col, gc + glint(n) * .6, gm);
        float fl = hs(floor(vP / 9. + fb(vP * .02) * 3.)); col = mix(col, vec3(1., .82, .45) * (.7 + .8 * hs(floor(vP / 9.) + 3.)), step(.986, fl) * smoothstep(.3, .9, h) * .9); }
      c = over(c, vec4(col, 1.) * m * uSplash);
    }
  }
  if(all(greaterThan(uv, vec2(.002))) && all(lessThan(uv, vec2(.998)))){
    vec4 k = texture(uMap, uv); float cov = texture(uCov, uv).r, t = k.r, s = k.g, d = (k.b - .5) * 2., free = k.a;
    float hair = mix(.5, vn(vec2(d * 11. + 9., s * 2.6)), free), fine = mix(.5, vn(vec2(d * 30. + 5., s * 5.)), free);
    float rev = smoothstep(0., .018, uW * 1.09 - t - hair * .055) * smoothstep(0., .02, t + hair * .05 - uE * 1.09 + .0001);
    float dry = smoothstep(.70, 1.02, s) * uDry * free; float a = cov * rev * (1. - dry * smoothstep(.50, .70, hair * .8 + fine * .3));
    float ts = textureLod(uCov, uv - vec2(.004, .016), 3.4).r * rev * mix(.55, .85, uGold); c = over(c, vec4(vec3(.10, .01, 0.) * uGold, 1.) * ts);
    if(a > 0.){
      float q = 1.7 / 384., l = 2.6; float gx = textureLod(uCov, uv + vec2(q, 0.), l).r - textureLod(uCov, uv - vec2(q, 0.), l).r, gy = textureLod(uCov, uv + vec2(0., q), l).r - textureLod(uCov, uv - vec2(0., q), l).r;
      vec3 n = normalize(vec3(-gx * .9 + (fine - .5) * .10, -gy * .9 + (hair - .5) * .16, 1.)); vec3 col;
      if(uGold > .5) col = foil(n, vP, .56 + (hair - .5) * .16);
      else { col = uInk * (.97 + .10 * clamp(-n.y + .35, 0., 1.) - (1. - hair) * .05); col *= 1. - .16 * clamp(n.y, 0., 1.) * 2.; }
      /* 光沿著筆順跑過去；uHot 是亮著的程度，uSheen 是光走到哪 */
      float run = exp(-pow(abs(t - uSheen) * 9., 2.)); col = mix(col, vec3(1., .86, .50), uHot * .9); col += vec3(1., .82, .45) * run * .75 * step(0., uSheen);
      c = over(c, vec4(min(col, 1.), 1.) * a);
    }
  }
  o = c * uA;
}`;

/* 一塊畫布可以畫好幾個字（act 一排按鈕共用），每個字一個方格 */
export class Ink {
  constructor(K, cv){
    this.K = K; this.cv = cv; const gl = this.gl = cv.getContext("webgl2", {alpha:true, premultipliedAlpha:true, antialias:false, depth:false}); this.tex = {}; if(!gl) return;      /* 沒有 WebGL2：gl 是空的，叫的人自己退回原本的樣子 */
    const sh = (t, s) => { const x = gl.createShader(t); gl.shaderSource(x, s); gl.compileShader(x); if(!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
    const p = this.p = gl.createProgram(); gl.attachShader(p, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(p, sh(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(p); if(!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p)); gl.useProgram(p);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); const a = gl.getAttribLocation(p, "a"); gl.enableVertexAttribArray(a); gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0);
    this.u = {}; const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); for(let i = 0; i < n; i++){ const k = gl.getActiveUniform(p, i).name; this.u[k] = gl.getUniformLocation(p, k); }
    gl.uniform1i(this.u.uCov, 0); gl.uniform1i(this.u.uMap, 1); gl.uniform1i(this.u.uFld, 2); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    K.on(() => { const x = gl.getExtension("WEBGL_lose_context"); if(x) x.loseContext(); });
  }
  up(k, f){ const gl = this.gl; if(this.tex[k]) return this.tex[k]; const t = this.tex[k] = gl.createTexture(); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1); f(gl); for(const x of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, x, gl.CLAMP_TO_EDGE); return t; }
  /* 先把一個字要的三張圖備好：寫的時候才不會頓 */
  ready(ch, kind, seed){
    this.up("c" + ch, gl => { const n = 1024, c = document.createElement("canvas"); c.width = c.height = n; const g = c.getContext("2d"); g.fillStyle = "#000"; g.fillRect(0, 0, n, n); g.fillStyle = g.strokeStyle = "#fff"; g.scale(n / 1040, n / 1040); g.translate(520, 520); g.lineWidth = 22; g.lineJoin = "round"; const p = new Path2D(glyphPath(ch)); g.fill(p); g.stroke(p); gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, c); gl.generateMipmap(gl.TEXTURE_2D); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); });
    this.up("m" + ch, gl => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, N, N, 0, gl.RGBA, gl.UNSIGNED_BYTE, strokeMap(ch)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); });
    this.up("f" + kind + seed, gl => { gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, FN, FN, 0, gl.RED, gl.FLOAT, field(kind, seed)); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); });
  }
/* 趁沒事的時候把 L（[字, 哪一種墨, 種子]）都備好：一次最多做三毫秒，排在畫完之後。備好的隨時可以用，不用等全部 */
  warm(L){
    const K = this.K, todo = L.slice(), step = () => { if(K.dead || !this.gl || this.gl.isContextLost()) return; const t0 = performance.now(), [ch, kind, seed] = todo[0] || []; if(!ch) return;
      while(!maps[ch] && performance.now() - t0 < 3) line(ch); if(maps[ch] && performance.now() - t0 < 1 && !K.TB.busy()){ this.ready(ch, kind, seed); todo.shift(); } K.later(24, step); }; K.later(600, step);
  }
  /* 畫布只放大不縮小：每次出來的字高矮不同，照著改大小的話，顯示卡每次都要重要一塊記憶體，停三十到六十毫秒。回傳畫布實際多高（CSS px），比要的高的那一截是空的 */
  size(w, h, max){ const k = Math.min(devicePixelRatio || 1, 2, (max || 1500) / Math.max(w, h)), W = Math.round(w * k), H = Math.round(h * k); if(this.cv.width !== W){ this.cv.width = W; this.cv.height = H; } else if(this.cv.height < H) this.cv.height = H; this.cv.style.width = w + "px"; this.k = k; const real = this.cv.height / k; this.cv.style.height = real + "px"; return real; }
  clear(){ const gl = this.gl; if(!gl) return; gl.disable(gl.SCISSOR_TEST); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT); }
  /* x y＝字心在畫布裡的位置、s＝字有多大（都是 CSS px）；half＝畫到離字心多遠 */
  draw(ch, x, y, s, o){
    const gl = this.gl; if(!gl) return; const half = o.half || HALF, k = this.k, r = half / 1040 * s * k, H = this.cv.height; this.ready(ch, o.kind || "splash", o.seed || 1);
    gl.viewport(Math.round(x * k - r), Math.round(H - y * k - r), Math.round(r * 2), Math.round(r * 2)); const u = this.u, f = (n, v) => gl.uniform1f(u[n], v), c = LACQ[ch] || LACQ["過"];
    [["c" + ch, 0], ["m" + ch, 1], ["f" + (o.kind || "splash") + (o.seed || 1), 2]].forEach(([n, i]) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, this.tex[n]); });
    f("uHalf", half); f("uW", o.w === undefined ? 1 : o.w); f("uE", o.e || 0); f("uG", o.g || 1); f("uTh", o.th === undefined ? .5625 : o.th); f("uA", o.a === undefined ? 1 : o.a); f("uHot", o.hot || 0); f("uSheen", o.sheen === undefined ? -1 : o.sheen); f("uGold", o.gold ? 1 : 0); f("uDry", o.dry === undefined ? 1 : o.dry); f("uSplash", o.splash === undefined ? 1 : o.splash); f("uTail", o.tail === undefined ? 1 : o.tail); f("uBar", o.bar || 0);
    const d = o.dir || [1, 0], l = Math.hypot(d[0], d[1]); gl.uniform2f(u.uDir, d[0] / l, d[1] / l); gl.uniform3fv(u.uC0, rgb(o.c0 || c[0])); gl.uniform3fv(u.uC1, rgb(o.c1 || c[1])); gl.uniform3fv(u.uInk, rgb(o.ink || "#fff6df")); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
}
/* 自己的時鐘：只有字在動的時候不必把整張牌桌重畫一次。f(毫秒) 回 false 就停 */
export function clock(K, f){ let t0 = 0, off = false; const go = t => { if(K.dead || off) return; if(!t0) t0 = t; if(f(t - t0) !== false) requestAnimationFrame(go); }; requestAnimationFrame(go); return () => { off = true; }; }
export const E3 = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 3), E5 = t => 1 - Math.pow(1 - Math.min(1, Math.max(0, t)), 5), IN = t => { t = Math.min(1, Math.max(0, t)); return t * t; }, seg = (t, a, b) => Math.min(1, Math.max(0, (t - a) / (b - a)));
/* 桌上的牌微微一震：離 (x, z) 近的跳得高。單位是牌 */
export function shake(K, r, lx, lz, reach, amp){
  K.TB.jolt({p:K.flat(r, lx, lz, 0).p, h:amp, reach}); K.wake();
}
