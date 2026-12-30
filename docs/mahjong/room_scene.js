/* ============================================================
   房間與單機開場：大家坐在桌邊，在桌邊換人
   ------------------------------------------------------------
   名字、規則、分享連結印在桌布上（賭桌就是這樣印的），房號和「開始」是桌上的牌，聊天是桌邊一塊夾板。
   一個畫面一個焦點，用牌的姿勢分：等人時房號立著、「開始」躺著而且只刻了字還沒上漆；人到齊房號收掉，「開始」立起來、填上紅漆。
   印在布上的字：米白是資訊，金色才能按。

   這支只管長怎樣、按了叫誰。現在坐著誰、能不能按、送出去成不成，全部問 A：
   連線的 A 在 show_room.js（背後是 lobby.js 那一份判斷），單機的在 show_start.js。東西變了就叫回傳的那支 sync()。

     A.seats()   [我, 右手邊, 對面, 左手邊]，每個 {kind:"open"|"human"|"ai", ch, name, away, busy}
     A.boss()    我能不能改規則、放電腦、開始        A.code() 房號，沒有就 ""（單機）
     A.wait()    不是房主時桌上那行字                A.msg()  出錯、斷線那句話
     A.talk()    有沒有人可以聊                      A.host   聊天的節點（夾板上那塊）
     A.word      兩張牌刻哪兩個字                    A.ready  true＝一開始就到齊（單機）
     A.rule()    {brief:[字…], edit, show, sums, picks}   A.link 規則底下那行金字，沒給就是「改規則」「看規則」
     A.pick(ch)  換角色，回空的＝成了、字＝為什麼不行。沒有這支就是不能換
     A.ai(r) A.kick(r) A.start() A.copy(f) A.share(f) A.leave() A.records() A.change(patch) A.again()
   ============================================================ */
import { THREE, U, PPL, reduced } from "./show_kit.js";
import { CAST } from "./cast.js";
import { board, headOf, tex } from "./room_board.js";
import { real, fonts, carve, V, Q, SERIF, io, out3, follow, apron } from "./room_set.js";
import { hud, pad, ledge, plaque } from "./room_hud.js";
import { START } from "./room_glyph.js";
import { live } from "./room_live.js";
import { desk, arc } from "./room_desk.js";
import { overdue } from "./room_late.js";
import { seam, MOUTH } from "./seam.js";
import { DEEP } from "./table_pit.js";
import { CHAIR } from "./people.js";

