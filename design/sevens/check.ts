// 真的點牌，從發牌打到結算：deno run -A design/sevens/check.ts <d|p|q|s> <幾人> <board> <play> <full> <over> [reduced]
// 每次輪到我都查：手上每張都點得到（點它露出來的地方＝點到它）、露出來的寬度、該亮的亮；每一手之後所有牌都走到定位。
import { Page, sleep } from "../../scripts/_mahjong.ts";
const [dev = "d", n = "4", board = "a", play = "a", full = "a", over = "a", red] = Deno.args;
const S: Record<string, [number, number, number, boolean]> = { d: [1440, 900, 1, false], p: [393, 659, 2, true], q: [393, 852, 2, true], s: [667, 375, 2, true] }, [w, h, dpr, mobile] = S[dev];
const p = await Page.start({ w, h, dpr, mobile, reduced: !!red, extra: { "/sevens.html": Deno.env.get("PAGE") ?? "../design/sevens/index.html" } }), bad: string[] = [];
await p.go(`/sevens.html#n=${n}&q=1&board=${board}&play=${play}&full=${full}&over=${over}`); await p.until("window.__ready", "牌桌載好", 40000);
await p.eval("__d.T.speed(6);document.querySelector('#more').click()"); await sleep(200); await p.eval("document.querySelector('#fresh').click()");
let mine = 0, thin = 999, covered = 0; const t0 = Date.now();
for (;;) {
  await p.until("__d.choosing||__d.phase==='done'", "輪到我或打完", 30000); if (await p.eval("__d.phase==='done'")) break;
  await p.until("__d.T.still()", "牌都停好", 8000);
  const r = await p.eval(`(()=>{const {T,E,G}=__d,h=T.order(),o=E.options(G,0),ok=o.play||o.cover,b=[],thin=[];const S=T.debug().S;
    h.forEach((id,i)=>{const c=T.slot(id);let lo=null,hi=null;for(let x=-c.w/2;x<=c.w/2;x+=1)for(const y of [-c.h*.42,-c.h*.30]){if(T.pick(c.x+x,c.y+y)===id){lo=lo===null?x:Math.min(lo,x);hi=Math.max(hi??x,x);}}
      if(lo===null)b.push('點不到 '+E.nameOf(id));else thin.push(hi-lo+1);const m=S.cards[id];if(ok.includes(id)?m.dim>.01:m.dim<.3)b.push('明暗不對 '+E.nameOf(id));if(c.x-c.w/2<0||c.x+c.w/2>${w}||c.y+c.h/2>${h}+c.h*.1)b.push('出畫面 '+E.nameOf(id));});
    S.cards.forEach(c=>{const g=T.debug().home(c.id);if(c.p.distanceTo(g.p)>.004)b.push('沒走到位 '+E.nameOf(c.id));});
    const say=document.querySelector('#say'),on=say.classList.contains('on');if(on!==!!o.cover)b.push('「蓋一張」該不該出現');
    const id=ok[ok.length*.5|0],c=T.slot(id);let q=null;for(let x=-c.w/2+3;x<c.w/2&&!q;x+=2)if(T.pick(c.x+x,c.y-c.h*.36)===id&&T.pick(c.x+x+4,c.y-c.h*.36)===id)q=[c.x+x+2,c.y-c.h*.36];const R=e=>e.getBoundingClientRect(),se=[...document.querySelectorAll('.seat')],pb=[...document.querySelectorAll('#panel button')],hit=(a,c)=>{a=R(a);c=R(c);return a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1};se.forEach((a,i)=>{se.slice(i+1).forEach(c=>{if(hit(a,c))b.push('名牌疊到 '+a.innerText+'／'+c.innerText)});pb.forEach(c=>{if(hit(a,c))b.push('名牌被選項蓋到 '+a.innerText)});if(R(a).bottom>T.handTop()&&R(a).right>Math.min(...h.map(x=>{const q=T.slot(x);return q.x-q.w/2})))b.push('名牌壓到手牌 '+a.innerText)});return {b,thin:Math.min(...thin),q,cover:!!o.cover,left:h.length,id};})()`);
  bad.push(...r.b); thin = Math.min(thin, r.thin); covered += r.cover ? 1 : 0; mine++;
  if (!r.q) { bad.push("該亮的那張點不到"); break; }
  mobile ? await p.tap(r.q[0], r.q[1]) : await p.click(r.q[0], r.q[1]);
  await p.until(`!__d.G.hands[0].includes(${r.id})||__d.phase!=='play'`, "我點的那張有出去", 4000).catch((e) => { bad.push("點了沒出：" + e.message); });
  if (bad.length > 6) break;
}
const end = await p.eval(`(()=>{const R=__d.G.result;if(!R)return null;const t=[...document.querySelectorAll('#res .line,.seat:not([hidden])')].map(e=>e.innerText.replace(/\\s+/g,' ')),o=[...document.querySelectorAll('.seat:not([hidden]),.foot .big,.foot .win')].filter(e=>e.offsetWidth).map(e=>[e.className,e.getBoundingClientRect()]),hit=[];for(let i=0;i<o.length;i++){const a=o[i][1];if(a.left<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)hit.push('出畫面 '+o[i][0]);for(let j=i+1;j<o.length;j++){const b=o[j][1];if(a.left<b.right-1&&b.left<a.right-1&&a.top<b.bottom-1&&b.top<a.bottom-1)hit.push(o[i][0]+' 疊到 '+o[j][0]);}}return {zero:R.delta.reduce((a,b)=>a+b,0),t,hit};})()`);
if (end) { if (end.zero !== 0) bad.push("輸贏加起來不是 0"); bad.push(...end.hit); }
await p.shot(`${Deno.env.get("SHOTS") || Deno.makeTempDirSync()}/end-${dev}${n}${board}${play}${full}${over}.png`);
bad.push(...p.logs.filter((l) => !/GPU stall|GL Driver/.test(l)));
console.log(`${bad.length ? "✗" : "✓"} ${dev} ${n} 人 ${board}${play}${full}${over}${red ? " 減少動態" : ""}：我出 ${mine} 手（蓋 ${covered}）、最窄露出 ${thin} 點、${((Date.now() - t0) / 1000).toFixed(0)} 秒\n   ${end?.t.join(" ｜ ")}${bad.length ? "\n   " + [...new Set(bad)].slice(0, 8).join("\n   ") : ""}`);
await p.close(); Deno.exit(bad.length ? 1 : 0);
