/* ============================================================
   排七 — 立體牌桌（示範版，四題三案都在。12-27 Francis 全挑甲，正式版在 docs/sevens/table.js，這份不再改）
   ------------------------------------------------------------
   宣告式：home(id) 算出「照現在的牌局，這張牌該在哪」，畫面只負責走過去。
   所以換桌面排法、換人數、轉螢幕都只是「重算一次、大家走到新位置」，不必各寫一套。
   只有剛出手的那一張有自己的走法（推／拍），其他都是 home() 的結果。

   座標：桌面 y＝0、一張牌寬＝1、我坐在 +z。手牌例外：直接照螢幕上的點排（camPose），
   所以每張露多寬是算得準的，不會因為鏡頭遠近變太窄按不到。
   ============================================================ */
import * as THREE from "three";
import * as X from "../../docs/mahjong/stage11.js";
import { cardGeo, paper, roundTable, bindCard, CARD_H, FELT_R } from "../../docs/sevens/card11.js";
import * as E from "../../docs/sevens/engine.js";
import { snd } from "./sound.js";

export const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const eul = new THREE.Euler(), quat = (x, y, z, o) => new THREE.Quaternion().setFromEuler(eul.set(x, y, z, o || "YXZ"));
const THICK = .0085, ROWS4 = [0, 1, 3, 2];          /* 四門由上到下（左到右）：黑桃、紅心、梅花、方塊——黑紅相間才好認 */
const ease = {out:t => 1 - Math.pow(1 - t, 3), io:t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, fall:t => t * t, sine:t => .5 - .5 * Math.cos(Math.PI * t), lin:t => t};

let S = null, G = null;
export const opt = {board:"a", play:"a", full:"a", over:"a"};

/* ================= 時鐘 ================= 牌、等待、鏡頭、燈同一個鐘；era 一換，舊局還在等的都不准醒來 */
let clk = 0, lastT = 0, era = 0, rate = 1; export const speed = k => { rate = k; };
const later = [], anims = [];
const wake = () => { if(S) S.dirty = Math.max(S.dirty, 3); };
export const wait = ms => { const mine = era; return new Promise(r => { later.push({t:clk + ms, fn:() => { if(mine === era) r(); }}); }); };
function anim(dur, fn, e){ return new Promise(r => { anims.push({t0:clk, dur:Math.max(1, REDUCED ? Math.min(dur, 120) : dur), fn, e:e || ease.io, r}); }); }

/* ================= 牌 ================= */
class Card{
  constructor(id){ this.id = id; this.p = V(0, .1, 0); this.q = quat(Q, 0, 0); this.s = .6; this.dim = 0; this.lit = 0; this.seg = []; this.goal = null; this.hop = null; }
  put(o){ this.seg.length = 0; this.hop = null; this.p.copy(o.p); this.q.copy(o.q); this.s = o.s; this.dim = o.dim || 0; this.lit = o.lit || 0; this.goal = o; this.fresh = true; }
  /* 沒給 chain：從眼前的位置改道。給了：排在前一段後面 */
  go(o, k = {}){
    if(!k.chain) this.seg.length = 0; const t0 = Math.max(clk + (k.delay || 0), k.chain && this.seg.length ? this.seg[this.seg.length - 1].t1 : 0), dur = Math.max(1, REDUCED ? 110 : k.dur || 320);
    this.seg.push({t0, t1:t0 + dur, dur, to:o, a:null, e:k.e || ease.io, arc:REDUCED ? 0 : k.arc || 0, on:k.on, end:k.end}); this.goal = o; return t0 + dur - clk;
  }
  jump(h, delay = 0, dur = 240){ if(!REDUCED) this.hop = {t0:clk + delay, dur, h}; }
  step(){
    let m = this.fresh; this.fresh = false;
    while(this.seg.length){
      const g = this.seg[0]; if(clk < g.t0) break;
      if(!g.a){ g.a = {p:this.p.clone(), q:this.q.clone(), s:this.s, dim:this.dim, lit:this.lit}; if(g.on) g.on(); }
      const k = Math.min(1, (clk - g.t0) / g.dur), e = g.e(k);
      this.p.lerpVectors(g.a.p, g.to.p, e); this.q.slerpQuaternions(g.a.q, g.to.q, clamp(e, 0, 1)); this.s = g.a.s + (g.to.s - g.a.s) * e; this.dim = g.a.dim + ((g.to.dim || 0) - g.a.dim) * e; this.lit = g.a.lit + ((g.to.lit || 0) - g.a.lit) * e;
      if(g.arc) this.p.y += Math.sin(k * Math.PI) * g.arc;
      m = true; if(k < 1) break; this.seg.shift(); if(g.end) g.end();
    }
    this.dy = 0; if(this.hop){ const k = (clk - this.hop.t0) / this.hop.dur; if(k >= 1){ this.hop = null; m = true; } else if(k > 0){ this.dy = Math.sin(k * Math.PI) * this.hop.h; m = true; } else m = m || false; }
    return m;
  }
}
const mat4 = new THREE.Matrix4(), sc = V(1, 1, 1), at = V(0, 0, 0);
function write(c){ at.copy(c.p); at.y += c.dy || 0; mat4.compose(at, c.q, sc.setScalar(c.s)); S.im.setMatrixAt(c.id, mat4); S.fx.setXY(c.id, c.dim, c.lit); }

