/* 示範頁裡的那一張牌桌。真遊戲照跑，這裡只負責把它擺到「現在要看的那一題」。
   新、舊兩版各併一份（build.ts），用的是同一支 lab.js：game: 開頭的路徑由 build.ts 指到那一版的 docs/mahjong/。
   外殼（shell.html）用 postMessage 叫它：{q 題, v 案, s 狀態, n 第幾次, cold 現在是不是藏著} 擺好就回 {at:n}；{rest} 停著不畫；{bye} 交出最後一格就不要了。

   這支同時頂掉 show_start.js（一個人打的開場）：同一條「等待 → 坐下 → 抓位 → 發牌」，只是房間是假的，沒有伺服器。A 是什麼見 room_scene.js 檔頭 */
import "game:game.js";
import * as E from "game:engine.js";
import { CAST } from "game:cast.js";
import { PPL, THREE, reduced } from "game:show_kit.js";
import { MAHJONG } from "game:lobby.js";
import { scene } from "game:scene";

const $ = id => document.getElementById(id), nap = ms => new Promise(r => setTimeout(r, ms)), beat = () => new Promise(r => requestAnimationFrame(r)), copy = x => JSON.parse(JSON.stringify(x));
const PICK = globalThis.PICK = {wait:""}, tell = (m, t) => { if(parent !== window) parent.postMessage(Object.assign({mj:1}, m), "*", t || []); };
const booted = new Promise(ok => { const f = () => globalThis.MJ && globalThis.MJ.G !== undefined && document.querySelector("#table.on") ? ok(globalThis.MJ) : setTimeout(f, 30); f(); });
let turn = 0, fin = 0, now = null, touched = false;
const live = my => my === turn;

