/* ============================================================
   牌的長相 — 形狀、牌面刻痕、樹脂、貼在桌上那一圈暗
   ------------------------------------------------------------
   144 張是同一塊形狀、同一支著色器，一次畫完。長相全部在著色器裡算，不多一塊料、不多一張貼圖。
   真的台灣牌是密胺樹脂：白的一塊、綠的一塊黏起來，磨圓、拋光、刻字、填漆。這裡照這個順序做。
   ============================================================ */
import * as THREE from "three";
import * as X from "./stage11.js";
import { drawFace, FACE_W, FACE_H } from "./faces.js";
import { TW, TH, TD } from "./table.js";      /* 兩支互相用：這裡只准在函式裡面讀，最外層讀會是空的 */

export const COLS = 8;
const ROWS = 6, BLANK = 42, BACKC = 43;
const SLOPE = 1.5;      /* 圖裡的斜度放大幾倍存（一格只有 0–255） */
const ROUND = .125;      /* 反光用的圓角，比形狀的（.085）大：亮光從平面慢慢彎下去。兩個一樣大的話，平面跟圓角的交界是一條折線，稜上的亮帶會像貼上去的一條紙 */

/* 圓角方塊。part 告訴著色器這個頂點要讀圖集的哪一格：1 正面（牌面）、2 背面、0 側面（空白）。
   同一面的頂點共用（index）：一張從 1764 個頂點變 384 個，144 張、一格畫三遍（上色、影子、牆角陰影），省下來的拿去算樹脂 */
export function tileGeo(seg, R){
  const g = new THREE.BoxGeometry(1, 1, 1, seg * 2 + 1, seg * 2 + 1, seg * 2 + 1), pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv, part = new Float32Array(pos.count);
  const H = [TW / 2, TH / 2, TD / 2], half = 1 / (seg * 2 + 1) / 2, n = new THREE.Vector3();
  for(let i = 0; i < pos.count; i++){
    const v = [pos.getX(i), pos.getY(i), pos.getZ(i)], c = v.map(Math.sign), face = Math.abs(nor.getZ(i)) > .5 ? Math.sign(nor.getZ(i)) : 0;
    /* 除了正中間那一格，其他切線全部擠到圓角上 */
    n.set(...v.map((x, k) => { const u = Math.abs(x); return u <= half + 1e-6 ? 0 : (u - half) / (.5 - half) * c[k]; })).normalize();
    pos.setXYZ(i, c[0] * (H[0] - R) + n.x * R, c[1] * (H[1] - R) + n.y * R, c[2] * (H[2] - R) + n.z * R); nor.setXYZ(i, n.x, n.y, n.z);
    uv.setXY(i, pos.getX(i) / TW + .5, pos.getY(i) / TH + .5); part[i] = face > 0 ? 1 : face < 0 ? 2 : 0;
  }
  g.setAttribute("aPart", new THREE.BufferAttribute(part, 1)); g.clearGroups(); g.computeBoundingSphere();
  return g;
}

