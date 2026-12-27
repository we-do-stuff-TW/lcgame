/* 示範頁的牌桌：真遊戲照跑，這裡只負責「現在看哪一題」：把牌局擺到那一刻，要換案就換掛哪一份（build.ts 的 VAR） */
import "../../../docs/mahjong/game.js";
import * as E from "../../../docs/mahjong/engine.js";
import { CAST } from "../../../docs/mahjong/cast.js";

const PICK = globalThis.PICK = {}, nap = ms => new Promise(r => setTimeout(r, ms));
const booted = new Promise(ok => { const f = () => globalThis.MJ && globalThis.MJ.G ? ok(globalThis.MJ) : setTimeout(f, 50); f(); });
const tell = m => parent !== window && parent.postMessage(Object.assign({mj:1}, m), "*");
const copy = x => JSON.parse(JSON.stringify(x));

/* 從第 seed 副牌開始讓四家自己打，打到 ok(M, G) 成立前的那一步停下來，回那一刻的牌局。找不到就換下一副 */
function find(seed, ok, before, cfg){
  for(let s = seed; s < seed + 400; s++){
    const M = E.newMatch(Object.assign({seed:s, dealer:s % 4}, cfg)), G = E.startHand(M).G; let was = null;
    for(let i = 0; i < 260 && G.phase !== "over"; i++){ if(ok(G)) return before ? was : {M, G}; if(before) was = {M:copy(M), G:copy(G)}; const w = E.waiting(G)[0]; E.act(M, G, w, E.think(G, w)); }
  }
  throw new Error("找不到這種牌局");
}
const mineNow = G => G.phase === "discard" && G.turn === 0 && G.p[0].drew !== null && G.turns > 14, can = k => G => { const o = E.options(G, 0); return o && !o.own && o[k]; };
/* 坐哪三位：一桌三個人輪著看，每一位都看得到 */
const trio = i => { const L = CAST.slice(), a = i * 3; return ["", ...[0, 1, 2].map(k => L[(a + k) % L.length])]; };
let me = "", bots = trio(0);
const table = () => { const L = bots.slice(); L[0] = me || CAST.find(c => !bots.includes(c)); return L; };

/* 一位一個動作輪著做，做完停一下再換人。換題就停（一直輪，叫的人不要等它） */
const ACTS = ["slam", "laugh", "wail", "pray", "kiss", "rain", "sleep", "finger"];
const tour = async (MJ, my, seats, acts) => { await nap(1500); if(my !== turn) return; const k = MJ.SHOW.kit("emote"); for(let i = 0; my === turn && k && !k.dead; i++){ if(k.emote) k.emote.act(seats[i % seats.length], acts[i % acts.length]); await nap(4300); } };

/* 自己也交給電腦打，慢慢來 */
let auto = 0; const hands = (MJ, my, pick) => { clearInterval(auto); let since = 0, seen = null; auto = setInterval(() => { if(my !== turn) return clearInterval(auto); const m = MJ.mine; if(!m || !MJ.G){ seen = null; return; } if(m !== seen){ seen = m; since = performance.now(); return; } if(performance.now() - since > 900) m.answer(pick ? pick(MJ.G) || E.think(MJ.G, 0) : E.think(MJ.G, 0)); }, 100); };

