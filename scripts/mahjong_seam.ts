// 換頁接不接得上（docs/mahjong/seam.js）：MJ_PEOPLE=<素材的資料夾> deno run -A scripts/mahjong_seam.ts [solo|bump|wait|guest|odd] [只跑標題裡有這幾個字的，solo、guest、odd 用]（不給＝全部跑）
//  ---- solo：一個人打 ----
//   open    打開網頁：第一眼就是大廳那塊底，不是黑的
//   walk    大廳按「一個人打」：空桌、原本那一頁、還沒擺好的等待畫面都不准露出來；重新整理也一樣，而且不准閃一下大廳
//   start   按「開始」到抓位、跳過到座位：沒有黑的、鏡頭沒有跳（蓋著的時候底下怎麼搬都可以）；停下來要剛好是牌局的鏡頭
//   ready   等待的畫面閒著的時候就把抓位的東西備好（grab_ready.js），按下去之後沒有再編材質；沒用到就離開，要全部還回去
//           桌上先收乾淨才抄；三個人掀開前後要在同一個地方（兩頁各擺各的，淡過去臉就疊成兩層）；桌子的口看得到邊、內壁、越深越暗，沉在裡面的東西看得到
//   still   圖還沒淡完，三個人的頭、胸口、手都停在上一頁的樣子（差 3 度以內）；淡完再換成這一頁的，每一格轉一點點，不准跳。開始、繼續兩條路都量
//   back    回大廳：底鋪滿之前桌子還在
//  ---- bump：換到一半碰上意外（手機直拿，一個人打）----
//   抄不到畫面、切出去才回來、蓋著的時候轉方向、看不見的頂列按不到、按了繼續又按重新開始、滑到一半離開再進來
//   抓位演到一半轉成橫的，遠的兩位整顆頭還在；按了繼續一直點同一個地方，牌不會自己打出去，停一下再點、用推的都照樣打得出去
//  ---- wait：等很久 ----
//   等待畫面慢慢才載到：先不露原本那一頁，太久才露，露出來了就一直留到立體的蓋上去；減少動態的時候鍵盤的焦點不掉、沒開成桌子照樣擺回來；連線慢：兩秒後說連線中、可以回大廳；登入過期又慢：按了回大廳就不再帶去登入
//  ---- guest：連線的客人，開始是別人按的（電腦、直拿；本機的伺服器，不碰線上）----
//   桌上收乾淨才換頁、鏡頭接得上、人沒有換；正在對面換角色的時候開局，直接淡過去、不轉半圈；房主自己那邊不收第二次
//  ---- odd：等客人收桌子的時候出事 ----
//   等的時候離開、位子不見了、那一頁一直沒說好、等到一半牌局又不開了：都不准卡住
//   打完一場回房間：等待的畫面站好之前都是大廳那塊底蓋著，原本那一頁、空桌都不准露出來；那塊底晚起跑也一樣（按「再打一場」那顆的在 mahjong_net_play.ts）
// 每一格都在頁面裡記下來再看：眼睛和截圖都會漏掉只有一兩格的東西。
// 改弄壞一條看它會不會變紅：TAMPER=hush（不蓋那塊底）、TAMPER=seam（不蓋最後那一格）、TAMPER=lead（鏡頭不從上一頁的地方出發）、
//   TAMPER=gate（客人不等桌子收好）、TAMPER=wide（在對面也留下來收桌子）、TAMPER=spin（在對面也從那裡滑過來）、TAMPER=again（房主也再收一次）、TAMPER=hop（等完不看人還在不在這一頁）、TAMPER=cap（一直等下去）
//   TAMPER=ready（不先備）、TAMPER=lights（編的時候燈的數目跟牌桌不一樣，坐到牌桌前用不到）、TAMPER=drop（離開房間不丟）
//   TAMPER=folk（人不從上一頁的樣子開始）、TAMPER=hand（手沒有接過來）、TAMPER=met（接回來的桌子不等人到齊）、TAMPER=early（伺服器說開了就當成沒開成）、TAMPER=seats（說開了就照抓完位的座位擺）、TAMPER=tidy（桌上不收就換頁）、TAMPER=pit（口裡面一片黑）、TAMPER=depth（口的遠近是平的）、TAMPER=skim（盤子進出的時候一塊一塊藏）、TAMPER=well（中央盤上來的時候口沒開）、TAMPER=undo（沒開成，桌子不擺回來）、TAMPER=flat（減少動態的時候收了多少沒有記）、TAMPER=lid（口只開到六成就換頁）、TAMPER=jump（抄圖之前鏡頭跳開，圖跟前一格接不上）
//   TAMPER=walk（從牌桌回房間不鋪底）、TAMPER=soak（底還沒鋪滿就換）
//   TAMPER=copy（抄不到就不蓋）、TAMPER=away（只聽「切走」那一下）、TAMPER=turn（轉方向不管那張圖）、TAMPER=stale（轉方向還留著上一頁的人和鏡頭）、TAMPER=bar（頂列只是透明）、TAMPER=here（按過繼續還收重新開始）、TAMPER=land（上一趟還在滑的鏡頭不作廢）
//   TAMPER=still（身體和頭交給彈簧，圖還沒淡掉就轉走）、TAMPER=wait（圖還在就開始換）、TAMPER=soft（一下子換過去）、TAMPER=greet（牌桌不接）、TAMPER=crown（照桌子擺正的時候量）、TAMPER=blur（一掀開就收）、TAMPER=same（同一串的下一下就算數）、TAMPER=stay（按了回大廳還是去登入）、TAMPER=late（回大廳之後，路上那一趟還是把人帶走）
//   TAMPER=stood（一慢就露出原本那一頁）、TAMPER=cloak（原本那一頁露出來了又遮回去）、TAMPER=focus（減少動態時補間剩一點點）、TAMPER=follow（鈕換了焦點不跟）、TAMPER=out（等再久也沒有回大廳）
//   不相干的幾條可以一起弄壞：TAMPER=copy,away,bar。每一條紅的是哪一行，還是要一行一行對
//   鏡頭跳的那幾格印出來：DUMP=1
// 抓不到的：看起來舒不舒服、真手機上編材質要多久。
import { Page, sleep } from "./_mahjong.ts";
import { Player, startNet } from "./_mjnet.ts";
const PART = Deno.args[0] ?? "", part = (n: string) => !PART || PART === n;
let bad = 0; const ok = (c: unknown, m: string) => { console.log((c ? "  ✓ " : "  ✗ ") + m); if (!c) bad++; };
const TAMPER = Deno.env.get("TAMPER") ?? "", SWAP: Record<string, [string, string, string]> = {
  hush: ["seam.js", "get on(){ const e = cover(); return", "get on(){ const e = cover(); if(e) e.hidden = true; return"],
  seam: ["game.js", "try{ seam.hold(TB, !back); }catch(e){ console.error(e); }", ""],
  jump: ["seam.js", "const p = tb.still(), far", "S.camera.position.x += 2.5; S.camera.updateMatrixWorld(true); const p = tb.still(), far"],
  ready: ["grab_ready.js", "if(this.dead || !this.gen) return false;", "return false;"],
  lights: ["grab_ready.js", "if(o.isLight) L.push(o);", "if(o.isLight && L.length < 2) L.push(o);"],
  drop: ["grab_ready.js", 'K.on(() => { if(MJ.SHOW.page !== "table") ready.drop(); });', ""],
  gate: ["game.js", 'SHOW.gate("leave", null, 1600, true)', "Promise.resolve()"],
  wide: ["seam.js", "const WIDE = 1.2,", "const WIDE = 99,"],
  spin: ["seam.js", "from = far ? null : read(S.camera)", "from = read(S.camera)"],
  again: ["room_scene.js", 'K.gate("leave", () => { if(tidied) return tidied;', 'K.gate("leave", () => { if(tidied){ tidied = null; swept = dive = mouth = 0; return tidy(); }'],
  walk: ["game.js", 'if(at !== "lobby" && at !== "table") return f();', 'if(at !== "lobby") return f();'],
  soak: ["seam.js", "a.finish()", ""],
  hop: ["game.js", "off = () => { if(h !== hop) return true;", "off = () => { return false;"],
  cap: ["game.js", 'SHOW.gate("leave", null, 1600, true)', 'SHOW.gate("leave", null, 160000, true)'],
  folk: ["seam.js", "folk = !far && who ? who() : [];", "folk = [];"],
  hand: ["folk.js", "hands = all.filter(n => HAND.test(n))", "hands = []"],
  met: ["game.js", "SHOW.bag.sit.missing()) await beat();", "false) await beat();"],
  early: ["show_room.js", 'D.busy("start") || !!NET.room && NET.room.phase !== "lobby"', 'D.busy("start")'],
  seats: ["show_room.js", 'if(!NET.room || last && NET.room.phase !== "lobby") return last;', "if(!NET.room) return last;"],
  tidy: ["room_scene.js", "clean = ok; o.goal =", "ok(); o.goal ="],
  pit: ["table_pit.js", "gl_FragColor = vec4(col, 1.);", "gl_FragColor = vec4(vec3(.003), 1.);"],
  depth: ["table_pit.js", "if(uReal > .5){", "if(false){"],
  well: ["grab_base.js", "well.visible = k < 1;", "if(k >= 1) well.visible = false;"],
  undo: ["room_scene.js", "if(starting !== 3 && (starting === 2 || tuck)) undo();", ""],
  lid: ["room_scene.js", "B.mouth(mouth); fin();", "B.mouth(mouth * .6); fin();"],
  flat: ["room_scene.js", "swept = stop = B.pack().all;", "swept = B.pack().all;"],
  skim: ["grab_disc.js", "skim.at = v;", "skim.at = v; ring.visible = v > .5;"],
  copy: ["seam.js", "if(!p){ slate(); return true; }", "if(!p) return true;"],
  away: ["grab_base.js", "let left = document.hidden ? performance.now() : 0;", "let left = 0;"],
  stale: ["seam.js", "pic = null; from = null; folk = [];", "pic = null;"],
  turn: ["seam.js", '; addEventListener("resize", turn);', ";"],
  bar: ["mahjong.css", "body.seamed>.bar{opacity:0;visibility:hidden}", "body.seamed>.bar{opacity:0}"],
  here: ["game.js", 'const here = () => at === "start" && !leaving;', "const here = () => true;"],
  land: ["table.js", "if(n !== coming) return; landed = k;", "landed = k;"],
  stood: ["show_kit.js", "export const STAND = 1500;", "export const STAND = 200;"],
  cloak: ["show_kit.js", "if(performance.now() - K.came >= STAND) return () => {};", ""],
  focus: ["mahjong.css", "transition:none!important", "transition-duration:.01ms!important"],
  follow: ["room_scene.js", "follow(kb, kick, ai, D);", ";"],
  out: ["lobby.css", "hushWait .5s var(--e-std) 2s both", "hushWait .5s var(--e-std) 200s both"],
  still: ["folk.js", "body = whole ?", "body = false ?"],
  wait: ["seam.js", "return held || !!thin;", "return held;"],
  soft: ["folk.js", "BACK = 520", "BACK = 1"],
  greet: ["game.js", "if(K) sitDown(K, L);", ";"],
  crown: ["grab_disc.js", "askew() ? men(seen) : [[-8.4, 2.2, 0], [8.4, 2.2, 0], ...(low() ? [[0, 2.75, -7.0]] : [])]", "[[-8.4, 2.2, 0], [8.4, 2.2, 0]]"],
  blur: ["seam.js", "const LOOK = 400;", "const LOOK = 0;"],
  same: ["game.js", "seam.blur || same ?", "seam.blur ?"],
  stay: ["game.js", "if(stay){ url.wipe(); return; }", ""],
  late: ["game.js", 'if(stay && at === "lobby" && !L.busy) return;', ""],
  lead: ["seam.js", "const f = from; from = null; return", "from = null; return null; const f = null; return"],
};
const extra: Record<string, string> = {}, broken: Record<string, string> = {}; for (const k of TAMPER.split(",").filter(Boolean)) { const [f, a, b] = SWAP[k], src = broken[f] ??= await Deno.readTextFile(new URL(`../docs/mahjong/${f}`, import.meta.url)); if (src.split(a).length !== 2) throw new Error(`${k}：要弄壞的那一行找不到了`); broken[f] = src.replace(a, () => b); }
for (const [f, src] of Object.entries(broken)) { const t = await Deno.makeTempFile({ suffix: "." + f.split(".").pop() }); await Deno.writeTextFile(t, src); extra[`/mahjong/${f}`] = "/private" + t.replace(/^\/private/, ""); }
// deno-lint-ignore no-explicit-any
type Any = any;
/** 每一格記：幾毫秒、最上面那塊底多濃、大廳在不在、等待畫面在不在、桌子露不露得出來、蓋著的那張多濃、鏡頭在哪。
 *  客人那條路另外記：伺服器說開了沒、桌子轉了多少、鏡頭在桌子的哪一邊、桌上還看得到幾張牌（等待畫面自己擺的，不算牌局那一副） */
