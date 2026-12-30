// 演出的接頭（show_kit.js）與人物素材（people_store.js）：deno run -A scripts/mahjong_show.ts [存圖的資料夾]
//   把 show.js 換成 _mjshow_test.js 那幾個小模組，真的開瀏覽器打一局。查：每一種掛法有沒有用、壞掉的只拆它自己、
//   換頁拆得一點不剩、抓位抽到的跟坐下來的對得起來、人物素材拿得到和拿不到兩種都能打。
//   ONLY=hooks,online 只跑那幾段（hooks stuck people thin rim online）
//   MJ_PEOPLE=<素材資料夾> 才會查「拿得到」那半，沒給就只查「拿不到」。
// 抓不到的：每一題真正的演出好不好看（那是各題自己的事）、真手機。
import { Player, startNet } from "./_mjnet.ts";
import { Page, sleep } from "./_mahjong.ts";
import { grabDone } from "../docs/mahjong/cast.js";
const OUT = Deno.args[0], PPL = Deno.env.get("MJ_PEOPLE"); let bad = 0;
const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const shot = (p: Page, n: string) => OUT ? p.shot(`${OUT}/${n}.png`) : Promise.resolve();
const extra = { "/mahjong/show.js": "../scripts/_mjshow_test.js" };
const solo = async (p: Page, q = "") => { await p.go("/mahjong/" + q); await p.until("window.MJ&&!document.getElementById('lobby').hidden", "大廳"); await p.eval("document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); };
const errs = (p: Page, allow: RegExp) => [...new Set(p.logs)].filter((l) => /^(例外|error|載不到)/.test(l) && !allow.test(l));
// deno-lint-ignore no-explicit-any
type Any = any;
/** 推播過來的欄位順序跟回話不一樣（Postgres 的 jsonb 會重排）：排好再比 */
const same = (o: Any) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));

