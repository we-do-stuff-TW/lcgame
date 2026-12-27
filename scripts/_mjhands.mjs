/* 指定的牌局：很少遇到、但一定要驗的那幾種。莊家都是 0 號、骰子固定；牌牆照 engine.js startHand 的發牌順序擺
   （四張一墩輪四次、莊家多一張 → 前 65 張；之後從牆頭摸；補花、槓從牆尾拿）。mahjong_test、mahjong_veil_test、mahjong_stress 共用 */
import * as E from "../docs/mahjong/engine.js";
const slot = s => [0, 1, 2, 3].flatMap(k => [0, 1, 2, 3].map(i => k * 16 + s * 4 + i)), dice = [1, 2, 3];
/* hands＝每家指定的牌（種類，最多十六張）、draws＝{牆上第幾張:種類}、flowers＝[[座位, 幾張花]…]。沒指定的照順序補 */
function lay(hands, draws, flowers){
  const w = Array(144).fill(-1), used = new Set(), take = k => { for(let i = 0; i < 4; i++) if(!used.has(k * 4 + i)){ used.add(k * 4 + i); return k * 4 + i; } throw new Error("這種牌用超過四張：" + k); };
  let f = 136; for(const [s, n] of flowers || []) for(let i = 0; i < n; i++) w[slot(s).find(x => w[x] < 0)] = f++;
  (hands || []).forEach((h, s) => (h || []).forEach(k => { w[slot(s).find(x => w[x] < 0)] = take(k); })); for(const i in draws || {}) w[i] = take(draws[i]);
  /* 剩下的打散放。沒指定的花放在第 110 張起：這幾個牌例都打不到那裡、牆尾補牌也補不到 */
  const rest = Array.from({length:144}, (_, i) => i).filter(i => !w.includes(i)), rnd = E.rng(11), num = rest.filter(i => i < 136).sort(() => rnd() - .5), fl = rest.filter(i => i >= 136);
  for(let i = 110; fl.length; i++) if(w[i] < 0) w[i] = fl.pop(); for(let i = 0; i < 144; i++) if(w[i] < 0) w[i] = num.pop(); return w;
}
function play(wall, pick){
  const M = E.newMatch({seed:1, dealer:0}), st = E.startHand(M, {wall, dice}), G = st.G, steps = [structuredClone(st.ev)];            /* 要抄一份：碰的那件事跟面子共用同一個陣列，之後加槓會把它變成四張 */
  for(let k = 0; k < 400 && G.phase !== "over"; k++){ const s = E.waiting(G)[0], o = E.options(G, s), out = E.act(M, G, s, pick(G, s, o) || (o.own ? {t:"discard", id:G.p[s].drew === null ? o.discard[0] : G.p[s].drew} : {t:"pass"})); steps.push(structuredClone(out)); }
  return {M, G, steps};
}
/* 搶槓：莊家打 5 萬，1 號碰走；2 號在等 5 萬（過水）。輪一圈，1 號摸到第四張 5 萬加槓 → 2 號搶胡 */
export function robbed(){
  const X = 4, r = play(lay([[X], [X, X], [X - 1, X + 1, 9, 10, 11, 12, 13, 14, 18, 19, 20, 21, 22, 23, 27, 27]], {68:X}), (G, s, o) => {
    if(o.own){ const k = o.kong.find(x => x.t === "addkong"); if(k) return {t:"kong", k:k.k}; const five = G.turns === 0 && G.p[0].hand.find(id => E.kindOf(id) === X); return five ? {t:"discard", id:five} : null; }
    if(o.win && G.claims.rob) return {t:"win"}; return o.pong && s === 1 && E.kindOf(G.claims.id) === X ? {t:"pong"} : null;
  }), w = r.G.result && r.G.result.wins[0]; if(!w || !w.robKong || w.seat !== 2 || w.from !== 1) throw new Error("搶槓的牌例沒有打出搶槓"); return r;
}
/* 開局補完花就結束、贏的不是莊家：n＝8 八仙過海、7 七搶一（另一張花在 2 號手上） */
export function flowers(n){
  const r = play(lay(null, null, n === 8 ? [[1, 8]] : [[1, 7], [2, 1]]), () => null), w = r.G.result && r.G.result.wins[0]; if(!w || w.flowers !== n || w.seat !== 1 || r.steps.length !== 1) throw new Error("花胡的牌例不對"); return r;
}
