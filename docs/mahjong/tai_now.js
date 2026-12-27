/* 打到一半，現在有幾台。
   ------------------------------------------------------------
   兩種時候，兩種算法，都不自己發明台數——數字全部從引擎的 TAI、score 來：

   一、還沒聽：只算「不拆掉就一定有」的。
       花牌（亮出來就收不回去）、莊家與連莊、字牌的刻子（圈風、門風、三元）、暗刻。
       字牌三張一樣，胡的時候只可能是一組刻子（字牌不能組順子），所以手上三張就算；
       數字牌的三張可能被順子拆走（333 配 45 會變成 33＋345），旁邊兩格內沒有別張才算，有的話放到「再加」。
   二、已經聽了（16 張聽牌，或指定打掉哪一張之後聽）：每一張聽的牌，放槍、自摸各叫引擎算一次；
       「確定有的」＝不管胡哪一張、怎麼胡都有的那幾項（同一類取最小的）。各類最小的加起來一定 ≤ 任何一種胡法。

   不算進來的：槓上開花、搶槓、海底、河底、天地胡（要看那一刻）；放槍的人剛好是莊家多付的那份（要看誰放）；
   八仙過海、七搶一（那是另外一種贏法，牌沒有組成，引擎只算花）。 */
import { TAI, NK, kindOf, isHonor, suitOf, counts, waits, isWin, score, seen } from "./engine.js";

const WIND = "東南西北", DRAGON = ["紅中", "青發", "白板"];
/* 同一類裡只會有一種（或互相取代）：比大小要整類比 */
const TYPE = n => /^莊家|^連/.test(n) ? "dealer" : /^正花|^春夏|^梅蘭/.test(n) ? "flower" : /^紅中|^青發|^白板|三元$/.test(n) ? "dragon" : /^圈風|^門風|四喜$/.test(n) ? "wind" : /暗刻$/.test(n) ? "an" :
  /^碰碰|^平胡|^嚦咕/.test(n) ? "shape" : /一色$/.test(n) ? "suit" : /^單吊|^嵌張|^邊張/.test(n) ? "edge" : "way";
const ORDER = ["dragon", "wind", "an", "suit", "shape", "edge", "way", "flower", "dealer"];
const sum = L => L.reduce((a, x) => a + (x.v === undefined ? x[1] : x.v), 0);
export const LUCK = /^槓上開花|^搶槓|^海底|^河底|^天胡|^地胡|^八仙|^七搶/;

/* 坐莊的人每一家都要多付：莊家那一台引擎算在 score 裡，連莊的在每一家的 extra（tally 會併進總數）。這裡照 tally 的樣子補上 */
const streak = (G, s) => s === G.dealer && G.streak ? [["連" + G.streak + "拉" + G.streak, TAI.streak * G.streak]] : [];

/* 真的胡這一張的話，引擎算幾台。hand＝摸進來之前的 16 張（去掉亮出來的）*/
export function ifWin(G, s, hand, k, self){
  const p = G.p.slice(); p[s] = Object.assign({}, G.p[s], {hand:self ? hand.concat(k << 2) : hand});
  const r = score(Object.assign({}, G, {p}), {seat:s, tile:k, self, from:self ? s : (s + 1) % 4}), list = r.list.concat(streak(G, s));
  return {list, tai:sum(list), shape:r.shape};
}

/* G 可以是引擎的，也可以是畫面上演到一半的樣子（只用到 p、dealer、round、streak）。
   o.drop：先打掉這一種再算。回傳
   {list:[{n, v, ids}], sum, more:[{n, v, need}], ting:null | [{k, left, ron:{list, tai}, zimo:{list, tai}}]} */
