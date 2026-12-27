// ⚠️ 由 scripts/sevens_sync.py 從 docs/sevens/engine.js 複製，不要手改
/* ============================================================
   排七 — 規則引擎
   ------------------------------------------------------------
   純函式、不碰畫面、不碰時間：同一副牌、同樣的打法永遠是同一局。
   畫面只做兩件事：問 options()「這個人現在能做什麼」、呼叫 act() 拿回事件去演。
   之後連線版的伺服器要原封不動 import 這個檔（同麻將 engine.js），
   所以這裡不准出現 window、document、Date.now()、Math.random()。

   牌 id 0–51：花色 = id/13（0 黑桃、1 紅心、2 方塊、3 梅花，跟 11 的 SHDC 同順序），點數 = id%13+1（A＝1 … K＝13）。
   座位 0…n-1，順時針輪流：下家 = (s + 1) % n。
   規則與出處見 agent/plans/0013-sevens.md。
   ============================================================ */
"use strict";

export const suitOf = id => id / 13 | 0;
export const rankOf = id => id % 13 + 1;
export const idOf = (suit, rank) => suit * 13 + rank - 1;
export const S7 = idOf(0, 7);
export const RANK = ["", "A", "2", "3", "4", "5", "6", "7", "8", "9", "10", "J", "Q", "K"];
export const SUIT = ["黑桃", "紅心", "方塊", "梅花"];
export const nameOf = id => SUIT[suitOf(id)] + RANK[rankOf(id)];
export const MIN = 3, MAX = 6;

/* 加倍只住這張表：算錢與規則頁都讀它 */
export const PAY = {clean:2, burst:2, burstOver:40, tail7:4};

export function rng(seed){
  let a = seed >>> 0;
  return () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
}
/* r＝() => [0,1)。連線版由伺服器給 crypto 的亂數，不給種子（plan 0011：看得到自己的牌就能反推種子） */
export function shuffled(r){ const d = Array.from({length:52}, (_, i) => i); for(let i = 51; i > 0; i--){ const j = r() * (i + 1) | 0; [d[i], d[j]] = [d[j], d[i]]; } return d; }
const byFace = (a, b) => a - b;

/* 一場：n 人、打幾局、累計。發牌的人每局換下一家——3、5、6 人除不盡，多拿一張的才會輪流 */
export function newMatch({n = 4, rounds = 5, dealer = 0} = {}){
  if(!(n >= MIN && n <= MAX)) throw new Error("人數要 " + MIN + " 到 " + MAX);
  return {n, rounds, round:0, dealer:dealer % n, total:Array(n).fill(0), log:[]};
}
export function startHand(M, deck){
  if(deck.length !== 52 || new Set(deck).size !== 52) throw new Error("一副牌要 52 張不重複");
  const n = M.n, hands = Array.from({length:n}, () => []);
  deck.forEach((id, i) => hands[(M.dealer + 1 + i) % n].push(id)); hands.forEach(h => h.sort(byFace));
  return {n, no:M.round, hands, board:[null, null, null, null], cover:hands.map(() => []), turn:hands.findIndex(h => h.includes(S7)),
    last:Array(n).fill(null), done:[], phase:"play", result:null};
}

/* 接不接得上：7 隨時能開；其他要貼著桌上那一條的兩頭 */
export function fits(board, id){ const v = rankOf(id), t = board[suitOf(id)]; return v === 7 ? !t : !!t && (v === t[0] - 1 || v === t[1] + 1); }
const opened = G => G.board.some(Boolean);

/* 輪到這個人能做什麼：{play:[…]} 或 {cover:[…]}；還沒輪到回 null。
   ⚠️ 有得出就只回 play——「有得出一定要出」守在這裡，畫面與伺服器都不必再判斷一次 */
export function options(G, s){
  if(G.phase !== "play" || G.turn !== s) return null;
  const h = G.hands[s];
  if(!opened(G)) return {play:[S7]};
  const play = h.filter(id => fits(G.board, id)); if(play.length) return {play};
  /* 第一張不能蓋 A、K；手上只剩 A、K 就放行，不然這個人什麼都不能做、整桌卡死（模擬每兩三局就有一次） */
  if(!G.cover[s].length){ const mid = h.filter(id => rankOf(id) !== 1 && rankOf(id) !== 13); if(mid.length) return {cover:mid}; }
  return {cover:h.slice()};
}

