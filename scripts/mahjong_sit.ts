// 坐下那一刻不准閃：MJ_PEOPLE=<素材夾> deno run -A scripts/mahjong_sit.ts [電腦|直拿|橫拿|抓位]
// 每畫一格記一次每個人的頭朝哪、兩手在哪。只有一格不一樣、下一格又回來的，就是眼睛看到的「閃一下」（2026-12-31 Francis）。
// 量法在 pop：前後都穩、只有中間那一格跑掉。故意讓畫面九格卡一格（45 毫秒），手機忙的時候就是這樣，姿勢不准跟著快慢變。
// SWAP=/mahjong/room_folk.js=/絕對路徑/舊的.js 換一支檔案進去，看會不會紅。
// 抓不到的：坐下去之後才停在別的姿勢（不會彈回來的）、亮度和顏色、好不好看。
import { Page, sleep } from "./_mahjong.ts";
if (!Deno.env.get("MJ_PEOPLE")) { console.log("要給 MJ_PEOPLE（素材的資料夾）"); Deno.exit(2); }
type Frame = { t: number; m: { id: number; v: boolean; q: number[]; l: number[]; r: number[] }[] };
let bad = 0; const only = Deno.args[0], ok = (v: unknown, m: string) => { console.log(`${v ? "✓" : "✗"} ${m}`); if (!v) bad++; };
const extra = Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("=")));
/* S＝哪個場景；go＝記了三格之後做什麼；end＝什麼時候停 */
const REC = (S: string, go: string, end: string) => `new Promise(done=>{const S=${S},L=[],T=performance.now();let n=0,t0=0,s0=77,B=new Map;
  const run=()=>{const t=performance.now();if(n++===3){t0=t;${go}}const m=[];S.scene.updateMatrixWorld(true);
    for(const g of S.scene.children){if(!g.isGroup)continue;let b=B.get(g);if(!b){let k=null;g.traverse(o=>{if(o.isSkinnedMesh)k=k||o});if(!k)continue;b={};for(const x of k.skeleton.bones)b[x.name]=x;B.set(g,b)}if(!b.Head||!b.LeftHand)continue;const e=b.Head.matrixWorld.elements,s=Math.hypot(e[0],e[1],e[2]),p=x=>x.matrixWorld.elements.slice(12,15);m.push({id:g.id,v:g.visible,q:[...e.slice(0,3),...e.slice(4,7),...e.slice(8,11)].map(v=>v/s),l:p(b.LeftHand),r:p(b.RightHand)})}
    L.push({t:t0?t-t0:-1,m});if(t0&&(s0=s0*16807%2147483647)%9===0){const w=performance.now();while(performance.now()-w<45);}!t0||!(${end})&&t-T<60000?requestAnimationFrame(run):done(L)};requestAnimationFrame(run)})`;