const hooks = async () => {
  const p = await Page.start({ extra });
  try {
    await solo(p); await p.until("window.__t.menu", "開場那一題收到 menu"); ok(await p.eval("!!document.getElementById('tStart')&&!document.getElementById('tGood')"), "開場只掛開場那一題");
    await p.eval("MJ.TB.setRate(6);document.getElementById('go').click()"); await p.until("window.__t.grab", "抓位開始");
    ok(await p.eval("!document.getElementById('tStart')"), "坐下之後開場那一題拆掉了"); ok(await p.eval("!MJ.G&&!MJ.mine"), "抓位的時候還沒有牌局");
    const g = await p.eval<Any>("__t.grab"), was = await p.eval<string[]>("__t.sat"); await p.until("MJ.G", "抓完開打"); const now = await p.eval<string[]>("MJ.cast"), d = grabDone(g) as Any;
    ok(was[0] === now[0] && d.who.every((x: number, r: number) => was[x] === now[r]) && new Set(now).size === 4, "抓完換到新位子的，就是原本那四個人"); ok(await p.eval(`MJ.M.first===${d.dealer}&&MJ.G.dealer===${d.dealer}`), "起莊的是骰子數到的那一家");
    ok(await p.eval("!document.getElementById('tBad1')&&!MJ.SHOW.kit('bad1')&&!!MJ.SHOW.kit('good')&&!!MJ.SHOW.kit('late')"), "掛上去就壞的那一題拆乾淨了，別題還在");
    const e1 = await p.eval<Any>("({h:MJ.TB.debug().S.home.d,s:MJ.TB.debug().S.shot.d,now:MJ.TB.debug().S.now.d})"); ok(Math.abs(e1.s / e1.h - 1.25) < 1e-6, "鏡頭照掛上來的那個取景");
    await p.until("MJ.mine", "輪到我", 40000); await p.until("document.querySelector('.act.else')||!MJ.SHOW.kit('bad2')", "按鈕列被接手或那一題壞了", 5000).catch(() => {}); await p.until("!MJ.SHOW.kit('bad2')", "每一格壞掉的那一題被拆掉");
    ok(await p.eval("!document.querySelector('.act.else')"), "它蓋掉的按鈕列還回來了"); ok(await p.eval("!!document.getElementById('tGood')&&document.body.classList.contains('t-good')&&__t.later===1&&__t.draw>5"), "乖的那一題該有的都在"); await shot(p, "hooks");
    // 自己也交給電腦打，打完這一局
    await p.eval("MJ.TB.setRate(30)"); for (let i = 0; i < 400 && await p.eval("document.getElementById('res').hidden"); i++) { await p.eval("MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0))"); await sleep(60); }
    await p.until("__t.settle", "結算"); const t = await p.eval<Any>("({...__t,drawn:MJ.G.result.draw,over:MJ.G.phase,n:MJ.TB.audit(MJ.G)})"), L = t.ev as string[], at = (x: string) => L.indexOf(x);
    ok(at("deal") >= 0 && at("deal") < at("dealt") && at("dealt") < at("take") && at("take") < at("discard") && at("discard") < at("discard:done") && at("discard") < at("over") && at("over") < at("over:done") && at("over:done") < at("settle"), "事件照順序到：洗牌 → 骰子 → 發牌 → 打 → 結束 → 結算");
    ok(L.filter((x) => x === "ask").length === L.filter((x) => x === "answer").length && at("ask") > 0, "問幾次就收幾次（引擎自己那個 ask 沒有漏出來）"); ok(L.filter((x) => x === "discard").length === L.filter((x) => x === "discard:done").length, "每一件都有開始有結束");
    ok(t.sfx === L.filter((x) => x === "discard").length, `出牌聲先經過掛上來的那一題（${t.sfx}）`); ok(t.gates.join() === "grab,settle", "抓位、結算都等過一次：" + t.gates.join()); ok(t.plate > 0, "名牌位置問過"); ok(t.n.length === 0, "打完攤牌，桌面跟引擎一樣");
    ok(t.settle.shown && t.settle.hands.every((h: Any) => h.sure && h.bad === 0 && h.n >= 16), "結算拿得到四家的牌"); ok(!t.call || await p.eval("document.getElementById('calls').children.length===0"), `喊牌被接手，原本的毛筆字沒有再出來（${t.call} 次）`);
    await shot(p, "settle");
    // 回大廳：拆到一點不剩
    const kids = "(()=>{const S=MJ.TB.debug().S;let n=0;S.scene.traverse(()=>n++);return n})()", with1 = await p.eval<number>(kids); await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'", "下一局"); ok(await p.eval("__t.ev.includes('settled')"), "關掉結算有講");
    await p.eval("document.getElementById('back').click()"); await p.until("!document.getElementById('lobby').hidden", "回大廳");
    ok(await p.eval("!document.getElementById('tGood')&&!document.body.classList.contains('t-good')&&!document.getElementById('tLate')&&MJ.SHOW.kits.length===0"), "回大廳，畫面上加的都不見了"); ok(await p.eval<number>(kids) === with1 - 1, "牌桌裡加的那一塊也拿掉了");
    ok(await p.eval("__t.ends.sort().join()==='good,late'"), "每一題都收到「拆掉了」"); ok(await p.eval("(()=>{const S=MJ.TB.debug().S;return Math.abs(S.shot.d-S.home.d)<1e-9})()"), "鏡頭回到原本的取景");
    const n0 = await p.eval<number>("__t.ev.length"); await sleep(400); ok(await p.eval<number>("__t.ev.length") === n0, "拆掉之後不再收到事件");
    const e = errs(p, /測試：|show_nothing|載不到 net::ERR_ABORTED/); ok(!e.length, "沒有別的錯" + (e.length ? "：" + e.join(" | ").slice(0, 500) : "")); ok(p.logs.filter((l) => /測試：/.test(l)).length === 2, "壞掉的兩題各報一次");
  } catch (e) { ok(false, String(e) + " " + p.logs.slice(-6).join(" | ").slice(0, 800)); }
  await p.close();
};
/* 抓位那一題卡住不放：時間到就拆掉它，照樣開打（這裡把上限調短，量的是機制不是秒數） */
const stuck = async () => {
  const p = await Page.start({ extra });
  try {
    await p.go("/mahjong/?seed=5&rate=30&show=good"); await p.until("window.MJ&&MJ.G", "開局");
    const r = await p.eval<Any>(`(async()=>{const K=MJ.SHOW.kit("good");const t=performance.now();let done=0;K.gate("x",()=>new Promise(()=>{}));await MJ.SHOW.gate("x",{},300);return {ms:performance.now()-t,dead:K.dead,has:MJ.SHOW.has("x"),kits:MJ.SHOW.kits}})()`);
    ok(r.ms >= 290 && r.ms < 1500 && r.dead && !r.has, `演不完的在時間到時被拆掉（${r.ms | 0} 毫秒）`); ok(r.kits.length === 0, "?show=good 只掛那一題，拆掉就沒有了");
    const q = await p.eval<Any>(`(async()=>{const {Gone}=await import("./show_kit.js");MJ.SHOW.enter("");await MJ.SHOW.enter("table");const K=MJ.SHOW.kit("good");K.gate("y",()=>new Promise(()=>{}));setTimeout(()=>MJ.SHOW.enter(""),100);const t=performance.now();await MJ.SHOW.gate("y",{},9000);let g=0;try{K.add("<i></i>")}catch(e){g=e instanceof Gone}return {ms:performance.now()-t,g}})()`);
    ok(q.ms < 1500 && q.g, "等到一半換頁：馬上放手，之後再想加東西會被擋下");
  } catch (e) { ok(false, String(e)); }
  await p.close();
};
/* 人物素材 */
const people = async () => {
  const no = await Page.start();
  try {
    await solo(no); await no.eval("MJ.TB.setRate(20);document.getElementById('go').click()"); await no.until("document.querySelector('.gr-skip')", "素材拿不到照樣抓位", 20000);
    await no.eval("document.querySelector('.gr-skip').click()"); await no.until("MJ.G&&MJ.mine", "素材拿不到照樣開局", 40000);      // 抓位會等人自己抓，沒人按要等半分鐘；這支不看抓位
    ok(await no.eval("[...document.querySelectorAll('#seats .seat b')].map(b=>b.textContent).join()==='你,淑芬,阿財,志明'"), "拿不到名字：用原本的"); const r = await no.eval<Any>("(async()=>[await MJ.PPL.face('p01'),await MJ.PPL.model('p01'),await MJ.PPL.model('xx'),MJ.PPL.nameOf('p01')])()"); ok(r[0] === null && r[1] === null && r[2] === null && r[3] === "", "拿不到圖和模型：回空的，不丟錯");
    const e = errs(no, /ERR_ABORTED/); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 400) : ""));
  } catch (e) { ok(false, String(e)); }
  await no.close(); if (!PPL) return console.log("  · 沒給 MJ_PEOPLE，「拿得到」那半沒查");
  const p = await Page.start({ extra });
  try {
    await solo(p, "?ppl=/__ppl/&show=good"); await p.eval("MJ.wish='p02';MJ.TB.setRate(20);document.getElementById('go').click()"); await p.until("MJ.G", "開局"); await p.until("MJ.PPL.nameOf('p01')", "名字載到了");
    // 名字不准印出來：這支的輸出會進 log。只比對畫面跟 cast.json 一不一樣
    const L = JSON.parse(await Deno.readTextFile(`${PPL}/cast.json`)) as { id: string; name: string }[], C = await p.eval<string[]>("MJ.cast"), N = await p.eval<string[]>("[...document.querySelectorAll('#seats .seat b')].map(b=>b.textContent)"), F = ["你", "淑芬", "阿財", "志明"];
    ok(C[0] === "p02" && new Set(C).size === 4, "我坐我選的那一位，四個人不重複"); ok([1, 2, 3].every((r) => N[r] === (L.find((x) => x.id === C[r])!.name || F[r])), "名牌上是素材庫裡的名字；沒寫名字的用原本的");
    const r = await p.eval<Any>(`(async()=>{const P=MJ.PPL,a=P.model("p03"),b=P.model("p03"),m=await a,f=await P.face("p03");return {same:a===b,ok:!!m&&!!m.scene&&!!m.skin,clips:m.animations.length,head:!!m.head===!!m.box,w:f&&f.naturalWidth,now:P.faceNow("p03")===f,none:P.faceNow("p04"),n:performance.getEntriesByType("resource").filter(x=>/__ppl.*p03/.test(x.name)).length}})()`);
    ok(r.same && r.ok && r.head && r.w > 0 && r.now, `模型、貼圖、頭像都載得到（頭像寬 ${r.w}、動作 ${r.clips} 段）`); ok(r.n <= 4, `同一位只載一次（${r.n} 個檔）`); ok(r.none === null, "沒問過的不會先載");
    ok(await p.eval("(async()=>{const P=MJ.PPL,a=P.model('p03');await a;P.keepOnly('t1',['p03']);P.keepOnly('t2',['p01']);const kept=P.model('p03')===a;P.keepOnly('t1',['p01']);const gone=P.model('p03')!==a;P.keepOnly('t1',null);P.keepOnly('t2',null);return kept&&gone})()"), "還有人在用的模型不准丟，沒有人用了才丟"); await shot(p, "people");
    const e = errs(p, /ERR_ABORTED/); ok(!e.length, "沒有紅字" + (e.length ? "：" + e.join(" | ").slice(0, 400) : ""));
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 500)); }
  await p.close();
};
/* 連線：兩個真人加兩個電腦。甲有掛演出、乙沒掛（?show=0），房主開始時帶著抓位 */
const online = async () => {
  const net = await startNet({ speed: 6, seed: 77, extra: { "/mahjong/show.js": new URL("./_mjshow_test.js", import.meta.url).pathname } }), P = await Promise.all(["甲", "乙"].map((name, i) => Player.open(net.base, { uid: String(i + 1), name, w: 1200, h: 800 }))), [a, b] = P;
  try {
    await a.go("/mahjong/" + (PPL ? "?ppl=/__ppl/" : "")); await a.press("開一桌"); await a.until("window.MJ&&MJ.NET.code&&document.getElementById('tRoom')", "開好房間、房間那一題掛上", 20000); const code = await a.eval<string>("MJ.NET.code");
    await b.go(`/mahjong/?room=${code}&show=0`); await b.until("window.MJ&&MJ.at==='room'", "進房", 20000); ok(await b.eval("MJ.SHOW.kits.length===0&&!document.getElementById('tRoom')"), "?show=0 一題都不掛");
    await a.until("MJ.NET.room.seats.filter(s=>s.kind==='human').length===2", "看到乙"); ok(await a.eval("__t.rooms>0"), "房裡有動靜，房間那一題收得到");
    await a.eval(`MJ.NET.api("cfg",{cfg:{rounds:1,base:300,unit:100}})`); await b.until("MJ.NET.room.cfg.base===300", "改底台"); ok(true, "改底台兩邊都看得到"); await sleep(300); if (OUT) await a.shot(`${OUT}/room.png`);
    const was = await a.eval<string[]>("MJ.NET.room.seats.map(s=>s.pid||'')"), pid = await a.eval<string>("MJ.NET.pid"), pb = await b.eval<string>("MJ.NET.pid"); await a.press("開始"); await a.until("window.__t.sat", "抓位開始", 20000);
    ok(await a.eval("!document.getElementById('tRoom')&&MJ.at==='table'"), "上桌之後房間那一題拆掉了"); const g = await a.eval<Any>("({g:__t.grab,sat:__t.sat,mine:MJ.NET.mine.ev.find(e=>e.grab).grab,ch:MJ.NET.room.seats.map(s=>s.ch),seats:MJ.NET.room.seats.map(s=>s.pid||''),plate:[...document.querySelectorAll('#seats .seat b')].map(b=>b.textContent)})");
    const from = was.indexOf(pid), q = (was.indexOf(pb) - from + 4) % 4, bch = g.ch[g.seats.indexOf(pb)]; ok(same(g.g) === same(g.mine), "演的就是伺服器抽好的那一份"); ok(g.sat[0] === g.ch[g.seats.indexOf(pid)] && g.sat[q] === bch, "還沒換位子之前，大家坐在原本的位子上"); ok(g.plate[q] === "乙", "抓位那一段，名牌也還在原本的位子");
    await a.until("MJ.G&&!MJ.dealing&&__t.ev.includes('take')", "抓完開打", 60000); const s = await a.eval<Any>("({around:MJ.NET.around().map(s=>s.ch),now:[0,1,2,3].map(r=>MJ.seat(r)),d:MJ.G.dealer,plate:[...document.querySelectorAll('#seats .seat b')].map(b=>b.textContent)})"), d = grabDone(g.g) as Any;
    ok(s.now.every((x: Any, r: number) => x.ch === s.around[r]) && d.who.every((p: number, r: number) => g.sat[p] === s.around[r]), "換完位子，坐的跟伺服器說的一樣"); ok(s.d === d.dealer, "莊家也一樣"); ok(s.plate[s.now.findIndex((x: Any) => x.name === "乙")] === "乙" && s.now[0].kind === "me", "名牌跟著換過去");
    // 兩個人都照電腦建議打，打完這一局
    const go = "MJ.mine&&MJ.mine.answer(MJ.E.think(MJ.G,0))"; for (let i = 0; i < 1500 && !(await a.eval("window.__t.settle"));i++) { await Promise.all([a.eval(go), b.eval(go)]); await sleep(80); }
    const t = await a.eval<Any>("({...__t,redo:MJ.ONLINE.rebuilds,bad:MJ.TB.audit(MJ.G)})"); ok(t.settle && t.settle.shown && t.settle.hands.every((h: Any) => h.sure && h.bad === 0 && h.n >= 16), "結算拿得到四家的牌（伺服器打完才給）"); ok(t.gates.join() === "grab,settle", "抓位、結算都等過一次：" + t.gates.join()); ok(t.redo === 0 && t.bad.length === 0, `沒有重擺（${t.redo} 次），桌面跟現況一樣`);
    ok(t.sat && t.sfx === t.ev.filter((x: string) => x === "discard").length, `出牌的事件和聲音一張不漏（${t.sfx}）`); if (OUT) await a.shot(`${OUT}/net-settle.png`); await b.until("!document.getElementById('res').hidden", "乙也看到結算", 30000);
    // 重新整理：接回來要收到 restore
    await a.reload(); await a.until("window.MJ&&MJ.SHOW.kit('good')&&__t.ev.includes('restore')", "接回來那一題收到 restore", 30000); ok(await a.eval("!__t.grab"), "接回來不會再抓一次位");
    for (const p of P) { const e = [...new Set(p.news())].filter((l) => /^(例外|error|載不到)/.test(l) && !/測試：/.test(l)); ok(!e.length, p.name + " 沒有別的錯" + (e.length ? "：" + e.join(" | ").slice(0, 500) : "")); }
  } catch (e) { ok(false, String(e) + " " + P.map((p) => p.news().slice(-4).join(" | ")).join(" ‖ ").slice(0, 900)); }
  await Promise.all(P.map((p) => p.close())); await net.stop();
};
/* 完全透明的東西放進場景，畫面一點都不准變。畫質「高」多一道牆角陰影，它用自己的材質重畫每個東西、不認透明：灰塵、光暈會變成一塊塊黑方板 */
const thin = async () => {
  const p = await Page.start();
  try {
    await p.go("/mahjong/?seed=9&fx=high&show=none"); await p.until("window.MJ&&MJ.mine", "輪到我", 60000); await sleep(800);
    const r = await p.eval<Any>(`(async()=>{const T=await import("three"),{S,X}=MJ.TB.debug(),gl=S.r.getContext(),c=X.FX.comp,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight;
      const look=()=>{const k=c.renderToScreen,a=new Uint8Array(w*h*4);c.renderToScreen=true;c.writeBuffer=c.renderTarget1;c.readBuffer=c.renderTarget2;c.render();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);c.renderToScreen=k;return a},far=(a,b)=>{let n=0;for(let i=0;i<a.length;i++)if(Math.abs(a[i]-b[i])>3)n++;return n};
      const mat=o=>Object.assign({transparent:true,opacity:0},o),board=(o,at)=>{const m=new T.Mesh(new T.PlaneGeometry(1.6,1.6),new T.MeshBasicMaterial(mat(o)));m.position.set(...at);const kid=new T.Mesh(new T.BoxGeometry(.5,.5,.5),new T.MeshBasicMaterial({color:0xff0000}));kid.position.y=1.2;m.add(kid);return [m,kid]},puff=new T.Sprite(new T.SpriteMaterial(mat({depthWrite:false})));puff.position.set(1.2,1,1);puff.scale.setScalar(1.4);
      const a=look(),again=far(a,look());S.scene.add(puff);const dust=far(a,look());puff.removeFromParent();
      const [b,kid]=board({depthWrite:false},[-1.4,.9,1]);kid.visible=false;S.scene.add(b);const glow=far(a,look());kid.visible=true;look();const mask=b.layers.mask===1&&kid.layers.mask===1&&b.visible,seen=far(a,look());b.removeFromParent();return {tier:X.FX.tier,ao:!!X.FX.gtao,lit:a.some(x=>x>60),again,dust,glow,mask,seen,left:far(a,look())}})()`);
    ok(r.tier === "high" && r.ao && r.lit, "高畫質、那一道陰影有開，畫面不是黑的"); ok(r.again === 0 && r.left === 0, `同一個畫面畫兩次一模一樣（${r.again}、${r.left}）`);
    ok(r.dust === 0, `透明的一團灰塵：變了 ${r.dust} 個值`); ok(r.glow === 0, `透明的一片光：變了 ${r.glow} 個值`); ok(r.mask && r.seen > 1000, `掛在它底下的實心東西照樣看得到（${r.seen}），藏過的都還回來`);
  } catch (e) { ok(false, String(e) + " " + p.logs.slice(-6).join(" | ").slice(0, 800)); }
  await p.close();
};
/* 靠壁爐那張椅子：火從背後擦著邊過去，滾邊、縫線、釘扣不准斷成一粒一粒的橘點（soft_rim.js）。有人在呼吸的時候畫面停在第一格、不會往下疊，
   所以拿「只畫一次」的那張跟「挪十六個位置再平均」的那張比，比平均紅出一截的就是砂粒。暖邊也要還在：開火跟關火差得出來。
   房間那半查的是另一種粒：顏色推成負的，過了色調曲線變成白點（room_look.js 的 mood）。直接讀還沒調色的數字，一個負的都不准有 */
