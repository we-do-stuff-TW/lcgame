/* 坐下來等（wait_c.js）桌上的東西：牌尺、一百四十四張牌、一杯茶、寫規則的紙、立著的字。
   這裡只管「長怎樣、怎麼從這裡到那裡」，什麼時候動由 wait_c.js 決定。單位是房間的（桌布半邊 5.5、桌面 y＝0）。 */
import { THREE, U, reduced } from "./show_kit.js";
import { V, Q, SERIF, io } from "./room_set.js";

const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x));
const E = new THREE.Euler(), qe = (x, y, z, o) => new THREE.Quaternion().setFromEuler(E.set(x, y, z, o || "YXZ"));

/* ---- 牌尺 ---- 就是牌桌上那一條（形狀、木頭、銅線都借它的）。按「開始」它沉下去，發牌的時候牌桌那一條再升上來 */
export function rack(R){
  const {S} = R, g = R.add(new THREE.Group()), src = S.rackBars[0], k0 = S.hs, m = new THREE.Mesh(src.m.geometry, src.m.material), l = new THREE.Mesh(src.l.geometry, src.l.material); m.castShadow = m.receiveShadow = true; g.add(m, l); g.scale.setScalar(U);
  /* 那條有兩種做法：一單位長的拉到要多長（x 跟 y 放大的倍數不一樣），或是照長度做好的（一樣）。兩種都認 */
  const long = Math.abs(src.m.scale.x / src.m.scale.y - 1) < 1e-4 ? S.rows === 2 ? 9.5 : 18.1 : 1, lp = src.l.position.clone().divideScalar(k0), ls = src.l.scale.clone().divideScalar(k0);
  /* hs＝牌放大幾倍、z＝離桌心多遠（牌的單位）、al＝牌往後靠幾度、len＝尺多長 */
  g.fit = (hs, z, al, len) => { Object.assign(g, {hs, mz:z, al, s:hs * U}); m.scale.set(len / long * hs, hs, hs); l.scale.set(len * hs, ls.y * hs, ls.z * hs); l.position.copy(lp).multiplyScalar(hs); g.position.set(0, 0, z * U); };
  /* 尺離桌心多遠：牌大一點就往外讓一點，跟牌桌同一套；但前緣不准壓到桌沿的銅線，金字就印在那外面，橫拿手機牌最大，壓過去會吃掉字的上半截 */
  m.geometry.computeBoundingBox(); const front = m.geometry.boundingBox.max.z; g.z = hs => Math.min((14.5 + (hs - 1) * .9) * U, 5.45 - front * hs * U);
  /* 尺上第 x 個位置（房間單位）站一張牌：在哪、朝哪。跟 table.js 的 handPose 同一套算法 */
  g.at = (x, up) => { const {hs, mz, al} = g, y0 = (.13 + .42 * Math.sin(al)) * hs, h = .67 * hs, t = (up || 0) * hs; return {p:V(x, (y0 + (h + t) * Math.cos(al)) * U, (mz - (h + t) * Math.sin(al)) * U), q:qe(-al, 0, 0), s:hs * U}; };
  return g;
}

/* ---- 一百四十四張牌 ----
   還沒有人坐的那一邊，牌散在桌上；有人坐下，他那三十六張就疊成一面牆。四面都疊好＝人到齊了。
   開局前本來就是一人疊一面，所以不用另外寫「還差幾個」 */
