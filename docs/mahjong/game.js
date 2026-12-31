/* ============================================================
   台灣麻將 — 流程與介面
   引擎（engine.js）決定發生什麼、牌桌（table.js）決定看起來怎樣，這裡只負責：
   輪到誰就問誰、把你按的變成動作、把引擎吐出來的事件一件一件交給牌桌演。
   一個人打：引擎跑在這裡。跟朋友打：引擎跑在伺服器，照 online.js 演。兩邊共用同一套介面（ask、結算、名牌）。
   坐著的人、喊牌、台數這些演出是一題一個檔（show.js），掛在 show_kit.js 上；沒掛、掛壞了，這裡的照舊。
   ============================================================ */
import * as E from "./engine.js";
import * as TB from "./table.js";
import * as SND from "./sfx.js";
import * as V from "./veil.js";
import * as PPL from "./people_store.js";
import { castTable, grabDone, grabSeats } from "./cast.js";
import { openHand } from "./open.js";
import { createShow, STAND } from "./show_kit.js";
import { SHOWS } from "./show.js";
import { drawFace } from "./faces.js";
import { GLYPH } from "./glyphs.js";
import { createNet } from "./net.js";
import { createOnline } from "./online.js";
import { createLobby } from "./lobby.js";
import { createChat } from "./chat.js";
import { seam, hush } from "./seam.js";
import { sitDown } from "./folk.js";
import { createDrag } from "./drag.js";
import { SLOP } from "./motion.js";

const $ = id => document.getElementById(id);
const el = (tag, cls, html) => { const e = document.createElement(tag); if(cls) e.className = cls; if(html !== undefined) e.innerHTML = html; return e; };
const Q = new URLSearchParams(location.search), AUTO = Q.has("auto");
const BOTS = ["你", "淑芬", "阿財", "志明"]; let NAME = BOTS;
const WIND = ["東", "南", "西", "北"];
const num = n => (n < 0 ? "−" : "") + Math.abs(n).toLocaleString("en-US"), sign = n => (n > 0 ? "+" : "") + num(n);

/* ---- 記得的東西：設定、打到一半的牌 ---- */
const load = (k, d) => { try{ return Object.assign({}, d, JSON.parse(localStorage.getItem(k) || "{}")); }catch(e){ return Object.assign({}, d); } };
const store = (k, v) => { try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); }catch(e){ /* 無痕模式：這一場照打，關掉就沒了 */ } };
const pref = load("mj.pref", {sound:1, speed:"mid", felt:"green", back:"green", tap:matchMedia("(pointer:coarse)").matches ? 2 : 1, hint:1, fx:"auto", rounds:1, stake:"100/20"});
const RATE = {slow:.8, mid:1.1, fast:1.7};
const savePref = () => store("mj.pref", pref);
const save = () => { if(!AUTO) store("mj.save", M && !M.over && G ? {v:1, M, G, cast} : null); };

/* 連線。網址與公開金鑰跟 docs/11-up-and-down/index.html 同一組（mahjong_sync.py --check 會比對） */
const SB_URL = "https://psuchtzacdppdpltpglg.supabase.co";
const SB_KEY = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InBzdWNodHphY2RwcGRwbHRwZ2xnIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODg5NjA5MTEsImV4cCI6MjEwNDUzNjkxMX0.BOjc9PB7iieZsfE07ia18Y0o3VDwmOgDFTQheeN-ezc";
const keep = {get(k){ try{ return localStorage.getItem(k); }catch(e){ return null; } }, set(k, v){ try{ v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); }catch(e){ /* 無痕模式 */ } }};
const sb = window.supabase && window.supabase.createClient ? window.supabase.createClient(SB_URL, SB_KEY, {auth:{persistSession:true, autoRefreshToken:true, detectSessionInUrl:true, flowType:"pkce"}}) : null;
const NET = createNet({sb, url:SB_URL + "/functions/v1/mahjong", key:SB_KEY, store:keep});
let ON = false;                                       /* 現在這張桌子是連線的 */
let cast = null;                                      /* 一個人打的這一桌坐哪四位（代號），0 是我 */
let bench = null;                                     /* 開場那一頁先坐好的四位（show_start.js）：坐下去就是這幾位，不再重抽 */
/* 演出。牌桌還沒搬進來之前先放一個什麼都不做的，底下就不必每次先問有沒有 */
let SHOW = {page:"", kits:[], enter:() => Promise.resolve(), ready:() => Promise.resolve(), emit(){}, ask(){}, has:() => false, can:() => false, gate:() => Promise.resolve(null)};

let M = null, G = null, mine = null, sel = null, hov = null, scores = [0, 0, 0, 0];

/* ---- 小零件 ---- */
const glyph = (ch, bold) => { const [d] = GLYPH[ch]; return `<svg viewBox="-520 -520 1040 1040" stroke-width="${bold || 26}" stroke-linejoin="round" aria-hidden="true"><path d="${d}"/></svg>`; };
const faceCache = {};
function mini(kind){
  /* 每種牌只畫一次大圖，之後都用同一張 */
  if(!faceCache[kind]){ const c = document.createElement("canvas"); c.width = 150; c.height = 201; const g = c.getContext("2d", {willReadFrequently:true} /* 畫完馬上讀回來，見 show_win.js 的 tile */); g.scale(1.5, 1.5); g.translate(6, 7.5); g.scale(.88, .888); drawFace(g, kind); faceCache[kind] = c.toDataURL(); }
  const i = el("span", "t"); i.style.backgroundImage = `url(${faceCache[kind]})`; i.style.backgroundSize = "100% 100%"; i.setAttribute("role", "img"); i.setAttribute("aria-label", E.KIND_NAME(kind)); return i;
}
const say = t => { $("live").textContent = t; };
/* 結算那顆鈕自己拿焦點（Enter 就能下一局）。正在打字的人不搶：後面打的字會不見，按 Enter 變成按了下一局 */
const grab = b => { const a = document.activeElement; if(!a || !/^(INPUT|TEXTAREA)$/.test(a.tagName)) b.focus({preventScroll:true}); };
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"}[c]));   /* 名字是別人給的字 */

/* ================= 座位牌、喊牌 ================= */
const seats = [0, 1, 2, 3].map(() => { const s = el("div", "seat", `<u class="av" hidden></u><b></b><em hidden><span>電腦</span>代打</em><i>0</i>`); $("seats").append(s); return s; });
/* 誰坐在 r。電腦坐的位子叫那個角色的名字；名字還沒載到、素材庫拿不到，就用原本的。真人一律用自己的名字。
   抓位演到一半的時候大家還坐在原本的位子上（grabbing），演完才照新的坐 */
