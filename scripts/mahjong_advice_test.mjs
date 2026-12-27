/* 推薦牌（docs/mahjong/advice.js）：node scripts/mahjong_advice_test.mjs [局數]
   0 號照推薦打、其他三家照電腦打，每一步都查：
   1 推薦的一定是引擎現在肯收的（真的交給引擎走，不收就紅）
   2 同一副牌每次答案一樣；手牌換個順序也一樣；別人的手牌、牌牆、暗槓全部換掉，答案不變（＝沒有偷看）
   3 算一次低於 30 毫秒
   4 幾副擺好的牌，答案要是人看了會點頭的
   另外印出胡牌的比例，跟四家都照電腦打的時候比：推薦不能比電腦自己打得差很多 */
import * as E from "../docs/mahjong/engine.js";
import { advise, discards, view } from "../docs/mahjong/advice.js";
const HANDS = +process.argv[2] || 160, bad = [], note = m => { if(bad.length < 12) bad.push(m); }, J = JSON.stringify;
let n = 0, slow = 0, most = 0, claims = 0, pass = 0, kinds = {}, won = 0, base = 0, lost = 0, lost0 = 0;
/* 把 0 號看不到的牌全部打散：三家手牌、牌牆、別人的暗槓 */
function scramble(G, seed){
  const X = structuredClone(G), r = E.rng(seed), spots = []; for(let s = 1; s < 4; s++){ X.p[s].hand.forEach((_, i) => spots.push([X.p[s].hand, i])); for(const m of X.p[s].melds) if(m.t === "ankong") m.tiles.forEach((_, i) => spots.push([m.tiles, i])); } for(let i = X.head; i < X.tail; i++) spots.push([X.wall, i]);
  const ids = spots.map(([a, i]) => a[i]); for(let i = ids.length - 1; i > 0; i--){ const j = Math.floor(r() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } spots.forEach(([a, i], q) => { a[i] = ids[q]; }); return X;
}
function run(seed, clever){
  const M = E.newMatch({seed, dealer:seed % 4}), {G} = E.startHand(M);
  for(let i = 0; i < 500 && G.phase !== "over"; i++){
    const s = E.waiting(G)[0]; let a = null;
    if(s === 0 && clever){
      const o = E.options(G, 0), t0 = performance.now(); a = advise(G, o); let ms = performance.now() - t0; if(ms > 30){ const t1 = performance.now(); advise(G, o); ms = Math.min(ms, performance.now() - t1); slow++; } most = Math.max(most, ms); if(ms > 30) note(`算了 ${ms | 0} 毫秒｜種子 ${seed}`);
      n++; kinds[a.t] = (kinds[a.t] || 0) + 1; if(!o.own){ claims++; if(a.t === "pass") pass++; }
      if(J(advise(G, o)) !== J(a)) note("同一副牌問兩次答案不一樣｜種子 " + seed);
      const Y = structuredClone(G); Y.p[0].hand.reverse(); const oy = structuredClone(o); if(oy.discard) oy.discard.reverse(); if(J(advise(Y, oy)) !== J(a)) note("手牌換個順序，答案就變了｜種子 " + seed);
      if(J(advise(scramble(G, seed * 1000 + i), o)) !== J(a)) note("別人的牌一換，答案就變了＝偷看｜種子 " + seed);
      if(a.t === "discard"){
        if(!o.discard.includes(a.id)) note("叫人打出手上沒有的牌"); if(a.list.some(x => !G.p[0].hand.includes(x.id) || E.kindOf(x.id) !== x.k)) note("名單裡有手上沒有的牌"); if(new Set(a.list.map(x => x.k)).size !== a.list.length) note("同一種牌列了兩次");
        const min = Math.min(...a.list.map(x => x.sh)); if(a.list[0].sh !== min) note("第一名不是最快聽的"); if(a.list[0].cut && min !== 1 && a.list.some(x => x.sh === min && !x.cut && x.uk >= a.list[0].uk)) note("不拆也一樣快、張數一樣多，還叫人拆一組｜種子 " + seed);
        /* 引擎哪天多了「這張現在不能打」的規則：推薦要跟著它，不准自己猜 */
        if(o.discard.length > 3){ const less = o.discard.filter(id => E.kindOf(id) !== E.kindOf(a.id)); if(less.length && advise(G, Object.assign({}, o, {discard:less})).list?.some(x => !less.includes(x.id))) note("叫人打出現在不能打的牌"); }
      }
    }else a = E.think(G, s);
    if(!E.act(M, G, s, a)) return note(`引擎不收 ${J(a)}｜種子 ${seed}`);
  }
  return G.result;
}
for(let seed = 1; seed <= HANDS; seed++){ const a = run(seed, true), b = run(seed, false); if(a){ if(a.wins.some(w => w.seat === 0)) won++; if(a.wins.some(w => w.from === 0 && !w.self)) lost++; } if(b){ if(b.wins.some(w => w.seat === 0)) base++; if(b.wins.some(w => w.from === 0 && !w.self)) lost0++; } }

/* ---- 擺好的牌 ---- 一到九萬 0–8、筒 9–17、條 18–26、東南西北 27–30、中發白 31–33 */
const lay = (mine, o) => { const used = Array(E.NK).fill(0), id = k => k * 4 + used[k]++, G = {p:[0, 1, 2, 3].map(() => ({hand:[], melds:[], flowers:[], river:[], pass:[], drew:null})), dealer:3, round:0, streak:0, head:60, tail:140, wall:[], phase:"discard", turn:0, claims:null};
  G.p[0].melds = (o.melds || []).map(m => ({t:m[0] === m[1] ? "pong" : "chi", tiles:m.map(id)})); G.p[0].hand = mine.map(id); if(o.drew !== undefined) G.p[0].drew = G.p[0].hand.filter(x => E.kindOf(x) === o.drew).pop(); (o.river || []).forEach(k => G.p[1].river.push(id(k)));
  if(o.claim !== undefined){ const x = id(o.claim); G.p[3].river.push(x); G.phase = "claim"; G.claims = {id:x, from:3, rob:false, opt:{0:o.opt}, ans:{}}; } return G; };
const is = (what, G, want) => { const o = E.options(G, 0), a = advise(G, o), got = a.t === "discard" ? "打" + E.KIND_NAME(E.kindOf(a.id)) : a.t + (a.pair ? a.pair.join("") : ""); if(!(want instanceof RegExp ? want.test(got) : got === want)) note(`${what}：說「${got}」，應該是「${want}」`); };
is("孤張字牌先打", lay([0, 1, 2, 3, 4, 5, 9, 10, 11, 18, 19, 20, 21, 22, 13, 13, 29], {drew:29}), "打西風");
is("不拆成的一組", lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 24, 25, 13, 13, 28], {drew:28}), "打南風");
is("三張一樣的拆一張當眼睛，等兩頭：比單吊好", lay([0, 1, 2, 4, 5, 11, 11, 11, 21, 21, 21, 24, 25, 26], {melds:[[32, 32, 32]], drew:4}), "打三筒");
is("聽牌挑等得到的：六張和三張", lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 13, 13, 21, 22, 24], {drew:24}), "打七條");
is("已經聽了，碰下去反而退回去", lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 13, 13, 21, 22], {claim:13, opt:{win:false, kong:false, pong:true, chi:[]}}), "pass");
is("碰紅中", lay([0, 1, 2, 9, 10, 11, 31, 31, 18, 19, 4, 5, 13, 15, 21, 24], {claim:31, opt:{win:false, kong:false, pong:true, chi:[]}}), "pong");
is("有三種吃法，挑吃完聽最多張的（剩二三四五六，三面聽）", lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 6, 13, 13, 28], {melds:[], claim:2, opt:{win:false, kong:false, pong:false, chi:[[0, 1], [1, 3], [3, 4]]}}), "chi01");
is("能胡就胡", lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 13, 13, 21, 22], {claim:23, opt:{win:true, kong:false, pong:false, chi:[[21, 22]]}}), "win");
is("暗槓不會變慢就槓", lay([31, 31, 31, 31, 0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 13, 13], {drew:31}), "kong");
/* 外面已經沒有的牌不算有效張數 */
{ const G = lay([0, 1, 2, 9, 10, 11, 18, 19, 20, 3, 4, 5, 13, 13, 21, 22, 24], {drew:24, river:[23, 23, 23]}), v = view(G), x = discards(v, G.p[0].hand).find(q => q.k === 24); if(!x || x.uk !== 4) note("有效張數沒有扣掉看得到的：" + (x && x.uk)); }

console.log(`${HANDS} 局、問了 ${n} 次（${Object.entries(kinds).map(x => x.join(" ")).join("、")}），吃碰問 ${claims} 次、${pass} 次叫你過；最久 ${most.toFixed(1)} 毫秒${slow ? `（${slow} 次第一趟超過 30，重問就低了）` : ""}`);
console.log(`0 號照推薦打：胡 ${won}、放槍 ${lost}；同樣的牌照電腦打：胡 ${base}、放槍 ${lost0}`);
if(HANDS >= 100 && won < base * .8) note("照推薦打比電腦自己打差太多");
if(!kinds.pong || !kinds.chi || !kinds.discard) note("沒有測到吃、碰、打");
if(bad.length){ console.log("✗\n" + bad.join("\n")); process.exit(1); } console.log("✓ 全過");
