// 拍示範頁：deno run -A design/sevens/shoot.ts <輸出資料夾> <d|p|q|s> <n=4&q=1&board=a …> [毫秒,毫秒…] （從載好那一刻起算）
import { Page, sleep } from "../../scripts/_mahjong.ts";
const [dir, dev, hash, at = "1500"] = Deno.args;
const S: Record<string, [number, number, number, boolean]> = { d: [1440, 900, 1, false], p: [393, 852, 2, true], q: [393, 659, 2, true], s: [667, 375, 2, true] }, [w, h, dpr, mobile] = S[dev];
const p = await Page.start({ w, h, dpr, mobile, extra: { "/sevens.html": "../design/sevens/index.html" } });
await p.go("/sevens.html#" + hash); await p.until("window.__ready", "牌桌載好", 40000); const t0 = Date.now();
for (const t of at.split(",").map(Number)) { await sleep(Math.max(0, t - (Date.now() - t0))); await p.shot(`${dir}/${dev}-${hash.replace(/[=&]/g, "")}-${t}.png`); }
console.log(dev, hash, await p.eval("JSON.stringify({phase:__d.phase,choosing:__d.choosing})"), p.logs.filter((l) => !/GPU stall|GL Driver/.test(l)).slice(0, 8).join("\n")); await p.close();