/* ---- 同一副牌、同一桌人：新舊兩版比的才是同一件事 ---- 0 是我 */
const FOUR = [CAST[0], CAST[3], CAST[1], CAST[4]], rng = a => () => { a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
/* 從第 seed 副牌開始讓四家自己打，打到 ok(G) 成立就停在那一刻 */
function find(seed, ok){
  for(let s = seed; s < seed + 400; s++){ const M = E.newMatch({seed:s, dealer:0}), G = E.startHand(M).G; for(let i = 0; i < 260 && G.phase !== "over"; i++){ if(ok(G)) return {M, G}; const w = E.waiting(G)[0]; E.act(M, G, w, E.think(G, w)); } }
  throw new Error("找不到這種牌局");
}
const mineNow = G => G.phase === "discard" && G.turn === 0 && G.p[0].drew !== null;
const HIT = {
  /* 打到一半：桌上什麼都有，花、吃碰、快抓完的牌牆 */ look:() => find(12, G => mineNow(G) && G.turns > 30 && G.p[0].flowers.length > 1 && G.p.some((p, r) => r && p.melds.length)),
  push:() => find(31, G => mineNow(G) && G.turns > 10 && !G.p[0].melds.length && !(E.options(G, 0) || {}).win)
};
const seat = st => Object.assign(copy(st), {cast:FOUR.slice()});

/* ================= 假的房間 ================= */
const CODE = "8K3M", KIND = ["human", "human", "human", "ai"]; let room = [{ch:FOUR[0], kind:"human"}, null, null, null], R = null, going = false;
const count = () => room.filter(Boolean).length, aim = {n:0}, mark = () => tell({s:String(aim.n || count())});      /* aim＝還有人正在走過來，最後會是幾位。報「走到一半的人數」的話，這時候換案就少一個人 */
/* n 位在座：1 只有我，3 對面和右手邊坐了朋友，4 左手邊補一個 AI。先來的不動，後到的一個接一個 */
const ORDER = [2, 1, 3], sit = r => { const used = room.filter(Boolean).map(s => s.ch); room[r] = {ch:used.includes(FOUR[r]) ? CAST.find(c => !used.includes(c)) : FOUR[r], kind:KIND[r]}; };
let coming = 0;
function people(n, at_once){
  const my = ++coming; ORDER.slice(n - 1).forEach(r => { room[r] = null; }); const L = ORDER.slice(0, n - 1).filter(r => !room[r]); if(at_once || !R || !L.length){ aim.n = 0; L.forEach(sit); if(R && !at_once) R.sync(); mark(); return; } aim.n = n;
  R.sync(); L.forEach((r, i) => setTimeout(() => { if(my !== coming || !R || going) return; sit(r); if(i === L.length - 1) aim.n = 0; R.sync(); mark(); }, i * 260)); mark();
}
export default async K => {
  const {MJ} = K, old = $("start"); K.own(() => old.style.removeProperty("visibility")); old.style.visibility = "hidden"; going = false;
  await Promise.all([PPL.names(), PPL.face(room[0].ch)]); K.live();
  const cfg = () => { const [base, unit] = MJ.pref.stake.split("/").map(Number); return {rounds:MJ.pref.rounds, base, unit}; };
  const A = {
    code:() => CODE, word:"開始", ready:false, boss:() => true, busy:() => going, msg:() => "", wait:() => "", talk:() => false,
    seats:() => room.map((s, r) => s ? {kind:s.kind, ch:s.ch, pid:r + s.ch, name:r ? PPL.nameOf(s.ch) || MJ.bots[r] : MJ.bots[0], keep:!r} : {kind:"open", ch:"", name:""}),
    rule(){ const c = cfg(); return {brief:MAHJONG.show(c).map(([, v]) => v), edit:true, show:MAHJONG.show(c), sums:MAHJONG.sums(c), picks:MAHJONG.picks(c)}; },
    change(p){ if(p.rounds) MJ.setPref("rounds", p.rounds); if(p.base) MJ.setPref("stake", p.base + "/" + p.unit); R.sync(); },
    async pick(ch){ const i = room.findIndex((s, r) => r && s && s.ch === ch); if(i > 0) room[i].ch = room[0].ch; room[0].ch = ch; return ""; },
    ai(r){ K.later(80, () => { if(room[r]) return; sit(r); room[r].kind = "ai"; R.sync(); mark(); }); }, kick(r){ room[r] = null; R.sync(); mark(); },
    copy:f => f(true), share:f => f(true), leave(){ people(1); },
    /* 空著的位子補電腦，跟線上按開始一樣。再來走的是遊戲自己的「坐下」 */
    start(){ going = true; coming++; aim.n = 0; loose(); tell({go:1}); for(const r of [1, 2, 3]) if(!room[r]) sit(r); MJ.bench = room.map(s => s.ch); K.later(250, () => $("go").click()); },
  };
  const r = await scene(K, A); K.live(); R = r; K.on(() => { if(R === r) R = null; });
};

/* ================= 換的時候蓋一張 =================
   畫面最後那一格抄下來蓋著，底下拆舊的、搬新的；站好了一次拿掉。上面那排字（離開房間）也抄進去，不然會先閃掉 */
const still = async () => {
  const S = globalThis.MJ && MJ.TB.debug().S; if(!S || !S.canvas.width || S.doze) return null; S.dirty = Math.max(S.dirty, 2); await beat(); if(S.doze) return null;
  const c = document.createElement("canvas"), k = S.canvas.width / innerWidth; c.width = S.canvas.width; c.height = S.canvas.height; const g = c.getContext("2d"); g.drawImage(S.canvas, 0, 0); g.scale(k, k); g.textBaseline = "middle";
  for(const e of document.querySelectorAll(".r2-top b,.r2-top button")){ const b = e.getBoundingClientRect(), s = getComputedStyle(e); g.font = `${s.fontWeight} ${s.fontSize} ${s.fontFamily}`; try{ g.letterSpacing = s.letterSpacing === "normal" ? "0px" : s.letterSpacing; }catch(x){ /* 舊的瀏覽器 */ } g.fillStyle = s.color; g.shadowColor = "rgb(0 0 0/.8)"; g.shadowBlur = 5 * k; g.shadowOffsetY = k; g.fillText(e.textContent, b.left + parseFloat(s.paddingLeft), b.top + b.height / 2); }
  return c;
};
let lid = null; const uncover = () => { if(lid){ lid.remove(); lid.width = lid.height = 0; lid = null; } };
const cover = async () => { if(lid) return; const c = await still(); if(!c || lid) return; c.style.cssText = "position:fixed;inset:0;width:100%;height:100%;z-index:99999"; document.body.append(lid = c); };
/* 進場那一下是從全黑亮起來的（從大廳走進來時底下本來就暗）。這裡是從另一案換過來，第一格就要亮著：曝光和牌桌的透明度先鎖住 */
let lock = null; const loose = () => { if(!lock) return; const {r, v, t} = lock; clearTimeout(t); lock = null; delete r.toneMappingExposure; r.toneMappingExposure = v; document.body.classList.remove("lab-lit"); };
const bright = () => { const r = MJ.TB.debug().S.r; if(!lock){ const v = r.toneMappingExposure; lock = {r, v}; Object.defineProperty(r, "toneMappingExposure", {configurable:true, get:() => v, set(){}}); document.body.classList.add("lab-lit"); } clearTimeout(lock.t); lock.t = setTimeout(loose, 1500); };

/* ================= 看哪裡 ================= 站在哪、看著哪（房間的單位，桌心是 0）。直拿的手機往後退：back 倍 */
const VIEW = {tile:{p:[.9, 2.2, 6.9], a:[-.2, .35, 3], back:1, alone:1, up:{p:[2.17, 2.27, 3.72], a:[0, .1, 0]}}, chair:{p:[4.3, 2.3, 4.3], a:[7.5, -.7, .1], back:1.75, alone:1}, rug:{p:[-1, 4.6, 12.4], a:[9.5, -2, .5], back:1, alone:1, up:{p:[5.2, 4.4, 12.6], a:[10.6, -1.3, -.4]}}, rim:{p:[-7.4, 2.0, 7.2], a:[-5.0, -.2, 5.0], back:1.45, alone:1 /* 很寬的螢幕會看到左邊那位的鞋子佔掉一大塊 */}};
const cam = () => MJ.TB.debug().S.camera; let view = "all", fly = 0;
const polar = (p, a) => { const [x, y, z] = p.map((v, i) => v - a[i]), d = Math.hypot(x, y, z); return {a, d, el:Math.asin(y / d), az:Math.atan2(x, z)}; };
/* 桌子自己的取景：讓牌桌擺一次，抄下來 */
const home = () => { MJ.TB.reframe(0); const c = cam(), f = new THREE.Vector3(0, 0, -1).applyQuaternion(c.quaternion), d = -c.position.y / f.y; return polar(c.position.toArray(), c.position.clone().addScaledVector(f, d).toArray()); };
const goal = s => { if(!VIEW[s]) return home(); const v = VIEW[s], up = innerWidth < innerHeight, q = up && v.up || v, o = polar(q.p, q.a); if(up) o.d *= v.back; return o; };
const stand = o => { const c = cam(), S = MJ.TB.debug().S, k = Math.cos(o.el); c.position.set(o.a[0] + Math.sin(o.az) * k * o.d, o.a[1] + Math.sin(o.el) * o.d, o.a[2] + Math.cos(o.az) * k * o.d); c.lookAt(...o.a); c.updateMatrixWorld(); S.dirty = Math.max(S.dirty, 4); };
/* 看椅子、看地毯的時候人先不坐著：不然只看得到肩膀以下 */
let gone = []; const alone = on => { const S = MJ.TB.debug().S; if(on && !gone.length) S.scene.traverse(o => { if(o.isSkinnedMesh) for(let g = o; g && g !== S.scene; g = g.parent) if(g.parent === S.scene){ g.traverse(x => { if(x.isMesh && x.layers.mask){ gone.push([x, x.layers.mask]); x.layers.mask = 0; } }); break; } }); if(!on) for(const [x, m] of gone.splice(0)) x.layers.mask = m; S.dirty = 6; };
let at = null;
async function look(s, now){
  const my = ++fly, a = at, b = goal(s); view = s; at = b; if(now || !a || reduced){ alone(!!(VIEW[s] || {}).alone); stand(b); return; }
  const t0 = performance.now(), ms = 620, az = Math.atan2(Math.sin(b.az - a.az), Math.cos(b.az - a.az)), was = !!gone.length, will = !!(VIEW[s] || {}).alone; if(was && !will) alone(false);
  for(;;){ const u = Math.min(1, (performance.now() - t0) / ms), k = u * u * (3 - 2 * u), m = (x, y) => x + (y - x) * k; if(my !== fly) return; if(will && !gone.length && u > .5) alone(true); stand(at = {a:a.a.map((v, i) => m(v, b.a[i])), d:m(a.d, b.d), el:m(a.el, b.el), az:a.az + az * k}); if(u >= 1) break; await beat(); } at = b;
}
new ResizeObserver(() => { if(now && now.q === "table") requestAnimationFrame(() => look(view, true)); }).observe($("table"));

/* ================= 三題 ================= */
const calmed = () => { const s = MJ.SHOW.bag.sit; return !!s && s.missing() === 0; };
/* 三位都真的看得到了（人是載好、編好材質之後才現身的，晚桌子兩三格） */
const here = () => MJ.TB.debug().S.scene.children.filter(g => { let k = false; if(g.visible) g.traverse(o => { k = k || o.isSkinnedMesh; }); return k; }).length >= 3;
const until = async (f, ms) => { const t = performance.now(); while(!f() && performance.now() - t < ms) await nap(30); };
/* 坐到牌桌前。擺好、人到齊、牌都不動了才算 */
const table = (my, st) => new Promise(ok => { MJ.bench = FOUR; MJ.toPlay(() => { MJ.resume(seat(st)); MJ.SHOW.emit("seats", [0, 1, 2, 3].map(MJ.seat)); /* 「原本的」那份還有這個毛病：抓位抓到一半換過來，桌邊的人照抓到的位子坐 */ ok(); }); }).then(() => until(() => !live(my) || calmed() && !MJ.TB.busy() && here(), 8000));
/* 電腦替我打，慢慢來 */
let auto = 0; const hands = my => { clearInterval(auto); let since = 0, seen = null; auto = setInterval(() => { if(!live(my) || touched) return clearInterval(auto); const m = MJ.mine; if(!m || !MJ.G){ seen = null; return; } if(m !== seen){ seen = m; since = performance.now(); return; } if(performance.now() - since > 850) m.answer(E.think(MJ.G, 0)); }, 100); };
let letgo = null;      /* 示範的那根假手指還按著：真的手指一碰就要先放開，桌上只收一根，不放的話他第一次拖沒有反應 */
/* 先示範推一次：手指按住一張、往上帶、放手。走的是遊戲自己收手指的那條路 */
async function shove(my){
  await nap(1000); if(!live(my) || touched || !MJ.mine || !MJ.mine.own) return; const D = MJ.TB.view(), row = D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]), mid = row.length >> 1; let p = null;
  for(const id of row.slice(mid).concat(row.slice(0, mid).reverse())){ const b = MJ.TB.tileBox(id), x = b.reduce((s, q) => s + q.x, 0) / 4, y = b.reduce((s, q) => s + q.y, 0) / 4; if(MJ.TB.pick(x, y, 14) === id){ p = [x, y]; break; } } if(!p) return;
  const tip = document.createElement("i"); tip.className = "lab-tip"; document.body.append(tip); const send = (type, x, y) => { tip.style.translate = `${x}px ${y}px`; $("table").dispatchEvent(new PointerEvent(type, {bubbles:true, cancelable:true, pointerId:77, pointerType:"touch", isPrimary:true, clientX:x, clientY:y, button:0, buttons:type === "pointerup" ? 0 : 1})); };
  const far = Math.min(170, innerHeight * .2), T = 900, stop = () => !live(my) || touched; send("pointerdown", ...p); tip.classList.add("on"); letgo = () => { letgo = null; tip.classList.remove("on"); $("table").dispatchEvent(new PointerEvent("pointercancel", {bubbles:true, pointerId:77, pointerType:"touch"})); }; await nap(260); const t0 = performance.now();
  for(;;){ const u = Math.min(1, (performance.now() - t0) / T), k = u * u * (3 - 2 * u); if(stop()){ if(letgo) letgo(); break; } send("pointermove", p[0] + 14 * k, p[1] - far * k); if(u >= 1) break; await beat(); }
  if(!stop()) send("pointerup", p[0] + 14, p[1] - far); else if(letgo) letgo(); letgo = null; tip.classList.remove("on"); setTimeout(() => tip.remove(), 260);
}

