/* 等待畫面 a（wait_a.js）桌上那副牌：一百四十四張，全程同一副，沒有哪一張憑空出現或不見。
   還沒有人坐的那一邊＝洗過、蓋著、攤在桌上的散牌。人坐下就把離他最近的三十六張一張張砌成一排；人走了那一排散回去。
   四面都砌好：四排一起往內推、合成一圈。合起來的位置跟開局前那四面牌牆一模一樣（room_set.js 的 wall 同一組數字）。
   按了開始：全部從那四條縫下去。砌好的整排降下去；還散著的往還空著的那幾邊滑，滑過縫邊、重心一出去就掉進去（leave）。
   中間那個口給下一頁的銅盤用，牌一張都不走那裡：口蓋從中間往兩邊退，退到哪，那裡上面的牌一定已經走光了（pack 算最早什麼時候可以開）。什麼時候真的開由 wait_a.js 決定，這裡只管開幾成（mouth）。
   下一頁抓位要的是空桌子，抓完牌牆從同一條縫升上來（table.js 的 newHand）。
   還沒到齊的時候每一排都離桌沿近一點（OUT），真的在砌的人也是先砌在自己面前，到齊了才往中間推。

   座標是牌的單位（一張牌寬 1），x 往右、z 往我。a＝在桌面上轉了多少，h＝牌的中心離桌面多高。
   散牌是平面的推擠：蓋著的牌不會疊起來、不會互相穿過去（長方形對長方形推開）。沒有人推的時候整段不算，也就不重畫。 */
import { THREE, U, reduced } from "./show_kit.js";
import { bone } from "./room_set.js";
import { MOUTH } from "./seam.js";

const Q = Math.PI / 2, BLANK = 42 /* 圖集裡空白的那一格 */, DROP = 200 /* 滑到縫上面、掉下去多久 */, LIP = .71 /* 縫的一半寬（table.js 的 slots） */, TIP = .2 /* 滑過縫邊往下歪多少：再斜就會卡到縫的對面那一邊 */, SINK = 4 /* 整排降多深：上面那層的頂也要比口裡看得到的底（table_pit.js 的 DEEP）深，縫還開著就已經看不到，不用另外藏 */, HW = .52, HH = .69, LOW = .42, STEP = 1.022;
export const LID = 220 /* 口蓋全部退開要多久 */, OUT = 10.4, IN = 9.12, SLIDE = .785 /* 推進去的時候順著自己的方向挪這麼多，四排的頭才會一個咬一個 */;
const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x)), jerk = k => k * k * k * (10 + k * (6 * k - 15)) /* 起手慢慢加速、到了慢慢停 */, io = k => { k = lim(0, k, 1); return k * k * (3 - 2 * k); }, lid = io;
const turn = (r, x, z) => { const c = [1, 0, -1, 0][r], s = [0, 1, 0, -1][r]; return [x * c + z * s, -x * s + z * c]; };
const near = a => a - Math.round(a / Math.PI) * Math.PI;      /* 蓋著的牌轉半圈看不出來：永遠走近的那一邊 */
/* 砌的順序：從中間往兩邊，一左一右（兩隻手），先下面那層再上面那層 */
const ORDER = [0, 1].flatMap(y => Array.from({length:18}, (_, i) => [8 + (i & 1 ? 1 : -1) * ((i + 1) >> 1), y]));