/* 圖集兩張。map＝顏色；nor＝刻痕，四格都是同一份筆畫（畫成灰階）算出來的，漆一定剛好在溝裡：
     紅綠  往溝裡是哪個方向、筆畫邊有多陡
     藍    糊得寬的那一份（1 牌面、0 筆畫中間）：溝的剖面從這裡算
     透明  只糊一點點的那一份：0.5 的那條線就是筆畫的邊。放大來看的時候照它重新畫邊，圖不必加大、邊也不會一格一格 */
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
  /* 背面是一塊色料，不是竹片：只有攪料時留下來的一點點濃淡，大塊、軟的，遠看就是一整塊顏色 */
  { const N = 64, f = X.noiseField(N, 4, 3, 21), c = document.createElement("canvas"); c.width = c.height = N; const q = c.getContext("2d"), im = q.createImageData(N, N);
    f.forEach((v, i) => { const x = 240 + (v - .5) * 14; im.data[i * 4] = im.data[i * 4 + 1] = im.data[i * 4 + 2] = x; im.data[i * 4 + 3] = 255; }); q.putImageData(im, 0, 0);
    cg.imageSmoothingEnabled = true; cg.drawImage(c, 0, 0, N, N, (BACKC % COLS) * cw, (BACKC / COLS | 0) * ch, cw, ch); }
  const src = hg.getImageData(0, 0, size, size).data, n = size * size, last = size - 1;
  let a = new Float32Array(n), b = new Float32Array(n);
  for(let i = 0; i < n; i++) a[i] = src[i * 4] / 255;
  /* 方塊糊：橫一趟、直一趟 */
  const blur = rad => { const w = 1 / (rad * 2 + 1);
    for(let y = 0; y < size; y++){ const o = y * size; let s = 0; for(let x = -rad; x <= rad; x++) s += a[o + Math.max(0, x)];
      for(let x = 0; x < size; x++){ b[o + x] = s * w; s += a[o + Math.min(last, x + rad + 1)] - a[o + Math.max(0, x - rad)]; } }
    for(let x = 0; x < size; x++){ let s = 0; for(let y = -rad; y <= rad; y++) s += b[Math.max(0, y) * size + x];
      for(let y = 0; y < size; y++){ a[y * size + x] = s * w; s += b[Math.min(last, y + rad + 1) * size + x] - b[Math.max(0, y - rad) * size + x]; } } };
  /* 直接交一塊數字給顯示卡，不經過畫布：畫布會把透明的那一格乘進顏色裡。畫布是上面第一列、這裡是下面第一列，所以倒著放 */
  const d = new Uint8Array(n * 4), flip = y => (last - y) * size;
  blur(1); if(size > 1024) blur(1);      /* 小張的只糊一趟：同樣兩格，在小張上是兩倍寬，筆畫的直角會被磨圓、靠得近的兩筆會黏起來 */
  for(let y = 0; y < size; y++) for(let x = 0, i = y * size, j = flip(y) * 4 + 3; x < size; x++, i++, j += 4) d[j] = a[i] * 255 + .5;
  blur(Math.round(size / 1024));
  for(let y = 0; y < size; y++) for(let x = 0; x < size; x++){
    const i = y * size + x, l = a[y * size + Math.max(0, x - 1)], r = a[y * size + Math.min(last, x + 1)], u = a[Math.max(0, y - 1) * size + x], v = a[Math.min(last, y + 1) * size + x], j = (flip(y) + x) * 4;
    d[j] = Math.min(255, Math.max(0, (l - r) * SLOPE * 127 + 128.5)); d[j + 1] = Math.min(255, Math.max(0, (v - u) * SLOPE * 127 + 128.5)); d[j + 2] = a[i] * 255 + .5;
  }
  const map = new THREE.CanvasTexture(cc), nor = new THREE.DataTexture(d, size, size); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = nor.anisotropy = aniso;
  nor.magFilter = THREE.LinearFilter; nor.minFilter = THREE.LinearMipmapLinearFilter; nor.generateMipmaps = true; nor.needsUpdate = true; return {map, nor};
}