/* 輪到我抓的時候遊戲會等二十秒（他自己要的）。這裡是示範，沒有人碰就替我抓一張，不然看起來像停住 */
async function grab(my){ await until(() => !live(my) || touched || document.querySelector(".gr-p button"), 30000); await nap(1500); const b = document.querySelectorAll(".gr-p button")[1]; if(b && live(my) && !touched) b.click(); }
const same = m => m.q === "wait" && !!now && now.q === "wait" && now.v === m.v && !!R && !going && MJ.at === "start";
const Q = {
  async wait(m, my){
    /* 就在這一案、還在等人：只有人來來去去，畫面不用換 */
    if(same(m)){ people(+m.s); return; }
    await stage(m, my, m.v === "0" ? "" : m.v, +m.s);
  },
  async table(m, my){
    document.body.classList.add("lab-bare"); if(now && now.q === "table"){ look(m.s, m.cold); return; }
    if(!m.cold) await cover(); await table(my, HIT.look()); if(!live(my)) return; at = null; await look(m.s, true);
  },
  async move(m, my){
    if(!m.cold) await cover(); if(!live(my)) return; LAB.rnd = rng(7);
    if(m.s === "sit"){ await stage(m, my, "", 4); return () => nap(1100).then(() => { if(live(my) && R && !going) document.querySelector(".r2 [data-k=go]").click(); return grab(my); }); }
    if(m.s === "push"){ await table(my, HIT.push()); return () => shove(my); }
    await table(my, HIT.look()); return () => { if(!live(my)) return; MJ.bench = FOUR; MJ.begin({seed:21, dealer:0}); hands(my); };
  }
};
/* 等待畫面站起來。w＝哪一案，n＝幾個人在座 */
async function stage(m, my, w, n){
  if(!m.cold) await cover(); await Promise.all(FOUR.map(PPL.model)); if(!live(my)) return;
  room = [{ch:FOUR[0], kind:"human"}, null, null, null]; R = null; people(n, true); PICK.wait = w; bright(); MJ.toSolo();
  await until(() => !live(my) || R && document.body.classList.contains("r2on"), 9000); if(live(my) && !R) throw new Error("等待畫面沒有站起來");
}

