/* 排七示範頁：四題（桌面／出牌／接滿／結算），每題都是真的牌局，看完可以接著打。
   規則與電腦對手＝docs/sevens/engine.js（正式版同一支），這裡只有「演哪一段、給誰看」。 */
import * as T from "./table.js";
import * as E from "../../docs/sevens/engine.js";
import { snd, unlock } from "./sound.js";
/* global CARDS, BACK, GRID */

const $ = s => document.querySelector(s), el = (t, c, x) => { const e = document.createElement(t); if(c) e.className = c; if(x !== undefined) e.textContent = x; return e; };
const NAMES = ["你", "淑芬", "阿財", "志明", "美玲", "國榮"];
/* 每題演哪一副牌：[種子, 從第幾手開始]。用 rng 重打一遍就到，不存牌局 */
const DEALS = {3:{move:[1, 18], full:[1, 34], over:[4, 51]}, 4:{move:[2, 30], full:[4, 40], over:[31, 51]}, 5:{move:[2, 28], full:[3, 38], over:[14, 51]}, 6:{move:[2, 40], full:[27, 34], over:[2, 51]}};
export const ASK = [
  {k:"board", t:"桌面", q:"四門牌怎麼擺在桌上", o:{
    a:["四條", "四門各一條，從 7 往兩頭接。", "手機直拿時每張只露出窄窄一條，三案裡最窄。"],
    b:["四把扇", "一門一把扇子，7 在扇子正中間。", "數字是斜的；電腦上每張露出的只有牌架的一半。"],
    c:["牌架", "四階木架，每張牌有自己的位子，缺哪張看空格。", "架子一直佔著桌子中間，剛開局時是空的。"]}, best:"c"},
  {k:"play", t:"出牌", q:"出牌和蓋牌的手勢", o:{
    a:["推進去", "貼著桌面滑到隔壁那張旁邊。", "很安靜，沒盯著看會漏掉別人出了什麼。"],
    b:["拍下去", "舉高、拍在桌上，旁邊的牌跟著跳。", "一局五十二下，每一下都有聲音。"]}, best:"b"},
  {k:"full", t:"接滿", q:"一門從 A 接到 K 之後", o:{
    a:["一路亮過去", "從 A 到 K 一張張跳起來，之後暗下去，留在桌上。", "接滿的那一門還佔著位置。"],
    b:["收成一疊", "往 7 收攏，整疊翻過去蓋住。", "收掉之後那一門就看不到了。"]}, best:"a"},
  {k:"over", t:"結算", q:"最後怎麼翻蓋住的牌", o:{
    a:["桌上翻", "每家就在自己面前翻開，點數跟著加。", "人多的時候，每家的牌會比較小。"],
    b:["排成一列列", "牌飛到眼前，一家一列，從輸最多的翻到贏的。", "桌上的牌會先收走，看不到最後的牌面。"]}, best:"b"}
];
const NUM = ["甲", "乙", "丙"], keys = q => Object.keys(ASK[q].o);

let free = false, n = 4, q = 0, M = null, G = null, r = null, choose = null, phase = "play", sums = [], kb = null;
const pickd = (() => { try{ return JSON.parse(localStorage.getItem("sevens.pick") || "{}"); }catch(e){ return {}; } })();
const save = () => { try{ localStorage.setItem("sevens.pick", JSON.stringify(pickd)); }catch(e){ /* 無痕模式：關掉就忘，不影響看 */ } };

/* ================= 牌局 ================= */
function to([seed, k]){ r = E.rng(seed); M = E.newMatch({n, dealer:seed % n}); G = E.startHand(M, E.shuffled(r)); for(let i = 0; i < k; i++) E.act(G, G.turn, E.think(G, G.turn, r)); }
function start(auto, o = {}){ phase = "play"; choose = null; kb = null; sums = G.cover.map(() => null); document.body.classList.remove("over"); $("#res").replaceChildren(); seats(); return T.load(G, o).then(() => live(auto)); }
export function scene(){ free = false; const d = DEALS[n]; if(q === 0){ to([d.move[0], d.move[1] + n - 1]); return start(0); } if(q === 1){ to(d.move); return start(n); } if(q === 2){ to(d.full); return start(1); } to(d.over); return start(1); }
function fresh(){ free = true; r = E.rng((Math.random() * 1e9) | 0); M = E.newMatch({n, dealer:Math.random() * n | 0}); G = E.startHand(M, E.shuffled(r)); start(0, {deal:true}); }
function next(){ free = true; if(!E.endHand(M, G)) M = E.newMatch({n, dealer:M.dealer}); G = E.startHand(M, E.shuffled(r)); start(0, {deal:true}); }

