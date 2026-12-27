/* 「換我」那一題的小工具：自己的時鐘、補間、光怎麼疊。 */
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
