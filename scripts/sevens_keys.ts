// 排七：鍵盤、焦點、誤觸、載不出來。跟 sevens_play.ts（真的點牌打完整場）分開跑。
//   deno run -A scripts/sevens_keys.ts
import { Page, sleep } from "./_mahjong.ts";
const extra = Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("=")));   // 弄壞來驗：同 sevens_play.ts
const bad: string[] = [], ok = (v: unknown, t: string) => { if (!v) bad.push(t); }, quiet = (p: Page) => p.logs.filter((l) => !/GPU stall|GL Driver/.test(l));
const key = async (p: Page, k: string, code = k) => { const vk = ({ Enter: 13, Tab: 9, Escape: 27, ArrowLeft: 37, ArrowRight: 39 } as Record<string, number>)[k]; await p.cdp("Input.dispatchKeyEvent", { type: "keyDown", key: k, code, windowsVirtualKeyCode: vk, ...(k === "Enter" ? { text: "\r" } : {}) }); await p.cdp("Input.dispatchKeyEvent", { type: "keyUp", key: k, code, windowsVirtualKeyCode: vk }); await sleep(60); };
const focus = (p: Page) => p.eval<string>("(()=>{const a=document.activeElement;return a.id||a.textContent.trim().slice(0,8)||a.tagName})()"), open = async (p: Page) => { await p.go("/sevens/"); await p.until("window.__ready&&SV.at==='lobby'", "載好", 40000); await p.eval("[...document.querySelectorAll('.lobby button')].find(b=>b.textContent==='一個人打').click()"); await p.until("SV.at==='start'", "開場"); };
/* 焦點有沒有走到那裡：最多等一秒（電腦忙的時候事件會晚到，晚到不算錯，沒到才算） */
const lands = async (p: Page, w: string) => { for (let i = 0; i < 20; i++) { if (await focus(p) === w) return true; await sleep(50); } return false; };
const seat = (p: Page) => p.until("SV.choosing&&SV.T.still()", "輪到我", 20000);