let tier = "";
async function go(m){
  const my = ++turn, was = now; await booted; if(!live(my)) return; wake(true); clearInterval(auto); touched = false; const X = MJ.TB.debug().X;
  try{
    PPL.keepOnly("lab", FOUR); if($("dlg").open) $("dlg").close();
    /* 牌桌覺得慢就自己降畫質，降了不會回來，後面看的案就比前面的醜：換的時候升回一開始那級 */
    if(!tier) tier = X.FX.tier; else if(X.FX.tier !== tier && !X.FX.forced) MJ.TB.autoFx();
    if(was && was.q === "table" && m.q !== "table"){ if(!m.cold) await cover(); fly++; alone(false); document.body.classList.remove("lab-bare"); MJ.TB.reframe(0); at = null; } if(m.q !== "table" && !same(m)) now = null;
    const next = await Q[m.q](m, my); if(!live(my)) return; now = {q:m.q, v:m.v, s:m.s};
    /* 真的畫出來了才算好 */
    for(let i = 0; i < 3; i++) await beat(); if(!live(my)) return; uncover(); tell({at:m.n}); if(m.q === "wait") mark(); LAB.at = m.n; fin = my; if(next) next();
  }catch(e){ if(!live(my) || e && e.name === "Gone") return; uncover(); console.error(e); tell({err:String(e && e.message || e), bad:m.n}); }
}

