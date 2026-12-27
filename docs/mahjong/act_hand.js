/* 可以吃碰槓胡時，手牌裡用得到的那幾張抬起來提亮、其餘壓暗。指到某一顆按鈕只亮那一組，指到「過」全部不亮。
   不打光暈：只動抬起（want）跟壓暗（wdim，負的是提亮）。wglow 會在牌邊燒出一圈，Francis 嫌過兩次。
   用法：const h = actHand(K, L, cut)（L＝act_lay.js read 出來的清單；cut＝有牌抬高低變了就叫，給抬著的那幾張），
   h.hot(第幾顆, 指著沒)、h.press(第幾顆)、h.off()。
   K.bag.quiet＝推薦你過：沒指著哪一顆的時候整手都不亮、不壓暗 */
import { isPass } from "./act_lay.js";

const UP = .5, BRIGHT = -.1, SHADE = .42;

export default (K, L, cut) => {
  const no = {hot(){}, press(){}, off(){}}, me = K.MJ.mine, G = K.G, D = K.D;
  if(!me || !D) return no;
  const E = K.E, hand = D.hand[0].concat(D.drawn[0] === null ? [] : [D.drawn[0]]), claim = !me.own && G.claims ? E.kindOf(G.claims.id) : null;
  const chis = me.o.chi || [], kongs = me.own ? me.o.kong : [];
  /* 種類 → 手上的哪幾張；同一種要兩張就給兩張不同的 */
  const take = ks => { const used = []; for(const k of ks){ const id = hand.find(i => E.kindOf(i) === k && !used.includes(i)); if(id !== undefined) used.push(id); } return used; };
  const win = () => {
    const self = !!me.own, tile = self ? E.kindOf(G.p[0].drew) : claim, shape = E.score(G, {seat:0, tile, self, from:self ? 0 : G.claims.from}).shape;
    if(!shape) return hand;                                      /* 花胡沒有「哪一組」可言：整手亮 */
    /* 跟結算頁框「胡的那張」同一個挑法（game.js 的 tallyUp）：含那張的組，有順子刻子就不挑對子 */
    let g = null; for(const x of shape) if(x.includes(tile) && (!g || x[0] !== x[1])) g = x;
    if(!g) return hand;
    if(self) return take(g);                                     /* 自摸：剛摸的那張也在手上，一起亮 */
    const rest = g.slice(); rest.splice(rest.indexOf(tile), 1); return take(rest);
  };
  const of = it => {
    if(isPass(it)) return [];
    if(it.tiles){ const ks = it.tiles.slice(); if(it.got !== null && ks.includes(it.got)) ks.splice(ks.indexOf(it.got), 1); return take(ks); }   /* 選吃法、選槓哪一種：每一組亮自己的 */
    if(it.g === "胡") return win();
    if(it.g === "碰") return take([claim, claim]);
    if(it.g === "槓") return me.own ? kongs.flatMap(x => take(Array(4).fill(x.k))) : take([claim, claim, claim]);   /* 自己這輪可能有好幾種能槓，都要亮；加槓手上只有一張，take 找得到幾張就幾張 */
    if(it.g === "吃") return [...new Set(chis.flatMap(take))];
    return [];
  };
  const per = L.map(of), all = [...new Set(per.flat())];
  /* want 跟牌桌共用：滑鼠滑過手牌、手指點牌時 game.js 會整排重寫（liftOnly），而且滑鼠一離開桌面移上按鈕就全部歸零。
     所以記住自己上一格寫了什麼，跟現在不一樣就是牌桌改的，那個值當「牌桌要的」；最後取兩邊高的那個，誰都不蓋掉誰。
     wdim 只在自己要的值變了才寫：推薦那一題（show_hint.js）也在寫它，每格重寫會把推薦的提亮洗掉 */
  const game = new Map(), wrote = new Map(), dim = new Map(); for(const id of hand){ const t = K.tile(id); game.set(id, t.want); wrote.set(id, t.want); dim.set(id, 0); }
  let user = -1, pin = -1, live = true, high = "";
  const shade = (id, v) => { if(dim.get(id) !== v){ dim.set(id, v); K.tile(id).wdim = v; } };
  const tell = () => { if(!cut) return false; const up = hand.filter(id => K.tile(id).lift > .02), k = up.map(id => id + ":" + K.tile(id).lift.toFixed(2)).join(); if(k !== high){ high = k; cut(up); } return up.length > 0; };
  const apply = () => {
    if(!live || K.dead) return; const i = pin >= 0 ? pin : user, lit = i < 0 ? K.bag.quiet ? [] : all : per[i] || [];
    /* 輪到自己又可以槓（或自摸）時，沒指著按鈕就不壓暗別張：那幾張正要挑一張來打，壓暗會像不能打 */
    const down = !lit.length || me.own && i < 0 ? 0 : SHADE;
    for(const id of hand){ const t = K.tile(id), on = lit.includes(id); if(t.want !== wrote.get(id)) game.set(id, t.want); const w = Math.max(game.get(id), on ? UP : 0); t.want = w; wrote.set(id, w); shade(id, on ? BRIGHT : down); }
  };
  const step = () => { if(!live || K.dead) return; requestAnimationFrame(step); apply(); tell(); };
  /* 牌桌剛改完就馬上補回來：等到下一格才補的話，牌桌那一格已經照 0 走了，滑鼠掃過整排時亮著的牌會跟著抖 */
  const stage = document.getElementById("table"), EV = [[window, "pointermove"], [window, "pointerdown"], [window, "keydown"], [stage, "pointerleave"]]; for(const [o, e] of EV) o.addEventListener(e, apply);
  /* 收了之後牌還要幾格才落回去，缺口要跟著它收到底 */
  const settle = () => { if(!K.dead && tell()) requestAnimationFrame(settle); };
  const off = () => { if(!live) return; live = false; for(const [o, e] of EV) o.removeEventListener(e, apply); for(const id of hand){ const t = K.tile(id); if(t.want !== wrote.get(id)) game.set(id, t.want); t.want = game.get(id); shade(id, 0); } settle(); };
  step();
  return {
    hot(i, on){ if(on) user = i; else if(user === i) user = -1; },
    /* 有好幾種吃法（槓法）的那顆按下去只是攤開來選，還沒決定：那一組留著亮到下一排出來，不然會暗一下又亮 */
    press(i){ if(L[i].sub) pin = i; else off(); },
    off
  };
};
