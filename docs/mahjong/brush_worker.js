/* 在旁邊畫漆，畫好交出一張圖。一張要畫上千筆再壓成圖檔，在主線做的話整個畫面會停一百毫秒上下。
   willReadFrequently＝用處理器畫：交給顯示卡的話，它跟牌桌搶同一張卡，牌桌照樣會頓 */
import { W, H, brush } from "./brush.js";
onmessage = async ({data:{word, both}}) => { try{ const c = new OffscreenCanvas(W, H); brush(c.getContext("2d", {willReadFrequently:true}), word, both); postMessage({word, both, pic:await c.convertToBlob({type:"image/webp", quality:.92})}); }catch(e){ postMessage({}); /* 這裡畫不出來：跟主線說一聲，換它畫 */ } };
