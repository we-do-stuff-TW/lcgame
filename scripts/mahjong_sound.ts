// 聲音：MJ_PEOPLE=<素材夾> deno run -A scripts/mahjong_sound.ts [真牌|腳步|載不到]
//   真牌    每個跟牌有關的動作放的都是錄音，不連兩次一樣；關掉聲音就一個都不放；規則頁有署名
//   腳步    等待畫面有人走進來，每一步都有聲音，不是一口氣全響
//   載不到  錄音檔全擋掉：退回合成的，不會沒聲音，也不會出錯
// 抓不到的：好不好聽、大小聲合不合適、真 iPhone 的喇叭。那些要用耳朵。
import { Page, sleep } from "./_mahjong.ts";
if (!Deno.env.get("MJ_PEOPLE")) { console.log("要給 MJ_PEOPLE（素材的資料夾）：人要走進來才有腳步"); Deno.exit(2); }
let bad = 0; const ok = (v: unknown, m: string) => { console.log(`${v ? "✓" : "✗"} ${m}`); if (!v) bad++; }, only = Deno.args[0];
/* 記下每一個真的放出去的聲音：r＝錄音（合成用的雜訊剛好一秒長，不算），o＝合成的音 */
const SPY = `(()=>{const L=window.__snd=[],b=AudioBufferSourceNode.prototype,p=b.start,o=OscillatorNode.prototype,q=o.start;b.start=function(...a){const d=this.buffer&&this.buffer.duration;if(d&&Math.abs(d-1)>.001)L.push({k:"r",d:Math.round(d*1e4),b:this.buffer});return p.apply(this,a)};o.start=function(...a){L.push({k:"o"});return q.apply(this,a)}})()`;
const lobby = async (block?: string[], extra?: Record<string, string>) => { const p = await Page.start({ extra }); await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: SPY }); if (block) await p.cdp("Network.setBlockedURLs", { urls: ["*://*.supabase.co/*", "wss://*.supabase.co/*", ...block] }); await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(400); return p; };
const wake = async (p: Page) => { await p.eval("import('/mahjong/sfx.js').then(m=>{window.__S=m;m.unlock()})"); await sleep(1800); };
/* 叫 n 次，回每一次放了什麼 */
const hear = (p: Page, k: string, n = 24) => p.eval<{ r: number; o: number; same: number; kinds: number }>(`(()=>{const L=__snd;let last=null,same=0,r=0,o=0;const S=new Set;for(let i=0;i<${n};i++){L.length=0;__S.sfx.${k}({});const x=L.filter(e=>e.k==="r");r+=x.length;o+=L.length-x.length;if(x[0]){if(x[0].b===last)same++;last=x[0].b;S.add(last)}}return{r,o,same,kinds:S.size}})()`);
const TILE: [string, string, number][] = [["discard", "打牌", 6], ["grab", "摸牌", 4], ["stand", "立牌", 4], ["place", "放牌", 4], ["clack", "碰在一起", 4], ["fall", "倒牌", 4], ["tumble", "滾牌", 4], ["sort", "理牌", 4], ["slam", "重拍", 1], ["shuffle", "洗牌", 1]];
if (!only || only === "真牌") { const p = await lobby(); try {
  await wake(p); for (const [k, n, c] of TILE) { const h = await hear(p, k); ok(h.r === 24 && h.o === 0 && h.kinds === c && (c === 1 || h.same === 0), `${n}：放的是錄音，${c} 個輪流，不連兩次一樣（${h.r}/24 次錄音、${h.kinds} 種、連著一樣 ${h.same} 次）`); }
  const w = await hear(p, "win", 1); ok(w.o > 0 && !w.r, "胡牌的琴聲照舊是合成的");
  await p.eval("__S.setOn(false)"); const q = await hear(p, "discard", 6); ok(!q.r && !q.o, "聲音關掉：一個都不放"); await p.eval("__S.setOn(true)");
  await p.eval("MJ.openRules()"); await sleep(400); await p.eval("document.getElementById('dlgB').scrollTop=1e6"); ok(await p.eval("[...document.querySelectorAll('#dlgB a')].some(a=>/156668/.test(a.href))&&/RTB45/.test(document.getElementById('dlgB').textContent)&&/CC BY 4\\.0/.test(document.getElementById('dlgB').textContent)"), "規則頁最下面有錄音的署名"); if (Deno.args[1]) await p.shot(`${Deno.args[1]}/rules.png`);
} catch (e) { ok(false, String(e).slice(0, 500)); } ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "真牌：沒有錯誤" + p.logs.slice(0, 3).join("|")); await p.close(); }
/* 用 _mjwait.js 的假房間叫人進來：真的單機載得快的時候，三個人在畫面打開前就坐好了，沒有人走路 */
if (!only || only === "腳步") { const p = await lobby(undefined, { "/mahjong/show_start.js": "../scripts/_mjwait.js" }); try {
  await wake(p); await p.eval("(()=>{const f=__S.sfx.puck;window.__step=[];__S.sfx.puck=o=>{__step.push(Math.round(performance.now()));f(o)}})()"); await p.eval("document.getElementById('lbSolo').click()"); await p.until("window.__wait&&__wait.on", "假房間", 40000); await sleep(2000);
  for (const [n, who, min] of [[2, "對面走進來", 3], [3, "右邊走進來", 2], [4, "左邊走進來", 2], [3, "左邊走掉", 2]] as [number, string, number][]) {
    await p.eval(`__step.length=0;__wait.set({n:${n}})`); await sleep(4200); const s = await p.eval<number[]>("__step"), gap = s.slice(1).map((t, i) => t - s[i]);
    ok(s.length >= min && s.length <= 14 && gap.every((g) => g > 60), `${who}：一步一聲（${s.length} 步，間隔 ${gap.join("、")} 毫秒）`); }
  await p.eval("__step.length=0"); await sleep(1500); ok(await p.eval("__step.length") === 0, "沒有人在走就沒有腳步聲");
} catch (e) { ok(false, String(e).slice(0, 500)); } ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "腳步：沒有錯誤" + p.logs.slice(0, 3).join("|")); await p.close(); }
if (!only || only === "載不到") { const p = await lobby(["*/snd/*"]); try {
  await wake(p); for (const [k, n] of TILE) { const h = await hear(p, k, 3); if (h.r || !h.o) ok(false, `載不到錄音：${n}沒有退回合成的`); } ok(true, "錄音載不到：每個動作都還有聲音");
} catch (e) { ok(false, String(e).slice(0, 500)); } ok(!p.logs.some((l) => /^例外/.test(l)), "載不到：沒有跳例外"); await p.close(); }
console.log(bad ? `壞了 ${bad} 條` : "全部過"); Deno.exit(bad ? 1 : 0);