/* 做一件事。不合規則回 null、桌子一個字都不動；合的話回事件陣列。a＝{t:"play"|"cover", id} */
export function act(G, s, a){ const o = options(G, s); return !o || !a || !o[a.t] || !o[a.t].includes(a.id) ? null : put(G, s, a); }
/* 不檢查規則、直接做。只給連線時的網頁用：別人的牌它看不到，手上補的是假的，查規則會查錯；伺服器已經查過了 */
export function put(G, s, a){
  const h = G.hands[s], ev = []; h.splice(h.indexOf(a.id), 1);
  if(a.t === "play"){
    const v = rankOf(a.id), k = suitOf(a.id); G.last[s] = a.id;
    if(v === 7) G.board[k] = [7, 7]; else G.board[k][v < 7 ? 0 : 1] = v;
    const b = G.board[k]; ev.push({t:"play", s, id:a.id, end:v === 1 || v === 13, full:b[0] === 1 && b[1] === 13});
  } else { G.cover[s].push(a.id); G.last[s] = null; ev.push({t:"cover", s, id:a.id, n:G.cover[s].length}); }
  if(!h.length) G.done.push(s);
  if(G.done.length === G.n){ G.phase = "over"; G.turn = -1; G.result = settle(G); ev.push({t:"over", result:G.result}); return ev; }
  do G.turn = (G.turn + 1) % G.n; while(!G.hands[G.turn].length);
  ev.push({t:"turn", s:G.turn}); return ev;
}

export const points = ids => ids.reduce((a, id) => a + rankOf(id), 0);

/* 算錢。輸的各付自己蓋的點數給贏家；加倍一個一個乘上去。加起來一定是零。
   why：這一筆乘了哪幾個，結算頁照著寫 */
export function settle(G){
  const pts = G.cover.map(points), at = G.hands.map((_, s) => G.done.indexOf(s));
  const rank = pts.map((_, s) => s).sort((a, b) => pts[a] - pts[b] || G.cover[a].length - G.cover[b].length || at[a] - at[b]);
  const win = rank[0], clean = !G.cover[win].length, tail7 = G.last[win] !== null && rankOf(G.last[win]) === 7;
  const pay = pts.map((p, s) => {
    if(s === win) return {s, base:0, mul:1, amt:0, why:[]};
    const why = []; if(clean) why.push("clean"); if(p > PAY.burstOver) why.push("burst"); if(tail7) why.push("tail7");
    const mul = why.reduce((m, k) => m * PAY[k], 1); return {s, base:p, mul, amt:p * mul, why:p ? why : []};
  });
  const delta = pay.map(p => -p.amt || 0); delta[win] = pay.reduce((a, p) => a + p.amt, 0);
  return {pts, rank, win, clean, tail7, pay, delta};
}
/* 這一局記進總分、換下一個人發牌。log 是每一局各家的輸贏，計分那一頁照著列。回 false＝整場打完。
   這一局記進去了沒：M.log.length > G.no */
export function endHand(M, G){ G.result.delta.forEach((d, s) => { M.total[s] += d; }); M.log.push(G.result.delta.slice()); M.round++; M.dealer = (M.dealer + 1) % M.n; return M.round < M.rounds; }

/* ================= 電腦 =================
   只看自己的牌、桌上攤開的牌——不偷看別人的手牌（連線版也叫這一支，偷看就是作弊）。
   出牌：先出「後面還卡著自己大牌」的，盡量不幫別人開路。蓋牌：蓋點數小、又不會連帶害死自己後面幾張的。 */
const behind = (h, id) => { const v = rankOf(id), k = suitOf(id); return h.filter(x => x !== id && suitOf(x) === k && (v === 7 || (v < 7 ? rankOf(x) < v : rankOf(x) > v))); };
export function think(G, s, r){
  const o = options(G, s); if(!o) return null;
  const h = G.hands[s]; r = r || (() => 0);
  const best = (ids, f) => ids.map(id => [f(id) + r() * .01, id]).sort((a, b) => b[0] - a[0])[0][1];
  if(o.play) return {t:"play", id:best(o.play, id => {
    const v = rankOf(id), next = v === 7 ? [6, 8] : v === 1 || v === 13 ? [] : [v < 7 ? v - 1 : v + 1];
    const mine = next.filter(x => h.includes(idOf(suitOf(id), x))).length;
    return points(behind(h, id)) - (next.length - mine) * 6 + (next.length ? 0 : 3);
  })};
  return {t:"cover", id:best(o.cover, id => -(rankOf(id) + points(behind(h, id))))};
}
