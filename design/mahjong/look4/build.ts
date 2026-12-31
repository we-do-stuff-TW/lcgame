// 給 Francis 看的示範頁。第一輪（12-30）三題各自挑，頁面在 d8d23a6；這一份是挑完合起來的樣子，跟線上那一版切著看，看完決定要不要上線。重建：
//   deno run -A design/mahjong/look4/build.ts <輸出資料夾> <放人物素材的資料夾> [新版程式在哪個資料夾] [舊版程式在哪個資料夾]
// 例（合好之後重建一次）：
//   deno run -A design/mahjong/look4/build.ts /private/tmp/…/demo "$HOME/11 Up&Down/design/mahjong/v2/chars/head3d/r4/try2" /private/tmp/…/合好的那份
// 兩個程式資料夾給 repo 的根或 docs/mahjong 都可以。新版不給＝這個 repo 現在的；舊版不給＝從 git 拿 OLD 那一版（線上現在的）。上線之後 OLD 要跟著換。
// 出：index.html（shell.html，選題、選案、記答案）、old.html／new.html（兩版的真遊戲各併成一個檔，lab.js 帶路）、ppl/（人物）。
// ⚠️ 人物素材不在 repo 裡，也不准放進來：這裡只抄到輸出的資料夾，輸出的資料夾要在 repo 外面。
// 外部網址只剩 three 的 CDN（版本照 docs/mahjong/index.html 那張表）。字型在建的時候就取好要用的字，包進檔案裡；連線的位址和鑰匙也拿掉，示範不會碰到線上。
import * as esbuild from "npm:esbuild@0.25.12";
const OLD = "dd95458", here = new URL("./", import.meta.url), path = (u: URL) => decodeURIComponent(u.pathname), HERE = path(here), REPO = path(new URL("../../../", here));
const [out, ppl, newer, older] = Deno.args; if (!out || !ppl) throw new Error("要給輸出的資料夾、放人物素材的資料夾");
const read = (f: string) => Deno.readTextFile(f), is = async (f: string) => { try { return await Deno.stat(f); } catch { return null; } };
await Deno.mkdir(out, { recursive: true }); const OUT = await Deno.realPath(out); if ((OUT + "/").startsWith(await Deno.realPath(REPO) + "/")) throw new Error("輸出的資料夾不可以在 repo 裡（人物素材不准進 repo）");
const root = async (d: string) => { const r = await Deno.realPath(d); for (const x of [r + "/docs/mahjong", r]) if (await is(x + "/game.js")) return x; throw new Error("這裡沒有麻將的程式：" + d); };
async function fromGit() {
  const d = await Deno.makeTempDir({ prefix: "mj-old-" }), r = await new Deno.Command("git", { args: ["archive", "-o", d + "/a.tar", OLD, "docs/mahjong"], cwd: REPO }).output(), t = r.success && await new Deno.Command("tar", { args: ["-xf", d + "/a.tar", "-C", d] }).output();
  if (!t || !t.success) throw new Error("拿不到舊版 " + OLD); return d;
}
const once = (s: string, a: string | RegExp, b: string, w: string) => { const n = typeof a === "string" ? s.split(a).length - 1 : [...s.matchAll(new RegExp(a.source, a.flags + "g"))].length; if (n !== 1) throw new Error(`${w}：「${String(a).slice(0, 70)}」有 ${n} 處，要剛好一處`); return s.replace(a, () => b); };
/* 示範用的接線。兩版都要接得上，接不上就停，不要默默變成別的樣子。
   不存檔、不連線、不登入；重抽的那幾下改成可以指定（LAB.rnd），新舊兩版抽到的位子和牌才一樣 */
