/* ============================================================
   排七 — 照伺服器說的演
   ------------------------------------------------------------
   做法同 docs/mahjong/online.js：一條迴圈（pump）從頭跑到尾，只有它會動牌桌；漏了什麼、演到一半出錯、
   離開分頁太久、伺服器說我那一手不算，全部走同一條「整桌照現況重擺」（rebuild），不一個一個補。

   比麻將簡單的地方：伺服器每次都給「這一局從發牌到現在」的每一件事，所以永遠補得回來，不必猜漏了幾件。
   shown＝這一局演到第幾件；s.n − s.ev.length＝這一局開始之前整場已經發生幾件。
   ============================================================ */
import * as E from "./engine.js";
import * as V from "./veil.js";
import { nap } from "../mahjong/net.js";

const LAG_FAST = 2500, LAG_JUMP = 9000;             /* 落後多少就演快一點／直接跳到現在（毫秒） */

/* NET＝../mahjong/net.js；T＝牌桌（table.js）；ui＝介面：
     set(M, G)          換了一局、或整桌重擺：現在這一局長這樣
     deal(first)        發牌（回傳等它演完的 Promise）
     before(e, bot)     這件事要演了
     ask(o, answer)     輪到你；answer(id) 只叫一次
     closeAsk()         不用選了
     result(M, G, first) 這一局打完了。first＝第一次講這一局（要演翻牌）；之後誰按了「下一局」還會再叫
     closeResult() */
