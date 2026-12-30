/* 房間與開場的實景：演在牌桌那個書房裡。這支負責把桌上的牌局收起來、擺自己的東西、管鏡頭；坐著誰、按什麼在 room_scene.js。
   規矩：不蓋灰底。字和按鈕能做成房間裡的東西就做成東西，HTML 只在上面放一層看不見的按鈕（滑鼠、鍵盤、報讀都靠它）。 */
import { THREE, U, reduced } from "./show_kit.js";
import { board } from "./room_board.js";

/* 一顆鈕換成另一顆（放一個 AI ↔ 移除）：鍵盤停在剛收掉的那顆上，就跟到接手的那顆；都沒有就回到整頁（tabindex -1 的那塊），不掉到頁面外面。
   kb＝動手之前先記下的 document.activeElement：藏起來的東西什麼時候丟掉焦點，每家瀏覽器不一樣，藏完再問就晚了。改完 hidden 馬上叫，next 照順序挑第一個看得到的 */
export const follow = (kb, ...next) => { if(!kb || !kb.closest || !kb.closest("[hidden]")) return; const n = next.find(x => x && !x.closest("[hidden]")); if(n) n.focus({preventScroll:true}); };

export const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z);
export const SERIF = '"Noto Serif TC","Songti TC",serif', SANS = '"Archivo","PingFang TC","Noto Sans TC",sans-serif';
/* 從上面看下來會看到地板的盡頭，外面是一條黑的：往我這邊再接一塊一樣的，盡頭那條踢腳板先收掉。sides＝左右也接 */
export function apron(K, S, sides){
  const f = S.room.g.children.find(o => o.isMesh && o.geometry.type === "PlaneGeometry" && Math.abs(o.rotation.x + Q) < .01 && o.position.y < -2.2); if(f){ const {width:w, height:h} = f.geometry.parameters; for(const [x, z] of [[0, 1], ...(sides ? [[1, 0], [-1, 0], [1, 1], [-1, 1]] : [])]){ const c = f.clone(); c.position.x += x * w; c.position.z += z * h; S.room.g.add(c); K.on(() => c.removeFromParent()); } }
  const e = S.room.g.children.find(o => o.isMesh && Math.abs(o.position.z - 13.96) < .02 && o.position.y < -1.5); if(e){ e.visible = false; K.on(() => { e.visible = true; }); }
}
export const out4 = k => 1 - Math.pow(1 - k, 4), out3 = k => 1 - Math.pow(1 - k, 3), io = k => k < .5 ? 4 * k * k * k : 1 - Math.pow(-2 * k + 2, 3) / 2;
const BLANK = 42;                                       /* table.js 圖集裡空白的那一格 */
const wait = (p, ms) => Promise.race([p, new Promise(r => setTimeout(r, ms))]);
export const fonts = text => wait(Promise.all([`700 90px ${SERIF}`, `600 40px ${SANS}`].map(f => document.fonts.load(f, text).catch(() => {}))), 2600);

