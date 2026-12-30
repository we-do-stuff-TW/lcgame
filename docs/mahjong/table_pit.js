/* 桌上的升降口：中央盤、抓位的銅盤、四道牌牆都從桌子裡面升上來。
   以前口是貼在桌布上的一塊平的黑色，打開的那半秒像破圖：沒有邊、沒有厚度，盤子降下去的時候剩一圈金線浮在黑裡。

   做法：桌布不真的挖洞。這塊板子的每一點照視線算出「看進去會碰到哪裡」（往下幾個牌寬、碰到哪一面壁），顏色和遠近都照那裡寫：
   一圈舊銅收邊 → 桌板的斷面（一層一層的木頭）→ 鋼的內壁 → 底，越往下越暗。遠近是真的，所以沉在裡面的盤子、正在升的牌看得到，也會被口的邊擋住。
   桌布一定要先畫、這塊緊接著畫（不管遠近直接蓋掉），後面的東西再照遠近來：口開著的時候 table.js 的 shadeOnce 把桌布排到最前面。
   不真的做一個筒子：桌布的材質不用重編、不多佔形狀，口多大都是同一塊。

   m.scale 就是口開多大（以前那塊黑的也是這樣用，等待畫面那幾支照舊）；m.gap 是口蓋開幾成：1＝沒有蓋，0＝兩片蓋子在中間合起來，跟桌布一樣平。 */
import * as THREE from "three";

