// 桌邊坐著的人、結算列四家：MJ_PEOPLE=<素材資料夾> deno run -A scripts/mahjong_people.ts [存圖的資料夾]
//   solo    一個人打：三家坐對人；邊打邊轉手機、整桌重擺、換局；沒有一張牌留在半空；離開之後一個不剩
//   again   抓位演到一半離開，再坐回一桌打到一半的牌：桌邊坐的要照那一桌的名單，不是照剛才抓到的位子
//   miss    三位裡有一位載不到、三位都載不到：照樣打、椅子空著，鏡頭跟有人的時候一樣
//   cut     喊吃碰槓胡：人切進來的時候離開椅子，那道漆退掉時要已經坐回去（不准看到空椅子）
//   carry   牌在手上來去：碰吃槓拍下去之後不准沉進桌布；放槍後馬上有人胡（手還沒把牌拿走就被打斷），那張要自己回到河裡
//   net     連線（本機假伺服器，兩個真人兩個電腦）：座位是誰就是誰、伺服器給的假編號翻開時手上的牌不跳
//   match   電腦代打整整一圈，三個人從頭坐到尾，每一步對帳
//   fps     流暢度：同一局、同一個速度，沒人坐跟有人坐各量二十秒（ONLY=fps 才跑）
//   ONLY=solo,net 只跑那幾段。抓不到的：動作好不好看、真手機。這支的輸出不印任何人的名字。
import { Player, startNet } from "./_mjnet.ts";
import { Page, sleep } from "./_mahjong.ts";
const OUT = Deno.args[0], PPL = Deno.env.get("MJ_PEOPLE"); let bad = 0; if (!PPL) { console.log("要給 MJ_PEOPLE"); Deno.exit(1); }
const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
// deno-lint-ignore no-explicit-any
type Any = any;
const errs = (l: string[], allow = /ERR_ABORTED/) => [...new Set(l)].filter((x) => /^(例外|error|載不到)/.test(x) && !allow.test(x));
/** 桌邊現在的樣子：誰坐著、椅子在哪、手上抓著幾張牌、有沒有哪張牌畫的位置跟牌桌記的差很多 */
const LOOK = `(()=>{const S=MJ.TB.debug().S,L=[],P=[];S.scene.traverse(o=>{if(o.isSkinnedMesh)L.push(o)});const k=MJ.SHOW.kit("sit"),b=k&&k.body,V=S.camera.position.constructor;
  const m=S.im.instanceMatrix.array,far=S.tiles.filter(t=>!t.busy&&t.goal&&!t.want&&!t.lift&&!(b&&b.ov.has(t.id))&&Math.hypot(m[t.id*16+12]-t.p.x,m[t.id*16+14]-t.p.z)>.05).length;
  return {n:L.length,seen:L.filter(o=>o.parent&&o.visible).length,ch:k&&k.P?[1,2,3].map(r=>k.P[r]?k.P[r].ch:""):null,at:k&&k.P?[1,2,3].map(r=>k.P[r]?k.P[r].g.position.toArray().map(x=>+x.toFixed(2)).join():""):null,ov:b?b.ov.size:0,far,
    top:k&&k.P?[1,2,3].map(r=>{if(!k.P[r])return 99;const v=k.P[r].a.peak(S.camera).clone().project(S.camera);return (1-v.y)/2*innerHeight}):null,shot:S.shot.d/S.home.d,want:MJ.SHOW.page==="table"?[1,2,3].map(r=>MJ.seat(r).ch):null}})()`;