export function now(G, s, o){
  o = o || {}; const P = G.p[s], hand = P.hand.slice(), open = P.melds.filter(m => m.t !== "ankong").length;
  if(o.drop !== undefined && o.drop !== null){ const i = hand.findIndex(id => kindOf(id) === o.drop); if(i >= 0) hand.splice(i, 1); }
  const c = counts(hand), own = k => hand.filter(id => kindOf(id) === k);
  if(hand.length % 3 === 1){
    const W = waits(c, P.melds.length);
    if(W.length){
      const vis = seen(G, s), ting = W.map(k => ({k, left:Math.max(0, 4 - vis[k]), ron:ifWin(G, s, hand, k, false), zimo:ifWin(G, s, hand, k, true)}));
      const ways = ting.flatMap(t => [t.ron.list, t.zimo.list]), list = [];
      for(const g of ORDER){
        if(g === "way"){ if(!open) list.push(["門清", TAI.menqing]); continue; }      /* 放槍是門清、自摸是門清自摸：都有的是門清 */
        let best = null; for(const L of ways){ const mine = L.filter(x => TYPE(x[0]) === g), v = sum(mine); if(!best || v < best.v) best = {v, mine}; } list.push(...best.mine);
      }
      const L = list.map(([n, v]) => ({n, v, ids:from(n, P, hand, c, G, s)}));
      return {list:L, sum:sum(L), more:more(P, hand, c, open, L), ting};
    }
  }
  const L = [], add = (n, v, ids) => L.push({n, v, ids:ids || []});
  /* 刻子：亮出來的（吃的不是）＋手上三張一樣的 */
  const trip = {}; for(const m of P.melds) if(m.t !== "chi") trip[kindOf(m.tiles[0])] = {ids:m.tiles, hid:m.t === "ankong", sure:true};
  for(let k = 0; k < NK; k++) if(c[k] >= 3) trip[k] = {ids:own(k).slice(0, 3), hid:true, sure:isHonor(k) || !near(c, k)};
  const seat = 27 + (s - G.dealer + 4) % 4, round = 27 + G.round, has = k => trip[k];
  const D = [31, 32, 33].filter(has), pairOf = (a, b) => { for(let k = a; k <= b; k++) if(!trip[k] && c[k] === 2) return k; return -1; };
  if(D.length === 3) add("大三元", TAI.dasan, D.flatMap(k => trip[k].ids));
  else if(D.length === 2 && pairOf(31, 33) >= 0) add("小三元", TAI.xiaosan, D.flatMap(k => trip[k].ids).concat(own(pairOf(31, 33))));
  else for(const k of D) add(DRAGON[k - 31], TAI.dragon, trip[k].ids);
  const F = [27, 28, 29, 30].filter(has);
  if(F.length === 4) add("大四喜", TAI.dasi, F.flatMap(k => trip[k].ids));
  else if(F.length === 3 && pairOf(27, 30) >= 0) add("小四喜", TAI.xiaosi, F.flatMap(k => trip[k].ids).concat(own(pairOf(27, 30))));
  else{ if(has(round)) add("圈風" + WIND[G.round], TAI.wind, trip[round].ids); if(has(seat)) add("門風" + WIND[seat - 27], TAI.seat, trip[seat].ids); }
  const an = Object.values(trip).filter(x => x.hid && x.sure), v = [0, 0, 0, TAI.an3, TAI.an4, TAI.an5][Math.min(5, an.length)];
  if(v) add("零一二三四五"[an.length] + "暗刻", v, an.flatMap(x => x.ids));
  flowers(P, (s - G.dealer + 4) % 4, add);
  if(s === G.dealer) add("莊家", TAI.dealer); for(const [n, x] of streak(G, s)) add(n, x);
  return {list:L, sum:sum(L), more:more(P, hand, c, open, L, trip), ting:null};
}
/* 三張旁邊兩格內還有別張：可能被拆去組順子 */
const near = (c, k) => { const n = k % 9; for(const d of [-2, -1, 1, 2]) if(n + d >= 0 && n + d <= 8 && c[k + d]) return true; return false; };
function flowers(P, seatWind, add){
  const at = {}; for(const id of P.flowers) at[kindOf(id) - 34] = id; const mine = [];
  for(const base of [0, 4]){
    const four = [0, 1, 2, 3].map(i => at[base + i]).filter(x => x !== undefined);
    if(four.length === 4) add(base ? "梅蘭竹菊" : "春夏秋冬", TAI.flowerset, four); else if(at[base + seatWind] !== undefined) mine.push(at[base + seatWind]);
  }
  if(mine.length) add("正花", mine.length * TAI.flower, mine);
}
/* 聽牌時名目是引擎給的，回頭找是哪幾張牌（畫面要亮哪幾張）*/
function from(n, P, hand, c, G, s){
  const all = k => hand.filter(id => kindOf(id) === k).concat(...P.melds.filter(m => m.t !== "chi" && kindOf(m.tiles[0]) === k).map(m => m.tiles));
  const i = DRAGON.indexOf(n); if(i >= 0) return all(31 + i); if(/^圈風|^門風/.test(n)) return all(27 + WIND.indexOf(n[2]));
  if(/三元$/.test(n)) return [31, 32, 33].flatMap(all); if(/四喜$/.test(n)) return [27, 28, 29, 30].flatMap(all);
  if(TYPE(n) === "flower"){ let out = []; flowers(P, (s - G.dealer + 4) % 4, (m, v, ids) => { if(m === n) out = ids; }); return out; }
  return [];
}