const PATCH: Record<string, [string | RegExp, string][]> = {
  "game.js": [
    ["const Q = new URLSearchParams(location.search)", 'const Q = new URLSearchParams("")'], [/const SB_URL = "[^"]*"/, 'const SB_URL = ""'], [/SB_KEY = "[^"]*"/, 'SB_KEY = ""'],
    ["const load = (k, d) => {", "const load = (k, d) => Object.assign({}, d), load_ = (k, d) => {"], ["const store = (k, v) => {", "const store = () => {}, store_ = (k, v) => {"],
    ["const keep = {get(k){", "const BAG = new Map(), keep = {get:k => BAG.has(k) ? BAG.get(k) : null, set:(k, v) => { v === null ? BAG.delete(k) : BAG.set(k, v); }}, keep_ = {get(k){"],
    ["openPref, openRules, openScore, resume, redraw,", 'openPref, openRules, openScore, resume, redraw, begin, toSolo, toPlay(f){ clear(); at = "table"; ON = false; G = null; L.close(); TB.doze(false); $("bar").hidden = false; $("seats").hidden = false; /* 線上那一版還沒有 onTable */ if(typeof onTable === "function") onTable(f); else{ SHOW.enter("table"); f(); } },'],
    ['$("back").onclick = () => {', '$("back").onclick = () => { if(globalThis.LAB) return LAB.home();'],
    ["{seed:(Math.random() * 1e9) | 0,", "{seed:(LAB.rnd() * 1e9) | 0,"], ["dealer:Math.floor(Math.random() * 4)}", "dealer:Math.floor(LAB.rnd() * 4)}"], ["grabSeats(n => Math.floor(Math.random() * n))", "grabSeats(n => Math.floor(LAB.rnd() * n))"],
  ],
  "people_store.js": [[/const BASE = "[^"]*"/, 'const BASE = ""'], ["export const base = other ? other.replace(/\\/*$/, \"/\") : BASE;", 'export const base = "ppl/";']],
  "show_call.js": [['new Worker(new URL("./brush_worker.js", import.meta.url), {type:"module"})', 'new Worker(URL.createObjectURL(new Blob([BRUSH], {type:"text/javascript"})))']],
};
const three = ["three", "three/*"], common = { bundle: true, write: false, charset: "utf8", minify: true, legalComments: "none", external: three } as const;
/** 一版併成一段程式 */
async function bundle(docs: string) {
  const brush = (await esbuild.build({ ...common, entryPoints: [docs + "/brush_worker.js"], format: "iife" })).outputFiles[0].text, done = new Set<string>();
  const plug: esbuild.Plugin = { name: "look4", setup(b) {
    b.onResolve({ filter: /^game:/ }, (a) => { const n = a.path.slice(5); return { path: `${docs}/${n}` }; });
    /* 一個人打的開場換成假的房間（就是 lab.js 自己）；連線的房間用不到 */
    b.onResolve({ filter: /^\.\/show_start\.js$/ }, () => ({ path: HERE + "lab.js" }));
    b.onLoad({ filter: /\.js$/ }, async (a) => { const n = a.path.split("/").pop()!; if (!PATCH[n] || a.path !== `${docs}/${n}`) return; done.add(n); let s = await read(a.path); for (const [x, y] of PATCH[n]) s = once(s, x, y, n); return { contents: (n === "show_call.js" ? `const BRUSH = ${JSON.stringify(brush)};\n` : "") + s, loader: "js" }; });
  } };
  const js = (await esbuild.build({ ...common, entryPoints: [HERE + "lab.js"], format: "esm", plugins: [plug] })).outputFiles[0].text; for (const n of Object.keys(PATCH)) if (!done.has(n)) throw new Error("沒有接到 " + n); return js;
}
/* 字型：只要用到的字，從 Google 拿一次，存在 ~/.cache/mj-look4/，包進檔案。送出去的只有「程式裡出現過哪些字」，照字碼排好，沒有名字 */
const CACHE = `${Deno.env.get("HOME")}/.cache/mj-look4`; await Deno.mkdir(CACHE, { recursive: true });
const ascii = Array.from({ length: 95 }, (_, i) => String.fromCharCode(32 + i)).join("") + "−×·…";
const b64 = (u: Uint8Array) => { let s = ""; for (let i = 0; i < u.length; i += 0x8000) s += String.fromCharCode(...u.subarray(i, i + 0x8000)); return btoa(s); };
async function font(fam: string, axis: string, text: string) {
  const L = [...new Set(text)].sort(), all: string[] = [];
  for (let i = 0; i < L.length; i += 300) {
    const part = L.slice(i, i + 300).join(""), h = [...new Uint8Array(await crypto.subtle.digest("SHA-1", new TextEncoder().encode(fam + axis + part)))].map((x) => x.toString(16).padStart(2, "0")).join("").slice(0, 16), f = `${CACHE}/${h}.css`;
    if (!await is(f)) {
      const r = await fetch(`https://fonts.googleapis.com/css2?family=${fam.replaceAll(" ", "+")}:${axis}&text=${encodeURIComponent(part)}&display=swap`, { headers: { "user-agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/140.0.0.0 Safari/537.36" } }); if (!r.ok) throw new Error(`字型拿不到 ${fam} ${r.status}`);
      let css = await r.text(); for (const u of new Set([...css.matchAll(/url\((https:[^)]+)\)/g)].map((m) => m[1]))) { const x = await fetch(u); if (!x.ok) throw new Error("字型拿不到 " + fam); css = css.replaceAll(u, "data:font/woff2;base64," + b64(new Uint8Array(await x.arrayBuffer()))); }
      const range = [...part].map((c) => "U+" + c.codePointAt(0)!.toString(16)).join(","); css = css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/\n?\s*unicode-range:[^;]+;/g, "").replaceAll("}", `unicode-range:${range};}`).replace(/\s*\n\s*/g, ""); await Deno.writeTextFile(f, css);
    }
    all.push(await read(f));
  }
  return all.join("\n");
}
const han = (s: string) => [...new Set(s)].filter((c) => /[\u3000-\u9fff\uff00-\uffef]/.test(c)).join("");

/* 藏著的那一份完全不畫：每一格的排程都先經過這道閘。要排在所有程式前面 */
const GATE = `<script>(() => { const raf = window.requestAnimationFrame.bind(window), off = window.cancelAnimationFrame.bind(window); let on = true, n = -1, held = new Map(); window.requestAnimationFrame = f => { if(on) return raf(f); held.set(--n, f); return n; }; window.cancelAnimationFrame = i => { if(i < 0) held.delete(i); else off(i); }; window.GATE = {get on(){ return on; }, set(x){ if(on === x) return; on = x; if(on){ const h = held; held = new Map(); for(const f of h.values()) raf(f); } }}; })();</script>`;
const dirs = { old: await root(older ?? await fromGit()), new: await root(newer ?? REPO) }, shell = await read(HERE + "shell.html"), topics = await read(HERE + "topics.json"), js = { old: await bundle(dirs.old), new: await bundle(dirs.new) }; await esbuild.stop();
const pages = { old: await read(dirs.old + "/index.html"), new: await read(dirs.new + "/index.html") }, words = han(js.old + js.new + pages.old + pages.new);
const faces = [await font("Noto Serif TC", "wght@700", words + ascii), await font("Bodoni Moda", "opsz,wght@6..96,600;6..96,700", ascii), await font("Archivo", "wght@400;500;600;700", ascii), await font("IBM Plex Mono", "wght@400;500;600", ascii)].join("\n");
const size: Record<string, number> = {}, put = async (f: string, s: string) => { await Deno.writeTextFile(`${OUT}/${f}`, s); size[f] = new TextEncoder().encode(s).length; };
for (const k of ["old", "new"] as const) {
  let h = pages[k];
  for (const m of [...h.matchAll(/<link rel="stylesheet" href="([\w.]+\.css)(?:\?v=\w+)?">/g)]) h = once(h, m[0], `<style>\n${await read(`${dirs[k]}/${m[1]}`)}</style>`, "index.html");
  h = h.replace(/<link rel="preconnect"[^>]*>\n?/g, "").replace(/<link rel="stylesheet" media="print"[^>]*>\n?/g, "").replace(/<!--[\s\S]*?-->\n?/g, "");
  h = once(h, /<script defer src="[^"]*supabase[^"]*"><\/script>\n?/, "", "index.html"); h = once(h, '<meta charset="utf-8">', `<meta charset="utf-8">\n${GATE}\n<style>\n${faces}\n</style>`, "index.html");
  h = once(h, /<script type="module" src="game\.js(?:\?v=\w+)?"[^>]*><\/script>/ /* 上線的那一頁網址帶版本（scripts/stamp.py） */, `<script type="module">\n${js[k].replaceAll("</script", "<\\/script")}</script>`, "index.html");
  const url = [...new Set([...h.matchAll(/(?:https?|wss?):\/\/[\w.-]+[^\s"'`)<\\]*/g)].map((m) => m[0]))].filter((u) => !/^https:\/\/cdn\.jsdelivr\.net\/npm\/three@\d+\.\d+\.\d+\//.test(u) && !/^http:\/\/www\.w3\.org\//.test(u)); if (url.length) throw new Error(`${k}.html 裡還有外部網址：` + url.slice(0, 6).join("  "));
  await put(k + ".html", h);
}
const own = await font("Noto Serif TC", "wght@700", han(shell + topics) + "0123456789／ABC");
await put("index.html", once(once(shell, "/*TOPICS*/[]", JSON.stringify(JSON.parse(topics)).replaceAll("<", "\\u003c"), "shell.html"), "/*FONT*/", own, "shell.html"));
await Deno.remove(OUT + "/ppl", { recursive: true }).catch(() => 0); await Deno.mkdir(OUT + "/ppl", { recursive: true });
for await (const f of Deno.readDir(ppl)) if (/^(cast\.json|p\d\d(_[cf])?\.(glb|webp))$/.test(f.name)) { await Deno.copyFile(`${ppl}/${f.name}`, `${OUT}/ppl/${f.name}`); size["ppl/" + f.name] = (await Deno.stat(`${OUT}/ppl/${f.name}`)).size; }
const sum = Object.values(size).reduce((a, b) => a + b, 0), MB = (n: number) => (n / 1048576).toFixed(2) + " MB", big = Object.entries(size).sort((a, b) => b[1] - a[1])[0]; if (sum > 60 * 1048576) throw new Error("超過 60 MB：" + MB(sum));
console.log(`建好 ${OUT}\n新版 ${dirs.new}\n舊版 ${dirs.old}\nindex ${MB(size["index.html"])}　old ${MB(size["old.html"])}　new ${MB(size["new.html"])}　人物 ${Object.keys(size).filter((f) => f.startsWith("ppl/")).length} 檔\n最大的一個 ${big[0]} ${MB(big[1])}　全部 ${Object.keys(size).length} 檔 ${MB(sum)}`);
