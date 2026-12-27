// 排七連線伺服器的測試：deno run -A scripts/sevens_server_test.ts
//   ONLY=3,5 只跑那幾段；SEED=N 照同一串亂數跑；TAMPER='原文⇒改成' 把伺服器弄壞一處，看會不會紅
//
// 本體、migration 0011、真的 Postgres（PGlite）；只換 supabase-js 與驗簽（見 _svserver.ts）。
// 每個玩家只拿伺服器給他的那一份來決定怎麼打，不偷看整副牌。
// 抓不到的：PostgREST 與 realtime 本身、真的並行鎖等待、網頁怎麼演。
import { type Any, clock, freshDb, loadSevens, PG, rows, user } from "./_svserver.ts";
import * as E from "../docs/sevens/engine.js";
import * as V from "../docs/sevens/veil.js";

const ONLY = Deno.env.get("ONLY")?.split(","), part = (n: number) => !ONLY || ONLY.includes(String(n));
const SEED = Number(Deno.env.get("SEED") ?? (performance.timeOrigin % 100000 | 0)), rnd = (E as Any).rng(SEED);
const bad = new Map<string, number>(); let checks = 0;
const ok = (c: unknown, m: string) => { checks++; if (!c) bad.set(m, (bad.get(m) ?? 0) + 1); };
PG.jitter = () => rnd() * 2;
const t0 = performance.now(), tam = Deno.env.get("TAMPER")?.split("⇒") as [string, string] | undefined;
const sync = await new Deno.Command("python3", { args: ["scripts/sevens_sync.py", "--check"], cwd: new URL("../", import.meta.url), stderr: "piped" }).output();
ok(sync.success, new TextDecoder().decode(sync.stderr).trim());

const SRV = await loadSevens(tam ? [tam] : []); await freshDb();
type Res = { status: number; body: Any };
async function hit(uid: string, body: Any): Promise<Res> {
  const r = await SRV(new Request("http://test/sevens", { method: "POST", headers: uid ? { Authorization: "Bearer " + uid } : {}, body: JSON.stringify(body) })), b = await r.json(); ok(r.status < 500, `${body.action} 回 ${r.status}：${b.error}`); return { status: r.status, body: b };
}
const room = async (c: string) => (await rows(`select to_jsonb(r) j from public.sv_rooms r where code=$1`, [c]))[0]?.j;
const secret = async (c: string) => (await rows(`select s from public.sv_secret where code=$1`, [c]))[0]?.s;
const mine = async (c: string) => await rows(`select * from public.sv_hands where code=$1 order by seat`, [c]);
const seen = (c: string, uid: string, ago: number) => rows(`update public.sv_rooms set seen = seen || jsonb_build_object((select pid::text from public.players where user_id=$2), $3::bigint) where code=$1`, [c, uid, Date.now() - ago]);
async function table(n: number, cfg: Any = { rounds: 1 }): Promise<{ code: string; U: string[] }> {
  const U = []; for (let i = 0; i < n; i++) U.push(await user());
  const code = (await hit(U[0], { action: "create", name: "甲", cfg })).body.room.code;
  for (let i = 1; i < n; i++) await hit(U[i], { action: "join", code, name: "乙丙丁戊己"[i - 1] });
  return { code, U };
}

