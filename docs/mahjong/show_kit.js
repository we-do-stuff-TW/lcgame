/* ============================================================
   牌桌上的演出：掛上去、拆乾淨的工具箱
   ------------------------------------------------------------
   每一題（show_*.js）是一個模組：export default K => {…}。進那一頁時掛上，離開時整個拆掉。
   所有加出來的東西都要經過 K（畫面、立體物件、計時器、蓋掉的位置），離開時它照相反的順序收，不靠每一題自己記得。

   一題壞了只拆那一題：它那一塊回到原本的樣子，牌局照打。所以主線（game.js）叫這裡的任何一支都不會丟例外、不會卡住。

   牌局發生什麼事一律從牌桌（table.js）聽，一個人打和連線走的是同一條，模組不必知道現在是哪一種。

   ---- 事件（K.hear）----
     restore(G)   整桌照現況擺好了：剛坐回來、斷線接回來、落後太多直接跳到現在。中間發生過什麼不會補講，照 K.G 重畫就對了。
                  掛上去的時候牌已經在打，也會馬上收到一次
     deal(G)      要開新的一局：舊的牌還在桌上，正要收　　dealt(G) 洗好、骰子停了，接著發牌
     take sort flower draw turn discard chi pong kong over   正要演這一件（內容見 接口）　　後面加 :done＝演完了
     ting({waits})  我剛聽牌（waits＝聽哪幾種）
     ask({own, o, until, total})  輪到我選：own 出牌還是要不要吃碰；o 引擎給的選項；until 倒數到什麼時候　　answer({a}) 選了，或不用選了
     settle({…})  結算頁畫好、剛露出來　　settled() 結算頁關了　　final({box, btn}) 整場的結果
     seats([{r, ch, name, kind, away}…])  誰坐哪裡、叫什麼、誰斷線　　size() 視窗變了、牌桌重擺好了
     names()      角色的名字載到了　　swap({a, b})  兩張蓋著的牌對調編號（連線時翻開別家的牌才有）：自己記著編號的要跟著換
   ============================================================ */
import * as THREE from "three";
import { GLYPH } from "./glyphs.js";
import { GLYPH2 } from "./glyphs2.js";
import * as PPL from "./people_store.js";

export { THREE, PPL };
export const U = .36, SEATQ = [0, 1, 2, 3].map(r => new THREE.Quaternion().setFromEuler(new THREE.Euler(0, r * Math.PI / 2, 0)));
export const reduced = matchMedia("(prefers-reduced-motion:reduce)").matches;
export const sleep = ms => new Promise(r => setTimeout(r, ms));
/* 換到一頁，最多等它站好多久。大廳那塊灰底（game.js 的 dawn）跟下面的 stood 用同一個數字：各等各的話，灰底掀開了兩邊都還沒有東西 */
export const STAND = 1500;
/* 等待畫面：立體的站好了（w）才把原本那一頁的遮拿掉（show），那時候它已經藏在立體的後面。以前是先拿掉再等，立體的晚到的時候，會先看到平面的房間頁，過幾秒整頁換掉。
   從進這一頁算起超過 STAND 還沒站好才露出原本那一頁：要用的東西它都有。站不起來（丟例外）也會露。
   cloak 遮上，回傳的那支就是 show。檔案晚到、它已經露出來給人用了，就不遮：遮了會先變成一張空桌子，還把打到一半的字抽走。立體的好了直接蓋上去 */
export const cloak = (K, old) => { if(performance.now() - K.came >= STAND) return () => {}; const show = K.own(() => old.style.removeProperty("visibility")); old.style.visibility = "hidden"; return show; };
export const stood = async (K, w, show) => { const t = K.later(Math.max(0, STAND - (performance.now() - K.came)), show); try{ return await w; }finally{ clearTimeout(t); show(); } };
const all = Object.assign({}, GLYPH, GLYPH2);
export const glyphPath = ch => all[ch][0];
export const glyph = (ch, w) => `<svg viewBox="-520 -520 1040 1040" stroke-width="${w || 26}" stroke-linejoin="round" aria-hidden="true"><path d="${all[ch][0]}"/></svg>`;
const LATE = ["seats", "menu", "restore", "draw", "ask"];      /* 半路掛上來要補的，照這個順序（Kit 的 late） */
/* 已經拆掉的模組，等到一半的程式醒過來還想加東西：丟這個讓它停手。不是錯誤，不報 */
export class Gone extends Error { get name(){ return "Gone"; } }      /* 名字寫死：併檔壓縮會把類別改名，隔一份的程式只能認名字 */

