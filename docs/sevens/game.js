/* ============================================================
   排七 — 流程與介面
   引擎（engine.js）決定發生什麼、牌桌（table.js）決定看起來怎樣，這裡只負責：
   輪到誰就問誰、把你按的變成動作、把引擎吐出來的事件交給牌桌演。
   一個人打：引擎就在這裡跑（hand）。跟朋友打：引擎在伺服器，這裡照它說的演（online.js）；
   連線、大廳、聊天跟麻將用同一份（../mahjong/net.js、lobby.js、chat.js）。
   ============================================================ */
import * as E from "./engine.js";
import * as T from "./table.js";
import { THINK } from "./veil.js";
import { snd, unlock, setOn } from "./sfx.js";
import { createOnline } from "./online.js";
import { createNet } from "../mahjong/net.js";
import { createLobby } from "../mahjong/lobby.js";
import { createChat } from "../mahjong/chat.js";

const $ = id => document.getElementById(id);
const el = (tag, cls, text) => { const e = document.createElement(tag); if(cls) e.className = cls; if(text !== undefined) e.textContent = text; return e; };
const BOTS = ["你", "淑芬", "阿財", "志明", "美玲", "國榮"]; let NAME = BOTS;
const sign = n => (n > 0 ? "+" : n < 0 ? "−" : "") + Math.abs(n), tone = n => n > 0 ? "pos" : n < 0 ? "neg" : "";

/* ---- 記得的東西：設定、打到一半的牌 ---- */
const load = k => { try{ return JSON.parse(localStorage.getItem(k)) || {}; }catch(e){ return {}; } };
const store = (k, v) => { try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }catch(e){ /* 無痕模式：這一場照打，關掉就沒了 */ } };
const pref = Object.assign({sound:1, speed:"mid", fx:"auto", n:4, rounds:5}, load("sv.pref"));
const RATE = {slow:.75, mid:1, fast:1.7};
/* 每出一張就存。結算完、還沒按「下一局」時存的是「這一局打完了」：總分在按下去那一刻才加，回來再按一次不會加兩次 */
const save = () => store("sv.save", {v:1, M, G});
const saved = () => { const s = load("sv.save"); return s.v === 1 && s.M && s.G && s.G.n === s.M.n ? s : null; };

/* 連線。網址與公開金鑰跟 docs/11-up-and-down/index.html 同一組（sevens_sync.py --check 會比對） */
const SB_URL = "https://psuchtzacdppdpltpglg.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBzdWNodHphY2RwcGRwbHRwZ2xnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NjA5MTEsImV4cCI6MjEwNDUzNjkxMX0.BOjc9PB7iieZsfE07ia18Y0o3VDwmOgDFTQheeN-ezc";
const keep = {get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k, v){ try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }catch(e){ /* 無痕模式 */ } }};
const sb = window.supabase && window.supabase.createClient ? window.supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:"pkce"}}) : null;
const NET = createNet({sb, url:SB_URL + "/functions/v1/sevens", key:SB_KEY, store:keep, db:"sv"});
let ON = false;                                       /* 現在這張桌子是連線的 */

/* phase：play 在打／over 正在翻牌／done 翻完了，等按下一局 */
let M = null, G = null, at = "", choose = null, phase = "", sums = [], now = -1, kb = null;

/* ================= 牌局 ================= */
function begin(){ M = E.newMatch({n:pref.n, rounds:pref.rounds, dealer:Math.random() * pref.n | 0}); deal(); }
function deal(){ G = E.startHand(M, E.shuffled(Math.random)); save(); guard(hand({deal:true, first:(M.dealer + 1) % M.n})); }
function resume(s){ M = s.M; G = s.G; guard(hand({})); }
const guard = p => p.catch(e => { console.error(e); window.fail("牌桌卡住了", "這一局還留著，重新整理就會回到剛才的地方。"); });

