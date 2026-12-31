// 房間與單機開場走一遍：兩個真的瀏覽器、本機的伺服器，不碰線上。
//   MJ_PEOPLE=<放素材的資料夾> deno run -A scripts/mahjong_room.ts [拍圖放哪] [room|back|start|fit|go|seat] [seat 只跑哪一種畫面：電腦|直拿|橫拿|半路]
// room：開房、放電腦、朋友進來、聊天、改規則、換角色（被選走、換掉電腦、兩邊同時搶）、移除、房主走、斷線、空位也能開始、打字的時候輪到我吃碰
// back：頭像拿不到、舊的伺服器沒有角色（都要露出原本那一頁、照樣開得了）、打到一半的存檔、打字打到一半開局
// start：按「開始」那一下。伺服器一直不回（八秒）：離開房間和「連線中」要在，沒開成桌子和字要回來；一秒才回：「連線中」不准閃一下；剛坐下就按：背後在做的十八張臉要停手，沒開成再一張一張接著做；收到一半切去別的分頁：抄下來的那一格要是收好的桌子；桌子怎麼收（到齊、最後一位還在砌牌就按、只有兩個人、只有我自己）：每一格記下一百四十四張牌、口、縫；打到一半按「繼續」（手機、電腦）：掀開前後鏡頭和三個人要在同一個地方
// fit：九種螢幕 × 坐了一、三、四個人：桌上的字離金線、牌、人至少 2 點、不小於 12 點；直拿的名字在他自己的手下面；燈罩沒有被切一半；「開始」還沒到齊要看得出來、到齊有變大、按下去從原地接著走；變大的路上按得到它；平板直拿也收得完；沒開成的半路又要收也收得好。場景是假的（_mjwait.js），不用連線
// go：fit 裡面只跑「開始」那一半，快很多
// seat：走進來坐下、起來走掉，每一格記椅子離原位多遠、人在哪、手在哪（_mjwait.js 的 walk，從場景裡量）：人還沒進畫面、還沒走到旁邊，椅子不准動；椅子不准跳；拉的時候手要搭在椅子上、臉要在畫面裡；人不准穿過還沒拉開的椅子。半路按開始、半路轉方向、同一個位子換人、走到一半被移除或換角色、還在排隊就換角色、減少動態、模型載不到也各走一次。抓不到的：姿勢好不好看
// SWAP=/mahjong/show_room.js=/絕對路徑/改過的.js  換一支檔案進去，看會不會紅
// H、B＝甲乙兩個人的畫面（mac ph land se），平常是 mac、ph。
// 抓不到的：真的手機鍵盤（iPhone 那種只縮 visualViewport、整頁不變矮的，是在頁面裡假裝的）、真的分享選單。
import { Player, startNet } from "./_mjnet.ts";
import { FAR_OFF, Page } from "./_mahjong.ts";
if (!Deno.env.get("MJ_PEOPLE")) { console.error("要給 MJ_PEOPLE（素材的資料夾），不然測到的是原本那一頁"); Deno.exit(1); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), OUT = (Deno.args[0] ?? await Deno.makeTempDir()).replace(/\/$/, "") + "/", PART = Deno.args[1] ?? "", SWAP = Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("=")));
const TABLE = "/mahjong/?ppl=/__ppl/"; await Deno.mkdir(OUT, { recursive: true }); let bad = 0; const ok = (v: unknown, t: string) => { console.log((v ? "✓ " : "✗ ") + t); if (!v) bad++; };

/** 上桌之後先抓位：這支不看抓位，按「跳過」 */
const skip = async (p: Player) => { await p.until("document.querySelector('.gr-skip')||MJ.G&&MJ.G.p[0].hand.length>=16", "抓位開演", 15000); await p.eval("document.querySelector('.gr-skip')&&document.querySelector('.gr-skip').click()"); };

