/* 坐在椅子上打牌的人：actor("p01") 回一個 A，拿不到模型回 null（叫的人照樣要能走下去）。不認識牌局，房間和牌桌都用這支。
   用法：A.root 放進場景（自己包一層 Group 擺位置），A.rebase({…}) 照放好的位置坐好，每一格 A.tick(毫秒)，A.go("idle"／"think"／"talk"／"hu"…) 做動作，不要了 A.dispose()。
   模型是蒙皮骨架（骨頭名照 Unity Humanoid），姿勢與動作全部在這裡用算的，沒有匯入任何動畫檔：
   手要伸到哪張牌是當下才知道的，錄好的動畫接不上。
   座標：root 原點＝椅面上屁股坐的那一點，+z 是他面對的方向，單位＝房間單位。
   一格的順序：動作給「目標」（身體傾幾度、手在哪、手掌朝哪）→ 身體和頭用彈簧追目標（所以慢慢沉下來、做到一半接下一個也不會跳）→
   從骨盆往外算每根骨頭 → 手臂反推。手的位置不走彈簧：碰到牌的那一格要剛好在牌上。
   動作本身寫在 actor_acts.js，拿牌桌的牌在 actor_table.js。 */
import * as THREE from "three";
import { clone } from "three/addons/utils/SkeletonUtils.js";
import { model } from "./people_store.js";
import { dress } from "./actor_skin.js";
import { ACTS } from "./actor_acts.js";
import { fingers } from "./fingers.js";
export { ACTS };

const V = (x, y, z) => new THREE.Vector3(x, y, z), Q = () => new THREE.Quaternion(), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, deg = Math.PI / 180;
const ramp = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };
export const DESK = .88;                       /* 桌面比椅面高多少（還沒放進房間時的預設；放好之後 place() 會照實際的量） */
export const TALL = 5.6;                       /* 站直多高；坐下來頭頂大約在椅面上 3.7 */
const HEAD = .42;                              /* 頭（從脖子那根骨頭到頭頂）佔身高幾成 */
const RIM = 5.97;                              /* 桌沿外緣離桌心多遠（桌布半邊 15.3 牌＋木框） */
/* 每個部位的目標。身體和頭是角度；l／r＝左手右手：
   x y z 手腕在哪、o 手肘往外開多少、p 指尖往下幾度、w 往內轉幾度、r 手掌往內翻幾度（0 朝下、90 朝內、180 朝上）、
   c 手指彎（0 放鬆、1 握拳、負的是張開）、t 拇指收、k 手指輪流敲、h 手貼著下巴走（0–1）、f 這一段本來就要碰牌，不用讓（0–1） */
const HAND = {x:.5, y:1, z:1.05, o:0, p:8, w:25, r:6, c:.2, t:.15, k:0, h:0, f:0};
export const REST = {lean:7, side:0, turn:0, rise:0, push:0, nod:4, look:0, tilt:0, shrug:0};
for(const s of ["l", "r"]) for(const k in HAND) REST[s + k] = k === "x" && s === "r" ? -HAND[k] : HAND[k];
const BEND = [58, 78, 52], THUMB = [38, 30, 26];      /* 握到底每一節彎幾度 */
const KEYS = Object.keys(REST), TURN = ["look", "nod", "turn", "tilt"];
/* 追目標的彈簧（臨界阻尼，不會晃過頭），數字越大越快。身體重所以慢，頭快一點，手指最快。沒列的（手的位置與手掌方向）直接照軌道走 */
const OM = {lean:11, side:10, turn:11, rise:12, push:10, nod:15, look:13, tilt:10, shrug:14};
for(const s of ["l", "r"]) Object.assign(OM, {[s + "o"]:12, [s + "c"]:22, [s + "t"]:22, [s + "k"]:12});

/* 一條軌道：[[幾毫秒, 值, 撞], …]。中間不停的地方一路滑過去（斜率接得上），折返的地方才慢下來，所以三個軸合起來走的是弧線。
   撞＝1：加速撞上去、當場停住（拍桌、放牌）；一般的到了會慢慢煞住 */
class Track {
  constructor(v0, s0, keys, q){
    const T = [0], X = [v0], F = [0]; for(const [t, v, hit] of keys){ const at = t * q; if(at <= T[T.length - 1] + 1){ X[X.length - 1] = v; continue; } T.push(at); X.push(v); F.push(hit || 0); }
    const n = T.length, D = []; for(let i = 0; i < n - 1; i++) D.push((X[i + 1] - X[i]) / (T[i + 1] - T[i]));
    this.t = T; this.v = X; this.i = 0; this.a = []; this.b = [];
    for(let i = 0; i < n; i++){ let m = 0; if(!i) m = n > 1 ? clamp(s0, -1.6 / T[1], 1.6 / T[1]) : 0; else if(i < n - 1 && D[i - 1] * D[i] > 0) m = 2 * D[i - 1] * D[i] / (D[i - 1] + D[i]); this.a.push(F[i] ? D[i - 1] * 2.2 : m); this.b.push(F[i] ? 0 : m); }
  }
  at(x){
    const {t, v, a, b} = this, n = t.length - 1; if(x >= t[n]) return v[n]; if(x <= 0) return v[0]; if(x < t[this.i]) this.i = 0; while(x >= t[this.i + 1]) this.i++;
    const i = this.i, h = t[i + 1] - t[i], u = (x - t[i]) / h, w = 1 - u; return v[i] * (1 + 2 * u) * w * w + b[i] * h * u * w * w + v[i + 1] * u * u * (3 - 2 * u) - a[i + 1] * h * u * u * w;
  }
}
/* 用名字算固定的小差異：同一個人每次都一樣，三個人不會一樣 */
const dice = id => { let h = 2166136261; for(const c of id) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return n => { let x = h ^ Math.imul(n + 1, 0x9E3779B1); x = Math.imul(x ^ x >>> 15, 0x85EBCA6B); x = Math.imul(x ^ x >>> 13, 0xC2B2AE35); return ((x ^ x >>> 16) >>> 0) / 4294967296; }; };

