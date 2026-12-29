/* 牆角陰影（畫質「高」那一層）。它在螢幕上找附近有沒有東西擋著，畫得出牌縫、椅腳、書櫃層板裡那一點暗。原本的做法有四個毛病：
   一、隔著一段距離的東西也照算：骰子後面的牌、手牌後面的花牌，側面各印上一圈灰。改成前後離得越遠算得越輕，貼著的才算足。
      不能只把距離切短：切在哪裡，牆上就多一道邊。
   二、每一點只看三個方向，照一張五乘五的小圖轉，顆粒每一格都落在同一個地方，靜下來疊二十四格也疊不掉。
      改成疊的時候每一格換一個轉法，疊完就是平均值。在動的那幾格固定用第一張，不會一閃一閃。
   三、抹勻的時候是隨便撈十六點，而且不管那一點是不是同一個面。有人坐著呼吸的時候畫面停在第一格、不會往下疊，一倍的螢幕上看到的就是
      沒抹勻的那一張：牌縫裡一粒一粒的砂，縫裡的暗又被撈到牌邊，斷斷續續像一排白點。
      改成橫的五點、直的五點：剛好是那張小圖的一輪，二十五個轉法各算到一次，一格就是平均值；離開這個面的點不算。
      朝向是零的地方（人，見 actor_skin.js）不要這一層：算的那一道就要放過，不然算出來的不是數字，乘上去是一整片黑，還會抹到旁邊。
   四、陰影一點只有一個答案，沒有抗鋸齒，直接乘上去會把畫好的平滑邊緣又咬成一階一階。
      改成乘上去之前看上下左右四點，誰的顏色真的進得了這一點，就照多少混。一樣四道，算的東西比原本少 */
import { ShaderMaterial, Vector2, Vector4 } from "three";
const TURNS = 24, FAR = "distanceFallOff));", SEE = "vec3 viewNormal = getViewNormal(vUv);";
const quad = (uniforms, body) => new ShaderMaterial({uniforms, depthTest:false, depthWrite:false, vertexShader:"void main(){ gl_Position = vec4(position.xy, 0., 1.); }", fragmentShader:body});
/* 抹勻。SAME＝離開這一面多遠就不算（公尺；一張牌寬 .36）：同一面的斜坡不算離開，隔壁那張的側面才算 */
const SAME = .06;
const even = () => quad({tAo:{value:null}, tDepth:{value:null}, tNormal:{value:null}, way:{value:new Vector2()}, eye:{value:new Vector4()}, same:{value:SAME}}, `
  uniform sampler2D tAo; uniform highp sampler2D tDepth, tNormal; uniform vec2 way; uniform vec4 eye; uniform float same;
  /* eye＝畫面座標變成視線（xy）、深度變成前後距離（zw） */
  float off(ivec2 p, float d, vec3 n, vec2 size){ vec2 ray = ((vec2(p) + .5) / size * 2. - 1.) * eye.xy; return (dot(n.xy, ray) - n.z) * eye.z / (d - eye.w); }
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy), s = ivec2(way), last = textureSize(tDepth, 0) - 1; vec2 size = vec2(last + 1); float d = texelFetch(tDepth, p, 0).x; if(d >= 1.){ gl_FragColor = vec4(1.); return; }
    vec3 n = texelFetch(tNormal, p, 0).xyz * 2. - 1.; if(dot(n, n) < 1e-4){ gl_FragColor = vec4(1.); return; } float at = off(p, d, n, size), sum = texelFetch(tAo, p, 0).x, w = 1.;
    for(int i = -2; i <= 2; i++){ if(i == 0) continue; ivec2 q = clamp(p + s * i, ivec2(0), last); float k = max(0., 1. - abs(off(q, texelFetch(tDepth, q, 0).x, n, size) - at) / same); sum += texelFetch(tAo, q, 0).x * k; w += k; }
    gl_FragColor = vec4(vec3(sum / w), 1.);
  }`);
