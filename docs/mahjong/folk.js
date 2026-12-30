/* 換頁時，同一個人從上一頁坐著的樣子接到這一頁。
   等待的畫面和牌桌、抓位，同一位坐的地方、大小、手放哪裡都差一點（直拿的房間他大四成；抓位要起來走，四個人一樣大）。
   兩頁各擺各的，淡過去那半秒臉就是兩層疊在一起，看起來像鬧鬼。先擺成上一頁最後那一格的樣子，掀開來才是同一張畫，鏡頭在滑的時候再慢慢換過去。

   上一頁怎麼交：K.own(seam.people(() => [entry(r, ch, g, a), …]))。g＝包著 a.root 的那一層，a＝actor()。抄圖的那一刻才問，所以給的是當時的。
   這一頁怎麼接：const go = carry(f, a)，之後每一格 go({x, y, z, yaw, k}, e)：給「這一頁要他在哪」，回「現在該在哪」。e＝1 就完全是這一頁的 */
const HAND = /^[lr][a-z]$/;      /* 兩隻手的欄位：l／r 加一個字母（actor.js 的 HAND）。身體的幾個都是整個字 */

export const entry = (r, ch, g, a) => ({r, ch, x:g.position.x, y:g.position.y, z:g.position.z, yaw:g.rotation.y, k:g.scale.x, cur:{...a.cur}});
export function carry(f, a){
  /* 手是擱在桌上的，離桌面多高用他自己的倍率算：人在變大變小的時候，手的位置要用同一個 e 一起換，不然手會先陷進桌子裡。
     身體和頭自己有彈簧，擺回上一頁的姿勢就會自己過去，不碰 */
  const to = {...a.base}, hands = Object.keys(to).filter(n => HAND.test(n) && f.cur[n] !== undefined), desk = a.desk; a.set(f.cur);
  return (o, e) => {
    const m = (x, y) => x + (y - x) * e; if(e >= 1){ for(const n of hands) a.base[n] = to[n]; a.desk = desk; return o; }
    const d = f.yaw - o.yaw, q = {x:m(f.x, o.x), y:m(f.y, o.y), z:m(f.z, o.z), k:m(f.k, o.k), yaw:o.yaw + (d - Math.round(d / Math.PI / 2) * Math.PI * 2) * (1 - e)};
    for(const n of hands) a.base[n] = m(f.cur[n], to[n]); a.desk = -q.y / q.k; return q;
  };
}