/* 帳：52 張一張不多一張不少；每個人那一份跟真相對得上、沒有不該看到的牌；照事件演一遍會走到同一桌 */
async function ledger(code: string) {
  const R = await room(code), X = await secret(code); if (R.phase === "lobby") return; const G = X.g, n = G.n, over = G.phase === "over";
  const table = G.board.flatMap((b: Any, k: number) => b ? Array.from({ length: b[1] - b[0] + 1 }, (_, i) => E.idOf(k, b[0] + i)) : []), all = [...G.hands.flat(), ...G.cover.flat(), ...table];
  ok(all.length === 52 && new Set(all).size === 52, "整副牌不是 52 張"); ok(X.m.total.reduce((a: number, b: number) => a + b, 0) === 0, "輸贏加起來不是零"); ok(n === R.seats.length, "座位數跟牌局的人數對不上"); ok(Number.isInteger(X.due), "時刻有小數");
  ok(over || !isBot(R, G.turn) || X.ev.length >= 12, "輪到電腦卻停著");
  const H = await mine(code), human = R.seats.map((s: Any, i: number) => s.kind === "human" ? i : -1).filter((i: number) => i >= 0); ok(H.map((h) => h.seat).join() === human.join(), "座位與每個人那一份對不上");
  for (const h of H) {
    const v = h.view.G, at = (r: number) => (h.seat + r) % n; ok(h.rev === R.rev && h.n === X.n && h.ev.length === X.ev.length, "每個人那一份跟房間不是同一刻"); ok(h.pid === R.seats[h.seat].pid, "那一份給錯人");
    for (let r = 0; r < n; r++) {
      ok(JSON.stringify(v.hands[r]) === JSON.stringify(r ? G.hands[at(r)].map(() => -1) : G.hands[h.seat]), "手牌：漏了別人的，或自己的不對");
      ok(JSON.stringify(v.cover[r]) === JSON.stringify(r && !over ? G.cover[at(r)].map(() => -1) : G.cover[at(r)]), "蓋的牌：漏了別人的，或自己的不對");
    }
    ok(h.ev.every((e: Any) => e.t !== "cover" || (e.s === 0) === (e.id >= 0)), "事件裡看得到別人蓋了什麼"); ok(!/seed|deck/.test(JSON.stringify(h)), "那一份裡有整副牌");
    const D = V.fill(h.view, h.ev, 1); for (const e of h.ev.slice(1)) { const y = V.uncover(D, e, () => {}); E.put(D, y.s, { t: y.t, id: y.id }); } ok(!V.differ(D, h.view), "照事件演一遍走不到現況：" + V.differ(D, h.view));
  }
}
const isBot = (R: Any, s: number) => R.seats[s].kind !== "human" || Date.now() - (R.seen[R.seats[s].pid] ?? 0) >= 30000;
/** 照自己那一份決定怎麼打 */
const think = (me: Any) => (E as Any).think(me.view.G, 0, rnd), turn = (me: Any) => !!me && !!(E as Any).options(me.view.G, 0);

/* 一、房間：來幾個人就幾格、加電腦、移人、讓座、滿桌、三個人才開得了 */
if (part(1)) {
  const { code, U } = await table(2, { rounds: 10 }), X = []; for (let i = 0; i < 6; i++) X.push(await user()); let R = await room(code);
  ok(/^[A-Z2-9]{4}$/.test(code) && R.seats.map((s: Any) => s.kind).join() === "human,human" && R.cfg.rounds === 10, "開房、進房不對"); ok((await hit(U[1], { action: "join", code })).body.idle && (await room(code)).rev === R.rev, "重複進房動到了房間");
  ok((await hit(U[0], { action: "start", code })).status === 409, "兩個人就開得了"); ok((await hit(U[1], { action: "cfg", code, cfg: {} })).status === 403 && (await hit(U[1], { action: "addai", code })).status === 403 && (await hit(U[1], { action: "start", code })).status === 403, "不是房主也能改、加電腦、開始");
  await hit(U[0], { action: "cfg", code, cfg: { rounds: 99, evil: 1 } }); ok(JSON.stringify((await room(code)).cfg) === `{"rounds":5}`, "亂送的規則收進去了");
  for (let i = 0; i < 4; i++) ok((await hit(U[0], { action: "addai", code })).status === 200, "加不了電腦"); R = await room(code); ok(R.seats.length === 6 && new Set(R.seats.map((s: Any) => s.name)).size === 6, "六格不對，或名字重複"); ok((await hit(U[0], { action: "addai", code })).status === 409, "第七張椅子");
  ok((await hit(X[0], { action: "join", code, name: "丙" })).status === 200, "朋友進不來"); R = await room(code); ok(R.seats.length === 6 && R.seats.filter((s: Any) => s.kind === "ai").length === 3 && R.seats[5].kind === "human", "電腦沒有讓座");
  ok((await hit(U[0], { action: "unseat", code, seat: 0, who: R.seats[0].pid })).status === 409, "房主把自己移掉了"); ok((await hit(U[0], { action: "unseat", code, seat: 2, who: R.seats[5].pid })).status === 409 && (await hit(U[0], { action: "unseat", code, seat: 2, who: "", was: R.seats[3].name })).status === 409, "那一格換人了還照移");
  ok((await hit(U[0], { action: "unseat", code, seat: 2, who: "", was: R.seats[2].name })).status === 200 && (await room(code)).seats.length === 5, "移不掉"); for (const x of X.slice(1, 4)) await hit(x, { action: "join", code, name: "x" }); R = await room(code); ok(R.seats.length === 6 && R.seats.every((s: Any) => s.kind === "human"), "六個真人坐不滿"); ok((await hit(X[4], { action: "join", code })).status === 409, "滿桌還進得來");
  await hit(X[0], { action: "leave", code }); ok((await room(code)).seats.length === 5, "離開沒有讓出椅子"); await hit(U[0], { action: "leave", code }); R = await room(code); ok(R.host_pid === R.seats[0].pid && R.seats.length === 4, "房主離開沒有交棒");
  const s = await hit(U[1], { action: "start", code }); R = await room(code); ok(s.status === 200 && R.phase === "play" && s.body.me?.view.G.hands[0].length === 13 && s.body.me.rev === R.rev, "開始之後沒拿到自己的牌"); await ledger(code);
  ok((await hit(X[5], { action: "join", code })).status === 409 && (await hit(U[1], { action: "cfg", code, cfg: {} })).status === 409 && (await hit(U[1], { action: "addai", code })).status === 409, "開打之後還進得來、改得了"); ok((await hit(X[5], { action: "state", code })).body.me === null && (await hit(X[5], { action: "act", code, n: 1, a: {} })).status === 403, "不在桌上的人拿到了牌或能出牌");
  await rows(`insert into public.rooms (code, cfg) values ('ELEV', '{}')`); await rows(`insert into public.mj_rooms (code, cfg, seats) values ('MAHJ', '{}', '[]')`);
  ok(/是 11 的房號/.test((await hit(X[5], { action: "join", code: "ELEV" })).body.error) && /是麻將的房號/.test((await hit(X[5], { action: "join", code: "MAHJ" })).body.error) && (await hit(X[5], { action: "join", code: "ZZZZ" })).status === 404, "打錯遊戲的房號沒有講清楚"); ok((await hit(U[1], { action: "toString", code })).status === 400, "不認得的動作");
}

