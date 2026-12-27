/* ============================================================
   桌邊的三個人：誰坐哪張椅子、怎麼換人、鏡頭退多少、名牌放哪
   ------------------------------------------------------------
   人本身在 actor.js，跟著牌局動在 actor_table.js。這裡只管「坐」。

   規矩：先能打，人後到。模型拿不到就是空椅子，那一家的名牌照原本的放。鏡頭一律照有人坐的時候取景，人到不到、拿不拿得到，手牌都不會移動。
   轉手機、改視窗：直拿和橫的椅子不在同一個地方，每次取景重算（seatAll）時一起重擺，人不會留在舊的位置上。
   ============================================================ */
import { THREE, U, PPL, sleep } from "./show_kit.js";
import { actor, facing } from "./actor.js";
import { watch } from "./actor_table.js";

/* 椅子在離桌心 7.55 的地方、椅面在桌面下 .88（table.js 的 chair）；人往前坐一點，手才搆得到自己的牌。k＝整個人的倍率，to＝身體往桌心轉一點。
   三家的臉在畫面上要一樣高：對面那位離鏡頭遠一半，所以他大、左右小一點。倍率差 1.26 倍是量出來的（同一個角色輪流坐三個位子，下巴到頭頂差 1% 以內，每種畫面都成立），改一個另外兩個要一起改。
   他大了以後照椅面坐，頭會高到把鏡頭頂得很遠、整張桌子跟著縮：往下坐 .78，胸口剛好在桌沿上面。坐進椅子裡的那一截被桌子擋住，從我這邊看不到。
   top＝最高的那位頭頂在椅面上多高（18 位、四種畫面都量過，最矮的少四成個單位）。取景一律照最高的算，不看現在坐的是誰：
   照坐著的人算的話，人一到、換一個人，整張桌子和手牌就跟著滑一下。加了更高的人要重量。
   開房、開場那頁（room_live.js）橫的也用這張，進牌桌的時候人才不會忽大忽小；抓位（grab_base.js）、旗子（lian_stand.js）的直拿也讀這裡。
   直拿手機：三家排在畫面上方、離鏡頭一樣遠，倍率也一樣。左右兩位沒有椅子，身體照樣是坐姿，腿被桌沿擋住 */
export const CHAIR = {
  wide:{top:{1:5.22, 2:4.93, 3:5.22}, 1:{p:[6.85, -.88, .1], face:-Math.PI / 2, to:.30, k:.9}, 2:{p:[0, -1.66, -6.75], face:0, to:0, k:1.13}, 3:{p:[-6.85, -.88, .1], face:Math.PI / 2, to:-.30, k:.9}},
  port:{top:{1:5.71, 2:5.71, 3:5.71}, 1:{p:[3.45, -.75, -7.1], face:0, to:-.12, k:.86}, 2:{p:[0, -.75, -7.1], face:0, to:0, k:.86}, 3:{p:[-3.45, -.75, -7.1], face:0, to:.12, k:.86}}
};
/* 他的頭（含頭髮）在房間的哪裡，一串點。剛坐好、還沒開始動的時候記下來：旗子要站在他頭旁邊，當場量的話，他正好歪著頭就會站歪，等他坐正又蓋到字 */
const skull = a => { const L = [], v = new THREE.Vector3(); a.root.updateWorldMatrix(true, true); a.root.traverse(o => { if(!o.isSkinnedMesh) return; const g = o.geometry.attributes, h = o.skeleton.bones.indexOf(a.B.Head); for(let i = 0; i < g.position.count; i += 5) if(g.skinIndex.getX(i) === h && g.skinWeight.getX(i) > .5) L.push(...o.getVertexPosition(i, v).applyMatrix4(o.matrixWorld)); }); return L; };
/* r 家面前那排牌，換算成他自己的座標：n 往桌心、d 多遠、top 上緣多高；eye＝鏡頭在哪（活的，每次用到再換算） */
export const wall = (g, r, eye) => { const s = r === 1 ? [1, 0] : r === 3 ? [-1, 0] : [0, -1], q = g.worldToLocal(new THREE.Vector3(s[0] * 5.2, .5, s[1] * 5.2)), o = g.worldToLocal(new THREE.Vector3(s[0] * 4.2, .5, s[1] * 4.2)), n = o.sub(q).normalize(); return {n, d:q.dot(n), top:q.y, eye}; };
/* 放到 r 那張椅子上。g＝包著 a.root 的那一層 */
export function chair(g, a, r, port, eye){
  const c = CHAIR[port ? "port" : "wide"][r]; g.position.set(...c.p); g.rotation.y = c.face + c.to; g.scale.setScalar(c.k); g.updateMatrixWorld(true); a.wall = null;
  /* 自己那排牌立在離桌心 5.02 的地方，厚 .3、高 .48。直拿時左右兩位坐在畫面上方，牌不在他們面前 */
  if(r === 2 || !port) a.wall = wall(g, r, eye);;
}