/* auto＝先自動演幾手（示範用，輪到我也代打），演完就換真人 */
async function live(auto){
  if(auto) await T.wait(700);
  while(G.phase === "play"){
    const s = G.turn, opt = E.options(G, s); let a; turn(s, opt);
    if(s || auto > 0){ await T.wait(T.REDUCED ? 260 : auto > 0 ? 420 : 520); a = E.think(G, s, r); }
    else { T.ask(opt); a = await new Promise(ok => { choose = id => { choose = null; kb = null; say(""); ok({t:opt.play ? "play" : "cover", id}); }; }); }
    auto--; const ev = E.act(G, s, a); if(!ev) throw new Error("引擎不收這一手：" + JSON.stringify(a));
    await T.show(ev[0]); T.settle();
  }
  await T.wait(420); await over();
}
async function over(){
  phase = "over"; turn(-1); document.body.classList.add("over"); $("#res").classList.toggle("list", T.opt.over === "b"); if(T.opt.over === "b") lines(); plates();
  await T.reveal(row, (s, i, sum) => { sums[s] = sum; plates(); });
  phase = "done"; const R = G.result, b = el("button", "big", "下一局"), h = el("div", "win"); h.append(el("b", "", NAMES[R.win] + "贏"), el("i", "", "+" + R.delta[R.win])); b.onclick = next; const foot = el("div", "foot"); foot.append(h, b); $("#res").append(foot); plates(); snd.win();
}

/* ================= 座位的字 ================= */
const tight = () => T.size().port || T.size().H < 480 || n > 4;
let tags = [];
function seats(){ tags.forEach(t => t.remove()); tags = Array.from({length:n}, (_, s) => { const t = el("div", "seat"); t.append(el("b", "", NAMES[s]), el("i")); $("#seats").append(t); return t; }); }
let now = -1; function turn(s, o){ now = s; say(s === 0 && o && o.cover ? "蓋一張" : ""); plates(); }
function say(x){ const e = $("#say"); if(e.textContent !== x){ e.textContent = x; } e.classList.toggle("on", !!x); if(x) e.style.top = T.handTop() + "px"; }
const MUL = {clean:"沒蓋牌", burst:"超過 40", tail7:"七收尾"};
const tally = s => { const p = G.result.pay[s]; return s === G.result.win ? "+" + G.result.delta[s] : (p.amt ? "−" + p.amt : "0"); };
/* 名牌上：點數、乘幾倍、付多少。贏家收多少寫在下面那行大字，這裡不重講 */
const bill = s => { const p = G.result.pay[s], pts = sums[s] + " 點"; return s === G.result.win || !p.amt ? pts : (tight() && n > 4 ? "" : (tight() ? sums[s] : pts) + (p.mul > 1 ? " ×" + p.mul : "") + "　") + tally(s); };
function plates(){
  if(!G || !tags.length) return; const R = G.result, list = phase !== "play" && T.opt.over === "b";
  tags.forEach((t, s) => {
    const i = t.lastChild, c = G.cover[s].length; t.classList.toggle("on", s === now); t.classList.toggle("tight", n > 4 && T.size().port && s > 0); t.classList.toggle("two", phase !== "play" && n > 4 && T.size().port && s > 0); t.classList.toggle("won", phase === "done" && s === R.win); t.hidden = list;
    i.textContent = phase === "play" ? (c ? (n > 4 && (T.size().port || T.size().H < 480) ? "" : "蓋 ") + c : "") : phase === "done" ? bill(s) : sums[s] === null ? "" : sums[s] + " 點";
    const p = T.plate(s); let y = p.y, x = p.x; const w = t.offsetWidth, {W, H} = T.size(); if(p.side !== 1) x -= p.side ? w : w / 2; x = Math.max(8, Math.min(W - w - 8, x)); y = Math.min(H - 20, y); t.style.transform = `translate(${x}px,${y}px) translateY(-50%)`;
  });
  if(list) for(const d of document.querySelectorAll("#res .line")){ const s = +d.dataset.s, p = row(s), pay = R.pay[s]; d.style.transform = `translateY(${p.top}px)`; d.style.height = p.h + "px"; d.style.setProperty("--x", p.left + "px"); d.style.setProperty("--w", p.wide + "px"); d.classList.toggle("won", phase === "done" && s === R.win); d.children[1].textContent = sums[s] === null ? "" : sums[s] + " 點"; d.children[2].textContent = phase === "done" ? tally(s) : ""; d.children[3].textContent = phase === "done" ? pay.why.map(k => MUL[k] + " ×" + E.PAY[k]).join("　") : ""; }
}
function lines(){ G.result.rank.slice().reverse().forEach(s => { const d = el("div", "line"); d.dataset.s = s; d.append(el("b", "", NAMES[s]), el("i"), el("u"), el("em")); $("#res").append(d); }); }
/* 「排成一列列」那一案：每家那一列在畫面上的位置，牌跟字用同一組數字 */
function row(s){
  const {W, H, port} = T.size(), short = H < 480, k = G.result.rank.slice().reverse().indexOf(s), top = port ? 84 : short ? 22 : 78, foot = port ? 150 : short ? 84 : 150, h = Math.min((H - top - foot) / n, port ? 132 : 150), y0 = top + ((H - top - foot) - h * n) / 2;
  const wide = port ? W - 32 : Math.min(860, W - (short ? 250 : 300)), left = (W - wide) / 2, w = Math.min(port ? 46 : short ? 34 : 74, (h - (port ? 40 : 10)) / 1.4146);
  return {top:y0 + k * h, h, left, wide, w, y:y0 + k * h + h / 2 + (port ? 14 : 0), x0:left + (port ? 0 : short ? 74 : 120), x1:left + wide - (port ? 0 : short ? 150 : 250)};
}