/* ---- 藏著的時候完全不畫 ---- 每一格的排程都經過 build.ts 塞在最前面的那道閘 */
const wake = on => { if(GATE.on === on) return; GATE.set(on); if(globalThis.MJ){ MJ.SND.setOn(on); const F = MJ.TB.debug().X.FX; F.builtT = performance.now(); F.skip = 0; F.debt = 0; MJ.TB.debug().S.dirty = 4; } };
/* ⚠️ 等人物載好的這段時間，外殼可能已經又叫它上場（剛打開就按另一案）。那時候再停，它就永遠擺不好：停之前要問還是不是最後一句話 */
const rest = async () => { const my = ++turn; now = now && now.q !== "move" && !going ? now : null; await booted; PPL.keepOnly("lab", FOUR); await Promise.all(FOUR.map(PPL.model)); await PPL.names(); if(!live(my)) return; wake(false); tell({rested:1}); };
async function bye(){ turn++; let p = null; try{ const c = await still(); p = c && await createImageBitmap(c); }catch(e){ /* 抄不到就不蓋 */ } tell({bye:1, pic:p, odd:touched} /* odd＝他在裡面動過手（換了角色、開著哪一頁）：回來的時候是重新擺的，這張圖不能留著先放，不然會看到舊的再整個跳掉 */, p ? [p] : []); GATE.set(false); }
/* 外殼把那一格蓋好了才丟畫布：早一步丟，蓋上之前那一格是全黑的 */
function off(){ try{ const S = MJ.TB.debug().S; S.r.dispose(); S.r.forceContextLoss(); }catch(e){ /* 還沒開好 */ } tell({gone:1}); }

