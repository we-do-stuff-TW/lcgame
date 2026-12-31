/* 抓位時換座位：從椅子上下來、繞著桌子走到新的椅子、坐上去。
   以前是「身體照曲線滑過去，腿另外照時間甩」，兩件事各走各的，慢下來就看得出腳在地上溜。
   現在倒過來：先把每一步踩在哪裡排好（踩下去就釘在地上，身體從它上面過去），腿用兩節反推去搆那個點，腳步跟距離就一定對得上。
   座標：桌子自己的（房間單位），第 f 個座位在 (sin f·90°, cos f·90°) 的方向；要畫的時候才照現在桌子轉了多少轉過去。
   這些人腿很短（大腿加小腿一個半單位），坐在椅子上腳是懸空的：「站起來」其實是撐著桌子滑下椅子，坐回去要撐一下才上得去 */
import { THREE } from "./show_kit.js";

const Q = Math.PI / 2, V = (x, y, z) => new THREE.Vector3(x, y, z), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), mix = (a, b, k) => a + (b - a) * k, sm = k => { k = clamp(k, 0, 1); return k * k * (3 - 2 * k); }, bell = k => k <= 0 || k >= 1 ? 0 : Math.sin(k * Math.PI);
/* 一段一段的值：[[時間, 值], …]，中間用緩起緩停接起來 */
const keys = (l, t) => { if(t <= l[0][0]) return l[0][1]; for(let i = 1; i < l.length; i++) if(t < l[i][0]) return mix(l[i - 1][1], l[i][1], sm((t - l[i - 1][0]) / (l[i][0] - l[i - 1][0]))); return l[l.length - 1][1]; };

/* ---- 路線 ---- 桌子外框半邊 6、轉角再讓出半個人 */
export const HALF = 7.1, RR = 3.0, ST = HALF - RR, QL = ST * 2 + Q * RR, OUT = 1.3 /* 椅子往後推多少 */;
/* 從第 0 個座位前面往右手邊走 q 遠：位置和往外的方向 */
const lap = q => { const n = Math.floor(q / QL), r = q - n * QL; let x, z, nx, nz; if(r < ST){ x = r; z = HALF; nx = 0; nz = 1; } else if(r < QL - ST){ const a = (r - ST) / RR; nx = Math.sin(a); nz = Math.cos(a); x = ST + RR * nx; z = ST + RR * nz; } else{ x = HALF; z = QL - r; nx = 1; nz = 0; } const c = Math.cos(n * Q), s = Math.sin(n * Q); return [x * c + z * s, -x * s + z * c, nx * c + nz * s, -nx * s + nz * c]; };
/* 誰走哪一邊、要讓多遠。
   往右手邊的走裡圈（桌子和推開的椅子中間），往左手邊的在轉角會迎面碰上，讓到外圈；中間那張椅子還坐著人的話，從椅背後面繞。
   到對面兩邊都能走：跟大家同一個方向；兩個坐隔壁的都要到對面就各走各的邊，不然會在同一個轉角擠成一團。
   24 種換法都算過，最近的時候頭跟頭也隔著一個頭寬 */
