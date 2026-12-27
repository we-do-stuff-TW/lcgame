/* ============================================================
   排七 — 立體牌桌
   ------------------------------------------------------------
   宣告式：home(id) 算出「照現在的牌局，這張牌該在哪」，畫面只負責走過去。
   所以換人數、轉螢幕都只是「重算一次、大家走到新位置」，不必各寫一套。
   只有剛出手的那一張有自己的走法（推進去），其他都是 home() 的結果。
   四條平鋪、推進去、接滿一路亮過去、結算在桌上翻：都是 Francis 12-27 挑的（design/sevens/，全甲）。

   座標：桌面 y＝0、一張牌寬＝1、我坐在 +z。手牌例外：直接照螢幕上的點排（camPose），
   所以每張露多寬是算得準的，不會因為鏡頭遠近變太窄按不到。
   ============================================================ */
import * as THREE from "three";
import * as X from "../mahjong/stage11.js";
import { cardGeo, paper, roundTable, bindCard, CARD_H } from "./card11.js";
import * as E from "./engine.js";
import { CARD, FULL } from "./veil.js";
import { snd } from "./sfx.js";

export const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;
const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (x, a, b) => Math.min(b, Math.max(a, x));
const eul = new THREE.Euler(), quat = (x, y, z, o) => new THREE.Quaternion().setFromEuler(eul.set(x, y, z, o || "YXZ"));
const THICK = .0085, ROWS4 = [0, 1, 3, 2];          /* 四門由上到下（左到右）：黑桃、紅心、梅花、方塊——黑紅相間才好認 */
const ease = {out:t => 1 - Math.pow(1 - t, 3), io:t => t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2, fall:t => t * t, sine:t => .5 - .5 * Math.cos(Math.PI * t), lin:t => t};

let S = null, G = null;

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
    if(!k.chain) this.seg.length = 0; const t0 = Math.max(clk + (k.delay || 0), k.chain && this.seg.length ? this.seg[this.seg.length - 1].t1 : 0), dur = Math.max(1, REDUCED ? 1 : k.dur || 320);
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

/* ================= 四條 =================
   寬的橫著四條，直拿的手機直著四條。角標永遠要露在外面，所以橫排是右邊壓左邊、直排是下面壓上面 */
const flat = (x, y, z, turn, s) => ({p:V(x, y, z), q:quat(-Q, turn, 0), s});
const B = {
  s:.62, st:.60, port:false,
  fit(port){ this.port = port; const s = this.s, st = this.st = port ? .292 : .60, L = (12 * st + (port ? CARD_H : 1)) * s, W = (port ? 4 * 1.09 : 4 * (CARD_H + .10)) * s; return port ? {w:W, h:L} : {w:L, h:W}; },
  /* 這門第 v 點擺哪。每張都斜靠在前一張上：上緣（橫排是左緣）墊高一張牌的厚度，另一頭貼桌。所以整條一樣高，不會越疊越高 */
  pose(k, v){
    const i = ROWS4.indexOf(k) - 1.5, s = this.s, st = this.st, span = this.port ? CARD_H : 1, up = THICK * span / st, t = Math.asin(up / span);
    const o = this.port ? flat(i * 1.09 * s, .002, (7 - v) * st * s, 0, s) : flat((v - 7) * st * s, .002, i * (CARD_H + .10) * s, 0, s);
    o.p.y += up / 2 * s; o.q.multiply(this.port ? quat(t, 0, 0) : quat(0, t, 0)); return o;
  },
  /* 推進去是從哪個方向來 */
  from(v){ const d = Math.sign(v - 7) * 1.15 * this.s; return this.port ? V(0, 0, -d) : V(d, 0, 0); }
};

/* ================= 座位 =================
   寬螢幕：第一家坐我左手邊、最後一家坐右手邊，其他人排在對面。下緣整個留給我自己，桌上的牌才放得大。
   直拿：對手一字排在桌子對面，寬度才夠 */
