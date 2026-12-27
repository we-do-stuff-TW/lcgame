/* 「換我」與「推薦」兩題共用的小工具：自己的時鐘、補間、光怎麼疊、火星。 */
import { THREE } from "./show_kit.js";
export const clamp = (x, a, b) => Math.min(b === undefined ? 1 : b, Math.max(a || 0, x)), mix = (a, b, k) => a + (b - a) * k;
export const ease = {out:t => 1 - Math.pow(1 - t, 3), out5:t => 1 - Math.pow(1 - t, 5), io:t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, in2:t => t * t, lin:t => t, sine:t => .5 - .5 * Math.cos(Math.PI * t)};
/* 有東西在動才掛著的迴圈。f(這格幾秒, 現在幾秒) 回 true＝畫面有變、要重畫；回 false＝這格沒變；回 "stop"＝收工，下次再叫 go() 才轉。fps 給了就降到那個格數 */
export function loop(K, f, fps){
  let off = null, last = 0; const g = (s, t) => { if(!last){ last = t; return false; } if(fps && t - last < 900 / fps) return false; const dt = Math.min(.1, (t - last) / 1000); last = t; const r = f(dt, t / 1000); if(r === "stop"){ off(); off = null; } return !!r; };
  return () => { if(!off){ last = 0; off = K.tick(g); } };
}
/* 一個會自己走到目標的數字。at(現在) 回目前的值；still＝已經到了 */
export function tween(v){ let a = v, b = v, t0 = 0, d = 0, e = ease.out; const now = () => performance.now() / 1000; return {to(x, ms, f, delay){ a = this.v; b = x; d = Math.max(.001, ms / 1000); t0 = now() + (delay || 0) / 1000; e = f || ease.out; }, get v(){ if(!d) return b; const k = (now() - t0) / d; return k <= 0 ? a : k >= 1 ? b : a + (b - a) * e(k); }, get still(){ return !d || now() - t0 >= d; }, get goal(){ return b; }}; }
/* 先把還沒露臉的東西的著色器編好、等桌子真的畫出兩格，再開始數秒：不然亮起來的那一刻會卡一下，「別人的回合」也會被吃掉一截 */
export async function warm(K){
  const r = K.S.r, c = K.TB.fps().comp; r.setRenderTarget(c ? c.renderTarget1 : null); r.compile(K.S.scene, K.S.camera); r.setRenderTarget(null); K.wake();
  await new Promise(f => requestAnimationFrame(() => requestAnimationFrame(() => requestAnimationFrame(f)))); await K.wait(0);
}
/* 我手上全部的牌（剛摸的那張在最後） */
export const hand = K => { const D = K.D; return D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]); };
/* 後處理的環境遮蔽會把全部的面當成實心的算一次；光不是實心的，跟線一樣跳過 */
export const light = m => { m.isLine2 = true; m.frustumCulled = false; return m; };

/* 光的收尾。電腦上後處理會在線性空間疊光，直接輸出就對；手機沒有後處理，畫面已經是螢幕的顏色，
   照樣加上去的話暗的地方會亮好幾倍——所以改成「疊在暗底上之後多了多少」 */
export const ADD = `#ifdef TONE_MAPPING
  gl_FragColor.rgb = linearToOutputTexel(vec4(toneMapping(gl_FragColor.rgb + .07), 1.)).rgb - linearToOutputTexel(vec4(toneMapping(vec3(.07)), 1.)).rgb;
  #endif`;
/* 照亮（不是蓋上去）：底下是什麼顏色就亮什麼顏色，木紋、牌面都還在。配 LIT 這組混色 */
export const GAIN = `#ifdef TONE_MAPPING
  gl_FragColor.rgb = pow(max(gl_FragColor.rgb, vec3(0.)) + 1., vec3(.4545)) - 1.;
  #endif`;
export const LIT = {transparent:true, depthWrite:false, blending:THREE.CustomBlending, blendEquation:THREE.AddEquation, blendSrc:THREE.DstColorFactor, blendDst:THREE.OneFactor, blendSrcAlpha:THREE.ZeroFactor, blendDstAlpha:THREE.OneFactor};
export const GLOW = {transparent:true, depthWrite:false, blending:THREE.AdditiveBlending};

/* 火星：小小的亮點，往上噴、被重力拉下來。單位是牌的單位 */
export function sparks(K, n, size){
  const g = new THREE.BufferGeometry(), P = new Float32Array(n * 3), A = new Float32Array(n), p = Array.from({length:n}, () => ({l:0, m:1, x:0, y:0, z:0, u:0, v:0, w:0})); let i = 0, live = false;
  g.setAttribute("position", new THREE.BufferAttribute(P, 3)); g.setAttribute("aL", new THREE.BufferAttribute(A, 1));
  const m = new THREE.ShaderMaterial({transparent:true, depthWrite:false, blending:THREE.AdditiveBlending, uniforms:{uS:{value:1}},
    vertexShader:"attribute float aL; varying float vL; uniform float uS; void main(){ vL = aL; vec4 q = modelViewMatrix * vec4(position, 1.); gl_Position = projectionMatrix * q; gl_PointSize = uS * (.35 + .65 * aL) / max(.1, -q.z); }",
    fragmentShader:"varying float vL; void main(){ float d = length(gl_PointCoord - .5) * 2.; float a = (1. - smoothstep(.1, 1., d)) * smoothstep(0., .25, vL); if(a < .01) discard; gl_FragColor = vec4(mix(vec3(1., .34, .06), vec3(1., .90, .62), vL) * a * (.6 + 2.2 * vL), 1.);\n" + ADD + "\n}"});
  const o = new THREE.Points(g, m); o.frustumCulled = false; o.renderOrder = 9; o.visible = false; K.put(o);
  return {emit(x, y, z, k, up){ const s = p[i++ % n], a = Math.random() * 6.28, r = Math.random(); s.x = x; s.y = y; s.z = z; s.u = Math.cos(a) * r * 1.9 * k; s.w = Math.sin(a) * r * 1.2 * k + .3; s.v = (2.2 + Math.random() * 3.6) * k * (up || 1); s.l = s.m = .28 + Math.random() * .42; live = true; },
    step(dt){ if(!live) return false; let on = false; m.uniforms.uS.value = (size || .16) * .36 * K.S.r.domElement.height / 2 / Math.tan(K.S.camera.fov * Math.PI / 360); p.forEach((s, j) => { if(s.l > 0){ s.l -= dt; s.v -= 15 * dt; s.x += s.u * dt; s.y += s.v * dt; s.z += s.w * dt; on = on || s.l > 0; } P[j * 3] = s.x; P[j * 3 + 1] = s.y; P[j * 3 + 2] = s.z; A[j] = Math.max(0, s.l / s.m); }); g.attributes.position.needsUpdate = g.attributes.aL.needsUpdate = true; o.visible = live = on; return true; }};
}
