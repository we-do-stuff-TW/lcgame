/* ============================================================
   牌怎麼移動：純算術，不認得畫面，node 測得到（scripts/mahjong_motion_test.mjs）
   ------------------------------------------------------------
   人的手拿一樣東西到另一個地方，走的是「急動最小」的路：起手慢慢加速、中間最快、到了慢慢停，全程沒有一格突然變快變慢。
   以前每一小段各自「起步—停下」，一張牌飛過來中間會停兩三次，看起來就是一頓一頓。現在一次動作是一條路：
     spline   經過幾個點的路，中間那幾個點不停，速度、加速度都接得上。頭尾的速度可以指定：
              被打斷時從現在的速度接著走；拍到桌上那一下帶著速度到，當場停住
     spring   臨界阻尼彈簧，不甩過頭：排隊往旁邊讓一格這種「反應」用它。跟 App 的卡片同一條（k335 c36.6）
   時間都是毫秒。值都是陣列（幾個數字一起走）。
   ============================================================ */
const E = 100;      /* 裡面用百毫秒算：毫秒的五次方太大，解方程式會不準 */

/* T＝每個點的時間（第一個是 0），X＝每個點的值，v0 a0 v1＝頭的速度、頭的加速度、尾的速度（每毫秒） */
export function spline(T, X, v0, a0, v1){
  const n = T.length - 1, m = n - 1, C = X[0].length, h = [], U = []; for(let i = 0; i < n; i++) h.push(Math.max(1, T[i + 1] - T[i]) / E);
  /* 中間每個點有兩個未知數（速度、加速度），條件是急動和它的變化率兩邊接得上 */
  const N = m * 2, M = Array.from({length:N}, () => new Float64Array(N + C));
  const v = i => i === 0 ? (v0 || []) : i === n ? (v1 || []) : null, ends = (i, c) => (v(i)[c] || 0) * E, acc = (i, c) => i === 0 ? (a0 && a0[c] || 0) * E * E : 0;
  const add = (row, i, kv, ka) => { if(i > 0 && i < n){ M[row][(i - 1) * 2] += kv; M[row][(i - 1) * 2 + 1] += ka; } else for(let c = 0; c < C; c++) M[row][N + c] -= kv * ends(i, c) + ka * acc(i, c); };
  for(let i = 1; i <= m; i++){
    const a = h[i - 1], b = h[i], j = (i - 1) * 2;
    add(j, i, -36 / a ** 2 + 36 / b ** 2, 9 / a + 9 / b); add(j, i - 1, -24 / a ** 2, -3 / a); add(j, i + 1, 24 / b ** 2, -3 / b);
    add(j + 1, i, -192 / a ** 3 - 192 / b ** 3, 36 / a ** 2 - 36 / b ** 2); add(j + 1, i - 1, -168 / a ** 3, -24 / a ** 2); add(j + 1, i + 1, -168 / b ** 3, 24 / b ** 2);
    for(let c = 0; c < C; c++){ const p = X[i][c] - X[i - 1][c], q = X[i + 1][c] - X[i][c]; M[j][N + c] -= 60 * p / a ** 3 - 60 * q / b ** 3; M[j + 1][N + c] -= 360 * p / a ** 4 + 360 * q / b ** 4; }
  }
  for(let i = 0; i < N; i++){
    let k = i; for(let r = i + 1; r < N; r++) if(Math.abs(M[r][i]) > Math.abs(M[k][i])) k = r; [M[i], M[k]] = [M[k], M[i]];
    for(let r = 0; r < N; r++) if(r !== i){ const f = M[r][i] / M[i][i]; if(f) for(let c = i; c < N + C; c++) M[r][c] -= f * M[i][c]; }
  }
  const at = (i, k, c) => i > 0 && i < n ? M[(i - 1) * 2 + k][N + c] / M[(i - 1) * 2 + k][(i - 1) * 2 + k] : k ? acc(i, c) : ends(i, c);
  for(let i = 0; i < n; i++){ const s = []; for(let c = 0; c < C; c++){
    const H = h[i], d = X[i + 1][c] - X[i][c], p = at(i, 0, c), q = at(i + 1, 0, c), a = at(i, 1, c), b = at(i + 1, 1, c);
    s.push([X[i][c], p, a / 2, (20 * d - (8 * q + 12 * p) * H - (3 * a - b) * H * H) / (2 * H ** 3), (-30 * d + (14 * q + 16 * p) * H + (3 * a - 2 * b) * H * H) / (2 * H ** 4), (12 * d - 6 * (q + p) * H - (a - b) * H * H) / (2 * H ** 5)]); } U.push(s); }
  return {dur:T[n], at(t, x, vel, ac){
    let i = 0; while(i < n - 1 && t > T[i + 1]) i++; const k = Math.min(h[i], Math.max(0, (t - T[i]) / E));
    for(let c = 0; c < C; c++){ const [o, p, q, r, s, u] = U[i][c]; x[c] = o + k * (p + k * (q + k * (r + k * (s + k * u))));
      if(vel) vel[c] = (p + k * (2 * q + k * (3 * r + k * (4 * s + k * 5 * u)))) / E; if(ac) ac[c] = (2 * q + k * (6 * r + k * (12 * s + k * 20 * u))) / (E * E); }
  }};
}