/* 52 張一次畫完：每張牌帶「圖集的第幾格」與「暗多少、亮多少」 */
function deck(tex, back, grid){
  const geo = cardGeo(THICK), face = new Float32Array(104); for(let id = 0; id < 52; id++){ const r = E.rankOf(id), c = grid.cell[(r === 1 ? 14 : r) + ":" + E.suitOf(id)]; face[id * 2] = c[0]; face[id * 2 + 1] = c[1]; }
  geo.setAttribute("aFace", new THREE.InstancedBufferAttribute(face, 2)); S.fx = new THREE.InstancedBufferAttribute(new Float32Array(104), 2); S.fx.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("aFx", S.fx);
  const patch = (m, front) => { m.onBeforeCompile = sh => {
    sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFace; attribute vec2 aFx; varying vec2 vFx;").replace("#include <uv_vertex>", "#include <uv_vertex>\nvFx = aFx;" + (front ? `\nvMapUv = vec2((vMapUv.x + aFace.x) / ${grid.cols}., 1. - (1. - vMapUv.y + aFace.y) / ${grid.rows}.);` : ""));
    sh.fragmentShader = sh.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec2 vFx;").replace("#include <map_fragment>", "#include <map_fragment>\ndiffuseColor.rgb *= 1. - vFx.x;").replace("#include <emissivemap_fragment>", "#include <emissivemap_fragment>\ntotalEmissiveRadiance += diffuseColor.rgb * vFx.y;");
  }; m.customProgramCacheKey = () => "sv" + front; return m; };
  const im = new THREE.InstancedMesh(geo, [patch(paper(tex), true), patch(paper(back, {roughness:.84, specularIntensity:.30}), false), patch(new THREE.MeshStandardMaterial({color:0xe4dac2, roughness:.85}), false)], 52);
  /* 懸在鏡頭前的牌（手牌、結算翻開的）離桌面很遠，投下來是一大塊方影子，看起來像髒掉。它們的 lit 都在 .2 以上，畫影子時跳過 */
  const dm = new THREE.MeshDepthMaterial({depthPacking:THREE.RGBADepthPacking}); dm.onBeforeCompile = sh => { sh.vertexShader = sh.vertexShader.replace("#include <common>", "#include <common>\nattribute vec2 aFx;").replace("#include <project_vertex>", "#include <project_vertex>\nif(aFx.y > .19) gl_Position = vec4(2., 2., 2., 1.);"); }; im.customDepthMaterial = dm;
  im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); return im;
}

/* ================= 三種桌面 =================
   每一種只回答：這門第 v 點擺哪（pose）、佔多大（box）、從哪個方向靠進去（from）。
   under：點數大的在下面還是在上面——角標永遠要露在外面，直排跟橫排的方向相反 */
const flat = (x, y, z, turn, s) => ({p:V(x, y, z), q:quat(-Q, turn, 0), s});
const BOARDS = {
  /* 甲 四條：真的牌桌上就是這樣排。寬的橫著四條，直拿的手機直著四條 */
  a:{
    fit(port){ const s = this.s = .62, st = this.st = port ? .292 : .60; this.port = port; const L = (12 * st + (port ? CARD_H : 1)) * s, W = (port ? 4 * 1.09 : 4 * (CARD_H + .10)) * s; return port ? {w:W, h:L} : {w:L, h:W}; },
    pose(k, v){ const i = ROWS4.indexOf(k) - 1.5, s = this.s, st = this.st; 
      /* 每張都斜靠在前一張上：上緣（橫排是左緣）墊高一張牌的厚度，另一頭貼桌。所以整條一樣高，不會越疊越高 */
      const o = this.port ? flat(i * 1.09 * s, .002, (7 - v) * this.st * s, 0, s) : flat((v - 7) * this.st * s, .002, i * (CARD_H + .10) * s, 0, s), span = this.port ? CARD_H : 1, up = THICK * span / st, t = Math.asin(up / span);
      o.p.y += up / 2 * s; o.q.multiply(this.port ? quat(t, 0, 0) : quat(0, t, 0)); return o; },
    from(k, v){ const d = Math.sign(v - 7) * 1.15 * this.s; return this.port ? V(0, 0, -d) : V(d, 0, 0); }
  },
  /* 乙 四把扇：一門一把，7 在正中間，往兩邊展開 */
  b:{
    fit(port){ const s = this.s = .62; this.port = port; this.R = port ? 1.55 : 2.05; this.a = (port ? 7.2 : 7.6) * Math.PI / 180; const w = 2 * (this.R + .7) * Math.sin(6 * this.a) + .72, h = this.R + .72 - this.R * Math.cos(6 * this.a) + .42; this.w = w; this.h = h; this.dy = .78; return port ? {w:w * s, h:(h + 3 * this.dy) * s} : {w:(w * 2 + .24) * s, h:(h * 2 + .16) * s}; },
    pose(k, v){ const n = ROWS4.indexOf(k), s = this.s, cx = (n % 2 ? .5 : -.5) * (this.w + .24), top = (n > 1 ? .5 : -.5) * (this.h + .16) - this.h / 2, t = (v - 7) * this.a;
      /* 直拿：四把由遠到近疊著，後一把蓋住前一把的下半截，點數都露在外面，牌才放得大 */
      if(this.port) return flat(Math.sin(t) * this.R * s, .002 + (n * 13 + v) * THICK * .35 * s, (n * this.dy - (this.h + 3 * this.dy) / 2 + .72 + this.R - Math.cos(t) * this.R) * s, -t, s);
      return flat((cx + Math.sin(t) * this.R) * s, .002 + v * THICK * s, (top + .72 + this.R - Math.cos(t) * this.R) * s, -t, s); },
    from(k, v){ const t = (v - 7) * this.a, d = Math.sign(v - 7) * .8 * this.s; return V(Math.cos(t) * d, 0, Math.sin(t) * d); }
  },
  /* 丙 牌架：一座四階的木架，每張牌插在自己的位子上，缺哪張看空格 */
  c:{
    fit(port){ const s = this.s = .66; this.port = port; this.st = port ? .43 : .70; this.lean = port ? .92 : .74; this.dz = port ? .80 : .72; this.dy = port ? .20 : .30; const w = (12 * this.st + 1.5) * s; this.w = w; return {w, h:(4 * this.dz + .9) * s, up:.95 * s + 3 * this.dy * s, back:3.5 * s}; },
    pose(k, v){ const i = 3 - ROWS4.indexOf(k), s = this.s, L = this.lean, h = CARD_H / 2, y0 = (.13 + i * this.dy) * s, z0 = (1.5 - i) * this.dz * s; return {p:V((v - 7) * this.st * s, y0 + Math.cos(L) * h * s + v * THICK * s * Math.sin(L), z0 + .10 * s - Math.sin(L) * h * s + v * THICK * s * Math.cos(L)), q:quat(-L, 0, 0), s}; },
    from(k, v){ const L = this.lean; return V(0, Math.cos(L) * 1.2 * this.s, -Math.sin(L) * 1.2 * this.s); }
  }
};
let B = BOARDS.a;

