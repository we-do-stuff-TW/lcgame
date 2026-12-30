/* ============================================================
   牌的長相 — 形狀、牌面刻痕、牌背竹絲、釉
   ------------------------------------------------------------
   144 張是同一塊形狀、同一支著色器，一次畫完。
   長相是 Francis 2026-12-31 挑定的（新舊並排，他選原本的）：竹絲紋的牌背、牌面一層亮釉。要改先給他看，不要順手調。
   沒挑中的那一版（純色牌背、收掉反光、牌腳一圈暗）在 design/mahjong/look4/passed/tile_look.js。
   ============================================================ */
import * as THREE from "three";
import * as X from "./stage11.js";
import { drawFace, FACE_W, FACE_H } from "./faces.js";
import { TW, TH, TD } from "./table.js";      /* 兩支互相用：這裡只准在函式裡面讀，最外層讀會是空的 */

/* 幾何：圓角方塊。part 告訴著色器這個頂點要讀圖集的哪一格：1 正面（牌面）、2 背面（竹絲）、0 側面（空白）。
   同一面的頂點共用（index）：一張從 1764 個頂點變 384 個，畫出來一模一樣 */
export function tileGeo(seg, R){
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, part = new Float32Array(pos.count);
  const H = [TW / 2, TH / 2, TD / 2], half = 1 / (seg * 2 + 1) / 2;
  const V = (x, y, z) => new THREE.Vector3(x, y, z), v = V(), n = V();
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
export const COLS = 8;
const ROWS = 6, BLANK = 42, BAMBOO = 43;
/* 圖集：顏色一張、法線一張。刻痕＝同一份路徑畫成灰階高度、糊開邊緣、再轉法線——
   漆是填在刻痕裡的，光斜斜照過來筆畫邊上會有一道亮、一道暗，這是「刻的」跟「印的」差別所在 */
export function atlas(aniso, size){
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
export function tileMat(tex){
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
