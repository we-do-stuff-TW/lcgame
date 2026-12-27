/* 選吃碰槓胡：巨大的毛筆字直接浮在桌上，筆鋒底下一道漆墨。照筆順寫出來；碰到哪一個，光沿著筆順跑過去、字變成金的。
   要吃碰的那張放大擺在最左邊；手牌裡用得到的亮起來（act_hand.js）。
   按下去的那個字就是喊出來的字，所以自己吃碰槓不再出一次喊牌（K.bag.said）。
   拿不到 WebGL2、或畫布被系統收走：不接手，遊戲原本那一列按鈕照用。 */
import { THREE, reduced } from "./show_kit.js";
import { Ink, seg, E3 } from "./ink.js";
import { read, layout, hits, isPass, mini, mover } from "./act_lay.js";
import actHand from "./act_hand.js";

const TONE = {"吃":"#139a6e", "碰":"#2a6cc4", "槓":"#c4602a", "聽":"#e6a02c", "胡":"#d8371f", "過":"#4c463c"};   /* 桌布是深綠，墨要亮一階才看得到是哪個顏色 */
const CSS = `.ak-kb{position:fixed;inset:0;z-index:26;pointer-events:none;transform-origin:0 0}.ink-act{position:fixed;left:0;top:0;z-index:25;pointer-events:none}
.pk{position:fixed;left:0;top:0;z-index:25;pointer-events:none}.pk div{position:absolute;display:flex;gap:2px;transition:transform .18s var(--e-out)}.pk .hot{transform:translateY(-5px)}.pk .hold{transform:scale(.95);transition-duration:.06s}
.pk .t{box-shadow:0 calc(var(--w)*.055) 0 var(--tile-side),0 calc(var(--w)*.12) 0 var(--tile-back),0 calc(var(--w)*.3) calc(var(--w)*.34) rgb(0 0 0/.55)}.pk .got{transform:translateY(-9%) scale(1.14);transform-origin:50% 100%;margin:0 7%;z-index:1;filter:drop-shadow(0 0 8px oklch(.845 .128 84/.95))}
.ak{position:fixed;inset:0;z-index:26;pointer-events:none}.ak button{position:absolute;pointer-events:auto;touch-action:manipulation;border-radius:14px}.ak button:focus-visible{outline:3px solid var(--gold,#f0c060);outline-offset:-3px}
.ak-t{position:fixed;z-index:25;height:2px;border-radius:2px;background:var(--brass);transform-origin:0 50%;pointer-events:none;animation:fuse var(--dur) linear both;animation-duration:var(--dur)!important}`;
export default K => {
  K.css(CSS); const grp = K.add('<div class="ak-kb"></div>'), cv = K.add('<canvas class="ink-act" aria-hidden="true"></canvas>', grp), ink = new Ink(K, cv); let run = () => {}, frame = 0;
  if(!ink.gl){ grp.remove(); return; }
  ink.size(innerWidth, innerHeight * .4, 3000); ink.warm([["過", "bar", 21], ["碰", "bar", 3], ["吃", "bar", 4], ["槓", "bar", 5], ["胡", "bar", 6], ["聽", "bar", 7], ["過", "bar", 11]]);
  /* 打字中按這幾個字不准搶走打字框的焦點：一搶鍵盤就收掉、整排跟著往下跳（chat.js 只擋得到看不見的 #act，擋不到這一層） */
  grp.addEventListener("mousedown", e => e.preventDefault());
  /* 聊天開著（手機多半鍵盤也出來了）：字原本擺的地方被鍵盤和聊天卡蓋住，按不到、時間到就算過。chat.js 會掛 body.typing、把看不見的 #act 抬到卡片上面，
     這裡整排（畫布、實牌、按鈕、引信同在 .ak-kb 裡）照原樣搬到它的底線上；矮到放不下才一起縮，寧可蓋住頂列也不往下壓到卡片 */
  let move = () => {}; const act = document.getElementById("act"), mo = new MutationObserver(() => move()); K.on(() => mo.disconnect());
  mo.observe(document.body, {attributeFilter:["class"]}); mo.observe(document.documentElement, {attributeFilter:["style"]});
  const seat = P => { const R = [...P, P.lead].filter(Boolean), x0 = Math.min(...R.map(p => p.x - p.w / 2)), x1 = Math.max(...R.map(p => p.x + p.w / 2)), y0 = Math.min(...R.map(p => p.it && p.it.tiles ? p.top : p.base - p.h)), y1 = Math.max(...R.map(p => p.base + p.h * .2));
    act.style.minHeight = Math.ceil(y1 - y0) + "px";      /* chat.js 量 #act 多高來留位子：卡片讓出整排字的高度 */
    move = () => { if(!document.body.classList.contains("typing")){ grp.style.transform = ""; return; } const b = act.getBoundingClientRect().bottom, vv = window.visualViewport, s = Math.min(1, (b - (vv ? vv.offsetTop : 0) - 4) / (y1 - y0)); grp.style.transform = `translate(${(innerWidth / 2 - s * (x0 + x1) / 2).toFixed(1)}px,${(b - s * y1).toFixed(1)}px) scale(${s.toFixed(3)})`; };
    move(); };
  /* .on＝桌上還看得到這幾個字（按下去之後還會亮一下才擦掉）。搶同一塊地方的（聊天鈕、動作鈕、聽牌表）都等它，不要看 .ak：那是按鈕，一按就拆 */
  const wipe = () => { ink.clear(); grp.classList.remove("on"); };
  const make = (L, press) => {
    grp.classList.add("on"); const port = K.port, short = K.short, ns = L.filter(x => x.tiles).length, nt = Math.max(3, ...L.map(x => x.tiles ? x.tiles.length : 0)), me = ++frame, W = port ? {n:78, win:112, pass:44} : short ? {n:62, win:86, pass:36} : {n:122, win:186, pass:54}, tw = ns ? Math.round(port ? Math.min(48, (innerWidth - 24 - 44 - 20 - 8) / (ns * nt + (ns - 1) * .7)) : short ? 30 : 68) : 0, LT = port ? 74 : short ? 56 : 112;   /* 要吃碰的那張：比手牌還大一號 */
    const P = layout(K, L, it => it.tiles ? [tw * it.tiles.length + (it.tiles.length - 1) * 2, tw * 1.34 + (innerHeight < 720 ? 3 : 12), tw * .7, tw * .31]   /* 吃是三張、選槓是四張，都照張數算；兩組之間空超過半張牌，才看得出是兩組。被吃的那張抬高、放大，頂會再高出 .31 張 */ : (n => [n, n])(it.main ? W.win : isPass(it) ? W.pass : W.n), port ? 6 : short ? 10 : 22, port ? 20 : short ? 28 : 62, port ? 0 : short ? 6 : 16, {lead:[LT, LT * 1.34 + 6]});
    const x0 = 0, w = innerWidth, y0 = Math.min(...P.map(p => p.y - p.h * .95)), y1 = Math.min(innerHeight, Math.max(...P.map(p => p.base + p.h * .30))), h = y1 - y0, real = ink.size(w, h, 3000); cv.style.transform = `translate(${x0}px,${y0.toFixed(1)}px)`;
    /* 手牌的上緣不准壓到 */
    const top = K.TB.handTop(1).y, below = port && !P.over; cv.style.clipPath = below ? "" : `inset(0 0 ${(real - Math.min(h, top - y0)).toFixed(0)}px 0)`;
    /* 手牌抬起來會高過那條線，筆鋒就蓋在牌上：照抬起來那幾張的上緣挖掉。相鄰的連成一塊，牌縫才不會漏一絲墨 */
    const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), cut = below ? null : ids => {
      if(me !== frame) return; const yb = Math.min(h, top - y0), pt = (id, x, z) => { K.S.im.getMatrixAt(id, m4); const s = K.TB.toScreen(v3.set(x, .67, z).applyMatrix4(m4)); return [s.x, s.y - y0]; };
      const foot = (b, f) => f[1] < yb ? [f, [f[0], yb]] : [[b[0] + (f[0] - b[0]) * (yb - b[1]) / (f[1] - b[1]), yb]], line = []; let prev = null;
      for(const [bl, br, fl, fr] of ids.map(id => [pt(id, -.5, -.42), pt(id, .5, -.42), pt(id, -.5, .42), pt(id, .5, .42)]).filter(q => q[0][1] < yb).sort((a, b) => a[0][0] - b[0][0])){
        if(prev && bl[0] - prev[0][0] > 8) line.push(...foot(...prev)); if(!prev || bl[0] - prev[0][0] > 8) line.push(...foot(bl, fl).reverse()); line.push(bl, br); prev = [br, fr]; }
      if(prev) line.push(...foot(...prev)); cv.style.clipPath = `polygon(${[[0, 0], [0, yb], ...line, [w, yb], [w, 0]].map(q => q.map(n => n.toFixed(1) + "px").join(" ")).join(",")})`; };
    const X = P.map((p, i) => { ink.ready(p.it.tiles ? "吃" : p.it.g === "返回" ? "過" : p.it.g, "bar", 3 + i); return {p, t:-i * 70, hot:0, want:0, run:-1, sc:1, wsc:1, e:0, done:false}; });
    const box = ns ? K.add(`<div class="pk" aria-hidden="true">${P.map(p => { if(!p.it.tiles) return ""; let got = false; return `<div style="left:${p.x - p.w / 2}px;top:${p.base - p.h}px">${p.it.tiles.map(k => { const g = !got && k === p.it.got; if(g) got = true; return mini(k, tw * p.k).replace('class="t"', g ? 'class="t got"' : 'class="t"'); }).join("")}</div>`; }).join("")}</div>`, grp) : null, sets = box ? [...box.children] : [], setAt = i => sets[P.slice(0, i).filter(p => p.it.tiles).length];
    /* 要吃碰胡的那一張：一張實牌，擱在一道金色的筆鋒上（不能按） */
    const C = P.lead, lead = C ? K.add(`<div class="pk" aria-hidden="true"><div style="left:${C.x - C.w / 2}px;top:${C.base - C.h}px">${mini(C.got, C.w)}</div></div>`, grp) : null; let lt = 0;
    let bx = 0, by = 0, fuse = null; const sy = P.map(() => 0);
    if(lead && !reduced) lead.firstChild.animate([{opacity:0, transform:"translateY(16px)"}, {opacity:1, transform:"none"}], {duration:260, easing:"cubic-bezier(.16,1,.3,1)", fill:"backwards"});
    if(box && !reduced) sets.forEach((n, i) => n.animate([{opacity:0, transform:"translateY(16px)"}, {opacity:1, transform:"none"}], {duration:260, delay:i * 60, easing:"cubic-bezier(.16,1,.3,1)", fill:"backwards"})); let gone = 0;
    run = mover(K, dt => {
      if(me !== frame) return false; let live = false; ink.clear(); 
      for(const x of X){ const p = x.p, wr = p.it.main ? 420 : 300; if(x.t < wr + 260){ x.t = reduced ? 9e3 : x.t + dt * 1000; live = true; }
        const h0 = x.hot; x.hot += (x.want - x.hot) * (1 - Math.exp(-dt * 19)); if(Math.abs(x.want - x.hot) < .01) x.hot = x.want; if(h0 !== x.hot) live = true; x.sc += (x.wsc - x.sc) * (1 - Math.exp(-dt * 34)); if(Math.abs(x.wsc - x.sc) > .002) live = true; else x.sc = x.wsc;
        if(x.run >= 0){ x.run += dt / .42; if(x.run > 1.3) x.run = -1; live = true; }
        if(gone){ if(!x.done || reduced || performance.now() - gone > 420) x.e = Math.min(1, x.e + dt / (x.done ? .30 : .16));   /* 按的那個字留一下：它就是喊出來的字 */
          live = x.e < 1 || live; }
        const pass = isPass(p.it), set = !!p.it.tiles, big = Math.min(p.w, p.h) * (set ? 1.5 : 1), cx = p.x - x0, cy = (set ? p.base - p.h * .30 + sy[p.i] : p.y) - y0, bar = E3(seg(x.t, 0, 260)) * 1.05;
        /* 「過」常常壓在牌牆的白邊上：字背後先橫刷兩筆深墨（只畫底、不寫字），白字才讀得到 */
        if(pass && (x.t > 0 || reduced)) for(const dy of [-.2, .08]) ink.draw("過", cx, cy + dy * big - big * .52, big * 1.6, {kind:"bar", seed:21, half:1000, bar, w:0, e:x.e, c0:"#070604", c1:"#14110c"});
        if(x.t > 0 || reduced) ink.draw(set ? "吃" : p.it.g === "返回" ? "過" : p.it.g, cx, cy, big * x.sc * (set ? 1.15 : 1), {kind:"bar", seed:3 + p.i, half:1000, bar:pass ? 0 : bar, c1:TONE[set ? "吃" : p.it.g] || TONE["過"], w:set ? 0 : seg(x.t, 60, 60 + wr), e:x.e, gold:p.it.main, hot:p.it.main ? 0 : x.hot, ink:"#fff8e6", sheen:x.run < 0 ? -1 : x.run * 1.1, dry:pass ? 0 : p.w < 60 || p.it.main ? .4 : .8, splash:1}); }
      /* 被吃碰胡那張底下的筆鋒：w 是 0，只畫底、不寫字 */
      if(C){ if(lt < 300){ lt = reduced ? 9e3 : lt + dt * 1000; live = true; } const e = gone ? Math.min(1, (performance.now() - gone) / 160) : 0; ink.draw("過", C.x + bx - x0, C.base - C.w * .3 + by - y0, C.w * 1.35, {kind:"bar", seed:11, half:1000, bar:E3(seg(lt, 0, 260)) * 1.05, w:0, e, c0:"#6e4a10", c1:"#d9a441"}); }
      if(gone && (!live || performance.now() - gone > 1100)){ wipe(); return false; } return live;      /* 收完一定要擦一次：「過」底下那兩筆深墨擦到底還會剩一抹灰，不擦就一直留在桌上 */
    }); run();
    /* 字後面的牌牆壓暗一點：綠背白邊跟白字疊在一起會糊 */
    const back = P.over && P.wall ? P.wall.filter(q => P.some(p => !p.it.tiles && q[0] < p.x + p.w * .6 && q[2] > p.x - p.w * .6 && q[1] < p.base && q[3] > p.base - p.h)).map(q => q[4]) : []; for(const id of back) K.tile(id).wdim = .5; K.wake();
    seat(P); const hand = actHand(K, L, cut), H = hits(K, P, {hot:(i, on) => { hand.hot(i, on); const x = X[i]; x.want = on ? 1 : 0; if(on){ x.run = 0; K.SND.sfx.hover({}); } const n = P[i].it.tiles && setAt(i); if(n) n.classList.toggle("hot", on); run(); }, down:(i, on) => { if(on) hand.hot(i, true); const x = X[i]; x.wsc = on ? .94 : 1; x.want = on ? 1 : x.want; if(on && x.run < 0) x.run = 0; const n = P[i].it.tiles && setAt(i); if(n) n.classList.toggle("hold", on); run(); }, press}, port ? 22 : 26, grp);
    /* 大牌底下那道金筆鋒：往左會伸出牌外兩成多、往下也是。底下有「你」的名牌就收高一點，左邊有計台牌就往右讓，不准掃過字 */
    if(port){ const t = document.querySelector(".ta .ta-l"), n = t || document.querySelector(".seat"), q = n && (t || n.style.opacity !== "0") ? n.getBoundingClientRect() : null;
      /* 筆鋒：中心 x、寬、上緣、下緣 → [往右讓, 往上收] */
      const dodge = (x, half, y0, y1, edge) => { const see = q && q.right > x - half && q.left < x + half && q.bottom > y0; if(see && q.right <= edge + 2) return [Math.max(0, q.right + 3 - x + half), 0]; return [0, Math.min(0, Math.min(innerHeight - 1, see && q.top < y1 + 3 ? q.top - 3 : 1e9) - y1)]; };
      if(C) [bx, by] = dodge(C.x, C.w * .76, C.base - C.w * .1, C.base + C.w * .22, C.x - C.w / 2);
      P.forEach((p, i) => { if(p.it.tiles){ const b = Math.min(p.w, p.h) * 1.725; sy[i] = dodge(p.x, b * .56, p.base, p.base - p.h * .30 + b * .39, -1e9)[1]; } }); }
    const burn = () => { if(fuse) fuse.remove(); const all = [...P, C].filter(Boolean), x0 = Math.min(...all.map(p => p.x - p.w / 2)), x1 = Math.max(...all.map(p => p.x + p.w / 2)), left = Math.max(0, end - performance.now()), y = P.over ? K.TB.handTop(1).y - 5 : Math.min(innerHeight - 4, Math.max(...all.map(p => p.base)) + 9);
      fuse = K.add(`<div class="ak-t" aria-hidden="true" style="left:${x0.toFixed(1)}px;width:${(x1 - x0).toFixed(1)}px;top:${y.toFixed(1)}px;--from:${Math.min(1, left / total).toFixed(3)};--dur:${left | 0}ms"></div>`, grp); };
    if(end) burn();
    return {
      burn, press:i => { hand.press(i); const x = X[i]; x.done = true; x.want = 1; x.wsc = 1.06; x.run = 0; if(!L[i].sub && !isPass(L[i])) K.SND.sfx.call({gain:.9}); run(); },
      /* 用鍵盤按的、時間到自動過的：沒有經過 press，補成一樣的 */
      done:a => X.forEach(x => { const b = x.p.it.a; if(a && b && a.t === b.t && a.k === b.k && String(a.pair) === String(b.pair) && a.t !== "pass"){ x.done = true; x.want = 1; } }),
      kill:() => { move = () => {}; act.style.minHeight = ""; hand.off(); H.off(); for(const id of back) K.tile(id).wdim = 0; K.wake(); if(fuse) fuse.remove(); gone = performance.now(); if(lead){ lead.animate([{opacity:1}, {opacity:0}], {duration:reduced ? 1 : 140, fill:"forwards"}); setTimeout(() => lead.remove(), 160); } if(box){ sets.forEach(n => n.animate([{opacity:1}, {opacity:0, transform:"translateY(8px)"}], {duration:reduced ? 1 : 140, fill:"forwards"})); setTimeout(() => box.remove(), 160); } if(reduced) wipe(); else run(); }
    };
  };

  /* ---- 接牌局 ---- */
  let now = null, busy = false, end = 0, total = 0;
  const kill = () => { if(now){ now.kill(); now = null; } busy = false; };
  const press = v => async i => {
    const g = now, me = K.mine; if(busy || !g || !me) return; busy = true; K.SND.unlock(); g.press(i);
    /* 讓金光跑一下再送出去；快沒時間了就馬上送 */
    if(!reduced && (!end || end - performance.now() > 900)) await K.wait(230); if(now !== g) return; busy = false; if(K.mine === me) v.press(g.L[i].x);
  };
  const over = K.over("acts", v => { kill(); const L = read(K, v); now = make(L, press(v)); now.L = L; return true; });
  K.hear("ask", m => { const left = m.until ? parseFloat(document.getElementById("act").style.getPropertyValue("--dur")) || 0 : 0; end = left ? performance.now() + left : 0; total = m.total; if(end && now) now.burn(); });
  K.hear("answer", ({a}) => { end = 0; if(!now) return; now.done(a); if(a && /^(chi|pong|kong)$/.test(a.t)) K.bag.said = {word:{chi:"吃", pong:"碰", kong:"槓"}[a.t], at:performance.now()}; kill(); });
  K.hear("restore deal settle", kill); K.on(kill);
  let rt = 0; K.hear("size", () => { clearTimeout(rt); rt = K.later(180, () => { if(now && K.mine) K.MJ.redraw("acts"); }); });
  /* 分頁放在背後太久，手機會把畫布收走：退回原本那一列按鈕 */
  K.listen(cv, "webglcontextlost", () => { over(); kill(); wipe(); cv.remove(); });
};