async function room() {
  const net = await startNet({ speed: 4, seed: 77, extra: SWAP });
  const SZ: Record<string, any> = { mac: { w: 1440, h: 900 }, ph: { w: 393, h: 852, dpr: 2, mobile: true }, land: { w: 844, h: 390, dpr: 2, mobile: true }, se: { w: 375, h: 553, dpr: 2, mobile: true } };
  const a = await Player.open(net.base, { uid: "1", name: "阿甲", ...SZ[Deno.env.get("H") ?? "mac"] }), b = await Player.open(net.base, { uid: "2", name: "小乙同學", ...SZ[Deno.env.get("B") ?? "ph"] });
  const hit = async (p: Player, sel: string) => { const q = await p.eval(`(()=>{const e=document.querySelector(${JSON.stringify(sel)});if(!e||e.hidden)return null;const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {x,y,ok:!!t&&(t===e||e.contains(t)||t.contains(e)),top:t&&(t.className+' '+(t.dataset.k||''))}})()`); if (!q) throw new Error(p.name + " 沒有 " + sel); if (!q.ok) { ok(false, p.name + " " + sel + " 被蓋住：" + q.top); return; } await p.hit(q.x, q.y); await sleep(120); };
  const nm = (p: Player) => p.eval(`[1,2,3].map(r=>{const a=document.querySelector('.r2 [data-k=ai'+r+']'),w=document.querySelector('.r2-who[data-r="'+r+'"]');return a.hidden?(w.hidden?'坐':'可移除 '+w.firstChild.getAttribute('aria-label')):'空'}).join('|')`);
  const step = async (t: string, f: () => Promise<void>) => { try { await f(); } catch (e) { ok(false, t + "：" + (e as Error).message.slice(0, 300)); await a.shot(OUT + "bad-a.png").catch(() => {}); await b.shot(OUT + "bad-b.png").catch(() => {}); } };
  let code = "";
  await step("開房", async () => {
    await a.go(TABLE + "&open=1"); await a.until("document.querySelector('.r2')", "3D 房間", 60000); code = await a.eval("MJ.NET.code"); await sleep(3500); await a.shot(OUT + "1-alone.png");
    ok(await nm(a) === "空|空|空", "一個人：三個空位都能放電腦 " + await nm(a)); ok(await a.eval("document.querySelector('.r2-ch').hidden"), "沒有人可以聊：沒有本子");
  });
  await step("放電腦", async () => {
    await hit(a, ".r2 [data-k=ai2]"); await a.until("MJ.NET.room.seats.filter(s=>s.kind==='ai').length===1", "電腦坐下", 5000); await sleep(3500); await a.shot(OUT + "2-ai.png"); ok(true, "放一個電腦 " + await nm(a));
  });
  // 自己的頭不准壓到「開始」（上下錯開、左右錯開，有一邊錯開就不算壓到）：[data-k=go] 是牌的框外加 4、[data-k=me] 是頭像那張卡中間九成高。鈕不到 45 高的畫面（橫拿手機）框是撐大的，量不準，不在這裡量
  await step("自己站多高", async () => {
    const o = SZ[Deno.env.get("H") ?? "mac"], L: string[] = []; let n = 0;
    for (const [w, h] of [[1440, 900], [1280, 720], [1920, 1080], [1180, 820], [820, 1180]]) {
      await a.page.size(w, h, 1); await sleep(700); const [top, low, tall, side] = JSON.parse(await a.eval<string>("(()=>{const q=k=>document.querySelector('.r2 [data-k='+k+']').getBoundingClientRect(),g=q('go'),m=q('me'),z=m.height/.9;return JSON.stringify([m.top-z*.1,g.bottom-4,g.height,Math.max(m.left-g.right,g.left-m.right)+4])})()"));
      if (tall >= 45) n++; L.push(`${w}×${h} ${Math.max(top - low, side).toFixed(0)}`);
    }
    await a.page.size(o.w, o.h, o.dpr ?? 1, !!o.mobile); await sleep(700); ok(n === 5 && L.every((x) => +x.split(" ")[1] >= 0), "自己的頭沒有壓到「開始」，離牌 " + L.join("、"));
  });
  await step("朋友進來", async () => {
    await b.go(TABLE + `&room=${code}`); await b.until("document.querySelector('.r2')", "3D 房間", 60000); await a.until("MJ.NET.chatOn()", "看到朋友", 5000); await sleep(4000); await a.shot(OUT + "3-two-a.png"); await b.shot(OUT + "3-two-b.png");
    ok(await b.eval("document.querySelector('.r2 [data-k=go]').hidden && document.querySelector('.r2 [data-k=rule]').getAttribute('aria-label').startsWith('看規則')"), "不是房主：沒有開始、看規則");
    ok(!(await b.eval("[...document.querySelectorAll('.r2-who')].some(e=>!e.hidden)")), "不是房主：不能移除人");
  });
  await step("聊天", async () => {
    if (await a.eval("innerWidth>760")) { await hit(a, ".r2-ch .ch-box input"); await a.type("我開好桌了"); await a.page.key("Enter"); await a.eval("(()=>{const i=document.querySelector('.r2-ch .ch-box input');i.dispatchEvent(new KeyboardEvent('keydown',{key:'Enter',bubbles:true}))})()"); }
    else await a.eval("MJ.NET.say('我開好桌了')");
    await b.until("MJ.NET.chat.length", "收到", 6000); await hit(b, await b.eval("innerWidth>760") ? ".r2-ch .ch-in, .r2-ch .ch-fake" : ".r2-ch .ch-fake"); await sleep(400); await b.shot(OUT + "4-pad.png"); ok(await b.eval("document.activeElement.tagName==='INPUT'"), "手機點「說點什麼」：游標在打字框");
    await b.type("來了，再等我一下"); await b.eval("document.querySelector('.ch-sheet .ch-send').click()"); await a.until("MJ.NET.chat.length===2", "收到回話", 6000); await sleep(500); await a.shot(OUT + "4-chat-a.png");
    // 鍵盤出來：Android 是整頁變矮
    if (SZ[Deno.env.get("B") ?? "ph"].h > 800) { await b.page.size(393, 520, 2, true); await sleep(900); await b.shot(OUT + "4-kb-short.png"); await b.page.size(393, 852, 2, true); await sleep(600); }
    await b.eval("document.querySelector('.ch-sheet .ch-x').click()"); await sleep(600); await b.shot(OUT + "4-chat-b.png");
  });
  await step("改規則", async () => {
    await hit(a, ".r2 [data-k=rule]"); await sleep(400); await a.shot(OUT + "5-rule-a.png"); await a.eval("[...document.querySelectorAll('.r2-rule [data-p]')].find(x=>x.textContent==='兩圈').click();document.querySelector('.r2-rule [data-v=\"300/100\"]').click()"); await b.until("MJ.NET.room.cfg.rounds===2&&MJ.NET.room.cfg.base===300", "收到新規則", 6000); await hit(a, ".r2-rule .dn"); await hit(b, ".r2 [data-k=rule]"); await sleep(500); await b.shot(OUT + "5-rule-b.png"); ok(await b.eval("!document.querySelector('.r2-rule [data-p]')"), "不是房主：只能看"); await hit(b, ".r2-rule .dn"); ok(true, "改圈數、底台，兩邊都看到");
  });
  await step("換角色", async () => {
    await hit(b, ".r2 [data-k=sw]"); await sleep(1800); await b.shot(OUT + "6-pick-b.png"); const mine = await a.eval("MJ.NET.room.seats[MJ.NET.seat()].ch"), i = +mine.slice(1) - 1;
    ok(await b.eval(`document.querySelectorAll('.r2 .tl')[${i}].getAttribute('aria-disabled')==='true'`), "被選走的不能選"); const was = await b.eval("MJ.NET.room.seats[MJ.NET.seat()].ch"); await b.eval(`document.querySelectorAll('.r2 .tl')[${i}].click()`); await sleep(700); ok(await b.eval("MJ.NET.room.seats[MJ.NET.seat()].ch") === was, "點被選走的：沒有反應");
    const ai = await a.eval("MJ.NET.room.seats.find(s=>s.kind==='ai').ch"); await b.eval(`document.querySelectorAll('.r2 .tl')[${+ai.slice(1) - 1}].click()`); await b.until(`MJ.NET.room.seats[MJ.NET.seat()].ch===${JSON.stringify(ai)}`, "換成電腦那位", 5000); await a.until(`MJ.NET.room.seats.find(s=>s.kind==='ai').ch!==${JSON.stringify(ai)}`, "電腦換一位", 5000); ok(await b.eval("MJ.wish") === ai, "想要的角色有記住");
    // 兩邊同一刻搶同一位
    await hit(a, ".r2 [data-k=sw]"); await sleep(1500); await a.shot(OUT + "6-pick-a.png"); const free = await a.eval("(()=>{const u=MJ.NET.room.seats.map(s=>s.ch);return ['p01','p02','p03','p04','p05','p06','p07','p08'].find(c=>!u.includes(c))})()"), j = +free.slice(1) - 1; await Promise.all([a, b].map((p) => p.eval(`document.querySelectorAll('.r2 .tl')[${j}].click()`))); await sleep(2500);
    const s = await a.eval("MJ.NET.room.seats.filter(s=>s.kind==='human').map(s=>s.ch)"), sel = await Promise.all([a, b].map((p) => p.eval("[...document.querySelectorAll('.r2 .tl')].findIndex(t=>t.getAttribute('aria-checked')==='true')"))), own = await Promise.all([a, b].map((p) => p.eval("+MJ.NET.room.seats[MJ.NET.seat()].ch.slice(1)-1")));
    ok(s[0] !== s[1] && s.includes(free), "同時搶同一位：只有一個人拿到 " + s); ok(sel[0] === own[0] && sel[1] === own[1], `畫面跟伺服器一樣 ${sel} / ${own}`); const msg = await Promise.all([a, b].map((p) => p.eval("document.querySelector('.r2-msg').textContent"))); ok(msg.some((x) => /選/.test(x)), "沒搶到的看到原因：" + msg); await b.shot(OUT + "6-race-b.png");
    await hit(a, ".r2 [data-k=ok]"); await hit(b, ".r2 [data-k=ok]"); await sleep(900);
  });
  await step("到齊", async () => { for (const r of [1, 2, 3]) if (!(await a.eval(`document.querySelector('.r2 [data-k=ai${r}]').hidden`))) { await hit(a, `.r2 [data-k=ai${r}]`); await sleep(700); } await sleep(3500); await a.shot(OUT + "7-full-a.png"); await b.shot(OUT + "7-full-b.png"); ok(await nm(a) !== "", "到齊 " + await nm(a)); });
  await step("移除", async () => {
    const r = await a.eval("[1,2,3].find(r=>{const s=MJ.NET.around()[r];return s.kind==='ai'})"), q = await a.eval(`(()=>{const r=document.querySelector('.r2-who[data-r="${r}"]').getBoundingClientRect();return [r.x+r.width/2,r.y+r.height/2]})()`); await a.page.move(q[0], q[1]); await sleep(300); await a.shot(OUT + "8-kick.png"); if (await a.eval("matchMedia('(hover:hover)').matches")) await hit(a, `.r2-who[data-r="${r}"] button`); else { await a.hit(q[0], q[1]); await sleep(250); await a.shot(OUT + "8-kick.png"); await hit(a, `.r2-who[data-r="${r}"] button`); }
    await a.until("MJ.NET.around()[" + r + "].kind==='open'", "空出來", 5000); await sleep(1200); await a.shot(OUT + "8-gone.png"); ok(true, "移除電腦");
    const h = await a.eval("[1,2,3].find(r=>MJ.NET.around()[r].kind==='human')"); await a.eval(`document.querySelector('.r2-who[data-r="${h}"] button').click()`); await b.until("MJ.at==='lobby'", "被移出去回大廳", 5000); ok(await b.eval("document.getElementById('lbErr').textContent"), "被移走的回大廳，看到：" + await b.eval("document.getElementById('lbErr').textContent")); ok(await b.eval("!document.querySelector('.r2')&&!document.body.classList.contains('r2on')&&!!document.querySelector('#room #chBar')&&!!document.querySelector('.rm-sheet #chRoom')"), "3D 房間拆乾淨、聊天的節點還回去了"); await b.shot(OUT + "8-lobby-b.png");
  });
  await step("回來、房主走", async () => {
    await b.go(TABLE + `&room=${code}`); await b.until("document.querySelector('.r2')", "回到房間", 30000); ok(await b.eval("MJ.NET.room.seats[MJ.NET.seat()].ch===MJ.wish"), "回來坐的是 " + await b.eval("MJ.NET.room.seats[MJ.NET.seat()].ch+' 想要 '+MJ.wish"));
    await hit(a, ".r2-t[data-t=leave]"); await a.until("MJ.at==='lobby'", "離開", 5000); await b.until("!document.querySelector('.r2 [data-k=go]').hidden", "變成房主", 40000); await sleep(1500); await b.shot(OUT + "9-host-b.png"); ok(true, "房主走了：朋友變房主，有開始");
    await a.go(TABLE + `&room=${code}`); await a.until("document.querySelector('.r2')", "回來當客人", 30000); await sleep(2500); await a.shot(OUT + "9-guest-a.png"); ok(await a.eval("document.querySelector('.r2 [data-k=go]').hidden"), "回來的人不是房主");
  });
  await step("斷線", async () => {
    await a.page.cdp("Network.emulateNetworkConditions", { offline: true, latency: 0, downloadThroughput: 0, uploadThroughput: 0 }); await a.eval("dispatchEvent(new Event('offline'))"); await a.until("MJ.NET.lost", "知道斷線", 40000).catch(() => {}); await sleep(700); await a.shot(OUT + "10-lost-a.png"); ok(await a.eval("document.querySelector('.r2-msg').textContent") === "連不上，重連中", "斷線：" + await a.eval("document.querySelector('.r2-msg').textContent"));
    await a.page.cdp("Network.emulateNetworkConditions", { offline: false, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }); await a.eval("dispatchEvent(new Event('online'))"); await a.until("!MJ.NET.lost&&document.querySelector('.r2-msg').hidden", "接回來", 40000); ok(true, "接回來，那句話不見了");
  });
  await step("開始（有空位）", async () => {
    a.news(); b.news(); await hit(b, ".r2 [data-k=go]"); await Promise.all([a, b].map((p) => p.until("MJ.at==='table'", "上桌", 15000))); await sleep(5000); await a.shot(OUT + "11-table-a.png"); await b.shot(OUT + "11-table-b.png"); ok(await a.eval("!document.querySelector('.r2')&&MJ.NET.room.seats.every(s=>s.kind!=='open')"), "兩邊都上桌，空位補電腦");
    // 直拿右下角擠三樣東西：我的名牌（跟在計台牌右邊）、聊天字幕、聊天鈕。計台牌點開（或聽牌）那一塊往右長，不准蓋住聊天鈕
    const corner = "(()=>{const r=q=>document.querySelector(q).getBoundingClientRect(),n=r('.ta-b'),l=r('.talk .lines'),k=r('.talk button'),t=document.elementFromPoint((k.left+k.right)/2,(k.top+k.bottom)/2);return {gap:l.width?Math.round(l.left-n.right):null,hit:!!t&&!!t.closest('.talk button')}})()"; type C = { gap: number | null; hit: boolean };
    // 抓位還在演的時候沒有計台牌，左下角是「跳過」：等牌發下來才量
    await Promise.all([a, b].map(async (p) => { await skip(p); await p.until("MJ.G&&MJ.G.p[0].hand.length>=16", "拿到牌", 40000); })); await sleep(2500); await b.shot(OUT + "11-hand-b.png");
    let c = await b.eval(corner) as C; ok(c.gap !== null && c.gap >= 0 && c.hit, `手機牌桌：聊天字幕沒有壓到自己的名字（隔 ${c.gap}）`); await hit(b, ".ta-c"); await sleep(400); c = await b.eval(corner) as C; ok(c.hit && c.gap === null, "手機牌桌：計台牌展開時聊天鈕還按得到，字幕先收著"); await b.shot(OUT + "11-table-b-open.png"); await hit(b, ".ta-c"); await sleep(300);
    await a.until("MJ.G&&MJ.G.p[0].hand.length>=16", "拿到牌", 40000); ok(true, "牌發下來了");
  });
  // 手機打字打到一半可以吃碰胡：那幾個字要站在鍵盤上面、按得到。iPhone 的鍵盤只縮 visualViewport，頁面自己不會變矮，所以照著假裝一個
  if (SZ[Deno.env.get("B") ?? "ph"].mobile) await step("打字的時候輪到我吃碰", async () => {
    const kb = await b.eval("innerHeight>innerWidth?336:210"), LOOK = `(()=>{const V=window.visualViewport,y1=V.offsetTop+V.height;return [...document.querySelectorAll('.ak button, #act button')].filter(e=>e.getClientRects().length&&getComputedStyle(e).visibility!=='hidden').map(e=>{const r=e.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2,t=document.elementFromPoint(x,y);return {n:e.getAttribute('aria-label')||e.textContent.trim(),ink:!!e.closest('.ak'),y:Math.round(y),ok:y>V.offsetTop&&y<y1&&!!t&&(t===e||e.contains(t))}})})()`;
    await b.eval(`(()=>{const V=window.visualViewport;let on=false;Object.defineProperty(V,'height',{configurable:true,get:()=>innerHeight-(on?${kb}:0)});Object.defineProperty(V,'offsetTop',{configurable:true,get:()=>0});window.__kb=v=>{on=v;V.dispatchEvent(new Event('resize'))}})()`);
    await b.eval("document.querySelector('.talk button').click()"); await b.until("document.activeElement.tagName==='INPUT'", "手機在打字", 5000); await b.type("等我一下"); await b.eval("__kb(true)"); await sleep(400);
    type T = { n: string; ink: boolean; y: number; ok: boolean }; let up: T[] | null = null, shut: T[] = [];
    // 兩個人一直丟剛摸的那張，等到手機真的被問
    for (const t0 = Date.now(); Date.now() - t0 < 120000 && !up; await sleep(60)) for (const p of [a, b]) {
      const m = await p.eval("MJ.G&&MJ.G.phase==='over'?'over':MJ.mine?MJ.mine.own?'own':'claim':''"); if (m === "own") await p.eval("(()=>{const q=MJ.G.p[0];MJ.toss(q.drew??q.hand[q.hand.length-1])})()"); else if (m === "over") await p.eval("(()=>{const e=document.querySelector('#res:not([hidden]) .big');if(e&&!e.disabled)e.click()})()");
      else if (m === "claim" && p === a) await a.eval("MJ.press('過')"); else if (m === "claim") { await sleep(120); up = await b.eval(LOOK); await b.shot(OUT + "11-typing-claim.png"); await b.eval("__kb(false);MJ.CHAT.closePad()"); await sleep(250); shut = await b.eval("MJ.mine&&!MJ.mine.own?" + LOOK + ":[]"); await b.shot(OUT + "11-typing-shut.png"); await b.eval("MJ.mine&&!MJ.mine.own&&MJ.press('過')"); }
    }
    ok(up && up.length > 1 && up.every((x) => x.ok), "打字的時候可以吃碰：每一個字都在鍵盤上面、按得到 " + JSON.stringify(up?.map((x) => [x.n, x.y, x.ok]))); ok(shut.length > 1 && shut.every((x) => x.ink && x.ok), "收起鍵盤：毛筆字回到牌桌上 " + JSON.stringify(shut.map((x) => [x.n, x.ink, x.ok])));
  });
  await step("打到一半離開、再開一桌", async () => {
    await b.eval("document.getElementById('back').click();[...document.querySelectorAll('#dlgB button')].find(x=>x.textContent==='離開').click()"); await b.until("MJ.at==='lobby'", "回大廳", 8000); await b.eval("document.getElementById('lbHost').click()"); await b.until("MJ.NET.code&&document.querySelector('.r2')", "又開一桌", 20000); await sleep(3500); await b.shot(OUT + "12-again-b.png");
    ok(await b.eval("MJ.NET.code") !== code && !(await b.eval("document.querySelector('.r2 [data-k=go]').hidden")), "從牌桌離開、沒有重新整理就再開一桌：桌邊的房間照樣出來"); await hit(b, ".r2 [data-k=go]"); await b.until("MJ.at==='table'", "又上桌", 15000); await skip(b); await b.until("MJ.G&&MJ.G.p[0].hand.length>=16", "又上桌", 20000); ok(true, "再開的那一桌也打得了");
  });
  for (const p of [a, b]) { const l = p.news(); console.log(p.name, "紀錄：", l.slice(0, 8).join("\n   ") || "無"); }
    await a.close(); await b.close(); await net.stop().catch(() => {});
}

