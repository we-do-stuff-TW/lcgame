/* ============================================================
   推薦牌：現在打哪張、該不該吃碰槓胡
   ------------------------------------------------------------
   純函式，node 測得到（scripts/mahjong_advice_test.mjs）。同一副牌每次答案都一樣：不准用亂數、不准看時間。

   只准用自己看得到的牌。view() 先把看得到的抄出來，後面全部只認這一份：一個人打的時候 G 裡有別家真的手牌和整座牌牆，
   直接拿 G 來算，哪天順手多看一眼就是作弊，而且沒有人會發現。

   怎麼挑：
     一、先看差幾張聽牌（向聽數），少的先。
     二、再看摸到哪些牌會更近一步、那些牌外面還剩幾張（有效張數）；快聽牌時多看一步，看聽了之後能等幾張。
     三、張數沒有比較多，就不拆已經成的一組。（張數多的時候該拆：333 筒配伍六萬，拆一張三筒當眼睛，等四七萬，比單吊好。）
     四、差不多的時候才看：這張以後還有沒有用、別家快胡了這張危不危險。
   ============================================================ */
import { NK, kindOf, counts, shanten, waits, left } from "./engine.js";

/* 我（0 號）看得到的一切。別家的暗槓只知道有一組，不知道是什麼 */
export function view(G){
  const vis = counts(G.p[0].hand), melds = G.p.map((P, r) => P.melds.map(m => r && m.t === "ankong" ? null : m.tiles.map(kindOf)));
  for(const L of melds) for(const m of L) if(m) for(const k of m) vis[k]++;
  const river = G.p.map(P => P.river.map(kindOf)); for(const L of river) for(const k of L) if(k < NK) vis[k]++;
  return {hand:G.p[0].hand.slice(), drew:G.p[0].drew, open:G.p.map(P => P.melds.length), mine:melds[0], vis, river, wind:27 + (4 - G.dealer) % 4, round:27 + G.round, left:left(G),
    claim:G.claims ? {k:kindOf(G.claims.id), from:G.claims.from} : null};
}

/* 手上最多有幾組已經成的 */
const memo = new Map();
function most(a, honor){
  const key = (honor ? "h" : "s") + a.join(""), hit = memo.get(key); if(hit !== undefined) return hit;
  let best = 0; const c = a.slice(), n = c.length;
  (function go(i, m){ while(i < n && !c[i]) i++; if(m > best) best = m; if(i >= n) return;
    if(c[i] >= 3){ c[i] -= 3; go(i, m + 1); c[i] += 3; }
    if(!honor && i + 2 < n && c[i + 1] && c[i + 2]){ c[i]--; c[i + 1]--; c[i + 2]--; go(i, m + 1); c[i]++; c[i + 1]++; c[i + 2]++; }
    go(i + 1, m); })(0, 0);
  if(memo.size > 60000) memo.clear(); memo.set(key, best); return best;
}
const sets = c => most(c.slice(0, 9)) + most(c.slice(9, 18)) + most(c.slice(18, 27)) + most(c.slice(27, 34), true);

/* 摸到哪些會更近一步：[[種類, 外面還剩幾張]…]。跟手上的牌八竿子打不著的不用算，只會是孤張 */
function better(c, m, vis, sh){
  const out = []; for(let k = 0; k < NK; k++){
    const rest = 4 - vis[k], n = k % 9; if(rest <= 0) continue; if(!c[k] && !(k < 27 && (n > 0 && c[k - 1] || n < 8 && c[k + 1] || n > 1 && c[k - 2] || n < 7 && c[k + 2]))) continue;
    c[k]++; if(shanten(c, m) < sh) out.push([k, rest]); c[k]--; }
  return out;
}
const sum = L => L.reduce((a, x) => a + x[1], 0);
/* 再一張就聽的時候多看一步：摸到之後挑最好的打法，聽的牌外面還剩幾張。回平均能等幾張 */
function ahead(c, m, vis, L){
  let all = 0, n = 0; for(const [t, rest] of L){ c[t]++; vis[t]++; let best = 0; for(let q = 0; q < NK; q++) if(c[q]){ c[q]--; if(shanten(c, m) === 0) best = Math.max(best, waits(c, m).reduce((a, k) => a + Math.max(0, 4 - vis[k]), 0)); c[q]++; } c[t]--; vis[t]--; all += best * rest; n += rest; }
  return n ? all / n : 0;
}

