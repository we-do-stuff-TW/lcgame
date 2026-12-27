/* 房間裡坐著的立體人。紙板（room_scene.js 的 P[r]）照樣管位置與按鈕的範圍；立體的人到了就坐下，紙板收著。
   模型載不到、還沒載到：紙板先坐著。
   跟牌桌（people.js）分開：這裡桌上沒有牌要拿，鏡頭也遠，人可以坐大一點；動作與長相是同一支 actor.js。 */
import { THREE, reduced } from "./show_kit.js";
import { actor, facing } from "./actor.js";

const CHAIR = {
  wide:{1:{p:[6.95, -.88, .1], face:-Math.PI / 2, to:.30, k:1}, 2:{p:[0, -.88, -6.75], face:0, to:0, k:1}, 3:{p:[-6.95, -.88, .1], face:Math.PI / 2, to:-.30, k:1}},
  port:{1:{p:[3.95, -.95, -6.9], face:0, to:-.12, k:1.24}, 2:{p:[0, -.95, -6.9], face:0, to:0, k:1.24}, 3:{p:[-3.95, -.95, -6.9], face:0, to:.12, k:1.24}}
};
const LATE = 2600;                                    /* 立體的人這麼久還沒到，先讓紙板坐著 */

/* card(r, on)：第 r 家的紙板要不要出來 */
export function live(K, card){
  const on = {1:{key:""}, 2:{key:""}, 3:{key:""}}; let last = 0, idle = 5000;
  /* 臉朝著鏡頭：鏡頭換了位置就要重算 */
  const face = x => { const {g, a, port, r} = x, c = CHAIR[port ? "port" : "wide"][r]; g.position.set(...c.p); g.rotation.y = c.face + c.to; g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = null;
    if(r === 2 || !port){ const s = r === 1 ? [1, 0] : r === 3 ? [-1, 0] : [0, -1], q = g.worldToLocal(new THREE.Vector3(s[0] * 5.2, .5, s[1] * 5.2)), o = g.worldToLocal(new THREE.Vector3(s[0] * 4.2, .5, s[1] * 4.2)), n = o.sub(q).normalize(); a.wall = {n, d:q.dot(n), top:q.y}; }
    a.rebase({}); a.rebase(Object.assign(port ? {lean:2} : {}, facing(g, a, K.S.camera))); };
  const drop = r => { const x = on[r]; if(x.off) x.off(); on[r] = {key:""}; };
  /* 換人很快時，先叫的那位後到：只認最後一次。hello＝剛進來的，打個招呼 */
  const set = async (r, ch, port, hello) => {
    const key = ch ? ch + port : ""; if(on[r].key === key) return; drop(r); card(r, false); if(!ch) return; const x = on[r] = {key, r, port};
    K.later(LATE, () => { if(on[r] === x && !x.a) card(r, true); });
    const a = await actor(ch); if(K.dead || on[r] !== x){ if(a) a.dispose(); return; } if(!a) return card(r, true);
    const g = new THREE.Group(); g.add(a.root); K.S.scene.add(g); x.a = a; x.g = g; x.off = K.own(() => { a.dispose(); g.removeFromParent(); }); face(x); tint(x); card(r, false); if(hello && !reduced) a.go("talk"); K.wake();
  };
  /* 斷線的那位暗一點 */
  const seen = new THREE.Color(), tint = x => { if(!x.a) return; x.a.mats.forEach(m => m.color.copy(m.userData.c || (m.userData.c = m.color.clone())).multiply(seen.setScalar(x.dim ? .42 : 1))); K.wake(); };
  K.tick((s, ms) => {
    const dt = Math.min(50, last ? ms - last : 16); last = ms; let any = false; const gap = K.slow ? 34 : 0, l = [1, 2, 3].filter(r => on[r].a);
    for(const r of l){ on[r].a.gap = gap; if(on[r].a.tick(dt)) any = true; }
    if(!reduced && l.length && (idle -= dt) < 0){ const a = on[l[Math.floor(Math.random() * l.length)]].a; if(!a.acting) a.go(Math.random() < .7 ? "idle" : "think"); idle = 5000 + Math.random() * 6000; }
    return any;
  });
  return {set, has:r => !!on[r].a, away:(r, v) => { const x = on[r]; if(x.dim !== v){ x.dim = v; tint(x); } }, face:() => { for(const r of [1, 2, 3]) if(on[r].a) face(on[r]); }, cheer:() => { if(!reduced) [1, 2, 3].forEach(r => on[r].a && on[r].a.go("hu")); }};
}
