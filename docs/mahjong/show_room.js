/* 連線的房間：桌邊換人。畫面在 room_scene.js，這裡只回答它問的：誰坐著、能不能按、送出去成不成。
   判斷和送出全部走 lobby.js 的 desk（跟原本那一頁同一份），這裡不另外記座位或規則。
   原本那一頁還在底下：頭像拿不到、伺服器還沒有角色這件事、這一題壞掉，就把它露出來，什麼都不缺。 */
import { PPL, sleep, stood } from "./show_kit.js";
import { isCast } from "./cast.js";
import { MAHJONG } from "./lobby.js";
import { scene } from "./room_pick.js";

const SIDE = 760;                                     /* chat.js 換長相的那條線：窄的用最下面那條，寬的用一整欄 */
export default async K => {
  const {MJ} = K, {NET, L} = MJ, D = L.desk, old = document.getElementById("room"), four = () => { const l = NET.room ? NET.around() : []; return l.length === 4 && isCast(l[0].ch) && l.every(s => s.kind === "open" || isCast(s.ch)); };
  if(!four()) return K.end();
  /* 頭像還沒到：先等一下下，超過就先給原本那一頁用，到了再換過來 */
  const hide = K.own(() => old.style.removeProperty("visibility")); old.style.visibility = "hidden"; const face = PPL.face(NET.around()[0].ch); PPL.names(); let img = await Promise.race([face, sleep(900)]); K.live();
  if(!img){ hide(); img = await face; K.live(); if(!img) return K.end(); }
  /* 他已經在原本那一頁打字、改規則了：不要從手底下抽走 */
  const using = () => document.body.classList.contains("rm-set") || old.contains(document.activeElement) && document.activeElement.tagName === "INPUT" || MJ.CHAT.open; const idle = async () => { while(using()) await K.wait(400); if(!four()) K.end(); K.live(); }; await idle();

  K.TB.doze(false); K.on(() => K.TB.doze(true));      /* 牌桌在大廳和原本的房間頁是睡著的 */
  /* 聊天那兩塊是 chat.js 的，搬到夾板上，拆掉時放回去。晚一步放：牌局開始的那一刻它還要知道剛剛是不是正在打字 */
  const col = document.getElementById("chRoom"), bar = document.getElementById("chBar"), foot = document.getElementById("rmFoot");
  let last = null, bad = "";
  const A = {
    code:() => NET.code || "", word:"開始", ready:false, host:[col, bar], bye(){ foot.before(col); old.append(bar); },
    seats(){
      /* 開打那一刻伺服器給的座位已經是抓完位的樣子：照著擺的話，還在收桌子大家就先換了椅子，掀開來又坐回去重抓一次。這一頁只看還沒開之前的 */
      if(!NET.room || last && NET.room.phase !== "lobby") return last; const R = NET.room, me = Math.max(0, NET.seat());
      return last = NET.around().map((s, r) => s.kind === "open" ? {kind:"open", ch:"", name:"", busy:D.busy("s" + (me + r) % 4)}
        : {kind:s.kind === "ai" ? "ai" : "human", ch:s.ch, pid:s.pid || "", name:s.kind === "ai" && PPL.nameOf(s.ch) || s.name, away:s.kind === "human" && !D.live(s), keep:s.kind === "human" && s.pid === R.host_pid, busy:D.busy("s" + (me + r) % 4)});
    },
    boss:() => !!NET.room && D.boss, /* 按了開始還沒有結果。伺服器說開打了也算還沒：接手的人等桌子收好才換頁，那中間不是「沒開成」，把收掉的牌擺回來就白收了 */ busy:() => D.busy("start") || !!NET.room && NET.room.phase !== "lobby", msg:() => NET.lost ? "連不上，重連中" : D.err, talk:() => NET.chatOn(),
    wait(){ const R = NET.room; if(!R || R.phase !== "lobby") return "牌局進行中"; const h = R.seats.find(s => s.pid === R.host_pid); return h ? "等 " + h.name + " 開始" : "等房主開始"; },
    rule(){ const c = D.cfg; return {brief:MAHJONG.show(c).map(([, v]) => v), edit:D.boss, show:MAHJONG.show(c), sums:MAHJONG.sums(c), picks:MAHJONG.picks(c)}; },
    async pick(ch){ if(D.err) D.say(""); const code = NET.code, d = await NET.api("pick", {ch}); if(code !== NET.code) return "x"; const no = d ? d.error || "" : "沒有送出去，再選一次"; if(no) D.say(no); return no; },
    ai:r => D.act("ai", (Math.max(0, NET.seat()) + r) % 4), kick:r => D.act("kick", (Math.max(0, NET.seat()) + r) % 4), start:() => D.act("start"), leave:() => D.act("leave"), records:() => D.act("me"),
    copy:f => D.copy(f), share:f => D.share(f), change:p => D.change(p),
  };
  K.css(`@media (max-width:${SIDE}px){.r2-ch>.ch{display:none!important}}@media (min-width:${SIDE + 1}px){.r2-ch>.ch-bar{display:none!important}}`);
  const R = await stood(K, scene(K, A, idle), hide); D.watch = () => { if(NET.room && !four()) return K.end(); R.sync(); }; K.on(() => { D.watch = null; }); MJ.CHAT.paint();
};
