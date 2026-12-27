/* 喊牌 ── 人切進來：喊的那個人從他那一側壓進來，連人帶字佔住一道漆，喊完就退回去。胡＝整個畫面寬。
   漆是一張先畫好的圖（一筆刷過去的漆，頭厚尾乾），動的時候只有 transform 和 opacity。
   頭像還沒載到、素材庫拿不到：這一次不接，照原本的大字。補花也照原本的（一局好幾次，每次都切進來太吵）。
   我剛聽牌也喊一聲，只有我自己看得到；別家聽不聽是他的底細，沒有人會知道 */
import { glyph, reduced } from "./show_kit.js";
import { LACQ, rgb, seeded, shake } from "./ink.js";

const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), css = (c, a) => `rgb(${c.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(" ")}/${a === undefined ? 1 : a})`;
/* 一筆漆：上千根筆毛一根一根畫。head＝起筆那頭的圓、收筆那頭每根毛停的地方不一樣，墨不夠的先斷 */
const cache = {};
function stroke(word, both){
  const id = word + both; if(cache[id]) return cache[id];
  const W = 1600, H = 520, c = document.createElement("canvas"); c.width = W; c.height = H; const g = c.getContext("2d"), R = seeded(word.charCodeAt(0) + (both ? 5 : 0)), [d, l] = LACQ[word].map(rgb), n = 300, big = word === "胡";
  let load = .5, tone = .5; g.lineCap = "round";
  for(let i = 0; i < n; i++){
    const f = i / (n - 1), y0 = 46 + f * (H - 92), e = Math.sin(Math.PI * f); load += (R() - load) * .25; tone += (R() - tone) * .30;
    /* 收筆：中間的毛走得遠，兩邊先離紙 */
    const end = both ? W + 60 : W * (.80 + .15 * Math.pow(e, .5)) - R() * R() * 330 - (load < .32 ? 210 * R() : 0), st = both ? -60 : 26 + (1 - Math.pow(e, .42)) * 120 + R() * 26, wob = (R() - .5) * 7;
    /* 漆面的光：上緣一道亮、中段深、下緣反一點桌子的光 */
    const lit = .16 + .70 * Math.exp(-Math.pow((f - .16) / .11, 2)) + .20 * Math.exp(-Math.pow((f - .93) / .06, 2)) + .12 * Math.sin(f * 9 + 1) + (tone - .5) * .34, col = mix(d, l, Math.max(0, Math.min(1.15, lit)));
    const gr = g.createLinearGradient(st, 0, end, 0); gr.addColorStop(0, css(col)); gr.addColorStop(.80, css(col)); gr.addColorStop(1, css(mix(col, l, .35), both ? 1 : .55)); g.strokeStyle = gr; g.lineWidth = 2.1 + R() * 1.6;
    const path = (a, b) => { g.beginPath(); for(let x = a; x <= b; x += 60){ const k = x / W, y = y0 + Math.sin(k * 3.0 + .4) * 13 * (both ? .5 : 1) + wob * k + (f - .5) * -26 * k; x === a ? g.moveTo(x, y) : g.lineTo(x, y); } g.stroke(); };
    path(st, end); if(!both && R() < .22) path(end + 16 + R() * 40, end + 40 + R() * 150);
  }
  /* 金線：漆器上描的一道 */
  g.globalCompositeOperation = "source-atop"; for(const [f, w] of [[.052, 5], [.948, 7]]) for(let k = 0; k < 3; k++){ g.beginPath(); const y0 = 46 + f * (H - 92); for(let x = -60; x <= W + 60; x += 60){ const u = x / W, y = y0 + Math.sin(u * 3.0 + .4) * 13 * (both ? .5 : 1) + (f - .5) * -26 * u + (k - 1) * w * .3; x < 0 ? g.moveTo(x, y) : g.lineTo(x, y); } g.strokeStyle = ["#7a4a12", "#e8b852", "#fff0c0"][k]; g.lineWidth = [w, w * .62, w * .2][k]; g.globalAlpha = big ? 1 : .85; g.stroke(); } g.globalAlpha = 1;
  if(big) for(let i = 0; i < 420; i++){ const x = R() * W, y = H * .5 + (R() - .5) * H * .84, r = .8 + Math.pow(R(), 6) * 7, n = 5 + R() * 3 | 0, a0 = R() * 6.28; g.beginPath(); for(let j = 0; j < n; j++){ const a = a0 + j / n * 6.28, q = r * (.35 + R() * .85); g.lineTo(x + Math.cos(a) * q * 1.5, y + Math.sin(a) * q); } g.closePath(); g.fillStyle = ["#f6d27a", "#d79a3a", "#9c6420"][R() * 3 | 0]; g.globalAlpha = .4 + R() * .55; g.fill(); }
  return cache[id] = c.toDataURL("image/webp", .92);
}
const CSS = `
.cut{position:fixed;inset:0;z-index:16;pointer-events:none;overflow:hidden}
.cut>.dim{position:absolute;inset:0;background:rgb(7 5 3/.58);opacity:0}
.cut>.dim.top{bottom:auto;height:58%;background:linear-gradient(rgb(7 5 3/.74) 62%,transparent)}
.cut .in{position:absolute;left:0;top:0;width:0;height:0}
.cut .rot{position:absolute;left:0;top:0;transform-origin:0 0}
.cut .band{position:absolute;filter:drop-shadow(0 10px 16px rgb(0 0 0/.5))}
.cut .who{position:absolute}
.cut .who img{position:absolute;left:0;width:100%;display:block}
.cut .lip{position:absolute;overflow:hidden}
.cut .lip .band{filter:none}
/* 給寬高、結尾用 scale(1)：原本是 0×0 的框、結尾 transform:none，Zen 演到停住那段字就不見（Chrome 正常；2026-12-27 在 Zen 放慢重現過，兩個一起改的，沒分開驗是哪一個） */
.cut .wm{position:absolute;left:-50vw;top:-50vh;width:100vw;height:100vh}.cut .wm>i{position:absolute;left:50%;top:50%}
.cut .word{position:absolute}
.cut .word svg{position:absolute;inset:0;width:100%;height:100%;overflow:visible}
.cut .word .sh{fill:#1a0c06;stroke:#1a0c06;opacity:.62}
.cut .word .fc{fill:#fff6df;stroke:#fff6df}
`;
export default K => {
  /* 漆先刷好放著，一張一張來，不要全擠在開局那一下 */
  K.css(CSS); [["碰"], ["吃"], ["胡", 1], ["槓"], ["聽"]].forEach(([c, both], i) => K.later(1200 + i * 300, () => stroke(c, !!both || K.port))); let kill = null; K.on(() => kill && kill());
  K.add(`<svg width="0" height="0" style="position:absolute" aria-hidden="true"><defs><linearGradient id="cutGold" x1="0" y1="0" x2=".25" y2="1"><stop offset="0" stop-color="#fff3c4"/><stop offset=".26" stop-color="#f6cd68"/><stop offset=".5" stop-color="#c98a2a"/><stop offset=".62" stop-color="#ffe39a"/><stop offset="1" stop-color="#b87420"/></linearGradient></defs></svg>`);
  const who = r => K.bag.people && K.bag.people[r] ? K.bag.people[r].g : null;
  const cut = (r, word, big, pic) => {
    if(kill) kill(); const w = innerWidth, h = innerHeight, port = K.port, top = K.TB.handTop(1).y;
    /* 直拿手機三家擠在最上面一排：切一半的漆只蓋到別人半張臉，看起來像站在他前面。所以別家喊的時候漆做成滿版一條，上面那一排整個壓暗 */
    const wide = port && !big && r !== 0, both = big || wide;
    /* 一道漆多高、人多大、字多大 */
    const H = big ? Math.min(h * .46, w * (port ? .80 : .40)) : port ? 156 : Math.min(264, h * .34), tall = H * (big ? (port ? 1.16 : 1.34) : 1.30), word_ = H * (big ? (port ? .78 : 1.16) : 1.0), drop = big && port ? H * .12 : 0, W = both ? w * 1.16 : Math.min(port ? w * .97 : 700, H * 2.75), left = r === 3 || r === 0;
    /* 傾斜：往桌心壓下去 */
    const tilt = big ? -5 : [-7, 9, -7, -9][r], tan = Math.tan(tilt * Math.PI / 180);
    const c = big ? {x:w / 2, y:port ? h * .40 : Math.min(h * .45, top - H * .40)} : wide ? {x:w / 2, y:r === 2 ? 204 : h * .37} : r === 1 ? {x:w - W / 2 + (port ? 6 : 26), y:port ? h * .37 : h * .44} : r === 3 ? {x:W / 2 - (port ? 6 : 26), y:port ? h * .37 : h * .44} : r === 2 ? {x:w / 2, y:port ? 204 : Math.max(H * .84, 0) + 6} : {x:w / 2, y:top - H * .5 - 8};
    /* 超寬螢幕：從螢幕邊切進來離桌子五百多點，眼睛看著桌子會沒看到。左右兩家改成停在自己椅子那裡（人的中心對準原來坐的地方） */
    let near = false; if(!port && !big && (r === 1 || r === 3) && who(r)){ const p = who(r).position.clone().project(K.S.camera), sx = (p.x + 1) / 2 * w, cx = sx - (r === 1 ? 1 : -1) * W * .25; if(r === 1 ? cx < c.x - 40 : cx > c.x + 40){ c.x = cx; near = true; } }
    const bw = W * (both ? 1 : 1.04), bh = H * 1.22, flip = !big && r === 1;
    const el = document.createElement("div"); el.className = "cut";
    /* 自己喊的從牌架後面長出來：超過手牌上緣的不畫，不會蓋到牌 */
    if(!big) el.style.clipPath = `inset(0 0 ${Math.max(0, h - top + 2).toFixed(0)}px 0)`;
    const img = `<img class="band" alt="" src="${stroke(word, both)}" style="left:${-bw / 2}px;top:${-bh / 2}px;width:${bw}px;height:${bh}px;${flip ? "transform:scaleX(-1)" : ""}">`;
    const px = (left ? -1 : 1) * W * (big ? (port ? .215 : .22) : wide ? .23 : port ? .27 : .25), wx = (left ? 1 : -1) * W * (big ? (port ? .165 : .17) : wide ? .155 : port ? .18 : .17), lipT = bh * .362, foot = bh * .384 / Math.cos(tilt * Math.PI / 180), wt = foot + tan * px + Math.abs(tan) * tall * .5 - tall, cutY = x => ((foot + tan * (px + (x - .5) * tall) - wt) / tall * 100).toFixed(2) + "%";
    /* 頭一定要整顆在畫面裡：定位時頭頂離上緣至少留 40（wt＝頭貼框頂相對漆中心）。對面那一家是從上緣切進來的，進出場只移一小段、用淡的 */
    if(big || r === 2) c.y = Math.max(c.y, 40 - wt);
    const g = glyph(word, 30);
    el.innerHTML = `${big ? '<div class="dim"></div>' : wide ? '<div class="dim top"></div>' : ""}<div class="in" style="transform:translate(${c.x}px,${c.y}px)"><div class="mv"><div class="rot" style="transform:rotate(${tilt}deg)">${img}</div>
      <div class="pm"><div class="who" style="left:${px - tall / 2}px;top:${wt}px;width:${tall}px;height:${tall}px;clip-path:polygon(-20% -20%,120% -20%,120% ${cutY(1.2)},-20% ${cutY(-.2)})"><img src="${pic}" alt="" style="top:0"></div></div>
      <div class="rot" style="transform:rotate(${tilt}deg)"><div class="lip" style="left:${-bw / 2}px;top:${lipT}px;width:${bw}px;height:${bh / 2 - lipT}px"><img class="band" alt="" src="${stroke(word, both)}" style="left:0;bottom:0;width:${bw}px;height:${bh}px;${flip ? "transform:scaleX(-1)" : ""}"></div></div>
      <div class="wm"><i><div class="word" style="left:${wx - word_ / 2}px;top:${-word_ * .53 + tan * wx + drop}px;width:${word_}px;height:${word_}px;transform:rotate(${tilt}deg)">${[10, 7, 4].map(k => g.replace("<svg", `<svg class="sh" style="transform:translate(${(k * word_ / 420).toFixed(1)}px,${(k * 1.6 * word_ / 420).toFixed(1)}px)"`)).join("")}${g.replace("<svg", `<svg class="fc"${big ? ' style="fill:url(#cutGold);stroke:url(#cutGold)"' : ""}`)}</div></i></div></div></div>`;
    document.body.append(el); const $ = q => el.querySelector(q), A = []; let dead = false, hid = null; kill = () => { if(dead) return; dead = true; if(hid){ hid.visible = true; K.wake(); } A.forEach(a => a.cancel()); el.remove(); kill = null; }; const mine = kill;
    /* 他離開位子靠過來了：桌邊那個先不畫 */
    K.later(reduced ? 0 : big ? 190 : 150, () => { const g = who(r); if(!dead && g && g.visible){ hid = g; g.visible = false; K.wake(); } });      /* 等漆蓋到他身上再收，不然會先看到一張空椅子 */
    const hold = big ? 1560 : 700, inn = big ? 300 : 230, out = big ? 230 : 180, T = inn + hold + out, k1 = inn / T, k2 = (inn + hold) / T, OUT = "cubic-bezier(.16,1,.3,1)", IN = "cubic-bezier(.6,0,.9,.4)";
    if(reduced){ if(big || wide) $(".dim").style.opacity = 1; K.later(big ? 1600 : 900, mine); return; }
    /* 從他那一側進來，也從那一側退回去 */
    const from = near ? [(r === 1 ? 1 : -1) * W * .5, -W * .05] : r === 1 ? [w - c.x + W * .62, -W * .06] : r === 3 ? [-(c.x + W * .62), -W * .06] : r === 2 ? [0, -28] : [-W * .10, (big ? h : top) - c.y + H * 1.1], tr = (k, s) => `translate(${(from[0] * k).toFixed(1)}px,${(from[1] * k).toFixed(1)}px)${s ? ` scale(${s})` : ""}`;
    const run = (q, fr, o) => { const n = $(q); if(n) A.push(n.animate(fr, Object.assign({duration:T, fill:"both"}, o))); return A[A.length - 1]; };
    const a = r === 2 || near ? 0 : 1; run(".mv", [{opacity:a, transform:tr(1), easing:OUT}, {opacity:1, transform:tr(0), offset:k1}, {opacity:1, transform:tr(0), offset:k2, easing:IN}, {opacity:a, transform:tr(1)}]).onfinish = mine;
    /* 人比漆慢半拍、停住之後還往前探一點；字再慢一拍，從大壓到定位 */
    const lean = (left ? 1 : -1) * W * .018; run(".pm", [{transform:tr(.55), easing:OUT}, {transform:"translate(0,0)", offset:Math.min(.5, k1 * 1.35), easing:"linear"}, {transform:`translate(${lean}px,0)`, offset:k2}, {transform:`translate(${lean}px,0)`}]);
    run(".wm", [{opacity:0, transform:"scale(1.5)"}, {opacity:0, transform:"scale(1.5)", offset:k1 * .42, easing:OUT}, {opacity:1, transform:"scale(1)", offset:k1 * 1.3}, {opacity:1, transform:"scale(1)"}]); if(big || wide) run(".dim", [{opacity:0, easing:OUT}, {opacity:1, offset:k1}, {opacity:1, offset:k2}, {opacity:0}]);
    K.later(inn * .8, () => shake(K, r, 0, big ? 4 : 9, big ? 14 : 6, big ? .4 : .2));
  };
  const pic = r => { const x = K.seat(r), m = x && x.ch ? K.store.faceNow(x.ch) : null; return m ? m.src : ""; };
  K.hear("seats", L => K.store.warm(L.map(x => x.ch).filter(Boolean)));
  K.over("call", (r, word, big) => {
    if(word === "補") return;
    /* 自己吃碰槓：剛剛按下去的那個毛筆字就是喊（show_act.js），不再喊第二次 */
    const s = K.bag.said; if(!r && s && s.word === word && performance.now() - s.at < 8000){ K.bag.said = null; return true; }
    const p = pic(r); if(!p) return; cut(r, word, !!big, p); return true;
  });
  K.hear("ting", ({seat}) => { const p = seat ? "" : pic(0); if(p){ K.SND.sfx.call({far:.35}); cut(0, "聽", false, p); } });
  /* 換我選了，不擋著看牌；換了一局、開結算也收掉 */
  K.hear("ask", () => { if(kill) K.later(160, () => { if(K.mine && kill) kill(); }); }); K.hear("restore deal settle", () => { if(kill) kill(); });
};
