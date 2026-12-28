// 表情動作：MJ_PEOPLE=<素材資料夾> deno run -A scripts/mahjong_emote.ts [存圖的資料夾]
//   solo    八個都從畫面上點：自己升上來、做完走掉、不留東西；做的時候照樣打牌；快速鍵不相撞；桌邊三家也各做一輪
//   sizes   六種畫面大小：入口與那一排不壓到手牌、名牌、計台牌，手指點得到（44）；自己站的地方不蓋到名牌，臉低下去不蓋到手牌的字；先算的頭跟擺出來的同一個地方
//   match   一個人打三分鐘以內能打幾局算幾局，四家不停亂點：每一步都對帳
//   cut     做到一半換成別的，手和頭不准跳過去
//   reduced 減少動態：一格到位、停一下就走
//   none    沒有人物素材：入口不出現，照樣開局
//   net     連線：甲做、乙看到坐在那個位子上的人做；亂塞的廣播（表上沒有的名字、不在桌上的人、冒充自己、狂洗）都不理，牌局照打
//   ONLY=solo,net 只跑那幾段（net 開兩台 Chrome，其他一段一台）。抓不到的：好不好笑、聲音好不好聽、真手機、線上的頻道准不准廣播。這支的輸出不印任何人的名字
import { Player, startNet } from "./_mjnet.ts";
import { Page, sleep } from "./_mahjong.ts";
const OUT = Deno.args[0], PPL = Deno.env.get("MJ_PEOPLE"); let bad = 0; if (!PPL) { console.log("要給 MJ_PEOPLE"); Deno.exit(1); }
const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
// deno-lint-ignore no-explicit-any
type Any = any;
const quiet = (l: string[], who = "") => { const e = [...new Set(l)].filter((x) => /^(例外|error|載不到)/.test(x) && !/ERR_ABORTED/.test(x)); ok(!e.length, who + "主控台零錯誤" + (e.length ? "：" + e.join(" | ").slice(0, 500) : "")); };
const E = "MJ.SHOW.kit('emote').emote", GO = "MJ.mine&&(MJ.mine.answer(MJ.E.think(MJ.G,0)),1)", NAMES = "[...document.querySelectorAll('.em-row button')].map(b=>b.dataset.k)";
const start = async (p: Page, q = "?ppl=/__ppl/&audit", watch = "") => { await p.go("/mahjong/" + q); await p.until("window.MJ&&!document.getElementById('lobby').hidden", "大廳", 40000); await p.eval("localStorage.removeItem('mj.save');document.getElementById('lbSolo').click()"); await p.until("!document.getElementById('start').hidden", "開場"); await p.eval("document.getElementById('go').click()"); if (watch) await p.eval(watch); await p.until("MJ.G&&MJ.mine", "輪到我", 120000); };
const ready = (p: Page | Player) => p.until(`MJ.SHOW.kit('emote')&&${E}&&${E}.me&&!document.querySelector('.em-go').hidden`, "自己載好、入口出來", 40000);
/** 桌面靜下來再對帳（等牌的時候他們會自己理牌，等到一個大家都沒拿著的空檔）：牌畫的位置跟牌桌記的一樣、跟引擎一樣 */
const calm = async (p: Page | Player, what: string) => { let r: Any = {}; for (let i = 0; i < 240; i++) { r = await p.eval<Any>("(()=>{const S=MJ.TB.debug().S,b=MJ.SHOW.kit('sit').body,m=S.im.instanceMatrix.array;return{hold:[...b.ov.values()].map(o=>o.id+o.mode),off:S.tiles.filter(t=>!t.busy&&t.goal&&!t.want&&!t.lift&&!b.ov.has(t.id)&&Math.hypot(m[t.id*16+12]-t.p.x,m[t.id*16+14]-t.p.z)>.05).map(t=>t.id),act:[1,2,3].map(r=>b.rigs[r]?b.rigs[r].A.acting:'')}})()"); if (!r.hold.length && !r.off.length) break; await sleep(60); } ok(!r.hold.length && !r.off.length, `${what}：沒有牌留在半空${r.hold.length || r.off.length ? ` ${JSON.stringify(r)}` : ""}`); };
const mid = (p: Page | Player, sel: string) => p.eval<{ x: number; y: number }>(`(()=>{const r=document.querySelector(${JSON.stringify(sel)}).getBoundingClientRect();return{x:r.left+r.width/2,y:r.top+r.height/2}})()`);

