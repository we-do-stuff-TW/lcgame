// ⚠️ 由 scripts/sevens_sync.py 從 docs/sevens/veil.js 複製，不要手改
/* ============================================================
   排七 — 每個座位看得到什麼
   ------------------------------------------------------------
   連線時整副牌只在伺服器上。看不到的有兩種：別人的手牌、別人蓋的牌（打完才翻）。
   這支有兩半，伺服器與網頁用同一份（做法同 docs/mahjong/veil.js）：
   · 遮（伺服器）：cloak／cloakEvent 把牌局轉成「你永遠是 0 號」、看不到的牌一律寫成 -1。
   · 補（網頁）：牌桌要 52 張有編號的牌才擺得出來，所以看不到的先隨便給一個還沒出現的編號；
     哪天亮出來了，就把「擺在那裡的那張」跟「真正的那張」對調。兩張都背對著你，對調看不出來。

   純函式：不准出現 window、document、Date.now()。
   ============================================================ */
"use strict";
import { suitOf, rankOf, idOf } from "./engine.js";

const copy = x => JSON.parse(JSON.stringify(x));

/* ================= 遮 ================= */
const turnTo = (s, me, n) => s < 0 ? s : (s - me + n) % n;
const around = (a, me) => a.map((_, i) => a[(i + me) % a.length]);
const hide = a => a.map(() => -1);
/* 一件事 → 座位 me 看得到的樣子。{t:"deal", first}／{t:"play", s, id, …}／{t:"cover", s, id, n} */
export function cloakEvent(e, me, n){
  const o = Object.assign({}, e); if(e.s !== undefined) o.s = turnTo(e.s, me, n); if(e.first !== undefined) o.first = turnTo(e.first, me, n);
  if(e.t === "cover" && e.s !== me) o.id = -1; return o;
}
/* 整桌的現況。只挑看得到的欄位抄出來，不是抄全部再刪：引擎以後多一個欄位，忘了處理就是漏給人看 */
export function cloak(M, G, me){
  const n = G.n, over = G.phase === "over", R = G.result, to = s => turnTo(s, me, n);
  return {
    M:{n, rounds:M.rounds, round:M.round, dealer:to(M.dealer), total:around(M.total, me), log:M.log.map(d => around(d, me))},
    G:{n, no:G.no, hands:around(G.hands, me).map((h, r) => r ? hide(h) : h.slice()), board:copy(G.board), cover:around(G.cover, me).map((c, r) => r && !over ? hide(c) : c.slice()),
      turn:to(G.turn), last:around(G.last, me), done:G.done.map(to), phase:G.phase,
      result:R && {pts:around(R.pts, me), rank:R.rank.map(to), win:to(R.win), clean:R.clean, tail7:R.tail7, pay:around(R.pay, me).map((p, r) => ({s:r, base:p.base, mul:p.mul, amt:p.amt, why:p.why.slice()})), delta:around(R.delta, me)}}
  };
}

/* ================= 補 ================= */
/* 倒回這件事發生之前 */
function undo(G, e){
  if(e.t !== "play" && e.t !== "cover") return; let id = e.id;
  if(e.t === "cover") id = G.cover[e.s].pop(); else{ const k = suitOf(id), v = rankOf(id); if(v === 7) G.board[k] = null; else G.board[k][v < 7 ? 0 : 1] = v < 7 ? v + 1 : v - 1; }
  G.hands[e.s].push(id); G.done = G.done.filter(s => s !== e.s); G.last[e.s] = null; G.turn = e.s; G.phase = "play"; G.result = null;
}
/* 這一局演完前 k 件事時的樣子，看不到的牌補好編號。ev＝這一局從頭到現在的每一件事；k 不給＝現在 */
export function fill(view, ev, k){
  const G = copy(view.G), used = new Set(); for(let i = ev.length - 1; k !== undefined && i >= k; i--) undo(G, ev[i]);
  G.hands[0].sort((a, b) => a - b); G.board.forEach((b, s) => { if(b) for(let v = b[0]; v <= b[1]; v++) used.add(idOf(s, v)); });
  for(const l of G.hands.concat(G.cover)) for(const id of l) if(id >= 0) used.add(id);
  /* 桌上還沒出的牌也不能重複：之後才亮出來的那幾張，先給它真正的主人，少對調一次 */
  const pool = Array.from({length:52}, (_, i) => i).filter(i => !used.has(i)), later = k === undefined ? [] : ev.slice(k).filter(e => e.t === "play" && e.s);
  for(const e of later){ const h = G.hands[e.s], i = h.indexOf(-1), j = pool.indexOf(e.id); if(i >= 0 && j >= 0){ h[i] = e.id; pool.splice(j, 1); } }
  for(const l of G.hands.concat(G.cover)) l.forEach((id, i) => { if(id < 0) l[i] = pool.pop(); });
  return G;
}
/* 兩張牌對調編號。swap＝牌桌那邊連位置、還沒走完的路一起換 */
function trade(G, a, b, swap){
  if(a === b) return; let hit = 0; for(const l of G.hands.concat(G.cover)) l.forEach((id, i) => { if(id === a || id === b){ l[i] = id === a ? b : a; hit++; } });
  if(hit !== 2) throw new Error("對調不了 " + a + "、" + b); swap(a, b);
}
/* 這件事要演了：讓「拿出來的那張」真的在他手上，回傳補好編號的那件事 */
export function uncover(G, e, swap){
  if(e.t !== "play" && e.t !== "cover") return e; const h = G.hands[e.s], any = h[h.length >> 1];
  if(e.id < 0) return Object.assign({}, e, {id:any}); if(!h.includes(e.id)) trade(G, e.id, any, swap); return e;
}
/* 一局打完：蓋著的牌換成真的，結果照伺服器算的 */
export function reveal(G, view, swap){ view.G.cover.forEach((c, s) => c.forEach((id, i) => trade(G, id, G.cover[s][i], swap))); G.result = copy(view.G.result); G.done = view.G.done.slice(); }
/* 演完之後桌上擺的跟現況是不是同一桌。回傳哪裡不一樣，一樣回空字串 */
export function differ(G, view){
  const W = view.G, j = JSON.stringify, len = a => a.map(x => x.length).join();
  if(j(G.board) !== j(W.board)) return "桌上的牌"; if(len(G.hands) !== len(W.hands)) return "手上的張數"; if(len(G.cover) !== len(W.cover)) return "蓋的張數";
  if(j(G.hands[0].slice().sort((a, b) => a - b)) !== j(W.hands[0].slice().sort((a, b) => a - b))) return "我的手牌"; if(j(G.cover[0]) !== j(W.cover[0])) return "我蓋的牌";
  return G.turn !== W.turn || G.phase !== W.phase ? "輪到誰" : "";
}

/* ================= 演多久 =================
   毫秒，普通速度。伺服器拿來估「大家看完了沒」，牌桌（table.js、game.js）照同一組數字演 */
export const THINK = 520, CARD = 640, FULL = 1470, DEAL = 1800;
export const span = (e, bot) => e.t === "deal" ? DEAL : e.t === "play" || e.t === "cover" ? CARD + (e.full ? FULL : 0) + (bot ? THINK : 0) : 0;
/* 結算翻牌要多久 */
export const spanOver = G => 1200 + G.cover.reduce((a, c) => a + c.length * 105 + 200, 0);
