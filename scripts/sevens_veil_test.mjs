// 排七連線：遮牌與補牌。node scripts/sevens_veil_test.mjs
// 每種人數打幾百局，每一步對每個座位查：① 送出去的那份裡沒有不該看到的牌 ② 照事件一件一件演，畫面那一桌永遠跟現況對得上 ③ 倒帶到任何一步都是合法的一桌。
// 抓不到的：畫面怎麼演、網路。
import * as E from "../docs/sevens/engine.js";
import * as V from "../docs/sevens/veil.js";
let n = 0; const bad = new Map(), ok = (c, m) => { n++; if(!c) bad.set(m, (bad.get(m) || 0) + 1); }, r = E.rng(+process.env.SEED || 7), HANDS = +process.env.HANDS || 60;
const deck = G => [...G.hands.flat(), ...G.cover.flat(), ...G.board.flatMap((b, k) => b ? Array.from({length:b[1] - b[0] + 1}, (_, i) => E.idOf(k, b[0] + i)) : [])];
for(let p = E.MIN; p <= E.MAX; p++) for(let k = 0; k < HANDS; k++){
  const M = E.newMatch({n:p, rounds:3, dealer:k % p}), G = E.startHand(M, E.shuffled(r)), ev = [{t:"deal", first:(M.dealer + 1) % p}], T = Array(p).fill(null), first = G.hands.map(h => h.slice());
  const look = s => { const view = V.cloak(M, G, s); return {view, ev:ev.map(e => V.cloakEvent(e, s, p))}; };
  for(let s = 0; s < p; s++){ const {view, ev:x} = look(s); T[s] = V.fill(view, x, 1); }
  while(true){
    if(G.phase === "play"){ const s = G.turn, e = E.act(G, s, E.think(G, s, r))[0]; ev.push(e); }
    for(let s = 0; s < p; s++){
      const {view, ev:x} = look(s), rel = t => (t - s + p) % p, text = JSON.stringify([view, x]);
      /* 真相裡他看得到的：自己的手牌與蓋牌、桌上的、打完之後全部的蓋牌 */
      G.hands.forEach((h, t) => ok(t === s ? JSON.stringify(view.G.hands[0]) === JSON.stringify(h) : view.G.hands[rel(t)].every(i => i === -1) && view.G.hands[rel(t)].length === h.length, "別人的手牌漏了，或自己的不對"));
      G.cover.forEach((c, t) => ok(t === s || G.phase === "over" ? JSON.stringify(view.G.cover[rel(t)]) === JSON.stringify(c) : view.G.cover[rel(t)].every(i => i === -1), "別人蓋的牌漏了，或自己的不對"));
      ok(x.every(e => e.t !== "cover" || (e.s === 0) === (e.id >= 0)), "事件裡有別人蓋了什麼"); ok(!/seed|deck/.test(text), "那一份裡有種子或整副牌");
      const e = x[x.length - 1], D = T[s], moved = []; if(e.t !== "deal"){ const y = V.uncover(D, e, (a, b) => moved.push(a, b)); ok(D.hands[y.s].includes(y.id), "拿出來的牌不在他手上"); ok(moved.every(i => !D.hands[0].includes(i) && !D.cover[0].includes(i)), "對調動到了我自己的牌"); E.put(D, y.s, {t:y.t, id:y.id}); }
      const d = V.differ(D, view); ok(!d, "演完跟現況不一樣：" + d); ok(new Set(deck(D)).size === 52 && deck(D).length === 52, "畫面那一桌不是 52 張");
      if(G.phase === "over"){ V.reveal(D, view, () => {}); ok(JSON.stringify(D.cover) === JSON.stringify(view.G.cover), "翻開的不是真的那幾張"); ok(D.result.pay.every((q, i) => q.s === i) && D.result.delta.reduce((a, b) => a + b, 0) === 0 && D.result.win === rel(G.result.win), "結果轉座位轉錯"); }
      if(!(k % 6)){ const i = 1 + (r() * x.length | 0), W = V.fill(view, x, i); ok(new Set(deck(W)).size === 52 && deck(W).length === 52, "倒帶之後不是 52 張"); ok(JSON.stringify(W.hands[0]) === JSON.stringify(first[s].filter(id => !ev.slice(1, i).some(q => q.s === s && q.id === id))), "倒帶之後我的手牌不對"); ok(W.done.slice().sort().join() === W.hands.flatMap((h, t) => h.length ? [] : [t]).join(), "倒帶之後誰出完了不對"); }
    }
    if(G.phase === "over") break;
  }
}
console.log(bad.size ? "✗ " + [...bad].map(([m, c]) => `${m}（${c} 次）`).join("\n  ") : `✓ 遮牌與補牌 ${n} 條全過`); process.exit(bad.size ? 1 : 0);
