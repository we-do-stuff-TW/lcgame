// 換頁接不接得上（docs/mahjong/seam.js）：MJ_PEOPLE=<素材的資料夾> deno run -A scripts/mahjong_seam.ts [solo|guest|odd] [只跑標題裡有這幾個字的，guest 和 odd 用]（不給＝全部跑）
//  ---- solo：一個人打 ----
//   open    打開網頁：第一眼就是大廳那塊底，不是黑的
//   walk    大廳按「一個人打」：空桌、原本那一頁、還沒擺好的等待畫面都不准露出來；重新整理也一樣，而且不准閃一下大廳
//   start   按「開始」到抓位、跳過到座位：沒有黑的、鏡頭沒有跳（蓋著的時候底下怎麼搬都可以）；停下來要剛好是牌局的鏡頭
//   ready   等待的畫面閒著的時候就把抓位的東西備好（grab_ready.js），按下去之後沒有再編材質；沒用到就離開，要全部還回去
//   back    回大廳：底鋪滿之前桌子還在
//  ---- guest：連線的客人，開始是別人按的（等待畫面 a、b、c 三案；本機的伺服器，不碰線上）----
//   桌上收乾淨才換頁、鏡頭接得上；a 案正在對面換角色的時候開局，直接淡過去、不轉半圈；b 案直拿，掀開之後桌子不轉（轉的話遠處的人會滑過去）；房主自己那邊不收第二次
//  ---- odd：等客人收桌子的時候出事 ----
//   等的時候離開、位子不見了、那一頁一直沒說好、等到一半牌局又不開了：都不准卡住
// 每一格都在頁面裡記下來再看：眼睛和截圖都會漏掉只有一兩格的東西。
// 改弄壞一條看它會不會變紅：TAMPER=hush（不蓋那塊底）、TAMPER=seam（不蓋最後那一格）、TAMPER=lead（鏡頭不從上一頁的地方出發）、
//   TAMPER=gate（客人不等桌子收好）、TAMPER=wide（在對面也留下來收桌子）、TAMPER=spin（在對面也從那裡滑過來）、TAMPER=tilt（直拿的桌子照樣從正的轉過去）、TAMPER=again（房主也再收一次）、TAMPER=hop（等完不看人還在不在這一頁）、TAMPER=cap（一直等下去）
//   TAMPER=ready（不先備）、TAMPER=lights（編的時候燈的數目跟牌桌不一樣，坐到牌桌前用不到）、TAMPER=drop（離開房間不丟）
//   鏡頭跳的那幾格印出來：DUMP=1
// 抓不到的：看起來舒不舒服、真手機上編材質要多久。
import { Page, sleep } from "./_mahjong.ts";
import { Player, startNet } from "./_mjnet.ts";
const PART = Deno.args[0] ?? "", part = (n: string) => !PART || PART === n;
let bad = 0; const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const TAMPER = Deno.env.get("TAMPER") ?? "", SWAP: Record<string, [string, string, string]> = {
  hush: ["seam.js", "get on(){ const e = cover(); return", "get on(){ const e = cover(); if(e) e.hidden = true; return"],
  seam: ["game.js", "seam.hold(TB, true); f();", "f();"],
  ready: ["grab_ready.js", "if(this.dead || !this.gen) return false;", "return false;"],
  lights: ["grab_ready.js", "if(o.isLight) L.push(o);", "if(o.isLight && L.length < 2) L.push(o);"],
  drop: ["grab_ready.js", 'K.on(() => { if(MJ.SHOW.page !== "table") ready.drop(); });', ""],
  gate: ["game.js", 'SHOW.gate("leave", null, 1600, true)', "Promise.resolve()"],
  wide: ["seam.js", "const WIDE = 1.2,", "const WIDE = 99,"],
  spin: ["seam.js", "from = far ? null : read(S.camera)", "from = read(S.camera)"],
  tilt: ["grab_disc.js", "if(K.port && Math.abs(seam.az - R.a * Q) < .4)", "if(false)"],
  again: ["wait_a.js", 'K.gate("leave", () => { if(tidied) return tidied;', 'K.gate("leave", () => { if(tidied){ tidied = null; return tidy(130); }'],
  hop: ["game.js", "off = () => { if(h !== hop) return true;", "off = () => { return false;"],
  cap: ["game.js", 'SHOW.gate("leave", null, 1600, true)', 'SHOW.gate("leave", null, 160000, true)'],
  lead: ["seam.js", "const f = from; from = null; return", "from = null; return null; const f = null; return"],
};
const extra: Record<string, string> = {}; if (TAMPER) { const [f, a, b] = SWAP[TAMPER], src = await Deno.readTextFile(new URL(`../docs/mahjong/${f}`, import.meta.url)); if (src.split(a).length !== 2) throw new Error("要弄壞的那一行找不到了"); const t = await Deno.makeTempFile({ suffix: ".js" }); await Deno.writeTextFile(t, src.replace(a, b)); extra[`/mahjong/${f}`] = "/private" + t.replace(/^\/private/, ""); }
// deno-lint-ignore no-explicit-any
type Any = any;
/** 每一格記：幾毫秒、最上面那塊底多濃、大廳在不在、等待畫面在不在、桌子露不露得出來、蓋著的那張多濃、鏡頭在哪。
 *  客人那條路另外記：伺服器說開了沒、桌子轉了多少、鏡頭在桌子的哪一邊、桌上還看得到幾張牌（等待畫面自己擺的，不算牌局那一副） */
