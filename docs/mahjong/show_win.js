/* 結算頁列出四家的牌：贏的那家照原本的大，底下三排是另外三家，每排是名字、輸贏、手牌、亮出來的、花、聽哪幾張。流局列四排。
   牌是真的（hands[r].sure）才畫：連線時伺服器還沒更新的話，別家手上是假的編號，那一排就只有名字和輸贏；三家都不真就照原本的四格 */
import { drawFace } from "./faces.js";
import { KIND_NAME, kindOf, tally } from "./engine.js";

const CSS = `
.res:has(.w4){gap:20px;background:radial-gradient(90% 88% at 50% 48%,rgb(7 10 8/.965) 52%,rgb(8 8 7/.86))}
.res:has(.w4) .rh{--w:clamp(23px,3.3vw,42px)}
.res:has(.w4) .pay{display:none}
.res:has(.w4) .tai{gap:12px 40px}
.res:has(.w4) .tot b,.wd{font-variation-settings:"opsz" 11}
.wd{font:700 30px/1 "Bodoni Moda",serif;color:var(--good);font-variant-numeric:lining-nums tabular-nums;margin-left:14px}
.wd s{text-decoration:none;font:600 .74em/1 "Archivo",sans-serif;margin-right:.06em;vertical-align:.07em}
.w4{list-style:none;margin:2px 0 0;padding:0;display:grid;width:min(1060px,100%)}
.w4>li{display:grid;grid-template-columns:128px auto 1fr;align-items:center;gap:0 26px;min-height:66px;padding:9px 6px;border-top:1px solid var(--hair);animation:row .4s var(--e-std) both;animation-delay:var(--d)}
.w4 .who{display:grid;grid-template-columns:1fr auto;align-items:baseline;gap:2px 8px}.w4 .who span{font-size:15px;font-weight:600}.w4 .who b{justify-self:end;font:500 19px/1.1 var(--mono);font-variant-numeric:tabular-nums;color:var(--ink-2)}.w4 .who b.neg{color:var(--bad)}.w4 .who b.pos{color:var(--good)}.w4 .who i{grid-column:2;justify-self:end;font:400 13px/1 var(--mono);color:var(--ink-3)}
.w4 .who span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.w4 .who em{grid-column:1;grid-row:2;font-style:normal;font-size:13px;line-height:1;color:var(--bad);white-space:nowrap}.w4 .who em.more{grid-column:1/3;grid-row:3;color:var(--ink-2);margin-top:3px}
.w4 .cards{display:flex;flex-wrap:wrap;gap:6px 11px;--w:28px}.w4 .cards div{display:flex;gap:1.5px}.w4 .op{--w:24px;align-self:end}.w4 .fl{--w:19px;align-self:end}
.w4 .hear{display:flex;align-items:center;gap:6px;justify-self:start}.w4 .hear em{font:700 19px/1 var(--serif);font-style:normal;color:var(--brass);margin-right:2px}.w4 .hear .t{--w:28px;outline:1.5px solid var(--brass);outline-offset:1.5px;margin-inline:2px}
/* 小手機橫拿（667 寬）走下面矮螢幕那一段。兩段同時成立的話，「下一局」會同時釘上緣和下緣，跑到右邊中間 */
@media (max-width:760px) and (min-height:521px){
  .res:has(.w4){gap:10px;padding-inline:16px;padding-block:calc(12px + var(--sat)) calc(12px + var(--sab))}.res:has(.w4) .tai ol{grid-template-columns:1fr 1fr;gap:0 30px}.res:has(.w4) h2{font-size:24px}.res:has(.w4) .rh{--w:29px;gap:9px 9px}.res:has(.w4) .rh .op{--w:25px}.res:has(.w4) .rh .fl{--w:20px}.res:has(.w4) .tot b{font-size:62px}.res:has(.w4) .tai li,.res:has(.w4) .tai li b{font-size:15px;line-height:1.6}
  .w4>li{grid-template-columns:1fr auto;gap:8px 10px;min-height:0;padding:9px 0 10px}.w4 .who{display:flex;align-items:baseline;gap:9px}.w4 .who em{order:3}.w4 .cards{grid-column:1/3;grid-row:2;--w:27px;gap:6px 7px}.w4 .cards div{gap:1px}.w4 .op,.w4 .fl{--w:26px}
  /* 十幾張的手牌拆成兩排，一張才放得到看得清楚的大小 */
  .w4 .cards .long{display:grid;grid-template-columns:repeat(var(--half),var(--w));gap:4px 1px}
  /* 矮手機一頁放不下：「下一局」留在畫面底，不必每一局都先捲到底。鈕底下墊整條寬的深色，正要捲上來的那一排淡進去，不會露半排牌在鈕的兩旁 */
  .res:has(.w4) .go{position:sticky;bottom:calc(-12px - var(--sab));z-index:1;margin:-18px -16px calc(-12px - var(--sab));padding:30px 16px calc(12px + var(--sab));align-self:stretch;justify-content:center;pointer-events:none;background:linear-gradient(transparent,rgb(7 10 8/.97) 28px)}.res:has(.w4) .go>*{pointer-events:auto}
  .w4 .who{grid-area:1/1}.w4 .hear{grid-area:1/2}.w4 .hear .t{--w:20px}.w4 .hear em{font-size:16px}
}
@media (max-height:520px){
  .res:has(.w4){gap:7px;padding-block:10px;justify-content:flex-start}.res:has(.w4) .rh{--w:24px}.res:has(.w4) .rh .op{--w:20px}.res:has(.w4) .rh .fl{--w:16px}.res:has(.w4) .tai li,.res:has(.w4) .tai li b{font-size:13.5px;line-height:1.45}.res:has(.w4) .tot b{font-size:44px}
  .w4>li{grid-template-columns:104px auto 1fr;min-height:36px;padding:4px 2px}.w4 .cards{--w:19px;gap:4px 8px}.w4 .op{--w:17px}.w4 .fl{--w:14px}.w4 .who b{font-size:15px}.w4 .who span{font-size:13.5px}.w4 .who i{display:none}.w4 .who em,.w4 .who em.more{display:none}.w4 .hear .t{--w:19px}.w4 .hear em{font-size:15px}
  .res:has(.w4) .go{position:fixed;right:calc(14px + var(--sar));top:12px}
}
/* 小手機橫拿：胡的那一排牌寬到右上角，往下讓開「下一局」 */
@media (max-height:520px) and (max-width:760px){.res:has(.w4) .rh{margin-top:26px}}
`;
const num = n => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US"), sign = n => (n > 0 ? "+" : "") + num(n), tone = n => n > 0 ? "pos" : n < 0 ? "neg" : "";
/* Bodoni 的加減號細到看不見（−200 會被讀成 200），符號換一套字 */
const signed = n => (n ? `<s>${n > 0 ? "+" : "−"}</s>` : "") + Math.abs(n).toLocaleString("en-US");
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));      /* 名字是別人給的字 */
/* 平面小牌：跟 game.js 的 mini 同一種畫法，每種只畫一次 */
const pics = {}, tile = k => { if(!pics[k]){ const c = document.createElement("canvas"); c.width = 150; c.height = 201; const g = c.getContext("2d", {willReadFrequently:true} /* 畫完馬上要讀回來：放在顯示卡上的話，得等它把手上那幾格畫完才拿得到，整頁停住 */); g.scale(1.5, 1.5); g.translate(6, 7.5); g.scale(.88, .888); drawFace(g, k); pics[k] = c.toDataURL(); } return `<span class="t" role="img" aria-label="${KIND_NAME(k)}" style="background-image:url(${pics[k]});background-size:100% 100%"></span>`; };
const set = (ids, cls) => ids.length ? `<div class="${cls || (ids.length > 12 ? "long" : "")}" style="--half:${Math.ceil(ids.length / 2)}">${ids.map(id => tile(kindOf(id))).join("")}</div>` : "";

