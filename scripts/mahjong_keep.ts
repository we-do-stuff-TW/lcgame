// 撐不撐得住：MJ_PEOPLE=<素材夾> deno run -A scripts/mahjong_keep.ts
//   colors  三種桌布 × 三種牌背：九種都真的不一樣，換四十次之後回到同一種，畫面跟第一次一樣、顯示卡裡的東西沒有多
//   card    顯示卡斷線再回來：高、中、低三檔，整張畫面切成一格一格比，每一格都要回到原來的顏色（只看平均亮度的話，一小塊沒回來看不出來）
//   waits   等待畫面（room_pick.js 那幾案）進去出來四次：第二次之後，回到大廳時顯示卡裡的東西一樣多
//   hands   至少打十局、三場，每一場結束後回大廳量一次：第二場起一樣多
//   ONLY=colors,card 只跑那幾段。改弄壞一條看它會不會變紅：TAMPER=dye（換牌背沒換到）、TAMPER=env（斷線回來反光沒補）、TAMPER=toss（離開等待畫面時東西沒還）
// 抓不到的：好不好看、真手機的記憶體多大、不在畫面上的東西斷線後有沒有回來。
import { Page, sleep } from "./_mahjong.ts";
// deno-lint-ignore no-explicit-any
type Any = any;
if (!Deno.env.get("MJ_PEOPLE")) { console.log("要給 MJ_PEOPLE（素材的資料夾）：等待畫面和人都要靠它"); Deno.exit(2); }
let bad = 0; const ok = (v: unknown, m: string) => { console.log(`  ${v ? "✓" : "✗"} ${m}`); if (!v) bad++; };
const TAMPER = Deno.env.get("TAMPER") ?? "", SWAP: Record<string, [string, string, string]> = {
  dye: ["table.js", "S.im.material.userData.u.uBack.value.setHex(BACK[back] || BACK.green);", ""],
  env: ["table.js", "scene.environment.dispose(); scene.environment = X.makeEnv(r); S.dirty = 6;", "S.dirty = 6;"],
  toss: ["room_set.js", "K.on(() => trash.forEach(x => x.dispose()));", ""],
};
const extra: Record<string, string> = {}; if (TAMPER) { const [f, a, b] = SWAP[TAMPER], src = await Deno.readTextFile(new URL(`../docs/mahjong/${f}`, import.meta.url)); if (src.split(a).length !== 2) throw new Error("要弄壞的那一行找不到了（或不只一處）"); const t = await Deno.realPath(await Deno.makeTempFile({ suffix: ".js" })); await Deno.writeTextFile(t, src.replace(a, () => b)); extra[`/mahjong/${f}`] = t; }