/* 照這個方向再加的。need＝還差幾張（0＝什麼都不用換）。同一類只留最大的、差太遠的不講 */
function more(P, hand, c, open, L, trip){
  const out = [], name = new Set(L.map(x => x.n)), M = P.melds.map(m => ({k:kindOf(m.tiles[0]), chi:m.t === "chi"}));
  if(!open){ if(!name.has("門清")) out.push({n:"門清", v:TAI.menqing, need:0}); out.push({n:"自摸", v:TAI.zimo + TAI.buqiu, need:0}); } else out.push({n:"自摸", v:TAI.zimo, need:0});
  const spare = hand.length % 3 === 2 ? 1 : 0;      /* 手上多一張要打掉的 */
  let suit = null; for(let x = 0; x < 3; x++){
    if(M.some(m => !isHonor(m.k) && suitOf(m.k) !== x)) continue;
    let off = 0, hon = 0; for(let k = 0; k < NK; k++) if(isHonor(k)) hon += c[k]; else if(suitOf(k) !== x) off += c[k];
    const mix = Math.max(0, off - spare), pure = M.some(m => isHonor(m.k)) ? 99 : Math.max(0, off + hon - spare);
    const a = pure <= 3 ? {n:"清一色", v:TAI.qingyi, need:pure} : mix <= 3 ? {n:"混一色", v:TAI.hunyi, need:mix} : null; if(a && (!suit || a.need < suit.need)) suit = a;
  }
  if(suit && ![...name].some(n => /一色$/.test(n))) out.push(suit);
  if(trip && !M.some(m => m.chi)){
    const T = Object.keys(trip).length; let pairs = 0; for(let k = 0; k < NK; k++) if(c[k] === 2) pairs++;
    const lack = 5 - T, p = Math.min(pairs, lack), need = p + (lack - p) * 2 + (pairs > p ? 0 : 1); if(T >= 2 && need <= 3) out.push({n:"碰碰胡", v:TAI.pong, need});
  }
  if(trip && !name.has("三暗刻") && !name.has("四暗刻") && !name.has("五暗刻")){
    const h = Object.values(trip).filter(x => x.hid).length, pair = c.some((x, k) => x === 2 && !trip[k]); if(h >= 3) out.push({n:"零一二三四五"[Math.min(5, h)] + "暗刻", v:[0, 0, 0, TAI.an3, TAI.an4, TAI.an5][Math.min(5, h)], need:0}); else if(h === 2 && pair) out.push({n:"三暗刻", v:TAI.an3, need:1});
  }
  if(trip){ const D = [31, 32, 33].filter(k => trip[k]).length; if(D === 2 && !name.has("小三元")) for(const k of [31, 32, 33]) if(!trip[k] && c[k] === 1) out.push({n:"小三元", v:TAI.xiaosan - 2 * TAI.dragon, need:1}); }
  return out;
}
/* 手上這 17 張已經胡了（摸進來就自摸）：引擎現在會給幾台 */
export function hu(G, s){ const P = G.p[s]; if(P.drew === null || P.drew === undefined || !isWin(counts(P.hand), P.melds.length)) return null; const i = P.hand.indexOf(P.drew), h = P.hand.slice(); h.splice(i, 1); return ifWin(G, s, h, kindOf(P.drew), true); }
