// 演出的檔比牌局晚到（慢網路、重新整理）：該亮的燈、該有的按鈕照樣要在。
//   deno run -A scripts/mahjong_late.ts
// 做法：牌局停在「正在等我」，把這一頁的演出全部拆掉再掛回來，等於檔案這時候才載到
import { Page, sleep } from "./_mahjong.ts";
const ROOT = new URL("../docs/mahjong/", import.meta.url).href, E = await import(ROOT + "engine.js"); let bad = 0; const ok = (v: unknown, what: string) => { console.log(`  ${v ? "✓" : "✗"} ${what}`); if (!v) bad++; };
const copy = (x: unknown) => JSON.parse(JSON.stringify(x));
/* 打到 want 成立前一步 */
function find(want: (G: any) => unknown, before: boolean) { for (let s = 12; s < 400; s++) { const M = E.newMatch({ seed: s, dealer: s % 4 }), G = E.startHand(M).G; let was: any = null; for (let i = 0; i < 260 && G.phase !== "over"; i++) { if (want(G)) return before ? was : { M, G }; was = { M: copy(M), G: copy(G) }; const w = E.waiting(G)[0]; E.act(M, G, w, E.think(G, w)); } } throw new Error("找不到"); }
const p = await Page.start({ w: 1440, h: 900 });
try {
  await p.go(`/mahjong/?seed=9${Deno.env.get("MJ_PEOPLE") ? "&ppl=/__ppl/" : ""}`); await p.until("window.MJ&&MJ.G&&MJ.SHOW.kits.length>4", "開桌", 60000);
  const LIT = "(()=>{const S=MJ.TB.debug().S;let v=0;S.scene.traverse(o=>{const u=o.material&&o.material.uniforms;if(u&&u.uHead&&u.uOn&&o.parent.visible)v=Math.max(v,u.uOn.value)});return v})()", ACT = "[...document.querySelectorAll('button')].filter(b=>/^(碰|過|吃|槓|胡)/.test((b.getAttribute('aria-label')||b.textContent).trim())&&b.getClientRects().length&&getComputedStyle(b).visibility!=='hidden').length";
  for (const [what, st, wait, see] of [["輪到我打，牌架的燈", find((G) => G.phase === "discard" && G.turn === 0 && G.turns > 8, false), "MJ.mine&&MJ.mine.own", LIT], ["我可以碰，那幾個字", find((G) => { const o = E.options(G, 0); return o && !o.own && o.pong; }, true), "MJ.mine&&!MJ.mine.own", ACT]] as const) {
    await p.eval(`MJ.resume(${JSON.stringify(st)}),1`); await p.until(wait, "等我", 60000); await sleep(1600); const a = await p.eval<number>(see); ok(a > 0, `${what}：平常在（${a}）`);
    await p.eval("MJ.SHOW.enter(''),MJ.SHOW.enter('table'),1"); await p.until("MJ.SHOW.kits.length>4", "掛回來", 20000); await sleep(1600); const b = await p.eval<number>(see); ok(b > 0, `${what}：演出晚到也在（${b}）`);
  }
  const err = p.logs.filter((l) => /^(例外|error)/.test(l)); ok(!err.length, "沒有別的錯 " + err.slice(0, 2).join(" | "));
} catch (e) { console.log("  ✗", String(e), p.logs.slice(-4).join(" | ")); bad++; } finally { await p.close(); }
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