const calm = (p: Page) => p.until("(()=>{const {S,X}=MJ.TB.debug();return S.dirty<=0&&!X.fxPending()})()", "畫面停下來", 6000).catch(() => {});
/** 整張畫面切成 32×20 格，每一格的平均色 */
async function grid(p: Page) { const r = await p.cdp("Page.captureScreenshot", { format: "png" }) as Any; return await p.eval<number[][]>(`(async()=>{const b=await createImageBitmap(await (await fetch("data:image/png;base64,${r.data}")).blob()),c=document.createElement("canvas");c.width=32;c.height=20;const g=c.getContext("2d");g.imageSmoothingQuality="high";g.drawImage(b,0,0,32,20);const d=g.getImageData(0,0,32,20).data,o=[];for(let i=0;i<d.length;i+=4)o.push([d[i],d[i+1],d[i+2]]);return o})()`); }
const worst = (a: number[][], b: number[][]) => Math.max(...a.map((q, i) => Math.max(...q.map((v, k) => Math.abs(v - b[i][k])))));
/** 顯示卡裡有幾張貼圖、幾個形狀 */
/** 場上每樣東西都先畫過一次再量：東西是鏡頭第一次照到才送進顯示卡的，不先畫，打到第四場才照到的那一件會被當成漏掉 */
const touch = (p: Page) => p.eval("import('/mahjong/show_kit.js').then(({THREE})=>{const S=MJ.TB.debug().S,r=S.r,was=[],t=new THREE.WebGLRenderTarget(16,16),old=r.getRenderTarget();S.scene.traverse(o=>{was.push([o,o.visible,o.frustumCulled]);if(!o.isLight){o.visible=true;o.frustumCulled=false}});r.setRenderTarget(t);try{r.render(S.scene,S.camera)}finally{r.setRenderTarget(old);for(const [o,v,f] of was){o.visible=v;o.frustumCulled=f}t.dispose();r.shadowMap.needsUpdate=true;S.dirty=6}})");
const mem = (p: Page) => p.eval<[number, number]>("(()=>{const m=MJ.TB.debug().S.r.info.memory;return [m.textures,m.geometries]})()");
const same = (a: number[], b: number[]) => a[0] <= b[0] && a[1] <= b[1], say = (x: number[]) => `${x[0]} 張貼圖、${x[1]} 個形狀`;
/* 沒有演出（不坐人、不冒字）的牌桌：整張畫面只有爐火在動，才比得出哪一格不對 */
const bare = async (p: Page) => { await p.go("/mahjong/?seed=11&show=0&fx=high"); await p.until("window.MJ&&MJ.mine&&!MJ.TB.busy()", "輪到我", 60000); await sleep(1500); await calm(p); };

