// 換頁接不接得上（docs/mahjong/seam.js）：[MJ_PEOPLE=<素材的資料夾>] deno run -A scripts/mahjong_seam.ts
//   open    打開網頁：第一眼就是大廳那塊底，不是黑的
//   walk    大廳按「一個人打」：空桌、原本那一頁、還沒擺好的等待畫面都不准露出來；重新整理也一樣，而且不准閃一下大廳
//   start   按「開始」到抓位、跳過到座位：沒有黑的、鏡頭沒有跳（蓋著的時候底下怎麼搬都可以）；停下來要剛好是牌局的鏡頭
//   ready   等待的畫面閒著的時候就把抓位的東西備好（grab_ready.js），按下去之後沒有再編材質；沒用到就離開，要全部還回去
//   back    回大廳：底鋪滿之前桌子還在
// 每一格都在頁面裡記下來再看：眼睛和截圖都會漏掉只有一兩格的東西。
// 改弄壞一條看它會不會變紅：TAMPER=hush（不蓋那塊底）、TAMPER=seam（不蓋最後那一格）、TAMPER=lead（鏡頭不從上一頁的地方出發）、
//   TAMPER=ready（不先備）、TAMPER=lights（編的時候燈的數目跟牌桌不一樣，坐到牌桌前用不到）、TAMPER=drop（離開房間不丟）
//   鏡頭跳的那幾格印出來：DUMP=1
// 抓不到的：看起來舒不舒服、真手機上編材質要多久。
import { Page, sleep } from "./_mahjong.ts";
let bad = 0; const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const TAMPER = Deno.env.get("TAMPER") ?? "", SWAP: Record<string, [string, string, string]> = {
  hush: ["seam.js", "get on(){ const e = cover(); return", "get on(){ const e = cover(); if(e) e.hidden = true; return"],
  seam: ["game.js", "seam.hold(TB, true); f();", "f();"],
  ready: ["grab_ready.js", "if(this.dead || !this.gen) return false;", "return false;"],
  lights: ["grab_ready.js", "if(o.isLight) L.push(o);", "if(o.isLight && L.length < 2) L.push(o);"],
  drop: ["grab_ready.js", 'K.on(() => { if(MJ.SHOW.page !== "table") ready.drop(); });', ""],
  lead: ["seam.js", "const f = from; from = null; return", "from = null; return null; const f = null; return"],
};
const extra: Record<string, string> = {}; if (TAMPER) { const [f, a, b] = SWAP[TAMPER], src = await Deno.readTextFile(new URL(`../docs/mahjong/${f}`, import.meta.url)); if (src.split(a).length !== 2) throw new Error("要弄壞的那一行找不到了"); const t = await Deno.makeTempFile({ suffix: ".js" }); await Deno.writeTextFile(t, src.replace(a, b)); extra[`/mahjong/${f}`] = "/private" + t.replace(/^\/private/, ""); }
// deno-lint-ignore no-explicit-any
type Any = any;
/** 每一格記：幾毫秒、最上面那塊底多濃、大廳在不在、等待畫面在不在、桌子露不露得出來、蓋著的那張多濃、鏡頭在哪 */
const REC = `(()=>{const L=window.__f=[];const o=s=>{const n=typeof s==='string'?document.querySelector(s):s;if(!n)return 0;const c=getComputedStyle(n);return c.display==='none'||c.visibility==='hidden'?0:+c.opacity};const B=()=>document.body.classList;
const f=n=>{const S=window.MJ&&MJ.TB.debug().S,c=S&&S.camera.position;L.push({t:n||performance.now(),hush:o('#hush'),lobby:o('#lobby'),room:B().contains('r2on'),grab:B().contains('grab'),table:o('#table'),stage:o('#stage'),old:o('#start'),pic:Math.max(0,...[...document.querySelectorAll('.seam')].map(o)),cam:c?[c.x,c.y,c.z]:null,d:S&&S.shot?S.shot.d:0});requestAnimationFrame(f)};f()})()`;
const film = (p: Page) => p.eval<Any[]>("__f.splice(0)");
/** 沒有蓋著的時候，鏡頭最快走多快（每毫秒幾單位）。四十毫秒一段來算：機器忙的時候一格長一格短，只看相鄰兩格會把那個當成跳 */
const fast = (F: Any[]) => { let m = 0, at = 0, i = 0; for (let j = 1; j < F.length; j++) { const b = F[j]; if (!b.cam || b.pic > .97 || b.hush > .97) { i = j + 1; continue; } while (i < j && b.t - F[i + 1]?.t >= 40) i++; const a = F[i]; if (i >= j || b.t - a.t < 40) continue; const v = Math.hypot(...a.cam.map((x: number, k: number) => x - b.cam[k])) / (b.t - a.t); if (v > m) { m = v; at = b.t - F[0].t; } } if (Deno.env.get("DUMP") && m >= .05) console.log(F.filter((f) => Math.abs(f.t - F[0].t - at) < 140).map((f) => `    ${(f.t - F[0].t) | 0} 圖 ${f.pic.toFixed(2)} 底 ${f.hush.toFixed(2)} 鏡頭 ${f.cam?.map((x: number) => x.toFixed(1))}`).join("\n")); return [m, at]; };
/** 蓋上之前的鏡頭，跟剛要掀開那一格的鏡頭差多遠。掀開的時候已經站在別的地方，淡掉就會看到兩張對不起來的桌子 */
const apart = (F: Any[]) => { const i = F.findIndex((f) => f.pic > .97), j = F.findIndex((f, k) => k > i && f.pic < .97); return i < 1 || j < 0 ? 99 : Math.hypot(...F[i - 1].cam.map((x: number, k: number) => x - F[j].cam[k])); };
const solo = "document.getElementById('lbSolo').click()", go = "document.querySelector('.r2 [data-k=go]')";
const quiet = (p: Page) => ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤" + (p.logs.length ? "：" + [...new Set(p.logs)].join(" | ").slice(0, 300) : ""));