export function routes(seat){
  const near = seat.map((s, p) => { const d = (s - p + 4) % 4; return d === 3 ? -1 : d; }), flow = near.reduce((a, d) => a + (d === 2 ? 0 : d), 0), stay = s => seat[s] === s;
  const far = near.map(n => n === 2), pair = far.filter(Boolean).length === 2;
  const d = near.map((n, p) => n !== 2 ? n : flow ? 2 * Math.sign(flow) : pair && far[(p + 1) % 4] ? -2 : 2);
  /* 每個轉角（i 和 i+1 之間）有沒有人從兩邊來 */
  const cross = [0, 1, 2, 3].map(c => [1, -1].map(w => d.some((n, p) => { for(let k = 0; k < Math.abs(n); k++) if(Math.sign(n) === w && ((w > 0 ? p + k : p - k - 1) % 4 + 4) % 4 === c) return true; return false; })));
  return d.map((n, p) => { const w = Math.sign(n), v = [0]; for(let k = 0; k < Math.abs(n); k++){ const c = ((w > 0 ? p + k : p - k - 1) % 4 + 4) % 4; v.push(w < 0 && cross[c][0] ? 2.5 : 0); v.push(k + 1 < Math.abs(n) && stay(((p + w * (k + 1)) % 4 + 4) % 4) ? 2.75 : 0); } for(let i = 1; i < v.length - 1; i++) if(i & 1 && (v[i - 1] > 2.5 || v[i + 1] > 2.5)) v[i] = Math.max(v[i], 1.7); v[v.length - 1] = 0; return {d:n, lane:v}; });
}
/* 走多遠就在哪、面向哪 */
export function track(p, r){
  const w = Math.sign(r.d), L = Math.abs(r.d) * QL, N = 240, P = [], c = Math.cos(p * Q), s = Math.sin(p * Q);
  for(let i = 0; i <= N; i++){ const q = L * i / N, [x0, z0, nx, nz] = lap(q), j = q / QL * 2, k = Math.min(r.lane.length - 2, Math.floor(j)), o = mix(r.lane[k], r.lane[k + 1], sm(j - k)), x = (x0 + nx * o) * w, z = z0 + nz * o; P.push([x * c + z * s, -x * s + z * c]); }
  const S = [0], H = []; for(let i = 1; i <= N; i++) S.push(S[i - 1] + Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]));
  for(let i = 0; i <= N; i++){ const a = P[Math.max(0, i - 2)], b = P[Math.min(N, i + 2)]; let h = Math.atan2(b[0] - a[0], b[1] - a[1]); if(i) h += Math.round((H[i - 1] - h) / Math.PI / 2) * Math.PI * 2; H.push(h); }
  const len = S[N], find = d => { d = clamp(d, 0, len); let a = 0, b = N; while(b - a > 1){ const m = a + b >> 1; S[m] > d ? b = m : a = m; } return [a, (d - S[a]) / Math.max(1e-6, S[b] - S[a])]; };
  return {len, at:d => { const [i, f] = find(d); return [mix(P[i][0], P[i + 1][0], f), mix(P[i][1], P[i + 1][1], f)]; }, head:d => { const [i, f] = find(d); return mix(H[i], H[i + 1], f); }};
}

/* ---- 一個人走一趟 ----
   u＝走到第幾步（小數）。第 k 步在 u＝k 落地，落在身體前面半步；頭兩步加速、最後兩步收，最後兩腳併攏。
   air＝兩步中間騰空多少：走路是負的（兩腳有一下子同時著地），去對面的要小跑步，是正的 */
