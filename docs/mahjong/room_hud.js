/* 房間頁的前景：自己、窗台、聊天的本子。它們跟著鏡頭走，用畫面上的點當單位擺（左上角是 0,0），但都是真的立體東西、吃房間的燈。
   為什麼不用 HTML 畫：不要在書房上面蓋灰底（Francis 12-27）。東西正對鏡頭，投影出來剛好是正的長方形，HTML 的字蓋在上面不會歪，也才能打字 */
import { THREE } from "./show_kit.js";
import { V, Q, SERIF } from "./room_set.js";

export function hud(R){
  const {S} = R, G = R.add(new THREE.Group()), fw = V(), H = {G, w:1, h:1, u:1, D:1};
  /* near＝這一層離鏡頭多遠：跟桌前那個點一樣深，一定在桌沿前面 */
  const near = V(0, 0, 7.4), dn = V(), low = c => { dn.set(0, -Math.tan(c.fov * Math.PI / 360), -1).applyQuaternion(c.quaternion); return dn.y < 0 ? .94 * (c.position.y + R.X.TABLE_H) / -dn.y : 1e9; };      /* 鏡頭越往下看，畫面最下面離地板越近：整層都要在地板上面，不然本子會插進地板 */
  H.sync = () => { const c = S.camera; H.w = S.boxW; H.h = S.boxH; fw.set(0, 0, -1).applyQuaternion(c.quaternion); H.D = Math.min(near.clone().sub(c.position).dot(fw), low(c)); H.u = 2 * H.D * Math.tan(c.fov * Math.PI / 360) / H.h; G.position.copy(c.position).addScaledVector(fw, H.D); G.quaternion.copy(c.quaternion); G.scale.setScalar(H.u); G.updateMatrixWorld(true); };
  R.after.push(H.sync);
  /* 往前拉 z 點的東西會因為透視變大，先縮回來，才會剛好落在 x,y、剛好 s 那麼大 */
  H.put = (o, x, y, s, z) => { const k = 1 - (z || 0) * H.u / H.D; o.position.set((x - H.w / 2) * k, (H.h / 2 - y) * k, z || 0); if(s) o.scale.setScalar(s * k); return k; };
  /* 桌沿那塊胡桃木拿來做整片的板子會太亮、木紋的反光碎成一片：漆收掉、壓暗 */
  H.wood = k => { return R.own(new THREE.MeshStandardMaterial({map:S.woodMat.map, color:new THREE.Color(0xd9b08c).multiplyScalar(k), roughness:.74, envMapIntensity:.35})); };
  const one = R.own(new THREE.BoxGeometry(1, 1, 1));
  /* 一塊木頭。花紋照實際大小走，不然整條被拉成一片糊 */
  H.box = (mat, wood) => { const g = wood ? R.own(one.clone()) : one, m = new THREE.Mesh(g, mat); m.castShadow = m.receiveShadow = true; m.size = (x, y, w, h, d, z) => { const k = H.put(m, x + w / 2, y + h / 2, 0, (z || 0) + d / 2); m.scale.set(w * k, h * k, d); if(wood){ const q = g.attributes.uv, p = g.attributes.position, e = .36 / H.u; for(let i = 0; i < q.count; i++) q.setXY(i, p.getX(i) * w / e + wood, (p.getY(i) * h + p.getZ(i) * d) / e * .62 + wood * .37); q.needsUpdate = true; } }; G.add(m); return m; };
  return H;
}
/* 四角磨圓、邊磨斜的一塊：光沿著邊走一圈，才不會像貼上去的色塊。w、h 是磨完的外緣 */
const slab = (w, h, d, r, b) => { const s = new THREE.Shape(), x = w / 2 - b, y = h / 2 - b; s.moveTo(-x + r, -y); s.lineTo(x - r, -y).quadraticCurveTo(x, -y, x, -y + r).lineTo(x, y - r).quadraticCurveTo(x, y, x - r, y).lineTo(-x + r, y).quadraticCurveTo(-x, y, -x, y - r).lineTo(-x, -y + r).quadraticCurveTo(-x, -y, -x + r, -y); const g = new THREE.ExtrudeGeometry(s, {depth:d - b * 2, bevelEnabled:true, bevelThickness:b, bevelSize:b, bevelSegments:4, curveSegments:6}); g.translate(0, 0, b - d / 2); return g; };
/* 漆牌子：紅漆、嵌一圈銅線。寬 w、高 .56，跟 room_set 的 block 同一個大小 */
export function plaque(R, w, text){
  const g = new THREE.Group(), b = new THREE.Mesh(R.own(slab(w, .56, .24, .05, .035)), R.own(new THREE.MeshPhysicalMaterial({color:0x94180f, roughness:.78, clearcoat:.1, clearcoatRoughness:.5, specularIntensity:.2, emissive:0x2a0302}))); b.castShadow = b.receiveShadow = true; g.add(b);
  const f = R.print(w, .56, 260, (x, W, H) => { x.strokeStyle = "#d9a94e"; x.lineWidth = 4; x.beginPath(); x.roundRect(20, 20, W - 40, H - 40, 8); x.stroke(); x.fillStyle = "#ffe9b8"; x.font = `700 84px ${SERIF}`; x.textAlign = "center"; x.textBaseline = "middle"; x.fillText(text, W / 2, H / 2 + 2); }, {glow:.5}); f.position.z = .123; g.add(f); g.rotation.x = .1; return g;
}
/* 聊天的本子：木夾板、兩張紙、銅夾子。紙自己亮一點：桌角照不到燈，只靠房間的光會變成一塊土灰，紅字綠字也不夠清楚 */
export function pad(R, H){
  const {S} = R, wood = H.box(H.wood(.8), 3.1), mat = (c, e) => R.own(new THREE.MeshStandardMaterial({color:c, roughness:.94, emissive:e})), under = H.box(mat(0xc9b88e, 0x1c160a)), top = H.box(mat(0xf0e2ba, 0x4a3f26)), clip = new THREE.Group();
  /* 夾子：一片銅、一根捲起來的簧、後面一個掛孔的環。照寬 92 做，整個縮放 */
  for(const [g, x, y, z] of [[slab(92, 19, 7, 4, 1.6), 0, 0, 0], [new THREE.CylinderGeometry(4.2, 4.2, 88, 20).rotateZ(Q), 0, 7, 5], [new THREE.TorusGeometry(10, 2.1, 10, 28, Math.PI), 0, 9, -1]]){ const m = new THREE.Mesh(R.own(g), S.brass); m.position.set(x, y, z); m.castShadow = m.receiveShadow = true; clip.add(m); } H.G.add(clip);
  return (x, y, w, h, on) => { for(const m of [wood, under, top, clip]) m.visible = on; if(!on) return; top.material.emissiveIntensity = under.material.emissiveIntensity = H.w < H.h ? .15 : 1;      /* 直拿時本子整條在燈下，再亮就搶過桌上的牌 */
    H.w < H.h ? wood.size(-30, y - 15, H.w + 60, H.h - y + 60, 12, 14) : wood.size(x - 9, y - 15, w + 18, h + 24, 12, 14);      /* 直拿時木板頂到兩邊和最下面：縮在中間的話兩個角會露出地板外面的黑 */
     under.size(x + 3, y + 4, w, h, 2, 26); under.rotation.z = -.012; top.size(x, y, w, h, 2, 30); const c = Math.min(92, w * .3, h * .7); H.put(clip, x + w / 2, y - 5, c / 92, 38); };
}
/* 窗台：上半條寫名字，下半是放牌的淺台。人站在它後面，圖的下緣那一刀就藏在後面 */
export function ledge(R, H){
  const {S} = R, face = H.box(H.wood(.95), 1.7), lip = H.box(S.brass), low = H.box(H.wood(.5), 5.3), seam = H.box(S.brass);
  return (y, rail, rack, on) => { for(const m of [face, lip, low, seam]) m.visible = on; if(!on) return; const W = H.w + 240; face.size(-120, y, W, rail, 34, 0); lip.size(-120, y - 3, W, 6, 40, 0); low.size(-120, y + rail, W, rack + 60, 12, 0); seam.size(-120, y + rail - 1.5, W, 3, 36, 0); };
}
