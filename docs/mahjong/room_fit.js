/* 等待畫面（room_scene.js）的一把尺：桌上的字放哪裡才不會碰到旁邊的東西，燈罩被畫面切到怎麼辦。
   字的規矩只有一條：離桌布邊的金線、牌牆和散牌、立著的牌、人（手和身體）、別的字，至少 GAP 個點。放不下先挪（往桌子裡面、往空的地方），挪不開才縮，最小 LEAST 個點；縮到底還是放不下，才把名字截短。
   只有直拿那一排名字反過來（stay）：三個人肩並肩，字一挪開就像是隔壁那位的，所以先縮、不挪。
   直拿、橫拿、電腦的鏡頭都不一樣，世界座標裡的「旁邊」換一個角度就不是旁邊了，所以一律在畫面上量：東西投影成一塊多邊形，字是一個長方形，找離想放的地方最近、誰都不碰的那一點，再換回桌布上的位置。
   以前是寫死座標慢慢調，只有寫的人看過的那幾個尺寸是對的。 */
import { THREE, U } from "./show_kit.js";
import { V, Q } from "./room_set.js";

export const GAP = 4 /* 至少留幾個點 */, LEAST = 12 /* 字再小就讀不到了 */, HIGH = 1.68 * U /* 牌牆多高 */, DEEP = .7 /* 牌牆從中線往兩邊多厚（牌的單位）：牌半高 .67，多出來的 .03 是手疊的，每一墩進出差一點 */;
/* 印在桌布上的字故意壓扁一點，才看得出是躺著的：k＝壓成幾成。字小的時候不壓，不然 12 點的字看起來只有 10 點高 */
export const lying = (k, px) => Math.min(1, Math.max(k, LEAST / px));
const lim = (a, x, b) => Math.max(a, Math.min(b, x));
const UP = .47, LOW = .48;      /* 字的墨從這一行的中線往上、往下各佔幾個字高：中文字是這樣 */
/* 英文「g」「y」的尾巴伸到中線下 .65，所以每塊字印的時候量它自己的。g 的字型、基線要先設好，F＝字型幾個點，L＝每一行的字，base＝至少算多高（給 [0, 0] 就是真的有墨的地方：全是英文的名字比中文字矮一截） */
export const inked = (g, F, L, base = [UP, LOW]) => L.map(t => g.measureText(t)).reduce((a, m) => [Math.max(a[0], m.actualBoundingBoxAscent / F), Math.max(a[1], m.actualBoundingBoxDescent / F)], base);

/* ---- 畫面上的多邊形 ---- P 一圈凸的點，N 每條邊朝外的方向和它有多遠 */
const turn = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
const half = L => { const s = []; for(const p of L){ while(s.length > 1 && turn(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop(); s.push(p); } s.pop(); return s; };
const poly = pts => {
  const L = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]), P = half(L).concat(half(L.reverse())), x = P.map(p => p[0]), y = P.map(p => p[1]);
  return {P, N:P.map((a, i) => { const b = P[(i + 1) % P.length], nx = b[1] - a[1], ny = a[0] - b[0], l = Math.hypot(nx, ny) || 1; return [nx / l, ny / l, (nx * a[0] + ny * a[1]) / l]; }), x0:Math.min(...x), x1:Math.max(...x), y0:Math.min(...y), y1:Math.max(...y)};
};
/* 字是一個長方形，高度定了（y0～y1、半個寬 a），只剩左右可以挪：
   wall＝離那一塊不到 gap 點的左右範圍（字的中心），一段；整段都不擋就是 null。長方形跟凸多邊形隔多遠，是每條邊的方向各量一次、縫最大的那個說了算，每一個方向都是「往右一點就多（少）多少」，所以算得出界線，不用一點一點試
   room＝整個待在那一塊裡面、離邊至少 gap 的左右範圍
   剛好等於 gap 也算夠（HAIR）：字高是照「剛好塞得下」算出來的，小數尾巴差一點點就說碰到的話，字會為了 0.0001 個點被推到旁邊那個人面前去 */
