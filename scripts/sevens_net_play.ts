// 幾個人、幾個真的瀏覽器，把連線的排七打完：deno run -A scripts/sevens_net_play.ts
//
//   N=4         幾個真人（1～6）     AI=0   房主再放幾個電腦     ROUNDS=1  打幾局（1、5、10）   HANDS=n  打 n 局就收
//   SPEED=6     頁面時鐘幾倍快（1＝一個字都不換，見 _mjnet.ts）  SEED=n    伺服器洗牌與這支的亂數
//   FAULTS=1    中間穿插：重新整理、斷網、推播裝死、消失到電腦代打再回來、離開         DROP=.1 DELAY=300  從頭到尾都掉包、都慢
//   SHOTS=資料夾 每一段拍照           SWAP=/sevens/online.js=/絕對路徑/壞掉的.js   TAMPER='原文⇒改成'  弄壞一處，看會不會紅
//
// 甲（電腦，房主）按「開一桌」；乙輸入房號；其他人點連結進來。之後每個人只看自己的畫面，用真的滑鼠或手指按那張牌、那顆鈕，
// 不呼叫頁面的函式。該出哪張問引擎的 think。每一手都查：點得到 → 伺服器記的就是那張 → 每個人的畫面跟上 → 演完之後跟他那份現況一樣、
// 牌都在定位、名牌與聊天鈕沒有壓到牌。抓不到的：手感、真手機的瀏覽器、線上的 Realtime 與冷開機。
import { type Net, Player, startNet } from "./_mjnet.ts";
import { sleep } from "./_mahjong.ts";
import { rng } from "../docs/sevens/engine.js";
type Any = any;
const env = (k: string) => Deno.env.get(k), num = (k: string, d: number) => Number(env(k) ?? d);
const N = num("N", 4), AI = num("AI", 0), ROUNDS = num("ROUNDS", 1), HANDS = num("HANDS", ROUNDS), SPEED = num("SPEED", 6), SEED = num("SEED", Date.now() % 100000), FAULTS = num("FAULTS", 0), DROP = num("DROP", 0), DELAY = num("DELAY", 0), SHOTS = env("SHOTS");
const rnd = (rng as Any)(SEED) as () => number, t0 = Date.now(), bad = new Map<string, number>(); let checks = 0;
const ok = (c: unknown, m: string) => { checks++; if (!c) bad.set(m, (bad.get(m) ?? 0) + 1); return !!c; };
try { new Deno.Command("caffeinate", { args: ["-di", "-w", String(Deno.pid)], stdout: "null", stderr: "null" }).spawn().unref(); } catch { /* 不是 Mac */ }
const net: Net = await startNet({ game: "sevens", speed: SPEED, seed: SEED, extra: Object.fromEntries((env("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("="))), tamper: env("TAMPER") ? [env("TAMPER")!.split("⇒") as [string, string]] : [] });
if (net.seam) { console.error("✗ " + net.seam); Deno.exit(1); }
const DEV: [string, number, number, number, boolean][] = [["甲", 1440, 900, 1, false], ["乙", 393, 852, 2, true], ["丙丙", 844, 390, 2, true], ["Benjamin", 393, 659, 2, true], ["戊", 1024, 768, 1, true], ["一二三四五六七八九十", 1280, 720, 1, false]];
const P = await Promise.all(DEV.slice(0, N).map(([name, w, h, dpr, mobile], i) => Player.open(net.base, { uid: String(i + 1), name, w, h, dpr, mobile })));
const ALL = P.map((_, i) => i), away = ALL.map(() => false), gone = ALL.map(() => false), shot = (i: number, n: string) => SHOTS && !away[i] ? P[i].shot(`${SHOTS}/${n}-${i + 1}.png`).catch(() => {}) : null;
let code = "", moves = 0, laid = 0, last = Date.now(), T: Any = null;

/* 現在這一眼：到哪、輪到我沒、演到第幾件；停好了的話跟現況對一次，順便看有沒有東西疊在一起 */
const LOOK = `(async () => { if(!window.SV || !window.__ready) return null; const {T, E, NET, ONLINE, G} = SV, V = window.__V || (window.__V = await import("/sevens/veil.js")), h = NET.mine, o = {at:SV.at, ph:SV.phase, n:h ? h.n : -1, shown:ONLINE.shown, choose:SV.choosing, re:ONLINE.rebuilds, room:NET.room && NET.room.phase, bad:[], btn:"", res:!document.getElementById("res").hidden, fail:document.querySelector(".fail") ? "跳出錯誤頁" : ""};
  const b = document.querySelector("#foot .big"); if(b && !document.getElementById("foot").hidden) o.btn = b.textContent + (b.disabled ? "（停）" : "");
  if(SV.at !== "table" || !G || !h || o.shown !== h.n || !T.still() || ONLINE.busy || SV.phase === "over") return o; o.calm = true; const S = T.debug().S;
  if(SV.phase === "play"){ const d = V.differ(G, h.view); if(d) o.bad.push("跟現況不一樣：" + d); const all = [...G.hands.flat(), ...G.cover.flat()]; if(new Set(all).size !== all.length) o.bad.push("同一張牌出現兩次"); S.cards.forEach(c => { if(c.p.distanceTo(T.debug().home(c.id).p) > .004) o.bad.push("沒走到位"); }); }
  const R = e => e.getBoundingClientRect(), hit = (a, c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1, W = innerWidth, H = innerHeight, deep = (a, c) => Math.min(a.right, c.right) - Math.max(a.left, c.left) > 5 && Math.min(a.bottom, c.bottom) - Math.max(a.top, c.top) > 5;
  const box = ids => { let l = 1e9, t = 1e9, r = -1e9, d = -1e9; for(const id of ids){ const c = S.cards[id]; for(const x of [-.5, .5]) for(const y of [-.71, .71]){ const v = c.p.clone().set(x * c.s, y * c.s, 0).applyQuaternion(c.q).add(c.p).project(S.camera), X = (v.x * .5 + .5) * W, Y = (-v.y * .5 + .5) * H; l = Math.min(l, X); r = Math.max(r, X); t = Math.min(t, Y); d = Math.max(d, Y); } } return {left:l, top:t, right:r, bottom:d}; };
  if(!document.querySelector(".ch-sheet:not([hidden]) .pad")?.offsetWidth && !document.getElementById("dlg").open && !o.res){
    const vis = e => e.getClientRects().length && getComputedStyle(e).visibility !== "hidden" && e.textContent.trim() + (e.getAttribute("aria-label") || ""), se = [...document.querySelectorAll(".seat")].filter(vis), talk = [...document.querySelectorAll(".talk button,.talk .ch-l")].filter(vis), bar = [...document.querySelectorAll("#bar button,#bar .now")].filter(vis), foot = [...document.querySelectorAll("#foot>*")].filter(e => document.getElementById("foot").hidden === false && vis(e)), nm = e => (e.className + " " + e.textContent).trim().slice(0, 16), L = [...se, ...talk, ...bar, ...foot];
    if(!!talk.length !== !!SV.NET.chatOn()) o.bad.push(talk.length ? "只有一個真人卻有聊天鈕" : "沒有聊天鈕"); L.forEach((a, i) => { const r = R(a); if(r.left < -1 || r.right > W + 1 || r.top < -1 || r.bottom > H + 1) o.bad.push("出畫面 " + nm(a)); L.slice(i + 1).forEach(c => { if(!a.contains(c) && !c.contains(a) && hit(r, R(c))) o.bad.push("疊到 " + nm(a) + "／" + nm(c)); }); });
    const groups = [...G.hands.slice(1), ...G.cover, ...G.hands[0].map(x => [x]), ...G.board.flatMap((b, k) => b ? Array.from({length:b[1] - b[0] + 1}, (_, i) => [E.idOf(k, b[0] + i)]) : [])].filter(x => x.length); talk.forEach(a => groups.forEach(g => { if(hit(R(a), box(g))) o.bad.push("聊天壓到牌 " + nm(a) + (SV.phase === "play" ? "" : "（結算）")); }));
    /* 橫的畫面：名牌不准蓋到別家的牌（直拿的名牌本來就疊在牌上） */
    if(W > H) se.forEach((a, s) => { for(let t = 1; t < G.n; t++) if(t !== s) for(const g of [G.hands[t], G.cover[t]]) if(g.length && deep(R(a), box(g))) o.bad.push("名牌蓋到別家的牌 " + nm(a) + (SV.phase === "play" ? "" : "（結算）")); });
    if(document.querySelector("#say").classList.contains("on")){ const g = document.createRange(); g.selectNodeContents(document.querySelector("#say")); talk.forEach(a => { if(hit(R(a), g.getBoundingClientRect())) o.bad.push("聊天壓到「蓋一張」"); }); } }
  return o; })()`;
/* 每次起飛都看：誰手上少了一張，那張就要是從他手上飛出去的（看不到的牌是隨便給編號的，換錯位置會從別家飛出來） */
const SPY = `(() => { if(window.__spy) return; window.__spy = 1; window.__wild = []; window.__seen = 0; const {T, E} = SV, P = Object.getPrototypeOf(T.debug().S.cards[0]), go = P.go; let hands = null, key = "", next = null;
  P.go = function(o, k){ const G = SV.G, S = T.debug().S; if(SV.at === "table" && SV.phase === "play" && hands && key === G.no + "/" + G.n && (!k || !k.chain)){ const s = G.hands.findIndex((h, i) => h.length === hands[i].length - 1); if(s > 0 && G.hands[s].length && !G.hands.some(h => h.includes(this.id)) && this.id !== next){ next = this.id; const d = Math.min(...G.hands[s].map(x => this.p.distanceTo(S.cards[x].p))); window.__seen++; if(d > 1.2) window.__wild.push(E.nameOf(this.id) + " 差 " + d.toFixed(1)); hands = G.hands.map(h => h.slice()); } } return go.call(this, o, k); };
  (function f(){ requestAnimationFrame(f); const G = SV.G; if(SV.at !== "table" || !G || SV.phase !== "play") return hands = null; hands = G.hands.map(h => h.slice()); key = G.no + "/" + G.n; })(); })()`;
const PICK = `(() => { if(!SV.choosing) return null; const {T, E, G} = SV, a = E.think(G, 0, Math.random), c = T.slot(a.id); let q = null; for(let x = -c.w / 2 + 3; x < c.w / 2 && !q; x += 2) if(T.pick(c.x + x, c.y - c.h * .36) === a.id && T.pick(c.x + x + 4, c.y - c.h * .36) === a.id) q = [c.x + x + 2, c.y - c.h * .36]; const e = q && document.elementFromPoint(q[0], q[1]); return {id:a.id, t:a.t, q, n:SV.NET.mine.n, over:e && e.id !== "stage" ? e.outerHTML.slice(0, 80) : ""}; })()`;
const S: Any[] = ALL.map(() => null);
const wait = async (f: () => unknown, what: string, ms = 30000) => { const t = Date.now(); while (!(await f())) { if (Date.now() - t > ms) throw new Error("等不到：" + what); await sleep(40); } };
const look = async (i: number) => { const s = await P[i].eval(LOOK).catch(() => null); if (!s) return S[i] = null; S[i] = s; for (const b of s.bad) if (!away[i]) ok(false, `${P[i].name} ${b}`); if (s.fail) ok(false, P[i].name + s.fail); laid += s.calm ? 1 : 0; checks++; return s; };
const served = async () => { const r = await net.peek(code); if (r && (r.n !== T?.n || r.phase !== T?.phase || r.ready.length !== T?.ready.length || r.match !== T?.match)) last = Date.now(); return T = r; };

/* 一個人：看畫面、按。until 說停就停 */
async function seat(i: number, until: () => boolean) {
  while (!until()) {
    await sleep(30 + rnd() * 60); if (away[i] || gone[i]) continue; const s = await look(i); if (!s || away[i]) continue;
    if (s.at !== "table") continue;
    if (/^(下一局)$/.test(s.btn) && s.ph === "done") { if (rnd() < .2) await sleep(400); await P[i].press("下一局", "#foot", 2500).catch(() => {}); continue; }
    if (!s.choose || !s.calm) continue; const a = await P[i].eval(PICK).catch(() => null); if (!a || away[i]) continue;
    if (!ok(a.q, P[i].name + " 該出的那張點不到") || !ok(!a.over, `${P[i].name} 那張牌被蓋住：${a.over}`)) { await sleep(300); continue; }
    const before = await served(); if (!before || before.n !== a.n) continue; const me = before.seats.findIndex((x: Any) => x.pid && x.name === P[i].name); await P[i].hit(a.q[0], a.q[1]); moves++;
    if (DROP) { await sleep(300); continue; }
    await wait(async () => { const r = await served(); return !r || r.n > a.n || away[i]; }, `${P[i].name} 按了之後伺服器往前走`, 9000).then(() => ok(away[i] || !T.cards[me]?.includes(a.id) || T.hand !== before.hand, `${P[i].name} 出的不是他按的那張`), async () => ok(false, P[i].name + " 按了牌，伺服器沒有往前走：" + await P[i].eval(`JSON.stringify({choosing:SV.choosing, waiting:SV.ONLINE.busy, n:SV.NET.mine.n, shown:SV.ONLINE.shown, want:${a.id}, pick:SV.T.pick(${a.q[0]}, ${a.q[1]}), over:(document.elementFromPoint(${a.q[0]}, ${a.q[1]}) || {}).id, chat:SV.CHAT.open, last:__fault.calls.slice(-3).map(c => c.what + " " + c.status)})`).catch(String)));
  }
}
/* 整桌一直看著：太久沒動就是卡住了 */
let stop = false;
const watch = (async () => { while (!stop) { await sleep(300); if (!code) continue; await served(); if (T?.phase === "play" && Date.now() - last > (DROP || FAULTS ? 45000 : 20000)) { ok(false, "整桌停住了"); stop = true; } } })();

/* 中途的狀況。每一件都等它好起來才做下一件 */
async function trouble() {
  const up = (i: number, what: string) => wait(() => stop || S[i] && S[i].at === "table" && S[i].shown === T.n && T.n > 0 || T.g === "over", `${P[i].name} ${what}之後跟上`, 25000), at = (n: number) => wait(() => stop || T && T.n >= n, `打到第 ${n} 件`, 60000), b = 1 % N, c = 2 % N;
  await at(4); away[b] = true; await P[b].reload(); await sleep(300); away[b] = false; await up(b, "重新整理"); 
  await at(T.n + 4); away[c] = true; await P[c].fault({ offline: true }); await sleep(3500); await P[c].fault({ offline: false }); away[c] = false; await up(c, "斷網三秒");
  await at(T.n + 3); await P[0].fault({ deaf: "mute" }); await sleep(6000); await P[0].fault({ deaf: false }); await up(0, "推播裝死");
  /* 消失超過三十秒：電腦代打；回來拿回位子 */
  await at(T.n + 2); away[b] = true; await P[b].fault({ offline: true }); const n0 = T.n, pid = T.seats[b].pid; await wait(() => stop || T.n >= n0 + N + 4 || T.phase !== "play", "電腦替消失的人打", 60000).catch(() => {});
  ok(T.n >= n0 + N + 4, "有人消失了，電腦沒有替他打"); await P[0].until(`[...document.querySelectorAll(".seat")].some(e => e.classList.contains("away"))`, "有人消失了，名牌變淡", 5000); await shot(0, "away"); await P[b].fault({ offline: false }); away[b] = false; await up(b, "消失很久"); ok((await served()).seats[b].pid === pid, "回來之後位子不是他的");
  /* 離開：位子給電腦，他回到大廳 */
  if (N > 2) { const d = N - 1; await wait(() => S[d]?.at === "table", "回到桌上"); gone[d] = true; await sleep(200); await P[d].press("離開牌桌", "#bar"); await sleep(250); await shot(d, "leave"); await P[d].press("離開", "#dlg"); await P[d].until("SV.at==='lobby'", "回到大廳"); await wait(async () => (await served()).seats[d].kind === "ai", "位子交給電腦", 5000); ok(!(await P[d].eval("localStorage.getItem('sv.room')")), "離開之後還記著那一桌"); }
}

/* 按進房間。回話掉在路上的話，大廳要寫得出原因，人再按一次就進得去（伺服器認得他，不會多坐一個位子） */
const T_seats = (r: Any, name: string) => (r?.seats || []).filter((s: Any) => (s.name || s) === name).length;
async function enter(p: Any, what: string, why: string) {
  for (let k = 0; k < (DROP ? 6 : 1); k++) {
    await p.press(what).catch(() => {});
    const r = await p.until(`SV.at==='room' ? 'in' : (document.querySelector('.lb-err')?.textContent || '').trim() && !document.querySelector('.lobby [aria-busy=true]') ? 'err' : ''`, why, 20000);
    if (await p.eval("SV.at==='room'")) return;
    ok(/連不上/.test(await p.eval("document.querySelector('.lb-err').textContent")), "沒進去，大廳寫的不是「連不上」：" + await p.eval("document.querySelector('.lb-err').textContent")); await sleep(300);
  }
  await p.until("SV.at==='room'", why, 1000);
}

try {
  await Promise.all(P.map((p) => p.go("/sevens/"))); await Promise.all(P.map((p) => p.until("window.SV && SV.at==='lobby' && window.__ready", "大廳", 40000)));
  if (DROP || DELAY) await Promise.all(P.map((p) => p.fault({ drop: DROP, delay: DELAY })));
  await sleep(300); await shot(0, "lobby"); if (N > 1) await shot(1, "lobby");
  await enter(P[0], "開一桌", "進房間"); code = await P[0].eval("SV.NET.code"); await sleep(300); await shot(0, "room1");
  ok(await P[0].eval(`(() => { const b = [...document.querySelectorAll(".rm-go")][0]; return b.getAttribute("aria-disabled") === "true" && /至少要三個人/.test(document.querySelector(".rm-note").textContent); })()`), "一個人的時候「開始」還按得下去");
  if (N > 1) { const p = P[1]; await p.eval(`document.querySelector(".lb-code").click()`).catch(() => {}); await p.eval(`(document.querySelector(".lb-code input, input.lb-in, .lobby input") || document.body).focus()`); await p.type(code); await enter(p, "進去", "打房號進房"); const mine = T_seats(await net.peek(code), p.name); ok(mine === 1, `再按一次之後他坐了 ${mine} 個位子`); await sleep(400); await shot(0, "room2"); await shot(1, "room2"); }
  for (const i of ALL.slice(2)) { await P[i].go("/sevens/?room=" + code); await P[i].until("window.SV && SV.at==='room'", "點連結進房", 30000); if (DROP || DELAY) await P[i].fault({ drop: DROP, delay: DELAY }); }
  for (let k = 0; k < AI; k++) { const n = await P[0].eval("SV.NET.room.seats.length"); await P[0].eval(`(() => { const b = document.querySelector("button.rm-slot"), r = b.getBoundingClientRect(); window.__p = [r.x + r.width / 2, r.y + r.height / 2]; })()`); const [x, y] = await P[0].eval("window.__p"); await P[0].hit(x, y); await P[0].until(`SV.NET.room.seats.length===${n + 1}`, "放一個電腦", 8000); await sleep(150); }
  if (ROUNDS !== 5) { await P[0].press("設定", ".room"); await sleep(350); await shot(0, "roomset"); await P[0].press(ROUNDS + " 局"); await P[0].until(`SV.NET.room.cfg.rounds===${ROUNDS}`, "改幾局", 8000); await P[0].page.key("Escape"); await sleep(400); }
  await wait(async () => (await Promise.all(P.map((p) => p.eval("SV.NET.room.seats.length").catch(() => 0)))).every((n) => n === N + AI), "大家都看到全部的人", 15000); await sleep(400);
  /* 房間的名牌：不疊、不出畫面、不壓房號 */
  for (const i of ALL) { await shot(i, "room"); for (const b of await P[i].eval(`(() => { const b = [], R = e => e.getBoundingClientRect(), hit = (a, c) => a.left < c.right - 1 && c.left < a.right - 1 && a.top < c.bottom - 1 && c.top < a.bottom - 1, L = [...document.querySelectorAll(".rm-p,.rm-slot,.rm-code,.rm-copy,.rm-hd,.rm-top button")].filter(e => e.offsetWidth); L.forEach((e, i) => { const r = R(e); if(r.left < 0 || r.right > innerWidth) b.push("房間出畫面 " + e.textContent.slice(0, 12)); L.slice(i + 1).forEach(c => { if(!e.contains(c) && !c.contains(e) && hit(r, R(c))) b.push("房間疊到 " + e.textContent.slice(0, 12) + "／" + c.textContent.slice(0, 12)); }); }); const c = document.querySelectorAll(".rm-p").length; if(c !== ${N + AI}) b.push("椅子數不對 " + c); return b; })()`)) ok(false, `${P[i].name} ${b}`); }
  if (N > 1) { await P[1].eval(`SV.NET.say("大家好，等一下打五局好不好")`).catch(() => {}); await P[0].until(`/大家好/.test(document.querySelector(".room").textContent)`, "房間裡看得到聊天", 9000); }
  await P[0].press("開始"); await Promise.all(P.map((p) => p.until("SV.at==='table' && SV.G", "上桌", 15000)));
  await Promise.all(P.map((p) => p.eval(SPY))); await sleep(1200); for (const i of ALL) await shot(i, "deal");
  const done = () => stop || !!T && (T.phase !== "play" && (T.match === 1) || T.hands >= HANDS && HANDS < ROUNDS);
  if (N > 1) setTimeout(() => { for (const i of [0, 1]) P[i].eval(`SV.NET.say("${i ? "快一點啦我要睡著了" : "等我想一下"}")`).catch(() => {}); }, 2500);
  let mid = false; const pics = SHOTS ? (async () => { for (const h of [18, 40]) { await wait(() => done() || T && T.n >= h, "中盤", 90000).catch(() => {}); if (!done()) for (const i of ALL) await shot(i, "n" + h); } await wait(() => done() || T && T.g === "over", "結算", 90000).catch(() => {}); await sleep(1500); for (const i of ALL) await shot(i, "over"); mid = true; })() : Promise.resolve();
  const trou = FAULTS ? trouble().catch((e) => ok(false, "狀況：" + e.message)) : Promise.resolve();
  await Promise.all(ALL.map((i) => seat(i, done))); await trou; await pics; void mid;
  if (HANDS >= ROUNDS && !stop) {
    /* 整場打完：每個人都到得了「看結果」，名次照分數；一個人按再打一場，還在看結果的人不會被拉走 */
    ok(T.hands === ROUNDS && T.scores.reduce((a: number, b: number) => a + b, 0) === 0, "整場的局數或總分不對"); const L = ALL.filter((i) => !gone[i]);
    await Promise.all(L.map(async (i) => { await wait(async () => (await look(i))?.btn === "看結果", P[i].name + " 看到最後一局的結算", 40000); await P[i].press("計分", "#bar"); await sleep(250); ok(await P[i].eval(`document.querySelectorAll(".log tbody tr").length`) === ROUNDS, P[i].name + " 結算時計分表的列數不對"); await P[i].press("關閉", "#dlg").catch(() => P[i].eval("document.getElementById('dlg').close()")); await P[i].press("看結果", "#foot"); await P[i].until("!document.getElementById('res').hidden", "整場結果"); }));
    await sleep(500); for (const i of L) { await shot(i, "final"); const r = await P[i].eval(`({s:[...document.querySelectorAll(".rank b")].map(e => +e.textContent.replace("−", "-").replace("+", "")), b:(() => { const R = e => e.getBoundingClientRect(), t = [...document.querySelectorAll(".talk button")].filter(e => e.offsetWidth).map(R), L = [...document.querySelectorAll("#res .go *, #res li, #res h2")].map(R); return t.some(a => L.some(c => a.left < c.right && c.left < a.right && a.top < c.bottom && c.top < a.bottom)); })()})`); ok(r.s.join() === [...T.scores].sort((a, b) => b - a).join(), P[i].name + " 整場結果的分數跟伺服器不一樣：" + r.s); ok(!r.b, P[i].name + " 聊天鈕壓到整場結果");
      await P[i].press("看計分", "#res"); await sleep(250); ok(await P[i].eval(`document.querySelectorAll(".log tbody tr").length`) === ROUNDS, P[i].name + " 整場結果頁的計分表多了或少了一列"); await P[i].press("關閉", "#dlg").catch(() => P[i].eval("document.getElementById('dlg').close()")); }
    await sleep(200); await P[L[0]].press("再打一場", "#res"); await P[L[0]].until("SV.at==='room'", "回到房間", 9000); await sleep(500); if (L[1] !== undefined) { ok(await P[L[1]].eval("SV.at==='table' && !document.getElementById('res').hidden"), "還在看結果的人被拉走了"); await P[L[1]].press("再打一場", "#res"); await P[L[1]].until("SV.at==='room'", "也回到房間", 9000); }
    const rs = await net.rows(`select count(*)::int c from public.sv_results where code=$1`, [code]); ok(rs[0].c === (N > 1 ? L.length : 0), "戰績的筆數不對：" + rs[0].c);
    if (N > 1 && L[1] !== undefined) { await P[L[1]].press("離開房間"); await P[L[1]].until("SV.at==='lobby'", "回大廳", 8000); await sleep(400); ok(/1 場/.test(await P[L[1]].eval("document.querySelector('.lb-stat').textContent")), "大廳的戰績沒有算進去"); await shot(L[1], "lobby2"); await P[L[1]].eval("document.querySelector('.lb-me').click()"); await sleep(500); await shot(L[1], "account"); }
  }
} catch (e) { ok(false, (e as Error).message); for (const i of ALL) { await shot(i, "fail"); console.log(P[i].name, JSON.stringify(S[i])?.slice(0, 300)); } console.log("真相", JSON.stringify(T && { n: T.n, g: T.g, turn: T.turn, phase: T.phase, ready: T.ready.length, seats: T.seats.map((s: Any) => s.name) })); }
stop = true; await watch; for (const i of ALL) { const n = P[i].news().filter((l) => !/GPU stall|GL Driver/.test(l) && !(FAULTS || DROP) ); if (n.length) ok(false, `${P[i].name} 主控台：${n[0].slice(0, 200)}`); } for (const b of net.stat.bad) ok(false, "伺服器：" + b);
const re = (await Promise.all(P.map((p) => p.eval("SV.ONLINE.rebuilds").catch(() => "?")))).join("/"); if (!FAULTS && !DROP) { ok(/^0(\/0)*$/.test(re), "沒出狀況卻整桌重擺：" + re); let seen = 0; for (const p of P) { const w = await p.eval<Any>("({w:window.__wild, n:window.__seen || 0})").catch(() => null); if (w) { seen += w.n; ok(!w.w.length, `${p.name} 牌不是從那個人手上飛出來的：${w.w.slice(0, 3)}（共 ${w.w.length}）`); } } if (N + AI > 1) ok(seen > 10, "沒看到別人出牌（這條檢查沒生效）：" + seen); }
console.log(`${bad.size ? "✗" : "✓"} ${N} 個真人${AI ? "＋" + AI + " 個電腦" : ""}、${ROUNDS} 局${FAULTS ? "、一路出狀況" : ""}${DROP ? "、掉包 " + DROP : ""}：按了 ${moves} 手、對了 ${laid} 眼、整桌重擺 ${re} 次、${((Date.now() - t0) / 1000).toFixed(0)} 秒（SEED=${SEED}）${bad.size ? "\n   " + [...bad].slice(0, 14).map(([m, c]) => `${m}（${c}）`).join("\n   ") : ""}`);
await Promise.all(P.map((p) => p.close())); Deno.exit(bad.size ? 1 : 0);
