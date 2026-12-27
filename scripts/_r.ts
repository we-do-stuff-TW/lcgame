import { Page, sleep } from "./_mahjong.ts";
const p = await Page.start({ reduced: true }); const E = "MJ.SHOW.kit('emote').emote";
await p.go("/mahjong/?seed=9&ppl=/__ppl/"); await p.until("window.MJ&&MJ.mine", "輪到我", 60000); await p.until("MJ.SHOW.bag.sit&&MJ.SHOW.bag.sit.missing()===0", "人到齊", 30000); await sleep(3000);
for (const n of ["finger", "rain", "pray"]) { console.log(n, await p.eval(`(async()=>{const e=${E},k=MJ.SHOW.kit('sit'),A=k.P[2].a,o=[];const r=e.act(2,'${n}');for(let i=0;i<8;i++){await new Promise(r=>setTimeout(r,100));o.push([A.acting,e.props,!!A.fingers,+A.hand('Right').y.toFixed(2)].join('/'))}return r+' '+o.join('  ')})()`)); await sleep(2500); }
if (Deno.args[0]) { await p.eval(`${E}.act(2,'finger')`); await sleep(500); await p.shot(Deno.args[0]); }
console.log(p.logs.slice(-4).join("\n").slice(0, 600)); await p.close(); Deno.exit(0);