/** 每一格畫出來之前記一次：手上那張現在的位置，上一格附近有沒有牌（丟出去最快一格三格半）；剛放手的那張也看（編號會對調，所以比位置不比編號；掉格的時候可以走遠一點） */
const HOP = `(()=>{const k=MJ.SHOW.kit("sit"),m=MJ.TB.debug().S.im.instanceMatrix.array;let was=null,had=[],at=0,lap=null;window.__hop=0;window.__held=0;window.__far=[];k.draw(t=>{const P=[],dt=t-at;for(let i=0;i<144;i++)P.push([m[i*16+12],m[i*16+13],m[i*16+14]]);const now=[...k.body.ov.values()],see=(p,w,o)=>{let d=99;for(const q of was)d=Math.min(d,Math.hypot(q[0]-p[0],q[1]-p[1],q[2]-p[2]));if(d>1.5+dt*.14){window.__hop++;const r=o&&(o.rig||o.own);window.__far.push([w,+d.toFixed(1),dt|0,o?[o.ease,o.goal?"回定位":"",Math.round(o.pms||0)+"ms",Math.round(o.ms),r?r.r+(r.A.acting||""):"",o.p0.distanceTo(o.p).toFixed(1)].join(" "):""])}};if(was&&dt<200&&lap===MJ.TB.view()){for(const o of now){if(o.mode==="hand")window.__held++;see([o.p.x,o.p.y,o.p.z],o.mode,o)}const ids=new Set(now.map(o=>o.id));for(const id of had)if(!ids.has(id))see(P[id],"off")}was=P;had=now.map(o=>o.id);at=t;lap=MJ.TB.view()});})()`;
const GO = "MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0))";
const start = async (p: Page, q = "") => { await p.go("/mahjong/?ppl=/__ppl/" + q); await p.until("window.MJ&&!document.getElementById('lobby').hidden", "大廳", 40000); await p.eval("localStorage.removeItem('mj.save');document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("document.getElementById('go').click()"); };
const three = "MJ.SHOW.kit('sit')&&MJ.SHOW.kit('sit').P&&[1,2,3].every(r=>MJ.SHOW.kit('sit').P[r])";
/** 停下來等桌面靜了，該都交還 */
const calm = async (p: Page | Player, what: string) => { let s: Any; for (let i = 0; i < 60; i++) { s = await p.eval<Any>(LOOK); if (!s.ov && !s.far) break; await sleep(100); } ok(!s.ov && !s.far, `${what}：沒有牌留在半空（手上 ${s.ov}、錯位 ${s.far}）`); return s; };

const solo = async () => {
  const p = await Page.start();
  try {
    await start(p, "&show=sit,win"); await p.until("MJ.G", "開局", 40000); await p.until(three, "三個人", 30000); let s = await p.eval<Any>(LOOK); ok(s.n === 3 && s.ch.join() === s.want.join(), "三家坐的就是座位上那三位"); ok(new Set(s.ch).size === 3, "沒有兩個一樣的");
    await p.until("MJ.mine", "輪到我", 60000); s = await calm(p, "發完牌"); ok(s.top.every((y: number) => y > 4), "頭頂都在畫面裡 " + s.top.map((y: number) => y | 0)); const wide = s.at.join("|");
    // 邊打邊轉手機、整桌重擺
    await p.eval("MJ.TB.setRate(1.7);MJ.SHOW.kit('win').hear('over',()=>{window.__over=performance.now()});MJ.SHOW.kit('win').hear('settle',()=>{window.__set=performance.now()});0"); let turns = 0; const t0 = Date.now();
    for (let i = 0; Date.now() - t0 < 26000 && await p.eval("MJ.G.phase!=='over'"); i++) { await p.eval(GO); await sleep(120); if (i % 45 === 30) { turns++; await p.size(turns % 2 ? 393 : 1440, turns % 2 ? 852 : 900, 1); } if (i % 70 === 50 && await p.eval("!!MJ.mine")) await p.eval("MJ.resume({v:1,M:MJ.M,G:MJ.G,cast:MJ.cast})"); }
    ok(turns >= 2, `打的時候轉了 ${turns} 次`); await p.size(393, 852, 1); await p.until("MJ.mine||MJ.G.phase==='over'", "停下來"); await sleep(1500); s = await calm(p, "直拿"); ok(s.at.join("|") !== wide && s.seen === 3, "直拿時人搬到畫面上方"); ok(s.top.every((y: number) => y >= 40), "直拿頭頂在標題列下面 " + s.top.map((y: number) => y | 0)); if (OUT) await p.shot(`${OUT}/solo-port.png`);
    await p.size(1440, 900, 1); await sleep(1200); s = await calm(p, "轉回來"); ok(s.at.join("|") === wide, "轉回來坐回原本的椅子"); if (OUT) await p.shot(`${OUT}/solo-wide.png`);
    // 打完：等他們反應完才出結算、列出四家
    // 轉手機那一段剛好有人胡了：整桌重擺會把反應收掉，量不到等多久，換下一局再量
    if (await p.eval("MJ.G.phase==='over'")) { await p.until("!document.getElementById('res').hidden", "結算", 12000); await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'&&MJ.mine", "下一局", 60000); }
    for (let i = 0; i < 900 && await p.eval("MJ.G.phase!=='over'"); i++) { await p.eval(GO); await sleep(60); } await p.until("!document.getElementById('res').hidden", "結算", 12000); const wait = await p.eval<number>("window.__set-window.__over"); const r = await p.eval<Any>("({draw:MJ.G.result.draw,rows:document.querySelectorAll('.w4>li').length,tiles:[...document.querySelectorAll('.w4 .cards')].map(x=>x.querySelectorAll('.t').length),want:(()=>{const w=MJ.G.result.wins[0],L=w?[1,2,3].map(i=>(w.seat+i)%4):[0,1,2,3];return L.map(r=>{const P=MJ.G.p[r],W=MJ.G.result.wins.find(x=>x.seat===r);return P.hand.length+P.melds.reduce((a,m)=>a+m.tiles.length,0)+P.flowers.length})})(),pay:getComputedStyle(document.querySelector('.pay')).display})");
    ok(r.rows === (r.draw ? 4 : 3) && r.pay === "none" && r.tiles.every((n: number, i: number) => Math.abs(n - r.want[i]) <= 1), `結算列出每一家的牌（${r.tiles}）`); ok(r.draw || wait > 3300 && wait < 7500, `等桌上的人反應完才出結算（${wait | 0} 毫秒）`); await sleep(1600); if (OUT) await p.shot(`${OUT}/solo-settle.png`);
    await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'", "下一局", 30000); await p.until("MJ.mine", "下一局輪到我", 60000); await calm(p, "換局之後"); ok((await p.eval<string[]>("MJ.TB.audit(MJ.G)")).length === 0, "桌面跟引擎一樣");
    /* 對面那位往前搆牌的時候，下巴不准埋到自己的牌後面。新的一局一直打到他搆過牌為止，記下巴離牌的上緣最近多近（1440x900 的畫面上；十八位輪著量過，最近 12～28 點，不撐起來的話是 5 以下、多半是負的） */
    { const go = () => p.eval(`(()=>{const A=MJ.SHOW.kit("sit").body.rigs[2].A,S=MJ.TB.debug().S,L=window.__chin=window.__chin||[],f=()=>{if(!MJ.G||MJ.G.phase==="over"||!MJ.SHOW.kit("sit").body.rigs[2]||MJ.SHOW.kit("sit").body.rigs[2].A!==A)return;const id=MJ.TB.view().hand[2][8]??MJ.TB.view().hand[2][0];if(id!==undefined&&!S.tiles[id].busy&&!/^(hu|lose|think|talk|idle)$/.test(A.acting)){const w=A.root.parent.localToWorld(A.jaw()).project(S.camera);L.push([Math.min(...MJ.TB.tileBox(id).map(q=>q.y))-(1-w.y)/2*S.boxH,A.cur.lean-A.base.lean])}requestAnimationFrame(f)};f()})()`); await go();
      for (let i = 0; i < 700 && await p.eval<number>("__chin.filter(x=>x[1]>12).length") < 90; i++) { await p.eval(GO); await sleep(60); if (await p.eval("MJ.G.phase==='over'&&!document.getElementById('res').hidden")) { await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'&&MJ.mine", "再下一局", 60000); await go(); } }
      if (await p.eval("MJ.G.phase==='over'")) { await p.until("!document.getElementById('res').hidden", "結算", 12000); await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'&&MJ.mine", "再下一局", 60000); }
      const L = await p.eval<number[][]>("__chin"), sit = L.filter((x) => Math.abs(x[1]) < 2).map((x) => x[0]).sort((x, y) => x - y), rest = sit[sit.length >> 1], low = Math.min(...L.map((x) => x[0])), far = L.filter((x) => x[1] > 12).length; ok(far > 20 && low > 8, `對面那位往前搆牌，下巴沒有埋到牌後面（平常離 ${rest | 0} 點，最近 ${low | 0} 點，往前傾了 ${far} 格）`); }
    // 離開：一個不剩，再進來又坐好
    const mem = "({g:MJ.TB.debug().S.r.info.memory.geometries,t:MJ.TB.debug().S.r.info.memory.textures})", m1 = await p.eval<Any>(mem); await p.eval("document.getElementById('back').click()"); await p.until("!document.getElementById('lobby').hidden", "回大廳"); s = await p.eval<Any>(LOOK); const m2 = await p.eval<Any>(mem); ok(s.n === 0 && Math.abs(s.shot - 1) < 1e-6, "離開牌桌：人都拿掉、鏡頭還回去"); ok(m1.t - m2.t >= 6 && m1.g - m2.g >= 3, `記憶體還回去（貼圖 ${m1.t}→${m2.t}、形狀 ${m1.g}→${m2.g}）`);
    await p.eval("document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("document.getElementById('go').click()"); await p.until(three, "回來又坐好三個人", 30000); await calm(p, "回到打一半的牌桌");
    const m3 = await p.eval<Any>(mem); ok(m3.t <= m1.t + 2, `進出一次沒有越積越多（貼圖 ${m3.t}）`); const e = errs(p.logs); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); if (OUT) await p.shot(`${OUT}/solo-err.png`); }
  await p.close();
};
const again = async () => {
  const p = await Page.start();
  try {
    let O: string[] = [], D: string[] = [];      /* 抓位前坐的、抽到的。剛好一樣就分不出來，重抽 */
    await start(p); for (let i = 0; i < 6; i++) { await p.until("MJ.SHOW.page==='table'&&!MJ.G&&" + three, "抓位開始", 40000); await sleep(1500); O = await p.eval<string[]>("[0,1,2,3].map(r=>MJ.seat(r).ch)"); D = await p.eval<string[]>("MJ.cast"); await p.eval("document.getElementById('back').click()"); await p.until("!document.getElementById('lobby').hidden", "回大廳"); if (O.join() !== D.join()) break; await p.eval("document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("document.getElementById('go').click()"); }
    ok(O.join() !== D.join() && O.slice().sort().join() === D.slice().sort().join(), "抓位換了位子，演到一半就離開");
    await p.eval(`(()=>{const M=MJ.E.newMatch({seed:12,dealer:0}),G=MJ.E.startHand(M).G;localStorage.setItem("mj.save",JSON.stringify({v:1,M,G,cast:${JSON.stringify(O)}}))})()`); await p.eval("document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await sleep(400); await p.eval("document.getElementById('go').click()"); await p.until("MJ.G&&" + three, "坐回那一桌", 30000); await sleep(1500);
    const s = await p.eval<Any>(LOOK); ok(s.want.join() === O.slice(1).join() && s.ch.join() === s.want.join(), "桌邊坐的就是名單上那三位"); if (OUT) await p.shot(`${OUT}/again.png`); const e = errs(p.logs); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); if (OUT) await p.shot(`${OUT}/again-err.png`); }
  await p.close();
};
const miss = async () => {
  const p = await Page.start(), all = Array.from({ length: 18 }, (_, i) => "p" + String(i + 1).padStart(2, "0"));
  try {
    // 右家那位的模型拿不到（別人都拿得到）
    await p.go("/mahjong/?ppl=/__ppl/&show=sit,win"); await p.until("window.MJ&&!document.getElementById('lobby').hidden", "大廳", 40000); await p.eval(`(()=>{const f=window.fetch;window.fetch=(u,o)=>(window.__no&&window.__no.some(c=>String(u).includes(c+".glb")))?Promise.resolve(new Response("",{status:404})):f(u,o);window.__no=${JSON.stringify(all.slice(9))}})()`);
    await p.eval("MJ.wish='p01';document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("MJ.TB.setRate(6);document.getElementById('go').click()"); await p.until("MJ.G&&MJ.mine", "照樣開局", 60000); await sleep(1500); let s = await p.eval<Any>(LOOK);
    ok(s.ch.every((c: string, i: number) => c === (all.indexOf(s.want[i]) < 9 ? s.want[i] : "")), `拿不到的那幾位空著，別人照坐（${s.n} 位）`); const shot = s.shot; ok(shot > 1.02, `鏡頭退到坐得下人的位置（${shot.toFixed(3)}）`); await p.eval(GO); await calm(p, "少人的桌子");
    await p.eval(`window.__no=${JSON.stringify(all)};document.getElementById('back').click()`); await p.until("!document.getElementById('lobby').hidden", "回大廳"); await p.eval("localStorage.removeItem('mj.save');document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("document.getElementById('go').click()"); await p.until("MJ.G&&MJ.mine", "一個都拿不到也開局", 60000); await sleep(900); s = await p.eval<Any>(LOOK); ok(s.n === 0 && Math.abs(s.shot - shot) < 1e-6, `三位都拿不到：椅子空著，鏡頭跟有人的時候一樣、手牌不會滑（${s.n} 位、${s.shot.toFixed(3)}）`); if (OUT) await p.shot(`${OUT}/miss.png`);
    const e = errs(p.logs); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  await p.close();
};
const net = async () => {
  const N = await startNet({ speed: 2, seed: 77 }), P = await Promise.all(["甲", "乙"].map((name, i) => Player.open(N.base, { uid: String(i + 1), name, w: i ? 393 : 1200, h: i ? 852 : 800 }))), [a, b] = P;
  try {
    await a.go("/mahjong/?ppl=/__ppl/&show=sit,win"); await a.press("開一桌"); await a.until("window.MJ&&MJ.NET.code&&MJ.at==='room'", "開好房間", 30000); const code = await a.eval<string>("MJ.NET.code");
    await b.go(`/mahjong/?ppl=/__ppl/&show=sit,win&room=${code}`); await b.until("window.MJ&&MJ.at==='room'", "進房", 30000); await a.until("MJ.NET.room.seats.filter(s=>s.kind==='human').length===2", "看到乙"); await a.press("開始"); for (const p of P) await p.until(three, p.name + " 桌邊坐了三個人", 60000);
    for (const p of P) { const s = await p.eval<Any>(LOOK), w = await p.eval<string[]>("MJ.NET.around().slice(1).map(s=>s.ch)"); ok(s.ch.join() === w.join() && w.every(Boolean), p.name + "：座位是誰就是誰"); }
    // 兩個人照電腦的建議打；邊打邊看：手上拿著的牌，畫的位置離牌桌記的位置不會突然跳開
    let hop = 0, held = 0; for (const p of P) await p.eval(HOP);
    const t0 = Date.now(); let re = false; for (let i = 0; Date.now() - t0 < 150000 && !(await a.eval("!document.getElementById('res').hidden")); i++) { await Promise.all(P.map((p) => p.eval(GO).catch(() => 0))); await sleep(100); if (!re && Date.now() - t0 > 12000) { re = true; hop += await b.eval<number>("__hop"); held += await b.eval<number>("__held"); if (OUT) { await a.shot(`${OUT}/net-a.png`); await b.shot(`${OUT}/net-b.png`); } await b.reload(); await b.until(three, "乙重新整理，人又坐好", 40000); const s = await b.eval<Any>(LOOK), w = await b.eval<string[]>("MJ.NET.around().slice(1).map(s=>s.ch)"); ok(s.ch.join() === w.join(), "重新整理回來還是同樣三位"); } }
    hop += await a.eval<number>("__hop"); held += await a.eval<number>("__held"); ok(held > 20, `手真的拿著牌（${held} 格）`); ok(hop === 0, `拿著的牌沒有一格跳開（${hop}）${hop ? JSON.stringify([await a.eval("__far.slice(0,8)"), await b.eval("(window.__far||[]).slice(0,8)")]) : ""}`);
    for (const p of P) { await p.until("!document.getElementById('res').hidden", p.name + " 看到結算", 40000); const r = await p.eval<Any>("({rows:document.querySelectorAll('.w4>li').length,empty:[...document.querySelectorAll('.w4 .cards')].filter(x=>!x.children.length).length,redo:MJ.ONLINE.rebuilds,bad:MJ.TB.audit(MJ.G).length})"); ok(r.rows >= 3 && !r.empty, `${p.name} 的結算列出每一家的牌`); ok(r.bad === 0 && r.redo <= 1, `${p.name}：桌面跟現況一樣（重擺 ${r.redo} 次）`); } if (OUT) { await a.shot(`${OUT}/net-settle-a.png`); await b.shot(`${OUT}/net-settle-b.png`); }
    // 乙離開：位子交給電腦，那個位子坐的照伺服器說的換
    await a.press("下一局").catch(() => 0); await b.eval("document.querySelector('#res .big')&&document.querySelector('#res .big').click()"); await a.until("MJ.G&&MJ.G.phase!=='over'&&!MJ.dealing", "下一局", 60000); await b.eval("MJ.NET.leave()"); await sleep(4000); const s = await a.eval<Any>(LOOK), w = await a.eval<string[]>("MJ.NET.around().slice(1).map(s=>s.ch)"); ok(s.ch.join() === w.join() && s.n === 3, "有人離開之後，坐著的跟座位還是對得上");
    for (const p of P) { const e = errs(p.news()); ok(!e.length, p.name + " 沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : "")); }
  } catch (e) { ok(false, String(e) + " " + P.map((p) => p.news().slice(-4).join(" | ")).join(" ‖ ").slice(0, 900)); }
  await Promise.all(P.map((p) => p.close())); await N.stop();
};
const fps = async () => {
  const run = async (name: string, o: Any, q: string, slow: number) => { const p = await Page.start(o); try { if (slow > 1) await p.cdp("Emulation.setCPUThrottlingRate", { rate: slow }); await p.go(`/mahjong/?ppl=/__ppl/&seed=11&rate=1&fps=1&${q}`); await p.until("window.MJ&&MJ.G&&MJ.mine", "開打", 90000); if (!/show=0/.test(q)) await p.until(three, "三個人", 60000); await sleep(3000); const L: number[] = [], lag: number[] = [], t0 = Date.now(); let last = ""; while (Date.now() - t0 < 20000) { await p.eval(GO); await sleep(250); const s = await p.eval<string>("document.getElementById('fps').textContent"); if (s !== last) { last = s; const m = s.match(/每秒 (\d+) 格 · 延遲 (\d+)ms/); if (m) { L.push(+m[1]); lag.push(+m[2]); } } }
      const js = await p.eval<number>("(async()=>{const k=MJ.SHOW.kit('sit');if(!k||!k.P)return 0;let t=0,n=0;for(const r of [1,2,3])if(k.P[r]){const a=k.P[r].a;a.go('think');for(let i=0;i<60;i++){const t0=performance.now();a.tick(17);t+=performance.now()-t0;n++}}return t/n})()"); L.sort((x, y) => x - y); lag.sort((x, y) => x - y); console.log(`  ${name}：每秒 ${L[L.length >> 1]} 格（最低 ${L[0]}）、延遲 ${lag[lag.length >> 1]}ms、${last.split("·").pop()}${js ? `、一個人一格 ${js.toFixed(2)}ms` : ""}`); return L[L.length >> 1]; } catch (e) { ok(false, name + String(e)); return 0; } finally { await p.close(); } };
  // 每秒幾格被螢幕鎖在 60，看不出還剩多少餘裕：同一個畫面，人拿掉、放回來，各硬畫三十張比一張要多久
  const cost = async (name: string, o: Any, fx: string) => { const p = await Page.start(o); try { await p.go(`/mahjong/?ppl=/__ppl/&seed=11&rate=3&show=sit,win&fx=${fx}`); await p.until("window.MJ&&MJ.G&&MJ.mine", "開打", 90000); await p.until(three, "三個人", 60000); await sleep(2500);
      const r = await p.eval<Any>(`(async()=>{const {S,X}=MJ.TB.debug(),gl=S.r.getContext(),px=new Uint8Array(4),k=MJ.SHOW.kit('sit').P,on=v=>{for(const r in k)k[r].g.visible=v},one=()=>{const L=[];for(let i=0;i<30;i++){const t=performance.now();X.fxReset();X.fxRender();gl.readPixels(0,0,1,1,gl.RGBA,gl.UNSIGNED_BYTE,px);L.push(performance.now()-t)}L.sort((a,b)=>a-b);return L[4]},A=[],B=[];for(let i=0;i<14;i++){on(false);one();A.push(one());on(true);one();B.push(one());await new Promise(r=>setTimeout(r,60))}const m=L=>L.sort((a,b)=>a-b)[2];return {a:m(A),b:m(B),calls:S.r.info.render.calls}})()`);
      console.log(`  ${name}（畫質${fx === "low" ? "低" : "高"}）：一張 ${r.a.toFixed(2)} → ${r.b.toFixed(2)} 毫秒（多 ${((r.b / r.a - 1) * 100).toFixed(0)}%）`); } catch (e) { ok(false, name + String(e)); } finally { await p.close(); } };
  for (const [n, o] of [["電腦 1440×900", { w: 1440, h: 900 }], ["電腦 2574×1056", { w: 2574, h: 1056 }], ["手機 393×852", { w: 393, h: 852, dpr: 2, mobile: true }]] as Any) for (const fx of ["high", "low"]) await cost(n, o, fx);
  for (const [n, o, q, slow] of [["電腦 1440×900", { w: 1440, h: 900 }, "", 1], ["手機 393×852（處理器放慢 4 倍）", { w: 393, h: 852, dpr: 2, mobile: true }, "", 4]] as Any) { const x = await run(n + "　沒人坐", o, "show=0" + q, slow), y = await run(n + "　有人坐", o, "show=sit,win" + q, slow); ok(y >= x * .9, `${n}：有人坐 ${y} 格、沒人坐 ${x} 格`); }
};
const match = async () => {
  const p = await Page.start(); try {
    await p.go("/mahjong/?ppl=/__ppl/&auto=60&audit&seed=41&rate=9&show=sit,win&fx=high"); await p.until("window.MJ&&MJ.G", "開局", 60000); await p.until(three, "三個人", 60000); const tex = "MJ.TB.debug().S.r.info.memory.textures"; await p.until("MJ.M.log.length>0", "打完第一局", 120000); const t0 = await p.eval<number>(tex);      /* 畫質鎖住：高、中、低本來張數就不一樣，電腦忙的時候自己換了級，兩次數的就不是同一件事（換級漏不漏由 mahjong_smooth 管）。打完第一局才數：電腦忙的時候人剛坐下圖還沒傳完，先數會少八張，最後看起來像越積越多 */
    const w = Date.now(); let left = 0, t1 = t0;      /* 只數到結算之前：結算自己要用二十幾張圖，等它出來才數，電腦忙的時候就數進去了（52→74 紅過兩次，八局裡其實一張都沒多） */
    while (Date.now() - w < 300000 && !(await p.eval("document.getElementById('res').dataset.kind==='final'"))) { await sleep(900); if (await p.eval("!!document.querySelector('.fail')")) break; t1 = await p.eval<Any>(`document.getElementById('res').dataset.kind==='final'?null:${tex}`) ?? t1; const s = await p.eval<Any>(LOOK); if (await p.eval("MJ.dealing") && s.ov > 3) left++; if (s.n !== 3) { ok(false, "少了一個人 " + s.n); break; } }
    const r = await p.eval<Any>("({kind:document.getElementById('res').dataset.kind,n:MJ.M.log.length,sum:MJ.M.scores.reduce((a,b)=>a+b,0),fail:!!document.querySelector('.fail')})"); ok(r.kind === "final" && r.n >= 4 && !r.fail && r.sum === 0, `有人坐著，打完一圈 ${r.n} 局，每一步對帳都過、四家加起來是零`); ok(left === 0, "發牌的時候沒有牌還抓在手上"); ok(t1 <= t0 + 4, `打完一圈貼圖沒有越積越多（${t0}→${t1}）`); if (OUT) await p.shot(`${OUT}/match-final.png`); const e = errs(p.logs); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); } await p.close();
};
/* 有人喊吃碰槓胡：他離開椅子、跟著那道漆切進來，漆退掉的時候要已經坐回去。橫的三家、直的對家，加一次整桌寬的胡 */
const cut = async () => {
  const p = await Page.start();
  try {
    await start(p, "&show=sit,call"); await p.until("MJ.G", "開局", 40000); await p.until(three, "三個人", 30000); await p.until("MJ.mine", "輪到我", 60000);
    const once = (r: number, w: string, big: boolean) => p.eval<Any>(`(async()=>{const P=MJ.SHOW.kit("sit").bag.people[${r}].g,o={went:0,gap:0,worst:0,back:false};if(!MJ.SHOW.ask("call",${r},"${w}",${big}))return null;const $=()=>document.querySelector(".cut .mv");let home=null,was=performance.now(),seen=false;
      for(const t0=was;performance.now()-t0<9000;){await new Promise(requestAnimationFrame);const n=performance.now(),dt=n-was,m=$();was=n;if(!m){if(seen)break;continue;}seen=true;const a=m.getAnimations()[0],T=a.effect.getComputedTiming().duration,c=getComputedStyle(m),x=new DOMMatrix(c.transform),late=a.currentTime>T/2;if(!late)home=null;
        if(!P.visible)o.went+=dt;if(a.currentTime>T*.4&&!home)home=[x.e,x.f];if(late&&home&&!P.visible&&(+c.opacity<.8||Math.hypot(x.e-home[0],x.f-home[1])>25))o.gap+=dt;}
      o.back=P.visible;return o})()`);
    const see = async (r: number, w: string, big: boolean, how: string) => { const o = await once(r, w, big); ok(o && o.went > 200 && o.back && o.gap === 0, `${how}：${o ? `人離開椅子 ${o.went | 0} 毫秒，漆退掉時椅子空著 ${o.gap | 0} 毫秒` : "沒有切進來"}`); await sleep(200); };
    for (const r of [1, 2, 3]) await see(r, "碰", false, `橫的，座位 ${r}`); await see(2, "胡", true, "橫的，整桌寬的胡"); await p.size(393, 852, 1); await sleep(1500); await see(2, "碰", false, "直拿，對家"); await see(1, "碰", false, "直拿，下家");
  } catch (e) { ok(false, String(e) + " " + p.logs.slice(-6).join(" | ").slice(0, 800)); }
  await p.close();
};
/* 量的是畫出來的那一層，不是牌桌的帳：沉下去的時候帳上的位置一直是對的，別的幾段看不到。
   容許 .15（牌厚 .84）：理牌把牌插回去的時候手低了一點，牌底會陷 .13，本來就這樣、看不出來；要抓的是 1.30 那種 */
const carry = async () => {
  const p = await Page.start();
  try {
    await p.go("/mahjong/?ppl=/__ppl/&seed=21&rate=1.7&show=sit"); await p.until("window.MJ&&MJ.G", "開局", 40000); await p.until(three, "三個人", 30000); await p.until("MJ.mine", "輪到我", 60000);
    await p.eval(`(()=>{const k=MJ.SHOW.kit("sit"),B=k.body,S=MJ.TB.debug().S,o=window.__c={low:0,n:0,call:0,arm:0,cut:[]},was={};k.draw(()=>{const a=S.im.instanceMatrix.array;for(const id of B.ov.keys()){const i=id*16,y=a[i+13];if(y<-1)continue;const m=y-.5*Math.abs(a[i+1])-.67*Math.abs(a[i+5])-.42*Math.abs(a[i+9]);if(m<-.15){o.n++;o.low=Math.min(o.low,m)}}
      for(const r of [1,2,3]){const g=B.rigs[r];if(!g)continue;const A=g.A,x=A.acting;if(x!==was[r]){was[r]=x;if(x==="call")o.call++}
        if(o.arm&&x==="discard"&&g.x){const id=g.x.id,h=B.ov.get(id);if(h&&h.mode==="stay"){o.arm--;g.cut();A.go("lose",{hold:900});o.cut.push({id,r,t:performance.now()})}}}
      for(const c of o.cut)if(c.ok===undefined&&performance.now()-c.t>900)c.ok=!B.ov.has(c.id)})})()`);
    const play = async (done: string, max: number) => { for (const t0 = Date.now(); Date.now() - t0 < max && !(await p.eval(done));) { await p.eval(GO); await sleep(80); if (await p.eval("MJ.G.phase==='over'&&!document.getElementById('res').hidden")) { await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'&&MJ.mine", "下一局", 60000); } } return p.eval<Any>("__c"); };
    let c = await play("__c.call>=3", 120000); ok(c.call >= 3 && !c.n, `別家碰吃槓 ${c.call} 次，牌沒有沉進桌布${c.n ? `（沉了 ${c.n} 張次，最低 ${c.low.toFixed(2)}）` : ""}`);
    await p.eval("__c.arm=3"); c = await play("__c.cut.filter(x=>x.ok!==undefined).length>=3", 60000); ok(c.cut.length >= 3 && c.cut.every((x: Any) => x.ok), `手還沒把牌拿走就被打斷 ${c.cut.length} 次，牌都回到牌桌了（沒回去的 ${c.cut.filter((x: Any) => !x.ok).length}）`);
    /* 補花時牌在低處翻面，翻到一半下一個動作就來了：平常要電腦卡一下才遇得到（2026-12-31 整套跑兩次紅兩次、單獨跑十二次都不紅）。照錄到的那一刻擺：離桌面 1.04、還背面朝上、往下掉的速度，然後打斷 */
    await p.until("MJ.mine&&!MJ.TB.busy()&&[1,2,3].some(r=>MJ.TB.debug().D.river[r].length)", "輪到我", 60000); let n = 0, low = 0;
    for (const [x, z] of [[1, 0], [0, 1], [-1, 0], [0, -1]]) {
      await p.eval(`(()=>{const B=MJ.SHOW.kit("sit").body,D=MJ.TB.debug().D,S=MJ.TB.debug().S,r=[2,1,3].find(r=>D.river[r].length),g=B.rigs[r],id=D.river[r][0],G=S.tiles[id].goal;__c.n=0;__c.low=0;g.T.take(id,"Right",{ms:50});const o=B.ov.get(id);o.p.copy(G.p);o.p.x-=6;o.p.y=1.04;o.q.copy(G.q).multiply(G.q.clone().set(${x},0,${z},0));o.v=[.03,-.0095,0];g.cut();MJ.TB.wake&&MJ.TB.wake()})()`);
      await sleep(700); const s = await p.eval<Any>("__c"); n += s.n; low = Math.min(low, s.low);
    } ok(!n, `補花翻到一半被打斷（四個方向），牌角沒有陷進桌布${n ? `（陷了 ${n} 張次，最低 ${low.toFixed(2)}）` : ""}`);
    const e = errs(p.logs); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 500) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  await p.close();
};
const PARTS: Record<string, () => Promise<void>> = { solo, again, miss, cut, carry, net, match, fps }, only = Deno.env.get("ONLY")?.split(",") ?? ["solo", "again", "miss", "cut", "carry", "net", "match"];
for (const k in PARTS) if (only.includes(k)) { console.log(k); await PARTS[k](); }
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