export const UP = 310, SIT = 500, DOWN = .60 /* 坐下那一段的這個時候屁股碰到椅子 */;
export function trip(M, p, to, r, o){
  /* 時間照路長給：隔壁兩秒出頭，對面兩秒半多一點。趕不及的就從走路漸漸變成小跑步（run 0–1.25），不是同一個走法快轉 */
  const T = track(p, r), leg = o.leg, ms = Math.round((T.len < 20 ? 1100 + T.len * 80 : 1640 + T.len * 32) * (o.pace || 1)), run = clamp((T.len / ms * 1000 - 6) / 4, 0, 1.25), jog = run > .5, L0 = leg * mix(.98, 1.42, run), n = Math.max(3, Math.round(T.len / L0)), L = T.len / n, U = n + 2, air = mix(-.05, .19, Math.min(1, run)), dir = Math.sign(r.d), first = dir > 0 ? 1 : -1 /* 往哪邊走就先出那邊的腳：1 左、-1 右 */;
  const s0 = p * Q + Math.PI, s1 = to * Q + Math.PI, TURN = o.turn || 3.5 /* 最後幾步轉成面對桌子 */, h0 = T.head(0), h1 = T.head(T.len), unwind = (a, b) => a - b - Math.round((a - b) / Math.PI / 2) * Math.PI * 2, d0 = unwind(h0, s0), d1 = unwind(s1, h1);
  const g = u => u <= 0 ? 0 : u >= U ? T.len : u < 2 ? L * u * u / 4 : u > U - 2 ? T.len - L * (U - u) * (U - u) / 4 : L * (u - 1), pace = u => u < 2 ? clamp(u / 2, 0, 1) : u > U - 2 ? clamp((U - u) / 2, 0, 1) : 1;
  const steps = t => { const x = (t - UP) / ms; return x <= 0 ? x * U : x >= 1 ? U + (x - 1) * U : U * x; };
  const yaw = u => T.head(g(u)) - (1 - sm(u / 2.4)) * d0 + sm((u - (U - TURN)) / TURN) * d1;
  const land = k => k <= 0 ? 0 : k > n ? T.len : (k - .5) * L, side = k => (k & 1 ? 1 : -1) * first, wide = .24 * o.k;
  /* 第 k 步踩的那個點。釘住的時候只看這裡，跟身體現在在哪沒有關係 */
  const spot = k => { const s = land(k), y = yaw(k <= 0 ? 0 : k > n ? U : k), h = k <= 0 ? s0 : k > n ? s1 : T.head(s), [x, z] = T.at(s), b = side(k); return {x:x + Math.cos(h) * wide * b, z:z - Math.sin(h) * wide * b, yaw:y + b * .10, s}; };
  /* 第 k 步：腳在 u＝k-1-air 離地、k+air 落地，然後釘到 k+1-air。k＝這隻腳最近一次落地的那一步（0 和 -1 是出發前並排站著的兩腳） */
  const foot = (b, u) => { let k = Math.min(U, Math.floor(u) + 1); while(k > 0 && k + air > u || side(k) !== b) k--; const nx = k + 2, a = spot(k), end = k + 1 - air;
    if(nx > U || u < end){ const q = clamp((u - (k + air)) / (1 - 2 * air), 0, 1), roll = nx > U || k < 1 && u < .2 ? 0 : sm((q - .55) / .45) * mix(.55, .75, run) * pace(u), hit = k >= 1 && k <= n ? (1 - sm(q / .18)) * -.22 * pace(k) : 0; return {...a, up:0, pitch:roll || hit, on:1, w:1}; }
    const z = spot(nx), e = clamp((u - end) / (nx + air - end), 0, 1), k2 = sm(e), p0 = mix(.55, .75, run) * pace(end), p1 = nx <= n ? -.22 * pace(nx) : 0; return {x:mix(a.x, z.x, k2), z:mix(a.z, z.z, k2), yaw:a.yaw + unwind(z.yaw, a.yaw) * k2, up:Math.sin(e * Math.PI) * mix(.16, .30, run) * mix(.5, 1, pace(u)), pitch:mix(p0, p1, sm(e * 1.15)) + bell(e) * .25, on:0, w:Math.max(1 - sm(e / .45), sm((e - .45) / .55))}; };
  const end = UP + ms, all = end + SIT - 90; let heard = 0;
  return {all, len:T.len, n, L, run, jog, UP, end, hit:end - 90 + SIT * DOWN,
    /* t＝他自己的時間。回：身體在哪（桌子座標）、離坐姿多遠、姿勢、兩腳 */
    at(t){
      const u = steps(t), uc = clamp(u, 0, U), s = g(uc), [x, z] = T.at(s), y = yaw(uc), q = pace(uc), w = side(Math.floor(uc)) /* 現在撐著的那隻腳 */, wave = Math.sin(Math.PI * (uc - Math.floor(uc)));
      const off = keys([[70, 0], [UP - 30, 1]], t), sat = keys([[end - 90, 0], [end - 90 + SIT * DOWN, 1]], t), stand = off * (1 - sat);
      /* 重心：撐著哪隻腳就往哪邊倒一點；走路是踩到底的時候最高，跑步是騰空的時候最高 */
      const h = T.head(s), sway = w * wave * .075 * q * o.k, bob = (1 - wave) * mix(-.05, .12, Math.min(1, run)), dip = -.16 * bell((t - UP + 60) / 260) /* 下椅子落地那一下膝蓋吃重 */, hop = .20 * bell((t - 60) / 270) + .30 * bell((t - (end - 60)) / (SIT * .62));
      const early = T.head(g(clamp(uc + 1.7, 0, U))) - (1 - sm((u + 1.7) / 2.4)) * d0 + sm((u + 1.9 - (U - TURN)) / TURN) * d1, swing = side(Math.round(uc)) * Math.cos(Math.PI * (uc - Math.round(uc))) * q;      /* 頭比身體早轉：早一步多 */
      const lean = keys([[0, 7], [170, 27], [UP + 60, mix(9, 15, run)], [UP + 520, mix(5, 13, run)], [end - 520, mix(4, 9, run)], [end - 230, -3], [end - 60, 9], [end - 90 + SIT * .42, 25], [end - 90 + SIT * .72, 12], [all, 7]], t);
      /* 收腳那一下撐住桌沿，坐穩才放手 */
      const hold = Math.max(1 - sm((t - (UP - 120)) / 150), sm((t - (end - 210)) / 170) * (1 - sm((t - (all - 130)) / 130))), arm = side(1), free = {x:.86, y:mix(.52, .95, run), z:mix(.22, .55, run)}, sw = mix(.62, .55, run);
      const L1 = {lx:mix(free.x, .72, hold), ly:mix(free.y - Math.abs(swing) * -.10, 1.02, hold), lz:mix(free.z - swing * sw, 1.18, hold), lo:0}, R1 = {rx:-.34, ry:1.18 + wave * .05 * q, rz:1.12, ro:.1};
      const out = {x, z, yaw:y, h, sway, stand, sat, off, lift:hop + (dip + bob * q) * stand, sit:sat > 0 ? to : p /* 開始坐下就要對著新椅子；等坐到一半才換的話，前半段會往舊位子飄，人從桌子中間閃過去 */, u:uc,
        pose:{lean, side:-w * wave * 2.6 * q, turn:swing * mix(6, 8, run), nod:keys([[0, 4], [160, 13], [UP + 80, 0], [end - 260, 2], [end + 60, 16], [all, 5]], t) - lean * .25, look:clamp((early - y) * 180 / Math.PI, -62, 62), tilt:0, rise:0, shrug:hold * .35, ...L1, ...R1},
        chair:[1 - sm((t - 70) / 260), sm((t - (end - 90 + SIT * .40)) / (SIT * .55))], feet:stand > .001 ? [foot(1, uc), foot(-1, uc)] : null, step:0};
      const k = Math.floor(uc - Math.max(0, air)); if(k > heard){ heard = k; out.step = k; } return out;
    }};
}

