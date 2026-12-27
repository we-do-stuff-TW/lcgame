/* 表情動作的入口：右下角一顆，點開一小排，點一個就做、收起來。
   兩種長相用 LOOK 切：a 煙玻璃（跟聊天鈕同一種底、細線圖示）、b 毛筆（跟吃碰槓胡同一家：奶白的筆畫直接浮在桌上，底下一道漆墨，沒有框）。
   圖示只有一份：每一筆是幾個點，a 描成等寬的線，b 照下筆重、收筆輕的寬度長成一塊。
   位置每次重算：電腦、手機橫拿在右下角的地板上，直拿在手牌下面那一條；聊天鈕、連莊的旗子、計台牌先到先贏，這顆讓。
   鍵盤只走 Tab 和按鈕自己的 Enter／空白。h k p c Esc 是牌桌的，這裡一個都不聽；滑鼠點完把焦點放掉，不然下一次按 Enter 會變成再做一次、牌打不出去 */
export const LOOK = "b";

/* 24×24。S＝順過去的曲線、L＝折線、C＝圓（圓心、半徑） */
const ICON = {
  self:"C 12 5.8 2.7|S 3.6 5.4 7 10.6 12 12 17 10.6 20.4 5.4|L 12 12 12 16.2|S 7.6 21.4 9 18.4 12 16.2 15 18.4 16.4 21.4",
  slam:"S 7.4 13.4 6.6 9 7.2 4.6 11.8 3.6 16.6 4.4 17.4 9 16.6 13.4 12 14 7.4 13.4|L 10.4 4.6 10.4 8.2|L 13.7 4.6 13.7 8.2|S 7.4 9.8 10.8 9.2 14 10.4|L 2.6 18.6 21.4 18.6|L 3.8 14.6 1.8 12.4|L 20.2 14.6 22.2 12.4|L 4.2 9.4 2.8 6.8|L 19.8 9.4 21.2 6.8",
  finger:"S 8.2 21.4 7.8 18.6 5.4 15.8 5.2 12.4 6.6 10.8 8.4 11.6 8.6 14|S 9.8 13.6 9.8 5 12 2.6 14.2 5 14.2 13.6|S 15.4 14 15.6 11.6 17.4 10.8 18.8 12.4 18.6 15.8 16.2 18.6 15.8 21.4",
  laugh:"C 12 12 9|L 6.6 8.2 9.4 9.9 6.6 11.4|L 17.4 8.2 14.6 9.9 17.4 11.4|S 7 14 12 14.6 17 14|S 7 14 8.6 18 12 19 15.4 18 17 14",
  wail:"C 12 12 9|S 5.6 9.2 7.2 8 9.4 8.8|S 18.4 9.2 16.8 8 14.6 8.8|L 7.3 11.4 7.3 18.4|L 16.7 11.4 16.7 18.4|S 10 17.4 10.2 14.4 12 13.4 13.8 14.4 14 17.4 12 16.8 10 17.4",
  pray:"L 12 3 12 15.6|S 12 3 9.4 6.6 8 12.6 4.8 16.8 7.8 20.8 12 15.6|S 12 3 14.6 6.6 16 12.6 19.2 16.8 16.2 20.8 12 15.6",
  kiss:"S 10.6 20.6 4 14.6 2.8 9.8 5.6 6.8 9 7.4 10.6 10.4|S 10.6 20.6 17.2 14.6 18.4 9.8 15.6 6.8 12.2 7.4 10.6 10.4|S 19.4 7 17.4 4.8 18.4 3 19.6 3.8 20.8 3 21.6 4.8 19.4 7",
  rain:"L 2.8 8 14.6 4.4 16.4 10.2 4.6 13.8 2.8 8|C 9.6 9.1 1.7|L 8 17.2 20 15.4 20.8 20.4 8.8 22.2 8 17.2|L 19 5 20.4 9",
  sleep:"C 9.4 12.6 6.8|S 5.2 11.6 6.6 13 8 11.6|S 10.4 11.6 11.8 13 13.2 11.6|C 18.4 18.4 2.9|L 16.6 2.6 21.4 2.6 16.6 8 21.4 8"
};
const seg = s => s.split("|").map(x => { const [k, ...n] = x.trim().split(/\s+/), v = n.map(Number); return {k, v, p:k === "C" ? [] : v.reduce((a, _, i) => i % 2 ? a : [...a, [v[i], v[i + 1]]], [])}; }), f1 = n => n.toFixed(2);
/* 一筆切成一串點：曲線走 Catmull-Rom，圓從右上起筆、收筆疊過去一點 */
const dots = ({k, v, p}) => {
  const o = []; if(k === "C"){ for(let i = 0; i <= 34; i++){ const a = -1 + i / 34 * 6.55; o.push([v[0] + Math.cos(a) * v[2], v[1] + Math.sin(a) * v[2]]); } return o; }
  if(k === "L"){ for(let i = 0; i < p.length - 1; i++) for(let j = 0; j < 8; j++) o.push([p[i][0] + (p[i + 1][0] - p[i][0]) * j / 8, p[i][1] + (p[i + 1][1] - p[i][1]) * j / 8]); o.push(p[p.length - 1]); return o; }
  for(let i = 0; i < p.length - 1; i++){ const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], d = p[i + 2] || c; for(let j = 0; j < 8; j++){ const t = j / 8, t2 = t * t, t3 = t2 * t; o.push([0, 1].map(n => .5 * (2 * b[n] + (c[n] - a[n]) * t + (2 * a[n] - 5 * b[n] + 4 * c[n] - d[n]) * t2 + (3 * b[n] - a[n] - 3 * c[n] + d[n]) * t3))); } } o.push(p[p.length - 1]); return o;
};
const line = n => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${seg(ICON[n]).map(s => "M" + dots(s).map(q => f1(q[0]) + " " + f1(q[1])).join("L")).join("")}"/></svg>`;
/* 毛筆：每一點往兩旁長出去。下筆頓一下、中間穩、收筆拖尖 */
const ink = (l, w) => { const n = l.length, A = [], B = []; l.forEach((q, i) => { const a = l[Math.max(0, i - 1)], b = l[Math.min(n - 1, i + 1)], d = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = i / (n - 1), h = w * (.62 + .5 * Math.exp(-t * 9) + .12 * Math.sin(t * 9)) * (t > .55 ? 1 - Math.pow((t - .55) / .45, 1.7) * .72 : 1) / 2, x = -(b[1] - a[1]) / d * h, y = (b[0] - a[0]) / d * h; A.push([q[0] + x, q[1] + y]); B.push([q[0] - x, q[1] - y]); }); return "M" + A.concat(B.reverse()).map(q => f1(q[0]) + " " + f1(q[1])).join("L") + "Z"; };
/* 漆墨：跟「過」底下那一道同一種乾刷，十來根筆毛疊起來，頭尾參差。放在字的後面，壁爐、地毯多亮都讀得到 */
const wash = `<svg class="w" viewBox="0 0 60 20" preserveAspectRatio="none" aria-hidden="true"><path d="${Array.from({length:11}, (_, i) => { const a = Math.sin(i * 12.99) * .5 + .5, b = Math.sin(i * 78.23 + 2) * .5 + .5, y = 1.6 + i * 1.66, e = Math.abs(i - 5) * .9; return ink(dots({k:"S", p:[[2 + a * 7 + e, y + .8], [20, y - .4], [40, y + .3], [58 - b * 9 - e, y - .8]]}), 3.1); }).join("")}"/></svg>`;
const brush = n => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${seg(ICON[n]).map(s => ink(dots(s), 2.9)).join("")}"/></svg>`;