/* 桌邊的字歸零，準備打這一局 */
function fresh(){ phase = "play"; choose = null; kb = null; sums = G.cover.map(() => null); $("foot").hidden = true; now = -1; say(""); seats(); bar(); }
async function hand(o){
  fresh(); await T.load(G, o);
  while(G.phase === "play"){
    const s = G.turn, can = E.options(G, s); let a; now = s; say(!s && can.cover ? "蓋一張" : ""); plates();
    if(s){ await T.wait(T.REDUCED ? 260 : THINK); a = E.think(G, s, Math.random); }
    else{ T.ask(can); const id = await new Promise(ok => { choose = ok; }); choose = null; kb = null; say(""); a = {t:can.play ? "play" : "cover", id}; }
    const ev = E.act(G, s, a); if(!ev) throw new Error("引擎不收這一手：" + JSON.stringify(a));
    save(); await T.show(ev[0]); T.settle();
  }
  await T.wait(420); await over();
}
/* 結算：各家就在自己面前翻開，點數跟著加 */
async function over(){
  const g = G; phase = "over"; now = -1; plates();
  await T.reveal((s, i, sum) => { sums[s] = sum; plates(); }); if(g !== G) return;
  phase = "done"; const R = G.result, w = el("div", "win" + (NAME[R.win].length > 5 ? " long" : "")), b = el("button", "big"), why = el("div", "why"); const wb = el("b"); wb.append(el("span", "", NAME[R.win]), "贏"); w.append(wb, el("i", "", sign(R.delta[R.win])));
  b.onclick = () => { if(ON) return isLast() ? final() : (said = G, nextBtn(), ONLINE.ready()); b.disabled = true; $("foot").hidden = true; if(E.endHand(M, G)) deal(); else{ store("sv.save", null); final(); } };
  why.append(...reasons().map(t => el("span", "", t))); $("foot").replaceChildren(w, ...(why.firstChild ? [why] : []), b); $("foot").hidden = false; nextBtn(); plates(); snd.win(); if(!$("dlg").open && !(CHAT && CHAT.open)) b.focus({preventScroll:true});
}
/* 這一局是不是最後一局。連線時最後一局的輸贏伺服器已經記進總分了 */
const isLast = () => ON ? M.log.length > G.no : M.round + 1 >= M.rounds;
/* 連線要等大家都按：按過了，底下那顆就換成還在等誰 */
let said = null;
function nextBtn(){
  const b = $("foot").querySelector(".big"); if(!b || phase !== "done") return; const R = NET.room, on = ON && !isLast() && (said === G || R.ready.includes(NET.pid)), L = on ? R.seats.filter(s => s.pid !== NET.pid && NET.live(s) && !R.ready.includes(s.pid)).map(s => s.name) : [];
  b.disabled = on; b.textContent = isLast() ? "看結果" : L.length ? L.length > 2 ? "等 " + L.length + " 個人" : "等" + L.join("、") : "下一局";
}
/* 為什麼加倍。贏家那兩種對大家都算，寫一次；蓋爆是誰就寫誰 */
function reasons(){
  const R = G.result, P = E.PAY, L = []; if(R.clean) L.push("一張都沒蓋 ×" + P.clean); if(R.tail7) L.push("最後一張是 7 ×" + P.tail7);
  const b = R.pay.filter(p => p.why.includes("burst")).map(p => NAME[p.s]); if(b.length) L.push(b.join("、") + "超過 " + P.burstOver + " 點 ×" + P.burst); return L;
}
function final(){
  const box = $("res"), h = el("h2", "", "這一場的結果"), ol = el("ol", "rank"), go = el("div", "go"), b = el("button", "big", "再打一場"), q = el("button", "lnk", "看計分"), x = el("button", "lnk", "離開"); h.id = "resT";
  M.total.map((_, s) => s).sort((a, c) => M.total[c] - M.total[a]).forEach((s, i) => { const li = el("li"); li.append(el("em", "", i + 1), el("span", "", NAME[s]), el("b", "", sign(M.total[s]))); ol.append(li); });
  const shut = () => { box.hidden = true; $("bar").inert = $("table").inert = false; }; q.onclick = openScore; $("foot").hidden = true;
  b.onclick = async () => { if(!ON){ shut(); grab(cv); return begin(); } b.disabled = true; if(NET.room && NET.room.phase === "over") await NET.api("again"); b.disabled = false; if(NET.room && NET.room.phase === "lobby") toRoom(); };
  x.onclick = () => { if(!ON){ shut(); menu(); return grab($("go")); } NET.leave(); toLobby(); };
  go.append(b, q, x); box.replaceChildren(h, ol, go); box.hidden = false; $("bar").inert = $("table").inert = true; b.focus({preventScroll:true}); snd.win();
}

