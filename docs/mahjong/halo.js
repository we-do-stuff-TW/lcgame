/* 光從牌後面透出來。做法：一片光放在牌正面「往後一點點」的深度、照深度測試畫——
   隔壁牌的正面比它靠前，整面擋掉，牌面的顏色一點都不會被洗到；光只露在牌上下的空處、
   牌縫，和牌邊那一圈圓角上。深度只用一個的話，圓角跟平面的交界是一刀切，看起來像牌面鑲了框——
   所以同一片光分成幾層、深淺錯開疊起來：圓角越外面吃到越多層，往牌面淡掉。
   （原本是放在牌面前面、再把推薦那張重畫蓋上去，隔壁牌整張被疊了光。）
   位置在每次算圖前直接抄牌桌那張牌的矩陣，所以抬起來、被挪位子都黏著。 */
import { THREE } from "./show_kit.js";
import { light } from "./glow.js";
const M = 1.7, W = 1 + M * 2, H = 1.34 + M * 2;
/* 每一層比牌正面（牌厚 .84、正面在 .42）退多少 */
const DEPTHS = [.005, .012, .023, .038, .058];
const VS = "varying vec2 vP; void main(){ vP = position.xy; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
/* uK 亮幾成、uR 散多開。d＝離牌邊多遠（一張牌寬＝1） */
const FS = `#define LAYERS ${DEPTHS.length}.
varying vec2 vP; uniform float uK, uR;
void main(){
  vec2 q = abs(vP - vec2(0., .05)) - vec2(.5, .72) + .12; float d = max(0., length(max(q, 0.)) - .12);
  float a = (.78 * exp(-d * 6.5 / uR) + .34 * exp(-d * 2.3 / uR)) * (1. - smoothstep(.25, 1.65, d)), hot = exp(-d * 9. / uR);
  float cover = .72; vec3 c = mix(vec3(1., .57, .16), vec3(1., .79, .43), hot) * (1. + .55 * hot); a = min(1., a * uK);
  /* 電腦在線性空間疊，同樣的濃度會把隔壁牌的筆畫沖淡，所以收緊一點；手機直接疊在螢幕顏色上，不能用加的（紅綠一起頂到底會變成黃綠色） */
  #ifdef TONE_MAPPING
  cover = 1.;   c = linearToOutputTexel(vec4(toneMapping(c), 1.)).rgb;
  #else
  a = pow(max(a, 0.), 1.5); c *= 1.15;
  #endif
  /* 分層之後每層只給一份，疊滿 LAYERS 層剛好等於原本一片的濃度 */
  float one = 1. - pow(max(1. - a * cover, 0.), 1. / LAYERS);
  gl_FragColor = vec4(c * one / cover, one);
}`;
/* n＝最多同時亮幾張 */
export function halo(K, n){
  const S = K.S;
  const one = new THREE.PlaneGeometry(W, H), pg = new THREE.BufferGeometry(), at = one.attributes.position.array, ix = one.index.array, off = new THREE.Matrix4().makeTranslation(0, 0, .42);
  pg.setAttribute("position", new THREE.Float32BufferAttribute(DEPTHS.flatMap(d => [...at].map((v, i) => i % 3 === 2 ? -d : v)), 3)); pg.setIndex(DEPTHS.flatMap((d, n) => [...ix].map(i => i + n * at.length / 3))); one.dispose();
  const L = Array.from({length:n}, () => { const m = light(new THREE.Mesh(pg, new THREE.ShaderMaterial({vertexShader:VS, fragmentShader:FS, transparent:true, depthWrite:false, blending:THREE.CustomBlending, blendSrc:THREE.OneFactor, blendDst:THREE.OneMinusSrcAlphaFactor, uniforms:{uK:{value:0}, uR:{value:1}}}))); m.matrixAutoUpdate = false; m.renderOrder = 6; m.visible = false; K.put(m); return m; });
  /* 牌跟牌中間那條縫、牌跟木架的交界，環境遮蔽算得很黑又有雜點，光打上去會變成一圈麻點：整排手牌前面放一片看不見的長條把它蓋平（只有算遮蔽時看得到）。
     蓋整排、一開始就在，才不會看得出一塊的邊、也不會亮起來的那一刻跳一下 */
  const strip = new THREE.Mesh(new THREE.PlaneGeometry(1, 1.92).translate(0, .03, 0), new THREE.MeshBasicMaterial({colorWrite:false, depthWrite:false})), fit = () => { const s = S.hs, al = S.al; strip.position.set(0, (.13 + .42 * Math.sin(al) + .67 * Math.cos(al) + .46 * Math.sin(al)) * s, S.mz + (.46 * Math.cos(al) - .67 * Math.sin(al)) * s); strip.rotation.x = -al; strip.scale.set(S.rackBars[0].l.scale.x, s, 1); }; strip.frustumCulled = false; K.put(strip); fit(); K.hear("size", fit);
  const mt = new THREE.Matrix4(); let on = [];
  /* 那張牌剛好也在動的話，光要跟它同一格到：在場景要畫之前才抄 */
  const was = S.scene.onBeforeRender; S.scene.onBeforeRender = function(...a){ was.apply(this, a); on.forEach((o, i) => { S.im.getMatrixAt(o.id, mt); L[i].matrix.multiplyMatrices(mt, off); L[i].updateMatrixWorld(true); if(o.bead) o.bead(mt); }); }; K.on(() => { S.scene.onBeforeRender = was; });
  /* list：[{id, k 亮幾成, r 散多開}] */
  return {set(list){ on = list; L.forEach((m, i) => { const o = list[i]; m.visible = !!o && o.k > 0; if(o){ m.material.uniforms.uK.value = o.k; m.material.uniforms.uR.value = o.r; } }); }, get on(){ return on; }};
}
/* 最好那張上緣的銅珠 */
export function bead(K){
  const m = new THREE.Mesh(new THREE.SphereGeometry(.145, 28, 20), K.S.brass.clone()); m.material.transparent = true; m.material.color.set(0xc9a25e); m.material.roughness = .24; m.material.metalness = .7; m.material.emissive.set(0xffa634); m.material.emissiveIntensity = .04; m.renderOrder = 8; m.matrixAutoUpdate = false; m.visible = false; K.put(m); const o = new THREE.Matrix4();
  return {m, at(mt, k){ m.matrix.multiplyMatrices(mt, o.makeTranslation(0, .67 + .10 + (1 - k) * .55, .06)).scale(new THREE.Vector3(1, 1, 1).multiplyScalar(Math.max(.001, Math.min(1, k * 1.6)))); m.updateMatrixWorld(true); }};
}
