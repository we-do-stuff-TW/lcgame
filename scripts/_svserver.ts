// 排七伺服器的測試底座：本體 supabase/functions/sevens/index.ts＋_shared/room.ts ＋記憶體裡的真 Postgres。
// 接縫跟 _mjserver.ts 一樣只換兩個：supabase-js → _fakesb.ts、auth.ts → jwt 就是 uid。時鐘、資料庫共用那支的。
import { type Any, clock, freshDb as base, PG, rows, user } from "./_mjserver.ts";
export { type Any, clock, PG, rows, user };
const FN = new URL("../supabase/functions/", import.meta.url), fake = new URL("./_fakesb.ts", import.meta.url).href;
export type Handler = (req: Request) => Promise<Response>;
const swap = (src: string, a: string, b: string, where: string) => { if (src.split(a).length !== 2) throw new Error(`接縫插不進去：${where} 找不到（或不只一處）${a}`); return src.replace(a, () => b); };

/** tamper：[原文, 改成]，兩個檔裡剛好出現一次的那個檔會被改 */
export async function loadSevens(tamper: [string, string][] = []): Promise<Handler> {
  let room = await Deno.readTextFile(new URL("_shared/room.ts", FN)), index = await Deno.readTextFile(new URL("sevens/index.ts", FN));
  for (const [a, b] of tamper) { if (room.includes(a)) room = swap(room, a, b, "room.ts"); else index = swap(index, a, b, "index.ts"); }
  room = swap(room, `import { createClient, SupabaseClient } from "jsr:@supabase/supabase-js@2";`, `import { createClient, type SupabaseClient } from "${fake}";`, "room.ts");
  room = swap(room, `import { verifyLocal } from "../game/auth.ts";`, `import { verifyLocal } from "${fake}";`, "room.ts");
  for (const f of ["engine.js", "veil.js"]) index = swap(index, `from "./${f}"`, `from "${new URL("sevens/" + f, FN).href}"`, "index.ts");
  index = swap(index, `from "../_shared/room.ts"`, `from "./room.ts"`, "index.ts");
  const dir = await Deno.makeTempDir({ prefix: "sv-server-" }); await Deno.writeTextFile(dir + "/room.ts", room); await Deno.writeTextFile(dir + "/index.ts", index);
  Deno.env.set("SUPABASE_URL", "http://test"); Deno.env.set("SUPABASE_SERVICE_ROLE_KEY", "svc"); Deno.env.set("SUPABASE_ANON_KEY", "anon");
  let h: Handler | null = null; const real = Deno.serve;
  (Deno as Any).serve = (f: Handler) => { h = f; return {}; };
  try { await import("file://" + dir + "/index.ts"); } finally { (Deno as Any).serve = real; }
  if (!h) throw new Error("沒拿到 handler"); return h;
}
/** 11、麻將的表都在，再跑 0011——跟線上的順序一樣。跑兩次：他手滑貼兩次也不能壞 */
export async function freshDb() {
  const db = await base(), sql = await Deno.readTextFile(new URL("../supabase/migrations/0011_sevens.sql", import.meta.url));
  await db.exec(sql); await db.exec(sql); return db;
}