const HAIR = .01;
const wall = (s, a, y0, y1, gap) => {
  gap -= HAIR; if(s.y0 - y1 >= gap || y0 - s.y1 >= gap) return null; let lo = s.x0 - a - gap, hi = s.x1 + a + gap;
  for(const [x, y, d] of s.N){ const c = gap + d - y * (y > 0 ? y0 : y1) + Math.abs(x) * a; if(Math.abs(x) < 1e-6){ if(c <= 0) return null; } else if(x > 0) hi = Math.min(hi, c / x); else lo = Math.max(lo, c / x); } return lo < hi ? [lo, hi] : null;
};
const room = (s, a, y0, y1, gap) => { gap -= HAIR; let lo = -1e9, hi = 1e9; for(const [x, y, d] of s.N){ const c = d - gap - y * (y > 0 ? y1 : y0) - Math.abs(x) * a; if(Math.abs(x) < 1e-6){ if(c < 0) return null; } else if(x > 0) hi = Math.min(hi, c / x); else lo = Math.max(lo, c / x); } return lo <= hi ? [lo, hi] : null; };

/* ---- 坐在桌邊的人 ---- 十八個人坐在椅子上一個一個量的，取最突出來的（座位自己的座標：x 左右、y 離桌面、z 離桌心）。手擱在桌沿，最裡面到 5.36；頭是一顆球，往桌子這邊探到 5.4，帽簷轉到旁邊的時候左右各 1.6。
   每一塊是幾圈點 [離桌面多高, [左右各多遠, 離桌心多遠], …] */
const HANDS = [[0, [.9, 5.36], [1.15, 5.7], [1.1, 6.4]], [.9, [.9, 5.5], [1.2, 5.8], [1.1, 6.4]]], HEAD = [[1.2, [.8, 5.65], [.8, 7]], [2, [.5, 5.42], [1.15, 5.7], [1.62, 6.4], [1.15, 7.4]], [2.7, [.5, 5.42], [1.15, 5.7], [1.6, 6.4], [1.15, 7.4]], [4.2, [.7, 6], [.7, 7.2]]];

/* ---- 站到那個機位量一下，量完站回來 ---- 不會畫出來，也不會驚動跟著鏡頭走的東西 */
export const from = (cam, p, asp, f) => { const a = cam.position.clone(), q = cam.quaternion.clone(), v = cam.fov, s = cam.aspect, put = () => { cam.updateProjectionMatrix(); cam.updateMatrixWorld(); }; cam.position.copy(p.eye); cam.quaternion.setFromEuler(new THREE.Euler(-p.el, p.yaw || 0, 0, "YXZ")); cam.fov = p.fov; cam.aspect = asp; put(); f(); cam.position.copy(a); cam.quaternion.copy(q); cam.fov = v; cam.aspect = s; put(); };