export default K => {
  K.css(CSS); let now = null;
  /* 大螢幕：整份結算照視窗高度放大（一般筆電與手機維持原大小） */
  const fit = () => {
    if(!now || !now.isConnected) return; const box = now.parentNode, parts = [...box.children].filter(e => e.getClientRects().length); for(const e of parts) e.style.zoom = ""; if(innerWidth < 1300 || innerHeight < 1000) return;
    const r = parts.map(e => e.getBoundingClientRect()), h = Math.max(...r.map(q => q.bottom)) - Math.min(...r.map(q => q.top)), z = Math.min((innerHeight - 90) / h, innerWidth * .9 / 1060, 2); if(z > 1) for(const e of parts) e.style.zoom = z.toFixed(3);
  };
  K.hear("settle", ({box, wins, delta, scores, names, hands}) => {
    const w = wins[0], rows = w ? [1, 2, 3].map(i => (w.seat + i) % 4) : [0, 1, 2, 3], go = box.querySelector(".go"); if(!go || !rows.some(r => r && hands[r].sure)) return;
    const N = w ? tally(w) : null, gap = N ? Math.min(110, 660 / N.list.length) : 0, t = N ? 520 + N.list.length * gap : 200, more = new Map(N ? N.extra.filter(x => x.list.length).map(x => [x.seat, x.list]) : []), won = r => wins.some(x => x.seat === r);
    if(w) box.querySelector(".tot").insertAdjacentHTML("beforeend", `<span class="wd">${signed(delta[w.seat])}</span>`);
    const li = rows.map((r, i) => { const h = hands[r], got = h.got !== null ? set([h.got]) : "";
      return `<li style="--d:${t + i * 90}ms"><div class="who"><span>${esc(names[r])}</span><b class="${tone(delta[r])}">${sign(delta[r])}</b>${won(r) ? "" : wins.some(x => !x.self && x.from === r) ? "<em>放槍</em>" : ""}<i>${num(scores[r])}</i>${more.has(r) ? `<em class="more">${more.get(r).map(x => `${esc(x[0])}加 ${x[1]} 台`).join("、")}</em>` : ""}</div>
        <div class="cards">${h.sure ? set(h.hand) + got + h.melds.map(m => set(m, "op")).join("") + set(h.flowers, "fl") : ""}</div>${h.sure && h.waits.length ? `<div class="hear"><em>聽</em>${h.waits.map(tile).join("")}</div>` : ""}</li>`; }).join("");
    go.insertAdjacentHTML("beforebegin", `<ol class="w4">${li}</ol>`); now = go.previousSibling; box.scrollTop = 0; fit();
  });
  K.hear("size", fit); K.on(() => { if(now) now.remove(); });
};
