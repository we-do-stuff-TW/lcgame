/* 書房牆上那張價目表（wait_b.js 用）：打幾圈、底台多少，全部用毛筆直寫在一張紙上，這一桌選的用紅筆圈起來。
   要改就走到牆邊，按哪一個就改圈哪一個。最下面那排算給你看的小字，遠遠看只是一條灰，走近了才寫上去。遠遠看只要看得懂紅圈裡的字，所以數字寫成「底一百　台二十」一格一個字，寫成 100／20 在這個距離糊成一點。 */
import { THREE, reduced } from "./show_kit.js";
import { V, SERIF } from "./room_set.js";

const W = 4.7, H = 5.0, PX = 210, INK = "#1f1a16", RED = "#b3221a", D = "零一二三四五六七八九";
/* 160 → 一百六，200 → 兩百，20 → 二十：照唸的寫，不照帳單寫 */
export const zh = n => { n = Math.round(n); if(n < 10) return D[n]; if(n < 100) return (n < 20 ? "" : D[n / 10 | 0]) + "十" + (n % 10 ? D[n % 10] : ""); if(n < 1000){ const a = n / 100 | 0, b = n % 100; return (a === 2 ? "兩" : D[a]) + "百" + (!b ? "" : b % 10 ? (b < 10 ? "零" + D[b] : D[b / 10 | 0] + "十" + D[b % 10]) : D[b / 10]); } return String(n); };
const say = t => t.replace(/\d+/g, n => zh(+n)).replace(/ /g, "");

export function sheet(K, R, at, yaw){
  const g = R.add(new THREE.Group()), geo = R.own(new THREE.PlaneGeometry(W, H, 10, 10)), p = geo.attributes.position; g.position.copy(at); g.rotation.y = yaw;
  /* 只有上面兩角釘住，下緣自己翹起來一點 */
  for(let i = 0; i < p.count; i++){ const x = p.getX(i) / W * 2, y = .5 - p.getY(i) / H; p.setZ(i, .03 + .20 * Math.pow(Math.max(0, y - .35), 2) * (1 + .9 * x * x)); } geo.computeVertexNormals();
  const tex = R.tex(W * PX, H * PX), m = new THREE.Mesh(geo, R.own(new THREE.MeshStandardMaterial({map:tex, roughness:.94, emissive:0xffffff, emissiveMap:tex, emissiveIntensity:.16}))); m.receiveShadow = true; g.add(m);
  const dark = R.tex(128, 128, (c, w, h) => { const q = c.createImageData(w, h); for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const e = Math.min(x, w - 1 - x, y, h - 1 - y) / 15; q.data[(y * w + x) * 4 + 3] = 150 * Math.min(1, e) ** 2; } c.putImageData(q, 0, 0); }), sh = new THREE.Mesh(R.own(new THREE.PlaneGeometry(W * 1.12, H * 1.1)), R.own(new THREE.MeshBasicMaterial({map:dark, transparent:true, depthWrite:false}))); sh.position.set(.04, -.13, .012); g.add(sh);
  const pin = R.own(new THREE.SphereGeometry(.075, 14, 10)); for(const s of [-1, 1]){ const b = new THREE.Mesh(pin, R.S.brass); b.position.set(s * (W / 2 - .2), H / 2 - .2, .06); b.scale.z = .6; g.add(b); }

  /* 每一格在紙上的哪裡（左上角算，單位跟房間一樣）。兩排各三格，從右邊寫到左邊 */
  const cell = (j, i) => { const w = (W - .5) / 3; return {x:W - .25 - w * (i + .5), y:j ? 2.93 : 1.13, w, h:j ? 2.06 : 1.46}; };
  const col = (c, t, x, y, z) => { c.font = `700 ${z * PX}px ${SERIF}`; [...t].forEach((k, n, l) => c.fillText(k, x * PX, (y + (n - (l.length - 1) / 2) * z * 1.04) * PX)); };
  /* 紅圈：一筆畫的，頭尾沒有剛好接在一起 */
  const ring = (c, q, seed, k) => { if(k <= 0) return; const r = n => Math.sin(seed * 12.9898 + n * 78.233) * .5; c.save(); c.translate(q.x * PX, q.y * PX); c.rotate(r(1) * .10); c.strokeStyle = RED; c.lineWidth = .058 * PX; c.lineCap = "round"; c.lineJoin = "round"; c.globalAlpha = .92; c.beginPath(); const N = 72, a = -1.9 + r(2) * .4, all = Math.PI * 2 + .42; for(let i = 0; i <= N * k; i++){ const t = i / N, u = a - t * all, f = 1 + .05 * (t - .5) + .012 * Math.sin(t * 17 + seed); const x = Math.cos(u), y = Math.sin(u), n = v => Math.sign(v) * Math.sqrt(Math.abs(v)) /* 有點方的圈：橢圓的話四個角會從字上面畫過去 */; c[i ? "lineTo" : "moveTo"](n(x) * q.w * .5 * f * PX, n(y) * q.h * .52 * f * PX); } c.stroke(); c.restore(); };
  let rule = null, key = "", close = false;
  const draw = k => tex.redraw((c, w, h) => {
    c.fillStyle = "#e9dcb8"; c.fillRect(0, 0, w, h); const e = c.createLinearGradient(0, 0, 0, h); e.addColorStop(0, "rgba(255,248,222,.5)"); e.addColorStop(1, "rgba(150,112,58,.20)"); c.fillStyle = e; c.fillRect(0, 0, w, h);      /* 紙舊了，下面吃灰比較深 */
    for(let i = 0; i < 260; i++){ const a = Math.sin(i * 12.99) * 43758.5, b = Math.sin(i * 78.2) * 12543.1, x = (a - Math.floor(a)) * w, y = (b - Math.floor(b)) * h; c.fillStyle = i % 3 ? "rgba(120,86,40,.10)" : "rgba(255,252,238,.35)"; c.fillRect(x, y, 6 + (i * 7) % 26, 1.2); }
    c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = INK;
    rule.picks.forEach(([, , l], j) => l.forEach(([v, t, on], i) => { const q = cell(j, i), a = t.match(/^底 (\d+) 台 (\d+)$/); c.fillStyle = INK; if(a){ col(c, "底" + zh(+a[1]), q.x + .285, q.y, .55); col(c, "台" + zh(+a[2]), q.x - .285, q.y, .55); } else col(c, say(t), q.x, q.y, .62); if(on) ring(c, q, j * 3 + i + 1, k); }));
    if(close) c.fillStyle = "#4a3d2c", c.font = `600 ${.205 * PX}px ${SERIF}`, c.fillText(rule.sums.map(([a, b]) => say(a) + "　" + say(b)).join("　　"), w / 2, 4.5 * PX, w * .92);
  });
  return {g, W, H, cell,
    /* 有改到才重畫；重新圈的那一筆畫一下 */
    show(q){ const x = JSON.stringify([q.picks.map(a => a[2]), q.sums]); if(x === key) return false; const first = !key; key = x; rule = q; if(first || reduced) draw(1); else R.run("ring", 300, (_, k) => draw(k), null); return true; },
    redo(){ if(rule) draw(1); },
    near(on){ if(close !== on){ close = on; if(rule) draw(1); } },
    /* 第 j 排第 i 格在畫面上的框 */
    box:(j, i) => { const q = cell(j, i), x = q.x - W / 2, y = H / 2 - q.y; return R.rect(g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [x + a * q.w / 2, y + b * q.h / 2, .04])); },
    pts:() => { g.updateMatrixWorld(true); return [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => V(a * W / 2, b * H / 2, .05).applyMatrix4(g.matrixWorld)); }};
}
