/* ============================================================
   麻將桌 — WebGL 呈現層
   ------------------------------------------------------------
   房間、桌布的絨、胡桃木、銅線、骰子、後處理都是 11 那一套（stage11.js，由腳本抄出來），
   這裡只做麻將才有的：方桌、144 張牌、中央的骰盅、每個動作怎麼動。

   規則引擎一句話都不在這裡。畫面自己記一份「桌上現在擺成什麼樣」（D），
   照引擎吐出來的事件一件一件演——引擎一步就走完了，畫面還在演中間，
   直接讀引擎的狀態來擺位的話，還沒演到的牌會先跑到終點。

   單位：U＝一張牌的寬。桌子這一整組（deck）縮成 U 倍放進 11 的房間。
   座位 r：0 我（+z）、1 下家（右）、2 對家、3 上家（左）。每個座位有自己的座標：
   lx 往他的右手邊、lz 往他身上，轉 r×90° 就到世界座標。
   ============================================================ */
import * as THREE from "three";
import * as X from "./stage11.js";
import { drawFace, FACE_W, FACE_H } from "./faces.js";
import { GLYPH } from "./glyphs.js";
import { kindOf, isFlower } from "./engine.js";
import { swapIds } from "./veil.js";
import * as W from "./motion.js";
import { squareRug } from "./rug.js";

export const U = .36;
export const TW = 1, TH = 1.34, TD = .84;             /* 台灣牌 36 號的比例：寬 : 高 : 厚 */
const STEP = 1.022;                                    /* 相鄰兩張的間距：真牌之間有一條看得到的縫 */
const A = 15.3;                                        /* 桌布半邊長 */
const Q = Math.PI / 2;
const WALL_Z = 9.12, WALL_R = 9.47;                    /* 牌牆離桌心多遠、右端第一墩在哪 */
const RIVER_IN = 3.11, RIVER_N = 6, RIVER_DZ = 1.385;  /* 海底：每人六張一排；RIVER_IN＝第一排靠中央那一邊 */
const MELD_Z = [11.02, 11.02, 12.1, 11.02], MELD_X = 10.1;                 /* 門前：亮出來的面子靠右、花靠左 */
/* 對家的門前退後一點：不然兩層高的牌牆會擋住他亮出來的牌 */
const HAND_Z = [0, 12.95, 13.95, 12.95], MY_Z = 14.5;
const EXPO = .92;
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

let S = null;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const eul = new THREE.Euler();
const qOf = (x, y, z, o) => new THREE.Quaternion().setFromEuler(eul.set(x, y, z, o || "YXZ"));
const SEATQ = [0, 1, 2, 3].map(r => qOf(0, r * Q, 0));

/* ================= 時鐘與補間 =================
   全部的動畫走同一個時鐘 clk，速度 rate 一調，牌、骰子、聲音、等待一起快慢——
   用 setTimeout 等的話，分頁切走時動畫停住、計時器照走，回來就錯位。 */
let clk = 0, rate = 1, lastT = 0;
const later = [];
export const after = (ms, fn) => { later.push({t:clk + ms, fn}); wake(); };
/* era：桌面整個換掉就加一（cut）。舊桌面上還在等的那一段，等到了也不准醒來繼續演 */
let era = 0;
export const wait = ms => { const mine = era; return new Promise(r => after(ms, () => { if(mine === era) r(); })); };
export const setRate = r => { rate = r; };
const E = {
  out:t => 1 - Math.pow(1 - t, 3), io:t => t < .5 ? 4*t*t*t : 1 - Math.pow(-2*t + 2, 3) / 2, in2:t => t * t,
  out5:t => 1 - Math.pow(1 - t, 5), lin:t => t, sine:t => .5 - .5 * Math.cos(Math.PI * t),
  back:t => { const c = 1.1, u = t - 1; return 1 + (c + 1) * u*u*u + c * u*u; }
};
const anims = [];                                       /* 不是牌的東西（鏡頭、骰盅、燈） */
export function anim(dur, fn, o){ o = o || {}; return new Promise(r => { anims.push({t0:clk + (o.delay || 0), dur:Math.max(1, dur), fn, ease:o.ease || E.out, r, keep:o.keep}); wake(); }); }
function wake(){ if(S) S.dirty = Math.max(S.dirty, 2); }

/* ================= 牌 ================= */
/* 每張牌：p 位置、q 姿勢、s 大小（都是 U 座標）；leg 是正在走的這一段、next 是排隊的；goal 是最後會停的地方。
   v／a 是現在的速度與加速度，e／de 是「離要轉到的姿勢還差多少」和它的變化率：半路改主意就從這裡接著走（motion.js），不會先停一下 */
const NIL = [0, 0, 0], arr = v => [v.x, v.y, v.z], arq = q => [q.x, q.y, q.z, q.w], quick = v => Math.abs(v[0]) + Math.abs(v[1]) + Math.abs(v[2]) > 1e-5;
const tx = [0, 0, 0], tv = [0, 0, 0], ta = [0, 0, 0], ry = [0], rv = [0], ra = [0], UPY = V(0, 1, 0);
class Tile{
  constructor(id){
    this.id = id; this.p = V(0, -4, 0); this.q = new THREE.Quaternion(); this.s = 1; this.leg = null; this.next = []; this.goal = null; this.v = [0, 0, 0]; this.a = [0, 0, 0]; this.e = [0, 0, 0]; this.de = [0, 0, 0];
    this.lift = 0; this.want = 0; this.lv = 0; this.glow = 0; this.wglow = 0; this.dim = 0; this.wdim = 0; this.hop = null;
  }
  rest(){ this.v = [0, 0, 0]; this.a = [0, 0, 0]; this.e = [0, 0, 0]; this.de = [0, 0, 0]; }
  put(o){ this.leg = null; this.next.length = 0; this.rest(); this.p.copy(o.p); this.q.copy(o.q); this.s = o.s || 1; this.goal = o; this.hop = null; this.air = 0; S.moved.add(this); wake(); }
  /* 去某個地方。沒給 chain 就是「現在改主意」：還沒走的不走了，正在走的走到新的這一段起步為止，速度接著用。
       dur       多久          delay／gap 晚多久起步／離上一段多久
       move      [從, 到]      橫著移動只在這一段時間裡（先提起來再走、到了上面再放下）
       via       [[毫秒, 位置]…] 中間經過哪裡，不停
       rise,axis [[毫秒, 高度]…] 另外往上提多少（axis 沒給就是桌面往上），頭尾都是 0；drop＝落地那一刻往下的速度，帶著速度到就是「拍下去」
       turn      [從, 到]，或一串 [從, 到, 姿勢]：什麼時候轉
       fall      越來越快、到了當場停（推倒）      spring 用彈簧走（true 或快慢） */
  go(o, k){
    k = k || {}; const last = this.next.length ? this.next[this.next.length - 1] : this.leg; let t0 = clk + (k.delay || 0);
    if(k.chain && last) t0 = Math.max(t0, last.t1 + (k.gap || 0)); else if(!k.chain) this.next.length = 0;
    if(REDUCED) k = {dur:1, on:k.on, end:k.end};      /* 減少動態：不滑，直接到 */
    const dur = k.spring ? 9 / (k.spring === true ? W.STIFF : k.spring) : Math.max(1, k.dur || 300);
    this.next.push({t0, t1:t0 + dur, dur, to:o, k}); this.goal = o; wake(); return t0 + dur;
  }
  get busy(){ return this.leg !== null || this.next.length > 0; }
  /* 起步：從現在的位置、姿勢、速度把整條路算好 */
  start(g){
    const k = g.k, from = arr(this.p), to = arr(g.to.p), w = k.spring === true ? W.STIFF : k.spring, D = g.dur;
    if(this.leg && this.leg.rot) this.e = W.log(W.mul(arq(this.q), W.inv(this.leg.rot.q)));
    if(w) g.path = W.spring(from, to, this.v, w);
    else{ let [a, b] = k.move || [0, D]; if(quick(this.v)) a = 0; g.a = a; const T = [0], X = [from]; for(const [t, p] of k.via || []) if(t - a > 20){ T.push(t - a); X.push(arr(p)); } T.push(b - a); X.push(to); g.path = W.spline(T, X, this.v, this.a, k.fall ? to.map((x, i) => (x - from[i]) * 2 / (b - a)) : k.hit || NIL); }
    g.up = k.rise ? W.lift([0, ...k.rise.map(x => x[0]), D], [0, ...k.rise.map(x => x[1]), 0], k.drop) : null; g.ax = k.axis || UPY;
    g.turns = w ? [[0, D, g.to.q]] : !k.turn ? [[0, D, g.to.q]] : (typeof k.turn[0] === "number" ? [k.turn] : k.turn).map(([a, b, q]) => [a, b, q || g.to.q]); g.w = w; g.s0 = this.s; g.rot = this.leg ? this.leg.rot : null; this.leg = g; if(k.on) k.on();
  }
  /* 換到下一個要轉到的姿勢：轉速照舊 */
  face(g, a, b, q){ const to = arq(q), [e, de] = g.rot && quick(this.de) ? W.spin(this.e, this.de, g.rot.q, to) : [W.log(W.mul(arq(this.q), W.inv(to))), NIL]; g.rot = {q:to, t0:a, f:g.w ? W.spring(e, NIL, de, g.w) : W.spline([0, b - a], [e, NIL], de, NIL, g.k.fall ? e.map(x => -x * 2 / (b - a)) : NIL)}; }
  walk(g, t){
    g.path.at(Math.max(0, t - (g.a || 0)), tx, tv, ta); if(t < (g.a || 0)) tv.fill(0), ta.fill(0); this.p.set(tx[0], tx[1], tx[2]);
    if(g.up){ g.up.at(t, ry, rv, ra); this.p.addScaledVector(g.ax, ry[0]); const x = g.ax; tv[0] += x.x * rv[0]; tv[1] += x.y * rv[0]; tv[2] += x.z * rv[0]; ta[0] += x.x * ra[0]; ta[1] += x.y * ra[0]; ta[2] += x.z * ra[0]; }
    for(let i = 0; i < 3; i++){ this.v[i] = tv[i]; this.a[i] = ta[i]; }
    while(g.turns.length && (t >= g.turns[0][0] || quick(this.de))){ const [a, b, q] = g.turns.shift(); this.face(g, Math.min(a, t), Math.max(b, t + 1), q); }
    if(g.rot){ g.rot.f.at(t - g.rot.t0, tx, tv); for(let i = 0; i < 3; i++){ this.e[i] = tx[i]; this.de[i] = tv[i]; } const q = W.mul(W.exp(this.e), g.rot.q); this.q.set(q[0], q[1], q[2], q[3]).normalize(); }
    const k = Math.min(1, t / g.dur); this.s = g.s0 + ((g.to.s || 1) - g.s0) * k * k * (3 - 2 * k);
  }
  /* 這一格走到哪。dt＝螢幕真的過了幾毫秒：手指底下的反應不跟著牌局的快慢 */
  step(dt){
    let moved = false;
    for(;;){
      if(this.next.length && clk >= this.next[0].t0){ if(this.leg){ if(this.leg.t1 <= this.next[0].t0 + 1) this.done(); else this.walk(this.leg, this.next[0].t0 - this.leg.t0); } this.start(this.next.shift()); moved = true; }
      const g = this.leg; if(!g) break; moved = true; if(clk < g.t1){ this.walk(g, clk - g.t0); break; }
      this.done(); if(!this.next.length || clk < this.next[0].t0) break;
    }
    /* 抬起（滑過、選中）是彈簧不是補間：手指進進出出時從眼前的位置接著走 */
    if(this.want !== this.lift || this.lv){
      [this.lift, this.lv] = W.follow(this.lift, this.lv, this.want, dt); if(Math.abs(this.want - this.lift) < .002 && Math.abs(this.lv) < .00002){ this.lift = this.want; this.lv = 0; } moved = true;
    }
    if(this.glow !== this.wglow){ this.glow += (this.wglow - this.glow) * (1 - Math.exp(-dt / 130)); if(Math.abs(this.glow - this.wglow) < .004) this.glow = this.wglow; moved = true; }
    if(this.dim !== this.wdim){ this.dim += (this.wdim - this.dim) * (1 - Math.exp(-dt / 160)); if(Math.abs(this.dim - this.wdim) < .004) this.dim = this.wdim; moved = true; }
    if(this.hop){ moved = true; if(clk > this.hop.t0 + this.hop.T * 1.5) this.hop = null; }
    return moved;
  }
  done(){ const g = this.leg; if(!g) return; this.leg = null; this.rest(); this.p.copy(g.to.p); this.q.copy(g.to.q); this.s = g.to.s || 1; if(g.k.end) g.k.end(); }
  /* 抬著的牌要拿走了：抬起的高度併進位置，從眼睛看到的地方出發 */
  grab(){ if(this.lift){ this.p.copy(seen(this)); if(this.lv && !this.busy){ off.set(0, this.lv * .42 * this.s, 0).applyQuaternion(this.q); this.v = [this.v[0] + off.x / rate, this.v[1] + off.y / rate, this.v[2] + off.z / rate]; /* 還在往上抬的時候就打出去了：抬的速度也接著用 */ } this.lift = 0; this.lv = 0; } this.want = 0; }
  /* 原地跳一下（旁邊有東西拍在桌上）：跳起來、落下、再小小彈一次。疊在位置上面，不算在移動，牌局的帳不受影響 */
  jump(h, delay, rx, rz){ if(this.hop && this.hop.h > h && clk < this.hop.t0 + this.hop.T) return; this.hop = {t0:clk + (delay || 0), h, T:70 + 250 * Math.sqrt(h), rx:rx || 0, rz:rz || 0}; wake(); }
}