/* 二、權限：用瀏覽器的身分直接問資料庫 */
if (part(2)) {
  const { code, U } = await table(3); await hit(U[0], { action: "start", code }); await hit(U[0], { action: "say", code, text: "到了" }); const out = await user();
  const as = async (role: string, uid: string, sql: string) => { try { return await PG.db!.transaction(async (tx: Any) => { await tx.query(`select set_config('request.jwt.claim.sub', $1, true)`, [uid]); await tx.exec(`set local role ${role}`); return (await tx.query(sql)).rows as Any[]; }); } catch (e) { return String((e as Error).message); } };
  for (let i = 0; i < 3; i++) { const r = await as("authenticated", U[i], `select seat from public.sv_hands where code='${code}'`) as Any[]; ok(Array.isArray(r) && r.length === 1 && r[0].seat === i, "自己那一份讀不到，或讀得到別人的"); }
  ok((await as("authenticated", out, `select * from public.sv_hands`) as Any[]).length === 0, "外人讀得到手牌"); ok((await as("authenticated", out, `select code from public.sv_rooms where code='${code}'`) as Any[]).length === 1, "登入的人讀不到房間");
  for (const role of ["anon", "authenticated"]) {
    ok(typeof await as(role, U[0], `select * from public.sv_secret`) === "string", role + " 讀得到整副牌");
    for (const f of [`sv_load('${code}')`, `sv_commit('${code}',1,'{}',null,0,null,null)`, `sv_seen('${code}','x',0)`, `sv_say('${code}','x','x','x',1)`, `sv_since('${code}',0,9)`]) ok(typeof await as(role, U[0], `select public.${f}`) === "string", role + " 叫得動 " + f.split("(")[0]);
    for (const t of ["sv_rooms", "sv_hands", "sv_chat", "sv_results", "sv_secret"]) { ok(typeof await as(role, U[0], `delete from public.${t}`) === "string", role + " 刪得掉 " + t); ok(typeof await as(role, U[0], `update public.${t} set code='X'`) === "string", role + " 改得動 " + t); }
  }
  ok(typeof await as("anon", U[0], `select * from public.sv_rooms`) === "string" && typeof await as("anon", U[0], `select * from public.sv_hands`) === "string", "沒登入也讀得到");
  ok((await as("authenticated", U[2], `select body from public.sv_chat where code='${code}'`) as Any[]).length === 1 && (await as("authenticated", out, `select body from public.sv_chat`) as Any[]).length === 0, "聊天的讀取規則不對"); ok((await hit(out, { action: "say", code, text: "x" })).status === 403 && (await hit(out, { action: "chat", code })).status === 403, "外人能講話或看聊天");
  ok((await hit("", { action: "state", code })).status === 401, "沒登入也叫得動"); const T = (await rows(`select tablename t from pg_publication_tables where pubname='supabase_realtime'`)).map((x) => x.t); ok(["sv_rooms", "sv_hands", "sv_chat", "mj_rooms", "rooms"].every((t) => T.includes(t)) && !T.includes("sv_secret"), "推播的表不對");
  ok(!/hands|board|user_id|@/.test(JSON.stringify(await room(code))), "公開的房間列裡有牌或帳號");
}

