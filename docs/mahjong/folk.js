/* 換頁時，同一個人從上一頁坐著的樣子接到這一頁。
   等待的畫面和牌桌、抓位，同一位坐的地方、大小、手放哪裡、頭轉哪邊都差一點（直拿的房間他大四成；抓位要起來走，四個人一樣大）。
   兩頁各擺各的，淡過去那半秒臉就是兩層疊在一起，看起來像鬧鬼。先擺成上一頁最後那一格的樣子，掀開來才是同一張畫；
   那張圖整張淡掉了（seam.up）才慢慢換過去。早一步都不行：圖還在，人一動就是兩層。

   上一頁怎麼交：K.own(seam.people(() => [entry(r, ch, g, a), …]))。g＝包著 a.root 的那一層，a＝actor()。抄圖的那一刻才問，所以給的是當時的。
   這一頁怎麼接：const go = carry(f, a)，之後每一格 go({x, y, z, yaw, k}, e)：給「這一頁要他在哪」，回「現在該在哪」。e＝1 就完全是這一頁的。h＝手走到哪，不給就跟 e 一樣。
   牌桌直接叫 sitDown（下面） */
import { seam } from "./seam.js";
const HAND = /^[lr][a-z]$/;      /* 兩隻手的欄位：l／r 加一個字母（actor.js 的 HAND）。身體的幾個都是整個字 */
const HEAD = /^(look|nod|tilt)$/;
const RELAX = 480;               /* 手放回桌上多久。跟桌邊的人自己把手放下一樣（actor.js 的 relax） */

export const entry = (r, ch, g, a) => ({r, ch, x:g.position.x, y:g.position.y, z:g.position.z, yaw:g.rotation.y, k:g.scale.x, cur:{...a.cur}});
/* whole＝身體和頭也一起。它們自己有彈簧，只擺回上一頁的姿勢、不改「平常的樣子」的話，下一格就自己彈過去了，圖都還沒淡掉。
   等待的畫面自己收桌的時候沒有圖蓋著，讓彈簧帶就好，不用給 */
export function carry(f, a, whole){
  /* 手是擱在桌上的，離桌面多高用他自己的倍率算：人在變大變小的時候，手的位置要用同一個 e 一起換，不然手會先陷進桌子裡 */
  const to = {...a.base}, desk = a.desk, air = a.breathe, all = Object.keys(to).filter(n => f.cur[n] !== undefined), hands = all.filter(n => HAND.test(n)), body = whole ? all.filter(n => !HAND.test(n)) : []; a.set(f.cur);
  /* 中途別人重新擺過他（轉手機、改視窗會整個重坐）：那一欄就是別人的了，不要再寫回來 */
  const put = {}, lay = (n, v) => { if(n in put && a.base[n] !== put[n]) return; a.base[n] = put[n] = v; }, m = (x, y, e) => e >= 1 ? y : x + (y - x) * e;
  let mine = hands, high;
  const go = (o, e, h = e) => {
    for(const n of mine) lay(n, m(f.cur[n], to[n], h)); for(const n of body) lay(n, m(f.cur[n], to[n], e)); if(whole) a.breathe = air && e > 0;      /* 圖還在的時候連呼吸都先停 */
    const d = f.yaw - o.yaw, q = e >= 1 ? o : {x:m(f.x, o.x, e), y:m(f.y, o.y, e), z:m(f.z, o.z, e), k:m(f.k, o.k, e), yaw:o.yaw + (d - Math.round(d / Math.PI / 2) * Math.PI * 2) * (1 - e)};
    if(high === undefined || a.desk === high) a.desk = high = e >= 1 ? desk : -q.y / q.k; return q;
  };
  /* 手不等 e 了，現在就自己走回桌上 */
  go.hands = () => { for(const n of hands) lay(n, to[n]); mine = []; a.play("relax", {T:RELAX}); };
  /* 不接了，剩下的照他自己的。身體歪的那幾欄沒有別人會重寫，要還；頭是重新坐好的人自己算的，不碰 */
  go.quit = () => { for(const n of body) if(!HEAD.test(n)) lay(n, to[n]); a.breathe = air; if(a.desk === high) a.desk = desk; };
  return go;
}

/* 牌桌：人已經坐在自己的椅子上了（people.js），從上一頁的樣子換成坐在這裡的樣子。K＝管坐的那一題（show_sit.js），L＝seam.meet()。
   一位一位接：他一到就先擺好；圖都掀掉了才到的，直接坐著就好 */
const BACK = 520, soft = t => t * t * t * (10 - 15 * t + 6 * t * t);
export function sitDown(K, L){
  const W = L.map(f => ({f})), P = () => K.bag.people || {}; let t0 = 0; if(!W.length) return;
  const off = K.tick((s, ms) => {
    const up = !t0 && seam.up /* 換好之前又走了、又蓋起來：不倒回去 */, e = up ? 0 : soft(Math.min(1, (ms - (t0 = t0 || ms)) / BACK));
    for(const w of W.slice()){
      const x = P()[w.f.r], done = () => W.splice(W.indexOf(w), 1);
      if(!w.go){
        if(!x){ if(!up) done(); continue; } if(!up || x.ch !== w.f.ch || x.a.acting /* 已經在打牌了：不打斷他 */){ done(); continue; }
        const g = x.g; w.x = x; w.at = x.at; w.o = {x:g.position.x, y:g.position.y, z:g.position.z, yaw:g.rotation.y, k:g.scale.x}; w.go = carry(w.f, x.a, true);
      }
      if(x !== w.x || x.at !== w.at){ w.go.quit(); done(); continue; }      /* 換人了、轉了手機：已經重新坐好 */
      const {g, a} = x, q = w.go(w.o, e, 0); g.position.set(q.x, q.y, q.z); g.rotation.y = q.yaw; g.scale.setScalar(q.k);
      /* 正在摸牌、打牌的：收手要放回哪裡，開始做的時候就記下了，這時候改他會跳一下。手先不動，等他做完再自己放回去 */
      if(!up && !w.free && !a.acting){ w.free = true; w.go.hands(); }
      if(e >= 1 && w.free) done();
    }
    if(!W.length) off();
  });
}
