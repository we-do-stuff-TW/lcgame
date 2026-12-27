// 排七：開真的那一頁，從開場選人數、坐下，真的點牌打完整場。
//   deno run -A scripts/sevens_play.ts [d|p|q|s|t] [幾人] [幾局] [reduced]
// 從大廳按「一個人打」進去。每次輪到我都查：手上每張都點得到、該亮的亮、沒有東西疊在一起、沒有東西出畫面；每一手之後所有牌都走到定位。
// 中途做三件事：重新整理（要回到同一副牌）、離開再回來（一樣）、結算完重新整理（總分不能加兩次）。
// 要弄壞來驗它會不會紅：SWAP=/sevens/table.js=/private/…/壞掉的.js，換掉的只有它看到的那份，本尊不動。
// 抓不到：真手機的手感、順不順、聲音好不好聽。
import { Page, sleep } from "./_mahjong.ts";
const [dev = "d", N = "4", R = "1", red] = Deno.args, SHOT = Deno.env.get("SHOT");
const S: Record<string, [number, number, number, boolean]> = { d: [1440, 900, 1, false], p: [393, 659, 2, true], q: [393, 852, 2, true], s: [667, 375, 2, true], t: [1024, 768, 1, true] }, [w, h, dpr, mobile] = S[dev];
const p = await Page.start({ w, h, dpr, mobile, reduced: !!red, extra: Object.fromEntries((Deno.env.get("SWAP") ?? "").split(",").filter(Boolean).map((x) => x.split("="))) }), bad: string[] = [], tag = `${dev}${N}`;
const press = async (sel: string, what: string) => { const r = await p.eval(`(()=>{const e=${sel};if(!e||!e.offsetWidth)return null;const b=e.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2,t=document.elementFromPoint(x,y);return {x,y,w:b.width,h:b.height,hit:t===e||e.contains(t)}})()`); if (!r) throw new Error("沒有這顆：" + what); if (!r.hit) bad.push("被蓋住點不到：" + what); if (r.h < 43) bad.push(`${what} 只有 ${r.h} 高`); mobile ? await p.tap(r.x, r.y) : await p.click(r.x, r.y); };
const btn = (scope: string, t: string) => `[...document.querySelectorAll('${scope} button')].find(b=>b.textContent===${JSON.stringify(t)})`;
const shot = (n: string) => SHOT ? p.shot(`${SHOT}/${tag}-${n}.png`) : null;
const state = () => p.eval("JSON.stringify([SV.M,SV.G])");
const open = async () => { await p.go("/sevens/"); await p.until("window.__ready&&SV.at==='lobby'", "牌桌載好", 40000); await press(btn(".lobby", "一個人打"), "一個人打"); await p.until("SV.at==='start'", "開場"); await sleep(150); };
let mine = 0, thin = 999, hands = 0; const t0 = Date.now();
try {
  await open(); await shot("start"); await press(btn("#pick", N + " 人"), N + " 人"); if (/^(1|5|10)$/.test(R)) await press(btn("#pick", R + " 局"), R + " 局"); else { await p.eval(`localStorage.setItem("sv.pref",JSON.stringify({n:${N},rounds:${R}}))`); await open(); } await sleep(200); await press("document.querySelector('#go')", "坐下"); await sleep(500);
  for (let hand = 0; hand < +R; hand++) {
    await p.eval("SV.T.speed(6)"); let k = 0;
    for (;;) {
      await p.until("SV.choosing||SV.phase==='done'", "輪到我或打完", 40000); if (await p.eval("SV.phase==='done'")) break; await p.until("SV.T.still()", "牌都停好", 8000);
      if (!hand && k === 3) { const a = await state(); await open(); if (!(await p.eval("document.querySelector('#go').textContent==='回到牌桌'"))) bad.push("重新整理後沒有「回到牌桌」"); await shot("resume"); await press("document.querySelector('#go')", "回到牌桌"); await p.until("SV.choosing", "回來輪到我", 15000); if (a !== await state()) bad.push("重新整理後不是同一副牌"); await p.eval("SV.T.speed(6)"); await p.until("SV.T.still()", "停好", 8000); }
      if (!hand && k === 5) { const a = await state(); await press("document.querySelector('#back')", "離開"); await sleep(500); await press("document.querySelector('#go')", "回到牌桌"); await p.until("SV.choosing", "回來輪到我", 15000); if (a !== await state()) bad.push("離開再回來不是同一副牌"); await p.until("SV.T.still()", "停好", 8000); await sleep(450); }
      const r = await p.eval(`(()=>{const {T,E,G}=SV,hand=T.order(),o=E.options(G,0),ok=o.play||o.cover,b=[],thin=[],S=T.debug().S;
        hand.forEach(id=>{const c=T.slot(id);let lo=null,hi=null;for(let x=-c.w/2;x<=c.w/2;x+=1)for(const y of [-c.h*.42,-c.h*.30])if(T.pick(c.x+x,c.y+y)===id){lo=lo===null?x:Math.min(lo,x);hi=Math.max(hi??x,x);}
          if(lo===null)b.push('點不到 '+E.nameOf(id));else thin.push(hi-lo+1);const m=S.cards[id];if(ok.includes(id)?m.dim>.01:m.dim<.3)b.push('明暗不對 '+E.nameOf(id));if(c.x-c.w/2<0||c.x+c.w/2>${w}||c.y+c.h/2>${h}+c.h*.1)b.push('出畫面 '+E.nameOf(id));});
        S.cards.forEach(c=>{if(c.p.distanceTo(T.debug().home(c.id).p)>.004)b.push('沒走到位 '+E.nameOf(c.id));});
        if(document.querySelector('#say').classList.contains('on')!==!!o.cover)b.push('「蓋一張」該不該出現');
        const R=e=>e.getBoundingClientRect(),se=[...document.querySelectorAll('.seat')],bars=[...document.querySelectorAll('#bar button,#bar .now')],hit=(a,c)=>a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1,left=Math.min(...hand.map(x=>{const q=T.slot(x);return q.x-q.w/2}));
        /* 對手的牌在畫面上的範圍：不准被頂列的字蓋到，也不准跑出上緣 */
        const box=ids=>{let l=1e9,t=1e9,r=-1e9,d=-1e9;for(const id of ids){const c=S.cards[id];for(const x of [-.5,.5])for(const y of [-.71,.71]){const v=c.p.clone().set(x*c.s,y*c.s,0).applyQuaternion(c.q).add(c.p).project(S.camera),X=(v.x*.5+.5)*${w},Y=(-v.y*.5+.5)*${h};l=Math.min(l,X);r=Math.max(r,X);t=Math.min(t,Y);d=Math.max(d,Y);}}return {left:l,right:r,top:t,bottom:d}};
        for(let s=1;s<G.n;s++){if(!G.hands[s].length)continue;const a=box(G.hands[s]),nm=se[s].innerText;if(a.top<-2||a.left<-2||a.right>${w}+2)b.push('對手的牌出畫面 '+nm);bars.forEach(c=>{if(hit(a,R(c)))b.push('頂列蓋到對手的牌 '+nm+'／'+(c.innerText||'返回'))});}
        se.forEach((a,i)=>{se.slice(i+1).forEach(c=>{if(hit(R(a),R(c)))b.push('名牌疊到 '+a.innerText+'／'+c.innerText)});bars.forEach(c=>{if(hit(R(a),R(c)))b.push('名牌被頂列蓋到 '+a.innerText)});if(R(a).bottom>T.handTop()&&R(a).right>left)b.push('名牌壓到手牌 '+a.innerText)});
        const sy=document.querySelector('#say');if(sy.classList.contains('on')){const g=document.createRange();g.selectNodeContents(sy);const t=g.getBoundingClientRect();se.forEach(x=>{if(hit(t,R(x)))b.push('「蓋一張」壓到名牌 '+x.innerText)});hand.forEach(id=>{const c=T.slot(id),y=c.y-c.h/2-(ok.includes(id)?c.h*.085:0);if(c.x-c.w/2<t.right&&c.x+c.w/2>t.left&&y<t.bottom-3)b.push('「蓋一張」壓到手牌')})}
        const E2=[];G.board.forEach((t,k)=>{if(t)for(let v=t[0];v<=t[1];v++)E2.push(E.idOf(k,v))});E2.forEach(id=>{const a=box([id]);se.forEach(x=>{const c=R(x);if(Math.min(a.right,c.right)-Math.max(a.left,c.left)>4&&Math.min(a.bottom,c.bottom)-Math.max(a.top,c.top)>4)b.push('名牌壓到桌上的牌 '+x.innerText+'／'+E.nameOf(id))})});
        const id=ok[ok.length*.5|0],c=T.slot(id);let q=null;for(let x=-c.w/2+3;x<c.w/2&&!q;x+=2)if(T.pick(c.x+x,c.y-c.h*.36)===id&&T.pick(c.x+x+4,c.y-c.h*.36)===id)q=[c.x+x+2,c.y-c.h*.36];return {b,thin:Math.min(...thin),q,id};})()`);
      bad.push(...r.b); thin = Math.min(thin, r.thin); mine++; k++; if (k === 1 && !hand) await shot("first"); if (k === 7 && !hand) await shot("mid");
      if (!r.q) { bad.push("該亮的那張點不到"); break; } mobile ? await p.tap(r.q[0], r.q[1]) : await p.click(r.q[0], r.q[1]);
      await p.until(`!SV.G.hands[0].includes(${r.id})||SV.phase!=='play'`, "我點的那張有出去", 4000); if (bad.length > 8) break;
    }
    if (bad.length > 8) break; hands++;
    if (!hand) { /* 結算完重新整理：同一局再翻一次，總分不能多加 */ const a = await state(); await open(); await press("document.querySelector('#go')", "回到牌桌"); await p.eval("SV.T.speed(6)"); await p.until("SV.phase==='done'", "再翻一次", 30000); if (a !== await state()) bad.push("結算後重新整理，內容變了"); }
    await p.until("SV.T.still()", "停好", 8000); await sleep(450); await shot("over" + hand);
    bad.push(...await p.eval(`(()=>{const R=SV.G.result,b=[],o=[...document.querySelectorAll('.seat,.foot .big,.foot .win,#bar button,#bar .now')].filter(e=>e.offsetWidth).map(e=>[e.className+' '+e.innerText.replace(/\\s+/g,' '),e.getBoundingClientRect()]);if(R.delta.reduce((x,y)=>x+y,0))b.push('輸贏加起來不是 0');for(let i=0;i<o.length;i++){const a=o[i][1];if(a.left<0||a.right>innerWidth+.5||a.bottom>innerHeight+.5)b.push('出畫面 '+o[i][0]);for(let j=i+1;j<o.length;j++){const c=o[j][1];if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)b.push(o[i][0]+' 疊到 '+o[j][0]);}}const fr=[...document.querySelectorAll('.foot>*')].map(e=>e.getBoundingClientRect());const T=SV.T,S=T.debug().S,pt=(c,x,y)=>{const v=c.p.clone().set(x*c.s,y*c.s,0).applyQuaternion(c.q).add(c.p).project(S.camera);return [(v.x*.5+.5)*innerWidth,(-v.y*.5+.5)*innerHeight]};SV.G.cover.forEach((l,s)=>l.forEach((id,i)=>{const c=S.cards[id],[x,y]=pt(c,-.38,.56),[r]=pt(c,.5,0),[lf]=pt(c,-.5,0);if(lf<-1||r>innerWidth+1||y<0)b.push('翻開的牌出畫面 '+SV.E.nameOf(id));if(!s){const [bx,by]=pt(c,0,-.71);fr.forEach(q=>{if(q.width&&bx+(r-lf)/2>q.left&&bx-(r-lf)/2<q.right&&by>q.top+2)b.push('我翻開的牌被下面的字壓到 '+(by-q.top).toFixed(0))})}o.forEach(k=>{const q=k[1];if(x>q.left+1&&x<q.right-1&&y>q.top+1&&y<q.bottom-1)b.push('翻開的牌被蓋住 '+SV.E.nameOf(id)+'／'+k[0])});}));return b;})()`));
    /* 名牌塞得下最長的數字嗎：假裝每家都蓋爆、×16，量完還原 */
    bad.push(...await p.eval(`(()=>{const R=SV.G.result,old=R.pay,on=SV.T.debug().S.onPlates,b=[];R.pay=old.map((x,s)=>s===R.win?x:{...x,base:88,mul:16,amt:1408});on();const o=[...document.querySelectorAll('.seat,#bar button,#bar .now,.foot>*')].map(e=>[e.innerText.replace(/\\s+/g,' '),e.getBoundingClientRect()]);o.forEach(([n,a],i)=>{if(a.left<0||a.right>innerWidth)b.push('數字最長時出畫面 '+n);o.slice(i+1).forEach(([m,c])=>{if(a.left<c.right-1&&c.left<a.right-1&&a.top<c.bottom-1&&c.top<a.bottom-1)b.push('數字最長時 '+n+' 疊到 '+m)})});R.pay=old;on();return b;})()`));
    await press("document.querySelector('#bScore')", "計分"); await sleep(300); if (!hand) await shot("score"); const rows = await p.eval("document.querySelectorAll('.log tbody tr').length"); if (rows !== hand + 1) bad.push(`計分表 ${rows} 列，應該 ${hand + 1}`); await press("document.querySelector('#dlgX')", "關閉"); await sleep(100);
    const lastOne = hand + 1 === +R; await press("document.querySelector('#foot .big')", lastOne ? "看結果" : "下一局"); await sleep(300);
  }
  if (hands === +R) { await p.until("!document.querySelector('#res').hidden", "整場結果", 5000); await sleep(400); await shot("final");
    bad.push(...await p.eval(`(()=>{const M=SV.M,b=[];if(M.round!==${R}||M.log.length!==${R})b.push('局數不對');if(M.total.reduce((x,y)=>x+y,0))b.push('總分加起來不是 0');const t=[...document.querySelectorAll('.rank b')].map(e=>+e.textContent.replace('−','-'));if(t.some((x,i)=>i&&x>t[i-1])||t.length!==M.n)b.push('名次沒照分數排');if(localStorage.getItem('sv.save'))b.push('整場打完還留著存檔');return b;})()`));
    await press(btn("#res", "看計分"), "看計分"); await sleep(250); { const n = await p.eval("document.querySelectorAll('.log tbody tr').length"); if (n !== +R) bad.push(`整場結果頁的計分表 ${n} 列，應該 ${R}`); } await press("document.querySelector('#dlgX')", "關閉"); await sleep(100);
    /* 最擠的情形：固定找一副有對手蓋七張以上的，翻開後每張的點數都要露得出來（露出的寬或高 ≥ 牌寬的 .2，剛好是角標那麼寬） */
    bad.push(...await p.eval(`(async()=>{const {E,T}=SV,b=[];let G;for(let k=1;;k++){const r=E.rng(k);G=E.startHand(E.newMatch({n:${N}}),E.shuffled(r));while(G.phase==='play')E.act(G,G.turn,E.think(G,G.turn,r));if(Math.max(...G.cover.slice(1).map(l=>l.length))>6)break;}
      await T.load(G);await T.reveal(()=>{});const S=T.debug().S,pt=(c,x,y)=>{const v=c.p.clone().set(x*c.s,y*c.s,0).applyQuaternion(c.q).add(c.p).project(S.camera);return [(v.x*.5+.5)*innerWidth,(-v.y*.5+.5)*innerHeight]};
      G.cover.forEach((l,s)=>l.forEach((id,i)=>{const c=S.cards[id],[x,y]=pt(c,-.5,.71),[r]=pt(c,.5,.71);if(x<-1||r>innerWidth+1||y<0||pt(c,0,-.71)[1]>innerHeight)b.push('最擠那副：出畫面 第 '+s+' 家');if(l[i+1]===undefined)return;const [nx,ny]=pt(S.cards[l[i+1]],-.5,.71),d=Math.max(nx-x,ny-y);if(d<(r-x)*.2)b.push('最擠那副：第 '+s+' 家 '+l.length+' 張，每張只露 '+d.toFixed(1)+'／'+(r-x).toFixed(0));}));return [...new Set(b)];})()`)); await p.eval("document.querySelector('#res').style.opacity=0"); await shot("worst"); await p.eval("document.querySelector('#res').style.opacity=''");
    await press(btn("#res", "離開"), "離開"); await sleep(500); if (!(await p.eval("document.querySelector('#go').textContent==='坐下'&&!document.querySelector('#start').hidden"))) bad.push("離開後沒回到開場"); await press("document.querySelector('#go')", "坐下"); await p.until("SV.phase==='play'", "再開一場", 8000);
    for (const [id, n] of [["bPref", "設定"], ["bRules", "規則"]]) { await press(`document.querySelector('#${id}')`, n); await sleep(300); await shot(id); if (await p.eval("(()=>{const e=document.querySelector('#dlgB');return e.scrollWidth>e.clientWidth+1})()")) bad.push(n + " 左右溢出"); await press("document.querySelector('#dlgX')", "關閉"); await sleep(80); }
  }
} catch (e) { bad.push((e as Error).message); await shot("fail"); }
bad.push(...p.logs.filter((l) => !/GPU stall|GL Driver/.test(l)));
console.log(`${bad.length ? "✗" : "✓"} ${dev} ${N} 人 ${hands}/${R} 局${red ? " 減少動態" : ""}：我出 ${mine} 手、最窄露出 ${thin} 點、${((Date.now() - t0) / 1000).toFixed(0)} 秒${bad.length ? "\n   " + [...new Set(bad)].slice(0, 9).join("\n   ") : ""}`);
await p.close(); Deno.exit(bad.length ? 1 : 0);
