/* 表情動作用到的東西：泡棉中指、三炷香、鼻涕泡泡、眼淚、愛心、鈔票。全部用程式做，不載檔。
   stage(K, go) 回 {finger, tears, heart, cash, …}，每一樣自己數時間；多了一樣東西就叫 go（開始畫），step(毫秒) 一格走一次，clear(r, cut) 把 r 那一家手上的收掉（cut＝被打斷，收快一點）。
   座標：掛在人身上的（泡棉手、香、泡泡）用那個人的 root 座標；飛出去的（眼淚、愛心、鈔票）用房間座標，不跟著人動。
   材質跟桌上的東西同一種：牙白照麻將牌、紅照莊的那顆棋。同一種只做一份，離開牌桌一起丟 */
import { THREE, glyphPath } from "./show_kit.js";
import { light } from "./glow.js";
const V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), TAU = Math.PI * 2, R = (a, b) => a + Math.random() * (b - a);
/* 冒出來那一下衝過頭一點點再回來 */
const pop = k => k >= 1 ? 1 : 1 - Math.pow(1 - k, 3) * Math.cos(k * 4.2);
const canvas = (w, h) => { const c = document.createElement("canvas"); c.width = w; c.height = h; return [c, c.getContext("2d")]; };
const word = (g, ch, x, y, s, fat) => { const p = new Path2D(glyphPath(ch)); g.save(); g.translate(x, y); g.scale(s / 1000, s / 1000); g.lineJoin = "round"; g.lineWidth = fat || 30; g.fill(p); g.stroke(p); g.restore(); };

/* 泡棉手的外框：從手腕往上，拇指在左、中指從中間直直伸出去，其他三根收成指節。單位：手掌寬大約 1 */
const HANDY = s => {
  s.moveTo(-.30, 0); s.lineTo(.30, 0); s.bezierCurveTo(.36, .20, .54, .30, .56, .55); s.lineTo(.56, 1.00); s.bezierCurveTo(.56, 1.22, .30, 1.24, .29, 1.06);
  s.lineTo(.275, 1.10); s.lineTo(.17, 1.12); s.lineTo(.165, 2.02); s.bezierCurveTo(.16, 2.28, -.17, 2.28, -.175, 2.02); s.lineTo(-.18, 1.12);
  s.bezierCurveTo(-.20, 1.28, -.50, 1.26, -.50, 1.04); s.lineTo(-.50, .88); s.bezierCurveTo(-.74, .92, -.86, .70, -.70, .56); s.lineTo(-.46, .34); s.bezierCurveTo(-.36, .24, -.32, .14, -.30, 0);
};
const HEART = s => { s.moveTo(0, -.5); s.bezierCurveTo(-.12, -.34, -.56, -.10, -.56, .20); s.bezierCurveTo(-.56, .56, -.12, .58, 0, .26); s.bezierCurveTo(.12, .58, .56, .56, .56, .20); s.bezierCurveTo(.56, -.10, .12, -.34, 0, -.5); };
const solid = (draw, depth, bevel, seg) => { const s = new THREE.Shape(); draw(s); const g = new THREE.ExtrudeGeometry(s, {depth, bevelEnabled:true, bevelThickness:bevel, bevelSize:bevel, bevelSegments:seg || 5, curveSegments:14}); g.translate(0, 0, -depth / 2); return g; };

