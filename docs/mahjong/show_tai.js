/* 現在有幾台：手邊擺一座翻牌的計台牌，名牌就是它的底座；聽牌的時候旁邊多一塊，每一張聽的還剩幾張、放槍自摸各幾台。
   點一下計台牌看是哪幾台。數字全部從引擎算台那一份來（tai_now.js）。
   照畫面上的牌算（TB.view），不照引擎：引擎一步就走完了，牌還在飛，台數不能先跳。
   不是每一格都算：牌局有動靜、選的牌換了才看一陣子 */
import { reduced } from "./show_kit.js";
import { kindOf } from "./engine.js";
import { mini, foot } from "./act_lay.js";
import { now } from "./tai_now.js";
import { head, talk } from "./lian_stand.js";

const CSS = `
body:has(.ta:not(.off)) .seats .seat:first-child{visibility:hidden!important}
.ta{--h:112px;position:fixed;left:14px;z-index:19;display:flex;align-items:flex-end;gap:8px;transition:opacity .2s var(--e-std);pointer-events:none}
/* 外框直拿時橫跨整個下緣，它自己不准接手指，不然聊天字幕和聊天鈕都按不到（12-27 踩過） */
body:not(.typing):not(:has(.res:not([hidden]))) .ta:not(.off) :is(.ta-c,.ta-p){pointer-events:auto}
.ta.off,body.typing .ta,body:has(.res:not([hidden])) .ta{opacity:0}   /* typing＝手機正在打字：打字框就在它的位置上 */
.ta-l{display:grid;justify-items:center;flex:none}
.ta-c{position:relative;display:block;width:calc(var(--h)*1.36);height:var(--h);perspective:calc(var(--h)*5);transition:scale .18s var(--e-out)}
.ta-c:active{scale:.97;transition-duration:.07s}.ta-c:focus-visible{border-radius:calc(var(--h)*.12)}
.ta-c::after{content:"";position:absolute;inset:0;background:#0a0806;border-radius:calc(var(--h)*.12);box-shadow:0 1px 2px rgb(0 0 0/.5),0 14px 30px rgb(0 0 0/.42);z-index:-1}
.ta-c i{position:absolute;left:0;right:0;height:calc(50% - .75px);overflow:hidden;font-style:normal;backface-visibility:hidden}
.ta-c .u{top:0;border-radius:calc(var(--h)*.12) calc(var(--h)*.12) 0 0;background:linear-gradient(#2c241b,#1d1711);box-shadow:inset 0 1px 0 rgb(255 226 170/.2);transform-origin:50% 100%}
.ta-c .d{bottom:0;border-radius:0 0 calc(var(--h)*.12) calc(var(--h)*.12);background:linear-gradient(#262018,#17120d);box-shadow:inset 0 1px 0 rgb(255 226 170/.09);transform-origin:50% 0}
.ta-c i>span{position:absolute;left:0;right:0;height:var(--h);display:flex;align-items:baseline;justify-content:center;gap:calc(var(--h)*.05);color:var(--brass)}
.ta-c .u>span{top:0}.ta-c .d>span{bottom:0}
.ta-c b{font:700 calc(var(--h)*.86)/calc(var(--h)*1.03) "Bodoni Moda",Georgia,serif;font-variant-numeric:lining-nums tabular-nums;letter-spacing:-.02em}
.ta-c em{font:700 max(15px,calc(var(--h)*.2))/1 var(--serif);font-style:normal;color:var(--ink)}
.ta-c .n2 b{font-size:calc(var(--h)*.76)}
/* 軸：兩顆銅栓 */
.ta-c u{position:absolute;top:calc(50% - var(--h)*.075);width:calc(var(--h)*.055);height:calc(var(--h)*.15);border-radius:3px;background:linear-gradient(90deg,#8d6a2c,#f0d08a 45%,#8a662a);box-shadow:0 1px 2px rgb(0 0 0/.6)}
.ta-c u:nth-of-type(1){left:calc(var(--h)*-.028)}.ta-c u:nth-of-type(2){right:calc(var(--h)*-.028)}
/* 底座：跟牌尺同一塊胡桃木 */
.ta-b{display:flex;align-items:center;justify-content:center;gap:8px;min-width:calc(var(--h)*1.52);height:30px;margin-top:3px;padding:0 12px;border-radius:7px;background:linear-gradient(#6b4526,#3d2413 62%,#2b190c);box-shadow:inset 0 1px 0 rgb(255 214 160/.32),0 8px 18px rgb(0 0 0/.42);white-space:nowrap}
.ta-b b{min-width:0;overflow:hidden;text-overflow:ellipsis;font-weight:600;font-size:14px}.ta-b i{flex:none;font:500 13px/1 var(--mono);font-variant-numeric:tabular-nums;color:var(--ink)}
.ta-b.on b{color:var(--brass)}.ta-b.on::before{content:"";width:6px;height:6px;border-radius:9px;background:var(--brass)}
.ta-p{width:max-content;white-space:nowrap;padding:12px 18px 13px;border-radius:16px;background:rgb(20 17 13/.93);box-shadow:0 14px 34px rgb(0 0 0/.42);transform-origin:0 100%;animation:ta-in .22s var(--e-out) both}
@keyframes ta-in{from{opacity:0;transform:translateX(-10px) scale(.97)}}
.ta-p[hidden]{display:none}
.ta-p ul{list-style:none;margin:0;padding:0;display:grid;gap:1px 26px;min-width:124px}
.ta-p li{display:flex;align-items:baseline;justify-content:space-between;gap:22px;white-space:nowrap;font:700 16px/27px var(--serif);letter-spacing:.02em}
.ta-p li b{font:600 17px/27px var(--mono);color:var(--brass);font-variant-numeric:tabular-nums;letter-spacing:0}
.ta-p .m{margin-top:7px;padding-top:7px;border-top:1px solid var(--hair)}.ta-p ul:empty{display:none}.ta-p>ul:empty:first-child+.m{margin-top:0;padding-top:0;border:0}.ta-p .m li{color:var(--ink-2)}.ta-p .m li b{color:var(--ink-2)}
.ta-w{display:grid;grid-template-columns:auto auto auto auto;align-items:center;gap:9px 11px;justify-items:center}.ta[data-m=mac] .ta-p{padding-inline:14px}.ta[data-m=mac] .ta-p:has(.ta-w){padding-inline:12px}
.ta-w span:not(.t){font-size:13px;line-height:16px;color:var(--ink-2)}
.ta-w b{font:700 27px/1 "Bodoni Moda",serif;color:var(--brass);font-variant-numeric:lining-nums tabular-nums}.ta-w b.r{color:var(--ink);font:500 16px/1 var(--mono)}
.ta-w .no{opacity:.4}
.ta-w+ul{margin-top:11px;padding-top:9px;border-top:1px solid var(--hair)}
/* 桌邊沒有人、十六張鋪到最左邊：左邊擠不下，橫躺到手牌下面那一條 */
.ta.thin .ta-l{display:flex;align-items:center;gap:8px}.ta.thin .ta-b{min-width:0;margin:0}
.ta[data-m=land]{left:calc(8px + var(--sal))}
.ta[data-m=land] .ta-b{height:24px;min-width:calc(var(--h)*1.52);max-width:calc(var(--h)*1.52 + 26px);padding:0 8px;gap:6px}
.ta.up .ta-p{position:absolute;left:0;bottom:calc(100% + 8px);padding:9px 14px 10px;overflow-y:auto;scrollbar-width:none}.ta-w.two{grid-template-columns:repeat(8,auto)}.ta-w.two>div>:first-child{margin-left:6px}
.ta-w .h2{display:none}.ta-w.two .h2{display:block}
/* 手機橫拿：左家就坐在這塊旁邊，原本的大小會蓋掉他半張臉、蓋住他的名牌。要不要縮、牌再小多少（--tw）由下面的 nest 量了才決定 */
.ta.tight .ta-p{padding:6px 8px 7px}.ta.tight .ta-w{gap:4px 5px}.ta.tight .ta-w .t{--w:var(--tw,21px)!important}.ta.tight .ta-w span:not(.t){font-size:12px;line-height:14px}.ta.tight .ta-w b{font-size:19px}.ta.tight .ta-w b.r{font-size:14px}.ta.tight .ta-p ul{min-width:96px}.ta.tight .ta-p li{font-size:14px;line-height:22px;gap:14px}.ta.tight .ta-p li b{font-size:15px;line-height:22px}.ta.tight .ta-p .m{margin-top:4px;padding-top:4px}
.ta.up.flip .ta-p{left:auto;right:0;transform-origin:100% 100%}
/* 右邊讓給誰：--chat＝連線時右下角的聊天鈕（chat.css），--flag＝我自己連莊的旗子 */
.ta[data-m=ph]{left:12px;right:max(12px,var(--chat,0px),var(--flag,0px));gap:12px;align-items:center}
.ta[data-m=ph] .ta-l{display:flex;gap:12px;align-items:center}
.ta[data-m=ph] .ta-b{display:grid;justify-items:start;gap:3px;min-width:0;height:auto;margin:0;padding:8px 11px 9px}.ta[data-m=ph] .ta-b.on::before{display:none}.ta[data-m=ph] .ta-b b{max-width:84px;overflow:hidden;text-overflow:ellipsis}
.ta[data-m=ph] .ta-p{flex:1;width:auto;min-width:0;min-height:var(--h);display:flex;flex-direction:column;justify-content:center;gap:7px;padding:8px 14px}
.ta[data-m=ph].open .ta-b{display:none}
.ta[data-m=ph] .ta-p ul{display:flex;flex-wrap:wrap;gap:0 16px;margin:0;padding:0;border:0}.ta[data-m=ph] .ta-p li{gap:6px;font-size:15px;line-height:24px}.ta[data-m=ph] .ta-p li b{font-size:16px;line-height:24px}
.ta[data-m=ph] .ta-w{display:flex;gap:16px;flex-wrap:nowrap;justify-content:flex-start}
.ta-w div{display:contents}
.ta[data-m=ph] .ta-w>.h{display:none}.ta[data-m=ph] .ta-w div{display:grid;grid-template-columns:auto auto auto;grid-template-rows:repeat(3,18px);gap:0 7px;align-items:center;justify-items:start}
.ta[data-m=ph] .ta-w .t{grid-row:1/4;--w:40px!important}.ta[data-m=ph] .ta-w b{font-size:20px}.ta[data-m=ph] .ta-w b.r{font-size:15px}
.ta-w s{display:none}.ta[data-m=ph] .ta-w s{display:block;text-decoration:none;font-size:13px;line-height:18px;color:var(--ink-2)}.ta[data-m=ph] .ta-p:has(.ta-w){padding-block:6px}
.ta[data-m=ph] .ta-p{overflow:auto;scrollbar-width:none}.ta[data-m=ph] .ta-p::-webkit-scrollbar{display:none}
/* 有聊天鈕的時候窄了 54：牌縮一點，聽兩張還放得下，更多張自己往左滑 */
body:has(.talk:not([hidden])) .ta[data-m=ph]:not(.slim) .ta-p{padding-inline:11px}body:has(.talk:not([hidden])) .ta[data-m=ph]:not(.slim) .ta-w{gap:11px}body:has(.talk:not([hidden])) .ta[data-m=ph]:not(.slim) .ta-w div{column-gap:5px}body:has(.talk:not([hidden])) .ta[data-m=ph]:not(.slim) .ta-w .t{--w:33px!important}
/* 旗子也站在右下角：字幕先收著，不壓在旗面上（沒看的句數鈕上有） */
body:has(.ta.flag[data-m=ph]:not(.off)) .talk .lines{display:none}
/* 在選吃碰胡：那一排字要用計台牌右邊的空地 */
body:has(.ak-kb.on) .ta[data-m=ph] .ta-p{display:none}
/* 手牌下面只剩一條縫的矮手機：整排壓成一條 */
.ta.slim{left:8px;right:max(8px,var(--chat,0px),var(--flag,0px));gap:8px}.ta.slim .ta-l{gap:10px}.ta.slim .ta-b{display:flex;align-items:baseline;gap:6px}
.ta.slim .ta-p{height:var(--h);flex-direction:row;align-items:center;justify-content:flex-start;gap:12px;padding:0 9px;border-radius:9px}.ta.slim .ta-p:has(.ta-w){padding-block:0}
.ta.slim .ta-p ul{flex:none;flex-wrap:nowrap;gap:0 12px}.ta.slim .ta-w{gap:9px}.ta.slim .ta-w div{display:flex;flex:none;gap:2px}.ta.slim .ta-w .t{--w:19px!important;margin-right:3px}.ta.slim .ta-w b+s{margin-left:4px}.ta.slim .ta-w b{font-size:18px}.ta.slim .ta-w b.r{font-size:14px}
`;
const tile = (k, w) => mini(k, w).replace('class="t"', 'class="t" role="img"');
const mode = K => K.port ? "ph" : K.short ? "land" : "mac";