const CREAM = "#e9e4cf", GOLD = "#f2cf86", INK = "#1d1a17", RED = "#a3231f", DIM = "#a7a593", N = CAST.length;
const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x)), mod = (a, n) => ((a % n) + n) % n;
const esc = v => String(v == null ? "" : v).replace(/[&<>"']/g, c => ({"&":"&amp;", "<":"&lt;", ">":"&gt;", '"':"&quot;", "'":"&#39;"})[c]);

export function scene(K, A){
  const R = real(K), {S} = R, snd = (n, o) => { const f = K.SND.sfx[n]; if(f) f(o || {}); }, img = [];
  K.cls("r2on"); K.css(CSS);
  const got = {0:Math.max(0, CAST.indexOf(A.seats()[0].ch)), 1:-1, 2:-1, 3:-1}, seated = [{}, {}, {}, {}], nameOf = i => PPL.nameOf(CAST[i]), owner = i => [1, 2, 3].find(r => got[r] === i && seated[r].kind === "human");
  const page = document.createElement("template"); page.innerHTML = `<section class="r2" tabindex="-1" aria-label="${A.code() ? "房間" : "開場"}"><header class="r2-top"><b>台灣麻將</b><span>${A.records ? '<button class="r2-t" data-t="records">戰績</button>' : ""}<button class="r2-t" data-t="leave">${A.code() ? "離開房間" : "回大廳"}</button></span></header>
<p class="r2-msg" role="alert" hidden></p>
<button class="hit" data-k="code"></button><button class="hit" data-k="share" aria-label="分享連結"></button>
${[1, 3, 2].map(r => `<button class="hit" data-k="ai${r}" hidden></button><div class="r2-who" data-r="${r}" hidden><button class="r2-kick"></button></div>`).join("")}
<button class="hit" data-k="go"></button><button class="hit" data-k="rule"></button><button class="hit" data-k="me" tabindex="-1" aria-hidden="true"></button><button class="hit" data-k="sw" aria-label="換角色"></button><div class="sr" aria-live="polite"></div>
<div class="r2-pk" hidden><div class="r2-ln"></div><div class="r2-nm"><b></b></div><div role="radiogroup" aria-label="角色">${CAST.map((c, i) => `<button class="hit tl" role="radio" data-i="${i}"></button>`).join("")}</div><button class="hit" data-k="ok" aria-label="好了"></button></div>
<section class="r2-ch" aria-label="聊天"></section>
<div class="r2-veil" hidden></div><section class="r2-rule" role="dialog" aria-modal="true" aria-labelledby="r2RuleT" tabindex="-1" hidden></section></section>`; const D = page.content.firstElementChild; document.body.append(D); if(!document.querySelector("dialog[open]")) D.focus({preventScroll:true});
  /* 晚一步才拆：聊天的節點要先還回去，不然跟著這一頁不見 */
  K.on(() => queueMicrotask(() => { if(A.bye) A.bye(); D.remove(); })); K.on(() => PPL.keepOnly("room", null));
  const $ = q => D.querySelector(q), hit = {}; for(const b of D.querySelectorAll("[data-k]")) hit[b.dataset.k] = b;
  const who = {}; for(const e of D.querySelectorAll(".r2-who")) who[e.dataset.r] = e;
  const pk = $(".r2-pk"), ln = $(".r2-ln"), nm = $(".r2-nm"), nmB = $(".r2-nm b"), tl = [...D.querySelectorAll(".tl")], ch = $(".r2-ch"), tell = t => { $(".sr").textContent = t; }, pending = overdue(K, A, D);
  if(A.host) for(const n of A.host) ch.append(n);

  /* ---- 桌上 ---- */
  const T = R.add(new THREE.Group()), H = hud(R), pads = pad(R, H), sill = ledge(R, H), bricks = R.wall(); T.add(bricks);
  /* 立燈站到書櫃旁邊；燈罩還是被左邊切到的話就不畫它（光留著），不然那半個白燈罩比桌上還亮 */
  let lamp = null; for(const g of S.room.g.children) if(g.isGroup && Math.abs(g.position.z - 6) < .01 && g.position.x < -9){ R.keep(g, "position", V(-12.6, -R.X.TABLE_H, -2.1)); lamp = g; for(const m of g.children) if(m.isMesh) R.keep(m, "visible"); }
  const shade = () => { if(!lamp) return; const [x] = R.px(V(-13.7, 3.4, -2.1)); for(const m of lamp.children) if(m.isMesh) m.visible = x > 4; };
  let boss = A.boss();
  const code = [...A.code()].map(c => { const t = R.tile(1, g => carve(g, c, 150, 212, 262, INK, {squeeze:236})); T.add(t); return t; });
  const DRY = new THREE.Color("#9a8a70"), WET = new THREE.Color(RED), ink = (g, c, k) => { const p = new Path2D(START[c]), f = (x, y, col) => { g.save(); g.translate(150 + x, 200 + y); g.scale(.285, .285); g.fillStyle = col; g.fill(p); g.restore(); }; f(4, 5, "rgba(255,255,255,.85)"); f(-2, -3.4, "rgba(40,10,6,.5)"); f(0, 0, "#" + DRY.clone().lerp(WET, k).getHexString()); };
  const go = [0, 1].map(i => { const t = R.tile(1); T.add(t); t.ink = k => { const c = A.word[i]; if(t.k !== c + k){ t.k = c + k; t.face(g => ink(g, c, k)); } }; return t; });
  /* 印在桌布上的字。lines：[字, 顏色]；字高用畫面上的點指定，遠近都一樣清楚。
     桌子兩邊的字照透視會歪成斜體，往回扳到幾乎正的；遠的那一排會被壓扁，照那個位置真正的壓縮量補回來 */
  const F = 96, prints = [], print = () => { const m = R.print(6, 1.5, 200, null, {glow:.46}); m.matrixAutoUpdate = false; T.add(m); prints.push(m);
    m.w = .1; m.n = 1;
    m.say = (...l) => { const key = JSON.stringify(l); if(m.key === key) return false; m.key = key; m.lines = l; m.w = 0; m.n = l.length; m.redraw((g, w, h) => { g.textAlign = "center"; g.textBaseline = "middle"; m.full = 0; l.forEach(([t, c, tail], i) => { g.font = `700 ${F}px ${SERIF}`; const top = F * (m.cap || 8), all = tail || ""; let x = g.measureText(t + all).width; m.full = Math.max(m.full, Math.min(x, top) / F); if(m.cut && x > F * m.cut){ let s = [...t]; while(s.length > 1 && x > F * m.cut){ s.pop(); x = g.measureText(s.join("") + "…" + all).width; } t = s.join("") + "…"; } t += all; if(x > top){ g.font = `700 ${F * top / x}px ${SERIF}`; x = top; } m.w = Math.max(m.w, x / 200); g.fillStyle = c; g.fillText(t, w / 2, h / 2 + (i - (l.length - 1) / 2) * F * 1.42); }); }); m.w = m.w || .1; return true; };
    /* 長名字：放不下 max 點就截短加「…」（字高 px）。full＝整行有幾個字高那麼長，不看現在截了沒，才不會越截越短；keep 個字高以內的不截（朋友的名字、電腦的名字都在裡面） */
    m.trim = (px, max, keep) => { const cut = m.full > (keep || 0) && m.full * px > max ? Math.max(2, Math.floor(max / px * 4) / 4) : 0; if((m.cut || 0) === cut || !m.lines) return; m.cut = cut; m.key = ""; m.say(...m.lines); };
    m.set = (x, z, px, max, tall) => { const long = m.w * 200 / F * px; if(max && long > max){ const p = Math.max(12, px * max / long), over = long * p / px - max; px = p; if(over > 0) x += Math.sign(x) * over / 2 / (R.px(V(1, 0, z))[0] - R.px(V(0, 0, z))[0]); }      /* 縮到 12 還放不下就往桌沿那邊讓，不要被牌牆切到 */
      const a = R.px(V(x - .5, 0, z)), b = R.px(V(x + .5, 0, z)), up = R.px(V(x, 0, z - 1))[0] - (a[0] + b[0]) / 2, w1 = R.px(V(x + 1, 0, z - 1))[0] - R.px(V(x, 0, z - 1))[0], k = px / (F / 200 * (b[0] - a[0])), ky = k * Math.min(.94, (tall || 1e4) / px) * (b[0] - a[0]) / (R.px(V(x, 0, z + .5))[1] - R.px(V(x, 0, z - .5))[1]); m.matrix.makeBasis(V(k, 0, 0), V(-up / w1 * ky * .85, 0, -ky), V(0, k, 0)).setPosition(x, .012, z); m.updateMatrixWorld(true); };
    m.box = () => { const x = m.w / 2, y = m.n * F * .71 / 200; return R.rect(m, [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]]); }; return m; };
  const share = print(), rule = Object.assign(print(), {cap:12}), wait = print(), nam = [print(), print(), print(), print()];
  for(const [k, m] of Object.entries({分享連結:share, 規則:rule, 等:wait, 我:nam[0], 右:nam[1], 對面:nam[2], 左:nam[3]})) m.name = "字:" + k; for(const t of go) t.name = "開始"; for(const t of code) t.name = "房號";      /* 場景裡認得出哪塊是哪塊（scripts/mahjong_room.ts） */
  /* 三家。圖的下緣是一刀平切：左右兩家的肩膀外側沒有桌沿擋著，那一刀會露出來，往外往下先暗、再淡掉 */
  const soft = ({material:q}) => { const f = q.onBeforeCompile, k = q.customProgramCacheKey(); q.customProgramCacheKey = () => k + "soft"; q.onBeforeCompile = s => { f(s); s.fragmentShader = s.fragmentShader.replace("diffuseColor *= px;", "float rim = smoothstep(.10, .40, abs(vMapUv.x - .5)) * (1. - smoothstep(.02, .30, vMapUv.y)); px.rgb *= 1. - rim * .8; px.a *= 1. - smoothstep(.35, .95, rim);\n    diffuseColor *= px;"); }; };
  /* 牆角陰影那一步畫的是整片實心的輪廓：淡掉的肩膀在桌布上會留一條黑線，輪廓跟著往內收 */
  const slim = m => { const g = m.geometry, p = g.attributes.position, t = g.attributes.uv; if(!p || g.slim) return; g.slim = true; for(let i = 4; i < p.count; i++){ const y = t.getY(i), k = lim(0, (y - .02) / .28, 1), a = 1 - k * k * (3 - 2 * k); if(a > .3) p.setX(i, lim(-1, p.getX(i) / (.10 + .06 / a), 1) * (.10 + .06 / a)); } p.needsUpdate = true; };
  const P = {}, man = r => { const m = R.person(1, {side:r !== 2 && !K.port}); if(r !== 2){ soft(m); const w = m.wear; m.wear = t => { w(t); slim(m); return m; }; } m.renderOrder = r === 2 ? 1 : 2; if(P[r]) T.remove(P[r]); T.add(m); P[r] = m; m.visible = false; m.quaternion.copy(R.cam.quaternion); }; for(const r of [1, 2, 3]) man(r);
  const people3 = live(K, (r, on) => { const m = P[r], i = got[r]; if(!on || i < 0){ m.visible = false; K.wake(); return; } tex(CAST[i]).then(t => { if(K.dead || P[r] !== m || got[r] !== i || people3.has(r) || !t) return; m.wear(t); if(o) hits(); }); });
  const law = () => { const x = A.rule(), l = [[(K.port || innerHeight < 520 ? x.brief.join(" ").replace(/(\D) (?=\d)/g, "$1") : x.brief.join("　")), CREAM]], b = A.link || (x.edit ? "改規則" : "看規則"); hit.rule.setAttribute("aria-label", b === "改規則" || b === "看規則" ? b + "：" + x.brief.join("，") : b); return rule.say(...l, [b, GOLD]); };
  /* 光跟著焦點走：等人時照房號，到齊了照「開始」 */
  const spot = new THREE.SpotLight(0xffe2b4, 110, 24, .23, .9, 2); spot.position.set(0, 9, 9.5); R.add(spot); R.add(spot.target);

  /* ---- 前景：自己和旁邊的人、窗台、十八張牌 ----
     十八張牌要的時候才做：剛進來的那一下只畫桌邊看得到的 */
  const men = CAST.map(() => { const m = board(1, {bare:true}); R.own(m.material); K.on(() => m.geometry.dispose()); H.G.add(m); return m; }), rack = [];
  const ring = new THREE.Mesh(S.ring.geometry, R.own(new THREE.MeshBasicMaterial({color:0xffc04a, transparent:true, depthWrite:false}))); ring.renderOrder = 60; ring.position.z = .44; ring.scale.setScalar(1.03);
  const ok = plaque(R, 1.5, "好了"); H.G.add(ok);
  const tiles = () => { if(rack.length) return; R.res = 260; for(let i = 0; i < N; i++){ const t = R.tile(1); t.rotation.x = .26; t.visible = false; H.G.add(t); rack.push(t); } R.res = 0; marks(); };
  /* 臉一張一張到：先要桌上這幾位，其他的隨後 */
  const looks = new Set(); K.on(() => looks.forEach(i => tex(CAST[i]).then(t => t && t.dispose())));      /* 上了牌桌就不用這十八張大頭了，顯示卡先還它；下次進來再放上去 */
  const look = i => { if(i < 0 || looks.has(i)) return; looks.add(i); tex(CAST[i]).then(t => { if(K.dead) return; if(!t){ looks.delete(i); return; } img[i] = t.image; men[i].wear(t); if(rack[i]) rack[i].k = null; marks(); draw(); }); };

  /* ---- 收桌 ----
     按下去桌上就自己收：字和前面的自己退場，兩張牌倒下去，四面牌牆從它升上來的那道縫降回去，桌子中間的口打開，兩張牌掉進去。收乾淨了才換頁：抄走的是最後那一格（seam.js），
     上面還有什麼，下一頁搬好之前就一直是那張不會動的圖，再淡成另一張桌子。口留著不關：抓位的銅盤直接從裡面升上來，等的那一下看到的是打開的口，不是一張空桌子。gone＝收了幾成；at(a, b)＝整段的第 a 成到第 b 成這一件做了多少。
     四道長口關好了，中間那個口才開。口蓋一開就快、後面慢慢停；牌各看各的：口蓋退到誰最外面那個角，誰就開始掉（drop），不等整個口開完。以前口都快全開了四張、兩張還浮在洞上面快兩百毫秒才一起掉。
     hold＝接回打到一半的那一桌：桌上本來就有牌，四面牆留著，口不開；下一頁直接就是牌局，沒有抓位那一段鏡頭可以接，所以收桌的時候鏡頭自己走到牌局的位置（way＝從哪走到哪，rise＝走了幾成），人也換成牌桌那張椅子的大小 */
  let gone = 0, back = false /* 沒開成，正倒著走回來：走完才能再按 */, tidied = null, hold = false, rise = 0, way = null; const CLEAR = 520, OPEN = .56, FULL = .9, HOLE = MOUTH * U, BED = DEEP * U /* 口裡看得到多深，牌的上緣過了那裡就收掉 */, EARLY = 34 / CLEAR /* 角讓出來之前多久就開始掉：這麼久才下去不到 .1，還埋在那一角底下，看不出來 */, at = (a, b) => { const k = lim(0, (gone - a) / (b - a), 1); return k * k * (3 - 2 * k); };
  /* 掉了幾成。x＝最外面那個角離口蓋的中線多遠。照重力掉，收完那一刻剛好到底 */
  const drop = x => { const t0 = Math.max(OPEN, mix(OPEN, FULL, 1 - Math.cbrt(1 - Math.min(1, (x + .06) / HOLE))) - EARLY), k = lim(0, (gone - t0) / (1 - t0), 1); return k * k; };
  /* 直拿有夾板：夾板滑下去，後面露出來的是地板的盡頭 */ apron(K, S);
  for(const m of S.slots) R.keep(m.parent, "scale"); K.on(() => { for(const m of S.slots){ m.visible = false; m.scale.y = .001; } S.hole.visible = false; S.hole.gap = 1; S.hole.scale.setScalar(.001); });
  const clear = () => tidied || (tidied = new Promise(ok => { back = false;
    hold = A.word === "繼續"; D.classList.add("off"); if(pk.on || grow){ const a = grow; pk.on = false; D.classList.remove("pick"); R.run("grow", CLEAR, (_, k) => { grow = a * (1 - k); if(k >= 1) pk.hidden = true; }); }
    /* 排在 clear 前面：同一格裡鏡頭先到位，才說收好了 */
    if(hold){ way = {W:o.W, h:o.h, a:{eye:R.cam.position.clone(), el:o.el, fov:R.cam.fov}, b:desk(S, o.port)}; R.run("rise", CLEAR, k => { rise = k; R.shoot(walk, 0); people3.join(k, way.b.eye); }, out3); }
    if(!hold && !reduced) K.later(60, () => snd("rise", {gain:.5})); R.run("clear", CLEAR, (_, k) => { gone = k; draw(); if(k >= 1) ok(); });
  }));
  /* 沒開成（連不上、有人先走了）：照原路回來 */
  const undo = () => { if(!tidied) return; tidied = null; back = true; D.classList.remove("off"); const a = gone; R.run("clear", 300, (_, k) => { gone = a * (1 - k); draw(); if(k >= 1){ back = false; hit.go.setAttribute("aria-disabled", starting); } }); };

  /* 走到牌局的那條路。走到一半手機轉方向：起點是舊方向的，不走了，直接站到新的那個位置 */
  const walk = (W, h) => { if(W !== way.W || h !== way.h){ plan(W, h); const b = desk(S, o.port); way = {W, h, a:b, b}; } return arc(way.a, way.b, rise); };

  /* ---- 擺法 ---- */
  let o = null, grow = 0, full = A.ready ? 1 : 0, chat = 0, talk = A.talk(), starting = false;      /* grow 0 坐著 → 1 換角色；full 0 等人 → 1 到齊；chat 平板直拿把本子拉上來 */
  const safe = () => { const c = getComputedStyle(D); return [c.paddingLeft, c.paddingRight, c.paddingBottom, c.paddingTop].map(parseFloat); };      /* 瀏海和下面那條橫槓 */
  const rows = f => f * mix(7.5, 5.75, grow) + 46;      /* 本子剛好四行，換角色時三行，不要切到半個字 */
  function plan(W, h){
    const port = W / h < 1.02, low = h < 520, f = port ? 15 : low ? 14 : lim(15, h * .0175, 19), turned = o && o.port !== port;
    const [sl, sr, sb, st] = safe(); o = {W, h, port, low, f, sr, sb, tuck:port || low, el:port ? (h > 740 ? .92 : .80) : low ? .56 : .60};
    o.tw = port ? Math.min(h > 740 ? 60 : 52, (W - 14) / 6 / 1.045) : low ? Math.min(46, (W - 14 - sl - sr) / 18 / 1.03 / 1.05) : lim(44, Math.min((W - 60) / 18 / 1.045, h * .072), 84); o.pit = o.tw * (low ? 1.03 : 1.045); o.step = Math.max(45, o.tw * (h > 740 ? 1.06 : .98));
    o.rail = port ? (h > 740 ? 56 : 48) : low ? 44 : lim(54, h * .074, 78); o.rack = port ? o.step * 2 + o.tw * 1.34 + 26 : o.tw * 1.34 + (low ? 10 : h * .034); o.led = o.rail + o.rack + sb;
    o.pw = port ? W - 32 : low ? lim(146, W * .263, 222) : lim(240, W * .19, 400);      /* 橫拿：紙跟著畫面寬走，寫死 222 的話窄一點的手機就蓋掉自己的名字和「換角色」 */
    o.ph = port ? mix(f * 4 + 46, Math.min(h * .44, f * 14 + 46), chat) : low ? f * 4 + 46 : rows(f);
    o.py0 = h - Math.max(sb, port ? 12 : low ? 10 : 26) - o.ph; o.py1 = h - o.led - 22 - f * 5.75 - 46;
    o.b0 = port && talk ? h - Math.max(sb, 12) - 4 - f * 4 - 46 : h + 3; const hn = W * (o.el > .85 ? 1.12 : 1.04), free = o.b0 - 52 - st - hn;      /* hn＝直拿時桌子連人頂到左右兩邊會有多高 */
    o.z0 = port ? lim(W * (h > 660 ? .42 : lim(.25, .25 + (h - 493) * .0009, .35)), free * 1.12, W * .62)      /* 越矮自己站得越小：頭才不會頂到桌上那行台數，桌子也才有地方大一點 */
      : h * (low ? .38 : .37); o.b1 = h - o.led + 6;
    o.z1 = port ? Math.min(W * .94, (o.b1 - 60) * (h > 740 ? .80 : .92)) : (o.b1 - (low ? 30 : 60)) * (low ? .98 : .76);
    /* 三家：直拿時跟牌局一樣排在對面。直拿的鏡頭往下看，紙板是往鏡頭倒的：從桌沿後面那條腳線往上長，下緣那一刀才藏得住 */
    const ft = (x, z, k) => [x, -1 + k / 2 * Math.cos(o.el), z - k / 2 * Math.sin(o.el), k], seat = port ? {1:ft(4.15, -6.36, 5.3), 2:ft(0, -6.4, 5.6), 3:ft(-4.15, -6.36, 5.3)} : {1:[6.8, 1.83, 1.3, 4.0], 2:[0, 1.05, -6.35, 3.8], 3:[-6.8, 1.83, 1.3, 4.0]};      /* 比椅子的扶手再前面一點，不然扶手會從肚子前面穿出來；手肘離桌面遠一點，名字旁邊才乾淨 */
    if(turned){ for(const r of [1, 2, 3]){ man(r); people3.set(r, "", port); if(got[r] >= 0) people3.set(r, CAST[got[r]], port); } law(); marks(); }      /* 手機轉方向：坐旁邊跟坐對面的擺法不一樣，重新坐一次 */
    for(const r of [1, 2, 3]){ const [x, y, z, k] = seat[r]; P[r].position.set(x, y, z); P[r].scale.setScalar(k); }
    furniture();
    o.wall = low || port && h < 700 ? .92 : 1;      /* 橫拿和矮的手機：牌牆小一圈，桌沿和牌牆中間那條布才印得下字 */
    o.c = port ? [1.32, -1.8] : low ? [1.24, -1.12] : [1.28, -1.2]; o.g = port ? {s:[1.0, 2.05], z:[2.1, .95]} : {s:[.80, low ? 1.6 : 1.72], z:[low ? 2.2 : 2.36, .75]}; o.sz = port ? -.2 : .08;
    return port ? {el:o.el, fov:30, box:[-6, 52 + st + Math.max(0, free - o.z0 * .74) * .7, W + 6, Math.min(o.b0 - o.z0 * .5, 52 + st + Math.max(0, free - o.z0 * .74) * .7 + hn)], pts:[V(-6.15, 0, 6.15), V(6.15, 0, 6.15), V(0, P[2].position.y + 2.45 * Math.cos(o.el), P[2].position.z - 2.45 * Math.sin(o.el))]} : {el:o.el, fov:30, box:[W * .012, low ? 6 : 14, W * .988, h * .965], pts:[V(-8.5, 2.6, .1), V(8.5, 2.6, .1), V(0, CHAIR.wide[2].p[1] + CHAIR.wide.top[2] * CHAIR.wide[2].k, CHAIR.wide[2].p[2]) /* 對面最高那位的頭頂：跟牌桌讀同一張表，這裡寫死的話人一放大頭髮就切掉 */, V(-6.1, -.3, 6.2), V(6.1, -.3, 6.2)]};
  }
  const chairs = [1, 2, 3].map(r => R.chair(r)).filter(Boolean); chairs.forEach(c => R.keep(c, "visible"));
  const furniture = () => { for(const r of [1, 2, 3]){ const c = R.chair(r); if(c) c.visible = !o.port || r === 2 && got[2] < 0; } };

  /* 桌子中間：房號、分享連結、開始。人到齊就不用再找人了，房號像電動桌那樣降下去，換「開始」站起來；換角色時整組都降下去 */
  function table(){
    const dn = grow, off = Math.max(dn, Math.min(1, full * 1.8)), up = Math.max(0, full * 1.5 - .5), [s, z] = o.c;
    code.forEach((t, i) => { t.scale.setScalar(s); t.rotation.x = -.12; const x = (i - 1.5) * s * 1.07; t.position.set(x, .67 * s - s * 2.4 * Math.max(off, drop(Math.abs(x) + s / 2)) /* 還有空位就開了：房號那四張牌還站著，跟「開始」一樣掉進打開的口裡 */ + (t.hop || 0), z); t.visible = off < .99 && t.position.y + .67 * s > -BED; });
    const g = o.g, S0 = mix(g.s[0], g.s[1], up), a = mix(-Q, -.10, up); go.forEach((t, i) => { t.ink(starting ? 1 : Math.round(up * 5) / 5); t.scale.setScalar(S0); t.rotation.x = a - (t.tip || 0); t.position.set((i - .5) * S0 * 1.07, mix(.42, .67, up * (1 - Math.min(1, (t.tip || 0) / 1.46))) * S0 - S0 * 2.4 * Math.max(dn, drop(1.035 * S0)) + Math.sin(up * Math.PI) * .5, mix(g.z[0], g.z[1], up)); t.visible = boss && dn < .99 && t.position.y + .42 * S0 > -BED; });
    const ink = 1 - at(0, .3); share.material.opacity = (1 - off) * ink; share.visible = code.length > 0 && share.material.opacity > .01; wait.material.opacity = (1 - dn) * ink; wait.visible = !boss && dn < .99 && ink > .01; for(const m of [rule, ...nam]){ m.visible = dn < .3 && ink > .01; m.material.opacity = ink; }
    { const down = !hold && gone > 0, slot = down ? at(0, .12) * (1 - at(.46, OPEN)) : 0; bricks.scale.setScalar(mix(o.wall, 1, rise)); bricks.position.y = down ? -2.1 * U * o.wall * at(.04, .48) : 0; bricks.visible = !down || gone < .5; S.hole.visible = down && gone > OPEN; S.hole.scale.setScalar(MOUTH); S.hole.gap = out3(lim(0, (gone - OPEN) / (FULL - OPEN), 1)); S.slots.forEach(m => { m.parent.scale.setScalar(o.wall); m.visible = slot > .001; m.scale.y = Math.max(.001, slot); }); }
    spot.target.position.set(0, 0, mix(z, 1, full)); spot.intensity = mix(110, 190, full) * (1 - dn) * (1 - at(0, 1)); spot.target.updateMatrixWorld();
  }
  const list = () => CAST.map((_, i) => i).filter(i => !owner(i));      /* 被別人選走的不在這一排裡，滑不到 */
  let x = 0, to = 0, vel = 0, shown = -1, lane = list(); const wrap = d => mod(d + lane.length / 2, lane.length) - lane.length / 2, cur = () => lane[mod(Math.round(x), lane.length)]; x = to = lane.indexOf(got[0]);
  const lift = CAST.map(() => 0), y0 = () => o.h - o.led + (1 - grow) * (o.led + 60);
  const seatedTone = new THREE.Color(0xe9dcc8), title = i => nameOf(i) || A.seats()[0].name;      /* 沒有名字的那幾位：寫玩家自己的名字 */
  function people(){
    for(const r of [1, 2, 3]) P[r].material.color.copy(seatedTone).multiplyScalar((1 - .62 * grow) * (seated[r].away ? .42 : 1));      /* 換角色時坐著的人退到暗處，不然五個人一樣亮，看不出在挑誰 */
    const z = mix(o.z0, o.z1, grow), b0 = mix(o.b0, o.b1, grow), b = b0 + (Math.max(0, o.h - b0) + z * 1.04) * at(0, .75), room = o.port ? 1e4 : Math.min(R.px(V(6.1, 0, .1))[0], o.tuck || !talk ? 1e4 : padX() - 14) - o.W / 2, d1 = Math.min(z * (o.port ? .53 : .60), room - z * .30), near = cur(); men.forEach(m => { m.visible = false; });
    lane.forEach((i, j) => { const d = wrap(j - x), a = Math.abs(d), m = men[i], e = Math.min(1, a), k = 1 - .25 * e - .03 * Math.max(0, a - 1), px = Math.sign(d) * (a <= 1 ? d1 * a : d1 + z * .44 * (a - 1)); let al = i === near ? 1 : grow; if(a > .5) al *= lim(0, (room - Math.abs(px) - z * k * .34) / 40 + 1, 1) * lim(0, 3.6 - a, 1); if(al < .02 || !m.material.map) return; m.visible = true; m.material.opacity = al; m.material.color.setScalar(.94 - .50 * e); m.renderOrder = 30 - Math.round(a * 2); H.put(m, o.W / 2 + px, b - z * k / 2, z * k, 0); });
    if(near !== shown){ const was = shown; shown = near; nmB.textContent = title(near); for(const i of [was, near]) if(i >= 0) raise(i); if(grow && was >= 0) snd("hover"); }
  }
  const cell = i => { const y = y0() + o.rail; if(!o.port) return [o.W / 2 + (i - (N - 1) / 2) * o.pit, y + o.rack * (o.low ? .47 : .50), 16]; const r = i / 6 | 0; return [o.W / 2 + (i % 6 - 2.5) * o.pit, y + 12 + o.tw * .67 + r * o.step, 14 + r * 14]; };
  function shelf(){
    const on = grow > .01, y = y0(); sill(y, o.rail, o.rack, on); ok.visible = on; rack.forEach(t => { t.visible = on; }); if(!on) return;
    rack.forEach((t, i) => { const [cx, cy, z] = cell(i), up = lift[i] * (o.port ? 6 : o.tw * .16); H.put(t, cx, cy - up, o.tw, z + (o.port ? 42 * lift[i] : 0)); if(i === shown && ring.parent !== t) t.add(ring); });
    const oh = o.rail * .62, ow = oh / .56 * 1.5; ok.at = [o.port ? o.W - 14 - ow / 2 : o.W / 2 + Math.max(o.z1 * .44, 210), y + o.rail / 2]; if(!ok.busy) H.put(ok, ok.at[0], ok.at[1], oh / .56, 44); ok.sz = [ow, oh];
  }
  /* 認「要去哪」不認「現在多高」：滑很快時一張牌還沒抬就被滑過去，只看高度會以為不用放下，最後停在半空 */
  const aim = CAST.map(() => 0), raise = i => { const a = lift[i], b = i === shown ? 1 : 0; if(aim[i] !== b){ aim[i] = b; R.run("up" + i, 160, k => { lift[i] = a + (b - a) * k; shelf(); }); } };
  /* 牌面上的頭：放大到臉。被選走的整張暗掉、灰骨子。up＝手機前兩排的下緣被下一排擋住，頭往上放一點，下巴才看得到 */
  const head = (g, i, off, up) => { g.save(); g.beginPath(); g.roundRect(15, 15, 270, 372, 24); g.clip(); const b = g.createRadialGradient(150, 150, 20, 150, 200, 260); b.addColorStop(0, "#46957a"); b.addColorStop(1, "#164a39"); g.fillStyle = b; g.fillRect(0, 0, 300, 402); if(img[i]){ const f = img[i].at || (img[i].at = headOf(img[i])), z = (up ? 218 : 262) / f.h; const m = img[i], l = 150 - f.x * z, y = (up ? 24 : 42) - f.t * z; g.drawImage(m, l, y, z, z); if(y + z < 392) g.drawImage(m, 0, m.naturalHeight - 3, m.naturalWidth, 2, l, y + z - 1, z, 394 - y - z); }      /* 頭大的圖縮小之後衣服不夠長：最下面那一排往下接到牌邊 */ if(off){ g.fillStyle = "rgba(12,12,10,.62)"; g.fillRect(0, 0, 300, 402); } g.restore(); };
  function marks(){ CAST.forEach((c, i) => { const off = !!owner(i), up = K.port && i < 12, k = off + (up ? 2 : 0) + (img[i] ? 4 : 0); if(rack[i] && rack[i].k !== k){ rack[i].k = k; rack[i].face(g => head(g, i, off, up)); rack[i].body.material = off ? R.skin.off : R.skin.on; } tl[i].setAttribute("aria-label", (nameOf(i) || "第 " + (i + 1) + " 位") + (off ? "，被選走了" : "")); tl[i].setAttribute("aria-checked", i === got[0]); tl[i].setAttribute("aria-disabled", off); tl[i].tabIndex = i === got[0] ? 0 : -1; }); }
  const padX = () => { const e = R.px(V(8.6, 0, .1))[0]; return Math.max(o.W / 2, Math.min(o.W - o.pw - (o.low ? 12 + o.sr : 30), e + 10)); };
  function note(){ if(!o.tuck) o.ph = rows(o.f); const px = o.port ? (o.W - o.pw) / 2 : padX(), y = mix(mix(o.py0, o.tuck ? o.h + 40 : o.py1, grow), o.h + 40, at(0, .55)), on = talk && y < o.h; pads(px, y, o.pw, o.ph, on); ch.style.cssText = `width:${o.pw}px;height:${o.ph}px;transform:translate(${px.toFixed(1)}px,${y.toFixed(1)}px)`; ch.hidden = !on && !(talk && gone > 0); /* 收桌的時候滑出去了也還在：藏起來的話，打到一半的字和游標會在帶到牌桌之前就掉了 */ }

  const box = (el, b, p) => R.fit(el, b, p === undefined ? 4 : p, 44), sq = (cx, cy, w, h) => [cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2];
  const join = l => l.map(t => R.rect(t, R.corners)).reduce((a, q) => [Math.min(a[0], q[0]), Math.min(a[1], q[1]), Math.max(a[2], q[2]), Math.max(a[3], q[3])]);
  /* 印在布上的字：字高固定，位置跟著座位 */
  function words(){
    const {f, port, low} = o, zAt = (y, a, b) => { for(let i = 0; i < 16; i++){ const m = (a + b) / 2; R.px(V(0, 0, m))[1] < y ? a = m : b = m; } return a; };
    /* 直拿：三家的手搭在桌沿上，指尖伸到 -5.03。名字印在指尖和牌牆中間那條布的正中央，那條多高字就多大，才不會壓在手底下 */
    const tip = R.px(V(0, .05, -5.03))[1], top = R.px(V(0, .61 * o.wall, -3.52 * o.wall))[1], far = port ? zAt((tip + top) / 2 + .5, -5.4, -3) : -5.08, big = f * (port ? 1.07 : low ? 1.0 : 1.32), whoH = port ? lim(13, top - tip - 1, big) : big, P2 = [0, port ? [4.15, far] : [4.48, .8], [0, far], port ? [-4.15, far] : [-4.48, .8]];
    share.set(0, o.sz, big * 1.18); let nx = port ? 3.75 : 3.55; const zb = port && o.h < 600 ? 4.52 : 4.62; const mePx = port ? f : big * .92, meAt = () => R.px(V(nx, 0, zb))[0]; while(!port && meAt() + nam[0].full * mePx / 2 > padX() - 22 && (nx -= .1) > 2.4); nam[0].trim(mePx, port ? 1e4 : (padX() - 22 - meAt()) * 2); nam[0].set(nx, zb, mePx);      /* 螢幕窄的時候本子會蓋到桌角：這一行往裡讓，左邊那行跟著對稱 */
    { const at = x => rule.set(x, zb, port ? Math.max(13, f * .9) : big * .92), X = port ? -3.5 : -nx, a = R.px(V(-5.55, 0, 4.62))[0] + 7; at(X); const over = a - rule.box()[0]; const u = R.px(V(-4.55, 0, 4.62))[0] - a + 7; if(port && over > 0) at(X + over / u);
      /* 橫的：自己站在桌子中間，頭最寬的那位（戴耳機的）左右各佔高的 .47。螢幕窄的時候這行會伸到臉後面，往外讓，讓到金線為止 */
      const hit = rule.box()[2] - (o.W / 2 - o.z0 * .47 - 8); if(!port && hit > 0) at(X - Math.min(hit, Math.max(0, -over)) / u); }      /* 桌子小的時候這行比較寬，不要騎在桌沿的金線上 */ wait.set(0, port ? 1.9 - (1 - o.wall) * 3.6 : low ? 1.6 : 1.95, big);      /* 矮的手機牌牆縮小一圈，這行跟著往內，不然字腳被牌牆切掉 */
    for(const r of [1, 2, 3]) { const [x, z] = P2[r]; if(port || r === 2){ const g = Math.sign(x); nam[r].trim(12, g ? Math.abs(R.px(V(5.5 * g, 0, z))[0] - R.px(V(0, 0, z))[0]) - Math.min(8, nam[2].full) * whoH / 2 - 12 : 1e4, 4.5); nam[r].set(x, z, whoH, r === 2 ? 0 : 66); if(r !== 2){ const e = R.px(V(5.5 * g, 0, z))[0], b = nam[r].box(), out = g > 0 ? b[2] - e + 3 : e - b[0] + 3; if(out > 0) nam[r].set(x - g * out / Math.abs(R.px(V(1, 0, z))[0] - R.px(V(0, 0, z))[0]), z, whoH, 66); } continue; } const c = R.px(V(0, 0, z))[0], a = R.px(V(3.54 * o.wall, .61 * o.wall, z))[0], b = R.px(V(5.36, 0, z))[0], u = R.px(V(1, 0, z))[0] - c;
      /* 長名字：左右兩位的手搭在桌沿上，伸進來大約到 5.0；牌牆往鏡頭這邊越來越寬，要量跟這行字一樣高的那一段。短的照樣站在整條布的正中央，長的只用牌牆到指尖那一段，再放不下就截短 */
      const y = R.px(V(0, 0, z))[1] + big * .5, wx = 3.54 * o.wall, wy = .61 * o.wall; let p = z, q = z + 4; for(let i = 0; i < 16; i++){ const m = (p + q) / 2; R.px(V(wx, wy, m))[1] < y ? p = m : q = m; }
      const w = R.px(V(wx, wy, p))[0] + 2, e = R.px(V(4.98, 0, z))[0], tight = Math.max(30, e - w), long = nam[r].full * big > tight; nam[r].trim(12, tight, 6); nam[r].set(Math.sign(x) * ((long ? w + e : a + b) / 2 - c) / u, z, big, long ? tight : b - a - 8); }
    /* 對面那一行在桌沿和牌牆中間：量那一條有多高，放正中間；橫拿手機太窄就壓扁一點，不要被牌牆切掉字腳 */
    if(!port){ const t = R.px(V(0, 0, -5.37))[1], u = R.px(V(0, .61 * o.wall, -3.52 * o.wall))[1], a = zAt((t + u) / 2, -5.37, -3.52); nam[2].set(0, a, big, 0, u - t - 1); }
    /* 房號不可以頂到對面那一行字：頂到就縮小一點 */
    const y = nam[2].box()[3] + 5; for(let k = 0; k < 12 && code.length && join(code)[1] < y && !grow && !full; k++){ o.c[0] -= .03; o.c[1] += .012; table(); }
  }
  const body = r => R.rect(P[r], [[-.3, -.2, 0], [.3, .3, 0]]);
  /* 「開始」站起來的路上，按鈕每一格都跟著，房號那兩顆馬上收掉：不然看到它站起來了、點下去是「複製房號」 */
  const hitGo = () => { const g = boss && join(go), kb = document.activeElement; hit.go.hidden = !boss; if(g) R.fit(hit.go, [g[0] - 4, g[1], g[2] + 4, Math.max(g[3] + 4, g[1] + 44)]); hit.code.hidden = hit.share.hidden = !code.length || full > .01; if(kb === hit.code || kb === hit.share) follow(kb, hit.go, hit.sw, D); return g; };
  function hits(){
    const g = hitGo(); if(code.length){ box(hit.code, join(code)); const q = share.box(), end = Math.min(q[3] + 8, g ? g[1] - 1 : 1e4); R.fit(hit.share, [q[0] - 4, Math.min(q[1] - 4, end - 44), q[2] + 4, end]); }      /* 44 點高的框往沒有別顆的那一邊長：分享往房號（按了是同一件事），開始往下 */
    box(hit.rule, rule.box()); hit.sw.hidden = hit.me.hidden = !A.pick;
    for(const r of [1, 2, 3]){ const q = nam[r].box(), b = body(r); if(!hit["ai" + r].hidden) box(hit["ai" + r], b.map((v, i) => (i < 2 ? Math.min : Math.max)(v, q[i]))); if(!who[r].hidden) R.fit(who[r], b); }
    box(hit.sw, nam[0].box()); const a = sq(o.W / 2, o.b0 - o.z0 * .45, o.z0 * .7, o.z0 * .9); hit.me.style.zIndex = 3; box(hit.me, a, 0);
  }
  function pickHits(){
    const top = o.b1 - o.z1, y = y0(); ln.style.top = top.toFixed(0) + "px"; ln.style.height = (y - top).toFixed(0) + "px"; ln.style.width = (o.tuck || !talk ? o.W : padX() - 16) + "px"; nm.style.cssText = `top:${y.toFixed(1)}px;height:${o.rail}px;font-size:${(o.rail * (o.port ? .60 : .62)).toFixed(1)}px`;
    tl.forEach((t, i) => { const q = R.rect(rack[i], R.corners.slice(0, 4)), c = (q[0] + q[2]) / 2; R.fit(t, o.port ? [c - o.pit / 2, q[1] - 6, c + o.pit / 2, q[1] - 6 + o.step] : [c - o.pit / 2, q[1], c + o.pit / 2, q[3]]); }); if(ok.at) box(hit.ok, sq(...ok.at, ...ok.sz), 2);
  }
  function draw(){ if(!o || K.dead) return; table(); people(); shelf(); note(); K.wake(); }
  let faced = "";
  /* 走去牌局的路上字都收了，自己那個人站多高也不重算（照這個鏡頭算出來的，跟著鏡頭跑會忽大忽小） */
  R.after.push(() => { if(way) return draw(); o.tuck = o.port || o.low || R.px(V(7.2, 0, .1))[0] > o.W - o.pw - 30;      /* 換角色時本子往上挪會蓋到右邊那個人的話，就先收到窗台下面，不留在畫面上 */
    /* 自己最高只站到「開始」那兩張牌露出來的下緣：躺著的牌靠鏡頭那一頭，或前面那排牌牆的上緣，看誰先擋住。plan 算人高的時候鏡頭還沒擺好，不知道牌會落在哪；寫死的話，鏡頭往上讓對面的頭頂，頭就壓到牌（橫的每一種畫面都壓到過）。
       top＝原本想站多高。鏡頭在動的時候每一格都從它重算，才不會越縮越小 */
    o.top = o.top || o.z0; o.z0 = Math.min(o.top, o.b0 - Math.min(R.px(V(0, 0, o.g.z[0] + .67 * o.g.s[0]))[1], R.px(V(0, .61 * o.wall, 3.05 * o.wall))[1]) - 2);
    D.style.setProperty("--f", o.f + "px"); D.classList.toggle("port", o.port); D.classList.toggle("low", o.low); draw(); words(); hits(); shade(); if(grow > .99) pickHits(); const k = o.W + "|" + o.h; if(faced !== k){ faced = k; people3.face(); } });

  /* ---- 誰坐哪 ---- */
  const label = (r, s) => s.kind === "open" ? boss ? ["放一個 AI", GOLD] : ["空位", CREAM] : [s.name, s.away ? DIM : CREAM, s.kind === "ai" && !s.plain ? " AI" : s.away ? " 離線" : ""];      /* 第三個＝名字截短也要留著的那一截 */
  const mine = () => nam[0].say([A.seats()[0].name, CREAM], ...(A.pick ? [["換角色", GOLD]] : []));
  const need = new Set(), letters = t => { for(const c of t) need.add(c); };
  function sit(r, i, hello){
    got[r] = i; if(i >= 0) look(i); const keep = cur(); marks(); lane = list(); if(lane.includes(keep)){ x = to = lane.indexOf(keep); vel = 0; } else{ x = to = Math.max(0, lane.indexOf(got[0])); vel = 0; }
    furniture(); if(i < 0) P[r].visible = false; people3.set(r, i < 0 ? "" : CAST[i], o.port, hello); if(hello && i >= 0) snd("seat", {pan:[0, .5, 0, -.5][r]});
  }
  /* 到齊了、又有人走了 */
  function gather(now){
    const v = A.ready || boss && [1, 2, 3].every(r => seated[r].kind !== "open") ? 1 : 0; if(gather.at === v) return; gather.at = v; const a = full;
    if(now){ full = v; return; } snd("lift"); if(v) K.later(300, () => snd("stand")); hits(); R.run("full", 620, (_, k) => { full = a + (v - a) * io(k); table(); if(k >= 1){ full = v; hits(); } else hitGo(); });
  }
  /* 伺服器說開了：這一頁馬上就換掉。那之後座位的人、是不是房主都是牌局的，照著重擺的話，收到一半的房號會從打開的口裡又冒出來 */
  const over = () => { const r = K.MJ.NET && K.MJ.NET.room; return !!A.code() && !!r && r.phase !== "lobby"; };
  /* 照 A 現在說的重擺。沒變的不動 */
  function sync(now){
    if(K.dead || !o && !now) return; if(!now && over()) return pending.done(); const L = A.seats(), was = boss, kb = document.activeElement; boss = A.boss(); let moved = was !== boss;
    for(const r of [1, 2, 3]){
      const s = L[r], old = seated[r]; seated[r] = s; const i = s.kind === "open" ? -1 : CAST.indexOf(s.ch); if(i !== got[r] || old.kind !== s.kind) sit(r, i, !now && s.kind !== "open" && (old.kind === "open" || old.pid !== s.pid || i !== got[r]));
      people3.away(r, !!s.away); if(nam[r].say(label(r, s))) moved = true; const ai = hit["ai" + r], w = who[r], kick = w.firstChild; ai.hidden = s.kind !== "open" || !boss; ai.setAttribute("aria-label", ["", "右手邊", "對面", "左手邊"][r] + "空位，放一個 AI"); ai.setAttribute("aria-disabled", !!s.busy);
      w.hidden = s.kind === "open" || !boss || !!s.keep; if(w.hidden || old.pid !== s.pid) w.classList.remove("on"); kick.textContent = "移除"; kick.setAttribute("aria-label", "移除 " + s.name); kick.setAttribute("aria-disabled", !!s.busy); if(kb === ai || kb === kick) follow(kb, kick, ai, D);
      if(!now && old.kind && (old.kind !== s.kind || old.pid !== s.pid)) tell(s.kind === "open" ? old.name + "離開了" : s.name + "坐下了");
    }
    /* 我自己：正在挑、還有沒送到的就先不管伺服器說什麼 */
    const me = CAST.indexOf(L[0].ch); if(!pk.on && !pend && me >= 0 && me !== got[0]){ got[0] = me; look(me); lane = list(); x = to = Math.max(0, lane.indexOf(me)); vel = 0; marks(); moved = true; }
    if(mine()) moved = true; if(law()) moved = true; if(hit.go.getAttribute("aria-label") !== A.word){ hit.go.setAttribute("aria-label", A.word); moved = true; } if(wait.say([A.wait() || "　", CREAM])) moved = true; hit.code.setAttribute("aria-label", "複製房號 " + A.code());
    if(starting && !A.busy()){ starting = false; undo(); pending.done(); const a = go[0].tip || 0; R.run("go", 300, k => { go.forEach(t => { t.tip = a * (1 - k); }); table(); }); } pending.say();
    PPL.keepOnly("room", [1, 2, 3].filter(r => got[r] >= 0).map(r => CAST[got[r]]));      /* 換過的那幾位的模型丟掉，手機放不下 */
    hit.go.setAttribute("aria-disabled", starting || back); if(!starting) gather(now); /* 正在收：有人這時候走掉也不把房號升回來。沒開成的話，上面扶起來之後這裡會補 */ if(ruleOn) paper();
    for(const s of L) letters(s.name); font();
    const t = A.talk(); if(t !== talk){ talk = t; if(o){ if(o.port) R.shoot(plan, now ? 0 : 320); else moved = true; } }
    if(!now && o){ draw(); if(moved){ words(); hits(); } }
  }
  /* 字型是用到哪個字才載哪個：名字裡的字到了，把印好的字重印一次 */
  let had = 0; function font(){ if(need.size === had) return; had = need.size; fonts([...need].join("")).then(() => { if(K.dead) return; for(const m of prints) if(m.lines){ m.key = ""; m.say(...m.lines); } code.forEach(t => t.face(g => carve(g, [...A.code()][code.indexOf(t)], 150, 212, 262, INK, {squeeze:236}))); if(ok.redo) ok.redo(); words(); hits(); draw(); }); }

  /* ---- 換角色 ---- 停在哪就是誰，馬上算數；「好了」只是坐回去 */
  let pend = false, sending = false, timer = 0; K.on(() => clearTimeout(timer));
  function open(on){
    if(!A.pick || !!pk.on === on) return; pk.on = on; const kb = document.activeElement; if(on){ tiles(); for(let i = 0; i < N; i++) look(i); lane = list(); x = to = Math.max(0, lane.indexOf(got[0])); vel = 0; chat = 0; shown = -1; pk.hidden = false; } else{ if(pend) flush(); words(); hits(); }
    D.classList.toggle("pick", on); const a = grow, b = +on; R.run("grow", on ? 420 : 300, k => { grow = a + (b - a) * k; draw(); if(k >= 1){ grow = b; draw(); if(on) pickHits(); else{ pk.hidden = true; sync(); } } else if(on) pickHits(); }); snd(on ? "rise" : "lift");
    if(on && kb === hit.sw) tl[got[0]].focus({preventScroll:true}); if(!on && pk.contains(kb)) hit.sw.focus({preventScroll:true});
  }
  function go2(t){ to = Math.round(t); const i = lane[mod(to, lane.length)]; if(i !== got[0]){ got[0] = i; look(i); marks(); snd("clack"); tell(title(i)); K.MJ.wish = CAST[i]; pend = true; clearTimeout(timer); timer = setTimeout(flush, 360); } spin(); K.wake(); }
  /* 送出去：滑過去的不送，停下來的才送。等回話的時候又換了，回來再送最新的那一位 */
  async function flush(){
    clearTimeout(timer); if(K.dead || sending) return; const i = got[0]; if(CAST[i] === A.seats()[0].ch){ pend = false; return sync(); }
    sending = true; const no = await A.pick(CAST[i]); sending = false; if(K.dead) return; if(got[0] !== i) return flush();
    pend = false; if(no){ const me = CAST.indexOf(A.seats()[0].ch); if(me >= 0){ got[0] = me; K.MJ.wish = CAST[me]; lane = list(); x = to = Math.max(0, lane.indexOf(me)); vel = 0; marks(); draw(); } } sync();
  }
  const jump = i => { const j = lane.indexOf(i); if(j >= 0) go2(Math.round(x) + wrap(j - mod(Math.round(x), lane.length))); };
  let drag = null, off = null; const step = () => Math.max(120, o.z1 * .60);
  /* 滑到定位的彈簧。停了就把這一格收掉，不空轉 */
  const spin = () => { if(off) return; off = K.tick((s, ms, dt) => { if(drag || x === to){ if(!drag){ off(); off = null; } return false; } dt = Math.min(.033, dt || .016); if(reduced || Math.abs(to - x) < .001 && Math.abs(vel) < .005){ x = to; vel = 0; } else{ vel += (190 * (to - x) - 27.5 * vel) * dt; x += vel * dt; } people(); shelf(); }); };
  K.listen(ln, "pointerdown", e => { drag = {id:e.pointerId, x0:e.clientX, s:x, px:e.clientX, t:e.timeStamp, v:0, moved:false}; ln.setPointerCapture(e.pointerId); });
  K.listen(ln, "pointermove", e => { if(!drag || e.pointerId !== drag.id) return; const dx = e.clientX - drag.x0; if(Math.abs(dx) > 6) drag.moved = true; if(!drag.moved) return; const dt = Math.max(1, e.timeStamp - drag.t); drag.v = .6 * drag.v + .4 * (e.clientX - drag.px) / dt; drag.px = e.clientX; drag.t = e.timeStamp; x = drag.s - dx / step(); people(); shelf(); K.wake(); });
  const up = e => { if(!drag || e.pointerId !== drag.id) return; const d = drag; drag = null; if(!d.moved){ const q = (e.clientX - o.W / 2) / step(); if(Math.abs(q) > .42) go2(Math.round(x) + Math.sign(q)); return; } vel = -d.v * 1000 / step(); go2(x + lim(-2.4, vel * .13, 2.4)); };
  K.listen(ln, "pointerup", up); K.listen(ln, "pointercancel", up);
  let acc = 0; K.listen(ln, "wheel", e => { e.preventDefault(); acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if(Math.abs(acc) > 70){ go2(to + Math.sign(acc)); acc = 0; } }, {passive:false});
  tl.forEach((t, i) => K.listen(t, "click", () => { if(!owner(i)) jump(i); }));

  /* ---- 規則那張紙 ---- */
  let ruleOn = false, backTo = null; const sheet = $(".r2-rule"), veil = $(".r2-veil");
  function paper(){
    const q = A.rule(), row = ([k, v]) => `<div class="rw"><span>${k}</span><b>${v}</b></div>`, h = `<i class="clip" aria-hidden="true"></i><h2 id="r2RuleT">這一桌的規則</h2>${q.edit ? q.picks.map(([n, key, l], j) => `<div class="pk" role="group" aria-label="${n}"><span>${n}</span><div>${l.map(([v, t, on]) => `<button data-p="${j}" data-v="${v}" aria-pressed="${!!on}">${t}</button>`).join("")}</div></div>`).join("") : q.show.map(row).join("")}<div class="sm">${q.sums.map(row).join("")}</div><button class="dn">好了</button>`;
    if(sheet.__h === h) return; sheet.__h = h; const a = document.activeElement, k = a && sheet.contains(a) && a.dataset.p !== undefined ? `[data-p="${a.dataset.p}"][data-v="${a.dataset.v}"]` : ""; sheet.innerHTML = h; if(k){ const b = sheet.querySelector(k); if(b) b.focus({preventScroll:true}); }
  }
  function rules(on){
    if(ruleOn === on) return; ruleOn = on; if(on){ backTo = document.activeElement; paper(); } sheet.hidden = veil.hidden = !on; for(const e of D.children) if(e !== sheet && e !== veil) e.inert = on; if(on) sheet.focus({preventScroll:true}); else if(backTo && D.contains(backTo)) backTo.focus({preventScroll:true});
  }
  K.listen(veil, "click", () => rules(false));
  K.listen(sheet, "click", e => { const b = e.target.closest("button"); if(!b) return; snd("tap"); if(b.className === "dn") return rules(false); if(b.dataset.p !== undefined) A.change(A.rule().picks[+b.dataset.p][3](b.dataset.v)); });

  /* ---- 按 ---- */
  const press = (m, f) => { m.busy = 1; const p = m.position.clone(), z = m.scale.x; R.run(m.uuid, 150, (_, k) => { const q = 1 - .07 * Math.sin(k * Math.PI); m.scale.setScalar(z * q); if(k >= 1){ m.busy = 0; m.position.copy(p); } }); if(f) K.later(90, f); };
  const hop = () => { snd("place"); code.forEach((t, i) => R.run("hop" + i, 260, (_, k) => { t.hop = Math.sin(k * Math.PI) * .18; table(); }, null, i * 45)); };
  /* 按完在原地換字。成了 1.8 秒後換回來；不成的不換回，會自己消失的錯誤等於沒講 */
  const said = okay => { if(K.dead) return; share.say([okay ? "複製好了" : "複製不了", GOLD]); tell(okay ? "複製好了" : "複製不了"); words(); hits(); draw(); R.run("copied", 1800, (_, k) => { if(k >= 1 && okay){ share.say(["分享連結", GOLD]); words(); hits(); draw(); } }); };
  /* 印在布上的金字：按下去那一刻就暗一下 */
  for(const [k, m] of [["share", share], ["rule", rule], ["ai1", nam[1]], ["ai2", nam[2]], ["ai3", nam[3]], ["me", nam[0]], ["sw", nam[0]]]){ const lit = v => { m.material.color.setScalar(v); m.material.emissiveIntensity = .46 * v; K.wake(); }; K.listen(hit[k], "pointerdown", () => lit(.5)); for(const e of ["pointerup", "pointerleave", "pointercancel"]) K.listen(hit[k], e, () => lit(1)); }
  K.listen(hit.code, "click", () => { hop(); A.copy(said); }); K.listen(hit.share, "click", () => { hop(); A.share(said); });
  for(const b of [hit.me, hit.sw]) K.listen(b, "click", () => open(true)); K.listen(hit.ok, "click", () => { snd("place"); press(ok, () => open(false)); });
  K.listen(hit.rule, "click", () => { snd("tap"); A.again && A.link ? A.again() : rules(true); });
  for(const r of [1, 2, 3]){
    K.listen(hit["ai" + r], "click", e => { if(e.currentTarget.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.ai(r); } });
    /* 手指點一下那個人，「移除」才出來；滑鼠移過去就出來 */
    K.listen(who[r], "click", e => { if(e.target.closest("button")){ if(e.target.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.kick(r); } return; } for(const q of [1, 2, 3]) who[q].classList.toggle("on", q === r && !who[q].classList.contains("on")); });
  }
  K.listen(D, "pointerdown", e => { if(!e.target.closest(".r2-who")) for(const r of [1, 2, 3]) who[r].classList.remove("on"); });
  /* 開始：兩張牌往後推倒，牌局那一頁接手。沒開成就扶起來（sync 看 A.busy()） */
  K.listen(hit.go, "click", () => { if(starting || back) return; starting = true; hit.go.setAttribute("aria-disabled", true); snd("slam"); const f = full; R.run("go", 260, k => { go.forEach(t => { t.tip = k * 1.46 * f; }); table(); }); pending.wait(); clear(); A.start(); });
  /* 別人按的，伺服器說開了才知道 */ K.gate("leave", () => { if(!tidied && seam.aside(R.cam)) return; return clear(); });
  for(const b of D.querySelectorAll(".r2-t")) K.listen(b, "click", () => { snd("tap"); A[b.dataset.t](); });
  /* 平板直拿：點到紀錄或打字框，把本子拉上來看多一點 */
  const slip = b => { if(!o.port || pk.on || chat === b || !ch.querySelector(".ch-list")) return; const a = chat; R.run("chat", 260, k => { chat = a + (b - a) * k; plan(o.W, o.h); draw(); if(k >= 1) hits(); }); };
  K.listen(ch, "focusin", () => slip(1)); K.listen(D, "pointerdown", e => { if(chat && !ch.contains(e.target)) slip(0); });
  K.listen(window, "keydown", e => {
    if(e.metaKey || e.ctrlKey || e.altKey || e.isComposing || document.querySelector("dialog[open]")) return; const t = e.target, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if(e.repeat && e.key === "Enter" && D.contains(t) && t.closest("button")) return stop();      /* 按住 Enter 會連發：放一個 AI 之後焦點落在別顆，連發就變成放了又拿掉 */
    if(ruleOn){ if(e.key === "Escape"){ stop(); rules(false); } return; }
    if(!pk.on) return; const d = {ArrowRight:1, ArrowLeft:-1}[e.key], w = {ArrowDown:6, ArrowUp:-6}[e.key];
    if(d){ go2(to + d); if(tl.includes(document.activeElement)) tl[got[0]].focus({preventScroll:true}); } else if(w && o.port){ const i = got[0] + w; if(i >= 0 && i < N && !owner(i)) jump(i); } else if(e.key === "Escape" || e.key === "Enter" && !(t.closest && t.closest("button"))) open(false); else return; stop();
  }, true);

  /* ---- 坐好 ---- */
  letters("房號分享連結複製好了不開始等空位放一個換角色改看規則圈將底台牌重新打離線ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  share.say(["分享連結", GOLD]); plan(S.boxW, S.boxH); look(got[0]); sync(true); R.shoot(plan); marks();
  K.hear("names", () => { nmB.textContent = shown >= 0 ? title(shown) : ""; marks(); sync(); });
  /* 其他人的臉隨後在背後拿：按「換角色」的時候就都在了 */
  K.later(1500, () => { let i = 0; const next = () => { if(K.dead || i >= N) return; look(i++); K.later(120, next); }; next(); });
  return {sync, open, get picking(){ return !!pk.on; }};
}

const CSS = `
body.r2on::before{display:none!important}
body.r2on>.room{display:none!important}
body.r2on>.table{visibility:visible!important}
body.r2on>:is(.seats,.calls,.bar,.wait,.act,.start,.res){visibility:hidden!important}
.r2{--f:15px;position:fixed;inset:0;box-sizing:border-box;padding:var(--sat) var(--sar) var(--sab) var(--sal);z-index:50;overflow:hidden;outline:0;font-size:var(--f);line-height:1.5;color:var(--ink)}
.r2 [hidden]{display:none!important}
.r2.off{opacity:0;pointer-events:none;transition:opacity .13s linear}
.r2 .hit{position:absolute;display:block;z-index:2;cursor:pointer;border-radius:10px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.r2 .hit:focus-visible{outline:3px solid var(--brass);outline-offset:4px}
.r2-top{position:absolute;z-index:6;left:calc(26px + var(--sal));right:calc(14px + var(--sar));top:calc(12px + var(--sat));display:flex;align-items:center;justify-content:space-between;min-height:44px;pointer-events:none}
.r2-top b{font:700 calc(var(--f)*1.34)/1 var(--serif);letter-spacing:.06em;text-shadow:0 1px 6px rgb(0 0 0/.8)}
.r2-t{pointer-events:auto;min-height:44px;padding:0 12px;text-shadow:0 1px 5px rgb(0 0 0/.9);border-radius:8px;transition:scale .18s var(--e-out)}.r2-t:active{scale:.96;transition-duration:.07s}
.r2-msg{position:absolute;z-index:7;top:calc(58px + var(--sat));left:calc(26px + var(--sal));margin:0;padding:8px 18px;max-width:calc(100% - 48px);border-radius:99px;font-size:max(14px,calc(var(--f)*.9));color:var(--ink);background:rgb(96 20 14/.94);box-shadow:0 6px 20px rgb(0 0 0/.45)}
.r2.pick>:is(.hit,.r2-who){visibility:hidden}
.r2 [aria-disabled=true]{cursor:default}
.r2-who{position:absolute;z-index:2;display:grid;place-items:end center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.r2-kick{min-height:44px;margin-bottom:-16px;padding:0 20px;font:700 max(15px,calc(var(--f)*1.02))/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 5px 14px rgb(0 0 0/.5);opacity:0;pointer-events:none;transition:opacity .14s,scale .18s var(--e-out)}
.r2-who.on .r2-kick,.r2-kick:focus-visible{opacity:1;pointer-events:auto}
@media (hover:hover){.r2-who:hover .r2-kick{opacity:1;pointer-events:auto}}
.r2-kick:active{scale:.96}.r2-kick[aria-disabled=true]{opacity:.4!important}
.r2-ln{position:absolute;left:0;touch-action:pan-y;cursor:grab;z-index:1}.r2-ln:active{cursor:grabbing}
.r2-nm{position:absolute;left:0;right:0;z-index:3;display:grid;place-items:center;pointer-events:none;font-family:var(--serif);font-weight:700;line-height:1;color:${GOLD}}
.r2-nm b{max-width:56vw;font-weight:700;letter-spacing:.02em;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;padding:.12em 0;text-shadow:0 -1px 1px rgb(0 0 0/.75),0 1px 0 rgb(255 236 196/.28)}
.r2.port .r2-nm b{max-width:46vw}
/* 夾板上的聊天：話、重送、跳到最新、打字框都是 chat.js 那一份，這裡只換成寫在紙上的樣子 */
.r2-ch{position:absolute;left:0;top:0;z-index:4;box-sizing:border-box;padding:calc(var(--f)*.5) calc(var(--f)*1) 0;color:${INK};--r:calc(var(--f)*1.75)}
.r2-ch>:is(.ch,.ch-bar){position:relative;inset:auto;display:flex!important;flex-direction:column;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;background:none;font-size:var(--f);pointer-events:auto}
.r2-ch>[hidden],.r2-ch>:empty{display:none!important}
.r2-ch .ch-hd{display:none}
.r2-ch .ch-list{padding:0;-webkit-mask-image:none;mask-image:none;scrollbar-width:none}
.r2-ch .ch-inner{display:block}
.r2-ch .ch-who{float:left;clear:left;margin:0 .6em 0 0!important;font-size:var(--f);line-height:var(--r);font-weight:600;color:#7a1d18}
.r2-ch .ch-m{max-width:none;margin:0!important;padding:0;border-radius:0;background:none!important;font-size:var(--f);line-height:var(--r);color:${INK}}
.r2-ch .ch-m.me{clear:left;color:#0b4a34}.r2-ch .ch-m.me.bad{color:#6a5a40}
.r2-ch .ch-fail{display:block;margin:0;padding:0;min-height:var(--r);font-size:calc(var(--f)*.94);line-height:var(--r);color:${RED}}
.r2-ch .ch-in{height:44px;padding:0;border-top:1px solid rgb(90 60 26/.42)}
.r2-ch .ch-box{height:42px;padding:0;border:0;border-radius:0;gap:0}.r2-ch .ch-in:focus-within{border-top:2px solid ${RED}}
.r2-ch .ch-box input{height:42px;font-size:max(16px,var(--f));color:${INK}}.r2-ch .ch-box input::placeholder{color:#54452c}
.r2-ch .ch-send{height:42px;line-height:42px;padding:0 0 0 10px;font-size:var(--f);color:${RED}}.r2-ch .ch-send:hover{background:none}
.r2-ch .ch-jump{right:0;bottom:50px;width:44px;height:44px;background:#e2d2a4;border:1px solid rgb(90 60 26/.4);box-shadow:0 3px 9px rgb(60 36 10/.35);color:${INK}}.r2-ch .ch-jump svg{width:18px;height:18px}
.r2-ch .ch-jump .ch-n{top:-6px;right:-6px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;font-size:12px;line-height:20px;color:#fff;background:${RED}}
.r2-ch .ch-cap{position:static;display:flex;flex:1;min-height:0;gap:0;justify-content:flex-end;overflow:hidden}
.r2-ch .ch-cap:empty{display:block!important}
.r2-ch .ch-l{gap:.6em;font-size:var(--f);line-height:var(--r);text-shadow:none}.r2-ch .ch-l :is(b,span){text-shadow:none;color:${INK}!important}.r2-ch .ch-l b{max-width:46%;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#7a1d18!important}
.r2-ch .ch-l.me b{display:none}.r2-ch .ch-l.me span{color:#0b4a34!important}.r2-ch .ch-l i{color:${RED}}
.r2-ch .ch-fake{position:static;flex:none;width:100%;height:44px;padding:0;border:0;border-radius:0;border-top:1px solid rgb(90 60 26/.42);font-size:max(16px,var(--f));color:#54452c}
/* 手機點開聊天：貼著鍵盤的那一張也是紙 */
body.r2on .ch-sheet .pad{background:#ecdcb0;border-color:rgb(90 60 26/.35);color:${INK}}
body.r2on .ch-sheet .pad :is(.ch-m,.ch-box input){color:${INK}}body.r2on .ch-sheet .pad .ch-m{background:rgb(90 60 26/.12)}body.r2on .ch-sheet .pad .ch-m.me{background:rgb(11 74 52/.16)}
body.r2on .ch-sheet .pad :is(.ch-who,.ch-x){color:#7a1d18}body.r2on .ch-sheet .pad :is(.ch-send,.ch-fail){color:${RED}}body.r2on .ch-sheet .pad .ch-m.me.bad{background:none;color:#6a5a40}
body.r2on .ch-sheet .pad .ch-box{border-color:rgb(90 60 26/.5)}body.r2on .ch-sheet .pad .ch-box input::placeholder{color:#54452c}body.r2on .ch-sheet .pad .ch-jump{background:#e2d2a4;color:${INK}}
/* 規則：同一塊夾板上的一張紙 */
.r2-veil{position:absolute;inset:0;z-index:8;background:rgb(0 0 0/.35)}
.r2-rule{position:absolute;z-index:9;left:50%;top:50%;translate:-50% -46%;box-sizing:border-box;width:min(400px,calc(100% - 40px));max-height:calc(100% - 64px);overflow:visible;padding:34px 24px 18px;color:${INK};font-size:16px;background:linear-gradient(170deg,#f2e5c0,#e6d5a5);outline:0;box-shadow:0 0 0 12px #3a2112,0 0 0 13px #1d0f07,0 24px 60px rgb(0 0 0/.6)}
.r2-rule,.r2-rule:focus-visible{border-radius:3px;outline:0}      /* mahjong.css 的焦點框會順手把圓角改掉 */
.r2-rule .clip{position:absolute;left:50%;top:-22px;translate:-50% 0;width:104px;height:26px;border-radius:5px;background:linear-gradient(#f0d089,#b98a35 55%,#8a6220);box-shadow:0 3px 8px rgb(0 0 0/.4)}
.r2-rule h2{margin:0 0 12px;font:700 21px/1.3 var(--serif);letter-spacing:.04em}
.r2-rule :is(.rw,.pk){display:flex;align-items:center;justify-content:space-between;gap:14px;min-height:44px;border-top:1px solid rgb(90 60 26/.3)}
.r2-rule :is(.rw,.pk)>span{flex:none}.r2-rule .pk{flex-wrap:wrap;column-gap:14px;row-gap:0}.r2-rule .pk>div{margin-left:auto}
.r2-rule .rw b{font-weight:600;font-variant-numeric:tabular-nums}.r2-rule .pk>div{display:flex;gap:2px}
.r2-rule .pk button{position:relative;min-height:44px;padding:0 9px;color:#54452c;white-space:nowrap}.r2-rule .pk button[aria-pressed=true]{color:${RED};font-weight:700}
.r2-rule .pk button[aria-pressed=true]::after{content:"";position:absolute;left:9px;right:9px;bottom:8px;height:2px;background:${RED}}
.r2-rule .sm{margin-top:10px;font-size:14px}.r2-rule .sm .rw{min-height:34px}
.r2-rule .dn{display:block;min-height:46px;margin:14px auto 0;padding:0 34px;font:700 17px/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#ffe9b8;background:linear-gradient(#9c1d13,#7d130b);border-radius:6px;box-shadow:inset 0 0 0 3px #7d130b,inset 0 0 0 4px rgb(217 169 78/.8),0 4px 10px rgb(60 20 8/.4)}
.r2-rule :is(button,h2):focus-visible{outline:2px solid ${RED};outline-offset:2px}
.r2.port .r2-top{left:16px;right:4px;top:calc(2px + var(--sat))}.r2.port .r2-t{padding:0 10px}.r2.port .r2-msg{left:50%;translate:-50% 0}.r2.low .r2-top{top:0}.r2.low .r2-msg{top:calc(44px + var(--sat))} /* 那句話橫的靠左、放標題底下：放中間剛好壓在對面那位的臉上 */
.r2.low .r2-rule{padding:20px 22px 10px;width:min(640px,calc(100% - 60px));overflow:auto}.r2.low .r2-rule h2{font-size:18px;margin-bottom:2px}.r2.low .r2-rule .clip{display:none}.r2.low .r2-rule .rw{min-height:32px}.r2.low .r2-rule .dn{margin-top:4px;min-height:44px}
.r2.low .r2-rule :is(.sm){margin-top:0;display:grid;grid-template-columns:1fr 1fr;column-gap:26px}
@media (max-width:440px){.r2-rule .pk button{padding:0 6px;font-size:15px}.r2-rule .pk button[aria-pressed=true]::after{left:6px;right:6px}}
@media (max-width:380px){.r2-rule{padding-inline:16px}}
@media (prefers-reduced-motion:reduce){.r2-t,.r2-kick{transition:none}}
`;