const REC = `(()=>{const L=window.__f=[];
const tiles=()=>{const S=MJ.TB.debug().S,v=S.camera.position.clone();let n=0;S.scene.traverseVisible(o=>{const g=o.geometry;if(o===S.im||!g||!g.attributes.aFace)return;if(o.isInstancedMesh){const m=o.instanceMatrix.array;for(let i=0;i<o.count;i++){if(!m[i*16+9]&&!m[i*16+6]&&!m[i*16+5])continue;v.set(m[i*16+12],m[i*16+13],m[i*16+14]).applyMatrix4(o.matrixWorld);if(v.y>.02)n++}}else{v.setFromMatrixPosition(o.matrixWorld);if(v.y>.02)n++}});return n};
/* 畫面上每個立體的人，左到右：頭在哪（畫面的一半＝1）、多大（同一個人自己前後比）、左手右手在哪；r＝頭、胸口朝哪：前兩個照鏡頭看、後兩個照房間看（四元數） */ const heads=S=>{const l=[],v=S.camera.position.clone(),w=v.clone();S.scene.traverseVisible(o=>{if(!o.isSkinnedMesh)return;const b=o.skeleton.bones.find(b=>b.name==='Head');if(!b||l.some(x=>x.b===b))return;const e=b.matrixWorld.elements;v.set(e[12],e[13],e[14]);w.copy(v);w.y+=Math.hypot(e[4],e[5],e[6]);v.project(S.camera);w.project(S.camera);const q=n=>{const m=o.skeleton.bones.find(b=>b.name===n);if(!m)return [9,9];const u=v.clone();m.getWorldPosition(u);u.project(S.camera);return [u.x,u.y]};const L1=q('LeftHand'),R1=q('RightHand');l.push({b,p:[v.x,v.y],h:w.y-v.y,q:[...L1,...R1],r:[true,false].flatMap(c=>['Head','UpperChest'].map(n=>{const m=o.skeleton.bones.find(b=>b.name===n)||b,k=m.quaternion.clone(),t=k.clone();m.getWorldQuaternion(k);S.camera.getWorldQuaternion(t);return (c?t.invert().multiply(k):k).toArray()}))})});return l.map(x=>[...x.p,x.h,...x.q,x.r]).sort((a,b)=>a[0]-b[0])};
/* 銅盤那一組（兩圈金邊、絨布、盤面）各塊有沒有在畫 */ const disc=S=>{let q=null;S.deck.traverse(o=>{if(o.geometry&&o.geometry.type==='RingGeometry'&&o.geometry.parameters.thetaSegments===160)q=o});if(!q)return null;const g=q.parent.parent;return [g.position.y,[q.visible&&q.parent.visible,...g.children.filter(c=>c.isMesh&&/Lathe|Circle/.test(c.geometry.type)).map(c=>c.visible)]]};const o=s=>{const n=typeof s==='string'?document.querySelector(s):s;if(!n)return 0;const c=getComputedStyle(n);return c.display==='none'||c.visibility==='hidden'?0:+c.opacity};const B=()=>document.body.classList;
const snap=n=>{const S=window.MJ&&MJ.TB.debug().S,c=S&&S.camera.position;const N=window.MJ&&MJ.NET&&MJ.NET.room,q=S&&S.camera.matrixWorld.elements;if(window.__net&&S)Object.assign(__net,{play:!!N&&N.phase!=='lobby',at:MJ.at,turn:S.deck.rotation.y,az:Math.atan2(q[8],q[10]),tiles:B().contains('r2on')?tiles():0});return {...(window.__net||{}),t:n||performance.now(),hush:o('#hush'),lobby:o('#lobby'),plain:o('#room'),room:B().contains('r2on'),grab:B().contains('grab'),table:o('#table'),stage:o('#stage'),old:o('#start'),pic:Math.max(0,...[...document.querySelectorAll('.seam')].map(o)),cam:c?[c.x,c.y,c.z]:null,d:S&&S.shot?S.shot.d:0,who:S?heads(S):[],con:S&&S.con.visible?[S.con.position.y,S.well.visible]:[0],disc:S&&S.hole.visible&&B().contains('grab')?disc(S):null}};
/* 抄圖的那一刻也記一筆（算還沒蓋上）：抄圖在兩格中間，電腦忙的時候那一格很長，人和鏡頭還在走。只跟前一格比的話，掀開明明對得上也會說差 1.8%（2026-12-31 整套跑紅過一次；跟圖比是 0.02%） */
import('/mahjong/seam.js').then(m=>{const s=m.seam,h=s.hold;s.hold=function(...a){const was=s.on,r=h.apply(s,a);if(!was&&s.on)L.push({...snap(),pic:0,cut:1});return r}});
const f=n=>{L.push(snap(n));requestAnimationFrame(f)};f()})()`;
const film = (p: Page) => p.eval<Any[]>("__f.splice(0)");
/** 沒有蓋著的時候，鏡頭最快走多快（每毫秒幾單位）。四十毫秒一段來算：機器忙的時候一格長一格短，只看相鄰兩格會把那個當成跳 */
const fast = (F: Any[]) => { let m = 0, at = 0, i = 0; for (let j = 1; j < F.length; j++) { const b = F[j]; if (!b.cam || b.pic > .97 || b.hush > .97) { i = j + 1; continue; } while (i < j && b.t - F[i + 1]?.t >= 40) i++; const a = F[i]; if (i >= j || b.t - a.t < 40) continue; const v = Math.hypot(...a.cam.map((x: number, k: number) => x - b.cam[k])) / (b.t - a.t); if (v > m) { m = v; at = b.t - F[0].t; } } if (Deno.env.get("DUMP") && m >= .05) console.log(F.filter((f) => Math.abs(f.t - F[0].t - at) < 140).map((f) => `    ${(f.t - F[0].t) | 0} 圖 ${f.pic.toFixed(2)} 底 ${f.hush.toFixed(2)} 鏡頭 ${f.cam?.map((x: number) => x.toFixed(1))}`).join("\n")); return [m, at]; };
/** 蓋上之前的鏡頭，跟剛要掀開那一格的鏡頭差多遠。掀開的時候已經站在別的地方，淡掉就會看到兩張對不起來的桌子 */
const apart = (F: Any[]) => { const i = F.findIndex((f) => f.pic > .97), j = F.findIndex((f, k) => k > i && f.pic < .97); return i < 1 || j < 0 ? 99 : Math.hypot(...F[i - 1].cam.map((x: number, k: number) => x - F[j].cam[k])); };
/** 蓋上去的那張圖，跟它前面最後一格活的畫面接不接得上：人、手（畫面的一半＝1）、鏡頭（單位）各多走了多少。
 *  兩格之間本來就會走的不算：照前面四十毫秒走多快，乘上隔了多久扣掉（電腦忙的時候一格很長，走的也多）。
 *  上面那幾條都拿這張圖比掀開之後，圖自己跳掉的話沒有人看得到（TAMPER=jump） */
