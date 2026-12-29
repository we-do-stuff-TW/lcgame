/* 麻將桌底下的地毯。11 那塊是長方形的（19×14.25），圓桌只從一面看，沒事；麻將抓到哪個風就坐哪，房間會跟著轉，
   有一半的座位看到的是短邊：椅子踩在地毯外面，桌角露出幾個灰三角。這一塊是正方的，四面一模一樣，坐哪裡看都對。11 那塊不動。

   照真的手織波斯毯的規矩排：外窄邊、主邊（一朵向裡一朵向外的棕葉花，藤蔓串起來）、內窄邊、滿地小花的地子、四角的雲肩、中間的團花。
   以前的織紋是一格一格畫上去的直線橫線，拉遠了跟螢幕的點打架，整塊毯子冒水波紋：規律的細線一條都不准畫，
   近看的毛交給法線圖和不規則的雜點，遠了自己糊成一片色。
   只畫四分之一：毯子左右對稱、上下對稱，貼的時候鏡射兩次就是整塊，同樣的記憶體換到兩倍的細。沿對角線再翻一次，所以四邊連花都是同一套。 */
import * as THREE from "three";
import { mulberry32, noiseField } from "./stage11.js";
const TAU = Math.PI * 2, HALF = 9.5;      /* 半邊長（房間單位），角落是原點、毯子正中央是 (9.5, 9.5) */
const C = {madder:"#6b251f", wine:"#48161a", indigo:"#1c2742", night:"#121929", ivory:"#cdbc98", sand:"#a68e66", gold:"#a57a36", rose:"#a8594b", sky:"#617a8f", sage:"#5b6b4d", line:"#24140f"};
/* 從外面往裡：流蘇、平織收邊、外窄邊、主邊、內窄邊，再來是地子 */
const E0 = .42, E1 = .50, E2 = .78, E3 = 1.98, E4 = 2.26;

