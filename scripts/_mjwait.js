/* 等待畫面的假房間：把 show_start.js 換成這一支，不用連線就擺得出「一個人、來兩位、到齊」。mahjong_room.ts 的 fit 那一段用。
     __wait.set({n:1|3|4, names:[右,對面,左], talk, away, me})  桌邊坐幾個人、叫什麼、有沒有人可以聊；名字一改馬上重擺
     __wait.swap("a"|"b"|"c")                                   換一案，不用重新整理
     __wait.press(ms)                                           按「開始」，每一格記一次那兩個字在哪、多高：[第幾毫秒, x, y, 高]，第一筆是按之前
     __wait.shut(late)                                          按「開始」，回收桌花了幾毫秒、口開了沒有。late＝先假裝沒開成，桌子倒著放回來的時候馬上又收
     __wait.rush(late, ms)                                      「開始」自己走到一半的時候按下去，看它停不停
     __wait.aim(ms)                                             每一格看一次「開始」正中央按下去是哪一顆：[第幾毫秒, 那顆的名字]
   座位的順序跟真的一樣：先坐對面、再坐右邊、最後左邊。__wait.look() 量的東西全部從場景裡現有的網格來（畫布上真的有墨的地方、真的有的牌、真的有的手），不問那三支檔「你把字放哪」：它們自己量的框要是錯了，這裡跟著錯就什麼都抓不到 */
import { THREE, PPL } from "./show_kit.js";
import { CAST } from "./cast.js";
import { MAHJONG } from "./lobby.js";
import { scene } from "./room_pick.js";

const st = {n:1, names:["右邊", "對面", "左邊"], talk:false, away:false, me:"我自己", code:"8K3M", ch:[0, 3, 1, 4]}, ORDER = [2, 1, 3];
let R = null, K = null;
const seats = () => [0, 1, 2, 3].map(r => { const on = !r || ORDER.indexOf(r) < st.n - 1, ch = CAST[st.ch[r]]; if(!on) return {kind:"open", ch:"", name:""}; const ai = r && ORDER.indexOf(r) === 2; return {kind:ai ? "ai" : "human", ch, pid:r + ch, name:r ? st.names[r - 1] : st.me, away:!!r && !ai && st.away, keep:!r}; });
globalThis.__wait = {st, set(o){ Object.assign(st, o); R.sync(); }, async swap(w){ globalThis.PICK = {wait:w}; R = null; const S = globalThis.MJ.SHOW; S.enter(""); S.enter("start"); }, get on(){ return !!R; }, get K(){ return K; }};
export default async k => {
  K = k; const {MJ} = k, old = document.getElementById("start"); k.own(() => old.style.removeProperty("visibility")); old.style.visibility = "hidden"; await Promise.all([PPL.names(), PPL.face(CAST[0])]); k.live();
  const cfg = () => { const [base, unit] = MJ.pref.stake.split("/").map(Number); return {rounds:MJ.pref.rounds, base, unit}; };
  R = await scene(k, {code:() => st.code, word:"開始", ready:false, boss:() => true, busy:() => st.busy, msg:() => "", wait:() => "", talk:() => st.talk, seats,
    rule(){ const c = cfg(); return {brief:MAHJONG.show(c).map(([, v]) => v), edit:true, show:MAHJONG.show(c), sums:MAHJONG.sums(c), picks:MAHJONG.picks(c)}; }, change(){}, pick:async () => "", ai(){}, kick(){}, copy:f => f(true), share:f => f(true), leave(){}, start(){ st.busy = true; }});
};