/* ================= 座位的字 ================= */
const small = () => T.size().port || T.size().H < 480, tight = () => small() || M.n > 4;
let tags = [];
function seats(){ if(ON && NET.room) NAME = ["你"].concat(NET.around().slice(1).map(p => p.name)); if(tags.length === M.n) return tags.forEach((t, s) => { if(t.firstChild.textContent !== NAME[s]) t.firstChild.textContent = NAME[s]; }); tags = Array.from({length:M.n}, (_, s) => { const t = el("div", "seat"); t.append(el("b", "", NAME[s]), el("i")); return t; }); $("seats").replaceChildren(...tags); }
function bar(){ $("nowHand").textContent = "第 " + (G.no + 1) + " 局"; $("nowOf").textContent = "共 " + M.rounds + " 局"; $("nowOf").hidden = M.rounds < 2; }
function say(x){ const e = $("say"); if(e.textContent !== x) e.textContent = x; e.classList.toggle("on", !!x); if(x) e.style.top = T.handTop() + "px"; }
/* 結算時名牌上寫：點數、乘幾倍、付多少。贏家收多少寫在下面那行大字，這裡不重講 */
function bill(s){
  const p = G.result.pay[s], pts = sums[s] + " 點"; if(s === G.result.win || !p.amt) return pts;
  return (tight() && M.n > 4 ? "" : (tight() ? sums[s] : pts) + (p.mul > 1 ? " ×" + p.mul : "") + "　") + sign(-p.amt);
}
function plates(){
  if(at !== "table" || !G || tags.length !== G.n) return; const {W, H, port} = T.size(), many = M.n > 4;
  const P = ON && NET.room ? NET.around() : null;
  /* 直拿、有人名字長：張數改寫在名字下面，名字才有整塊名牌那麼寬。名字都短就照原本的一行 */
  const stack = port && NAME.slice(1, M.n).some(x => [...x].reduce((w, ch) => w + (ch > "\u2e80" ? 13.5 : 7.6), 0) > T.room(1) - (many ? 34 : 62));
  tags.forEach((t, s) => {
    const c = G.cover[s].length, q = P && P[s]; t.classList.toggle("on", s === now); t.classList.toggle("away", !!q && q.kind === "human" && !NET.live(q)); const top = s > 0 && !!T.crowd(s); t.classList.toggle("tight", top || many && port && s > 0); t.classList.toggle("two", port && s > 0 && (phase !== "play" || !!c && stack)); t.classList.toggle("won", phase === "done" && s === G.result.win);
    t.lastChild.textContent = phase === "play" ? (c ? (many && small() ? "" : "蓋 ") + c : "") : phase === "done" ? bill(s) : sums[s] === null ? "" : sums[s] + " 點";
    /* 名字讓給數字：打的時候先留著「蓋 9」的位子，名牌才不會越打越短 */
    t.firstChild.style.maxWidth = s ? Math.max(28, T.room(s) - (phase === "play" ? port && stack ? 20 : many && small() ? 34 : 62 : port ? 20 : (top ? 22 : 34) + t.lastChild.offsetWidth)) + "px" : "";
    const p = T.plate(s), w = t.offsetWidth; let x = p.x; if(p.side !== 1) x -= p.side ? w : w / 2; t.style.transform = `translate(${Math.max(8, Math.min(W - w - 8, x))}px,${Math.min(H - 20, p.y)}px) translateY(-50%)`;
  });
  /* 聊天鈕與最近兩句：跟我的名牌同一排、靠右。這一排的右半邊是整張桌子唯一一直空著的地方；結算時我翻開的牌會攤到那裡，改到右下角 */
  const me = tags[0].getBoundingClientRect(), root = document.documentElement.style; document.body.classList.toggle("settled", phase !== "play");
  if(phase === "play"){ const w = Math.min(300, W - me.right - 30, port ? 1e9 : H < 480 ? W * .27 : W / 2 - 90); root.setProperty("--tkb", Math.round(H - (me.top + me.bottom) / 2 - (H < 480 ? 14 : 22)) + "px"); root.setProperty("--tkw", Math.round(w < 130 ? 44 : w) + "px"); }
}