/* 乘上去。鄰點比這一點亮的話，最多也只有這一點那麼多的光是從它來的——細縫裡的暗才不會被兩邊的白牌沖掉 */
const lay = () => quad({tPic:{value:null}, tAo:{value:null}, much:{value:1}}, `
  uniform sampler2D tPic, tAo; uniform float much; const vec3 L = vec3(.2126, .7152, .0722);
  void main(){
    ivec2 p = ivec2(gl_FragCoord.xy), last = textureSize(tPic, 0) - 1; vec4 c = texelFetch(tPic, p, 0); float l = dot(c.rgb, L) + 1e-4, w = l, a = texelFetch(tAo, p, 0).x * l;
    for(int i = 0; i < 4; i++){ ivec2 q = clamp(p + (i < 2 ? ivec2(i * 2 - 1, 0) : ivec2(0, i * 2 - 5)), ivec2(0), last); float k = min(l, dot(texelFetch(tPic, q, 0).rgb, L)); a += texelFetch(tAo, q, 0).x * k; w += k; }
    gl_FragColor = vec4(c.rgb * mix(1., a / w, much), c.a);
  }`);
export const calm = (Pass, nth) => class extends Pass {
  constructor(...a){ super(...a); const m = this.gtaoMaterial; m.fragmentShader = m.fragmentShader.replaceAll(FAR, "distanceFallOff) * (1. - smoothstep(.2 * thickness, .95 * thickness, abs(viewDelta.z))));").replace(SEE, SEE + "\nif(dot(viewNormal, viewNormal) < 1e-4) discard;"); this.even = even(); this.lay = lay(); }
  render(...a){
    if(!this.turns){
      const t = this.gtaoNoiseTexture, src = Uint8Array.from(t.image.data); this.turns = [t];
      for(let k = 1; k < TURNS; k++){
        const d = src.slice(), A = k * Math.PI / 3 * .618034, co = Math.cos(A), si = Math.sin(A);
        for(let i = 0; i < d.length; i += 4){ const x = src[i] / 127.5 - 1, y = src[i + 1] / 127.5 - 1; d[i] = ((x * co - y * si) * .5 + .5) * 255; d[i + 1] = ((x * si + y * co) * .5 + .5) * 255; }
        const c = new t.constructor(d, t.image.width, t.image.height); c.wrapS = c.wrapT = t.wrapS; c.needsUpdate = true; this.turns.push(c);
      }
    }
    this.gtaoMaterial.uniforms.tNoise.value = this.turns[nth() % TURNS]; super.render(...a);
  }
  /* 原本一道一道怎麼排是它的事，這裡只把其中三道換掉：抹勻那一道換成橫、直兩道；抄底圖那一道直接乘好；再疊一次的那一道就不用了 */
  _renderPass(r, m, to, ...a){
    if(m === this.blendMaterial) return;
    if(m === this.pdMaterial){
      const u = this.even.uniforms, P = this.camera.projectionMatrix.elements, {near:n, far:f} = this.camera; u.tDepth.value = this.depthTexture; u.tNormal.value = this.normalTexture; u.eye.value.set(1 / P[0], 1 / P[5], n * f / (n - f), f / (f - n));
      u.tAo.value = this.gtaoRenderTarget.texture; u.way.value.set(1, 0); super._renderPass(r, this.even, this.pdRenderTarget); u.tAo.value = this.pdRenderTarget.texture; u.way.value.set(0, 1); super._renderPass(r, this.even, this.gtaoRenderTarget); return;
    }
    if(m === this.copyMaterial){ const u = this.lay.uniforms; u.tPic.value = m.uniforms.tDiffuse.value; u.tAo.value = this.gtaoRenderTarget.texture; u.much.value = this.blendIntensity; m = this.lay; }
    super._renderPass(r, m, to, ...a);
  }
  dispose(){ if(this.turns) for(const t of this.turns) t.dispose(); this.even.dispose(); this.lay.dispose(); super.dispose(); }
};
