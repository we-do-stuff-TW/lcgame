/* 「現在確定有幾台」對不對：電腦自己打 520 局，每一步都問一次 now()，胡的時候跟引擎真的算出來的比。
   node scripts/mahjong_tai_test.mjs [局數]
   1 胡之前那一刻（一定是聽牌）：確定有的台 ≤ 引擎算的台，沒有例外；而且那一張放槍／自摸預告的台＝引擎算的（扣掉槓上開花、海底這種看運氣的，和放槍的人剛好坐莊）
   2 更早之前每一步：當時算進去的那幾張只要到最後都還在、數字的暗刻沒有被拆去組順子，當時說的台也 ≤ 最後的台
   3 聽牌之後手牌沒再換過：當時說的 ≤ 最後的
   八仙過海、七搶一是花贏的，牌沒組成，引擎只算花：另外數，不比 */
import * as E from "../docs/mahjong/engine.js";
import { now, LUCK } from "../docs/mahjong/tai_now.js";
const WANT = +process.argv[2] || 520, bad = [], n = {hands:0, wins:0, self:0, flower:0, exact:0, early:0, kept:0, draw:0, big:0, dealer:0}, names = {}, t0 = Date.now(); let gap = 0;
const key = h => h.map(E.kindOf).sort((a, b) => a - b).join();
const say = (G, w, a, why) => { if(bad.length < 8) bad.push(`${why}｜種子 ${G.seed} 第 ${G.hand} 局 座位 ${w.seat}｜說 ${a.sum} 台 ${a.list.map(x => x.n + x.v).join(" ")}｜引擎 ${E.tally(w).tai} 台 ${E.tally(w).list.map(x => x.join("")).join(" ")}`); else bad.push(""); };
for(let seed = 1; n.hands < WANT; seed++){
  const M = E.newMatch({seed, dealer:seed % 4, rounds:1});
  while(!M.over && n.hands < WANT){
    const {G} = E.startHand(M); G.seed = seed; n.hands++; const log = [[], [], [], []];
    const look = s => { const P = G.p[s], a = now(G, s), num = a.ting ? [] : a.list.filter(x => /暗刻$/.test(x.n)).flatMap(x => x.ids).filter(id => E.kindOf(id) < 27 && P.hand.includes(id)); log[s].push({sum:a.sum, list:a.list, ids:a.list.flatMap(x => x.ids), num:[...new Set(num.map(E.kindOf))], ting:!!a.ting, key:key(P.hand), melds:P.melds.length}); };
    for(let i = 0; i < 500 && G.phase !== "over"; i++){ const s = E.waiting(G)[0], a = E.think(G, s); look(s); if(!E.act(M, G, s, a)) throw new Error("引擎不收"); if(G.phase !== "over") look(s); }
    const R = G.result; if(R.draw) n.draw++;
    for(const w of R.wins){
      if(w.flowers){ n.flower++; continue; }
      n.wins++; if(w.self) n.self++; if(w.seat === G.dealer) n.dealer++;
      const T = E.tally(w), P = G.p[w.seat], a = now(G, w.seat, w.self ? {drop:w.tile} : {});
      if(!a.ting) { say(G, w, a, "胡之前居然不是聽牌"); continue; }
      if(a.sum > T.tai) say(G, w, a, "確定有的比真正胡的還多"); gap += T.tai - a.sum;
      for(const x of a.list) names[x.n] = (names[x.n] || 0) + 1; if(T.tai >= 8) n.big++;
      /* 放槍、自摸的預告要跟引擎一字不差 */
      const t = a.ting.find(x => x.k === w.tile), say1 = t && (w.self ? t.zimo : t.ron), luck = w.list.filter(x => LUCK.test(x[0])).reduce((s, x) => s + x[1], 0), streak = w.seat === G.dealer && G.streak ? 2 * G.streak : 0;
      if(!t) say(G, w, a, "胡的那張不在聽的牌裡");
      else if(!w.first){ if(say1.tai !== w.tai - luck + streak) say(G, w, a, `預告 ${say1.tai} 台跟引擎對不起來`); else n.exact++; }
      /* 更早說過的話 */
      const have = new Set([...P.hand, ...P.flowers, ...P.melds.flatMap(m => m.tiles)]), last = key(w.self ? P.hand.filter(id => id !== w.id) : P.hand), shape = w.shape || [];
      for(const L of log[w.seat]){
        if(L.ting){ if(L.key === last && L.melds === P.melds.length){ n.kept++; if(L.sum > T.tai) say(G, w, L, "聽牌時說太多"); } continue; }
        if(!L.ids.every(id => have.has(id)) || !L.num.every(k => shape.some(g => g.length === 3 && g[0] === k && g[2] === k) || P.melds.some(m => m.t !== "chi" && E.kindOf(m.tiles[0]) === k))) continue;
        n.early++; if(L.sum > T.tai) say(G, w, L, "早先說太多");
      }
    }
    E.nextHand(M, G);
  }
}
console.log(`${n.hands} 局、胡 ${n.wins} 次（自摸 ${n.self}、莊家 ${n.dealer}、八台以上 ${n.big}）、流局 ${n.draw}、花贏 ${n.flower}，${Date.now() - t0} 毫秒`);
console.log(`預告跟引擎一樣 ${n.exact} 次；聽牌後比了 ${n.kept} 次；更早的比了 ${n.early} 次；確定有的平均比最後少 ${(gap / Math.max(1, n.wins)).toFixed(2)} 台`);
console.log("出現過：" + Object.entries(names).sort((a, b) => b[1] - a[1]).map(x => x.join("×")).join("　"));
if(!n.wins || !n.early || !n.kept || n.hands < 500 && !process.argv[2]){ console.log("✗ 沒比到東西"); process.exit(1); }
if(bad.length){ console.log("✗ " + bad.length + " 處不對\n" + bad.filter(Boolean).join("\n")); process.exit(1); }
console.log("✓ 全部對");
