/* 連莊的旗子立在莊家身邊的哪裡、多大、連幾次開幾幅 */
import { THREE, V, clamp } from "./lian_kit.js";

export const FLOOR = -2.3, OPEN = .27;
/* 畫面上一點打到高 y 的水平面／直線上，反過來問世界座標 */
export const pxY = (K, x, y, z) => (1 - V(x, y, z).project(K.S.camera).y) / 2 * K.S.boxH;
export const topAt = (K, x, z, py) => { let a = -2, b = 9; for(let i = 0; i < 24; i++){ const m = (a + b) / 2; if(pxY(K, x, m, z) > py) a = m; else b = m; } return a; };
/* 頭頂在哪：人坐好了就量他的；還沒到的（素材拿不到也是）先當他在椅子上那麼高 */
const crown = (K, who, m) => m ? m.a.peak(K.S.camera) : V(who === 1 ? 6.95 : -6.95, 3.02, .1);
/* 每一家的旗子立在哪（房間單位）。
   at＝固定不動的那一邊（題字的兩扇）、sg＝往哪邊打開、yaw＝轉幾度、pw＝一扇多寬、top＝頂端在畫面上多高（點） */
function place(K, who, m){
  const h = K.S.boxH, port = K.port, s = h / 900;
  if(port && who){ const x = [0, 1.76, 1.98, -1.78][who], z = -8.35; return {at:[x, z], sg:who === 1 ? 1 : -1, yaw:0, pw:.605, H:topAt(K, x, z, h < 720 ? 47 : 50) - FLOOR}; }
  if(who === 2) return {at:[3.62, -8.6], sg:-1, yaw:0, pw:1.36, H:topAt(K, 2, -8.6, Math.max(8, 26 * s)) - FLOOR};
  const k = who === 1 ? 1 : -1, x = k * 6.10, z = -4.45, hd = crown(K, who, m), head = pxY(K, hd.x, hd.y, hd.z);
  return {at:[x, z], sg:k, yaw:-k * .50, pw:.72, H:topAt(K, x, z, Math.max(52 * s, h < 520 ? 40 : 0, head - 190 * s)) - FLOOR};
}

/* 開滿的時候最外面那支柱子的頭要在畫面裡（離邊 12 點）。裝得下就照原本的寬，裝不下才縮。reach＝那種旗子最遠伸到全長的幾成 */
const inside = (K, l, pw, H, reach) => { const out = w => { const L = l.n * w * Math.cos(OPEN) * reach, p = V(l.at[0] + l.sg * L * Math.cos(l.yaw), FLOOR + H, l.at[1] - l.sg * L * Math.sin(l.yaw)).project(K.S.camera); return (1 - l.sg * p.x) / 2 * K.S.boxW - 12; }; if(out(pw) >= 0) return pw; let a = pw * .3, b = pw; for(let i = 0; i < 20; i++){ const m = (a + b) / 2; if(out(m) >= 0) a = m; else b = m; } return a; };

/* 直拿連線時聊天鈕站在右下角，占掉多寬（chat.css、show_sit.js 的 --corner）。沒有人可以聊、鈕不在那裡＝0 */
export const corner = K => { const t = K.port && K.net && K.MJ.NET.chatOn() && document.querySelector(".talk"); return t ? parseFloat(getComputedStyle(t).getPropertyValue("--corner")) || 0 : 0; };

/* 旗子立在哪、多大、連幾次開幾扇：原本的金畫和第三輪的三種旗子（lian_flags.js）都從這裡拿，換布不換位置。
   legs 每一組：at 從哪裡站起、sg 往哪邊打開、yaw 轉幾度、n 最多幾扇、pairs 連一二三各開幾扇。
   pose＝整組離開房間座標、正對著鏡頭擺（直拿時自己連莊，立在手牌下面那一條）*/