/* ================= 手指、鍵盤 ================= 按住可以左右滑著挑，放開才出 */
const cv = $("stage"), xy = e => { const b = cv.getBoundingClientRect(); return [e.clientX - b.left, e.clientY - b.top]; };
const legal = () => { const o = choose && E.options(G, 0); return o ? o.play || o.cover : []; };
const under = e => { const id = T.pick(...xy(e)); return legal().includes(id) ? id : null; };
/* 用鍵盤的人換頁、關對話框之後，焦點要自己走到下一個能用的地方；用手指的人不必，免得跳出一圈框 */
let kbd = false; const grab = e => { if(kbd) e.focus({preventScroll:true}); };
addEventListener("keydown", () => { kbd = true; document.body.classList.add("kb"); }, true); addEventListener("pointerdown", () => { kbd = false; document.body.classList.remove("kb"); }, true);
let down = null;                                      /* 按著的是哪一根手指。只認第一根、只認左鍵：右鍵和第二根手指都不准出牌 */
cv.addEventListener("pointerdown", e => { if(!choose || e.button || !e.isPrimary) return; down = e.pointerId; cv.setPointerCapture(e.pointerId); T.hold(under(e)); });
cv.addEventListener("pointermove", e => { if(!choose || (down !== e.pointerId && e.pointerType !== "mouse")) return; const id = under(e); T.hold(id); cv.style.cursor = id === null ? "" : "pointer"; });
cv.addEventListener("pointerup", e => { if(down !== e.pointerId) return; down = null; if(!choose) return; const id = under(e); if(id === null) return T.hold(null); cv.style.cursor = ""; choose(id); });
cv.addEventListener("pointercancel", () => { down = null; if(choose) T.hold(null); });
addEventListener("keydown", e => {
  if(!choose || $("dlg").open) return; const l = T.order().filter(id => legal().includes(id));
  if(e.key === "ArrowLeft" || e.key === "ArrowRight"){ const i = l.indexOf(kb); kb = l[i < 0 ? 0 : (i + (e.key === "ArrowRight" ? 1 : -1) + l.length) % l.length]; T.hold(kb); cv.focus({preventScroll:true}); e.preventDefault(); }
  if((e.key === "Enter" || e.key === " ") && kb !== null && !e.repeat && !e.target.closest("button,a")){ e.preventDefault(); choose(kb); }
});
/* 瀏覽器規定要有一次點擊才准出聲 */
for(const k of ["pointerdown", "keydown"]) addEventListener(k, unlock, true);

