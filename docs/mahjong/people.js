/* ============================================================
   桌邊的三個人：誰坐哪張椅子、怎麼換人、鏡頭退多少、名牌放哪
   ------------------------------------------------------------
   人本身在 actor.js，跟著牌局動在 actor_table.js。這裡只管「坐」。

   規矩：先能打，人後到。模型拿不到就是空椅子，那一家的名牌照原本的放；三家都拿不到就整個不管，鏡頭也還回去。
   轉手機、改視窗：直拿和橫的椅子不在同一個地方，每次取景重算（seatAll）時一起重擺，人不會留在舊的位置上。
   ============================================================ */
import { THREE, U, PPL, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { watch } from "./actor_table.js";

/* 椅子在離桌心 7.55 的地方、椅面在桌面下 .88（table.js 的 chair）；人往前坐一點，手才搆得到自己的牌。k＝縮多少，to＝身體往桌心轉一點。
   直拿手機：三家排在畫面上方，左右兩位沒有椅子，身體照樣是坐姿，腿被桌沿擋住 */
const CHAIR = {
  wide:{1:{p:[6.95, -.88, .1], face:-Math.PI / 2, to:.30}, 2:{p:[0, -.88, -6.75], face:0, to:0, k:.86}, 3:{p:[-6.95, -.88, .1], face:Math.PI / 2, to:-.30}},
  port:{1:{p:[3.45, -.75, -7.1], face:0, to:-.12, k:.86}, 2:{p:[0, -.75, -7.1], face:0, to:0, k:.86}, 3:{p:[-3.45, -.75, -7.1], face:0, to:.12, k:.86}}
};
/* 放到 r 那張椅子上。g＝包著 a.root 的那一層 */
export function chair(g, a, r, port){
  const c = CHAIR[port ? "port" : "wide"][r]; g.position.set(...c.p); g.rotation.y = c.face + c.to; g.scale.setScalar(c.k || 1); g.updateMatrixWorld(true); a.wall = null;
  /* 自己那排牌立在離桌心 5.02 的地方，厚 .3、高 .48。直拿時左右兩位坐在畫面上方，牌不在他們面前 */
  if(r === 2 || !port){ const s = r === 1 ? [1, 0] : r === 3 ? [-1, 0] : [0, -1], q = g.worldToLocal(new THREE.Vector3(s[0] * 5.2, .5, s[1] * 5.2)), o = g.worldToLocal(new THREE.Vector3(s[0] * 4.2, .5, s[1] * 4.2)), n = o.sub(q).normalize(); a.wall = {n, d:q.dot(n), top:q.y}; }
}
const HEAD = 3.9;      /* 人還沒到的時候，先當他的頭頂在椅面上這麼高：鏡頭一次退到位，人到了才不會再晃一次 */

export function table(K){
  const S = K.S, P = {}, live = {}, want = {}, no = {1:0, 2:0, 3:0}, tries = {1:0, 2:0, 3:0}, v = new THREE.Vector3(); let key = "", shot = null, plate = null, out = null /* 抓位借走了，見最下面 */;
  K.bag.people = P;      /* 喊牌、連莊的旗子要知道人在哪：{座位:{g, a, ch}}，還沒到的沒有 */
  K.on(() => { for(const r of [1, 2, 3]){ no[r]++; drop(r); } PPL.keepOnly([]); });      /* 離開牌桌：模型和貼圖都還給系統 */
  const port = () => S.rows === 2, cast = () => [1, 2, 3].filter(r => want[r]);

  /* ---- 坐好 ---- 鏡頭這時候要在原本的取景：臉朝著它 */
  const seat = r => {
    const x = P[r], {g, a} = x; chair(g, a, r, port()); a.rebase({}); a.rebase(Object.assign(port() ? {lean:2} : {}, facing(g, a, S.camera))); g.visible = true; x.at = key;
  };
  /* ---- 鏡頭 ---- 原本的取景會把對面那位的頭切掉。寬的退一成、壓低一點；直拿不動。
     然後最高的那個頭頂要在標題列下面，自己的牌架留在原來的高度，兩頭都釘住再退鏡頭 */
  const frame = h => {
    if(!cast().length) return null; const now = port() + "|" + S.boxW + (h.short ? "s" : ""); h.aim(h.d, h.cv, h.el); S.camera.updateMatrixWorld();
    if(now !== key){ key = now; if(body) body.renew(); } const here = !out || out.now /* 借出去的不在椅子上：不擺、不量，用上次量到的 */; if(here) for(const r in P) if(P[r].at !== key) seat(+r);
    const top = port() ? 46 : h.short ? 6 : 14, cam = S.camera, tan = Math.tan(cam.fov * Math.PI / 360), px = p => (1 - v.copy(p).project(cam).y) / 2 * S.boxH, rack = new THREE.Vector3(0, 0, (S.mz + .75 * S.hs) * U);
    const heads = cast().map(r => { if(!here && out.top[r] && out.key === key) return out.top[r]; if(P[r] && here) return P[r].a.peak(cam); const c = CHAIR[port() ? "port" : "wide"][r]; return new THREE.Vector3(c.p[0], c.p[1] + HEAD * (c.k || 1), c.p[2]); }), head = () => Math.min(...heads.map(px));
    if(out && out.now){ out.key = key; cast().forEach((r, i) => { out.top[r] = heads[i]; }); }
    const tb = px(rack); let d = h.d * (port() ? 1 : 1.1), cv = h.cv + (port() ? 0 : .62); const el = h.el - (port() ? 0 : .10); h.aim(d, cv, el);
    if(head() < top) for(let i = 0; i < 40; i++){ const a = head(), b = px(rack); d *= 1 + ((b - a) / (tb - top) - 1) * .7; h.aim(d, cv, el); cv += (tb - px(rack)) * 2 * d * tan / S.boxH * .8; h.aim(d, cv, el); }
    return {d, cv, el};
  };
  /* ---- 名牌 ---- 原本貼在桌沿，左右兩家有人之後會蓋到臉和手：挪到大腿那裡（椅子扶手前面）。對面那位的正好蓋住胸口：挪到椅子旁邊 */
  const tag = ({r, w, h}) => {
    if(!P[r] || port()) return null; P[r].a.root.localToWorld(r === 2 ? v.set(1.5, .75, .3) : v.set(0, .1, 1.25)).project(S.camera);
    return {x:(v.x + 1) / 2 * S.boxW - (r === 2 ? 0 : w / 2), y:(1 - v.y) / 2 * S.boxH - h / 2};
  };
  const body = watch(K, live);

  /* ---- 換人 ---- */
  function drop(r){ const x = P[r]; if(!x) return; delete P[r]; delete live[r]; x.a.dispose(); x.g.removeFromParent(); }
  async function come(r){
    const me = ++no[r], ch = want[r]; if(!ch){ drop(r); return settle(); }
    const a = await actor(ch); if(K.dead || me !== no[r]){ if(a) a.dispose(); return; }
    /* 沒拿到：過一陣子再試，還是沒有就空著 */
    if(!a){ drop(r); if(++tries[r] < 4) K.later(21000, () => { if(me === no[r]) come(r); }); else{ want[r] = ""; } return settle(); }
    /* 先在背後把他的著色器編好才請他坐下，不然他出現的那一格整桌停住。最多等一秒半 */
    const g = new THREE.Group(), {comp} = K.TB.fps(); g.add(a.root); g.visible = false; S.r.setRenderTarget(comp ? comp.renderTarget1 : null); const mats = [...S.r.compile(g, S.camera, S.scene)], raw = m => { const p = S.r.properties.get(m).currentProgram; return !p || !p.isReady(); }; S.r.setRenderTarget(null);
    for(let i = 0; i < 30 && mats.some(raw); i++) await sleep(50); if(K.dead || me !== no[r]) return a.dispose();
    drop(r); a.along = () => S.dirty > 0; S.scene.add(g); P[r] = {g, a, ch, at:""}; if(out) out.got(out.who[r], P[r]); else live[r] = a; settle(true);
  }
  /* 有人來、有人走：鏡頭和名牌跟著改。三家都沒有人就整個還回去。正在載的不算沒有 */
  function settle(ok){
    const any = Object.keys(P).length > 0 || cast().some(r => tries[r] === 0);
    if(any && !shot){ shot = K.over("shot", frame); plate = K.over("plate", tag); }
    else if(!any && shot){ shot(); plate(); shot = plate = null; }
    else if(ok){ K.TB.reframe(500); K.MJ.redraw("plate"); }
    PPL.keepOnly([1, 2, 3].map(r => want[r]).concat(out ? out.me : []).filter(Boolean)); K.wake();
  }
  K.hear("seats", L => { if(out){ out.late = L; return; } for(const r of [1, 2, 3]){ const ch = L[r] && L[r].ch || ""; if(ch === want[r]) continue; want[r] = ch; tries[r] = 0; come(r); } settle(); });

  /* ---- 借人 ---- 抓位那一段（show_grab.js）大家要起來走，用的就是已經坐在這裡的三位，不另外載一份。
     借出去的時候這裡照樣載人，但不擺位置、不演、不量頭頂。順序：lend → sit（知道要換去哪了）→ back */
  K.bag.sit = {
    /* 還有幾位在路上 */ missing:() => cast().filter(r => !P[r] && tries[r] === 0).length,
    /* got(r, {g, a, ch})：坐在 r 的那位到了；已經在的馬上叫。me＝還有誰的模型先別丟（我自己那一位） */
    lend(got, me){ out = {got, me:[me], top:{}, key:"", now:false, late:null, done:false, who:[0, 1, 2, 3]}; for(const r of [1, 2, 3]){ delete live[r]; if(P[r]){ P[r].a.beat = undefined; /* 桌邊三個人的呼吸是這裡一起數拍子的，借出去就讓他自己數，不然會停在半口氣 */ P[r].a.relax(); got(r, P[r]); } } settle(); },
    /* 換好位子之後的樣子先算出來：who[r]＝坐在 r 的是原本坐哪裡的。擺上去量好鏡頭，再把人放回現在的地方 */
    sit(who){
      if(!out || out.done || K.dead) return; out.done = true; out.who = who; const p0 = Object.assign({}, P), w0 = Object.assign({}, want), t0 = Object.assign({}, tries);
      const was = Object.values(p0).map(x => ({x, p:x.g.position.clone(), y:x.g.rotation.y, k:x.g.scale.x, v:x.g.visible, cur:Object.assign({}, x.a.cur), base:Object.assign({}, x.a.base)}));
      for(const r of [1, 2, 3]){ no[r]++; delete P[r]; want[r] = w0[who[r]] || ""; tries[r] = t0[who[r]] || 0; } for(const r of [1, 2, 3]) if(p0[who[r]]){ P[r] = p0[who[r]]; P[r].at = ""; }
      out.now = true; K.TB.reframe(0); out.now = false;
      for(const o of was){ o.x.g.position.copy(o.p); o.x.g.rotation.y = o.y; o.x.g.scale.setScalar(o.k); o.x.g.visible = o.v; o.x.g.updateMatrixWorld(true); Object.assign(o.x.a.base, o.base); o.x.a.set(o.cur); }
    },
    back(){
      if(!out || K.dead) return; const o = out; out = null; for(const r in P){ P[r].at = ""; live[r] = P[r].a; } if(shot) K.TB.reframe(0); else for(const r in P) seat(+r);
      if(o.late) for(const r of [1, 2, 3]){ const x = o.late[o.who[r]], ch = x && x.ch || ""; if(ch !== want[r]){ want[r] = ch; tries[r] = 0; } } for(const r of [1, 2, 3]) if(want[r] ? !P[r] || P[r].ch !== want[r] : P[r]) come(r); settle(); K.MJ.redraw("plate");
    }
  };
  return {P, body};
}