const turn = (a: number[], b: number[]) => Math.acos(Math.max(-1, Math.min(1, (a.reduce((s, x, i) => s + x * b[i], 0) - 1) / 2))) * 180 / Math.PI, far = (a: number[], b: number[]) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
const HEAD = 3, HAND = .2;      /* 頭幾度、手幾個單位（一張牌寬 .7 上下）。改之前頭彈 10～90 度 */
/* 這一格彈出去多少，扣掉它前面、後面那一格本來就在動的：小跑步的頭左右擺，擺到底折回來也是「去了又回」，可是前後都在動，不是閃 */
const pop = <T>(P: T[], d: (a: T, b: T) => number) => { const [x, a, b, c, y] = P, p = d(a, b), q = d(b, c); return Math.min(p, q, p + q - d(a, c)) - 2 * Math.max(d(x, a), d(c, y)); };
const flick = (L: Frame[]) => { let head = 0, hand = 0, at = 0; for (let i = 2; i < L.length - 2; i++) { const calm = [-1, 0, 1, 2].every((k) => L[i + k].t - L[i + k - 1].t < 30) /* 手只在畫面順的時候判：搖骰子、推牌本來就快，中間少畫幾格，量起來就像彈了一下 */; for (const b of L[i].m) { const P = [-2, -1, 0, 1, 2].map((k) => L[i + k].m.find((x) => x.id === b.id)!); if (P.some((x) => !x || !x.v)) continue; const h = pop(P.map((x) => x.q), turn), n = calm ? Math.max(pop(P.map((x) => x.l), far), pop(P.map((x) => x.r), far)) : 0; if (h > head || n > HAND && n > hand) at = L[i].t; head = Math.max(head, h); hand = Math.max(hand, n); } } return { head, hand, at }; };
const judge = (what: string, L: Frame[]) => { const f = flick(L), n = L.length; ok(n > 60 && L.some((x) => x.m.some((y) => y.v)), `${what}：量到了（${n} 格）`); ok(f.head < HEAD && f.hand < HAND, `${what}：沒有哪一格突然不一樣（頭最多彈 ${f.head.toFixed(1)} 度${f.head < HEAD && f.hand < HAND ? "" : `，第 ${f.at.toFixed(0)} 毫秒`}、手 ${f.hand.toFixed(2)}）`); };
const V: Record<string, [number, number, number]> = { 電腦: [1440, 900, 1], 直拿: [393, 852, 2], 橫拿: [844, 390, 2] };
for (const z of Object.keys(V)) if (!only || only === z) { const [w, h, dpr] = V[z], p = await Page.start({ w, h, dpr, mobile: z !== "電腦", extra: { "/mahjong/show_start.js": "../scripts/_mjwait.js", ...extra } }); try {
  await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(300); await p.eval("document.getElementById('lbSolo').click()"); await p.until("window.__wait&&__wait.on", "假房間", 40000); await sleep(1500);
  for (const [n, who] of [[2, "對面"], [3, "右邊"], [4, "左邊"]] as [number, string][]) judge(`${z}・${who}走進來坐下`, await p.eval<Frame[]>(REC("__wait.K.S", `__wait.set({n:${n}})`, "t-t0>4600")));
  if (z === "電腦") judge(`${z}・走到一半被移除（坐下再起身）`, await p.eval<Frame[]>(REC("__wait.K.S", "__wait.set({n:3});setTimeout(()=>{__wait.set({n:4});setTimeout(()=>__wait.set({n:3}),1500)},2600)", "t-t0>9000")));
} catch (e) { ok(false, `${z}：${String(e).slice(0, 400)}`); } ok(!p.logs.some((l) => /^(例外|error)/.test(l)), `${z}：沒有錯誤${p.logs.slice(0, 2).join("|")}`); await p.close(); }
/* 真的單機開一桌：抓位的時候站起來走去新的椅子坐下 */
if (!only || only === "抓位") { const p = await Page.start({ extra }), G = "MJ.SHOW.bag.grab"; try {
  await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await p.eval("document.getElementById('lbSolo').click()"); await p.until("MJ.at==='start'&&MJ.SHOW.can('grab')", "抓位載到了", 20000); await sleep(1500);
  /* 固定抽法：要有人真的換位子 */ await p.eval("{let a=7919*3;const S=MJ.SHOW,o=S.can;S.can=k=>{if(k==='grab')Math.random=()=>{a=(a+0x6D2B79F5)|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};return o.call(S,k)}}");
  await p.eval("(document.querySelector('.r2 [data-k=go]')||document.getElementById('go')).click()"); await p.until(`${G}&&${G}.live`, "開演", 20000); await p.until(`${G}.mine||${G}.M.some(m=>m.trip)`, "輪到我抓", 20000); await p.eval("(document.querySelector('.gr-p button')||{click(){}}).click()");
  const L = await p.eval<Frame[]>(REC("MJ.TB.debug().S", "window.__w=0", `(${G}&&${G}.M.some(m=>m.trip)?(__w=1,window.__e=0):__w&&(window.__e=window.__e||t)&&t-window.__e>3600)`)); ok(await p.eval("!!window.__w"), "抓位：有人站起來走"); judge("抓位・換到新的椅子坐下、鏡頭落座", L);
} catch (e) { ok(false, `抓位：${String(e).slice(0, 400)}`); } ok(!p.logs.some((l) => /^(例外|error)/.test(l)), `抓位：沒有錯誤${p.logs.slice(0, 2).join("|")}`); await p.close(); }
console.log(bad ? `壞了 ${bad} 條` : "全部過"); Deno.exit(bad ? 1 : 0);