/* 「提起來多高」專用：每個點準時到，而且絕不超過設定的高度。
   ⚠️ 不能用上面的 spline：它為了順，兩個同高的點之間會往上鼓，插一張牌鼓到設定的 2.5 倍，牌飛過整個牌桌才掉回來。
   這裡最高點的速度就是 0；一路往下的中間點用兩邊坡度的調和平均，所以不停也不倒退。X 是一串數字，v1＝落地的速度 */
export function lift(T, X, v1){
  const n = T.length - 1, h = [], d = [], v = [0]; for(let i = 0; i < n; i++){ h.push(Math.max(1, T[i + 1] - T[i])); d.push((X[i + 1] - X[i]) / h[i]); }
  for(let i = 1; i < n; i++) v.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); v.push(v1 || 0);
  const U = h.map((H, i) => { const D = X[i + 1] - X[i], p = v[i] * H, q = v[i + 1] * H; return [X[i], p, 10 * D - 6 * p - 4 * q, -15 * D + 8 * p + 7 * q, 6 * D - 3 * p - 3 * q]; });
  return {dur:T[n], at(t, x, vel, ac){ let i = 0; while(i < n - 1 && t > T[i + 1]) i++; const H = h[i], k = Math.min(1, Math.max(0, (t - T[i]) / H)), [o, p, r, s, u] = U[i];
    x[0] = o + k * (p + k * k * (r + k * (s + k * u))); if(vel) vel[0] = (p + k * k * (3 * r + k * (4 * s + k * 5 * u))) / H; if(ac) ac[0] = k * (6 * r + k * (12 * s + k * 20 * u)) / (H * H); }};
}
/* 插牌：提起來、越過 n 張、從上面插進去。s＝牌的大小、th＝牌多高。放這裡是因為「有沒有從隔壁的牌中間穿過去」算得出來，測試在查 */
export function slotIn(n, s, th){
  const up = 112, over = 74 + Math.min(120, n * 11), dn = 122, dur = up + over + dn, h = (th + .16) * s; return {dur, move:[up * .70, dur - dn * .80], rise:[[up, h], [dur - dn, h]], drop:-.0045 * s};
}

