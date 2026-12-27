/* 選吃碰槓胡：遊戲本來的 #act 照樣在（只是看不見，鍵盤照用），這裡照它現在有哪幾顆算出每一顆擺哪裡、多大，再放上看不見的按鈕。
   畫的人是 show_act.js；手牌怎麼亮在 act_hand.js */
import { drawFace } from "./faces.js";

export const isPass = it => it.g === "過" || it.g === "返回";
const faces = {};
export function mini(k, w){
  if(!faces[k]){ const c = document.createElement("canvas"); c.width = 200; c.height = 268; const g = c.getContext("2d", {willReadFrequently:true} /* 畫完馬上讀回來，見 show_win.js 的 tile */); g.scale(2, 2); g.translate(6, 7.5); g.scale(.88, .888); drawFace(g, k); g.setTransform(1, 0, 0, 1, 0, 0); g.globalCompositeOperation = "multiply"; g.fillStyle = "#f4e9d6"; g.fillRect(0, 0, 200, 268); faces[k] = c.toDataURL(); }
  return `<span class="t" style="--w:${w}px;margin:0;background-image:url(${faces[k]});background-size:100% 100%"></span>`;
}
/* game.js 給的清單（K.over("acts")）→ 畫的人要的樣子。g＝哪個字，要自己挑哪一組的沒有字、有 tiles；got＝被吃碰胡的那一張 */
export const read = (K, v) => v.list.map(x => ({x, a:x.a || null, g:x.tiles ? null : x.g || x.word, name:x.tiles ? x.tiles.map(k => K.E.KIND_NAME(k)).join(" ") : x.g || x.word, tiles:x.tiles || null, got:v.own ? null : v.what, main:!!x.main, sub:!!x.sub}));
/* 自己面前亮出來的牌和花在哪裡：排得下就排在它們中間，不壓上去 */
function clear(K, y0, y1){
  const T = K.S.tiles, P = K.G && K.G.p.filter(p => p.hand.length && T[p.hand[0]]).sort((a, b) => T[b.hand[0]].p.z - T[a.hand[0]].p.z)[0]; let lo = 0, hi = innerWidth; if(!P) return [lo, hi];
  for(const id of [...P.flowers, ...P.melds.flatMap(m => m.tiles)]){ const t = T[id]; if(!t) continue; const a = K.TB.seatPoint(0, t.p.x - .5, t.p.y, t.p.z), b = K.TB.seatPoint(0, t.p.x + .5, t.p.y, t.p.z); if(a.y < y0 || a.y > y1) continue; if((a.x + b.x) / 2 < innerWidth / 2) lo = Math.max(lo, b.x + 12); else hi = Math.min(hi, a.x - 12); }
  return [lo, hi];
}
/* 桌布在畫面高 y 的地方，左右兩邊在哪 */
function felt(K, y){ let a = 0, b = 15.3; for(let i = 0; i < 18; i++){ const m = (a + b) / 2; if(K.TB.seatPoint(0, 0, 0, m).y < y) a = m; else b = m; } return [K.TB.seatPoint(0, -15.3, 0, a).x, K.TB.seatPoint(0, 15.3, 0, a).x]; }
/* 桌上會被字擋到的東西各在畫面的哪裡：[左, 上, 右, 下] */
function things(K){
  const G = K.G, D = K.D, box = id => { const q = K.TB.tileBox(id), x = q.map(p => p.x), y = q.map(p => p.y); return [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y), id]; }, of = P => [...P.flowers, ...P.melds.flatMap(m => m.tiles)].map(box);
  return {river:(D ? D.river[0] : []).map(box), side:[1, 2, 3].flatMap(r => [...of(G.p[r]), ...G.p[r].river.map(box)]).concat([...document.querySelectorAll("#seats .seat")].slice(1).map(n => n.getBoundingClientRect()).filter(q => q.width).map(q => [q.left, q.top, q.right, q.bottom])), own:of(G.p[0]), wall:G.wall.slice(G.head, G.tail).filter(id => K.S.tiles[id].p.z > 2).map(box)};
}
/* 自己攤在桌上的牌（花、吃碰出去的）裡，x0～x1 這一段壓到的，最高那條邊在哪 */
function shown(K, x0, x1){
  const P = K.G && K.G.p[0], T = K.S.tiles; let y = 1e9; if(!P) return y;
  for(const id of [...P.flowers, ...P.melds.flatMap(m => m.tiles)]){ const t = T[id], s = [-.5, .5].map(d => K.TB.seatPoint(0, t.p.x + d, t.p.y + .42, t.p.z - .67)); if(Math.max(s[0].x, s[1].x) > x0 && Math.min(s[0].x, s[1].x) < x1) y = Math.min(y, s[0].y, s[1].y); } return y;
}
/* 自己手牌最下面那條邊（直拿是兩排，要看下面那排） */
export const foot = K => { const D = K.D, l = D ? D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]) : []; return Math.max(K.TB.handFoot().y, ...l.flatMap(id => K.TB.tileBox(id).map(p => p.y))); };
/* 直拿時左下角那一塊：平常是「你」的名牌，台數那一題是計台牌 */
const corner = () => { const t = document.querySelector(".ta .ta-l"), n = t || document.querySelector(".seat"); return n && {q:n.getBoundingClientRect(), stay:!!t}; };
/* 自己打出去的那一片在畫面上佔到哪裡 */
function river(K){
  const D = K.D, R = {x0:1e9, x1:-1e9, y1:0}; if(!D) return R;
  for(const id of D.river[0]){ const t = K.S.tiles[id]; for(const dx of [-.5, .5]){ const p = K.TB.seatPoint(0, t.p.x + dx, t.p.y + .3, t.p.z + .67); R.x0 = Math.min(R.x0, p.x); R.x1 = Math.max(R.x1, p.x); R.y1 = Math.max(R.y1, p.y); } }
  return R;
}
/* 排開。底對齊、置中，「過」離遠一點；塞不下就整排一起縮。sz(it)→[寬, 高, 跟前一顆至少隔多少, 畫出來的頂比這個高再高多少]
   直拿時排在手牌下面，最高的那一個（通常是被吃碰的大牌，不是字）頂到手牌下緣為止；手牌下面太窄（縮到不到七成）就改排在手牌上面的桌面上
   o.lead＝[寬, 高]：被吃碰胡的那張擺在最左邊（不是按鈕），回傳掛在 .lead。選吃法時不擺：每一組裡那張本來就抬高、亮著，再擺一張會蓋到左家亮出來的牌
   o.edge＝直拿時左右合計至少留多少 */
