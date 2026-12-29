/* 牌桌上加了哪些演出。一題一個檔，互相不認識；要關掉哪一個，把它那一行拿掉就好，牌局照打。
   網址加 ?show=0 全部不掛、?show=sit,act 只掛這幾個（抓問題用）。at＝在哪一頁：table 牌桌、room 連線的房間、start 一個人打的開場。
   每個檔 export default K => {…}，K 是什麼見 show_kit.js 檔頭。順序：後面的先被問到（同一個位置兩個檔都想畫的時候） */
export const SHOWS = [
  {name:"grab", at:"table", load:() => import("./show_grab.js")},      /* 抓位 */
  {name:"sit", at:"table", load:() => import("./show_sit.js")},        /* 三個人坐著打、鏡頭、名牌 */
  {name:"lian", at:"table", load:() => import("./show_lian.js")},      /* 連莊 */
  {name:"tai", at:"table", load:() => import("./show_tai.js")},        /* 現在幾台 */
  {name:"act", at:"table", load:() => import("./show_act.js")},        /* 吃碰槓胡的按鈕 */
  {name:"turn", at:"table", load:() => import("./show_turn.js")},      /* 換我出牌 */
  {name:"call", at:"table", load:() => import("./show_call.js")},      /* 喊牌 */
  {name:"win", at:"table", load:() => import("./show_win.js")},        /* 結算列四家的牌 */
  {name:"emote", at:"table", load:() => import("./show_emote.js")},    /* 表情動作：拍桌、比中指 */
  {name:"ready", at:"room", load:() => import("./grab_ready.js")},     /* 等的時候先備好抓位的東西。要排在畫面的前面：先記下牌桌原本有哪幾盞燈 */
  {name:"ready", at:"start", load:() => import("./grab_ready.js")},
  {name:"room", at:"room", load:() => import("./show_room.js")},       /* 房間選角色 */
  {name:"start", at:"start", load:() => import("./show_start.js")},    /* 一個人打的開場選角色 */
];