export const STIFF = .0183;      /* 每毫秒：√335 ÷ 1000 */
/* 9 個時間常數之後離終點剩千分之一，這時候停看不出來 */
export function spring(X0, X1, v0, w){
  w = w || STIFF; const B = X0.map((x, c) => (v0 && v0[c] || 0) + w * (x - X1[c]));
  return {dur:9 / w, at(t, x, vel, ac){ const e = Math.exp(-w * t); for(let c = 0; c < X0.length; c++){ const a = X0[c] - X1[c], y = (a + B[c] * t) * e; x[c] = X1[c] + y; const d = B[c] * e - w * y; if(vel) vel[c] = d; if(ac) ac[c] = -w * B[c] * e - w * d; } }};
}
/* 同一條彈簧走一步。給「手指進進出出、目標一直換」的東西用；照真的過了多久算，螢幕一秒 60 格或 120 格都一樣快 */
export function follow(x, v, to, dt, w){ w = w || STIFF; const a = x - to, b = v + w * a, e = Math.exp(-w * dt), y = (a + b * dt) * e; return [to + y, b * e - w * y]; }

/* 手放開時的速度照單全收的話，甩得快的會衝過要去的地方再倒回來。最多只收「一路往前、不倒退」的那麼多：
   T 毫秒走到、到了停的那條路（spline 兩個點），起步速度 × T 不超過 2.5 倍距離就不會倒退 */
export function tame(v, from, to, T){ const s = Math.hypot(...v), m = 2.4 * Math.hypot(...to.map((x, i) => x - from[i])) / T; return s > m ? v.map(x => x * m / s) : v; }

/* ---- 手指推牌 ---- 判斷都放這裡，node 測得到；牌怎麼跟著手指在 drag.js */
export const SLOP = 10;                                  /* 手指要離開按下去的地方多遠才算在推（像素）。太小的話點一下都會抖成在推 */
const OUT = 46, AHEAD = 110;                             /* 推出去多遠才算要打；放手時照手指的速度再往前算多久：輕輕一甩也算，推出去又往回收的不算 */
/* 放手的時候要不要打出去。up＝往上推了幾像素，vy＝放手時往上的速度（像素／毫秒） */
export const thrown = (up, vy) => up + vy * AHEAD > OUT;
/* 最後這一小段手指走多快。停住了才放手的話是 0：手是慢慢放開的，不能還帶著剛才的速度。L＝[時間, x, y]… */
export function speed(L, now){
  const b = L[L.length - 1]; if(!b || now - b[0] > 60) return [0, 0]; let i = L.length - 1; while(i > 0 && b[0] - L[i - 1][0] <= 90) i--;
  const a = L[i], t = b[0] - a[0]; return t < 8 ? [0, 0] : [(b[1] - a[1]) / t, (b[2] - a[2]) / t];
}


/* ---- 轉動 ---- 姿勢用四元數 [x, y, z, w]；轉到哪裡用「離終點還差多少」（軸×角度）來走，走到 0 就是到了，永遠走近的那一邊 */
export const mul = (a, b) => [a[3]*b[0] + a[0]*b[3] + a[1]*b[2] - a[2]*b[1], a[3]*b[1] - a[0]*b[2] + a[1]*b[3] + a[2]*b[0], a[3]*b[2] + a[0]*b[1] - a[1]*b[0] + a[2]*b[3], a[3]*b[3] - a[0]*b[0] - a[1]*b[1] - a[2]*b[2]];
export const inv = q => [-q[0], -q[1], -q[2], q[3]];
export const log = q => { const g = q[3] < 0 ? -1 : 1, s = Math.hypot(q[0], q[1], q[2]), k = s < 1e-9 ? 2 * g : 2 * Math.atan2(s, q[3] * g) / s * g; return [q[0] * k, q[1] * k, q[2] * k]; };
export const exp = v => { const a = Math.hypot(v[0], v[1], v[2]), k = a < 1e-9 ? .5 : Math.sin(a / 2) / a; return [v[0] * k, v[1] * k, v[2] * k, Math.cos(a / 2)]; };
/* 正在轉的東西換了終點：同一個轉速，從新的終點看出去是多少 */
export const spin = (e, de, from, to) => { const k = mul(from, inv(to)), a = log(mul(exp(e), k)), b = log(mul(exp([e[0] + de[0], e[1] + de[1], e[2] + de[2]]), k)); return [a, [b[0] - a[0], b[1] - a[1], b[2] - a[2]]]; };