/* ================= 計分、設定、規則 ================= */
const dlg = $("dlg");
function open(title, body){ $("dlgT").textContent = title; const b = $("dlgB"); b.replaceChildren(body); b.scrollTop = 0; if(!dlg.open) dlg.showModal(); dlg.focus({preventScroll:true}); }
$("dlgX").onclick = () => dlg.close(); dlg.addEventListener("click", e => { if(e.target === dlg) dlg.close(); });
/* 牌桌上關掉對話框：瀏覽器會把焦點還給頂列那顆鈕，方向鍵就選不到牌。改還給牌桌，打完了就還給「下一局」 */
dlg.addEventListener("close", () => { if(at === "table" && $("res").hidden) grab($("foot").hidden ? cv : $("foot").querySelector("button")); });
function openScore(){
  /* 已經翻完的這一局也算進來；翻到一半的不算，不然先看到結果 */
  const L = G ? M.log.slice(0, G.no).concat(phase === "done" ? [G.result.delta] : []) : []; if(!L.length) return open("計分", el("p", "empty", "還沒有打完的局"));
  const row = (tag, first, v) => { const r = el("tr"); r.append(el(tag, "", first), ...v); if(tag === "th") [...r.children].forEach(c => { c.scope = "col"; }); return r; }, t = el("table", M.n > 4 ? "log many" : "log"), a = el("thead"), b = el("tbody"), c = el("tfoot"), who = M.total.map((_, s) => s);
  a.append(row("th", "局", who.map(s => { const h = el("th"); h.append(el("span", "", NAME[s])); return h; }))); L.forEach((d, i) => b.append(row("td", i + 1, d.map(x => el("td", tone(x), sign(x)))))); c.append(row("td", "合計", who.map(s => el("td", "", sign(L.reduce((x, d) => x + d[s], 0))))));
  t.append(a, b, c); open("計分", t);
}
function choice(label, key, opts, after, bare){
  const r = el("div", bare ? "" : "row"), o = el("div", "opts"); if(!bare) r.append(el("span", "", label)); r.append(o); o.setAttribute("role", "group"); o.setAttribute("aria-label", label);
  const cur = opts.some(x => x[0] === pref[key]) ? pref[key] : opts[0][0];
  for(const [v, n] of opts){ const b = el("button", "opt", n); b.setAttribute("aria-pressed", cur === v); b.onclick = () => { pref[key] = v; store("sv.pref", pref); o.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); if(after) after(v); snd.lift(); }; o.append(b); }
  return r;
}
function openPref(){
  const b = el("div"); b.append(choice("聲音", "sound", [[1, "開"], [0, "關"]], v => setOn(!!v)), choice("牌局速度", "speed", [["slow", "慢"], ["mid", "普通"], ["fast", "快"]].slice(ON ? 1 : 0), v => T.speed(RATE[v])), choice("畫質", "fx", [["auto", "自動"], ["high", "高"], ["mid", "中"], ["low", "低"]], T.setFx));
  open("設定", b);
}
function openRules(){
  const P = E.PAY, b = el("div", "rules"); b.innerHTML = `<h3>怎麼贏</h3><p>一副牌全部發完。出不了的牌要蓋起來，最後蓋的點數最少的人贏。A 是 1 點，J、Q、K 是 11、12、13 點。</p>
<h3>出牌</h3><p>拿到黑桃 7 的人先出，第一張只能出黑桃 7。之後照順時針，一次一張：接在同花色的上面或下面，或再開一張 7。</p><p>有得出就一定要出。</p>
<h3>蓋牌</h3><p>沒得出才蓋一張，打完才翻開。第一張不能蓋 A 或 K，除非手上只剩這兩種。</p>
<h3>同點</h3><p>蓋的張數少的贏。張數也一樣，先出完的贏。</p>
<h3>算分</h3><p>輸的人各付自己蓋的點數給贏家。符合下面的就加倍，同時符合就相乘。</p>
<table><tbody><tr><td>贏家一張都沒蓋</td><td>×${P.clean}</td></tr><tr><td>自己蓋超過 ${P.burstOver} 點</td><td>×${P.burst}</td></tr><tr><td>贏家手上最後一張是 7</td><td>×${P.tail7}</td></tr></tbody></table>`; open("規則", b);
}
$("bScore").onclick = openScore; $("bPref").onclick = openPref; $("bRules").onclick = openRules;