export function tiles(K, R){
  const {S} = R, kit = K.TB.kit, X = R.X, N = 144, rnd = X.mulberry32(11), g = R.own(kit.tileGeo(3, .085)), face = new Float32Array(N * 2);
  /* 面朝上的看得到花色：照真的一副牌發 */
  const ids = [...Array(N).keys()]; for(let i = N - 1; i > 0; i--){ const j = Math.floor(rnd() * (i + 1)); [ids[i], ids[j]] = [ids[j], ids[i]]; } const src = S.im.geometry.attributes.aFace.array; ids.forEach((id, i) => { face[i * 2] = src[id * 2]; face[i * 2 + 1] = src[id * 2 + 1]; });
  g.setAttribute("aFace", new THREE.InstancedBufferAttribute(face, 2)); g.setAttribute("aFx", new THREE.InstancedBufferAttribute(new Float32Array(N * 2), 2));
  const im = new THREE.InstancedMesh(g, R.skin.on, N); im.castShadow = im.receiveShadow = true; im.frustumCulled = false; im.instanceMatrix.setUsage(THREE.DynamicDrawUsage); R.own(im); R.add(im);

  /* 牆：跟牌桌疊好的那一圈同一個位置。k＝第幾墩、y＝第幾層 */
  const wall = (r, k, y) => { const a = r * Q, p = V(9.47 - k * 1.022 + (rnd() - .5) * .03, .42 + y * .84, 9.12 + (rnd() - .5) * .05).multiplyScalar(U).applyAxisAngle(V(0, 1, 0), a); return {p, q:qe(0, a, 0).multiply(qe(Q, 0, (rnd() - .5) * .016))}; };
  /* 散著的：一張一張丟，跟已經躺下的疊到就換個地方。最左邊三十六張是左手邊那位的，最右邊是右手邊的，剩下是對面的：他疊牆的時候拿的就是自己面前那一堆 */
  const put = [], hx = .5 * U + .012, hy = .67 * U + .012, ax = a => [[Math.cos(a), Math.sin(a)], [-Math.sin(a), Math.cos(a)]], half = (a, n) => { const [u, v] = ax(a); return hx * Math.abs(u[0] * n[0] + u[1] * n[1]) + hy * Math.abs(v[0] * n[0] + v[1] * n[1]); };
  const hit = (a, b) => { const dx = a.x - b.x, dz = a.z - b.z; if(dx * dx + dz * dz > .37) return false; for(const n of [...ax(a.a), ...ax(b.a)]) if(Math.abs(dx * n[0] + dz * n[1]) > half(a.a, n) + half(b.a, n)) return false; return true; };
  for(let i = 0, t = 0; i < 108 && t < 60000; t++){
    /* 中間密、外面疏，像一雙手剛推開 */
    const ro = Math.pow(rnd(), .62) * mix(3.1, 4.7, Math.min(1, t / 14000)), th = rnd() * Math.PI * 2, c = {x:Math.cos(th) * ro * 1.02, z:Math.sin(th) * ro * .86 - .35, a:rnd() * Math.PI * 2}; if(c.z > 2.55 || Math.abs(c.x) > 3.46 || Math.abs(c.x) > 1.5 && c.z < -2.6 || c.z < -4.4) continue; if(put.some(o => hit(o, c))) continue; put.push(c); i++;
  }
  const byX = put.slice().sort((a, b) => a.x - b.x), n3 = Math.floor(put.length / 3), heap = {3:byX.slice(0, n3), 2:byX.slice(n3, put.length - n3), 1:byX.slice(put.length - n3)};
  const T = []; for(let r = 0; r < 4; r++) for(let k = 0; k < 18; k++) for(let y = 0; y < 2; y++){
    const i = T.length, w = wall(r, k, y), h = r ? heap[r][(k * 2 + y) % heap[r].length] : null, up = rnd() < .34; T.push({i, r, k, y, wall:w, pile:h && {p:V(h.x, .42 * U + (k * 2 + y >= heap[r].length ? .84 * U : 0), h.z), q:qe(0, h.a, 0).multiply(qe(up ? -Q : Q, 0, 0))}, p:w.p.clone(), q:w.q.clone(), leg:null});
  }
  /* 離他近的先拿，疊成牆的順序才不會牌從牌中間穿過去 */
  const m4 = new THREE.Matrix4(), sc = V(), live = new Set(), write = t => im.setMatrixAt(t.i, m4.compose(t.p, t.q, sc.setScalar(U))), flush = () => { im.instanceMatrix.needsUpdate = true; K.wake(); };
  const send = (t, to, t0, ms, arc) => { t.leg = {p0:t.p.clone(), q0:t.q.clone(), to, t0, ms, arc}; live.add(t); };
  const built = [true, false, false, false];
  /* 第 r 面疊起來／推倒。now＝直接擺好 */
  const build = (r, on, now) => {
    if(built[r] === on && !now) return; built[r] = on; if(left) return; const L = T.filter(t => t.r === r), t0 = performance.now(); if(now || reduced){ for(const t of L){ const to = on ? t.wall : t.pile; t.leg = null; live.delete(t); t.p.copy(to.p); t.q.copy(to.q); write(t); } return flush(); }
    /* 一墩一墩從中間往兩邊長，下面那張先到 */
    for(const t of L){ const d = Math.abs(t.k - 8.5) / 8.5, wait = on ? d * 520 + t.y * 210 + (t.k % 3) * 24 : (1 - d) * 160 + (1 - t.y) * 60; send(t, on ? t.wall : t.pile, t0 + wait, on ? 460 : 420, on ? .34 + t.y * .30 : .22 + t.y * .1); }
  };
  /* 開局收桌子：t＝收了幾毫秒。疊好的一面一面沉回升降的口（牌桌開局時它們就是從那裡升上來的）；還散著的、疊到一半的，貼著桌布滑到自己那面的口邊再掉下去 */
  let left = null; const slots = R.S.slots, DOWN = 1.86 * U;
  const sink = t => {
    if(!left){ live.clear(); left = T.map(x => { x.leg = null; const d = x.p.distanceTo(x.wall.p); return {p:x.p.clone(), q:x.q.clone(), up:d < .02, d:Math.min(1, d / 4)}; }); }
    T.forEach((x, i) => { const a = left[i], w = x.wall; if(a.up){ x.p.copy(w.p); x.q.copy(w.q); x.p.y -= DOWN * io(lim(0, (t - [0, 110, 60, 150][x.r]) / 380, 1)); } else { const k = lim(0, (t - 20 - a.d * 130 - x.y * 30) / 400, 1), e = io(k), v = lim(0, (e - .7) / .3, 1); x.p.lerpVectors(a.p, w.p, e); x.p.y = mix(a.p.y, .42 * U, e) - v * v * DOWN; x.q.slerpQuaternions(a.q, w.q, lim(0, e * 1.3, 1)); } write(x); });
    im.visible = t < 580; slots.forEach((m, r) => { const k = Math.min(lim(0, (t - r * 20) / 90, 1), 1 - lim(0, (t - 570) / 125, 1)); m.visible = k > 0; m.scale.y = Math.max(.001, k); }); flush();
  };
  K.on(() => slots.forEach(m => { m.visible = false; m.scale.y = .001; }));
  /* 沒開成：口再開一下，牌從裡面回到剛剛的地方，口關上 */
  const back = () => { if(!left) return; left = null; im.visible = true; const was = slots.map(m => m.visible ? m.scale.y : 0); R.run("slots", 460, (_, k) => slots.forEach((m, r) => { const q = Math.min(mix(was[r], 1, lim(0, k / .2, 1)), 1 - lim(0, (k - .6) / .4, 1)); m.visible = q > 0; m.scale.y = Math.max(.001, q); })); const t0 = performance.now(); for(const t of T) send(t, t.r && !built[t.r] ? t.pile : t.wall, t0, 420, .1); };
  const step = now => { let hit = -1; for(const t of live){ const l = t.leg, u = (now - l.t0) / l.ms; if(u <= 0) continue; const k = lim(0, u, 1), e = io(k); t.p.lerpVectors(l.p0, l.to.p, e); t.p.y += Math.sin(Math.PI * k) * l.arc; t.q.slerpQuaternions(l.q0, l.to.q, io(lim(0, k * 1.15 - .05, 1))); write(t); if(u >= 1){ t.leg = null; live.delete(t); hit = t.r; } } flush(); return hit; };
  T.forEach(write); K.tick((s, ms) => { if(!live.size) return false; const r = step(ms); if(r >= 0 && im.tap) im.tap(r); return true; });
  return Object.assign(im, {build, sink, back});
}