/* 每一種能打的，好的在前面：[{k, id, sh 打完差幾張聽, uk 有效幾張, cut 拆了一組嗎}…]。can＝引擎說現在能打的那幾張 */
export function discards(v, can){
  const c = counts(v.hand), m = v.open[0], own = v.hand.filter(id => can.includes(id)), out = [], had = sets(c);
  const danger = [1, 2, 3].filter(r => v.open[r] >= 3 || v.left < 24 && v.open[r] >= 2);
  for(const k of [...new Set(own.map(kindOf))].filter(k => k < NK).sort((a, b) => a - b)){
    c[k]--; const sh = shanten(c, m), L = sh <= 4 ? better(c, m, v.vis, sh) : [], cut = sets(c) < had, n = k % 9;
    /* 留著還有沒有用：字牌看是不是對子、有沒有台；數字越靠中間越好接 */
    let keep = k >= 27 ? (v.vis[k] >= 3 ? 0 : c[k] ? 1.5 : k >= 31 || k === v.wind || k === v.round ? .4 : 0) : .5 + Math.min(n, 8 - n) * .12, risk = 0;
    for(const r of danger) if(!v.river[r].includes(k)) risk += (k < 27 ? 1.2 : .6) * (v.vis[k] < 4 ? 1 : .2);
    c[k]++; const same = own.filter(id => kindOf(id) === k).sort((a, b) => a - b), uk = sum(L);
    out.push({k, id:same.includes(v.drew) ? v.drew : same[same.length - 1], sh, uk, cut, L, v:uk * 1.4 - keep * 3 - (cut ? 2 : 0) - risk * (sh >= 2 ? 9 : 2.5)});
  }
  const rank = (a, b) => a.sh - b.sh || b.v - a.v || a.k - b.k; out.sort(rank);
  /* 有一樣快、張數不輸、又不用拆的，就不叫人拆 */
  const whole = () => { for(let i = 0; i < out.length; i++) if(out[i].cut){ const j = out.findIndex((x, n) => n > i && !x.cut && x.sh === out[i].sh && x.uk >= out[i].uk && (x.far || 0) >= (out[i].far || 0)); if(j > 0){ const [x] = out.splice(j, 1); out.splice(i, 0, x); } } };
  /* 差不多好的那幾張才多看一步，不然一次要算太久 */
  const top = out[0]; if(top && top.sh === 1) for(const x of out.slice(0, 5)) if(x.sh === 1 && x.uk >= top.uk * .7){ c[x.k]--; x.far = ahead(c, m, v.vis, x.L); x.v += x.far * 2.2; c[x.k]++; } else if(x.sh === 1) x.v -= 9;
  out.sort(rank); whole(); return out.map(({k, id, sh, uk, cut}) => ({k, id, sh, uk, cut}));
}

/* 拿走 use、多一組亮出來的，再打掉最好的那張之後，差幾張聽、有效幾張 */
function after(v, use){
  const hand = v.hand.slice(); for(const k of use) hand.splice(hand.findIndex(id => kindOf(id) === k), 1);
  const w = Object.assign({}, v, {hand, drew:null, open:[v.open[0] + 1, ...v.open.slice(1)]}), c = counts(hand); let best = null;
  for(const k of new Set(hand.map(kindOf))){ c[k]--; const sh = shanten(c, w.open[0]); if(!best || sh <= best.sh){ const uk = sum(better(c, w.open[0], v.vis, sh)); if(!best || sh < best.sh || uk > best.uk) best = {sh, uk}; } c[k]++; }
  return best;
}

/* 現在該做什麼。o＝引擎給我的選項（E.options(G, 0)）。
   回 {t:"discard", id, list 前幾名}，或 {t:"win"}、{t:"kong", k}、{t:"pong"}、{t:"chi", pair}、{t:"pass"}；沒有事可以做回 null */
export function advise(G, o){
  if(!o) return null; if(o.win) return {t:"win"};
  const v = view(G), c = counts(v.hand), m = v.open[0], now = shanten(c, m);
  if(o.own){
    for(const x of o.kong){ const n = x.t === "ankong" ? 4 : 1; c[x.k] -= n; const sh = shanten(c, m + (n === 4 ? 1 : 0)); c[x.k] += n; if(sh <= now) return {t:"kong", k:x.k}; }
    const list = discards(v, o.discard); return list.length ? {t:"discard", id:list[0].id, list} : null;
  }
  /* 吃碰槓：真的更近一步才拿；三元牌、門風、圈風有台，沒有變差就拿。已經聽了就不拆 */
  const k = v.claim.k, uk = sum(better(c, m, v.vis, now)), good = k >= 31 || k === v.wind || k === v.round, L = [];
  if(o.kong){ c[k] -= 3; const sh = shanten(c, m + 1), u = sum(better(c, m + 1, v.vis, sh)); c[k] += 3; if(sh < now || sh === now && u >= uk * .7) return {t:"kong"}; }
  const take = (a, x, free) => { if(x && (x.sh < now && x.uk > 0 || free && x.sh === now && (now > 0 || x.uk >= uk))) L.push(Object.assign({a}, x)); };
  if(o.pong) take({t:"pong"}, after(v, [k, k]), good);
  if(o.chi && (m > 0 || now <= 3)) for(const p of o.chi) take({t:"chi", pair:p}, after(v, p), false);
  L.sort((a, b) => a.sh - b.sh || (b.a.t === "pong" && good) - (a.a.t === "pong" && good) || b.uk - a.uk); return L.length ? L[0].a : {t:"pass"};
}