/* 幾何：圓角方塊。part 告訴著色器這個頂點要讀圖集的哪一格：1 正面（牌面）、2 背面（竹絲）、0 側面（空白） */
function tileGeo(seg, R){
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1).toNonIndexed();
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, part = new Float32Array(pos.count);
  const H = [TW / 2, TH / 2, TD / 2], half = 1 / (seg * 2 + 1) / 2;
  const v = V(), n = V();
  for(let i = 0; i < pos.count; i++){
    v.fromBufferAttribute(pos, i); const face = Math.abs(nor.getZ(i)) > .5 ? Math.sign(nor.getZ(i)) : 0;
    /* 除了正中間那一格，其他切線全部擠到圓角上 */
    const c = V(Math.sign(v.x), Math.sign(v.y), Math.sign(v.z));
    n.set(...["x", "y", "z"].map(a => { const u = Math.abs(v[a]); return u <= half + 1e-6 ? 0 : (u - half) / (.5 - half) * c[a]; }));
    n.normalize();
    const px = c.x * (H[0] - R) + n.x * R, py = c.y * (H[1] - R) + n.y * R, pz = c.z * (H[2] - R) + n.z * R;
    pos.setXYZ(i, px, py, pz); nor.setXYZ(i, n.x, n.y, n.z);
    uv.setXY(i, px / TW + .5, py / TH + .5); part[i] = face > 0 ? 1 : face < 0 ? 2 : 0;
  }
  g.setAttribute("aPart", new THREE.BufferAttribute(part, 1)); g.clearGroups();
  g.computeBoundingSphere();
  return g;
}
const COLS = 8, ROWS = 6, BLANK = 42, BAMBOO = 43;
/* 圖集：顏色一張、法線一張。刻痕＝同一份路徑畫成灰階高度、糊開邊緣、再轉法線——
   漆是填在刻痕裡的，光斜斜照過來筆畫邊上會有一道亮、一道暗，這是「刻的」跟「印的」差別所在 */
function atlas(aniso, size){
  const cw = size / COLS, ch = size / ROWS;
  const mk = () => { const c = document.createElement("canvas"); c.width = c.height = size; return [c, c.getContext("2d", {willReadFrequently:true})]; };
  const [cc, cg] = mk(), [hc, hg] = mk();
  cg.fillStyle = "#fff"; cg.fillRect(0, 0, size, size); hg.fillStyle = "#fff"; hg.fillRect(0, 0, size, size);
  for(let k = 0; k < 42; k++) for(const [g, mono] of [[cg, null], [hg, "#000"]]){
    g.save(); g.translate((k % COLS) * cw, (k / COLS | 0) * ch); g.beginPath(); g.rect(0, 0, cw, ch); g.clip();
    /* 牌面四周留 7%：圖案刻到圓角上就不像真牌了 */
    g.translate(cw * .07, ch * .065); g.scale(cw * .86 / FACE_W, ch * .87 / FACE_H); drawFace(g, k, mono); g.restore();
  }
  /* 牌背的竹絲：細直紋，深淺不一 */
  const bx = (BAMBOO % COLS) * cw, by = (BAMBOO / COLS | 0) * ch, r = X.mulberry32(9);
  for(let x = 0; x < cw; x += 1){ const v = 232 + r() * 23 - (r() < .12 ? 26 : 0); cg.fillStyle = `rgb(${v},${v},${v})`; cg.fillRect(bx + x, by, 1, ch);
    const h = 226 + r() * 29; hg.fillStyle = `rgb(${h},${h},${h})`; hg.fillRect(bx + x, by, 1, ch); }
  const src = hg.getImageData(0, 0, size, size).data, n = size * size;
  let a = new Float32Array(n), b = new Float32Array(n);
  for(let i = 0; i < n; i++) a[i] = src[i * 4] / 255;
  const rad = size >= 2048 ? 2 : 1, w = 1 / (rad * 2 + 1);
  for(let pass = 0; pass < 2; pass++){
    for(let y = 0; y < size; y++){ const o = y * size; let s = 0; for(let x = -rad; x <= rad; x++) s += a[o + Math.max(0, x)];
      for(let x = 0; x < size; x++){ b[o + x] = s * w; s += a[o + Math.min(size - 1, x + rad + 1)] - a[o + Math.max(0, x - rad)]; } }
    for(let x = 0; x < size; x++){ let s = 0; for(let y = -rad; y <= rad; y++) s += b[Math.max(0, y) * size + x];
      for(let y = 0; y < size; y++){ a[y * size + x] = s * w; s += b[Math.min(size - 1, y + rad + 1) * size + x] - b[Math.max(0, y - rad) * size + x]; } }
  }
  const [nc, ng] = mk(), im = ng.createImageData(size, size), d = im.data, K = size >= 2048 ? 3.4 : 2.2;
  for(let y = 0; y < size; y++) for(let x = 0; x < size; x++){
    const i = y * size + x, l = a[y * size + Math.max(0, x - 1)], rr = a[y * size + Math.min(size - 1, x + 1)], u = a[Math.max(0, y - 1) * size + x], dn = a[Math.min(size - 1, y + 1) * size + x];
    const nx = (l - rr) * K, ny = (dn - u) * K, L = 1 / Math.sqrt(nx * nx + ny * ny + 1), j = i * 4;
    d[j] = (nx * L * .5 + .5) * 255; d[j + 1] = (ny * L * .5 + .5) * 255; d[j + 2] = (L * .5 + .5) * 255; d[j + 3] = 255;
  }
  ng.putImageData(im, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); if(srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = aniso; return t; };
  return {map:T(cc, true), nor:T(nc, false)};
}
function tileMat(tex){
  const cell = k => new THREE.Vector2(k % COLS, k / COLS | 0);
  const u = {uGrid:{value:new THREE.Vector2(COLS, ROWS)}, uBlank:{value:cell(BLANK)}, uBamb:{value:cell(BAMBOO)}, uCut:{value:-TD / 2 + TD * .34},
    uBody:{value:new THREE.Color(0xfffaf0)}, uBack:{value:new THREE.Color(0x0c8a63)}};
  const m = new THREE.MeshPhysicalMaterial({map:tex.map, normalMap:tex.nor, normalScale:new THREE.Vector2(1.1, 1.1),
    roughness:.42, metalness:0, specularIntensity:.45, envMapIntensity:1, clearcoat:.32, clearcoatRoughness:.22,
    clearcoatNormalMap:tex.nor, clearcoatNormalScale:new THREE.Vector2(.7, .7)});
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", "#include <common>\nattribute float aPart; attribute vec2 aFace; attribute vec2 aFx; uniform vec2 uGrid, uBlank, uBamb; varying vec3 vLoc; varying vec2 vFx;")
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vec2 cellK = aPart > 1.5 ? uBamb : aPart > .5 ? aFace : uBlank;
        vec2 qK = aPart > .5 ? vec2(uv.x, 1. - uv.y) * .98 + .01 : vec2(.5);
        vec2 tK = (cellK + qK) / uGrid; tK.y = 1. - tK.y;
        vMapUv = tK; vNormalMapUv = tK; vClearcoatNormalMapUv = tK; vLoc = position; vFx = aFx;`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", "#include <common>\nuniform vec3 uBody, uBack; uniform float uCut; varying vec3 vLoc; varying vec2 vFx;")
      .replace("#include <map_fragment>", `#include <map_fragment>
        float bodyK = smoothstep(uCut - .007, uCut + .007, vLoc.z);
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.45));
        diffuseColor.rgb *= mix(uBack, uBody, bodyK) * (1. - .30 * (1. - smoothstep(.0, .016, abs(vLoc.z - uCut))));`)
      /* 牌身是半透的樹脂：背光那一側也有一點點亮，不會死黑 */
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float rimK = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
        totalEmissiveRadiance += diffuseColor.rgb * .022 + vec3(1., .70, .30) * vFx.x * (.16 * diffuseColor.rgb + .62 * rimK * smoothstep(.0, .3, diffuseColor.g));`)
      .replace("#include <opaque_fragment>", "outgoingLight *= 1. - vFx.y;\n#include <opaque_fragment>");
  };
  return m;
}

/* ================= 桌子 ================= */
/* 圓角方框沿著剖面掃一圈：prof 每點是 [往外多少, 高度] */
function frameGeo(half, rc, prof, arc){
  const ring = [], n = arc || 14;
  for(let c = 0; c < 4; c++) for(let i = 0; i <= n; i++) ring.push([c, (c + i / n) * Q]);
  const pos = [], uv = [], idx = []; let len = 0;
  const pt = (d, j) => { const [c, a] = ring[j % ring.length], k = half - rc, cx = [k, -k, -k, k][c], cz = [k, k, -k, -k][c]; return [cx + Math.cos(a) * (rc + d), cz + Math.sin(a) * (rc + d)]; };
  let pv = 0; const vs = prof.map((p, i) => { if(i) pv += Math.hypot(p[0] - prof[i - 1][0], p[1] - prof[i - 1][1]); return pv; });
  for(let j = 0; j <= ring.length; j++){
    if(j){ const a = pt(0, j - 1), b = pt(0, j); len += Math.hypot(a[0] - b[0], a[1] - b[1]); }
    prof.forEach((p, i) => { const q = pt(p[0], j); pos.push(q[0], p[1], q[1]); uv.push(len, vs[i] / pv); });
  }
  const m = prof.length;
  for(let j = 0; j < ring.length; j++) for(let i = 0; i < m - 1; i++){ const a = j * m + i, b = a + m; idx.push(a, a + 1, b, b, a + 1, b + 1); }
  const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
  return {g, len};
}
function rrect(half, rc){ const s = new THREE.Shape(), k = half; s.moveTo(-k + rc, -k); s.lineTo(k - rc, -k); s.absarc(k - rc, -k + rc, rc, -Q, 0); s.lineTo(k, k - rc); s.absarc(k - rc, k - rc, rc, 0, Q); s.lineTo(-k + rc, k); s.absarc(-k + rc, k - rc, rc, Q, 2 * Q); s.lineTo(-k, -k + rc); s.absarc(-k + rc, -k + rc, rc, 2 * Q, 3 * Q); return s; }
function feltSq(){
  const N = 1024, cv = document.createElement("canvas"); cv.width = cv.height = N;
  const g = cv.getContext("2d"), im = g.createImageData(N, N), d = im.data, mot = X.sampler(X.noiseField(256, 6, 4, 11), 256), fine = X.mulberry32(5);
  for(let y = 0; y < N; y++) for(let x = 0; x < N; x++){
    const dx = Math.abs(x / N - .5) * 2, dy = Math.abs(y / N - .5) * 2, r = Math.min(1.2, Math.hypot(dx, dy)), e = 1 - Math.max(dx, dy);
    let v = .93 - .20 * Math.pow(r, 2); if(e < .02) v *= 1 - (1 - e / .02) * .45;
    v *= 1 + (mot(x / N * 3, y / N * 3) - .5) * .16 + (fine() - .5) * .05;
    const c = Math.max(0, Math.min(255, v * 255)), i = (y * N + x) * 4; d[i] = d[i+1] = d[i+2] = c; d[i+3] = 255;
  }
  g.putImageData(im, 0, 0); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; return t;
}
/* 11 的桌布顏色：梅花那一門的深綠（oklch .245 .042 168）。麻將桌固定一個顏色，不跟著牌變 */
export const FELT = {green:[.292, .056, 165], wine:[.268, .070, 18], navy:[.275, .052, 256]};
export const BACK = {green:0x02704a, amber:0xb86f12, blue:0x14569c};
function oklch(L, C, h){
  const r = h * Math.PI / 180, a = C * Math.cos(r), b = C * Math.sin(r), l = (L + .3963377774*a + .2158037573*b) ** 3, m = (L - .1055613458*a - .0638541728*b) ** 3, s = (L - .0894841775*a - 1.2914855480*b) ** 3;
  return new THREE.Color().setRGB(Math.max(0, 4.0767416621*l - 3.3077115913*m + .2309699292*s), Math.max(0, -1.2684380046*l + 2.6097574011*m - .3413193965*s), Math.max(0, -.0041960863*l - .7034186147*m + 1.7076147010*s), THREE.LinearSRGBColorSpace);
}
function glyphTex(ch, size, pad){
  const cv = document.createElement("canvas"); cv.width = cv.height = size; const g = cv.getContext("2d"), k = size * (1 - (pad || .12) * 2) / 1000;
  g.translate(size / 2, size / 2); g.scale(k, k); g.fillStyle = g.strokeStyle = "#fff"; g.lineWidth = 30; g.lineJoin = "round"; const p = new Path2D(GLYPH[ch][0]); g.fill(p); g.stroke(p);
  const t = new THREE.CanvasTexture(cv); t.anisotropy = S ? S.maxAniso : 8; return t;
}

/* 房間裡有八盞燈，畫面上每一點原本要替每一盞各算一次反光；壁燈和蠟燭照不到桌子，加進去的是零，算還是照算。照不到就跳過：畫面不變，畫一次桌子省掉將近一半 */
THREE.ShaderChunk.lights_fragment_begin = THREE.ShaderChunk.lights_fragment_begin.replaceAll("RE_Direct( directLight,", "if ( directLight.visible ) RE_Direct( directLight,");

