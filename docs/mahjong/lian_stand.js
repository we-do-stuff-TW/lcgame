/* 連莊的旗子立在莊家身邊的哪裡、多寬、連幾次開幾幅。
   三家同一套：連一次一面、兩次兩面、三次三面，題字的那一面最靠近他。對面那家立在他右手邊（畫面右邊），不躲在他後面：頭和椅背一擋就少一面。
   人的頭髮有寬有窄（最寬的多出四成），所以旁邊空多少是當場量他的，不寫死 */
import { THREE, V, clamp } from "./lian_kit.js";
import { CHAIR } from "./people.js";

export const FLOOR = -2.3, PLY = 1.93 /* 一幅的寬是半幅（pw）的幾倍 */;
/* 畫面上一點打到高 y 的水平面／直線上，反過來問世界座標 */
export const pxY = (K, x, y, z) => (1 - V(x, y, z).project(K.S.camera).y) / 2 * K.S.boxH;
const pxX = (K, x, y, z) => (V(x, y, z).project(K.S.camera).x + 1) / 2 * K.S.boxW, atX = (K, px, y, z) => (px / K.S.boxW * 2 - 1) / V(1, y, z).project(K.S.camera).x;      /* 鏡頭左右都在正中間，同一個深度上 x 跟畫面成正比 */
export const topAt = (K, x, z, py) => { let a = -2, b = 9; for(let i = 0; i < 24; i++){ const m = (a + b) / 2; if(pxY(K, x, m, z) > py) a = m; else b = m; } return a; };
/* 他坐好的時候頭（含頭髮）在畫面上佔哪一塊：[左, 右, 上]。量的是坐下來那一刻記的點（people.js 的 skull），不管他現在在做什麼。
   還沒到的（素材拿不到也是）先當他在椅子上那麼寬、那麼高 */
const head = (K, r, m) => {
  if(!m || !m.skull){ const w = K.port ? .95 : 1.3, [x, , z] = CHAIR[K.port ? "port" : "wide"][r].p, y = K.port || r === 2 ? 1 : 2.6; return [pxX(K, x - w, y, z), pxX(K, x + w, y, z), pxY(K, x, y, z)]; }
  const o = [1e9, -1e9, 1e9], v = V(); for(let i = 0; i < m.skull.length; i += 3){ v.fromArray(m.skull, i).project(K.S.camera); const x = (v.x + 1) / 2 * K.S.boxW; o[0] = Math.min(o[0], x); o[1] = Math.max(o[1], x); o[2] = Math.min(o[2], (1 - v.y) / 2 * K.S.boxH); } return o;
};
/* 連線時的聊天鈕（chat.css 的 .talk）：旗子讓開它 */
export const talk = () => { const b = document.querySelector(".talk button"); if(!b || !b.getClientRects().length) return null; const r = b.getBoundingClientRect(); return {x0:r.left, y0:r.top, x1:r.right, y1:r.bottom}; };

/* 開滿的時候最外面那支柱子離邊（lim，畫面的點）還有多少；裝得下就照原本的寬，裝不下才縮。reach＝那種旗子最遠伸到全長的幾成 */
const inside = (K, l, W, H, reach, lim) => { const out = w => { const L = l.n[2] * w * reach; return l.sg * (lim - pxX(K, l.at[0] + l.sg * L * Math.cos(l.yaw), FLOOR + H, l.at[1] - l.sg * L * Math.sin(l.yaw))); }; if(out(W) >= 0) return W; let a = W * .3, b = W; for(let i = 0; i < 20; i++){ const m = (a + b) / 2; if(out(m) >= 0) a = m; else b = m; } return a; };

/* 旗子立在哪、多大、連幾次開幾幅。回 {legs, W 一幅多寬, H 從地板到柱頭多高}。
   legs 每一組：at 從哪裡站起、sg 往哪邊打開、yaw 轉幾度、n 連一二三各開幾幅、ids 這一組的每一幅是整套裡的第幾面（0＝題字）。
   pose＝整組離開房間座標、正對著鏡頭擺（自己連莊、旁邊又沒有地方立的時候）。people＝{座位:{a, …}}，還沒到的沒有 */