export function layout(K, L, sz, gap, far, up, o){
  o = o || {}; const w = innerWidth, h = innerHeight, port = K.port, short = h < 520, B = L.map(sz), lead = o.lead && L[0].got !== null && L[0].got !== undefined && !L.some(x => x.tiles) ? o.lead : null, LW = lead ? lead[0] + (port ? 12 : short ? 20 : 34) : 0;
  const G = L.map((it, i) => i ? Math.max(isPass(it) ? far : gap, B[i][2] || 0) : 0), total = () => LW + B.reduce((a, b) => a + b[0], 0) + G.reduce((a, b) => a + b, 0);
  const me = port ? corner() : null, left = me && me.stay ? me.q.right + 8 : 0, wide = left ? w - 12 - left : w - (port ? o.edge || 24 : 60);      /* 計台牌不能蓋：整排只用它右邊那一段 */
  if(port && L.length > 1){ const i = L.findIndex(isPass); if(i > 0) G[i] += Math.min(34, Math.max(0, (left ? wide : w - 32) - total())); }   /* 直拿：有空位就讓「過」再離遠一點 */
  const sum = total(), top = K.TB.handTop(1).y, y0 = K.TB.handBottom().y + 8, tall = Math.max(...B.map(b => b[1])), high = Math.max(lead ? lead[1] : 0, ...B.map(b => b[1] + (b[3] || 0)));
  /* 直拿：k 倍大的時候，排在手牌下面底線在哪。字照原本的地方放就沒碰到手牌的話不動它；碰得到才整排往下讓 */
  const under = port ? foot(K) : 0, below = k => { const a = y0 + tall * k; return under + high * k <= a ? a : under + 4 + high * k; }, kb = Math.min(1, wide / sum, (h - 10 - y0) / tall, (h - 10 - under - 4) / high), R = river(K);
  const ka = port && kb < Math.min(.7, wide / sum) ? Math.min(1, (w - 24) / sum, Math.max(.6, (top - 6 - R.y1) / high)) : 0, over = !port || ka > kb, fit = port ? Math.max(ka, kb) : Math.min(1, wide / sum, top / tall);
  const row = k => { const base = over ? top - (up || 0) - (short ? 5 : port ? 6 : 10) : below(k); let mid = w / 2, floor = 12; if(over){ const [lo, hi] = clear(K, base - tall * k, top + 30); floor = Math.max(floor, lo); const m2 = Math.min(hi - sum * k / 2, Math.max(lo + sum * k / 2, mid)); if(hi - lo >= sum * k && Math.abs(m2 - mid) < w * (port ? .2 : .09)) mid = m2; }
    let x = mid - sum * k / 2; const l = lead && {k, got:L[0].got, x:x + lead[0] * k / 2, y:base - lead[1] * k / 2, w:lead[0] * k, h:lead[1] * k, base}; x += LW * k;
    const P = L.map((it, i) => { x += G[i] * k; const W = B[i][0] * k, H = B[i][1] * k, p = {it, i, k, x:x + W / 2, y:base - H / 2, w:W, h:H, base, top:base - H - (B[i][3] || 0) * k}; x += W; return p; }); P.lead = l; P.over = over; return {P, floor, left:mid - sum * k / 2, base}; };
  if(!over){ const P = row(fit).P, all = [...P, P.lead].filter(Boolean); if(me){ const q = me.q, need = q.right + (left ? 8 : 6) - Math.min(...all.map(p => p.x - p.w / 2)); if(need > 0 && need <= w - (left ? 11 : 12) - Math.max(...all.map(p => p.x + p.w / 2)) && all.some(p => p.base > q.top)) for(const p of all) p.x += need; } return P; }   /* 右邊還有空位就整排往右讓出左下角那一塊 */
  /* 排在桌面上：左右挪、不行再縮，挑擋到東西最少的那一格。不准擋的：桌布外面、自己打出去的牌、左右兩家攤出來的牌和名牌；能不擋就不擋的：自己攤出來的牌、牌牆 */
  const u = h / 900, T = things(K), hit = (p, L) => { const x0 = p.x - p.w / 2, x1 = p.x + p.w / 2, y0 = p.it && p.it.tiles ? p.top : p.base - p.h, y1 = p.base; let n = 0; for(const q of L){ const x = Math.min(x1, q[2]) - Math.max(x0, q[0]), y = Math.min(y1, q[3]) - Math.max(y0, q[1]); if(x > 0 && y > 0) n += Math.min(x, y); } return n; };
  let best = null, most = 1e9; for(let k = fit; k > fit * .64; k -= fit * .06){ const r = row(k), all = [...r.P, r.P.lead].filter(Boolean), [fl, fr] = felt(K, r.base), x0 = Math.min(...all.map(p => p.x - p.w / 2)), x1 = Math.max(...all.map(p => p.x + p.w / 2)), lo = Math.max(12, port ? 0 : fl + 10), hi = Math.min(w - 12, port ? w : fr - 14);
    for(let i = 0; i < 81; i++){ const dx = (i % 2 ? 1 : -1) * Math.ceil(i / 2) * 9 * u; let cost = (1 - k / fit) * 380 + Math.abs(dx) / u * .3 + (Math.max(0, lo - x0 - dx) + Math.max(0, x1 + dx - hi)) / u * 40; if(cost >= most) continue;
      for(const p of all){ const q = {it:p.it, x:p.x + dx, w:p.w + 8 * u, h:p.h * 1.08, top:p.top, base:p.base}; cost += (hit(q, T.river) + hit(q, T.side)) / u * 9 + hit(q, T.wall) / u * (p.it && p.it.tiles || !p.it ? .05 : .16) + hit(p.it && isPass(p.it) ? Object.assign({}, q, {w:p.w * 1.7}) : q, T.own) / u * (p.it && isPass(p.it) ? .5 : 1.2); if(cost >= most) break; }
      if(cost < most){ most = cost; best = [k, dx]; } } }
  const r = row(best[0]); for(const p of [...r.P, r.P.lead]) if(p) p.x += best[1]; r.P.wall = T.wall;
  /* 「過」離得遠，常常排到自己碰出來的牌上面：白牌面配金字、白字都看不清楚，只把它抬到那幾張牌的上緣 */
  for(const p of r.P) if(isPass(p.it)){ const e = Math.min(p.base, shown(K, p.x - p.w / 2, p.x + p.w / 2) + 3); p.y += e - p.base; p.base = e;
    if(port){ const a = p.x - p.w / 2, b = p.x + p.w / 2, q = r.P[p.i - 1]; let lo = q ? q.x + q.w / 2 : 0, x = b; while(x > a + 2 && shown(K, x - 2, x + p.w * .22) < p.base - 4) x -= 2; p.x -= x < b ? Math.min(b - x + 6, Math.max(0, a - lo - p.w * .3)) : 0; } }      /* 右邊緊挨著還有自己的花：往左收一點，中間本來就留了空 */
  return r.P;
}
/* 真的按鈕：看不見的一塊，至少 48，左右吃掉一半的縫 */
export function hits(K, P, on, grow, parent){
  const box = K.add('<div class="ak" role="group" aria-label="吃碰槓胡"></div>', parent), B = P.map((p, i) => {
    const l = i ? Math.min(22, (p.x - p.w / 2 - P[i - 1].x - P[i - 1].w / 2) / 2) : 14, r = i < P.length - 1 ? Math.min(22, (P[i + 1].x - P[i + 1].w / 2 - p.x - p.w / 2) / 2) : 14, W = Math.max(48, p.w + l + r), H = Math.max(48, p.h + (grow || 14)), b = document.createElement("button"); b.setAttribute("aria-label", p.it.name || p.it.g);
    b.style.cssText = `left:${(p.x + (r - l) / 2 - W / 2).toFixed(1)}px;top:${(p.y - H / 2).toFixed(1)}px;width:${W.toFixed(1)}px;height:${H.toFixed(1)}px`; let held = false;
    b.onpointerenter = e => e.pointerType === "mouse" && on.hot(i, true); b.onpointerleave = () => { on.hot(i, false); if(held){ held = false; on.down(i, false); } }; b.onpointerdown = () => { held = true; on.down(i, true); }; b.onpointerup = () => { held = false; }; b.onfocus = () => b.matches(":focus-visible") && on.hot(i, true); b.onblur = () => on.hot(i, false); b.onclick = () => on.press(i); box.append(b); return b; });
  /* 直拿手機：「你」的名牌就在左下角，一排放滿時會疊到，選的時候先收起來 */
  const me = document.querySelector('.seat'), q = me && me.getBoundingClientRect(), hit = K.port && q && !document.querySelector(".ta") && [...P, P.lead].some(p => p && p.x - p.w / 2 < q.right + 4 && p.x + p.w / 2 > q.left && p.base > q.top && p.base - p.h < q.bottom); if(hit) me.style.opacity = 0;
  return {box, B, off(){ if(hit) me.style.opacity = ''; box.style.pointerEvents = "none"; box.remove(); }};
}
/* 一格一格走，停了就不佔資源。f(dt 秒) 回 true＝還在動 */
export function mover(K, f){ let on = false, last = 0; const go = t => { if(K.dead){ on = false; return; } const dt = Math.min(.04, last ? (t - last) / 1000 : .016); last = t; if(f(dt, t)) requestAnimationFrame(go); else { on = false; last = 0; } }; return () => { if(!on){ on = true; last = 0; requestAnimationFrame(go); } }; }