export async function actor(id, o){
  o = o || {}; const g = await model(id); if(!g) return null; const body = clone(g.scene), root = new THREE.Group(), B = {}, rest = {}, mats = dress(g, body);
  let mesh = null; body.traverse(n => { if(n.isBone) B[n.name] = n; if(n.isSkinnedMesh) mesh = mesh || n; if(n.isMesh){ n.frustumCulled = false; n.castShadow = !!o.shadow; n.receiveShadow = false; } });
  body.updateMatrixWorld(true);
  /* 身高有兩種量法。新做的模型：頭在做的時候就放大到 HEAD 那麼大了，脖子照著放大後的下巴接，所以不能再拿「從腳到頭頂」去除，頭大一圈身體就會縮一圈。
     那種模型把頭還沒放大時站直多高寫在自己的檔裡（scene 的 extras.tall，用模型自己的單位），照它算。沒寫的是舊模型，照原本的量法 */
  const made = body.userData.tall || 0, box = new THREE.Box3().setFromObject(body), k = (o.tall || TALL) / (made || box.max.y - box.min.y); body.scale.multiplyScalar(k); body.updateMatrixWorld(true);
  for(const n in B){ const b = B[n]; rest[n] = {p:b.getWorldPosition(V()), q:b.getWorldQuaternion(Q()), l:b.position.clone()}; }
  /* 頭那根骨頭到最高點（含頭髮、帽子）有多高：每一位不一樣，大頭公仔差很多，要量不能猜 */
  let skull = box.max.y * k - rest.Head.p.y;
  /* 每一位的頭佔全身的比例要一樣：畫圖時有人頭大有人頭小，坐在同一桌就不像同一套。太小的放大到 HEAD，太大的不動。
     ⚠️ 只轉大頭骨、脖子不會跟著變粗，下巴底下就剩一截細的，所以新模型自己放大好了，這裡是 1 */
  const grow = made ? 1 : clamp(HEAD * (o.tall || TALL) / skull, 1, 1.4); B.Head.scale.multiplyScalar(grow); const share = skull / (o.tall || TALL); skull *= grow;
  const up = ["Spine", "Chest", "UpperChest"].filter(n => B[n]), P = n => rest[n].p, len = (a, b) => P(a).distanceTo(P(b));
  /* 坐著：屁股移到原點，往上抬一點（大腿有厚度） */
  const seat = P("LeftUpperLeg").clone().add(P("RightUpperLeg")).multiplyScalar(.5), thick = .34 * k0(); function k0(){ return (o.tall || TALL) / 5.6; }
  root.add(body); body.position.sub(seat).add(V(0, thick, 0)); body.updateMatrixWorld(true);
  const S = {}; for(const s of ["Left", "Right"]) S[s] = {a:len(s + "UpperArm", s + "LowerArm"), b:len(s + "LowerArm", s + "Hand"), sg:s === "Left" ? 1 : -1};

  /* 手腕到指尖有多長：每個人不一樣，直接從模型量（跟著手那幾根骨頭動的點裡，離手腕最遠的） */
  const palm = {}, skin = {}, shift = V(0, thick, 0).sub(seat); { const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, bs = mesh.skeleton.bones, v = V();
    for(const s of ["Left", "Right"]){ const in_ = new Set(); B[s + "Hand"].traverse(b => in_.add(bs.indexOf(b))); const w = P(s + "Hand").clone().add(shift); let m = 0; const l = []; root.updateMatrixWorld(true); for(let i = 0; i < si.count; i++) if(sw.getX(i) > .5 && in_.has(si.getX(i))){ mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); l.push(i); m = Math.max(m, v.distanceTo(w)); } palm[s] = clamp(m, .2, .75); const st = Math.max(1, Math.floor(l.length / 140)); skin[s] = l.filter((_, i) => i % st === 0); } }

  /* ---- 骨架表 ----
     每根骨頭記兩個東西：D＝從原本的樣子轉了多少（root 座標）、X＝現在在哪。從骨盆往外算，不去讀 three 的世界矩陣：
     以前每擺一根就往上走一次、往下更新一次，一個人一格要跑幾百次矩陣 */
  const J = {}, joint = n => { const b = B[n]; if(!b) return null; let p = b.parent; while(p && !(p.isBone && J[p.name])) p = p.parent; const top = p ? J[p.name] : null, j = {b, n, top, p:P(n).clone().add(shift), inv:b.parent.getWorldQuaternion(Q()).invert(), r:rest[n].q, l:rest[n].l, D:Q(), X:V()}; j.arm = top ? j.p.clone().sub(top.p) : j.p; return J[n] = j; };
  const tq = Q(), t1 = V(), t2 = V(), t3 = V(), F = V(0, 0, 1);
  const locate = j => { if(j.top) j.X.copy(j.arm).applyQuaternion(j.top.D).add(j.top.X); return j; };
  const set = j => { locate(j); j.b.quaternion.copy(j.inv); if(j.top) j.b.quaternion.multiply(tq.copy(j.top.D).invert()); j.b.quaternion.multiply(j.D).multiply(j.r); };
  const e = new THREE.Euler(), spin = (q, x, y, z) => q.setFromEuler(e.set(x * deg, y * deg, z * deg, "YXZ"));
  const hips = joint("Hips"), hipIn = new THREE.Matrix3().setFromMatrix4(B.Hips.parent.matrixWorld).invert(), spine = up.map(joint), neck = joint("Neck"), head = joint("Head");
  for(const s of ["Left", "Right"]){
    const o = S[s], sg = o.sg; for(const [k, n] of [["sh", "Shoulder"], ["ua", "UpperArm"], ["la", "LowerArm"], ["ha", "Hand"], ["ul", "UpperLeg"], ["ll", "LowerLeg"], ["ft", "Foot"]]) o[k] = joint(s + n);
    o.u0 = o.la.p.clone().sub(o.ua.p).normalize(); o.v0 = o.ha.p.clone().sub(o.la.p).normalize();
    const frame = (d, h) => { const x = V().crossVectors(h, d).normalize(); return new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(x, V().crossVectors(d, x), d)).invert(); };
    /* 手肘彎的那一根軸：手垂著的時候小臂往前折 */
    const h0 = V().crossVectors(o.u0, F).normalize(); o.uf = frame(o.u0, h0); o.vf = frame(o.v0, h0);
    /* 手指：每隻手底下有幾串沒取名的骨頭（有人兩串：拇指和其他四指黏一起；有人五串），名字和編號每位不同，照位置認。
       拇指＝根部最靠手腕、又往旁邊岔出去的那一串 */
    const w = o.ha.p, ch = o.ha.b.children.filter(b => b.isBone).map(b => { const l = []; for(let x = b; x && x.isBone; x = x.children.find(y => y.isBone)) l.push(joint(x.name)); const r = l[0].p.clone().sub(w), t = l[l.length - 1].p.clone().sub(w); return {l, r, t, k:t.z / (t.length() || 1) - r.length() / (o.tall || TALL) * 10}; }).sort((x, y) => y.k - x.k);
    o.thumb = ch.length > 1 ? ch[0] : null; o.fingers = ch.slice(ch.length > 1 ? 1 : 0);
    /* 手掌的方向：f0 指尖、n0 掌心。hf 把「原本垂著的手」換成「指尖朝前、掌心朝下」 */
    const f0 = V(); for(const c of o.fingers) f0.add(c.r.clone().normalize()).add(c.t.clone().normalize()); if(!f0.lengthSq()) f0.copy(o.v0); f0.normalize();
    const l0 = o.fingers.length > 2 ? o.fingers[0].r.clone().sub(o.fingers[o.fingers.length - 1].r) : V(0, 0, 1); l0.addScaledVector(f0, -l0.dot(f0)).normalize(); const n0 = V().crossVectors(f0, l0).multiplyScalar(sg).normalize();
    o.hf = new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(V().crossVectors(n0.clone().negate(), f0), n0.clone().negate(), f0)).invert(); o.bend = V().crossVectors(f0, n0).normalize();
    /* 手掌多厚：手心那一面離手腕多遠（拇指會翹出去，取九成那一點）。蓋著牌、撐著桌子都差這一段 */
    { const l = skin[s].map(i => mesh.getVertexPosition(i, t1).applyMatrix4(mesh.matrixWorld).sub(w).dot(n0)).sort((x, y) => x - y); o.thick = clamp(l[Math.floor(l.length * .9)], .03, .2); }
    if(o.thumb){ const d = o.thumb.t.clone().sub(o.thumb.r).normalize(); o.close = V().crossVectors(d, n0).normalize();
      /* 握拳時拇指要橫過來壓在四指外面。只往掌心彎，彎完是直直指出去的，舉拳看起來像拿拇指比自己 */
      const ac = o.thumb.r.clone().addScaledVector(f0, -o.thumb.r.dot(f0)); ac.addScaledVector(n0, -ac.dot(n0)).normalize().negate();
      o.tuck = [[.78, .58, .10], [.42, .34, .84], [.10, -.12, .98]].map(([a, b, c]) => new THREE.Quaternion().setFromUnitVectors(d, V().addScaledVector(f0, a).addScaledVector(n0, b).addScaledVector(ac, c).normalize())); }
    o.tw = [1, 2, 3].map(k => B[s + "LowerArmTwist" + k]); if(o.tw.some(b => !b)) o.tw = null; o.ax = o.ha.l.clone().normalize(); o.H = Q(); o.Hv = V(); o.twist = 0; o.T = V(); o.off = V(); o.offv = V(); o.last = V(); o.v = V(); o.len = palm[s];
  }
  /* 下巴在哪（頭骨的座標）：手托著的時候要貼著它走。大頭公仔的下巴位置差很多，從模型量：臉的正面、頭骨往上一點的範圍裡最低的那一圈 */
  const chin = V(0, 0, 0); { const g = mesh.geometry, si = g.attributes.skinIndex, sw = g.attributes.skinWeight, hi = mesh.skeleton.bones.indexOf(B.Head), v = V(); let zf = -9, n = 0; root.updateMatrixWorld(true); const pts = [];
    for(let i = 0; i < si.count; i += 3) if(sw.getX(i) > .6 && si.getX(i) === hi){ mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld).sub(head.p); if(Math.abs(v.x) < .28 && v.y < 1.1){ pts.push(v.x, v.y, v.z); zf = Math.max(zf, v.z); } }
    let lo = 9; for(let i = 0; i < pts.length; i += 3) if(pts[i + 2] > zf * .62) lo = Math.min(lo, pts[i + 1]); for(let i = 0; i < pts.length; i += 3) if(pts[i + 2] > zf * .62 && pts[i + 1] < lo + .12){ chin.z += pts[i + 2]; n++; } chin.set(0, n ? lo : .1, n ? chin.z / n : .5); }

  const cur = {...REST}, vel = {}, dir = dice(id), A = {root, body, id, B, cur, seated:true, acting:"", kind:id, share, desk:DESK, chin, len:palm, thick:{Left:S.Left.thick, Right:S.Right.thick}}; for(const n of KEYS) vel[n] = 0;
  /* 每個人自己的節奏：q 快慢（大的慢）、m 幅度、其他是慣用哪一種 */
  const me = A.me = {q:.92 + dir(1) * .2, m:.88 + dir(2) * .28, air:3300 + dir(3) * 1400, ph:dir(4) * 6.28, rest:Math.floor(dir(5) * 4), think:Math.floor(dir(6) * 3), hu:Math.floor(dir(7) * 3), lose:Math.floor(dir(8) * 3), idle:Math.floor(dir(9) * 4), side:dir(10) < .5 ? -1 : 1};
  /* 先往上更新父層，再往下整串更新。兩支都要：updateWorldMatrix 不會更新骨架的底（bindMatrixInverse），updateMatrixWorld 不管父層。
     只叫一支，人剛放進場景那一刻量出來的頭頂就是錯的，鏡頭不是切到頭就是退太遠 */
  const settle = () => { root.updateWorldMatrix(true, false); root.updateMatrixWorld(true); };

  /* ---- 身體 ---- */
  const top = Q(), trunk = (p, write) => {
    /* 傾得越多越是從屁股折下去，不是只彎背 */
    const f0 = .25 + ramp(12, 34, p.lean) * .25; spin(hips.D, p.lean * f0, p.turn * .2, p.side * .3); hips.X.copy(hips.p); hips.X.y += p.rise; hips.X.z += p.push;
    if(write){ hips.b.position.copy(hips.l).add(t1.set(0, p.rise, p.push).applyMatrix3(hipIn)); set(hips); }
    for(let i = 0; i < spine.length; i++){ const f = (i + 1) / spine.length; spin(spine[i].D, p.lean * (f0 + (1 - f0) * f), p.turn * (.2 + .8 * f), p.side * (.3 + .7 * f)); write ? set(spine[i]) : locate(spine[i]); }
    spin(top, p.lean, p.turn, p.side);
  };
  /* 手腕要到 T，身體得傾多少、轉多少。搆得到就不動；搆不到先傾先轉，再不夠屁股往前坐。回傳的是「比平常多多少」 */
  /* 往前搆的時候，頭會湊到自己的牌上面、甚至伸到牌的前面。鏡頭從上面斜著看，往前就是往下，下巴像擱在牌上、整個人趴著（對面那位坐得低，最明顯）。
     跟真人一樣順勢把屁股抬起來。從鏡頭看過去，牌的上緣是一條斜線（see＝往前一步要高多少），下巴要在那條線上面 CLEAR。
     左右兩家鏡頭從側面看，沒有誰擋誰，只要別埋進牌裡。回傳還差多少；平常坐著就差的不算 */
  const CLEAR = .5, jaw = V(), eye = V(); let see = null;
  const sight = () => { const w = A.wall; see = null; if(!w.eye) return; root.worldToLocal(eye.copy(w.eye)); const f = w.n.dot(eye) - w.d; if(f > Math.hypot(eye.x - w.n.x * (f + w.d), eye.z - w.n.z * (f + w.d))) see = (eye.y - w.top) / f; };
  const duck = p => {
    if(neck){ spin(neck.D, p.lean * .4 + A.base.nod * .4, p.turn, 0); locate(neck); } spin(head.D, A.base.nod + 15 * ramp(6, 24, p.lean - A.base.lean) /* 搆牌的時候眼睛跟著手，會再低頭十幾度 */, p.turn + A.base.look, 0); locate(head);
    jaw.copy(chin).applyQuaternion(head.D).add(head.X); const w = A.wall, x = w.n.dot(jaw) - w.d; return w.top + (see === null ? ramp(-1.2, -.1, x) : CLEAR + x * see) - jaw.y;
  };
  const need = {}; A.body = (s, T, k) => {
    const o = S[s], b = A.base, R = (o.a + o.b) * (k || .97); Object.assign(need, {lean:b.lean, side:b.side, turn:b.turn, rise:0, push:0});
    let sit = 0; if(A.wall){ sight(); trunk(need); sit = Math.max(0, duck(need)); }
    for(let i = 0; i < 7; i++){
      trunk(need); if(A.wall){ need.rise = clamp(need.rise + duck(need) - sit, 0, 1.1); trunk(need); } o.sh.D.copy(top); locate(o.sh); locate(o.ua); t1.subVectors(T, o.ua.X); const E = t1.length() - R; if(E < .01) break; const h = Math.hypot(t1.x, t1.z) || 1, fx = t1.x / h, fz = t1.z / h, u = E / 1.5 / deg * .7;
      need.lean = Math.min(33, need.lean + u * Math.max(0, fz)); need.side = clamp(need.side - u * fx * .8, -17, 17); need.turn = clamp(need.turn - o.sg * u * fz * .35 + u * fx * .3, b.turn - 20, b.turn + 20); need.push = clamp((need.lean - 15) / 18, 0, 1) * .3;
    }
    trunk(need); o.sh.D.copy(top); locate(o.sh); locate(o.ua);
    return {lean:need.lean - b.lean, side:need.side - b.side, turn:need.turn - b.turn, push:need.push, rise:need.rise, miss:Math.max(0, T.distanceTo(o.ua.X) - (o.a + o.b) * 1.08), sh:o.ua.X.clone()};
  };

  /* 身體擺成這樣（比平常多幾度）的話，頭頂會在哪（root 座標） */
  A.crown = p => { Object.assign(need, {lean:A.base.lean + (p.lean || 0), side:A.base.side, turn:A.base.turn, rise:p.rise || 0, push:p.push || 0}); trunk(need); if(neck){ spin(neck.D, need.lean * .4 + A.base.nod * .4, need.turn, 0); locate(neck); } spin(head.D, A.base.nod + (p.nod || 0), need.turn + A.base.look, 0); locate(head); return V(0, skull, 0).applyQuaternion(head.D).add(head.X); };

  /* ---- 手 ---- */
  /* 手掌平常順著手臂的方向；轉七成五，剩下的留給手腕 */
  A.yaw = (s, x, z) => Math.atan2(x - S[s].sg * .5, Math.max(.45, z)) * .75;
  const aimHand = (s, c, q) => q.setFromEuler(e.set(cur[c + "p"] * deg, A.yaw(s, S[s].T.x, S[s].T.z) - S[s].sg * cur[c + "w"] * deg, -S[s].sg * cur[c + "r"] * deg, "YXZ"));
  /* 面前立著自己的牌、底下是桌面：手伸過去的時候往上讓。越靠近讓越多，連續的，不會到某一條線突然跳起來。
     f＝1 是動作自己說「這一段本來就要碰到牌」（抽牌、放牌），就不讓 */
  const pa = [0, 0, 0, 0], pb = [0, 0, 0, 0], pn = V();
  /* 手心那一側的四個點：掌根、指根、指節、指尖。手指彎著的時候指尖比手掌低，只看手掌會以為過得去，手指就從牌裡、桌面穿出來。
     pa＝沿著手掌方向多遠，pb＝往手心那一側多深，pn＝手心朝哪。回傳這隻手最低的地方；手側過來的時候最低的是小指那一邊，照手有多斜再扣 */
  const under = (o, T, f, c) => {
    pn.set(0, -1, 0).applyQuaternion(o.H); const cv = Math.max(0, cur[c + "c"]) * deg, c1 = Math.cos(58 * cv), c2 = Math.cos(136 * cv), c3 = Math.cos(188 * cv), s1 = Math.sin(58 * cv), s2 = Math.sin(136 * cv), s3 = Math.sin(188 * cv), side = o.len * .4 * Math.abs(o.H.x * o.H.y + o.H.w * o.H.z); let y = 99;
    for(let i = 0; i < 4; i++){ pa[i] = o.len * (i ? .47 + (i > 1 ? .24 * c1 : 0) + (i > 2 ? .17 * c2 + .12 * c3 : 0) : .12); pb[i] = i < 2 ? o.thick : o.thick * .6 + o.len * (.24 * s1 + (i > 2 ? .17 * s2 + .12 * s3 : 0)); y = Math.min(y, T.y + f.y * pa[i] + pn.y * pb[i] - side); }
    return y;
  };
  const keep = (o, T, f, c) => {
    const low = under(o, T, f, c), w = A.wall;
    /* 桌面。o.gap＝平常擱著的時候，算出來的比真的皮高多少（每個人的手厚薄不一樣，rest_ 量的） */
    if(A.edge0 !== undefined && T.z > A.edge0 - .3){ const y = Math.min(T.y - .06, T.y + f.y * o.len * .8 - .06, o.gap === undefined ? 99 : low - o.gap); if(y < A.desk) T.y += (A.desk - y) * ramp(A.edge0 - .3, A.edge0, T.z); }
    const on = 1 - cur[c + "f"]; if(!w || on < .01) return; const z = w.n.dot(T), fz = w.n.dot(f), nz = w.n.dot(pn); let up_ = 0;
    for(let i = 0; i < 4; i++){ const zi = z + fz * pa[i] + nz * pb[i]; up_ = Math.max(up_, (w.top + .05 - T.y - f.y * pa[i] - pn.y * pb[i]) * ramp(w.d - .12, w.d + .03, zi) * (1 - ramp(w.d + .36, w.d + .60, zi))); }
    T.y += up_ * on;
  };
  /* 手掌往下 p 度、手指彎 c 的時候，指尖比手腕低多少（手指大約是手長的一半，分三節彎） */
  A.drop = (s, p, c) => S[s].len * (.47 * Math.sin(p * deg) + .24 * Math.sin((p + 58 * c) * deg) + .17 * Math.sin((p + 136 * c) * deg) + .12 * Math.sin(Math.min(150, p + 188 * c) * deg));
  const u = V(), v = V(), pole = V(), hinge = V(), dh = V(), basis = new THREE.Matrix4(), fr = (q, d, h) => { t1.crossVectors(h, d).normalize(); t2.crossVectors(d, t1); return q.setFromRotationMatrix(basis.makeBasis(t1, t2, d)); }, qa = Q(), qb = Q(), qh = Q();
  const arm = (s, c) => {
    const o = S[s], {a, b, sg, T, sh, ua, la, ha} = o, hv = t3.copy(F).applyQuaternion(o.H);
    T.set(cur[c + "x"], cur[c + "y"], cur[c + "z"]); if(cur[c + "h"] > .001){ t1.copy(o.cup || chin).applyQuaternion(head.D).add(head.X); T.lerp(t1, cur[c + "h"]); } keep(o, T, hv, c);
    /* 肩膀先跟著身體，手伸得遠就往前送、舉得高就往上提 */
    sh.D.copy(top); locate(sh); locate(ua); const q0 = T.distanceTo(ua.X) / (a + b), far = ramp(.72, 1.1, q0), hi = ramp(0, 1.3, T.y - ua.X.y);
    sh.D.multiply(spin(qa, 0, -sg * far * 15, sg * (cur.shrug * 13 + hi * 14))); set(sh); locate(ua);
    dh.subVectors(T, ua.X); const L0 = dh.length(), max = a + b, q = Math.max(L0, Math.abs(a - b) + .12) / max; dh.multiplyScalar(1 / (L0 || 1));
    /* 手臂快打直的時候慢慢收，不要「喀」一聲鎖死；還差一截就把手臂拉長一點（最多兩成）。桌子和牌是照看得清楚放大的，照真的比例誰都搆不到 */
    const ex = q < .9 ? q : .9 + .085 * (1 - Math.exp(-(q - .9) / .085)), st = 1 + .2 * (1 - Math.exp(-(q / ex - 1) / .2)), L = ex * st * max, A1 = a * st, B1 = b * st; o.st = st;
    const cs = clamp((A1 * A1 + L * L - B1 * B1) / (2 * A1 * L), -1, 1), sn = Math.sqrt(1 - cs * cs);
    /* 手肘朝哪：以「手往正前方伸、手肘朝下略往外」為準，手往別處伸就整組轉過去。以前拿固定的方向去投影，手一舉高就翻面 */
    const phi = (28 + cur[c + "o"] * 50) * deg; pole.set(sg * Math.sin(phi), -Math.cos(phi), 0).applyQuaternion(qa.setFromUnitVectors(F, dh)); hinge.crossVectors(pole, dh).normalize();
    u.copy(dh).multiplyScalar(cs).addScaledVector(pole, sn); v.copy(dh).multiplyScalar(L).addScaledVector(u, -A1).normalize();
    /* 大臂：一半照手肘彎的方向扭、一半只管指過去。全扭，肩膀的布會絞在一起；都不扭，手肘會從側面折 */
    t1.copy(o.u0).applyQuaternion(sh.D); qa.setFromUnitVectors(t1, u).multiply(sh.D); fr(qb, u, hinge).multiply(o.uf); ua.D.slerpQuaternions(qa, qb, .55); set(ua);
    fr(la.D, v, hinge).multiply(o.vf); ha.D.copy(o.H).multiply(o.hf);
    /* 手掌翻面的那一扭（tw，接著上一格算，才不會突然轉一圈）。小臂裡有三節專門管扭的骨頭（LeftLowerArmTwist1～3）：手肘不扭，沿路慢慢轉，到手腕剛好轉完。
       扭超過 200 度就改走另一邊：手的方向一樣，小臂的皮卻會皺成一團；不設在 180，免得手剛好停在正反面交界的時候兩邊跳來跳去。
       沒有這三節的模型：整條小臂分一半去，剩下的擠在手腕 */
    qa.copy(la.D).invert().premultiply(ha.D); let tw = 2 * Math.atan2(qa.x * v.x + qa.y * v.y + qa.z * v.z, qa.w); tw -= Math.round((tw - o.twist) / (2 * Math.PI)) * 2 * Math.PI;
    if(o.tw){ if(Math.abs(tw) > 3.5) tw -= Math.sign(tw) * 2 * Math.PI; o.twist = tw; } else { o.twist = tw = clamp(tw, -2.9, 2.9); la.D.premultiply(qa.setFromAxisAngle(v, tw * .55)); }
    la.arm.copy(la.p).sub(ua.p).multiplyScalar(st); la.b.position.copy(la.l).multiplyScalar(st); set(la); ha.arm.copy(ha.p).sub(la.p).multiplyScalar(st); ha.b.position.copy(ha.l).multiplyScalar(st); set(ha);
    if(o.tw) o.tw.forEach((n, i) => { const k = (i + 1) / 3; n.quaternion.setFromAxisAngle(o.ax, tw * k); n.position.copy(ha.b.position).multiplyScalar(k); });      /* 手臂拉長的時候這三節跟著攤開，皮才不會只在手腕那裡被扯長 */
    /* 手指。五根的，小指彎得比食指多；敲桌面是一根接一根，黏在一起的就整片輕輕點 */
    const cu = cur[c + "c"], tap = cur[c + "k"]; for(let i = 0; i < o.fingers.length; i++){ const n = o.fingers.length, l = o.fingers[i].l, w = n > 2 ? .88 + i * .08 : 1, lift = tap > .01 ? tap * Math.max(0, Math.sin(now * .0125 - i * .75)) : 0, g = cu * w; for(let k = 0; k < l.length; k++){ l[k].D.copy(l[k].top.D).multiply(qa.setFromAxisAngle(o.bend, (g * BEND[k] - (k ? 0 : lift * 42)) * deg)); set(l[k]); } }
    if(o.thumb){ const g = cur[c + "t"], l = o.thumb.l, r = ramp(.6, 1, g); for(let k = 0; k < l.length; k++){ l[k].D.copy(l[k].top.D).multiply(qa.setFromAxisAngle(o.close, g * THUMB[k] * deg)); if(r) l[k].D.slerp(qa.copy(ha.D).multiply(o.tuck[k]), r); set(l[k]); } }
  };
  const legs = () => { for(const s of ["Left", "Right"]){ const o = S[s], g = o.sg; if(!o.leg) o.leg = [[o.ul, V(g * .16, -.10, 1), o.ll], [o.ll, V(g * .03, -1, .06), o.ft]].map(([j, d, k]) => k ? [j, new THREE.Quaternion().setFromUnitVectors(k.p.clone().sub(j.p).normalize(), d.normalize())] : null).filter(Boolean); for(const [j, q] of o.leg){ j.D.copy(q); set(j); } if(o.ft){ o.ft.D.identity(); set(o.ft); } } };
  const pose = () => {
    trunk(cur, true);
    if(neck){ spin(neck.D, cur.lean * .4 + cur.nod * .4, cur.turn + cur.look * .4, cur.side * .5 + cur.tilt * .4); set(neck); }
    spin(head.D, cur.nod, cur.turn + cur.look, cur.tilt); set(head); legs(); arm("Left", "l"); arm("Right", "r");
  };
  A.v = p => p.isVector3 ? p : V(p[0], p[1], p[2]); A.v2 = p => [p.x, p.y, p.z];
  A.hand = (s, out) => (out || V()).copy(S[s].ha.X);                 /* root 座標 */
  A.palm = s => S[s].H; A.speed = s => S[s].v; A.at = n => J[n] && J[n].X;
  A.reach = () => (S.Right.a + S.Right.b);
  A.headTop = () => head.X.y + skull; A.jaw = () => chin.clone().applyQuaternion(head.D).add(head.X);      /* 下巴現在在哪（root 座標） */
  /* 從這個鏡頭看過去，他身上畫面最高的那一點（世界座標）。頭會仰、會前傾，用算的一定差一截，直接問模型。量的是平常坐著的樣子，不含呼吸 */
  A.settle = settle;
  A.peak = cam => { const keepNow = {...cur}; if(!A.acting){ Object.assign(cur, A.base); } pose(); settle(); cam.updateMatrixWorld(); const v = V(), best = V(); let top = -9; for(let i = 0; i < mesh.geometry.attributes.position.count; i += 7){ mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld); const y = t1.copy(v).project(cam).y; if(y > top){ top = y; best.copy(v); } } Object.assign(cur, keepNow); pose(); settle(); return best; };

  /* ---- 位置：桌面多高、桌沿在哪、手平常放哪 ---- */
  A.edge = x => { const m = root.matrixWorld.elements, k = Math.hypot(m[0], m[1], m[2]) || 1; for(let z = .2; z < 3; z += .02){ const X = m[12] + m[0] * x + m[8] * z, Z = m[14] + m[2] * x + m[10] * z; if(Math.max(Math.abs(X), Math.abs(Z)) < RIM) return z; } void k; return 1; };
  A.place = () => {
    root.updateWorldMatrix(true, false); const m = root.matrixWorld.elements, k = Math.hypot(m[4], m[5], m[6]) || 1, on = Math.abs(m[13]) > .2 && Math.max(Math.abs(m[12]), Math.abs(m[14])) > 5; A.desk = on ? -m[13] / k : DESK; A.size = k; A.edge0 = on ? A.edge(0) : 1; const y = A.desk + .13, out = {};
    /* 四種擺法：兩手靠攏、分開、一前一後、右手搭近一點。指尖不能碰到自己那排牌 */
    const [lx, lz, lw, rx, rz, rw] = [[.30, .08, 46, .32, .02, 44], [.56, .06, 20, .54, .08, 22], [.18, .02, 58, .50, .14, 26], [.48, .02, 38, .40, .16, 14]][me.rest];
    for(const [c, s, x, z, w] of [["l", "Left", lx, lz, lw], ["r", "Right", -rx, rz, rw]]){ let zz = (on ? A.edge(x) : 1) + z; const len = S[s].len, sg = S[s].sg; for(let i = 0; i < 12 && A.wall; i++){ const a = A.yaw(s, x, zz) - sg * w * deg; if(A.wall.n.x * (x + Math.sin(a) * len) + A.wall.n.z * (zz + Math.cos(a) * len) < A.wall.d - .14) break; zz -= .04; } Object.assign(out, {[c + "x"]:x, [c + "y"]:y, [c + "z"]:zz, [c + "w"]:w, [c + "p"]:4, [c + "r"]:6, [c + "c"]:.07 + dir(11) * .09, [c + "o"]:.15}); } A.on = on;
    return out;
  };
  /* 手剛好擱在桌面上、指尖不碰到牌：每個人的手大小厚薄差很多，直接拿他的手去量，差多少就挪多少 */
  const rest_ = p => { if(!A.on) return; const v = V(); S.Left.gap = S.Right.gap = undefined; for(let n = 0; n < 2; n++){ pose(); settle(); for(const [c, s] of [["l", "Left"], ["r", "Right"]]){ if(p && c + "y" in p) continue; let lo = 9, hit = -9; for(const i of skin[s]){ root.worldToLocal(mesh.getVertexPosition(i, v).applyMatrix4(mesh.matrixWorld)); if(v.z > A.edge0 - .02) lo = Math.min(lo, v.y); if(A.wall && v.y < A.wall.top + .05) hit = Math.max(hit, A.wall.n.dot(v)); } if(lo < 9) A.base[c + "y"] += clamp(A.desk + .02 - lo, -.12, .3); if(A.wall && hit > A.wall.d - .06) A.base[c + "z"] -= Math.min(.3, hit - A.wall.d + .06); } Object.assign(cur, A.base); jump(); } pose(); for(const [c, s] of [["l", "Left"], ["r", "Right"]]) S[s].gap = under(S[s], S[s].T, v.copy(F).applyQuaternion(S[s].H), c) - A.desk - .015; };

  /* ---- 時間 ---- */
  const was = {}; let trk = {}, now = dir(12) * 5000, t0 = 0, span = 0, evs = [], done = null, stop = null, chase = null, dirty = true, quiet = 0; const sway = {side:0, turn:0, lean:0, at:0, s:0, t:0, l:0, sv:0, tv:0, lv:0};
  const gaze = {p:V(), w:0, v:0, to:0, until:0};
  A.base = {...REST}; A.gap = 0; A.breathe = !matchMedia("(prefers-reduced-motion:reduce)").matches; A.now = () => now;
  /* 臨界阻尼彈簧，直接套公式解：隔多久算一次都不會炸，分頁切回來也不會飛走 */
  const pull = (x, w, to, om, dt) => { const s = dt / 1000, E = Math.exp(-om * s), d = x - to, k = w + om * d; out2[0] = to + (d + k * s) * E; out2[1] = (w - om * k * s) * E; }, out2 = [0, 0];
  /* 手掌的方向也走彈簧（用轉軸×角度當距離）：小臂先到、手掌慢半拍跟上，就是手腕在帶 */
  const rv = V(), rk = V(), dq = Q(), swing = (o, to, om, dt) => { const s = dt / 1000; dq.copy(to).invert().premultiply(o.H); if(dq.w < 0) dq.set(-dq.x, -dq.y, -dq.z, -dq.w); const an = 2 * Math.acos(clamp(dq.w, -1, 1)), si = Math.sqrt(Math.max(1e-12, 1 - dq.w * dq.w)); rv.set(dq.x, dq.y, dq.z).multiplyScalar(an / si); const E = Math.exp(-om * s); rk.copy(o.Hv).addScaledVector(rv, om); rv.addScaledVector(rk, s).multiplyScalar(E); o.Hv.addScaledVector(rk, -om * s).multiplyScalar(E); const g = rv.length(); if(g > 1e-6) o.H.setFromAxisAngle(rv.multiplyScalar(1 / g), g).multiply(to); else o.H.copy(to); };
  const finish = cut => { if(stop){ const f = stop; stop = null; f(cut); } if(done){ const f = done; done = null; f(cut); } };
  /* 開始一段動作。clip＝{T 總長, b:{身體和頭：比平常多多少}, L／R:{手：絕對位置}, e:[[毫秒, 做什麼]], end 收尾}。沒寫到的部位慢慢回平常 */
  A.play = (name, clip) => {
    finish(true); A.acting = name; const q = clip.q || me.q; t0 = now; span = clip.T * q; const T = clip.T; trk = {};
    const lay = (key, list, add) => { const l = list.map(([t, x, h]) => [t, add + x, h]), end = l[l.length - 1]; if(end[0] < T) l.push([T, A.base[key]]); trk[key] = new Track(cur[key], OM[key] ? 0 : vel[key], l, q); };
    for(const k in clip.b || {}) lay(k, clip.b[k], A.base[k]); for(const [c, h] of [["l", clip.L], ["r", clip.R]]) for(const k in HAND) if(h && h[k]) lay(c + k, h[k], 0);
    for(const k of KEYS) if(!trk[k] && !OM[k] && Math.abs(cur[k] - A.base[k]) > .002) trk[k] = new Track(cur[k], vel[k], [[Math.min(T, 460), A.base[k]]], q);
    for(const s of ["Left", "Right"]){ S[s].off.set(0, 0, 0); S[s].offv.set(0, 0, 0); } chase = null; evs = (clip.e || []).map(([t, f]) => [t * q, f]).sort((x, y) => x[0] - y[0]); stop = clip.end || null; dirty = true; return new Promise(r => { done = r; });
  };
  /* 舊寫法（一串 [毫秒, 姿勢, 曲線, 做什麼]）照收：抓位那幾個動作是這樣寫的。頭和轉身是「在平常的方向上再加」 */
  const old = list => { let t = 0; const c = {T:0, e:[], b:{}, L:{}, R:{}}, all = new Set(list.flatMap(x => Object.keys(x[1]))); for(const [ms, p, , fn] of list){ t += ms; for(const k of all){ const v = k in p ? TURN.includes(k) ? p[k] - REST[k] : OM[k] && !HAND_[k] ? p[k] - A.base[k] : p[k] : HAND_[k] ? A.base[k] : 0, box = HAND_[k] ? c[HAND_[k]] : c.b, key = HAND_[k] ? k[1] : k; (box[key] = box[key] || []).push([t, v]); } if(fn) c.e.push([t, fn]); } c.T = t; return c; }, HAND_ = {}; for(const k in HAND){ HAND_["l" + k] = "L"; HAND_["r" + k] = "R"; }
  /* 先把上一個動作收掉，再算這一個：算的時候就會去拿牌，倒過來會被上一個的收尾放掉 */
  A.go = (name, x) => { finish(true); const f = ACTS[name] || ACTS.idle, c = f(A, x || {}); return A.play(name, Array.isArray(c) ? old(c) : c); };
  /* 看著一個點（root 座標）。低頭最多比平常多二十七度：鏡頭在高處，再低就只剩頭頂和帽子。左右最多離平常三十度：左右兩家平常臉就朝你，照實轉去看自己右手邊會只剩後腦勺。眼睛是畫上去的，只能用頭轉；k＝轉幾成，鏡頭在你這裡，不要整張臉都轉走 */
  A.eye = (p, k, ms) => { if(!p){ gaze.to = 0; return; } gaze.p.copy(p); gaze.to = k === undefined ? .6 : k; gaze.until = now + (ms || 700); };
  /* 手跟著一個會動的點：給 root 座標的函式，回 null 就放手 */
  A.chase = (s, f, ms) => { chase = f ? {o:S[s], c:s === "Left" ? "l" : "r", f, until:now + (ms || 600)} : null; dirty = true; };
  A.tick = dt => {
    now += dt; quiet += dt; let live = dirty; const t = now - t0;
    if(A.acting){ live = true; while(evs.length && evs[0][0] <= t) evs.shift()[1](A); if(t >= span){ A.acting = ""; trk = {}; finish(false); } }
    /* 平常：呼吸（吸氣比吐氣快）、隔一陣子換一次重心、頭有一點點飄。手撐在桌上，所以是身體在手後面動 */
    const b = A.base; let bl = 0, bs = 0, bn = 0; if(A.breathe){ const p = now / me.air * 6.283 + me.ph, br = Math.sin(p + .45 * Math.sin(p)); bl = br * .8 * me.m; bs = br * .13; bn = -br * .5;
      if(now > sway.at){ sway.at = now + 5200 + Math.random() * 7000; sway.side = (Math.random() - .5) * 5 * me.m; sway.turn = (Math.random() - .5) * 6 * me.m; sway.lean = (Math.random() - .5) * 3.4; }
      pull(sway.s, sway.sv, sway.side, 2.6, dt); sway.s = out2[0]; sway.sv = out2[1]; pull(sway.t, sway.tv, sway.turn, 2.2, dt); sway.t = out2[0]; sway.tv = out2[1]; pull(sway.l, sway.lv, sway.lean, 2.4, dt); sway.l = out2[0]; sway.lv = out2[1]; }
    /* 視線 */
    if(gaze.to && now > gaze.until) gaze.to = 0; pull(gaze.w, gaze.v, gaze.to, 9, dt); gaze.w = out2[0]; gaze.v = out2[1]; let gl = 0, gn = 0;
    if(gaze.w > .004){ const dx = gaze.p.x - head.X.x, dy = gaze.p.y - head.X.y - .85, dz = Math.max(.3, gaze.p.z - head.X.z - .2); gl = clamp(clamp(Math.atan2(dx, dz) / deg, -58, 58) - (b.look + b.turn), -30, 30); gn = clamp(Math.atan2(-dy, Math.hypot(dx, dz)) / deg - 8, -20, Math.min(13, b.nod + 27)) - b.nod; }
    for(const k of KEYS){
      let to = trk[k] ? trk[k].at(t) : b[k]; const om = OM[k];
      if(!om){ was[k] = cur[k]; cur[k] = to; continue; }
      if(k === "lean") to += bl + sway.l; else if(k === "side") to += sway.s; else if(k === "turn") to += sway.t + gl * gaze.w * .14; else if(k === "shrug") to += bs; else if(k === "nod") to += bn + gn * gaze.w + Math.min(5, Math.abs(vel.look) * .035); else if(k === "look") to += gl * gaze.w * .86 - sway.t * .8 - (trk.turn && !trk.look ? (cur.turn - b.turn - sway.t) * .6 : 0);     /* 身體轉過去的時候頭留在原來看的地方。少了這一項，伸手去摸牌整張臉就跟著身體轉走 */ else if(k === "tilt") to += sway.s * .4;
      pull(cur[k], vel[k], to, om, dt); cur[k] = out2[0]; vel[k] = out2[1]; if(Math.abs(vel[k]) > (HAND_[k] ? .02 : A.beat !== undefined && !A.acting ? 6 : .6)) live = true;
    }
    /* 追牌：把「離軌道多遠」交給彈簧，放掉之後自己縮回軌道上 */
    let hit = null; if(chase){ hit = now < chase.until ? chase.f() : null; if(!hit) chase = null; }
    for(const s of ["Left", "Right"]){
      const o = S[s], c = s === "Left" ? "l" : "r"; if(hit && chase.o === o || o.off.lengthSq() > 1e-6){ live = true; const x = hit && chase.o === o, om = x ? 24 : 11; for(const n of ["x", "y", "z"]){ const g = x ? hit[n] + (n === "y" ? .30 : n === "z" ? -.22 : 0) - cur[c + n] : 0; pull(o.off[n], o.offv[n], g, om, dt); o.off[n] = out2[0]; o.offv[n] = out2[1]; cur[c + n] += o.off[n]; } }
      if(dt > 0) for(const n of ["x", "y", "z"]) vel[c + n] = clamp((cur[c + n] - was[c + n]) / dt, -.02, .02);
      o.T.set(cur[c + "x"], cur[c + "y"], cur[c + "z"]); swing(o, aimHand(s, c, qh), 24, dt); if(o.Hv.lengthSq() > .002) live = true; o.last.copy(o.ha.X);
    }
    /* 只剩呼吸的時候一秒算二十五次就夠：看不出差別，手機省一半。A.gap＝這台吃力：呼吸一秒十次。動作不能省，少算一格手上那張牌就頓一下
       A.along()＝桌子這一格本來就要畫（people.js 掛的）：反正要畫，人跟著動，不然牌在滑、人一拍一拍的 */
    /* A.beat＝幾個人一起呼吸：由外面數拍子，這一格輪到才算（桌邊三個人各數各的，加起來每一格都有人在動，桌子就停不下來）。沒給就自己數 */
    if(!live && A.breathe && (A.along && A.along() || (A.beat === undefined ? quiet > (A.gap ? 100 : 40) : A.beat))) live = true; if(!live) return false; quiet = 0; pose(); dirty = false; if(dt > 0) for(const s of ["Left", "Right"]) S[s].v.subVectors(S[s].ha.X, S[s].last).multiplyScalar(1 / dt); if(A.after) A.after(dt); return true;
  };
  const jump = () => { trk = {}; evs = []; A.acting = ""; chase = null; finish(true); for(const k of KEYS) vel[k] = 0; for(const s of ["Left", "Right"]){ const o = S[s], c = s === "Left" ? "l" : "r"; o.off.set(0, 0, 0); o.offv.set(0, 0, 0); o.Hv.set(0, 0, 0); o.T.set(cur[c + "x"], cur[c + "y"], cur[c + "z"]); aimHand(s, c, o.H); } dirty = true; };
  /* 這一局結束、桌面換掉了：不管做到哪，手放下坐好 */
  A.relax = () => { if(A.acting) A.play("relax", {T:480}); gaze.to = 0; };
  A.set = p => { Object.assign(cur, p); jump(); };
  A.rebase = p => { Object.assign(A.base, A.place(), p); Object.assign(cur, A.base); jump(); pose(); rest_(p); };
  /* 手托下巴：手腕在下巴的下面、偏自己那一邊 */
  for(const s of ["Left", "Right"]) S[s].cup = chin.clone().add(V(S[s].sg * .20, -.34, -.10));
  /* 不要了：這一份的骨架和材質丟掉。形狀和貼圖是正本的（people_store.js 的 keepOnly 才丟） */
  A.dispose = () => { finish(true); A.acting = ""; root.removeFromParent(); body.traverse(n => { if(n.isSkinnedMesh) n.skeleton.dispose(); }); mats.forEach(m => m.dispose()); };
  A.mats = mats; A.rebase({}); A.shY = S.Right.ua.X.y; A.fingers = fingers(A);      /* 骨頭沒有分五根的人是 null */ return A;
}
/* 臉朝你。臉是一張正面的畫，側過去、低下去看就不像本人：算出他的頭到鏡頭的方向，左右轉到八成五、上下抬到六成五；全轉到底會像在看天花板上的人。
   g＝包著 A.root 的那一層（已經擺好位置、放進場景），cam＝鏡頭。回傳的給 A.rebase */
export const FACE = {yaw:.85, pitch:.65, roll:.5, most:62};
export function facing(g, a, cam){
  g.updateMatrixWorld(true); const h = a.root.localToWorld(V(0, a.headTop() - .8, .1)), d = cam.position.clone().sub(h).applyQuaternion(g.getWorldQuaternion(Q()).invert()), yaw = Math.atan2(d.x, d.z) / deg, pitch = Math.atan2(d.y, Math.hypot(d.x, d.z)) / deg;
  /* 左右兩位站在畫面兩邊，透視會讓頭往外倒；往回扶一半 */
  const lean = Math.atan2(h.x, cam.position.distanceTo(h)) / deg * Math.abs(d.y) / d.length();
  return {look:clamp(yaw * FACE.yaw, -FACE.most, FACE.most), nod:-Math.max(0, pitch * FACE.pitch), tilt:lean * FACE.roll};
}
