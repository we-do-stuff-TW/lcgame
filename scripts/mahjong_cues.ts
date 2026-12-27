// 提示與喊牌（show_act／turn／tai／call／lian）：deno run -A scripts/mahjong_cues.ts [存圖的資料夾]
//   真的開瀏覽器、用真的滑鼠按桌上的毛筆字，一個人打一局。每次問你要不要吃碰槓胡都查：每個字按得到、沒有被蓋住、
//   彼此沒有疊到、沒有壓到手牌和計台牌；輪到你的時候查：手牌上沒有任何推薦的光（沒有哪一張自己發亮或被提亮）、
//   計台牌的數字跟 tai_now.js 一樣。再查：毛筆字的畫布被系統收走時原本的按鈕補得出來。
//   ONLY=lian 只查旗子、ONLY=tail 只查收尾（光走到一半離開、按了碰之後）。
//   MJ_PEOPLE=<素材資料夾> 有給就查桌邊坐著人的樣子，沒給查沒有人的（鏡頭不一樣，字擺的地方也不一樣）：兩種都要跑。
// 抓不到的：好不好看、牌架的燈夠不夠暗（那要用眼睛看圖）、真手機。
import { Page, sleep } from "./_mahjong.ts";
import { rng } from "../docs/mahjong/engine.js";
const OUT = Deno.args[0], PPL = Deno.env.get("MJ_PEOPLE"); let bad = 0;
const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
type Any = any; // deno-lint-ignore-line
const LOOK = `(() => { const m = MJ.mine; if(!m) return null; const r = n => { const q = n.getBoundingClientRect(); return [q.left, q.top, q.right, q.bottom]; }, B = [...document.querySelectorAll(".ak button")];
  /* 按得到的範圍比字大一圈（14），所以容許超出畫面那麼多 */
  const card = document.querySelector(".ta:not(.off) .ta-c"), hand = MJ.G.p[0].hand, lit = hand.filter(id => { const t = MJ.TB.debug().S.tiles[id]; return t.wglow > .01 || t.wdim < -.01; });
  return {n:MJ.G.log ? MJ.G.log.length : 0, own:!!m.own, ask:MJ.acts.length, can:m.o.discard || null, lit, old:!document.getElementById("act").hidden && !document.getElementById("act").classList.contains("else") && [...document.querySelectorAll("#act button")].filter(b => b.getClientRects().length).length,
    card:card && r(card), pan:(n => n && !n.hidden && n.getClientRects().length ? r(n) : null)(document.querySelector(".ta:not(.off) .ta-p")), footY:MJ.TB.handFoot().y, foot:MJ.TB.handFoot().x - (MJ.TB.handTop(1).x - MJ.TB.handTop(0).x) / 8, top:MJ.TB.handTop(1).y, port:innerHeight > innerWidth, B:B.map(b => { const q = r(b), t = document.elementFromPoint((q[0] + q[2]) / 2, (q[1] + q[3]) / 2); return {name:b.getAttribute("aria-label"), q, hit:t === b, in:q[0] >= -14 && q[1] >= 0 && q[2] <= innerWidth + 14 && q[3] <= innerHeight + 14}; })}; })()`;