/* ================= 一個人打的開場 ================= */
function menu(){
  const s = $("start"), old = saved(); clear(); at = "start"; s.inert = false; s.classList.remove("off", "loading"); s.hidden = false; T.speed(RATE[pref.speed] || 1); T.idle(old ? old.M.n : pref.n);
  $("pick").replaceChildren(...(old ? [] : [choice("幾個人", "n", [3, 4, 5, 6].map(n => [n, n + " 人"]), T.idle, true), choice("打幾局", "rounds", [1, 5, 10].map(n => [n, n + " 局"]), null, true)]));
  $("go").textContent = old ? "回到牌桌" : "坐下"; $("again").hidden = !old;
  $("go").onclick = () => { if(at !== "start") return; s.inert = true; $("table").inert = false; s.classList.add("off"); setTimeout(() => { if(at !== "start") s.hidden = true; }, 420); at = "table"; $("bar").hidden = $("seats").hidden = false; tags = []; grab(cv); old ? resume(old) : begin(); };
  $("again").onclick = () => {
    const b = el("div", "ask"), n = el("button", "big", "留著"), y = el("button", "lnk neg", "重新開始"); b.append(el("p", "", `打到第 ${old.M.round + 1} 局的牌和輸贏會清掉。`), n, y);
    n.onclick = () => dlg.close(); y.onclick = () => { dlg.close(); store("sv.save", null); menu(); setTimeout(() => grab($("go"))); }; open("重新開始這一場？", b);
  };
}

/* ================= 現在在哪一頁 =================
   大廳 → 房間 → 牌桌（連線），或 大廳 → 開場 → 牌桌（一個人）。換頁只有這幾支，別處不准自己藏自己開 */
let CHAT = null, hop = 0, up = false, onUp; const booted = new Promise(r => { onUp = r; });       /* hop：等牌桌載入的那次換頁，等到時人已經去了別頁就作廢 */
function clear(){ hop++; ONLINE.stop(); choose = null; said = null; phase = ""; now = -1; tags = []; say(""); $("start").inert = false; $("bar").inert = false; $("table").inert = true; for(const id of ["start", "bar", "seats", "foot", "res"]) $(id).hidden = true; $("start").classList.remove("loading"); if(dlg.open) dlg.close(); }
const shown = () => { if(CHAT) CHAT.paint(); };
function toLobby(msg, code){ clear(); at = "lobby"; ON = false; NAME = BOTS; if(up){ T.idle(4); T.doze(true); } L.openLobby(msg, code); shown(); }
function toRoom(){ clear(); at = "room"; ON = true; if(up){ T.idle(4); T.doze(true); } L.openRoom(); shown(); }
/* 牌桌還在搬進來（剛開網頁）就按了：等它好 */
const whenUp = f => { if(up) return true; const h = ++hop; booted.then(() => { if(h === hop) f(); }); return false; };
function toTable(live){ if(!whenUp(() => toTable(live))) return; clear(); at = "table"; ON = true; M = G = null; L.close(); T.doze(false); T.idle(NET.room.seats.length); $("table").inert = false; $("bar").hidden = $("seats").hidden = false; $("nowHand").textContent = $("nowOf").textContent = ""; $("seats").replaceChildren(); grab(cv); ONLINE.start(live); shown(); }
function toSolo(){
  if(!up){ clear(); at = "start"; ON = false; L.close(); $("start").classList.add("loading"); $("start").hidden = false; shown(); return whenUp(toSolo); }
  ON = false; NAME = BOTS; L.close(); T.doze(false); menu(); shown(); grab($("go")); }
const entered = d => { if(d.room.phase === "lobby") toRoom(); else toTable(false); };
const login = next => { location.href = "../login.html?next=" + encodeURIComponent(location.pathname + (next || "")); };

