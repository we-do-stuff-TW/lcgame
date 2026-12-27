/* 三個人坐在椅子上打牌、鏡頭、名牌。怎麼坐在 people.js，動作在 actor*.js */
import { table } from "./people.js";
export default K => {
  /* 頂上那條暗往下收一點，不壓到對面那位的頭 */
  K.css(".table::after{background:linear-gradient(rgb(6 5 4/.5),transparent);height:84px}"
    /* 直拿時畫面上面是三個人：聊天字幕搬到右下角、自己名牌的右邊（chat.css 對短一點的手機本來就這樣放，這裡變成每一種直拿都是）。聽牌那一排出來的時候只留聊天鈕 */
    + "@media (max-aspect-ratio:51/50) and (min-height:521px){.talk{--corner:66px;top:auto;bottom:14px;left:auto;right:calc(14px + var(--sar));width:min(300px,calc(100vw - var(--ta-r,33.4vw) - 24px - var(--sar)))}body:has(.talk:not([hidden])){--chat:calc(66px + var(--sar))}body:has(#wait:not([hidden]),.ta.open:not(.off)) .talk .lines{display:none}body:has(.ak) .talk{visibility:hidden}body:has(.res:not([hidden])) .talk{justify-content:flex-end}}");
  const {P, body} = table(K); K.P = P; K.body = body;
  /* 結算頁幾乎全黑：等桌上的人高興完、懊惱完再出來。上限要比主線等的 6 秒短，超過會被當成卡住、整題拆掉 */
  K.gate("settle", async () => { if(K.reduced || !body.since() || !Object.keys(P).length) return; for(let t = body.since(); t && t < 5400 && (t < 3600 || body.cheer()); t = body.since()) await K.wait(80); });
  K.hear("settle final", () => body.pause(true)); K.hear("settled deal restore", () => body.pause(false));
};
