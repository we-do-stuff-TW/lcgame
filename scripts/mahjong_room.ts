// 房間與單機開場走一遍：兩個真的瀏覽器、本機的伺服器，不碰線上。
//   MJ_PEOPLE=<放素材的資料夾> deno run -A scripts/mahjong_room.ts [拍圖放哪] [room|back|start]
// WAIT=a|b|c  哪一種等待畫面（room_pick.js），不給＝room_scene.js 那一版。換等待畫面的程式四種都要跑一次
// room：開房、放電腦、朋友進來、聊天、改規則、換角色（被選走、換掉電腦、兩邊同時搶）、移除、房主走、斷線、空位也能開始、打字的時候輪到我吃碰
// back：頭像拿不到、舊的伺服器沒有角色（都要露出原本那一頁、照樣開得了）、打到一半的存檔、打字打到一半開局
// start：按「開始」那一下。伺服器一直不回（八秒）：離開房間和「連線中」要在，沒開成桌子和字要回來；桌子怎麼收：每一格記下每一張牌、口、縫；打到一半按「繼續」：掀開前後鏡頭和三個人要在同一個地方
// SWAP=/mahjong/show_room.js=/絕對路徑/改過的.js  換一支檔案進去，看會不會紅
// H、B＝甲乙兩個人的畫面（mac ph land se），平常是 mac、ph。
// 抓不到的：真的手機鍵盤（iPhone 那種只縮 visualViewport、整頁不變矮的，是在頁面裡假裝的）、真的分享選單。
import { Player, startNet } from "./_mjnet.ts";
if (!Deno.env.get("MJ_PEOPLE")) { console.error("要給 MJ_PEOPLE（素材的資料夾），不然測到的是原本那一頁"); Deno.exit(1); }
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms)), OUT = (Deno.args[0] ?? await Deno.makeTempDir()).replace(/\/$/, "") + "/", PART = Deno.args[1] ?? "", SWAP = Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("=")));
const WAIT = Deno.env.get("WAIT") ?? "", TABLE = "/mahjong/?ppl=/__ppl/" + (WAIT ? "&wait=" + WAIT : ""); await Deno.mkdir(OUT, { recursive: true }); let bad = 0; const ok = (v: unknown, t: string) => { console.log((v ? "✓ " : "✗ ") + t); if (!v) bad++; };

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
  // 自己的頭不准壓到「開始」（上下錯開、左右錯開，有一邊錯開就不算壓到：等待畫面有好幾種，我不一定坐在牌的正下方）：[data-k=go] 是牌的框外加 4、[data-k=me] 是頭像那張卡中間九成高。鈕不到 45 高的畫面（橫拿手機）框是撐大的，量不準，不在這裡量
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

/** 每一格：桌上單張的牌（認得是同一張）、中間的口、四道縫、鏡頭、三張臉在畫面上的哪裡多高、蓋著的那張圖多濃 */
const REC = `(()=>{const L=window.__r=[],no=new Map(),f=()=>{const S=MJ.TB.debug().S,c=S.camera,v=c.position.clone(),w=v.clone(),tile=[],face=[];S.scene.traverse(o=>{const g=o.geometry;if(o!==S.im&&g&&g.attributes.aFace&&!o.isInstancedMesh){let on=true;for(let p=o;p;p=p.parent)on=on&&p.visible;if(!no.has(o))no.set(o,no.size);v.setFromMatrixPosition(o.matrixWorld);tile.push([no.get(o),on,v.x,v.y,v.z])}});
S.scene.traverseVisible(o=>{if(!o.isSkinnedMesh||o.material.colorWrite===false)return;const b=o.skeleton.bones.find(b=>b.name==='Head');if(!b||face.some(x=>x.b===b))return;const e=b.matrixWorld.elements;v.set(e[12],e[13],e[14]);w.copy(v);w.y+=Math.hypot(e[4],e[5],e[6]);v.project(c);w.project(c);face.push({b,at:[v.x*50,v.y*50,(w.y-v.y)*50]})});
const e=c.matrixWorld.elements;L.push({t:performance.now(),room:!!document.querySelector('.r2'),pic:Math.max(0,...[...document.querySelectorAll('.seam')].map(n=>+getComputedStyle(n).opacity)),tile,face:face.map(x=>x.at).sort((a,b)=>a[0]-b[0]),hole:S.hole.visible?S.hole.gap:0,slot:S.slots.map(m=>m.visible?m.scale.y:0),cam:[e[12],e[13],e[14],c.fov]});requestAnimationFrame(f)};f()})()`;
type Frame = { t: number; room: boolean; pic: number; tile: [number, boolean, number, number, number][]; face: number[][]; hole: number; slot: number[]; cam: number[] };

