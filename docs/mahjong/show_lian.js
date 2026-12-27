/* 連莊：莊家身邊立起戲台的旗子，連一次多開一幅。換人當莊就收掉。
   三種布都接好了，換一種只改 WAY：a 廟裡的繡帳、b 戲台帥旗、c 藍染暖簾 */
import { quick } from "./lian_kit.js";
import { talk } from "./lian_stand.js";
const WAY = "a", FILE = {a:() => import("./lian_flag_a.js"), b:() => import("./lian_flag_b.js"), c:() => import("./lian_flag_c.js")};

export default K => {
  const S = K.S; let T = null, who = -1, n = 0, seen = "", me = 0, timer = 0, make = null, past = null;
  const goal = () => K.G && K.G !== past && K.G.streak > 0 ? {who:K.G.dealer, n:K.G.streak} : null;
  /* 站的位置跟著這些東西走：變了就重擺一次，直接擺好、不重演 */
  const place = () => { const P = K.bag.people && K.bag.people[who]; return [innerWidth, innerHeight, K.port, P ? P.ch : "", !!talk()].join(); };
  const still = () => Math.abs(S.now.d - S.shot.d) < .01 && Math.abs(S.now.cv - S.shot.cv) < .01;      /* 鏡頭走到定位了：位置是照畫面量的，走到一半量會歪 */
  const fit = () => { if(!K.dead && K.bag.refit) K.bag.refit(); };      /* 直拿時我自己連莊：計台牌那一排要讓出旗子的寬 */
  const drop = () => { if(!T) return; const old = T; T = null; who = -1; seen = ""; old.kill(); old.free(); K.wake(); fit(); };
  async function sync(calm){
    clearTimeout(timer); const g = goal(), turn = ++me; if(!g) return drop(); if(T && (who !== g.who || g.n < n)) drop();      /* 同一個人但變少了：斷線的時候莊輪過一圈又回到他。整套重掛，不然字寫連一、旗子和燈籠還是上次的 */
    if(!K.D) return; if(!still()){ timer = K.later(200, () => sync(calm)); return; }
    if(!make) make = (await FILE[WAY]()).default; K.live(); if(turn !== me) return;
    const moved = T && seen !== place(), old = T; if(T && !moved && n === g.n) return;
    who = g.who; if(!T || moved){ seen = place(); const next = await make({K, who, people:K.bag.people || {}}); K.live(); if(turn !== me) return next.kill(), next.free(); T = next; }
    n = g.n; fit(); if(old && moved){ old.kill(); old.free(); if(who === 0) fit(); } quick.on = !!(calm || moved); try{ await T.to(n, T !== old); }finally{ quick.on = false; }
  }
  K.hear("restore", () => sync(true)); K.hear("deal", () => sync(false)); K.hear("dealt", () => sync(false));
  const soon = () => { clearTimeout(timer); timer = K.later(420, () => sync(true)); }; K.hear("size seats pong:done chi:done kong:done", () => { if(T || goal()) soon(); });
  /* 人比牌局晚到：坐下來之後頭的高度才量得準。看幾次就好 */
  const late = i => K.later(2500, () => { if(T && seen !== place()) soon(); if(i) late(i - 1); }); late(8);
  /* 再打一場先抓位，這時桌上那一局還是上一場的：旗子收掉，那一局不再算數（不記下來的話，座位一動又會照舊的插回去） */
  K.bag.furl = () => { clearTimeout(timer); me++; past = K.G; drop(); };
  K.on(drop);
};