/* ---- 量 ---- 全部換成畫面上的點 */
const px = (v, S) => { v.project(S.camera); return [(v.x * .5 + .5) * S.boxW, (.5 - v.y * .5) * S.boxH]; };
const hull = P => { P = P.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]); const c = (o, a, b) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]), h = L => { const s = []; for(const p of L){ while(s.length > 1 && c(s[s.length - 2], s[s.length - 1], p) <= 0) s.pop(); s.push(p); } s.pop(); return s; }; return h(P).concat(h(P.slice().reverse())); };
const seen = o => { for(let n = o; n; n = n.parent) if(!n.visible) return false; return true; };
/* 字的墨：畫布上真的亮的那幾塊，一行一塊（陰影和光暈是暗的，不算） */
/* 畫布上寫字的時候記一下字多大（字型的點數乘上當時放大幾倍）：字在畫面上到底幾點，就用這個換算 */
const fill = CanvasRenderingContext2D.prototype.fillText; CanvasRenderingContext2D.prototype.fillText = function(...a){ this.canvas.em = parseFloat(this.font.match(/([\d.]+)px/)[1]) * Math.abs(this.getTransform().d); return fill.apply(this, a); };
const inks = new Map(); function ink(m){
  const t = m.material.map, key = t.id + ":" + t.version; if(inks.get(m) && inks.get(m).key === key) return inks.get(m).L; const c = t.image, g = c.getContext("2d"), w = c.width, h = c.height, d = g.getImageData(0, 0, w, h).data, row = new Int32Array(h * 2).fill(-1), L = [];
  for(let y = 0; y < h; y++) for(let x = 0; x < w; x++){ const i = (y * w + x) * 4; if(d[i + 3] > 110 && Math.max(d[i], d[i + 1]) > 110){ if(row[y * 2] < 0) row[y * 2] = x; row[y * 2 + 1] = x; } }
  let a = null, gap = 0; for(let y = 0; y < h; y++){ if(row[y * 2] < 0){ if(a && ++gap > h * .02){ L.push(a); a = null; } continue; } gap = 0; if(!a) a = [row[y * 2], y, row[y * 2 + 1], y]; a[0] = Math.min(a[0], row[y * 2]); a[2] = Math.max(a[2], row[y * 2 + 1]); a[3] = y; } if(a) L.push(a);
  const o = L.map(([x0, y0, x1, y1]) => [x0 / w, y0 / h, (x1 + 1) / w, (y1 + 1) / h]); inks.set(m, {key, L:o}); return o;
}
const box8 = g => { if(!g.boundingBox) g.computeBoundingBox(); const {min:a, max:b} = g.boundingBox, L = []; for(const x of [a.x, b.x]) for(const y of [a.y, b.y]) for(const z of [a.z, b.z]) L.push(new THREE.Vector3(x, y, z)); return L; };
globalThis.__wait.look = () => {
  const S = K.S, out = {W:S.boxW, H:S.boxH, words:[], tiles:[], go:[], line:[], folk:[], paper:[], lamps:{}, start:{boxes:[], high:0}}, v = new THREE.Vector3(), m4 = new THREE.Matrix4(); S.scene.updateMatrixWorld(true);
  S.scene.traverse(o => {
    if(!o.isMesh || !seen(o)) return;
    if(o.name.startsWith("字:")){ if(o.material.opacity < .3) return; const g = o.geometry; if(!g.boundingBox) g.computeBoundingBox(); const {min:a, max:b} = g.boundingBox; for(const [x0, y0, x1, y1] of ink(o)){ const at = (x, y) => px(v.set(a.x + (b.x - a.x) * x, b.y - (b.y - a.y) * y, 0).applyMatrix4(o.matrixWorld), S); const w = {k:o.name.slice(2), p:[at(x0, y0), at(x1, y0), at(x1, y1), at(x0, y1)]}, c = o.material.map.image; w.em = (at(.5, 1)[1] - at(.5, 0)[1]) * (c.em || 0) / c.height; out.words.push(w); if(w.k === "開始"){ out.start = {boxes:[[w.p[0][0], w.p[0][1], w.p[2][0], w.p[2][1]]], high:w.p[2][1] - w.p[0][1]}; } } }
    else if(o.name.startsWith("物:")) out.paper.push({k:o.name.slice(2), p:hull(box8(o.geometry).map(q => px(v.copy(q).applyMatrix4(o.matrixWorld), S)))});
    else if(o.isInstancedMesh && o.geometry.attributes.aFace){ const c = box8(o.geometry); for(let i = 0; i < o.count; i++){ o.getMatrixAt(i, m4); if(m4.elements[13] < -.05 || !m4.elements[0] && !m4.elements[1] && !m4.elements[2]) continue; m4.premultiply(o.matrixWorld); out.tiles.push(hull(c.map(q => px(v.copy(q).applyMatrix4(m4), S)))); } }
    else if(o.geometry.attributes.aFace){ if(o.matrixWorld.elements[13] < -.05) return;      /* 收在桌面底下的（B 換角色那十八張）看不到 */ const b = hull(box8(o.geometry).map(q => px(v.copy(q).applyMatrix4(o.matrixWorld), S))); out.go.push({k:o.parent.name || "牌", p:b}); if(o.parent.name === "開始"){ const [a, b2, c, d] = [[-.44, .56], [.44, .56], [.44, -.56], [-.44, -.56]].map(([x, y]) => px(v.set(x, y, .425).applyMatrix4(o.matrixWorld), S)), y = b.map(q => q[1]); out.start.boxes.push([Math.max(a[0], d[0]), Math.max(a[1], b2[1]), Math.min(b2[0], c[0]), Math.min(c[1], d[1])]); out.start.high = Math.max(out.start.high, Math.max(...y) - Math.min(...y)); } }
    /* 亮著的布燈罩：有一部分在畫面裡、又有一部分在外面，外面那一截多長 */
    else if(o.geometry.parameters && o.geometry.parameters.openEnded && o.parent.children.some(c => c.isPointLight)){ const n = o.geometry.attributes.position, q = Array.from({length:n.count}, (_, i) => v.fromBufferAttribute(n, i).applyMatrix4(o.matrixWorld).project(S.camera).toArray()); if(q.some(q => q[2] > 1)) return; const x = q.map(q => (q[0] * .5 + .5) * S.boxW), y = q.map(q => (.5 - q[1] * .5) * S.boxH), x0 = Math.min(...x), x1 = Math.max(...x), y0 = Math.min(...y), y1 = Math.max(...y); if(x1 > 0 && x0 < S.boxW && y1 > 0 && y0 < S.boxH) out.lamps[(o.parent.children.find(c => c.isPointLight).distance === 9 ? "壁燈" : "立燈") + (x0 + x1 < S.boxW ? "左" : "右")] = Math.max(-x0, -y0, x1 - S.boxW, y1 - S.boxH); }
    /* 人：皮膚上每一個點。桌面底下的腿在畫面上會落在桌布的位置，可是被桌子擋住、看不到，不能算 */
    else if(o.isSkinnedMesh && o.material.colorWrite !== false){ const n = o.geometry.attributes.position.count, c = S.camera.position; for(let i = 0; i < n; i++){ o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld); if(v.y < 0){ const k = c.y / (c.y - v.y), x = c.x + (v.x - c.x) * k, z = c.z + (v.z - c.z) * k; if(Math.max(Math.abs(x), Math.abs(z)) < 5.9) continue; } const q = px(v, S); if(q[0] > -20 && q[0] < S.boxW + 20) out.folk.push(+q[0].toFixed(1), +q[1].toFixed(1)); } }
    /* 桌布邊的銅線：直的那幾段只有兩頭有點，中間自己補 */
    else if(o.material === S.brass && o.parent === S.deck){ const g = o.geometry, a = g.attributes.position, ix = g.index, n = ix ? ix.count : a.count, P = Array.from({length:a.count}, (_, i) => px(v.fromBufferAttribute(a, i).applyMatrix4(o.matrixWorld), S)); for(let i = 0; i < n; i += 3) for(let j = 0; j < 3; j++){ const p = P[ix ? ix.getX(i + j) : i + j], q = P[ix ? ix.getX(i + (j + 1) % 3) : i + (j + 1) % 3], m = Math.ceil(Math.hypot(p[0] - q[0], p[1] - q[1]) / 2) || 1; for(let k = 0; k < m; k++) out.line.push(+(p[0] + (q[0] - p[0]) * k / m).toFixed(1), +(p[1] + (q[1] - p[1]) * k / m).toFixed(1)); } }
  });
  out.mid = px(v.set(0, 0, -4.4), S)[0];      /* 桌子的中線，在對面那位面前的地方 */
  /* 聊天的夾板：紙是 HTML 的那一塊，木板往外多一圈（room_hud.js 的 pad） */
  const c = document.querySelector(".r2-ch"); if(c && !c.hidden){ const a = c.offsetParent.getBoundingClientRect(), b = c.getBoundingClientRect(), x0 = b.left - a.left - 9, x1 = b.right - a.left + 9, y0 = b.top - a.top - 15, y1 = b.bottom - a.top + 9; out.paper.push({k:"聊天夾板", p:[[x0, y0], [x1, y0], [x1, y1], [x0, y1]]}); }
  return out;
};
/* 「開始」看不看得清楚：拍下來的那張圖（base64）裡，字最濃的地方對底色的亮度對比（WCAG 的算法）。
   字比底亮（寫在桌布上）、比底暗（刻在牌上）都一樣量：框裡大半是底，所以中位數是底（牌上要框到整個牌面：只框字的話，字小、筆畫多的時候框裡一半以上是墨，會把墨當成底）；離它最遠的那一點點是字的筆畫中間 */