/* game＝window.MJ 那一包；list＝show.js 的 SHOWS；only＝網址上的 ?show= */
export function createShow({game, list, only}){
  const TB = game.TB, SND = game.SND, S = TB.debug().S, kits = [], use = list.filter(x => only === null || only === undefined || only.split(",").includes(x.name));
  let page = "", turn = 0, bag = {}, last = 0, came = 0 /* 什麼時候進這一頁的 */, ready = Promise.resolve();
  const files = new Map(), mods = {}, file = x => { if(!files.has(x.name)) files.set(x.name, x.load().then(m => mods[x.name] = m).catch(e => { console.warn("這一題載不到 " + x.name, e && e.message || e); files.delete(x.name); return null; })); return files.get(x.name); };

  /* ---- 一題壞了只拆那一題 ---- */
  const fail = (k, e) => { if(!(e instanceof Gone)) console.error("[" + k.name + "] 拆掉了", e); k.end(); };
  const safe = (k, f, ...a) => { if(k.dead) return; try{ const r = f(...a); if(r && typeof r.then === "function") r.then(null, e => fail(k, e)); return r; }catch(e){ fail(k, e); } };
  addEventListener("unhandledrejection", e => { if(e.reason instanceof Gone) e.preventDefault(); });
  addEventListener("error", e => { if(e.error instanceof Gone) e.preventDefault(); });

  /* ---- 每一格 ---- 全部模組的 K.tick 都在牌桌那一格裡：牌走完、還沒畫之前。自己另外排一個迴圈的話，輪到的時候這一格已經畫完了，人和光永遠比牌慢一格 */
  TB.setOnTick(t => {
    const dt = Math.min(.1, last ? (t - last) / 1000 : .016); last = 0;
    for(const k of kits.slice()) for(const f of [...k.ticks]){ last = t; if(safe(k, f, (t - k.t0) / 1000, t, dt) !== false) S.dirty = Math.max(S.dirty, 2); }
  });
  /* 真的要畫的那一格、畫之前最後一刻。牌桌剛寫好的位置要蓋掉的（牌跟著手走）掛 K.draw */
  TB.setOnDraw(t => { for(const k of kits.slice()) for(const f of [...k.draws]) safe(k, f, t); });
  TB.setShot(h => H.ask("shot", h)); TB.setOnFit(() => H.emit("size")); if(TB.setOnSwap) TB.setOnSwap((a, b) => H.emit("swap", {a, b}));

  /* ---- 聲音 ---- 牌桌叫 sfx 的時候先問模組要不要接手。一支聲音只包一次，模組來來去去不動到原本那支 */
  const ears = {}, wrap = n => {
    if(ears[n]) return ears[n]; const L = ears[n] = [], raw = SND.sfx[n]; if(!raw) return L;
    SND.sfx[n] = o => { const go = i => o2 => { for(let j = i; j >= 0; j--){ const x = L[j]; if(!x || x.k.dead) continue; return safe(x.k, x.f, o2, go(j - 1)); } return raw(o2); }; return go(L.length - 1)(o); }; return L;
  };

  class Kit {
    constructor(name){
      Object.assign(this, {name, MJ:game, TB, E:game.E, SND, S, THREE, store:PPL, reduced, undo:[], ticks:new Set(), draws:new Set(), ears:{}, slots:{}, gates:{}, dead:false, t0:performance.now(), came});
      this.gone = new Promise(r => { this.bye = r; });
    }
    get D(){ return TB.view(); }                     /* 牌桌現在擺成什麼樣 */
    get G(){ return game.G; }                        /* 引擎的牌局。連線時別人的牌是假的編號 */
    get M(){ return game.M; }
    get mine(){ return game.mine; }                  /* 有值＝正在等我選 */
    get net(){ return game.on; }                     /* 連線的桌子 */
    get port(){ return innerWidth / innerHeight < 1.02; }
    get short(){ return innerHeight < 520; }
    get slow(){ return TB.fps().tier === "low"; }    /* 這台吃力：能省就省 */
    get bag(){ return bag; }                         /* 同一頁的模組之間放東西的地方，離開就換一個新的 */
    seat(r){ return game.seat(r); }                  /* {r, ch, name, kind:"me"|"human"|"ai", av, away} */

    /* ---- 收拾 ---- on(f)＝拆掉的時候叫 f。已經拆掉了才來加的當場收掉、停手 */
    live(){ if(this.dead) throw new Gone(); }
    on(f){ if(this.dead){ try{ f(); }catch(e){ console.error(e); } throw new Gone(); } this.undo.push(f); return f; }
    /* 提早收：跟 on 成對，回傳的那支叫了就不會在拆掉時再叫一次 */
    own(f){ this.on(f); return () => { const i = this.undo.indexOf(f); if(i >= 0){ this.undo.splice(i, 1); f(); } }; }
    end(){
      if(this.dead) return; this.dead = true; const i = kits.indexOf(this); if(i >= 0) kits.splice(i, 1);
      for(const f of this.undo.splice(0).reverse()) try{ f(); }catch(e){ console.error(e); }
      this.ticks.clear(); this.draws.clear(); if(this.slots.shot) TB.reframe(0); this.ears = {}; this.gates = {}; const had = Object.keys(this.slots); this.slots = {}; S.dirty = 6; this.bye();
      for(const s of had) if(game.redraw) game.redraw(s);      /* 它蓋掉的那一塊畫回原本的樣子 */
    }

    /* ---- 加東西 ---- */
    add(html, parent){ const t = document.createElement("template"); t.innerHTML = html.trim(); const n = [...t.content.childNodes]; (parent || document.body).append(...n); this.on(() => n.forEach(x => x.remove())); return n[0]; }
    css(text){ const s = document.createElement("style"); s.textContent = text; document.head.append(s); this.on(() => s.remove()); return s; }
    cls(name){ document.body.classList.add(name); this.on(() => document.body.classList.remove(name)); }
    /* 往牌桌裡加立體的東西，拆掉時幾何、材質一起丟（貼圖是共用的，不丟；自己做的貼圖設 texture.__own = true）。world＝房間的單位；不給＝牌的單位（一張牌寬 1） */
    put(o, world){ (world ? S.scene : S.deck).add(o); this.on(() => { o.removeFromParent(); o.traverse && o.traverse(x => { if(x.geometry) x.geometry.dispose(); for(const m of [].concat(x.material || [])){ if(m.map && m.map.__own) m.map.dispose(); if(m.dispose) m.dispose(); } }); }); this.wake(); return o; }
    listen(target, type, f, o){ const g = e => safe(this, f, e); target.addEventListener(type, g, o); return this.own(() => target.removeEventListener(type, g, o)); }

    /* ---- 時間 ---- 全部是牆上的時間（毫秒）；要跟著牌局速度走的用 TB.clock() */
    wake(){ S.dirty = Math.max(S.dirty, 4); }
    /* 每一格叫 f(掛上之後幾秒, 現在幾毫秒, 這一格幾秒)。回 false＝這一格沒有東西動，不用重畫（省電，能回就回） */
    tick(f){ this.live(); this.ticks.add(f); return () => this.ticks.delete(f); }
    draw(f){ this.live(); this.draws.add(f); return () => this.draws.delete(f); }
    later(ms, f){ const t = setTimeout(() => safe(this, f), ms); this.on(() => clearTimeout(t)); return t; }
    async wait(ms){ await sleep(ms); this.live(); }

    /* ---- 牌 ---- 一張：位置 p、方向 q、大小 s、抬起來 lift；亮 wglow、暗 wdim、抬 want 是「想要的值」，牌桌自己慢慢走過去 */
    tile(id){ return S.tiles[id]; }
    tilePos(id, out){ const t = this.tile(id); return (out || new THREE.Vector3()).set(0, t.lift * .42 * t.s, 0).applyQuaternion(t.q).add(t.p); }
    flat(r, lx, lz, y){ const p = new THREE.Vector3(lx, y === undefined ? .3 : y, lz).applyQuaternion(SEATQ[r]), q = SEATQ[r].clone().multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(-Math.PI / 2, 0, 0))); return {p, q, s:1}; }

    /* ---- 接牌局 ---- */
    /* 聽事件。types 空格分開好幾個；"*"＝全部。f(內容, 哪一種)。掛上時已經成立的（牌在打、正在等我選）馬上補叫一次 */
    hear(types, f){
      this.live(); const L = types.split(" "); for(const t of L) (this.ears[t] = this.ears[t] || []).push(f);
      let on = true; for(const t of LATE) if(t !== "draw" && (L.includes(t) || L.includes("*"))) this.late(t, () => { const v = on && game.now(t); if(v) safe(this, f, v, t); });
      return () => { on = false; for(const t of L) if(this.ears[t]) this.ears[t] = this.ears[t].filter(x => x !== f); };
    }
    /* 檔案比牌局晚到（慢網路、重新整理）：錯過的補講一次。要等這一題登記完，再照牌局真的發生的順序講：誰坐哪裡 → 整桌擺好了 → 它接手的那幾塊畫一次 → 正在等我選。
       ⚠️ 以前是照登記的順序各講各的：先聽到「等我選」亮了燈、畫了字，才聽到「整桌擺好了」又收掉，「碰／過」整排不見，只能等時間到 */
    late(t, f){ if(!this.owe){ this.owe = []; queueMicrotask(() => { const L = this.owe; this.owe = null; for(const w of LATE) for(const [k, g] of L) if(k === w && !this.dead) g(); }); } this.owe.push([t, f]); }
    /* 蓋掉某一塊的畫法。f 回 true（或要的值）＝我畫了；回空的＝這次不管，照原本的。有哪幾塊見 接口 */
    over(slot, f){ this.live(); this.slots[slot] = f; if(slot === "shot") TB.reframe(game.now("restore") ? 500 : 0) /* 這一局的牌還沒擺出來：直接到位，不要讓人看到桌子在滑 */; else this.late("draw", () => { if(this.slots[slot] === f && game.redraw) game.redraw(slot); }); return () => { if(this.slots[slot] !== f) return; delete this.slots[slot]; if(slot === "shot") TB.reframe(500); else if(game.redraw) game.redraw(slot); }; }
    /* 讓牌局等我一下：f(ctx) 回 Promise。⚠️ 要在第一個 await 之前掛好，不然那一次就不等 */
    gate(name, f){ this.live(); this.gates[name] = f; return () => { delete this.gates[name]; }; }
    sfx(n, f){ this.live(); const L = wrap(n), x = {k:this, f}; L.push(x); return this.own(() => { const i = L.indexOf(x); if(i >= 0) L.splice(i, 1); }); }
  }

  /* ---- 掛上、拆掉 ---- */
  const H = {
    get page(){ return page; }, get kits(){ return kits.map(k => k.name); }, get bag(){ return bag; },
    kit:name => kits.find(k => k.name === name) || null,
    load(){ return Promise.all(use.map(file)); },    /* 先在背後把檔案拿好 */
    /* 有沒有哪一題說它會做這件事（檔案裡 export const 那個字 = true）。那一頁還沒掛上也問得到 */
    can:what => use.some(x => mods[x.name] && mods[x.name][what] === true),
    enter(p){
      if(p === page) return ready; page = p; came = performance.now(); const me = ++turn; for(const k of kits.slice().reverse()) k.end(); kits.length = 0; bag = {}; const L = use.filter(x => x.at === p);
      return ready = !p || !L.length ? Promise.resolve() : Promise.all(L.map(file)).then(ms => { ms.forEach((m, i) => { if(me !== turn || !m) return; const k = new Kit(L[i].name); kits.push(k); safe(k, m.default, k); }); });
    },
    /* 這一頁的模組都掛好了（最多等 ms） */
    ready:ms => Promise.race([ready, sleep(ms)]),
    emit(type, v){ for(const k of kits.slice()) for(const f of (k.ears[type] || []).concat(k.ears["*"] || [])) safe(k, f, v, type); },
    has:slot => kits.some(k => k.slots[slot] || k.gates[slot]),
    /* 問有沒有人要畫這一塊：後掛的先問。都不要就回空的 */
    ask(slot, ...a){ for(const k of kits.slice().reverse()){ const f = k.slots[slot]; if(!f) continue; const v = safe(k, f, ...a); if(v !== undefined && v !== null && v !== false) return v; } },
    /* 等有掛的人演完。ms 到了還沒演完就把那一題拆掉，牌局先走。回最後一個有給的東西。
       keep＝到了不拆、直接往下走：這一頁馬上就要換掉的時候用。拆了反而露出它底下原本那一頁，剛好在要抄最後一格的時候 */
    async gate(name, ctx, ms, keep){
      let out = null;
      for(const k of kits.slice()){ const f = k.gates[name]; if(!f || k.dead) continue; let t = 0; const cap = new Promise(r => { t = setTimeout(r, ms, "cap"); });
        const v = await Promise.race([Promise.resolve(safe(k, f, ctx)).catch(() => null), k.gone, cap]); clearTimeout(t); if(v === "cap"){ if(!keep) fail(k, new Error("「" + name + "」演太久")); }else if(v) out = v; }
      return out;
    }
  };
  return H;
}
