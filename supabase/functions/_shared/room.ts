// 房間伺服器的骨架：身分、房號、進出、加電腦、聊天、一步一交易。遊戲自己的規則由外面塞進來（Game）。
//
// 從 ../mahjong/index.ts 抽出來的（plan 0013）。先給排七用；麻將那支還是自己一整份，因為它已經在線上、
// 而且第二版（plan 0012）手上有對著那支寫的修改——等第二版要重新部署的時候再換過來，兩邊就只剩這一份。
//
// 一趟請求＝讀一次整桌（xx_load）→ 規則只動記憶體 → 鎖 rev 一次寫回（xx_commit），輸了重讀重來。
// 每一條為什麼這樣寫：../game/index.ts 的註解。

import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";
import { verifyLocal } from "../game/auth.ts";

export type { SupabaseClient };
// deno-lint-ignore no-explicit-any
export type Any = any;
// auto：有人離開之後由電腦補上的。再開一場時拿掉；房主自己放的電腦留著
export type Seat = { kind: "human" | "ai"; pid: string | null; name: string; av: string | null; auto?: boolean };
export type Room = {
  code: string; rev: number; phase: "lobby" | "play" | "over"; host_pid: string | null;
  cfg: Any; seats: Seat[]; ready: string[]; match: number; seen: Record<string, number>;
};
/** X＝整副牌那一份（只有函式碰得到）；touched＝這一步有沒有動到它 */
export type Snap<X> = { R: Room; X: X | null; touched: boolean };
export type Out =
  | { kind: "write"; after?: (sb: SupabaseClient) => Promise<void> }
  | { kind: "idle" }
  | { kind: "no"; error: string; status: number };
export const WRITE: Out = { kind: "write" }, IDLE: Out = { kind: "idle" };
export const no = (error: string, status = 409): Out => ({ kind: "no", error, status });

export type Game<X> = {
  /** 函式名，只用在紀錄 */ name: string;
  /** 資料表與函式的開頭（sv → sv_rooms、sv_load…） */ db: string;
  /** 別的遊戲的房間表與它叫什麼：房號不撞號，朋友打錯遊戲時講得出是哪一個 */ others: [table: string, label: string][];
  max: number; bots: string[];
  cleanCfg(raw: unknown): Any;
  /** 按下開始（已經確定是房主、還在房間裡）。要自己把 phase 改成 play、擺好 X */ start(S: Snap<X>): Out;
  /** 開打之後有人離開，位子已經換成電腦 */ left(S: Snap<X>): Out;
  /** 座位 s 自己看得到的那一份：{n, view, ev, …}，欄位照 xx_hands */ own(S: Snap<X>, s: number): Record<string, unknown>;
  /** 遊戲自己的動作：打牌、按下一局、看時間 */ acts: Record<string, (S: Snap<X>, pid: string, body: Record<string, unknown>) => Out>;
};

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const AFK_MS = 30_000, TRIES = 8, CHAT_MAX = 100, CHAT_PAGE = 100;

/** 截短名字。表情符號佔兩格，剛好切在中間的話剩半個字，資料庫不收：那個人每次開桌、進桌都失敗 */
const cut = (s: unknown, n: number) => String(s).slice(0, n).replace(/[\ud800-\udbff]$/, "");
export const isLive = (R: Room, pid: string | null) => !!pid && Date.now() - (R.seen[pid] || 0) < AFK_MS;
/** 這個位子現在由電腦打？（電腦、離開的人、斷線超過 30 秒的人） */
export const isBot = (R: Room, s: number) => R.seats[s].kind !== "human" || !isLive(R, R.seats[s].pid);
export const seatOf = (R: Room, pid: string) => R.seats.findIndex((s) => s.pid === pid && s.kind === "human");
export const allReady = (R: Room) => R.seats.every((s, i) => isBot(R, i) || R.ready.includes(s.pid!));
const canDirect = (R: Room, pid: string) => R.host_pid === pid || !isLive(R, R.host_pid) && seatOf(R, pid) >= 0;
function nextHost(R: Room, leaving: string): string | null {
  const h = R.seats.filter((s) => s.kind === "human" && s.pid && s.pid !== leaving);
  return (h.find((s) => isLive(R, s.pid)) ?? h[0])?.pid ?? null;
}

/** 0～n−1 的均勻亂數。直接取餘數的話前面幾個數會多一點點，這裡把多出來的那段丟掉重抽 */
export function roll(n: number): number {
  const top = Math.floor(0x1_0000_0000 / n) * n, b = new Uint32Array(1);
  do crypto.getRandomValues(b); while (b[0] >= top);
  return b[0] % n;
}
const CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
const randCode = () => Array.from({ length: 4 }, () => CODE_ALPHABET[roll(CODE_ALPHABET.length)]).join("");

