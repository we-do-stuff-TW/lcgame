// 重新整理回到牌桌：手牌從出現的那一格起就站定，不准滑。剛好輪到你、手指正要按下去的時候，牌滑開一張的寬度就會打錯。
//   MJ_PEOPLE=<素材夾> deno run -A scripts/mahjong_steady.ts [存圖夾]
// 單機、連線各一次；電腦、直拿、橫拿。人物會晚幾秒才坐下來，所以量到三個人都坐好為止
import { Page, sleep } from "./_mahjong.ts";
import { Player, startNet } from "./_mjnet.ts";
if (!Deno.env.get("MJ_PEOPLE")) { console.log("要給 MJ_PEOPLE（素材的資料夾）：人坐下來那一下才是會滑的時候"); Deno.exit(2); }
let bad = 0; const ok = (v: unknown, what: string) => { console.log(`  ${v ? "✓" : "✗"} ${what}`); if (!v) bad++; }, P = "ppl=/__ppl/";
/* 每一格記中間那張手牌在畫面上的位置：[第一次看到之後幾毫秒, x, y, 牌寬, 幾個人坐好了] */
const WATCH = `addEventListener("DOMContentLoaded", () => { window.__st = []; let t0 = 0, id = null; (function f(){ const J = window.MJ; if(J && J.at === "table" && J.G && J.TB.view() && J.G.p[0].hand.length % 3 !== 0){ const L = J.TB.view().hand[0]; if(id === null) id = L[L.length >> 1]; if(L.includes(id)){ const b = J.TB.tileBox(id), k = J.SHOW.kit("sit"); if(!t0) t0 = performance.now(); if(b) __st.push([Math.round(performance.now() - t0), (b[0].x + b[2].x) / 2, (b[0].y + b[2].y) / 2, Math.hypot(b[1].x - b[0].x, b[1].y - b[0].y), k && k.P ? [1, 2, 3].filter(r => k.P[r] && k.P[r].g.visible).length : 0]); } } requestAnimationFrame(f); })(); });`;
// deno-lint-ignore no-explicit-any
async function look(p: any, what: string) {
  await p.until("window.__st&&__st.length&&__st.at(-1)[4]===3", what + "：三個人都坐好", 60000); await sleep(1500); const L = await p.eval("__st") as number[][], e = L.at(-1)!;
  const far = Math.max(...L.map((x) => Math.hypot(x[1] - e[1], x[2] - e[2]))), i = L.findLastIndex((x) => Math.hypot(x[1] - e[1], x[2] - e[2]) > 1.5); ok(far <= 1.5, `${what}：手牌出現之後沒動過（最多 ${far.toFixed(1)} 點，牌寬 ${e[3].toFixed(0)}${i < 0 ? "" : `，${L[i + 1]?.[0]} 毫秒才站定`}；人在第 ${L.find((x) => x[4] === 3)![0]} 毫秒坐好）`);
}
const SIZES = [["電腦", 1440, 900], ["直拿", 393, 852], ["橫拿", 852, 393]] as const;
for (const [name, w, h] of SIZES) {
  console.log(name); const p = await Page.start({ w, h });
  try {
    await p.go(`/mahjong/?seed=9&${P}`); await p.until("window.MJ&&MJ.mine", "輪到我", 90000); await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: WATCH });
    await p.go(`/mahjong/?${P}`); await p.until("window.MJ&&MJ.at", "開好", 60000); if (await p.eval("MJ.at") === "lobby") await p.eval("(document.querySelector('#lsolo')||[...document.querySelectorAll('button')].find(b=>/自己|電腦|單機/.test(b.textContent))).click(),1");
    await p.until("MJ.at==='start'", "單機的選單", 30000); await sleep(600); await p.eval("document.getElementById('go').click(),1"); await look(p, "單機「回到牌桌」");
  } catch (e) { ok(false, `單機 ${String(e).slice(0, 300)} ${p.logs.slice(-3).join(" | ").slice(0, 300)}`); } finally { await p.close(); }
  const net = await startNet({ speed: 1, seed: 74 }), L = await Promise.all(["甲甲", "乙乙"].map((name, i) => Player.open(net.base, { uid: String(i + 1), name, w, h })));
  try {
    const [a, b] = L; await a.go(`/mahjong/?${P}`); await a.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await a.eval("MJ.NET.create().then(d=>1)"); await sleep(100); await a.reload(); await a.until("window.MJ&&MJ.at==='room'&&MJ.NET.code", "房間", 40000);
    await b.go(`/mahjong/?${P}&room=${await a.eval("MJ.NET.code")}`); await b.until("window.MJ&&MJ.at==='room'", "進房", 40000); await sleep(1200); await a.press("開始", "#room, .r2", 9000);
    for (const p of L) { await p.until("MJ.at==='table'", "上桌", 40000); await p.until("!!document.querySelector('.gr-skip')", "抓位", 40000); } for (const p of L) await p.press("跳過", "body", 5000).catch(() => {});
    for (let n = 0; n < 2; n++) {
      let p = L[0]; for (let t = 0;; t++) { const x = await Promise.all(L.map((q) => q.eval("!!MJ.mine&&MJ.ONLINE.asked===MJ.NET.mine.n"))); if (x.some(Boolean)) { p = L[x.indexOf(true)]; break; } if (t > 400) throw new Error("一直沒輪到人"); await sleep(150); }
      await p.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: WATCH }); await p.reload(); await look(p, `連線，輪到我的時候重新整理（${n + 1}）`); await p.eval("MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0)),1").catch(() => {}); await sleep(600);
    }
  } catch (e) { ok(false, `連線 ${String(e).slice(0, 300)}`); } finally { for (const p of L) await p.page.close(); await net.stop(); }
}
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