const keyboard = async () => {
  const p = await Page.start({ extra, w: 1440, h: 900 }); try {
    await open(p); await key(p, "Tab"); ok(await focus(p) !== "stage", "開場第一下 Tab 走到後面的牌桌"); await p.eval("document.querySelector('#go').focus()");
    await key(p, "Enter"); const a = await p.eval("JSON.stringify(SV.G)&&SV.M.dealer+':'+SV.G.hands.map(h=>h.length).join()+':'+JSON.stringify(SV.T.order())"); await key(p, "Enter"); ok(a.split(":")[2] === await p.eval("JSON.stringify(SV.T.order())"), "坐下連按兩下會重新發牌"); ok(await focus(p) === "stage", "坐下之後焦點沒到牌桌"); ok(await p.eval("getComputedStyle(document.querySelector('#stage')).outlineStyle==='solid'"), "用鍵盤時牌桌看不到焦點框");
    await p.eval("SV.T.speed(6)"); await seat(p);
    for (const id of ["bPref", "bScore", "bRules"]) { await p.eval(`document.querySelector('#${id}').focus()`); await key(p, "Enter"); ok(await p.eval("document.querySelector('#dlg').open"), id + " 打不開"); await key(p, "Escape"); await p.until("!document.querySelector('#dlg').open", id + " 關得掉", 2000); ok(await lands(p, "stage"), id + " 關掉之後焦點在 " + await focus(p)); }
    let n = 0; while (await p.eval("SV.phase==='play'") && n < 20) { await p.until("SV.choosing||SV.phase==='done'", "輪到我", 20000); if (await p.eval("SV.phase!=='play'")) break; const l = await p.eval("SV.G.hands[0].length"); await key(p, "ArrowRight"); await key(p, "Enter"); await p.until(`SV.G.hands[0].length<${l}`, "Enter 出得去", 4000); n++; }
    await p.until("SV.phase==='done'", "打完", 40000); await sleep(100); ok(await focus(p) === "下一局", "打完焦點不在「下一局」，在 " + await focus(p)); await p.eval("document.querySelector('#bScore').focus()"); await key(p, "Enter"); await key(p, "Escape"); ok(await lands(p, "下一局"), "看完計分焦點沒回「下一局」");
    await key(p, "Enter"); await p.until("SV.phase==='play'&&SV.M.round===1", "第二局", 5000); await p.eval("document.querySelector('#back').focus()"); await key(p, "Enter"); ok(await focus(p) === "go", "離開之後焦點在 " + await focus(p)); console.log(`鍵盤打完一局，我出 ${n} 手`); bad.push(...quiet(p));
  } catch (e) { bad.push("鍵盤：" + (e as Error).message); } await p.close();
};
const mouse = async () => {
  const p = await Page.start({ extra, w: 1440, h: 900 }); try {
    await open(p); const go = await p.eval("(()=>{const b=document.querySelector('#go').getBoundingClientRect();return [b.x+b.width/2,b.y+b.height/2]})()"); await p.click(go[0], go[1]); await p.eval("SV.T.speed(6)"); await seat(p); ok(await p.eval("getComputedStyle(document.querySelector('#stage')).outlineStyle!=='solid'"), "用滑鼠時牌桌冒出焦點框");
    const at = () => p.eval("(()=>{const {T,E,G}=SV,o=E.options(G,0),id=(o.play||o.cover)[0],c=T.slot(id);for(let x=-c.w/2+3;x<c.w/2;x+=2)if(T.pick(c.x+x,c.y-c.h*.36)===id)return [c.x+x+1,c.y-c.h*.36,G.hands[0].length]})()"), [x, y, n] = await at(), left = () => p.eval("SV.G.hands[0].length");
    for (const type of ["mousePressed", "mouseReleased"]) await p.cdp("Input.dispatchMouseEvent", { type, x, y, button: "right", clickCount: 1 }); await sleep(300); ok(await left() === n, "右鍵把牌打出去了");
    await p.click(x, y); await p.until(`SV.G.hands[0].length===${n - 1}`, "左鍵出得去", 4000); bad.push(...quiet(p));
  } catch (e) { bad.push("滑鼠：" + (e as Error).message); } await p.close();
};
const offline = async () => {
  const p = await Page.start({ extra, w: 393, h: 852, mobile: true }); try {
    await p.cdp("Network.setBlockedURLs", { urls: ["*cdn.jsdelivr.net*"] }); await p.go("/sevens/"); for (let i = 0; i < 50 && !(await p.eval("!!document.querySelector('.fail')").catch(() => false)); i++) await sleep(100);
    ok(await p.eval("document.querySelector('.fail')?.innerText.includes('重新整理')"), "立體引擎載不到時沒有任何說明");
  } catch (e) { bad.push("斷網：" + (e as Error).message); } await p.close();
  /* 只有連線那支載不到：大廳還在，一個人照樣打得了 */
  const o = await Page.start({ extra, w: 393, h: 852, mobile: true }); try {
    await o.cdp("Network.setBlockedURLs", { urls: ["*supabase*"] }); await open(o); await o.eval("document.querySelector('#go').click()"); await o.until("SV.phase==='play'", "連線那支載不到，一個人也打不了", 8000);
  } catch (e) { bad.push("連線那支載不到：" + (e as Error).message); } await o.close();
  const q = await Page.start({ extra, w: 393, h: 852, mobile: true }); try {
    await q.cdp("Network.emulateNetworkConditions", { offline: false, latency: 900, downloadThroughput: 4e5, uploadThroughput: 4e5 }); await q.go("/sevens/"); await q.until("document.querySelector('#wait')&&getComputedStyle(document.querySelector('#wait')).position==='absolute'", "慢的時候看得到「載入中」", 8000); ok(await q.eval("!!document.querySelector('.start .back').offsetWidth&&getComputedStyle(document.querySelector('#go')).visibility==='hidden'"), "載入中時「坐下」不該按得到、返回要按得到"); if (Deno.env.get("SHOT")) await q.shot(Deno.env.get("SHOT") + "/loading.png");
  } catch (e) { bad.push("慢網路：" + (e as Error).message); } await q.close();
};
await Promise.all([keyboard(), mouse(), offline()]);
console.log(bad.length ? "✗ " + [...new Set(bad)].join("\n  ") : "✓ 鍵盤、焦點、誤觸、載不出來"); Deno.exit(bad.length ? 1 : 0);