const ONLINE = createOnline({NET, T, hidden:() => document.hidden, rate:() => Math.max(RATE.mid, RATE[pref.speed] || 1), ui:{
  set(m, g){ M = m; G = g; if(tags.length && tags.length !== g.n) tags = []; fresh(); now = g.phase === "play" ? g.turn : -1; plates(); },
  deal(first){ now = -1; plates(); return T.load(G, {deal:true, first}); },
  before(e){ now = e.s; say(""); plates(); },
  ask(can, answer){ now = 0; say(can.cover ? "蓋一張" : ""); plates(); T.ask(can); choose = id => { choose = null; kb = null; say(""); answer(id); }; },
  closeAsk(){ if(choose){ choose = null; kb = null; say(""); T.ask(null); } },
  result(m, g, first){ M = m; if(first) guard(over()); else nextBtn(); },
  closeResult(){ $("foot").hidden = true; }
}});
/* 排七自己的字與規則（形狀見 ../mahjong/lobby.js 檔尾的 MAHJONG） */
const L = createLobby({NET, sb, act:{solo:toSolo, rules:openRules, pref:openPref, login, entered, left:() => toLobby(), records:openRecords}, sfx:{tap:() => snd.lift()}, game:{
  name:"排七", results:"sv_results", invite:"來玩排七，房號 ", max:E.MAX, min:E.MIN, few:"至少要三個人", keys:["rounds"], first:{rounds:5},
  show:c => [["打幾局", c.rounds + " 局"]], sums:() => [["輸的人付", "自己蓋的點數"], ["贏家一張都沒蓋", "×" + E.PAY.clean], ["自己蓋超過 " + E.PAY.burstOver + " 點", "×" + E.PAY.burst], ["贏家手上最後一張是 7", "×" + E.PAY.tail7]],
  picks:c => [["打幾局", "rounds", [1, 5, 10].map(n => [n, n + " 局", n === c.rounds]), v => ({rounds:+v})]],
}});
NET.on("room", () => {
  if(!ON || !NET.room) return; const lobby = NET.room.phase === "lobby";
  if(at === "room" && !lobby) return toTable(true);
  /* 有人按了「再打一場」：正在看整場結果的人不搶走畫面，等他自己按。停在某一局結算的人（手機放下、醒來時大家打完了）要帶回去 */
  if(at === "table" && lobby && $("res").hidden) return toRoom();
  if(at === "table" && M && G){ seats(); plates(); nextBtn(); }
});
/* 有人斷線不會有推播：名牌自己每兩秒看一次 */
setInterval(() => { if(at === "table" && ON && NET.room && G){ plates(); nextBtn(); } }, 2000);
NET.on("out", () => toLobby(at === "room" ? "房主把你移出這一桌" : "你已經離開這一桌"));
NET.on("link", () => { $("nowNet").hidden = !NET.lost; });
/* 身分過期：鑰匙要一起丟掉。留著的話登入頁以為還登著，會一直轉回來 */
const keys = () => { try{ return Object.keys(localStorage).filter(k => /^sb-.+-auth-token/.test(k)); }catch(e){ return []; } };
NET.on("signin", () => { for(const k of keys()) localStorage.removeItem(k); login(NET.code ? "?room=" + NET.code : ""); });
document.addEventListener("visibilitychange", () => { if(!document.hidden) NET.wake(); });
addEventListener("online", () => NET.wake()); addEventListener("pageshow", e => { if(e.persisted) NET.wake(); });
$("startBack").onclick = e => { e.preventDefault(); toLobby(); };
$("back").onclick = () => {
  if(!ON){ menu(); return grab($("go")); } if(!NET.room || NET.room.phase !== "play"){ NET.leave(); return toLobby(); }
  const b = el("div", "ask"), n = el("button", "big", "留著"), y = el("button", "lnk neg", "離開"); b.append(el("p", "", "你的位子會交給電腦打，這一場回不來。"), n, y);
  n.onclick = () => dlg.close(); y.onclick = () => { dlg.close(); NET.leave(); toLobby(); }; open("離開這一桌？", b);
};
async function openRecords(){
  const box = el("div"); open("戰績", box); const r = sb && await sb.from("sv_results").select("finished_at,score,rank,opponents").order("finished_at", {ascending:false}).limit(50), l = r && r.data;
  if(!l || !l.length) return box.append(el("p", "empty", l ? "還沒有打完的紀錄" : "連不上"));
  const t = el("table", "log wide"), h = el("thead"), b = el("tbody"), line = (tag, cells) => { const tr = el("tr"); cells.forEach(([x, c]) => { const d = el(tag, c, x); if(tag === "th") d.scope = "col"; tr.append(d); }); return tr; };
  h.append(line("th", [["日期"], ["同桌", "who"], ["名次"], ["輸贏"]])); l.forEach(x => { const d = new Date(x.finished_at); b.append(line("td", [[d.getMonth() + 1 + "/" + d.getDate()], [(x.opponents || []).join("、"), "who"], [x.rank], [sign(x.score), tone(x.score)]])); }); t.append(h, b); box.append(t);
}