/* 兩張牌有沒有疊到。有就回要推開多少、往哪邊（第二張往這邊走）、碰在哪裡 */
function hit(p, q){
  const dx = q.x - p.x, dz = q.z - p.z; if(dx * dx + dz * dz > 3) return null; const cp = Math.cos(p.a), sp = Math.sin(p.a), cq = Math.cos(q.a), sq = Math.sin(q.a); let best = 9, bx = 0, bz = 0;
  /* 四條邊的方向各量一次：有一條量到有縫就是沒碰到 */
  for(let n = 0; n < 4; n++){ const c = n < 2 ? cp : cq, s = n < 2 ? sp : sq, ux = n & 1 ? s : c, uz = n & 1 ? c : -s, d = dx * ux + dz * uz; const ext = (c0, s0) => HW * Math.abs(c0 * ux - s0 * uz) + HH * Math.abs(s0 * ux + c0 * uz), o = ext(cp, sp) + ext(cq, sq) - Math.abs(d); if(o <= 0) return null; if(o < best){ best = o; const k = d < 0 ? -1 : 1; bx = ux * k; bz = uz * k; } }
  return [best, bx, bz];
}

/* own＝要一起丟的東西登記在哪（R.own）；snd(名字, {gain, pan})；holes＝寫著字的那幾塊，散牌的中心不進去 [{x, z, rx, rz}, …]，都是長方形（字是一長條，用橢圓的話四個角會壓到牌） */
export function tiles(K, own, snd, holes){
  const kit = K.TB.kit, g = own(kit.tileGeo(3, .085)), N = 144, rnd = K.TB.debug().X.mulberry32(29), T = [], full = v => new THREE.InstancedBufferAttribute(new Float32Array(N * 2).map((_, i) => v ? i % 2 ? BLANK / kit.COLS | 0 : BLANK % kit.COLS : 0), 2);
  g.setAttribute("aFace", full(1)); g.setAttribute("aFx", full(0));
  const skin = own(bone(K, 0xfffaf0)), im = own(new THREE.InstancedMesh(g, skin, N)); skin.specularIntensity = .12; skin.roughness = .62; skin.clearcoat = .02;      /* 鏡頭坐得低，吊燈剛好反射在我面前那一排：亮面和外面那層釉照牌局的份量，中間兩三張會白成一塊，比房號和角色的臉還搶眼。釉留一點點不歸零：歸零就是另一支著色器，要多編一次 */ im.castShadow = im.receiveShadow = true; im.frustumCulled = false;
  for(let i = 0; i < N; i++) T.push({i, r:-1, j:0, y:0, x:0, z:0, a:0, h:LOW, b:0, vx:0, vz:0, va:0, fly:null, jx:(rnd() - .5) * .03, jz:(rnd() - .5) * .05, ja:(rnd() - .5) * .018, off:false});
  const outs = [OUT, 9.9, 9.2 /* 對面那排也要離桌沿遠一點：名字印在它後面，近了「g」的尾巴會被牌擋住 */, 9.9]; let gone = null, shut = 0, clk = 0, live = 0, mask = () => false, heard = 0, rest = 0 /* 沒有人碰、沒有牌在飛，散牌自己互相推了幾秒。推滿一秒還沒停，就在下一秒裡慢慢放掉力氣：擠的時候（矮的橫拿、名字又長）牌推牌、字又把牌推回來，不放就永遠在抖、手機也一直在算 */; const built = [false, false, false, false], poke = {x:0, z:0, vx:0, vz:0, w:0}, stir = {t:0, T:0, x:0, z:0, s:1};
  /* 四條縫和中間的口是牌桌的，走的時候照原樣還回去：下一頁自己擺自己的 */
  K.on(() => { const S = K.S; for(const m of S.slots){ m.visible = false; m.scale.y = .001; } S.hole.visible = false; S.hole.gap = 1; S.hole.scale.setScalar(.001); });

  /* ---- 砌好的那一格在哪 ---- 另外三家的再進來一點（outs），不然從我這邊看，牌會擋住他們前面那條印名字的布 */
  const slot = (r, j, y, k, t) => { const lx = 9.47 - j * STEP - SLIDE * (1 - k) + (t ? t.jx : 0), lz = mix(outs[r], IN, k) + (t ? t.jz : 0), [x, z] = turn(r, lx, lz); return {x, z, a:r * Q + (t ? t.ja : 0), h:LOW + y * .84}; };
  /* ---- 散牌可以待在哪 ---- 砌好的那一邊不能去（牌牆站在那裡）；我這一邊再多讓一條：換角色的時候從對面看過來，名字印在那裡，前面有牌就擋住了 */
  /* pits＝真的不能去的範圍：字離牌牆、離散牌的邊不夠站一張牌的那一側，整條都不留，不然會有幾張卡在那條縫裡壓到字 */
  let pits = []; const carve = h => { const a = [h.x - h.rx, h.x + h.rx, h.z - h.rz, h.z + h.rz].map((v, i) => (i & 1 ? v : -v) > edge([3, 1, 2, 0][i]) - .6 ? i & 1 ? 14 : -14 : v); return {x:(a[0] + a[1]) / 2, z:(a[2] + a[3]) / 2, rx:(a[1] - a[0]) / 2, rz:(a[3] - a[2]) / 2}; };
  const edge = r => built[r] ? r ? outs[r] - 1.51 /* 牌牆的裡面那一面，再讓一張牌的半個對角線 */ : A.near - .4 : r & 1 ? A.wide : 10, into = (t, h) => Math.max(Math.abs(t.x - h.x) / h.rx, Math.abs(t.z - h.z) / h.rz) || 1e-3, out = t => Math.abs(t.x) > edge(t.x > 0 ? 1 : 3) || Math.abs(t.z) > edge(t.z > 0 ? 0 : 2) || pits.some(h => into(t, h) < 1);
  /* cap＝一次最多走多遠（桌上看得到的時候用滑的，不要跳）。走得到就一次走到：只補幾成的話，旁邊擠過來的力氣會贏，牌停在壓著字的地方 */
  const stay = (t, cap) => { const go = d => lim(-cap, d, cap); t.x += go(lim(-edge(3), t.x, edge(1)) - t.x); t.z += go(lim(-edge(2), t.z, edge(0)) - t.z);
    for(const h of pits){ const d = into(t, h); if(d < 1){ t.x += go((t.x - h.x) * (1 / d - 1)); t.z += go((t.z - h.z) * (1 / d - 1)); } } };
  /* 推開疊在一起的。w＝推幾成，pin＝這張不准動 */
  const part = (L, n, cap, w, pin) => { for(let q = 0; q < n; q++){ let any = false; for(let i = 0; i < L.length; i++) for(let j = i + 1; j < L.length; j++){ const p = L[i], t = L[j]; if(!p.on && !t.on) continue; const o = w > 0 /* 力氣放完了就不要再把旁邊的叫醒，不然疊著一點的兩張會輪流醒、永遠算不完 */ && hit(p, t); if(!o) continue; any = true; const fp = pin && pin(p), ft = pin && pin(t); if(fp && ft) continue; const [m, x, z] = o, a = fp ? 0 : ft ? 1 : .5, b = 1 - a, s = (m + .012) * w; p.x -= x * s * a; p.z -= z * s * a; t.x += x * s * b; t.z += z * s * b; p.on = t.on = true;
      /* 推在邊上的牌會跟著轉一點 */ const cr = (dx, dz) => lim(-.05, (dx * z - dz * x) * m * .22, .05) * w; if(!fp) p.a += cr((t.x - p.x) / 2, (t.z - p.z) / 2); if(!ft) t.a += cr((t.x - p.x) / 2, (t.z - p.z) / 2); } for(const t of L) if(t.on && !(pin && pin(t))) stay(t, cap); if(!any) break; } };
  /* 第 r 邊那三十六張散在哪：他前面那一塊，由裡往外 */
  const spread = (r, n) => Array.from({length:n}, () => { const lz = 2.6 + Math.sqrt(rnd()) * 6.3, w = Math.min(lz + .5, 7.8), [x, z] = turn(r, (rnd() * 2 - 1) * w, lz); return {x, z, a:rnd() * Math.PI, on:true}; });

  /* ---- 畫 ---- */
  const M = im.instanceMatrix.array, put = t => { const o = t.i * 16; if(t.off){ for(let i = 0; i < 15; i++) M[o + i] = 0; M[o + 15] = 1; return; } const c = Math.cos(t.a) * U, s = Math.sin(t.a) * U, cb = Math.cos(t.b), sb = Math.sin(t.b);
    M[o] = c; M[o + 1] = 0; M[o + 2] = -s; M[o + 3] = 0; M[o + 4] = s * cb; M[o + 5] = -sb * U; M[o + 6] = c * cb; M[o + 7] = 0; M[o + 8] = -s * sb; M[o + 9] = -cb * U; M[o + 10] = -c * sb; M[o + 11] = 0; M[o + 12] = t.x * U; M[o + 13] = t.h * U; M[o + 14] = t.z * U; M[o + 15] = 1; };
  /* 歪著掉進第 r 條縫的牌，底面還在布上面的那一塊最低陷了多少（縫開到離中線 lip）。只看角的話，角一滑過縫邊就不算了，牌會突然往下頓一下：四條邊跟縫邊的交點也要量 */
  const sunk = (t, r, lip) => { const c = Math.cos(t.a), s = Math.sin(t.a), cb = Math.cos(t.b), sb = Math.sin(t.b), P = [[-.5, -.67], [.5, -.67], [.5, .67], [-.5, .67]].map(([a, b]) => [turn((4 - r) % 4, t.x + c * a + s * cb * b - s * sb * LOW, t.z - s * a + c * cb * b - c * sb * LOW)[1] - IN, t.h - sb * b - cb * LOW]);
    let y = 0; P.forEach(([d, h], i) => { const [e, g] = P[(i + 1) % 4], far = Math.abs(d) > lip; if(far) y = Math.min(y, h); if(far !== Math.abs(e) > lip) y = Math.min(y, mix(h, g, ((far ? d : e) < 0 ? -lip - d : lip - d) / (e - d))); }); return -y; };
  const show = () => { im.instanceMatrix.needsUpdate = true; K.wake(); };
  const lay = () => { for(const t of T){ if(t.r >= 0 && !t.fly){ Object.assign(t, slot(t.r, t.j, t.y, shut, t)); t.b = 0; t.off = mask(t.r, t.j, t.y); } put(t); } show(); };

  const heap = () => T.filter(t => t.r < 0 && !t.fly);
  const A = {
    mesh:im, slot, outs, near:5.0 /* 我那排砌好之後，散牌最近推到離我多近：再靠過來，換角色的鏡頭下緣會露出一排切掉的牌 */, wide:10 /* 還沒人坐的左右兩邊，散牌最遠推到哪 */, lay, get shut(){ return shut; }, built, heap,
    /* 四排往內推幾成 */
    close(k){ if(k === shut) return; shut = k; lay(); },
    /* 按了開始，桌上收乾淨。pack()＝記下現在每一張在哪、各走哪條路；leave(ms)＝擺成按下去之後第幾毫秒的樣子。
       全部只看 ms：伺服器說不行的時候倒著給，每一張原路回來，回到 0 就當沒按過。退到一半又按了：記的還是第一次那一份，從半路接著往前。重記的話，半路（有些在桌面底下）會被當成原位，牌就回不來了。
       回傳的 pit＝中間的口最早可以開、all＝口也開到底了、縫也關好了，都是按下去之後第幾毫秒。
       砌好的那幾排先往內推到縫的正上方（到齊的已經在了）再降。還散著的不多不少，剛好是還沒砌的那幾格：各自去離自己最近、還有空位的那一條縫，近的先走，遠的跟在後面，不會搶道 */
    pack(){
      if(gone) return gone; const DOWN = 380, a0 = shut === 1 ? 150 : 400, rows = new Set(), L = [], left = [0, 1, 2, 3].map(r => 36 - T.filter(t => t.r === r).length), to = [[], [], [], []];
      const at = T.map(t => { const o = {t, x:t.x, z:t.z, a:t.a, h:t.h, b:t.b}; if(t.r < 0) L.push(o); else if(t.fly) to[t.r].push(o); else rows.add(t.r); return o; });
      /* 離哪一條縫近就去哪一條；那一條滿了去第二近的 */
      const gap = (o, r) => { const [x, z] = turn((4 - r) % 4, o.x, o.z); return Math.abs(IN - z) + Math.max(0, Math.abs(x) - 9) * 2; };
      L.flatMap(o => [0, 1, 2, 3].filter(r => left[r]).map(r => [gap(o, r), r, o])).sort((a, b) => a[0] - b[0]).forEach(([, r, o]) => { if(o.side === undefined && left[r]){ o.side = r; left[r]--; } });
      /* 先挑的把近的縫占滿，最後挑的那張只剩對面可去，別人都收完了它才一個人橫過整張桌子。兩張對調比較近就對調 */
      const M = L.filter(o => o.side !== undefined); for(const o of M) o.far = [0, 1, 2, 3].map(r => gap(o, r) ** 2); for(let n = 0, hit = true; hit && n < 8; n++){ hit = false; for(const a of M) for(const b of M) if(a.side !== b.side && a.far[b.side] + b.far[a.side] < a.far[a.side] + b.far[b.side] - .01){ const s = a.side; a.side = b.side; b.side = s; hit = true; } }
      for(const r of [0, 1, 2, 3]) to[r] = to[r].filter(o => o.side === undefined).concat(M.filter(o => o.side === r));
      to.forEach((L, r) => { if(!L.length) return; const free = Array.from({length:18}, (_, j) => j); L.forEach(o => { [o.lx, o.lz] = turn((4 - r) % 4, o.x, o.z); });
        /* 左邊的進左邊那幾格、右邊的進右邊那幾格，兩張一格；同一格近的先下去 */
        L.sort((a, b) => b.lx - a.lx).forEach((o, i) => { o.j = free[Math.floor((i + .5) / L.length * 18)]; });
        for(const j of free){ let last = 0; L.filter(o => o.j === j).sort((a, b) => Math.abs(IN - a.lz) - Math.abs(IN - b.lz)).forEach(o => { const p = slot(r, j, 0, 1), d = Math.hypot(p.x - o.x, p.z - o.z), w = near(r * Q - o.a), T1 = 190 + d * 28, off = Math.abs(IN - o.lz), t0 = Math.max(50 + d * 15 + rnd() * 34, off < LIP + HH ? 130 : 0 /* 本來就攤在縫上面的：等縫開了才動 */, last && last + 120 - T1); last = t0 + T1;
          /* off＝離縫的中線多遠；dip＝轉正之後，哪一頭走在前面 */
          Object.assign(o, {roll:true, mx:p.x, mz:p.z, da:w, off, dip:(Math.cos(o.a + w - r * Q) > 0 ? 1 : -1) * (o.lz < IN ? 1 : -1), t0, T:T1}); }); } });
      /* 每一張什麼時候沉到夠深（down：口的邊邊看進去只剩頂，看不到白的那一面）、沉到看不見（end）；每一條縫等自己的走完就關 */
      for(const o of at){ o.down = o.roll ? o.t0 + o.T + DROP * .75 : a0 + DOWN * .72; o.end = o.roll ? o.t0 + o.T + DROP * .92 : a0 + DOWN * .88; } const done = [0, 1, 2, 3].map(r => Math.max(0, ...at.filter(o => (o.roll ? o.side : o.t.r) === r).map(o => o.end)));
      /* 口最早什麼時候可以開：從早到晚一格一格試，口蓋退到的地方上面還有牌就再晚一點。已經沉得夠深的不用等 */
      for(const o of at) if(!o.roll){ const p = slot(o.t.r, o.t.j, 0, 1); o.mx = p.x; o.mz = p.z; }
      const under = s => at.some(o => { for(let t = s; t < Math.min(s + LID, o.down); t += 20){ const k = o.roll ? lim(0, (t - o.t0) / o.T, 1) : 1, e = k * k * (1.7 - .7 * k), x = mix(o.x, o.mx, e), z = mix(o.z, o.mz, e); if(Math.abs(x) - HH < lid((t - s) / LID) * MOUTH && Math.hypot(x, z) - HH < MOUTH) return true; } return false; }); let pit = 200; while(under(pit)) pit += 20;
      return gone = {at, shut, a0, DOWN, rows, loose:to.map(L => L.length > 0), done, pit, all:Math.max(pit + LID, ...done.map(t => t + 110))};
    },
    /* 中間的口開幾成。開到底就是下一頁銅盤要的樣子（seam.js 認得，盤子直接從裡面升上來） */
    mouth(k){ const h = K.S.hole; h.visible = k > 0; h.scale.setScalar(k > 0 ? MOUTH : .001); h.gap = k > 0 ? lid(k) : 1; K.wake(); },
    leave(ms){
      if(!gone) return; const S = K.S, {at, a0, DOWN, rows, loose, done} = gone;
      if(ms <= 0){ shut = gone.shut; T.forEach((t, i) => { const {x, z, a, h, b} = at[i]; Object.assign(t, {x, z, a, h, b}); }); for(const m of S.slots) m.visible = false; gone = null; lay(); live = 1; return; }
      shut = mix(gone.shut, 1, io(ms / 340)); const down = io((ms - a0) / DOWN) * SINK, wide = [0, 1, 2, 3].map(r => Math.max(loose[r] ? io((ms - 30) / 130) : 0, rows.has(r) ? io((ms - a0 + 110) / 110) : 0) * (1 - io((ms - done[r]) / 110)));
      T.forEach((t, i) => { const f = at[i]; if(!f.roll){ Object.assign(t, slot(t.r, t.j, t.y, shut, t)); t.h -= down; } else{
        /* 起步慢、到縫邊還在走。d＝離縫的中線多遠，over＝重心過了縫邊多少：桌布撐著的那一邊當支點，歪下去的只有已經在縫上面的那一截，不會陷進布裡。全部過去了才掉 */
        const k = lim(0, (ms - f.t0) / f.T, 1), q = lim(0, (ms - f.t0 - f.T) / DROP, 1), e = k * k * (1.7 - .7 * k), over = Math.max(0, LIP - f.off * (1 - e)), w = io(lim(0, k * 1.25, 1)) /* 轉正了幾成 */, b = TIP * io(over / LIP) * w; t.x = mix(f.x, f.mx, e); t.z = mix(f.z, f.mz, e); t.a = f.a + f.da * w; t.h = mix(f.h, LOW, Math.min(1, k * 2)) - Math.tan(b) * over - 3.4 * q * q; t.b = mix(f.b, 0, Math.min(1, k * 2)) + f.dip * b; /* 還沒轉正就往下歪，靠布那一邊的角會壓進布裡：壓多深就抬多高 */ if(b && !q) t.h += sunk(t, f.side, LIP * wide[f.side]); } put(t); });
      S.slots.forEach((m, r) => { m.visible = wide[r] > .001; m.scale.y = Math.max(.001, wide[r]); }); show();
    },
    /* 哪幾格先不要畫（牌被拿去刻房號、立起來選角色）：同一張牌只畫一次 */
    mask(f){ mask = f; for(const t of T) t.off = t.r >= 0 && !t.fly && mask(t.r, t.j, t.y); lay(); },
    /* 一開始：砌好的直接砌好，其他攤開。我那一邊 mask 掉的四張（刻著房號，另外畫）從頭就不在散牌裡 */
    start(on){ let n = 0; for(let r = 0; r < 4; r++){ built[r] = !!on[r]; const L = T.slice(n, n += 36), p = spread(r, 36); ORDER.forEach(([j, y], i) => Object.assign(L[i], p[i], on[r] || mask(r, j, y) ? {r, j, y} : {r:-1, h:LOW, b:0})); } const L = heap(); part(L, 160, 99, 1); for(const t of L) t.on = false; lay(); },
    /* 第 r 家坐下了：把離他最近的三十六張砌起來。wait＝先等多久；回傳幾毫秒之後砌好 */
    build(r, wait, step){
      if(built[r]) return 0; built[r] = true; const near2 = t => { const [lx, lz] = turn((4 - r) % 4, t.x, t.z); return [lx, outs[r] - lz + Math.max(0, Math.abs(lx) - 8) * 2]; };
      /* 正在散回去的（剛走的那位的牌）也可以拿 */
      const had = T.filter(t => t.r === r), L = T.filter(t => t.r < 0).map(t => [t, ...near2(t)]).sort((a, b) => a[2] - b[2]).slice(0, 36 - had.length).sort((a, b) => b[1] - a[1]), cols = Array.from({length:18}, (_, j) => { const y = [0, 1].filter(y => !had.some(t => t.j === j && t.y === y)); return L.splice(0, y.length).sort((a, b) => a[2] - b[2]).map((t, i) => [y[i], t[0]]); });
      step = reduced ? 1 : step || 46; ORDER.forEach(([j, y], i) => { const c = cols[j].find(c => c[0] === y); if(!c) return; const t = c[1]; t.r = r; t.j = j; t.y = y; t.on = false; t.off = false; t.fly = {x:t.x, z:t.z, a:t.a, h:t.h, b:t.b, t0:clk + (wait || 0) + i * step + (rnd() - .5) * 26, T:reduced ? 1 : 430 + rnd() * 70, up:y ? 1.5 : 1.0, to:null, w:i}; }); live = 1; A.clear(); return (wait || 0) + 36 * step + (reduced ? 40 : 480);
    },
    /* 第 r 家走了：那一排往桌子中間散回去 */
    scatter(r){
      if(!built[r]) return; built[r] = false; const L = T.filter(t => t.r === r), H = heap(); for(const t of H) t.on = false; const S = spread(r, L.length); part(H.concat(S), 90, 99, 1, t => H.includes(t)); 
      /* 從上面那層、從中間先倒 */
      L.sort((a, b) => b.y - a.y || Math.abs(a.j - 8.5) - Math.abs(b.j - 8.5)).forEach((t, i) => { const p = S[i]; t.r = -1; t.off = false; t.fly = {x:t.x, z:t.z, a:t.a, h:t.h, b:t.b, t0:clk + i * 11 + rnd() * 40, T:reduced ? 1 : 420 + rnd() * 240, up:.25, to:p, w:i}; }); live = 1; K.wake();
    },
    /* 手（滑鼠、手指）從牌上面推過去：x z 在哪、vx vz 每秒走多少 */
    push(x, z, vx, vz){ if(gone) return; const k = Math.hypot(vx, vz), m = k > 15 ? 15 / k : 1; Object.assign(poke, {x, z, vx:vx * m, vz:vz * m, w:.05}); live = 1; K.wake(); },
    /* 洗一下：兩手按著一堆牌慢慢轉一圈 */
    wash(x, z, ms, s){ if(!gone) Object.assign(stir, {x, z, t:0, T:ms / 1000, s:s || 1}); live = 1; K.wake(); },
    /* 這一格走多少。回 false＝沒有東西在動 */
    tick(dt){
      if(!live || gone) return false; dt = Math.min(.034, dt); clk += dt * 1000; let any = false, noise = 0, at = 0;
      for(const t of T) if(t.fly){ const f = t.fly, k = lim(0, (clk - f.t0) / f.T, 1); any = true; if(k <= 0) continue; const to = f.to || slot(t.r, t.j, t.y, shut, t), h1 = f.to ? LOW : to.h, e = jerk(k), hop = 16 * k * k * (1 - k) * (1 - k); t.x = mix(f.x, to.x, e); t.z = mix(f.z, to.z, e); t.a = f.a + near(to.a - f.a) * e; t.h = mix(f.h, h1, f.to ? jerk(lim(0, k * 1.5, 1)) : jerk(lim(0, k * 1.15, 1))) + f.up * hop; t.b = mix(f.b, 0, e) + (f.to ? .10 : .16) * hop;
        if(k >= 1){ t.fly = null; t.b = 0; t.h = h1; if(f.to) t.on = true; else t.off = mask(t.r, t.j, t.y); if(!reduced && !(f.w % 3) && clk - heard > 60){ heard = clk; const [x] = [t.x]; snd(f.to ? "tumble" : "grab", {gain:.16 + rnd() * .10, pan:lim(-.6, x / 14, .6), far:lim(0, .25 - t.z / 40, .5)}); } } put(t); }
      const L = heap(); if(stir.T){ stir.t += dt; const k = stir.t / stir.T; if(k >= 1) stir.T = 0; else{ any = true; const w = Math.sin(k * Math.PI) ** 2 * 1.9 * stir.s; for(const t of L){ const dx = t.x - stir.x, dz = t.z - stir.z, d = Math.hypot(dx, dz), c = 1 - d / 3.4; if(c <= 0) continue; const g2 = Math.min(1, c * 2.2) * Math.min(1, dt * 9); t.vx += (dz * w - t.vx) * g2; t.vz += (-dx * w - t.vz) * g2; t.va += (w * .7 - t.va) * g2; t.on = true; } } }
      if(poke.w > 0){ poke.w -= dt; any = true; for(const t of L){ const dx = t.x - poke.x, dz = t.z - poke.z, d = Math.hypot(dx, dz), c = 1 - d / 1.7; if(c <= 0) continue; const w = Math.min(1, c * 1.6) * .55; t.vx += (poke.vx * .8 - t.vx) * w; t.vz += (poke.vz * .8 - t.vz) * w; t.va += (dx * poke.vz - dz * poke.vx) * -.05 * w; t.on = true; } }
      let moved = false; for(const t of L) if(t.on){ const v = Math.hypot(t.vx, t.vz); if(v < .05 && Math.abs(t.va) < .05){ t.vx = t.vz = t.va = 0; } else{ t.x += t.vx * dt; t.z += t.vz * dt; t.a += t.va * dt; const q = Math.exp(-dt * 6.5); t.vx *= q; t.vz *= q; t.va *= q; moved = true; noise += v; at += t.x * v; } }
      if(L.some(t => t.on)){ const p = L.map(t => t.on ? [t.x, t.z] : null); rest = any || moved ? 0 : rest + dt; part(L, 4, .035, 1 - lim(0, rest - 1, 1)); L.forEach((t, i) => { if(!t.on) return; put(t); const o = p[i]; if(!o || Math.hypot(t.x - o[0], t.z - o[1]) > .004) moved = true; else if(!t.vx && !t.vz && !t.va) t.on = false; }); if(moved) any = true; }
      if(noise > 9 && clk - heard > 90){ heard = clk + rnd() * 70; snd("tumble", {gain:lim(.03, noise / 420, .22)}); }
      live = any ? 1 : 0; im.instanceMatrix.needsUpdate = true; return true;
    },
    /* 不能待的地方變了（中間的字換大小、哪一邊砌好了）：壓到的牌自己讓開 */
    clear(){ pits = holes.filter(h => h.rx).map(carve); for(const a of pits) for(const b of pits){ const g = a.z - a.rz - b.z - b.rz; if(a !== b && g > 0 && g < .6 && Math.abs(a.x - b.x) < a.rx + b.rx){ a.z -= g / 2; a.rz += g / 2; } } /* 兩塊字上下中間那條縫也一樣 */ for(const t of heap()) if(out(t)){ t.on = true; live = 1; rest = 0; } if(live) K.wake(); },
    get busy(){ return !!live; }
  };
  return A;
}