const REC = `(()=>{const L=window.__f=[];
const tiles=()=>{const S=MJ.TB.debug().S,v=S.camera.position.clone();let n=0;S.scene.traverseVisible(o=>{const g=o.geometry;if(o===S.im||!g||!g.attributes.aFace)return;if(o.isInstancedMesh){const m=o.instanceMatrix.array;for(let i=0;i<o.count;i++){if(!m[i*16+9]&&!m[i*16+6]&&!m[i*16+5])continue;v.set(m[i*16+12],m[i*16+13],m[i*16+14]).applyMatrix4(o.matrixWorld);if(v.y>.02)n++}}else{v.setFromMatrixPosition(o.matrixWorld);if(v.y>.02)n++}});return n};const o=s=>{const n=typeof s==='string'?document.querySelector(s):s;if(!n)return 0;const c=getComputedStyle(n);return c.display==='none'||c.visibility==='hidden'?0:+c.opacity};const B=()=>document.body.classList;
const f=n=>{const S=window.MJ&&MJ.TB.debug().S,c=S&&S.camera.position;const N=window.MJ&&MJ.NET&&MJ.NET.room,q=S&&S.camera.matrixWorld.elements;if(window.__net&&S)Object.assign(__net,{play:!!N&&N.phase!=='lobby',at:MJ.at,turn:S.deck.rotation.y,az:Math.atan2(q[8],q[10]),tiles:B().contains('r2on')?tiles():0});L.push({...(window.__net||{}),t:n||performance.now(),hush:o('#hush'),lobby:o('#lobby'),room:B().contains('r2on'),grab:B().contains('grab'),table:o('#table'),stage:o('#stage'),old:o('#start'),pic:Math.max(0,...[...document.querySelectorAll('.seam')].map(o)),cam:c?[c.x,c.y,c.z]:null,d:S&&S.shot?S.shot.d:0});requestAnimationFrame(f)};f()})()`;
const film = (p: Page) => p.eval<Any[]>("__f.splice(0)");
/** 沒有蓋著的時候，鏡頭最快走多快（每毫秒幾單位）。四十毫秒一段來算：機器忙的時候一格長一格短，只看相鄰兩格會把那個當成跳 */
const fast = (F: Any[]) => { let m = 0, at = 0, i = 0; for (let j = 1; j < F.length; j++) { const b = F[j]; if (!b.cam || b.pic > .97 || b.hush > .97) { i = j + 1; continue; } while (i < j && b.t - F[i + 1]?.t >= 40) i++; const a = F[i]; if (i >= j || b.t - a.t < 40) continue; const v = Math.hypot(...a.cam.map((x: number, k: number) => x - b.cam[k])) / (b.t - a.t); if (v > m) { m = v; at = b.t - F[0].t; } } if (Deno.env.get("DUMP") && m >= .05) console.log(F.filter((f) => Math.abs(f.t - F[0].t - at) < 140).map((f) => `    ${(f.t - F[0].t) | 0} 圖 ${f.pic.toFixed(2)} 底 ${f.hush.toFixed(2)} 鏡頭 ${f.cam?.map((x: number) => x.toFixed(1))}`).join("\n")); return [m, at]; };
/** 蓋上之前的鏡頭，跟剛要掀開那一格的鏡頭差多遠。掀開的時候已經站在別的地方，淡掉就會看到兩張對不起來的桌子 */
const apart = (F: Any[]) => { const i = F.findIndex((f) => f.pic > .97), j = F.findIndex((f, k) => k > i && f.pic < .97); return i < 1 || j < 0 ? 99 : Math.hypot(...F[i - 1].cam.map((x: number, k: number) => x - F[j].cam[k])); };
const solo = "document.getElementById('lbSolo').click()", go = "document.querySelector('.r2 [data-k=go]')";
const quiet = (p: Page) => ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤" + (p.logs.length ? "：" + [...new Set(p.logs)].join(" | ").slice(0, 300) : ""));