/* 桌上現在的樣子。還沒拿滿十六張、正在換手（少一張多一張）的那一下不算 */
function look(K){
  const D = K.D, G = K.G; if(!D || !G || G.phase === "over") return null; const P0 = G.p[0], drew = D.drawn[0], hand = D.hand[0].concat(drew === null ? [] : [drew]), M = D.melds[0]; if(hand.length % 3 === 0 || hand.length + M.length * 3 < 16) return null;
  /* 亮出來的是哪一種：引擎那邊張數對得上就照它的（明槓、暗槓看牌分不出來），還沒走到就從牌自己看 */
  const type = (t, i) => { const m = P0.melds[i]; return m && m.tiles.length === t.length ? m.t : t.length === 4 ? "kong" : kindOf(t[0]) === kindOf(t[1]) ? "pong" : "chi"; };
  const p = G.p.slice(); p[0] = {hand, drew, melds:M.map((t, i) => ({t:type(t, i), tiles:t})), flowers:D.flowers[0], river:P0.river, pass:P0.pass};
  const own = !!(K.mine && K.mine.own) && hand.length % 3 === 2, id = own ? K.MJ.pick : null, pick = id !== null && id !== undefined && hand.includes(id) ? kindOf(id) : null;
  return {G:{p, dealer:G.dealer, round:G.round, streak:G.streak}, pick, key:[hand.join(), p[0].melds.map(m => m.t + m.tiles.length).join(), D.flowers[0].length, G.p.reduce((a, P) => a + P.river.length + P.melds.length * 9, 0), pick, G.dealer, G.streak, G.round, K.MJ.pref.hint].join("|"), size:M.length + D.flowers[0].length};
}
/* 有變就叫 f({N, W, gain})：N＝現在有的、W＝聽的牌（沒聽是 null；選著一張時＝打掉它之後）、gain＝這次多出來的那幾項。
   碰出去、補花的牌要等它落到桌上才加（hold）。回傳的那支＝有動靜了，看一陣子 */