function build(canvas){
  const r = new THREE.WebGLRenderer({canvas, antialias:true, powerPreference:"high-performance"});
  r.setPixelRatio(Math.min(devicePixelRatio || 1, 2)); r.shadowMap.enabled = true;
  X.FX.tier = X.fxTier(); const low = X.FX.tier === "low";
  r.shadowMap.type = low ? THREE.PCFShadowMap : THREE.VSMShadowMap; r.shadowMap.autoUpdate = false;      /* 影子哪一格要重算：shadeOnce */
  /* 近的先畫：被桌子、椅子、人擋住的牆和地板就不用上色。照原本的（同一種材質排一起）常常先畫好整面牆再蓋掉 */
  r.setOpaqueSort((a, b) => a.groupOrder - b.groupOrder || a.renderOrder - b.renderOrder || a.z - b.z || a.id - b.id);
  /* 11 用 AgX（撲克牌是紙，壓一點飽和度比較像燈下的紙）。麻將牌是白樹脂填漆，AgX 會把白壓成灰、紅洗成粉——
     換成 Khronos 的 Neutral：亮部才收，漆的顏色原樣出來 */
  r.toneMapping = THREE.NeutralToneMapping; r.toneMappingExposure = EXPO;
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x07050a); scene.environment = X.makeEnv(r); scene.environmentIntensity = .46;
  const camera = new THREE.PerspectiveCamera(36, 1, .1, 80);
  const maxAniso = r.capabilities.getMaxAnisotropy();
  S = {r, scene, camera, maxAniso, boxW:0, boxH:0, dirty:6, moved:new Set(), xs:1, last:0};
  X.bind(S); scene.onBeforeRender = shadeOnce;
  /* 顯示卡連線斷掉再回來（手機切出去一陣子）：反光用的那張是現場畫在顯示卡裡的，回來是空的，人和手牌會暗一截，重畫一張 */
  canvas.addEventListener("webglcontextrestored", () => { scene.environment.dispose(); scene.environment = X.makeEnv(r); S.dirty = 6; });

  const deck = new THREE.Group(); deck.scale.setScalar(U); scene.add(deck); S.deck = deck;
  /* 桌布 */
  const nap = X.heightToNormal(X.napHeight(), 2.2); nap.repeat.set(11, 11);
  const fg = new THREE.ShapeGeometry(rrect(A, 1.5), 16), fp = fg.attributes.position, fu = fg.attributes.uv; for(let i = 0; i < fp.count; i++) fu.setXY(i, fp.getX(i) / A / 2 + .5, fp.getY(i) / A / 2 + .5);
  S.feltMat = new THREE.MeshPhysicalMaterial({map:feltSq(), roughness:.97, metalness:0, normalMap:nap, normalScale:new THREE.Vector2(.55, .55), specularIntensity:.18, sheen:.46, sheenRoughness:.62, anisotropy:.45, anisotropyRotation:Q});
  const felt = new THREE.Mesh(fg, S.feltMat); felt.rotation.x = -Q; felt.receiveShadow = true; deck.add(felt);
  /* 桌沿：跟 11 同一個剖面（圓弧收邊、上一層薄漆），只是掃的是圓角方框 */
  const W = .46 / U, R0 = .13 / U, D = .30 / U, LIP = .016 / U, prof = [[-.01, -.04], [-.01, LIP], [.16, LIP + .012]];
  for(let i = 0; i <= 7; i++){ const a = i / 7 * Q; prof.push([W - R0 + Math.sin(a) * R0, LIP + .012 - R0 + Math.cos(a) * R0]); }
  prof.push([W, -D + .11], [W - .11, -D], [-.8, -D]);
  const rim = frameGeo(A, 1.5, prof, 18), wood = X.woodTex(), pore = X.heightToNormal(X.poreHeight(), 1.5);
  for(const t of [wood, pore]){ t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3 / rim.len, 1); t.anisotropy = maxAniso; }
  S.woodMat = new THREE.MeshPhysicalMaterial({map:wood, roughness:.40, metalness:0, normalMap:pore, normalScale:new THREE.Vector2(.7, .7), envMapIntensity:1.15, clearcoat:.62, clearcoatRoughness:.16, clearcoatNormalMap:pore, clearcoatNormalScale:new THREE.Vector2(.25, .25)});
  const rimM = new THREE.Mesh(rim.g, S.woodMat); rimM.receiveShadow = rimM.castShadow = true; deck.add(rimM);
  const brass = new THREE.MeshStandardMaterial({color:0xC9A552, metalness:.92, roughness:.26, side:THREE.DoubleSide}); S.brass = brass;
  const tube = []; for(let i = 0; i <= 8; i++){ const a = i / 8 * Math.PI; tube.push([-Math.cos(a) * .036 - .02, LIP - .012 + Math.sin(a) * .036]); }
  deck.add(new THREE.Mesh(frameGeo(A, 1.5, tube, 18).g, brass));
  const leg = new THREE.Mesh(new THREE.CylinderGeometry(3.7, 4.7, (X.TABLE_H - .3) / U, 48), new THREE.MeshStandardMaterial({color:0x17140f, roughness:.85})); leg.position.y = -D - (X.TABLE_H - .3) / U / 2; leg.castShadow = leg.receiveShadow = true; deck.add(leg);

  /* 房間、椅子、燈：11 原樣，地毯換成正方的。桌子大一圈，椅子往後挪 */
  S.room = X.buildRoom(r, scene); squareRug(S.room.g);
  /* 吊燈是圓桌那個鏡位的東西；方桌的鏡頭比較高，燈罩會切掉畫面上緣 */
  S.room.g.children.forEach(o => { if(o.children.some(c => c.geometry && c.geometry.type === "ConeGeometry" && c.position.y > 6)) o.visible = false; });
  for(let i = 0; i < 4; i++){ const c = S.room.chair(), a = i * Q; c.position.set(Math.sin(a) * 7.55, -X.TABLE_H, Math.cos(a) * 7.55); c.rotation.y = a + Math.PI; scene.add(c); fuse(c); if(!i) c.visible = false; }
  scene.add(new THREE.HemisphereLight(0x3a2a1c, 0x0e0906, .30));
  const lamp = new THREE.SpotLight(0xfff0dc, 128, 30, 1.06, .9, 2); lamp.position.set(-.5, 7.4, .4); lamp.target.position.set(0, 0, .2); lamp.castShadow = true;
  lamp.shadow.mapSize.set(2048, 2048); lamp.shadow.camera.near = 2; lamp.shadow.camera.far = 16; lamp.shadow.bias = low ? -.0005 : 0; lamp.shadow.normalBias = low ? .012 : .02; lamp.shadow.radius = low ? 3 : 4; lamp.shadow.blurSamples = low ? 8 : 12;
  scene.add(lamp, lamp.target); S.lamp = lamp; S.lampBase = 128;
  const fill = new THREE.DirectionalLight(0xfff4e4, 1.35); fill.position.set(1.4, 5.4, 9.5); scene.add(fill); S.fill = fill; S.fillBase = 1.35; S.envBase = .46;

  /* 牌 */
  const tex = atlas(maxAniso, low && devicePixelRatio < 2.5 ? 1024 : 2048), geo = tileGeo(3, .085);
  const im = new THREE.InstancedMesh(geo, tileMat(tex), 144); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  const face = new Float32Array(288); for(let i = 0; i < 144; i++){ const k = kindOf(i); face[i * 2] = k % COLS; face[i * 2 + 1] = k / COLS | 0; }
  geo.setAttribute("aFace", new THREE.InstancedBufferAttribute(face, 2)); S.fxA = new THREE.InstancedBufferAttribute(new Float32Array(288), 2); S.fxA.setUsage(THREE.DynamicDrawUsage); geo.setAttribute("aFx", S.fxA);
  deck.add(im); S.im = im; S.tiles = Array.from({length:144}, (_, i) => new Tile(i));

  buildConsole(deck); buildSlots(deck); buildRing(deck); buildRack(deck);
  S.marker = puck(); deck.add(S.marker);
  setLook("green", "green");
}
export function setLook(felt, back){
  const [L, C, h] = FELT[felt] || FELT.green; S.feltMat.color.copy(oklch(L, C, h)); S.feltMat.sheenColor.copy(oklch(L + .16, C * 1.1, h));
  S.im.material.userData.u.uBack.value.setHex(BACK[back] || BACK.green); wake();
}

/* 一張椅子是三十二塊拼起來的，每一塊要叫顯示卡畫一次；三張椅子連影子快兩百次，占整桌一半。椅子只會整張搬，不會拆開動：同一種材質併成一塊，一張剩四塊 */
function fuse(top){
  top.updateMatrixWorld(true); const inv = top.matrixWorld.clone().invert(), L = new Map(); top.traverse(o => { if(o.isMesh) L.set(o.material, (L.get(o.material) || []).concat(o)); }); top.clear();
  for(const [m, list] of L){
    const g = new THREE.BufferGeometry(), A = {position:[], normal:[], uv:[]}, I = [];
    for(const o of list){ const q = o.geometry.clone().applyMatrix4(mtx.multiplyMatrices(inv, o.matrixWorld)), n = A.position.length / 3, i = q.index; for(let k = 0, e = (i || q.attributes.position).count; k < e; k++) I.push(n + (i ? i.getX(k) : k)); for(const k in A) for(const v of q.attributes[k].array) A[k].push(v); }
    for(const k in A) g.setAttribute(k, new THREE.Float32BufferAttribute(A[k], k === "uv" ? 2 : 3)); g.setIndex(I); const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; top.add(o);
  }
}

/* 影子只在真的不一樣了才重算。照原本的，每畫一次場景就重算一次：電腦上一格要畫兩次（一次上色、一次量凹凸），等於同一張影子算兩遍；
   只有人在呼吸、火在跳、靜下來疊細的那幾格，影子根本沒變也照算。會投影的東西全部跟上次比一遍（位置、形狀、多了、少了），比一遍比重算便宜幾百倍 */
const cast = []; let book = null;      /* 哪一本影子算的：顯示卡連線斷掉再回來（手機切出去一陣子）會換一本新的，舊的那張是空的，不重算整張桌子就一直黑著 */
function shadeOnce(r, scene){
  if(scene.overrideMaterial) return; let n = 0, fresh = !S.lamp.shadow.map || r.shadowMap !== book; book = r.shadowMap; const put = v => { if(cast[n] !== v){ cast[n] = v; fresh = true; } n++; };
  scene.traverseVisible(o => { if(!o.castShadow) return; put(o.id); for(const v of o.matrixWorld.elements) put(v); if(o.isSkinnedMesh) fresh = true; const g = o.geometry; if(g){ put(g.id); put(g.attributes.position.version); if(o.isInstancedMesh){ put(o.count); put(o.instanceMatrix.version); } } });
  if(cast.length !== n){ cast.length = n; fresh = true; } if(fresh) r.shadowMap.needsUpdate = true;
}

/* 中央：黑玻璃座、銅框、玻璃罩裡三顆骰子；四邊是四家的風，輪到誰那一邊亮。
   真的電動桌就是這樣：看桌子中間就知道輪到誰，不用另外浮一塊字 */
function buildConsole(deck){
  const g = new THREE.Group(); deck.add(g); S.con = g;
  const H = 2.72, top = .2;
  const glass = new THREE.MeshPhysicalMaterial({color:0x090b0c, roughness:.16, metalness:0, clearcoat:1, clearcoatRoughness:.05, envMapIntensity:.9});
  const body = new THREE.Mesh(new THREE.ExtrudeGeometry(rrect(H, .7), {depth:3, bevelEnabled:true, bevelSize:.05, bevelThickness:.05, bevelSegments:3, curveSegments:12}), glass);
  body.rotation.x = -Q; body.position.y = top - 3.05; body.castShadow = body.receiveShadow = true; g.add(body);
  const pr = []; for(let i = 0; i <= 8; i++){ const a = i / 8 * Math.PI; pr.push([-Math.cos(a) * .07 + .04, top - .02 + Math.sin(a) * .07]); }
  const fr = new THREE.Mesh(frameGeo(H, .7, pr, 12).g, S.brass); fr.castShadow = true; g.add(fr);
  const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.2, .07, 10, 72), S.brass); ringB.rotation.x = Q; ringB.position.y = top + .02; g.add(ringB);
  const pad = new THREE.Mesh(new THREE.CircleGeometry(1.17, 48), S.feltMat); pad.rotation.x = -Q; pad.position.y = top + .012; pad.receiveShadow = true; g.add(pad);
  /* 玻璃罩：只要反光，不要折射（折射要多畫一次整個場景，手機吃不消，罩子這麼小也看不出來） */
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1.19, 48, 20, 0, Math.PI * 2, 0, Q), new THREE.MeshPhysicalMaterial({color:0x000000, transparent:true, blending:THREE.AdditiveBlending, roughness:.04, metalness:0, envMapIntensity:1.6, specularIntensity:1, depthWrite:false}));
  dome.scale.y = .82; dome.position.y = top + .02; dome.renderOrder = 3; g.add(dome);
  S.dice = [0, 1, 2].map(i => { const d = X.dieMesh(1); d.scale.setScalar(.5 / X.DIE_A); d.position.set(Math.sin(i * 2.1) * .5, top + .27, Math.cos(i * 2.1) * .5); g.add(d); return d; });
  S.diceY = top + .012 + .25;
  /* 四邊的風與光條 */
  S.side = [0, 1, 2, 3].map(r => {
    const s = new THREE.Group(); s.rotation.y = r * Q; g.add(s);
    const w = new THREE.Mesh(new THREE.PlaneGeometry(.92, .92), new THREE.MeshBasicMaterial({transparent:true, depthWrite:false, color:0xffffff, toneMapped:true})); w.rotation.x = -Q; w.position.set(0, top + .012, 1.86); s.add(w);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(3.0, .07), new THREE.MeshBasicMaterial({color:0x000000})); b.rotation.x = -Q; b.position.set(0, top + .012, 2.46); s.add(b);
    return {w, b, on:0, want:0};
  });
  /* 收牌時中央升起來，底下是洞 */
  S.post = new THREE.Mesh(new THREE.CylinderGeometry(.82, .82, 5, 40), new THREE.MeshPhysicalMaterial({color:0x23211d, roughness:.34, metalness:.85, clearcoat:.4})); S.post.position.y = -2.6; S.post.castShadow = S.post.receiveShadow = true; S.post.visible = false; g.add(S.post);
  S.hole = new THREE.Mesh(new THREE.CircleGeometry(1, 64), new THREE.MeshBasicMaterial({color:0x030303, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-8 /* 離桌布只有一根頭髮高：直拿的手機鏡頭遠，桌布會從洞裡露出一條一條 */})); S.hole.rotation.x = -Q; S.hole.position.y = .006; S.hole.scale.setScalar(.001); S.hole.visible = false; deck.add(S.hole);
}
export function turnLight(r){ S.side.forEach((x, i) => { x.want = i === r ? 1 : 0; }); wake(); }
export function setWinds(dealer){ "東南西北".split("").forEach((c, i) => { const r = (dealer + i) % 4; const m = S.side[r].w.material; if(m.map) m.map.dispose(); m.map = glyphTex(c, 256); m.needsUpdate = true; }); wake(); }