async function back() {
  const step = async (t: string, p: Player, f: () => Promise<void>) => { try { await f(); } catch (e) { ok(false, t + "：" + (e as Error).message.slice(0, 300)); await p.shot(OUT + "bad.png").catch(() => {}); } };
  const net = await startNet({ speed: 4, seed: 5, extra: SWAP }), old = await startNet({ speed: 4, seed: 6, tamper: [["R.seats[i].ch = ok ? want as string : drawCast(R, i);", "delete R.seats[i].ch;"], ["ch: isCast(ch) ? ch : drawCast(R), ...(auto", "...(auto"], ["R.seats.forEach((s, k) => { if (k !== i && s.kind === \"ai\" && s.ch === R.seats[i].ch) s.ch = drawCast(R, k); });", ""], ["if (!isCast(x.ch)) setCast(S.R, i, null);", ""]] });
  const a = await Player.open(net.base, { uid: "1", name: "阿甲", w: 1440, h: 900 }), b = await Player.open(net.base, { uid: "2", name: "小乙", w: 393, h: 852, dpr: 2, mobile: true });
  await step("素材拿不到", a, async () => {
    await a.go("/mahjong/?ppl=/__none/&open=1"); await a.until("MJ.at==='room'", "房間", 40000); await a.until("!MJ.SHOW.kits.includes('room')&&getComputedStyle(document.getElementById('room')).visibility==='visible'", "退回原本的房間", 30000); await sleep(500); await a.shot(OUT + "none-room.png"); ok(!(await a.eval("document.querySelector('.r2')")), "素材拿不到：原本的房間頁");
    await a.press("放一個 AI", "#room").catch(async () => { await a.eval("document.querySelector('#room [data-do=ai]').click()"); }); await a.until("MJ.NET.room.seats.some(s=>s.kind==='ai')", "放電腦", 5000); await a.press("開始", "#room"); await a.until("MJ.at==='table'", "上桌", 15000); await skip(a); await a.until("MJ.G&&MJ.G.p[0].hand.length>=16", "上桌", 20000); ok(true, "退回的房間照樣開得了");
    await a.eval("MJ.NET.leave()"); await a.go("/mahjong/?ppl=/__none/"); await a.until("window.MJ&&MJ.at", "大廳", 30000); if (await a.eval("MJ.at") !== "lobby") await a.eval("0"); await a.eval("document.getElementById('lbSolo').click()"); await a.until("MJ.at==='start'&&!MJ.SHOW.kits.includes('start')&&getComputedStyle(document.getElementById('start')).visibility==='visible'", "退回原本的開場", 30000); await a.shot(OUT + "none-start.png"); ok(true, "素材拿不到：原本的開場頁"); console.log(a.news().slice(0, 5).join("\n"));
  });
  await step("舊函式", a, async () => {
    const base = a.base; a.base = old.base; await a.go(TABLE + "&open=1"); await a.until("MJ.at==='room'", "房間", 40000); await a.until("getComputedStyle(document.getElementById('room')).visibility==='visible'&&!MJ.SHOW.kits.includes('room')", "舊函式退回原本的房間", 20000); ok(await a.eval("!MJ.NET.room.seats[0].ch"), "舊的伺服器沒有角色：原本的房間頁"); await a.press("開始", "#room"); await a.until("MJ.at==='table'", "上桌", 15000); await skip(a); await a.until("MJ.G&&MJ.G.p[0].hand.length>=16", "上桌", 20000); ok(true, "舊函式照樣開得了"); await a.eval("MJ.NET.leave()"); a.base = base; console.log(a.news().slice(0, 5).join("\n"));
  });
  await step("存檔", a, async () => {
    await a.go(TABLE); await a.until("window.MJ&&MJ.at", "大廳", 30000); await a.eval("MJ.at==='start'||document.getElementById('lbSolo').click()"); await a.until("document.querySelector('.r2 [data-k=go]')", "開場", 20000); await sleep(1500); const cast = await a.eval("(document.querySelector('.r2 [data-k=go]').click(),0)"); await a.until("MJ.at==='table'", "上桌", 15000); await skip(a); await a.until("localStorage.getItem('mj.save')", "上桌", 20000); await a.until("MJ.mine", "輪到我", 60000); const who = await a.eval("MJ.cast.join()");
    await a.eval("document.getElementById('back').click()"); await a.until("MJ.at==='lobby'", "回大廳", 5000); await a.eval("document.getElementById('lbSolo').click()"); await a.until("document.querySelector('.r2')", "開場", 20000); await sleep(3000); await a.shot(OUT + "resume.png"); ok(await a.eval("document.querySelector('.r2 [data-k=go]').getAttribute('aria-label')") === "繼續" && await a.eval("document.querySelector('.r2 [data-k=sw]').hidden"), "有打到一半的：繼續、不能換角色");
    await a.eval("document.querySelector('.r2 [data-k=go]').click()"); await a.until("MJ.at==='table'&&MJ.mine", "回到牌桌", 30000); ok(await a.eval("MJ.cast.join()") === who, "坐著的還是那四位"); await sleep(1500); await a.shot(OUT + "resumed-table.png");
    await a.eval("document.getElementById('back').click()"); await a.until("MJ.at==='lobby'", "回大廳", 5000); await a.eval("document.getElementById('lbSolo').click()"); await a.until("document.querySelector('.r2')", "開場", 20000); await sleep(1200); await a.eval("document.querySelector('.r2 [data-k=rule]').click()"); await sleep(300); await a.shot(OUT + "again-ask.png"); await a.eval("[...document.querySelectorAll('#dlgB button')].find(x=>x.textContent==='重新開始').click()"); await sleep(1500); await a.shot(OUT + "again.png"); ok(await a.eval("document.querySelector('.r2 [data-k=go]').getAttribute('aria-label')") === "開始" && !(await a.eval("document.querySelector('.r2 [data-k=sw]').hidden")), "重新開始：換回開始、可以換角色");
    await a.eval("document.querySelector('.r2-t[data-t=leave]').click()"); await a.until("MJ.at==='lobby'&&!document.querySelector('.r2')", "回大廳", 5000); ok(true, "回大廳，拆乾淨"); console.log(a.news().slice(0, 5).join("\n"));
  });
  await step("打字打到一半開局", b, async () => {
    await a.go(TABLE + "&open=1"); await a.until("document.querySelector('.r2')", "房間", 40000); const code = await a.eval("MJ.NET.code"); await b.go(TABLE + `&room=${code}`); await b.until("document.querySelector('.r2')", "房間", 40000); await a.until("MJ.NET.chatOn()", "朋友到了", 8000); await sleep(1200);
    await a.eval("document.querySelector('.r2-ch .ch-box input').focus()"); await a.type("打到一半"); await b.eval("document.querySelector('.r2-ch .ch-fake').click()"); await sleep(300); await b.type("我也是"); await sleep(300); await b.shot(OUT + "kb-pad.png");
    await a.eval("document.querySelector('.r2 [data-k=go]').click()"); await Promise.all([a, b].map((p) => p.until("MJ.at==='table'", "上桌", 15000))); await sleep(1500);
    ok(await a.eval("document.activeElement.tagName==='INPUT'&&document.activeElement.value") === "打到一半", "電腦：字帶到牌桌、游標還在 " + await a.eval("document.activeElement.tagName+':'+document.activeElement.value")); ok(await b.eval("document.activeElement.tagName==='INPUT'&&document.activeElement.value") === "我也是", "手機：字帶到牌桌、鍵盤還在"); await b.shot(OUT + "kb-table.png");
    await sleep(2500); ok(await b.eval("(()=>{const t=document.querySelector('.ta'),q=document.activeElement.getBoundingClientRect();if(!t||+getComputedStyle(t).opacity<.05)return true;const r=t.getBoundingClientRect();return r.right<=q.left||r.left>=q.right||r.bottom<=q.top||r.top>=q.bottom})()"), "手機在牌桌上打字：計台牌沒有蓋住打字框");
    ok(await a.eval("!!document.querySelector('.rm-sheet #chRoom')&&!!document.querySelector('#room #chBar')&&!document.querySelector('.r2')"), "聊天的節點還回去了"); console.log(a.news().concat(b.news()).slice(0, 8).join("\n"));
  });
    await a.close(); await b.close(); await net.stop().catch(() => {}); await old.stop().catch(() => {});
}