function track(K, f){
  let key = "", last = null, hold = 0, size = -1, until = 0, off = null, on = null;
  const step = (s, t) => {
    if(t > until && !hold){ off(); off = null; return false; } if(t < hold) return false;
    /* 同一局（每次發牌、重擺，牌桌都換一份新的 D）張數一時對不上（補花：花出去了、補的牌還沒來）：照上一次的留著。收掉的話計台牌會不見又冒出來，閃一下 */
    const L = look(K); if(!L){ if(last && K.D && K.D === on && K.G && K.G.phase !== "over") return false; if(key !== "x"){ key = "x"; last = null; size = -1; hold = 0; f(null); } return false; } if(L.key === key) return false;
    const N = now(L.G, 0), was = last; if(was && L.size > size && size >= 0 && N.sum > was.sum && !hold){ hold = t + 440; return false; }
    hold = 0; on = K.D; key = L.key; size = L.size; const v = n => { const x = was && was.list.find(y => y.n === n); return x ? x.v : 0; };
    last = N; f({N, W:!K.MJ.pref.hint ? null : L.pick === null ? N.ting : now(L.G, 0, {drop:L.pick}).ting, gain:was ? N.list.filter(x => x.v > v(x.n)) : []}); return false;
  };
  return () => { until = performance.now() + 2600; if(!off) off = K.tick(step); };
}
/* 這一台是哪幾張給的：那幾張亮一下 */
function shine(K, items){ const ids = [...new Set(items.flatMap(x => x.ids))]; for(const id of ids) K.tile(id).wglow = 1; K.wake(); K.later(820, () => { for(const id of ids) if(K.tile(id).wglow === 1) K.tile(id).wglow = 0; K.wake(); }); }