/* 牌牆升上來的四道口 */
function buildSlots(deck){
  /* 洞不是一塊平的黑：靠我這邊的口緣有光、越往裡越暗，外圍一圈絨布壓邊 */
  const c = document.createElement("canvas"); c.width = 512; c.height = 64; const x = c.getContext("2d"), l = x.createLinearGradient(0, 0, 0, 64);
  l.addColorStop(0, "#0a0f0c"); l.addColorStop(.45, "#050706"); l.addColorStop(.82, "#18241d"); l.addColorStop(1, "#33493c"); x.fillStyle = l; x.fillRect(0, 0, 512, 64); x.strokeStyle = "#0b3a28"; x.lineWidth = 5; x.strokeRect(0, 0, 512, 64);
  const tx = new THREE.CanvasTexture(c); tx.colorSpace = THREE.SRGBColorSpace; const slotMat = new THREE.MeshBasicMaterial({map:tx});
  S.slots = [0, 1, 2, 3].map(r => { const h = new THREE.Group(); h.rotation.y = r * Q; const m = new THREE.Mesh(new THREE.PlaneGeometry(18.7, 1.62), slotMat);
    m.rotation.x = -Q; m.position.set(.785, .005, WALL_Z); m.scale.y = .001; m.visible = false; h.add(m);
    deck.add(h); return m; });
}
/* 剛打出來的那張：牌面外圍一圈細銅框。跟著牌走，被吃碰走就消失 */
function buildRing(deck){
  const box = (w, h, r) => { const p = new THREE.Shape(); p.moveTo(-w + r, -h); p.lineTo(w - r, -h); p.quadraticCurveTo(w, -h, w, -h + r); p.lineTo(w, h - r); p.quadraticCurveTo(w, h, w - r, h); p.lineTo(-w + r, h); p.quadraticCurveTo(-w, h, -w, h - r); p.lineTo(-w, -h + r); p.quadraticCurveTo(-w, -h, -w + r, -h); return p; };
  const o = box(TW / 2 + .05, TH / 2 + .05, .17); o.holes.push(box(TW / 2 - .045, TH / 2 - .045, .10));
  S.ring = new THREE.Mesh(new THREE.ShapeGeometry(o, 8), new THREE.MeshBasicMaterial({color:0xffc04a, transparent:true, opacity:0, depthWrite:false})); S.ring.visible = false; S.ring.renderOrder = 2; deck.add(S.ring); S.ringOn = 0;
}
function ringStep(n){
  const id = D ? D.last : null, t = id === null || id === undefined ? null : T(id), want = t && !t.busy ? 1 : 0; if(!want && !S.ring.visible) return false;
  if(!want){ S.ringOn = 0; S.ring.visible = false; return true; }
  const was = S.ringOn; S.ringOn = Math.min(1, was + .14 * n); S.ring.visible = true; S.ring.material.opacity = S.ringOn;
  S.ring.position.set(0, 0, (TD / 2 + .012) * t.s).applyQuaternion(t.q).add(t.p); S.ring.quaternion.copy(t.q); S.ring.scale.setScalar(t.s); return was !== S.ringOn;
}
/* 牌尺：我這邊的牌斜靠在一條胡桃木上 */
function buildRack(deck){
  const g = new THREE.Group(); deck.add(g); S.rack = g; S.rackBars = [];
  const sh = new THREE.Shape(); sh.moveTo(.62, 0); sh.lineTo(.62, .20); sh.quadraticCurveTo(.60, .27, .50, .27); sh.lineTo(.44, .27); sh.lineTo(.36, .13); sh.lineTo(-.42, .13); sh.lineTo(-.62, .46); sh.quadraticCurveTo(-.68, .52, -.76, .50); sh.quadraticCurveTo(-.90, .44, -.96, 0); sh.closePath();
  const ex = new THREE.ExtrudeGeometry(sh, {depth:1, bevelEnabled:false, curveSegments:8, steps:1}); ex.translate(0, 0, -.5); ex.rotateY(-Q);
  const uv = ex.attributes.uv, p = ex.attributes.position; for(let i = 0; i < uv.count; i++) uv.setXY(i, p.getX(i) * 24, p.getZ(i) * .5 + p.getY(i));
  for(let i = 0; i < 2; i++){ const b = new THREE.Group(), m = new THREE.Mesh(ex, S.woodMat); m.castShadow = m.receiveShadow = true; b.add(m); const l = new THREE.Mesh(new THREE.BoxGeometry(1, .035, .035), S.brass); l.position.set(0, .262, -.53 + 1.06); b.add(l); g.add(b); S.rackBars.push({b, m, l}); }
}
/* 莊家牌：象牙圓餅刻一個「莊」 */
function puck(){
  const g = new THREE.Group(); const c = document.createElement("canvas"); c.width = c.height = 256; const x = c.getContext("2d");
  x.fillStyle = "#a3231f"; x.fillRect(0, 0, 256, 256); x.strokeStyle = "#e2c078"; x.lineWidth = 7; x.beginPath(); x.arc(128, 128, 108, 0, 7); x.stroke(); x.translate(128, 128); x.scale(.142, .142); x.fillStyle = x.strokeStyle = "#f0d596"; x.lineWidth = 30; const p = new Path2D(GLYPH["莊"][0]); x.fill(p); x.stroke(p);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.maxAniso;
  const side = new THREE.MeshPhysicalMaterial({color:0x8d1d1a, roughness:.3, clearcoat:.8, clearcoatRoughness:.12}), top = new THREE.MeshPhysicalMaterial({map:t, roughness:.3, clearcoat:.8, clearcoatRoughness:.12});
  const pr = [[0, 0], [.70, 0], [.76, .05], [.76, .17], [.70, .23]].map(a => new THREE.Vector2(a[0], a[1])); const m = new THREE.Mesh(new THREE.LatheGeometry(pr, 48), side), f = new THREE.Mesh(new THREE.CircleGeometry(.72, 48), top); f.rotation.x = -Q; f.position.y = .231; m.castShadow = m.receiveShadow = f.receiveShadow = true; g.add(m, f); g.visible = false; return g;
}

/* ================= 每個位置在哪 ================= */
/* 一張牌的姿勢：座位 r、他的座標 (lx, y, lz)、往後倒 tilt、在桌面上轉 spin */
function at(r, lx, y, lz, tilt, spin, s){
  const p = V(lx, y, lz).applyQuaternion(SEATQ[r]);
  const q = SEATQ[r].clone().multiply(qOf(0, spin || 0, 0)).multiply(qOf(tilt || 0, 0, 0));
  return {p, q, s:s || 1};
}
const flat = (r, lx, lz, lay, spin) => at(r, lx, TD / 2 + (lay || 0) * TD, lz, -Q, spin);     /* 面朝上 */
const down = (r, lx, lz, lay, spin) => at(r, lx, TD / 2 + (lay || 0) * TD, lz, Q, spin);      /* 面朝下 */
/* 每張牌有自己固定的一點歪：人手放的牌不會對齊到小數點。用編號算、不用亂數，重擺時才不會抖 */
const jit = (id, k) => { const x = Math.sin(id * 12.9898 + k * 78.233) * 43758.5453; return (x - Math.floor(x) - .5) * 2; };
/* 牌牆：帶子上第 i 張在哪。start＝開門那一墩（從 0 號座位的右端起算、順時針 0–71） */
function wallPose(i, lv){
  const g = ((i >> 1) + D.start) % 72, r = (4 - (g / 18 | 0)) % 4, j = g % 18;
  const layer = lv === undefined ? (i & 1 ? 0 : 1) : lv;
  return down(r, WALL_R - j * STEP + jit(i, 1) * .012, WALL_Z + jit(i, 2) * .02, layer, jit(i, 3) * .008);
}
/* 小螢幕上海底的牌放大兩成五（S.rv）。右端釘在中央盤的邊上、往左長：四家像風車一樣錯開，放大了也不會在轉角疊到 */
const riverPose = (r, n, id) => {
  const row = Math.min(3, n / RIVER_N | 0), c = n - row * RIVER_N, s = S.rv, x = RIVER_IN - (RIVER_N - c - .5) * 1.035 * s;
  const g = flat(r, x + jit(id, 4) * .035, RIVER_IN + (TH / 2 + row * RIVER_DZ) * s + jit(id, 5) * .035, 0, jit(id, 6) * .035); g.p.y = TD / 2 * s; g.s = s; return g;
};
const flowerPose = (r, n, id) => flat(r, -MELD_X + .5 + (n % 4) * STEP + jit(id, 7) * .015, MELD_Z[r] + jit(id, 8) * .02, n >> 2, jit(id, 9) * .015);
/* 面子：從右邊往左一組一組排。槓的第四張疊在中間那張上面 */
function meldPose(r, m, n, id, closed){
  const c = MELD_X - .5 - STEP - m * (3 * STEP + .16), k = n === 3 ? 0 : n - 1, lay = n === 3 ? 1 : 0;
  return (closed ? down : flat)(r, c + k * STEP + jit(id, 10) * .012, MELD_Z[r] + jit(id, 11) * .02, lay, jit(id, 12) * .012);
}
/* 手牌。我的斜靠在牌尺上；直式螢幕分兩排，後排墊高 */
function handPose(r, k, n, drawn){
  if(r){
    /* 摸進來的那張另外放，跟手牌之間空一截 */
    const N = 17 - 3 * D.melds[r].length, x0 = -(N - 1) / 2 * STEP - .2;
    return at(r, x0 + k * STEP + (drawn ? .42 : 0), TH / 2, HAND_Z[r], 0, jit(k + r * 20, 13) * .012);
  }
  const s = S.hs, tot = 17 - 3 * D.melds[0].length, al = S.al;
  let row = 0, c = k, N = tot;
  if(S.rows === 2){ const back = tot >> 1; row = k < back ? 1 : 0; c = row ? k : k - back; N = row ? back : tot - back; }
  const x = (c - (N - 1) / 2) * STEP * s + (drawn ? .20 : -.20) * s * (row ? 0 : 1);
  const y0 = (.13 + TD / 2 * Math.sin(al) + row * S.tier) * s, z0 = S.mz - row * S.tz * s;
  return at(0, x, y0 + TH / 2 * Math.cos(al) * s, z0 - TH / 2 * Math.sin(al) * s, -al, 0, s);
}

/* ================= 桌上現在擺成什麼樣 ================= */
let D = null;
const T = id => S.tiles[id];
const order = (a, b) => kindOf(a) - kindOf(b) || a - b;
export const view = () => D;
let sfx = { };                                           /* 聲音：由外面塞進來，這裡只管在對的時刻叫 */
export const setSfx = o => { sfx = o; };
const snd = (n, r, g) => { if(sfx[n]) sfx[n]({pan:[0, .55, 0, -.55][r || 0], far:[0, .35, .6, .35][r || 0], gain:g === undefined ? 1 : g}); };

/* 從自己那排牌往外抽、往裡插的方向：我的牌往後靠著，是斜的 */
const rackUp = r => r ? V(0, 1, 0) : V(0, Math.cos(S.al), -Math.sin(S.al)), size = r => r ? 1 : S.hs;
/* 直拿的手機我的牌分兩排，後排架得高：前排的牌要出去、進來都得從後排頭頂上過，多高才過得去 */
const hurdle = (r, y) => r || S.rows !== 2 ? y : Math.max(y, S.tier + TH + .12);
/* 一張牌提起來、越過旁邊那幾張、從上面插進它的位置。要提到比牌還高，不然會從別張牌中間穿過去 */
function slot(r, id, g, delay){
  const t = T(id), n = Math.abs(t.p.clone().sub(g.p).applyQuaternion(SEATQ[r].clone().invert()).x) / STEP / size(r), row = Math.abs(t.p.y - g.p.y) > .2;
  if(n < 1.3 && !row){ t.go(g, {delay, spring:true}); return; }      /* 就在旁邊：滑過去就好 */
  const w = W.slotIn(n, size(r), TH); t.go(g, {delay, ...w, turn:[0, w.rise[1][0]], axis:rackUp(r), end:() => { snd("stand", r, .55); beside(r, id, .012); }});
}
/* 插進去那一下，左右兩張跟著輕輕動一下 */
function beside(r, id, h){ if(REDUCED) return; const l = D.hand[r], i = l.indexOf(id); for(const j of [i - 1, i + 1]) if(l[j] !== undefined && !T(l[j]).busy) T(l[j]).jump(h * size(r), 0, 0, (j - i) * -.008); }
/* 手牌重排：該挪的才挪，像用手推著一整排，離空位近的先動。o.put＝要插進去的那一張；o.from＝空位在第幾格 */
function lay(r, o){
  o = o || {}; const h = D.hand[r], d = D.drawn[r], base = o.delay || 0;
  const move = (id, k, drawn) => {
    const g = handPose(r, k, h.length, drawn), t = T(id), far = t.goal && t.goal.p.distanceTo(g.p); if(t.goal && far < .004 && !o.force) return;
    const wait = base + Math.min(9, Math.abs(k - (o.from === undefined ? k : o.from))) * 13;
    if(id === o.put || far > STEP * 2.4 * size(r)) slot(r, id, g, id === o.put ? base : wait); else t.go(g, {delay:wait, spring:o.spring || true});
  };
  h.forEach((id, k) => move(id, k, false)); if(d !== null && !o.skipDrawn) move(d, h.length, true);
}
function insertDrawn(r){
  const d = D.drawn[r]; if(d === null) return;
  D.drawn[r] = null;
  if(r === 0){ D.hand[0].push(d); D.hand[0].sort(order); }
  else D.hand[r].splice(Math.floor((jit(d, 20) * .5 + .5) * (D.hand[r].length + 1)), 0, d);
}
/* 兩張蓋著的牌對調編號：連位置、還沒走完的路、亮不亮一起換，畫面上看不出來。
   連線時別人的牌本來就不知道是哪一張，先隨便擺；翻開來那一刻才把真的那張換到那個位置（veil.js uncover） */
let onSwap = null; export const setOnSwap = f => { onSwap = f; };      /* 有人記著哪張牌在哪（手上拿著的）：編號換了要跟著換 */
export function swap(a, b){
  if(a === b) return; swapIds(D, a, b); if(onSwap) onSwap(a, b); const x = T(a), y = T(b);
  for(const k of ["p", "q", "s", "leg", "next", "goal", "v", "a", "e", "de", "hop", "lift", "want", "lv", "glow", "wglow", "dim", "wdim"]){ const v = x[k]; x[k] = y[k]; y[k] = v; }
  S.moved.add(x); S.moved.add(y); wake();
}
const isHand = (r, id) => D.hand[r].indexOf(id);
function pull(r, id){ if(D.drawn[r] === id){ D.drawn[r] = null; return true; } const i = isHand(r, id); if(i >= 0) D.hand[r].splice(i, 1); return false; }