/** 每一格：桌上的牌（認得是同一張：單張的，加上等待畫面那一大副，1000 起跳；縮成零的＝沒有畫）、中間的口、四道縫、鏡頭、三張臉在畫面上的哪裡多高、蓋著的那張圖多濃 */
const REC = `(()=>{const L=window.__r=[],no=new Map(),f=raf=>{const S=MJ.TB.debug().S,c=S.camera,v=c.position.clone(),w=v.clone(),tile=[],face=[];S.scene.traverse(o=>{const g=o.geometry;if(o!==S.im&&g&&g.attributes.aFace&&o.isInstancedMesh){const m=o.instanceMatrix.array;for(let i=0;i<o.count;i++){v.set(m[i*16+12],m[i*16+13],m[i*16+14]).applyMatrix4(o.matrixWorld);tile.push([1000+i,o.visible&&!!(m[i*16+5]||m[i*16+6]||m[i*16+9]),v.x,v.y,v.z])}}else if(o!==S.im&&g&&g.attributes.aFace){let on=true;for(let p=o;p;p=p.parent)on=on&&p.visible;if(!no.has(o))no.set(o,no.size);v.setFromMatrixPosition(o.matrixWorld);tile.push([no.get(o),on,v.x,v.y,v.z])}});
S.scene.traverseVisible(o=>{if(!o.isSkinnedMesh||o.material.colorWrite===false)return;const b=o.skeleton.bones.find(b=>b.name==='Head');if(!b||face.some(x=>x.b===b))return;const e=b.matrixWorld.elements;v.set(e[12],e[13],e[14]);w.copy(v);w.y+=Math.hypot(e[4],e[5],e[6]);v.project(c);w.project(c);face.push({b,at:[v.x*50,v.y*50,(w.y-v.y)*50]})});
const e=c.matrixWorld.elements;L.push({t:performance.now(),raf:raf||performance.now(),room:!!document.querySelector('.r2'),pic:Math.max(0,...[...document.querySelectorAll('.seam')].map(n=>+getComputedStyle(n).opacity)),tile,face:face.map(x=>x.at).sort((a,b)=>a[0]-b[0]),hole:S.hole.visible?S.hole.gap:0,slot:S.slots.map(m=>m.visible?m.scale.y:0),row:S.slots.map((m,r)=>m.matrixWorld.elements[r%2?12:14]),cam:[e[12],e[13],e[14],c.fov]});requestAnimationFrame(f)};f()})()`;
/** 桌上那一大副：[半空中幾張, 疊在上面那層幾張]。砌好一排，上層十八張；還沒到齊的時候我那排有四張另外畫（房號），少四張 */
const PILE = `(()=>{const S=MJ.TB.debug().S,v=S.camera.position.clone();let fly=0,top=0;S.scene.traverse(o=>{if(o===S.im||!o.isInstancedMesh||!o.geometry.attributes.aFace)return;const m=o.instanceMatrix.array;for(let i=0;i<o.count;i++){v.set(m[i*16+12],m[i*16+13],m[i*16+14]).applyMatrix4(o.matrixWorld);if(v.y>.6)fly++;else if(Math.abs(v.y-.45)<.02)top++}});return [fly,top]})()`;
/** 最後一位剛坐下，他那排的第一張才離桌、一張都還沒到，那一格就按開始：整排都在路上，縫要等它們 */
const RUSH = `(()=>{window.__rush=0;const f=()=>{if(${PILE}[0]){__rush=performance.now();document.querySelector('.r2 [data-k=go]').click()}else requestAnimationFrame(f)};f()})()`;
type Frame = { t: number; raf: number; room: boolean; pic: number; tile: [number, boolean, number, number, number][]; face: number[][]; hole: number; slot: number[]; row: number[]; cam: number[] };

