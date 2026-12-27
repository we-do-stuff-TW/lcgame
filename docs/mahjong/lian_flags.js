/* 連莊的旗子：站在哪、哪一級開幾幅、按鈕出來時讓開、平常那一陣很輕的風。布長什麼樣、怎麼動，各自寫在 lian_flag_a／b／c.js：
   一幅的寬 W，第 i 幅的中線在 sg·W·(i+.5)，y＝0 是地板，z 朝看的人。
   reach＝伸得最遠的那一支到全長的幾成（沒給就是占滿）。make(ctx) 要回 {to(n, 幾幅, first), open(k), breeze(k)}；布垂到底的那一刻叫 ctx.land()，聲音才對得上 */
import { THREE, V, run, pan, still, clamp } from "./lian_kit.js";
import { footing, need, ratio, pxY, topAt, FLOOR, OPEN } from "./lian_stand.js";
import { parts } from "./lian_flag_kit.js";

const BACK = .42;
/* 鏡頭往下看的斜度：往前伸一單位的東西，會在它後面的布上多蓋住幾單位 */
const tilt = (K, G, H) => { const c = G.worldToLocal(K.S.camera.position.clone()); return clamp((c.y - H * .8) / Math.max(.1, c.z), 0, 3); };
export const flags = (make, reach) => async F => {
  const {K, who, people} = F, port = K.port, g = new THREE.Group(), S = footing(K, who, people[who], reach), W = 2 * S.pw * Math.cos(OPEN), M = parts(), sets = []; let now = 0, dead = false, away = false, busy = 0, rang = true; g.name = "lian"; K.put(g, true);
  const land = () => { if(rang) return; rang = true; K.SND.sfx.place(Object.assign({gain:.6}, pan(who))); };
  /* 布會鼓出來：對面那張椅子的椅背就在旗子的位置上，布照原位掛，椅背會從布裡戳出來。往後讓一點，頂端仍對在畫面上同一個高度 */
  let H = S.H; if(port && who || who === 2){ const at = S.legs[0].at, py = pxY(K, at[0], FLOOR + H, at[1]); at[1] -= BACK; H = topAt(K, at[0], at[1], py) - FLOOR; }
  if(S.pose){ g.position.copy(S.pose.p); g.quaternion.copy(S.pose.q); }
  S.legs.forEach((l, k) => {
    const G = new THREE.Group(); G.position.set(l.at[0], l.base === undefined ? FLOOR : l.base, l.at[1]); G.rotation.y = l.yaw; g.add(G); g.updateMatrixWorld(true);
    /* 一個單位在螢幕上幾點（含視網膜），貼圖照這個畫，不多不少 */
    const c = K.S.camera, at = y => { const p = G.localToWorld(V(l.sg * W * .5, y, 0)).project(c); return [p.x * K.S.boxW / 2, p.y * K.S.boxH / 2]; }, a = at(H * .5), b = at(H * .9), px = Math.hypot(a[0] - b[0], a[1] - b[1]) / (H * .4) * Math.min(devicePixelRatio || 1, 2);
    /* 字往外讓多少（幅寬的幾成）：直拿時那一幅的裡側被他的頭擋掉一點，對面那家還有椅背，多讓一點。small＝一幅在螢幕上寬不到 90 點，小字會看不清 */
    const shift = port && who ? l.sg * -[0, .12, .15, .07][who] : 0, small = px / Math.min(devicePixelRatio || 1, 2) * W * (l.base === undefined ? .85 : 1) < 90;
    const X = {land, K, G, M, W, H, who, port, sg:l.sg, max:l.n / 2, text:true, low:l.base !== undefined, slope:tilt(K, G, H), sy:clamp(1.02 / ratio(K, l, H), .9, 1.6), ppu:clamp(px * 1.9, 90, 420), side:who === 0 && !port, shift, small, key:V(-.45, .62, .72).applyQuaternion(G.getWorldQuaternion(new THREE.Quaternion())), up:V(0, 1, 0).applyQuaternion(G.getWorldQuaternion(new THREE.Quaternion()))}; sets.push({l, G, T:make(X)});
  });
  /* 平常不動；隔幾秒有一陣很輕的風，過了就停。停著的時候牌桌不必重畫 */
  const blow = () => { if(dead || still() || K.slow) return; K.later(5200 + Math.random() * 3600, async () => { if(dead) return; if(!busy && !away && now) await run(K, 3400, (_, k) => { if(!busy && !dead) for(const s of sets) if(s.on) s.T.breeze(k); }, {ease:t => t}); blow(); }); }; blow();
  /* 直拿時吃碰按鈕也在手牌下面那一條：按鈕一出來旗子就收起來讓開，選完再打開 */
  const room = who === 0 && port ? {px:S.tight ? 0 : S.px * 2 + 22 + S.side} : null; if(room) K.bag.right = room;      /* 計台牌那一排右邊讓出來多少（show_tai.js） */
  let eye = null; if(who === 0 && port){ const act = document.getElementById("act"); let turn = 0; const sync = async () => { const on = !act.hidden && act.childElementCount > 0; if(on === away || K.dead || dead) return; away = on; const me = ++turn; g.visible = true; await run(K, on ? 240 : 420, k => { if(me === turn) for(const s of sets) if(s.on) s.T.open(on ? 1 - k : k); }); if(me === turn && on) g.visible = false; K.wake(); }; eye = new MutationObserver(sync); eye.observe(act, {childList:true, attributes:true, attributeFilter:["hidden"]}); K.on(() => eye.disconnect()); }
  return {
    kill(){ dead = true; if(K.bag.right === room) K.bag.right = null; if(eye) eye.disconnect(); g.removeFromParent(); },
    /* 手機的網址列一收一放就會重擺一次，舊的那一套布和貼圖要當場還掉，不能等到換題。
       新的擺好了才還：先還的話顯示卡會把著色器一起丟掉，重擺那一下要重編 */
    free(){ const seen = new Set(); g.traverse(o => { if(o.geometry) seen.add(o.geometry); if(o.material) for(const q of [o.material, o.material.map, o.material.normalMap, o.material.roughnessMap]) if(q) seen.add(q); }); for(const q of seen) q.dispose(); },
    async to(n, first){
      busy++; const more = n > now; now = n; rang = still(); if(more) K.SND.sfx.sort(Object.assign({gain:.25}, pan(who)));
      await Promise.all(sets.map(s => { const c = need(s.l, n) / 2; s.on = c > 0; return c ? s.T.to(n, c, first) : null; })); busy--; K.wake();
    }
  };
};
