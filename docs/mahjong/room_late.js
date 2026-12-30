/* 按了「開始」，伺服器一直沒回的時候等待畫面（room_scene.js）怎麼辦。
   桌上一收，外面的字也跟著收乾淨（換頁抄走的那一格上面不能有字）。平常不到一秒就換頁；網路慢的時候最久要等八秒（net.js 的 TMO），那八秒整頁只剩一張空桌子，像當掉，想走也看不到「離開房間」。
   所以送出去一秒半還沒回，上面那排和那句話就回來，離開按得到，其他的照樣收著。伺服器說開了、沒開成，都不用再等。
   從送出去那一刻算，不是按下去：只有我一個人的時候牌要收大半秒才送，從按下去算的話，伺服器一秒回來也會閃一下「連線中」。
   收字（.r2.off）是 room_scene.js 自己的，這裡的規則寫得比它重，蓋得過去。

     say()   上面那句話：出了事就說什麼事，沒事但等很久了說「連線中」
     wait()  送出去了，開始等     done()  不用等了。字要不要跟著換由 room_scene.js 決定：馬上要換頁的讓它跟整層一起淡掉，沒開成的再 say() 一次 */
const SLOW = 1500;

export function overdue(K, A, D){
  const e = D.querySelector(".r2-msg"); let t = 0; K.css(CSS);
  const say = () => { const m = A.msg(), s = m || (D.classList.contains("late") ? "連線中" : ""); if(e.textContent !== s) e.textContent = s; e.hidden = !s; e.classList.toggle("soft", !m); };
  const done = () => { clearTimeout(t); D.classList.remove("late"); };
  /* 一個人打的沒有伺服器要等 */
  return {say, done, wait(){ done(); if(A.code()) t = K.later(SLOW, () => { D.classList.add("late"); say(); }); }};
}

/* 藏著的只用透明：打字打到一半、鍵盤按的「開始」，用 visibility 或 display 收的話游標會掉。聊天那塊自己會滑走，不在這裡管 */
const CSS = `
.r2.off.late{opacity:1;transition:opacity .3s ease-out}
.r2.off.late>:is(.r2-top,.r2-msg){opacity:1;transition:opacity .3s ease-out}
.r2.off.late>:not(.r2-top,.r2-msg,.r2-ch){opacity:0;pointer-events:none}
.r2.off.late .r2-t{pointer-events:auto;outline-color:var(--brass)!important}
.r2-msg.soft{color:var(--ink);background:none;box-shadow:none;text-shadow:0 1px 6px rgb(0 0 0/.9)}      /* 不是出錯：不放紅底、不用紅字 */
.r2.port .r2-msg.soft{top:calc(2px + var(--sat));left:50%;translate:-50% 0;padding:0;line-height:44px}      /* 直拿放在標題那一列中間：收桌的時候鏡頭往前走，再下面一點就是對面那位的臉 */
`;