/* 桌面要整個換掉了：還沒演完的那一段到此為止。讓它繼續的話，後半段會改到新的桌面上——
   牌跑到別的位子、兩件事疊在一起演。零件直接到終點：骰子落地、收牌的洞關上、畫面亮回來 */
function cut(){
  era++; later.length = 0; for(const a of anims.splice(0)) if(a.keep) anims.push(a); else a.fn(1);
  S.hole.visible = S.post.visible = false; S.con.position.y = 0; for(const m of S.slots) m.visible = false; S.canvas.style.opacity = "";
}

/* ================= 開一局 ================= */
/* 桌上剛要演什麼、剛演完什麼，跟外面講一聲（show_kit.js）。一個人打、連線都走這幾支，所以外面只要聽這裡。
   演到一半被整桌重擺（cut）的那一件不會有「演完」：它後面一定會來一個 restore 或 deal */
let onEvent = null; export const setOnEvent = f => { onEvent = f; };
const note = (when, ev) => { if(onEvent) onEvent(when, ev); };
/* 桌上還沒有牌：抓位那一段在用 */
const bare = () => D.wall.length === 0;
/* 把桌子清空（牌都沉到桌面下、帳也歸零）：抓位開演前用。接著開局的話就不演收牌那一段 */
export function empty(){
  cut(); for(const t of S.tiles) t.put({p:V(0, -6, 0), q:new THREE.Quaternion(), s:1}); const n = () => [[], [], [], []], dealer = D ? D.dealer : 0;
  D = {wall:[], start:0, head:0, tail:0, hand:n(), drawn:[null, null, null, null], melds:n(), flowers:n(), river:n(), last:null, dealer, open:[], won:null}; undim(); turnLight(-1);
}
export async function newHand(G, o){
  o = o || {}; cut(); if(!o.instant) note("deal", G);
  const first = !D || bare();
  /* 收牌：中央升起、桌上的牌往洞裡推 */
  const calm = REDUCED && !o.instant, cv = S.canvas;
  const fade = calm && !first; if(fade){ cv.style.transition = "opacity .16s"; cv.style.opacity = 0; await wait(170); undim(); }      /* 桌上本來就是空的（剛抓完位）沒有東西要收：直接擺上牌牆，不要暗掉再亮回來 */
  if(!first && !o.instant && !calm) await sweep(); else for(const t of S.tiles) t.put({p:V(0, -5, 0), q:qOf(Q, 0, 0), s:1});
  const sum = G.dice[0] + G.dice[1] + G.dice[2];
  /* 開門：從莊家起逆時針數骰子點數到哪一家，就從那一家的右端跳過同樣墩數 */
  const door = (G.dealer + sum - 1) % 4, wallNo = (4 - door) % 4;
  D = {wall:G.wall.slice(), start:(wallNo * 18 + sum) % 72, head:0, tail:144, hand:[[], [], [], []], drawn:[null, null, null, null], melds:[[], [], [], []], flowers:[[], [], [], []], river:[[], [], [], []], last:null, dealer:G.dealer, open:[], won:null};
  setWinds(G.dealer); placeMarker(G.dealer, first || o.instant || calm); turnLight(-1);
  if(o.instant || calm){ D.wall.forEach((id, i) => T(id).put(wallPose(i))); if(!calm) return; wake(); if(fade){ await wait(60); cv.style.opacity = 1; await wait(170); } await roll(G.dice); note("dealt", G); return; }
  /* 牌牆從桌面升上來，四邊錯開一點 */
  S.slots.forEach((m, r) => { m.visible = true; anim(90, k => { m.scale.y = Math.max(.001, k); }, {delay:r * 40}); });
  D.wall.forEach((id, i) => { const g = wallPose(i), a = {p:g.p.clone(), q:g.q, s:1}; a.p.y -= 2 * TD + .06; const t = T(id), r = (4 - ((((i >> 1) + D.start) % 72) / 18 | 0)) % 4; t.put(a); t.go(g, {delay:60 + r * 40, spring:.0135}); });
  after(50, () => snd("rise", 0)); after(760, () => snd("seat", 0));
  await wait(860);
  S.slots.forEach(m => { anim(160, k => { m.scale.y = Math.max(.001, 1 - k); }).then(() => { m.visible = false; }); });
  await roll(G.dice); note("dealt", G);
}
/* 回到打到一半的牌：不演，直接擺成那個樣子 */
export function restore(G){
  cut(); undim(); const sum = G.dice[0] + G.dice[1] + G.dice[2], door = (G.dealer + sum - 1) % 4;
  D = {wall:G.wall.slice(), start:(((4 - door) % 4) * 18 + sum) % 72, head:G.head, tail:G.tail, hand:[[], [], [], []], drawn:[null, null, null, null], melds:G.p.map(P => P.melds.map(m => m.tiles.slice())), flowers:G.p.map(P => P.flowers.slice()), river:G.p.map(P => P.river.slice()), last:G.claims && !G.claims.rob ? G.claims.id : null, dealer:G.dealer, open:(G.open || []).slice(), won:wonOf(G.result)};
  for(let i = G.head; i < G.tail; i++) T(G.wall[i]).put(wallPose(i, i === G.tail - 1 && !(i & 1) ? 0 : undefined));
  G.p.forEach((P, r) => {
    const dr = P.drew !== null && P.hand.indexOf(P.drew) >= 0 ? P.drew : null; D.drawn[r] = dr; D.hand[r] = P.hand.filter(id => id !== dr); if(!r) D.hand[0].sort(order);
    if(D.open.includes(r)) D.hand[r].sort(order);
    P.flowers.forEach((id, n) => T(id).put(flowerPose(r, n, id))); P.river.forEach((id, n) => T(id).put(riverPose(r, n, id))); P.melds.forEach((m, mi) => m.tiles.forEach((id, n) => T(id).put(meldPose(r, mi, n, id, m.t === "ankong" && !D.open.includes(r) && !(r === 0 && n === 3)))));
  });
  for(let r = 0; r < 4; r++) lieOrStand(r);                /* 最後才擺手牌：胡的那張還記在海底（或被搶的那組槓）裡，要蓋過前面擺的 */
  setWinds(G.dealer); placeMarker(G.dealer, true); turnLight(G.phase === "discard" ? G.turn : -1); note("restore", G);
}
function placeMarker(r, now){
  const m = S.marker, small = S.rv > 1, g = at(r, small ? -11.06 : -11.6, 0, 11.0).p; m.scale.setScalar(small ? .8 : 1); const a = m.position.clone(); m.visible = true;
  const ry = r * Q, b = m.rotation.y;
  if(now){ m.position.copy(g); m.rotation.y = ry; return; }
  if(a.distanceTo(g) < .01) return;
  let d = ry - b; while(d > Math.PI) d -= 2 * Math.PI; while(d < -Math.PI) d += 2 * Math.PI;
  anim(720, k => { m.position.lerpVectors(a, g, k); m.position.y = Math.sin(k * Math.PI) * 1.4; m.rotation.y = b + d * k; }, {ease:E.io}).then(() => snd("puck", r));
}
async function sweep(){
  turnLight(-1); undim();
  const con = S.con, UP = 4.5; S.hole.visible = S.post.visible = true;     /* 盤底要高過滾進來的牌（盤身厚 3），不然牌會插進盤裡 */
  anim(360, k => { con.position.y = UP * k; S.hole.scale.setScalar(2.95 * k + .001); }, {ease:E.io}); snd("lift", 0);
  const on = S.tiles.filter(t => t.p.y > -1);
  /* 四家手上的牌推倒之後平貼在門前：在吃碰那一排的外側，不疊到 */
  const laid = new Map(); D.hand.forEach((h, r) => { const row = h.concat(D.drawn[r] === null ? [] : [D.drawn[r]]).filter(id => T(id).p.y > -1), z = [12.5, 12.36, 13.46, 12.36][r]; row.forEach((id, k) => { const x = (k - (row.length - 1) / 2) * STEP; laid.set(id, {x, g:flat(r, x, z + jit(id, 28) * .06, 0, jit(id, 29) * .06)}); }); });
  on.forEach((t, i) => {
    /* 倒下、往中間滑、掉進去。離得近的先走；路線帶一點弧，像被手掃過去的 */
    const d = Math.hypot(t.p.x, t.p.z), a = Math.atan2(t.p.x, t.p.z), dl = 170 + d * 24 + (jit(t.id, 21) + 1) * 90, sw = .55 + jit(t.id, 22) * .25;
    const mid = {p:V(Math.sin(a + sw) * 2.0, TD / 2 + .1 + (jit(t.id, 23) + 1) * .3, Math.cos(a + sw) * 2.0), q:qOf(jit(t.id, 24) * 1.4 - Q, jit(t.id, 25) * 3, jit(t.id, 26) * .7), s:1};
    /* 立著的（四家手牌）先往桌心推倒、平貼在桌布上，再一起滑進去；不從牌尺直接飛 */
    const up = laid.get(t.id); if(up) t.go(up.g, {delay:60 + Math.abs(up.x) * 12, dur:260, fall:true});
    /* 滑到洞邊不停，直接翻下去 */
    const m = 340 + d * 12, end = {p:V(mid.p.x * .55, -3.2, mid.p.z * .55), q:qOf(jit(t.id, 27) * 3, 1, 1), s:1}; t.go(end, {chain:!!up, delay:dl, dur:m + 190, via:[[m, mid.p]], hit:[0, -.03, 0], turn:[[0, m - 60, mid.q], [m - 60, m + 190]]}); if(i % 3 === 0) after(dl + m, () => snd("tumble", 0, .5));
  });
  await wait(1230); anim(320, k => { con.position.y = UP * (1 - k); S.hole.scale.setScalar(2.95 * (1 - k) + .001); }, {ease:E.io}).then(() => { S.hole.visible = S.post.visible = false; snd("seat", 0, .6); });
  snd("shuffle", 0); await wait(560);
}

/* ================= 骰子 =================
   先在後台把整段滾動算完，看最後哪一面朝上，再回頭把那顆骰子的點數轉到對的位置——
   所以滾的過程是真的在撞，停下來一定是引擎擲出的那個點數。 */
function roll(vals){
  const H = .25, RR = .84, dt = 1 / 120, N = 190, rnd = Math.random, bodies = [0, 1, 2].map(i => ({p:V(Math.sin(i * 2.1) * .45, H, Math.cos(i * 2.1) * .45), v:V(), q:S.dice[i].quaternion.clone(), w:V(), f:[]}));
  const hits = [], axis = V(), dq = new THREE.Quaternion();
  for(let n = 0; n < N; n++){
    const live = n < 92;
    for(const b of bodies){
      if(live && b.p.y <= H + .02 && rnd() < .16){ b.v.set((rnd() - .5) * 5, 3.4 + rnd() * 2.6, (rnd() - .5) * 5); b.w.set((rnd() - .5) * 46, (rnd() - .5) * 30, (rnd() - .5) * 46); if(n % 5 === 0) hits.push([n * dt * 1000, .8]); }
      b.v.y -= 24 * dt; b.p.addScaledVector(b.v, dt);
      if(b.p.y < H){ if(b.v.y < -1.2) hits.push([n * dt * 1000, Math.min(1, -b.v.y / 5)]); b.p.y = H; b.v.y *= -.34; b.v.x *= .72; b.v.z *= .72; b.w.multiplyScalar(.62); }
      const d = Math.hypot(b.p.x, b.p.z); if(d > RR){ const nx = b.p.x / d, nz = b.p.z / d, k = b.v.x * nx + b.v.z * nz; b.p.x = nx * RR; b.p.z = nz * RR; if(k > 0){ b.v.x -= 1.6 * k * nx; b.v.z -= 1.6 * k * nz; if(k > 1) hits.push([n * dt * 1000, .4]); } }
      const L = b.w.length(); if(L > .01){ axis.copy(b.w).multiplyScalar(1 / L); b.q.premultiply(dq.setFromAxisAngle(axis, L * dt)); }
    }
    for(let i = 0; i < 3; i++) for(let j = i + 1; j < 3; j++){ const a = bodies[i], b = bodies[j], d = a.p.clone().sub(b.p), L = d.length() || .01, m = .56; if(L < m){ d.multiplyScalar((m - L) / L / 2); a.p.add(d); b.p.sub(d); a.p.y = Math.max(H, a.p.y); b.p.y = Math.max(H, b.p.y); } }
    for(const b of bodies) b.f.push([b.p.clone(), b.q.clone()]);
  }
  bodies.forEach((b, i) => {
    /* 收尾：最後三分之一慢慢轉正到最近的那個面 */
    const e = b.f[N - 1][1], up = V(0, 1, 0).applyQuaternion(e.clone().invert()), c = [Math.abs(up.x), Math.abs(up.y), Math.abs(up.z)], m = c.indexOf(Math.max(...c)), ax = V(); ax.setComponent(m, Math.sign(up.getComponent(m)));
    const world = ax.clone().applyQuaternion(e), fix = new THREE.Quaternion().setFromUnitVectors(world, V(0, 1, 0)), end = fix.multiply(e), from = 118;
    for(let n = from; n < N; n++){ const k = E.io((n - from) / (N - 1 - from)); b.f[n][1].slerp(end, k); b.f[n][0].y = b.f[n][0].y * (1 - k) + H * k; }
    /* 朝上的是本地座標的 ax 軸：把點數 v 那一面轉到 ax 上 */
    const uq = X.DIE_UP[vals[i]], inner = S.dice[i].children[0]; inner.quaternion.setFromEuler(new THREE.Euler(uq[0], uq[1], uq[2] || 0)); inner.quaternion.premultiply(new THREE.Quaternion().setFromUnitVectors(V(0, 1, 0), ax));
    /* 面的方向轉了，第一格的樣子會跳一下：用同樣的滾動蓋過去（骰子起跳前 0.02 秒就在動了） */
  });
  hits.slice(0, 40).forEach(h => after(h[0] * .8, () => snd("die", 0, h[1])));
  return anim(REDUCED ? 60 : N * dt * 1000 * .8, k => { const n = Math.min(N - 1, k * (N - 1)), a = n | 0, f = n - a; bodies.forEach((b, i) => { const x = b.f[a], y = b.f[Math.min(N - 1, a + 1)], d = S.dice[i]; d.position.lerpVectors(x[0], y[0], f); d.position.y += S.diceY - H; d.quaternion.slerpQuaternions(x[1], y[1], f); }); }, {ease:E.lin}).then(() => wait(260));
}