export function table(K){
  const S = K.S, P = {}, live = {}, want = {}, no = {1:0, 2:0, 3:0}, tries = {1:0, 2:0, 3:0}, v = new THREE.Vector3(); let key = "", out = null /* 抓位借走了，見最下面 */;
  K.bag.people = P;      /* 喊牌、連莊的旗子要知道人在哪：{座位:{g, a, ch, skull}}，還沒到的沒有 */
  K.on(() => { for(const r of [1, 2, 3]){ no[r]++; drop(r); } PPL.keepOnly("table", []); });      /* 離開牌桌：模型和貼圖都還給系統 */
  const port = () => S.rows === 2, cast = () => [1, 2, 3].filter(r => want[r]);

  /* ---- 坐好 ---- 鏡頭這時候要在原本的取景：臉朝著它 */
  const seat = r => {
    const x = P[r], {g, a} = x; chair(g, a, r, port(), S.camera.position); a.rebase({}); a.rebase(Object.assign(port() ? {lean:2} : {}, facing(g, a, S.camera))); g.visible = true; x.at = key; x.skull = skull(a);
  };
  /* ---- 鏡頭 ---- 原本的取景會把對面那位的頭切掉。寬的退一成、壓低一點（桌子的遠端跟著往下，讓出對面那位的上半身；手機橫拿最矮，壓多一點）；直拿不動。
     然後最高的那個頭頂要在標題列下面，自己的牌架留在原來的高度，兩頭都釘住再退鏡頭 */
  const frame = h => {
    const now = port() + "|" + S.boxW + (h.short ? "s" : ""); h.aim(h.d, h.cv, h.el); S.camera.updateMatrixWorld();
    if(now !== key){ key = now; if(body) body.renew(); } if(!out || out.now /* 借出去的不在椅子上：不擺 */) for(const r in P) if(P[r].at !== key) seat(+r);
    const top = port() ? 46 : h.short ? 6 : 14, cam = S.camera, tan = Math.tan(cam.fov * Math.PI / 360), px = p => (1 - v.copy(p).project(cam).y) / 2 * S.boxH, rack = new THREE.Vector3(0, 0, (S.mz + .75 * S.hs) * U);
    const c = CHAIR[port() ? "port" : "wide"], heads = [1, 2, 3].map(r => new THREE.Vector3(c[r].p[0], c[r].p[1] + c.top[r] * c[r].k, c[r].p[2])), head = () => Math.min(...heads.map(px));
    /* 再近也只到 d0：手機橫拿、很寬的畫面頭頂不會頂到，照著放大的話我的手牌會寬到壓住左下角的計台牌 */
    const tb = px(rack), d0 = h.d * (port() ? 1 : 1.124), el = h.el - (port() ? 0 : h.short ? .22 : .175); let d = d0, cv = h.cv + (port() ? 0 : .62); h.aim(d, cv, el);
    for(let i = 0; i < 40; i++){ const a = head(), b = px(rack); d = Math.max(d0, d * (1 + ((b - a) / (tb - top) - 1) * .7)); h.aim(d, cv, el); cv += (tb - px(rack)) * 2 * d * tan / S.boxH * .8; h.aim(d, cv, el); }
    return {d, cv, el};
  };
  /* ---- 名牌 ---- 原本貼在桌沿，左右兩家有人之後會蓋到臉和手：挪到大腿那裡（椅子扶手前面），對面那位的正好蓋住胸口：挪到他旁邊、畫面左邊那一側（右邊留給連莊的旗子）。
     兩種都不准壓到他自己那排牌：左右的靠外站，對面的站在牌的上緣以上。牌排外側那條稜在畫面上是一條斜線，照名牌的高度量 */
  const px2 = (x, y, z) => { v.set(x, y, z).project(S.camera); return [(v.x + 1) / 2 * S.boxW, (1 - v.y) / 2 * S.boxH]; };
  const tag = ({r, w, h}) => {
    if(!P[r] || port()) return null; if(r === 2) return {x:px2(-1.5, .3, -6.5)[0] - w, y:px2(1.5, .5, -5.2)[1] - 5 - h};
    const s = r === 1 ? 1 : -1, [A, B] = [-3, 3].map(z => px2(s * 4.84, .5, z)); P[r].a.root.localToWorld(v.set(0, .1, 1.25)); const [x, y] = px2(v.x, v.y, v.z), at = q => A[0] + (B[0] - A[0]) * (q - A[1]) / (B[1] - A[1]), e = [at(y - h / 2), at(y + h / 2)];
    return {x:r === 1 ? Math.max(x - w / 2, ...e.map(q => q + 5)) : Math.min(x - w / 2, ...e.map(q => q - 5 - w)), y:y - h / 2};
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
  const plates = document.getElementById("seats"); K.on(() => plates.classList.remove("sat"));
  function settle(ok){
    const any = Object.keys(P).length > 0 || cast().some(r => tries[r] === 0); plates.classList.toggle("sat", any);      /* 手機連線的名牌改成一行（mahjong.css）：兩行高會蓋到人的下巴 */
    if(ok){ K.TB.reframe(0); K.MJ.redraw("plate"); }      /* 鏡頭不會動：借它把剛到的人擺好 */
    PPL.keepOnly("table", [1, 2, 3].map(r => want[r]).concat(out ? out.me : []).filter(Boolean)); K.wake();
  }
  K.over("shot", frame); K.over("plate", tag);
  K.hear("seats", L => { if(out){ out.late = L; return; } for(const r of [1, 2, 3]){ const ch = L[r] && L[r].ch || ""; if(ch === want[r]) continue; want[r] = ch; tries[r] = 0; come(r); } settle(); });

  /* 抓位最後站的地方跟椅子差一點（show_grab.js 有自己的一份位置和大小）：滑過去坐好，不要跳一格 */
  const ease = L => {
    L = L.map(o => Object.assign(o, {p1:o.g.position.clone(), k1:o.g.scale.x, d:Math.atan2(Math.sin(o.g.rotation.y - o.y), Math.cos(o.g.rotation.y - o.y))})).filter(o => o.p.distanceTo(o.p1) > .01 || Math.abs(o.k - o.k1) > .01); if(!L.length) return;
    const put = k => { for(const o of L){ o.g.position.lerpVectors(o.p, o.p1, k); o.g.scale.setScalar(o.k + (o.k1 - o.k) * k); o.g.rotation.y = o.y + o.d * k; } }; put(0); /* 先放回起點：不放的話，第一格會閃一下新位子 */
    const t0 = performance.now(), key0 = key, off = K.tick(() => { const t = key === key0 ? Math.min(1, (performance.now() - t0) / 420) : 1; if(key === key0) put(t * t * (3 - 2 * t)); if(t >= 1) off(); });
  };

  /* ---- 借人 ---- 抓位那一段（show_grab.js）大家要起來走，用的就是已經坐在這裡的三位，不另外載一份。
     借出去的時候這裡照樣載人，但不擺位置、不演。順序：lend → sit（知道要換去哪了）→ back */
  K.bag.sit = {
    /* 還有幾位在路上 */ missing:() => cast().filter(r => !P[r] && tries[r] === 0).length,
    /* got(r, {g, a, ch})：坐在 r 的那位到了；已經在的馬上叫。me＝還有誰的模型先別丟（我自己那一位） */
    lend(got, me){ out = {got, me:[me], now:false, late:null, done:false, who:[0, 1, 2, 3]}; for(const r of [1, 2, 3]){ delete live[r]; if(P[r]){ P[r].a.beat = undefined; /* 桌邊三個人的呼吸是這裡一起數拍子的，借出去就讓他自己數，不然會停在半口氣 */ P[r].a.relax(); got(r, P[r]); } } settle(); },
    /* 換好位子之後的樣子先算出來：who[r]＝坐在 r 的是原本坐哪裡的。擺上去（轉身的角度跟座位有關），再把人放回現在的地方 */
    sit(who){
      if(!out || out.done || K.dead) return; out.done = true; out.who = who; const p0 = Object.assign({}, P), w0 = Object.assign({}, want), t0 = Object.assign({}, tries);
      const was = Object.values(p0).map(x => ({x, p:x.g.position.clone(), y:x.g.rotation.y, k:x.g.scale.x, v:x.g.visible, cur:Object.assign({}, x.a.cur), base:Object.assign({}, x.a.base)}));
      for(const r of [1, 2, 3]){ no[r]++; delete P[r]; want[r] = w0[who[r]] || ""; tries[r] = t0[who[r]] || 0; } for(const r of [1, 2, 3]) if(p0[who[r]]){ P[r] = p0[who[r]]; P[r].at = ""; }
      out.now = true; K.TB.reframe(0); out.now = false;
      for(const o of was){ o.x.g.position.copy(o.p); o.x.g.rotation.y = o.y; o.x.g.scale.setScalar(o.k); o.x.g.visible = o.v; o.x.g.updateMatrixWorld(true); Object.assign(o.x.a.base, o.base); o.x.a.set(o.cur); }
    },
    back(){
      if(!out || K.dead) return; const o = out, was = Object.values(P).map(x => ({g:x.g, p:x.g.position.clone(), k:x.g.scale.x, y:x.g.rotation.y})); out = null; for(const r in P){ P[r].at = ""; live[r] = P[r].a; } K.TB.reframe(0);
      ease(was);
      if(o.late) for(const r of [1, 2, 3]){ const x = o.late[o.who[r]], ch = x && x.ch || ""; if(ch !== want[r]){ want[r] = ch; tries[r] = 0; } } for(const r of [1, 2, 3]) if(want[r] ? !P[r] || P[r].ch !== want[r] : P[r]) come(r); settle(); K.MJ.redraw("plate");
    }
  };
  return {P, body};
}