/* ================= 手指 ================= */
const cv = $("#stage"), xy = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const can = id => { const o = choose && E.options(G, 0); return !!o && (o.play || o.cover).includes(id); };
let down = false;
cv.addEventListener("pointerdown", e => { unlock(); if(!choose) return; down = true; cv.setPointerCapture(e.pointerId); const id = T.pick(...xy(e)); T.hold(can(id) ? id : null); });
cv.addEventListener("pointermove", e => { if(!choose || (!down && e.pointerType !== "mouse")) return; const id = T.pick(...xy(e)); T.hold(can(id) ? id : null); cv.style.cursor = can(id) ? "pointer" : ""; });
cv.addEventListener("pointerup", e => { if(!down) return; down = false; const id = T.pick(...xy(e)); if(choose && can(id)){ cv.style.cursor = ""; choose(id); } else T.hold(null); });
cv.addEventListener("pointercancel", () => { down = false; if(choose) T.hold(null); });
addEventListener("keydown", e => {
  if(e.target.matches("textarea") || $("#sheet").open) return; unlock();
  if(e.key === "r" || e.key === "R"){ scene(); return; }
  if(!choose || e.target.closest("button")) return; const o = E.options(G, 0), l = T.order().filter(id => (o.play || o.cover).includes(id));
  if(e.key === "ArrowLeft" || e.key === "ArrowRight"){ const i = l.indexOf(kb); kb = l[i < 0 ? 0 : (i + (e.key === "ArrowRight" ? 1 : -1) + l.length) % l.length]; T.hold(kb); e.preventDefault(); }
  if((e.key === "Enter" || e.key === " ") && kb !== null){ e.preventDefault(); choose(kb); }
});