/* ================= 演一件事 ================= */
/* 從牌牆拿一張：尾巴那頭拿的是上面那張（兩張長一樣，換編號看不出來） */
function fromWall(tail){
  if(!tail) return D.wall[D.head++];
  const i = --D.tail, id = D.wall[i];
  if(i & 1 && i - 1 >= D.head){ const o = T(D.wall[i - 1]); const up = wallPose(i, 1), lo = wallPose(i - 1, 0); if(!o.busy && !T(id).busy){ T(id).put(up); o.put(lo); } }
  return id;
}
export async function play(ev){ note("play", ev); await act(ev); note("done", ev); }
async function act(ev){
  const r = ev.seat;
  switch(ev.e){
    case "take": {
      const base = D.hand[r].length, h = size(r);
      ev.tiles.forEach((_, i) => { const id = fromWall(false), k = base + i; D.hand[r].push(id);
        /* 四張一墩一起拿：一起離開牌牆，飛到自己面前的半空才一張張立起來，從上面落進牌架 */
        const g = handPose(r, k, 0, ev.round === 4), dur = 410 + i * 24; T(id).go(g, {dur, move:[20, dur - 50], turn:[110, dur - 60], rise:[[150, 1.9 + (i & 1 ? 0 : .3)], [dur - 120, hurdle(r, .62) * h]], drop:-.003 * h, end:i === 1 || ev.tiles.length === 1 ? () => snd("stand", r, .7) : null}); });
      snd("grab", r, .8);
      if(ev.round === 4){ D.drawn[r] = D.hand[r].pop(); }
      await wait(ev.round === 4 ? 420 : 128); return;
    }
    case "sort": {
      /* 每張在自己那一格往前翻一圈，從左到右像一道浪；全部背面朝我的那一刻換位置，翻回來就是排好的。
         ⚠️ 十六張不能真的走過去：同時換位一定有牌從別張中間穿過去，錯開高低還是糊成一團。翻的時候每張都不離開自己那一直行 */
      const n = D.hand[0].length, roll = (k, a) => { const g = handPose(0, k, 0, false); return {p:g.p, q:g.q.clone().multiply(qOf(a, 0, 0)), s:g.s}; }, up = rackUp(0);
      /* 半圈有兩個方向可以轉，先指到四分之一圈，才會每一張都往前翻 */
      if(!REDUCED) D.hand[0].forEach((id, k) => T(id).go(roll(k, Math.PI), {delay:k * 90 / n, dur:168, turn:[[0, 120, roll(k, Q * .9).q], [55, 168]], axis:up, rise:[[84, .34 * S.hs]]}));
      await wait(260); const h = D.hand[0];
      if(D.drawn[0] !== null){ h.push(D.drawn[0]); D.drawn[0] = h.pop(); }
      h.sort(order);
      h.forEach((id, k) => { const g = handPose(0, k, 0, false); if(REDUCED){ T(id).go(g); return; } T(id).put(roll(k, Math.PI));
        T(id).go(g, {delay:k * 290 / n, dur:300, turn:[[0, 200, roll(k, Math.PI + Q * .9).q], [85, 292]], axis:up, rise:[[130, .46 * S.hs]], drop:-.002 * S.hs, end:k % 4 ? null : () => snd("stand", 0, .35)}); });
      snd("sort", 0); await wait(620); return;
    }
    case "flower": {
      call(r, "補"); const h = size(r), H = D.hand[r];
      ev.tiles.forEach((id, i) => {
        pull(r, id); const n = D.flowers[r].length, t = T(id), g = flowerPose(r, n, id); D.flowers[r].push(id); t.grab();
        t.go(g, {delay:i * 90, dur:380, move:[50, 320], turn:[40, 290], rise:[[120, hurdle(r, .9) * h], [300, .5]], drop:-.009, end:() => { snd("place", r, .8); knock(id, {p:g.p, h:.02, reach:1.5}); }});
      });
      await wait(240 + ev.tiles.length * 90);
      const single = !ev.initial, got = [];
      ev.got.forEach(() => { const id = fromWall(true); got.push(id); if(single) D.drawn[r] = id; else H.push(id); if(!single && r === 0) H.sort(order); });
      /* 開局補花時莊家那第 17 張可能被抽走：手牌與另外放的那張要重新數 */
      if(!single && r === D.dealer && D.drawn[r] === null && H.length === 17){ D.drawn[r] = H.pop(); }
      /* 補進來的從牌牆尾巴一路飛到位置上，中間不停；手上的往旁邊讓 */
      const come = (id, g) => { const i = got.indexOf(id), t = T(id); if(i < 0){ if(!t.goal || t.goal.p.distanceTo(g.p) > .004) t.go(g, {delay:120, spring:true}); return; }
        t.go(g, {delay:i * 90, dur:440, move:[20, 390], turn:[110, 380], rise:[[140, 1.5], [320, hurdle(r, .7) * h]], drop:-.003 * h, on:() => snd("grab", r, .7), end:i === got.length - 1 ? () => snd("stand", r, .7) : null}); };
      H.forEach((id, k) => come(id, handPose(r, k, 0, false))); if(D.drawn[r] !== null) come(D.drawn[r], handPose(r, H.length, 0, true));
      await wait(150 + ev.got.length * 90); await wait(ev.initial ? 260 : 330); return;
    }
    case "draw": {
      const id = fromWall(ev.replace), g = handPose(r, D.hand[r].length, 0, true), h = size(r), dur = r ? 400 : 420; D.drawn[r] = id;
      /* 從牌牆提起來 → 邊飛邊立起來 → 從上面落在手牌旁邊。一條路走完，中間不停 */
      T(id).go(g, {dur, move:[15, dur - 55], turn:[70, dur - 70], rise:[[125, 1.35], [dur - 120, hurdle(r, .66) * h]], drop:-.0032 * h, on:() => snd("grab", r, .7), end:() => snd("stand", r, .8)});
      await wait(r ? 330 : 390); return;
    }
    case "turn": turnLight(r); return;
    case "discard": {
      const t = T(ev.id), from = isHand(r, ev.id), put = from < 0 ? null : D.drawn[r], n = D.river[r].length; pull(r, ev.id); D.river[r].push(ev.id); D.last = ev.id;
      /* 抽出來 → 斜斜地送到定點上空 → 帶著速度下去，靠自己這一邊的牌邊先碰到桌子 → 啪，整張貼平。前面是一條路，中間不停；只有碰到桌子那一下是硬的 */
      const g = riverPose(r, n, ev.id), sl = .17, lean = a => SEATQ[r].clone().multiply(qOf(0, jit(ev.id, 6) * .035, 0)).multiply(qOf(-Q + a, 0, 0)), hit = {p:g.p.clone(), q:lean(sl), s:g.s}, h = size(r), dur = r ? 392 : 335;
      hit.p.y = (Math.sin(sl) * TH / 2 + Math.cos(sl) * TD / 2) * g.s; const air = t.air || 0; t.air = 0; if(air) t.v = W.tame(t.v, arr(t.p), arr(hit.p), dur); t.grab();
      /* air：手指推出來的（drag.js），已經在半空了，不必再從牌尺抽一次；手一放就走，不等 */
      t.go(hit, {dur, move:[air ? 0 : r || S.rows !== 2 ? 34 : 60, dur - 12], turn:[[air ? 0 : 22, dur - 95, lean(.40)], [dur - 95, dur]], rise:[[92, Math.max(.12, hurdle(r, 1.12) * h - air)], [dur - 78, .62 * g.s]], drop:-.0105 * g.s});
      t.go(g, {chain:true, dur:46, fall:true, end:() => { snd("discard", r); t.jump(.016, 0, .01, jit(ev.id, 31) * .01); knock(ev.id, {p:g.p, h:.035, reach:1.9, but:ev.id}); }});
      /* 牌一離手，剛摸的那張就提起來插進去，其他的往空位靠攏 */
      await wait(150); insertDrawn(r); lay(r, {put, from:from < 0 ? undefined : from}); await wait(r ? 330 : 270); return;
    }
    case "chi": case "pong": case "kong": {
      const word = {chi:"吃", pong:"碰", kong:"槓"}[ev.e]; call(r, word); snd("call", r); 
      const M = D.melds[r]; await wait(170);
      if(ev.t === "addkong"){
        const id = ev.tiles[0]; if(!pull(r, id)) insertDrawn(r); M[ev.meld].push(id); const g = meldPose(r, ev.meld, 3, id, false); T(id).grab();
        T(id).go(g, {dur:380, move:[40, 330], turn:[40, 300], rise:[[125, hurdle(r, 1.1) * size(r)], [305, .8]], drop:-.012, end:() => { snd("place", r); knock(id, {p:g.p, h:.03, reach:2}); }}); lay(r, {delay:80}); await wait(420); return;
      }
      if(ev.got !== undefined){ const f = D.river[ev.from]; if(f[f.length - 1] === ev.got) f.pop(); D.last = null; }
      /* 要放左邊的那張現在在右邊，飛過去就會交叉、從對方中間穿過。同花色的長得一模一樣，出發前先對調 */
      if(r === 0){ const m = ev.tiles.filter(id => id !== ev.got); for(let i = 0; i < m.length; i++) for(let j = i + 1; j < m.length; j++) if(kindOf(m[i]) === kindOf(m[j]) && T(m[i]).p.x > T(m[j]).p.x) swap(m[i], m[j]); }
      const closed = ev.t === "ankong"; ev.tiles.forEach(id => { if(id !== ev.got) pull(r, id); });
      if(D.drawn[r] !== null) insertDrawn(r);
      M.push(ev.tiles.slice()); const mi = M.length - 1;
      /* 三張在門前的半空聚攏、一起拍下去，停一下，再推到右邊定位 */
      /* 離定點近的先起步，不然遠的那張會從後面追上來疊在一起 */
      const goal0 = meldPose(r, mi, 1, ev.tiles[0], false).p, turnOf = ev.tiles.filter(id => id !== ev.got).sort((a, b) => T(a).p.distanceTo(goal0) - T(b).p.distanceTo(goal0));
      ev.tiles.forEach((id, n) => {
        const g = meldPose(r, mi, n, id, closed && !(r === 0 && n === 3)), gap = n === 3 ? 0 : (n - 1) * .07, near = {p:g.p.clone().add(V(-1.5 + gap, 0, -.1).applyQuaternion(SEATQ[r])), q:g.q.clone(), s:1}, t = T(id), late = id === ev.got ? 0 : turnOf.indexOf(id) * 26; t.wglow = 0; t.grab();
        t.go(near, {delay:late, dur:300 - late, move:[16, 236 - late], turn:[14, 226 - late], rise:[[115, id === ev.got ? 1.25 : hurdle(r, .95) * size(r)], [230 - late, .85 + (n === 3 ? .3 : 0)]], drop:-.0165, end:n === 1 ? () => { snd("place", r, .9); knock(id, {p:near.p, h:.05, reach:3}); } : null});
        t.go(g, {chain:true, gap:46, dur:225, end:n === 2 ? () => { snd("clack", r); if(mi) for(const x of M[mi - 1]) T(x).jump(.012, 0, 0, .012); } : null});
      });
      lay(r, {delay:240}); await wait(640); return;
    }
    case "over": return over(ev.result, (ev.show || []).map(s => s.seat));
  }
}
/* 有東西拍在桌上：附近的牌跟著跳一下，近的跳得高、遠的晚一點。
   p＝拍在哪（牌桌座標），或 r＝哪一家在自己面前拍桌、power＝多用力（1＝整桌的牌都跳）。h＝最近的跳多高、reach＝傳多遠、but＝哪一張不跳 */
/* 有人用手拿著這張（actor_table.js）：碰到桌子的時刻由手那邊說，這裡不震 */
let carried = null; export const setCarried = f => { carried = f; };
const knock = (id, o) => { if(!(carried && carried(id))) jolt(o); };
export function jolt(o){
  if(REDUCED || !S || !D) return; const slam = o.p === undefined, w = o.power === undefined ? 1 : o.power, p = slam ? at(o.r || 0, 0, 0, 11).p : o.p, h = slam ? .62 * w : o.h, reach = slam ? 34 : o.reach;
  for(const t of S.tiles){ if(t.busy || t.id === o.but || !t.goal || t.p.y < 0 || t.p.y > 4) continue; const d = Math.hypot(t.p.x - p.x, t.p.z - p.z); if(d > reach) continue; const k = 1 - d / reach, y = h * (slam ? .22 + .78 * k * k : k);
    /* 疊在上面的那張要跳得比下面高，不然會陷進去 */
    t.jump(y * (t.p.y > 1 && t.p.y < 2 ? 1.12 : 1), d * (slam ? 8 : 7), slam ? jit(t.id, 40) * .10 * w * k : 0, slam ? jit(t.id, 41) * .10 * w * k : jit(t.id, 42) * .01); }
}

