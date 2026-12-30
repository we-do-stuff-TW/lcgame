/* 等待畫面（房間、一個人的開場）用哪一案。每一案一個檔：wait_a.js…，都 export scene(K, A)，A 是什麼見 room_scene.js 檔頭。
   WAIT 空的＝room_scene.js 那一版。網址 ?wait=a 或示範頁的 PICK.wait 可以臨時換；那一案載不到就退回原本那一版。
   他挑定之後：WAIT 改成那一案，沒挑中的檔案刪掉。 */
import { scene as first } from "./room_scene.js";
const WAIT = "";

/* idle＝檔案到了、要蓋上去之前再問一次：等太久的話原本那一頁已經露出來給人用了，他可能正在打字 */
export async function scene(K, A, idle){
  const w = (globalThis.PICK || {}).wait ?? new URLSearchParams(location.search).get("wait") ?? WAIT; if(!/^[a-c]$/.test(w)) return first(K, A);
  let m = null; try{ m = await import(`./wait_${w}.js`); }catch(e){ console.warn("這一案載不到 " + w, e && e.message || e); } K.live(); if(idle) await idle(); return (m ? m.scene : first)(K, A);
}