const leaf = n => `<span class="${n > 9 ? "n2" : ""}"><b>${n}</b><em>台</em></span>`;

export default K => {
  K.css(CSS);
  const box = K.add(`<div class="ta off"><div class="ta-l"><button class="ta-c" aria-expanded="false"><i class="u"></i><i class="d"></i><u></u><u></u></button><div class="ta-b"><b>你</b><i>0</i></div></div><div class="ta-p" hidden></div></div>`), card = box.querySelector(".ta-c"), [U, D] = card.querySelectorAll("i"), pan = box.querySelector(".ta-p"), base = box.querySelector(".ta-b"), me = document.querySelector(".seat");
  let n = null, open = false, S = null, seen = "", room = 999;
  const set = v => { U.innerHTML = D.innerHTML = leaf(v); };
  /* 翻一片：舊的上半片往下掉，掉過軸就是新的下半片 */
  function flip(v){
    if(reduced || n === null){ n = v; return set(v); } const old = n; n = v; for(const x of card.querySelectorAll(".mv")) x.remove();
    const a = U.cloneNode(true), b = D.cloneNode(true); a.classList.add("mv"); b.classList.add("mv"); a.innerHTML = leaf(old); b.innerHTML = leaf(v); U.innerHTML = leaf(v); D.innerHTML = leaf(old); D.after(a, b);
    const p = a.animate([{transform:"rotateX(0)", filter:"brightness(1)"}, {transform:"rotateX(-90deg)", filter:"brightness(.5)"}], {duration:190, easing:"cubic-bezier(.5,0,.9,.6)", fill:"both"}); b.animate([{transform:"rotateX(90deg)", filter:"brightness(1.9)"}, {transform:"rotateX(0)", filter:"brightness(1)"}], {duration:300, delay:190, easing:"cubic-bezier(.16,1,.3,1)", fill:"both"}).onfinish = () => { D.innerHTML = leaf(v); a.remove(); b.remove(); }; void p;
    K.SND.sfx.stand({}); K.later(190, () => K.SND.sfx.place({gain:.7}));
  }
  const row = x => `<li><span>${x.n}</span><b>${x.p || ""}${x.v}</b></li>`;
  function paint(){
    if(!S) return; const W = S.W && S.W.length ? S.W : null; const up = box.dataset.m !== "ph", two = box.dataset.m === "mac" && W && W.length > 7, cap = c => ["聽", "剩", "放槍", "自摸"].map(x => `<span class="${c}">${x}</span>`).join("");      /* 聽很多張：排成兩欄，不然會頂到最上面那一列。橫拿的幾欄由 nest 排 */
    let w = W ? `<div class="ta-w${two ? " two" : ""}">${cap("h")}${up ? cap("h h2") : ""}${W.map(t => `<div class="${t.left ? "" : "no"}">${tile(t.k, 31)}<s>剩</s><b class="r">${t.left}</b><s>放槍</s><b>${t.ron.tai}</b><s>自摸</s><b>${t.zimo.tai}</b></div>`).join("")}</div>` : "";
    if(open && W && (up || room < 124)) w = "";      /* 電腦和橫拿這塊只能往上長：聽牌表和明細疊在一起會頂到左家身上、蓋住返回；矮手機會蓋到手牌。點開時只換成明細 */
    const d = open ? `<ul>${S.N.list.map(row).join("")}</ul>${S.N.more.length ? `<ul class="m">${S.N.more.map(x => row({n:x.n, v:x.v, p:"+"})).join("")}</ul>` : ""}` : "", html = w + d;
    if(html === seen) return; const was = seen; seen = html; pan.innerHTML = html; pan.hidden = !html; box.classList.toggle("open", !!html); if(html && was) pan.style.animation = "none"; else pan.style.animation = "";
    fit(); card.setAttribute("aria-expanded", open); card.setAttribute("aria-label", `現在 ${S.N.sum} 台`);
  }
  /* 電腦上計台牌壓著螢幕下緣，離手牌遠一點、往畫面左邊站：牌架左邊空多少就讓多少（寬螢幕留四分之一左右的邊，窄的就貼到最左）。
     左右只能照牌架算：照手牌的左緣算的話，每碰一次手牌就短一截，計台牌會跟著往右跳 31px。
     明細和聽牌表一律往上長（右邊是手牌和左家吃碰出去的牌）；左邊放得下就靠右對齊往左長，放不下就靠左對齊 */
  function dock(){
    const T = K.TB; if(box.dataset.m !== "mac" || !K.D) return;
    const slot = (T.handTop(1).x - T.handTop(0).x) / 4, edge = T.handFoot().x - slot / 2, thin = (edge - 30) / 1.52 < 58, h = thin ? Math.max(36, Math.min(60, innerHeight - T.handFoot().y - 16)) : Math.max(58, Math.min(104, (edge - 30) / 1.52)), w = h * 1.52, x = thin ? 14 : Math.max(14, (T.rackLeft().x - w) * .26);
    box.style.setProperty("--h", h + "px"); box.style.left = x + "px"; box.style.bottom = thin ? "calc(8px + var(--sab))" : "calc(14px + var(--sab))"; box.classList.add("up"); box.classList.toggle("thin", thin); fit();
  }
  /* 手機橫拿：左家的人、他的名牌、這一塊擠在同一個角落（電腦和平板平常不擠，照原本的地方擺；聽很多種、或他名字長，真的碰到名牌了才走這裡）。名牌多寬看他叫什麼、輸多少，瀏海讓掉多少也各家不同，所以量他們現在真的在哪再排，不看螢幕多寬（以前寫死 760 以下才縮小，844 的手機就蓋住他的名字）。
     先試原本的大小、再試縮小的，都站在計台牌上面；名牌擋在上頭就塞在它底下，塞不下才整塊抬到名牌上面去（名牌不動，跟著它跳來跳去更亂）。還是太高就把牌再縮一點，再不行才排兩欄。
     左上角的聊天也不蓋：先整塊待在它下面，擠不下就只讓開那顆鈕、蓋住旁邊那兩行字，排兩欄（會蓋住左家的臉）還是擠不下才蓋鈕。點開來看的明細是自己要看的、再點一下就收：抬上去會看不完的話，照原本的地方放 */
  const his = document.querySelectorAll("#seats .seat")[3];
  function nest(){
    const T = K.TB, B = box.getBoundingClientRect(), base = B.top - 8, list = pan.querySelector(".ta-w"), q = his.getBoundingClientRect(), tag = q.width && !box.classList.contains("off") ? {x:q.left - 4 - (his.classList.contains("on") ? 0 : 13) /* 輪到他的時候前面多一顆點，先算進去，不然這一塊會跟著他的回合上上下下 */, y:q.top - 5, end:q.bottom + 5} : null, [h0, h1] = head(K, 3, K.bag.people && K.bag.people[3]), key = talk(), hand = T.handFoot().x - (T.handTop(1).x - T.handTop(0).x) / 8 - 4;
    const set = (tight, two, tw) => { box.classList.toggle("tight", tight); if(list) list.classList.toggle("two", two); tw ? box.style.setProperty("--tw", tw.toFixed(1) + "px") : box.style.removeProperty("--tw"); return [pan.offsetWidth, pan.offsetHeight]; };
    const put = (top, y) => { pan.style.bottom = (B.bottom - y).toFixed(1) + "px"; pan.style.maxHeight = Math.max(80, y - top).toFixed(1) + "px"; };
    pan.style.maxHeight = "none"; const free = key ? key.y1 + 4 : 52, tries = [[free, false], [52, false], [free, true], [52, true]], rows = two => Math.ceil(list.querySelectorAll(".t").length / (two ? 2 : 1)); let low = base;
    for(const [top, two] of tries) for(const [tight, up] of two ? [[true, true]] : [[false, false], [true, false], [false, true], [true, true]]){
      if(two && !list || up && !tag) continue; let [w, h] = set(tight, two); const right = B.left + w, y = up ? Math.min(base, tag.y) : right > hand ? Math.min(base, T.handTop(1).y - 8) : base; low = y; const roof = !up && tag && right > tag.x && y > tag.y ? Math.max(top, tag.end) : top;
      if(!tight && right > h0 + (h1 - h0) * .15 || !two && top < free && right > key.x0 - 4) continue;
      if(h > y - roof && tight && list){ const tw = 21 - (h - y + roof) / rows(two) / 1.34 - .1; if(tw < 15.5) continue; h = set(tight, two, tw)[1]; }
      if(h <= y - roof) return put(roof, y);
    }
    if(!list) low = base; put(52, low);
  }
  function fit(){
    if(pan.hidden) return; const m = box.dataset.m, T = K.TB; if(m === "land") return nest(); pan.style.bottom = ""; if(m === "mac"){ const l = pan.querySelector(".ta-w"); box.classList.remove("tight"); box.style.removeProperty("--tw"); if(l) l.classList.toggle("two", l.querySelectorAll(".t").length > 7); }
    /* 桌邊沒有人的時候鏡頭比較近，十六張會鋪到畫面最左邊：這塊會壓到第一張手牌就抬到手牌的上緣以上 */
    if(m !== "ph" && K.D){ const q = pan.getBoundingClientRect(), y = T.handTop(1).y - 8, slot = (T.handTop(1).x - T.handTop(0).x) / 4; if(q.right > T.handFoot().x - slot / 2 - 4 && q.bottom > y) pan.style.bottom = (box.getBoundingClientRect().bottom - y).toFixed(1) + "px"; }
    pan.style.maxHeight = m === "ph" ? Math.max(28, room - 6) + "px" : Math.max(80, box.getBoundingClientRect().bottom - (parseFloat(getComputedStyle(pan).bottom) || 0) - 52) + "px";      /* 再長也不准蓋到最上面那一列、不准蓋到手牌：放不下就自己捲 */
    if(m !== "mac") return; box.classList.toggle("flip", box.offsetLeft - (pan.offsetWidth - box.offsetWidth) >= 8);
    const B = box.getBoundingClientRect(), q = his.getBoundingClientRect(), x = B.left + pan.offsetLeft, y = B.top + pan.offsetTop; if(q.width && x + pan.offsetWidth > q.left - 17 && x < q.right + 4 && y < q.bottom + 5 && y + pan.offsetHeight > q.top - 5){ box.classList.remove("flip"); nest(); } }
  card.onclick = () => { open = !open; K.SND.sfx.tap({}); paint(); };
  const poke = track(K, x => {
    S = x; box.classList.toggle("off", !x); if(!x){ edge(); n = null; open = false; K.MJ.redraw("waits"); return; } if(n === null) K.MJ.redraw("waits");
    if(x.N.sum !== n) flip(x.N.sum); if(x.gain.length) shine(K, x.gain); paint(); dock(); edge(); K.later(500, dock);
  });
  /* 直拿時聊天字幕接在我的名牌右邊：名牌到哪裡，寫給 chat.css 用（名字有長有短，不能用猜的）。只量名牌自己，展開聽牌表的時候字幕本來就收著 */
  const left = box.querySelector(".ta-l"), edge = () => { const on = box.dataset.m === "ph" && !box.classList.contains("off"), s = document.body.style; if(on) s.setProperty("--ta-r", left.getBoundingClientRect().right.toFixed(0) + "px"); else s.removeProperty("--ta-r"); };
  const ro = new ResizeObserver(edge); ro.observe(left); K.on(() => { ro.disconnect(); document.body.style.removeProperty("--ta-r"); });
  const own = () => { base.classList.toggle("on", me.classList.contains("on")); for(const q of ["b", "i"]){ const v = me.querySelector(q).textContent, o = base.querySelector(q); if(o.textContent !== v) o.textContent = v; } };
  const ob = new MutationObserver(own); ob.observe(me, {attributes:true, childList:true, subtree:true, characterData:true}); K.on(() => ob.disconnect()); own();
  /* 左家的名牌自己會動、會變寬（人晚到、斷線換電腦代打、輪到他）：跟著重排 */
  let due = 0; const ob2 = new MutationObserver(() => { if(!due && !pan.hidden && box.dataset.m !== "ph") due = requestAnimationFrame(() => { due = 0; fit(); }); }); ob2.observe(his, {attributes:true, attributeFilter:["style", "class"], childList:true, subtree:true, characterData:true}); K.on(() => { ob2.disconnect(); cancelAnimationFrame(due); });
  const fit2 = () => {
    const m = mode(K), T = K.TB; box.dataset.m = m; box.style.left = box.style.right = ""; box.classList.remove("up", "flip", "slim", "thin", "tight"); box.style.removeProperty("--tw"); if(m === "ph"){ /* 站在手牌下面剩的那一塊裡：不夠 66 高就跟著矮，不准疊到第二排手牌 */ room = innerHeight - foot(K) - 4; const h = Math.max(28, Math.min(66, room - 4)); box.classList.toggle("slim", h < 48); const flag = K.bag.right && K.bag.right.px || 0; box.style.setProperty("--flag", flag + "px"); box.classList.toggle("flag", !!flag); box.style.setProperty("--h", h.toFixed(1) + "px"); box.style.bottom = `calc(${Math.max(3, Math.min(10, room - h)).toFixed(1)}px + var(--sab))`; return; }
    if(m === "land"){ box.classList.add("up"); const w = T.rackLeft().x - 16; box.style.setProperty("--h", Math.max(48, Math.min(62, w / 1.52)) + "px"); box.style.bottom = "calc(6px + var(--sab))"; fit(); return; }
    dock();
  };
  /* 取景還在走（人剛坐下來、轉手機）：走完再量一次 */
  let rt = 0; const again = () => { fit2(); seen = "\u0000"; paint(); clearTimeout(rt); rt = K.later(700, fit2); };
  K.hear("size", again); K.bag.refit = again; again();
  K.over("waits", () => { poke(); return !!S; });      /* 計台牌在的時候聽牌都寫在它旁邊，原本那條不出來；選的牌換了也是從這裡知道 */
  K.hear("*", (v, t) => { if(t !== "size" && t !== "names" && t !== "room") poke(); if(t === "dealt" || t === "restore") K.later(900, fit2); }); poke();
};