/* 胡的那張是別人打的（或搶槓搶來的）：不在贏家的手牌裡，另外記著。自摸的那張在 D.drawn */
const wonOf = res => { const w = res && res.wins.find(x => !x.self && x.id !== undefined && x.id !== null); return w ? {r:w.seat, id:w.id} : null; };
const lastPose = (r, n) => r ? flat(r, (n - (n - 1) / 2) * STEP - .7 + .45, HAND_Z[r] - .1, 0) : myFlat(n, n, true);
const openPose = (r, k, n, id) => r ? flat(r, (k - (n - 1) / 2) * STEP - .7, HAND_Z[r] - .1, 0, jit(id, 30) * .012) : myFlat(k, n);
/* 一家的手牌：攤開了就躺著、還沒就立著。重擺、轉螢幕都走這裡 */
function lieOrStand(r, idle){
  const h = D.hand[r], n = h.length, d = D.drawn[r], open = D.open.includes(r), put = (id, g) => { const t = T(id); if(!idle || !t.busy) t.put(g); };
  h.forEach((id, k) => put(id, open ? openPose(r, k, n, id) : handPose(r, k, 0, false)));
  if(d !== null) put(d, open ? lastPose(r, n) : handPose(r, n, 0, true)); else if(open && D.won && D.won.r === r) put(D.won.id, lastPose(r, n));
}
/* 暗槓翻正。D.melds 不記是哪一種，四張的都重擺一次：本來就正面朝上的原地不動。胡的那張不准碰——搶槓搶走的那張還記在被搶那家的槓裡 */
function turnUp(r){ D.melds[r].forEach((m, mi) => { if(m.length === 4) m.forEach((id, n) => { if(!D.won || D.won.id !== id) T(id).go(meldPose(r, mi, n, id, false), n === 3 ? {dur:260} : {dur:300, rise:[[150, TH / 2 + .1]], turn:[30, 270], drop:-.006}); }); }); }
/* 沒胡的人攤牌：剛摸的插回去、照順序換好、往兩邊倒 */
function reveal(r){
  if(D.drawn[r] !== null) insertDrawn(r); D.open.push(r); turnUp(r);
  if(r){ const now = D.hand[r]; now.slice().sort(order).forEach((id, k) => swap(now[k], id)); }
  const h = D.hand[r], n = h.length, mid = (n - 1) / 2; h.forEach((id, k) => T(id).go(openPose(r, k, n, id), {delay:Math.abs(k - mid) * 26, dur:260, fall:true, end:() => { T(id).jump(.02); if(k % 3 === 0) snd("fall", r, .5); }}));
}
/* 胡：手牌從中間往兩邊推倒，贏的那張亮起來，燈收一點、鏡頭靠過去一點；再輪到輸的三家攤牌。
   show：伺服器說「這幾家的牌是真的」。⚠️ 只准翻這幾家：新網頁遇到還沒更新的函式，輸家手上是假的編號，翻開就是秀錯牌 */
async function over(res, show){
  turnLight(-1); D.last = null; D.won = wonOf(res); const rest = show.filter(r => !res.wins.some(w => w.seat === r));
  if(res.draw){ await wait(420); for(const r of rest){ reveal(r); await wait(120); } if(rest.length) await wait(1500); return; }
  for(const w of res.wins){
    const r = w.seat; call(r, "胡", true); snd("win", r); if(w.id !== undefined && w.id !== null && !w.self) T(w.id).wglow = 1;
    await wait(380);
    if(D.drawn[r] !== null && !(w.self && w.id !== undefined && w.id !== null)) insertDrawn(r); D.open.push(r); turnUp(r);
    /* 別家的牌一路都是背對我們的，推倒之前先照順序換好，攤開來才讀得懂 */
    if(r){ const now = D.hand[r]; now.slice().sort(order).forEach((id, k) => swap(now[k], id)); }
    const h = D.hand[r], n = h.length, mid = (n - 1) / 2;
    h.forEach((id, k) => T(id).go(openPose(r, k, n, id), {delay:Math.abs(k - mid) * 26, dur:260, fall:true, end:() => { T(id).jump(.02); if(k % 3 === 0) snd("fall", r, .7); }}));
    if(w.tile !== null && w.id !== undefined){
      const g = lastPose(r, n), t = T(w.id); t.wglow = 1; t.grab();
      t.go(g, {delay:300, dur:520, move:[40, 430], turn:[60, 400], rise:[[190, 1.9], [425, 1.35]], drop:-.02 * g.s, end:() => { snd("slam", r); jolt({p:g.p, h:.09, reach:5, but:w.id}); }});
    }
    const l0 = S.lamp.intensity; anim(700, k => { S.lamp.intensity = l0 * (1 - .16 * k); });
  }
  for(const r of rest){ reveal(r); await wait(120); }
  /* 攤開來的都要看得清楚；暗下去的只有海底和牌牆 */
  const keep = new Set([...D.open.flatMap(r => [...D.hand[r], ...(D.drawn[r] === null ? [] : [D.drawn[r]]), ...D.flowers[r], ...D.melds[r].flat()]), ...res.wins.map(w => w.id)]); for(const t of S.tiles) if(!keep.has(t.id)) t.wdim = .38;
  await wait(1500);
}
/* 我胡的時候牌攤平在牌尺前面，直式就攤成兩排 */
function myFlat(k, n, won){
  const s = S.hs; let row = 0, c = k, N = n + 1; if(S.rows === 2){ const b = N >> 1; row = k < b ? 1 : 0; c = row ? k : k - b; N = row ? b : N - b; }
  return at(0, (c - (N - 1) / 2) * STEP * s + (won ? .2 : -.2) * s, (TD / 2 + .3 + row * .1) * s, S.mz - (.15 + row * 1.42) * s, -Q + .42, 0, s);
}
function undim(){ for(const t of S.tiles){ t.wdim = 0; t.wglow = 0; } S.lamp.intensity = S.lampBase; wake(); }
/* 可以吃碰槓胡的那張亮起來 */
export function mark(id, on){ if(id !== null && id !== undefined) { T(id).wglow = on ? .8 : 0; wake(); } }
export function lift(id, on){ const t = T(id); t.want = on ? 1 : 0; wake(); }
export function liftOnly(ids){ for(const id of D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]])) T(id).want = ids.indexOf(id) >= 0 ? 1 : 0; wake(); }
export function shade(ids){ for(const id of D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]])) T(id).wdim = ids && ids.indexOf(id) < 0 ? .42 : 0; wake(); }
/* 手上這種牌，桌上已經亮出來的那幾張一起微微亮：數「外面還有幾張」不用自己找 */
let sameOn = [];
export function same(id){
  for(const x of sameOn) T(x).wglow = 0; sameOn = [];
  if(id !== null && D){ const k = kindOf(id); for(let r = 0; r < 4; r++) for(const x of D.river[r].concat(...D.melds[r])) if(kindOf(x) === k){ T(x).wglow = .55; sameOn.push(x); } }
  wake();
}
let onCall = null; export const setOnCall = f => { onCall = f; };
function call(r, word, big){ if(onCall) onCall(r, word, big); }

/* ================= 每一格 ================= */
const mtx = new THREE.Matrix4(), off = V(), sc = V(), qa = new THREE.Quaternion();
const seen = t => { off.set(0, t.lift * .42 * t.s, 0).applyQuaternion(t.q).add(t.p); if(t.lift > 0) off.z += t.lift * .06; return off; };
function writeTile(t){
  seen(t); let q = t.q; const j = t.hop;
  if(j && clk > j.t0){ const u = (clk - j.t0) / j.T, k = u < 1 ? u : (u - 1) * 2, m = u < 1 ? 1 : .16, b = u > 1.5 ? 0 : 4 * k * (1 - k) * m; off.y += j.h * b; q = qa.copy(t.q).premultiply(qOf(j.rx * b, 0, j.rz * b)); }
  mtx.compose(off, q, sc.setScalar(t.s)); S.im.setMatrixAt(t.id, mtx); S.fxA.setXY(t.id, t.glow, t.dim);
}
const BR = new THREE.Color(0xffc766), DIMC = new THREE.Color(0xb3a684), BLK = new THREE.Color(0x15120c), cc = new THREE.Color();
let onFrame = null; export const setOnFrame = f => { onFrame = f; };
/* 牌都走到這一格的位置了、還沒畫：要改這一格長相的（牌跟著手走）掛這裡。只有真的要重畫的那一格會叫 */
let onDraw = null; export const setOnDraw = f => { onDraw = f; };
/* 每一格都叫（牌桌睡著也叫）：牌走完這一步、還沒決定要不要畫。演出全部的 K.tick 掛這裡（show_kit.js），改了什麼這一格就看得到 */
let onTick = null; export const setOnTick = f => { onTick = f; };
/* 後處理有兩張圖輪流倒來倒去，只有一張要畫場景（要抗鋸齒，一個點存四份）；另一張只拿來貼整張的圖，存四份是白存白搬。
   每貼一道就換手一次，三道的話下一格兩張會對調，所以每一格都先擺回來 */
let comp = null;
/* 靜下來會連畫二十四格疊細，疊之前要多倒兩次手。在動的那一格反正不疊（go），直接畫到螢幕上；鏡頭照疊細的第一格偏那一點點，停下來才不會跳一下 */
function paint(go){
  const c = X.FX.comp; if(c){ if(c !== comp){ comp = c; c.renderTarget1.dispose(); c.renderTarget1.samples = 0; } c.writeBuffer = c.renderTarget1; c.readBuffer = c.renderTarget2; }
  if(c && go && X.fxRefine()){ S.camera.setViewOffset(S.boxW, S.boxH, 0, -1 / 6, S.boxW, S.boxH); c.renderToScreen = true; c.render(); c.renderToScreen = false; S.camera.clearViewOffset(); } else X.fxRender();
  /* 這一格編了新的著色器：慢是慢在編譯，不是這台顯示卡跟不上。照換管線的規矩，接下來一秒半不列入「要不要降檔」 */
  const n = S.r.info.programs.length; if(n !== S.progs){ S.progs = n; X.FX.builtT = performance.now(); }
}
/* 掉到中檔，再慢下去就是低檔。低檔直接畫到螢幕上，全部的著色器要換一套，等掉下去那一刻才編，整個畫面會停住。先在背後編，一格只花三毫秒；編好的先叫醒一次（第一次用也要等）。叫醒一支會停幾十毫秒，所以只在桌子沒東西在動的時候做 */
let ahead = null, baked = [];
function brew(){
  if(X.FX.tier !== "mid" || X.FX.forced){ ahead = null; baked = []; return; } if(S.dirty > 0) return;
  if(!ahead){ const seen = new Set(); ahead = []; S.scene.traverse(o => { if(o.material && !seen.has(o.material)){ seen.add(o.material); ahead.push(o); } }); }
  const t0 = performance.now(); while(ahead.length && performance.now() - t0 < 3){ const o = ahead.pop(); if(!o.parent) continue; const L = S.r.info.programs, had = L.length; S.r.setRenderTarget(null); S.r.compile(o, S.camera, S.scene); baked.push(...L.slice(had)); /* 看新長出來幾支，不看材質上記的那一支：兩面都要畫的（火、玻璃）一次編兩支，只記得最後一支 */ }
  const i = baked.findIndex(p => !p.program || p.isReady()), p = i < 0 ? null : baked.splice(i, 1)[0]; if(p && p.program) p.getUniforms();      /* 沒有 program＝等到一半人走了，那一支已經丟掉 */
}
let pace = 16;      /* 最近平均一格隔多久 */
function frame(t){
  if(!S) return; if(S.doze){ lastT = 0; if(onTick) onTick(t); return; }
  const prev = X.FX.rafT; X.FX.rafT = t; X.fxPoll(t);
  /* 忽然卡一下（電腦在忙別的）：從停住的地方接著走，不要一口氣補上，牌會憑空跳一段。一直都慢的機器照實走，不然會變慢動作 */
  const gap = lastT ? t - lastT : 16, dt = Math.min(500, gap, Math.max(50, pace * 2)), n = dt * .06 /* 這一段是六十分之一秒的幾倍 */; lastT = t; pace += (gap - pace) * .2; clk += dt * rate;
  let live = false;
  if(later.length){ later.sort((a, b) => a.t - b.t); while(later.length && later[0].t <= clk){ later.shift().fn(); live = true; } }
  for(let i = 0; i < anims.length; i++){ const a = anims[i]; if(clk < a.t0) continue; const k = Math.min(1, (clk - a.t0) / a.dur); a.fn(a.ease(k)); live = true; if(k >= 1){ anims.splice(i--, 1); a.r(); } }
  let moved = false;
  for(const x of S.tiles) if(x.step(dt) || S.moved.has(x)){ writeTile(x); moved = true; }
  if(moved){ S.im.instanceMatrix.needsUpdate = true; S.fxA.needsUpdate = true; S.moved.clear(); live = true; }
  if(ringStep(n)) live = true;
  for(const x of S.side){ if(x.on !== x.want){ x.on += (x.want - x.on) * (1 - Math.pow(.84, n)); if(Math.abs(x.on - x.want) < .01) x.on = x.want; live = true; } x.w.material.color.lerpColors(DIMC, cc.copy(BR).multiplyScalar(1.5), x.on); x.b.material.color.lerpColors(BLK, cc.copy(BR).multiplyScalar(1.8), x.on); }
  if(live) S.dirty = 3; if(onTick) onTick(t);
  /* 桌子本來就要畫的時候火每一格都跳；沒別的事在動才照慢的拍子，不為了火一直畫 */
  let fire = false; if(!REDUCED && (S.dirty > 0 || t - S.room.last > (S.boxW > 900 ? 90 : 150))){ S.room.last = t; S.room.tick(t); fire = true; }
  let drew = false;
  if(S.dirty > 0){ S.dirty--; X.fxReset(); if(onFrame) onFrame(); if(onDraw) onDraw(t); paint(true); X.fxMark(t, prev); drew = true; }
  else if(X.fxPending() && !(S.air > t) || (fire && !X.fxRefine())){ paint(); drew = true; }
  brew(); X.fxFps(t, drew);
}

/* ================= 鏡頭 =================
   桌上真的有東西的地方要全進畫面；下面留一條給我的手牌。直式時左右兩家的手牌可以切掉（名牌上有張數）。 */