const PARTS: Record<string, (p: Page) => Promise<void>> = {
  async colors(p) {
    await bare(p); const F = ["green", "wine", "navy"], B = ["green", "amber", "blue"], G: Record<string, number[][]> = {}, m0 = await mem(p);
    const put = async (f: string, b: string) => { await p.eval(`MJ.TB.setLook("${f}","${b}")`); await sleep(120); await calm(p); return await grid(p); };
    for (const f of F) for (const b of B) G[f + b] = await put(f, b);
    const L = Object.values(G); let near = 999; for (let i = 0; i < L.length; i++) for (let j = 0; j < i; j++) near = Math.min(near, worst(L[i], L[j])); ok(near > 12, `九種搭配兩兩都分得出來（最像的兩種，差最多的那一格差 ${near}）`);
    for (let i = 0; i < 40; i++) { await p.eval(`MJ.TB.setLook("${F[i % 3]}","${B[(i * 2 + 1) % 3]}")`); await sleep(16); }
    const d = Math.max(worst(G.wineblue, await put("wine", "blue")), worst(G.greengreen, await put("green", "green"))); ok(d < 8, `換四十次之後回到同一種，跟第一次一樣（最大差 ${d}）`); const m1 = await mem(p); ok(same(m1, m0), `換來換去沒有多佔（前 ${say(m0)}，後 ${say(m1)}）`);
  },
  async card(p) {
    await bare(p); for (const [t, n] of [["high", "高"], ["mid", "中"], ["low", "低"]]) {
      await p.eval(`MJ.TB.setFx("${t}")`); await sleep(500); await calm(p); const a = await grid(p);
      await p.eval(`new Promise(ok=>{const {S}=MJ.TB.debug(),x=S.r.getContext().getExtension("WEBGL_lose_context");S.canvas.addEventListener("webglcontextrestored",()=>ok(1),{once:true});x.loseContext();setTimeout(()=>x.restoreContext(),400)})`);
      /* 回來之後每一種材質重新編、每一張圖重新送：等到畫面不再變 */
      let b = await grid(p), k = 0; for (; k < 20; k++) { await sleep(300); await calm(p); const c = await grid(p); if (k > 3 && worst(b, c) < 3) break; b = c; } const d = worst(a, b); ok(d < 8, `畫質${n}：斷線再回來，每一格都一樣（最大差 ${d}）`);
    }
  },
  async waits(p) {
    await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(500);
    for (const w of ["", "a", "b", "c"]) {
      if (w && !await Deno.stat(new URL(`../docs/mahjong/wait_${w}.js`, import.meta.url)).then(() => true, () => false)) continue;      /* 挑定之後會刪掉沒挑中的 */
      const L: number[][] = []; for (let i = 0; i < 4; i++) {
        /* 每一趟坐同樣四位：每個人的模型大小、貼圖張數不一樣，照平常隨便抽的話，數字本來就會上下差一兩張 */ await p.eval(`(()=>{let a=7;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})();globalThis.PICK={wait:"${w}"};document.getElementById("lbSolo").click()`); await p.until("document.body.classList.contains('r2on')&&document.querySelector('.r2 [data-k=go]')", "等待畫面", 40000); await sleep(1800);
        await p.eval("document.getElementById('startBack').click()"); await p.until("MJ.at==='lobby'&&!document.body.classList.contains('r2on')", "回大廳", 20000); await sleep(500); await touch(p); await sleep(150); L.push(await mem(p)); }
      /* 第一次不比：人的模型、桌上的東西第一次用到才送進顯示卡，之後留著給下一次用。真的漏的話，後面每一次都會再多 */
      ok(same(L[3], L[1]), `等待畫面「${w || "原本"}」再進出三次，回大廳都一樣多（${L.map(say).join(" → ")}）`);
    }
  },
  async hands(p) {
    await p.go("/mahjong/?ppl=/__ppl/&seed=5"); await p.until("window.MJ&&MJ.mine", "輪到我", 60000); await p.eval("MJ.TB.setRate(20);window.__a=setInterval(()=>{try{MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0))}catch(e){}},30)");
    const L: number[][] = []; let hands = 0; const T0 = Date.now(); while (hands < 10 || L.length < 3) {
      if (Date.now() - T0 > 240000) throw new Error("打不完"); await p.until("!document.getElementById('res').hidden", "打完一局", 90000); hands++; await sleep(400);
      /* 一場打完：回大廳量一次，再重新坐下 */
      const end = await p.eval("/結果/.test(document.querySelector('#res .big').textContent)"); await p.eval("document.querySelector('#res .big').click()"); if (!end) { await p.until("document.getElementById('res').hidden", "下一局", 40000); continue; }
      await sleep(900); await p.eval("document.getElementById('back').click()"); await sleep(250); await p.eval("[...document.querySelectorAll('#dlg button')].find(b=>/離開/.test(b.textContent))?.click()"); await p.until("MJ.at==='lobby'", "回大廳", 20000); await sleep(900); await touch(p); await sleep(200); L.push(await mem(p));
      await p.eval("document.getElementById('lbSolo').click()"); await p.until("document.body.classList.contains('r2on')", "等待畫面", 40000); await sleep(600); await p.eval("import('/mahjong/cast.js').then(m=>{MJ.bench=m.CAST.slice(0,4);document.querySelector('.r2 [data-k=go]').click()})"); await p.until("(document.querySelector('.gr-skip')?.click(),MJ.at==='table'&&MJ.G&&!document.body.classList.contains('grab'))", "開打", 60000);
    }
    /* 第一場不比：第一次用到的東西才送進顯示卡。後面幾場都坐同四位（每個人的模型大小不一樣，換人的話數字本來就會差一點） */
    ok(same(L.at(-1)!, L[1]), `打了 ${hands} 局、${L.length} 場，第二場起每一場結束回大廳都一樣多（${L.map(say).join(" → ")}）`);
  },
};
const only = Deno.env.get("ONLY")?.split(",") ?? Object.keys(PARTS);
for (const k of only) { const p = await Page.start({ w: 1280, h: 800, extra }); try { await PARTS[k](p); const L = p.logs.filter((l) => /^(例外|error|載不到)/.test(l) && !/CONTEXT_LOST|Context Lost/i.test(l)); ok(!L.length, `${k}：主控台零錯誤` + (L.length ? "：" + [...new Set(L)].join(" | ").slice(0, 300) : "")); } catch (e) { ok(false, `${k}：` + String(e).slice(0, 400)); } finally { await p.close(); } }
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
