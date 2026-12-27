/* 一個人打的開場：同一張桌子、同一套換角色，另外三位是電腦。畫面在 room_scene.js。
   開始、重新開始、回大廳都是按原本那一頁的那幾顆（它還在底下，只是看不見），流程只有一份。頭像拿不到就露出原本那一頁。 */
import { PPL, sleep } from "./show_kit.js";
import { castTable, isCast } from "./cast.js";
import { MAHJONG } from "./lobby.js";
import { scene } from "./room_scene.js";

const saved = () => { try{ return JSON.parse(localStorage.getItem("mj.save") || "null"); }catch(e){ return null; } };
export default async K => {
  const {MJ} = K, $ = id => document.getElementById(id), old = $("start"), now = MJ.now("menu"); if(!now) return K.end();
  let has = now.has, S = has ? saved() : null, four = S && Array.isArray(S.cast) && S.cast.length === 4 && S.cast.every(isCast) ? S.cast.slice() : castTable(MJ.wish, Math.random), going = false, R = null;
  MJ.bench = four;
  const hide = K.own(() => old.style.removeProperty("visibility")); old.style.visibility = "hidden"; const face = PPL.face(four[0]); PPL.names(); let img = await Promise.race([face, sleep(900)]); K.live();
  if(!img){ hide(); img = await face; K.live(); if(!img) return K.end(); }
  while(document.querySelector("dialog[open]")) await K.wait(300);

  const cfg = () => { if(has && S) return {rounds:S.M.rounds, base:S.M.base, unit:S.M.unit, tips:!!MJ.pref.tips}; const [base, unit] = MJ.pref.stake.split("/").map(Number); return {rounds:MJ.pref.rounds, base, unit, tips:!!MJ.pref.tips}; };
  const A = {
    code:() => "", get word(){ return has ? "繼續" : "開始"; }, ready:true, boss:() => true, busy:() => going, msg:() => "", wait:() => "", talk:() => false,
    seats:() => four.map((ch, r) => ({kind:r ? "ai" : "human", ch, name:r ? PPL.nameOf(ch) || MJ.bots[r] : MJ.NET.user && MJ.NET.user.name || MJ.bots[0], pid:"", plain:true, keep:true})),
    rule(){ const c = cfg(); return {brief:MAHJONG.show(c).map(([k, v], i) => i === 2 ? k + v : v), edit:!has, show:MAHJONG.show(c), sums:MAHJONG.sums(c), picks:MAHJONG.picks(c)}; },
    get link(){ return has ? "重新開始" : ""; }, again:() => $("resume").click(),
    /* 打到一半的那一桌坐著誰已經定了：要換人就重新開始。選到電腦坐著的那一位＝跟他換 */
    get pick(){ return has ? null : async ch => { const i = four.indexOf(ch); if(i > 0) four[i] = four[0]; four[0] = ch; MJ.bench = four; return ""; }; },
    start(){ going = true; K.later(250, () => $("go").click()); }, leave:() => $("startBack").click(),
    change(p){ if(p.rounds) MJ.setPref("rounds", p.rounds); if(p.base) MJ.setPref("stake", p.base + "/" + p.unit); if("tips" in p) MJ.setPref("tips", p.tips ? 1 : 0); R.sync(); },
  };
  hide(); R = scene(K, A);
  K.hear("menu", m => { if(m.has === has) return; has = m.has; S = has ? saved() : null; R.sync(); });
};