/* 三、三到六個真人整場打：全部同時按、重送、兩台同時敲；每一步對帳 */
async function play(code: string, U: string[], o: { until?: (R: Any) => boolean; max?: number } = {}) {
  for (let steps = 0; ; steps++) {
    if (steps > (o.max ?? 1500)) { ok(false, "打不完"); return steps; } const R = await room(code); if (R.phase === "over" || o.until?.(R)) return steps; await ledger(code);
    const H = new Map((await mine(code)).map((h) => [h.user_id, h])), jobs: Promise<Res>[] = []; let sent = 0;
    for (const u of U) {
      const me = H.get(u) as Any; if (!me) continue;
      if (turn(me)) { const b = { action: "act", code, n: me.n, a: think(me) }; sent++; jobs.push(hit(u, b).then((r) => { ok(r.status === 200 || /往前走了/.test(r.body.error), "照自己那份打卻被打回：" + r.body.error); ok(r.body.me && r.body.room, "回應沒帶真相"); return r; })); if (rnd() < .15) jobs.push(hit(u, b)); }
      else if (me.view.G.phase === "over") { sent++; jobs.push(hit(u, { action: "ready", code, hand: me.view.G.no })); }
      else if (rnd() < .05) jobs.push(hit(u, { action: "act", code, n: me.n, a: { t: "play", id: me.view.G.hands[0][0] ?? 0 } }).then((r) => { ok(r.status === 409, "沒輪到也出得了牌"); return r; }));
    }
    if (!sent || rnd() < .1) { clock.skew += 1500; for (const u of U) await seen(code, u, 0); jobs.push(hit(U[0], { action: "tick", code }), hit(U[U.length - 1], { action: "tick", code })); }
    await Promise.all(jobs);
  }
}
if (part(3)) for (const [n, ai, rounds] of [[3, 0, 5], [4, 0, 1], [5, 0, 1], [6, 0, 1], [2, 2, 5], [1, 4, 1]]) {
  const { code, U } = await table(n, { rounds }); for (let i = 0; i < ai; i++) await hit(U[0], { action: "addai", code }); await hit(U[0], { action: "start", code }); await play(code, U); await ledger(code);
  const X = await secret(code), rs = await rows(`select * from public.sv_results where code=$1 order by score desc`, [code]); ok(X.m.log.length === rounds && X.m.round === rounds, `打的局數不對：${X.m.log.length}／${rounds}`); ok(X.m.total.every((t: number, i: number) => t === X.m.log.reduce((a: number, d: Any) => a + d[i], 0)), "每局加起來不是總分");
  ok(rs.length === (n > 1 ? n : 0), "戰績的筆數不對"); ok(rs.every((r) => r.hands === rounds && r.opponents.length === n + ai - 1 && r.rank === 1 + X.m.total.filter((t: number) => t > r.score).length), "戰績的內容不對");
  ok((await hit(U[0], { action: "act", code, n: X.n, a: { t: "play", id: 0 } })).status === 409, "打完還能出"); await Promise.all(U.map((u) => hit(u, { action: "again", code }))); const R = await room(code); ok(R.phase === "lobby" && R.match === 2 && R.seats.length === n + ai && (await mine(code)).length === 0, "回房間不對");
  if (n === 3) { await hit(U[0], { action: "start", code }); ok((await room(code)).phase === "play" && (await secret(code)).n < 60, "第二場開不了"); await ledger(code); }
}