/** 發牌發到一半才掛上來（檔案晚到、重新整理）會先補聽到一次 restore：照樣叫一次，後面幾次拿牌的時候入口不准在 */
const LATE = "(()=>{window.__late=[];(function f(){const K=MJ.SHOW.kit('emote');if(!K||!K.emote)return requestAnimationFrame(f);let n=0;K.hear('take',()=>{if(++n===2){K.ears.restore.forEach(f=>f(MJ.G));__late.push('補聽之後入口'+(document.querySelector('.em-go').hidden?'不在':'在'))}else if(n>2&&!document.querySelector('.em-go').hidden)__late.push('第'+n+'次拿牌入口還在')})})()})()";

const solo = async () => {
  const p = await Page.start();
  try {
    await start(p, undefined, LATE); await ready(p); const late = await p.eval<string[]>("__late"); ok(late.length === 1 && late[0] === "補聽之後入口在", `發牌發到一半：入口不在（${late}）`); const names = await p.eval<string[]>(NAMES); ok(names.length === 8, `表上有八個：${names}`); const base = await p.eval<Any>("({n:MJ.TB.debug().S.scene.children.length})");
    for (const n of names) {
      const a = await mid(p, ".em-go"); await p.click(a.x, a.y); await p.until("!document.querySelector('.em-row').hidden", "點開"); await sleep(260); const b = await mid(p, `.em-row [data-k=${n}]`); await p.click(b.x, b.y);
      const up = await p.eval<Any>(`(async()=>{const t0=performance.now();let top=0,did="",slab=0;while(performance.now()-t0<900){top=Math.max(top,${E}.up);MJ.TB.debug().S.scene.traverse(o=>{if(o.isSprite&&!o.isLine2)slab++});did=did||${E}.me.a.acting;await new Promise(r=>requestAnimationFrame(r))}return{top,did,slab,open:!document.querySelector('.em-row').hidden}})()`);
      const ms = await p.until(`${E}.up===0&&!${E}.props`, n + " 做完走掉", 20000); if (up.top < .9 || up.did !== n || up.open || up.slab) ok(false, `${n}：升到 ${up.top.toFixed(2)}、在做「${up.did}」、那一排還開著 ${up.open}、煙會被當成實心的板子 ${up.slab}`);
      await sleep(Math.max(0, 750 - ms));
    }
    const T = await p.eval<number[]>(`import("/mahjong/actor_acts.js").then(m=>${JSON.stringify(names)}.map(n=>m.ACTS[n](${E}.me.a,{}).T))`); ok(T.every((t) => t >= 1200 && t <= 3100), `每個一到三秒：${T}`);
    ok((await p.eval<Any>("({n:MJ.TB.debug().S.scene.children.length})")).n === base.n, "八個都點過，場景裡沒有留東西");
    // 桌邊三位都換人：我自己的模型不准被一起收走（收走的話圖的寬變成 0，出場是一個黑人）
    { const w = await p.eval<Any>(`(async()=>{const e=${E},ch=e.me.ch,k=MJ.SHOW.kit("sit"),m=await MJ.PPL.model(ch),L=["p01","p02","p03","p04","p05"].filter(x=>x!==ch),z=ms=>new Promise(r=>setTimeout(r,ms)),put=async c=>{MJ.SHOW.emit("seats",[0,1,2,3].map(r=>({ch:r?c[r-1]:ch})));for(let i=0;i<200&&![1,2,3].every(r=>k.P[r]&&k.P[r].ch===c[r-1]);i++)await z(50)},was=[1,2,3].map(r=>k.P[r].ch);await put(L.slice(0,3));await put(L.slice(1,4));const r={same:(await MJ.PPL.model(ch))===m,w:m.skin.image.width,gone:0};await put(was);return r})()`); ok(w.same && w.w > 0, `桌邊三位都換過，我自己的還在（貼圖寬 ${w.w}）`); }
    // 打牌快速鍵：開著、關著都不能被這裡吃掉，也不能反過來把動作叫出來
    const act = `${E}.up>0`; await p.until("MJ.mine", "輪到我");
    for (const k of ["h", "k", "p", "c", "ArrowLeft", "ArrowRight", "Escape"]) await p.key(k); await sleep(150); ok(!await p.eval(act) && await p.eval("document.querySelector('.em-row').hidden"), "快速鍵不會叫出動作"); await p.eval("document.querySelectorAll('dialog[open]').forEach(d=>d.close())");
    const a = await mid(p, ".em-go"); await p.click(a.x, a.y); await sleep(260); const c = await mid(p, ".em-row [data-k=slam]"); await p.click(c.x, c.y); await sleep(200); ok(await p.eval("!document.activeElement||document.activeElement===document.body"), "點完焦點放掉：下一個 Enter 還是打牌");
    // 做到一半照樣打牌
    await p.until("MJ.mine&&MJ.mine.own", "輪到我打", 60000); await sleep(900); const w = await p.eval<Any>(`(async()=>{const e=${E},z=ms=>new Promise(r=>setTimeout(r,ms));for(let i=0;i<300&&!(e.act(0,"slam"));i++)await z(20);while(e.up<.6)await z(5);const R=MJ.G.p[0].river,n=R.length,t=performance.now();MJ.mine.answer({t:"discard",id:MJ.G.p[0].hand[0]});while(MJ.G.p[0].river.length===n&&performance.now()-t<3000)await z(4);return{n:MJ.G.p[0].river.length-n,ms:performance.now()-t,up:e.up}})()`); ok(w.n === 1 && w.ms < 250 && w.up > .1, `動作做到一半，牌照樣打得出去（${w.ms | 0} 毫秒）`); await p.until("MJ.mine||MJ.G.phase==='over'", "下一次輪到我", 60000); await calm(p, "做完"); ok((await p.eval<string[]>("MJ.TB.audit(MJ.G)")).length === 0, "桌面跟引擎一樣");
    // 桌邊三家：每個都做得出來、做完回到平常
    { const miss: string[] = []; for (const n of names) { await p.until("[1,2,3].every(r=>/^(|idle|think|sort|talk|relax|still)$/.test(MJ.SHOW.kit('sit').body.rigs[r].A.acting))", "三家都閒著", 12000); const got = await p.eval<number[]>(`(async()=>{const A=r=>MJ.SHOW.kit('sit').body.rigs[r].A,t0=performance.now(),did=new Set();for(const r of[1,2,3])${E}.act(r,'${n}');while(did.size<3&&performance.now()-t0<4000){for(const r of[1,2,3])if(A(r).acting==='${n}')did.add(r);await new Promise(r=>setTimeout(r,20))}return[...did]})()`); if (got.length < 3) miss.push(n + " 只有 " + got); } ok(!miss.length, "桌邊三家：八個都做得出來" + (miss.length ? "，" + miss.join("、") : "")); }
    ok(!await p.eval(`[${E}.act(1,'constructor'),${E}.act(1,'idle'),${E}.act(1,'')].some(Boolean)`), "表上沒有的名字不做");
    // 離開牌桌：拿乾淨
    await p.eval("document.getElementById('back').click()"); await p.until("!document.getElementById('lobby').hidden", "回大廳"); await sleep(300); ok(!await p.eval("!!document.querySelector('.em-go,.em-row')||(()=>{let n=0;MJ.TB.debug().S.scene.traverse(o=>{if(o.isSkinnedMesh)n++});return n})()"), "離開牌桌：入口和人都拿掉");
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); if (OUT) await p.shot(`${OUT}/emote-err.png`); }
  quiet(p.logs); await p.close();
};