/* ---- 腿 ---- 姿勢檔只有坐姿，站著的腿在它擺完之後再接上去 */
const p0 = V(), p1 = V(), p2 = V(), pq = new THREE.Quaternion(), bq = new THREE.Quaternion(), dq = new THREE.Quaternion(), ex = new THREE.Quaternion(), X = V(1, 0, 0), Y = V(0, 1, 0);
export function legs(M){
  if(M.legs) return M.legs; const B = M.A.B; M.g.updateMatrixWorld(true); const k = M.g.scale.x, l = (a, b) => B[a].getWorldPosition(p0).distanceTo(B[b].getWorldPosition(p1)) / k, inv = M.g.getWorldQuaternion(new THREE.Quaternion()).invert(); let mesh = null; M.A.root.traverse(n => { if(n.isSkinnedMesh) mesh = mesh || n; });
  /* 腳踝離鞋底多高：從原始的站姿量 */
  const bone = n => new THREE.Vector3().setFromMatrixPosition(mesh.skeleton.boneInverses[mesh.skeleton.bones.indexOf(B[n])].clone().invert()), a = l("LeftUpperLeg", "LeftLowerLeg"), b = l("LeftLowerLeg", "LeftFoot"), F = bone("LeftFoot"), sc = b / bone("LeftLowerLeg").distanceTo(F); mesh.geometry.boundingBox || mesh.geometry.computeBoundingBox();
  const ankle = clamp((F.y - mesh.geometry.boundingBox.min.y) * sc, .1, .5), hj = M.g.worldToLocal(B.LeftUpperLeg.getWorldPosition(V())), hip = hj.y; return M.legs = {a, b, ankle, hip, half:Math.abs(hj.x), toe:.34, q:{Left:inv.clone().multiply(B.LeftFoot.getWorldQuaternion(new THREE.Quaternion())), Right:inv.clone().multiply(B.RightFoot.getWorldQuaternion(new THREE.Quaternion()))}};
}
/* 站直的時候 root 離地多高（人自己的單位） */
export const tall = M => { const l = legs(M); return l.ankle + (l.a + l.b) * .955 - l.hip; };
/* 踩著的腳釘在地上、身體往前走，走到腿快伸直的時候髖部自然會低下去。算出該低多少；少了這個，腿搆不到就會被身體拖著滑。
   快落地的那隻腳也先算進來（w 從 0 漸漸到 1），不然落地那一格身體會突然往下掉一截 */
