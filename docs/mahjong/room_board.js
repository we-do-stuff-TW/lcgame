/* 平面的人：素材庫的去背頭像貼在一塊紙板上。房間裡排在桌前的自己、選角色那一排牌面、立體的人載不到時坐在桌邊的，都用這支。 */
import { THREE, PPL } from "./show_kit.js";

/* 頭像做成貼圖，同一位只做一次；拿不到回 null，下次再問 */
const cache = new Map();
export const tex = ch => { if(cache.has(ch)) return cache.get(ch); const p = PPL.face(ch).then(m => { if(!m){ cache.delete(ch); return null; } const t = new THREE.Texture(m); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; t.needsUpdate = true; return t; }); cache.set(ch, p); return p; };
/* 三件事：
   一、圖只畫到腰，下緣是一刀平切。往下多接一截、兩邊往內收、很快沒進暗處，看起來是坐在陰影裡。直拿時不接：那一截會躺到桌布上變成黑塊，本來就有桌沿擋著。
   二、左右兩家的手和袖子跨到桌沿上，紙板跟桌面一交就是一條平線。快碰到桌面的地方淡掉（side）。
   三、牆角陰影（GTAO）那一步會用自己的材質把每個東西再畫一次，不認透明，整張方形都算進去，牌牆就冒出髒點。那一步改畫人的輪廓（一列一列的實心橫條）。 */
const LEG = .22, RIM = "6.0";      /* 桌沿外緣大約在房間單位 6（桌布半邊加木框） */
const quad = (P, T, x0, x1, y0, y1) => { for(const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]){ P.push(x, y, 0); T.push(x + .5, y + .5); } };
const shape = map => {
  const M = 288, c = document.createElement("canvas"); c.width = c.height = M; const x = c.getContext("2d", {willReadFrequently:true}); x.drawImage(map.image, 0, 0, M, M); const d = x.getImageData(0, 0, M, M).data, P = [], T = [], I = []; quad(P, T, -.5, .5, -.5 - LEG, .5);
  for(let y = 0; y < M; y++) for(let i = 0; i < M; i++){ const on = k => k >= 0 && k < M && d[(y * M + k) * 4 + 3] > 120; if(!on(i)) continue; const a = i; while(on(i)) i++; if(i - a > 2) quad(P, T, a / M - .5, i / M - .5, .5 - (y + 1) / M, .5 - y / M); }
  for(let k = 0; k < P.length / 12; k++) I.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3); return {P, T, I};
};
/* h＝高。side＝左右兩家；bare＝不接下面那一截；fade＝整個下半淡掉（房間頁排在桌前的人） */
export function board(h, o){
  o = o || {}; const mat = new THREE.MeshBasicMaterial({transparent:true, alphaTest:.03, depthWrite:false, color:0xe9dcc8, toneMapped:true}), f = `${+!!o.side}${+!!o.bare}${+!!o.fade}`;
  mat.customProgramCacheKey = () => "board" + f;
  mat.onBeforeCompile = s => {
    s.vertexShader = s.vertexShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoom;").replace("#include <project_vertex>", "#include <project_vertex>\nvRoom = (modelMatrix * vec4(position, 1.)).xyz;");
    s.fragmentShader = s.fragmentShader.replace("#include <common>", "#include <common>\nvarying vec3 vRoom;").replace("#include <map_fragment>", `#ifdef USE_MAP      /* 照片還沒到、先在背後編好的時候沒有這張圖 */
    vec4 px = texture2D(map, vec2(vMapUv.x, max(vMapUv.y, .012)));
    float leg = clamp(-vMapUv.y / ${LEG.toFixed(2)}, 0., 1.); px.rgb *= mix(1., .03, smoothstep(-.42, .1, leg - max(vMapUv.y, 0.) * 2.4));
    ${o.fade ? "px.a *= smoothstep(.02, .26, vMapUv.y);" : o.bare ? "px.a *= step(0., vMapUv.y);" : "px.a *= 1. - smoothstep(.12, .8, leg + max(0., abs(vMapUv.x - .5) - .2) * 3.4 * step(vMapUv.y, 0.) + max(0., abs(vMapUv.x - .5) - .3) * 1.6 * smoothstep(.1, 0., vMapUv.y));"}
    ${o.side ? `px.a *= mix(1., smoothstep(.03, .62, vRoom.y), 1. - smoothstep(${RIM} - .3, ${RIM}, abs(vRoom.x)));` : ""}
    diffuseColor *= px;
    #endif`); };
  const m = new THREE.Mesh(new THREE.BufferGeometry(), mat); m.renderOrder = 1; m.visible = false; m.userData.shade = true; let all = 6;
  m.onBeforeRender = (r, s, c, geo, used) => { if(used !== m.material) geo.setDrawRange(6, all - 6); }; m.onAfterRender = (r, s, c, geo) => geo.setDrawRange(0, 6);
  /* 換臉：同一塊板子可以換人。parameters 給別題讀板子大小用，跟 PlaneGeometry 同名 */
  m.wear = map => {
    if(map && mat.map !== map){ const first = !mat.map, q = map.userData.shape || (map.userData.shape = shape(map)), g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(q.P.map(v => v * h), 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(q.T, 2)); g.setAttribute("normal", new THREE.Float32BufferAttribute(q.P.map((_, k) => k % 3 === 2 ? 1 : 0), 3)); g.setIndex(q.I); g.setDrawRange(0, 6); all = q.I.length; g.parameters = {width:h, height:h}; m.geometry.dispose(); m.geometry = g; mat.map = map; if(first) mat.needsUpdate = true; }
    m.visible = !!map; return m; };
  return m;
}
/* 頭在圖裡的哪裡：t 頭頂、h 頭頂到下巴、x 中線（都是整張圖的幾成）。每張圖的人大小不一樣，牌面上的臉要一樣大，量輪廓：下巴＝頭最寬的地方以下、最細的那一排 */
export const headOf = m => {
  const N = 96, c = document.createElement("canvas"); c.width = c.height = N; const g = c.getContext("2d", {willReadFrequently:true}); try{ g.drawImage(m, 0, 0, N, N); }catch(e){ return {t:.04, h:.5, x:.5}; } const d = g.getImageData(0, 0, N, N).data, W = [], X = [];
  for(let y = 0; y < N; y++){ let w = 0, x = 0; for(let i = 0; i < N; i++) if(d[(y * N + i) * 4 + 3] > 120){ w++; x += i; } W.push(w); X.push(w ? x / w : 0); }
  const t = Math.max(0, W.findIndex(w => w > 3)); let a = t, b = 0; for(let y = t; y < t + N * .42; y++) if(W[y] > W[a]) a = y; b = a; for(let y = a; y < Math.min(N - 8, t + N * .74); y++) if(W[y] < W[b]) b = y;
  const h = b - a < 5 || W[b] > W[a] * .8 ? .56 : Math.max(.42, Math.min(.72, (b - t) / N)), n = Math.round(h * N); let x = 0; for(let y = t; y < t + n; y++) x += (X[y] || N / 2) / n; return {t:t / N, h, x:(x + .5) / N};      /* 長髮蓋住脖子的人輪廓收不進去，量不到下巴，用一般的頭高 */
};
