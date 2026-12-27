// 拍示範：deno run -A design/mahjong/pick/shot.ts <示範資料夾> <存圖資料夾> 題-案[-狀態][@毫秒][:mac|ph|land] …
// 直接開 table.html（不經外殼）。@ 後面是「擺好之後再等多久」，不寫＝1500
import { Page, sleep } from "../../../scripts/_mahjong.ts";
const [dir, to, ...jobs] = Deno.args, SZ: Record<string, any> = { mac: { w: 1440, h: 900, dpr: 1 }, ph: { w: 393, h: 852, dpr: 2, mobile: true }, land: { w: 844, h: 390, dpr: 2, mobile: true } };
const abs = await Deno.realPath(dir), extra: Record<string, string> = { "/t.html": abs + "/table.html", "/i.html": abs + "/index.html" }; await Deno.mkdir(to, { recursive: true }); for await (const f of Deno.readDir(abs + "/ppl")) extra["/ppl/" + f.name] = abs + "/ppl/" + f.name;
for (const d of new Set(jobs.map((j) => j.split(":")[1] ?? "mac"))) {
  const p = await Page.start({ ...SZ[d], extra });
  try {
    await p.go("/t.html"); await p.until("window.LAB&&window.MJ&&MJ.G", "開桌", 60000); await sleep(1500);
    for (const j of jobs.filter((x) => (x.split(":")[1] ?? "mac") === d)) {
      const [a, ms] = j.split(":")[0].split("@"), [q, v, s] = a.split("-"); p.logs.length = 0; const t = Date.now(); await p.eval(`LAB.at="",LAB.go(${JSON.stringify(q)},${JSON.stringify(v)},${JSON.stringify(s ?? "")}),1`); await p.until(`LAB.at===${JSON.stringify(q + "/" + v)}`, j, 30000);
      await p.until("!MJ.SHOW.bag.sit||MJ.SHOW.bag.sit.missing()===0", "人到齊", 30000).catch((e) => console.log(j, String(e))); await sleep(+(ms ?? 1500)); const f = `${to}/${a}${ms ? "_" + ms : ""}-${d}.png`; await p.shot(f); const bad = p.logs.filter((l) => /^(例外|error)/.test(l)); console.log(bad.length ? "✗" : "✓", j, `${Date.now() - t}ms`, bad.slice(0, 2).join(" | ")); if (bad.length) Deno.exitCode = 1;
    }
  } catch (e) { console.log("✗", d, String(e), p.logs.slice(-6).join(" | ").slice(0, 900)); Deno.exitCode = 1; } finally { await p.close(); }
}