async function start() {
  const net = await startNet({ speed: 4, seed: 77, extra: SWAP }), a = await Player.open(net.base, { uid: "1", name: "阿甲", w: 1440, h: 900 }), b = await Player.open(net.base, { uid: "2", name: "小乙", w: 393, h: 852, dpr: 2, mobile: true });
  const step = async (t: string, p: Player, f: () => Promise<void>) => { try { await f(); } catch (e) { ok(false, t + "：" + (e as Error).message.slice(0, 300)); await p.shot(OUT + "bad-start.png").catch(() => {}); } };
  const GO = "document.querySelector('.r2 [data-k=go]')", up = `${GO}&&document.getElementById('hush').hidden`;
  // 看得到＝一路乘上去的透明度；按得到＝那一點最上面就是它
  const LOOK = "(()=>{const q=s=>{const e=document.querySelector(s);let o=1;for(let n=e;n&&n.nodeType===1;n=n.parentElement)o*=+getComputedStyle(n).opacity;const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {see:e.hidden||!r.width?0:o,hit:!!t&&(t===e||e.contains(t))&&getComputedStyle(e).pointerEvents!=='none',say:e.textContent}};return {leave:q('.r2-t[data-t=leave]'),msg:q('.r2-msg'),go:q('.r2 [data-k=go]')}})()";
  for (const [p, n] of [[a, "電腦"], [b, "手機"]] as [Player, string][]) await step("伺服器一直不回：" + n, p, async () => {
    await p.go(TABLE + "&open=1"); await p.until(up, "房間", 60000); for (const r of [1, 2, 3]) { await p.eval(`document.querySelector('.r2 [data-k=ai${r}]').click()`); await p.until(`MJ.NET.around()[${r}].kind==='ai'`, "電腦坐下", 8000); } await sleep(2500);
    const was = await p.eval(LOOK); await p.fault({ delay: 60000 }); await p.eval(GO + ".click()"); await sleep(3000); await p.shot(OUT + `13-slow-${p === a ? "mac" : "ph"}.png`);
    let s = await p.eval(LOOK); ok(was.go.see > .9 && s.msg.say === "連線中" && s.msg.see > .9, `${n}，按開始三秒還沒回：說「連線中」（${s.msg.say || "沒有字"} ${s.msg.see}）`); ok(s.leave.see > .9 && s.leave.hit, `${n}，離開房間看得到、按得到（${s.leave.see} ${s.leave.hit}）`);
    await p.until("!document.querySelector('.r2').classList.contains('off')", "等不到就回來", 9000); await sleep(1500); await p.shot(OUT + `13-back-${p === a ? "mac" : "ph"}.png`); s = await p.eval(LOOK);
    ok(s.go.hit && !(await p.eval(GO + ".hidden||" + GO + ".getAttribute('aria-disabled')==='true'||MJ.TB.debug().S.hole.visible")) && s.msg.say !== "連線中", `${n}，八秒沒回：「開始」又按得到，口關著，換一句話（${s.msg.say}）`);
  });
  // 十八張臉（換角色那一排）在背後做，一張要量一次頭在哪（room_board.js 的 headOf，九十六見方那張畫布）。從等待的畫面出來算，最早三秒半才輪到，所以一出來就按一定排在它前面。
  // 四個人都坐好了再重新進來：牌早就砌好、沒有東西在動，它才會挑這時候做（還有散牌在滑的時候它本來就會等）
  await step("剛坐下就按", b, async () => {
    await b.go(TABLE + "&open=1"); await b.until(up, "房間", 60000); for (const r of [1, 2, 3]) { await b.eval(`document.querySelector('.r2 [data-k=ai${r}]').click()`); await b.until(`MJ.NET.around()[${r}].kind==='ai'`, "電腦坐下", 8000); }
    await b.go(TABLE + "&room=" + await b.eval("MJ.NET.code")); await b.until(up, "房間", 60000); await b.eval("(()=>{const P=CanvasRenderingContext2D.prototype,o=P.getImageData;window.__faces=[];P.getImageData=function(...a){if(this.canvas.width===96)__faces.push(performance.now());return o.apply(this,a)}})()"); await b.fault({ delay: 60000 }); await sleep(900);
    const n0 = await b.eval<number>("(document.querySelector('.r2 [data-k=go]').click(),__faces.length)"); await b.until("document.querySelector('.r2').classList.contains('off')", "字收掉", 3000); await b.until("!document.querySelector('.r2').classList.contains('off')&&(window.__while=__faces.length,true)", "等不到就回來", 12000); const n1 = await b.eval<number>("__while");
    ok(n0 === 0 && n1 === 0, `剛坐下就按，桌子在收、在等伺服器的時候，背後沒有在做十八張臉（按之前 ${n0} 張、收的時候 ${n1 - n0} 張）`);
    await b.until("__faces.length>=18", "沒開成，接著做完", 20000).catch(() => {}); const T = await b.eval<number[]>("__faces"), gap = Math.min(...T.slice(1).map((t, i) => t - T[i])); ok(T.length >= 18 && gap >= 20, `沒開成，桌子擺回來再接著做，一次一張（${T.length} 張，最近的兩張隔 ${gap | 0} 毫秒）`);
  });
  // 牌收了大半秒才送出去，送出去之後一秒回來（來回各半秒）。「連線中」是等了一秒半才說的
  await step("一秒才回", a, async () => {
    await a.go(TABLE + "&open=1"); await a.until(up, "房間", 60000); await a.until(`${PILE}[1]===14&&!${PILE}[0]`, "自己那排砌好", 30000); await sleep(1500); await a.fault({ delay: 450 }); await a.eval(`(()=>{const r=document.querySelector('.r2'),t0=performance.now();window.__late=[];new MutationObserver(()=>{if(r.classList.contains('late'))__late.push(performance.now()-t0|0)}).observe(r,{attributes:true,attributeFilter:['class']});${GO}.click()})()`);
    await a.until("MJ.at==='table'", "上桌", 15000); const L = await a.eval<number[]>("__late"); ok(!L.length, `只有我自己，伺服器一秒才回：「連線中」沒有閃一下${L.length ? `（按下去 ${L[0]} 毫秒冒出來）` : ""}`); await a.eval("MJ.NET.leave()").catch(() => {}); await sleep(300);
  });
  // 切走的分頁一格都不畫，收桌的動畫停在半路。換頁照樣走，抄的那一張回來第一眼就看到
  for (const [who, ms] of [["連線", 150], ["一個人打", 120]] as [string, number][]) await step("收到一半切走，" + who, b, async () => {
    if (who === "連線") { await b.go(TABLE + "&open=1"); await b.until(up, "房間", 60000); for (const r of [1, 2, 3]) { await b.eval(`document.querySelector('.r2 [data-k=ai${r}]').click()`); await b.until(`MJ.NET.around()[${r}].kind==='ai'`, "電腦坐下", 8000); } }
    else { await b.go(TABLE); await b.until("window.MJ&&MJ.at==='lobby'", "大廳", 30000); await b.eval("document.getElementById('lbSolo').click()"); await b.until(up, "開場", 30000); }
    await b.until(`${PILE}[1]===72&&!${PILE}[0]`, "四排砌好", 30000); await sleep(1500);
    await b.eval(`import("/mahjong/seam.js").then(({seam:s})=>{const h=s.hold;s.hold=function(...a){if(window.__held)return h.apply(this,a);/* 抓位那邊也會叫，已經抄好的不算 */const S=MJ.TB.debug().S,v=S.camera.position.clone();let n=0;S.scene.traverseVisible(o=>{const g=o.geometry;if(o===S.im||!g||!g.attributes.aFace)return;if(o.isInstancedMesh){const m=o.instanceMatrix.array;for(let i=0;i<o.count;i++)if(m[i*16+5]||m[i*16+6]||m[i*16+9]){v.set(m[i*16+12],m[i*16+13],m[i*16+14]).applyMatrix4(o.matrixWorld);if(v.y>-.02)n++}}else{v.setFromMatrixPosition(o.matrixWorld);if(v.y>-.02)n++}});window.__held={n,hole:S.hole.visible?S.hole.gap:0,slot:Math.max(...S.slots.map(x=>x.visible?x.scale.y:0)),hid:document.hidden};return h.apply(this,a)}})`);
    await b.eval(GO + ".click()"); await sleep(ms); const back = await b.page.away(); await sleep(4000); await back(); await b.until("window.__held&&MJ.at==='table'", "上桌", 15000); const h = await b.eval("__held");
    ok(h.hid && !h.n && h.hole > .95 && !h.slot, `${who}，收到一半切走：抄下來的那一格桌上是空的、縫關好了、口開到底（${h.hid ? "" : "抄的時候已經回來了，"}剩 ${h.n} 張、縫 ${h.slot.toFixed(2)}、口 ${h.hole.toFixed(2)}）`);
    ok(await b.until("document.querySelector('.gr-skip')&&!document.querySelector('.seam')||MJ.G&&MJ.G.p[0].hand.length>=16", "接著開打", 15000).then(() => true, () => false), `${who}，回來照樣接著開打`); if (who === "連線") await b.eval("MJ.NET.leave()").catch(() => {}); else { await b.eval("document.getElementById('back').click()"); await b.until("MJ.at==='lobby'", "回大廳", 5000); await b.eval("localStorage.removeItem('mj.save')"); } await sleep(300);
  });
  // 收一次桌子。牌只會往下：從桌布底下冒出來、在桌面上憑空不見都是跳。人越少，還散著的越多、走得越遠
  for (const [who, ai] of [["到齊", [1, 2, 3]], ["還在砌牌就按", [1, 2, 3]], ["只有兩個人", [2]], ["只有我自己", []]] as [string, number[]][]) await step("收桌，" + who, a, async () => {
    const rush = who === "還在砌牌就按";
    let L: Frame[] = [], at = 0, open = 0, t0 = 0;
    /* 機器忙的時候一趟只畫得到幾格，看不出東西：重新開一桌再收一次。有一格停了一百毫秒也一樣：牌在那一格裡從桌面走到底下、縫也關了，看起來像穿過桌布。最後一次就照那一次的算，不夠還是紅的 */ const torn = () => L.some((f, i) => i > at && f.t - L[i - 1].t > 100); for (let go = 0; go < 5 && (L.length - at <= 10 || open <= 3 || torn()); go++) {
    if (go) { await a.eval("MJ.NET.leave()").catch(() => {}); await sleep(1500); }
    await a.go(`${TABLE}&open=1`); await a.until(up, "房間", 60000);
    const sit = async (r: number) => { await a.eval(`document.querySelector('.r2 [data-k=ai${r}]').click()`); await a.until(`MJ.NET.around()[${r}].kind==='ai'`, "電腦坐下", 8000); };
    /* 砌完、往內推完了才算擺好：看牌，不數秒，機器忙的時候三秒半還在砌 */ const set = async (n: number) => { for (let t = 0, i = 0; t < 3; i++) { const [fly, top] = await a.eval<number[]>(PILE); t = !fly && top === n * 18 - (n < 4 ? 4 : 0) ? t + 1 : 0; if (i > 100) throw new Error(`等不到牌砌好（半空 ${fly} 張、上層 ${top} 張）`); await sleep(400); } };
    for (const r of rush ? ai.slice(0, -1) : ai) await sit(r); await set(1 + ai.length - +rush); await a.eval(REC);
    if (rush) { await a.eval(RUSH); await sit(ai.at(-1)!); await a.until("__rush", "他開始砌牌", 9000); t0 = await a.eval<number>("__rush"); } else { await sleep(200); t0 = await a.eval<number>("performance.now()"); await a.eval(GO + ".click()"); } await a.until("MJ.at==='table'", "上桌", 15000); await sleep(300);
    L = (await a.eval<Frame[]>("__r")).filter((f) => f.room && f.pic < .01); at = L.findIndex((f) => f.t > t0); open = L.filter((f) => f.hole > 0).length; }
    const low = new Map<number, number>(), rise = new Set<number>(), pop = new Set<number>(), through = new Set<number>(); let hung = 0, few = 0;
    for (const [i, f] of L.entries()) if (i > at) {
      const was = new Map(L[i - 1].tile.map((x) => [x[0], x])), now = new Map(f.tile.map((x) => [x[0], x])), pair = new Map<number, number>();
      /* 房號那四張翻回牆上的時候，單張的收掉、換那一大副裡的同一格畫：同一格裡收掉幾張就要接幾張，照左右的順序一張對一張（四張會一起平移，找最近的會錯開一張）。
         掉格的時候兩張差一格的路：翻得最快的時候一毫秒走 .011（1.2 個單位、340 毫秒、兩層緩動），照動畫自己的鐘算那一格多長：這支記錄比動畫早跑，記到的是上一格的鐘擺出來的樣子 */
      const gap = .3 + .011 * (L[i - 1].raf - (L[i - 2] ?? L[i - 1]).raf), left = L[i - 1].tile.filter((q) => q[0] < 1000 && q[1] && !now.get(q[0])?.[1]).sort((a, b) => a[2] - b[2]), come = f.tile.filter((q) => q[0] >= 1000 && q[1] && !was.get(q[0])?.[1]).sort((a, b) => a[2] - b[2]);
      if (left.length === come.length) left.forEach((q, n) => { const c = come[n]; if (Math.hypot(c[2] - q[2], c[3] - q[3], c[4] - q[4]) < gap) pair.set(q[0], c[0]).set(c[0], q[0]); });
      for (const [k, on, x, y, z] of f.tile) {
        const own = was.get(k), o = on && !own?.[1] && pair.has(k) ? was.get(pair.get(k)!) : own, m = low.get(k) ?? 9; if (on) low.set(k, Math.min(m, y));
        if (on && !o?.[1] || on && m < -.1 && y > m + .1) rise.add(k); if (!on && o?.[1] && o[3] > -.3 && !pair.has(k)) pop.add(k);
        /* 穿過桌面的那一格，那個地方要有開著的縫：桌布是實心的 */ if (on && o && o[1] && o[3] > 0 && y <= 0) { few++; if (!f.row.some((c, r) => Math.abs((r % 2 ? x : z) - c) < .3 && Math.max(f.slot[r], L[i - 1].slot[r]) >= .6)) through.add(k); }
      }
      if (f.hole > 0) hung = Math.max(hung, f.tile.filter((x) => x[1] && x[3] > -.05 && Math.hypot(x[2], x[4]) < 3.4).length);
    }
    ok(L.length - at > 10 && few === 144 && !rise.size, `${who}，按了開始，沒有牌從桌子底下又冒出來（${rise.size} 張，看了 ${L.length - at} 格，下去了 ${few} 張）`); ok(!pop.size, `${who}，沒有牌在桌面上憑空不見（${pop.size} 張）`); ok(!through.size, `${who}，每一張都是從開著的長口下去的（${through.size} 張穿過桌布）`);
    const both = L.filter((f) => f.hole > 0 && Math.max(...f.slot) > .01).length; ok(open > 3 && !both, `${who}，長口都關好了，中間那個口才開（疊著 ${both} 格，口開著 ${open} 格）`); ok(!hung, `${who}，口開的時候上面一張牌都沒有（${hung} 張）`);
    /* 1600＝game.js 等收桌最多等多久：超過就不等了，桌上還有牌就換頁 */ const took = L.at(-1)!.t - t0; ok(took < 1600, `${who}，收完就換頁，沒有等到不耐煩（按下去 ${took | 0} 毫秒）`);
    await a.eval("MJ.NET.leave()").catch(() => {}); await sleep(300);
  });
  for (const [p, who] of [[b, "手機"], [a, "電腦"]] as [Player, string][]) await step("繼續，" + who, p, async () => {
    const solo = "document.getElementById('lbSolo').click()"; await p.go(TABLE); await p.until("window.MJ&&MJ.at", "大廳", 30000); await p.eval("MJ.NET.leave()"); await p.go(TABLE); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 30000); await p.eval(solo); await p.until(up, "開場", 30000); await sleep(800); await p.eval(GO + ".click()"); await p.until("MJ.at==='table'", "上桌", 15000); await skip(p); await p.until("MJ.mine", "輪到我", 60000);
    let L: Frame[] = [], x!: Frame, gap = 1e9;
    /* 換頁前最後畫到的那一格，離換頁超過五格就不是「換頁前」：機器卡住的時候鏡頭是在那一段裡走完的。回大廳再按一次，最後一次照那一次的算 */ for (let go = 0; go < 4 && gap > 90; go++) {
    await p.eval("document.getElementById('back').click()"); await p.until("MJ.at==='lobby'", "回大廳", 5000); await sleep(400); await p.eval(solo); await p.until(up, "開場", 30000); await sleep(3500); if (!go) ok(await p.eval(GO + ".getAttribute('aria-label')") === "繼續", who + "，有打到一半的：繼續"); await p.eval(REC); await sleep(200); await p.eval(GO + ".click()"); await p.until("MJ.at==='table'&&!document.querySelector('.seam')", "回到牌桌", 15000); await sleep(900); await p.shot(OUT + `14-resumed-${p === a ? "mac" : "ph"}.png`);
    L = await p.eval<Frame[]>("__r"); const i = L.findLastIndex((f) => f.room && f.pic < .01); x = L[i]; gap = (L[i + 1]?.t ?? 1e9) - x.t; }
    const z = L.at(-1)!, far = Math.hypot(...[0, 1, 2].map((i) => x.cam[i] - z.cam[i])), off = Math.max(...z.face.map((u) => Math.min(...x.face.map((w) => Math.max(...u.map((v, j) => Math.abs(v - w[j])))))));
    ok(far < .3 && Math.abs(x.cam[3] - z.cam[3]) < .5, `${who}，按繼續，換頁前鏡頭已經站在牌局的位置（差 ${far.toFixed(2)}、廣度差 ${Math.abs(x.cam[3] - z.cam[3]).toFixed(1)}）`); ok(x.face.length === 3 && z.face.length === 3 && off < 1.5, `${who}，三個人也在同一個地方、一樣大（最多差畫面的 ${off.toFixed(1)}%）`);
  });
  for (const p of [a, b]) { const l = p.news(); console.log("紀錄：", l.slice(0, 8).join("\n   ") || "無"); }
  await a.close(); await b.close(); await net.stop().catch(() => {});
}

