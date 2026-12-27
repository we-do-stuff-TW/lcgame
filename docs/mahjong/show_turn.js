/* 輪到你 ── 牌架燒亮：牌架前緣那條銅線從左燒到右，亮過哪裡、哪裡的牌就微微抬一下；燒完整條留著，慢慢呼吸幾下就停住（一直呼吸等於整輪都在重畫，手機會燙）。打出去就冷掉。 */
import { THREE, reduced } from "./show_kit.js";
import { loop, tween, hand, warm, light, sparks, ease, ADD, GAIN, LIT, GLOW } from "./glow.js";
const VS = "varying vec2 vP; uniform vec2 uSz; void main(){ vP = position.xy * uSz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }";
/* vP 的單位＝一張手牌的寬。uHead 燒到哪（0–1）、uOn 亮度、uCool 冷掉幾成、uHot 燒過去那個頭有多燙 */
const HEAD = `varying vec2 vP; uniform float uL, uHead, uOn, uCool, uHot;
void main(){
  float hx = vP.x - (uHead - .5) * uL, d = length(vec2(max(abs(vP.x) - uL * .5, 0.), vP.y)), edge = (1. - smoothstep(uE * .35, uE, abs(vP.y))) * (1. - smoothstep(.6, 2.4, max(abs(vP.x) - uL * .5, 0.)));
  float lit = (1. - smoothstep(-.55, .25, hx)) * uOn, tail = uHot * (hx < 0. ? exp(hx * .55) : exp(-hx * 5.));`;
/* 銅線本身：燙到發白，往外是金 */
const LINE = HEAD.replace("uniform", "const float uE = 1.; uniform") + `
  vec3 gold = mix(vec3(1., .60, .20), vec3(.85, .10, .01), uCool), hot = mix(vec3(1., .90, .68), vec3(1., .28, .04), uCool);
  gl_FragColor = vec4((hot * exp(-d * d * 900.) * (3. * lit + 6. * tail) + gold * exp(-d * 13.) * (.85 * lit + 2. * tail)) * edge, 1.);
  ${ADD}
}`;
/* 它照到的東西：木頭、牌面下半截、桌布 */
const SPILL = HEAD.replace("uniform", "const float uE = 1.9; uniform") + `
  vec3 warm = mix(vec3(1., .62, .26), vec3(.9, .16, .03), uCool);
  gl_FragColor = vec4(warm * ((vP.y > 0. ? exp(-d * 1.75) : exp(-d * 2.4)) * (3.4 * lit + 8. * tail)) * edge, 1.);
  ${GAIN}
}`;
export default K => {
  const S = K.S, bars = S.rackBars.map(x => {
    const u = {uSz:{value:new THREE.Vector2(1, 1)}, uL:{value:1}, uHead:{value:0}, uOn:{value:0}, uCool:{value:0}, uHot:{value:0}}, o = new THREE.Group(); o.visible = false; x.b.add(o);
    const P = [[SPILL, LIT, 5], [LINE, GLOW, 6]].map(([f, mix, n]) => { const m = light(new THREE.Mesh(new THREE.PlaneGeometry(1, 1), new THREE.ShaderMaterial(Object.assign({vertexShader:VS, fragmentShader:f, uniforms:u}, mix)))); m.renderOrder = n; o.add(m); return m; });
    K.on(() => { o.removeFromParent(); for(const m of P){ m.geometry.dispose(); m.material.dispose(); } }); return {x, o, u};
  });
  /* 照亮的那一片跟牌面平行、貼在牌前面一點點，牌的下半截才接得到光；線本身面對鏡頭 */
  const fit = () => { for(const b of bars){ const s = S.hs, L = b.x.l.scale.x / s, w = L + 5, h = 3.8; b.u.uL.value = L; b.u.uSz.value.set(w, h); b.o.position.copy(b.x.l.position).add(new THREE.Vector3(0, .02 * s, .03 * s)); b.o.children.forEach((m, i) => { m.rotation.x = i ? -S.el : -S.al; m.scale.set(w * s, h * s, 1); }); } };
  const fx = sparks(K, 40, .17), head = tween(0), on = tween(0), cool = tween(0); let up = false, t0 = 0, done = new Set(), last = 0, hot = 0, held = false;
  const go = loop(K, (dt, t) => {
    const lit = on.v; if(!up && lit <= 0){ const s = fx.step(dt); if(bars[0].o.visible){ bars.forEach(b => { b.o.visible = false; }); return true; } return s || "stop"; }
    fit(); const h = head.v, moving = !head.still; hot += ((moving ? 1 : 0) - hot) * Math.min(1, dt * (moving ? 30 : 7)); const beat = up && head.still && !reduced && !K.slow && (t - t0) * 2.5 < Math.PI * 8, br = beat ? .74 + .26 * Math.cos((t - t0) * 2.5) : 1;
    if(up && head.still && on.still && !beat && hot < .01 && !fx.step(dt)){ const h1 = held; held = true; if(h1) return false; }else held = false;
    bars.forEach((b, i) => { b.o.visible = i < S.rows; b.u.uHead.value = h * 1.04; b.u.uOn.value = lit * br; b.u.uCool.value = cool.v; b.u.uHot.value = hot * lit; });
    if(moving && up){ const W = S.rackBars[0].l.scale.x; t0 = t;
      for(const id of hand(K)){ const q = K.tile(id); if(done.has(id) || q.busy || q.p.x > (h - .5) * W) continue; done.add(id); if(q.want) continue; q.want = .8; K.later(120, () => { if(q.want === .8){ q.want = 0; K.wake(); } }); }
      for(; last < h; last += .02) for(let i = 0; i < S.rows; i++) fx.emit((last - .5) * W, (i * S.tier + .30) * S.hs, S.mz - (i * S.tz - .56) * S.hs, .8); }
    if(!held) fx.step(dt); return true;
  }, K.port ? 40 : 0);
  const light1 = () => { up = true; held = false; done = new Set(); last = 0; cool.to(0, 1); go(); if(reduced){ head.to(1, 1); on.to(1, 1); return; } head.to(0, 1); on.to(1, 60); K.later(10, () => { if(up) head.to(1, 720, ease.sine); }); };
  const dark = () => { if(!up) return; up = false; go(); cool.to(1, 260, ease.out); on.to(0, reduced ? 1 : 520, ease.in2); };
  K.hear("ask", m => m.own ? light1() : dark()); K.hear("answer restore deal settle", dark); K.hear("size", () => { held = false; });
  K.later(30, () => warm(K));      /* 先把光的著色器編好：第一次輪到我才不會卡一下 */
};
