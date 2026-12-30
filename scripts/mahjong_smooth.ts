// 順不順的幾個根：deno run -A scripts/mahjong_smooth.ts（MJ_PEOPLE 給了就連人一起）
//   毛筆字的筆順圖要在用到之前就算好；顯示卡斷線回來，桌子和人不能變暗；畫質自己掉下去的，下一局要回得來；玩家自己選的不准動
// 抓不到的：真手機一格要畫多久。那個只能拿手機看
import { Page, sleep } from "./_mahjong.ts";
// deno-lint-ignore no-explicit-any
type Any = any;
let bad = 0; const ok = (v: unknown, m: string) => { console.log(`  ${v ? "✓" : "✗"} ${m}`); if (!v) bad++; }, PPL = Deno.env.get("MJ_PEOPLE") ? "&ppl=/__ppl/" : "";
/** 畫面平均多亮（牌桌那一塊），一次抓整頁截圖回頁面裡算 */
async function light(p: Page) { const r = await p.cdp("Page.captureScreenshot", { format: "png" }) as Any; return await p.eval<number>(`(async()=>{const b=await createImageBitmap(await (await fetch("data:image/png;base64,${r.data ?? r.result?.data}")).blob()),c=document.createElement("canvas");c.width=b.width;c.height=b.height;const g=c.getContext("2d");g.drawImage(b,0,0);const d=g.getImageData(b.width*.2,b.height*.1,b.width*.6,b.height*.88).data;let s=0;for(let i=0;i<d.length;i+=4)s+=d[i]+d[i+1]+d[i+2];return s/(d.length/4)/3})()`); }
const p = await Page.start({ w: 1440, h: 900 });
try {
  await p.go("/mahjong/?seed=11" + PPL); await p.until("window.MJ&&MJ.mine", "輪到我", 90000); await sleep(6000);
  const w = await p.eval<Any>(`(async()=>{const m=await import("/mahjong/ink.js"),o={};for(const c of ["吃","碰","槓","胡","聽","過"]){const t=performance.now();m.strokeMap(c);o[c]=performance.now()-t}return o})()`), top = Math.max(...Object.values(w) as number[]);
  ok(top < 4, `輪到我之前，六個毛筆字的筆順都算好了（最久的一個現場還要 ${top.toFixed(1)} 毫秒）`);
  const a = await light(p); await p.eval(`(()=>{const x=MJ.TB.debug().S.r.getContext().getExtension("WEBGL_lose_context");x.loseContext();setTimeout(()=>x.restoreContext(),700)})()`); await sleep(5000); const b = await light(p);
  ok(Math.abs(b - a) < a * .02, `顯示卡斷線再回來，一樣亮（前 ${a.toFixed(1)}、後 ${b.toFixed(1)}）`);
  /* 畫質：假裝忙了一下掉到中檔，打完一局 */
  const over = async () => { await p.eval("MJ.G.phase==='over'||(MJ.TB.setRate(20),window.__a=setInterval(()=>{try{MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0))}catch(e){}},30))"); await p.until("!document.getElementById('res').hidden", "打完一局", 90000); await p.eval("clearInterval(window.__a);MJ.TB.setRate(1)"); }, next = async () => { await p.eval("document.querySelector('#res .big').click()"); await p.until("document.getElementById('res').hidden&&MJ.G.phase!=='over'", "下一局", 40000); };
  const drop = (lag: number) => p.eval(`(()=>{const F=MJ.TB.fps();MJ.TB.setFx("mid");F.forced=false;clearInterval(window.__l);window.__l=setInterval(()=>{F.lagMs=${lag}},50)})()`), tier = () => p.eval<string>("MJ.TB.fps().tier");
  const ask = async (lag: number) => { await drop(lag); await sleep(120); await p.eval("MJ.TB.retryFx()"); return await tier(); };
  ok(await tier() === "high", "這台一開始是高"); ok(await ask(50) === "mid", "掉到中檔、現在還是很吃力：不升");
  await p.eval("clearInterval(window.__l);MJ.TB.setFx('mid');MJ.TB.fps().lagMs=12;MJ.TB.retryFx()"); ok(await tier() === "mid", "玩家自己選中：不准自己升上去");
  await drop(12); await over(); await sleep(4500); ok(await tier() === "high", "掉到中檔、現在畫得很輕鬆：打完一局升回高"); await next();
  ok(await ask(12) === "high" && await ask(12) === "mid", "升過兩次又掉就不再試"); await p.eval("clearInterval(window.__l);MJ.TB.autoFx()"); ok(await tier() === "high", "設定選回自動：重新算");
  /* 換一次畫質整條後製管線換一套，舊的那套裡每一道都有一張跟畫面一樣大的圖。沒還的話換一次多佔五張，手機會被系統收掉 */
  const swap = async () => { for (const t of ["mid", "low", "high"]) { await p.eval(`(()=>{MJ.TB.setFx("${t}");MJ.TB.fps().forced=false})()`); await sleep(2600); } return await p.eval<number>("MJ.TB.debug().S.r.info.memory.textures"); };
  const t1 = await swap(), t2 = await swap(); ok(t2 === t1, `畫質來回換，貼圖有還回去（換一輪 ${t1} 張、換兩輪 ${t2} 張）`); await p.eval("MJ.TB.autoFx()");
  ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l) && !/CONTEXT_LOST|Context Lost/i.test(l)), "主控台零錯誤" + (p.logs.length ? "：" + [...new Set(p.logs)].join(" | ").slice(0, 300) : ""));
} catch (e) { ok(false, String(e).slice(0, 400) + " " + p.logs.slice(-3).join(" | ").slice(0, 300)); }
await p.close(); console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
