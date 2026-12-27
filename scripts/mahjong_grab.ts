// 抓位（一個人打）：MJ_PEOPLE=<素材的資料夾> deno run -A scripts/mahjong_grab.ts [存圖的資料夾]
//   full    自己按一張、大家走過去換位、打完一整圈，再打一場（同一桌再抓一次），離開牌桌
//   skip    擲骰子的時候按「跳過」
//   idle    減少動態＋完全不按
//   early   按「開始」舊的開場頁不准閃出來；「跳過」一長出來就按，也要跳得過去
//   keys    減少動態＋只用鍵盤：左右鍵換張、Enter 抓；抓位時按計分是空的；接發牌時桌子不准暗掉
//   broken  人物素材拿不到、演到一半壞掉；接著演到一半離開牌桌，再回來開一場
// 每一條都查：真的坐成抓到的那樣（人、名牌、莊家）、鏡頭與桌子接得上、沒有留下東西、對帳乾淨、主控台沒有錯。
// 連線四個人一起抓在 mahjong_net_play.ts；抽得公不公平、換位的算法在 mahjong_test.mjs。
// ONLY=full,skip 只跑那幾段；SWAP=/mahjong/people.js=/絕對路徑/改過的.js 換一支檔案進去，看會不會紅
// 抓不到的：好不好看、走路順不順、真手機的幀率。
import { Page, sleep } from "./_mahjong.ts";
import { grabSeats } from "../docs/mahjong/cast.js";
// deno-lint-ignore no-explicit-any
type Any = any;
const OUT = Deno.args[0], PPL = !!Deno.env.get("MJ_PEOPLE"); let bad = 0;
const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const extra = Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("=")));
const G = "MJ.SHOW.bag.grab", shot = (p: Page, n: string) => OUT ? p.shot(`${OUT}/${n}.png`) : Promise.resolve();
/** 固定的抽法。種子先在這裡算過：我不是最後一個抓的（桌上還有兩張以上可以挑）、有人真的要換位子 */
const rnd = (seed: number) => { let a = seed * 7919; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; };
const SEED = (() => { const L: number[] = []; for (let i = 1; L.length < 5; i++) { const r = rnd(i), g = grabSeats((n: number) => Math.floor(r() * n)), nth = (4 - g.east) % 4; if (nth > 0 && nth < 3 && g.seat.some((x: number, k: number) => x !== k)) L.push(i); } return L; })();
/** 在「要不要抓位」那一問的當下才換掉亂數：前面的畫面用掉幾次都不影響抽到什麼 */
const luck = (p: Page, n: number) => p.eval(`{const S=MJ.SHOW,o=window.__can||(window.__can=S.can);S.can=k=>{if(k==='grab')Math.random=(${rnd})(${SEED[n]});return o.call(S,k)}}`);
async function open(p: Page, q = "ppl=/__ppl/") { await p.go("/mahjong/?" + q); await p.until("window.MJ&&MJ.at", "大廳", 30000); await sit(p); }
async function sit(p: Page) { await p.eval("MJ.at==='start'||document.getElementById('lbSolo').click()"); await p.until("MJ.at==='start'", "開場"); await p.until("MJ.SHOW.can('grab')", "抓位載到了", 15000); await sleep(1200); }
const start = (p: Page) => p.eval("(document.querySelector('.r2 [data-k=go]')||document.getElementById('go')).click()");
/** 桌上插著連莊的旗子（lian_flags.js） */
const FLAG = "(()=>{let n=false;MJ.TB.debug().S.scene.traverse(o=>{if(o.name==='lian')n=true});return n})()";
const kids = "MJ.TB.debug().S.scene.children.length";
/** 演出開始時記下：抽到什麼、誰原本坐哪 */
async function begun(p: Page, what: string) { await p.until(`${G}&&${G}.live`, what + "開演", 15000); return await p.eval<Any>(`({r:${G}.R,names:[0,1,2,3].map(${G}.nameOf),ch:[0,1,2,3].map(r=>MJ.seat(r).ch),t:performance.now(),n:${kids}})`); }
/** 演完：桌子、人、名牌都是抽到的那樣 */
async function check(p: Page, g: Any, what: string, ppl = PPL) {
  await p.until("MJ.G", what + "接著發牌", 30000); if (ppl) await p.until("[1,2,3].every(r=>MJ.SHOW.bag.people&&MJ.SHOW.bag.people[r])", what + "人都在", 15000); 
  const look = () => p.eval<Any>(`(()=>{const S=MJ.TB.debug().S,P=MJ.SHOW.bag.people||{},c=S.camera.position,h=S.shot;return {ch:[0,1,2,3].map(r=>MJ.seat(r).ch),names:[0,1,2,3].map(r=>MJ.seat(r).name),plate:[...document.querySelectorAll('#seats .seat b')].map(b=>b.textContent),body:[1,2,3].map(r=>P[r]&&P[r].ch),
    vis:[1,2,3].map(r=>!P[r]||P[r].g.visible&&P[r].g.parent===S.scene),dealer:MJ.G.dealer,first:MJ.M.first,hands:MJ.M.log.length,deck:S.deck.rotation.y,cam:[c.y-(h.cv*Math.cos(h.el)+h.d*Math.sin(h.el)),c.z-(-h.cv*Math.sin(h.el)+h.d*Math.cos(h.el))].map(Math.abs),mark:S.marker.parent===S.deck&&S.marker.visible,rack:S.rack.visible&&S.con.visible&&Math.abs(S.rack.position.y)<.02,con:S.con.position.y,
    left:[...document.querySelectorAll('[class^=gr-],[class*=" gr-"]')].length+document.body.classList.contains('grab'),grab:!!MJ.SHOW.bag.grab,audit:MJ.TB.audit(MJ.G),n:${kids},dim:[1,2,3].map(r=>{let d=1;P[r]&&P[r].a.root.traverse(x=>{const u=x.material&&x.material.userData;if(u&&u.dim)d=Math.min(d,u.dim.value);if(x.isSkinnedMesh&&x.material.opacity<1)d=0});return d}),kits:MJ.SHOW.kits.includes('grab')&&MJ.SHOW.kits.includes('sit')}})()`);
  let s = await look(); for (let i = 0; i < 120 && (s.audit.length || Math.abs(s.con) > .02 || s.cam.some((x: number) => x > .06)); i++) { await sleep(200); s = await look(); }
  ok(s.ch.join() === g.r.at.map((x: number) => g.ch[x]).join() && s.names.slice(1).join() === g.r.at.slice(1).map((x: number) => g.names[x]).join(), `${what}：坐成抓到的樣子（原本的 ${g.r.at.join("、")}）`);
  ok(s.first === g.r.first && s.dealer === g.r.first, `${what}：莊家是抓到的那一位（${s.dealer}）`); ok(s.names.slice(1).every((n: string, i: number) => s.plate[i + 1] === n), `${what}：名牌跟著換 ${s.plate}`);
  if (ppl) ok(s.body.join() === s.ch.slice(1).join() && s.vis.every(Boolean) && s.dim.every((d: number) => d === 1), `${what}：桌邊的人坐在自己的新位子上、亮著 ${s.body}（亮度 ${s.dim}）`);
  ok(Math.abs(s.deck) < 1e-6 && s.cam.every((x: number) => x < .06) && s.mark && s.rack && Math.abs(s.con) < .02, `${what}：桌子轉正、鏡頭在牌局的位置、盤子和莊家牌都在（差 ${s.cam.map((x: number) => x.toFixed(3))}，桌子轉了 ${s.deck.toFixed(2)}，盤子 ${s.con.toFixed(2)}）`);
  ok(!s.left && !s.grab && s.kits && !s.audit.length, `${what}：沒有留下東西，桌面跟引擎一樣 ${s.audit.join("；").slice(0, 200)}${s.left ? "，多 " + s.left + " 個元素" : ""}`); return s;
}
const quiet = (p: Page, what: string, allow?: RegExp) => { const L = p.logs.filter((l) => /^(例外|error|載不到)/.test(l) && !(allow && allow.test(l))); ok(!L.length, what + "：主控台零錯誤" + (L.length ? " " + [...new Set(L)].join(" | ").slice(0, 600) : "")); };
const jobs: Record<string, () => Promise<void>> = {
  async full() {
    const p = await Page.start({ extra }); try {
      await open(p); await luck(p, 0); await start(p); let g = await begun(p, "第一場"); ok(g.r.seat.some((s: number, i: number) => s !== i), "這一場有人要換位子 " + g.r.seat);
      await p.until(`${G}.mine`, "輪到我抓", 15000); await sleep(700); await shot(p, "full-mine"); const pick = await p.eval<Any>(`(()=>{const L=[...document.querySelectorAll('.gr-p button')],b=L.find(b=>${G}.P.tiles[+b.dataset.k]!==${G}.R.wind[0]),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {n:L.length,small:L.some(b=>{const r=b.getBoundingClientRect();return r.width<44||r.height<44}),x,y,k:+b.dataset.k,hit:document.elementFromPoint(x,y)===b}})()`);
      ok(pick.n > 1 && pick.hit && !pick.small, `桌上 ${pick.n} 張可以按，按得到、夠大`); await p.click(pick.x, pick.y); await p.until(`!${G}.mine`, "按了有反應", 1500); await p.until(`${G}.took[0]!==null`, "伸手拿到牌", 4000); ok(await p.eval(`${G}.took[0]===${pick.k}&&${G}.P.tiles[${pick.k}]===${G}.R.wind[0]`), "我按的那一格，翻開就是抽好的那張風（那一格原本是別人的）");
      await p.until(`${G}.R.seat.some((s,i)=>s!==i)&&${G}.M.some(m=>m.trip)`, "有人站起來走", 20000).catch(() => PPL ? ok(false, "沒有人站起來走") : 0); await sleep(700); await shot(p, "full-walk");
      await p.until("MJ.G", "第一場開打", 30000); const ms = await p.eval<number>("performance.now()") - g.t; ok(ms < 30000, `整段 ${(ms / 1000).toFixed(1)} 秒`); let s = await check(p, g, "第一場"); const n1 = s.n; await shot(p, "full-play");
      await p.eval(`MJ.TB.setRate(40);window.__a=setInterval(()=>{const m=MJ.mine;if(m)m.answer(MJ.E.think(MJ.G,0));const r=document.getElementById('res'),b=!r.hidden&&r.dataset.kind!=='final'&&r.querySelector('.big');if(b)b.click()},25)`);
      await p.until("document.getElementById('res').dataset.kind==='final'&&!document.getElementById('res').hidden", "打完一整圈", 150000); const r = await p.eval<Any>("({n:MJ.M.log.length,sum:MJ.M.scores.reduce((a,b)=>a+b,0),first:MJ.M.first,fail:!!document.querySelector('.fail')})"); ok(r.n >= 4 && r.sum === 0 && !r.fail, `換了位子照樣打完一圈：${r.n} 局、四家加起來 ${r.sum}`);
      await p.eval("clearInterval(__a);MJ.TB.setRate(1)"); await luck(p, 1); await p.eval("MJ.G.streak=2;MJ.SHOW.emit('restore',MJ.G)"); await p.until(FLAG, "插著連莊的旗子", 9000); await p.eval("document.querySelector('#res .big').click()"); g = await begun(p, "再打一場"); ok(true, "再打一場又抓一次"); await sleep(1200); ok(!await p.eval(FLAG), "上一場的連莊旗子收掉了"); await sleep(1800); await shot(p, "full-again"); await p.eval("document.querySelector('.gr-skip').click()"); await p.until("MJ.G", "第二場開打", 9000); s = await check(p, g, "第二場"); ok(s.n <= n1 + 1, `第二場沒有越積越多（場景裡 ${n1} → ${s.n} 個）`);
      await p.eval("document.getElementById('back').click()"); await sleep(300); await p.eval("[...document.querySelectorAll('#dlg button')].forEach(b=>/離開/.test(b.textContent)&&b.click())"); await p.until("MJ.at!=='table'", "離開牌桌", 5000); ok(await p.eval("Math.abs(MJ.TB.debug().S.room.g.rotation.y)<1e-6"), "離開牌桌，房間轉回原樣");
    } catch (e) { ok(false, "full：" + e); await shot(p, "full-err"); } quiet(p, "full"); await p.close();
  },
  async skip() {
    const p = await Page.start({ extra, w: 393, h: 852, dpr: 2, mobile: true }); try {
      await open(p); await luck(p, 2); await start(p); const g = await begun(p, "跳過"); await sleep(3600); const b = await p.eval<Any>("(()=>{const b=document.querySelector('.gr-skip'),r=b.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2;return {x,y,h:r.height,hit:document.elementFromPoint(x,y)===b}})()"); ok(b.hit && b.h >= 44, "「跳過」按得到、夠大"); const t = Date.now(); await p.tap(b.x, b.y); await p.until("MJ.G", "跳過之後開打", 9000); ok(Date.now() - t < 4500, `按了跳過 ${Date.now() - t} 毫秒就開打`); await check(p, g, "跳過"); await shot(p, "skip-play");
    } catch (e) { ok(false, "skip：" + e); await shot(p, "skip-err"); } quiet(p, "skip"); await p.close();
  },
  async idle() {
    const p = await Page.start({ extra, w: 844, h: 390, dpr: 2, mobile: true, reduced: true }); try {
      await open(p); await luck(p, 3); await start(p); const g = await begun(p, "減少動態"); await p.until(`${G}.mine`, "輪到我抓", 15000); const t = Date.now(); await p.until(`!${G}||!${G}.mine`, "沒按就自動抓", 23000); ok(Date.now() - t > 18000, `完全不按，${((Date.now() - t) / 1000).toFixed(1)} 秒自動抓`); await p.until("MJ.G", "自己演完", 30000); const ms = await p.eval<number>("performance.now()") - g.t; ok(ms < 46000, `減少動態、完全不按：${(ms / 1000).toFixed(1)} 秒開打`); await check(p, g, "減少動態"); await shot(p, "idle-play");
    } catch (e) { ok(false, "idle：" + e); await shot(p, "idle-err"); } quiet(p, "idle"); await p.close();
  },
  async early() {
    const p = await Page.start({ extra, w: 393, h: 852, dpr: 2, mobile: true, reduced: true }); try {
      await open(p); await luck(p, 1); await p.eval(`(()=>{const s=document.getElementById('start'),c=getComputedStyle(s);window.__flash=0;(function f(){if(window.__go&&!s.hidden&&c.visibility!=='hidden'&&+c.opacity>.03)__flash++;requestAnimationFrame(f)})();const o=new MutationObserver(()=>{const b=document.querySelector('.gr-skip');if(!b)return;o.disconnect();setTimeout(()=>{window.__hit=[performance.now(),!!(${G}&&${G}.live)];b.click()},0)});o.observe(document.body,{childList:true,subtree:true});window.__go=1})()`);
      await start(p); await p.until("window.__hit", "「跳過」長出來就按了", 20000); const g = await p.eval<Any>(`({r:${G}.R,names:[0,1,2,3].map(${G}.nameOf),ch:[0,1,2,3].map(r=>MJ.seat(r).ch)})`); await p.until("MJ.G", "開打", 40000); const [ms, live] = await p.eval<Any>("[performance.now()-__hit[0],__hit[1]]");
      ok(!live && ms < 6000, `還沒開演就按「跳過」，${Math.round(ms)} 毫秒開打`); if (PPL) ok(await p.eval("__flash===0"), `按「開始」之後舊的開場頁沒有閃出來（${await p.eval("__flash")} 格）`); await check(p, g, "一出來就跳過");
    } catch (e) { ok(false, "early：" + e); await shot(p, "early-err"); } quiet(p, "early"); await p.close();
  },
  async keys() {
    const p = await Page.start({ extra, w: 1280, h: 800, reduced: true }); try {
      await open(p); await luck(p, 0); await start(p); const g = await begun(p, "鍵盤"); await p.until(`${G}.mine`, "輪到我抓", 15000); await sleep(400);
      await p.eval("document.getElementById('bScore').click()"); ok(await p.eval("document.getElementById('dlg').open&&/還沒有打完的局/.test(document.getElementById('dlgB').textContent)"), "抓位中按計分：還沒有打完的局"); await p.eval("document.getElementById('dlg').close();document.activeElement&&document.activeElement.blur()"); await sleep(200);
      const at = () => p.eval<number>("[...document.querySelectorAll('.gr-p button')].indexOf(document.activeElement)"), n = await p.eval<number>("document.querySelectorAll('.gr-p button').length"), L: number[] = []; for (const k of ["ArrowRight", "ArrowRight", "ArrowRight", "ArrowLeft"]) { await p.key(k); await sleep(60); L.push(await at()); }
      const want = [0, 1 % n, 2 % n, (2 % n + n - 1) % n]; ok(n > 1 && L.join() === want.join(), `左右鍵一張一張換：${n} 張，走到 ${L}（要 ${want}）`); const k = await p.eval<number>("+document.activeElement.dataset.k");
      for (const type of ["keyDown", "keyUp"]) await p.cdp("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) }); await p.until(`${G}.took[0]!==null`, "Enter 抓得到", 4000); ok(await p.eval(`${G}.took[0]===${k}`), "Enter 抓到的就是選著的那一張");
      await p.eval("(()=>{const c=[document.getElementById('stage'),document.getElementById('table')].map(e=>getComputedStyle(e));window.__dark=1;(function f(){window.__dark=Math.min(__dark,c[0].opacity*c[1].opacity);requestAnimationFrame(f)})()})()"); await p.until("MJ.G", "自己演完", 40000); await sleep(1200); ok(await p.eval("__dark>.95"), `抓完接發牌，桌子沒有暗掉（最暗 ${await p.eval("__dark")}）`); await check(p, g, "鍵盤");
    } catch (e) { ok(false, "keys：" + e); await shot(p, "keys-err"); } quiet(p, "keys"); await p.close();
  },
  async broken() {
    const p = await Page.start({ extra, w: 375, h: 553, dpr: 2, mobile: true }); try {
      await open(p, "ppl=/__none/"); await luck(p, 4); await start(p); const g = await begun(p, "沒有人物"); ok(await p.eval(`${G}.M.every(m=>!m.A)`), "人物素材拿不到，照樣開演"); await sleep(8500); await shot(p, "broken-none"); const w = await p.eval<Any>("[...document.querySelectorAll('.gr-n')].map(n=>n.textContent)"); ok(w.length === 4 && w.every(Boolean), "名牌還是看得到誰是誰 " + w);
      await p.eval(`${G}.look=()=>{throw new Error("故意弄壞")};${G}.giveup&&${G}.giveup()`); await p.until("MJ.G", "壞掉之後照樣開打", 12000); await check(p, g, "壞在半路", false); ok(p.logs.some((l) => /故意弄壞/.test(l)), "壞掉有留紀錄");
      await p.eval("document.getElementById('back').click()"); await sleep(300); await p.eval("[...document.querySelectorAll('#dlg button')].forEach(b=>/離開/.test(b.textContent)&&b.click())"); await p.until("MJ.at!=='table'", "離開牌桌", 5000);
      /* 演到一半離開，再回來開一場 */
      const again = async (w: string) => { await p.eval("localStorage.removeItem('mj.save')"); await sit(p); await start(p); return await begun(p, w); };
      await again("離開之後再開"); await sleep(3500); await p.eval("document.getElementById('back').click()"); await sleep(400); await p.eval("[...document.querySelectorAll('#dlg button')].forEach(b=>/離開/.test(b.textContent)&&b.click())"); await p.until("MJ.at!=='table'", "抓到一半離開", 5000); await sleep(1500);
      const l = await p.eval<Any>("({g:!!MJ.G,left:document.querySelectorAll('.gr-n,.gr-skip,.gr-p').length,cls:document.body.classList.contains('grab'),room:MJ.TB.debug().S.room.g.rotation.y,deck:MJ.TB.debug().S.deck.rotation.y})"); ok(!l.g && !l.left && !l.cls && Math.abs(l.room) < 1e-6 && Math.abs(l.deck) < 1e-6, "抓到一半離開：收乾淨，沒有自己開打 " + JSON.stringify(l));
      const third = await again("第三次"); await sleep(1500); await p.eval("document.querySelector('.gr-skip').click()"); await p.until("MJ.G", "第三次開打", 9000); await check(p, third, "離開過再回來", false);
    } catch (e) { ok(false, "broken：" + e); await shot(p, "broken-err"); } quiet(p, "broken", /故意弄壞|載不到|__none|404/); await p.close();
  },
};
const only = (Deno.env.get("ONLY") ?? "").split(",").filter(Boolean); const todo = Object.entries(jobs).filter(([k]) => !only.length || only.includes(k)).map(([, f]) => f);
await Promise.all([0, 1, 2, 3].map(async () => { for (let f; (f = todo.shift()); ) await f(); }));      // 最多四個瀏覽器一起開
console.log(bad ? `✗ 抓位：${bad} 條沒過` : "✓ 抓位全過"); Deno.exit(bad ? 1 : 0);