const joint = (F: Any[]) => {
  const c = F.findIndex((f) => f.cut), P = F[c - 1]; let i = c - 2; while (i > 0 && P.t - F[i].t < 40) i--; if (i < 0) return [99, 99, 99]; const Q = F[i], X = F[c], k = (X.t - F[c - 2].t) / (P.t - Q.t);      /* 每一格記的是上一格畫出來的樣子，所以從前一格的時間算起 */
  const far = (A: Any, Z: Any) => A.who.length && A.who.length === Z.who.length ? [Math.max(...shift(A, Z)), Math.max(...palms(A, Z)), Math.hypot(...A.cam.map((x: number, n: number) => x - Z.cam[n]))] : [99, 99, 99], a = far(P, X), b = far(Q, P);
  if (Deno.env.get("DUMP")) console.log(`    圖跟前一格：隔 ${(X.t - F[c - 2].t) | 0} 毫秒，差 ${a.map((v) => v.toFixed(4))}；前面 ${(P.t - Q.t) | 0} 毫秒走 ${b.map((v) => v.toFixed(4))}`);
  return a.map((v, n) => Math.max(0, v - (b[n] > 9 ? 0 : b[n] * k)));
};
/** 上一頁的每個人，到下一頁最像他的那一個差多少：位置（畫面的一半＝1）、大小。每個人的頭骨不一樣大，換了人大小就對不上 */
/* 同一個人的手前後差多少：認頭最近的那一位 */ const palms = (A: Any, Z: Any): number[] => A.who.map((a: number[]) => { const z = [...Z.who].sort((x, y) => Math.hypot(x[0] - a[0], x[1] - a[1]) - Math.hypot(y[0] - a[0], y[1] - a[1]))[0]; return z ? Math.max(Math.hypot(z[3] - a[3], z[4] - a[4]), Math.hypot(z[5] - a[5], z[6] - a[6])) : 9; });
const shift = (A: Any, Z: Any): number[] => A.who.map((a: number[]) => Math.min(9, ...Z.who.map((z: number[]) => Math.max(Math.abs(a[0] - z[0]), Math.abs(a[1] - z[1]), Math.abs(a[2] / z[2] - 1)))));
/** 圖淡完之前，每個人的頭、胸口離上一頁最多幾度；淡完之後那一秒，每 16.7 毫秒最多轉幾度、手最多移動多少（畫面的一半＝1）。
 *  room＝照房間看：接回牌局那條路兩頁的鏡頭本來就不一樣斜，照鏡頭看會把那個也算進去。
 *  認人：畫面上由左到右同一個順序。只算離畫面上緣最近的三位 */
const poise = (F: Any[], room = false) => {
  const c = F.findIndex((f) => f.pic > .97), l = F.findIndex((f, k) => k > c && f.pic < .97), g = F.findIndex((f, k) => k > l && f.pic < .02), men = (f: Any): Any[] => [...f.who].sort((a: Any, b: Any) => b[1] - a[1]).slice(0, 3).sort((a: Any, b: Any) => a[0] - b[0]); if (c < 1 || l < 0 || g < 0) return { turn: 99, step: 99, hand: 99, n: 0 };
  const deg = (p: number[], q: number[]) => 2 * Math.acos(Math.min(1, Math.abs(p.reduce((s, x, i) => s + x * q[i], 0)))) * 57.3, k = room ? 2 : 0, A = men(F[c - 1]); let turn = A.length === 3 ? 0 : 99, step = 0, hand = 0;
  for (const f of F.slice(l, g)) { const Z = men(f); for (const [i, a] of A.entries()) for (const j of [k, k + 1]) turn = Math.max(turn, Z[i] ? deg(a[7][j], Z[i][7][j]) : 99); }
  /* 四十毫秒一段來算，跟 fast 一樣：機器忙的時候一格長一格短，只看相鄰兩格會把那個當成跳 */
  for (let i = g, j = g + 1; j < F.length && F[j].t < F[g].t + 1000; j++) { while (i < j && F[j].t - F[i + 1].t >= 40) i++; if (F[j].t - F[i].t < 40) continue; const P = men(F[i]), Z = men(F[j]), n = (F[j].t - F[i].t) / 16.7; for (const [m, z] of Z.entries()) { const p = P[m]; if (!p) continue; step = Math.max(step, deg(p[7][k], z[7][k]) / n); hand = Math.max(hand, ...[3, 5].map((h) => Math.hypot(z[h] - z[0] - p[h] + p[0], z[h + 1] - z[1] - p[h + 1] + p[1]) / n)); } }
  return { turn, step, hand, n: g - l };
};
const solo = "document.getElementById('lbSolo').click()", go = "document.querySelector('.r2 [data-k=go]')";
const ready1 = "MJ.at==='start'&&document.body.classList.contains('r2on')&&!document.body.classList.contains('seamed')&&document.getElementById('hush').hidden&&" + go, home = async (p: Page) => { await p.eval("(MJ.at==='start'?document.getElementById('startBack'):document.getElementById('back')).click()"); await sleep(150); await p.eval("[...document.querySelectorAll('#dlg button')].find(b=>/離開/.test(b.textContent))?.click()"); await p.until("MJ.at==='lobby'", "回大廳", 6000); await sleep(500); };
const quiet = (p: Page) => ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤" + (p.logs.length ? "：" + [...new Set(p.logs)].join(" | ").slice(0, 300) : ""));