export function real(K){
  const S = K.S, X = K.TB.debug().X, kit = K.TB.kit, cam = S.camera, trash = [], own = x => { trash.push(x); return x; };
  /* 上一局演到一半就回來的話，桌上還排著沒演完的事：先清掉，不然它們會在這一頁醒過來搶鏡頭、出聲 */
  K.TB.empty();
  K.on(() => trash.forEach(x => x.dispose()));
  /* 牌局先收起來：牌、骰盅、牌尺不畫；銅框和莊家牌每一格都會自己亮回來，要整個拿走 */
  for(const x of [S.im, S.con, S.rack]) if(x){ const v = x.visible; x.visible = false; K.on(() => { x.visible = v; }); }
  for(const x of [S.ring, S.marker]) if(x){ x.removeFromParent(); K.on(() => S.deck.add(x)); }
  const R = {K, S, X, cam, own};
  R.add = (o, p) => { (p || S.scene).add(o); K.on(() => o.removeFromParent()); K.wake(); return o; };
  /* 改場上原有的東西（燈、椅子），換題時照樣還 */
  R.keep = (o, k, v) => { const x = o[k]; if(x && x.isVector3){ const c = x.clone(); K.on(() => x.copy(c)); if(v) x.copy(v); } else { K.on(() => { o[k] = x; }); if(v !== undefined) o[k] = v; } K.wake(); };
  R.chairs = S.scene.children.filter(o => o.isGroup && o !== S.deck && o !== S.room.g && Math.abs(o.position.y + X.TABLE_H) < .01).sort((a, b) => Math.atan2(a.position.x, a.position.z) - Math.atan2(b.position.x, b.position.z));
  R.chair = r => R.chairs.find(o => { const a = r * Q; return Math.hypot(o.position.x - Math.sin(a) * 7.55, o.position.z - Math.cos(a) * 7.55) < .5; });

  /* ---- 補間：同一個東西只跑最後排的那一段 ---- */
  const runs = new Map();
  R.run = (key, ms, f, e, delay) => { if(reduced) ms = Math.min(ms, 1); const t0 = performance.now() + (delay || 0), id = {}; runs.set(key, id); const step = t => { if(K.dead || runs.get(key) !== id) return; const k = Math.max(0, Math.min(1, (t - t0) / ms)); f((e || out4)(k), k); K.wake(); if(k < 1) requestAnimationFrame(step); else runs.delete(key); }; step(performance.now()); };

  /* ---- 鏡頭 ----
     一個機位＝把哪幾個點放進畫面的哪一塊（畫面大小一變就重算），兩個機位之間直接滑過去，不蓄力不甩過頭 */
  const pv = V(); R.after = [];
  const place = (o, W, H) => {
    const p = o(W, H), el = p.el, yaw = p.yaw || 0, q = new THREE.Quaternion().setFromEuler(new THREE.Euler(-el, yaw, 0, "YXZ")), fw = V(0, 0, 1).applyQuaternion(q), rt = V(1, 0, 0).applyQuaternion(q), up = V(0, 1, 0).applyQuaternion(q);
    if(p.eye) return {p:p.eye, q, f:p.fov};
    const C = p.at ? p.at.clone() : V(0, 0, 0), [l, t, r, b] = p.box, ty = Math.tan(p.fov * Math.PI / 360); let d = p.d || 14; cam.fov = p.fov; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.quaternion.copy(q);
    for(let i = 0; i < 70; i++){
      cam.position.copy(C).addScaledVector(fw, d); cam.updateMatrixWorld(); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
      for(const s of p.pts){ pv.copy(s).project(cam); const x = (pv.x * .5 + .5) * W, y = (-pv.y * .5 + .5) * H; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
      const u = 2 * d * ty / H; C.addScaledVector(rt, ((x0 + x1) / 2 - (l + r) / 2) * u * .8).addScaledVector(up, -((y0 + y1) / 2 - (t + b) / 2) * u * .8); d *= 1 + (Math.max((x1 - x0) / (r - l), (y1 - y0) / (b - t)) - 1) * .7;
    }
    return {p:C.addScaledVector(fw, d), q, f:p.fov};
  };
  let shot = null, cur = null;
  const set = c => { cam.position.copy(c.p); cam.quaternion.copy(c.q); cam.fov = c.f; cam.aspect = S.boxW / S.boxH; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); K.wake(); for(const f of R.after) f(); };
  R.shoot = (o, ms) => {
    shot = o; const to = place(o, S.boxW, S.boxH), a = cur; if(!a || !ms || reduced){ runs.delete("cam"); cur = to; set(to); return; }
    const q = new THREE.Quaternion(), from = {p:a.p.clone(), q:a.q.clone(), f:a.f}; R.run("cam", ms, k => { cur = {p:from.p.clone().lerp(to.p, k), q:q.slerpQuaternions(from.q, to.q, k).clone(), f:from.f + (to.f - from.f) * k}; set(cur); });
  };
  /* 牌桌每次量完尺寸都會把鏡頭擺回牌局的取景：它一講好就換回來。每一格畫之前再擺一次，別的東西動過鏡頭也不怕 */
  K.hear("size", () => { if(shot){ runs.delete("cam"); cur = place(shot, S.boxW, S.boxH); set(cur); } });
  K.draw(() => { if(cur && !cam.position.equals(cur.p)){ cam.position.copy(cur.p); cam.quaternion.copy(cur.q); cam.fov = cur.f; cam.updateProjectionMatrix(); cam.updateMatrixWorld(); } });
  K.on(() => { cur = shot = null; cam.fov = S.boxW / S.boxH < 1.02 ? 40 : 34; cam.updateProjectionMatrix(); K.TB.reframe(0); });
  R.px = v => { pv.copy(v).project(cam); return [(pv.x * .5 + .5) * S.boxW, (-pv.y * .5 + .5) * S.boxH]; };
  /* 一個東西在畫面上佔的框。pts 是它自己的座標 */
  R.rect = (o, pts) => { o.updateWorldMatrix(true, false); let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9; for(const p of pts){ const [x, y] = R.px(V(...p).applyMatrix4(o.matrixWorld)); x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return [x0, y0, x1, y1]; };
  R.fit = (el, b, pad, min) => { pad = pad || 0; if(min){ const x = Math.max(0, min / 2 - (b[2] - b[0]) / 2 - pad), y = Math.max(0, min / 2 - (b[3] - b[1]) / 2 - pad); b = [b[0] - x, b[1] - y, b[2] + x, b[3] + y]; } el.style.left = (b[0] - pad).toFixed(1) + "px"; el.style.top = (b[1] - pad).toFixed(1) + "px"; el.style.width = (b[2] - b[0] + pad * 2).toFixed(1) + "px"; el.style.height = (b[3] - b[1] + pad * 2).toFixed(1) + "px"; };

  /* ---- 畫布貼圖 ---- */
  R.tex = (w, h, draw) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const g = c.getContext("2d"); if(draw) draw(g, w, h); const t = own(new THREE.CanvasTexture(c)); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = S.maxAniso; t.redraw = f => { g.save(); g.clearRect(0, 0, w, h); f(g, w, h); g.restore(); t.needsUpdate = true; K.wake(); }; return t; };
  /* 印在桌布或木頭上的一塊字。不透明的地方才吃光；glow 給一點自己的亮，暗處也讀得到 */
  R.print = (w, h, px, draw, o) => { o = o || {}; const t = R.tex(Math.round(w * px), Math.round(h * px), draw), m = new THREE.Mesh(own(new THREE.PlaneGeometry(w, h)), own(new THREE.MeshStandardMaterial({map:t, transparent:true, roughness:o.rough || .8, metalness:o.metal || 0, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2, depthWrite:false, emissive:0xffffff, emissiveMap:t, emissiveIntensity:o.glow === undefined ? .3 : o.glow}))); m.receiveShadow = true; m.redraw = t.redraw; return m; };

  /* ---- 麻將牌：遊戲那一種，正面換成自己畫的 ---- */
  const base = own(kit.tileGeo(3, .085)), n = base.attributes.position.count, cell = new Float32Array(n * 2); for(let i = 0; i < n; i++){ cell[i * 2] = BLANK % kit.COLS; cell[i * 2 + 1] = BLANK / kit.COLS | 0; }
  base.setAttribute("aFace", new THREE.BufferAttribute(cell, 2)); base.setAttribute("aFx", new THREE.BufferAttribute(new Float32Array(n * 2), 2));
  R.skin = {on:own(bone(K, 0xfffaf0)), off:own(bone(K, 0x6f695c, .34))};
  /* 牌面放大比例 s＝這張牌多寬（房間單位）。draw 畫在 300×402 的紙上 */
  R.tile = (s, draw) => {
    const g = new THREE.Group(), b = new THREE.Mesh(base, R.skin.on); b.castShadow = b.receiveShadow = true; g.add(b); g.scale.setScalar(s); g.body = b;
    const t = R.tex(R.res || 450, Math.round((R.res || 450) * 1.34)), f = new THREE.Mesh(R.facegeo || (R.facegeo = own(new THREE.PlaneGeometry(.93, .93 * 1.34))), own(new THREE.MeshPhysicalMaterial({map:t, transparent:true, roughness:.42, clearcoat:.32, clearcoatRoughness:.22, specularIntensity:.45, depthWrite:false, polygonOffset:true, polygonOffsetFactor:-2, polygonOffsetUnits:-2}))); f.position.z = .42 + .003; f.receiveShadow = true; g.add(f); g.front = f;
    g.face = d => t.redraw((c, w, h) => { c.save(); c.scale(w / 300, h / 402); d(c); c.restore(); }); if(draw) g.face(draw); return g;
  };
  R.corners = [[-.5, -.67, .42], [.5, -.67, .42], [.5, .67, .42], [-.5, .67, .42], [-.5, .67, -.42], [.5, .67, -.42]];
  /* 蓋著的牌牆：四面各十八墩，跟開局前疊好的一樣 */
  R.wall = (per, skip) => {
    const L = []; for(let r = 0; r < 4; r++) for(let j = 0; j < 18; j++) for(let y = 0; y < 2; y++) if(!skip || !skip(r, j, y)) L.push([r, j, y]);
    const g = own(base.clone()), c = L.length; g.setAttribute("aFace", new THREE.InstancedBufferAttribute(new Float32Array(c * 2).map((_, i) => i % 2 ? BLANK / kit.COLS | 0 : BLANK % kit.COLS), 2)); g.setAttribute("aFx", new THREE.InstancedBufferAttribute(new Float32Array(c * 2), 2));
    const im = new THREE.InstancedMesh(g, R.skin.on, c), m = new THREE.Matrix4(), q = new THREE.Quaternion(), rnd = X.mulberry32(5); im.castShadow = im.receiveShadow = true;
    L.forEach(([r, j, y], i) => { const a = new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r * Q, 0)), p = V(9.47 - j * 1.022 + (rnd() - .5) * .03, .42 + y * .84, 9.12 + (rnd() - .5) * .05).applyQuaternion(a).multiplyScalar(U); q.copy(a).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(Q, 0, (rnd() - .5) * .016))); m.compose(p, q, V(U, U, U)); im.setMatrixAt(i, m); }); own(im); return im;
  };

  /* ---- 紙板人：room_board.js ---- */
  R.person = (h, o) => { const m = board(1, Object.assign({bare:K.port}, o)), wear = m.wear; m.scale.setScalar(h); own(m.material); m.wear = x => { wear(x); K.wake(); return m; }; K.on(() => m.geometry.dispose()); R.after.push(() => m.quaternion.copy(cam.quaternion)); return m; };
  return R;
}
/* 牌的骨子。背面的顏色是玩家在設定裡選的（table.js 的 setLook 直接改那一個顏色物件），所以共用它、不另外抄一份色碼：以前抄的是綠的，選了琥珀的人等人的時候看到綠牌，一開局變琥珀。
   dim＝被選走的那幾張：背面照同一個顏色暗下來 */
export function bone(K, body, dim){ const M = K.S.im.material, m = K.TB.kit.tileMat({map:M.map, nor:M.normalMap}), u = m.userData.u, back = M.userData.u.uBack.value; u.uBody.value.set(body); u.uBack.value = dim ? back.clone().multiplyScalar(dim) : back; return m; }
/* 刻進去的字：右下一道亮、左上一道暗，中間填漆 */
export function carve(g, t, x, y, z, c, o){
  o = o || {}; g.font = `700 ${z}px ${o.font || SERIF}`; g.textAlign = o.align || "center"; g.textBaseline = "middle"; const k = z * .016; if(o.squeeze){ const w = g.measureText(t).width; if(w > o.squeeze){ g.font = g.font.replace(/[\d.]+px/, (z * o.squeeze / w).toFixed(1) + "px"); } }
  g.fillStyle = o.lo || "rgba(255,255,255,.85)"; g.fillText(t, x + k, y + k * 1.3); g.fillStyle = o.hi || "rgba(40,24,8,.5)"; g.fillText(t, x - k * .5, y - k * .9); g.fillStyle = c; g.fillText(t, x, y);
}
