// ⚠️ 由 scripts/mahjong_sync.py 從 docs/mahjong/cast.js 複製，不要手改
/* ============================================================
   桌邊坐得下哪幾位、誰坐哪裡：只有代號，沒有名字、沒有長相。
   這個檔是公開的（網站和 repo 都看得到），所以名字、臉、立體的人都放在別的地方，見 people_store.js；
   伺服器也只認代號，不知道誰是誰。

   伺服器那份由 scripts/mahjong_sync.py 複製過去，不要手改。
   ============================================================ */
/** @type {string[]} */
export const CAST = Array.from({length:18}, (_, i) => "p" + String(i + 1).padStart(2, "0"));
export const isCast = ch => typeof ch === "string" && CAST.includes(ch);
/* 還沒被坐走的。used：桌上已經有的代號，空的不管 */
export const freeCast = used => CAST.filter(ch => !used.includes(ch));
/* 給一桌四個人排好：want 是 0 號想要的那一位（沒有、不認得就抽），其他三位從剩下的抽。rnd() 回 0～1 */
export function castTable(want, rnd){
  const out = [isCast(want) ? want : null, null, null, null];
  for(let i = 0; i < 4; i++) if(!out[i]){ const L = freeCast(out); out[i] = L[Math.floor(rnd() * L.length)]; }
  return out;
}

/* ---- 抓位 ----
   開打前抓風牌決定誰坐哪裡、擲骰決定誰起莊（規則：擲的人自己算一，逆時針數到點數）。
   連線時在伺服器算好、一次發給大家，四台演的才是同一件事；一個人打就在網頁算。
   全部用「換位子以前」的座位說話：第 p 個人＝抓位前坐在 p 的人。
     thrower 誰擲第一次、dice1 三顆點數、east 數到的東位、wind[p] 第 p 個人抓到什麼風（0 東 1 南 2 西 3 北）、
     seat[p] 他要換到哪個座位、dice2 坐在東位的人擲的、dealer 哪個座位起莊 */
const count = (from, dice) => (from + dice[0] + dice[1] + dice[2] - 1) % 4;
/* roll(n) 回 0～n-1 */
export function grabSeats(roll){
  const three = () => [1 + roll(6), 1 + roll(6), 1 + roll(6)], wind = [0, 1, 2, 3], thrower = roll(4), dice1 = three(), east = count(thrower, dice1);
  for(let i = 3; i > 0; i--){ const j = roll(i + 1), x = wind[i]; wind[i] = wind[j]; wind[j] = x; }
  const dice2 = three(); return {thrower, dice1, east, wind, seat:wind.map(w => (east + w) % 4), dice2, dealer:count(east, dice2)};
}
/* 從第 me 個人原本的座位看出去的樣子：他是 0，其他人、其他座位都照逆時針重新編號 */
export function grabFrom(d, me){
  const r = s => (s - me + 4) % 4, p = [0, 1, 2, 3].map(i => (i + me) % 4);
  return Object.assign({}, d, {thrower:r(d.thrower), east:r(d.east), dealer:r(d.dealer), wind:p.map(i => d.wind[i]), seat:p.map(i => r(d.seat[i]))});
}
/* 抓完換好位子之後，從我（第 0 個人）新的座位看出去：who[r] 坐在 r 的是原本的第幾個人，dealer 誰起莊 */
export const grabDone = d => { const r = s => (s - d.seat[0] + 4) % 4, who = []; d.seat.forEach((s, p) => { who[r(s)] = p; }); return {who, dealer:r(d.dealer)}; };