/* ---- 一張紙 ---- 靠在牌牆上。畫在 w×h 的紙上，微微捲 */
export function sheet(R, w, h){
  const px = 220, t = R.tex(Math.round(w * px), Math.round(h * px)), g = R.own(new THREE.PlaneGeometry(w, h, 14, 10)), p = g.attributes.position; for(let i = 0; i < p.count; i++){ const x = p.getX(i) / w * 2, y = p.getY(i) / h * 2; p.setZ(i, .035 * x * x + .05 * Math.max(0, x) ** 3 * Math.max(0, y) ** 2 - .02 * y * y); } g.computeVertexNormals();
  const m = new THREE.Mesh(g, R.own(new THREE.MeshStandardMaterial({map:t, roughness:.95, side:THREE.DoubleSide, transparent:true, emissive:0xffffff, emissiveMap:t, emissiveIntensity:.10}))); m.castShadow = m.receiveShadow = true; m.redraw = f => t.redraw((c, W, H) => { paper(c, W, H); f(c, W, H); }); return m;
}
const paper = (c, W, H) => { const g = c.createLinearGradient(0, 0, W * .4, H); g.addColorStop(0, "#efe3c4"); g.addColorStop(1, "#dfcfa6"); c.fillStyle = g; c.fillRect(0, 0, W, H); c.strokeStyle = "rgba(120,84,40,.06)"; c.lineWidth = 1.5; for(let i = 0; i < 90; i++){ const x = (i * 97.3) % W, y = (i * 53.7) % H, a = i * 2.4; c.beginPath(); c.moveTo(x, y); c.lineTo(x + Math.cos(a) * 9, y + Math.sin(a) * 5); c.stroke(); } };