for (const [n, o] of [["電腦", { w: 1280, h: 800 }], ["手機直拿", { w: 393, h: 852, dpr: 2, mobile: true }]] as const) {
  console.log(n); const p = await Page.start({ extra, ...o });
  try {
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{${REC}})` });
    await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(900); let F = await film(p);
    ok(F[0].hush === 1 && F.every((f) => f.hush + f.lobby > .6), `打開網頁：從第一格起就有底，沒有黑的（最淡 ${Math.min(...F.map((f) => f.hush + f.lobby)).toFixed(2)}）`); ok(F.at(-1).hush === 0 && F.at(-1).lobby === 1, "大廳亮出來之後，那塊底收乾淨");
    const walk = (F: Any[], what: string) => { const out = F.filter((f) => f.hush < .97 && f.lobby < .5), raw = out.filter((f) => !f.room || f.old > 0); ok(out.length > 5 && !raw.length, `${what}：露出來的時候等待的畫面已經站好（沒站好就露出來 ${raw.length} 格）`); const c = out.filter((f) => f.hush > .03).length; ok(c > 3, `${what}：是淡出來的（${c} 格），不是一格跳出來`); };
    await p.eval(solo); await p.until("document.body.classList.contains('r2on')", "等待的畫面", 20000); await p.until(go, "開始"); await sleep(1100); walk(await film(p), "大廳按「一個人打」");
    if (n === "電腦") { await p.eval("sessionStorage.setItem('mj.solo','1')" /* 打過一局才會記下來 */); await p.go("/mahjong/?ppl=/__ppl/&x=2"); await p.until("window.MJ&&document.body.classList.contains('r2on')", "等待的畫面", 40000); await sleep(1100); F = await film(p); ok(!F.some((f) => f.lobby > 0), "一個人打的時候重新整理：大廳沒有閃出來"); walk(F, "重新整理"); }
    await p.until("MJ.SHOW.can('grab')", "抓位載到了", 15000); await sleep(600);
    await p.eval("import('/mahjong/grab_ready.js').then(m=>{window.__ready=m.ready})"); const all = await p.until("__ready.box&&__ready.box.done", "備好", 15000).then(() => true, () => false); ok(all, "等待的畫面閒著的時候，抓位的東西備好了"); await p.eval("window.__had=new Set(MJ.TB.debug().S.r.info.programs),1"); await film(p);
    await p.eval(`${go}.click()`); await p.until("document.querySelector('.gr-skip')", "抓位", 20000); await p.until("!document.body.classList.contains('seamed')", "掀開", 15000); const made = await p.eval<string[]>("MJ.TB.debug().S.r.info.programs.filter(q=>!__had.has(q)&&!/^(MeshDepth|MeshNormal|Shader)Material$/.test(q.type)).map(q=>q.type)"); /* 掀開之後別題自己備的（表情的道具）不算 */ await sleep(1500); F = await film(p);
    ok(F.some((f) => f.pic > .97) && F.every((f) => f.table > .97 && f.stage > .97), "按「開始」：從頭到尾桌子都亮著，沒有黑的"); { const [v, at] = fast(F); ok(v < .12, `按「開始」：鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); } { const d = apart(F); ok(d < 1.5, `按「開始」：掀開那一刻鏡頭還停在等待畫面的地方（差 ${d.toFixed(2)} 單位）`); }
    { const a = F.find((f) => f.pic > .97)?.t ?? 0, ms = (F.find((f) => f.t > a && f.pic < .97)?.t ?? 1e6) - a, late = made; /* 影子和朝向那幾支小，畫的時候才編得到 */
      ok(!late.length, `按「開始」：沒有等到這時候才編的材質 ${late}`); ok(ms < 900, `按「開始」：畫面停 ${ms | 0} 毫秒就掀開`); }
    await p.eval("document.querySelector('.gr-skip').click()"); await p.until("!document.body.classList.contains('grab')&&MJ.G", "開打", 20000); await sleep(300); F = await film(p);
    { const [v, at] = fast(F); ok(v < .12, `跳過：鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); } ok(F.every((f) => f.stage > .97), "跳過：沒有黑的");
    ok(await p.eval("!document.querySelector('.seam')&&!document.body.classList.contains('seamed')"), "蓋著的那張圖收乾淨");
    await p.until("MJ.mine", "輪到我", 60000); await film(p); await p.eval("document.getElementById('back').click()"); await sleep(200); await p.eval("[...document.querySelectorAll('#dlg button')].find(b=>/離開/.test(b.textContent))?.click()"); await p.until("MJ.at==='lobby'", "回大廳"); await sleep(700); F = await film(p);
    const f0 = F.findIndex((f) => f.lobby > 0); ok(f0 > 0 && F[f0].table === 1 && F.at(-1).table === 0 && F.at(-1).lobby === 1, "回大廳：底鋪上來的時候桌子還在，鋪滿才藏");
    /* 沒打就走：備好的要全部還回去。連去兩次，第二次不准比第一次多 */ await p.eval("localStorage.removeItem('mj.save')"); const left: string[] = []; for (let i = 0; i < 2; i++) { await p.eval(solo); await p.until("document.body.classList.contains('r2on')&&" + go, "等待的畫面", 20000); await p.until("__ready.box&&(__ready.box.done||" + !all + ")", "再備一次", 15000); await p.eval("document.getElementById('startBack').click()"); await p.until("MJ.at==='lobby'", "回大廳"); await sleep(900); left.push(await p.eval("(()=>{const i=MJ.TB.debug().S.r.info;return [i.programs.length,i.memory.textures,i.memory.geometries].join()})()")); }
    ok(await p.eval("!__ready.box") && left[0] === left[1], `沒打就離開房間：備好的東西丟掉了（材質、貼圖、形狀 ${left.join(" → ")}）`); quiet(p);
  } catch (e) { ok(false, String(e)); console.log(p.logs.slice(0, 5).join("\n")); } finally { await p.close(); }
}
console.log(bad ? `\n${bad} 條沒過` : "\n全過"); Deno.exit(bad ? 1 : 0);