function fit(){
  const c = S.canvas.parentNode, w = c.clientWidth, h = c.clientHeight; if(!w || !h) return;
  S.boxW = w; S.boxH = h; const asp = w / h, port = asp < 1.02, short = h < 520;
  S.rv = port || short ? 1.25 : 1; S.rows = port ? 2 : 1; S.al = (port ? 50 : short ? 38 : 32) * Math.PI / 180; S.tier = port ? .66 : 0; S.tz = port ? 1.42 : 0;
  const cam = S.camera, fov = port ? 40 : 34, el = (port ? 65 : short ? 54 : 50) * Math.PI / 180;
  cam.fov = fov; cam.aspect = asp; cam.updateProjectionMatrix();
  const ty = Math.tan(fov * Math.PI / 360), tx = ty * asp, ce = Math.cos(el), se = Math.sin(el);
  let hs = 1, mz = MY_Z, best = null;
  for(let it = 0; it < 8; it++){
    const pts = [], add = (x, y, z) => pts.push([x * U, y * U, z * U]);
    const sx = port ? 11.75 : 14.1;
    for(const s of [-1, 1]){ add(s * sx, port ? 1.7 : 1.4, -9); add(s * sx, 0, port ? 10.4 : 9); add(s * 8.9, TH + (port ? .3 : .8), -HAND_Z[2]); add(s * 10.2, 0, MELD_Z[0] + .7); }
    const half = (S.rows === 2 ? 9 : 17.45) / 2 * STEP * hs; for(const s of [-1, 1]){ add(s * half, 0, mz + .62 * hs); add(s * half, (TH + (S.rows === 2 ? .9 : .5)) * hs, mz - (S.rows === 2 ? 2.4 : .8) * hs); }
    /* 二分距離＋把投影範圍推回中心（同 11 的取景：手牌近、遠端遠，用平行投影算中心會偏） */
    let cu = 0, cv = 0, d = 12; const mt = short ? .05 : port ? .10 : .075, mb = short ? .05 : port ? .17 : .035;
    for(let k = 0; k < 40; k++){
      let u1 = 0, v0 = 9, v1 = -9, over = 0; const cx = [0, cv * ce + d * se, -cv * se + d * ce];
      for(const q of pts){ const dy = q[1] - cx[1], dz = q[2] - cx[2], z = -(dy * se + dz * ce), v = (dy * ce - dz * se) / z / ty, u = Math.abs(q[0]) / z / tx; u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const room = 2 - mt * 2 - mb * 2, fx = u1 / (port ? .985 : .97), fy = (v1 - v0) / room; over = Math.max(fx, fy);
      /* 直式：寬度先滿，上下有餘——餘的全給上面，手牌貼著下面那排按鈕 */
      cv += (port ? v0 - (-1 + mb * 2) : (v0 + v1) / 2 + (mt - mb)) * d * ty * .9; d *= 1 + (over - 1) * .8;
      best = {d, cv};
    }
    void cu;
    /* 手牌要多大：窄螢幕上照畫面寬度放大，最多兩倍；寬螢幕就是桌上那個大小 */
    const pz = mz * U, py = 0, cy = best.cv * ce + best.d * se, cz = -best.cv * se + best.d * ce, depth = (cy - py) * se + (cz - pz) * ce, wide = 2 * depth * tx / U * (port ? .90 : .93);
    const want = Math.max(1, Math.min(port ? 2.6 : 2, wide / ((S.rows === 2 ? 9.0 : 17.45) * STEP))); hs += (want - hs) * .7; mz = port ? 11.9 + 3.05 * hs : MY_Z + (hs - 1) * .9;
  }
  S.hs = hs; S.mz = mz; S.el = el; S.home = {d:best.d, cv:best.cv};
  S.r.setPixelRatio(Math.min(devicePixelRatio || 1, w > 1400 ? 1.75 : 2)); S.r.setSize(w, h, false); const ms = w > 900 ? 2048 : 1024; if(S.lamp.shadow.mapSize.x !== ms){ S.lamp.shadow.mapSize.set(ms, ms); if(S.lamp.shadow.map){ S.lamp.shadow.map.dispose(); S.lamp.shadow.map = null; } }
  X.fxResize(); rackFit(); frameUp(0); if(D) reseat(); S.dirty = 4; if(onFit) onFit();
}
let onFit = null; export const setOnFit = f => { onFit = f; };
/* 取景可以換一種（坐了人要退一點、把頭裝進來）：S.home／S.el 永遠是「只裝得下牌桌」的算法，S.shot 是現在真的在用的。
   f({d, cv, el, port, short, aim}) 回 {d, cv, el}，回空的＝照原本的。aim(d, cv, el) 可以先試擺一下再量，量完不用擺回去 */
let shotBy = null; export const setShot = f => { shotBy = f; };
let shotNo = 0, landed = 1;                              /* landed：開場從高處落下來走到幾成 */
let led = null;                                          /* 從上一頁的機位滑過來（seam.js）：擺好之後再往起點拉回去一點 */
const stand = () => { const s = S.now, el1 = Math.min(1.45, s.el + .5), l = led ? 1 : landed; aim(s.d * (1.32 - .32 * l), s.cv, el1 + (s.el - el1) * l, 0); if(led) led(S.camera, landed); };
function frameUp(ms){
  const h = {d:S.home.d, cv:S.home.cv, el:S.el}, was = S.now, n = ++shotNo; let to = null;
  if(shotBy) to = shotBy(Object.assign({port:S.rows === 2, short:S.boxH < 520, aim:(d, cv, el) => aim(d, cv, el, 0)}, h));
  const s = S.shot = to && [to.d, to.cv, to.el].every(Number.isFinite) ? {d:to.d, cv:to.cv, el:to.el} : h;
  if(!ms || !was || REDUCED){ S.now = s; stand(); return; }
  stand(); anim(ms, k => { if(n !== shotNo) return; S.now = {d:was.d + (s.d - was.d) * k, cv:was.cv + (s.cv - was.cv) * k, el:was.el + (s.el - was.el) * k}; stand(); }, {ease:E.io, keep:true});
}
/* 取景的算法換了（人坐下來、人走了）：重算一次。ms＝鏡頭慢慢移過去；不給就直接到 */
export function reframe(ms){ if(S && S.home){ frameUp(ms || 0); S.dirty = 4; } }
function aim(d, cv, el, dx){ const ce = Math.cos(el), se = Math.sin(el), c = S.camera; c.position.set(dx || 0, cv * ce + d * se, -cv * se + d * ce); c.lookAt((dx || 0) * .4, cv * ce, -cv * se); c.updateMatrixWorld(); }
function rackFit(){
  const L = (S.rows === 2 ? 9.5 : 18.1) * S.hs; S.rackBars.forEach((x, i) => { x.b.visible = i < S.rows; x.m.scale.set(L, S.hs, S.hs); x.l.scale.set(L, S.hs, S.hs); x.l.position.set(0, .262 * S.hs, .53 * S.hs); x.b.position.set(0, i * S.tier * S.hs, S.mz - i * S.tz * S.hs); });
}
/* 尺寸變了：手牌、名牌的位置跟著重擺，正在飛的牌讓它飛完 */
function reseat(){ for(let r = 0; r < 4; r++) D.river[r].forEach((id, n) => { if(!T(id).busy) T(id).put(riverPose(r, n, id)); }); for(let r = 0; r < 4; r++) lieOrStand(r, true); placeMarker(D.dealer, true); }
/* 開場：鏡頭從高處落到座位上。from＝有上一頁可以接的話，從它停著的地方滑過來 */
export function arrive(from){ if(REDUCED) return Promise.resolve(); led = from || null; landed = 0; stand(); return anim(from ? 1250 : 1700, k => { landed = k; stand(); if(k >= 1) led = null; }, {ease:E.io, keep:true}); }
/* 現在這一刻的畫面抄成一張圖。要重畫一次、同一個步驟裡就抄走：畫布交給螢幕之後就清空了，晚一拍抄到的是一張黑的 */
export function still(){ if(!S || !S.canvas.width) return null; const c = document.createElement("canvas"); c.width = S.canvas.width; c.height = S.canvas.height; paint(); c.getContext("2d").drawImage(S.canvas, 0, 0); return c; }

/* ================= 給介面用的 ================= */
const pv = V();
export function toScreen(p){ pv.copy(p).multiplyScalar(U).project(S.camera); return {x:(pv.x * .5 + .5) * S.boxW, y:(-pv.y * .5 + .5) * S.boxH}; }
/* 手牌最上緣（牌背那條稜）在畫面上的位置：選項膠囊要浮在它上面，不能壓到牌 */
export const handTop = k => { const g = handPose(0, S.rows === 2 ? 1 : 4 + k * 4, 0, false); return toScreen(V(0, TH / 2, -TD / 2).multiplyScalar(g.s).applyQuaternion(g.q).add(g.p)); };
/* 手牌最下緣、牌架左端：矮螢幕擺「你」的名牌用 */
export const handFoot = () => { const g = handPose(0, 0, 0, false); return toScreen(V(0, -TH / 2, TD / 2).multiplyScalar(g.s).applyQuaternion(g.q).add(g.p)); };
export const rackLeft = () => toScreen(at(0, -(S.rows === 2 ? 9.5 : 18.1) * S.hs / 2, 0, S.mz + .62 * S.hs).p);
export const handBottom = () => toScreen(at(0, 0, 0, S.mz + .62 * S.hs).p);
export const seatPoint = (r, lx, y, lz) => toScreen(at(r, lx, y, lz).p);
/* 一張牌在畫面上的四個角（沒抬起來時的位置：判斷指到誰要用靜止位置，不然牌一抬就從手指底下跑掉） */
export function tileBox(id){ const t = T(id); return [[-.5, -.5], [.5, -.5], [.5, .5], [-.5, .5]].map(c => toScreen(V(c[0] * TW, c[1] * TH, TD / 2).multiplyScalar(t.s).applyQuaternion(t.q).add(t.p))); }
export function pick(x, y, pad){
  if(!D) return null; const ids = D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]); let best = null, bd = pad || 0;
  for(const id of ids){
    const b = tileBox(id), xs = b.map(p => p.x), ys = b.map(p => p.y), x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys) - (T(id).want ? 14 : 0), y1 = Math.max(...ys);
    const d = Math.max(0, x0 - x, x - x1) + Math.max(0, y0 - y, y - y1); if(d <= bd && (best === null || d < bd || d === 0)){ best = id; bd = d; if(!d) return id; }
  }
  return best;
}
/* 牌桌自己的時鐘（毫秒，牌局速度調快它就走得快；整頁蓋住時停著） */
export const clock = () => clk;
/* 整頁被大廳蓋住的時候不要算圖：看不到的壁爐一樣吃電 */
export function doze(on){ if(!S) return; S.doze = on; if(!on) S.dirty = 4; }
export const busy = () => anims.length > 0 || S.tiles.some(t => t.busy);
export const fps = () => X.FX;
let again = 0;
/* 玩家自己選的就鎖住，不自動往下掉 */
export function setFx(v){ X.FX.forced = true; X.FX.tier = v; X.fxBuild(); S.dirty = 4; }
export function autoFx(){ again = 0; X.FX.tier = X.fxTier(); X.fxBuild(); S.dirty = 4; }
/* 電腦剛好在忙別的，畫質會自己掉一檔，以前就一整場都不回來。一局打完、桌子被結算蓋著的時候再試一次原本那一檔：現在這一檔畫得很輕鬆才試，試兩次又掉就認了，免得每一局忽高忽低 */
export function retryFx(){ const F = X.FX; if(F.forced || again >= 2 || !(F.lagMs > 0 && F.lagMs < 26)) return; const t = X.fxTier(); if(t === F.tier || F.tier === "high") return; again++; F.tier = t; X.fxBuild(); S.dirty = 4; }
/* 對帳：畫面記的「桌上擺成什麼樣」要跟引擎一模一樣。測試每一步都叫它——
   演錯一件事不會有人報錯，只會是某張牌少一張、多一張 */
export function audit(G){
  const bad = [], same = (a, b, w) => { const x = a.slice().sort((p, q) => p - q).join(), y = b.slice().sort((p, q) => p - q).join(); if(x !== y) bad.push(w + "：畫面 " + x + " ／ 引擎 " + y); };
  G.p.forEach((P, r) => {
    same(D.hand[r].concat(D.drawn[r] === null ? [] : [D.drawn[r]]), P.hand, r + " 手牌"); same(D.flowers[r], P.flowers, r + " 花"); same(D.river[r], P.river, r + " 海底"); same(D.melds[r].flat(), P.melds.flatMap(m => m.tiles), r + " 面子");
  });
  same(D.wall.slice(D.head, D.tail), G.wall.slice(G.head, G.tail), "牌牆");
  if(D.last !== null && !G.p.some(P => P.river[P.river.length - 1] === D.last)) bad.push("剛打的記號指到不在海底的牌 " + D.last);
  if(G.claims && !G.claims.rob && D.last !== G.claims.id) bad.push("可以吃碰的那張沒有記號");
  return bad;
}
/* 目錄頁的牌是用同一套幾何與材質先算好的圖（design/mahjong/bake.html） */
export const kit = {tileGeo, atlas, tileMat, COLS};
export function debug(){ return {S, D, clk, X}; }

/* 畫質「高」多一道牆角陰影，它用自己的材質把每個東西再畫一次，不認透明：一團灰塵、一片光在它眼裡是一塊實心方板，板子上就壓出黑塊。
   透明又不寫深度的一律不給它看。藏的時候改圖層、不改 visible：visible 會連掛在底下的實心東西一起藏掉。
   userData.shade＝是透明的，但還是要它的影子（room_board.js 的紙板人，那一步自己換成人的輪廓去畫） */
const solidOnly = M => { if(!M) return M; const hid = [], mask = []; let n = 0; const look = o => { const m = o.material; if(m && m.transparent && !m.depthWrite && !o.userData.shade && o.layers.mask){ hid[n] = o; mask[n++] = o.layers.mask; o.layers.mask = 0; } };
  class Solid extends M.GTAOPass { _overrideVisibility(){ super._overrideVisibility(); n = 0; this.scene.traverse(look); } _restoreVisibility(){ super._restoreVisibility(); while(n){ hid[--n].layers.mask = mask[n]; hid[n] = null; } } }
  return Object.assign({}, M, {GTAOPass:Solid}); };
export async function boot(canvas){
  try{ await Promise.all(['700 40px "Bodoni Moda"', '600 20px "Archivo"'].map(f => document.fonts.load(f))); }catch(e){ /* 字型載不到就用後面那幾個 */ }
  build(canvas); S.canvas = canvas; X.FX.mods = solidOnly(await X.fxLoad()); X.fxBuild(); fit();
  new ResizeObserver(fit).observe(canvas.parentNode);
  S.r.setAnimationLoop(frame);
}
