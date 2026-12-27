/* 喊牌那一筆漆（show_call.js）：怎麼畫。漆色也住這裡，吃碰槓胡的按鈕（ink.js）用同一份。
   不碰網頁、不引用別的檔：另一條執行緒（brush_worker.js）載的也是這一支，那邊沒有 document，也不認得 index.html 的 importmap */
/* 每一種喊法一個漆色：[深, 亮]。吃＝玉綠、碰＝靛藍、槓＝赭、聽＝琥珀、胡＝朱紅；過＝墨 */
export const LACQ = {"吃":["#02251b", "#0b6b49"], "碰":["#06152c", "#164a86"], "槓":["#3a1305", "#a84a1a"], "聽":["#6e3602", "#e0921a"], "胡":["#560d07", "#c22c16"], "過":["#14120f", "#3a352d"]};
export const rgb = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255);
export const seeded = n => () => { n = n + 0x6D2B79F5 | 0; let t = Math.imul(n ^ n >>> 15, 1 | n); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };

const mix = (a, b, k) => a.map((x, i) => x + (b[i] - x) * k), css = (c, a) => `rgb(${c.map(x => Math.round(Math.max(0, Math.min(1, x)) * 255)).join(" ")}/${a === undefined ? 1 : a})`;
export const W = 1600, H = 520;
/* 一筆漆：上千根筆毛一根一根畫。head＝起筆那頭的圓、收筆那頭每根毛停的地方不一樣，墨不夠的先斷 */
export function brush(g, word, both){
  const R = seeded(word.charCodeAt(0) + (both ? 5 : 0)), [d, l] = LACQ[word].map(rgb), n = 300, big = word === "胡";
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
}