export const sink = (M, x, y, z, yaw, k, feet, floor) => { const l = legs(M), R = (l.a + l.b) * k * .994, hy = y + l.hip * k; let low = 0; feet.forEach((f, i) => { if(!f.w) return; const s = i ? -1 : 1, hx = x + Math.cos(yaw) * l.half * k * s, hz = z - Math.sin(yaw) * l.half * k * s, p = Math.max(0, f.pitch), t = l.toe * k, h = l.ankle * k, back = p ? h * Math.sin(p) - t * Math.cos(p) + t : 0, ay = floor + f.up + (p ? h * Math.cos(p) + t * Math.sin(p) : h), d = Math.hypot(f.x + Math.sin(f.yaw) * back - hx, f.z + Math.cos(f.yaw) * back - hz); low = Math.max(low, (hy - ay - Math.sqrt(Math.max(.05, R * R - d * d))) * f.w); }); return low; };
const point = (b, c, d) => { b.getWorldPosition(p0); c.getWorldPosition(p1).sub(p0).normalize(); dq.setFromUnitVectors(p1, d); b.getWorldQuaternion(bq).premultiply(dq); b.parent.getWorldQuaternion(pq).invert(); b.quaternion.copy(pq.multiply(bq)); b.updateMatrixWorld(true); };
const hipP = V(), aim = V(), dir = V(), pole = V(), knee = V(), sitP = V();
/* f＝{x, z, yaw, up, pitch}（世界座標），floor 地板高，w＝站著幾成（0 坐姿）*/
export function plant(M, s, f, floor, w){
  const B = M.A.B, l = legs(M), k = M.g.scale.x, U = B[s + "UpperLeg"], K = B[s + "LowerLeg"], F = B[s + "Foot"]; F.getWorldPosition(sitP); const sy = Math.sin(f.yaw), cy = Math.cos(f.yaw), c = Math.cos(f.pitch), n = Math.sin(f.pitch), toe = l.toe * k, h = l.ankle * k;
  /* 腳掌往前滾的時候是腳尖釘在地上、腳跟抬起來 */
  const back = f.pitch > 0 ? h * n - toe * c + toe : 0, y = f.pitch > 0 ? h * c + toe * n : h; aim.set(f.x + sy * back, floor + y + f.up, f.z + cy * back); if(w < 1) aim.lerp(sitP, 1 - w);
  U.getWorldPosition(hipP); dir.copy(aim).sub(hipP); const a = l.a * k, b = l.b * k, D = clamp(dir.length(), Math.abs(a - b) + .02, (a + b) * .998); dir.normalize(); pole.set(sy, .15, cy).addScaledVector(dir, -(sy * dir.x + .15 * dir.y + cy * dir.z)).normalize();
  const ca = clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1); knee.copy(dir).multiplyScalar(a * ca).addScaledVector(pole, a * Math.sqrt(1 - ca * ca)).normalize(); point(U, K, knee); K.getWorldPosition(p2); dir.multiplyScalar(D).add(hipP).sub(p2).normalize(); point(K, F, dir);
  ex.setFromAxisAngle(Y, f.yaw).multiply(dq.setFromAxisAngle(X, f.pitch)).multiply(l.q[s]); if(w < 1){ M.g.getWorldQuaternion(bq).multiply(l.q[s]); ex.slerp(bq, 1 - w); } F.parent.getWorldQuaternion(pq).invert(); F.quaternion.copy(pq.multiply(ex)); F.updateMatrixWorld(true);
}
/* 腳邊的影子。人不吃房間的燈、也不投影，走在地毯上看起來像浮著；一塊柔的影子貼在腳下，踩著的時候深、抬起來就淡 */
let soft = null;
export function shade(K){ if(!soft){ const c = document.createElement("canvas"); c.width = c.height = 64; const x = c.getContext("2d"), g = x.createRadialGradient(32, 32, 2, 32, 32, 31); g.addColorStop(0, "rgb(0 0 0/1)"); g.addColorStop(.45, "rgb(0 0 0/.62)"); g.addColorStop(1, "rgb(0 0 0/0)"); x.fillStyle = g; x.fillRect(0, 0, 64, 64); soft = new THREE.CanvasTexture(c); }
  const g = new THREE.Group(), one = (w, h) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({map:soft, transparent:true, depthWrite:false, opacity:0, toneMapped:false})); m.rotation.order = "YXZ"; m.rotation.x = -Q; m.renderOrder = -1; g.add(m); return m; }, body = one(2.5, 2.1), foot = [one(.62, .95), one(.62, .95)]; g.visible = false; K.put(g, true); return {g, body, foot}; }