/* 網址上帶來的：朋友的連結（?room=）、登入前按了「開一桌」（?open=1）。用過就擦掉，不然離開之後重新整理又被拉回去。
   ⚠️ 要等確定登入著才擦：沒登入的話登入頁要帶著它回來 */
function fromUrl(){
  const u = new URL(location.href), room = (u.searchParams.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  return {room:/^[A-Z0-9]{4}$/.test(room) ? room : "", open:u.searchParams.has("open"), wipe(){ for(const k of ["room", "open", "code", "state", "error", "error_code", "error_description"]) u.searchParams.delete(k); history.replaceState(null, "", u.pathname + u.search); }};
}
window.started = true;      /* 整支接好了：之後的錯不再算「載不出來」（index.html） */
(async () => {
  setOn(!!pref.sound); CHAT = createChat({NET, where:() => ON && (at === "room" || at === "table") ? at : "", myTurn:() => !!choose});
  /* 有地方要回去（朋友的連結、剛才那一桌）就先不秀大廳，免得閃一下。剛從 Google 轉回來（?code=）鑰匙正在換，也算登入著 */
  const url = fromUrl(), had = keys().length > 0 || new URLSearchParams(location.search).has("code"), last = NET.last(); if(!had && url.room && sb) return login("?room=" + url.room);
  if(!(had && (url.room || url.open || last))) toLobby();
  window.SV = {T, E, NET, ONLINE, L, CHAT, get at(){ return at; }, get on(){ return ON; }, get phase(){ return phase; }, get choosing(){ return !!choose; }, get M(){ return M; }, get G(){ return G; }};
  T.boot(cv, ["cards.webp", "back.webp"], fetch("cards.json").then(r => r.json())).then(() => {
    if(pref.fx !== "auto") T.setFx(pref.fx); T.setPlates(() => { plates(); if($("say").classList.contains("on")) say($("say").textContent); }); up = true; if(at === "lobby" || at === "room") T.doze(true); onUp(); requestAnimationFrame(() => requestAnimationFrame(() => { $("table").classList.add("on"); window.__ready = true; }));
  }, e => { console.error(e); window.fail("牌桌載不出來", "網路通了之後重新整理一次。"); });
  const inn = await NET.boot(); if(!inn){ if(url.room && sb) return login("?room=" + url.room); if(url.open && sb) return login("?open=1"); if(at === "") toLobby(); return; }      /* 鑰匙過期了：重新登入，回來照樣坐下 */
  url.wipe(); if(at === "lobby" && !url.room && !url.open && !last) return; if(at !== "" && at !== "lobby") return;
  if(url.open){ const d = await NET.create(); return d.error ? toLobby(d.error) : entered(d); }
  const code = url.room || last; if(!code) return; const d = await NET.join(code); if(!d.error) return entered(d);
  /* 朋友的連結進不去要講為什麼；自己上次那一桌沒了就安靜地回大廳 */
  if(d.status) NET.forget(); toLobby(url.room ? d.error : d.status ? "" : d.error, url.room || (d.status ? "" : code));
})();