/* ════════════ 身分 ════════════ 三個遊戲同一張 players：同一個帳號是同一個人 */
type Profile = { name: string; avatar: string | null; email: string | null };
const PID = new Map<string, string>();
async function resolvePid(sb: SupabaseClient, uid: string, prof: Profile, fresh: boolean): Promise<string | null> {
  if (!fresh && PID.has(uid)) return PID.get(uid)!;
  const { data } = await sb.from("players").select("pid").eq("user_id", uid).maybeSingle();
  let pid = data?.pid as string | undefined;
  const row = { name: prof.name, avatar: prof.avatar, email: prof.email };
  if (!pid) {
    const ins = await sb.from("players").insert({ user_id: uid, ...row }).select("pid").maybeSingle();
    // 兩台同一刻第一次登入：第二個會撞唯一鍵，那一列已經在了，再讀一次就好
    pid = ins.data?.pid ?? (await sb.from("players").select("pid").eq("user_id", uid).maybeSingle()).data?.pid;
    if (!pid) return null;
  } else if (fresh) await sb.from("players").update(row).eq("pid", pid);
  if (PID.size > 500) PID.clear();
  PID.set(uid, pid);
  return pid;
}
/** 兩個真人以上才記戰績。回傳座位 → 帳號；不用記就是空的 */
export async function accounts(sb: SupabaseClient, R: Room): Promise<Map<number, string>> {
  const pids = R.seats.filter((s) => s.kind === "human" && s.pid).map((s) => s.pid as string), out = new Map<number, string>();
  if (pids.length < 2) return out;
  const { data } = await sb.from("players").select("pid,user_id").in("pid", pids);
  const uid = new Map((data ?? []).map((p: { pid: string; user_id: string | null }) => [p.pid, p.user_id]));
  R.seats.forEach((s, i) => { const u = s.kind === "human" && s.pid ? uid.get(s.pid) : null; if (u) out.set(i, u); });
  return out;
}