/** 桌子中間那個方的口打開，照真的畫出來的顏色看：收邊、桌板的斷面、鋼的內壁上段、下段、底 */
const pits = async (p: Page) => {
  const at = "[[0,.006,-2.78],[0,-.22,-2.81],[0,-.75,-2.81],[0,-1.7,-2.81],[0,-2.15,-.9]]", look = (con: string) => p.eval<number[][]>(`(()=>{const S=MJ.TB.debug().S,c=S.con,v=c.visible,y=c.position.y,m=S.im.visible;${con};S.im.visible=false;S.well.visible=true;S.well.gap=1;const k=MJ.TB.still(),x=k.getContext('2d'),d=k.width/S.boxW,P=${at}.map(q=>{const s=MJ.TB.toScreen(S.camera.position.clone().set(...q)),a=x.getImageData(Math.round(s.x*d)-2,Math.round(s.y*d)-1,5,3).data;let r=[0,0,0];for(let i=0;i<a.length;i+=4)for(let j=0;j<3;j++)r[j]+=a[i+j]*4/a.length;return r});S.well.visible=false;S.im.visible=m;c.visible=v;c.position.y=y;return P})()`), L = (c: number[]) => .3 * c[0] + .59 * c[1] + .11 * c[2];
  const E = await look("c.visible=false"), [lip, wood, hi, lo, floor] = E, n = E.map((c) => L(c).toFixed(0)).join("、"); ok(lip[0] > lip[2] * 1.6 && L(lip) > 30 && wood[0] > wood[2] * 1.3 && L(wood) > L(hi) && L(hi) > L(lo) + 4 && L(lo) >= L(floor) - 4 && L(floor) > 1, `桌上的口看得到邊、桌板、內壁，越深越暗（亮度 ${n}）`);
  const I = await look("c.visible=true;c.position.y=-1.9"); ok(Math.abs(L(I[4]) - L(floor)) > 2, `沉在口裡面的盤子看得到（底那一點 ${L(floor).toFixed(0)} → ${L(I[4]).toFixed(0)}）`);
};
if (part("solo")) for (const [n, o] of [["電腦", { w: 1280, h: 800 }], ["手機直拿", { w: 393, h: 852, dpr: 2, mobile: true }]] as const) if (n.includes(Deno.args[1] ?? "")) {
  console.log(n); const p = await Page.start({ extra, ...o });
  try {
    await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{window.__net={};${REC}})` });
    await p.go("/mahjong/?ppl=/__ppl/"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(900); let F = await film(p);
    ok(F[0].hush === 1 && F.every((f) => f.hush + f.lobby > .6), `打開網頁：從第一格起就有底，沒有黑的（最淡 ${Math.min(...F.map((f) => f.hush + f.lobby)).toFixed(2)}）`); ok(F.at(-1).hush === 0 && F.at(-1).lobby === 1, "大廳亮出來之後，那塊底收乾淨");
    const walk = (F: Any[], what: string) => { const out = F.filter((f) => f.hush < .97 && f.lobby < .5), raw = out.filter((f) => !f.room || f.old > 0); ok(out.length > 5 && !raw.length, `${what}：露出來的時候等待的畫面已經站好（沒站好就露出來 ${raw.length} 格）`); const c = out.filter((f) => f.hush > .03).length; ok(c > 3, `${what}：是淡出來的（${c} 格），不是一格跳出來`); };
    await p.eval(solo); await p.until("document.body.classList.contains('r2on')", "等待的畫面", 20000); await p.until(go, "開始"); await sleep(1100); walk(await film(p), "大廳按「一個人打」");
    if (n === "電腦") { await p.eval("sessionStorage.setItem('mj.solo','1')" /* 打過一局才會記下來 */); await p.go("/mahjong/?ppl=/__ppl/&x=2"); await p.until("window.MJ&&document.body.classList.contains('r2on')", "等待的畫面", 40000); await sleep(1100); F = await film(p); ok(!F.some((f) => f.lobby > 0), "一個人打的時候重新整理：大廳沒有閃出來"); walk(F, "重新整理"); }
    await p.until("MJ.SHOW.can('grab')", "抓位載到了", 15000); await sleep(600);
    await p.eval("import('/mahjong/grab_ready.js').then(m=>{window.__ready=m.ready})"); const all = await p.until("__ready.box&&__ready.box.done", "備好", 15000).then(() => true, () => false); ok(all, "等待的畫面閒著的時候，抓位的東西備好了"); await p.eval("window.__had=new Set(MJ.TB.debug().S.r.info.programs),1"); await film(p);
    await p.eval(`${go}.click()`); await p.until("document.querySelector('.gr-skip')", "抓位", 20000); await p.until("!document.body.classList.contains('seamed')", "掀開", 15000); const made = await p.eval<string[]>("MJ.TB.debug().S.r.info.programs.filter(q=>!__had.has(q)&&!/^(MeshDepth|MeshNormal|Shader)Material$/.test(q.type)).map(q=>q.type)"); /* 掀開之後別題自己備的（表情的道具）不算 */ await sleep(1500); F = await film(p);
    ok(F.some((f) => f.pic > .97) && F.every((f) => f.table > .97 && f.stage > .97), "按「開始」：從頭到尾桌子都亮著，沒有黑的");
    { const c = F.findIndex((f) => f.pic > .97), l = F.findIndex((f, k) => k > c && f.pic < .97), A = F[c - 1], Z = F[l], w = shift(A, Z);
      ok(F[0].tiles > 3 && A.tiles === 0, `按「開始」：桌上收乾淨才換頁（${F[0].tiles} 張 → ${A.tiles} 張）`); ok(w.length === 3 && Z.who.length === 3 && Math.max(...w) < .02, `按「開始」：掀開前後三個人在同一個地方、一樣大（最多差 ${(Math.max(...w) * 100).toFixed(1)}%）`); { const q = palms(A, Z); ok(q.length === 3 && Math.max(...q) < .01, `按「開始」：掀開前後手也在同一個地方（最多差 ${(Math.max(...q) * 100).toFixed(1)}%）`); }
      { const [m, h, e] = joint(F); ok(m < .02 && h < .02 && e < .3, `按「開始」：蓋上去的那張圖跟前一格接得上（人多走 ${(m * 100).toFixed(1)}%、手 ${(h * 100).toFixed(1)}%、鏡頭 ${e.toFixed(2)} 單位）`); }
      const q = poise(F); ok(q.n > 2 && q.turn < 3, `按「開始」：圖淡完之前三個人的頭和身體沒有轉走（最多差 ${q.turn.toFixed(1)} 度，淡的時候量到 ${q.n} 格）`);
      const up = F.slice(l).find((f) => f.disc && f.disc[0] > -.5); ok(up && up.t - Z.t < 500, `按「開始」：掀開之後盤子馬上上來（${up ? (up.t - Z.t) | 0 : "沒有上來"} 毫秒）`);
      const D = F.filter((f) => f.disc); ok(D.length > 5 && D.every((f) => f.disc[1].length === 4 && f.disc[1].every((v: boolean) => v)), `盤子進出桌上的口：盤面、兩圈金邊、絨布一起畫（${D.length} 格）`); } { const [v, at] = fast(F); ok(v < .12, `按「開始」：鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); } { const d = apart(F); ok(d < 1.5, `按「開始」：掀開那一刻鏡頭還停在等待畫面的地方（差 ${d.toFixed(2)} 單位）`); }
    { const a = F.find((f) => f.pic > .97)?.t ?? 0, ms = (F.find((f) => f.t > a && f.pic < .97)?.t ?? 1e6) - a, late = made; /* 影子和朝向那幾支小，畫的時候才編得到 */
      ok(!late.length, `按「開始」：沒有等到這時候才編的材質 ${late}`); ok(ms < 900, `按「開始」：畫面停 ${ms | 0} 毫秒就掀開`); }
    await p.eval("document.querySelector('.gr-skip').click()"); await p.until("!document.body.classList.contains('grab')&&MJ.G", "開打", 20000); await sleep(300); F = await film(p);
    { const [v, at] = fast(F); ok(v < .12, `跳過：鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); } ok(F.every((f) => f.stage > .97), "跳過：沒有黑的");
    { const C = F.filter((f) => !f.room && f.pic < .97 && f.con[0] < -.15); ok(C.length > 3 && C.every((f) => f.con[1]), `中央盤從打開的口裡上來，不是從布裡冒出來（${C.filter((f) => f.con[1]).length} / ${C.length} 格口開著）`); }
    ok(await p.eval("!document.querySelector('.seam')&&!document.body.classList.contains('seamed')"), "蓋著的那張圖收乾淨");
    await p.until("MJ.mine", "輪到我", 60000); await pits(p); await film(p); await p.eval("document.getElementById('back').click()"); await sleep(200); await p.eval("[...document.querySelectorAll('#dlg button')].find(b=>/離開/.test(b.textContent))?.click()"); await p.until("MJ.at==='lobby'", "回大廳"); await sleep(700); F = await film(p);
    const f0 = F.findIndex((f) => f.lobby > 0); ok(f0 > 0 && F[f0].table === 1 && F.at(-1).table === 0 && F.at(-1).lobby === 1, "回大廳：底鋪上來的時候桌子還在，鋪滿才藏");
    /* 接回打到一半的那一桌：桌邊三位要重新請，掀開來三個人都要在 */ await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(1500); await film(p); await p.eval(`${go}.click()`); await p.until("document.body.classList.contains('seamed')", "蓋上", 6000); await p.until("!document.body.classList.contains('seamed')", "掀開", 9000); await sleep(400); F = await film(p);
    { const c = F.findIndex((f) => f.pic > .97), Z = F.find((f, k) => k > c && f.pic < .97)!; ok(c > 0 && F[c - 1].who.length === 3 && Z.who.length === 3 && Z.t - F[c].t < 1300, `按「繼續」：一掀開三個人都坐好了（${Z.who.length} 位），沒有蓋太久（${(Z.t - F[c].t) | 0} 毫秒）`); }
    /* 照房間看，一度都不該動（量到的都在 0.2 以內）。放到 3 度的話，圖還在就開始換也看不出來：起步慢，加上頭自己的彈簧，那半秒只轉一兩度 */ const calm = (F: Any[], w: string) => { const q = poise(F, true); ok(q.n > 2 && q.turn < .6, `按「繼續」${w}：圖淡完之前三個人的頭和身體沒有轉走（最多差 ${q.turn.toFixed(1)} 度，淡的時候量到 ${q.n} 格）`); ok(q.step < 2.5 && q.hand < .008, `按「繼續」${w}：淡完才換成牌桌上的樣子，沒有跳（一格最多 ${q.step.toFixed(2)} 度，手 ${(q.hand * 100).toFixed(2)}%）`); };
    await sleep(1100); calm(F.concat(await film(p)), "");
    await p.until("MJ.G&&!MJ.TB.busy()", "接回來", 20000); await home(p); await film(p); const kept = await p.eval<string>("localStorage.getItem('mj.save')");
    /* 沒打就走：備好的要全部還回去。連去三次，第三次不准比第二次多（第一次不比：同桌那幾位的模型第一次用到才送進顯示卡，之後留著給下一次用） */ await p.eval("localStorage.removeItem('mj.save')"); const left: string[] = []; for (let i = 0; i < 3; i++) { /* 每一趟坐同樣四位：每個人的貼圖張數不一樣，隨便抽的話本來就會差一兩張 */ await p.eval("(()=>{let a=7;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296}})()"); await p.eval(solo); await p.until("document.body.classList.contains('r2on')&&" + go, "等待的畫面", 20000); await p.until("__ready.box&&(__ready.box.done||" + !all + ")", "再備一次", 15000); await sleep(1800); await p.eval("document.getElementById('startBack').click()"); await p.until("MJ.at==='lobby'", "回大廳"); await sleep(900); left.push(await p.eval("(()=>{const i=MJ.TB.debug().S.r.info;return [i.programs.length,i.memory.textures,i.memory.geometries].join()})()")); }
    ok(await p.eval("!__ready.box") && left[1] === left[2], `沒打就離開房間：備好的東西丟掉了（材質、貼圖、形狀 ${left.join(" → ")}）`);
    /* 同一桌再接一次：重新打開網頁、畫質低 */ await p.eval(`localStorage.setItem('mj.save',${JSON.stringify(kept)}),1`); await p.go("/mahjong/?ppl=/__ppl/&fx=low"); await p.until("window.MJ&&(MJ.at==='lobby'||MJ.at==='start')", "大廳", 40000); await sleep(400); if (await p.eval("MJ.at==='lobby'")) await p.eval(solo); await p.until(ready1, "等待的畫面", 25000); await sleep(1800); await film(p);
    await p.eval(`${go}.click()`); await p.until("document.body.classList.contains('seamed')", "蓋上", 6000); await p.until("!document.body.classList.contains('seamed')", "掀開", 9000); await sleep(1500); calm(await film(p), "（重新打開網頁、畫質低）");
    quiet(p);
  } catch (e) { ok(false, String(e)); console.log(p.logs.slice(0, 5).join("\n")); } finally { await p.close(); }
}

/* ================= 換到一半碰上意外 ================= */
const lit = "(()=>{const h=document.getElementById('hush'),s=document.querySelector('.seam');return {hush:h.hidden?0:+getComputedStyle(h).opacity,pic:!!s,shape:s?s.width/s.height/(innerWidth/innerHeight):0,seamed:document.body.classList.contains('seamed'),at:MJ.at}})()";
if (part("bump")) {
  console.log("換到一半碰上意外"); let p = await Page.start({ w: 393, h: 852, dpr: 2, mobile: true, extra }); const sit = async () => { await p.eval("localStorage.removeItem('mj.save')"); await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(500); }, press = async () => { await p.eval(`${go}.click()`); await p.until("document.body.classList.contains('seamed')", "蓋上", 6000); };
  /* 等到輪到我打牌：別人打的都過 */ const turn = () => p.until("MJ.mine&&MJ.mine.own&&!MJ.TB.busy()||MJ.mine&&!MJ.mine.own&&MJ.mine.answer({t:'pass'})&&0", "輪到我", 60000);
  const step = async (n: string, f: () => Promise<void>) => { try { await f(); } catch (e) { ok(false, n + "：" + String(e).slice(0, 200)); } await home(p).catch(() => {}); };
  try {
    await p.go("/mahjong/?ppl=/__ppl/&fx=low"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(600);
    await step("抄不到畫面", async () => {
      await sit(); await p.eval("(()=>{const P=HTMLCanvasElement.prototype,o=P.getContext,S=MJ.TB.debug().S;window.__gc=()=>{P.getContext=o};P.getContext=function(t,x){return t==='2d'&&this.width===S.canvas.width&&this.height===S.canvas.height?null:o.call(this,t,x)}})()"); await press(); const a = await p.eval(lit); ok(a.hush === 1, "抄不到畫面（手機記憶體不夠）：換成大廳那塊底蓋著，不是一張空的桌子");
      ok(await p.until("document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')", "抓位", 9000).then(() => true, () => false), "抄不到畫面：照樣走到抓位"); await sleep(500); ok((await p.eval(lit)).hush === 0, "抄不到畫面：那塊底收乾淨"); await p.eval("__gc()");
    });
    await step("頂列", async () => { await sit(); await press(); const hit = await p.eval("(()=>{const r=document.getElementById('back').getBoundingClientRect(),e=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);return !!(e&&e.closest('#bar'))})()"); ok(!hit, "蓋著的時候頂列看不到，也按不到"); });
    await step("切出去", async () => {
      /* 還沒坐到牌桌前就切走了：「切走」那一下抓位還不在，聽不到 */ await sit(); await p.eval("(()=>{const d=document;let h=false;Object.defineProperty(d,'hidden',{configurable:true,get:()=>h});Object.defineProperty(d,'visibilityState',{configurable:true,get:()=>h?'hidden':'visible'});window.__away=v=>{h=v;d.dispatchEvent(new Event('visibilitychange'))}})()"); await press(); await p.eval("__away(true),1");
      await p.until("document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')", "抓位", 9000); await sleep(3600); await p.eval("__away(false),1"); ok(await p.until("!document.body.classList.contains('grab')&&MJ.G", "開打", 5000).then(() => true, () => false), "抓位開始之前就切出去，回來直接到結果，不從頭演"); await p.eval("(delete document.hidden,delete document.visibilityState,1)");
    });
    await step("轉方向", async () => { await sit(); await p.eval(`import("/mahjong/seam.js").then(m=>{window.__left=-1;const f=()=>{removeEventListener("resize",f);setTimeout(()=>{__left=m.seam.meet().length+(m.seam.take()?1:0)})};addEventListener("resize",f)})`); await press(); await p.size(852, 393, 2, true); await sleep(120); const a = await p.eval(lit), left = await p.eval("__left"); ok(left === 0, `轉了方向，舊方向的人和鏡頭不留給下一頁（還留著 ${left} 個）：留著的話灰底一淡開，左右兩位會從對面滑過來`); ok(!a.seamed || a.hush === 1 && !a.pic, `蓋著的時候轉方向：壓扁的那張圖收掉，換那塊底（圖的形狀差 ${a.shape.toFixed(2)} 倍）`); ok(await p.until("document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')", "抓位", 9000).then(() => true, () => false), "轉方向之後照樣走到抓位"); await p.size(393, 852, 2, true); await sleep(300); });
    await step("繼續、重新開始", async () => {
      await sit(); await press(); await p.until("document.querySelector('.gr-skip')", "抓位", 9000); await p.eval("document.querySelector('.gr-skip').click()"); await p.until("MJ.mine", "輪到我", 30000); await home(p); await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(400);
      await p.eval(`(()=>{const h=()=>(${go}).click();h();setTimeout(()=>document.getElementById('resume').click(),330)})()`); await sleep(2200); const a = await p.eval("({at:MJ.at,dlg:document.getElementById('dlg').open,G:!!MJ.G})"); ok(a.at === "table" && !a.dlg && a.G, `按了繼續馬上又碰到重新開始：照樣接回牌局，不跳確認（${JSON.stringify(a)}）`); await p.eval("(document.getElementById('dlg').open&&document.getElementById('dlg').close(),1)");
    });
    await step("一直點同一個地方", async () => {
      /* 上一步剛接回來。記下一張手牌在畫面的哪裡，出去再按一次「繼續」，從換頁那一刻起就點那裡 */
      const at = () => p.eval<Any>("(()=>{const D=MJ.TB.view(),id=D.hand[0][6],b=MJ.TB.tileBox(id);return {id,x:b.reduce((s,q)=>s+q.x,0)/4,y:b.reduce((s,q)=>s+q.y,0)/4,sel:MJ.pick,river:D.river[0].length,mine:!!MJ.mine}})()");
      const back = async () => { await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(400); await press(); };
      await back(); await turn(); await sleep(600); const a = await at(); await home(p);
      await back(); let taps = 0; for (const t0 = Date.now(); Date.now() - t0 < 2600; taps++) { await p.tap(a.x, a.y); await sleep(110); } const b = await at(); ok(b.mine && b.sel === null && b.river === a.river, `按了繼續一直點同一張牌（${taps} 下）：沒有選到，也沒有打出去（河裡 ${a.river} → ${b.river} 張）`);
      await sleep(600); await p.tap(a.x, a.y); await p.until("MJ.pick!==null", "選到", 3000).catch(() => {}); const c = await at(); await sleep(200); await p.tap(a.x, a.y); await p.until(`MJ.TB.view().river[0].length>${b.river}`, "打出去", 3000).catch(() => {}); const d = await at(); ok(c.sel === a.id && d.river === a.river + 1, `停一下再點：第一下選到、第二下打出去（河裡 ${c.river} → ${d.river} 張）`);
    });
    await step("剛掀開就按到字", async () => {
      /* 做一桌輪到我、手上有一副暗槓的：掀開 0.2 秒就點「槓」不算，看清楚了再點才算。順便點一張沒點過的手牌：不是同一串，靠的是「剛掀開」那一條 */
      const has = await p.eval<boolean>("(()=>{const E=MJ.E;for(let s=1;s<4000;s++){const M=E.newMatch({seed:s,dealer:0}),G=E.startHand(M).G,o=E.options(G,0);if(o&&o.own&&!o.win&&o.kong.length===1){localStorage.setItem('mj.save',JSON.stringify({v:1,M,G,cast:null}));return true}}return false})()"); if (!has) return ok(false, "找不到一開始就有暗槓的牌局");
      const word = "document.querySelector('.ak button[aria-label^=\"槓\"]')||document.querySelector('#act button[aria-label^=\"槓\"]')", melds = "MJ.G.p[0].melds.length"; await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(400); await press();
      const r = await p.eval<Any>(`(async()=>{const nap=ms=>new Promise(r=>setTimeout(r,ms));while(document.body.classList.contains('seamed'))await new Promise(requestAnimationFrame);const t0=performance.now();let b;while(!(b=${word})&&performance.now()-t0<330)await nap(10);const at=performance.now()-t0;if(b){const q=b.getBoundingClientRect(),o={clientX:q.x+q.width/2,clientY:q.y+q.height/2,bubbles:true,cancelable:true,pointerId:9,pointerType:'touch',detail:1};b.dispatchEvent(new PointerEvent('pointerdown',o));b.dispatchEvent(new PointerEvent('pointerup',o));b.dispatchEvent(new MouseEvent('click',o))}
        const D=MJ.TB.view(),x=MJ.TB.tileBox(D.hand[0][3]),o={clientX:x.reduce((s,q)=>s+q.x,0)/4,clientY:x.reduce((s,q)=>s+q.y,0)/4,bubbles:true,cancelable:true,pointerId:9,pointerType:'touch'},T=document.getElementById('table');T.dispatchEvent(new PointerEvent('pointerdown',o));T.dispatchEvent(new PointerEvent('pointerup',o));const sel=MJ.pick;await nap(900);return {b:!!b,at,sel,melds:${melds},still:!!(${word})}})()`);
      ok(r.b && r.melds === 0 && r.still, `掀開 ${r.at | 0} 毫秒就點到「槓」：不算，字還在（${r.b ? "點到了" : "字還沒出來"}，吃碰槓 ${r.melds} 組）`); ok(r.sel === null, `剛掀開就點到一張手牌：不算（選到 ${r.sel}）`);
      const q: Any = await p.eval(`(()=>{const q=(${word}).getBoundingClientRect();return {x:q.x+q.width/2,y:q.y+q.height/2}})()`); await p.tap(q.x, q.y); ok(await p.until(`${melds}===1`, "槓了", 5000).then(() => true, () => false), "看清楚了再點「槓」：算");
    });
    await step("蓋著就推牌", async () => {
      const at = () => p.eval<Any>("(()=>{const D=MJ.TB.view(),id=D.hand[0][6],b=MJ.TB.tileBox(id);return {id,x:b.reduce((s,q)=>s+q.x,0)/4,y:b.reduce((s,q)=>s+q.y,0)/4,river:D.river[0].length,mine:!!MJ.mine}})()"), push = async (x: number, y: number, first: () => Promise<unknown> = async () => {}) => { const send = (type: string, dy = 0) => p.cdp("Input.dispatchTouchEvent", { type, touchPoints: type === "touchEnd" ? [] : [{ x, y: y - dy }] }); await send("touchStart"); await first(); for (let i = 1; i <= 12; i++) { await send("touchMove", i * 14); await sleep(16); } await send("touchEnd"); await sleep(900); };
      const back = async () => { await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(400); await press(); };
      await back(); await turn(); await sleep(700); const a = await at(); await home(p);
      /* 蓋著就按住，等掀開了才推 */ await back(); await push(a.x, a.y, () => p.until("MJ.mine&&!document.querySelector('.seam')&&!MJ.TB.busy()", "掀開", 9000).then(() => sleep(600))); const b = await at(); ok(b.river === a.river, `蓋著的時候按住一張牌、掀開才推：不算（河裡 ${a.river} → ${b.river} 張）`);
      await push(a.x, a.y); const c = await at(); ok(c.river === a.river + 1, `看清楚了再推：打得出去（河裡 ${b.river} → ${c.river} 張）`);
    });
    await step("抓位演到一半轉成橫的", async () => {
      await sit(); await press(); await p.until("document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')", "抓位", 9000); await sleep(700); await p.size(852, 393, 2, true); await sleep(1300);
      /* 遠的那兩位：頭頂（最高的那一點）在畫面的第幾點，負的就是切掉了 */ const top = () => p.eval<number[]>("(()=>{const S=MJ.TB.debug().S,R=MJ.SHOW.bag.grab;return R.M.filter(M=>M&&M.A&&M.g.position.z<-2).map(M=>{let y=1e9;const v=M.g.position.clone();M.g.updateMatrixWorld(true);M.A.root.traverse(o=>{if(o.isSkinnedMesh)for(let i=0;i<o.geometry.attributes.position.count;i+=37){o.getVertexPosition(i,v);o.localToWorld(v);v.project(S.camera);y=Math.min(y,(.5-v.y*.5)*innerHeight)}});return y|0})})()");
      const a = await top(); await sleep(2600); const b = await top(); ok(a.length === 2 && b.length === 2 && Math.min(...a, ...b) >= 0, `抓位演到一半轉成橫的：遠的兩位整顆頭都在（頭頂在第 ${a} 點，後來 ${b}）`); await p.size(393, 852, 2, true); await sleep(300);
    });
    ok(!p.logs.some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤" + [...new Set(p.logs)].join(" | ").slice(0, 300)); await p.close();
    /* 沒有抓位的時候鏡頭是牌桌自己滑的（table.js 的 arrive） */
    p = await Page.start({ w: 900, h: 600, extra }); await p.go("/mahjong/?ppl=/__ppl/&fx=low&show=0"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(500);
    const down = async () => { /* 有打到一半的就是「繼續」，那條路鏡頭本來就不滑 */ await p.eval("localStorage.removeItem('mj.save')"); await p.eval(solo); await p.until("MJ.at==='start'&&!document.getElementById('start').hidden", "開始", 9000); await sleep(400); await p.eval("document.getElementById('go').click()"); await p.until("!document.body.classList.contains('seamed')&&MJ.at==='table'", "坐下", 9000); };
    await step("滑到一半離開", async () => { /* 一掀開就走：滑一趟要 1.25 秒，慢一點走它就滑完了，什麼都測不到 */ await down(); await p.eval("document.getElementById('back').click()"); await p.until("MJ.at==='lobby'", "回大廳", 6000); await sleep(500); await down(); const L = await p.eval<number[]>("new Promise(ok=>{const l=[],t0=performance.now(),c=MJ.TB.debug().S.camera,f=()=>{l.push(c.position.y);performance.now()-t0<1800?requestAnimationFrame(f):ok(l)};f()})"), j = Math.max(...L.slice(1).map((v, i) => Math.abs(v - L[i]))); /* 這一頁的鏡頭本來就停在牌桌的位置，一格都不該動。跳多大看上一趟剩多少，所以門檻放在「有沒有動」 */ ok(j < .1, `滑到一半離開、再坐下：上一趟沒有跑進來，鏡頭沒有跳（一格最多 ${j.toFixed(2)} 單位）`); });
  } catch (e) { ok(false, String(e)); console.log(p.logs.slice(0, 5).join("\n")); } finally { await p.close(); }
}

/* ================= 等很久 ================= */
if (part("wait")) {
  /* 檔案在大廳就先拿了：從按下去那一刻才開始數，不然人還在大廳它就到了 */
  console.log("等很久"); const lag = async (ms: number) => { const f = await Deno.makeTempFile({ suffix: ".js" }); await Deno.writeTextFile(f, `await new Promise(r=>addEventListener("click",e=>{if(e.target.closest("#lbSolo"))setTimeout(r,${ms})},true));\n` + await Deno.readTextFile(extra["/mahjong/room_scene.js"] ?? new URL("../docs/mahjong/room_scene.js", import.meta.url))); return { ...extra, "/mahjong/room_scene.js": "/private" + f.replace(/^\/private/, "") }; };
  /* 慢的網路是一起慢的：檔案晚到之後，立體的還要再等頭像才開始搭，這一段原本那一頁也不能先抽走 */ const SLOW = `(()=>{const I=HTMLImageElement.prototype,d=I.decode;I.decode=function(){return /_c\\.webp/.test(this.src)?new Promise(r=>setTimeout(r,600)).then(()=>d.call(this)):d.call(this)}})()`;
  for (const [ms, flat] of [[900, false], [4200, true]] as const) {
    const p = await Page.start({ w: 1000, h: 680, extra: await lag(ms) }); try {
      await p.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{${REC}});${flat ? SLOW : ""}` }); await p.go("/mahjong/?ppl=/__ppl/&fx=low"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(400); await film(p); await p.eval(solo); await p.until("document.body.classList.contains('r2on')", "等待的畫面", 20000); await sleep(400); const F = await film(p), n = F.filter((f) => f.old > .5 && f.hush < .5 && !f.room), t = n[0]?.t - F.find((f) => f.lobby < .5)?.t, bare = F.filter((f) => f.lobby < .5 && f.hush < .5 && f.old < .5 && !f.room);
      ok(flat ? n.length > 20 && t > 1200 : !n.length, flat ? `等待畫面晚 ${ms} 毫秒才到：等夠久才先露出原本那一頁（第 ${t | 0} 毫秒）` : `等待畫面晚 ${ms} 毫秒才到：原本那一頁沒有先露出來（露了 ${n.length} 格）`); ok(F.at(-1).room && !bare.length, `立體的到了就換過去，中間沒有變成一張空桌子（${bare.length} 格）`); quiet(p);
    } catch (e) { ok(false, String(e)); } finally { await p.close(); }
  }
  /* 減少動態＋鍵盤：打開換角色再按好了，焦點要在頁面裡看得到的東西上 */
  { const p = await Page.start({ w: 1000, h: 680, reduced: true, extra }); try {
    await p.go("/mahjong/?ppl=/__ppl/&fx=low"); await p.until("window.MJ&&MJ.at==='lobby'", "大廳", 40000); await sleep(400); await p.eval(solo); await p.until(ready1, "等待的畫面", 20000); await sleep(300); const on = () => p.eval<string>("(()=>{const e=document.activeElement;return e&&e.closest('.r2')?(e.getAttribute('aria-label')||e.className)+(e.checkVisibility({visibilityProperty:true})?'':'（看不到）'):'頁面外'})()");
    /* 帶著字送，瀏覽器才會當成按下去 */ const enter = async () => { for (const type of ["keyDown", "keyUp"]) await p.cdp("Input.dispatchKeyEvent", { type, key: "Enter", code: "Enter", windowsVirtualKeyCode: 13, ...(type === "keyDown" ? { text: "\r" } : {}) }); await sleep(300); };
    await p.eval("document.querySelector('.r2 [data-k=sw]').focus(),1"); await enter(); const a = await on(); await p.eval("document.querySelector('.r2 [data-k=ok]').focus(),1"); await enter(); const b = await on(); ok(!/頁面外|看不到|換角色/.test(a), `減少動態：按換角色，焦點進到挑角色那一頁（${a}）`); ok(/換角色/.test(b) && !/看不到/.test(b), `減少動態：按好了，焦點回到換角色（${b}）`);
  } catch (e) { ok(false, String(e)); } finally { await p.close(); } }
  /* 朋友的連結、登入過期、又慢：伺服器還沒說「沒有登入」就按了回大廳，後來說了也不准帶去登入。鑰匙還在、換新的那一趟最後說沒有，真的那一支就是這樣 */
  for (const [ok1, when] of [[0, "一打開就過期"], [1, "坐下的時候才發現過期"]] as const) { const net = await startNet({ speed: 1, seed: 7, extra }); let a: Player | null = null; try {
    a = await Player.open(net.base, { uid: "3", name: "小丙", w: 393, h: 852, mobile: true }); await a.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `(()=>{let v,n=0;Object.defineProperty(window,'supabase',{configurable:true,get:()=>v,set(x){const c=x.createClient;x.createClient=(...q)=>{const s=c(...q),g=s.auth.getSession.bind(s.auth);s.auth.getSession=()=>n++<${ok1}?g():new Promise(r=>setTimeout(()=>{window.__said=1;r({data:{session:null},error:null})},4200));s.auth.onAuthStateChange=()=>({data:{subscription:{unsubscribe(){}}}});return s};v=x}})})()` });
    const to = () => a!.eval<string>("location.pathname").catch(() => "換頁中"); await a.go("/mahjong/?ppl=/__ppl/&fx=low&room=ABCD"); await a.until("window.MJ&&(()=>{const w=document.querySelector('.hush-w');return w&&!document.getElementById('hush').hidden&&getComputedStyle(w).visibility==='visible'})()", "連線中", 20000); await a.eval("document.getElementById('hushOut').click(),1"); await a.until("window.__said", "伺服器說沒有登入", 9000).catch(() => { /* 人已經被帶走，下一行會紅 */ }); await sleep(1500);
    const u = await to(), c = await a.eval<string>("document.getElementById('lcIn').value").catch(() => ""); ok(/mahjong/.test(u) && c === "ABCD", `登入過期又慢（${when}），先按了回大廳：人留在大廳，房號還在那一格（${u}，${c || "空的"}）`);
    await a.eval("document.getElementById('lbGo').click(),1").catch(() => {}); let v = ""; for (let i = 0; i < 50 && !/login/.test(v); i++) { await sleep(150); v = await to(); } ok(/login/.test(v), `${when}：自己再按「進去」，這時候才去登入（${v}）`);
  } catch (e) { ok(false, String(e)); } finally { if (a) await a.close(); await net.stop(); } }
  /* 減少動態：桌子是一下子收掉的，沒開成也要擺得回來 */
  { const net = await startNet({ speed: 1, seed: 7, extra }); let a: Player | null = null; try {
    a = await Player.open(net.base, { uid: "1", name: "阿甲", w: 1000, h: 680, reduced: true }); await a.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{window.__net={};${REC}})` }); await a.go("/mahjong/?ppl=/__ppl/&fx=low&open=1"); await a.until("MJ.at==='room'&&document.body.classList.contains('r2on')&&document.getElementById('hush').hidden", "房間", 40000);
    await sleep(600); const n = async () => (await film(a!.page)).at(-1).tiles, n0 = await n(); await a.eval("(()=>{const N=MJ.NET,o=N.api;N.api=()=>{N.api=o;return new Promise(ok=>setTimeout(()=>ok({error:'有人先走了'}),900))}})()"); await a.eval(`${go}.click(),1`); await sleep(500); const n1 = await n(); await sleep(1200); const n2 = await n(); ok(n0 > 140 && n1 === 0 && n2 === n0, `減少動態，按了開始又說不行：桌上的牌收掉、又擺回來（${n0} → ${n1} → ${n2} 張）`);
  } catch (e) { ok(false, String(e)); } finally { if (a) await a.close(); await net.stop(); } }
  /* 連線的房間：鍵盤放一個電腦、再移除；網路慢的時候等的那一頁 */
  { const net = await startNet({ speed: 1, seed: 7, extra }); let a: Player | null = null, b: Player | null = null; try {
    a = await Player.open(net.base, { uid: "1", name: "阿甲", w: 1000, h: 680 }); await a.go("/mahjong/?ppl=/__ppl/&fx=low&open=1"); await a.until("MJ.at==='room'&&document.body.classList.contains('r2on')&&document.getElementById('hush').hidden", "房間", 40000); await sleep(400);
    const on = () => a!.eval<string>("(()=>{const e=document.activeElement;return e&&e.closest('.r2')&&e.checkVisibility()?e.getAttribute('aria-label')||e.className:'頁面外'})()"); await a.eval("document.querySelector('.r2 [data-k=ai1]').focus(),document.querySelector('.r2 [data-k=ai1]').click(),1"); await a.until("MJ.NET.room.seats[1].kind==='ai'", "放好", 6000); await sleep(400); const s1 = await on(); ok(/移除/.test(s1), `鍵盤放一個電腦：焦點接到「移除」（${s1}）`);
    await a.eval("document.querySelector('.r2-who[data-r=\"1\"] button').click(),1"); await a.until("MJ.NET.room.seats[1].kind==='open'", "拿掉", 6000); await sleep(400); const s2 = await on(); ok(/放一個 AI/.test(s2), `按移除：焦點接回「放一個 AI」（${s2}）`);
    /* 桌子已經在收了才知道開不成 */ const desk = "(()=>{const S=MJ.TB.debug().S,d=document.querySelector('.r2');return [d.classList.contains('off')?'字不見了':'',S.hole.visible?'口開著':'',S.slots.some(m=>m.visible)?'縫開著':'',+getComputedStyle(d).opacity<1?'淡掉了':''].filter(Boolean).join('、')})()";
    for (const r of [1, 2, 3]) { await a.eval(`document.querySelector('.r2 [data-k=ai${r}]').click(),1`); await a.until(`MJ.NET.room.seats[${r}].kind==='ai'`, "放好", 6000); } await a.until("!document.querySelector('.r2 [data-k=go]').hidden", "可以開始", 6000); await sleep(1200) /* 最後一位還在砌牌就按：收到一半的牌最多，最難擺回來 */; await a.eval("(()=>{const N=MJ.NET,o=N.api;N.api=()=>{N.api=o;return new Promise(ok=>setTimeout(()=>ok({error:'有人先走了'}),900))}})()"); await a.eval("document.querySelector('.r2 [data-k=go]').click(),1"); await sleep(600); const mid = await a.eval(desk); await sleep(2800) /* 還在飛的那幾張要等，最晚按下去 0.9 秒才送出去；加上 0.9 秒才回說不行、0.8 秒擺回來 */; const end = await a.eval(desk);
    ok(mid !== "" && end === "" && await a.eval("MJ.at==='room'"), `按了開始，伺服器說不行：收到一半的桌子照原樣擺回來（按下去：${mid || "沒有動"}；後來：${end || "擺回來了"}）`); await a.eval("document.querySelector('.r2-who[data-r=\"1\"] button').click(),1"); await a.until("MJ.NET.room.seats[1].kind==='open'", "空出來", 9000);
    const code = await a.eval("MJ.NET.code"); b = await Player.open(net.base, { uid: "2", name: "小乙", w: 393, h: 852, mobile: true }); await b.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: "(()=>{const g=()=>{try{__fault.delay=3500}catch(e){setTimeout(g,5)}};g()})()" }); await b.go(`/mahjong/?ppl=/__ppl/&fx=low&room=${code}`);
    await b.until("window.MJ&&!document.getElementById('hush').hidden", "底", 20000); const see = "(()=>{const w=document.querySelector('.hush-w'),h=document.getElementById('hush'),c=w&&getComputedStyle(w),r=document.getElementById('hushOut');return {up:!h.hidden,on:!!w&&!h.hidden&&c.visibility==='visible'&&+c.opacity>.9,text:w?w.innerText.replace(/\\s+/g,' '):''}})()"; const early = await b.eval(see); ok(early.up && !early.on, "連線慢：剛開始只有那塊底，沒有字");
    ok(await b.until(`${see}.on`, "連線中", 5000).then(() => true, () => false), "連線慢：等超過兩秒，說連線中、可以回大廳"); const txt = await b.eval(see); ok(/連線中/.test(txt.text) && /回大廳/.test(txt.text) && txt.up, `那一頁寫的是「${txt.text}」`);
    await b.eval("document.getElementById('hushOut').click(),1"); await sleep(700); ok(await b.eval("MJ.at==='lobby'&&document.getElementById('hush').hidden&&!document.getElementById('lobby').hidden"), "按回大廳：馬上回到大廳"); 
    /* 來回各慢 3.5 秒：坐上了的回話要 3.5 秒才到，跟伺服器說離開又要 3.5 秒 */ const here = async () => (await net.peek(code)).seats.some((s: Any) => s.name === "小乙"); let sat = await here(), t0 = Date.now(); while (Date.now() - t0 < 14000) { const h = await here(); if (sat && !h) break; sat ||= h; await sleep(150); }
    ok(await b.eval("MJ.at==='lobby'&&document.getElementById('hush').hidden"), "伺服器後來回話了，也不會又被拉進房間"); ok(sat && !await here(), `位子也還回去了，朋友那邊不會多一個不在的人（${sat ? "坐上過，" + ((Date.now() - t0) / 1000).toFixed(1) + " 秒後空出來" : "沒有坐上過"}）`);
    /* 房主自己按：伺服器回得比收桌子快，那不是沒開成，不准把牌擺回來。口開了幾成量抄下來的那一刻：量換頁的前一格，掉格的時候看到的是它還在開 */ await a.eval("import('/mahjong/seam.js').then(({seam})=>{const o=seam.hold;seam.hold=function(...x){const S=MJ.TB.debug().S;if(window.__go&&__go.gap<0)__go.gap=S.hole.visible?S.hole.gap:0;return o.apply(this,x)}})"); await b.close(); b = null; await a.until("MJ.NET.room.seats.filter(s=>s.kind==='open').length===1", "小乙走了", 15000); await a.eval("document.querySelector('.r2 [data-k=ai1]').click(),1"); await a.until("MJ.NET.room.seats[1].kind==='ai'", "放好", 6000); await sleep(4200) /* 他走過來、砌完、四排合起來。還在砌就按的要多等那幾張，在 mahjong_room 的 start 量 */;
    await a.eval("(()=>{const w=window.__go={t:performance.now(),ms:0,gap:-1};document.querySelector('.r2 [data-k=go]').click();const f=()=>{if(document.body.classList.contains('seamed')){w.ms=performance.now()-w.t;return}requestAnimationFrame(f)};f()})()"); await a.until("__go.ms>0", "換頁", 8000); const g: Any = await a.eval("__go"); ok(g.ms < 1300 && g.gap > .99, `房主按開始：收乾淨、口打開就換頁（${g.ms | 0} 毫秒，口開了 ${(g.gap * 100) | 0}%）`);
  } catch (e) { ok(false, String(e)); if (b) console.log(b.page.logs.slice(0, 4).join("\n")); } finally { if (a) await a.close(); if (b) await b.close(); await net.stop(); } }
}

/* ================= 連線的客人 ================= */
const PH = { w: 393, h: 852, dpr: 2, mobile: true }, MAC = { w: 1280, h: 800 }, SM = { w: 900, h: 600 };
type Net = Awaited<ReturnType<typeof startNet>>;
/** 開一桌：甲是房主，乙是客人，一個電腦，空一個位子（那一邊的牌還散著）。see 量哪一邊 */
async function table(net: Net, o: Any, host = false) {
  const mk = async (uid: string, name: string, x: string, s: Any) => { const p = await Player.open(net.base, { uid, name, ...s }); await p.page.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `addEventListener('DOMContentLoaded',()=>{window.__net={};${REC}})` }); await p.go(`/mahjong/?ppl=/__ppl/${x}`); await p.until("document.querySelector('.r2')", "等待的畫面", 40000); return p; };
  const a = await mk("1", "阿甲", "&open=1", host ? o : SM); let b: Player | null = null;
  try {
    b = await mk("2", "小乙", "&room=" + await a.eval("MJ.NET.code"), host ? SM : o); const g = b; await a.eval("document.querySelector('.r2 [data-k=ai1]:not([hidden]),.r2 [data-k=ai2]:not([hidden])').click()"); await g.until("MJ.SHOW.can('grab')&&MJ.NET.room.seats.filter(s=>s.kind!=='open').length===3", "三個人", 15000); await sleep(3600);
    return { a, b, see: host ? a : b, close: async () => { await a.close(); await g.close(); } };
  } catch (e) { await a.close(); if (b) await b.close(); throw e; }
}
const begin = `${go}.click()`, shown = "document.querySelector('.gr-skip')&&!document.body.classList.contains('seamed')&&MJ.at==='table'";
/** 從伺服器說開了，到蓋上、掀開、再過 ms */
const watch = async (t: Any, ms = 1300) => { await t.see.eval("__f.splice(0),1"); await t.a.eval(begin); await t.see.until(shown, "掀開", 15000); await sleep(ms); const F = await t.see.eval("__f.splice(0)") as Any[], i = F.findIndex((f) => f.play), c = F.findIndex((f, k) => k >= i && f.pic > .97), l = F.findIndex((f, k) => k > c && f.pic < .97); return { F, i, c, l, wait: F[c].t - F[i].t, last: F[c - 1], first: F[l], after: F.slice(l), told: F.slice(i) }; };
const still = (p: Player) => ok(!p.news().some((l) => /^(例外|error|載不到)/.test(l)), "主控台零錯誤");
if (part("guest") || part("odd")) {
  const net = await startNet({ speed: 1, seed: 7, extra }); if (net.seam) { ok(false, net.seam); }
  const run = async (what: string, o: Any, f: (t: Any) => Promise<void>, host = false) => { if (!what.includes(Deno.args[1] ?? "")) return; console.log(what); let t: Any = null; try { t = await table(net, o, host); await f(t); still(t.see); } catch (e) { ok(false, what + "：" + String(e).slice(0, 300)); if (t) console.log(t.see.page.logs.slice(0, 5).join("\n")); } finally { if (t) await t.close(); } };
  /** 收乾淨、接得上 */
  const clean = (x: Any) => {
    ok(x.F[x.i].tiles > 3 && x.last.tiles === 0, `伺服器說開了的時候桌上有 ${x.F[x.i].tiles} 張牌，換頁那一格剩 ${x.last.tiles} 張`); ok(x.wait > 350 && x.wait < 1850, `等桌子收好才換頁（${x.wait | 0} 毫秒）`);
    { const [v, at] = fast(x.told); ok(v < .12, `鏡頭沒有跳（最快每毫秒 ${v.toFixed(3)} 單位，在第 ${at | 0} 毫秒）`); }
    /* 掀開那一刻：鏡頭相對桌子還在原地。桌子自己可以是斜的，所以把鏡頭轉回桌子的方向再比 */ const rel = (f: Any) => { const c = Math.cos(-f.turn), s = Math.sin(-f.turn), [X, y, z] = f.cam; return [X * c + z * s, y, z * c - X * s]; }, p = rel(x.last), q = rel(x.first), d = Math.hypot(...p.map((v: number, k: number) => v - q[k])); ok(d < 1.5, `掀開那一刻鏡頭還停在等待畫面的地方（差 ${d.toFixed(2)} 單位）`);
  };
  if (part("guest")) {
    await run("客人，電腦", MAC, async (t) => { const x = await watch(t); clean(x); const d = shift(x.last, x.first); if (Deno.env.get("DUMP")) console.log(JSON.stringify(await t.see.eval("window.__gr||0"))),console.log(JSON.stringify([x.F[x.i].who, x.last.who, x.first.who])); ok(d.length === 2 && Math.max(...d) < .02, `掀開前後大家在同一個地方，沒有換人（最多差 ${(Math.max(...d) * 100).toFixed(1)}%）`); });
    await run("客人正在對面換角色", MAC, async (t) => {
      await t.see.eval("document.querySelector('.r2 [data-k=sw]').click()"); await sleep(1500); const x = await watch(t); ok(Math.abs(x.F[x.i].az) > 2.5, `開局的時候鏡頭在桌子對面（${(x.F[x.i].az * 57.3) | 0}°）`); ok(x.wait < 420, `不收桌子，馬上走（${x.wait | 0} 毫秒）`);
      const far = Math.max(...x.after.map((f: Any) => Math.abs(f.az))); ok(far < .3, `掀開之後鏡頭沒有從旁邊轉回來（最多偏 ${(far * 57.3).toFixed(0)}°）`);
    });
    await run("客人，直拿", PH, async (t) => clean(await watch(t)));
    await run("房主自己按", MAC, async (t) => { const x = await watch(t); ok(x.last.tiles === 0, `換頁那一格桌上剩 ${x.last.tiles} 張牌`); /* 剩下的只有最後一截和口蓋（三、四百毫秒）；從頭再收一次要一秒多 */ ok(x.wait < 700, `伺服器回話之後沒有再收一次（${x.wait | 0} 毫秒）`); }, true);
  }
  if (part("odd")) {
    const settled = "MJ.at==='lobby'&&!document.querySelector('.seam')&&!document.body.classList.contains('seamed')&&!document.body.classList.contains('r2on')";
    await run("等的時候離開", MAC, async (t) => {
      const b: Player = t.b; await t.a.eval(begin); await b.until("MJ.NET.room&&MJ.NET.room.phase!=='lobby'", "開了", 8000); await sleep(150); ok(await b.eval("MJ.at==='room'"), "還在等桌子收好"); await b.eval("document.getElementById('back').click()"); await sleep(60); await b.eval("[...document.querySelectorAll('#dlg button')].find(x=>/離開/.test(x.textContent))?.click()");
      await b.until("MJ.at==='lobby'", "回大廳", 4000); await sleep(2600); ok(await b.eval(settled), "回到大廳，兩秒半之後還在大廳，沒有被帶去牌桌");
      await b.eval("document.getElementById('lbSolo').click()"); await b.until("MJ.at==='start'&&document.body.classList.contains('r2on')", "一個人打的等待畫面", 20000); await b.until(go, "開始", 8000); await sleep(900); await b.eval(`${go}.click()`); ok(await b.until("document.querySelector('.gr-skip')||MJ.G", "開打", 12000).then(() => true, () => false), "接著開一桌照樣進得去");
    });
    await run("那一頁一直沒說收好了", MAC, async (t) => { await t.see.eval("(MJ.SHOW.kit('room').gates.leave=()=>new Promise(()=>{}),1)"); const x = await watch(t, 300); ok(x.wait > 1500 && x.wait < 2300, `最多等一秒六就走（${x.wait | 0} 毫秒）`); ok(x.F.slice(x.i, x.c).every((f: Any) => f.room), "等的時候等待的畫面沒有被拆掉"); });
    /* 伺服器沒有這兩條路，直接改資料表：推播照樣是真的一筆一筆送 */
    const set = async (t: Any, sql: string) => { await net.rows(`update public.mj_rooms set rev = rev + 1, ${sql} where code = $1`, [await t.a.eval("MJ.NET.code")]); await net.drain(); };
    await run("收到一半，牌局又不開了", MAC, async (t) => {
      const b: Player = t.b, n0 = (await film(b.page)).at(-1).tiles; await set(t, "phase = 'play'"); await b.until("MJ.NET.room.phase==='play'", "說開了", 5000); await sleep(350); await set(t, "phase = 'lobby'"); await b.until("MJ.NET.room.phase==='lobby'", "又說沒有", 5000); await sleep(2600);
      ok(await b.eval("MJ.at==='room'&&document.body.classList.contains('r2on')&&!document.querySelector('.seam')&&!document.querySelector('.r2').classList.contains('off')"), "留在等待的畫面，字也回來了"); const F = await film(b.page), low = Math.min(...F.map((f) => f.tiles)); ok(low < n0 && F.at(-1).tiles === n0, `收到剩 ${low} 張，又擺回來（${n0} → ${F.at(-1).tiles} 張）`);
      const x = await watch(t); ok(x.last.tiles === 0 && x.wait > 350, `之後真的開局：照樣收乾淨才走（剩 ${x.last.tiles} 張）`);
    });
    await run("打完一場回房間", MAC, async (t) => {
      const b: Player = t.b, down = async () => { await t.a.eval(begin); await b.until("MJ.at==='table'&&document.querySelector('.gr-skip')", "抓位", 20000); await b.eval("document.querySelector('.gr-skip').click()"); await b.until("MJ.G&&MJ.G.p[0].hand.length>=16&&!document.querySelector('.seam')", "發牌", 30000); await sleep(1500); };
      for (const slow of [false, true]) {
        await down(); /* 機器忙，那塊底的動畫晚起跑：放慢十倍，時間到了它還是半透明的 */ if (slow) await b.eval("(()=>{const o=Element.prototype.animate;Element.prototype.animate=function(k,...a){const x=o.call(this,k,...a);if(this.id==='hush'&&k.opacity[1]===1)x.playbackRate=.1;return x}})()");
        await film(b.page); await set(t, "phase = 'lobby', match = match + 1, ready = '[]'::jsonb"); /* 伺服器的「再打一場」改的就是這三樣 */ await b.until("MJ.at==='room'&&document.body.classList.contains('r2on')&&document.getElementById('hush').hidden", "回房間", 15000); await sleep(300);
        const F = (await film(b.page)).filter((f) => f.at === "room"); if (Deno.env.get("DUMP")) console.log(F.map((f) => `${(f.t - F[0].t) | 0}:${f.hush.toFixed(2)}${f.room ? "r" : ""}${f.plain > .05 ? "p" : ""}`).join(" ")); const up = F.findIndex((f) => f.room), G = F.slice(0, up), bare = G.filter((f) => f.hush < .97); ok(up > 0 && !bare.length, `${slow ? "那塊底晚起跑，" : ""}等待的畫面站好之前一直蓋著（${G.length} 格裡有 ${bare.length} 格沒蓋好，原本那一頁露出來 ${bare.filter((f) => f.plain > .05).length} 格）`); ok(F[up].hush > .97, `${slow ? "那塊底晚起跑，" : ""}站好了才淡掉`);
        await t.a.until("MJ.at==='room'&&document.body.classList.contains('r2on')&&document.getElementById('hush').hidden", "房主也回來了", 15000); await sleep(2500);
      }
    });
    await run("等的時候我的位子不見了", MAC, async (t) => {
      const b: Player = t.b; await t.a.eval(begin); await b.until("MJ.NET.room.phase!=='lobby'", "開了", 8000); await sleep(100); await set(t, "seats = jsonb_set(seats, array[(select (n - 1)::text from jsonb_array_elements(seats) with ordinality x(s, n) where s->>'name' = '小乙')], '{\"kind\":\"open\",\"ch\":\"\"}')");
      await b.until("MJ.at==='lobby'", "回大廳", 5000); await sleep(2600); ok(await b.eval(settled) && await b.eval("!!document.getElementById('lbErr').textContent"), "回到大廳、說了原因，兩秒半之後還在大廳");
    });
  }
  await net.stop();
}
console.log(bad ? `\n${bad} 條沒過` : "\n全過"); Deno.exit(bad ? 1 : 0);