function spot(s){
  const n = G.n, b = S.box;
  if(S.port){ if(!s) return {x:-b.w / 2 + .34, z:b.h / 2 + .50, s:.40}; const m = n - 1, gap = S.gap || Math.min(1.30, (b.w + .5) / m); return {x:(s - (m + 1) / 2) * gap, z:-b.h / 2 - .68, s:.40, top:true}; }
  if(!s) return {x:-b.w / 2 + .30, z:b.h / 2 + .30, s:.46};
  if(s === 1 || s === n - 1){ const e = s === 1 ? -1 : 1; return {x:e * (b.w / 2 + .66), z:-.10, s:.46, side:e}; }
  const m = n - 3, gap = Math.min(2.3, (b.w + .9) / m); return {x:(s - 2 - (m - 1) / 2) * gap + .42, z:-b.h / 2 - .50, s:.46, top:true};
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
  const st = Math.min(w * (port ? .9 : .80), ((port ? W - 20 : short ? W - 40 - S.side * 2 : Math.min(W * .66, 1120)) - w) / Math.max(1, n - 1)), e = (n - 1) / 2, a = port || n < 2 ? 0 : Math.min(.024, .26 / n, .2 * h / (e * e * st)), drop = e * e * st * a * .5 + Math.sin(e * a) * w * .5;   /* 兩端垂下來多少：整把往上抬這麼多，下緣才不會被畫面切掉 */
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
let closed = new Set(), shown = null, stack = null;   /* closed＝接滿、暗下去的那幾門；shown＝結算時的擺法；stack＝還沒發，整副疊在桌子中間 */
function boardPose(id){
  const k = E.suitOf(id), v = E.rankOf(id), o = B.pose(k, v), dark = shown ? .62 : 0;
  o.dim = dark || (closed.has(k) ? .34 : 0); o.lit = dark ? 0 : .13; return o;
}
let where = new Map();
function index(){ where.clear(); G.hands.forEach((h, s) => { const l = s ? h : sortHand(h); l.forEach((id, i) => where.set(id, ["hand", s, i, l.length])); }); G.cover.forEach((c, s) => c.forEach((id, i) => where.set(id, ["pile", s, i, c.length]))); }
function home(id){
  if(stack) return stack.get(id);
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
  S = {r, scene, camera:new THREE.PerspectiveCamera(34, 1, .1, 80), maxAniso:r.capabilities.getMaxAnisotropy(), boxW:0, boxH:0, dirty:6, canvas, cards:null, D:4.6, safe:0, side:0}; X.bind(S); bindCard(S);
  const table = new THREE.Group(); scene.add(table); const t = roundTable(r, table); t.feltMat.color.setRGB(.030, .165, .092); t.feltMat.sheenColor = new THREE.Color().setRGB(.010, .055, .032); S.felt = t.feltMat;
  S.room = X.buildRoom(r, scene); S.room.g.children.forEach(o => { if(o.children.some(c => c.geometry && c.geometry.type === "ConeGeometry" && c.position.y > 6)) o.visible = false; });
  S.chairs = [];
  scene.add(new THREE.HemisphereLight(0x3a2a1c, 0x0e0906, .30));
  const lamp = new THREE.SpotLight(0xfff5ea, 112, 30, 1.0, .9, 2); lamp.position.set(-.4, 7.4, 1.0); lamp.target.position.set(0, 0, .1); lamp.castShadow = true; lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 2; lamp.shadow.camera.far = 16; lamp.shadow.bias = -.0004; lamp.shadow.normalBias = .004; lamp.shadow.radius = 3; scene.add(lamp, lamp.target); S.lamp = lamp; S.lampBase = 112;
  const fill = new THREE.DirectionalLight(0xfff4e4, .62); fill.position.set(1.4, 5.4, 9.5); scene.add(fill); S.fill = fill;
  const tex = u => { const x = new THREE.Texture(u); x.colorSpace = THREE.SRGBColorSpace; x.anisotropy = S.maxAniso; x.needsUpdate = true; return x; };
  S.im = deck(tex(art[0]), tex(art[1]), grid); scene.add(S.im); S.cards = Array.from({length:52}, (_, i) => new Card(i));
}
/* ⚠️ stage11 的後處理會拿 S.cards.values() 去開關接觸陰影（11 的牌才有）。這裡的牌沒有 .ao，所以 X 看到的那份要是空的 */
const forX = s => new Proxy(s, {get:(o, k) => k === "cards" || k === "dead" ? undefined : o[k], set:(o, k, v) => { o[k] = v; return true; }});

/* ================= 鏡頭 ================= 桌上的東西（牌陣、每家蓋的牌、對手手上那把）要整個進畫面，下面留給手牌 */
function frameTable(){
  S.gap = 0;
  const el = (S.port ? 66 : S.H < 480 ? 58 : 54) * Math.PI / 180, cam = S.camera; cam.fov = S.port ? 38 : 34; cam.aspect = S.W / S.H; cam.updateProjectionMatrix();
  const b = S.box, pts = [], add = (x, y, z) => pts.push([x, y, z]); for(const e of [-1, 1]){ add(e * b.w / 2, 0, b.h / 2); add(e * b.w / 2, 0, -b.h / 2); }
  for(let s = 0; s < G.n; s++){ const o = spot(s), m = o.s * .75; add(o.x - m, 0, o.z + m); add(o.x + m, 0, o.z - m); if(s){ const f = fanPose(s, 0, 1), w = S.port ? .3 : .42, h = f.s * .72; add(f.p.x - w, f.p.y + h, f.p.z); add(f.p.x + w, f.p.y + h, f.p.z); } }
  handSlots(S.port ? 13 : 1); const short = S.H < 480, padT = S.port ? 70 : short ? (G.n > 3 ? 20 : 52) : 34, padB = S.H - S.handTop + (S.port ? 42 : short ? 14 : 34), padX = S.port ? 8 : 40;
  const ty = Math.tan(cam.fov * Math.PI / 360), tx = ty * cam.aspect, ce = Math.cos(el), se = Math.sin(el), top = 1 - padT / S.H * 2, bot = -1 + padB / S.H * 2, wide = 1 - padX / S.W * 2; let d = 11, cv = 0;
  for(let k = 0; k < 60; k++){ let u = 0, v0 = 9, v1 = -9; const cy = cv * ce + d * se, cz = -cv * se + d * ce; for(const q of pts){ const dy = q[1] - cy, dz = q[2] - cz, z = -(dy * se + dz * ce), v = (dy * ce - dz * se) / z / ty; u = Math.max(u, Math.abs(q[0]) / z / tx); v0 = Math.min(v0, v); v1 = Math.max(v1, v); } cv += ((v0 + v1) / 2 - (top + bot) / 2) * d * ty * .8; d *= 1 + (Math.max(u / wide, (v1 - v0) / (top - bot)) - 1) * .7; }
  /* 直拿時高度先到頂，左右會剩：對手就往兩邊坐開，名牌才不會疊在一起 */
  if(S.port && G.n > 2){ const z = d - spot(1).z * ce; S.gap = Math.min(1.7, (2 * wide * tx * z - .66) / (G.n - 2)); }
  S.cam = {d, cv, el}; aim(d, cv, el);
}
function aim(d, cv, el){ const ce = Math.cos(el), se = Math.sin(el), c = S.camera; c.position.set(0, cv * ce + d * se, -cv * se + d * ce); c.lookAt(0, cv * ce, -cv * se); c.updateMatrixWorld(); }
function sizeUp(){ S.box = B.fit(S.port); seatChairs(); frameTable(); }
function seatChairs(){ for(let i = 1; i < 6; i++){ let c = S.chairs[i]; if(!c){ c = S.chairs[i] = S.room.chair(); S.scene.add(c); } c.visible = i < G.n; const m = G.n - 3, a = S.port ? Math.PI + (i - G.n / 2) * .42 : i === 1 ? Math.PI / 2 : i === G.n - 1 ? Math.PI * 1.5 : Math.PI + (i - 2 - (m - 1) / 2) * .46; c.position.set(-Math.sin(a) * 6.9, -X.TABLE_H, Math.cos(a) * 6.9); c.rotation.y = -a + Math.PI; } }
export function resize(){
  const p = S.canvas.parentNode, w = p.clientWidth, h = p.clientHeight; if(!w || !h || !G) return; S.W = S.boxW = w; S.H = S.boxH = h; S.port = w / h < 1; S.safe = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sab")) || 0; S.side = parseFloat(getComputedStyle(document.documentElement).getPropertyValue("--sal")) || 0;
  S.r.setPixelRatio(Math.min(devicePixelRatio || 1, w > 1400 ? 1.75 : 2)); S.r.setSize(w, h, false); sizeUp(); X.fxResize(); settle({now:true}); S.dirty = 5;
}

/* ================= 給外面用的 ================= */
export async function boot(canvas, art, cells){
  const im = u => new Promise((ok, no) => { const i = new Image(); i.onload = () => (i.decode ? i.decode() : Promise.resolve()).then(() => ok(i), () => ok(i)); i.onerror = () => no(new Error("牌面圖載不到")); i.src = u; });
  const a = await Promise.all(art.map(im)); while(!canvas.parentNode.clientWidth || !canvas.parentNode.clientHeight) await new Promise(r => setTimeout(r, 30));   /* 嵌在別的頁面裡時，剛載入的尺寸是 0 */
  build(canvas, a, await cells); X.bind(forX(S)); X.FX.mods = await X.fxLoad(); new ResizeObserver(() => { if(G) resize(); }).observe(canvas.parentNode); S.r.setAnimationLoop(frame);
}
export const setPlates = f => { S.onPlates = f; };
function dimLamp(to){ const a = S.lamp.intensity, b = S.lampBase * to; anim(420, k => { S.lamp.intensity = a + (b - a) * k; }); }

/* 換一局的第一步。舊局的等待與動畫一律作廢，還在等的都不會醒來 */
function clean(g){ era++; later.length = 0; anims.length = 0; G = g; legal = null; held = null; shown = null; stack = null; closed = new Set(); S.lamp.intensity = S.lampBase; S.im.visible = true; }
/* 還沒開打：椅子照人數擺，牌先不放——開場的大字正好壓在桌子中間，後面有一疊牌會像髒掉 */
export function idle(n){ clean(E.startHand(E.newMatch({n}), Array.from({length:52}, (_, i) => i))); pileUp(Array.from({length:52}, (_, i) => i)); S.im.visible = false; resize(); }
/* 整副疊在桌子中間，先發的在最上面 */
function pileUp(order){ stack = new Map(order.map((id, i) => [id, {p:V(0, .02 + (52 - i) * THICK * .62, 0), q:quat(Q, 0, 0), s:.62}])); }
/* 換到某一局的現在這個樣子；o.deal＝從發牌開始演，o.first＝先發給誰 */
export function load(g, o = {}){
  const first = !G, n = G && G.n; clean(g); closed = new Set(G.board.map((b, k) => b && b[0] === 1 && b[1] === 13 ? k : -1).filter(k => k >= 0)); 
  if(first || n !== G.n || o.resize) resize(); else settle({now:true});
  if(o.deal) return deal(o.first || 0); return Promise.resolve();
}
/* 發牌：一疊在桌子中間，一張一張飛到各家 */
async function deal(from){
  const order = []; for(let i = 0; i < 18; i++) for(let k = 0; k < G.n; k++){ const s = (from + k) % G.n, h = s ? G.hands[s] : sortHand(G.hands[0]); if(i < h.length) order.push(h[i]); }
  if(REDUCED){ settle({now:true}); return; }
  pileUp(order); settle({now:true}); stack = null; index(); await wait(160);
  order.forEach((id, i) => S.cards[id].go(home(id), {delay:i * 24, dur:360, arc:.5, e:ease.out, on:i % 2 ? null : () => snd.deal()})); await wait(52 * 24 + 380);
}
export function ask(o){ legal = o ? new Set(o.play || o.cover) : null; held = null; settle({dur:180}); }
export function hold(id){ if(held === id) return; held = id; settle({dur:id === null ? 160 : 90}); }
/* 手指底下是哪張。用「沒抬起來」的位置判斷，不然牌一抬就從手指底下跑掉 */
export function pick(x, y){ const h = sortHand(G.hands[0]); for(let i = h.length - 1; i >= 0; i--){ const o = S.slots[i], dx = x - o.x, dy = y - o.y, c = Math.cos(o.turn), s = Math.sin(o.turn), u = dx * c - dy * s, v = dx * s + dy * c; if(Math.abs(u) <= o.w / 2 && v <= o.h / 2 + 24 && v >= -o.h / 2 - o.h * .10) return h[i]; } return null; }
export const order = () => sortHand(G.hands[0]);
export const handTop = () => S.handTop - (legal ? S.slots[0].h * .085 : 0);
export const slot = id => { const o = S.slots[sortHand(G.hands[0]).indexOf(id)]; return o && {x:o.x, y:o.y, w:o.w, h:o.h}; };
const pv = V(0, 0, 0); const toScreen = p => { pv.copy(p).project(S.camera); return {x:(pv.x * .5 + .5) * S.W, y:(-pv.y * .5 + .5) * S.H}; };
/* 一張牌在畫面上的上緣與右緣 */
function edge(h){ let r = 0, t = 1e9; for(const x of [-.5, .5]) for(const y of [-.71, .71]){ const q = toScreen(V(x * h.s, y * h.s, 0).applyQuaternion(h.q).add(h.p)); r = Math.max(r, q.x); t = Math.min(t, q.y); } return {right:r, top:t}; }
/* 手機橫拿、五六個人：對面那一排擠到名牌左邊沒有地方（十個字的名字會只剩一個字）。打的時候移到自己那疊手牌的正上方，兩家隔多遠就有多寬 */
export const crowd = s => !S.port && S.H < 480 && G.n > 4 && spot(s).top;
/* 對面那一排的名牌要停在蓋著的牌上方：左邊那一家蓋的牌剛好伸到這裡 */
export function plate(s){ const o = spot(s); if(S.port) return s ? (p => ({x:p.x, y:p.y - (shown ? 6 : 0)}))(toScreen(V(o.x, 0, o.z + .36))) : (p => shown ? {x:14, y:p.y, side:1} : {x:p.x + 22, y:p.y, side:1})(toScreen(V(o.x + .1, 0, o.z))); if(!s) return (p => ({x:p.x, y:p.y, side:1}))(toScreen(V(o.x + .34, 0, o.z))); if(crowd(s) && !shown) return {x:toScreen(V(o.x, .2, o.z)).x, y:18, side:0}; if(o.top) return (p => ({x:p.x, y:shown ? p.y : Math.max(17, Math.min(p.y, edge(pilePose(s, 0)).top - 21)), side:-1}))(toScreen(V(o.x - 1.30, .2, o.z - .12))); const p = toScreen(V(o.x, 0, o.z + o.s * (S.H < 480 ? 1.32 : .98))); if(S.H < 480) p.x += o.side * 24; return p; }   /* 橫拿：桌子小、字不能跟著小，名牌往外挪才不會壓到桌上那條的頭尾 */
/* 兩張都背對著我的牌對調編號：位置、還沒走完的路一起換，看起來什麼都沒發生（連線時別人亮出來的牌，見 veil.js） */
export function swap(a, b){ const x = S.cards[a], y = S.cards[b]; for(const k of ["p", "q", "s", "dim", "lit", "seg", "goal", "hop", "dy"]){ const t = x[k]; x[k] = y[k]; y[k] = t; } x.fresh = y.fresh = true; wake(); }
/* 大廳、房間蓋在上面時整張桌子看不到：不畫。時鐘跟著停，所以進出都要換一局（load／idle）重來 */
export function doze(on){ if(S.asleep === on) return; S.asleep = on; lastT = 0; S.r.setAnimationLoop(on ? null : frame); wake(); }
/* 名牌最多可以多寬（朋友的名字最長十個字）。直拿照兩家隔多遠；左右兩家旁邊是空的，給定數；
   對面那一排的名牌在自己牌的左邊，量到左邊那一家最右的牌為止（結算時量他翻開的） */
export function room(s){
  const n = G.n; if(crowd(s)) return Math.min(210, plate(3).x - plate(2).x - 6); if(S.port) return n > 2 ? Math.min(210, plate(2).x - plate(1).x - 6) : 210; if(!s || s === 1 || s === n - 1) return S.H < 480 && !shown ? 130 : 210; if(s === 2) return 210;
  return Math.min(210, plate(s).x - Math.max(0, ...(shown ? G.cover : G.hands)[s - 1].map(id => edge(home(id)).right)) - 6);
}
export const size = () => ({W:S.W, H:S.H, port:S.port});
export const still = () => !anims.length && S.cards.every(c => !c.seg.length && !c.hop);
export const debug = () => ({S, G, X, home, clk});

/* ================= 演一手 ================= */
/* 低低地飛到旁邊，貼著桌面滑進去 */
export async function show(e){
  const c = S.cards[e.id], cover = e.t === "cover"; index(); S.slots = handSlots(G.hands[0].length); held = null; legal = null; const to = home(e.id); settle({skip:id => id === e.id, dur:300});
  if(REDUCED){ c.go(to); await wait(140); }
  else {
    const d = cover ? V(spot(e.s).x, 0, spot(e.s).z).normalize().multiplyScalar(e.s ? .55 : .7) : E.rankOf(e.id) === 7 ? V(0, 0, .8) : B.from(E.rankOf(e.id)), a = {p:to.p.clone().add(d), q:to.q, s:to.s};
    c.go(a, {dur:330, arc:.55, e:ease.out, on:() => snd.lift()}); c.go(to, {chain:true, dur:250, e:ease.io, on:() => cover ? snd.under() : snd.slide()}); await wait(CARD);
  }
  if(e.full) await finish(E.suitOf(e.id));
}
/* 一門十三張接滿：從 A 到 K 一張張亮過去，之後暗下去、留在桌上 */
async function finish(k){
  const line = Array.from({length:13}, (_, i) => E.idOf(k, i + 1)); await wait(120);
  if(!REDUCED) line.forEach((id, i) => { S.cards[id].jump(.42, i * 48, 420); if(!(i % 2)) later.push({t:clk + i * 48 + 60, fn:() => snd.run(i)}); });
  await wait(REDUCED ? 0 : 13 * 48 + 420); closed.add(k); settle({dur:380}); await wait(REDUCED ? 0 : FULL - 120 - 13 * 48 - 420);
}

/* ================= 翻蓋牌 =================
   就在各家面前翻。on(s, i, 點數) 一張翻開叫一次，名牌上的點數跟著加；i＝-1 是這一家翻完了 */
const faceUp = (o, i, n) => o.dy ? camPose(o.x0 + o.w / 2, o.y + i * o.dy, o.w, 0, i, .24, S.cam.d * .74) : camPose(n > 1 ? o.x0 + Math.min((o.x1 - o.x0 - o.w) / (n - 1), o.w * .72) * i + o.w / 2 : o.x0 + o.w / 2, o.y, o.w, 0, i, .24, S.cam.d * .74);
/* 靠近桌面、往下傾一點：正對著鏡頭的話，牌面那層薄塗佈剛好把吊燈反進眼睛，上緣那排的紅色會被洗成粉的 */
export async function reveal(on){
  const R = G.result, order = R.rank.slice().reverse(), up = new Set();
  /* 桌上翻：對面的從名牌右邊往右鋪，兩側的鋪在名牌上方，我的鋪在名牌下方。寬度不准伸到隔壁那家 */
  const short = S.H < 480, w = S.port ? 44 : short ? 38 : clamp(S.H * .072, 46, 68), h = w * CARD_H;
  const pos = s => {
    const o = spot(s), p = toScreen(V(o.x, .1, o.z)), q = plate(s), full = (G.cover[s].length - 1) * w * .72 + w; let x, y = p.y, lim = short ? 130 : 260;
    /* 直拿：對面一家只分到七十到一百九十點寬，橫著鋪數字會糊在一起。改從名牌底下往下疊，每張露出上緣那一條 */
    if(S.port && s){ const m = G.cover[s].length, w2 = 42, y0 = q.y + 26 + w2 * CARD_H / 2; return {x0:clamp(p.x - w2 / 2, 8, S.W - w2 - 8), y:y0, w:w2, dy:Math.min(17, (plate(0).y - 20 - y0 - w2 * CARD_H / 2) / Math.max(1, m - 1))}; }
    if(S.port){ return {x0:14, x1:14 + Math.min(full, S.W - 28), y:p.y + 62, w}; }
    if(o.top){
      const gap = G.n > 4 ? toScreen(V(o.x + Math.min(2.3, (S.box.w + .9) / (G.n - 3)), .1, o.z)).x - p.x : 999; x = q.x + 8; lim = Math.min(lim, gap - 96); y = Math.max(h / 2 + 6, q.y + 15 - h / 2);
      const most = Math.max(...G.cover.slice(2, G.n - 1).map(c => c.length));          /* 對面那一排要嘛都在旁邊、要嘛都在下面，看最多張的那家 */
      if((lim - w) / Math.max(1, most - 1) < w * .26 || lim < w + 24){ x = q.x - 78; y = q.y + 18 + h / 2; lim = gap - 10; }          /* 名牌右邊不夠放，改鋪在名牌下面 */
    } else if(s){ y = short && G.n > 4 ? q.y + 19 + h / 2 : q.y - 20 - h / 2; x = 0; } else { x = q.x; y = q.y + 19 + h / 2; }
    const wide = Math.min(full, lim); if(!s && !short) x = Math.max(8, Math.min(x, S.W / 2 - 165 - wide));          /* 中間下面是「誰贏」那行大字，我的牌往左讓 */
    if(s && !o.top) x = clamp(p.x - wide / 2, 8, S.W - wide - 8); return {x0:x, x1:x + wide, y, w}; };
  const flip = p => ({p:p.p, q:p.q.clone().multiply(quat(0, Math.PI, 0)), s:p.s, lit:p.lit, dim:p.dim});
  shown = (s, i, n, id) => { const p = Object.assign(faceUp(pos(s), i, n), {lit:.20, dim:.34}); return up.has(id) ? p : flip(p); };
  dimLamp(.62); settle({dur:460, delay:id => { const w = where.get(id); return w ? w[2] * 18 : 0; }}); snd.gather(); await wait(REDUCED ? 160 : 620);
  for(const s of order){ const l = G.cover[s]; let sum = 0; for(let i = 0; i < l.length; i++){ up.add(l[i]); S.cards[l[i]].go(home(l[i]), {dur:240, e:ease.io}); snd.flip(); sum += E.rankOf(l[i]); on(s, i, sum); await wait(REDUCED ? 40 : 105); } on(s, -1, sum); await wait(REDUCED ? 60 : 200); }
  await wait(160);
}
/* 畫質：自動＝照機器猜；其他是他自己選的 */
export function setFx(v){ X.FX.tier = v === "auto" ? X.fxTier() : v; X.fxBuild(); S.dirty = 4; }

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
