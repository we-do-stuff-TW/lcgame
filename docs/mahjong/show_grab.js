/* 抓位：每一場開始前抓風牌，決定誰坐哪裡、誰起莊。
   結果進來之前就定好了（一個人打是 game.js 抽的，連線是伺服器抽的），這裡只負責演：不演、演到一半壞掉、演太久，照樣照結果開打。
   一場一個自己的小範圍：演完整個收掉，再打一場就從頭再來 */
import { play } from "./grab_disc.js";
import { ready } from "./grab_ready.js";
import { seam } from "./seam.js";

/* 有這一行，單機才會先抓位再開打、連線開桌才會請伺服器抓位 */
export const grab = true;

/* 這一次抓位自己的工具箱：用法跟 K 一樣，收拾只收這一次加的。K 拆掉的時候跟著收 */
function scope(K, house){
  const J = Object.create(K); let dead = false;
  Object.defineProperty(J, "dead", {get:() => dead || K.dead});
  Object.assign(J, {root:K, undo:[], house,
    tick(f){ J.live(); const off = K.tick(f); J.on(off); return off; },
    draw(f){ J.live(); const off = K.draw(f); J.on(off); return off; },
    hear(t, f){ J.live(); const off = K.hear(t, f); J.on(off); return off; },
    end(){ if(dead) return; dead = true; const i = K.undo.indexOf(J.end); if(i >= 0) K.undo.splice(i, 1); for(const f of J.undo.splice(0).reverse()) try{ f(); }catch(e){ console.error(e); } K.S.dirty = 6; }
  });
  K.on(J.end); return J;
}

export default K => {
  /* 換了位子之後整場都從新的那一邊看，房間是轉過去的：留到下一次抓位、或離開牌桌才轉回來 */
  const left = [], tidy = () => { for(const f of left.splice(0).reverse()) f(); }; let last = null; K.on(tidy);
  /* 等待的畫面先備好的那一盒：接回打到一半的桌子、離開牌桌就用不到了。整場打完、停在結果那一頁的時候先備下一場的 */
  K.on(ready.drop); K.hear("restore dealt", ready.drop); K.hear("final", () => { if(!K.net) ready.start(K, () => K.MJ.SHOW.can("grab"), true); });
  K.gate("grab", ({grab:g, seats}) => {
    if(last) last.end(); tidy(); if(K.bag.furl) K.bag.furl(); const kit = ready.take(K), J = last = scope(K, f => left.push(f)), t0 = performance.now(), sit = K.bag.sit; let ok; const over = new Promise(r => { ok = r; }); J.on(ok); J.on(() => kit.drop());
    /* 保險：演太久就自己收掉，收得比外面那道（50 秒整題拆掉）乾淨 */ J.later(47000, J.end);
    (async () => {
      /* 上一頁的畫面蓋著，底下才搬得動（seam.js）。演不成也要掀開 */ seam.hold(J.TB); J.on(() => seam.land());
      /* 桌邊的人還在路上就等一下下，還沒到的晚點自己走進來 */ const people = async () => { while(sit && sit.missing() && performance.now() - t0 < 1200) await J.wait(12); }; await Promise.all([people(), kit.finish(J)]);
      await play(J, {g, names:seats.map(s => s.name), ch:seats[0].ch, t0, kit});
    })().catch(e => { if(!J.dead) console.error("抓位沒演完，照抽好的開打", e); }).then(J.end);
    return over;
  });
};