/* R＝room_set.js 的 real()。下面每一個都照「現在這個鏡頭」量，要先站好 */
export function fitter(R){
  const F = {}, at = (r, dx, x, y, z) => { const c = Math.cos(r * Q), s = Math.sin(r * Q); return V(x * c + z * s + (dx || 0), y, -x * s + z * c); };
  F.poly = L => poly(L.map(v => R.px(v)));
  F.rect = b => poly([[b[0], b[1]], [b[2], b[1]], [b[2], b[3]], [b[0], b[3]]]);
  /* 第 r 家座位座標裡的一個箱子。dx＝整個往旁邊挪多少（直拿時三家排在對面） */
  F.box = (r, x, y, z, dx) => F.poly(x.flatMap(a => y.flatMap(b => z.map(c => at(r, dx, a, b, c)))));
  /* 桌布：金線裡面那一塊（table_set.js 的銅線，內緣到 15.244、圓角 1.444） */
  F.felt = () => { const A = 15.244 * U, C = 1.444 * U, L = []; for(let k = 0; k < 4; k++) for(let i = 0; i <= 4; i++){ const a = (k + i / 4) * Q; L.push(V(Math.cos(a) * C + (k === 0 || k === 3 ? 1 : -1) * (A - C), .016, Math.sin(a) * C + (k < 2 ? 1 : -1) * (A - C))); } return F.poly(L); };
  /* 第 r 家那面牌牆，中線離桌心 out（牌的單位）。shut＝推進去合成一圈了：整排順著自己的方向挪過去一截，一頭伸到 10、另一頭縮到 8.44（room_tiles.js 的 slot） */
  F.wall = (r, out, shut) => F.box(r, (shut ? [-8.44, 10] : [-9.24, 9.24]).map(x => x * U), [0, HIGH], [(out - DEEP) * U, (out + DEEP) * U]);
  /* 直拿的椅子不一樣（room_folk.js 的 CHAIR.port），十八個人另外量過：坐兩邊的手多伸進來 .03，中間的少 .07 */
  F.person = (r, dx) => [HANDS, HEAD].map(m => F.poly(m.flatMap(([y, ...l]) => l.flatMap(([x, z]) => { z += dx ? -.03 : dx === 0 ? .07 : 0; return [at(r, dx, -x, y, z), at(r, dx, x, y, z)]; }))));
  /* 聊天的夾板（room_hud.js 的 pad 照 x,y,w,h 擺的那一塊）：木板比紙大一圈，夾子再高一點；直拿的時候木板頂到兩邊和最下面 */
  F.pad = (x, y, w, h) => { const W = R.S.boxW, H = R.S.boxH, c = Math.min(92, w * .3, h * .7); return [F.rect(W < H ? [0, y - 15, W, H] : [x - 9, y - 15, x + w + 9, y + h + 9]), F.rect([x + (w - c) / 2, y - 5 - c * .23, x + (w + c) / 2, y])]; };
  /* 畫面上這一點是桌布上的哪裡（h＝離桌面多高） */
  F.ground = (x, y, h) => { const c = R.cam, d = V(x / R.S.boxW * 2 - 1, 1 - y / R.S.boxH * 2, .5).unproject(c).sub(c.position); return c.position.clone().addScaledVector(d, ((h || 0) - c.position.y) / d.y); };
  /* 畫面上這塊字，散著的牌（牌的單位）中心不能進去的範圍：牌轉到哪個角度都不碰到（半個對角線 .86），站在字前面的那幾張是頂（.84）會先擋到 */
  F.clear = b => { const x = (b[0] + b[2]) / 2, side = (x, d) => d * Math.max(...[b[1], b[3]].flatMap(y => [0, .84].map(h => d * F.ground(x, y, h * U).x))) / U /* 字的上緣比較遠，同樣的寬在桌上比較大 */, x0 = side(b[0] - GAP, -1) - .86, x1 = side(b[2] + GAP, 1) + .86, z0 = F.ground(x, b[1] - GAP).z / U - .86, z1 = F.ground(x, b[3] + GAP, .84 * U).z / U + .86; return {x:(x0 + x1) / 2, z:(z0 + z1) / 2, rx:(x1 - x0) / 2, rz:(z1 - z0) / 2}; };

  /* 把幾排字擺好。rows＝[[字, …], …]，同一排盡量對齊。homes＝照順序想放的幾種擺法（每一種是一份 rows，字的順序一樣）：這種字高下前一種放不下，才試下一種；都放不下才縮。
     字＝{at:[x, y] 想放在畫面上哪裡（中線），或是 (y, 字高) => x 再給 y, wide 幾個字高寬, n 幾行, line 行距（幾個字高）, ink 墨往上、往下幾個字高（inked）, lie 印的時候壓成幾成（lying，沒給＝不算，留寬一點）, keep 截短最少留幾個字高寬（沒給＝不准截；要量過，「一個字…離線」就不只三個字寬）, stay＝不准離開想放的地方：先縮小、不先挪，縮到 LEAST 才准挪半個字高}
     px＝想要的字高，solids＝不能碰的，felt＝要待在裡面的那一塊（可以沒有），gap＝離它們幾個點（沒給＝GAP）。左右最多挪六個字高、上下三個：再遠就看不出是誰的名字。
     回 {px, home 用了第幾種, flat 有幾排是一起挪的（高低一樣）, spots:[[{x, y, cut}, …], …]}：cut＝截到幾個字高寬，0＝不用截。真的沒有地方的話多回一個 tight */
  F.settle = (homes, px, solids, felt, gap = GAP) => {
    const W = R.S.boxW, H = R.S.boxH, xy = (w, dy, p) => typeof w.at === "function" ? [w.at(w.y + dy, p), w.y + dy] : [w.at[0], w.at[1] + dy], frame = (w, p, cut, x, y) => { const a = (cut || w.wide) * p / 2, m = ((w.n || 1) - 1) * (w.line || 1.4) * p / 2, [up, low] = w.ink || [UP, LOW], k = p * (w.lie ? lying(w.lie, p) : 1); return [x - a, y - m - up * k, x + a, y + m + low * k]; };
    /* 這個字、這個高度，離想要的左右最近的空位。旁邊還有空就再離遠一點，最多多讓半個字：剛好貼著 GAP 看起來還是擠。
       兩個名字中間要空得像兩個名字（.75 個字），不然會讀成一句 */
    const slide = (w, p, cut, x0, y, more, max) => {
      const [bx, y0, , y1] = frame(w, p, cut, 0, y), a = -bx; if(y0 < GAP || y1 > H - GAP) return null; const e = (w.stay && p > LEAST ? Math.max(GAP, p / 2) /* 不准挪的字沒辦法自己離遠一點，畫面的邊先多留半個字 */ : GAP) + a; let L = e, E = W - e; if(felt){ const q = room(felt, a, y0, y1, gap); if(!q) return null; L = Math.max(L, q[0]); E = Math.min(E, q[1]); }
      const shut = []; for(const s of solids){ const q = wall(s, a, y0, y1, gap); if(q) shut.push(q); } for(const s of more){ const q = wall(s, a, y0, y1, p * .75); if(q) shut.push(q); } shut.sort((a, b) => a[0] - b[0]); shut.push([E, 1e9]);
      let from = L, best = null, far = max; for(const [lo, hi] of shut){ const to = Math.min(lo, E); if(to >= from){ const x = lim(from, x0, to), d = Math.abs(x - x0); if(d <= far){ far = d; best = [x, from, to]; } } from = Math.max(from, hi); }
      if(!best) return null; const [x, lo, hi] = best; if(w.stay) return x; const l = Math.min(p, x - lo), r = Math.min(p, hi - x), m = Math.min((l + r) / 2, p / 2); return x + (l < m ? m - l : r < m ? r - m : 0);
    };
    /* 一排：先一起挪（每個字的高低差一樣），挪不開才各挪各的 */
    const line = (L, p, cuts, done, force) => {
      const reach = (L[0].stay ? p > LEAST ? 0 : .5 : 6) * p, tall = 3 * p, go = (L, cuts, done) => { let best = null, cost = reach + 1; for(let k = 0; ; k++){ const dy = (k & 1 ? 1 : -1) * ((k + 1) >> 1); if(Math.abs(dy) >= Math.min(cost, tall)) return best; const more = done.slice(), out = []; let c = 0;
        for(let i = 0; i < L.length; i++){ const [x0, y] = xy(L[i], dy, p), x = slide(L[i], p, cuts[i], x0, y, more, cost - Math.abs(dy)); if(x === null) break; c = Math.max(c, Math.abs(x - x0)); out.push({x, y, cut:cuts[i]}); more.push(F.rect(frame(L[i], p, cuts[i], x, y))); }
        if(out.length === L.length && Math.abs(dy) + c < cost){ best = out; cost = Math.abs(dy) + c; } } };
      const all = go(L, cuts, done); if(all || (L.length < 2 || L[0].stay && p > LEAST) && !force) return all; const out = []; for(let i = 0; i < L.length; i++){ const q = go([L[i]], [cuts[i]], done) || force && [xy(L[i], 0, p)].map(([x, y]) => ({x, y, cut:cuts[i]})); if(!q) return null; out.push(q[0]); done = done.concat(F.rect(frame(L[i], p, cuts[i], q[0].x, q[0].y))); } out.apart = true; return out;
    };
    /* given＝放棄的那幾排：真的沒有地方，放不下的字就放在本來想放的位置。只放棄那一排：別排的名字還找得到地方，不能跟著退回去壓到人 */
    let stuck = 0; const given = [], every = (p, cuts) => { for(let h = homes.length - 1, k = 0; k <= h; k++){ const done = [], spots = [], rows = homes[k]; let i = 0, flat = 0; for(; i < rows.length; i++){ const q = line(rows[i], p, cuts[i], done, given[i]); if(!q) break; if(!q.apart) flat++; spots.push(q); rows[i].forEach((w, j) => done.push(F.rect(frame(w, p, q[j].cut, q[j].x, q[j].y)))); } if(i === rows.length) return {px:p, home:k, spots, flat}; if(!k) stuck = i; } return null; };
    const rows = homes[0], cuts = rows.map(L => L.map(() => 0)); let p = Math.max(px, LEAST); for(;;){ const s = every(p, cuts); if(s) return s; if(p <= LEAST) break; p = Math.max(LEAST, p - 1); }
    /* 縮到底了還是放不下：卡住的那一排和擋在它前面的那幾排，最長的名字一次短一點。放得下了、可是有一排拆成一高一低，就再多截一點（最多一個半字）看能不能排回一直線。最後輪流往回長、一次半個字：截過頭的還回去，但是不為了多寫幾個字把對齊的一排拆成一高一低 */
    const trim = (cuts, ok) => { const t = rows.flatMap((L, i) => ok(i) ? L.map((w, j) => ({w, i, j, len:cuts[i][j] || w.wide})) : []).filter(t => t.w.keep && t.len > t.w.keep).sort((a, b) => b.len - a.len)[0]; if(t) cuts[t.i][t.j] = Math.max(t.w.keep, Math.floor((t.len - .01) * 4) / 4); return !!t; };
    for(;;){ if(!trim(cuts, i => i <= stuck)) given[stuck] = true; let s = every(p, cuts); if(!s) continue;
      for(let k = 0, more = cuts.map(L => L.slice()); k < 6 && s.flat < rows.length && trim(more, i => s.spots[i].apart && !given[i]); k++){ const q = every(p, more); if(q && q.flat > s.flat){ s = q; more.forEach((L, i) => cuts[i] = L.slice()); } }
      for(let more = true; more;){ more = false; cuts.forEach((L, i) => L.forEach((c, j) => { if(!c || given[i]) return; L[j] = c + .5 < rows[i][j].wide ? c + .5 : 0; const q = every(p, cuts); if(q && q.flat >= s.flat){ s = q; more = true; } else L[j] = c; })); } return given.length ? {...s, tight:true} : s; }
  };
  return F;
}