/* ---- 一杯茶 ---- 白瓷杯、一圈青花線、半杯茶；上面一縷很淡的煙 */
export function tea(K, R, r){
  const g = new THREE.Group(), L = (p, n) => R.own(new THREE.LatheGeometry(p.map(a => new THREE.Vector2(a[0] * r, a[1] * r)), n || 48)), china = R.own(new THREE.MeshPhysicalMaterial({color:0xf1ece0, roughness:.22, clearcoat:.7, clearcoatRoughness:.08, envMapIntensity:.7})), blue = R.own(new THREE.MeshStandardMaterial({color:0x27406e, roughness:.4}));
  const cup = new THREE.Mesh(L([[0, .10], [.40, .10], [.43, 0], [.50, 0], [.52, .10], [.74, .34], [.90, .78], [1, 1.42], [1.03, 1.46], [.99, 1.47], [.94, 1.42], [.84, .80], [.68, .40], [0, .24]]), china);
  const band = new THREE.Mesh(L([[1.004, 1.20], [1.013, 1.23], [1.004, 1.26]]), blue), dish = new THREE.Mesh(L([[0, -.02], [.62, -.02], [.66, .02], [1.30, .16], [1.56, .27], [1.58, .30], [1.52, .30], [1.26, .21], [.60, .07], [0, .06]]), china), brew = new THREE.Mesh(R.own(new THREE.CircleGeometry(.955 * r, 40)), R.own(new THREE.MeshPhysicalMaterial({color:0x5a2c0a, roughness:.06, clearcoat:1, clearcoatRoughness:.03, envMapIntensity:1.2}))); brew.rotation.x = -Q; brew.position.y = 1.24 * r;
  dish.position.y = .02 * r; cup.position.y = band.position.y = .08 * r; brew.position.y += .08 * r; for(const m of [cup, band, dish]) m.castShadow = m.receiveShadow = true; g.add(dish, cup, band, brew);
  /* 煙：一片永遠正對鏡頭的薄紗，花樣在著色器裡慢慢往上走 */
  const sm = R.own(new THREE.ShaderMaterial({transparent:true, depthWrite:false, uniforms:{t:{value:0}}, vertexShader:"varying vec2 q; void main(){ q = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }",
    fragmentShader:`varying vec2 q; uniform float t; float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); } float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3. - 2. * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      /* 兩縷纏在一起往上：大的彎一起彎，小的彎各彎各的 */
      float wisp(float y, float s, float c){ c += (n(vec2(y * 5.2 - t * .52, s)) - .5) * .40 * smoothstep(0., .45, y); float x = (q.x - .5 - c) / mix(.05, .13, y); return exp(-x * x) * (.35 + .95 * n(vec2(s + q.x * 5., y * 4.6 - t * .66))); }
      void main(){ float y = q.y, c = (n(vec2(y * 2.1 - t * .27, 3.)) - .5) * .85 * y, s = wisp(y, 3., c) + .75 * wisp(y, 21., c); s *= smoothstep(0., .18, y) * pow(max(0., 1. - y), 1.4) * smoothstep(0., .12, q.x) * smoothstep(0., .12, 1. - q.x); gl_FragColor = vec4(vec3(.82, .76, .68), min(.30, s * .26)); }`}));
  const fog = new THREE.Mesh(R.own(new THREE.PlaneGeometry(2.6 * r, 5.4 * r)), sm); fog.position.y = 4.0 * r; fog.renderOrder = 6; g.add(fog); R.after.push(() => { fog.rotation.y = Math.atan2(R.cam.position.x - g.position.x, R.cam.position.z - g.position.z); });
  /* 一秒動十二次就看得出在飄；爐火本來就差不多這個拍子，不會多畫 */
  let last = 0; if(!reduced) K.tick((s, ms) => { if(!g.visible || ms - last < (K.slow ? 160 : 82)) return false; last = ms; sm.uniforms.t.value = s; }); return R.add(g);
}
/* 籌碼：厚一點的圓片，邊上六道白 */
export function chips(R, r, list){
  const g = new THREE.Group(), geo = R.own(new THREE.CylinderGeometry(r, r, r * .22, 40)); let y = 0; list.forEach((c, i) => { const t = R.tex(256, 32, (x, W, H) => { x.fillStyle = c; x.fillRect(0, 0, W, H); x.fillStyle = "#efe6cf"; for(let k = 0; k < 6; k++) x.fillRect(k * W / 6 + 8, 0, 18, H); }), top = R.tex(128, 128, x => { x.fillStyle = c; x.fillRect(0, 0, 128, 128); x.strokeStyle = "#efe6cf"; x.lineWidth = 3; x.beginPath(); x.arc(64, 64, 40, 0, 7); x.stroke(); x.fillStyle = "#efe6cf"; for(let k = 0; k < 6; k++){ x.save(); x.translate(64, 64); x.rotate(k * Math.PI / 3 + .3); x.fillRect(50, -7, 16, 14); x.restore(); } }), side = R.own(new THREE.MeshStandardMaterial({map:t, roughness:.5})), lid = R.own(new THREE.MeshStandardMaterial({map:top, roughness:.5})), m = new THREE.Mesh(geo, [side, lid, lid]); m.position.set(Math.sin(i * 5.1) * r * .07, y + r * .11, Math.cos(i * 3.7) * r * .07); m.rotation.y = i * 1.3; m.castShadow = m.receiveShadow = true; g.add(m); y += r * .225; }); return R.add(g);
}

