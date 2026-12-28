// 第四輪示範頁：deno run -A design/mahjong/pick/build.ts <輸出資料夾> [放人物素材的資料夾] [放臉的資料夾]
// 出 index.html（外殼：選題、選案、記答案）、table.html（docs/mahjong 的真遊戲＋lab.js 帶路）、ppl/（人物）。
// 示範的就是要上線的那套程式。同一個檔要比好幾案時，照 VAR 把那個常數換掉各併一份，畫面上切換是換掛哪一份。
// ⚠️ 人物素材不在 repo 裡，也不准放進來；這裡只抄到輸出的資料夾。放臉的資料夾＝faces.py 出的（list.json：代號、名字、有哪幾張；名字也只在那裡）
import * as esbuild from "npm:esbuild@0.25.12";
const here = new URL("./", import.meta.url), docs = new URL("../../../docs/mahjong/", here), [out, ppl, faces] = Deno.args; if (!out) throw new Error("要給輸出的資料夾");
const path = (u: URL) => decodeURIComponent(u.pathname), read = (u: URL | string) => Deno.readTextFile(u);
const once = (s: string, a: string, b: string, w: string) => { if (s.split(a).length !== 2) throw new Error(`${w}：找不到或不只一處「${a.slice(0, 60)}」`); return s.replace(a, () => b); };
/* 哪一題、換哪個檔的哪個常數、每一案換成什麼。kids＝要跟著一起換一份的檔。old＝整個檔換成那一版（「現況」） */
type Var = { q: string; file: string; at: string; from: string; to: Record<string, string>; kids?: RegExp; old?: string };
const VAR: Var[] = [
  { q: "bar", file: "show_turn.js", at: "show_turn.js", from: 'LEVEL = "亮"', to: { a: 'LEVEL = "暗"', b: 'LEVEL = "中"', c: 'LEVEL = "亮"' }, old: "1c2f431", kids: /^glow\.js$/ },
  { q: "more", file: "show_lian.js", at: "lian_more.js", from: 'MORE = "lamp"', to: { a: 'MORE = "lamp"', b: 'MORE = "ling"', c: 'MORE = "ball"' }, kids: /^lian_(flag_[abc]|more)\.js$/ },
  { q: "emote", file: "show_emote.js", at: "emote_bar.js", from: 'LOOK = "b"', to: { a: 'LOOK = "b"', b: 'LOOK = "a"' }, kids: /^emote_bar\.js$/ },
];
/* 示範用的接線：不存檔、不連線、人物從旁邊的 ppl/ 拿、換案時人不用重載。接不上就停，不要默默變成別的樣子 */
const PATCH: Record<string, [string, string][]> = {
  "game.js": [["const Q = new URLSearchParams(location.search)", 'const Q = new URLSearchParams("seed=9")'], ["const save = () => { if(!AUTO)", "const save = () => { if(false)"], ["toss, openPref, openRules, openScore, resume, redraw,", "toss, openPref, openRules, openScore, resume, redraw, begin, paint,"]],
  "emote_acts.js": [['(FINGER === "hand" && A.fingers ? flip : foam)', '((globalThis.PICK || {}).flip !== "b" && A.fingers ? flip : foam)']],
  "people_store.js": [["export const base = other ? other.replace(/\\/*$/, \"/\") : BASE;", 'export const base = "ppl/";']],
  "people.js": [["PPL.keepOnly(\"table\", []);", ""]],
};
const name = (p: string) => p.split("/").pop()!;
const pick: esbuild.Plugin = { name: "pick", setup(b) {
  b.onResolve({ filter: /^\.\/[\w.]+\.js$/ }, (a) => {
    const n = name(a.path), v = VAR.find((x) => x.file === n), d = a.pluginData as { q: string; v: string } | undefined; if (!a.importer.startsWith(path(docs))) return;
    if (d && VAR.find((x) => x.q === d.q)!.kids?.test(n)) return { path: path(new URL(n, docs)), suffix: `?${d.q}=${d.v}`, pluginData: d };
    if (v && !d) return { path: v.q, namespace: "pick" };
  });
  /* 換案的那一層：掛上去的時候看現在選哪一案 */
  b.onLoad({ filter: /.*/, namespace: "pick" }, (a) => {
    const v = VAR.find((x) => x.q === a.path)!, ks = [...(v.old ? ["0"] : []), ...Object.keys(v.to)];
    return { resolveDir: path(docs), loader: "js", contents: `const M = {${ks.map((k) => `${JSON.stringify(k)}:() => import(${JSON.stringify(`pick:${v.q}=${k}`)})`).join(", ")}};\nexport default async K => { const m = await M[(globalThis.PICK || {})[${JSON.stringify(v.q)}] || ${JSON.stringify(Object.keys(v.to).find((k) => v.to[k] === v.from))}](); K.live(); return m.default(K); };` };
  });
  b.onResolve({ filter: /^pick:/ }, (a) => { const [q, v] = a.path.slice(5).split("="), x = VAR.find((y) => y.q === q)!; return { path: path(new URL(x.file, docs)), suffix: `?${q}=${v}`, pluginData: { q, v } }; });
  b.onLoad({ filter: /docs\/mahjong\/[\w.]+\.js$/ }, async (a) => {
    const n = name(a.path), d = a.pluginData as { q: string; v: string } | undefined; let s: string | null = null;
    if (d) { const x = VAR.find((y) => y.q === d.q)!; if (d.v === "0") { const r = await new Deno.Command("git", { args: ["show", `${x.old}:docs/mahjong/${n}`], cwd: path(here) }).output(); if (!r.success) throw new Error("拿不到舊版 " + n); s = new TextDecoder().decode(r.stdout); } else { s = await read(a.path); if (n === x.at) s = once(s, x.from, x.to[d.v], n); } }
    for (const [x, y] of PATCH[n] || []) s = once(s ?? await read(a.path), x, y, n);
    return s === null ? undefined : { contents: s, loader: "js", resolveDir: path(docs), pluginData: d };
  });
} };
const js = await esbuild.build({ entryPoints: [path(new URL("lab.js", here))], bundle: true, format: "esm", write: false, charset: "utf8", minify: true, external: ["three", "three/*"], legalComments: "none", plugins: [pick], loader: { ".webp": "dataurl", ".mp3": "dataurl", ".png": "dataurl" } });
await esbuild.stop();
let h = await read(new URL("index.html", docs));
for (const [x, f] of [...h.matchAll(/<link rel="stylesheet" href="([\w.]+\.css)">/g)].map((m) => [m[0], m[1]])) h = once(h, x, `<style>\n${await read(new URL(f, docs))}</style>`, "index.html");
h = once(h, h.match(/<script defer src="[^"]*supabase[^"]*"><\/script>/)![0], "", "index.html");
h = once(h, '<script type="module" src="game.js"></script>', `<script type="module">\n${js.outputFiles[0].text.replaceAll("</script", "<\\/script")}</script>`, "index.html");
h = once(h, "<title>台灣麻將</title>", "<title>麻將示範・牌桌</title>", "index.html");
await Deno.mkdir(out + "/ppl", { recursive: true }); await Deno.writeTextFile(out + "/table.html", h);
if (ppl) for await (const f of Deno.readDir(ppl)) if (/^(cast\.json|p\d\d(_[cf])?\.(glb|webp))$/.test(f.name)) await Deno.copyFile(`${ppl}/${f.name}`, `${out}/ppl/${f.name}`);
/* 人物那一題：沒給臉就整題拿掉，名單從臉的資料夾來 */
let topics = JSON.parse(await read(new URL("topics.json", here)));
if (faces) { await Deno.mkdir(out + "/faces", { recursive: true }); const l = JSON.parse(await Deno.readTextFile(faces + "/list.json")); for (const x of l) for (const k of ["p", "t", ...x.c]) await Deno.copyFile(`${faces}/${x.id}_${k}.webp`, `${out}/faces/${x.id}_${k}.webp`); topics.find((t: { k: string }) => t.k === "ppl").people = l; } else topics = topics.filter((t: { k: string }) => t.k !== "ppl");
await Deno.writeTextFile(out + "/index.html", once(await read(new URL("shell.html", here)), "/*TOPICS*/[]", JSON.stringify(topics).replaceAll("<", "\\u003c"), "shell.html"));
console.log(out, (h.length / 1024 | 0) + " KB");
