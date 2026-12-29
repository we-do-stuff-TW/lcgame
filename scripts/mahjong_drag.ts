// 手指推牌（docs/mahjong/drag.js）：deno run -A scripts/mahjong_drag.ts
//   真的送觸控事件進去，查：牌有沒有黏著手指走、放手才決定、推回去或往回收就收回來、第二根手指不干擾、
//   被系統打斷會收回來、甩得快也算、放手那一刻不會先停一下、點兩下的老操作和橫著滑還在、滑鼠點一下照舊。
//   改弄壞一條看它會不會變紅：TAMPER=early（推出去就打，不等放手）、TAMPER=stuck（牌不跟手指）、TAMPER=two（第二根手指也算）
// 抓不到的：真的手指推起來順不順手（那要在手機上摸）。
import { Page, sleep } from "./_mahjong.ts";
let bad = 0; const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
type Pt = { x: number; y: number; id?: number };
const TAMPER = Deno.env.get("TAMPER") ?? "", SWAP: Record<string, [string, string, string]> = {
  early: ["game.js", "if(drag.id !== null) return drag.move(e);", "if(drag.id !== null){ drag.move(e); if(downAt.from[1] - e.clientY > 46){ const i = drag.id; if(drag.end(e, 99, true)) toss(i); } return; }"],
  stuck: ["drag.js", "const dx = e.clientX - o.x0, dy = o.y0 - e.clientY - o.slip", "const dx = 0, dy = 0"],
  two: ["game.js", " || drag.id !== null) return;      /* 正在推", ") return;      /* 正在推"],
};
const extra: Record<string, string> = {}; if (TAMPER) { const [f, a, b] = SWAP[TAMPER], src = await Deno.readTextFile(new URL(`../docs/mahjong/${f}`, import.meta.url)); if (src.split(a).length !== 2) throw new Error("要弄壞的那一行找不到了"); const t = await Deno.makeTempFile({ suffix: ".js" }); await Deno.writeTextFile(t, src.replace(a, b)); extra[`/mahjong/${f}`] = "/private" + t.replace(/^\/private/, ""); }