/* 木架：四階一體的胡桃木，每階一道槽、前緣一條銅線、左邊刻花色 */
const PIP = ["M12 1.5C9 6 3 9.2 3 14a4.4 4.4 0 0 0 7.6 3c-.2 2.200-1 3.800-2.400 5.200h7.600c-1.400-1.400-2.200-3-2.400-5.200A4.400 4.400 0 0 0 21 14c0-4.800-6-8-9-12.500Z", "M12 21.500C5 16 2 12.500 2 8.400A5.100 5.100 0 0 1 12 6.300 5.100 5.100 0 0 1 22 8.400c0 4.100-3 7.600-10 13.100Z", "M12 1.500 20 12l-8 10.500L4 12Z", "M12 1.800a4.500 4.500 0 0 1 3.900 6.700 4.500 4.500 0 1 1-2.500 8.300c.2 2.100.9 3.900 2.300 5.400H8.300c1.400-1.500 2.100-3.300 2.300-5.400a4.500 4.500 0 1 1-2.500-8.300A4.500 4.500 0 0 1 12 1.800Z"];
function rack(){
  if(S.rack){ S.scene.remove(S.rack); S.rack.traverse(o => o.geometry && o.geometry.dispose()); S.rack = null; }
  const b = BOARDS.c, s = b.s, g = new THREE.Group(), w = b.w + .30 * s, z = i => (1.5 - i) * b.dz * s, y = i => (.13 + i * b.dy) * s;
  /* 側面輪廓：從前緣往後一階一階上去；每階的槽是一個往後倒的淺溝 */
  const p = new THREE.Shape(), f = z(0) + .34 * s; p.moveTo(f, 0); p.lineTo(f, y(0) + .07 * s);
  let back = 0; const lip = []; for(let i = 0; i < 4; i++){ lip.push(i ? back : f); const a = z(i) + .16 * s, top = y(i) + .07 * s; p.lineTo(a, top); p.lineTo(a - .02 * s, y(i) - .02 * s); p.lineTo(z(i) + .02 * s, y(i) - .02 * s); const up = i < 3 ? y(i + 1) + .07 * s : y(i) + .34 * s, bk = z(i) - .02 * s - Math.tan(b.lean) * (up - y(i) + .02 * s); p.lineTo(bk, up); back = bk; if(i === 3) p.lineTo(bk - .10 * s, up); }
  p.lineTo(back - .10 * s, 0); p.closePath();
  const geo = new THREE.ExtrudeGeometry(p, {depth:w, bevelEnabled:true, bevelSize:.018 * s, bevelThickness:.018 * s, bevelSegments:2}); geo.translate(0, 0, -w / 2); geo.rotateY(-Q);
  const uv = geo.attributes.uv, pos = geo.attributes.position; for(let i = 0; i < pos.count; i++) uv.setXY(i, pos.getX(i) * .045 + .5, (pos.getZ(i) - pos.getY(i)) * .55 + .5);
  const m = new THREE.Mesh(geo, S.rackMat); m.castShadow = m.receiveShadow = true; g.add(m);
  for(let i = 0; i < 4; i++){
    const front = lip[i], bar = new THREE.Mesh(new THREE.BoxGeometry(w - .1 * s, .016 * s, .012 * s), S.brass); bar.position.set(0, y(i) + .072 * s, front - .02 * s); g.add(bar);
    for(const e of [-1, 1]){ const c = new THREE.Mesh(new THREE.PlaneGeometry(.17 * s, .17 * s), S.pip[ROWS4[3 - i]]); c.position.set(e * (w / 2 - .17 * s), y(i) + .072 * s + .019 * s, (z(i) + .16 * s + front) / 2); c.rotation.x = -Q; g.add(c); }
  }
  g.visible = false; S.scene.add(g); S.rack = g;
}

/* ================= 座位 =================
   寬螢幕：第一家坐我左手邊、最後一家坐右手邊，其他人排在對面。下緣整個留給我自己，桌上的牌才放得大。
   直拿：對手一字排在桌子對面，寬度才夠 */
function spot(s){
  const n = G.n, b = S.box;
  if(S.port){ if(!s) return {x:-b.w / 2 + .34, z:b.h / 2 + .50, s:.40}; const m = n - 1, gap = S.gap || Math.min(1.30, (b.w + .5) / m); return {x:(s - (m + 1) / 2) * gap, z:-(b.back || b.h / 2) - .56, s:.40, top:true}; }
  if(!s) return {x:-b.w / 2 + .30, z:b.h / 2 + .30, s:.46};
  if(s === 1 || s === n - 1){ const e = s === 1 ? -1 : 1; return {x:e * (b.w / 2 + .66), z:-.10, s:.46, side:e}; }
  const m = n - 3, gap = Math.min(2.3, (b.w + .9) / m); return {x:(s - 2 - (m - 1) / 2) * gap + .42, z:-(b.back || b.h / 2) - .50, s:.46, top:true};
}
const pilePose = (s, i) => { const o = spot(s), r = X.mulberry32(s * 131 + i * 17 + 5), t = (r() - .5) * .16; return {p:V(o.x + (r() - .5) * .05, .002 + i * THICK * o.s * 1.6, o.z + (r() - .5) * .05), q:quat(0, t, 0).multiply(quat(Q, 0, 0)), s:o.s}; };
/* 對手手上那一把：立在自己面前，牌背朝桌子中間、再往鏡頭這邊轉一點（正對中間的話，坐兩側的只剩一條線） */
function fanPose(s, i, n){
  const o = spot(s), k = i - (n - 1) / 2, a = Math.min(.105, 1.15 / Math.max(1, n)) * k, sz = S.port ? .36 : .50, c = S.port ? V(o.x, .30, o.z - .40) : o.side ? V(o.x + o.side * .52, .36, o.z - .30) : V(o.x - .74, .36, o.z - .12);
  const face = quat(0, Math.atan2(o.side ? o.side : 0, o.side ? -.95 : -1), 0), q = face.clone().multiply(quat(.16, 0, 0)).multiply(quat(0, 0, a));
  return {p:c.add(V(-Math.sin(a) * .9 * sz + k * .012, (Math.cos(a) - 1) * .9 * sz, i * .010 * sz).applyQuaternion(face)), q, s:sz};
}

