// 走一遍、拍下來、量切換花多久：deno run -A design/mahjong/look4/shot.ts <示範資料夾> <存圖資料夾> [步驟 …]
// SZ=mac|ph|land；BOX=1 包進沒有來源的框裡跑（artifact 就是這樣），每題每案按一次。框裡的主控台要看得到，CHROME 那支要多帶 --disable-features=IsolateSandboxedIframes,site-per-process；EDGE=1 換上去的那一刻連拍，看有沒有白一下、黑一下。
// 步驟＝題-案-狀態[@擺好之後再等幾毫秒]，用真的滑鼠／手指去按外殼的鈕。不給＝每題每案每個狀態都走，再切回來一次量第二次。
import { Page, sleep } from "../../../scripts/_mahjong.ts";
const [dir, to, ...given] = Deno.args, sz = Deno.env.get("SZ") ?? "mac", SZ: Record<string, any> = { mac: { w: 1440, h: 900, dpr: 1 }, ph: { w: 393, h: 852, dpr: 2, mobile: true }, land: { w: 844, h: 390, dpr: 2, mobile: true } }, box = !!Deno.env.get("BOX"), edge = !!Deno.env.get("EDGE");
const abs = await Deno.realPath(dir), MIME: Record<string, string> = { html: "text/html; charset=utf-8", json: "application/json", webp: "image/webp", glb: "model/gltf-binary" }, sent = { n: 0, bad: [] as string[] };
const srv = Deno.serve({ port: 0, onListen: () => {} }, async (q) => { const f = decodeURIComponent(new URL(q.url).pathname), h = { "content-type": MIME[f.split(".").pop() ?? ""] ?? "text/plain", "access-control-allow-origin": "*", "cache-control": "max-age=600" };
  if (f === "/favicon.ico") return new Response(null, { status: 204 }); if (f === "/box") return new Response('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><style>*{margin:0}iframe{position:fixed;inset:0;width:100%;height:100%;border:0}</style><iframe sandbox="allow-scripts" allow="autoplay" src="/index.html"></iframe>', { headers: { "content-type": MIME.html } }); try { const b = await Deno.readFile(abs + (f === "/" ? "/index.html" : f)); sent.n += b.length; return new Response(b, { headers: h }); } catch { sent.bad.push(f); return new Response("404", { status: 404 }); } });