const U = .36;
export const DEEP = 2.15;                               /* 看得到多深（牌的寬）。再往下就是升降台，幾乎全暗。桌子底下那塊真的木板在 2.25，要比它淺，不然看到的是一塊亮的木地板 */
const VERT = `uniform vec2 uHalf; uniform float uRc; varying vec2 vP; flat varying vec3 vEye, vBox;
void main(){
  vec3 X = modelMatrix[0].xyz, Y = modelMatrix[1].xyz, Z = modelMatrix[2].xyz, d = (cameraPosition - modelMatrix[3].xyz) / ${U}; vec2 k = vec2(length(X), length(Y)) / ${U};
  vEye = vec3(dot(d, normalize(X)), dot(d, normalize(Y)), dot(d, normalize(Z))); vBox.xy = uHalf * k; vBox.z = min(uRc * max(k.x, k.y), min(vBox.x, vBox.y)); vP = position.xy * k;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.);
}`;
const FRAG = `uniform mat4 modelMatrix, projectionMatrix; uniform vec3 uFelt; uniform float uGap, uReal, uLip; varying vec2 vP; flat varying vec3 vEye, vBox;
const float DEEP = ${DEEP.toFixed(2)}, BOARD = .42;
void main(){
  vec2 h = vBox.xy, dir = vP - vEye.xy; float rc = vBox.z, L = max(length(dir), 1e-4), slope = max(vEye.z, 1e-3) / L, g = h.x * uGap; dir /= L; if(abs(vP.x) > g) discard;
  /* 沿著視線往前，多遠碰到壁：先當成方的，落在圓角那一塊再改用圓角 */
  vec2 e = vec2(abs(dir.x) < 1e-5 ? 1e-5 : dir.x, abs(dir.y) < 1e-5 ? 1e-5 : dir.y), t = (h * sign(e) - vP) / e, n = t.x < t.y ? vec2(-sign(e.x), 0.) : vec2(0., -sign(e.y)), c = h - rc; float s = max(0., min(t.x, t.y)); vec2 q = vP + dir * s;
  if(abs(q.x) > c.x && abs(q.y) > c.y){ vec2 o = sign(q) * c, m = vP - o; float b = dot(m, dir), k = b * b - dot(m, m) + rc * rc; if(k > 0.){ s = max(0., -b + sqrt(k)); n = -(m + dir * s) / rc; } }
  float y = s * slope, lid = 0.; if(uGap < 1.){ float w = (sign(e.x) * g - vP.x) / e.x; if(w < s && w * slope < BOARD){ s = w; y = w * slope; n = vec2(-sign(e.x), 0.); lid = 1.; } }
  float base = step(DEEP, y); if(base > .5){ s = DEEP / slope; y = DEEP; } q = vP + dir * s;
  /* 光從上面進來：靠我這邊的燈照得到對面那面壁，越往下越照不到 */
  float px = max(fwidth(y), 1e-4), lit = .30 + .70 * max(0., dot(n, vec2(.16, -.987))), fall = exp(-.95 * y), u = dot(q, vec2(-n.y, n.x)) + atan(n.y, n.x) * rc;
  vec3 ply = mix(vec3(.150, .078, .036), vec3(.270, .160, .082), smoothstep(-.35, .35, sin(y * 44.)));
  vec3 iron = vec3(.135, .128, .118) * (.90 + .10 * sin(u * 61.) * sin(u * 23.)) + vec3(.10, .075, .04) * exp(-pow((y - BOARD - .10) * 11., 2.));      /* 內壁靠口的那一圈磨亮了一點 */
  vec3 col = mix(ply, iron, smoothstep(BOARD - px, BOARD + px, y)); col *= 1. - .75 * exp(-pow((y - BOARD) * 26., 2.));      /* 木頭和鋼之間那道縫 */
  col = mix(uFelt * .55, col, smoothstep(.05 - px, .05 + px, y)); col *= lit * fall * 1.5;
  /* 底：升降台。燈從口照下來，中間還看得到一點，越靠近壁越暗 */
  if(base > .5){ vec2 a = abs(q) - c; float far = rc - length(max(a, 0.)) - min(max(a.x, a.y), 0.); col = vec3(.030, .020, .013) * (.22 + .78 * smoothstep(0., min(4.5, min(h.x, h.y)), far)); }
  /* 收邊：貼著桌布的一圈舊銅，朝燈的那一段亮一點 */
  vec2 a = abs(vP) - c; float edge = rc - length(max(a, 0.)) - min(max(a.x, a.y), 0.), w = max(fwidth(edge), 1e-4), on = 1. - smoothstep(uLip - w, uLip + w, edge); vec2 f = normalize(max(a, vec2(1e-4)) * sign(vP));
  col = mix(col, vec3(.300, .186, .066) * (.62 + .55 * max(0., dot(f, vec2(-.35, .94)))) * (.72 + .28 * smoothstep(0., uLip * .5, edge)), on); y *= 1. - on; q = mix(q, vP, on);
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
  /* 遠近寫成碰到的那一點。uReal＝0 的只要樣子：底下的東西照舊看不到（show_emote.js 從那塊冒出來的人，腰以下是空的） */
  if(uReal > .5){ vec4 p = projectionMatrix * viewMatrix * vec4(modelMatrix[3].xyz + ${U} * (normalize(modelMatrix[0].xyz) * q.x + normalize(modelMatrix[1].xyz) * q.y - normalize(modelMatrix[2].xyz) * y), 1.); gl_FragDepth = p.z / p.w * .5 + .5; } else gl_FragDepth = gl_FragCoord.z;
}`;

/* 一個口。half＝半寬、半深（還沒乘 scale），rc＝圓角（跟半寬一樣大就是圓的），geo＝那個形狀的平板，felt＝桌布現在的顏色（同一個 Color，換桌布就跟著換） */
export function pit(geo, half, rc, felt, lip){
  const m = new THREE.Mesh(geo, new THREE.ShaderMaterial({vertexShader:VERT, fragmentShader:FRAG, depthFunc:THREE.AlwaysDepth, uniforms:{uHalf:{value:new THREE.Vector2(...half)}, uRc:{value:rc}, uFelt:{value:felt}, uGap:{value:1}, uReal:{value:1}, uLip:{value:lip || .07}}}));
  const u = m.material.uniforms, own = m.material.clone; Object.defineProperty(m, "gap", {get:() => u.uGap.value, set:v => { u.uGap.value = v; }});
  /* 別人借去用在 1×1 的板子上 */
  m.material.clone = function(){ const c = own.call(this); c.uniforms.uHalf.value.set(.5, .5); c.uniforms.uRc.value = .05; c.uniforms.uReal.value = 0; c.uniforms.uLip.value = .05; c.depthFunc = THREE.LessEqualDepth; return c; };
  m.rotation.x = -Math.PI / 2; m.position.y = .006; m.renderOrder = -1; m.visible = false; return m;
}