/* ================= 照螢幕排的東西：手牌、結算 ================= */
const loc = V(0, 0, 0);
/* 畫面上 (px, py) 的一張牌，寬 w 點。z 越大越靠近眼睛（只差幾根頭髮，為了誰壓誰） */
function camPose(px, py, w, turn, z, tilt = 0, D = S.D){ const c = S.camera, d = D - z * .016, u = 2 * Math.tan(c.fov * Math.PI / 360) * d / S.H; loc.set((px - S.W / 2) * u, (S.H / 2 - py) * u, -d).applyMatrix4(c.matrixWorld); return {p:loc.clone(), q:c.quaternion.clone().multiply(quat(tilt, 0, turn, "XYZ")), s:w * u}; }
function handSlots(n){
  const {W, H, port} = S, short = H < 480, w = port ? Math.min(78, W * .195) : short ? 58 : clamp(H * .118, 84, 118), h = w * CARD_H, foot = H - S.safe - (port ? 14 : short ? 8 : 20), out = [];
  if(port && n > 8){
    /* 兩排：前排蓋住後排下半截，後排只露角標那一段 */
    const back = Math.ceil(n / 2), front = n - back, row = (m, y, off) => { const st = Math.min(w * .96, (W - 20 - w) / Math.max(1, m - 1)), x0 = W / 2 - st * (m - 1) / 2; for(let i = 0; i < m; i++) out.push({x:x0 + st * i, y, turn:0, w, h, z:off + i}); };
    row(back, foot - h / 2 - h * .60, 0); row(front, foot - h / 2, back); S.handTop = foot - h * 1.60; return out;
  }
  const st = Math.min(w * (port ? .9 : .80), ((port ? W - 20 : short ? W - 120 : Math.min(W * .66, 1120)) - w) / Math.max(1, n - 1)), e = (n - 1) / 2, a = port || n < 2 ? 0 : Math.min(.024, .26 / n, .2 * h / (e * e * st)), drop = e * e * st * a * .5 + Math.sin(e * a) * w * .5;   /* 兩端垂下來多少：整把往上抬這麼多，下緣才不會被畫面切掉 */
  for(let i = 0; i < n; i++){ const k = i - (n - 1) / 2; out.push({x:W / 2 + k * st, y:foot - drop - h / 2 + k * k * st * a * .5, turn:-k * a, w, h, z:i}); }
  S.handTop = foot - drop - h; return out;
}
const sortHand = h => h.slice().sort((a, b) => ROWS4.indexOf(E.suitOf(a)) - ROWS4.indexOf(E.suitOf(b)) || a - b);
let legal = null, held = null;                       /* legal＝輪到我時能動的牌；held＝手指按著的那張 */
function handPose(id){
  const h = sortHand(G.hands[0]), i = h.indexOf(id), o = S.slots[i], on = legal && legal.has(id), up = held === id ? o.h * .22 : on ? o.h * .085 : 0;
  return Object.assign(camPose(o.x + Math.sin(o.turn) * -up, o.y - Math.cos(o.turn) * up, o.w, o.turn, o.z, -.10), {dim:legal && !on ? .46 : 0, lit:.24});
}

/* ================= 每張牌現在該在哪 ================= */
let closed = new Set(), shown = null;                 /* closed＝收成一疊的那幾門；shown＝結算時的擺法 */
function boardPose(id){
  const k = E.suitOf(id), v = E.rankOf(id), o = B.pose(k, v), dark = shown ? .62 : 0;
  if(shown && opt.over === "b") return flat((v - 7) * .02, .1 + id * THICK, -FELT_R - 4, 0, o.s);          /* 一列一列翻的時候桌上先收乾淨，字才有地方放 */
  if(closed.has(k) && opt.full === "b"){ const c = B.pose(k, 7), nrm = V(0, 0, 1).applyQuaternion(c.q), j = 13 - v; return {p:c.p.clone().addScaledVector(nrm, j * THICK * c.s * .92 - (B === BOARDS.c ? 0 : c.p.y - .004)), q:c.q.clone().multiply(quat(0, Math.PI, 0)), s:c.s, dim:dark}; }
  o.dim = dark || (closed.has(k) ? .34 : 0); o.lit = dark ? 0 : .13; return o;
}
let where = new Map();
function index(){ where.clear(); G.hands.forEach((h, s) => { const l = s ? h : sortHand(h); l.forEach((id, i) => where.set(id, ["hand", s, i, l.length])); }); G.cover.forEach((c, s) => c.forEach((id, i) => where.set(id, ["pile", s, i, c.length]))); }
function home(id){
  const w = where.get(id); if(!w) return boardPose(id);
  if(shown && w[0] === "pile") return shown(w[1], w[2], w[3], id);
  return w[0] === "pile" ? pilePose(w[1], w[2]) : w[1] ? fanPose(w[1], w[2], w[3]) : handPose(id);
}
export function settle(o = {}){
  index(); S.slots = handSlots(G.hands[0].length);
  for(const c of S.cards) if(!(o.skip && o.skip(c.id))){ const h = home(c.id); if(o.now) c.put(h); else if(!c.goal || o.force || c.goal.p.distanceToSquared(h.p) > 1e-8 || c.goal.s !== h.s || Math.abs(c.goal.dim - (h.dim || 0)) > .001 || Math.abs(c.goal.q.dot(h.q)) < .99999) c.go(h, {dur:o.dur || 260, delay:o.delay ? o.delay(c.id) : 0, arc:o.arc || 0, e:o.e || ease.out}); }
  wake(); if(S.onPlates) S.onPlates();
}

