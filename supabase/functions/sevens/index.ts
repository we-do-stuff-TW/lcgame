// 排七 — 牌局伺服器（plan 0013）。房間、聊天、一步一交易在 ../_shared/room.ts，這裡只有排七自己的規則。
//
// 一、整副牌（sv_secret）誰都讀不到。每個座位拿到的是 veil.js 遮過的那一份，寫在 sv_hands 自己那一列：
//     別人的手牌、別人蓋了什麼，打完之前都是 -1。
// 二、電腦不靠網頁一直敲。一個人出完，電腦接著一路打到「輪到真人」為止，整串事件一次給，網頁照順序演。
//     tick 只管兩件事：斷線的人由電腦代打、結算太久沒人按。輪到你沒有時間限制（跟 11、麻將一樣）。
// 三、洗牌用 crypto，沒有種子：看得到自己那手牌的人可以把種子試出來（麻將 engine.js startHand 的註解）。

import { accounts, allReady, type Any, IDLE, isBot, no, type Out, roll, type Room, serve, type Snap, type SupabaseClient, WRITE } from "../_shared/room.ts";
import * as E from "./engine.js";
import * as V from "./veil.js";

/** m、g＝引擎的一場與一局；ev＝這一局從發牌到現在的每一件事（還沒遮）；n＝整場第幾件事；due＝大家大概什麼時候看完 */
type Table = { m: Any; g: Any; ev: Any[]; n: number; due: number };
type S = Snap<Table>;
const ROUNDS = [1, 5, 10];
/** 結算翻完之後最多等多久就自動開下一局 */
const NEXT_MS = 25_000;
/** 一次最多替電腦走幾步。剩電腦的時候一局最多五十二步，不必一趟算完 */
const BOT_MAX = 12;
const rnd = () => roll(1 << 20) / (1 << 20);

function record(X: Table, e: Any, bot: boolean) {
  if (bot) e.bot = 1;
  X.n++; X.ev.push(e);
  /* ⚠️ 一定要整數：這個時刻會送到網頁跟時鐘比，也怕以後寫進 bigint 欄位（麻將差一個小數點整桌停住過） */
  X.due = Math.ceil(Math.max(Date.now(), X.due) + V.span(e, bot));
}
/** 電腦一路打到輪到真人為止，再看是不是打完了 */
function settle(S: S): Out {
  const { R } = S, X = S.X!; S.touched = true;
  for (let k = 0; k < BOT_MAX && X.g.phase === "play" && isBot(R, X.g.turn); k++) record(X, E.act(X.g, X.g.turn, E.think(X.g, X.g.turn, rnd))![0], true);
  if (X.g.phase !== "over") return WRITE;
  X.due += V.spanOver(X.g);
  // 這一局是不是最後一局：在副本上問。是的話這一場就結束了，戰績現在就寫，不等人按
  const m = structuredClone(X.m); if (E.endHand(m, X.g)) return WRITE;
  X.m = m; R.phase = "over"; const done = structuredClone(m), room = structuredClone(R);
  return { kind: "write", after: (sb) => saveResults(sb, room, done) };
}
function deal(S: S): Out {
  const X = S.X!; X.g = E.startHand(X.m, shuffled()); X.ev = []; S.R.ready = [];
  record(X, { t: "deal", first: (X.m.dealer + 1) % X.m.n }, false);
  return settle(S);
}
function shuffled() {
  const d = Array.from({ length: 52 }, (_, i) => i);
  for (let i = 51; i > 0; i--) { const j = roll(i + 1); [d[i], d[j]] = [d[j], d[i]]; }
  return d;
}
const next = (S: S): Out => { E.endHand(S.X!.m, S.X!.g); return deal(S); };

async function saveResults(sb: SupabaseClient, R: Room, M: Any) {
  const who = await accounts(sb, R), total = M.total as number[], log = M.log as number[][];
  if (!who.size) return;
  const rows = [...who].map(([i, user_id]) => ({
    user_id, code: R.code, match: R.match, score: total[i], rank: 1 + total.filter((v) => v > total[i]).length, hands: log.length,
    wins: log.filter((d) => d[i] > 0).length, opponents: R.seats.filter((_, k) => k !== i).map((x) => x.name),
  }));
  const { error } = await sb.from("sv_results").upsert(rows, { onConflict: "code,user_id,match", ignoreDuplicates: true });
  if (error) console.error("sv_results", R.code, error.message);
}

serve<Table>({
  name: "sevens", db: "sv", others: [["rooms", " 11 "], ["mj_rooms", "麻將"]], max: E.MAX, bots: ["淑芬", "阿財", "志明", "美玲", "國榮"],
  cleanCfg: (raw) => { const r = Number((raw as Any)?.rounds); return { rounds: ROUNDS.includes(r) ? r : 5 }; },
  own: ({ R, X }, s) => ({ n: X!.n, view: { match: R.match, due: X!.due, ...V.cloak(X!.m, X!.g, s) }, ev: X!.ev.map((e) => V.cloakEvent(e, s, X!.g.n)) }),
  start(S) {
    const n = S.R.seats.length; if (n < E.MIN) return no("至少要三個人");
    S.X = { m: E.newMatch({ n, rounds: S.R.cfg.rounds, dealer: roll(n) }), g: null, ev: [], n: 0, due: 0 }; S.R.phase = "play";
    return deal(S);
  },
  left: (S) => S.X!.g.phase === "over" ? (allReady(S.R) ? next(S) : WRITE) : settle(S),
  acts: {
    /* 出一張、蓋一張。n＝他是看著第幾件事決定的：牌桌已經往前走了就不算數，重送也不會出兩張 */
    act(S, pid, body) {
      const { R, X } = S, s = R.seats.findIndex((x) => x.pid === pid), a = (body.a ?? {}) as Any;
      if (R.phase !== "play" || !X) return no("牌局還沒開始");
      if (Number(body.n) !== X.n) return no("牌桌已經往前走了");
      const ev = a.t === "play" || a.t === "cover" ? E.act(X.g, s, { t: a.t, id: Number(a.id) }) : null;
      if (!ev) return no("現在不能這樣出");
      record(X, ev[0], false);
      return settle(S);
    },
    /* 看完結算了。在線上的人都按了就開下一局。帶著他看的是第幾局：那一局已經過了就是 idle */
    ready(S, pid, body) {
      const { R, X } = S;
      if (!X || R.phase !== "play" || X.g.phase !== "over" || X.g.no !== Number(body.hand)) return IDLE;
      if (!R.ready.includes(pid)) R.ready.push(pid); else if (!allReady(R)) return IDLE;
      return allReady(R) ? next(S) : WRITE;
    },
    tick(S) {
      const { R, X } = S, now = Date.now();
      if (R.phase !== "play" || !X) return IDLE;
      if (X.g.phase === "over") return allReady(R) && now > X.due || now > X.due + NEXT_MS ? next(S) : IDLE;
      // 電腦的下一步要等大家看完前面那串，不然畫面會越欠越多
      return isBot(R, X.g.turn) && now > X.due - 400 ? settle(S) : IDLE;
    },
  },
});