const T = "MJ.TB.debug().S.tiles";
class Hand {
  constructor(public p: Page) {}
  /** 事件上的時間自己寫：電腦忙的時候送得慢，手指的速度就不準了 */
  #t = 0;
  send(type: string, pts: Pt[], gap = 8) { this.#t = Math.max(this.#t + gap, type === "touchStart" ? Date.now() : 0); return this.p.cdp("Input.dispatchTouchEvent", { type, timestamp: this.#t / 1000, touchPoints: pts.map((q) => ({ x: q.x, y: q.y, id: q.id ?? 0, radiusX: 8, radiusY: 8 })) }); }
  /** 從 a 滑到 b，走 ms 毫秒；with＝一直按著的另一根 */
  async slide(a: Pt, b: Pt, ms: number, rest: Pt[] = []) { const n = Math.max(2, Math.round(ms / 16)), t0 = Date.now(); for (let i = 1; i <= n; i++) { await this.send("touchMove", [{ x: a.x + (b.x - a.x) * i / n, y: a.y + (b.y - a.y) * i / n }, ...rest], ms / n); const w = t0 + ms * i / n - Date.now(); if (w > 0) await sleep(w); } }
  /** 等到輪到我、牌都停了 */
  async turn() { await this.p.until("MJ.mine&&MJ.mine.own&&!MJ.TB.busy()||MJ.mine&&!MJ.mine.own&&MJ.mine.answer({t:'pass'})&&0", "輪到我", 60000); await sleep(120); }
  /** 收回來是彈簧，大約半秒：等到它停，停不下來就算了，下一行會紅 */
  rest(id: number) { return this.p.until(`!${T}[${id}].busy&&${T}[${id}].lift===0`, "收回來", 2500).catch(() => 0); }
  /** 第 k 張在畫面上哪裡（抬起來之前的位置），還有它是誰 */
  tile(k: number) { return this.p.eval<any>(`(()=>{const D=MJ.TB.view(),L=D.hand[0].concat(D.drawn[0]===null?[]:[D.drawn[0]]),id=L[(${k}+L.length)%L.length],b=MJ.TB.tileBox(id),x=b.reduce((s,q)=>s+q.x,0)/4,y=b.reduce((s,q)=>s+q.y,0)/4;return {id,x,y,n:L.length}})()`); }
  at(id: number) { return this.p.eval<any>(`(()=>{const t=${T}[${id}],q=MJ.TB.toScreen(t.p),D=MJ.TB.view();return {x:q.x,y:q.y,busy:t.busy,home:!!t.goal&&t.p.distanceTo(t.goal.p)<.02,mine:D.hand[0].includes(${id})||D.drawn[0]===${id},river:D.river[0].includes(${id}),sel:MJ.pick,own:!!(MJ.mine&&MJ.mine.own)}})()`); }
}
const open = async (o: Record<string, unknown>) => { const p = await Page.start({ extra, ...o }); await p.go("/mahjong/?seed=11&dealer=0&rate=1"); await p.until("window.MJ&&MJ.G", "開打", 40000); const h = new Hand(p); await h.turn(); return h; };
const quiet = (p: Page) => { const L = p.logs.filter((l) => /^(例外|error|載不到)/.test(l)); ok(!L.length, `主控台沒有錯誤${L.length ? "：" + L[0] : ""}`); };

console.log("手機直拿");
{ const h = await open({ w: 393, h: 852, dpr: 2, mobile: true }), p = h.p; try {
  let t = await h.tile(3), a = { x: t.x, y: t.y }; const z = await h.at(t.id);
  await h.send("touchStart", [a]); await h.slide(a, { x: a.x + 6, y: a.y - 40 }, 160); await sleep(60); let s = await h.at(t.id), d = [s.x - z.x, s.y - z.y];
  ok(Math.abs(d[0] - 6) < 6 && Math.abs(d[1] + 30) < 6, `牌黏著手指走：手指往上 40（前 10 是「這是在推」的判斷），牌往上 ${(-d[1]).toFixed(1)}`);
  await h.slide({ x: a.x + 6, y: a.y - 40 }, { x: a.x + 50, y: a.y - 170 }, 260); await sleep(300); s = await h.at(t.id);
  ok(Math.abs(s.x - z.x - 50) < 10 && Math.abs(s.y - z.y + 160) < 6, `推遠了還是黏著：手指在 (50, -170)，牌在 (${(s.x - z.x).toFixed(0)}, ${(s.y - z.y).toFixed(0)})`); ok(s.mine && !s.river && s.own, "還按著就還沒打出去");
  /* 第二根手指 */
  const o = await h.tile(8), q = { x: o.x, y: o.y, id: 1 }, f = { x: a.x + 50, y: a.y - 170 }; await h.send("touchStart", [f, q]); await h.slide(f, f, 60, [{ ...q, y: q.y - 80 }]); await sleep(40); let u = await h.at(o.id); s = await h.at(t.id); ok(u.home && s.sel === t.id && s.mine, "第二根手指去推別張：不理它"); await h.send("touchMove", [f]) /* 少了哪一根就是放開哪一根 */; await sleep(80); s = await h.at(t.id); ok(s.mine && s.own && !s.home, "第二根手指放開：第一張還在手指上");
  /* 推回去 */
  await h.slide(f, { x: a.x, y: a.y - 14 }, 240); await h.send("touchEnd", []); await h.rest(t.id); s = await h.at(t.id); ok(s.mine && s.home && s.sel === null && s.own, `推回去再放手：收回來、不抬著、還輪到我${s.home ? "" : JSON.stringify(s)}`);
  /* 推出去又往回收 */
  t = await h.tile(5); a = { x: t.x, y: t.y }; await h.send("touchStart", [a]); await h.slide(a, { x: a.x, y: a.y - 130 }, 200); await h.slide({ x: a.x, y: a.y - 130 }, { x: a.x, y: a.y - 60 }, 90); await h.send("touchEnd", []); await h.rest(t.id); s = await h.at(t.id); ok(s.mine && s.home, "推出去又往回收：當作反悔");
  /* 系統打斷 */
  t = await h.tile(2); a = { x: t.x, y: t.y }; await h.send("touchStart", [a]); await h.slide(a, { x: a.x, y: a.y - 120 }, 200); await h.send("touchCancel", []); await h.rest(t.id); s = await h.at(t.id); ok(s.mine && s.home && s.own, `被系統打斷：收回來，不會打出去${s.mine && s.home && s.own ? "" : JSON.stringify(s)}`);
  /* 橫著滑：換張，不是推 */
  t = await h.tile(1); const w = await h.tile(4); await h.send("touchStart", [{ x: t.x, y: t.y }]); await h.slide({ x: t.x, y: t.y }, { x: w.x, y: t.y - 6 }, 200); s = await h.at(w.id); ok(s.sel === w.id && s.home, "橫著滑過去：選到那一張，牌沒有跑出來"); await h.send("touchEnd", []); await sleep(200); ok((await h.at(w.id)).mine, "橫著滑完放手：不打");
  /* 放手打出去，而且不會先停一下 */
  t = await h.tile(6); a = { x: t.x, y: t.y }; await p.eval(`(()=>{const t=${T}[${t.id}],L=window.__l=[];const f=n=>{L.push([n,...t.p.toArray(),t.busy?1:0]);if(L.length<120)requestAnimationFrame(f)};requestAnimationFrame(f)})()`);
  await h.send("touchStart", [a]); await h.slide(a, { x: a.x - 20, y: a.y - 150 }, 190); await h.send("touchEnd", []); await p.until(`MJ.TB.view().river[0].includes(${t.id})`, "打出去", 3000); ok(true, "推出去放手：打出去了"); await sleep(700);
  const L = await p.eval<number[][]>("__l"), v = L.slice(1).map((r, i) => Math.hypot(r[1] - L[i][1], r[2] - L[i][2], r[3] - L[i][3]) / (r[0] - L[i][0])), g = L.findIndex((r) => r[4]), before = Math.max(...v.slice(g - 5, g - 1)), after = v.slice(g, g + 4); ok(g > 4 && Math.min(...after) > before * .3, `放手接著手指的速度走：放手前每毫秒 ${before.toFixed(3)}，後四格 ${after.map((x) => x.toFixed(3)).join("、")}`);
  /* 輕輕一甩 */
  await h.turn(); t = await h.tile(4); a = { x: t.x, y: t.y }; await h.send("touchStart", [a]); await h.slide(a, { x: a.x, y: a.y - 34 }, 50); await h.send("touchEnd", []); await sleep(250); ok((await h.at(t.id)).river, "輕輕一甩：也打得出去");
  /* 老操作 */
  await h.turn(); t = await h.tile(7); await p.tap(t.x, t.y); await sleep(260); s = await h.at(t.id); ok(s.mine && s.sel === t.id, "點一下：抬起來"); await p.tap(t.x, t.y); await sleep(250); ok((await h.at(t.id)).river, "再點一下：打出去");
  quiet(p);
} catch (e) { ok(false, String(e).slice(0, 300)); } await p.close(); }

console.log("減少動態");
{ const h = await open({ w: 393, h: 852, dpr: 2, mobile: true, reduced: true }), p = h.p; try {
  let t = await h.tile(3), a = { x: t.x, y: t.y }; await h.send("touchStart", [a]); await h.slide(a, { x: a.x, y: a.y - 90 }, 160); await h.slide({ x: a.x, y: a.y - 90 }, { x: a.x, y: a.y - 12 }, 160); await h.send("touchEnd", []); await sleep(120); ok((await h.at(t.id)).home, "收回來是直接到，不滑");
  t = await h.tile(3); a = { x: t.x, y: t.y }; await h.send("touchStart", [a]); await h.slide(a, { x: a.x, y: a.y - 90 }, 160); await h.send("touchEnd", []); await sleep(200); ok((await h.at(t.id)).river, "推出去照樣打得出去"); quiet(p);
} catch (e) { ok(false, String(e).slice(0, 300)); } await p.close(); }

console.log("電腦");
{ const h = await open({ w: 1440, h: 900 }), p = h.p; try {
  let t = await h.tile(5); await p.move(t.x, t.y); await sleep(200); ok((await h.at(t.id)).sel === t.id, "滑鼠滑過：抬起來");
  const m = (type: string, x: number, y: number) => p.cdp("Input.dispatchMouseEvent", { type, x, y, button: "left", buttons: type === "mouseReleased" ? 0 : 1, clickCount: 1 }); await m("mousePressed", t.x, t.y); for (let i = 1; i < 10; i++) await m("mouseMoved", t.x, t.y - i * 14); const s = await h.at(t.id); ok(s.home && s.mine, "滑鼠按著往上移：牌不跟（滑鼠不用拖）"); await m("mouseReleased", t.x, t.y - 126); await sleep(120); ok((await h.at(t.id)).mine, "在牌外面放開：不打");
  t = await h.tile(5); await p.click(t.x, t.y); await sleep(260); ok((await h.at(t.id)).river, "點一下：打出去"); quiet(p);
} catch (e) { ok(false, String(e).slice(0, 300)); } await p.close(); }
console.log(bad ? `\n${bad} 條沒過` : "\n全過"); Deno.exit(bad ? 1 : 0);