/* ================= 場景 ================= */
function build(canvas, art, grid){
  const r = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:"high-performance"}); r.shadowMap.enabled = true; X.FX.tier = X.fxTier(); const low = X.FX.tier === "low"; r.shadowMap.type = THREE.PCFShadowMap;   /* ⚠️ 不用 VSM：它比的是深度的分佈，紙牌只有 .005 厚，牌邊會長出一圈鋸齒（12-27 逐項關掉比過，不是 AO） */
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = 1.0;            /* 跟麻將那桌同一種。AgX 會把紅心洗成粉的 */
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07050a); scene.environment = X.makeEnv(r); scene.environmentIntensity = .34;
  S = {r, scene, camera:new THREE.PerspectiveCamera(34, 1, .1, 80), maxAniso:r.capabilities.getMaxAnisotropy(), boxW:0, boxH:0, dirty:6, canvas, cards:null, D:4.6, safe:0}; X.bind(S); bindCard(S);
  const table = new THREE.Group(); scene.add(table); const t = roundTable(r, table); t.feltMat.color.setRGB(.030, .165, .092); t.feltMat.sheenColor = new THREE.Color().setRGB(.010, .055, .032); S.felt = t.feltMat;
  S.room = X.buildRoom(r, scene); S.room.g.children.forEach(o => { if(o.children.some(c => c.geometry && c.geometry.type === "ConeGeometry" && c.position.y > 6)) o.visible = false; });
  S.chairs = [];
  scene.add(new THREE.HemisphereLight(0x3a2a1c, 0x0e0906, .30));
  const lamp = new THREE.SpotLight(0xfff5ea, 112, 30, 1.0, .9, 2); lamp.position.set(-.4, 7.4, 1.0); lamp.target.position.set(0, 0, .1); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 2; lamp.shadow.camera.far = 16; lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .004; lamp.shadow.radius = 3; scene.add(lamp, lamp.target); S.lamp = lamp; S.lampBase = 112;
  const fill = new THREE.DirectionalLight(0xfff4e4, .62); fill.position.set(1.4, 5.4, 9.5); scene.add(fill); S.fill = fill;
  S.brass = new THREE.MeshStandardMaterial({color:0xC9A552, metalness:.92, roughness:.28});
  const wood = X.woodTex(), pore = X.heightToNormal(X.poreHeight(), 1.5); for(const w of [wood, pore]){ w.wrapS = w.wrapT = THREE.RepeatWrapping; w.anisotropy = S.maxAniso; } S.rackMat = new THREE.MeshPhysicalMaterial({map:wood, roughness:.42, normalMap:pore, normalScale:new THREE.Vector2(.6, .6), envMapIntensity:1.1, clearcoat:.55, clearcoatRoughness:.2, side:THREE.DoubleSide});
  S.pip = PIP.map(d => { const c = document.createElement("canvas"); c.width = c.height = 128; const g = c.getContext("2d"); g.scale(128 / 24, 128 / 24); g.fillStyle = "#e2c06a"; g.fill(new Path2D(d)); const x = new THREE.CanvasTexture(c); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = S.maxAniso; return new THREE.MeshStandardMaterial({map:x, transparent:true, metalness:.55, roughness:.38, polygonOffset:true, polygonOffsetFactor:-2}); });
  const tex = u => { const x = new THREE.Texture(u); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = S.maxAniso; x.needsUpdate = true; return x; };
  S.im = deck(tex(art[0]), tex(art[1]), grid); scene.add(S.im); S.cards = Array.from({length:52}, (_, i) => new Card(i));
}
/* ⚠️ stage11 的後處理會拿 S.cards.values() 去開關接觸陰影（11 的牌才有）。這裡的牌沒有 .ao，所以 X 看到的那份要是空的 */
const forX = s => new Proxy(s, {get:(o, k) => k === "cards" || k === "dead" ? undefined : o[k], set:(o, k, v) => { o[k] = v; return true; }});

