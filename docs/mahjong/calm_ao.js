/* 牆角陰影（畫質「高」那一層）的雜點。它在螢幕上找附近有沒有東西擋著，兩個毛病都落在牌的白側面上，看起來像沒擦乾淨：
   一、隔著一段距離的東西也照算：骰子後面的牌、手牌後面的花牌，側面各印上一圈灰。改成前後離得越遠算得越輕，貼著的才算足。
      不能只把距離切短：切在哪裡，牆上就多一道邊。
   二、每一點只看三個方向，照一張五乘五的小圖轉，顆粒每一格都落在同一個地方，靜下來疊二十四格也疊不掉。
      改成疊的時候每一格換一個轉法，疊完就是平均值。在動的那幾格固定用第一張，不會一閃一閃。兩樣都不多花時間 */
const TURNS = 24, FAR = "distanceFallOff));";
export const calm = (Pass, nth) => class extends Pass {
  constructor(...a){ super(...a); const m = this.gtaoMaterial; m.fragmentShader = m.fragmentShader.replaceAll(FAR, "distanceFallOff) * (1. - smoothstep(.2 * thickness, .95 * thickness, abs(viewDelta.z))));"); }
  render(...a){
    if(!this.turns){
      const t = this.gtaoNoiseTexture, src = Uint8Array.from(t.image.data); this.turns = [t];
      for(let k = 1; k < TURNS; k++){
        const d = src.slice(), A = k * Math.PI / 3 * .618034, co = Math.cos(A), si = Math.sin(A);
        for(let i = 0; i < d.length; i += 4){ const x = src[i] / 127.5 - 1, y = src[i + 1] / 127.5 - 1; d[i] = ((x * co - y * si) * .5 + .5) * 255; d[i + 1] = ((x * si + y * co) * .5 + .5) * 255; }
        const c = new t.constructor(d, t.image.width, t.image.height); c.wrapS = c.wrapT = t.wrapS; c.needsUpdate = true; this.turns.push(c);
      }
    }
    const k = nth() % TURNS; this.gtaoMaterial.uniforms.tNoise.value = this.turns[k]; this.pdMaterial.uniforms.index.value = k % 4;      /* 抹勻那一步也有自己的亂數，一樣輪著換 */
    super.render(...a);
  }
  dispose(){ if(this.turns) for(const t of this.turns) t.dispose(); super.dispose(); }
};