export function createOnline({NET, T, ui, rate, hidden}){
  let run = 0, acting = false, last = 0, key = "", shown = 0, G = null, M = null, optim = null, redo = true, asked = -1, flying = -1, told = "", flight = null, cut = () => {}, bell = null, rang = false, tripped = 0, changed = 0, tickAt = 0, was = -1;
  const O = {get G(){ return G; }, get shown(){ const s = NET.mine; return s && key === keyOf(s) ? s.n - s.ev.length + shown : -1; }, get asked(){ return asked; }, get busy(){ return acting || optim !== null; }, rebuilds:0};
  const keyOf = s => s.view.match + ":" + s.view.G.no;
  const ring = () => { rang = true; if(bell){ const b = bell; bell = null; b(); } }, rest = () => rang ? Promise.resolve() : new Promise(r => { bell = r; });
  const close = () => { if(asked >= 0){ asked = -1; ui.closeAsk(); } };

  /* live＝從等人的房間看著牌局開始的：發牌要演。重新整理回來的不演，直接擺成現在的樣子 */
  O.start = live => { O.stop(); run = ++last; key = told = ""; shown = 0; G = M = optim = null; redo = !live; flying = -1; tripped = 0; changed = Date.now(); pump(run); };
  O.stop = () => { if(run) close(); run = 0; asked = -1; ring(); };
  NET.on("hand", () => { if(NET.mine.n !== was){ was = NET.mine.n; changed = Date.now(); } ring(); }); NET.on("room", ring);

  /* 剩下的照平常速度演完，會比「大家看完」晚多少（view.due 是伺服器估的） */
  const behind = s => NET.now() + s.ev.slice(shown).reduce((a, e) => a + V.span(e, !!e.bot), 0) - s.view.due;
  async function rebuild(s){
    /* 牌桌一重擺，還在等動畫的都不會醒來（table.js 的 era）：我那張要是還在飛，先放掉等它的人 */
    close(); cut(); O.rebuilds++; redo = false; optim = null; key = keyOf(s); shown = s.ev.length; G = V.fill(s.view, s.ev); M = s.view.M; if(G.phase !== "over") ui.closeResult();
    ui.set(M, G); await T.load(G, {});
  }
  async function pump(me){
    while(me === run){
      rang = false;
      try{ await follow(me); tripped = 0; }
      catch(e){ console.error(e); redo = true; rang = true; if(++tripped > 2) await nap(Math.min(4000, 300 * tripped)); }
      if(me === run) await rest();
    }
  }
  async function follow(me){
    for(;;){
      if(me !== run) return; const s = NET.mine; if(!s) return close();
      if(key !== keyOf(s)){
        /* 換了一局。看著的人從發牌演起；上一局還沒演完就直接跳過去——結果在計分裡看得到 */
        close(); cut(); ui.closeResult(); optim = null; key = keyOf(s); shown = 1; if(redo || behind(s) > LAG_JUMP){ await rebuild(s); continue; }
        G = V.fill(s.view, s.ev, 1); M = s.view.M; ui.set(M, G); T.speed(rate()); acting = true; try{ await ui.deal(s.ev[0].first); }finally{ acting = false; } continue;
      }
      const left = s.ev.length - shown, lag = left > 0 ? behind(s) : 0;
      if(redo || left < 0 || left > 0 && lag > LAG_JUMP && !hidden()){ await rebuild(s); continue; }
      if(!left) break;
      T.speed(rate() * (lag > LAG_FAST ? 1.8 : 1)); const e = s.ev[shown];
      if(optim !== null){ const same = e.s === 0 && e.id === optim; optim = null; if(same){ await flight; shown++; continue; } redo = true; continue; }      /* 伺服器記的不是我出的那張（斷線太久，電腦替我出了） */
      close(); acting = true; try{ await act(V.uncover(G, e, T.swap), me); }finally{ acting = false; } if(me === run) shown++;
    }
    /* 演到最新了：畫面與現況對一次 */
    const s = NET.mine; if(!s || me !== run || optim !== null) return; const d = V.differ(G, s.view); if(d){ console.warn("重擺：" + d); return rebuild(s).then(ring); }
    M = s.view.M;
    if(G.phase === "over"){ close(); const first = told !== key; if(first){ told = key; V.reveal(G, s.view, T.swap); } return ui.result(M, G, first); }
    const o = E.options(G, 0); if(!o || flying === s.n) return close(); if(asked === s.n) return;
    close(); asked = s.n; ui.ask(o, id => { if(asked === s.n) send(o.play ? "play" : "cover", id, s.n, me); });
  }
  /* 演一件事：引擎的帳先記，再讓牌走過去 */
  async function act(e, me){
    ui.before(e); if(e.bot && !T.REDUCED) await T.wait(V.THINK); if(me !== run) return;
    const ev = E.put(G, e.s, {t:e.t, id:e.id}); await T.show(ev[0]); if(me === run) T.settle();
  }
  async function send(t, id, n, me){
    asked = -1; flying = n; optim = id; let d = null;
    /* 我出的那張先演，不等伺服器。迴圈看到伺服器記的是同一張時會等它飛完，不會兩邊同時動牌桌 */
    flight = Promise.race([act({t, s:0, id}, me).catch(e => { console.error(e); redo = true; }), new Promise(r => { cut = r; })]);
    /* 等的時候桌子可能已經往前走了（其實收到了、回話掉了）：不准再送。n 認得是哪一次，重送不會出兩張 */
    for(let k = 0; k < 5 && me === run && NET.mine && NET.mine.n === n; k++){ d = await NET.api("act", {n, a:{t, id}}); if(d) break; await nap(300 * (k + 1)); }
    await flight; if(me !== run) return; if(flying === n) flying = -1;
    /* 伺服器沒收這一手，桌子也沒往前走：牌拿回手上，重新問一次 */
    if((!d || d.error) && NET.mine && NET.mine.n === n){ optim = null; redo = true; }
    ring();
  }
  /* 看完結算了。送到有人回話為止：只送一次的話，按的那一刻剛好斷網，全桌都在等一個已經按過的人 */
  O.ready = async () => {
    const me = run, hand = G ? G.no : -1, here = () => me === run && G && G.no === hand && G.phase === "over";
    for(let k = 0; here(); k++){ const d = await NET.api("ready", {hand}); if(d) return d; await nap(Math.min(2000, 300 * (k + 1))); }
    return null;
  };

  /* ---- 替整桌看時間 ---- 斷線代打、結算太久沒人按，都要有人敲一下伺服器才會動。線上第一個真人負責，
     其他人每 10 秒的心跳也是 tick（net.js），所以他不見了頂多慢十秒，不會整桌停住 */
  O.beat = () => {
    const R = NET.room, s = NET.mine, t = Date.now(); if(!run || !R || R.phase !== "play" || !s) return; const g = s.view.G; if(g.phase === "play" && g.turn === 0) return;
    const rank = NET.rank(), seat = g.phase === "play" ? NET.around()[g.turn] : null, bot = !!seat && !NET.live(seat);
    if(rank < 0 || rank > 0 && t - changed < 7000 + rank * 3000 || NET.now() < s.view.due - 300 || t - tickAt < (rank ? 5000 : bot ? 700 : 2500)) return;
    tickAt = t; NET.api("tick");
  };
  const timer = setInterval(O.beat, 250);
  O.close = () => { O.stop(); clearInterval(timer); };
  return O;
}