const rim = async () => {
  const p = await Page.start({ w: 1440, h: 900 });
  try {
    await p.go("/mahjong/?seed=9&fx=high&show=none"); await p.until("window.MJ&&MJ.mine", "輪到我", 60000); await sleep(800);
    const r = await p.eval<Any>(`(async()=>{const T=await import("three"),{S,X}=MJ.TB.debug(),gl=S.r.getContext(),c=X.FX.comp,w=gl.drawingBufferWidth,h=gl.drawingBufferHeight,cam=S.camera,keep=[];let fire=null;S.scene.traverse(o=>{if(o.isPointLight&&o.distance===26)fire=o});const burn=fire.intensity;fire.intensity=104;      /* 火會跳，量的時候定住 */
      const pose=[cam.position.clone(),cam.quaternion.clone(),cam.fov],look=(from,at,fov)=>{cam.position.copy(from);cam.fov=fov;cam.updateProjectionMatrix();cam.lookAt(at);cam.updateMatrixWorld()};
      const chair=S.scene.children.find(o=>o.position.x>3&&o.children.length===1&&o.children[0].children.length===3&&o.children[0].children.every(m=>m.isMesh)),at=chair.position.clone();at.y+=1.4;
      const rt=new T.WebGLRenderTarget(w,h,{type:T.FloatType,samples:4}),raw=new Float32Array(w*h*4);let neg=0;for(const e of [[-15,9,12],[-15,5,-4],[-2,6,15]]){look(at.clone().add(new T.Vector3(...e)),fire.getWorldPosition(new T.Vector3()),30);S.r.setRenderTarget(rt);S.r.clear();S.r.render(S.scene,cam);S.r.readRenderTargetPixels(rt,0,0,w,h,raw);S.r.setRenderTarget(null);for(let i=0;i<raw.length;i+=4)if(Math.min(raw[i],raw[i+1],raw[i+2])<-.001)neg++}rt.dispose();
      const mine=new Set(chair.children[0].children);S.scene.traverse(o=>{if((o.isMesh||o.isSprite||o.isPoints)&&!mine.has(o)){keep.push([o,o.layers.mask]);o.layers.mask=0}});look(at.clone().add(new T.Vector3(-15,15,15)),at,22);
      const one=(x,y)=>{const a=new Uint8Array(w*h*4),k=c.renderToScreen;cam.setViewOffset(S.boxW,S.boxH,x,y,S.boxW,S.boxH);c.renderToScreen=true;c.writeBuffer=c.renderTarget1;c.readBuffer=c.renderTarget2;c.render();gl.bindFramebuffer(gl.FRAMEBUFFER,null);gl.readPixels(0,0,w,h,gl.RGBA,gl.UNSIGNED_BYTE,a);c.renderToScreen=k;cam.clearViewOffset();return a};
      const a=one(0,-1/6),pic=${!!OUT}&&S.canvas.toDataURL("image/png").split(",")[1],sum=new Float32Array(a.length);for(let i=0;i<16;i++){const b=one((i+.5)/16-.5,(i*5%16+.5)/16-.5);for(let j=0;j<b.length;j++)sum[j]+=b[j]/16}fire.visible=false;const off=one(0,-1/6);fire.visible=true;
      let cloth=0,wood=0,warm=0,px=0;for(let i=0;i<a.length;i+=4){if(sum[i+1]<8)continue;px++;if(a[i]-sum[i]-(a[i+2]-sum[i+2])>12){if(sum[i]<sum[i+1])cloth++;else wood++}if(a[i]-off[i]>40)warm++}
      for(const [o,m] of keep)o.layers.mask=m;cam.position.copy(pose[0]);cam.quaternion.copy(pose[1]);cam.fov=pose[2];cam.updateProjectionMatrix();fire.intensity=burn;return {tier:X.FX.tier,px,cloth,wood,warm,neg,pic}})()`);
    if (OUT) await Deno.writeFile(`${OUT}/rim.png`, Uint8Array.from(atob(r.pic), (c) => c.charCodeAt(0)));
    ok(r.tier === "high" && r.px > 30000, `椅子有拍到（${r.px} 點）`); ok(r.cloth < 140, `布上的橘點 ${r.cloth} 粒（修之前 272）`); ok(r.wood < 128, `木頭上的橘點 ${r.wood} 粒（修之前 222）`); ok(r.warm > 110, `火照過來的暖邊還在（${r.warm} 點）`); ok(r.neg === 0, `房間裡推成負的顏色 ${r.neg} 點（修之前 20）`);
  } catch (e) { ok(false, String(e) + " " + p.logs.slice(-6).join(" | ").slice(0, 800)); }
  await p.close();
};
const PARTS: Record<string, () => Promise<void>> = { hooks, stuck, people, thin, rim, online }, only = Deno.env.get("ONLY")?.split(",");
for (const k in PARTS) if (!only || only.includes(k)) { console.log(k); await PARTS[k](); }
console.log(bad ? `✗ ${bad} 條沒過` : "✓ 全過"); Deno.exit(bad ? 1 : 0);