/* ---- 立著的字 ----
   鏡頭低，印在桌布上的字會壓成一條線，所以字都立著、正對著我。沒有底、沒有框，只暈一圈自己的暗，後面是書還是衣服都讀得到。
   字高用畫面上的點給，遠近都一樣大。drop＝再往下讓幾個點 */
export function word(R, o){
  o = o || {}; const F = 64, CW = 1024, CH = 256, t = R.tex(CW, CH), m = new THREE.Mesh(R.unit || (R.unit = R.own(new THREE.PlaneGeometry(1, 1))), R.own(new THREE.MeshBasicMaterial({map:t, transparent:true, depthWrite:false, depthTest:false, toneMapped:false}))); m.renderOrder = 40; R.add(m); m.w = m.n = 0; m.alpha = 1; m.px = 16;
  /* parts：一行一行，每行是 [[字, 顏色], …]；cut＝最多幾個字高寬，放不下就把第一段截短 */
  m.say = (lines, cut) => { const key = JSON.stringify([lines, cut || 0]); if(m.key === key) return false; m.key = key; m.lines = lines; t.redraw(g => {
    g.font = `700 ${F}px ${SERIF}`; g.textBaseline = "middle"; g.textAlign = "left"; m.w = 0; m.n = lines.length; const L = lines.map(l => { l = l.map(x => x.slice()); const len = () => l.reduce((a, x) => a + g.measureText(x[0]).width, 0) + (l.length - 1) * F * .62; if(cut){ let s = [...l[0][0]]; while(s.length > 1 && len() > cut * F){ s.pop(); l[0][0] = s.join("") + "…"; } } return {l, w:len()}; }); const all = Math.max(...L.map(x => x.w)), k = Math.min(1, (CW - 60) / all); m.w = all * k / F;
    L.forEach(({l, w}, i) => { const y = CH / 2 + (i - (L.length - 1) / 2) * F * 1.36; for(let pass = 0; pass < 3; pass++){ g.save(); g.translate(CW / 2, y); g.scale(k, k); let x = o.left ? -all / 2 : -w / 2; if(pass < 2){ g.shadowColor = "rgba(7,4,2,1)"; g.shadowBlur = pass ? 10 : 30; } for(const [s, c] of l){ g.fillStyle = pass < 2 ? "rgba(7,4,2,.9)" : c; g.fillText(s, x, 0); x += g.measureText(s).width + F * .62; } g.restore(); } }); }); return true; };
  /* 站在 v 那裡，字高 px 個點 */
  m.stand = (v, px, drop) => { if(v) m.position.copy(v); if(px) m.px = px; m.quaternion.copy(R.cam.quaternion); const c = R.cam, d = V().subVectors(m.position, c.position).dot(V(0, 0, -1).applyQuaternion(c.quaternion)), u = 2 * d * Math.tan(c.fov * Math.PI / 360) / R.S.boxH; if(drop) m.position.addScaledVector(V(0, 1, 0).applyQuaternion(c.quaternion), -drop * u); const k = m.px / F * u; m.scale.set(CW * k, CH * k, 1); m.updateMatrixWorld(true); m.visible = m.alpha > .01 && m.n > 0; m.material.opacity = m.alpha; };
  m.fade = a => { m.alpha = a; m.visible = a > .01 && m.n > 0; m.material.opacity = a; K_(R); };
  /* 畫面上佔的框 */
  m.box = () => { const [x, y] = R.px(m.position), w = m.w * m.px / 2, h = m.n * m.px * .68; return [x - w, y - h, x + w, y + h]; };
  return m;
}
const K_ = R => R.K.wake();
