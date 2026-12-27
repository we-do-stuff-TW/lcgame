/* 推薦：輪到我打，前三名的牌縫裡透一點光、分三級，最好那張上緣一顆銅珠；可以吃碰槓胡，把建議的那個字染金（「過」也算）。
   算法在 advice.js（只看我自己看得到的牌），光在 halo.js，字在 show_act.js（它來問 K.bag.rec）。
   開關：一個人打看設定，連線看房主開的那一桌（K.tips）。關著就什麼都不做 */
import { reduced } from "./show_kit.js";
import { loop, tween, hand, ease } from "./glow.js";
import { halo, bead } from "./halo.js";
import { advise } from "./advice.js";

/* [亮幾成, 散多開]：牌縫裡一點暖色就好。更亮的被退過兩次；第一、二名再低就分不出誰先誰後 */
const LV = [[.19, .4], [.13, .38], [.08, .36]];

export default K => {
  let G = null, ball = null, best = null, list = [], lit = [], shade = [], seen = "", timer = 0; const k = tween(0), B = K.bag;
  const build = () => { if(!G && K.tips){ G = halo(K, LV.length); ball = bead(K); } };
  const same = a => !!a && !!best && a.t === best.t && a.k === best.k && String(a.pair) === String(best.pair);
  B.rec = it => same(it.a) || it.sub && it.x.sub.some(x => same(x.a)); K.on(() => { B.rec = null; B.quiet = false; });
  const tell = () => { B.quiet = !!best && best.t === "pass"; if(B.recNow) B.recNow(); };
  const clear = () => { clearTimeout(timer); const had = !!best; best = null; list = []; for(const id of lit) K.tile(id).wglow = 0; for(const id of shade) K.tile(id).wdim = 0; lit = []; shade = []; if(G){ G.set([]); ball.m.visible = false; } K.wake(); if(had) tell(); };
  K.on(clear);
  const go = loop(K, () => {
    if(!lit.length) return "stop"; const e = k.v, h = hand(K), key = e.toFixed(3) + h.map(id => K.tile(id).want > 0 ? id : "").join(); if(key === seen) return false; seen = key;
    G.set(list.map(o => ({id:o.id, k:o.k * e, r:o.r * (.45 + .55 * e), bead:o.top ? mt => ball.at(mt, e) : null}))); ball.m.visible = list.some(o => o.top);
    shade = h; for(const id of h){ const t = K.tile(id), o = list.find(x => x.id === id); t.wdim = o ? -.34 * Math.min(1, o.k) * e : 0; t.wglow = o ? .75 * Math.min(1, o.k) * e : 0; } return true;      /* 推薦那張自己提亮（負的壓暗＝提亮） */
  });
  const think = m => {
    clear(); if(!K.tips || !m) return; build(); const t0 = performance.now();
    /* 先讓牌摸進來、字寫出來，再算、再亮 */
    timer = K.later(90, () => { if(K.mine !== m) return; const a = advise(K.G, m.o); if(!a) return;
      timer = K.later(Math.max(0, 260 - (performance.now() - t0)), () => {
        if(K.mine !== m || !K.tips) return; best = a; if(a.t === "discard"){ list = a.list.slice(0, LV.length).map((x, i) => ({id:x.id, k:LV[i][0], r:LV[i][1], top:!i})); lit = list.map(o => o.id); seen = ""; k.to(0, 1); k.to(1, reduced ? 1 : 420, ease.out); go(); }
        tell(); K.SND.sfx.hover({}); }); });
  };
  K.hear("ask", think); K.hear("answer restore deal settle", (v, t) => { if(t !== "restore" || !K.mine) clear(); });
  /* 打到一半開關推薦牌（連線是房主動的） */
  let was = K.tips; K.hear("tips room", () => { if(K.tips === was) return; was = K.tips; if(was){ build(); think(K.mine); } else clear(); });
  build();
};