/* ================= 鏡頭 ================= 桌上的東西（牌陣、每家蓋的牌、對手手上那把）要整個進畫面，下面留給手牌 */
function frameTable(){
  S.gap = 0;
  const el = (S.port ? 66 : S.H < 480 ? 58 : 54) * Math.PI / 180, cam = S.camera; cam.fov = S.port ? 38 : 34; cam.aspect = S.W / S.H; cam.updateProjectionMatrix();
  const b = S.box, pts = [], add = (x, y, z) => pts.push([x, y, z]); for(const e of [-1, 1]){ add(e * b.w / 2, 0, b.h / 2); add(e * b.w / 2, b.up || 0, -b.h / 2); }
  for(let s = 0; s < G.n; s++){ const o = spot(s), m = o.s * .75; add(o.x - m, 0, o.z + m); add(o.x + m, 0, o.z - m); if(s){ const f = fanPose(s, 0, 1), w = S.port ? .3 : .42, h = f.s * .72; add(f.p.x - w, f.p.y + h, f.p.z); add(f.p.x + w, f.p.y + h, f.p.z); } }
  handSlots(S.port ? 13 : 1); const short = S.H < 480, padT = S.port ? 58 : short ? 20 : 34, padB = S.H - S.handTop + (S.port ? 26 : short ? 14 : 34), padX = S.port ? 8 : 40;
  const ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * cam.aspect, ce = Math.cos(el), se = Math.sin(el), top = 1 - padT / S.H * 2, bot = -1 + padB / S.H * 2, wide = 1 - padX / S.W * 2; let d = 11, cv = 0;
  for(let k = 0; k < 60; k++){ let u = 0, v0 = 9, v1 = -9; const cy = cv * ce + d * se, cz = -cv * se + d * ce; for(const q of pts){ const dy = q[1] - cy, dz = q[2] - cz, z = -(dy * se + dz * ce), v = (dy * ce - dz * se) / z / ty; u = Math.max(u, Math.abs(q[0]) / z / tx); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } cv += ((v0 + v1) / 2 - (top + bot) / 2) * d * ty * .8; d *= 1 + (Math.max(u / wide, (v1 - v0) / (top - bot)) - 1) * .7; }
  /* 直拿時高度先到頂，左右會剩：對手就往兩邊坐開，名牌才不會疊在一起 */
  if(S.port && G.n > 2){ const z = d - spot(1).z * ce; S.gap = Math.min(1.7, (2 * wide * tx * z - .66) / (G.n - 2)); }
  S.cam = {d, cv, el}; aim(d, cv, el);
}
function aim(d, cv, el){ const ce = Math.cos(el), se = Math.sin(el), c = S.camera; c.position.set(0, cv * ce + d * se, -cv * se + d * ce); c.lookAt(0, cv * ce, -cv * se); c.updateMatrixWorld(); }
function sizeUp(){ S.box = B.fit(S.port); BOARDS.c.fit(S.port); rack(); S.rack.visible = B === BOARDS.c; seatChairs(); frameTable(); }
function seatChairs(){ for(let i = 1; i < 6; i++){ let c = S.chairs[i]; if(!c){ c = S.chairs[i] = S.room.chair(); S.scene.add(c); } c.visible = i < G.n; const m = G.n - 3, a = S.port ? Math.PI + (i - G.n / 2) * .42 : i === 1 ? Math.PI / 2 : i === G.n - 1 ? Math.PI * 1.5 : Math.PI + (i - 2 - (m - 1) / 2) * .46; c.position.set(-Math.sin(a) * 6.9, -X.TABLE_H, Math.cos(a) * 6.9); c.rotation.y = -a + Math.PI; } }
export function resize(){
  const p = S.canvas.parentNode, w = p.clientWidth, h = p.clientHeight; if(!w || !h || !G) return; S.W = S.boxW = w; S.H = S.boxH = h; S.port = w / h < 1; S.safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sab")) || 0;
  S.r.setPixelRatio(Math.min(devicePixelRatio || 1, w > 1400 ? 1.75 : 2)); S.r.setSize(w, h, false); sizeUp(); X.fxResize(); settle({now:true}); S.dirty = 5;
}

/* ================= 給外面用的 ================= */
export async function boot(canvas, art, grid){
  const im = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); i.onerror = () => no(new Error("牌面圖載不到")); i.src = u; });
  const a = await Promise.all(art.map(im)); while(!canvas.parentNode.clientWidth || !canvas.parentNode.clientHeight) await new Promise(r => setTimeout(r, 30));   /* 嵌在別的頁面裡時，剛載入的尺寸是 0 */
  build(canvas, a, grid); X.bind(forX(S)); X.FX.mods = await X.fxLoad(); new ResizeObserver(() => { if(G) resize(); }).observe(canvas.parentNode); heart();
}
/* 心跳：螢幕更新時畫（rAF）。嵌在 claude.ai 的框裡時，桌機 Chrome 會把 rAF 掐到一秒一兩格，那時才由 Worker 的鐘接手。
   ⚠️ 門檻不能設太低：手機本來就慢的話，多塞幾格只會更慢 */
function heart(){
  let last = 0, raf = 0, avg = 16; const beat = t => { if(t - last < 4) return; last = t; frame(t); };
  const tick = () => { const t = performance.now(); if(raf) avg += (Math.min(500, t - raf) - avg) * .15; raf = t; beat(t); requestAnimationFrame(tick); }; requestAnimationFrame(tick);
  const spare = () => { if(document.hidden) return; const t = performance.now(); if(t - raf > 90 || avg > 90) beat(t); };
  try{ new Worker(URL.createObjectURL(new Blob(["setInterval(()=>postMessage(0),16)"]))).onmessage = spare; }catch(e){ setInterval(spare, 16); }
}
export const setPlates = f => { S.onPlates = f; };
function dimLamp(to){ const a = S.lamp.intensity, b = S.lampBase * to; anim(420, k => { S.lamp.intensity = a + (b - a) * k; }); }