const cross = (a: number[], b: number[]) => Math.min(a[2], b[2]) - Math.max(a[0], b[0]) > 2 && Math.min(a[3], b[3]) - Math.max(a[1], b[1]) > 2;
async function one(name: string, o: Any, seed: number, q: string, want = 3) {
  const p = await Page.start(o), hit = (x: number, y: number) => o.mobile ? p.tap(x, y) : p.click(x, y), rnd = (rng as Any)(seed) as () => number; let asks = 0, turns = 0; const err = new Set<string>(), no = (c: unknown, m: string) => { if (!c) err.add(m); };
  try {
    await p.go("/mahjong/?" + q); await p.until("window.MJ&&MJ.SHOW&&MJ.G", "開局", 60000);
    await p.eval("MJ.TB.setRate(20)"); if (q.includes("ppl")) await p.until("[1,2,3].every(r=>MJ.SHOW.bag.people&&MJ.SHOW.bag.people[r])", "人坐好", 30000);
    const until = (js: string, m: string, ms = 45000) => p.until(js, m, ms);
    /* 等到輪到自己打：中間問要不要吃碰一律過，打完了就開下一局 */
    const mineNow = async (m: string) => { for (let k = 0; k < 40; k++) { await until("MJ.mine||MJ.G.phase==='over'&&!document.getElementById('res').hidden", m); if (await p.eval("!!(MJ.mine&&MJ.mine.own)")) return; if (await p.eval("!!MJ.mine")) await p.eval("MJ.press('過')"); else await p.eval("document.querySelector('#res .big').click()"); await sleep(120); } throw new Error(m + "：一直沒輪到"); };
    for (let hand = 0; hand < 6 && (hand < 1 || asks < want); hand++) {
      for (let last = -1, k = 0; k < 90; k++) {
        await until("MJ.mine||MJ.G.phase==='over'&&!document.getElementById('res').hidden", "輪到我或打完"); if (await p.eval("MJ.G.phase==='over'")) break; await p.eval("MJ.TB.setRate(1)");
        await until(`!MJ.mine||MJ.mine.own&&!MJ.acts.length||document.querySelector(".ak button")||!document.getElementById("act").hidden`, "字出來", 9000); await sleep(700);
        const s = await p.eval<Any>(LOOK); if (!s) continue;
        if (s.card && !s.port) no(s.card[2] < s.foot + 3 || s.card[1] > s.footY - 4, "計台牌蓋到手牌"); if (s.pan) no(s.port || s.pan[2] < s.foot || s.pan[3] < s.top, "聽牌表蓋到手牌"); if (s.pan) no(s.pan[1] > 44, "聽牌表頂到最上面那一列");
        if (s.ask) { asks++;
          no(s.B.length >= (s.own ? 1 : 2), `要不要吃碰胡時桌上只有 ${s.B.length} 個字`); no(!s.old, "原本那一列按鈕也還在");
          for (const [i, b] of s.B.entries()) { no(b.hit, `「${b.name}」被蓋住`); no(b.in, `「${b.name}」有一部分在畫面外`); if (s.card) no(!cross(b.q, s.card), `「${b.name}」壓到計台牌`); if (!s.port) no(b.q[3] < s.top + 14, `「${b.name}」壓到手牌`); for (const c of s.B.slice(i + 1)) no(!cross(b.q, c.q), `「${b.name}」跟「${c.name}」疊在一起`); }
          if (OUT && asks <= 3) await p.shot(`${OUT}/${name}-ask${asks}.png`);
          const win = s.B.find((b: Any) => b.name === "胡"), b = win ?? s.B[Math.floor(rnd() * s.B.length)] ?? null; if (!b) break; const x = (b.q[0] + b.q[2]) / 2, y = (b.q[1] + b.q[3]) / 2; await p.eval("window.__m=MJ.mine"); await hit(x, y);
          await until("MJ.mine!==window.__m||MJ.acts.some(a=>a.sub)||document.querySelectorAll('.ak button').length", "按下去有反應", 6000); await sleep(320); continue; }
        if (s.own) { turns++; no(!s.lit.length, `輪到我，手牌上有 ${s.lit.length} 張自己亮著`);
          if (OUT && turns === 2) await p.shot(`${OUT}/${name}-turn.png`); if (last === turns) break; last = turns; const id = await p.eval<number | null>("(a=>a&&a.t==='discard'?a.id:null)(MJ.E.think(MJ.G,0))") ?? s.can?.[0] ?? (await p.eval<number>("MJ.G.p[0].hand[0]")); await p.eval(`MJ.TB.setRate(20);MJ.toss(${id})`); await sleep(60); }
      }
      await until("MJ.G.phase==='over'&&!document.getElementById('res').hidden", "這一局打完", 60000); /* 自己胡的那一張牌桌會打亮（1） */ no(await p.eval("!document.querySelector('.ak button')&&MJ.G.p[0].hand.every(id=>{const g=MJ.TB.debug().S.tiles[id].wglow;return !(g>.01&&g<.5)})"), "打完了桌上還留著字或光");
      if (asks < want) { await p.eval("MJ.TB.setRate(20);document.querySelector('#res .big').click()"); await until("MJ.G.phase!=='over'", "下一局", 20000); }
    }
    ok(!err.size && asks > 0, `${name}：問了 ${asks} 次、輪到 ${turns} 次，字都按得到、不互相疊，牌上沒有任何推薦的光${err.size ? "：" + [...err].slice(0, 8).join("；") : ""}`);
    // 選著一張牌就離開、換到另一副：那副沒有這種牌
    if (await p.eval("MJ.G.phase==='over'")) { await p.eval("document.querySelector('#res .big')&&document.querySelector('#res .big').click()"); await until("MJ.G.phase!=='over'", "再一局", 20000); }
    await p.eval("MJ.TB.setRate(20)"); await mineNow("打完再輪到我");
    await p.eval(`(()=>{const G=structuredClone(MJ.G),h=G.p[0].hand,k=h[0]>>2;window.__s={v:1,M:structuredClone(MJ.M),G,cast:MJ.cast};
      const other=G.p[1].hand.filter(id=>id>>2!==k&&id<136);h.forEach((id,i)=>{if(id>>2===k){const j=G.p[1].hand.indexOf(other.pop());[h[i],G.p[1].hand[j]]=[G.p[1].hand[j],id];}});if(!h.includes(G.p[0].drew))G.p[0].drew=h[h.length-1];h.sort((a,b)=>a-b);window.__k=k;
      for(let i=0;i<20;i++){dispatchEvent(new KeyboardEvent("keydown",{key:"ArrowRight",bubbles:true}));if(MJ.pick!==null&&MJ.pick>>2===k)break;}window.__had=MJ.pick!==null&&MJ.pick>>2===k;MJ.resume(window.__s);})()`);
    await mineNow("換過去輪到我"); await sleep(500); ok(await p.eval("window.__had&&!MJ.G.p[0].hand.some(id=>id>>2===window.__k)&&(MJ.pick===null||MJ.G.p[0].hand.includes(MJ.pick))"), `${name}：選著一張就換到另一副牌，上一副選的不留著`);
    // 毛筆字的畫布被系統收走
    for (let k = 0; k < 60; k++) { await until("MJ.mine||MJ.G.phase==='over'", "等到能吃碰"); if (await p.eval("!!(MJ.mine&&MJ.acts.length)")) break; if (await p.eval("MJ.G.phase==='over'")) { await until("!document.getElementById('res').hidden", "結算"); await p.eval("document.querySelector('#res .big').click()"); await until("MJ.G.phase!=='over'", "再一局", 20000); continue; } await p.eval("MJ.toss(MJ.mine.o.discard?MJ.mine.o.discard[0]:MJ.G.p[0].hand[0])"); await sleep(80); }
    await until("document.querySelector('.ak button')", "字出來", 8000); await p.eval(`document.querySelector(".ink-act").getContext("webgl2").getExtension("WEBGL_lose_context").loseContext()`); await sleep(500);
    const v = await p.eval<Any>(`(()=>{const A=document.getElementById("act"),L=A.hidden||A.classList.contains("else")?[]:[...A.querySelectorAll("button")].filter(b=>b.getClientRects().length),b=L[L.length-1];if(!b)return null;const r=b.getBoundingClientRect();return {n:L.length,x:r.left+r.width/2,y:r.top+r.height/2,left:document.querySelectorAll(".ak button").length}})()`);
    if (!v) ok(false, `${name}：畫布被收走之後，按鈕沒有補出來`); else { await p.eval("window.__m=MJ.mine"); await hit(v.x, v.y); await until("MJ.mine!==window.__m", "原本的按鈕按得動", 8000); ok(!v.left, `${name}：畫布被收走，原本的按鈕補出來、按得動`); }
  } catch (e) { ok(false, `${name}：${e}`); if (OUT) await p.shot(`${OUT}/${name}-fail.png`).catch(() => {}); }
  ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), `${name}：主控台零錯誤` + (p.logs.length ? "：" + [...new Set(p.logs)].join(" | ").slice(0, 400) : "")); await p.close();
}
/** 連莊的旗子：不管怎麼變過來的，最後都要跟「直接掛連 n」一模一樣（幾塊布、每塊上面畫什麼） */
const HANG = `(() => { const c = [], h = new Map(); MJ.TB.debug().S.scene.traverse(o => { if(o.name === "lian") o.traverseVisible(m => { if(!m.isMesh) return; const i = m.material.map && m.material.map.image; if(i && !h.has(i)){ const d = i.getContext("2d").getImageData(0, 0, i.width, i.height).data; let a = 7; for(let k = 0; k < d.length; k += 97) a = a * 31 + d[k] | 0; h.set(i, a); } c.push(m.geometry.attributes.position.count + ":" + (i ? h.get(i) : "")); }); }); return c.sort().join(" "); })()`;
const same = async (p: Page) => { let a = "", n = 0; for (let i = 0; i < 120 && n < 5; i++) { const b = await p.eval<string>(HANG); n = b === a ? n + 1 : 0; a = b; await sleep(200); } return a; };
async function lian(name: string, o: Any) {
  const p = await Page.start(o); await p.go("/mahjong/?seed=11" + (PPL ? "&ppl=/__ppl/" : "")); await p.until("MJ.G&&MJ.TB.debug().S", "開局", 60000); await p.until("MJ.mine", "輪到我", 60000); await sleep(1500);
  const fresh = async (n: number) => { await p.eval("MJ.G.streak=0;MJ.SHOW.emit('restore',MJ.G)"); await sleep(400); await p.eval(`MJ.G.streak=${n};MJ.SHOW.emit('restore',MJ.G)`); await sleep(1200); return await same(p); };
  for (const who of [2, 0]) {
    await p.eval(`MJ.G.dealer=${who}`); const two = await fresh(2), four = await fresh(4), eleven = await fresh(11);
    ok(two && four && eleven && new Set([two, four, eleven]).size === 3, `${name}：座位 ${who} 連二、連四、連十一掛出來不一樣`);
    await fresh(4); await p.eval("MJ.G.streak=2;MJ.SHOW.emit('restore',MJ.G)"); await sleep(1200); ok(await same(p) === two, `${name}：座位 ${who} 連四變連二（斷線時莊輪了一圈又回到他），跟直接掛連二一樣`);
    await fresh(1); for (const n of [2, 3, 5, 11]) { await p.eval(`MJ.G.streak=${n};MJ.SHOW.emit('deal',MJ.G)`); await sleep(90); } await sleep(1200); ok(await same(p) === eleven, `${name}：座位 ${who} 連著跳好幾次，最後跟直接掛連十一一樣`);
  }
  ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), `${name}旗子：主控台零錯誤`); await p.close();
}
/** 收尾：牌架的光走到一半就離開這一頁，抬著的牌要放下來（以前會一直翹著）；直拿按了「碰」，字還在桌上的時候，搶同一塊地方的動作鈕不准先露出來 */
async function tail() {
  const p = await Page.start({ w: 393, h: 852, dpr: 2, mobile: true });
  try {
    await p.go("/mahjong/?seed=11" + (PPL ? "&ppl=/__ppl/" : "")); await p.until("MJ.G&&MJ.mine", "輪到我", 60000); if (PPL) await p.until("(b=>b&&!b.hidden)(document.querySelector('.em-go'))", "動作鈕出來", 40000);
    const up = "MJ.G.p[0].hand.filter(id=>MJ.TB.debug().S.tiles[id].want).length", seen: number[] = [], left: number[] = [];
    for (const ms of [250, 400, 550]) { await p.eval("MJ.SHOW.enter('table').then?.(()=>0)"); await p.until("!!MJ.SHOW.kit('turn')", "掛上去"); await sleep(400); await p.eval("MJ.SHOW.emit('ask',{own:true}),1"); await sleep(ms); seen.push(await p.eval<number>(up)); await p.eval("MJ.SHOW.enter(''),1"); await sleep(400); left.push(await p.eval<number>(up)); }
    ok(Math.max(...seen) > 0 && !left.some(Boolean), `光走到一半就離開：那一刻抬著 ${seen} 張，離開後還翹著 ${left} 張`);
    if (PPL) {
      await p.eval(`(()=>{const E=MJ.E;for(let s=40;s<440;s++){const M=E.newMatch({seed:s,dealer:s%4}),G=E.startHand(M).G;for(let i=0;i<260&&G.phase!=="over";i++){const o=E.options(G,0);if(o&&!o.own&&o.pong&&!o.win){MJ.SHOW.enter("table");MJ.resume({v:1,M,G,cast:MJ.cast});return}const w=E.waiting(G)[0];E.act(M,G,w,E.think(G,w))}}})()`);
      await p.until("document.querySelector('.ak button[aria-label^=\"碰\"]')", "碰出來", 20000); await p.until("(b=>b&&!b.hidden)(document.querySelector('.em-go'))", "動作鈕回來", 40000); await sleep(900);
      const r = await p.eval<Any>(`(async()=>{const S=()=>{const g=document.querySelector(".em-go");return !!g&&g.getClientRects().length>0&&getComputedStyle(g).visibility!=="hidden"},early=S();document.querySelector('.ak button[aria-label^="碰"]').click();while(document.querySelector(".ak"))await new Promise(requestAnimationFrame);const t=performance.now();while(!S()&&performance.now()-t<6000)await new Promise(requestAnimationFrame);return{early,ms:performance.now()-t}})()`);
      ok(!r.early && r.ms > 380 && r.ms < 3000, `直拿按碰：字還亮著的時候動作鈕沒有露出來，擦掉之後（${r.ms | 0} 毫秒）才回來`);
    }
  } catch (e) { ok(false, `收尾：${e} ${p.logs.slice(-4)}`); }
  await p.close();
}
if (OUT) await Deno.mkdir(OUT, { recursive: true });
const jobs: [string, Any, number, string][] = [["電腦", { w: 1440, h: 900 }, 11, "seed=11"], ["直拿", { w: 393, h: 852, dpr: 2, mobile: true }, 12, "seed=12"], ["橫拿", { w: 844, h: 390, dpr: 2, mobile: true }, 13, "seed=13"]];
if (!Deno.env.get("ONLY") || Deno.env.get("ONLY") === "lian") for (const j of [0, 1]) await lian(jobs[j][0], jobs[j][1]);
if (!Deno.env.get("ONLY") || Deno.env.get("ONLY") === "tail") await tail();
if (!Deno.env.get("ONLY")) await Promise.all(jobs.map(([n, o, s, q]) => PPL ? one(n + "有人", o, s + 20, `ppl=/__ppl/&seed=${s + 20}`) : one(n, o, s, q)));
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