async function start() {
  const net = await startNet({ speed: 4, seed: 77, extra: SWAP }), a = await Player.open(net.base, { uid: "1", name: "阿甲", w: 1440, h: 900 }), b = await Player.open(net.base, { uid: "2", name: "小乙", w: 393, h: 852, dpr: 2, mobile: true });
  const step = async (t: string, p: Player, f: () => Promise<void>) => { try { await f(); } catch (e) { ok(false, t + "：" + (e as Error).message.slice(0, 300)); await p.shot(OUT + "bad-start.png").catch(() => {}); } };
  const GO = "document.querySelector('.r2 [data-k=go]')", up = `${GO}&&document.getElementById('hush').hidden`;
  // 看得到＝一路乘上去的透明度；按得到＝那一點最上面就是它
  const LOOK = "(()=>{const q=s=>{const e=document.querySelector(s);let o=1;for(let n=e;n&&n.nodeType===1;n=n.parentElement)o*=+getComputedStyle(n).opacity;const r=e.getBoundingClientRect(),t=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return {see:e.hidden||!r.width?0:o,hit:!!t&&(t===e||e.contains(t))&&getComputedStyle(e).pointerEvents!=='none',say:e.textContent}};return {leave:q('.r2-t[data-t=leave]'),msg:q('.r2-msg'),go:q('.r2 [data-k=go]')}})()";
  let code = "";
  for (const [p, n] of [[a, "電腦"], [b, "手機"]] as [Player, string][]) await step("伺服器一直不回：" + n, p, async () => {
    await p.go(TABLE + "&open=1"); await p.until(up, "房間", 60000); for (const r of [1, 2, 3]) { await p.eval(`document.querySelector('.r2 [data-k=ai${r}]').click()`); await p.until(`MJ.NET.around()[${r}].kind==='ai'`, "電腦坐下", 8000); } await sleep(2500); if (p === a) code = await p.eval("MJ.NET.code");
    const was = await p.eval(LOOK); await p.fault({ delay: 60000 }); await p.eval(GO + ".click()"); await sleep(3000); await p.shot(OUT + `13-slow-${p === a ? "mac" : "ph"}.png`);
    let s = await p.eval(LOOK); ok(was.go.see > .9 && s.msg.say === "連線中" && s.msg.see > .9, `${n}，按開始三秒還沒回：說「連線中」（${s.msg.say || "沒有字"} ${s.msg.see}）`); ok(s.leave.see > .9 && s.leave.hit, `${n}，離開房間看得到、按得到（${s.leave.see} ${s.leave.hit}）`);
    await p.until("!document.querySelector('.r2').classList.contains('off')", "等不到就回來", 9000); await sleep(1500); await p.shot(OUT + `13-back-${p === a ? "mac" : "ph"}.png`); s = await p.eval(LOOK);
    ok(s.go.hit && !(await p.eval(GO + ".hidden||" + GO + ".getAttribute('aria-disabled')==='true'||MJ.TB.debug().S.hole.visible")) && s.msg.say !== "連線中", `${n}，八秒沒回：「開始」又按得到，口關著，換一句話（${s.msg.say}）`);
  });
  // 收一次桌子。牌只會往下：從桌布底下冒出來、在桌面上憑空不見都是跳
  await step("收桌", a, async () => {
    await a.go(`${TABLE}&room=${code}`); await a.until(up, "回到房間", 60000); await sleep(3500); await a.eval(REC); await sleep(200); const t0 = await a.eval<number>("performance.now()"); await a.eval(GO + ".click()"); await a.until("MJ.at==='table'", "上桌", 15000); await sleep(300);
    const L = (await a.eval<Frame[]>("__r")).filter((f) => f.room && f.pic < .01), at = L.findIndex((f) => f.t > t0), rest = new Map(L[at].tile.map((x) => [x[0], x])), low = new Map<number, number>(), rise = new Set<number>(), pop = new Set<number>();
    for (const [i, f] of L.entries()) if (i > at) for (const [n, on, , y] of f.tile) { const was = L[i - 1].tile.find((x) => x[0] === n), m = low.get(n) ?? 9; if (on && (!was || !was[1]) || on && m < -.3 && y > m + .1) rise.add(n); if (on) low.set(n, Math.min(m, y)); if (!on && was && was[1] && y > 0) pop.add(n); }
    ok(L.length - at > 10 && !rise.size, `按了開始，沒有牌從桌子底下又冒出來（${rise.size} 張，看了 ${L.length - at} 格）`); ok(!pop.size, `沒有牌在桌面上憑空不見（${pop.size} 張）`);
    // a 案的兩種口還是一起開（沒有改，等他挑），先不查
    const both = L.filter((f) => f.hole > 0 && Math.max(...f.slot) > .01).length; if (WAIT !== "a") ok(!both, `長口關好了，中間那個口才開（疊著 ${both} 格）`);
    // 口開了多久牌還沒動：算到最後一格沒動的為止，機器慢、漏了幾格只會算少，不會冤枉
    const o = L.findIndex((f, i) => i > at && f.hole > 0), on = L[o].tile.filter((x) => x[1] && Math.hypot(x[2], x[4]) < 3 && x[3] > .1), still = L.slice(o).filter((f) => on.every((x) => f.tile.find((y) => y[0] === x[0])![3] > x[3] - .05)).at(-1); if (rest.size && on.length) ok((still?.t ?? L[o].t) - L[o].t < 70, `口一開，上面的牌就跟著下去（浮了 ${Math.round((still?.t ?? L[o].t) - L[o].t)} 毫秒）`);
  });
  await step("繼續", b, async () => {
    const solo = "document.getElementById('lbSolo').click()"; await b.go(TABLE); await b.until("window.MJ&&MJ.at", "大廳", 30000); await b.eval("MJ.NET.leave()"); await b.go(TABLE); await b.until("window.MJ&&MJ.at==='lobby'", "大廳", 30000); await b.eval(solo); await b.until(up, "開場", 30000); await sleep(800); await b.eval(GO + ".click()"); await b.until("MJ.at==='table'", "上桌", 15000); await skip(b); await b.until("MJ.mine", "輪到我", 60000);
    await b.eval("document.getElementById('back').click()"); await b.until("MJ.at==='lobby'", "回大廳", 5000); await sleep(400); await b.eval(solo); await b.until(up, "開場", 30000); await sleep(3500); ok(await b.eval(GO + ".getAttribute('aria-label')") === "繼續", "手機，有打到一半的：繼續"); await b.eval(REC); await sleep(200); await b.eval(GO + ".click()"); await b.until("MJ.at==='table'&&!document.querySelector('.seam')", "回到牌桌", 15000); await sleep(900); await b.shot(OUT + "14-resumed.png");
    const L = await b.eval<Frame[]>("__r"), x = L.filter((f) => f.room && f.pic < .01).at(-1)!, z = L.at(-1)!, far = Math.hypot(...[0, 1, 2].map((i) => x.cam[i] - z.cam[i])), off = Math.max(...z.face.map((u) => Math.min(...x.face.map((w) => Math.max(...u.map((v, j) => Math.abs(v - w[j])))))));      // b 案等的時候自己也坐在桌邊，多一張臉：照牌局的那三張去找
    ok(far < .3 && Math.abs(x.cam[3] - z.cam[3]) < .5, `按繼續，換頁前鏡頭已經站在牌局的位置（差 ${far.toFixed(2)}、廣度差 ${Math.abs(x.cam[3] - z.cam[3]).toFixed(1)}）`); ok(z.face.length === 3 && off < 1.5, `三個人也在同一個地方、一樣大（最多差畫面的 ${off.toFixed(1)}%）`);
  });
  for (const p of [a, b]) { const l = p.news(); console.log("紀錄：", l.slice(0, 8).join("\n   ") || "無"); }
  await a.close(); await b.close(); await net.stop().catch(() => {});
}

if (!PART || PART === "room") await room();
if (!PART || PART === "back") await back();
if (!PART || PART === "start") await start();
console.log(bad ? `壞了 ${bad} 條` : "全部過"); Deno.exit(bad ? 1 : 0);