export function rugArt(N){
  const cv = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h || w; return c; }, k = N / HALF, c = cv(N), g = c.getContext("2d"), rnd = mulberry32(41);
  g.scale(k, k); g.lineCap = g.lineJoin = "round";
  /* ---- 花樣的零件 ---- */
  const at = (q, x, y, a, s, f) => { q.save(); q.translate(x, y); q.rotate(a); q.scale(s, s); f(q); q.restore(); };
  /* 一瓣：底窄、肩寬、尖收，中間一道筋。長 1，朝上 */
  const petal = (q, a, len, w, c1, c2) => at(q, 0, 0, a, len, q => { const go = (k, m) => { q.beginPath(); q.moveTo(0, -.12); q.bezierCurveTo(-w * 1.5 * k, -.42, -w * 1.15 * k, -.86 * m, 0, -m); q.bezierCurveTo(w * 1.15 * k, -.86 * m, w * 1.5 * k, -.42, 0, -.12); q.fill(); }; q.fillStyle = C.line; go(1.22, 1.07); q.fillStyle = c1; go(1, 1); if(c2){ q.fillStyle = c2; go(.42, .80); } });
  /* 棕葉花：兩層尖瓣像扇子攤開，裡面一顆花苞。高 1，尖朝上。瓣要一片一片分得開，只畫一圈波浪的邊看起來像荷包蛋 */
  const palm = (q, x, y, a, s, L) => at(q, x, y, a, s, q => { q.translate(0, .20);
    for(const i of [5, 4, 3, 2, 1, 0]) for(const d of i ? [-1, 1] : [1]) petal(q, d * i * .50, .70 - i * .052, .155, i % 2 ? L[1] : L[0], i % 2 ? L[0] : L[2]);
    for(const i of [3, 2, 1, 0]) for(const d of i ? [-1, 1] : [1]) petal(q, d * i * .52, .43 - i * .035, .20, i % 2 ? L[2] : L[3], i % 2 ? L[3] : L[1]);
    q.fillStyle = C.line; q.beginPath(); q.ellipse(0, -.06, .135, .165, 0, 0, TAU); q.fill(); q.fillStyle = L[2]; q.beginPath(); q.ellipse(0, -.06, .10, .13, 0, 0, TAU); q.fill(); q.fillStyle = L[0]; q.beginPath(); q.ellipse(0, -.04, .05, .075, 0, 0, TAU); q.fill(); });
  const rose = (q, x, y, r, n, L) => at(q, x, y, 0, r, q => { const w = 1.05 / n; for(let i = 0; i < n; i++) petal(q, i / n * TAU, 1, w, L[0], L[1]); if(r > .2) for(let i = 0; i < n; i++) petal(q, (i + .5) / n * TAU, .62, w * 1.15, L[1], L[2]);
    for(const [k, col] of [[.36, C.line], [.29, L[2]], [.13, L[3]]]){ q.fillStyle = col; q.beginPath(); q.arc(0, 0, k, 0, TAU); q.fill(); } });
  const leaf = (q, x, y, a, s, c1, c2) => at(q, x, y, a, s, q => { q.fillStyle = C.line; q.beginPath(); q.moveTo(-.04, 0); q.bezierCurveTo(.25, -.27, .7, -.25, 1.05, .02); q.bezierCurveTo(.7, .10, .3, .17, -.04, 0); q.fill();
    q.fillStyle = c1; q.beginPath(); q.moveTo(0, 0); q.bezierCurveTo(.26, -.22, .68, -.20, 1, .02); q.quadraticCurveTo(.5, -.06, 0, 0); q.fill(); q.fillStyle = c2; q.beginPath(); q.moveTo(0, 0); q.quadraticCurveTo(.5, -.06, 1, .02); q.bezierCurveTo(.68, .07, .3, .12, 0, 0); q.fill(); });
  const vine = (q, w, col, f) => { q.beginPath(); f(q); q.strokeStyle = C.line; q.lineWidth = w * 2.1; q.stroke(); q.strokeStyle = col; q.lineWidth = w; q.stroke(); };
  const star = (q, x, y, r, a, b) => { q.fillStyle = a; q.beginPath(); for(let i = 0; i < 6; i++){ const t = i / 6 * TAU; q.moveTo(x + Math.cos(t) * r * .62 + r * .36, y + Math.sin(t) * r * .62); q.arc(x + Math.cos(t) * r * .62, y + Math.sin(t) * r * .62, r * .36, 0, TAU); } q.fill(); q.fillStyle = b; q.beginPath(); q.arc(x, y, r * .34, 0, TAU); q.fill(); };
  const band = (a, b, col) => { g.fillStyle = col; g.fillRect(a, a, 20, b - a); };

  /* ---- 地子：一格捲草，左右上下鏡射著鋪就是滿地的藤 ---- */
  const T = 1.18, tp = Math.round(T * k), one = cv(tp), o = one.getContext("2d"); o.scale(tp / T, tp / T); o.lineCap = o.lineJoin = "round";
  { const z = T; vine(o, .026, C.sand, q => { q.moveTo(0, 0); q.bezierCurveTo(z * .10, z * .52, z * .42, z * .92, z * .74, z * .70); q.bezierCurveTo(z * .98, z * .50, z * .70, z * .22, z * .50, z * .40); q.bezierCurveTo(z * .40, z * .52, z * .56, z * .62, z * .62, z * .53);
      q.moveTo(z * .16, z * .50); q.bezierCurveTo(z * .02, z * .66, z * .08, z * .90, z * .26, z); q.moveTo(z * .84, z * .60); q.quadraticCurveTo(z * .98, z * .76, z, z); q.moveTo(z * .66, z * .26); q.bezierCurveTo(z * .72, z * .08, z * .86, z * .02, z, z * .12); });
    for(const [x, y, a, s, p, w] of [[.10, .30, 1.2, .20, C.sage, C.sky], [.30, .74, .3, .22, C.sky, C.sage], [.84, .42, -1.9, .20, C.sage, C.sand], [.52, .32, 3.4, .17, C.sky, C.sage], [.09, .74, 2.5, .17, C.sage, C.sky], [.93, .80, .7, .16, C.sky, C.sage], [.78, .12, -.7, .17, C.sage, C.sand]]) leaf(o, x * z, y * z, a, s * z * .9, p, w);
    rose(o, z * .58, z * .52, .15, 7, [C.ivory, C.rose, C.gold, C.wine]); star(o, z * .30, z * .16, .066, C.rose, C.ivory); star(o, z * .44, z * .84, .07, C.gold, C.wine); star(o, z * .90, z * .28, .06, C.ivory, C.madder); star(o, z * .16, z * .92, .055, C.sky, C.ivory); star(o, z * .74, z * .90, .058, C.rose, C.ivory);
    rose(o, 0, 0, .21, 8, [C.sky, C.ivory, C.rose, C.wine]); palm(o, z, z * 1.02, 0, .50, [C.rose, C.ivory, C.indigo, C.gold]); rose(o, z, 0, .12, 6, [C.gold, C.ivory, C.wine, C.ivory]); rose(o, 0, z, .12, 6, [C.rose, C.ivory, C.gold, C.wine]); }
  const four = cv(tp * 2), f4 = four.getContext("2d"); for(const [x, y] of [[1, 1], [-1, 1], [1, -1], [-1, -1]]){ f4.setTransform(x, 0, 0, y, x < 0 ? tp * 2 : 0, y < 0 ? tp * 2 : 0); f4.drawImage(one, 0, 0); }
  const vines = g.createPattern(four, "repeat"); vines.setTransform(new DOMMatrix([T / tp, 0, 0, T / tp, HALF, HALF]));      /* 從毯子正中央開始鋪，鏡射過去接得起來 */
  const ground = (path, col, a) => { g.fillStyle = col; g.fill(path); g.globalAlpha = a || 1; g.fillStyle = vines; g.fill(path); g.globalAlpha = 1; }, edge = (p, w) => { for(const [m, col] of [[1, C.line], [.66, C.ivory], [.22, C.gold]]){ g.strokeStyle = col; g.lineWidth = w * m; g.stroke(p); } };
  const box = (d) => { const p = new Path2D(); p.rect(d, d, 20, 20); return p; };
  g.fillStyle = C.ivory; g.fillRect(E0, E0, 20, 20); ground(box(E4), C.madder);
  /* 雲肩：角上一塊靛藍，邊是一串往外鼓的弧 */
  { const p = new Path2D(), q = E4 - .02, n = 6; p.moveTo(q, q); const R = 3.35, pt = i => { const a = i / n * TAU / 4, r = R * (1 - .16 * Math.sin(a * 2)); return [q + Math.cos(a) * r, q + Math.sin(a) * r]; }; p.lineTo(...pt(0)); for(let i = 0; i < n; i++){ const [x0, y0] = pt(i), [x1, y1] = pt(i + 1), m = (i + .5) / n * TAU / 4, b = .34; p.quadraticCurveTo((x0 + x1) / 2 + Math.cos(m) * b, (y0 + y1) / 2 + Math.sin(m) * b, x1, y1); } p.closePath(); ground(p, C.indigo, .92); edge(p, .13); }
  /* 團花：大半被桌子蓋著，鏡頭壓低才看得到 */
  const lobes = (R, n) => { const p = new Path2D(); for(let i = 0; i <= n; i++){ const a = i / n * TAU, m = (i - .5) / n * TAU, x = HALF + Math.cos(a) * R, y = HALF + Math.sin(a) * R; if(!i) p.moveTo(x, y); else p.quadraticCurveTo(HALF + Math.cos(m) * R * 1.13, HALF + Math.sin(m) * R * 1.13, x, y); } p.closePath(); return p; };
  for(const [R, n, col] of [[3.5, 16, C.indigo], [2.35, 16, C.wine], [1.25, 8, C.night]]){ const p = lobes(R, n); ground(p, col, .9); edge(p, .12); } rose(g, HALF, HALF, .7, 12, [C.ivory, C.rose, C.gold, C.wine]);

  /* ---- 四邊：只畫上面這一條，後面沿對角線翻過去 ---- */
  g.fillStyle = C.line; g.fillRect(E0 + .03, E0 + .03, 20, E4 - E0); band(E1, E2, C.sand); band(E2, E3, C.indigo); band(E3, E4, C.wine);
  { const y = (E1 + E2) / 2, n = 28, st = (HALF - y) / n; for(let i = 0; i <= n; i++){ const x = y + i * st; if(i % 2) rose(g, x, y, .10, 6, [C.wine, C.ivory, C.gold, C.wine]); else { leaf(g, x - .10, y + .03, -.45, .22, C.indigo, C.sky); star(g, x + .10, y - .05, .036, C.madder, C.ivory); } } }
  { const y = (E3 + E4) / 2, n = 24, st = (HALF - y) / n; for(let i = 0; i <= n; i++){ const x = y + i * st; if(i % 2) leaf(g, x - .11, y - .02, .35, .24, C.sage, C.sand); else rose(g, x, y, .095, 6, [C.ivory, C.sky, C.gold, C.wine]); } }
  { const y = (E2 + E3) / 2, n = 7, st = (HALF - y) / n, X = i => y + i * st;
    vine(g, .030, C.sand, q => { for(let i = 0; i < n; i++){ const d = i % 2 ? 1 : -1, x = X(i); q.moveTo(x, y); q.bezierCurveTo(x + st * .30, y + d * .80, x + st * .70, y + d * .30, X(i + 1), y); q.moveTo(x + st * .28, y + d * .36); q.bezierCurveTo(x + st * .50, y + d * .60, x + st * .84, y + d * .54, x + st * .70, y + d * .34); q.moveTo(x + st * .76, y + d * .24); q.bezierCurveTo(x + st * .50, y + d * .02, x + st * .22, y - d * .42, x + st * .56, y - d * .44); q.moveTo(x + st * .907, y + d * .095); q.bezierCurveTo(x + st * .74, y - d * .08, x + st * .70, y - d * .36, x + st * .84, y - d * .48); } });
    for(let i = 0; i < n; i++){ const d = i % 2 ? 1 : -1, x = X(i); leaf(g, x + st * .30, y + d * .40, d * -.4, .34, C.sage, C.sky); leaf(g, x + st * .78, y + d * .10, d * -1.25, .30, C.sky, C.sage); leaf(g, x + st * .48, y - d * .06, Math.PI + d * .9, .30, C.gold, C.sage); leaf(g, x + st * .36, y - d * .34, d * .4, .26, C.rose, C.wine); leaf(g, x + st * .12, y - d * .50, d * -.3, .24, C.sage, C.sand); leaf(g, x + st * .75, y - d * .22, d * .1, .24, C.sage, C.sky);
      rose(g, x + st * .70, y + d * .34, .10, 7, [C.rose, C.ivory, C.gold, C.wine]); rose(g, x + st * .56, y - d * .43, .085, 6, [C.sand, C.rose, C.gold, C.wine]); star(g, x + st * .24, y - d * .20, .05, C.gold, C.wine); star(g, x + st * .84, y - d * .48, .052, C.sky, C.ivory); star(g, x + st * .12, y + d * .48, .05, C.rose, C.ivory); star(g, x + st * .92, y + d * .50, .045, C.gold, C.madder); star(g, x + st * .44, y + d * .16, .045, C.sand, C.wine); }
    for(let i = 1; i <= n; i++) if(i % 2) palm(g, X(i), y + (i % 4 === 1 ? .02 : -.02), i % 4 === 1 ? Math.PI : 0, 1.04, i % 4 === 1 ? [C.madder, C.sand, C.rose, C.indigo] : [C.rose, C.wine, C.sand, C.gold]); else rose(g, X(i), y, .34, 10, [C.sand, C.madder, C.gold, C.wine]);
    rose(g, y, y, .44, 12, [C.sand, C.madder, C.gold, C.wine]); }
  /* 每一條邊的交界：深線夾一條細的象牙線 */
  for(const [d, w, col] of [[E1, .05, C.line], [E2, .075, C.line], [E2, .028, C.ivory], [E3, .075, C.line], [E3, .028, C.ivory], [E4, .075, C.line], [E4, .028, C.ivory]]){ g.fillStyle = col; g.fillRect(d - w / 2, d - w / 2, 20, w); }

  /* ---- 舊與毛 ---- 只染在有布的地方。雜點是亂的、沒有方向也沒有間距，縮小了就平均掉 */
  g.globalCompositeOperation = "source-atop";
  const grit = cv(256), q = grit.getContext("2d"), im = q.createImageData(256, 256), d = im.data; let was = .5; for(let i = 0; i < 65536; i++){ was = was * .35 + rnd() * .65; const v = was - .5; d[i * 4] = d[i * 4 + 1] = d[i * 4 + 2] = v > 0 ? 240 : 8; d[i * 4 + 3] = Math.abs(v) * (v > 0 ? 95 : 190); } q.putImageData(im, 0, 0);
  const wear = cv(128), w = wear.getContext("2d"), wm = w.createImageData(128, 128); noiseField(128, 5, 4, 77).forEach((v, i) => { wm.data[i * 4] = wm.data[i * 4 + 1] = wm.data[i * 4 + 2] = v > .5 ? 226 : 10; wm.data[i * 4 + 3] = Math.abs(v - .5) * (v > .5 ? 120 : 250); }); w.putImageData(wm, 0, 0);
  g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = g.createPattern(grit, "repeat"); g.fillRect(0, 0, N, N); g.drawImage(wear, 0, 0, N, N); g.setTransform(k, 0, 0, k, 0, 0);
  g.globalCompositeOperation = "source-over";
  /* ---- 流蘇 ---- 經線一小束一小束打結，垂下來長短不齊、往旁邊歪；底下先鋪一層影子，才像躺在木地板上，不是印在上面 */
  { const s = g.createLinearGradient(0, E0 - .16, 0, E0); s.addColorStop(0, "rgba(0,0,0,0)"); s.addColorStop(1, "rgba(0,0,0,.62)"); g.fillStyle = s; g.fillRect(E0 - .02, E0 - .16, 20, .16); }
  const strand = []; for(let x = E0 + .02; x < HALF + .1; x += .050 + rnd() * .014){ const lean = (rnd() - .5) * .07, len = .25 + rnd() * .09, open = .006 + rnd() * .008; for(let i = 0; i < 4; i++) strand.push([x + (i - 1.5) * .011, x + lean * .4, x + lean + (i - 1.5) * open + (rnd() - .5) * .014, E0 - len + (rnd() - .5) * .06, rnd()]); }
  const hang = (dx, dy, col, lw, pick) => { g.strokeStyle = col; g.lineWidth = lw; g.beginPath(); for(const [a, m, b, y, r] of strand){ if(!pick(r)) continue; g.moveTo(a + dx, E0 + .02 + dy); g.quadraticCurveTo(m + dx, E0 - .10 + dy, m + dx, E0 - .12 + dy); g.quadraticCurveTo(m + dx, (E0 + y) / 2 + dy, b + dx, y + dy); } g.stroke(); };
  hang(.018, .014, "rgba(0,0,0,.45)", .020, () => true); hang(0, 0, "#7d6f54", .0135, r => r < .5); hang(0, 0, "#a39473", .0115, r => r >= .5);
  g.fillStyle = "#a89974"; g.fillRect(E0, E0, 20, .030);
  /* 沿對角線翻過去：另一條邊、另一半地子跟這一半是同一套 */
  g.save(); g.beginPath(); g.moveTo(0, 0); g.lineTo(0, HALF); g.lineTo(HALF, HALF); g.closePath(); g.clip(); g.globalCompositeOperation = "copy"; g.transform(0, 1, 1, 0, 0, 0); g.drawImage(c, 0, 0, HALF, HALF); g.restore();
  return c;
}
/* 把房間裡那塊換掉。毛：桌布那張絨的法線圖借來用（nap），毛有方向，燈從旁邊來才看得出一根一根；沒給就平的 */
export function squareRug(room, o){
  const m = room.children.find(x => x.isMesh && x.geometry.type === "PlaneGeometry" && x.geometry.parameters.height === 14.25); if(!m) return; o = o || {};
  const t = new THREE.CanvasTexture(rugArt(o.low ? 1024 : 1536)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = m.material.map.anisotropy; t.flipY = false; t.wrapS = t.wrapT = THREE.MirroredRepeatWrapping; t.repeat.set(2, 2);
  m.material.dispose(); m.material = new THREE.MeshStandardMaterial({map:t, transparent:true, roughness:1, metalness:0}); m.geometry.dispose(); m.geometry = new THREE.PlaneGeometry(HALF * 2, HALF * 2);
  if(o.nap){ const n = o.nap.clone(); n.repeat.set(9, 9); m.material.normalMap = n; m.material.normalScale.set(.8, .8); }
  return m;
}