// ---- 等待畫面的字有沒有碰到東西 ----
type P = [number, number][];
/** 每條邊的方向各量一次，縫最大的那個方向說了算：兩塊隔多遠，疊到是負的 */
const apart = (a: P, b: P) => { let g = -1e9; for (const L of [a, b]) for (let i = 0; i < L.length; i++) { const p = L[i], q = L[(i + 1) % L.length], l = Math.hypot(q[0] - p[0], q[1] - p[1]); if (!l) continue; const nx = (p[1] - q[1]) / l, ny = (q[0] - p[0]) / l, s = (M: P) => { let x = 1e9, y = -1e9; for (const [u, v] of M) { const d = u * nx + v * ny; x = Math.min(x, d); y = Math.max(y, d); } return [x, y]; }, [a0, a1] = s(a), [b0, b1] = s(b); g = Math.max(g, a0 - b1, b0 - a1); } return g; };
/** __wait.look() 量回來的那一格：哪個字離什麼太近。字量的是畫布上真的有墨的地方，不是 room_fit.js 自己算的框 */
// deno-lint-ignore no-explicit-any
function touch(o: any, keep = 2) {
  const L: string[] = [];
  for (const [i, w] of o.words.entries()) {
    const say = (k: string, d: number) => { if (d < keep) L.push(`${w.k}↔${k} ${d.toFixed(1)}`); }, x = w.p.map((q: number[]) => q[0]), y = w.p.map((q: number[]) => q[1]), box = [Math.min(...x), Math.min(...y), Math.max(...x), Math.max(...y)], dots = (l: number[]) => { let m = 1e9; for (let i = 0; i < l.length; i += 2) if (l[i] > box[0] - 12 && l[i] < box[2] + 12 && l[i + 1] > box[1] - 12 && l[i + 1] < box[3] + 12) m = Math.min(m, apart(w.p, [[l[i], l[i + 1]]])); return m; }, all = (l: P[]) => l.reduce((m, q) => Math.min(m, apart(w.p, q)), 1e9);
    say("人", dots(o.folk)); say("金線", dots(o.line)); say("牌", all(o.tiles)); say("房號", all(o.code)); for (const q of o.paper) say(q.k, apart(w.p, q.p)); for (const v of o.words.slice(i + 1)) if (apart(w.p, v.p) < 0) say("字「" + v.k + "」", -1);
    say("畫面的邊", Math.min(box[0], box[1], o.W - box[2], o.H - box[3]));
  }
  return L;
}
async function fit() {
  const NINE: [string, number, number, number][] = [["橫拿", 844, 390, 2], ["橫拿矮", 844, 340, 2], ["橫拿小", 667, 375, 2], ["橫拿大", 932, 430, 2], ["直拿", 393, 852, 2], ["直拿小", 375, 667, 2], ["電腦", 1440, 900, 1], ["很寬", 2560, 1080, 1], ["很寬很大", 3440, 1440, 1]];
  const SIDE: typeof NINE = [["1116", 1116, 720, 1], ["1276", 1276, 900, 1], ["1280", 1280, 720, 1], ["1348", 1348, 860, 1], ["1512", 1512, 860, 1], ["1728", 1728, 1000, 1]], FOUR = [0, 2, 4, 6].map((i) => NINE[i]), FIVE = [0, 1, 2, 4, 6].map((i) => NINE[i]);      // SIDE＝立燈站的那一邊最容易被切到的幾種寬
  const NAMES: Record<string, string[]> = { 平常: ["Peggy", "Mo", "Gregory"], 長英文: ["Christabella", "Wilhelmmmmme", "Bartholomeus"], 長中文: ["歐陽上官諸葛", "東方不敗教主", "司馬相如先生"] };
  const p = await Page.start({ w: 844, h: 390, extra: { "/mahjong/show_start.js": "../scripts/_mjwait.js", ...SWAP } } as Parameters<typeof Page.start>[0]);
  /* 真的又畫了兩格。跑到一半電腦的螢幕熄掉，這個分頁會變成 hidden、一格都不畫，量到的全是舊的那一張：講清楚再停，不要一直等 */
  const drawn = async () => { const why = await p.eval<string>("new Promise(r=>{requestAnimationFrame(()=>requestAnimationFrame(()=>r('')));setTimeout(()=>r(document.visibilityState),15000)})"); if (why) throw new Error(`十五秒沒有畫出兩格（分頁是 ${why}；hidden 多半是螢幕熄了）：這一趟不算，重跑`); };
  /* 換了大小，等桌子也知道了才算換好。只照時間等的話，機器忙到整秒沒有畫格子，量到的是上一個大小的字 */
  const size = async ([t, W, H, d]: typeof NINE[number]) => { await p.size(W, H, d, H < 520 || W < H); await sleep(700); if (!await p.eval("!!(window.__wait&&__wait.on)")) return; await p.until(`(()=>{const S=__wait.K.S,c=S.canvas.parentNode;return innerWidth===${W}&&S.boxW===c.clientWidth&&S.boxH===c.clientHeight})()`, `${t}：桌子換成新的大小`, 15000); await drawn(); };
  const open = async (z: typeof NINE[number]) => { await size(z); await p.go("/mahjong/?ppl=/__ppl/&z=" + z[0]); await sleep(300); await p.until("window.MJ&&document.getElementById('lobby')&&!document.getElementById('lobby').hidden", "大廳", 30000); await p.eval("document.getElementById('lbSolo').click()"); await p.until("window.__wait&&__wait.on", "假房間", 20000); await sleep(1200); };
  // deno-lint-ignore no-explicit-any
  const look = async (): Promise<any> => { const o = await p.eval<any>("__wait.look()"); if (o.words.length < 4 || !o.line.length || !o.start.boxes.length) throw new Error("場景裡找不到字、金線或「開始」，量不到東西"); return o; };
  /* 牌疊好、人坐定了才量：機器忙的時候疊得比較慢，照時間等會量到飛在半路上的牌；隔幾秒還會有人伸手洗一下牌。回停下來的那一刻量到的 */
  const still = async (t: string) => { let a: number[] = [], far = 0, at = ""; for (let i = 0; i < 40; i++) { const o = await look(), b: number[] = [...o.tiles, ...o.code, ...o.words.map((w: { p: P }) => w.p)].flat(2); far = a.length === b.length ? 0 : 1e9; b.forEach((v, k) => { const d = Math.abs(v - a[k]); if (d > far) { far = d; at = `${b[k & ~1].toFixed(0)},${b[k | 1].toFixed(0)}`; } }); if (far < .2) return o; a = b; await sleep(300); await drawn() /* 沒有畫就量兩次，當然一模一樣 */; } throw new Error(`${t}：桌上一直停不下來（散牌互相推來推去的話，手機也一直在算），${at} 還在動 ${far.toFixed(1)} 點`); };
  const room = async (n: number, who = "平常", more = "") => { await p.eval(`Object.assign(__wait.st,${JSON.stringify({ n, talk: more === "聊天", away: more === "離線", names: NAMES[who], me: who === "平常" ? "我自己" : NAMES[who][0] })});__wait.fresh()`); await p.until("__wait.on", "擺好", 20000); await sleep(1600); await still(`${n} 人 ${who}${more}`); };
  const some = (L: string[]) => (L.length ? `有 ${L.length} 處：` : "") + L.slice(0, 6).join("；");
  try {
    await open(NINE[0]);
    if (PART !== "go") {
      const hits: string[] = [], small: string[] = [], lamps: string[] = [], split: string[] = [], off: string[] = [], taps: string[] = []; let seen = 0;
      // deno-lint-ignore no-explicit-any
      const lamp = (t: string, o: any) => { for (const [k, v] of Object.entries(o.lamps as Record<string, number>)) if (v > 0) lamps.push(`${t} ${k}切掉 ${v.toFixed(0)} 點`); };
      /* 最擠的時候：開著聊天的夾板（兩個人的時候右邊那句「放一個 AI」就在它旁邊）、名字長、名字後面還要寫「離線」 */
      for (const [n, who, list, more] of [[1, "平常", NINE, ""], [3, "平常", NINE, ""], [4, "平常", NINE, ""], [2, "平常", FIVE, "聊天"], [4, "平常", FIVE, "聊天"], [2, "長英文", FIVE, "聊天"], [3, "長英文", FIVE, "聊天"], [4, "長英文", FIVE, "聊天"], [4, "長中文", FIVE, "離線"]] as [number, string, typeof NINE, string][]) {
        await size(list[0]); await room(n, who, more);
        for (const z of list) {
          const t = `${z[0]} ${n} 人${who === "平常" ? "" : " " + who}${more}`; await size(z); const o = await still(t); seen++; lamp(t, o);
          for (const x of touch(o)) hits.push(t + " " + x);
          for (const x of o.words) if (x.em && x.em < 11.9) small.push(`${t} ${x.k} ${x.em.toFixed(1)}`);
          /* 「分享連結」夾在房號、「開始」、畫面的底中間：按在字的哪裡都要是它，看得到的地方至少 28 高 */
          for (const x of o.words.filter((x: { k: string }) => x.k === "分享連結")) { const X = x.p.map((q: number[]) => q[0]), Y = x.p.map((q: number[]) => q[1]), r = await p.eval<{ miss: string[]; h: number } | null>(`(()=>{const e=document.querySelector('.r2 [data-k=share]');if(!e||e.hidden)return null;const b=e.getBoundingClientRect(),m=new Set();for(const u of [.03,.25,.5,.75,.97])for(const v of [.05,.5,.95]){const t=document.elementFromPoint(${Math.min(...X)}+u*${Math.max(...X) - Math.min(...X)},${Math.min(...Y)}+v*${Math.max(...Y) - Math.min(...Y)});if(t!==e)m.add(t&&(t.dataset.k||t.className)||"外面")}return {miss:[...m],h:Math.min(b.bottom,innerHeight)-Math.max(0,b.top)}})()`); if (r && (r.miss.length || r.h < 28)) taps.push(`${t} ${r.miss.length ? "按到 " + r.miss.join("、") : "只有 " + r.h.toFixed(0) + " 高"}`); }
          /* 橫的：對面那位坐在桌子的中線上，他的名字也要在（長名字可以讓開散牌） */
          if (who === "平常" && z[1] > z[2]) for (const x of o.words.filter((x: { k: string }) => x.k === "對面")) { const d = (x.p[0][0] + x.p[1][0]) / 2 - o.mid; if (Math.abs(d) > x.em * .6) off.push(`${t} ${d.toFixed(0)} 點`); }
          /* 直的：三家排在對面，名字要在他自己那雙手的正下方，飄開一個字就像是印在兩個人中間。手＝那一格裡、名字上面四十點以內的皮膚 */
          if (who === "平常" && z[1] < z[2]) for (const [i, k] of ["左", "對面", "右"].entries()) { const x = o.words.find((x: { k: string }) => x.k === k), y = Math.min(...x.p.map((q: number[]) => q[1])), h: number[] = []; for (let j = 0; j < o.folk.length; j += 2) if (Math.floor(o.folk[j] / z[1] * 3) === i && o.folk[j + 1] > y - 40 && o.folk[j + 1] < y + 10) h.push(o.folk[j]); if (!h.length) { if (n === 4) off.push(`${t} ${k} 量不到手`); continue; } const d = (x.p[0][0] + x.p[1][0]) / 2 - (Math.min(...h) + Math.max(...h)) / 2; if (Math.abs(d) > x.em) off.push(`${t} ${k} ${d.toFixed(0)} 點`); }
          if (n === 4) { const l = o.words.filter((x: { k: string }) => x.k === "左").length; if (l !== 1) split.push(`${t} ${l} 行`); }
        }
      }
      ok(!taps.length, `「分享連結」整行字按下去都是它 ${some(taps)}`); ok(!off.length, `名字在他自己正前方：橫的看對面那位，直的三位都看 ${some(off)}`);
      await size(SIDE[0]); await room(1); for (const z of SIDE) { await size(z); lamp(z[0], await look()); }
      ok(seen === 57 && !hits.length, `桌上的字沒有碰到金線、牌、人（${seen} 張）${some(hits)}`); ok(!small.length, `桌上的字都在 12 點以上 ${some(small)}`); ok(!split.length, `「AI」跟名字寫在同一行 ${some(split)}`); ok(!lamps.length, `燈罩沒有被畫面切到 ${some(lamps)}`);
    }
    /* 「開始」多亮、多大。畫質那一級是開頁的時候照螢幕寬度決定的（stage11.js 的 fxTier），開著頁換大小量到的是另一級的顏色，所以每一種螢幕重開一次 */
    const dim: Record<string, number> = {}, lit: typeof dim = {}, tall: string[] = [], grew: boolean[] = [];
    for (const z of FOUR) {
      await open(z); const h = [0, 0];
      for (const n of [1, 4]) { await room(n); await p.eval(`(b=>{for(const e of ["pointerdown","pointerleave"])b.dispatchEvent(new PointerEvent(e))})(document.querySelector('.r2 [data-k=go]'))`); await sleep(400); /* 手指按到又滑開：放掉以後要跟沒按過一樣亮 */ const o = await look(), { data } = await p.cdp("Page.captureScreenshot", { format: "png" }); (n === 1 ? dim : lit)[z[0]] = await p.eval<number>(`__wait.contrast(${JSON.stringify(data)},${JSON.stringify(o.start.boxes)})`); h[+(n > 1)] = o.start.high; await p.shot(`${OUT}fit-${n}-${z[0]}.png`); }
      tall.push(`${z[0]} ${h[0].toFixed(0)}→${h[1].toFixed(0)}`); grew.push(h[1] > h[0] * 1.3);
    }
    const f = (o: typeof dim) => Object.entries(o).map(([k, v]) => `${k} ${v.toFixed(1)}`).join("、"), d = Object.values(dim);
    ok(d.length === 4 && d.every((v) => v >= 4.5 && v <= 5.5) && Object.keys(dim).every((k) => lit[k] > dim[k] * 1.5), `還沒到齊的「開始」每一種螢幕一樣暗（${f(dim)}），到齊才亮（${f(lit)}）`); ok(grew.every(Boolean), `人到齊「開始」變大 ${tall.join("、")}`);
    /* 按下去：頭一百毫秒，那兩個字還在原來的地方，只是開始動 */
    const jump: string[] = []; let far = 0;
    for (const z of [NINE[0], NINE[6]]) { await size(z); let a: number[] = [], b: number[][] = []; for (let i = 0; i < 6 && !b.length; i++) { await room(4); const L = await p.eval<number[][]>("__wait.press(300)"); a = L[0]; b = L.slice(1).filter((l) => l[0] <= 100); /* 機器忙，一百毫秒內一格都沒畫到就重按一次：比較晚的格子本來就收到半路了 */ } if (!b.length) throw new Error("按下「開始」之後一直拍不到前一百毫秒"); const m = Math.max(...b.map((l) => Math.hypot(l[1] - a[1], l[2] - a[2]) / a[3])), e = Math.max(...b.map((l) => Math.abs(l[3] / a[3] - 1))); far = Math.max(far, m, e); jump.push(`${z[0]} 移了 ${m.toFixed(2)} 個字高、大小差 ${(e * 100).toFixed(0)}%`); }
    ok(far < .5, `按下「開始」從原地接著走（${jump.join("、")}）`);
    /* 最後一位剛坐下：「開始」自己變大。變的每一格，正中央按下去都要是它 */
    const wrong: string[] = []; for (const z of [NINE[0], NINE[4], NINE[6]]) { await size(z); await room(3); await p.eval("__wait.set({n:4})"); const L = await p.eval<[number, string][]>("__wait.aim(3600)"), b = L.filter((l) => l[1] !== "開始"); if (L.length < 20) throw new Error("「開始」變大的時候一格都沒量到"); if (b.length) wrong.push(`${z[0]} 有 ${b.length} 格按到「${b[0][1]}」（第 ${b[0][0].toFixed(0)}～${b.at(-1)![0].toFixed(0)} 毫秒）`); }
    ok(!wrong.length, `「開始」一路變大，按下去都是它 ${wrong.join("、")}`);
    /* 收桌多久。平板直拿的牌最大，最容易算錯什麼時候該走 */
    type Shut = { ms: number; open: boolean }; const slow: string[] = []; let most = 0;
    for (const z of [["平板直拿", 768, 1024, 2], ["大平板直拿", 1024, 1366, 1], NINE[4], NINE[6]] as typeof NINE) { await size(z); await room(4); const o = await p.eval<Shut>("__wait.shut()"); most = Math.max(most, o.open ? o.ms : 9e3); slow.push(`${z[0]} ${o.ms.toFixed(0)}${o.open ? "" : "（口沒開）"}`); }
    ok(most < 1300, `桌子收得完、不發呆（${slow.join("、")} 毫秒）`);
    /* 沒開成，桌子正倒著放回來，又要收：從半路接著收 */
    await size(NINE[6]); await room(4); const o = await p.eval<Shut>("__wait.shut(true)"); ok(o.open && o.ms < 1300, `沒開成，桌子放回去到一半又要收，照樣收好（${o.ms.toFixed(0)} 毫秒${o.open ? "" : "，口沒開"}）`);
  } catch (e) { ok(false, "等待畫面的字：" + (e as Error).message.slice(0, 300)); await p.shot(OUT + "bad-fit.png").catch(() => {}); }
  await p.close();
}