/* 牌的材質。每一點先回到「在這張牌的哪裡」（vLoc），圓角、接縫、透光都從那裡算 */
export function tileMat(tex){
  const cell = k => new THREE.Vector2(k % COLS, k / COLS | 0), f = x => x.toFixed(4);
  const u = {uGrid:{value:new THREE.Vector2(COLS, ROWS)}, uBlank:{value:cell(BLANK)}, uBackC:{value:cell(BACKC)}, uCut:{value:-TD / 2 + TD * .34},
    uBody:{value:new THREE.Color(0xfffaf0)}, uBack:{value:new THREE.Color(0x0c8a63)}, uThru:{value:.14}};
  const m = new THREE.MeshPhysicalMaterial({map:tex.map, normalMap:tex.nor, normalScale:new THREE.Vector2(1, 1), roughness:.35, metalness:0, specularIntensity:.6, envMapIntensity:1});
  m.userData.u = u;
  m.onBeforeCompile = sh => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace("#include <common>", `#include <common>
        attribute float aPart; attribute vec2 aFace, aFx, aTone; uniform vec2 uGrid, uBlank, uBackC;
        varying vec3 vLoc, vAx, vAy; varying vec4 vFx; varying vec4 vSit;`)
      .replace("#include <uv_vertex>", `#include <uv_vertex>
        vec2 cellK = aPart > 1.5 ? uBackC : aPart > .5 ? aFace : uBlank;
        vec2 qK = aPart > .5 ? vec2(uv.x, 1. - uv.y) * .98 + .01 : vec2(.5);
        vec2 tK = (cellK + qK) / uGrid; tK.y = 1. - tK.y;
        vMapUv = vNormalMapUv = tK; vLoc = position; vFx = vec4(aFx, aTone);
        /* 這張牌自己的橫、直兩根軸（鏡頭座標），還有「上」在它身上是哪個方向。vSit.w＝離自己最低那一點多高 */
        mat3 aK = mat3(1.);
        #ifdef USE_INSTANCING
          aK = mat3(instanceMatrix); aK /= length(aK[0]);
        #endif
        vAx = normalize(normalMatrix * aK[0]); vAy = normalize(normalMatrix * aK[1]);
        mat3 wK = mat3(modelMatrix) * aK; vSit.xyz = vec3(wK[0].y, wK[1].y, wK[2].y) / length(wK[0]);
        vSit.w = dot(vSit.xyz, position) + dot(abs(vSit.xyz), vec3(${f(TW / 2)}, ${f(TH / 2)}, ${f(TD / 2)}));`);
    sh.fragmentShader = sh.fragmentShader
      .replace("#include <common>", `#include <common>
        uniform vec3 uBody, uBack; uniform float uCut, uThru; varying vec3 vLoc, vAx, vAy; varying vec4 vFx; varying vec4 vSit;
        /* 糊開的筆畫 → 多高（1 牌面、0 溝底） */
        #define HGT(x) (smoothstep(.48, .92, x) * .86 + smoothstep(-.1, .5, x) * .14)
        const vec3 HALF = vec3(${f(TW / 2)}, ${f(TH / 2)}, ${f(TD / 2)});`)
      .replace("#include <map_fragment>", `
        /* 刻痕。剖面分兩段：漆的邊線外面是一道窄而陡的白溝壁（刻刀切的，漆抹平之後露出來的那一截），裡面的漆只微微凹。
           照糊開的原樣用的話是一條寬寬的緩坡，看起來像凸起來的膠字 */
        vec2 texK = vec2(textureSize(normalMap, 0)), dxK = dFdx(vNormalMapUv), dyK = dFdy(vNormalMapUv); vec4 gv = texture2D(normalMap, vNormalMapUv); vec2 fall = (gv.xy * 255. - 128.) / 127.;
        float wallT = clamp((gv.z - .48) / .44, 0., 1.), bedT = clamp((gv.z + .1) / .6, 0., 1.), ink = 1. - HGT(gv.z);
        vec2 cut = fall * (texK.x / 2048. * ${f(2.4 / SLOPE)}) * (.86 / .44 * 6. * wallT * (1. - wallT) + .14 / .6 * 6. * bedT * (1. - bedT)); cut /= max(1., length(cut));
        /* 近看：一格圖攤到好幾個畫素上，顏色那張的邊會變成一格一格。照筆畫的邊線重新畫，漆的顏色往筆畫裡面挪一點去拿（邊上那一格混了白）。遠看照舊，用縮好的圖才不會閃 */
        float texelK = sqrt(abs(dxK.x * dyK.y - dxK.y * dyK.x) * texK.x * texK.y) /* 一個畫素蓋到幾格圖 */, closeK = 1. - smoothstep(.55, 1.1, texelK), ew = max(fwidth(gv.w) * .75, .02), side = step(gv.w, .97) * closeK;
        vec2 inward = fall / max(length(fall), .02) / 2048. * (1.8 * smoothstep(.15, .5, gv.w) * side);
        diffuseColor.rgb *= mix(textureGrad(map, vMapUv + inward, dxK, dyK).rgb, vec3(1.), side * smoothstep(.5 - ew, .5 + ew, gv.w));
        /* 光從哪邊來（燈加上面前那盞補光），在這張牌的面上是哪個方向。口緣擋住光，靠光那一道溝壁跟溝底的一截是暗的，對面那道是亮的。
           少了這一筆，光從哪邊來看不出來，凹的會看成凸的；只算「上面來的光」的話，平躺在桌上的牌就沒有刻痕，像印上去的 */
        vec3 keyK = vec3(0.);
        #if NUM_SPOT_LIGHTS > 0
          keyK += normalize(spotLights[0].position + vViewPosition);
        #endif
        #if NUM_DIR_LIGHTS > 0
          keyK += directionalLights[0].direction;
        #endif
        vec2 lean = vec2(dot(keyK, vAx), dot(keyK, vAy)); lean /= max(1., length(lean));
        float lip = clamp(HGT(texture2D(normalMap, vNormalMapUv + lean * vec2(${f(.98 / COLS * .026)}, ${f(.98 / ROWS * .026 / TH)})).z) - 1. + ink, 0., 1.);
        /* 白的那塊跟色料那塊的交界：一條細縫。遠看細不過一個畫素，就照畫素的寬度攤淡，不會一閃一閃 */
        float seam = vLoc.z - uCut, px = fwidth(vLoc.z), sw = max(.0065, px * .8), slit = exp(-seam * seam / (sw * sw)) * min(1., .0065 / sw);
        float body = smoothstep(-max(.004, px * .7), max(.004, px * .7), seam);
        diffuseColor.rgb = pow(diffuseColor.rgb, vec3(1.45));
        vec3 white = uBody * (1. + vFx.z * vec3(.5, .55, .75)), dye = uBack * (1. + vFx.z * .6);
        /* 兩塊料互相透一點顏色過去 */
        white = mix(white, white * (uBack / max(max(uBack.r, uBack.g), uBack.b) * .5 + .5), .30 * exp(-max(seam, 0.) / .035));
        dye += uBody * .035 * exp(min(seam, 0.) / .03);
        diffuseColor.rgb *= mix(dye, white, body) * (1. - .55 * slit) * (1. - .5 * lip) * (1. + (1. - ink) * clamp(dot(cut, lean), -.6, .45));`)
      /* 漆收乾之後比牌面亮一點；每張拋光差一點點 */
      .replace("#include <roughnessmap_fragment>", "#include <roughnessmap_fragment>\nroughnessFactor = mix(roughnessFactor + vFx.w * .05, .25, smoothstep(.6, .85, ink));")
      .replace("#include <normal_fragment_begin>", `
        vec3 nL = vLoc - clamp(vLoc, ${f(ROUND)} - HALF, HALF - ${f(ROUND)}); nL = normalize(nL);
        nL += vLoc * .08;      /* 磨出來的面不是真的平，中間鼓一點點：一張牌裡的反光才有濃淡。全平的話，照到燈的那幾張會整片一起泛白 */
        nL.xy += cut * step(.5, nL.z) + vFx.zw * .012; nL.z += seam / sw * slit * .5; nL = normalize(nL);
        vec3 vAz = cross(vAx, vAy), normal = normalize(nL.x * vAx + nL.y * vAy + nL.z * vAz), nonPerturbedNormal = normal;`)
      .replace("#include <normal_fragment_maps>", "")
      .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        float rimK = pow(1. - abs(dot(normalize(vViewPosition), normal)), 2.);
        totalEmissiveRadiance += diffuseColor.rgb * .022 + vec3(1., .70, .30) * vFx.x * (.16 * diffuseColor.rgb + .62 * rimK * smoothstep(.0, .3, diffuseColor.g));`)
      /* 光滲進樹脂：從這一點朝燈走，走多遠才出得去，越近越亮、越深越暖。背光的側面因此上緣透亮、往下收暗，不是一片平的灰。
         出口在色料那一邊的，色料會把光吃掉，不算；左右兩側也不算，那裡永遠貼著隔壁那張 */
      .replace("#include <lights_fragment_end>", `#include <lights_fragment_end>
        #if NUM_SPOT_LIGHTS > 0
          getSpotLightInfo(spotLights[0], geometryPosition, directLight);
          vec3 inK = vec3(dot(directLight.direction, vAx), dot(directLight.direction, vAy), dot(directLight.direction, vAz));
          vec3 farK = (HALF * sign(inK) - vLoc) / (abs(inK) + 1e-4) * sign(inK); float deep = max(0., min(farK.y, farK.z));
          float outZ = vLoc.z + inK.z * deep;
          reflectedLight.directDiffuse += directLight.color * diffuseColor.rgb * exp(-deep * vec3(5., 6.4, 8.6)) * (1. - smoothstep(0., .5, dot(normal, directLight.direction))) * smoothstep(uCut - .02, uCut + .06, outZ) * body * uThru;
          /* 漆乾了是中間凹、靠邊往上爬一圈：對著光的那一邊反一道細細的亮，遠看太細就收掉 */
          reflectedLight.directSpecular += directLight.color * smoothstep(.06, .24, gv.z) * (1. - smoothstep(.34, .46, gv.z)) * pow(max(0., dot(fall, lean) / max(length(fall), .02)), 2.) * (1. - smoothstep(1.2, 3., texelK)) * .17;
        #endif
        float pit = smoothstep(.6, .85, ink); reflectedLight.indirectSpecular *= 1. - .6 * pit; reflectedLight.directSpecular *= 1. - .35 * pit;      /* 溝底只看得到一小塊天花板：照樣反光的話，黑漆會泛白、紅漆會變粉 */`)
      /* 腳邊：桌子（或底下那張牌）擋掉一半的天光。夾縫裡幾乎側對鏡頭的那一面，內插會衝出牌外變成負的，不擋住的話那幾個點會亮成白的 */
      .replace("#include <opaque_fragment>", `outgoingLight *= (1. - .50 * exp(-max(vSit.w, 0.) / .07)) * (1. - vFx.y);
        #include <opaque_fragment>`);
  };
  return m;
}