/* 四、斷線、離開、放著結算不按 */
if (part(4)) {
  const { code, U } = await table(4, { rounds: 5 }); await hit(U[0], { action: "start", code }); await play(code, U, { until: (() => { let k = 0; return () => ++k > 6; })() });
  /* 過期的出牌：這一手現在出得去，但他是看著上一件事決定的（網路慢、重送），不能算數 */
  { const H = await mine(code), me = H.find(turn), n = me.n; const r = await hit(me.user_id, { action: "act", code, n: n - 1, a: think(me) }); ok(r.status === 409 && (await secret(code)).n === n, "過期的出牌也算數"); }
  /* 輪到的那個人不見了：30 秒內不替他打，之後替他打；回來拿回位子 */
  let X = await secret(code), who = U[X.g.turn]; const before = X.n; clock.skew += 20000; for (const u of U) if (u !== who) await seen(code, u, 0); for (const u of U) if (u !== who) await hit(u, { action: "tick", code }); ok((await secret(code)).n === before, "還沒 30 秒就替人打了");
  clock.skew += 12000; for (const u of U) if (u !== who) await seen(code, u, 0); await hit(U.find((u) => u !== who)!, { action: "tick", code }); X = await secret(code); ok(X.n > before, "斷線超過 30 秒沒有人替他打"); await ledger(code);
  await hit(who, { action: "state", code }); ok((await room(code)).seats.every((s: Any) => s.kind === "human"), "斷線的人被踢掉了");
  /* 輪到的那個人離開：電腦馬上接手，他回不來 */
  X = await secret(code); who = U[X.g.turn]; const m = X.n; await hit(who, { action: "leave", code }); X = await secret(code); ok(X.n > m, "輪到他時離開，電腦沒有接手"); await ledger(code); ok((await hit(who, { action: "join", code })).status === 409, "離開的人又坐回來了"); ok((await mine(code)).length === 3, "離開的人還讀得到牌");
  const rest = U.filter((u) => u !== who); await play(code, rest, { max: 300 });
  const R = await room(code); ok(R.phase === "over", "有人離開之後打不完"); await hit(rest[0], { action: "again", code }); ok((await room(code)).seats.length === 3, "再開一場時，補上的電腦還佔著位子");
}
if (part(5)) {
  const { code, U } = await table(3, { rounds: 5 }); await hit(U[0], { action: "start", code });
  const over = async () => (await secret(code)).g.phase === "over"; for (let k = 0; !(await over()) && k < 200; k++) { const H = await mine(code), me = H.find(turn); if (me) await hit(me.user_id, { action: "act", code, n: me.n, a: think(me) }); }
  ok(await over(), "一局打不完"); await hit(U[0], { action: "ready", code, hand: 0 }); ok((await room(code)).ready.length === 1 && await over(), "一個人按了就開下一局"); ok((await hit(U[1], { action: "ready", code, hand: 7 })).body.idle && (await room(code)).ready.length === 1, "別局的「下一局」也算數");
  /* 從大家看完結算那一刻起算：測試打得比動畫快，due 會排在很後面 */
  clock.skew += (await secret(code)).due - Date.now() + 24_000; for (const u of U) await seen(code, u, 0); await hit(U[0], { action: "tick", code }); ok(await over(), "沒人按，不到 25 秒就自己開了"); clock.skew += 2000; for (const u of U) await seen(code, u, 0); await Promise.all(U.map((u) => hit(u, { action: "tick", code }))); const X = await secret(code); ok(X.g.no === 1 && X.g.phase === "play" && X.m.log.length === 1, "放著不按，沒有自己開下一局，或開了兩局"); await ledger(code);
  for (const u of U) await hit(u, { action: "leave", code }); ok((await room(code)).host_pid === null, "人都走了還有房主");
}
/* 六、聊天：洗版擋得住 */
if (part(6)) { const { code, U } = await table(2); let no = 0; for (let i = 0; i < 7; i++) if ((await hit(U[0], { action: "say", code, text: "第" + i })).status === 429) no++; ok(no === 3, "洗版沒擋：" + no); const c = await hit(U[1], { action: "chat", code, after: 0 }); ok(c.body.chat.length === 4 && c.body.chat[0].body === "第0", "聊天讀不回來"); ok((await hit(U[0], { action: "say", code, text: "長".repeat(101) })).status === 400, "太長的也收"); }

console.log(bad.size ? `✗ SEED=${SEED}\n  ` + [...bad].map(([m, c]) => `${m}（${c} 次）`).join("\n  ") : `✓ 排七伺服器 ${checks} 條全過（${((performance.now() - t0) / 1000).toFixed(1)} 秒，SEED=${SEED}）`); Deno.exit(bad.size ? 1 : 0);