export function serve<X>(game: Game<X>) {
  const fn = (k: string) => `${game.db}_${k}`, rooms = fn("rooms");
  const botName = (R: Room) => { const used = new Set(R.seats.map((s) => s.name)); return game.bots.find((b) => !used.has(b)) ?? game.bots[0]; };

  async function load(sb: SupabaseClient, code: string): Promise<Snap<X> | null> {
    const { data, error } = await sb.rpc(fn("load"), { p_code: code });
    if (error) throw new Error(fn("load") + ": " + error.message);
    const d = data as { room: Room; secret: X | null } | null;
    return d?.room ? { R: d.room, X: d.room.phase === "lobby" ? null : d.secret, touched: false } : null;
  }
  const mine = (S: Snap<X>, s: number) => ({ seat: s, pid: S.R.seats[s].pid!, ...game.own(S, s) });
  const PERSIST = ["phase", "host_pid", "cfg", "seats", "ready", "match"] as const;
  async function commit(sb: SupabaseClient, S: Snap<X>, pid: string): Promise<Room | null> {
    const { R, X } = S, patch: Record<string, unknown> = {};
    for (const k of PERSIST) patch[k] = R[k];
    const { data, error } = await sb.rpc(fn("commit"), {
      p_code: R.code, p_rev: R.rev, p_patch: patch, p_pid: pid, p_now: R.seen[pid] || Date.now(), p_secret: S.touched && X ? X : null,
      // 位子換了人也要重寫：離開的人那一列要拿掉
      p_hands: X ? R.seats.flatMap((s, i) => s.kind === "human" && s.pid ? [mine(S, i)] : []) : [],
    });
    if (error) throw new Error(fn("commit") + ": " + error.message);
    return (data as Room | null) ?? null;
  }
  /** 這個房號是別的遊戲的嗎 */
  const elsewhere = async (sb: SupabaseClient, code: string) => {
    for (const [t, label] of game.others) if ((await sb.from(t).select("code").eq("code", code).maybeSingle()).data) return label;
    return "";
  };

  Deno.serve(async (req) => {
    if (req.method === "OPTIONS") return new Response("ok", { headers: CORS });
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { ...CORS, "Content-Type": "application/json" } });
    try {
      const base = Deno.env.get("SUPABASE_URL")!;
      const sb = createClient(base, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!, { auth: { persistSession: false } });
      const body = await req.json().catch(() => ({})) as Record<string, unknown>, action = String(body.action ?? "");
      if (!action) return json({ error: "no action" }, 400);

      // 先自己驗簽，驗不了才問 Auth 伺服器
      const jwt = (req.headers.get("Authorization") ?? "").replace(/^Bearer\s+/i, "");
      const claims = await verifyLocal(jwt, base, Deno.env.get("SUPABASE_ANON_KEY") ?? "");
      let uid = claims?.sub ?? null, email = claims?.email ?? null, meta = (claims?.user_metadata ?? {}) as Record<string, unknown>;
      if (!uid) {
        const { data: au } = await sb.auth.getUser(jwt);
        if (au?.user) { uid = au.user.id; email = au.user.email ?? null; meta = (au.user.user_metadata ?? {}) as Record<string, unknown>; }
      }
      if (!uid) return json({ error: "請先登入", signin: true }, 401);
      const prof: Profile = {
        name: cut(meta.full_name ?? meta.name ?? (email ?? "").split("@")[0] ?? "玩家", 40),
        avatar: String(meta.avatar_url ?? meta.picture ?? "").slice(0, 500) || null, email,
      };
      const name = cut(body.name || "玩家", 10), code = String(body.code || "").toUpperCase(), needRoom = action !== "hello" && action !== "create";
      if (needRoom && !/^[A-Z0-9]{4}$/.test(code)) return json({ error: "房號格式不對" }, 400);
      const [pid, first] = await Promise.all([resolvePid(sb, uid, prof, action === "hello" || action === "create" || action === "join"), needRoom ? load(sb, code) : null]);
      if (!pid) return json({ error: "身分建立失敗，請重新整理" }, 500);
      if (action === "hello") return json({ ok: true, pid, now: Date.now() });
      const me: Seat = { kind: "human", pid, name, av: prof.avatar };

      if (action === "create") {
        for (let t = 0; t < 6; t++) {
          const c = randCode(); if (await elsewhere(sb, c)) continue;
          const { data, error } = await sb.from(rooms).insert({ code: c, cfg: game.cleanCfg(body.cfg), host_pid: pid, seen: { [pid]: Date.now() }, seats: [me] }).select().maybeSingle();
          if (data) return json({ ok: true, pid, room: data, me: null, now: Date.now() });
          if (error && !String(error.message).includes("duplicate")) return json({ error: error.message }, 500);
        }
        return json({ error: "房號產生失敗，請再試一次" }, 500);
      }
      if (!first) { const o = await elsewhere(sb, code); return json({ error: o ? `${code} 是${o}的房號` : `找不到房號 ${code}` }, 404); }

      /** 回應永遠帶同一刻的房間與自己那一份，三種結果都是 */
      const reply = (S: Snap<X>, extra: Record<string, unknown> = {}, status = 200) => {
        const s = seatOf(S.R, pid);
        return json({ ...(status === 200 ? { ok: true } : {}), pid, room: S.R, me: S.X && s >= 0 ? { ...mine(S, s), rev: S.R.rev } : null, now: Date.now(), ...extra }, status);
      };
      const step = async (act: (S: Snap<X>) => Out): Promise<Response> => {
        let S = first;
        for (let k = 0; ;) {
          S.R.seen[pid] = Date.now();
          const before = structuredClone(S), out = act(S);
          if (out.kind === "no") return reply(before, { error: out.error }, out.status);
          if (out.kind === "idle") {
            const { error } = await sb.rpc(fn("seen"), { p_code: code, p_pid: pid, p_now: S.R.seen[pid] });
            if (error) console.error(fn("seen"), code, error.message);
            return reply(before, { idle: true });
          }
          const room = await commit(sb, S, pid);
          if (room) {
            // 牌局已經寫進去了：後面的事沒做成不能讓這一步變成失敗，留紀錄就好
            if (out.after) await out.after(sb).catch((e) => console.error("after", code, e));
            return reply({ R: room, X: S.X, touched: false });
          }
          if (++k >= TRIES) return reply(before, { error: "這一步沒有寫進去，再試一次" }, 409);
          await new Promise((r) => setTimeout(r, (15 + Math.random() * 45) * (1 + (k - 1) / 2)));
          const again = await load(sb, code); if (!again) return json({ error: `找不到房號 ${code}` }, 404);
          S = again;
        }
      };
      const lobbyOnly = (R: Room, what: string): Out | null => R.phase !== "lobby" ? no("牌局已經開始") : !canDirect(R, pid) ? no("只有房主能" + what, 403) : null;
      const seat = Number(body.seat ?? -1);

      switch (action) {
        case "state": return await step(() => IDLE);

        /* 聊天：不走 step、不動 rev、不報到 */
        case "say": {
          const s = seatOf(first.R, pid); if (s < 0) return json({ error: "你不在座位上" }, 403);
          const text = String(body.text ?? "").replace(/\s+/g, " ").trim();
          if (!text) return json({ error: "這句沒有字" }, 400);
          if ([...text].length > CHAT_MAX) return json({ error: "一句最多 100 字" }, 400);
          const { data, error } = await sb.rpc(fn("say"), { p_code: code, p_pid: pid, p_name: first.R.seats[s].name, p_body: text, p_match: first.R.match });
          if (error) return json({ error: error.message }, 500);
          return data ? json({ ok: true, pid, msg: data, now: Date.now() }) : json({ error: "講太快了，等一下再說" }, 429);
        }
        case "chat": {
          if (seatOf(first.R, pid) < 0) return json({ error: "你不在座位上" }, 403);
          const { data, error } = await sb.rpc(fn("since"), { p_code: code, p_after: Math.max(0, Math.floor(Number(body.after) || 0)), p_limit: CHAT_PAGE });
          return error ? json({ error: error.message }, 500) : json({ ok: true, pid, chat: data ?? [], now: Date.now() });
        }

        case "join":
          return await step(({ R }) => {
            if (seatOf(R, pid) >= 0) return IDLE;
            if (R.phase !== "lobby") return no("牌局已經開始，等這一場打完再進來");
            // 還有椅子就多坐一個；滿了就請房主放的電腦讓座
            const bot = R.seats.findLastIndex((s) => s.kind === "ai");
            if (R.seats.length < game.max) R.seats.push(me); else if (bot >= 0) R.seats[bot] = me; else return no("這桌滿了");
            if (!R.host_pid || seatOf(R, R.host_pid) < 0) R.host_pid = pid;
            return WRITE;
          });
        case "addai":
          return await step(({ R }) => {
            const stop = lobbyOnly(R, "加電腦"); if (stop) return stop;
            if (R.seats.length >= game.max) return no("這桌滿了");
            R.seats.push({ kind: "ai", pid: null, name: botName(R), av: null });
            return WRITE;
          });
        case "unseat":
          return await step(({ R }) => {
            const stop = lobbyOnly(R, "移除座位"); if (stop) return stop;
            const s = R.seats[seat]; if (!s) return no("這個位子沒有人", 400);
            if (s.pid && s.pid === R.host_pid) return no("房主不能把自己移掉");
            // 移一個人，後面的人往前遞補：按下去的同一刻有人進出的話，那一格坐的可能已經是別人
            if (String(body.who || "") !== String(s.pid || "") || body.was !== undefined && String(body.was) !== s.name) return no("這個位子剛換了人");
            R.seats.splice(seat, 1);
            return WRITE;
          });
        case "cfg":
          return await step(({ R }) => { const stop = lobbyOnly(R, "改規則"); if (stop) return stop; R.cfg = game.cleanCfg(body.cfg); return WRITE; });
        case "start":
          return await step((S) => lobbyOnly(S.R, "開始") ?? game.start(S));

        // 打完一場回到房間。中途離開、由電腦補上的位子拿掉
        case "again":
          return await step((S) => {
            const { R } = S;
            if (R.phase !== "over") return R.phase === "lobby" ? IDLE : no("這一場還沒打完");
            if (seatOf(R, pid) < 0) return no("你不在座位上", 403);
            R.phase = "lobby"; R.match++; R.ready = []; R.seats = R.seats.filter((s) => !(s.kind === "ai" && s.auto)); S.X = null;
            return WRITE;
          });
        case "leave":
          return await step((S) => {
            const { R } = S, s = seatOf(R, pid); if (s < 0) return IDLE;
            if (R.phase === "lobby") R.seats.splice(s, 1); else R.seats[s] = { kind: "ai", pid: null, name: botName(R), av: null, auto: true };
            if (R.host_pid === pid) R.host_pid = nextHost(R, pid);
            // 剛好在等他：電腦馬上接手。桌上已經沒有真人就不用打了
            return S.X && R.phase === "play" && R.host_pid ? game.left(S) : WRITE;
          });
      }
      if (Object.hasOwn(game.acts, action)) return await step((S) => seatOf(S.R, pid) < 0 ? no("你不在座位上", 403) : game.acts[action](S, pid, body));
      return json({ error: "unknown action" }, 400);
    } catch (e) {
      console.error(game.name, e);
      return json({ error: String((e as Error)?.message ?? e) }, 500);
    }
  });
}
