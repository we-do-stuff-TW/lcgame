/* 麻將桌底下的地毯。11 那塊是長方形的（19×14.25），圓桌只從一面看，沒事；麻將抓到哪個風就坐哪，房間會跟著轉，
   有一半的座位看到的是短邊：椅子踩在地毯外面，桌角露出幾個灰三角（那塊的織紋連沒有布的地方都蓋上去了）。
   這一塊是正方的，花色照抄 11 的，四面一模一樣，坐哪裡看都對。11 那塊不動。 */
import * as THREE from "three";
import { noiseField } from "./stage11.js";
const N = 2048, P = 46, K = .75, madder = "#7a2e26", indigo = "#24304d", ivory = "#d9cbb0", gold = "#b58a3c", deep = "#4d1c18", TAU = Math.PI * 2;

function draw(){
  const c = document.createElement("canvas"); c.width = c.height = N * K; const g = c.getContext("2d"); g.scale(K, K);
  const box = (d, col) => { g.fillStyle = col; g.fillRect(d, d, N - 2 * d, N - 2 * d); }, four = f => { for(let i = 0; i < 4; i++){ g.save(); g.translate(N / 2, N / 2); g.rotate(i * TAU / 4); g.translate(-N / 2, -N / 2); f(); g.restore(); } };
  /* 流蘇：四邊都有，長短不齊 */
  g.strokeStyle = ivory; g.lineWidth = 2.2; g.lineCap = "round"; four(() => { for(let x = P + 4; x < N - P; x += 7){ g.beginPath(); g.moveTo(x, P); g.lineTo(x + Math.sin(x) * 3, 6 + Math.sin(x * .37) * 5); g.stroke(); } });
  box(P, ivory); box(P + 30, indigo);
  /* 花邊：一邊十一朵，角落那朵剛好在兩邊的交點，轉過去接得起來 */
  const flower = (x, y, r) => { g.fillStyle = ivory; for(let k = 0; k < 8; k++){ const a = k / 8 * TAU; g.beginPath(); g.arc(x + Math.cos(a) * r * .6, y + Math.sin(a) * r * .6, r * .42, 0, TAU); g.fill(); } g.fillStyle = gold; g.beginPath(); g.arc(x, y, r * .3, 0, TAU); g.fill(); };
  const e = P + 105, gap = (N - 2 * e) / 11; four(() => { for(let i = 0; i < 11; i++) flower(e + i * gap, e, 34); });
  box(P + 180, ivory); box(P + 200, madder);
  /* 四個角的雲肩 */
  const o = P + 200, lobe = (n, col) => { g.fillStyle = col; g.beginPath(); g.moveTo(o, o); g.lineTo(o + n, o); g.quadraticCurveTo(o + n * .62, o + n * .29, o + n * .48, o + n * .48); g.quadraticCurveTo(o + n * .29, o + n * .62, o, o + n); g.closePath(); g.fill(); };
  four(() => { lobe(420, indigo); lobe(330, ivory); lobe(280, indigo); });
  /* 中間的大花：桌子蓋著，鏡頭壓低才看得到 */
  const star = (r, n, col) => { g.fillStyle = col; g.beginPath(); for(let k = 0; k < n * 2; k++){ const a = k / (n * 2) * TAU, q = r * (k % 2 ? .86 : 1); g.lineTo(N / 2 + Math.cos(a) * q, N / 2 + Math.sin(a) * q); } g.closePath(); g.fill(); };
  star(500, 12, ivory); star(465, 12, indigo); star(375, 12, ivory); star(340, 12, madder); star(238, 8, indigo); star(200, 8, gold); star(120, 8, deep); star(75, 8, ivory);
  four(() => { g.fillStyle = indigo; g.beginPath(); g.moveTo(N / 2, o); g.lineTo(N / 2 + 70, o + 130); g.lineTo(N / 2 - 70, o + 130); g.closePath(); g.fill(); });
  g.fillStyle = "rgba(217,203,176,.55)"; const n = 12, st = (N - 2 * (P + 330)) / n;
  for(let i = 0; i <= n; i++) for(let j = 0; j <= n; j++){ const x = P + 330 + i * st, y = P + 330 + j * st, u = Math.min(x, N - x) - o, v = Math.min(y, N - y) - o; if(Math.hypot(x - N / 2, y - N / 2) < 560 || u + v < 430) continue; g.beginPath(); g.arc(x, y, 6, 0, TAU); g.fill(); g.fillRect(x - 16, y - 1.5, 32, 3); g.fillRect(x - 1.5, y - 16, 3, 32); }
  /* 織紋、深淺：只染在有布的地方 */
  g.globalCompositeOperation = "source-atop";
  for(let i = 0; i < N; i += 3){ const d = i % 6 === 0; g.fillStyle = d ? "rgba(0,0,0,.14)" : "rgba(255,255,255,.077)"; g.fillRect(0, i, N, 1.5); g.fillStyle = d ? "rgba(0,0,0,.084)" : "rgba(255,255,255,.049)"; g.fillRect(i, 0, 1.2, N); }
  const f = noiseField(128, 6, 3, 77), m = document.createElement("canvas"); m.width = m.height = 128; const q = m.getContext("2d"), im = q.createImageData(128, 128); f.forEach((v, i) => { im.data[i * 4 + 3] = Math.abs(v - .5) * (v > .5 ? 70 : 150); im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = v > .5 ? 255 : 0; }); q.putImageData(im, 0, 0);
  g.drawImage(m, 0, 0, N, N); return c;
}
/* 把房間裡那塊換掉：留著原本的材質（絨、織紋的凹凸），只換形狀和花色 */
export function squareRug(room){
  const o = room.children.find(x => x.isMesh && x.geometry.type === "PlaneGeometry" && x.geometry.parameters.height === 14.25); if(!o) return;
  const was = o.material.map, t = new THREE.CanvasTexture(draw()); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = was.anisotropy; was.dispose(); o.material.map = t; o.geometry.dispose(); o.geometry = new THREE.PlaneGeometry(19, 19);
}
