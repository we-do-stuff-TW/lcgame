/* 每一根手指單獨控制。每個人身上都有一份：A.fingers.to("Right", "中指", 1, 120)＝一百二十毫秒內比出來；A.fingers.to("Right", null) 還給原本的動作。
   A＝actor() 回來的那個人，手要是 hands.py 換過的（骨頭叫 RightMiddleProximal…）。沒有這些骨頭的人 fingers(A) 回 null，叫的人照樣走。
   第三個數字 0–1 是做到幾成，每一格改它就會動（0＝完全照原本的 c）。拇指不在這裡：照舊用 rt／lt，握拳給 1、張開給 0。
   原理：actor.js 每一格先照 c 把四指彎好，再叫 A.after；這裡在 after 裡把要單獨動的那幾根蓋過去。 */
const NAMES = ["Index", "Middle", "Ring", "Little"], SEG = ["Proximal", "Intermediate", "Distal"], D = Math.PI / 180;
/* 每一根三節各彎幾度（指根、中節、指尖），第四個是往旁邊張開幾度（往拇指那一側是正的）。null＝這一根不管，照原本的。
   0 不是打直：手放鬆的時候每節本來就有點彎（指根 26、中節 21），打直要扣回來，就是 UP 那一組 */
const FIST = [82, 96, 58, 0], UP = [-22, -21, 6, 0];
export const HANDS = {
  "中指": [[84, 98, 60, 0], UP, [80, 98, 60, 0], [78, 96, 58, 2]],
  "握拳": [[80, 96, 58, 0], [82, 98, 60, 0], [82, 98, 60, 0], [80, 96, 58, 2]],
  "食指": [[-22, -28, -12, 0], FIST, FIST, FIST],
  "比二": [[-22, -28, -12, 8], [-22, -21, 6, -7], FIST, FIST],
  "張開": [[-26, -30, -12, 9], [-28, -19, 6, 2], [-26, -15, 6, -5], [-24, -6, 4, -14]],
  "攤平": [[-22, -30, -12, 4], [-24, -19, 6, 0], [-22, -15, 6, -3], [-20, -6, 4, -8]]      /* 拍桌、按桌：手掌平貼桌面 */
};
export function fingers(A){
  const S = {}, q = A.B.Head.quaternion.clone(), q2 = q.clone(), V = A.B.Head.position.constructor;
  for(const s of ["Left", "Right"]){
    const h = A.B[s + "Hand"], sg = s === "Left" ? 1 : -1; if(!h || NAMES.some(n => SEG.some(k => !A.B[s + n + k]))) return null;
    /* 手指彎的那一根軸：從指根的位置算，跟 actor.js 同一套 */
    const f = new V(), l = A.B[s + "IndexProximal"].position.clone().sub(A.B[s + "LittleProximal"].position); for(const n of NAMES){ f.add(A.B[s + n + "Proximal"].position.clone().normalize()); f.add(A.B[s + n + "Intermediate"].position.clone().normalize()); }
    f.normalize(); l.addScaledVector(f, -l.dot(f)).normalize(); const n = new V().crossVectors(f, l).multiplyScalar(sg).normalize();
    S[s] = {bend:new V().crossVectors(f, n).normalize(), side:n.clone().multiplyScalar(sg), b:NAMES.map(x => SEG.map(k => A.B[s + x + k])), want:null, k:0, k0:0, k1:0, t:0, ms:1, h, z:1, z0:1, z1:1, zt:0, zm:1};
  }
  const run = dt => { for(const s in S){ const o = S[s];
    /* 脹大：衝過頭一點再縮回來，像氣球被打了一下氣 */
    if(o.z !== o.z1){ o.zt += dt || 0; const x = Math.min(1, o.zt / o.zm), e = 1 - (1 - x) ** 3 * Math.cos(x * 7); o.z = x < 1 ? o.z0 + (o.z1 - o.z0) * e : o.z1; o.h.scale.setScalar(o.z); }
    if(o.k !== o.k1){ o.t += dt || 0; const x = Math.min(1, o.t / o.ms); o.k = x < 1 ? o.k0 + (o.k1 - o.k0) * x * x * (3 - 2 * x) : o.k1; } if(!o.want || o.k <= 0) continue; o.b.forEach((bs, i) => { const w = o.want[i]; if(!w) return; bs.forEach((b, j) => { q.setFromAxisAngle(o.bend, w[j] * D); if(!j) q.premultiply(q2.setFromAxisAngle(o.side, w[3] * D)); b.quaternion.slerp(q, o.k); }); }); } };
  const old = A.after; A.after = dt => { if(old) old(dt); run(dt); };
  /* 變成 hand 那個樣子、做到 k 成，花 ms 毫秒（0＝當場）；不給 hand＝還給原本的動作 */
  return {to(s, hand, k, ms){ const o = S[s]; if(hand) o.want = HANDS[hand]; o.k0 = o.k; o.k1 = hand ? k === undefined ? 1 : k : 0; o.t = 0; o.ms = ms === undefined ? 140 : ms; if(!o.ms) o.k = o.k1; },
    /* 兩隻手都還給原本的動作了（測試看這個） */
    get rest(){ return Object.values(S).every(o => o.k === 0 && o.k1 === 0 && o.z === 1 && o.z1 === 1); },
    /* 整隻手變成原本的幾倍大，花 ms 毫秒 */
    swell(s, k, ms){ const o = S[s]; o.z0 = o.z; o.z1 = k; o.zt = 0; o.zm = ms === undefined ? 200 : ms; if(!o.zm){ o.z = k; o.h.scale.setScalar(k); } }};
}