/* 牌坐到桌上：每張一點點不一樣、腳下一圈貼著牌的暗。
   燈的影子為了不長斑，本來就要離開牌腳一點點，中間那條縫會讓牌看起來是浮著的——補的就是那條縫。
   暗的那一圈是另一塊料，但位置直接用牌的那一份，牌走到哪、倒下去、提起來，它自己跟、自己淡掉，不用另外記帳 */
export function settle(im, seed){
  const n = im.count, r = X.mulberry32(seed || 7), t = new Float32Array(n * 2); for(let i = 0; i < t.length; i++) t[i] = (r() + r() - 1) * .05;
  const tone = new THREE.InstancedBufferAttribute(t, 2); im.geometry.setAttribute("aTone", tone);
  /* 兩張蓋著的牌對調編號，深淺也要跟著換，不然換的那一格看得出來 */
  im.userData.trade = (a, b) => { for(let k = 0; k < 2; k++){ const x = t[a * 2 + k]; t[a * 2 + k] = t[b * 2 + k]; t[b * 2 + k] = x; } tone.needsUpdate = true; };
  const f = x => x.toFixed(4), E = .30, m = new THREE.ShaderMaterial({transparent:true, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-1, polygonOffsetUnits:-1,
    vertexShader:`varying vec2 vP, vH; varying float vA;
      void main(){
        vec3 H = vec3(${f(TW / 2)}, ${f(TH / 2)}, ${f(TD / 2)}); mat3 R = mat3(instanceMatrix); float s = length(R[0]); R /= s; vec3 up = abs(vec3(R[0].y, R[1].y, R[2].y)), c = instanceMatrix[3].xyz;
        float low = c.y / s - dot(up, H), k = max(up.x, max(up.y, up.z)); vec3 a, b;
        if(up.z >= k){ a = R[0]; b = R[1]; vH = H.xy; } else if(up.y >= k){ a = R[0]; b = R[2]; vH = H.xz; } else { a = R[1]; b = R[2]; vH = H.yz; }
        /* 平平坐著才有；歪著（正在倒）、離桌、還在桌子底下的都沒有 */
        vA = smoothstep(.93, .995, k) * (low < 0. ? smoothstep(-.25, -.03, low) : exp(-low / .09));
        vP = position.xy * 2. * (vH + ${f(E)}); vec2 g = c.xz + (a.xz * vP.x + b.xz * vP.y) * s;
        gl_Position = vA < .02 ? vec4(2., 2., 2., 1.) : projectionMatrix * modelViewMatrix * vec4(g.x, .006, g.y, 1.);
      }`,
    fragmentShader:`varying vec2 vP, vH; varying float vA;
      void main(){
        vec2 q = abs(vP) - vH + .10; float d = length(max(q, 0.)) + min(max(q.x, q.y), 0.) - .10, x = max(d + .03, 0.);
        float a = vA * (.62 * exp(-x / .035) + .34 * exp(-x / .11)) * smoothstep(${f(E)}, ${f(E * .6)}, d);
        #ifdef TONE_MAPPING
          a = 1. - pow(1. - a, .4545);      /* 手機沒有後處理，直接疊在螢幕的顏色上 */
        #endif
        gl_FragColor = vec4(0., 0., 0., a);
      }`});
  const foot = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), m, n); foot.instanceMatrix = im.instanceMatrix; foot.frustumCulled = false; foot.renderOrder = -1; im.add(foot); return im;
}