globalThis.__wait.contrast = async (b64, box) => {
  const m = await createImageBitmap(await (await fetch("data:image/png;base64," + b64)).blob()), k = m.width / K.S.boxW, c = document.createElement("canvas"); c.width = m.width; c.height = m.height; const g = c.getContext("2d"); g.drawImage(m, 0, 0); const li = v => (v /= 255) <= .04045 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4;
  return Math.min(...box.map(b => { const d = g.getImageData(Math.round(b[0] * k), Math.round(b[1] * k), Math.max(1, Math.round((b[2] - b[0]) * k)), Math.max(1, Math.round((b[3] - b[1]) * k))).data, L = []; for(let i = 0; i < d.length; i += 4) L.push(.2126 * li(d[i]) + .7152 * li(d[i + 1]) + .0722 * li(d[i + 2])); L.sort((a, b) => a - b); const at = q => L[Math.floor((L.length - 1) * q)], base = at(.5), w = at(.97) - base > base - at(.03) ? at(.97) : at(.03); return (Math.max(w, base) + .05) / (Math.min(w, base) + .05); }));
};
const GO = '#start ~ * [aria-label="開始"], [aria-label="開始"]', rest = ms => new Promise(r => setTimeout(r, ms));
globalThis.__wait.shut = async late => {
  const b = document.querySelector(GO), S = K.S; b.click(); if(late){ await rest(1300); st.busy = false; R.sync(); await rest(60); b.click(); if(st.busy) return {ms:-1, open:false, twice:true}; }
  const t0 = performance.now(); await globalThis.MJ.SHOW.gate("leave", null, 4000, true); const ms = performance.now() - t0; await rest(140); return {ms, open:S.hole.visible && S.hole.gap > .95};
};
globalThis.__wait.aim = ms => new Promise(done => {
  const S = K.S, L = [], v = new THREE.Vector3(), t0 = performance.now(), run = () => { const t = performance.now() - t0; let x = 0, y = 0, n = 0; S.scene.updateMatrixWorld(true); S.scene.traverse(o => { if(!o.isMesh || !seen(o) || !(o.geometry.attributes.aFace ? o.parent.name === "開始" : o.name === "字:開始" /* a 案是印在桌布上的字 */ && o.material.opacity > .3)) return; const q = px(v.setFromMatrixPosition(o.matrixWorld), S); x += q[0]; y += q[1]; n++; }); if(n){ const c = S.canvas.getBoundingClientRect(), e = document.elementFromPoint(c.left + x / n, c.top + y / n), b = e && e.closest("button"); L.push([t, b ? b.getAttribute("aria-label") || b.textContent : "沒有鈕"]); } t < ms ? requestAnimationFrame(run) : done(L); }; requestAnimationFrame(run);
});
/* 最後一位坐下，等「開始」自己動了 late 毫秒才按下去，之後 ms 毫秒裡它在桌上橫著又走了幾張牌寬（量牌自己的座標，不受鏡頭影響）。等不到它動就回 null（a 案的「開始」是印在桌布上的字，不會走） */
globalThis.__wait.rush = (late, ms) => new Promise(done => {
  const S = K.S, at = () => { const L = []; S.scene.traverse(o => { if(o.isMesh && seen(o) && o.geometry.attributes.aFace && o.parent.name === "開始" && !L.includes(o.parent)) L.push(o.parent); }); return L.map(t => [t.position.x, t.position.y, t.position.z, t.scale.x]); }, far = (a, b) => Math.max(...a.map((p, i) => Math.hypot(...p.map((v, j) => v - (b[i] || p)[j])))), a = at(), t0 = performance.now(); let moved = 0, put = 0, from = null, most = 0; R.sync();
  const run = () => { const t = performance.now(), b = at(); if(!put){ if(!moved && b.length && a.length && far(b, a) > .02) moved = t; if(t - t0 > 6000) return done(null); if(moved && t - moved >= late){ from = b; put = t; document.querySelector(GO).click(); } } else{ for(const [i, p] of b.entries()) if(from[i]) most = Math.max(most, Math.abs(p[0] - from[i][0]) / from[i][3]); if(t - put > ms) return done(most); } requestAnimationFrame(run); }; requestAnimationFrame(run);
});
globalThis.__wait.press = ms => new Promise(done => {
  const S = K.S, L = [], v = new THREE.Vector3(), at = t => { const P = []; S.scene.updateMatrixWorld(true); S.scene.traverse(o => { if(!o.isMesh || !seen(o)) return; const w = o.name === "字:開始"; if(w ? o.material.opacity < .05 : !(o.geometry.attributes.aFace && o.parent.name === "開始")) return; for(const q of box8(o.geometry)) P.push(px(v.copy(q).applyMatrix4(o.matrixWorld), S)); }); if(!P.length) return; const x = P.map(p => p[0]), y = P.map(p => p[1]), m = l => [Math.min(...l), Math.max(...l)], [x0, x1] = m(x), [y0, y1] = m(y); L.push([t, (x0 + x1) / 2, (y0 + y1) / 2, y1 - y0]); };
  at(0); const b = document.querySelector('#start ~ * [aria-label="開始"], [aria-label="開始"]'); b.click(); const t0 = performance.now(), run = () => { const t = performance.now() - t0; at(t); t < ms ? requestAnimationFrame(run) : done(L); }; requestAnimationFrame(run);
});