let grabbing = null;
const seatOf = r => { if(grabbing) r = grabbing.indexOf(r); if(ON) return NET.room ? NET.around()[r] : null; return {ch:cast ? cast[r] : "", name:BOTS[r], kind:r ? "ai" : "human", av:""}; };
function seat(r){
  const p = seatOf(r); if(!p) return {r, ch:"", name:NAME[r], kind:r ? "ai" : "me", av:"", away:false};
  return {r, ch:p.ch || "", name:p.kind === "ai" && PPL.nameOf(p.ch) || p.name, kind:r === 0 ? "me" : p.kind === "ai" ? "ai" : "human", av:p.av || "", away:ON && p.kind === "human" && !NET.live(p)};
}
/* 連線剛上桌：座位已經是抓完的樣子，「這一場有抓位」那件事卻晚一點才到。先不露名牌，不然會先看到結果 */
let seatedAs = "", shy = false;
function paintSeats(){
  if(shy && (G || grabbing)){ shy = false; $("seats").hidden = false; }
  const R = ON && NET.room ? [0, 1, 2, 3].map(seatOf) : null, now = [0, 1, 2, 3].map(seat); $("seats").classList.toggle("net", !!R); NAME = ["你", now[1].name, now[2].name, now[3].name];
  seats.forEach((s, r) => {
    const [av, b, em, i] = s.children, p = R && R[r], away = now[r].away, name = R ? now[r].name : NAME[r];
    if(b.textContent !== name) b.textContent = name; i.textContent = num(scores[r]); s.classList.toggle("bot", away); em.hidden = !away; av.hidden = !p;
    const face = p ? p.av || name : ""; if(p && av.dataset.f !== face){ av.dataset.f = face; av.textContent = name.slice(0, 1); if(p.av){ const m = new Image(); m.alt = ""; m.referrerPolicy = "no-referrer"; m.onload = () => { if(av.dataset.f === face) av.replaceChildren(m); }; m.src = p.av; } }
  });
  placedFor = ""; if(!$("seats").hidden) place();     /* 分數變長、名牌變寬：重算位置，不然會被切掉 */
  const key = JSON.stringify(now); if(key !== seatedAs){ seatedAs = key; SHOW.emit("seats", now); }
}
let placedFor = "";
function place(){
  const w = innerWidth, h = innerHeight, port = w / h < 1.02;
  const sx = h < 520 ? 18 : 16.5, P = [port ? null : TB.seatPoint(0, -12.2, 0, 16.4), TB.seatPoint(1, port ? -1 : 1, 0, sx), TB.seatPoint(2, 0, 1.4, port ? 16.4 : 17.6), TB.seatPoint(3, port ? 1 : -1, 0, sx)];
  const key = [w, h, P.map(p => p ? (p.x | 0) + "," + (p.y | 0) : "").join()].join("|"); if(key === placedFor) return; placedFor = key;
  const top = TB.handTop(1).y, bot = TB.handBottom().y;
  P.forEach((p, r) => {
    const s = seats[r], bw = s.offsetWidth, bh = s.offsetHeight; let x, y;
    if(!p){ x = 12; y = h - bh - 14; }
    else{
      x = p.x - bw / 2; y = p.y - bh / 2;
      /* 矮螢幕（手機橫拿）：牌架下面、對家後面都沒有空位，名牌會壓在牌上 → 改站到牌的旁邊 */
      if(r === 0){ x = Math.max(16, x); y = h - bh - 14; const f = TB.handFoot().y + 2; if(y < f){ x = TB.rackLeft().x - bw - 6; y = Math.min(h - bh - 4, Math.max(bot - bh, f)); } }
      if(r === 2 && TB.seatPoint(2, 0, 1.4, 13).y < 14 + bh) x = Math.max(TB.seatPoint(2, -8.2, 0, 13).x, TB.seatPoint(2, 8.2, 0, 13).x) + 10;
    }
    if(port && r) y = Math.max(58, TB.seatPoint(2, 0, 1.4, 16.4).y - bh / 2);
    const o = SHOW.ask("plate", {r, x, y, w:bw, h:bh, port, el:s}); if(o){ x = o.x; y = o.y; }
    x = Math.max(8, Math.min(w - bw - 8, x)); y = Math.max(r === 2 && port ? 58 : 10, Math.min(h - bh - 4, y));
    s.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`;
  });
  /* 選項與聽牌：直式放在手牌下面（拇指的位置），其他放在手牌上緣 */
  const A = $("act").style, W = $("wait").style;
  if(port){ const y = Math.min(h - 148, bot + 14); A.top = y + "px"; A.bottom = "auto"; W.top = y + 76 + "px"; W.bottom = "auto"; }
  else{ A.top = "auto"; A.bottom = h - top + 14 + "px"; W.top = "auto"; W.bottom = h - top + 14 + "px"; }
}
function paint(){
  if(!G) return paintSeats();
  $("nowHand").textContent = `${WIND[G.round]}風${WIND[(G.dealer - M.first + 4) % 4]}局`;
  $("nowStreak").textContent = G.streak ? `連${G.streak}` : ""; $("nowStreak").hidden = !G.streak;
  paintSeats();
}
const paintLeft = () => { const d = TB.view(), n = d ? String(Math.max(0, d.tail - d.head - E.LEFTOVER)) : ""; if(d && $("nowLeft").textContent !== n) $("nowLeft").textContent = n; };
const turnTo = r => seats.forEach((s, i) => s.classList.toggle("on", i === r));
TB.setOnCall((r, word, big) => {
  if(SHOW.ask("call", r, word, !!big)) return;
  const p = r ? TB.seatPoint(r, 0, 1, 8.6) : TB.seatPoint(0, 0, 1, 7.4), c = el("div", "call" + (big ? " win" : ""), glyph(word, 34)), s = Math.min(innerWidth, innerHeight) * (big ? .30 : word === "補" ? .10 : .17);
  p.x = Math.max(s / 2 + 8, Math.min(innerWidth - s / 2 - 8, p.x));
  c.style.cssText = `transform:translate(${p.x}px,${p.y}px);--s:${s | 0}px`; $("calls").querySelectorAll(`[data-r="${r}"]`).forEach(x => x.remove()); c.dataset.r = r; $("calls").append(c); setTimeout(() => c.remove(), big ? 1750 : 950);
});

/* ================= 聽牌 ================= */
function waitsAfter(k){
  const P = G.p[0], c = E.counts(P.hand); if(k !== null) c[k]--;
  return E.shanten(c, P.melds.length) === 0 ? E.waits(c, P.melds.length) : [];
}
function paintWait(){
  const w = $("wait"); let W = [];
  if(pref.hint && G && G.phase !== "over" && !dealing){
    if(mine && mine.own){ const id = hov !== null ? hov : sel; if(id !== null) W = waitsAfter(E.kindOf(id)); }
    else if(!mine && G.p[0].hand.length % 3 === 1) W = waitsAfter(null);
  }
  if(SHOW.ask("waits", W)){ w.hidden = true; return; }
  if(!W.length || !$("act").hidden && innerWidth >= innerHeight){ w.hidden = true; return; }
  const vis = E.seen(G, 0); w.innerHTML = glyph("聽");
  for(const k of W){ const s = el("span"), n = Math.max(0, 4 - vis[k]); s.append(mini(k), el("i", "", String(n))); if(!n) s.className = "none"; w.append(s); }
  w.hidden = false;
}

/* ================= 你的回合 ================= */
/* 等你按。mine 有值＝現在在等你；done 只會叫一次 */
function ask(o, done, until, total){
  const me = mine = {own:o.own, o, until:until || null, total:total || 0, answer(a){ if(mine !== me) return; closeAsk(a); done(a); }};
  /* 選著的那張要還在手上才算。選到一半離開、開了新的一場，它會是上一場的牌：這副牌沒有那一種，算聽牌就倒扣成負的、拆不完 */
  if(!G.p[0].hand.includes(sel)) sel = null; if(!G.p[0].hand.includes(hov)) hov = null;
  if(o.own){ turnTo(0); const d = G.p[0].drew; say("輪到你" + (d !== null && d !== undefined ? "，摸到" + E.KIND_NAME(E.kindOf(d)) : "")); paintActs(ownActs(o)); hoverAt(lastPt); }
  else{ TB.mark(G.claims.id, true); say(NAME[G.claims.from] + "打" + E.KIND_NAME(E.kindOf(G.claims.id))); paintActs(claimActs(o), E.kindOf(G.claims.id)); SND.sfx.tap({}); }
  if(until) burn(until, total); paintWait(); if(CHAT) CHAT.paint(); SHOW.emit("ask", me);
}
/* 吃碰有時間：線燒完還沒按就是過。伺服器那邊也在數，這裡先送，大家少等一秒 */
let fuse = 0;
function burn(until, total){
  const left = Math.max(0, until - NET.now()), a = $("act"); clearTimeout(fuse); a.style.setProperty("--from", Math.min(1, left / total).toFixed(3)); a.style.setProperty("--dur", left + "ms"); a.classList.add("timed");
  const me = mine; fuse = setTimeout(() => me.answer({t:"pass"}), left);
}
function closeAsk(a){
  const was = mine; if(drag.id !== null){ drag.cancel(); downId = null; }
  clearTimeout(fuse); $("act").classList.remove("timed"); if(mine && !mine.own && G.claims) TB.mark(G.claims.id, false);
  mine = null; sel = hov = null; TB.liftOnly([]); TB.same(null); $("act").hidden = true; $("act").classList.remove("else"); acts = []; $("wait").hidden = true; if(CHAT) CHAT.paint(); if(was) SHOW.emit("answer", {a:a || null, own:was.own});
}
const ownActs = o => {
  const L = []; if(o.win) L.push({g:"胡", key:"h", main:true, a:{t:"win"}});
  if(o.kong.length === 1) L.push({g:"槓", key:"k", a:{t:"kong", k:o.kong[0].k}});
  else if(o.kong.length) L.push({g:"槓", key:"k", sub:o.kong.map(x => ({tiles:[x.k, x.k, x.k, x.k], a:{t:"kong", k:x.k}}))});
  return L;
};
const claimActs = o => {
  const L = [], k = E.kindOf(G.claims.id); if(o.win) L.push({g:"胡", key:"h", main:true, a:{t:"win"}});
  if(o.kong) L.push({g:"槓", key:"k", a:{t:"kong"}});
  if(o.pong) L.push({g:"碰", key:"p", a:{t:"pong"}});
  const chi = o.chi || []; if(chi.length === 1) L.push({g:"吃", key:"c", a:{t:"chi", pair:chi[0]}});
  else if(chi.length) L.push({g:"吃", key:"c", sub:chi.map(q => ({tiles:q.concat(k).sort((a, b) => a - b), a:{t:"chi", pair:q}}))});
  L.push({word:"過", key:"Escape", a:{t:"pass"}});
  return L;
};
const ACT_NAME = {"胡":"胡", "槓":"槓", "碰":"碰", "吃":"吃"};
let acts = [], actFor;
function paintActs(L, what){
  const box = $("act"); box.innerHTML = ""; acts = L; actFor = what; if(!L.length){ box.hidden = true; return; }
  if(what !== undefined){ const t = mini(what); t.classList.add("what"); t.style.setProperty("--w", "36px"); box.append(t); }
  for(const x of L){
    const b = el("button", x.g ? "w" + (x.main ? " main" : "") : "", x.g ? glyph(x.g) : x.word || ""); if(x.g) b.setAttribute("aria-label", ACT_NAME[x.g]);
    if(x.tiles){ b.className = "w"; const s = el("span", "set"); for(const k of x.tiles){ const t = mini(k); t.style.setProperty("--w", "30px"); s.append(t); } b.append(s); b.style.minWidth = "0"; b.style.padding = "0"; b.setAttribute("aria-label", x.tiles.map(k => E.KIND_NAME(k)).join(" ")); }
    b.onclick = () => press(x); box.append(b);
  }
  /* 有人要自己畫這一列（字浮在桌上）：原本的留在頁面裡但看不見，鍵盤照樣能按 */
  box.hidden = false; box.classList.toggle("else", !!SHOW.ask("acts", {list:L, what:what === undefined ? null : what, own:mine.own, press, box}));
  box.style.animation = "none"; void box.offsetWidth; box.style.animation = ""; placedFor = ""; place();
}
/* 演出把它蓋掉的那一塊還回來、或剛要接手：照現在的樣子重畫 */
function redraw(slot){ if(slot === "plate"){ placedFor = ""; if(!$("seats").hidden) place(); } if(slot === "acts" && mine && acts.length) paintActs(acts, actFor); if(slot === "waits" && G) paintWait(); }
function press(x){
  if(!mine) return; SND.unlock(); SND.sfx.tap({});
  if(x.sub) return paintActs(x.sub.concat(mine.own ? [{word:"返回", back:1}] : [{word:"過", key:"Escape", a:{t:"pass"}}]), mine.own ? undefined : E.kindOf(G.claims.id));
  if(x.back) return paintActs(ownActs(mine.o));
  mine.answer(x.a);
}

/* ---- 手牌：滑鼠滑過就抬、點一下打；手指點一下抬、再點一下打，或黏著手指推出去、放手才打（drag.js） ---- */
const stage = $("table"), drag = createDrag(TB); let lastPt = null, downId = null, downAt = null, lastTouch = 0;
const canPlay = () => mine && mine.own;
function setHov(id){ if(id === hov) return; hov = id; if(id !== null) SND.sfx.hover({}); show(); }
function show(){ const id = hov !== null ? hov : sel; TB.liftOnly(id === null ? [] : [id]); TB.same(id === null ? null : id); stage.style.cursor = id !== null && canPlay() ? "pointer" : ""; paintWait(); }
function hoverAt(p){ if(!p || !G || G.phase === "over") return; setHov(TB.pick(p.x, p.y, 3)); }
function toss(id){ if(!canPlay()) return; mine.answer({t:"discard", id}); }
stage.addEventListener("pointermove", e => {
  if(e.pointerType === "mouse"){ lastPt = {x:e.clientX, y:e.clientY}; hoverAt(lastPt); return; }
  if(!downAt || e.pointerId !== downAt.pid) return;   /* 另一根手指靠在桌上動一下，不是在推這張牌 */
  if(drag.id !== null) return drag.move(e);
  /* from＝從哪裡開始算在推。橫著滑到另一張、或還沒輪到我，都從現在重新算：不然滑了半天才往上一點點，就被當成推得很遠 */
  if(downId === null) return; if(!canPlay()) downAt.from = [e.clientX, e.clientY];
  const up = downAt.from[1] - e.clientY; if(up > SLOP && up > Math.abs(e.clientX - downAt.from[0]) && canPlay() && drag.start(downId, e, downAt.from[1])){ try{ stage.setPointerCapture(e.pointerId); }catch(x){ /* 手指剛好離開 */ } return; }
  if(Math.abs(e.clientX - downAt.x) > 8){ const id = TB.pick(e.clientX, e.clientY, 14); if(id !== null && id !== sel){ sel = downId = id; downAt.fresh = true; downAt.from = [e.clientX, e.clientY]; SND.sfx.hover({}); show(); } }
});
stage.addEventListener("pointerleave", () => { lastPt = null; setHov(null); });
/* 還蓋著、剛掀開就按下去的不算：心急的人按了「繼續」會在同一個地方一直點，桌子一接回來，點的剛好是一張手牌，兩下就打出去了。
   那一串沒停（同一個地方、隔不到四百毫秒）就還是同一串，停一下再按、或按別的地方才算。
   擋在最外面：手牌、推牌、原本那排鈕、演出自己畫在桌上的「碰」「胡」都從這一下開始，各擋各的一定會漏。頂列、結算、對話框、打字不擋。
   換我了、倒數在走的不受影響，看清楚了馬上按得到 */
let dud = null;
const deaf = e => {
  if(at !== "table" || !G || grabbing || e.target.closest && e.target.closest("#bar,#res,dialog,input,textarea")) return;
  if(e.type === "pointerdown"){
    const same = dud && e.timeStamp - dud.t < 400 && Math.hypot(e.clientX - dud.x, e.clientY - dud.y) < 24; dud = seam.blur || same ? {t:e.timeStamp, x:e.clientX, y:e.clientY} : null;
    if(dud && drag.id === null) downAt = downId = null;
  }
  /* 按下去那一下不算，跟著來的「點」也不算。鍵盤按的（detail 0）沒有按下去那一下 */ if(e.type === "click" && !e.detail ? seam.blur : dud){ e.stopPropagation(); e.preventDefault(); }
};
for(const n of ["pointerdown", "click"]) addEventListener(n, deaf, true);
stage.addEventListener("pointerdown", e => {
  SND.unlock(); if(!G || G.phase === "over" || drag.id !== null) return;      /* 正在推一張牌：另一根手指碰到桌子不算數 */
  const touch = e.pointerType !== "mouse"; if(touch) lastTouch = e.timeStamp;
  const id = TB.pick(e.clientX, e.clientY, touch ? 14 : 3); downAt = {x:e.clientX, y:e.clientY, fresh:id !== sel, pid:e.pointerId, from:[e.clientX, e.clientY]}; downId = id;
  if(id === null){ sel = null; show(); return; }
  if(touch || pref.tap === 2){ if(sel !== id){ sel = id; SND.sfx.hover({}); show(); } }
});
stage.addEventListener("pointerup", e => {
  if(!downAt || e.pointerId !== downAt.pid) return;
  const id = downId, up = downAt.from[1] - e.clientY; downId = null;
  if(drag.id !== null){ if(drag.end(e, up, canPlay(), () => SND.sfx.stand && SND.sfx.stand({gain:.4}))) toss(id); else{ sel = null; show(); } return; }
  if(id === null || !canPlay()) return; if(up > 46 && e.pointerType !== "mouse") return toss(id);      /* 甩得太快，牌還來不及跟上就放手了 */
  if(TB.pick(e.clientX, e.clientY, 14) !== id) return;
  if(pref.tap === 1 || !downAt.fresh) toss(id);
});
stage.addEventListener("pointercancel", e => { if(!downAt || e.pointerId !== downAt.pid) return; downId = null; if(drag.id !== null){ drag.cancel(); sel = null; show(); } });
/* 關掉設定後焦點回到頂列那顆鈕，左右鍵就選不了牌：回到桌上 */
$("dlg").addEventListener("close", () => setTimeout(() => { const a = document.activeElement; if(at === "table" && a && a.closest && a.closest("#bar")) a.blur(); }));
addEventListener("keydown", e => {
  if($("dlg").open || !G || !mine || seam.blur || L.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest && e.target.closest("input")) return;
  const x = acts.find(a => a.key && a.key.toLowerCase() === e.key.toLowerCase() && !$("act").hidden); if(x){ e.preventDefault(); return press(x); }
  if(!mine.own || e.target.closest && e.target.closest("button,a")) return;
  const D = TB.view(), row = D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]), cur = row.indexOf(hov !== null ? hov : sel);
  if(e.key === "ArrowLeft" || e.key === "ArrowRight"){ e.preventDefault(); hov = null; const n = cur < 0 ? row.length - 1 : (cur + (e.key === "ArrowLeft" ? -1 : 1) + row.length) % row.length; sel = row[n]; SND.sfx.hover({}); say(E.KIND_NAME(E.kindOf(sel))); show(); }
  else if((e.key === "Enter" || e.key === " " || e.key === "ArrowUp") && cur >= 0){ e.preventDefault(); toss(row[cur]); }
});

/* ================= 一局的流程 ================= */
let run = 0;                                          /* 換場、重來時舊的流程要自己停：每次開場發一個號碼 */
async function perform(ev, me){
  for(const e of ev){
    if(me !== run) return false;
    if(e.e === "wall") continue;
    if(e.e === "turn") turnTo(e.seat);
    if(e.e === "discard" && e.seat) say(NAME[e.seat] + "打" + E.KIND_NAME(E.kindOf(e.id)));
    if(e.e === "over"){ turnTo(-1); if(V.showOf) e.show = V.showOf(G); }      /* 四家的牌都攤開 */
    await TB.play(e); paintLeft(); if(me === run && !/^(take|sort|flower)$/.test(e.e)) hearing();
  }
  return me === run;
}
/* 我剛聽牌。只看自己的：別家聽了沒有，畫面不准知道 */
let ting = false;
function hearing(){
  if(!G || G.phase === "over" || G.p[0].hand.length % 3 !== 1) return; const w = waitsAfter(null), was = ting; ting = w.length > 0; if(ting && !was) SHOW.emit("ting", {seat:0, waits:w});
}
async function hand(ev, me){
  if(ev){ $("nowLeft").textContent = 144 - E.LEFTOVER; await TB.newHand(G); paint(); paintLeft(); if(!await perform(ev, me)) return; }
  while(G.phase !== "over"){
    if(me !== run) return;
    const w = E.waiting(G), bot = AUTO ? w[0] : w.find(s => s !== 0); let s = bot, a;
    if(bot === undefined){ s = 0; if(G.phase === "claim") await TB.wait(120); a = await new Promise(r => ask(E.options(G, 0), r)); if(me !== run) return; }
    else{
      a = E.think(G, s);
      /* 想一下：摸進來就打的快一點；手上有得選的慢一點 */
      if(G.phase === "discard") await TB.wait(300 + Math.random() * 380 + (a.t !== "discard" ? 260 : 0));
      else if(w.length === 1 && a.t !== "pass") await TB.wait(260);
      if(me !== run) return;
    }
    const out = E.act(M, G, s, a); if(!out) throw new Error("引擎不收這一步：" + JSON.stringify(a));
    save(); if(!await perform(out, me)) return;
    if(Q.has("audit")){ const bad = TB.audit(G); if(bad.length) throw new Error("畫面跟引擎對不上：" + bad.join("；")); }
  }
  await result(me);
}
const guard = p => p.catch(e => { console.error(e); fail("牌桌卡住了", "這一局還留著，重新整理就會回到剛才的地方。"); });

/* 開一場。again＝同一桌再打一場，坐著的還是那幾位 */
function begin(cfg, again){
  run++; mine = null; ON = false; G = null; grabbing = null; if(!again || !cast) cast = bench || castTable(keep.get("mj.ch"), Math.random); bench = null; try{ sessionStorage.setItem("mj.solo", "1"); }catch(e){ /* 無痕模式 */ } const [b, u] = pref.stake.split("/").map(Number);
  M = E.newMatch(Object.assign({seed:(Math.random() * 1e9) | 0, base:b, unit:u, rounds:pref.rounds, dealer:Math.floor(Math.random() * 4)}, cfg || {}));
  scores = M.scores.slice(); if(cfg || !SHOW.can("grab")) return deal();
  /* 抓位：先抽好，換到新的位子、莊家定了，再從原本的位子開始演。演不出來、演太久，就直接照抽好的開打 */
  const g = grabSeats(n => Math.floor(Math.random() * n)), d = grabDone(g), was = cast; cast = d.who.map(p => was[p]); M.first = M.dealer = d.dealer; clearBar(); paint();
  const me = run; guard(opening(g).then(() => { if(me === run) deal(); }));
}
/* 抓位那一段。單機、連線都走這裡；g 是從我原本的座位看出去的（cast.js 的 grabSeats） */
async function opening(g){
  const me = run; grabbing = grabDone(g).who; paintSeats();
  try{ await SHOW.ready(4000); if(me === run) await SHOW.gate("grab", {grab:g, seats:[0, 1, 2, 3].map(seat)}, 50000); }
  finally{ if(me === run){ grabbing = null; paintSeats(); } }
}
function deal(){ land(); const s = E.startHand(M); G = s.G; ting = false; save(); scores = M.scores.slice(); paint(); guard(hand(s.ev, run)); }
function resume(s){ run++; mine = null; ON = false; grabbing = null; cast = Array.isArray(s.cast) && s.cast.length === 4 ? s.cast.slice() : bench || castTable(keep.get("mj.ch"), Math.random); bench = null; try{ sessionStorage.setItem("mj.solo", "1"); }catch(e){ /* 無痕模式 */ } M = s.M; G = s.G; scores = M.scores.slice(); if(G.phase === "over") scores = scores.map((x, i) => x - G.result.delta[i]); TB.restore(Object.assign({}, G, V.openSeats && {open:V.openSeats(G)})); paint(); paintLeft(); turnTo(G.phase === "discard" ? G.turn : -1); relaid(); const me = run; guard(unveil().catch(e => console.error(e) /* 讓換頁好看的，壞了照打 */).then(() => { if(me === run) return hand(null, me); })); }
/* 桌邊的人從上一頁坐著的樣子接過來（folk.js）：兩頁各擺各的，圖淡到一半臉就疊成兩層 */
const greet = () => { const K = SHOW.kit && SHOW.kit("sit"), L = seam.meet(); if(K) sitDown(K, L); };
/* 接回打到一半的桌子：鏡頭不滑，馬上可能就輪到你。桌邊三位要重新請，還沒到齊就掀開，圖淡到一半臉才一張一張冒出來：等他們坐下，最多九百毫秒。
   掀開了才回來：單機的牌局等到這時候才往下走，不然圖還蓋著別家就先打了一張 */
async function unveil(){
  if(!seam.on) return; const me = run, t = performance.now(), left = () => 900 - (performance.now() - t); await SHOW.ready(900); if(me !== run) return; greet();
  while(me === run && left() > 0 && SHOW.bag && SHOW.bag.sit && SHOW.bag.sit.missing()) await beat(); /* 人到的那一格才擺，再下一格才畫得出來 */ await beat(); await beat(); if(me === run) seam.lift(240);
}
/* 沒有抓位那一段（檔案載不到）：直接坐到牌桌前 */
const land = () => { if(!seam.on) return; greet(); seam.land(); };
/* 整桌重擺好了、現況也換成新的了：這時候才跟演出說，早一步它看到的是舊的牌局 */
let laid = false;
function relaid(){ ting = false; if(G.phase !== "over" && G.p[0].hand.length % 3 === 1) ting = waitsAfter(null).length > 0; if(laid){ laid = false; SHOW.emit("restore", G); } }

/* ================= 結算 ================= */
/* 結算蓋上來時，後面的頂列要一起停用：只變透明的話，鍵盤還是按得到看不見的按鈕 */
const showRes = on => { const was = !$("res").hidden; $("res").hidden = !on; $("bar").inert = on; if(was && !on) SHOW.emit("settled"); };
/* 結算頁畫好、露出來了。live()＝還在看這一頁嗎（計時器用） */
const settle = (btn, live) => { SHOW.emit("settle", {box:$("res"), btn, live, res:G.result, wins:G.result.wins, delta:G.result.delta, scores:M.scores.slice(), seats:[0, 1, 2, 3].map(seat), names:NAME.slice(), hands:[0, 1, 2, 3].map(r => openHand(G, r))}); setTimeout(() => { if(!$("res").hidden) TB.retryFx(); }, 3000); };
const title = html => { const h = el("h2", "", html); h.id = "resT"; return h; };
function tallyUp(live){
  const res = G.result, box = $("res"); let more1 = []; box.innerHTML = ""; $("wait").hidden = true;
  if(res.draw){ SND.sfx.draw({}); box.append(title("流局")); $("res").dataset.kind = "draw"; }
  else{
    const w = res.wins[0], P = G.p[w.seat], N = E.tally(w), who = NAME.map(esc); box.dataset.kind = "win"; more1 = N.extra;
    const how = w.flowers ? "" : w.self ? "自摸" : (w.robKong ? "搶" + who[w.from] + "的槓" : who[w.from] + "放槍");
    box.append(title(`${who[w.seat]}胡了${how ? `<small>${how}</small>` : ""}`));
    const h = el("div", "rh"), grp = (ks, c) => { const d = el("div", c || ""); ks.forEach(k => d.append(mini(k))); h.append(d); return d; };
    /* 跟桌上一樣：手裡的大、在前面，吃碰亮出來的小一號，花最小。手裡的照算台的那種拆法一組一組擺，胡的那張框起來 */
    let got = null; for(const g of w.shape || [P.hand.map(E.kindOf).sort((a, b) => a - b)]){ const d = grp(g), i = g.indexOf(w.tile); if(i >= 0 && (!got || g[0] !== g[1])) got = d.children[i]; }
    if(got) got.classList.add("got"); for(const m of P.melds) grp(m.tiles.map(E.kindOf), "op"); if(P.flowers.length) grp(P.flowers.map(E.kindOf).sort((a, b) => a - b), "fl"); box.append(h);
    const t = el("div", "tai"), ol = el("ol", N.list.length > 5 ? "two" : ""), gap = Math.min(110, 660 / N.list.length); N.list.forEach(([n, v], i) => { const li = el("li", "", `<span>${n}</span><b>${v}</b>`); li.style.setProperty("--d", 260 + i * gap + "ms"); ol.append(li); setTimeout(() => { if(live() && !box.hidden) SND.sfx.tick({i}); }, 260 + i * gap); });
    if(N.list.length) t.append(ol); const d = 300 + N.list.length * gap, tot = el("div", "tot", `<b>${N.tai}</b>台`); tot.style.setProperty("--d", d + "ms"); setTimeout(() => { if(live() && !box.hidden) SND.sfx.sum({}); }, d + 40); t.append(tot); box.append(t);
  }
  const pay = el("div", "pay"); for(let r = 0; r < 4; r++) pay.append(el("div", "", `<span>${esc(NAME[r])}</span><b class="${res.delta[r] > 0 ? "pos" : res.delta[r] < 0 ? "neg" : ""}">${sign(res.delta[r])}</b><i>${num(M.scores[r])}</i>${more1.filter(x => x.seat === r).flatMap(x => x.list).map(x => `<em>${x[0]}加 ${x[1]} 台</em>`).join("")}`)); box.append(pay);
  scores = M.scores.slice(); paint();
  const go = el("div", "go"), b = el("button", "big", "下一局"); go.append(b); box.append(go); return b;
}
async function result(me){
  if(!AUTO) await SHOW.gate("settle", {res:G.result}, 6000); if(me !== run) return;      /* 桌上的人還在高興、懊惱：等他們一下 */
  const b = tallyUp(() => me === run);
  /* 這一局是不是最後一局，要等 nextHand 才知道：先在副本上問 */
  const more = E.nextHand(JSON.parse(JSON.stringify(M)), G); if(!more) b.textContent = "看結果";
  showRes(true); settle(b, () => me === run && !$("res").hidden); grab(b);
  await new Promise(r => { b.onclick = () => { SND.unlock(); SND.sfx.tap({}); r(); }; if(AUTO) setTimeout(r, +Q.get("auto") || 1400); });
  if(me !== run) return; showRes(false); E.nextHand(M, G); if(M.over){ save(); return final(); } deal();
}
/* 連線的結算。同一局會叫好幾次：有人按了「下一局」，底下那顆就換成還在等誰 */
let seenRes = "", upRes = 0, said = "";
function netResult(){
  const key = NET.room.match + ":" + G.hand; if(seenRes === "final:" + NET.room.match) return;
  if(seenRes !== key){
    seenRes = key; said = ""; const n = ++upRes, here = () => n === upRes && seenRes === key;
    if(SHOW.has("settle")){ guard(SHOW.gate("settle", {res:G.result}, 6000).then(() => { if(here() && at === "table" && G.phase === "over" && NET.room){ netTally(key, here); netWait(key); } })); return; }
    netTally(key, here);
  }
  netWait(key);
}
function netTally(key, here){
  const b = tallyUp(here); showRes(true); b.onclick = () => { SND.unlock(); SND.sfx.tap({}); if(M.over) return netFinal(); said = key; netResult(); ONLINE.ready(); }; settle(b, () => here() && !$("res").hidden); grab(b);
}
function netWait(key){
  const b = $("res").querySelector(".big"), R = NET.room; if(!b || $("res").hidden || !R) return; if(M.over){ b.textContent = "看結果"; b.disabled = false; return; }
  const on = said === key || R.ready.includes(NET.pid), wait = R.seats.filter(s => s.pid !== NET.pid && NET.live(s) && !R.ready.includes(s.pid)).map(s => s.name);
  b.disabled = on; b.textContent = on && wait.length ? "等" + wait.join("、") : "下一局";
}
function netFinal(){
  seenRes = "final:" + NET.room.match; const b = final(); b.nextSibling.after(Object.assign(el("button", "lnk", "離開"), {onclick:() => { NET.leave(); toLobby(); }}));
  b.onclick = async () => { b.disabled = true; if(NET.room && NET.room.phase === "over") await NET.api("again"); b.disabled = false; if(NET.room && NET.room.phase === "lobby") backIn(); };
}
function final(){
  const box = $("res"); box.innerHTML = ""; box.dataset.kind = "final"; box.append(title("這一場的結果"));
  const ol = el("ol", "rank"); [0, 1, 2, 3].sort((a, b) => M.scores[b] - M.scores[a]).forEach((r, i) => ol.append(el("li", "", `<em>${i + 1}</em><span>${esc(NAME[r])}</span><b>${sign(M.scores[r])}</b>`))); box.append(ol);
  const go = el("div", "go"), b = el("button", "big", "再打一場"), q = el("button", "lnk", "看計分"); q.onclick = openScore; go.append(b, q); box.append(go); showRes(true); grab(b); SND.sfx.win({}); SHOW.emit("final", {box, btn:b, seats:[0, 1, 2, 3].map(seat), scores:M.scores.slice()});
  b.onclick = () => { showRes(false); begin(null, true); }; return b;
}

/* ================= 計分、設定、規則 ================= */
const dlg = $("dlg");
function open(title, body){ $("dlgT").textContent = title; const b = $("dlgB"); b.innerHTML = ""; b.append(body); b.scrollTop = 0; if(!dlg.open) dlg.showModal(); dlg.focus({preventScroll:true}); }
$("dlgX").onclick = () => dlg.close(); dlg.addEventListener("click", e => { if(e.target === dlg) dlg.close(); });
function openScore(){
  /* 連線時這一場的牌局要到發牌才拿到：抓位那段 M 是空的，或還是上一場的 */
  if(!M || grabbing || !M.log.length) return open("計分", el("p", "empty", "還沒有打完的局"));
  const t = el("table", "log pts"); t.innerHTML = `<thead><tr><th scope="col">局</th>${NAME.map(n => `<th scope="col">${esc(n)}</th>`).join("")}</tr></thead><tbody>${M.log.map(l => `<tr><td>${WIND[l.round]}風${WIND[(l.dealer - M.first + 4) % 4]}${l.streak ? " 連" + l.streak : ""}</td>${l.delta.map(d => `<td class="${d > 0 ? "pos" : d < 0 ? "neg" : ""}">${d ? sign(d) : "0"}</td>`).join("")}</tr>`).join("")}</tbody><tfoot><tr><td>合計</td>${M.scores.map(s => `<td>${sign(s) || 0}</td>`).join("")}</tr></tfoot>`;
  open("計分", t);
}
function choice(label, key, opts, after){
  const r = el("div", "row"), o = el("div", "opts"); r.append(el("span", "", label), o); o.setAttribute("role", "group"); o.setAttribute("aria-label", label);
  const now = opts.some(x => x[0] === pref[key]) ? pref[key] : opts[0][0];
  for(const [v, n] of opts){ const b = el("button", "opt", n); b.setAttribute("aria-pressed", now === v); b.onclick = () => { pref[key] = v; savePref(); o.querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b)); if(after) after(v); SND.unlock(); SND.sfx.tap({}); }; o.append(b); }
  return r;
}
function openPref(){
  const b = el("div");
  b.append(choice("聲音", "sound", [[1, "開"], [0, "關"]], v => SND.setOn(!!v)), choice("牌局速度", "speed", [["slow", "慢"], ["mid", "普通"], ["fast", "快"]].slice(ON ? 1 : 0), v => TB.setRate(RATE[v])),
    choice("打牌", "tap", [[1, "點一下"], [2, "點兩下"]]), choice("顯示聽哪幾張", "hint", [[1, "開"], [0, "關"]], paintWait),
    choice("桌布", "felt", [["green", "墨綠"], ["wine", "酒紅"], ["navy", "藏青"]], look), choice("牌背", "back", [["green", "翠綠"], ["amber", "琥珀"], ["blue", "靛藍"]], look),
    choice("畫質", "fx", [["auto", "自動"], ["high", "高"], ["mid", "中"], ["low", "低"]], v => v === "auto" ? TB.autoFx() : TB.setFx(v)));
  open("設定", b);
}
const look = () => { TB.setLook(pref.felt, pref.back); document.documentElement.style.setProperty("--tile-back", {green:"#0c6b49", amber:"#a8650f", blue:"#1a5596"}[pref.back]); };
function openRules(){
  const T = E.TAI, rows = [["莊家", "", T.dealer], ["連莊・拉莊", "每多連一次", 2], ["門清", "沒有吃、碰、明槓", T.menqing], ["自摸", "", T.zimo], ["門清自摸", "門清、自摸，再多加一台", T.menqing + T.zimo + T.buqiu], ["搶槓", "", T.robkong], ["槓上開花", "補牌胡，補花也算", T.konghua], ["海底撈月", "最後一張自摸", T.haidi], ["河底撈魚", "最後一張放槍", T.hedi],
    ["單吊・嵌張・邊張", "只聽一張", T.single], ["圈風・門風", "各", T.wind], ["紅中・青發・白板", "各", T.dragon], ["正花", "坐東是春、梅，照順序", T.flower], ["四季・四君子", "一組收齊", T.flowerset], ["平胡", "五組順子，沒有字和花，聽兩面，不是自摸", T.pinghu], ["全求人", "手上只剩一張，別人放槍", T.quanqiu],
    ["三暗刻", "", T.an3], ["碰碰胡", "", T.pong], ["小三元", "", T.xiaosan], ["混一色", "", T.hunyi], ["四暗刻", "", T.an4], ["五暗刻", "", T.an5], ["大三元", "", T.dasan], ["小四喜", "", T.xiaosi], ["清一色", "", T.qingyi], ["嚦咕嚦咕", "七對加一組刻子", T.ligu], ["八仙過海・七搶一", "", T.baxian], ["大四喜", "", T.dasi], ["字一色", "", T.ziyi], ["地胡", "", T.di], ["天胡", "", T.tian]];
  const b = el("div", "rules"); b.innerHTML = `<h3>怎麼贏</h3><p>手上十六張，輪到你摸一張、打一張。湊成五組再加一對就胡。一組是三張一樣的，或同花色連號的三張。</p>
<h3>吃、碰、槓</h3><p>上家打的可以吃成順子。任何一家打的，手上有兩張一樣就能碰，有三張就能槓。槓完從牌尾補一張。搶同一張牌時，胡最先，再來是碰和槓，最後是吃。</p>
<h3>花牌</h3><p>摸到花就亮出來，從牌尾補一張。</p>
<h3>放槍、截胡、過水</h3><p>兩家都能胡同一張，順位近的先胡。放掉可以胡的牌，要等自己再摸過牌，才能胡別人打的同一張。</p>
<h3>流局、連莊</h3><p>剩十六張不摸，還沒有人胡就是流局。莊家胡或流局，莊家連莊。</p>
<h3>算錢</h3><p>底加上台數乘以每台的錢。自摸三家付，放槍一家付。跟莊家有關的那一份，加莊家和連莊的台。</p>
<h3>台數</h3><table><thead class="sr"><tr><th scope="col">名目</th><th scope="col">條件</th><th scope="col">台數</th></tr></thead><tbody>${rows.map(r => `<tr><td>${r[0]}</td><td>${r[1]}</td><td>${r[2]}</td></tr>`).join("")}</tbody></table><p class="by">牌聲錄音：<a href="https://freesound.org/s/156668/" target="_blank" rel="noopener">Mahjong.wav</a>，RTB45，<a href="https://creativecommons.org/licenses/by/4.0/deed.zh-hant" target="_blank" rel="noopener">CC BY 4.0</a>，經剪輯</p>`;
  open("規則", b);
}
$("bScore").onclick = openScore; $("bPref").onclick = openPref; $("bRules").onclick = openRules;

/* ================= 開場 ================= */
function fail(t, why){ hush.up(); const f = el("div", "fail"); f.append(el("h2", "", t), el("p", "", why)); const b = el("button", "big", "重新整理"); b.onclick = () => location.reload(); f.append(b); document.body.append(f); }
function menu(){
  const s = $("start"), old = load("mj.save", {}), has = old.v === 1 && old.G; at = "start"; saved = !!has; s.classList.remove("off"); s.hidden = false; const p = $("pick"); p.innerHTML = "";
  if(!has) p.append(choice("", "rounds", [[1, "一圈"], [2, "兩圈"], [4, "一將"]]), choice("", "stake", [["50/20", "底 50 台 20"], ["100/20", "底 100 台 20"], ["300/100", "底 300 台 100"]]));
  p.querySelectorAll(".row > span").forEach(x => x.remove()); p.querySelectorAll(".opts").forEach((x, i) => x.setAttribute("aria-label", ["打多久", "底台"][i]));
  $("go").textContent = has ? "回到牌桌" : "坐下"; $("resume").hidden = !has; SHOW.enter("start"); SHOW.emit("menu", {has:saved});
  /* 桌邊的房間蓋著這一頁（show_start.js 把它藏起來）的話，走的時候直接收掉。照樣淡出的話，房間一拆它就露出來，像跳錯頁 */
  const leave = fn => { SND.unlock(); if(getComputedStyle(s).visibility === "hidden") s.hidden = true; else{ s.classList.add("off"); setTimeout(() => { if(at !== "start") s.hidden = true; }, 420); } $("bar").hidden = false; $("seats").hidden = false; fn(); };
  /* 按了「繼續」桌子就在收了，這一頁剩下的那顆不算：清掉的會是已經接回來在打的那一局 */
  const here = () => at === "start" && !leaving;
  $("go").onclick = () => { if(here()) depart(() => leave(() => { at = "table"; if(!has){ G = null; clearBar(); } onTable(() => { if(has) return resume(old); if(!seam.on) TB.arrive(); begin(); }); }), null, has); };
  $("resume").onclick = () => {
    if(!here()) return; const l = WIND, g = old.G, b = el("div", "ask"), y = el("button", "lnk neg", "重新開始"), n = el("button", "big", "留著"); b.append(el("p", "", `打到${l[g.round]}風${l[(g.dealer - old.M.first + 4) % 4]}局的牌和輸贏會清掉。`), n, y);
    n.onclick = () => dlg.close(); y.onclick = () => { dlg.close(); if(!here()) return; store("mj.save", null); p.innerHTML = ""; menu(); }; open("重新開始這一場？", b);
  };
}

/* ================= 現在在哪一頁 =================
   大廳 → 房間 → 牌桌（連線），或 大廳 → 開場 → 牌桌（一個人）。換頁只有這幾支，別處不准自己藏自己開 */
let at = "", dealing = false, saved = false, CHAT = null;
const clearBar = () => { $("nowHand").textContent = $("nowLeft").textContent = ""; $("nowStreak").hidden = true; };
let hop = 0;   /* 換頁的號碼：等牌桌載入的那次換頁，等到時人已經去了別頁就作廢 */
/* 從等待的畫面坐到牌桌前：它的字先淡掉，再把最後那一格蓋上（seam.js），底下才換成牌桌。蓋著的那張由接手的人掀開：抓位、發牌、或接回打到一半的桌子 */
let furniture = null, leaving = false;
/* 從大廳、從牌桌（再打一場）走進等人的那一頁：底先鋪上，再搬。鋪著的那塊由 dawn 收。不鋪的話，等待的畫面站好之前（最多一秒半）看到的是原本那一頁，接著桌子從黑的淡進來 */
function walkIn(f){ if(at !== "lobby" && at !== "table") return f(); if(leaving) return; leaving = true; const h = hop; hush.down().then(() => { if(h !== hop) return; leaving = false; f(); }); }
/* 這一頁站好了才讓人看：等待的畫面搬進來（body.r2on）之後再多畫兩格。頭像拿不到就是原本那一頁露出來，所以最多等一秒半 */
const beat = () => Promise.race([new Promise(requestAnimationFrame), new Promise(r => setTimeout(r, 120))]);
async function dawn(){
  if(!hush.on) return; const h = hop, t0 = performance.now(), room = at !== "table"; await SHOW.ready(STAND);
  while(h === hop && room && !document.body.classList.contains("r2on") && performance.now() - t0 < STAND) await beat();
  while(h === hop && seam.on) await beat();      /* 直接走進抓位：桌子還在搬，掀開只看得到一張不會動的圖。最多七秒（seam.js） */
  await beat(); await beat(); if(h === hop) hush.up(420);
}
/* 先問這一頁要不要收（等待畫面的 gate("leave")）：不是自己按開始的人，是伺服器說開了才知道，桌上的牌還堆著、鏡頭還站在別的地方，馬上抄就是一張淡掉的牌牆。
   自己按的那條路早就收好了，它當場就說好了，不會收第二次。最多等一秒六；這時候牌局的事照收（net.js 存著），坐下來才從頭演。
   go＝還要不要走，每等完一次問一次：收到一半牌局可能又不開了。back＝接回打到一半的那一桌：鏡頭已經站在牌局的位置，那張圖不要自己放大，放大了掀開又是一大一小 */
function depart(f, go, back){
  if(leaving) return; leaving = true; const h = hop, off = () => { if(h !== hop) return true; if(!go || go()) return false; leaving = false; return true; };      /* 人已經在別頁了：leaving 是那一頁的事，不要碰 */
  /* 收、淡、抄畫面都是讓換頁好看的，哪一樣壞了都照樣換頁：人已經按了開始，或別人已經在打了 */
  const try_ = async g => { try{ await g(); }catch(e){ console.error(e); } };
  try_(() => SHOW.gate("leave", null, 1600, true)).then(() => off() || try_(() => seam.fade(furniture))).then(() => { if(off()) return; leaving = false; try{ seam.hold(TB, !back); }catch(e){ console.error(e); } f(); });
}
function clear(keep){
  run++; hop++; leaving = false; TB.landNow(); if(!keep) seam.drop(); SHOW.enter(""); ONLINE.stop(); clearTimeout(fuse); mine = M = null; grabbing = null; seatedAs = "" /* 下一桌一定要重新說誰坐哪裡。留著的話：抓位演到一半離開，再坐回名單跟抓位前一樣的那一桌，會以為說過了，桌邊的人照抓到的位子坐 */; shy = false; dealing = laid = ting = false; showRes(false); seenRes = ""; for(const id of ["act", "wait", "start", "bar", "seats"]) $(id).hidden = true; if($("dlg").open) $("dlg").close();
}
function toLobby(msg, code){ clear(); at = "lobby"; ON = false; G = null; try{ sessionStorage.removeItem("mj.solo"); }catch(e){ /* 無痕模式 */ } L.openLobby(msg, code); TB.doze(true); CHAT.paint(); hush.up(300); }
/* 灰的那塊蓋太久（網路慢、伺服器沒回）：兩秒後上面有「連線中」和這顆（lobby.css），等不下去的人有路走。
   還沒開打的位子還回去；打到一半的不讓出去，電腦先代打，房號填在大廳，按進去就坐回來。還在路上的那一趟回來時人已經不等了，見 stay */
let stay = false, bound = "";      /* bound＝打開網頁時正要坐回去的那一桌 */
const letGo = r => { if(!r) return ""; const code = r.code; if(r.phase === "play"){ NET.part(); return code; } NET.leave(); return ""; };
function giveUp(){ stay = true; toLobby("", letGo(NET.room) || bound); $("lobby").focus({preventScroll:true}); }
if($("hushOut")){ $("hushOut").onclick = giveUp; $("hushOut").hidden = false; }      /* 瀏覽器手上還是上一版的網頁（沒有這顆鈕）配到新的程式：少一顆鈕照打，不准整支停在這裡 */
function toRoom(){ clear(); at = "room"; ON = true; G = null; L.openRoom(); TB.doze(true); CHAT.paint(); SHOW.enter("room"); dawn(); }
/* 打完一場回房間。底鋪上來那一下又有人開了：留在牌桌，照新的那一場走 */
const backIn = () => walkIn(() => NET.room && NET.room.phase === "lobby" ? toRoom() : hush.up(300));
/* 牌桌還在搬進來（剛開網頁）就按了：等它好。
   鏡頭推近只給從頭發牌的那一桌：回到打到一半的桌子可能馬上就輪到你，牌還在滑，看準了點下去會點到隔壁那張 */
let up = false, onUp; const booted = new Promise(r => { onUp = r; });
/* 坐到牌桌前：演出先掛好（鏡頭怎麼取景是它決定的）才擺牌。先擺牌的話，重新整理回來會看到手牌滑一張牌的寬度，剛好在你要按下去的時候。
   檔案平常在前一頁就拿好了，這裡等不到一格；網路太慢最多等四秒，晚到的自己補上 */
function onTable(f){ const h = hop; SHOW.enter("table"); SHOW.ready(4000).then(() => { if(h === hop && at === "table"){ f(); dawn(); } }); }
/* live＝從等人的房間看著開的；gone＝那一頁已經收好、抄好了 */
function toTable(live, gone){ if(!up){ const h = ++hop; return booted.then(() => { if(h === hop) toTable(live); }); } if(live && at === "room" && !gone) return depart(() => toTable(true, true), () => !!NET.room && NET.room.phase !== "lobby"); clear(live); at = "table"; ON = true; L.close(); TB.doze(false); scores = [0, 0, 0, 0]; $("bar").hidden = false; shy = !!live; $("seats").hidden = shy; G = null; clearBar(); paintSeats(); onTable(() => { if(live && !seam.on) TB.arrive(); ONLINE.start(live); CHAT.paint(); }); }
function toSolo(){ if(!up){ const h = ++hop; return booted.then(() => { if(h === hop) toSolo(); }); } clear(); ON = false; G = null; L.close(); TB.doze(false); menu(); CHAT.paint(); dawn(); }
const entered = d => walkIn(() => { if((NET.room || d.room).phase === "lobby") toRoom(); else toTable(false); });
const login = next => { location.href = "../login.html?next=" + encodeURIComponent(location.pathname + (next || "")); };

const ONLINE = createOnline({NET, TB, hidden:() => document.hidden, rate:() => +Q.get("rate") || Math.max(RATE.mid, RATE[pref.speed]), ui:{
  set(m, g){ dealing = false; M = m; G = g; if(g.phase !== "over") scores = m.scores.slice(); paint(); paintLeft(); turnTo(g.phase === "discard" ? g.turn : -1); if(laid) relaid(); else hearing(); unveil(); },
  opening:g => opening(g),
  before(e, m, g){
    if(e.e === "wall"){ land(); dealing = true; ting = false; M = m; G = g; scores = m.scores.slice(); if(g.phase === "over") scores = scores.map((x, i) => x - g.result.delta[i]); turnTo(-1); paint(); }
    if(e.e === "turn") turnTo(e.seat); if(e.e === "over") turnTo(-1);
    if(e.e === "discard" && e.seat) say(NAME[e.seat] + "打" + E.KIND_NAME(E.kindOf(e.id)));
  },
  ask(o, until, done){ ask(o, done, o.own ? null : until, o.win ? 30000 : 10000); },
  closeAsk(){ if(mine) closeAsk(); },
  result:netResult,
  closeResult(){ if(!$("res").hidden) showRes(false); seenRes = ""; }
}});
const L = createLobby({NET, sb, sfx:SND.sfx, seatName:s => s.kind === "ai" ? PPL.nameOf(s.ch) : "", startArgs:() => SHOW.can("grab") ? {grab:true} : {}, act:{solo:() => walkIn(toSolo), rules:openRules, pref:openPref, login, entered, left:() => toLobby(), records:openRecords}});
NET.on("room", () => {
  if(!ON || !NET.room) return; const lobby = NET.room.phase === "lobby";
  if(at === "room" && !lobby) return toTable(true);
  /* 有人按了「再打一場」：正在看整場結果的人不搶走畫面，等他自己按。
     停在「某一局」結算的人（手機放下、醒來時大家已經打完了）要帶回去：他那顆「下一局」按了也沒有下一局，他要是房主，全桌都開不了 */
  if(at === "table" && lobby && ($("res").hidden || !(M && M.over))) return backIn();
  if(at === "table") paintSeats(); SHOW.emit("room", NET.room);
});
PPL.onNames(() => { if(at === "table"){ G ? paint() : paintSeats(); } if(L.open) L.paint(); SHOW.emit("names"); });
/* 有人斷線不會有推播：名牌自己每兩秒看一次 */
setInterval(() => { if(at === "table" && ON && NET.room && seats.some((s, r) => { const p = NET.around()[r]; return s.classList.contains("bot") !== (p.kind === "human" && !NET.live(p)); })) paintSeats(); }, 2000);
NET.on("out", () => toLobby(at === "room" ? "房主把你移出這一桌" : "你已經離開這一桌"));
NET.on("link", () => { $("nowNet").hidden = !NET.lost; });
/* 身分過期：鑰匙要一起丟掉。留著的話登入頁以為還登著，會一直轉回來 */
NET.on("signin", () => { for(let i = localStorage.length - 1; i >= 0; i--){ const k = localStorage.key(i); if(/^sb-.+-auth-token/.test(k)) localStorage.removeItem(k); } if(stay && at === "lobby" && !L.busy) return; /* 按了回大廳之後，還在路上的那一趟才說過期：他沒有要進去，不帶走 */ login(NET.code ? "?room=" + NET.code : ""); });
document.addEventListener("visibilitychange", () => { if(!document.hidden) NET.wake(); });
addEventListener("online", () => NET.wake()); addEventListener("pageshow", e => { if(e.persisted) NET.wake(); });
/* 瀏覽器要有人按過才准出聲。不管在哪一頁按的都算：連線時上桌那一刻沒有人按任何東西 */
for(const k of ["click", "keydown"]) addEventListener(k, () => SND.unlock(), true);
$("startBack").onclick = () => toLobby();
$("back").onclick = () => {
  if(!ON) return toLobby(); if(NET.room && NET.room.phase !== "play"){ NET.leave(); return toLobby(); }
  const b = el("div", "ask"), y = el("button", "lnk neg", "離開"), n = el("button", "big", "留著"); b.append(el("p", "", "你的位子會交給電腦打，這一場回不來。"), n, y);
  n.onclick = () => dlg.close(); y.onclick = () => { dlg.close(); NET.leave(); toLobby(); }; open("離開這一桌？", b);
};
async function openRecords(){
  const box = el("div"); open("戰績", box); const r = sb && await sb.from("mj_results").select("finished_at,score,rank,opponents").order("finished_at", {ascending:false}).limit(50), L = r && r.data;
  if(!L || !L.length) return box.append(el("p", "empty", L ? "還沒有打完的紀錄" : "連不上"));
  const t = el("table", "log"); t.innerHTML = `<thead><tr><th scope="col">日期</th><th scope="col" class="who">同桌</th><th scope="col">名次</th><th scope="col">輸贏</th></tr></thead><tbody>${L.map(x => { const d = new Date(x.finished_at); return `<tr><td>${d.getMonth() + 1}/${d.getDate()}</td><td class="who">${(x.opponents || []).map(esc).join("、")}</td><td>${x.rank}</td><td class="${x.score > 0 ? "pos" : x.score < 0 ? "neg" : ""}">${sign(x.score) || 0}</td></tr>`; }).join("")}</tbody>`; box.append(t);
}

/* 網址上帶來的：朋友的連結（?room=）、登入前按了「開一桌」（?open=1）。用過就擦掉，不然離開之後重新整理又被拉回去。
   ⚠️ 要等確定登入著才擦：沒登入的話登入頁要帶著它回來 */
function fromUrl(){
  const u = new URL(location.href), room = (u.searchParams.get("room") || "").toUpperCase().replace(/[^A-Z0-9]/g, ""), open = u.searchParams.has("open");
  return {room:/^[A-Z0-9]{4}$/.test(room) ? room : "", open, wipe(){ for(const k of ["room", "open", "code", "state", "error", "error_code", "error_description"]) u.searchParams.delete(k); history.replaceState(null, "", u.pathname + u.search); }};
}
/* 牌桌搬好了，演出才有地方掛 */
const MJ = {E, TB, SND, NET, ONLINE, L, get CHAT(){ return CHAT; }, PPL, pref, get SHOW(){ return SHOW; }, get at(){ return at; }, get on(){ return ON; }, get M(){ return M; }, get G(){ return G; }, get mine(){ return mine; }, get cast(){ return cast; }, bots:BOTS, set bench(L){ bench = L && L.slice(); }, setPref(k, v){ pref[k] = v; savePref(); },
  get dealing(){ return dealing; }, get acts(){ return acts; }, get pick(){ return hov !== null ? hov : sel; },
  /* 我想坐哪一位：單機、開房都用這個。下一次坐下才算 */ get wish(){ return keep.get("mj.ch") || ""; }, set wish(ch){ NET.wish(ch); },
  seat, press:k => { const x = acts.find(a => a.g === k || a.word === k || a === k); if(x) press(x); return !!x; }, toss, openPref, openRules, openScore, resume, redraw,
  /* 半路掛上來的演出要補聽的那幾件（show_kit.js 的 K.hear） */
  now:t => t === "restore" ? at === "table" && G && !grabbing && TB.view() || null : t === "ask" ? mine : t === "menu" ? at === "start" ? {has:saved} : null : at === "table" ? [0, 1, 2, 3].map(seat) : null};
function stageUp(){
  if(!TB.setOnEvent) return;                            /* 瀏覽器手上還是上一版的 table.js：這一次先照舊打 */
  furniture = new Set(document.body.children); SHOW = createShow({game:MJ, list:SHOWS, only:Q.get("show")}); SHOW.load(); PPL.names();
  /* 引擎自己也有一件事叫 ask（誰能吃碰這一張）：那是別家的底細，連線時伺服器不給，一個人打也不准傳出去 */
  TB.setOnEvent((when, ev) => { if(ev.e === "ask") return; if(when === "restore"){ laid = true; return; } if(when === "deal" || when === "dealt") return SHOW.emit(when, G); SHOW.emit(when === "done" ? ev.e + ":done" : ev.e, ev); });
}
window.started = true;      /* 整支接好了：之後的錯不再算「載不出來」（index.html） */
(async () => {
  SND.setOn(!!pref.sound); TB.setSfx(SND.sfx); $("seats").hidden = true;
  CHAT = createChat({NET, where:() => !ON ? "" : at === "room" || at === "table" ? at : "", myTurn:() => !!mine});
  const url = fromUrl(), solo = AUTO || Q.get("seed"), last = NET.last(); let had = false; bound = url.room || (url.open ? "" : last) || ""; try{ had = Object.keys(localStorage).some(k => /^sb-.+-auth-token/.test(k)); }catch(e){ /* 無痕模式 */ }
  /* 有地方要回去（朋友的連結、剛才那一桌）就先不秀大廳，免得閃一下 */
  had = had || Q.has("code");                          /* 剛從 Google 轉回來：鑰匙正在換 */
  if(!solo && !had && url.room && sb) return login("?room=" + url.room);
  const going = !solo && had && (url.room || url.open || last), back = !solo && alone(); if(!solo && !going && !back){ at = "lobby"; L.openLobby(); hush.up(300); await beat(); /* 大廳先畫出來，才去搬牌桌：搬的時候整頁不會動 */ }
  const who = solo ? Promise.resolve(false) : NET.boot();
  try{ await TB.boot($("stage")); }
  catch(e){ console.error(e); return fail("牌桌打不開", "這台裝置的瀏覽器沒有辦法畫立體畫面，或是網路斷了。"); }
  if(pref.fx !== "auto") TB.setFx(pref.fx);
  stageUp(); look(); TB.setRate(RATE[pref.speed]); TB.setOnFrame(() => { if(!$("seats").hidden){ place(); if(ON) paintLeft(); } });
  addEventListener("resize", () => { placedFor = ""; });
  const seed = Q.get("seed"), dm = E.newMatch({seed:3}), d = E.startHand(dm);
  await TB.newHand(d.G, {instant:true}); up = true; onUp(); if(at === "lobby") TB.doze(true); requestAnimationFrame(() => $("table").classList.add("on"));
  window.MJ = MJ; SHOW.enter(at);
  if(AUTO || seed){ at = "table"; $("bar").hidden = false; $("seats").hidden = false; if(Q.get("rate")) TB.setRate(+Q.get("rate")); onTable(() => begin({seed:+seed || 1, dealer:+Q.get("dealer") || 0})); }
  else await arrive(await who, url, last);
})();
/* 剛才在一個人打的那一頁重新整理 */
function alone(){ try{ return sessionStorage.getItem("mj.solo") === "1"; }catch(e){ return false; /* 無痕模式 */ } }
async function arrive(signed, url, last){
  if(stay){ url.wipe(); return; }      /* 等到一半按了回大廳：人不走了，登入頁也不去。房號在大廳那一格，要進去再按 */
  const solo = alone();
  if(!signed){
    if(url.room && sb) return login("?room=" + url.room);         /* 鑰匙過期了：重新登入，回來照樣坐下 */
    return solo && at !== "table" ? toSolo() : at || toLobby();
  }
  url.wipe();
  const code = url.room || (url.open ? "" : last);
  if(!code && !url.open){ bound = ""; return solo && (!at || at === "lobby") ? toSolo() : at || toLobby(); }
  const d = await (url.open ? NET.create() : NET.join(code));
  bound = "";
  /* 等到一半按了回大廳：位子坐上了，人不在。他自己又按了一次進去的話不碰，那一趟會接手 */
  if(stay){ if(!d.error && !ON && !L.busy && NET.code === d.room.code) letGo(NET.room); return; }
  if(url.open) return d.error ? toLobby(d.error) : entered(d);
  if(!d.error) return entered(d);
  /* 朋友的連結進不去要講為什麼；自己上次那一桌散了就安靜回大廳 */
  if(d.status) NET.forget(); toLobby(url.room ? d.error : d.status ? "" : d.error, url.room || (d.status ? "" : code));
}