/* ================= 選項 ================= */
function draw(){
  const a = ASK[q]; $("#q b").textContent = a.t; $("#q i").textContent = q + 1 + "／" + ASK.length; $("#opts").replaceChildren(...keys(q).map((k, i) => { const b = el("button", "opt"); b.append(el("b", "", NUM[i]), el("span", "", a.o[k][0])); b.setAttribute("aria-label", NUM[i] + " " + a.o[k][0]); b.setAttribute("aria-pressed", T.opt[a.k] === k); b.onclick = () => { unlock(); set(k); }; return b; }));
}
function set(k){ const a = ASK[q]; if(a.k === "board"){ T.setBoard(k, true); if(phase === "play") say($("#say").textContent); draw(); return; } T.opt[a.k] = k; draw(); if(!free || phase !== "play") scene(); }
function ask(i){ q = (i + ASK.length) % ASK.length; draw(); return scene(); }
$("#q").onclick = () => { unlock(); ask(q + 1); }; $("#again").onclick = () => { unlock(); scene(); }; $("#more").onclick = () => { fill(); $("#sheet").showModal(); };

function fill(){
  const w = $("#list"); w.replaceChildren(...ASK.map((a, i) => {
    const f = el("fieldset"), l = el("legend", "", i + 1 + "　" + a.q); f.append(l); const add = (v, h, d, c) => { const L = el("label", "row"), x = el("input"); x.type = "radio"; x.name = a.k; x.value = v; x.checked = pickd[a.k] === v; x.onchange = () => { pickd[a.k] = v; save(); }; const t = el("span"); const hd = el("b", "", h); if(a.best === v) hd.append(el("i", "", "我建議")); t.append(hd); if(d) t.append(el("span", "", d)); if(c) t.append(el("em", "", "代價：" + c)); L.append(x, t); f.append(L); };
    keys(i).forEach((k, j) => add(k, NUM[j] + "　" + a.o[k][0], a.o[k][1], a.o[k][2])); add("x", "都不要"); return f;
  }));
  $("#note").value = pickd.note || ""; $("#num").replaceChildren(...[3, 4, 5, 6].map(k => { const b = el("button", "chip", k + " 人"); b.setAttribute("aria-pressed", k === n); b.onclick = () => { n = k; $("#sheet").close(); scene(); }; return b; })); $("#copy").textContent = "複製我的選擇";
}
$("#note").oninput = e => { pickd.note = e.target.value; save(); };
$("#copy").onclick = async () => { const t = ASK.map((a, i) => { const v = pickd[a.k]; return i + 1 + " " + a.t + "：" + (!v ? "還沒選" : v === "x" ? "都不要" : NUM[keys(i).indexOf(v)] + " " + a.o[v][0]); }).concat(pickd.note ? ["補充：" + pickd.note] : []).join("\n"); let ok = true; try{ await navigator.clipboard.writeText(t); }catch(e){ const x = $("#note"), old = x.value; x.value = t; x.select(); ok = document.execCommand("copy"); x.value = old; } $("#copy").textContent = ok ? "複製好了" : "這個瀏覽器不讓我複製"; };
$("#close").onclick = () => $("#sheet").close(); $("#fresh").onclick = () => { $("#sheet").close(); fresh(); }; $("#sheet").addEventListener("click", e => { if(e.target === $("#sheet")) $("#sheet").close(); });

/* ================= 開場 ================= */
(async () => {
  try{ await T.boot(cv, [CARDS, BACK], GRID); }catch(e){ console.error(e); $("#fail").hidden = false; $("#fail i").textContent = e.message || ""; return; }
  T.setPlates(() => { plates(); if($("#say").classList.contains("on")) say($("#say").textContent); });
  const h = /q=(\d)/.exec(location.hash), hn = /n=(\d)/.exec(location.hash); if(hn && DEALS[hn[1]]) n = +hn[1]; for(const a of ASK){ const v = new RegExp(a.k + "=(\\w)").exec(location.hash); if(v && a.o[v[1]]) T.opt[a.k] = v[1]; } if(h) q = Math.min(ASK.length, Math.max(1, +h[1])) - 1;
  T.setBoard(T.opt.board, true); draw(); window.__d = {T, E, get G(){ return G; }, get phase(){ return phase; }, get choosing(){ return !!choose; }, scene, ask, set}; const p = scene(); requestAnimationFrame(() => requestAnimationFrame(() => { document.body.classList.add("on"); window.__ready = true; })); await p;
})();