/* 換一局（或跳到某一局的中間）。舊局的等待與動畫一律作廢 */
export function load(g, o = {}){
  era++; later.length = 0; anims.length = 0; const first = !G, n = G && G.n; G = g; legal = null; held = null; shown = null; closed = new Set(G.board.map((b, k) => b && b[0] === 1 && b[1] === 13 ? k : -1).filter(k => k >= 0)); S.lamp.intensity = S.lampBase;
  if(first || n !== G.n || o.resize) resize(); else settle({now:true});
  if(o.deal) return deal(); return Promise.resolve();
}
/* 發牌：一疊在桌子中間，一張一張飛到各家 */
async function deal(){
  const order = []; for(let i = 0; i < 18; i++) for(let s = 0; s < G.n; s++){ const h = s ? G.hands[s] : sortHand(G.hands[0]); if(i < h.length) order.push(h[i]); }
  order.forEach((id, i) => { S.cards[id].put({p:V(0, .5 + (52 - i) * THICK * .7 * .62, 0), q:quat(Q, 0, 0), s:.62}); }); if(REDUCED){ settle({now:true}); return; }
  order.forEach((id, i) => S.cards[id].go(home(id), {delay:120 + i * 24, dur:360, arc:.5, e:ease.out, on:i % 2 ? null : () => snd.deal()})); await wait(120 + 52 * 24 + 380);
}
/* 換桌面排法：同一副牌、同一局，大家走到新位置 */
export function setBoard(k, now){ opt.board = k; B = BOARDS[k]; if(!G) return; const old = S.cam; sizeUp(); const to = S.cam; if(now || REDUCED || !old){ settle({now:true}); return; }
  aim(old.d, old.cv, old.el); index(); const by = id => (where.has(id) ? 0 : (E.rankOf(id) - 1) * 14);
  aim(to.d, to.cv, to.el); settle({dur:620, force:true, delay:by, arc:.45, e:ease.io}); aim(old.d, old.cv, old.el); anim(620, e => aim(old.d + (to.d - old.d) * e, old.cv + (to.cv - old.cv) * e, old.el + (to.el - old.el) * e)); }

export function ask(o){ legal = o ? new Set(o.play || o.cover) : null; held = null; settle({dur:180}); }
export function hold(id){ if(held === id) return; held = id; settle({dur:id === null ? 160 : 90}); }
/* 手指底下是哪張。用「沒抬起來」的位置判斷，不然牌一抬就從手指底下跑掉 */
export function pick(x, y){ const h = sortHand(G.hands[0]); for(let i = h.length - 1; i >= 0; i--){ const o = S.slots[i], dx = x - o.x, dy = y - o.y, c = Math.cos(o.turn), s = Math.sin(o.turn), u = dx * c - dy * s, v = dx * s + dy * c; if(Math.abs(u) <= o.w / 2 && v <= o.h / 2 + 24 && v >= -o.h / 2 - o.h * .10) return h[i]; } return null; }
export const order = () => sortHand(G.hands[0]);
export const handTop = () => S.handTop - (legal ? S.slots[0].h * .085 : 0);
export const slot = id => { const o = S.slots[sortHand(G.hands[0]).indexOf(id)]; return o && {x:o.x, y:o.y, w:o.w, h:o.h}; };
const pv = V(0, 0, 0); const toScreen = p => { pv.copy(p).project(S.camera); return {x:(pv.x * .5 + .5) * S.W, y:(-pv.y * .5 + .5) * S.H}; };
export function plate(s){ const o = spot(s); if(S.port) return s ? (p => ({x:p.x, y:p.y - (shown ? 6 : 0)}))(toScreen(V(o.x, 0, o.z + .40))) : (p => shown ? {x:14, y:p.y, side:1} : {x:p.x + 22, y:p.y, side:1})(toScreen(V(o.x + .1, 0, o.z))); if(!s) return (p => ({x:p.x, y:p.y, side:1}))(toScreen(V(o.x + .34, 0, o.z))); if(o.top) return (p => ({x:p.x, y:p.y, side:-1}))(toScreen(V(o.x - 1.30, .2, o.z - .12))); return toScreen(V(o.x, 0, o.z + o.s * (S.H < 480 ? 1.32 : .98))); }
export const size = () => ({W:S.W, H:S.H, port:S.port});
export const still = () => !anims.length && S.cards.every(c => !c.seg.length && !c.hop);
export const debug = () => ({S, G, X, home, clk});

/* ================= 演一手 ================= */
const near = (p, r, h, d0 = 0) => S.cards.forEach(c => { if(c.busy || c.seg.length || c.p.y > 1.4) return; const d = Math.hypot(c.p.x - p.x, c.p.z - p.z); if(d > .02 && d < r) c.jump(h * (1 - d / r), d0 + d * 60); });
/* 推：低低地飛到旁邊，貼著桌面滑進去。拍：舉高、砸下來，旁邊的牌跟著跳一下 */
export async function show(e){
  const c = S.cards[e.id], cover = e.t === "cover"; index(); S.slots = handSlots(G.hands[0].length); held = null; legal = null; const to = home(e.id), hard = opt.play === "b"; settle({skip:id => id === e.id, dur:300});
  if(REDUCED){ c.go(to); await wait(140); }
  else if(hard){
    const up = {p:to.p.clone().add(V(0, 1.45, .35)), q:to.q.clone().premultiply(quat(.30, 0, .06)), s:to.s * 1.12}; c.go(up, {dur:250, arc:.25, e:ease.out}); c.go(to, {chain:true, dur:105, e:ease.fall, end:() => { near(to.p, 2.6, cover ? .10 : .17); cover ? snd.thump() : snd.slap(); }}); await wait(250 + 105 + 250);
  } else {
    const d = cover ? V(spot(e.s).x, 0, spot(e.s).z).normalize().multiplyScalar(e.s ? .55 : .7) : E.rankOf(e.id) === 7 ? V(0, 0, .8) : B.from(E.suitOf(e.id), E.rankOf(e.id)), a = {p:to.p.clone().add(d), q:to.q, s:to.s};
    c.go(a, {dur:330, arc:.55, e:ease.out, on:() => snd.lift()}); c.go(to, {chain:true, dur:250, e:ease.io, on:() => cover ? snd.under() : snd.slide()}); await wait(330 + 250 + 60);
  }
  if(e.full) await finish(E.suitOf(e.id));
}
/* 一門十三張接滿 */
async function finish(k){
  const line = Array.from({length:13}, (_, i) => E.idOf(k, i + 1)); await wait(120);
  if(opt.full === "a"){ if(!REDUCED) line.forEach((id, i) => { S.cards[id].jump(.42, i * 48, 420); if(!(i % 2)) later.push({t:clk + i * 48 + 60, fn:() => snd.run(i)}); }); await wait(REDUCED ? 0 : 13 * 48 + 420); closed.add(k); settle({dur:380}); await wait(300); return; }
  /* 往 7 收攏 → 整疊翻過去 */
  const c7 = B.pose(k, 7), nrm = V(0, 0, 1).applyQuaternion(c7.q);
  if(!REDUCED){ line.forEach((id, i) => S.cards[id].go({p:c7.p.clone().addScaledVector(nrm, i * THICK * c7.s), q:c7.q, s:c7.s}, {dur:300, delay:(6 - Math.abs(i - 6)) * 26, e:ease.io})); snd.gather(); await wait(300 + 6 * 26 + 60); }
  closed.add(k); line.forEach((id, i) => S.cards[id].go(home(id), {dur:360, arc:.75, e:ease.io, delay:0, end:i ? null : () => { snd.thump(); }})); await wait(380);
}