type Walk = { t: number; c: (number | null)[]; f: { id: number; x: number; y: number; z: number; on: number; head: number; h: number[][] }[] }[];
async function seat() {
  const V: Record<string, [number, number, number]> = { 電腦: [1440, 900, 1], 直拿: [393, 852, 2], 橫拿: [844, 390, 2] }, only = Deno.args[2], OPEN = 1.04 /* 全開多遠：OUT × .8 */;
  const p = await Page.start({ w: 1440, h: 900, extra: { "/mahjong/show_start.js": "../scripts/_mjwait.js", ...SWAP } } as Parameters<typeof Page.start>[0]);
  const open = async (z: string, more = "") => { const [w, h, d] = V[z]; await p.size(w, h, d, z !== "電腦"); await p.go("/mahjong/?ppl=/__ppl/&z=" + encodeURIComponent(z + more)); await sleep(300); await p.until("window.MJ&&document.getElementById('lobby')&&!document.getElementById('lobby').hidden", "大廳", 30000); await p.eval("document.getElementById('lbSolo').click()"); await p.until("window.__wait&&__wait.on", "假房間", 20000); await sleep(1500); };
  const walk = async (ms: number, go: string) => { const L = await p.eval<Walk>(`__wait.walk(${ms},()=>{${go}})`); if (L.length < ms / 40) throw new Error(`${ms} 毫秒只畫了 ${L.length} 格，太少了，量不準：重跑`); return L; };
  /* 椅子一格走多遠。最快的是坐下去靠進來那一下，一毫秒 .0085；遊戲自己一格最多算 50 毫秒。按了開始會加快，另外給 */
  const jumps = (L: Walk, r: number, rate = .011) => { let m = 0, at = 0; for (let i = 1; i < L.length; i++) { const a = L[i - 1].c[r - 1], b = L[i].c[r - 1]; if (a === null || b === null) continue; const over = Math.abs(b - a) - Math.min(50, Math.max(17, L[i].t - L[i - 1].t)) * rate; if (over > m) { m = over; at = L[i].t; } } if (m > .08) return `第 ${at.toFixed(0)} 毫秒一格多跳了 ${m.toFixed(2)}`;
    /* 分好幾格彈開也不行：從動到全開至少兩百毫秒 */ if (rate < .02) for (let i = 1; i < L.length; i++) if ((L[i].c[r - 1] ?? 0) > .9 && (L[i - 1].c[r - 1] ?? 9) <= .9) { let k = i; while (k && (L[k].c[r - 1] ?? 0) > .1) k--; if (L[i].t - L[k].t < 150) return `${(L[i].t - L[k].t).toFixed(0)} 毫秒就全開了`; } return ""; };
  /* 順著桌邊量，人離椅子中線多遠；直拿時三家都在對面，椅子只畫中間那一張 */
  const side = (r: number, f: { x: number; z: number }) => r === 2 ? Math.abs(f.x) : Math.abs(f.z), /* 手該搭的地方：對面那位椅背的角（地板在 -2.3，2.93 高），左右兩家扶手的前面（1.80 高） */ grip = (r: number, c: number) => [-1, 1].map((s) => r === 2 ? [s * .8, .63, -(7.55 + c + .98)] : [(r === 1 ? 1 : -1) * (7.55 + c - .35), -.5, s * .99]);
  const NAME = ["", "右邊", "對面", "左邊"], ids = (l: Walk[number]) => new Set(l.f.map((f) => f.id));
  const come = (z: string, r: number, L: Walk) => {
    const t = `${z}・${NAME[r]}`, was = ids(L[0]), who = [...ids(L.at(-1)!)].find((i) => !was.has(i)); if (!who) return ok(false, `${t}：沒有人進來，量不到`);
    const P = L.map((l) => ({ t: l.t, c: l.c[r - 1], f: l.f.find((f) => f.id === who) })).filter((l) => l.t >= 0); if (P.some((l) => l.c === null)) { const a = P.find((l) => l.f), b = P.at(-1)!.f; return ok(z === "直拿" && r !== 2 && P.every((l) => l.c === null) && a!.f!.on < .5 && b && b.on > .8 && Math.hypot(Math.abs(b.x) - 3.45, b.z + 7) < .3, `${t}：這個位子不畫椅子，人照樣從外面走進來坐下`); }
    const M = P as { t: number; c: number; f?: Walk[number]["f"][number] }[], early = M.find((l) => l.c > .02 && (!l.f || l.f.on < .5)), far = M.find((l) => l.c > .02 && l.f && side(r, l.f) > 2), pull = M.filter((l, i) => i && l.f && l.c > .1 && l.c < .75 && l.c > M[i - 1].c), top = Math.max(...M.map((l) => l.c));
    ok(!early && !far, `${t}：人走到旁邊了椅子才動${early ? `（第 ${early.t.toFixed(0)} 毫秒椅子已經開了 ${early.c.toFixed(2)}，他的上半身只有 ${((early.f?.on ?? 0) * 100).toFixed(0)}% 在畫面裡）` : far ? `（開始動的時候他離椅子 ${side(r, far.f!).toFixed(1)}）` : ""}`);
    const j = jumps(L, r); ok(!j && top > OPEN - .03, `${t}：椅子是連續拉開的，拉到底${j ? "：" + j : top > OPEN - .03 ? "" : `：只開了 ${top.toFixed(2)}`}`);
    const face = Math.min(...pull.map((l) => l.f!.head)); ok(pull.length > 5 && face > -12, `${t}：拉椅子的時候臉的中間沒有跑出畫面（離邊 ${face.toFixed(0)} 點）`);
    const gap = pull.map((l) => Math.min(...l.f!.h.flatMap((h) => grip(r, l.c).map((g) => Math.hypot(h[0] - g[0], h[1] - g[1], h[2] - g[2]))))); ok(pull.length > 5 && Math.max(...gap) < .4, `${t}：拉的時候手搭在椅子上（${pull.length} 格，手腕最遠離開 ${gap.length ? Math.max(...gap).toFixed(2) : "量不到"}）`);
    const n = M.findIndex((l) => l.c > OPEN * .85), hit = (n < 0 ? M : M.slice(0, n)).find((l) => l.f && side(r, l.f) < 1.2); ok(!hit, `${t}：椅子拉開了人才走進去${hit ? `（第 ${hit.t.toFixed(0)} 毫秒椅子只開了 ${hit.c.toFixed(2)}，他已經在椅子前面）` : ""}`);
    ok(M.at(-1)!.c < .01 && M.at(-1)!.f!.on > .8, `${t}：坐好了，椅子靠進來`);
  };
  const leave = (z: string, r: number, L: Walk) => {
    const t = `${z}・${NAME[r]}走掉`, end = ids(L.at(-1)!), who = [...ids(L[0])].find((i) => !end.has(i)); if (!who) return ok(false, `${t}：沒有人走掉，量不到`); if (L[0].c[r - 1] === null) return ok(z === "直拿" && r !== 2, `${t}：這個位子不畫椅子`);
    const M = L.map((l) => ({ t: l.t, c: l.c[r - 1]!, f: l.f.find((f) => f.id === who) })), j = jumps(L, r), top = Math.max(...M.map((l) => l.c)); ok(!j && top > OPEN - .03, `${t}：站起來的時候把椅子往後推，不跳格${j ? "：" + j : ""}`);
    const hit = M.find((l) => l.f && l.t > 350 && side(r, l.f) < 1.2 && l.c < OPEN * .85); ok(!hit && M.at(-1)!.c < .01, `${t}：人走開了椅子才慢慢靠回去${hit ? `（第 ${hit.t.toFixed(0)} 毫秒人還在椅子前面，椅子只開 ${hit.c.toFixed(2)}）` : M.at(-1)!.c < .01 ? "" : `（最後還開著 ${M.at(-1)!.c.toFixed(2)}）`}`);
  };
  try {
    for (const z of Object.keys(V)) { if (only && only !== z) continue; await open(z);
      for (const [n, r] of [[2, 2], [3, 1], [4, 3]]) { const L = await walk(3300, `__wait.set({n:${n}})`); come(z, r, L); if (r === 2 && L.at(-1)!.f.length) await p.shot(`${OUT}seat-${z}.png`); }
      for (const [n, r] of [[3, 3], [2, 1], [1, 2]]) leave(z, r, await walk(2300, `__wait.set({n:${n}})`));
      /* 同一個位子：舊的站起來走、新的進來。兩個人不准疊在一起，椅子不准跳 */
      await p.eval("__wait.set({n:2})"); await sleep(3300); { const L = await walk(6200, "__wait.st.ch[2]=7;__wait.set({})"), a = ids(L[0]), b = [...ids(L.at(-1)!)].find((i) => !a.has(i)), old = [...a].find((i) => !ids(L.at(-1)!).has(i)); let near = 99; for (const l of L) { const x = l.f.find((f) => f.id === old), y = l.f.find((f) => f.id === b); if (x && y && (x.on > 0 || y.on > 0)) near = Math.min(near, Math.hypot(x.x - y.x, x.z - y.z)); } const j = jumps(L, 2); ok(b && old && !j && near > 1 && L.at(-1)!.c[1]! < .01, `${z}：同一個位子換人，前一位走了下一位才進來，椅子不跳${b && old ? `（兩人最近 ${near === 99 ? "沒有同時在畫面裡" : near.toFixed(1)}）` : "：沒量到兩個人"}${j}`); }
      /* 走到一半按開始：加快，收好的時候坐定，椅子靠好。剛叫進來就按：模型可能還沒到，那就先不出來，椅子不動 */
      for (const wait of [700, 60]) { await p.eval("__wait.st.n=1;__wait.fresh()"); await p.until("__wait.on", "擺好", 20000); await sleep(900); const L = await walk(2600, `__wait.set({n:2});setTimeout(()=>document.querySelector('.r2 [data-k=go]').click(),${wait})`), j = jumps(L, 2, .045), last = L.at(-1)!, out = L.slice(0, L.findIndex((l) => l.f.some((f) => side(2, f) < 2 && f.z < -6)) >>> 0).find((l) => (l.c[1] ?? 0) > .02) /* 鏡頭正往桌子落下去，他在不在畫面裡不能算，看他走到椅子旁邊了沒 */; const sat = last.f.length === 1 && Math.hypot(last.f[0].x, last.f[0].z + 6.9) < .3, moved = L.some((l) => (l.c[1] ?? 0) > .5); ok(!j && !out && (last.c[1] ?? 0) < .01 && (sat && moved || wait < 100 && !last.f.length && !moved), `${z}：叫進來 ${wait} 毫秒就按開始，椅子還是跟著人動、最後靠好${sat ? "、人坐好了" : "（人還沒出來，留給下一頁）"}${j ? "：" + j : ""}${out ? "：人還沒走到椅子就開了" : ""}${(last.c[1] ?? 0) < .01 ? "" : `：停在 ${last.c[1]!.toFixed(2)}`}`); }
    }
    if (!only || only === "半路") {
      /* 走到椅子旁邊、椅子開到一半的時候出事。人不准一格不見或瞬移，椅子不准跳 */
      const hop = (L: Walk) => { let m = 0; for (let i = 1; i < L.length; i++) for (const f of L[i].f) { const o = L[i - 1].f.find((g) => g.id === f.id); if (o) m = Math.max(m, Math.hypot(f.x - o.x, f.z - o.z) - Math.min(50, Math.max(17, L[i].t - L[i - 1].t)) * .014); } return m; }, gone = (L: Walk) => L.some((l, i) => i > 0 && L[i - 1].f.some((f) => f.on > .3 && !l.f.some((g) => g.id === f.id) && !l.f.some((g) => Math.hypot(g.x - f.x, g.z - f.z) < .3)));
      const mid = "let q=0;const go=()=>{const S=__wait.K.S,c=S.scene.children.find(o=>o.isGroup&&o!==S.deck&&o!==S.room.g&&Math.abs(o.position.x)<.2&&o.position.z<-7.9);if(c&&!q){q=1;later()}else if(!q)requestAnimationFrame(go)};go();";
      await open("電腦", "半路"); const tell = (L: Walk) => `${jumps(L, 2) ? "：椅子" + jumps(L, 2) : ""}${hop(L) > .15 ? `：人瞬移了 ${hop(L).toFixed(1)}` : ""}${gone(L) ? "：人一格不見" : ""}`, opened = (L: Walk) => L.some((l) => l.c[1]! > .9);
      { const L = await walk(6500, `__wait.set({n:2});const later=()=>__wait.set({n:1});${mid}`), l = L.at(-1)!; ok(!tell(L) && opened(L) && !l.f.length && l.c[1]! < .01, `走到一半被移除：坐下再起身走掉，椅子跟著人${tell(L)}${l.f.length ? "：人還在" : ""}`); }
      { const L = await walk(4200, `__wait.set({n:2});const later=()=>__wait.swap(2,9);${mid}`), l = L.at(-1)!, a = L.find((x) => x.f.length)!.f[0].id; ok(!tell(L) && opened(L) && l.f.length === 1 && l.f[0].id !== a && l.c[1]! < .01, `走到一半換角色：走完坐好才換樣子${tell(L)}${l.f[0]?.id === a ? "：沒換到" : ""}${l.f.length === 1 && l.c[1]! < .01 && opened(L) ? "" : `：最後 ${l.f.length} 個人、椅子 ${l.c[1]!.toFixed(2)}、最多開 ${Math.max(...L.map((x) => x.c[1]!)).toFixed(2)}`}`); }
      { const L = await walk(7500, "delete __wait.st.pid[2];__wait.st.ch[2]=5;__wait.set({});setTimeout(()=>__wait.swap(2,6),700)"), l = L.at(-1)!, old = L[0].f[0].id, n = l.f[0]?.id, a = L.findIndex((x) => x.f.some((f) => f.id !== old)); ok(!tell(L) && l.f.length === 1 && n !== old && a > 0 && L[a].f.find((f) => f.id !== old)!.on < .5 && l.c[1]! < .01, `還在等前一位走的時候換角色：照樣從外面走進來${tell(L)}${a > 0 && L[a].f.find((f) => f.id !== old)!.on >= .5 ? "：憑空出現在桌邊" : ""}`); }
      /* 換人之後馬上按開始：來不及的先不出來，不准衝進來、不准憑空坐好 */
      { await sleep(500); const L = await walk(2600, "delete __wait.st.pid[2];__wait.st.ch[2]=8;__wait.set({});setTimeout(()=>document.querySelector('.r2 [data-k=go]').click(),500)"), old = L[0].f[0].id, N = L.map((l) => l.f.find((f) => f.id !== old)), a = N.findIndex(Boolean); let m = 0; for (let i = 1; i < N.length; i++) if (N[i] && N[i - 1]) m = Math.max(m, Math.hypot(N[i]!.x - N[i - 1]!.x, N[i]!.z - N[i - 1]!.z)); ok(L.at(-1)!.f.every((f) => f.id !== old) && m < 1.2 && (a < 0 || Math.hypot(N[a]!.x, N[a]!.z + 6.9) > 3), `換人之後馬上按開始：下一位不衝、也不憑空坐好（${a < 0 ? "先不出來" : `一格最多走 ${m.toFixed(1)}`}）`); }
    }
    if (!only || only === "橫拿") {
      /* 走到一半轉方向：直接坐好，椅子回原位 */
      await open("橫拿", "轉"); { const go = p.eval<Walk>("__wait.walk(3600,()=>__wait.set({n:2}))"); await sleep(1900); await p.size(393, 852, 2, true); const L = await go, last = L.at(-1)!; ok(last.f.length === 1 && last.f[0].on > .8 && (last.c[1] ?? 0) < .01 && L.some((l) => (l.c[1] ?? 0) > .02), `走到一半轉手機：直接坐好，椅子在原位${(last.c[1] ?? 0) < .01 ? "" : `（還開著 ${last.c[1]!.toFixed(2)}）`}${L.some((l) => (l.c[1] ?? 0) > .02) ? "" : "（轉的時候椅子還沒開始拉，沒量到要量的）"}`); }
      await p.cdp("Network.setBlockedURLs", { urls: [...FAR_OFF, "*p*.glb*"] }); await open("橫拿", "照片"); { const L = await walk(3600, "__wait.set({n:2})"); ok(L.every((l) => !l.f.length && (l.c[1] ?? 9) < .01), "立體的人載不到、用照片坐著：椅子不會自己動"); } await p.cdp("Network.setBlockedURLs", { urls: FAR_OFF });
      await p.cdp("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] }); await open("橫拿", "減少動態"); { const L = await walk(2000, "__wait.set({n:2})"), M = await walk(900, "__wait.set({n:1})"); ok(L.at(-1)!.f.length === 1 && [...L, ...M].every((l) => (l.c[1] ?? 9) < .01), "系統設定減少動態：直接坐著，椅子不動"); }
    }
    const err = p.logs.filter((l) => /^(例外|error)/.test(l) && !/glb|人物素材/.test(l)); ok(!err.length, "沒有錯誤" + (err.length ? "：" + err.slice(0, 3).join("｜") : ""));
  } finally { await p.close(); }
}

const want = (k: string) => !PART || PART === k;
if (want("room")) await room();
if (want("back")) await back();
if (want("start")) await start();
if (want("fit") || PART === "go") await fit();
if (want("seat")) await seat();
console.log(bad ? `壞了 ${bad} 條` : "全部過"); Deno.exit(bad ? 1 : 0);