export function stage(K, go){
  const S = K.S, own = [], made = {}, live = new Set(), keep = x => { own.push(x); return x; }, once = (k, f) => made[k] || (made[k] = f());
  K.on(() => { for(const o of [...live]) drop(o); for(const x of own) x.dispose(); });
  const tex = c => { const t = keep(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.maxAniso || 8; return t; };
  /* 牙白、帶一點絨：桌燈很暖，純白會變黃，底色先偏冷 */
  const foam = () => once("foam", () => keep(new THREE.MeshPhysicalMaterial({color:0xf3efe6, roughness:.78, sheen:.6, sheenRoughness:.7, envMapIntensity:1.5, emissive:0xf3efe6, emissiveIntensity:.16})));
  const red = () => once("red", () => keep(new THREE.MeshPhysicalMaterial({color:0xd3222a, roughness:.26, clearcoat:.9, clearcoatRoughness:.1, envMapIntensity:1.6, emissive:0xa0101a, emissiveIntensity:.35})));
  /* 一團煙。light：環境遮蔽會把它當成實心的板子，畫質高的時候變成一塊一塊黑的 */
  const smog = () => light(new THREE.Sprite(new THREE.SpriteMaterial({map:puff(), transparent:true, depthWrite:false, opacity:0})));
  const puff = () => once("puff", () => { const [c, x] = canvas(64, 64), l = x.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, "rgba(236,230,220,.55)"); l.addColorStop(1, "rgba(236,230,220,0)"); x.fillStyle = l; x.fillRect(0, 0, 64, 64); return tex(c); });
  const drop = o => { live.delete(o); o.g.removeFromParent(); if(o.free) o.free(); K.wake(); };
  /* 一樣東西：{g, step(秒, 出來多久) 回 false＝沒了, r 誰的, held 拿在手上（做完要收）, k 收掉時 1→0} */
  const put = (o, to) => { (to || S.scene).add(o.g); o.t = 0; o.end = 0; live.add(o); go(); return o; };

  const X = {
    any:() => live.size > 0,
    step(ms){ for(const o of [...live]){ o.t += ms; if(o.end){ o.k = clamp(1 - (o.t - o.end) / o.out, 0, 1); if(!o.k){ drop(o); continue; } } if(o.step(ms / 1000, o.t) === false) drop(o); } return live.size > 0; },
    /* 掛在手上臉上的收掉；飛出去的讓它飛完，被打斷的話就快一點 */
    clear(r, cut){ for(const o of live) if(o.r === r && !o.end && (o.held || cut)){ o.end = o.t || 1; o.out = cut ? 130 : 200; } },
    /* r 那一家的馬上全部不見 */
    drop:r => { for(const o of [...live]) if(o.r === r) drop(o); },
    /* 每一樣先做一份、把著色器編好（照 glow.js 的 warm，要對著後處理那張圖編）、馬上丟掉：不然第一次比中指會卡一下 */
    warm(){ const A = {root:new THREE.Group()}, no = () => {}, o = V(0, 0, 0); S.scene.add(A.root); X.finger(9, A, no, 1); X.incense(9, A, no, 1); X.bubble(9, A, no, no); X.wad(9, A, no, 1); X.tears(9, no, 0, 0, 1); X.heart(9, o, o, 1, 1, 0); X.dust(9, [o]); X.cash(9, 1, no, 1, no); for(const t of own) if(t.isTexture) S.r.initTexture(t); const c = K.TB.fps().comp; S.r.setRenderTarget(c ? c.renderTarget1 : null); S.r.compile(S.scene, S.camera); S.r.setRenderTarget(null); for(const o of [...live]) if(o.r === 9) drop(o); A.root.removeFromParent(); },

    /* 泡棉中指：背面朝著看的人，上面印一個「中」。at()＝每一格手腕在哪、朝哪 */
    finger(r, A, at, size, flip){
      const g = new THREE.Group(), m = new THREE.Mesh(once("hand", () => keep(solid(HANDY, .22, .11, 6))), foam());
      const c = once("zh", () => { const [c, x] = canvas(512, 512); x.lineCap = "round"; x.lineWidth = 11; x.strokeStyle = "rgba(92,70,52,.55)"; for(const l of [[165, 60, 172, 150], [335, 60, 330, 150], [40, 300, 122, 248]]){ x.beginPath(); x.moveTo(l[0], l[1]); x.quadraticCurveTo((l[0] + l[2]) / 2 + 9, (l[1] + l[3]) / 2, l[2], l[3]); x.stroke(); } x.fillStyle = x.strokeStyle = "#c5161d"; word(x, "中", 250, 330, 262, 46); return keep(new THREE.MeshStandardMaterial({map:tex(c), transparent:true, roughness:.7, envMapIntensity:1.2, emissive:0xc5161d, emissiveIntensity:.18, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2})); });
      const z = new THREE.Mesh(once("sq", () => keep(new THREE.PlaneGeometry(1, 1))), c); z.position.set(0, .74, .222); z.scale.setScalar(1.06); g.add(m, z);
      return put({g, r, held:true, k:1, step(dt, t){ at(g); g.scale.setScalar(Math.max(.001, size * pop(clamp(t / 200, 0, 1)) * this.k)); if(flip) g.scale.x *= -1; }}, A.root);
    },
    /* 三炷香：香腳紅、香身褐、頭上一點火，煙往上飄 */
    incense(r, A, at, size){
      const g = new THREE.Group(), stick = once("stick", () => keep(new THREE.CylinderGeometry(.024, .024, 1, 8).translate(0, .5, 0))), foot = once("foot", () => keep(new THREE.MeshStandardMaterial({color:0xb3202a, roughness:.7, emissive:0x5a0c12, emissiveIntensity:.5}))), stem = once("stem", () => keep(new THREE.MeshStandardMaterial({color:0x8a5a34, roughness:.95, emissive:0x3a2210, emissiveIntensity:.5}))), hot = once("hot", () => keep(new THREE.MeshBasicMaterial({color:0xff7a2e}))), dot = once("dot", () => keep(new THREE.SphereGeometry(.046, 12, 9)));
      for(const i of [-1, 0, 1]){ const h = new THREE.Group(), a = new THREE.Mesh(stick, foot), b = new THREE.Mesh(stick, stem), d = new THREE.Mesh(dot, hot); a.scale.y = .42; b.position.y = .40; b.scale.set(1.25, .78, 1.25); d.position.y = 1.19; h.rotation.z = -i * .13; h.add(a, b, d); g.add(h); }
      const smoke = Array.from({length:9}, (_, i) => { const s = smog(); s.userData = {p:i / 9, x:R(-.1, .1), i:i % 3 - 1}; g.add(s); return s; });
      return put({g, r, held:true, k:1, step(dt, t){ at(g); g.scale.setScalar(Math.max(.001, size * pop(clamp(t / 220, 0, 1)) * this.k)); for(const s of smoke){ const u = s.userData, p = (t / 1500 + u.p) % 1; s.position.set(u.i * .16 + u.x + Math.sin(p * 5 + u.p * 9) * .09 * p, 1.2 + p * .95, 0); s.scale.setScalar(.10 + p * .34); s.material.opacity = Math.sin(p * Math.PI) * .8 * this.k; } }, free:() => smoke.forEach(s => s.material.dispose())}, A.root);
    },
    /* 鼻涕泡泡：跟著呼吸一大一小，越吹越大。big(t) 給大小；burst() 破掉 */
    bubble(r, A, at, big){
      const g = new THREE.Group(), m = light(new THREE.Mesh(once("ball", () => keep(new THREE.SphereGeometry(1, 40, 28))), once("wet", () => keep(new THREE.MeshPhysicalMaterial({color:0xbfe3ee, roughness:.05, metalness:0, transparent:true, opacity:.62, clearcoat:1, clearcoatRoughness:.03, envMapIntensity:3.2, iridescence:.8, iridescenceIOR:1.3, emissive:0x7fb9cc, emissiveIntensity:.22, depthWrite:false}))))), l = light(new THREE.Mesh(made.ball, once("glint", () => keep(new THREE.MeshBasicMaterial({color:0xffffff, transparent:true, opacity:.9}))))); l.scale.set(.15, .22, .06); l.position.set(-.42, .52, .72); l.rotation.z = .6; g.add(m, l); let at0 = 0;
      const o = put({g, r, held:true, k:1, step(dt, t){ at(g); const s = big(t); if(at0){ const k = (t - at0) / 130; if(k >= 1) return false; g.scale.setScalar(s * (1 + k * .5)); g.visible = k < .45; return; } g.scale.setScalar(Math.max(.001, s * this.k)); }}, A.root); o.burst = () => { at0 = o.t || 1; }; return o;
    },
    /* 眼淚噴泉：兩邊各一道，照拋物線飛，落到桌面高就沒了。from(i, p, v)＝第 i 隻眼睛在哪、往哪噴 */
    tears(r, from, ms, floor, rate){
      const n = 110, g = new THREE.InstancedMesh(once("drop", () => keep(new THREE.SphereGeometry(.052, 12, 9))), once("tear", () => keep(new THREE.MeshPhysicalMaterial({color:0x9fd8f4, roughness:.06, clearcoat:1, envMapIntensity:2.6, emissive:0x4aa6d2, emissiveIntensity:.5}))), n), P = Array.from({length:n}, () => ({p:V(0, -99, 0), v:V(0, 0, 0), on:false})), q = new THREE.Quaternion(), s = V(1, 1, 1), m = new THREE.Matrix4(), up = V(0, 1, 0), d = V(0, 0, 0); g.frustumCulled = false; let due = 0, i = 0, next = 0;
      return put({g, r, k:1, step(dt, t){
        if(t < ms && !this.end) for(due += dt * 100 * rate; due >= 1; due--){ const x = P[next++ % n]; x.on = true; from(i++ % 2, x.p, x.v); }
        let on = t < ms; P.forEach((x, j) => { if(x.on){ on = true; x.v.y -= 9.5 * dt; x.p.addScaledVector(x.v, dt); if(x.p.y < floor) x.on = false; } const v = x.v.length(); q.setFromUnitVectors(up, d.copy(x.v).multiplyScalar(1 / (v || 1))); s.set(1, 1 + Math.min(1.1, v * .2), 1).multiplyScalar(x.on ? this.k : .0001); g.setMatrixAt(j, m.compose(x.p, q, s)); }); g.instanceMatrix.needsUpdate = true; return on; }, free:() => g.dispose()});
    },
    /* 一顆愛心從 a 飛到 b，到了蹦一下不見 */
    heart(r, a, b, size, ms, turn){
      const g = new THREE.Mesh(once("heart", () => keep(solid(HEART, .16, .13, 6))), red()), h = .9 + a.distanceTo(b) * .10;
      return put({g, r, k:1, step(dt, t){ const k = Math.min(1, t / ms), e = 1 - Math.pow(1 - k, 1.7), o = clamp((t - ms) / 210, 0, 1); if(o >= 1) return false; g.position.lerpVectors(a, b, e); g.position.y += Math.sin(k * Math.PI) * h; g.quaternion.copy(S.camera.quaternion); g.rotateY(Math.sin(t / 170 + turn) * .55); g.rotateZ(Math.sin(t / 260 + turn) * .16); g.scale.setScalar(Math.max(.001, size * pop(clamp(t / 240, 0, 1)) * (o ? 1 + Math.sin(o * 2.6) * .55 : 1) * (o > .5 ? (1 - o) * 2 : 1) * this.k)); }});
    },
    /* 拍下去揚起來的一圈灰：at＝兩隻手落在哪 */
    dust(r, at){
      const g = new THREE.Group(), L = at.flatMap(p => Array.from({length:7}, (_, i) => { const a = i / 7 * TAU + R(-.3, .3), s = smog(); s.userData = {p, x:Math.cos(a) * R(.7, 1.1), z:Math.sin(a) * R(.5, .8), y:R(.12, .5)}; g.add(s); return s; }));
      return put({g, r, k:1, step(dt, t){ const k = t / 460; if(k >= 1) return false; const e = 1 - Math.pow(1 - k, 3); for(const s of L){ const u = s.userData; s.position.set(u.p.x + u.x * e, u.p.y + u.y * e, u.p.z + u.z * e); s.scale.setScalar(.22 + e * .55); s.material.opacity = (1 - k) * .62 * this.k; } }, free:() => L.forEach(s => s.material.dispose())});
    },
    /* 手上那一疊鈔票 */
    wad(r, A, at, size){ const g = new THREE.Group(), m = new THREE.Mesh(once("brick", () => keep(new THREE.BoxGeometry(1, .24, .5))), once("wadm", () => { const edge = keep(new THREE.MeshStandardMaterial({color:0xe9d9c0, roughness:.9, emissive:0x6a5a44, emissiveIntensity:.5})); return [edge, edge, bill(), bill(), edge, edge]; })); m.rotation.x = .95; g.add(m); return put({g, r, held:true, k:1, step(dt, t){ at(g); g.scale.setScalar(Math.max(.001, size * pop(clamp(t / 200, 0, 1)) * this.k)); }}, A.root); },
    /* 灑出去的鈔票：一張一張翻著飄，碰到桌面躺一下就縮掉。throw_(i, p, v)＝第 i 張從哪、往哪；floor(p)＝那裡的地有多低 */
    cash(r, n, throw_, gap, floor){
      const g = new THREE.InstancedMesh(once("note", () => { const x = keep(new THREE.PlaneGeometry(1, .5, 8, 1)), p = x.attributes.position; for(let i = 0; i < p.count; i++) p.setZ(i, Math.sin(p.getX(i) * 3.1) * .07); x.computeVertexNormals(); return x; }), bill(), n), P = Array.from({length:n}, (_, i) => ({p:V(0, -99, 0), v:V(0, 0, 0), q:new THREE.Quaternion(), ax:V(R(-1, 1), R(-.4, .4), R(-1, 1)).normalize(), w:R(3, 7) * (Math.random() < .5 ? -1 : 1), t0:i * gap, down:0, on:false, ph:R(0, TAU)})), m = new THREE.Matrix4(), s = V(1, 1, 1), dq = new THREE.Quaternion(), flat = new THREE.Quaternion(); g.frustumCulled = false;
      return put({g, r, k:1, step(dt, t){ let on = false; P.forEach((x, j) => { if(!x.on && !x.down && t >= x.t0 && !this.end){ x.on = true; throw_(j, x.p, x.v); x.q.setFromEuler(new THREE.Euler(R(-.6, .6), R(0, 3), R(-.5, .5))); flat.identity(); }
          if(!x.down && (x.on || t < x.t0)) on = true; let z = x.on || x.down ? .74 : .0001;
          if(x.on){ x.v.multiplyScalar(Math.exp(-dt * 1.5)); x.v.y -= 5.2 * dt; x.v.x += Math.cos(t / 190 + x.ph) * dt * 1.6; x.p.addScaledVector(x.v, dt); x.q.premultiply(dq.setFromAxisAngle(x.ax, x.w * dt)); const lo = floor(x.p); if(x.p.y <= lo){ x.p.y = lo; x.on = false; x.down = t; flat.setFromEuler(new THREE.Euler(-Math.PI / 2, 0, x.ph)); x.fq = flat.clone(); } }
          else if(x.down){ const k = (t - x.down) / 620; x.q.slerp(x.fq, Math.min(1, dt * 16)); if(k < 1){ on = true; z *= k > .62 ? (1 - k) / .38 : 1; } else z = .0001; }
          g.setMatrixAt(j, m.compose(x.p, x.q, s.setScalar(Math.max(.0001, z * this.k)))); }); g.instanceMatrix.needsUpdate = true; return on; }, free:() => g.dispose()});
    }
  };
  /* 自己印的：中間一個「發」，不是哪一國的錢 */
  const bill = () => once("bill", () => { const [c, x] = canvas(512, 256); x.fillStyle = "#c9384a"; x.fillRect(0, 0, 512, 256); x.fillStyle = "#f6dcc6"; x.fillRect(16, 16, 480, 224); x.fillStyle = "#c9384a"; x.fillRect(26, 26, 460, 204); x.strokeStyle = "#f0c9b4"; x.lineWidth = 3; for(let i = 0; i < 9; i++){ x.beginPath(); for(let a = 0; a <= 40; a++) x.lineTo(30 + a * 11.3, 128 + Math.sin(a * .55 + i * .7) * (18 + i * 9)); x.stroke(); } x.fillStyle = "#f8ead2"; x.beginPath(); x.arc(256, 128, 88, 0, TAU); x.fill(); x.fillStyle = x.strokeStyle = "#a3172b"; word(x, "發", 256, 128, 132, 34); x.fillStyle = x.strokeStyle = "#f8ead2"; word(x, "發", 66, 66, 52, 60); word(x, "發", 446, 190, 52, 60);
    const t = tex(c); return keep(new THREE.MeshStandardMaterial({map:t, roughness:.8, side:THREE.DoubleSide, envMapIntensity:1.2, emissive:0xffffff, emissiveMap:t, emissiveIntensity:.22})); });
  return X;
}