/* ---- 燈罩 ---- 亮著的布罩被畫面切掉一半，那半個白的比桌上還亮。整顆都在畫面裡才畫，不然燈罩和燈桿不畫、光留著。
   立燈（stage11.js 的 floorLamp：罩子寬 1、從 5.2 到 6.3 高）和壁燈（sconce：寬 .36、.39 到 .81 高，離牆 .3）都是一組東西，罩子是裡面那個圓筒 */
export function shade(R, g){
  const m = g.children.filter(c => c.isMesh), s = m.find(c => /Cylinder|Cone/.test(c.geometry.type) && c.geometry.parameters.openEnded), b = s.geometry; for(const c of m) R.keep(c, "visible"); b.computeBoundingBox(); const {min, max} = b.boundingBox, L = [];
  for(let i = 0; i < 12; i++) for(const y of [min.y, max.y]) L.push([Math.cos(i * Math.PI / 6) * max.x, y, Math.sin(i * Math.PI / 6) * max.x]);
  /* whole＝整顆在畫面裡（離邊 pad 個點；top＝上面那一列字佔到哪），或整顆都在畫面外面：那時候畫不畫都一樣，等一下鏡頭轉過去才看得到燈是從哪裡來的 */
  const box = () => R.rect(s, L), whole = (pad, top) => { const [x0, y0, x1, y1] = box(), {boxW:W, boxH:H} = R.S; return x0 >= pad && y0 >= Math.max(pad, top || 0) && x1 <= W - pad && y1 <= H - pad || x1 < -pad || y1 < -pad || x0 > W + pad || y0 > H + pad; };
  return {g, box, whole, draw:v => { for(const c of m) c.visible = v; }};
}