if (part("solo")) for (const [n, o] of [["電腦", { w: 1280, h: 800 }], ["手機直拿", { w: 393, h: 852, dpr: 2, mobile: true }]] as const) {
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

/* ================= 連線的客人 ================= */
const PH = { w: 393, h: 852, dpr: 2, mobile: true }, MAC = { w: 1280, h: 800 }, SM = { w: 900, h: 600 };
type Net = Awaited<ReturnType<typeof startNet>>;
/** 開一桌：甲是房主，乙是客人，一個電腦，空一個位子（那一邊的牌還散著）。see 量哪一邊 */
async function table(net: Net, W: string, o: Any, host = false) {
  const mk = async (uid: string, name: string, x: string, s: Any) => { const p = await Player.open(net.base, { uid, name, ...s }); await p.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{window.__net={};${REC}})` }); await p.go(`/mahjong/?ppl=/__ppl/&wait=${W}${x}`); await p.until("document.querySelector('.r2')", "等待的畫面", 40000); return p; };
  const a = await mk("1", "阿甲", "&open=1", host ? o : SM); let b: Player | null = null;
  try {
    b = await mk("2", "小乙", "&room=" + await a.eval("MJ.NET.code"), host ? SM : o); const g = b; await a.eval("document.querySelector('.r2 [data-k=ai1]:not([hidden]),.r2 [data-k=ai2]:not([hidden])').click()"); await g.until("MJ.SHOW.can('grab')&&MJ.NET.room.seats.filter(s=>s.kind!=='open').length===3", "三個人", 15000); await sleep(3600);
    return { a, b, see: host ? a : b, close: async () => { await a.close(); await g.close(); } };
  } catch (e) { await a.close(); if (b) await b.close(); throw e; }
}
const begin = `${go}.click()`, shown = "document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')&&MJ.at==='table'";
/** 從伺服器說開了，到蓋上、掀開、再過 ms */
const watch = async (t: Any, ms = 1300) => { await t.see.eval("__f.splice(0),1"); await t.a.eval(begin); await t.see.until(shown, "掀開", 15000); await sleep(ms); const F = await t.see.eval("__f.splice(0)") as Any[], i = F.findIndex((f) => f.play), c = F.findIndex((f, k) => k >= i && f.pic > .97), l = F.findIndex((f, k) => k > c && f.pic < .97); return { F, i, c, l, wait: F[c].t - F[i].t, last: F[c - 1], first: F[l], after: F.slice(l), told: F.slice(i) }; };
const still = (p: Player) => ok(!p.news().some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤");
if (part("guest") || part("odd")) {
  const net = await startNet({ speed: 1, seed: 7, extra }); if (net.seam) { ok(false, net.seam); }
  const run = async (what: string, W: string, o: Any, f: (t: Any) => Promise<void>, host = false) => { if (!what.includes(Deno.args[1] ?? "")) return; console.log(what); let t: Any = null; try { t = await table(net, W, o, host); await f(t); still(t.see); } catch (e) { ok(false, what + "：" + String(e).slice(0, 300)); if (t) console.log(t.see.page.logs.slice(0, 5).join("\n")); } finally { if (t) await t.close(); } };
  /** 收乾淨、接得上 */
  const clean = (x: Any) => {
    ok(x.F[x.i].tiles > 3 && x.last.tiles === 0, `伺服器說開了的時候桌上有 ${x.F[x.i].tiles} 張牌，換頁那一格剩 ${x.last.tiles} 張`); ok(x.wait > 350 && x.wait < 1850, `等桌子收好才換頁（${x.wait | 0} 毫秒）`);
    { const [v, at] = fast(x.told); ok(v < .12, `鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); }
    /* 掀開那一刻：鏡頭相對桌子還在原地。桌子自己可以是斜的，所以把鏡頭轉回桌子的方向再比 */ const rel = (f: Any) => { const c = Math.cos(-f.turn), s = Math.sin(-f.turn), [X, y, z] = f.cam; return [X * c + z * s, y, z * c - X * s]; }, p = rel(x.last), q = rel(x.first), d = Math.hypot(...p.map((v: number, k: number) => v - q[k])); ok(d < 1.5, `掀開那一刻鏡頭還停在等待畫面的地方（差 ${d.toFixed(2)} 單位）`);
  };
  if (part("guest")) {
    await run("a 案，客人，電腦", "a", MAC, async (t) => clean(await watch(t)));
    await run("a 案，客人正在對面換角色", "a", MAC, async (t) => {
      await t.see.eval("document.querySelector('.r2 [data-k=sw]').click()"); await sleep(1500); const x = await watch(t); ok(Math.abs(x.F[x.i].az) > 2.5, `開局的時候鏡頭在桌子對面（${(x.F[x.i].az * 57.3) | 0}°）`); ok(x.wait < 420, `不收桌子，馬上走（${x.wait | 0} 毫秒）`);
      const far = Math.max(...x.after.map((f: Any) => Math.abs(f.az))); ok(far < .3, `掀開之後鏡頭沒有從旁邊轉回來（最多偏 ${(far * 57.3).toFixed(0)}°）`);
    });
    await run("b 案，客人，直拿", "b", PH, async (t) => { const x = await watch(t); clean(x); const T = x.after.map((f: Any) => f.turn), turned = Math.max(...T) - Math.min(...T); ok(turned < .05, `掀開之後桌子和人沒有轉（轉了 ${(turned * 57.3).toFixed(0)}°）`); });
    await run("c 案，客人，電腦", "c", MAC, async (t) => clean(await watch(t)));
    await run("a 案，房主自己按", "a", MAC, async (t) => { const x = await watch(t); ok(x.last.tiles === 0, `換頁那一格桌上剩 ${x.last.tiles} 張牌`); ok(x.wait < 420, `伺服器回話之後沒有再收一次（${x.wait | 0} 毫秒）`); }, true);
  }
  if (part("odd")) {
    const settled = "MJ.at==='lobby'&&!document.querySelector('.seam')&&!document.body.classList.contains('seamed')&&!document.body.classList.contains('r2on')";
    await run("等的時候離開", "a", MAC, async (t) => {
      const b: Player = t.b; await t.a.eval(begin); await b.until("MJ.NET.room&&MJ.NET.room.phase!=='lobby'", "開了", 8000); await sleep(150); ok(await b.eval("MJ.at==='room'"), "還在等桌子收好"); await b.eval("document.getElementById('back').click()"); await sleep(60); await b.eval("[...document.querySelectorAll('#dlg button')].find(x=>/離開/.test(x.textContent))?.click()");
      await b.until("MJ.at==='lobby'", "回大廳", 4000); await sleep(2600); ok(await b.eval(settled), "回到大廳，兩秒半之後還在大廳，沒有被帶去牌桌");
      await b.eval("document.getElementById('lbSolo').click()"); await b.until("MJ.at==='start'&&document.body.classList.contains('r2on')", "一個人打的等待畫面", 20000); await b.until(go, "開始", 8000); await sleep(900); await b.eval(`${go}.click()`); ok(await b.until("document.querySelector('.gr-skip')||MJ.G", "開打", 12000).then(() => true, () => false), "接著開一桌照樣進得去");
    });
    await run("那一頁一直沒說收好了", "a", MAC, async (t) => { await t.see.eval("(MJ.SHOW.kit('room').gates.leave=()=>new Promise(()=>{}),1)"); const x = await watch(t, 300); ok(x.wait > 1500 && x.wait < 2300, `最多等一秒六就走（${x.wait | 0} 毫秒）`); ok(x.F.slice(x.i, x.c).every((f: Any) => f.room), "等的時候等待的畫面沒有被拆掉"); });
    /* 伺服器沒有這兩條路，直接改資料表：推播照樣是真的一筆一筆送 */
    const set = async (t: Any, sql: string) => { await net.rows(`update public.mj_rooms set rev = rev + 1, ${sql} where code = $1`, [await t.a.eval("MJ.NET.code")]); await net.drain(); };
    await run("收到一半，牌局又不開了", "a", MAC, async (t) => {
      const b: Player = t.b, n0 = (await film(b.page)).at(-1).tiles; await set(t, "phase = 'play'"); await b.until("MJ.NET.room.phase==='play'", "說開了", 5000); await sleep(350); await set(t, "phase = 'lobby'"); await b.until("MJ.NET.room.phase==='lobby'", "又說沒有", 5000); await sleep(2600);
      ok(await b.eval("MJ.at==='room'&&document.body.classList.contains('r2on')&&!document.querySelector('.seam')&&!document.querySelector('.r2').classList.contains('off')"), "留在等待的畫面，字也回來了"); const F = await film(b.page), low = Math.min(...F.map((f) => f.tiles)); ok(low < n0 && F.at(-1).tiles === n0, `收到剩 ${low} 張，又擺回來（${n0} → ${F.at(-1).tiles} 張）`);
      const x = await watch(t); ok(x.last.tiles === 0 && x.wait > 350, `之後真的開局：照樣收乾淨才走（剩 ${x.last.tiles} 張）`);
    });
    await run("等的時候我的位子不見了", "a", MAC, async (t) => {
      const b: Player = t.b; await t.a.eval(begin); await b.until("MJ.NET.room.phase!=='lobby'", "開了", 8000); await sleep(100); await set(t, "seats = jsonb_set(seats, array[(select (n - 1)::text from jsonb_array_elements(seats) with ordinality x(s, n) where s->>'name' = '小乙')], '{\"kind\":\"open\",\"ch\":\"\"}')");
      await b.until("MJ.at==='lobby'", "回大廳", 5000); await sleep(2600); ok(await b.eval(settled) && await b.eval("!!document.getElementById('lbErr').textContent"), "回到大廳、說了原因，兩秒半之後還在大廳");
    });
  }
  await net.stop();
}
console.log(bad ? `\n${bad} 條沒過` : "\n全過"); Deno.exit(bad ? 1 : 0);