const sizes = async () => {
  const p = await Page.start();
  try {
    await start(p); await ready(p);
    // 要停在輪到我打牌。停在問吃碰的話，橫拿那麼矮沒地方站，自己本來就不出來
    for (let i = 0; i < 60 && !await p.eval("MJ.mine&&MJ.mine.own"); i++) { await p.eval(GO); await p.until("MJ.mine||MJ.G.phase==='over'", "輪到我", 60000); }
    // 先算一次的頭（crown，拿來決定可以趴多低、手舉到哪）要跟真的擺出來的是同一個地方。差一點點，臉就蓋到牌
    const off = await p.eval<number[]>(`(()=>{const A=${E}.me.a,b=A.base;return[{nod:26,lean:10,rise:-.9,push:-.1,tilt:4},{nod:-14,lean:-8},{look:24,turn:12,side:9},{tilt:-16,nod:8}].map(d=>{A.crown(d);const x=A.at('Head').clone(),c={...b};for(const k in d)c[k]=(b[k]||0)+d[k];A.set(c);A.tick(0);const m=x.distanceTo(A.at('Head'));A.set(b);A.tick(0);return m})})()`); ok(off.every((m) => m < .01), `先算的頭跟擺出來的同一個地方（最多差 ${Math.max(...off).toFixed(3)}）`);
    for (const [w, h] of [[1440, 900], [1024, 700], [393, 852], [390, 664], [360, 740], [844, 390]]) {
      await p.size(w, h, 1); await sleep(1300); await p.eval("document.querySelector('.em-go').click()"); await sleep(320);
      const r = await p.eval<Any>(`(()=>{const T=MJ.TB,R=s=>[...document.querySelectorAll(s)].map(n=>n.getBoundingClientRect()).filter(q=>q.width&&q.height),go=document.querySelector('.em-go'),g=R('.em-go')[0],b=R('.em-row button'),S=T.debug().S,hit=(a,c)=>a.left<c.right-1&&a.right>c.left+1&&a.top<c.bottom-1&&a.bottom>c.top+1;
        const mine=MJ.G.p[0].hand.map(id=>{const t=S.tiles[id].goal.p,c=[];for(const x of[-.5,.5])for(const y of[-.67,.67])for(const z of[-.42,.42])c.push(T.toScreen(new t.constructor(t.x+x*S.hs,t.y+y*S.hs*.75,t.z+z*S.hs)));return{left:Math.min(...c.map(q=>q.x))+3,right:Math.max(...c.map(q=>q.x))-3,top:Math.min(...c.map(q=>q.y))+6,bottom:Math.max(...c.map(q=>q.y))-6}});
        const names=R('.seat,.ta-l'),all=getComputedStyle(go).visibility==='hidden'?b:[g,...b];
        return{small:Math.min(...[g,...b].flatMap(q=>[q.width,q.height])),out:all.filter(q=>q.left<0||q.top<0||q.right>innerWidth||q.bottom>innerHeight).length,names:all.filter(q=>names.some(n=>hit(q,n))).length,tiles:all.filter(q=>mine.some(n=>hit(q,n))).length,cross:getComputedStyle(go).visibility!=='hidden'&&b.some(q=>hit(q,g)),n:b.length}})()`);
      ok(r.n === 8 && r.small >= 44 && !r.out && !r.names && !r.tiles && !r.cross, `${w}×${h}：最小 ${r.small.toFixed(0)}、出畫面 ${r.out}、壓名牌計台牌 ${r.names}、壓手牌 ${r.tiles}、互壓 ${r.cross}`);
      if (OUT) await p.shot(`${OUT}/emote-${w}x${h}.png`); await sleep(1300); await p.eval("document.querySelector('.em-row [data-k=wail]').click()"); await p.until(`${E}.up>.95`, "升上來", 3000).catch(() => {});
      const s = await p.eval<Any>(`(()=>{const m=${E}.me,A=m.a,c=MJ.TB.debug().S.camera,v=A.root.position.constructor,h=A.at('Head'),arm=s=>[0,.25,.5,.75,1].map(k=>A.at(s+'LowerArm').lerp(A.at(s+'Hand'),k)),P=arm('Left').concat(arm('Right'),[-.8,-.4,0,.4,.8].flatMap(x=>[0,.35,.7].map(y=>new v(h.x+x,h.y+y,h.z+.2))),[new v(h.x,A.headTop(),h.z+.2),new v(0,m.low,.2)]).map(q=>{A.root.localToWorld(q).project(c);return[(q.x*.5+.5)*innerWidth,(-q.y*.5+.5)*innerHeight]}),X=P.map(q=>q[0]),Y=P.map(q=>q[1]),l=Math.min(...X),r=Math.max(...X),t=Math.min(...Y);return{up:${E}.up,l,r,top:t,hit:[...document.querySelectorAll('.seat,.ta-l')].map(n=>n.getBoundingClientRect()).filter(n=>n.width&&P.some(([x,y])=>x>n.left&&x<n.right&&y>n.top&&y<n.bottom)).length}})()`);
      ok(s.up > .9 && s.top > 0 && s.l > 0 && s.r < w && !s.hit, `${w}×${h}：自己站得出來（${s.up.toFixed(2)}，${s.l | 0}～${s.r | 0}）、不蓋到名牌計台牌（${s.hit}）`); if (OUT) await p.shot(`${OUT}/emote-${w}x${h}-me.png`); 
      const cut = await p.eval<number>(`(async()=>{const e=${E},m=e.me,v=new m.lip.constructor;let n=0;while(e.up>0){const h=m.a.B.Head.getWorldPosition(v);if(h.y<m.lip.y)n++;await new Promise(r=>requestAnimationFrame(r))}return n})()`); if (h > w) ok(!cut, `${w}×${h}：走掉的時候頭沒有沉進桌面、牌牆裡（${cut} 格）`);
      const low = await p.eval<string[]>(`Promise.all([import('/mahjong/emote_acts.js'),import('/mahjong/actor_acts.js')]).then(([{shape},{ACTS}])=>{const A=${E}.me.a,rim=shape(A).rim,F=A.fx,U=MJ.SHOW.kit('emote').THREE.Euler,g=Math.PI/180,bad=[];A.fx=new Proxy(F,{get:(o,k)=>['low','side','show','over'].includes(k)?o[k]:()=>{}});for(const n of Object.keys(ACTS).filter(n=>${NAMES}.includes(n))){A.relax();A.set(A.base);A.go(n,{});let hit=0;for(let t=0;t<3100;t+=40){A.tick(40);const c=A.cur,h=A.at('Head'),q=new U(c.nod*g,(c.turn+c.look)*g,c.tilt*g,'YXZ');for(const v of rim){const x=v.clone().applyEuler(q).add(h);if(F.over({y:x.y+.15,z:x.z}))hit++}}if(hit)bad.push(n)}A.relax();A.set(A.base);A.fx=F;return bad})`);
      ok(!low.length, `${w}×${h}：八個動作從頭到尾，臉沒有蓋到手牌的牌面${low.length ? "：" + low : ""}`);
    }
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  quiet(p.logs); await p.close();
};

/** 選吃碰胡的時候：手機（直拿、橫拿）沒有空地給自己站，那顆先不見；電腦還在。選完要回來。不自己猜毫秒，等字真的在桌上才量 */
const asking = async () => {
  const p = await Page.start();
  try {
    await start(p); await ready(p); const on = "!!document.querySelector('.ak-kb.on')", see = "(g=>g.getClientRects().length>0&&getComputedStyle(g).visibility!=='hidden')(document.querySelector('.em-go'))"; let got = 0;
    for (let i = 0; i < 160 && !got; i++) { await p.until("MJ.mine||MJ.G.phase==='over'&&!document.getElementById('res').hidden", "輪到我或打完", 60000); if (await p.eval(on)) got = 1; else if (await p.eval("!MJ.mine")) { await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'", "下一局", 20000); } /* 有的局從頭到尾沒得吃碰，打完就換下一局 */ else { await p.eval(GO); await sleep(60); } }
    ok(!!got, "遇到一次要選吃碰");
    for (const [w, h, want] of [[844, 390, false], [667, 375, false], [393, 852, false], [1440, 900, true]] as [number, number, boolean][]) { await p.size(w, h, 1); await sleep(900); ok(await p.eval(on) && await p.eval(see) === want, `${w}×${h}：正在選吃碰，動作那顆${want ? "還在" : "先不見"}`); }
    await p.size(844, 390, 1); await p.eval(GO); await p.until(`!${on}&&${see}`, "選完回來", 9000); ok(true, "選完，那顆回來了");
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  quiet(p.logs); await p.close();
};

/** 做到一半換成別的（被牌局打斷、做完回去、再點一個）：手和頭在換的那一格不准跳過去。時間自己一步一步推，不靠這台電腦順不順：
    三家 × 八個動作 × 每 350 毫秒打斷一次 × 換成別的表情、伸手摸牌、放鬆。換的那一步比前後兩步都快一大截就是跳 */
const cut = async () => {
  const p = await Page.start();
  try {
    await start(p); await ready(p); const names = await p.eval<string[]>(NAMES);
    const run = (r: number, tamper = false) => p.eval<[number, string[]]>(`(async()=>{const B=MJ.SHOW.kit('sit').body,N=${JSON.stringify(names)},g=B.rigs[${r}],A=g.A,out=[],P=()=>['Left','Right'].map(s=>A.hand(s).toArray()).concat([A.at('Head').toArray()]),D=(p,q)=>Math.max(...p.map((x,i)=>Math.hypot(...x.map((v,m)=>v-q[i][m]))));let n=0;
      for(let i=0;i<200&&!/^(|idle|think|sort|talk|relax)$/.test(A.acting);i++)await new Promise(r=>setTimeout(r,50));
      for(const a of N){for(const b of[...N,'draw','relax'])for(let t=280;t<3100;t+=360){A.relax();if(!${E}.act(${r},a)||A.acting!==a)continue;for(let x=0;x<t;x+=40)A.tick(40);const p0=P();A.tick(40);const p1=P();if(${tamper})A.set(A.base);if(b==='relax'){g.cut();A.relax()}else if(b==='draw'){g.cut();A.play('draw',{T:500,R:{x:[[260,-1.4],[500,-.5]],y:[[260,1.7],[500,1.2]],z:[[260,2.2],[500,1]]}})}else ${E}.act(${r},b);A.tick(40);const p2=P();A.tick(40);const p3=P();n++;if(D(p1,p2)>Math.max(D(p0,p1),D(p2,p3))*1.6+.15)out.push(a+'→'+b+' '+t+'ms '+D(p1,p2).toFixed(2))}await new Promise(r=>setTimeout(r,30))}
      A.relax();return[n,out]})()`);
    for (const r of [1, 2, 3]) { const [n, out] = await run(r); ok(n > 500 && !out.length, `座位 ${r}：打斷 ${n} 次，手和頭沒有一次跳過去${out.length ? `：${out.slice(0, 4).join("；")}（共 ${out.length}）` : ""}`); }
    ok((await run(2, true))[1].length > 50, "（故意讓他瞬間歸位：量得出來）");
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  quiet(p.logs); await p.close();
};

const match = async () => {
  const p = await Page.start();
  try {
    await start(p); await ready(p); const names = await p.eval<string[]>(NAMES); await p.eval("MJ.TB.setRate(3)"); let hands = 0, acts = 0, k = 7; const rnd = () => (k = (k * 48271) % 2147483647) / 2147483647, t0 = Date.now();
    while (Date.now() - t0 < 75000) {
      const s = await p.eval<Any>(`({over:MJ.G.phase==='over',res:!document.getElementById('res').hidden,kind:document.getElementById('res').dataset.kind,fail:document.querySelector('.fail')&&document.querySelector('.fail').textContent})`); if (s.fail) { ok(false, "跳出錯誤頁：" + s.fail.slice(0, 300)); break; }
      if (s.res) { hands++; if (s.kind === "final") break; await p.eval("document.querySelector('#res .big').click()"); await p.until("MJ.G.phase!=='over'", "下一局", 20000); }
      else if (!s.over && rnd() < .5) await p.eval(GO); if (rnd() < .45 && await p.eval(`${E}.act(${Math.floor(rnd() * 4)},'${names[Math.floor(rnd() * 8)]}')`)) acts++; await sleep(70);
    }
    if (!hands) ok(false, "一局都沒打完"); ok(true, `打了 ${hands} 局多，亂點 ${acts} 次，每一步對帳都過`);
    if (await p.eval("MJ.G.phase!=='over'")) { await p.until("MJ.mine||MJ.G.phase==='over'", "停下來", 60000); await sleep(3200); await calm(p, "停下來"); ok((await p.eval<string[]>("MJ.TB.audit(MJ.G)")).length === 0, "桌面跟引擎一樣"); } ok(await p.eval("MJ.M.scores.reduce((a,b)=>a+b,0)") === 0, "四家輸贏加起來是零");
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); if (OUT) await p.shot(`${OUT}/emote-match-err.png`); }
  quiet(p.logs); await p.close();
};

const reduced = async () => {
  const p = await Page.start({ reduced: true });
  try {
    await start(p); await ready(p);
    for (const n of ["slam", "finger", "rain"]) { const r = await p.eval<Any>(`(async()=>{const e=${E};e.act(0,'${n}');const m=e.me,A=m.a,t0=A.now(),at=()=>JSON.stringify([m.g.position.toArray(),A.hand('Left').toArray(),A.hand('Right').toArray()].flat().map(x=>+x.toFixed(2))),to=ms=>new Promise(r=>{const f=()=>A.now()-t0>=ms?r():requestAnimationFrame(f);f()});await to(120);const a=at(),up=e.up;await to(1100);return{a,b:at(),up,act:A.acting}})()`); if (OUT) await p.shot(`${OUT}/emote-reduced-${n}.png`); await p.until(`${E}.up===0&&!${E}.props`, "走掉", 9000); ok(r.up === 1 && r.a === r.b, `${n}：一格到位、停著不動、走掉${r.a === r.b ? "" : `（${r.up} ${r.act} ${r.a} → ${r.b}）`}`); await sleep(1000); }
    const rig = "MJ.SHOW.kit('sit').body.rigs", held = `(${E}.props||[1,2,3].some(r=>${rig}[r].A.fingers&&!${rig}[r].A.fingers.rest))`, done = `!${held}&&[1,2,3].every(r=>${rig}[r].A.acting!=='still')`;
    // 手指有分開的人（fingers.js）用自己的手比、手會脹大：換三位這樣的人來坐，做完要收回來
    const three = await p.eval<string[]>(`(async()=>{const{CAST}=await import('/mahjong/cast.js'),{actor}=await import('/mahjong/actor.js'),L=[];for(const c of CAST){if(L.length>3)break;const a=await actor(c);if(a&&a.fingers)L.push(c);if(a)a.dispose()}return L})()`);
    if (three.length > 3) { await p.eval(`MJ.resume({v:1,M:MJ.M,G:MJ.G,cast:${JSON.stringify(three)}})`); await p.until(`[1,2,3].every(r=>${rig}[r]&&${rig}[r].A.fingers)`, "換這三位來坐", 40000); await sleep(1200); }
    for (const r of [1, 2, 3]) await p.eval(`${E}.act(${r},'finger')`); await p.until(`[1,2,3].every(r=>${rig}[r].A.acting==='still')`, "桌邊的人擺出來", 5000); ok(await p.eval(held), "桌邊的人也是擺出來停一下（泡棉手或自己的手指）"); await p.until(`[1,2,3].every(r=>${rig}[r].A.acting!=='still')`, "收掉", 5000); await sleep(300); ok(await p.eval(done), "手指收回來，沒有一直比著");
    await p.eval(`${E}.act(1,'pray')`); await sleep(800); await p.eval(`${E}.act(2,'pray')`); await sleep(950); ok(await p.eval(`${E}.props&&${rig}[2].A.acting==='still'`), "一家收掉的時候，另一家手上的東西還在"); await p.until(done, "收掉", 4000);
    await p.eval(`${E}.act(1,'pray')`); await sleep(800); await p.eval(`${E}.act(1,'pray')`); await sleep(400); ok(await p.eval(`${E}.props`), "同一家接著做第二個：東西沒有被上一個收走"); await p.until(done, "收掉", 4000); await p.eval(GO); await p.until("MJ.mine||MJ.G.phase==='over'", "照樣打", 60000);
  } catch (e) { ok(false, String(e) + p.logs.slice(-5).join(" | ").slice(0, 700)); }
  quiet(p.logs); await p.close();
};

const none = async () => {
  const p = await Page.start();
  try { await start(p, "?ppl=/__none/&audit"); await sleep(3500); ok(await p.eval("[...document.querySelectorAll('.em-go,.em-row')].every(n=>!n.getClientRects().length)"), "沒有人物素材：入口不出現"); await p.eval(GO); await p.until("MJ.mine||MJ.G.phase==='over'", "照樣打", 60000); ok((await p.eval<string[]>("MJ.TB.audit(MJ.G)")).length === 0, "照樣打，桌面跟引擎一樣"); }
  catch (e) { ok(false, String(e)); } ok(!p.logs.some((l) => l.startsWith("例外")), "沒有例外"); await p.close();
};

const net = async () => {
  const N = await startNet({ speed: 1, seed: 77 }), P = await Promise.all(["甲", "乙"].map((name, i) => Player.open(N.base, { uid: String(i + 1), name, w: i ? 393 : 1200, h: i ? 852 : 800, mobile: !!i }))), [a, b] = P;
  /** 直接在聊天那條頻道丟東西：假裝別的網頁 */
  const raw = (p: Player, o: Any) => p.eval(`(()=>{const c=window.supabase.createClient("https://psuchtzacdppdpltpglg.supabase.co","k").getChannels().find(c=>c.topic.includes("-chat-"));c.send({type:"broadcast",event:"emote",payload:${JSON.stringify(o)}});return 1})()`);
  try {
    await a.go("/mahjong/?ppl=/__ppl/"); await a.press("開一桌"); await a.until("window.MJ&&MJ.NET.code&&MJ.at==='room'", "開好房間", 30000); const code = await a.eval<string>("MJ.NET.code"); await b.go(`/mahjong/?ppl=/__ppl/&room=${code}`); await b.until("window.MJ&&MJ.at==='room'", "進房", 30000);
    await a.until("MJ.NET.room.seats.filter(s=>s.kind==='human').length===2", "看到乙"); await a.press("開始"); for (const p of P) { await p.until("MJ.at==='table'&&MJ.G", p.name + " 上桌", 60000); await ready(p); await p.eval("(()=>{window.__got=[];MJ.NET.on('emote',e=>__got.push(e.name))})()"); }
    const seen = (p: Player, o: Player) => o.eval<string>("MJ.NET.pid").then((pid) => p.eval<number>(`MJ.NET.around().findIndex(s=>s.pid===${JSON.stringify(pid)})`)), ra = await seen(b, a), rb = await seen(a, b); ok(ra > 0 && rb > 0, `乙看甲坐在 ${ra}、甲看乙坐在 ${rb}`);
    // 甲從畫面上點，乙看到那個位子上的人做；反過來也是
    for (const [p, o, r, n] of [[a, b, ra, "finger"], [b, a, rb, "slam"]] as [Player, Player, number, string][]) {
      await p.press("動作"); await sleep(300); const m = await mid(p, `.em-row [data-k=${n}]`), t0 = Date.now(); await p.hit(m.x, m.y); await o.until(`MJ.SHOW.kit('sit').body.rigs[${r}].A.acting==='${n}'`, `看到${p.name}做`, 6000); ok(true, `${p.name}點「${n}」，${o.name}那邊 ${Date.now() - t0} 毫秒後看到座位 ${r} 在做`);
      const other = await o.eval<string[]>(`[1,2,3].filter(x=>x!==${r}).map(x=>MJ.SHOW.kit('sit').body.rigs[x].A.acting)`); ok(!other.includes(n), "別的位子沒有跟著做"); if (OUT) { await sleep(700); await o.shot(`${OUT}/emote-net-${n}.png`); } ok(await p.eval(`${E}.up>0`), `${p.name}自己也看得到自己`); await sleep(3600);
    }
    // 直拿：聊天鈕跟這顆站在同一角，會來會走，不准疊；讓給它們的寬要算到這顆
    for (const [w, h] of [[390, 664], [393, 852], [360, 740]]) {
      const at = () => b.eval<Any>(`(()=>{const q=s=>{const n=document.querySelector(s);return n&&n.getClientRects().length?n.getBoundingClientRect():null},g=q('.em-go'),t=q('.talk button'),a=q('.ta'),hit=(x,y)=>!!x&&!!y&&x.left<y.right&&x.right>y.left&&x.top<y.bottom&&x.bottom>y.top;return{talk:!!t,x:hit(g,t)||hit(g,a)||hit(t,a),foot:g.top-MJ.TB.handBottom().y}})()`);
      await b.page.size(w, h, 2, true); await sleep(1400); const s1 = await at(); await b.eval("document.querySelector('.talk button').click()"); await sleep(1600); const s2 = await at(); await b.eval("document.querySelector('.ch-x').click()"); await sleep(400); const s3 = await at();
      ok(s1.talk && !s1.x && !s2.talk && s3.talk && !s3.x && Math.min(s1.foot, s3.foot) > -4, `${w}×${h} 直拿：動作鈕、聊天鈕、計台牌互不相疊，打開聊天再收起來也一樣（離手牌 ${s3.foot | 0}）`);
    }
    // 亂塞的
    const pid = await a.eval<string>("MJ.NET.pid"), me = await b.eval<string>("MJ.NET.pid"), bot = await a.eval<string | null>("(MJ.NET.room.seats.find(s=>s.kind!=='human')||{}).pid||null"); await b.eval("__got.length=0");
    for (const o of [null, 7, "slam", {}, { pid }, { pid, name: 7 }, { pid, name: ["slam"] }, { pid, name: "__proto__" }, { pid, name: "x".repeat(4000) }, { pid, name: "<b>" }, { pid: "nobody", name: "slam" }, { pid: null, name: "slam" }, { pid: bot, name: "slam" }, { pid: me, name: "slam" }, { pid: { toString: 1 }, name: "slam" }]) await raw(a, o);
    await sleep(900); ok((await b.eval<string[]>("__got")).length === 0, "亂塞的十五則一則都不理"); await raw(a, { pid, name: "constructor" }); await sleep(500); ok(!await b.eval(`MJ.SHOW.kit('sit').body.rigs[${ra}].A.acting==='constructor'`), "名字長得像、表上沒有的：不做"); await sleep(900); await b.eval("__got.length=0");
    for (let i = 0; i < 60; i++) { await raw(a, { pid, name: "kiss" }); await sleep(40); } await sleep(500); const got = await b.eval<string[]>("__got"); ok(got.length >= 1 && got.length <= 4, `三秒洗六十則，只收 ${got.length} 則`);
    // 牌局沒受影響：兩個人照打到各出過幾張
    const n0 = await a.eval<number>("MJ.ONLINE.shown"); for (let i = 0; i < 160 && await a.eval<number>("MJ.ONLINE.shown") < n0 + 16; i++) { for (const p of P) await p.eval(GO); await sleep(150); } ok(await a.eval<number>("MJ.ONLINE.shown") >= n0 + 16, "牌局照樣往前走");
    // 聊天那條斷了：點了自己照樣看得到、不出錯
    await a.fault({ deaf: true }); await sleep(300); await a.until(`${E}.up===0&&!${E}.props&&document.querySelector('.em-go').getClientRects().length`, "收乾淨"); await sleep(1700); await a.eval(`${E}.act(0,'laugh')`); await a.until(`${E}.up>.9`, "斷線也做得出來", 4000); ok(true, "推播斷著：自己照樣做得出來"); await a.fault({ deaf: false });
    // 離開：入口跟著不見
    await b.eval("document.getElementById('back').click()"); await sleep(600); for (const p of P) quiet(p.news(), p.name + "：");
    ok(!N.stat.bad.length, "伺服器沒有出錯" + (N.stat.bad.length ? "：" + N.stat.bad.slice(0, 3).join(" | ") : ""));
  } catch (e) { ok(false, String(e)); for (const p of P) console.log("   ", p.name, p.page.logs.slice(-4).join(" | ").slice(0, 500)); if (OUT) for (const p of P) await p.shot(`${OUT}/emote-net-err-${p.name}.png`).catch(() => {}); }
  for (const p of P) await p.close(); await N.stop();
};

const ALL: Record<string, () => Promise<void>> = { solo, sizes, asking, cut, match, reduced, none, net }, only = Deno.env.get("ONLY")?.split(",") ?? Object.keys(ALL);
for (const k of only) { const t = Date.now(); console.log(k); await ALL[k](); console.log(`  （${((Date.now() - t) / 1000).toFixed(0)} 秒）`); }
console.log(bad ? `${bad} 項沒過` : "全過"); Deno.exit(bad ? 1 : 0);