/* 外殼怕漏接會重送，同一個號碼只演一遍 */
let heard = parent === window, got = 0;
addEventListener("message", e => { const m = e.data; if(e.source !== parent || !m || !m.mj) return; heard = true; if(m.bye) return bye(); if(m.off) return off(); if(m.rest) return rest(); if(!m.q || m.n === got) return; got = m.n; go(m); });
for(const n of ["error", "unhandledrejection"]) addEventListener(n, e => { const x = e.error || e.reason; if(x && x.name === "Gone" || e.defaultPrevented) return; tell({err:String(e.message || x && (x.stack || x.message) || x).slice(0, 400)}); });
/* 牌桌自己會搶焦點（等待畫面站好就 focus），藏在底下預載的那一份也會：外殼的鍵盤就聾了。人沒有點進來之前不准搶 */
const focus0 = HTMLElement.prototype.focus; HTMLElement.prototype.focus = function(o){ if(parent !== window && !document.hasFocus()) return; return focus0.call(this, o); };
/* 點進牌桌之後：遊戲用不到的鍵直接交給外殼。左右鍵只有真的用得到的時候才留給遊戲：在房間裡挑角色、輪到他摸打。
   ⚠️ 正在換題的那一下也算用不到：以前只擋「牌桌」那一題，從「動作」按左鍵連按兩下，有一下會被牌局拿去選牌，換不了題 */
const needs = () => fin === turn && !!now && (now.q === "wait" || now.q === "move" && now.s === "play");
addEventListener("keydown", e => { if(e.metaKey || e.ctrlKey || e.altKey || e.target.closest && e.target.closest("input,textarea")) return; if(/^[1-4r]$/i.test(e.key) || !needs() && /^Arrow(Left|Right|Up|Down)$/.test(e.key)){ e.preventDefault(); e.stopImmediatePropagation(); tell({key:e.key}); } }, true);
addEventListener("keydown", e => { if(e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.target.closest && e.target.closest("input,textarea")) return; if(/^([1-4]|r|Arrow(Left|Right|Up|Down))$/i.test(e.key) && !(needs() && now.q === "move")) tell({key:e.key}); });      /* 摸打那一段輪到別人的時候遊戲不收，也不能轉給外殼：按著按著就跳題了 */
/* 電腦上推牌：按住滑鼠拖，當成手指。只在推牌那一題 */
for(const t of ["pointerdown", "pointermove", "pointerup", "pointercancel"]) addEventListener(t, e => {
  if(!e.isTrusted) return; if(t === "pointerdown"){ touched = true; if(letgo) letgo(); } if(!now || now.q !== "move" || now.s !== "push" || e.pointerType !== "mouse" || !e.target.closest("#table")) return;
  e.stopImmediatePropagation(); if(t === "pointermove" && !e.buttons) return; $("table").dispatchEvent(new PointerEvent(t, {bubbles:true, cancelable:true, pointerId:e.pointerId, pointerType:"touch", isPrimary:true, clientX:e.clientX, clientY:e.clientY, button:e.button, buttons:e.buttons}));
}, true);
globalThis.LAB = {go, find, rest, bye, look, rnd:Math.random, at:0, home(){ const n = now || {q:"wait", v:PICK.wait || "0"}; if(n.q !== "wait") return go(Object.assign({n:0}, n)); return go({q:"wait", v:n.v, s:"1", n:0}); }, get now(){ return now; }, get room(){ return room; }};
const css = document.createElement("style"); css.textContent = "#hush{visibility:hidden!important}body>.table{animation:none!important}.lab-lit>.table{opacity:1!important;transition:none!important}.lab-bare>*:not(#table){visibility:hidden!important}.lab-bare .table::after{display:none}.lab-bare #table{pointer-events:none}.lab-tip{position:fixed;left:-22px;top:-22px;width:44px;height:44px;border-radius:50%;background:rgb(255 255 255/.42);pointer-events:none;z-index:90;opacity:0;scale:1.25;transition:opacity .16s,scale .16s}.lab-tip.on{opacity:1;scale:1}"; document.head.append(css);
/* 「我可以聽了」要喊到外殼回話為止 */
const hello = () => { if(heard) return; tell({ready:1}); setTimeout(hello, 200); }; hello();