export function footing(K, who, m, reach = 1){
  const port = K.port, legs = [];
  if(who){ const C = place(K, who, m); legs.push(who === 2 ? {at:C.at, sg:C.sg, yaw:C.yaw, n:port ? 6 : 8, pairs:[2, 6, port ? 6 : 8]} : {at:C.at, sg:C.sg, yaw:C.yaw, n:6}); return {legs, pw:port || who === 2 ? C.pw : inside(K, legs[0], C.pw, C.H, reach), H:C.H, ppu:port ? 170 : 120}; }
  /* 站在鏡頭前面、正對著看的擺法：畫面上 (x, y) 那一點當原點，一點是 per 個單位 */
  const c = K.S.camera, W = K.S.boxW, H = K.S.boxH, dist = 12, per = 2 * dist * Math.tan(c.fov * Math.PI / 360) / H, front = (x, y) => { const d = V(x / W * 2 - 1, 1 - y / H * 2, .5).unproject(c).sub(c.position).normalize(); return {p:c.position.clone().addScaledVector(d, dist / d.dot(V(0, 0, -1).applyQuaternion(c.quaternion))), q:c.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.20, 0, 0)))}; };
  /* 自己連莊看不到背後：立在右手邊。左邊是計台牌和聽牌表的位置（show_tai.js），不去擠 */
  if(!port){
    const z = 3.3, H1 = topAt(K, -6.9, z, H * .668) - FLOOR; legs.push({at:[6.22, z], sg:1, yaw:-.16, n:4, pairs:[2, 4, 4]}); if(inside(K, legs[0], .62, H1, 1) === .62) return {legs, pw:.62, H:H1, ppu:120};
    /* 畫面不夠寬，外面那兩扇會被畫面邊緣切掉。往裡站又會被桌子擋住字：改成立在桌角前面、正對著看，左右各佔桌沿到畫面邊那一塊，不碰到第一張手牌。那一塊太窄就只立題字的兩扇 */
    const step = (K.TB.handTop(1).x - K.TB.handTop(0).x) / 4, x = Math.min((V(-5.6, 0, z).project(c).x + 1) / 2 * W, K.TB.handFoot().x - step * .5 - 14), both = x - 12 > 110, w = both ? (x - 12) / 4 : clamp((x - 12) / 2, 26, 45), y1 = H * .868, ph = H * .215, X = W / 2 - 12 - w * (both ? 4 : 2) * Math.cos(OPEN); legs.length = 0;
    legs.push({at:[X * per, 0], sg:1, yaw:0, base:0, n:both ? 4 : 2, pairs:both ? [2, 4, 4] : [2, 2, 2]});
    return {legs, pw:w * per, H:ph * per / Math.cos(.2), ppu:120, pose:front(W / 2, y1)};
  }
  /* 直拿時兩旁沒有位置：題字的那一幅立在手牌下面那一條的最右邊，正對著看；它左邊是計台牌和聽牌表。
     最矮的手機那一條只剩一二十點，高度算出來是負的，畫到一半就斷掉：站在手牌右邊的地毯上 */
  const y0 = K.TB.handBottom().y + 16, room = H - 10 - y0, tight = room < 60, ph = tight ? 104 : Math.min(room, 116), px = tight ? clamp((K.TB.rackLeft().x - 18) / 2, 20, 32) : Math.min(41, (W - 96) / 6), pw = px * per;
  /* 聊天鈕也在右下角：旗子往左讓開那一顆；最矮的手機左邊是手牌，改往上讓（2026-12-28 查到「連二」的二被壓住） */
  const talk = corner(K), side = talk ? talk - 10 : 0; legs.push({at:[0, 0], sg:-1, yaw:0, n:2, base:0});
  return {legs, pw, tight, px, side:tight ? 0 : side, H:ph * per / Math.cos(.2), ppu:ph * per > 2.6 ? 150 : 220, pose:front(W - (tight ? 10 : 20 + side), tight ? H - 10 - (talk ? 54 : 0) : y0 + ph)};
}
export const need = (l, n) => l.pairs ? l.pairs[clamp(n, 1, 3) - 1] : Math.min(l.n, n * 2);

/* 旗子直立，從上面看會變矮：量一下在畫面上高和寬差幾倍，字先拉高補回來 */
export function ratio(K, l, H){ if(l.base === 0) return 1; const x = l.at[0], z = l.at[1], a = V(x, FLOOR + H * .6, z), px = (p, q) => { const c = K.S.camera, i = p.clone().project(c), j = q.clone().project(c); return Math.hypot((i.x - j.x) * K.S.boxW, (i.y - j.y) * K.S.boxH); }; return px(a, a.clone().add(V(0, .5, 0))) / px(a, a.clone().add(V(Math.cos(l.yaw) * .5, 0, -Math.sin(l.yaw) * .5))); }