export function bar(K, {list, go, cool}){
  const pic = LOOK === "b" ? n => wash + brush(n) : line, skin = LOOK === "b" ? "em-ink" : "em-glass", b = K.add(`<button class="em-go ${skin}" aria-label="動作" aria-expanded="false" hidden>${pic("self")}</button>`), p = K.add(`<div class="em-row ${skin}" role="group" aria-label="動作" hidden>${list.map(([k, n]) => `<button data-k="${k}">${pic(k)}<span>${n}</span></button>`).join("")}</div>`), $ = s => document.querySelector(s), seen = s => { const n = $(s); return !!n && !n.hidden && n.getClientRects().length > 0; }; let on = false, timer = 0;
  const open = v => { if(v === on) return; on = v; b.setAttribute("aria-expanded", v); p.hidden = !v; if(v) place(); };
  /* 哪一塊空著 */
  function place(){
    const T = K.TB, w = innerWidth, h = innerHeight, port = K.port, short = K.short, two = port && seen(".talk"), flag = port && !two && K.bag.right && K.bag.right.px || 0, foot = T.handBottom().y + (port ? 12 : 0), strip = h - foot, low = two && strip < 122;
    /* 跟聊天鈕疊成上下兩顆（有聊天鈕時連莊的旗子站在它們左邊，不用讓）。並排的話聽牌表就被擠掉一截；矮的手機聊天鈕往下讓十點（emote.css 的 em-low）才疊得下 */
    document.body.classList.toggle("em-low", low); const B = {right:flag ? flag + 2 : 14, bottom:two ? low ? 50 : 64 : short ? 8 : 14}; Object.assign(b.style, {right:`calc(${B.right}px + var(--sar))`, bottom:`calc(${B.bottom}px + var(--sab))`});
    document.body.style.setProperty("--em", port ? B.right + (flag ? 50 : 52) + "px" : "0px");
    const free = T.rackLeft().x - 14 - 8, left = port && seen(".ta-l") ? $(".ta-l").getBoundingClientRect().right + 8 : 0, P = {right:14, bottom:B.bottom + (short ? 44 : 48) + 6}, over = h - T.handTop(1).y + 8; let c = 2, cw = 56, ch = short ? 47 : 56, swap = false;
    /* 直拿：手牌跟計台牌之間塞得下就一整排；塞不下（有網址列的瀏覽器）就在計台牌右邊排兩排，右下角這顆先讓給它。再窄就放手牌上面 */
    if(port){ c = 8; cw = Math.min(54, Math.floor((w - 12) / 8)); ch = 52; const q = Math.min(56, Math.floor((w - 4 - left) / 4)); swap = strip < 130 && q >= 44; if(swap){ c = 4; cw = q; ch = 48; P.right = 4; P.bottom = 2; } else{ P.right = (w - cw * 8) / 2; P.bottom = strip >= 130 ? h - foot - ch - 2 : over; } }
    else if(free < c * cw){ c = 4; P.bottom = Math.max(P.bottom, over); }
    p.classList.toggle("swap", swap);
    p.style.cssText = `--c:${c};--cw:${cw}px;--ch:${ch}px;right:calc(${P.right}px + ${port ? "0px" : "var(--sar)"});bottom:calc(${P.bottom.toFixed(0)}px + var(--sab));transform-origin:${swap ? "90% 90%" : port ? "88% 120%" : "85% 108%"}`;
  }
  const rest = e => { if(e.detail && e.currentTarget.blur) e.currentTarget.blur(); };
  K.listen(b, "click", e => { open(!on); rest(e); });
  for(const x of p.children) K.listen(x, "click", e => { const key = !e.detail; open(false); if(key) b.focus({preventScroll:true}); else rest(e); if(!go(x.dataset.k)) return; b.classList.add("cool"); clearTimeout(timer); timer = K.later(cool, () => b.classList.remove("cool")); });
  /* 點別的地方就收。點到的那一下照樣算數：打牌不用先關這個 */
  K.listen(window, "pointerdown", e => { if(on && !e.target.closest(".em-row,.em-go")) open(false); }, true);
  /* 吃碰的字出來時直拿手機兩個搶同一條：這顆先不見（emote.css），開著的那一排也收掉 */
  K.hear("ask", v => { if(!v.own) open(false); }); K.hear("size seats restore room dealt turn", () => { if(!b.hidden) place(); }); K.on(() => { document.body.style.removeProperty("--em"); document.body.classList.remove("em-low"); });
  /* 聊天鈕自己會來會走（打開聊天就不見、收起來又回來），跟牌局的事件無關：盯著它，不然它回來的時候兩顆疊在一起 */
  const talk = $(".talk"); if(talk){ const o = new MutationObserver(() => { if(!b.hidden) place(); }); o.observe(talk, {attributes:true, attributeFilter:["hidden"]}); K.on(() => o.disconnect()); }
  /* 連莊的旗子擺好、收掉的時候會叫計台牌重排（show_lian.js 的 fit），這顆跟著重排。計台牌走完取景還會再量一次，等它 */
  let tied = false; const tie = () => { const f = K.bag.refit; if(tied || !f) return; tied = true; K.bag.refit = () => { f(); place(); K.later(760, place); }; };
  return {set(v){ b.hidden = !v; if(!v){ open(false); return; } tie(); place(); K.later(900, place); }};
}