export function footing(K, who, people, reach = 1, under = false){
  const nav = under && document.querySelector(".tools"), sky = nav ? nav.getBoundingClientRect().bottom + 2 : 0;
  const port = K.port, w = K.S.boxW, h = K.S.boxH, s = h / 900, m = people[who], three = (at, sg, yaw) => ({at, sg, yaw, n:[1, 2, 3], ids:[0, 1, 2]});
  /* 那一塊有 room 點寬：三幅、兩幅、一幅，挑裝得下的最多幅。一幅窄過 min 字就看不清了 */
  const row = (room, min, max) => { const n = room >= min * 3 ? 3 : room >= min * 2 ? 2 : 1; return {n:[1, Math.min(2, n), n], ids:[0, 1, 2].slice(0, n), W:clamp(room / n, min, max)}; };
  if(who && port){
    /* 直拿時三家排成一排，頭跟頭中間只站得下兩幅：對面那位左右各站一邊，左右兩位兩幅在裡側、一幅在靠畫面邊。題字都貼著他自己 */
    const z = -8.77, H = topAt(K, 0, z, Math.max(h < 720 ? 47 : 50, sky)) - FLOOR, X = px => atX(K, px, FLOOR + H * .7, z), [a, b, c] = [3, 2, 1].map(r => head(K, r, people[r])), back = [pxX(K, -1.16, .9, -8.1), pxX(K, 1.16, .9, -8.1)] /* 對面那張椅子的椅背 */, L = [a[1] + 3, Math.min(b[0], back[0]) - 1], R = [Math.max(b[1], back[1]) + 1, c[0] - 3], most = w * .088, least = w * .056;
    if(who === 2){ const W = clamp(Math.min((R[1] - R[0]) / 2, L[1] - L[0]), least, most); return {legs:[{at:[X(R[0]), z], sg:1, yaw:0, n:[1, 1, 2], ids:[0, 2]}, {at:[X(L[1]), z], sg:-1, yaw:0, n:[0, 1, 1], ids:[1]}], W:X(w / 2 + W), H}; }
    const g = who === 1 ? R : L, k = who === 1 ? 1 : -1, W = clamp((g[1] - g[0]) / 2, least, most), edge = who === 1 ? Math.min(c[1] - 2, w - 3 - W) : Math.max(a[0] + 2, 3 + W);
    return {legs:[{at:[X(who === 1 ? g[1] : g[0]), z], sg:-k, yaw:0, n:[1, 2, 2], ids:[0, 1]}, {at:[X(edge), z], sg:k, yaw:0, n:[0, 0, 1], ids:[2]}], W:X(w / 2 + W), H};
  }
  if(who === 2){ const z = -9.02, H = topAt(K, 2, z, Math.max(8, 26 * s, sky)) - FLOOR, l = three([atX(K, Math.max(head(K, 2, m)[1], pxX(K, 1.25, .9, -7.55)) + 12 * s, FLOOR + H * .8, z), z], 1, 0); return {legs:[l], W:inside(K, l, 2.06, H, reach, w - 180), H}; }      /* 右上角那三顆鈕佔 170 點 */
  /* 手機橫拿又有聊天鈕：左邊那位背後那一塊全是聊天，旗子退到鈕和對面名牌中間那個空檔 */
  if(who === 3 && h < 520 && talk()){
    const z = -7.6, H = topAt(K, -5, z, 42) - FLOOR, X = px => atX(K, px, FLOOR + H * .8, z), x0 = talk().x1 + 10, p = document.querySelectorAll("#seats .seat")[2], x1 = p ? p.getBoundingClientRect().left - 8 : w * .34, r = row(x1 - x0, 15, 26);
    return {legs:[{at:[X(x0 + r.W * r.n[2]), z], sg:-1, yaw:0, n:r.n, ids:r.ids}], W:X(w / 2 + r.W), H};
  }
  if(who){
    const k = who === 1 ? 1 : -1, x = k * 6.10, z = -4.45, l = three([x, z], k, -k * .50), chat = who === 3 && talk();
    const H = topAt(K, x, z, Math.max(52 * s, h < 520 ? 40 : 0, head(K, who, m)[2] - 190 * s, chat ? chat.y1 + 14 : 0)) - FLOOR; return {legs:[l], W:inside(K, l, .72 * PLY, H, reach, k > 0 ? w - 12 : 12), H};
  }
  /* 正對著鏡頭看的擺法：離鏡頭 dist，畫面上 (x, y) 那一點當原點，一點是 per 個單位 */
  const c = K.S.camera, eye = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), dist = port ? 12 : V(6.4, -.6, 3.4).sub(c.position).dot(eye), per = 2 * dist * Math.tan(c.fov * Math.PI / 360) / h, front = (x, y) => { const d = V(x / w * 2 - 1, 1 - y / h * 2, .5).unproject(c).sub(c.position).normalize(); return {p:c.position.clone().addScaledVector(d, dist / d.dot(eye)), q:c.quaternion.clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-.20, 0, 0)))}; };
  /* 自己連莊看不到背後：立在右手邊、桌角外面那塊地板上，從桌沿排到畫面邊。左邊是計台牌和聽牌表的位置（show_tai.js），不去擠。
     腳在手牌後面，布的下緣停在手牌上面一點 */
  if(!port){
    const foot = K.TB.handTop(0).y + 34 * s, x0 = pxX(K, 5.86, 0, 4.1) + 6, r = row(w - 12 - x0, 32, 92 * s + 8), left = w - 12 - r.W * r.n[2];
    /* 右邊那位的名牌伸過來的話（名字長、畫面小），頂上讓到它下面：柱頭比 top 再高出 .06 幅。平板的比例很窄又很高，旗子最長 4.4 幅寬，再長就變成一條緞帶 */
    const tag = document.querySelectorAll("#seats .seat")[1], b = tag && tag.getBoundingClientRect(), top = Math.max(h * .625, foot - r.W * 4.4, b && b.right + 4 > left ? b.bottom + r.W * .06 + 3 : 0);
    return {legs:[{at:[(left - w / 2) * per, 0], sg:1, yaw:0, base:0, n:r.n, ids:r.ids}], W:r.W * per, H:(foot - top) * per / Math.cos(.2), pose:front(w / 2, foot)};
  }
  /* 直拿時兩旁沒有位置：立在手牌下面那一條的最右邊，正對著看；它左邊是計台牌和聽牌表。連線時右下角是聊天鈕：站到它左邊，收窄一點，聽牌表才擺得下。
     最矮的手機那一條只剩一二十點，高度算出來是負的，畫到一半就斷掉：站在手牌右邊的地毯上，只立題字那一面，有聊天鈕就站到它上面 */
  const y0 = K.TB.handBottom().y + 16, chat = talk(), tight = h - 10 - y0 < 56, right = !tight && chat ? w - chat.x0 + 8 : tight ? 10 : 20, ph = tight ? 104 : Math.min(h - 10 - y0, 116), r = tight ? row(clamp(K.TB.rackLeft().x - 18, 40, 64), 40, 64) : row(Math.min(108, (w - 96) * .36) * (chat ? .8 : 1), 25, 36);
  return {legs:[{at:[0, 0], sg:-1, yaw:0, base:0, n:r.n, ids:r.ids}], right:tight ? 0 : right + r.W * r.n[2] + 2, W:r.W * per, H:ph * per / Math.cos(.2), pose:front(w - right, tight ? (chat ? chat.y0 - 6 : h - 10) : y0 + ph)};
}

/* 旗子直立，從上面看會變矮：量一下在畫面上高和寬差幾倍，字先拉高補回來 */
export function ratio(K, l, H){ if(l.base === 0) return 1; const x = l.at[0], z = l.at[1], a = V(x, FLOOR + H * .6, z), px = (p, q) => { const c = K.S.camera, i = p.clone().project(c), j = q.clone().project(c); return Math.hypot((i.x - j.x) * K.S.boxW, (i.y - j.y) * K.S.boxH); }; return px(a, a.clone().add(V(0, .5, 0))) / px(a, a.clone().add(V(Math.cos(l.yaw) * .5, 0, -Math.sin(l.yaw) * .5))); }
