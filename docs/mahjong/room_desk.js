/* 牌局坐了人的取景：接回打到一半的那一桌（「繼續」），下一頁就是牌桌，沒有抓位那一段鏡頭可以接。等待的畫面先走到這裡再換頁，掀開才是同一張畫。
   跟 people.js 的 frame 同一套算法（退一點、壓低，最高的頭頂在標題列下面、手牌留在原來的高度），那一支包在裡面拿不出來：改那邊的要一起改這裡。對不上看得到：按「繼續」之後整張桌子會大小跳一下 */
import { THREE, U } from "./show_kit.js";
import { CHAIR } from "./people.js";
import { eye as orbit, between, stand, lens } from "./seam.js";

/* 從等待的機位走過去：繞著桌子走，不是兩點拉直線（拉直線會先靠近桌子再退開）。兩頭都是 {eye, el, fov}，正對著桌子不歪；k＝走了幾成 */
const orb = s => orbit(s.eye.toArray(), [Math.sin(-s.el / 2), 0, 0, Math.cos(s.el / 2)], s.fov);
export const arc = (a, b, k) => { const e = between(orb(a), orb(b), k); return {eye:new THREE.Vector3(...stand(e)), el:e.el, fov:e.fov}; };

export function desk(S, port){
  const short = S.boxH < 520, {sin, cos, tan} = Math, ty = tan(lens() * Math.PI / 360), t = CHAIR[port ? "port" : "wide"], heads = [1, 2, 3].map(r => [t[r].p[1] + t.top[r] * t[r].k, t[r].p[2]]), rack = [0, (S.mz + .75 * S.hs) * U], top = port ? 46 : short ? 6 : 14; let y = 0, z = 0, e = S.el;
  const aim = (d, cv, el) => { e = el; y = cv * cos(e) + d * sin(e); z = d * cos(e) - cv * sin(e); }, px = p => { const a = p[0] - y, b = p[1] - z; return (1 + (a * cos(e) - b * sin(e)) / (a * sin(e) + b * cos(e)) / ty) / 2 * S.boxH; };
  aim(S.home.d, S.home.cv, S.el); const tb = px(rack), d0 = S.home.d * (port ? 1 : 1.124), el = S.el - (port ? 0 : short ? .22 : .175); let d = d0, cv = S.home.cv + (port ? 0 : .62); aim(d, cv, el);
  for(let i = 0; i < 40; i++){ d = Math.max(d0, d * (1 + ((px(rack) - Math.min(...heads.map(px))) / (tb - top) - 1) * .7)); aim(d, cv, el); cv += (tb - px(rack)) * 2 * d * ty / S.boxH * .8; aim(d, cv, el); }
  return {eye:new THREE.Vector3(0, y, z), el, fov:lens()};
}