const base = `http://127.0.0.1:${(srv.addr as Deno.NetAddr).port}`, topics = JSON.parse(await Deno.readTextFile(new URL("topics.json", import.meta.url))), p = await Page.start(SZ[sz]); await Deno.mkdir(to, { recursive: true });
const TAP = async (x: number, y: number) => sz === "mac" ? await p.click(x, y) : await p.tap(x, y);
/* 按外殼上的那顆：先確定那個位置點下去真的是它 */
const press = async (q: string) => { const r = await p.eval<any>(`(()=>{const e=document.querySelector(${JSON.stringify(q)});if(!e)return null;e.scrollIntoView({inline:"nearest",block:"nearest"});const b=e.getBoundingClientRect(),x=b.left+b.width/2,y=b.top+b.height/2,h=document.elementFromPoint(x,y);return{x,y,w:b.width,h:b.height,ok:!!h&&(h===e||e.contains(h))}})()`); if (!r) throw new Error("沒有這顆 " + q); if (!r.ok) throw new Error("按不到 " + q); await TAP(r.x, r.y); return r; };
const done = (what: string) => p.until("window.LOOK&&!LOOK.busy&&LOOK.cur", what, 45000), rows: string[] = [];
/* 手機換一版會把整個 iframe 拿掉，還在路上的檔案跟著取消：那不是錯 */
const oks = () => p.logs.filter((l) => /^(例外|error|warn|載不到)/.test(l) && !/ERR_ABORTED/.test(l));
try {
  if (box) {      /* 框裡是別的來源，問不到它：先在外面走一遍記下每顆鈕在哪，再進框裡照著按 */
    await p.cdp("Page.navigate", { url: base + "/index.html" }); await done("第一次"); const at = (q: string) => p.eval<{ x: number; y: number }>(`(()=>{const b=document.querySelector(${JSON.stringify(q)}).getBoundingClientRect();return{x:b.left+b.width/2,y:b.top+b.height/2}})()`), next = topics.length > 1 ? await at("#next") : null, map: any[] = [];
    for (const t of topics) { map.push(await Promise.all(t.o.map(async (o: any) => [t.k + "-" + o[0], await at(`#opt [data-v="${o[0]}"]`)]))); if (topics.length > 1) { await press("#next"); await done("換題"); } }
    p.logs.length = 0; await p.cdp("Page.navigate", { url: base + "/box" }); await sleep(5000); for (const l of map) { for (const [n, b] of [...l.slice(1), l[0]]) { await TAP(b.x, b.y); await sleep(sz === "mac" ? 1800 : 2600); await p.shot(`${to}/box-${n}-${sz}.png`); } if (next) { await TAP(next.x, next.y); await sleep(1500); } } console.log("沒有來源的框：每題每案都按過");
  }
  else {
    const t0 = Date.now(); await p.cdp("Page.navigate", { url: base + "/index.html" }); await done("第一次"); console.log(`${sz} 第一次看到作品 ${Date.now() - t0}ms`);
    /* 不給步驟＝每個狀態兩版都看，第二版看完不切回來就往下一個，最後再回到頭兩個：2026-12-31 有一條「按過開始、看過整桌」之後一邊的鈕整排不見，每一步都切回來的走法永遠碰不到 */
    const all: string[] = given.length ? given : topics.flatMap((t: any) => { let v = "n"; const w = t.o.map((o: any) => o[0]); if (!w.includes(v)) v = w.at(-1); return [...t.s, ...t.s.slice(0, 2)].flatMap((s: any) => { const a = [v, ...w.filter((x: string) => x !== v)]; v = a.at(-1)!; return a.map((x) => [t.k, x, s[0]].join("-")); }); }); let q = "";
    /* 牌桌那兩個看點藏掉介面，其他的一定要有鈕、桌子要按得動 */
    const face = async (j: string, table: boolean) => { const r = await p.eval<any>(`(()=>{const f=document.querySelector('#stage iframe.on'),d=f.contentDocument,w=f.contentWindow;return{bare:d.body.classList.contains('lab-bare'),n:[...d.querySelectorAll('button')].filter(e=>e.offsetWidth&&w.getComputedStyle(e).visibility==='visible').length,dead:w.getComputedStyle(d.getElementById('table')).pointerEvents==='none'}})()`); if (table ? !r.bare || r.n : r.bare || !r.n || r.dead) { lost.push(j); console.log("✗ 介面不對", j, JSON.stringify(r)); } }, lost: string[] = [];
    const run = async (j: string, pic = true) => {
      const [n, ms] = j.split("@"), [k, v, s] = n.split("-"), L0 = await p.eval<number>("LOOK.log.length"); let hit = false;
      for (let g = 0; g < 4 && (await p.eval<string>("location.hash.slice(1).split('-')[0]")) !== k; g++) { await press("#next"); await done("換題 " + k); hit = true; } q = k;
      const cur = () => p.eval<string[]>("[document.querySelector('#opt [aria-pressed=true]')?.dataset.v,document.querySelector('#sta [aria-pressed=true]')?.dataset.s]");
      if ((await cur())[1] !== s) { await press(`#sta [data-s="${s}"]`); await done(j); hit = true; } if ((await cur())[0] !== v) { if (edge) await strip(n, () => press(`#opt [data-v="${v}"]`)); else await press(`#opt [data-v="${v}"]`); await done(j); hit = true; } else if (!hit && topics.find((t: any) => t.k === k).s.find((x: any) => x[0] === s)[3] === "move") { await press("#sta .re"); await done(j); }
      const log = await p.eval<any[]>(`LOOK.log.slice(${L0})`), last = log.at(-1); await sleep(+(ms ?? 1500)); await face(j, topics.find((t: any) => t.k === k).s.find((x: any) => x[0] === s)[3] === "table"); if (pic) await p.shot(`${to}/${n}${ms ? "_" + ms : ""}-${sz}.png`); const live = await p.eval<number>("LOOK.live"); rows.push(`${j}\t${last ? last[2] + "ms\t從 " + last[0] : "已經在這裡"}\t開著 ${live} 份`); console.log(rows.at(-1));
    };
    /* 換的那一刻：畫面送出來的每一格都收，看最亮、最暗有沒有跳 */
    const strip = async (n: string, f: () => Promise<unknown>) => { await Deno.mkdir(`${to}/edge`, { recursive: true }); let on = true, i = 0; const loop = (async () => { while (on) await p.shot(`${to}/edge/${n}-${String(i++).padStart(3, "0")}-${sz}.png`); })(); await f(); await done(n); await sleep(350); on = false; await loop; };
    for (const j of all) await run(j); if (!given.length) { console.log("— 第二次 —"); for (const j of topics.flatMap((t: any) => [...t.o, t.o[0]].map((o: any) => [t.k, o[0], t.s[0][0]].join("-")))) await run(j + "@300", false); }
    /* 還沒擺好就按別的 */
    if (!given.length) for (const t of topics) for (const [s, kind] of t.s.map((x: any) => [x[0], x[3]])) if (kind === "table") for (const gap of [150, 400, 800]) { const w = t.s[0][0], v = await p.eval<string>("document.querySelector('#opt [aria-pressed=true]').dataset.v"); await press(`#sta [data-s="${s}"]`); await sleep(gap); await press(`#sta [data-s="${w}"]`); await done("快按"); await sleep(500); await face(`快按 ${s}→${w} ${gap}ms ${v}`, false); await press(`#opt [data-v="${v === "0" ? "n" : "0"}"]`); await done("快按"); await sleep(500); await face(`快按後切過去 ${gap}ms`, false); }
    if (lost.length) Deno.exitCode = 1; console.log(lost.length ? "✗ 介面不對 " + lost.length + " 次" : "每一步的鈕和桌子都對");
    const small = await p.eval<string[]>(`[...document.querySelectorAll('#ctl button')].filter(b=>b.offsetWidth&&getComputedStyle(b).visibility!=='hidden').map(b=>[b.id||b.dataset.v||b.dataset.s||'re',Math.round(b.offsetWidth),Math.round(b.offsetHeight)]).filter(b=>b[1]<44||b[2]<44).map(String)`); const sc = await p.eval<any>("({w:innerWidth,h:innerHeight,sw:document.documentElement.scrollWidth,ctl:document.getElementById('ctl').getBoundingClientRect().height,st:document.getElementById('stage').getBoundingClientRect().toJSON()})");
    console.log("小於 44 的鈕", small.join(" ") || "沒有", "｜控制列高", sc.ctl, "｜作品", Math.round(sc.st.width) + "×" + Math.round(sc.st.height), "｜左右有沒有多出來", sc.sw > sc.w ? "有" : "沒有"); console.log("載了", (sent.n / 1048576).toFixed(1), "MB｜404", sent.bad.join(" ") || "沒有");
  }
  const bad = oks(); console.log(bad.length ? "✗ 主控台 " + bad.length + " 筆：" + bad.slice(0, 6).join(" ｜ ") : "主控台零錯誤"); if (bad.length) Deno.exitCode = 1;
} catch (e) { console.log("✗", String(e).slice(0, 500), "\n", p.logs.slice(-8).join("\n").slice(0, 1500)); await p.shot(`${to}/_bad-${sz}.png`).catch(() => 0); Deno.exitCode = 1; } finally { await p.close(); await srv.shutdown(); }
Deno.exit(Deno.exitCode);