/* ================= 翻蓋牌 =================
   rows(…) 由介面給：每家那一排在畫面上的 {x0, x1, y, w}。on(s, i, 點數) 一張翻開叫一次，介面跟著加 */
const faceUp = (o, i, n) => camPose(n > 1 ? o.x0 + Math.min((o.x1 - o.x0 - o.w) / (n - 1), o.w * .72) * i + o.w / 2 : o.x0 + o.w / 2, o.y, o.w, 0, i, 0, S.cam.d * .74);          /* 靠近桌面，不貼著吊燈：手機上緣那排會被照到發白 */
export async function reveal(rows, on){
  const R = G.result, order = R.rank.slice().reverse(), up = new Set(), list = opt.over === "b";
  /* 桌上翻：對面的從名牌右邊往右鋪，兩側的鋪在名牌上方，我的鋪在名牌下方。寬度不准伸到隔壁那家 */
  const short = S.H < 480, w = S.port ? 44 : short ? 38 : clamp(S.H * .072, 46, 68), h = w * CARD_H;
  const pos = list ? s => rows(s) : s => {
    const o = spot(s), p = toScreen(V(o.x, .1, o.z)), q = plate(s), full = (G.cover[s].length - 1) * w * .72 + w; let x, y = p.y, lim = short ? 130 : 260;
    if(S.port){ lim = s ? (S.W - 16) / (G.n - 1) - 8 : S.W - 28; const wide = Math.min(full, lim); return {x0:s ? clamp(p.x - wide / 2, 8, S.W - wide - 8) : 14, x1:(s ? clamp(p.x - wide / 2, 8, S.W - wide - 8) : 14) + wide, y:s ? p.y - 26 : p.y + 62, w}; }
    if(o.top){
      const gap = G.n > 4 ? toScreen(V(o.x + Math.min(2.3, (S.box.w + .9) / (G.n - 3)), .1, o.z)).x - p.x : 999; x = q.x + 8; lim = Math.min(lim, gap - 96); y = Math.max(h / 2 + 6, q.y + 15 - h / 2);
      if(lim < w + 24){ x = q.x - 78; y = q.y + 18 + h / 2; lim = gap - 10; }          /* 橫拿六人：名牌右邊沒位子，改鋪在名牌下面 */
    } else if(s){ y = short && G.n > 4 ? q.y + 19 + h / 2 : q.y - 20 - h / 2; x = 0; } else { x = q.x; y = q.y + 19 + h / 2; }
    const wide = Math.min(full, lim); if(s && !o.top) x = clamp(p.x - wide / 2, short ? 60 : 8, S.W - wide - 8); return {x0:x, x1:x + wide, y, w}; };
  const flip = p => ({p:p.p, q:p.q.clone().multiply(quat(0, Math.PI, 0)), s:p.s, lit:p.lit, dim:p.dim});
  shown = (s, i, n, id) => { const p = Object.assign(faceUp(pos(s), i, n), {lit:.20, dim:list ? 0 : .34}); return up.has(id) ? p : flip(p); };
  dimLamp(list ? .34 : .62); settle({dur:460, delay:id => { const w = where.get(id); return w ? w[2] * 18 : 0; }}); snd.gather(); await wait(REDUCED ? 160 : 620);
  for(const s of order){ const l = G.cover[s]; let sum = 0; for(let i = 0; i < l.length; i++){ up.add(l[i]); S.cards[l[i]].go(home(l[i]), {dur:240, e:ease.io}); snd.flip(); sum += E.rankOf(l[i]); on(s, i, sum); await wait(REDUCED ? 40 : 105); } on(s, -1, sum); await wait(REDUCED ? 60 : 200); }
  await wait(160);
}
export const relayout = () => { if(G) settle({now:true}); };

/* ================= 每一格 ================= */
function frame(t){
  if(!S) return; const prev = X.FX.rafT; X.FX.rafT = t; X.fxPoll(t); const dt = Math.min(100, lastT ? t - lastT : 16); lastT = t; clk += dt * rate; let live = false;
  if(later.length){ later.sort((a, b) => a.t - b.t); while(later.length && later[0].t <= clk){ later.shift().fn(); live = true; } }
  for(let i = 0; i < anims.length; i++){ const a = anims[i], k = Math.min(1, (clk - a.t0) / a.dur); a.fn(a.e(k)); live = true; if(k >= 1){ anims.splice(i--, 1); a.r(); } }
  let moved = false; for(const c of S.cards) if(c.step()){ write(c); moved = true; } if(moved){ S.im.instanceMatrix.needsUpdate = true; S.fx.needsUpdate = true; live = true; }
  let fire = false; if(!REDUCED && t - S.room.last > (S.boxW > 900 ? 90 : 150)){ S.room.last = t; S.room.tick(t); fire = true; }
  if(live) S.dirty = 3; let drew = false;
  if(S.dirty > 0){ S.dirty--; X.fxReset(); X.fxRender(); X.fxMark(t, prev); drew = true; } else if(X.fxPending() || (fire && !X.fxRefine())){ X.fxRender(); drew = true; }
  X.fxFps(t, drew);
}