const Q = {
  move(MJ, v, s, my){
    if(s === "deal"){ MJ.begin({seed:21, dealer:0}, true); return; }
    if(s === "pong"){ MJ.resume(Object.assign(find(40, can("pong"), true), {cast:table()})); return hands(MJ, my, G => E.options(G, 0).pong ? {t:"pong"} : null); }
    if(s === "win"){ MJ.resume(Object.assign(find(60, G => { const o = E.options(G, 0); return o && o.win; }, true), {cast:table()})); return hands(MJ, my, G => E.options(G, 0).win ? {t:"win"} : null); }
    MJ.resume(Object.assign(find(12, mineNow), {cast:table()})); hands(MJ, my);
  },
  face(MJ, v, s){ bots = trio((+s || 1) - 1); MJ.resume(Object.assign(find(12, mineNow), {cast:table()})); bots = trio(0); },
  async more(MJ, v, s, my){
    const mine = /^me/.test(s), n = +s.replace("me", "") || 3, who = mine ? 0 : 2, st = find(12, mineNow, false, {dealer:who, streak:0}); if(st.G.dealer !== who) throw new Error("莊家不對"); st.M.streak = st.G.streak = n - 1;
    MJ.resume(Object.assign(st, {cast:table()})); await nap(2600); if(my !== turn) return; MJ.M.streak = MJ.G.streak = n; MJ.paint(); MJ.SHOW.emit("dealt", MJ.G);
  },
  bar(MJ){ MJ.resume(Object.assign(find(12, mineNow), {cast:table()})); },
  async emote(MJ, v, s, my){
    MJ.resume(Object.assign(find(12, mineNow), {cast:table()})); if(s === "bots"){ tour(MJ, my, [2, 1, 3], ACTS); return; }
    /* 我做：自己打開那一排，不用找鈕。入口要等自己那一位載好才出來 */
    for(let i = 0, n = 0; my === turn && i < 60; i++){ await nap(200); const b = document.querySelector(".em-go:not([hidden])"); if(!b){ n = 0; continue; } if(++n < 4) continue; if(b.getAttribute("aria-expanded") !== "true") b.click(); return; }
  },
  /* 只看中指：四家輪著比，自己也冒出來比一次 */
  async flip(MJ, v, s, my){ MJ.resume(Object.assign(find(12, mineNow), {cast:table()})); tour(MJ, my, s === "me" ? [0] : [2, 1, 3], ["finger"]); }
};

/* 換題的時候上一題還在等：牌桌丟 Gone 叫它停手，不是壞掉 */
const left = e => !!e && e.name === "Gone";
let turn = 0, tier = "", at = "";
async function go(q, v, s){
  const my = ++turn, MJ = await booted; if(my !== turn) return; clearInterval(auto); const X = MJ.TB.debug().X;
  try{
    if(!Q[q]) throw new Error("沒有這一題 " + q); const row = document.querySelector('.em-go[aria-expanded="true"]'); if(row) row.click();      /* 上一題開著的那排動作先收 */
    if(document.getElementById("dlg").open) document.getElementById("dlg").close();
    /* 牌桌覺得慢就自己降畫質，降了不會回來，後面看的案就比前面的醜：換題時升回一開始那級 */
    if(!tier) tier = X.FX.tier; else if(X.FX.tier !== tier && !X.FX.forced) MJ.TB.autoFx();
    if(PICK[q] !== v){ PICK[q] = v; MJ.SHOW.enter(""); } MJ.SHOW.enter("table"); await MJ.SHOW.ready(8000); if(my !== turn) return;
    document.getElementById("res").hidden = true; await Q[q](MJ, v, s || "", my); if(my === turn){ at = q + "/" + v; tell({at}); }
  }catch(e){ if(left(e)) return; console.error(e); tell({err:String(e && e.message || e)}); }
}
/* 外殼怕漏接會重送，同一個號碼（n）只演一遍 */
let heard = parent === window, got = 0;
addEventListener("message", e => { const m = e.data; if(!m || !m.mj || !m.q) return; heard = true; if(m.n && m.n === got) return; got = m.n; go(m.q, m.v, m.s); });
for(const n of ["error", "unhandledrejection"]) addEventListener(n, e => { const x = e.error || e.reason; if(left(x) || e.defaultPrevented) return; tell({err:String(e.message || x && (x.stack || x.message) || x).slice(0, 400)}); });
window.LAB = {go, find, get at(){ return at; }, set at(x){ at = x; }};
booted.then(MJ => { MJ.SND.setOn(true); const h = /^#?(\w+)-(\w+)(?:-(\w+))?$/.exec(location.hash); if(h) go(h[1], h[2], h[3]); });
/* 「我可以聽了」要喊到外殼回話為止 */
const hello = () => { if(heard) return; tell({ready:1}); setTimeout(hello, 250); }; hello();
