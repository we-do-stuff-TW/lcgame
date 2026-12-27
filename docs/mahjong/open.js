/* 打完了，一家的牌怎麼給人看：結算頁與桌上攤牌共用。純函式，node 測得到 */
import * as E from "./engine.js";
const order = (a, b) => E.kindOf(a) - E.kindOf(b) || a - b;
/* sure＝這一家的牌是真的（連線時 G.open 有列到；單機沒有 G.open，四家都真）。不真就不准畫 */
export function openHand(G, r){
  const P = G.p[r], w = G.result.wins.find(x => x.seat === r), got = w && w.id !== undefined && w.id !== null ? w.id : null;
  const hand = P.hand.filter(id => id !== got).sort(order), gone = G.result.wins.filter(x => x !== w).map(x => x.id);      /* gone＝別家胡走的：搶槓那張還記在被搶那家的槓裡 */
  return {sure:!G.open || G.open.includes(r), hand, got, melds:P.melds.map(m => m.tiles.filter(id => !gone.includes(id))), flowers:P.flowers.slice().sort((a, b) => a - b),
    waits:w || hand.length % 3 !== 1 ? [] : E.waits(E.counts(hand), P.melds.length)};
}
