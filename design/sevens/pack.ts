// 排七示範頁併成一個 HTML：deno run -A design/sevens/pack.ts [輸出的檔]
import * as esbuild from "npm:esbuild@0.25.12";
const at = (f: string) => decodeURIComponent(new URL(f, import.meta.url).pathname), out = Deno.args[0] ?? at("index.html");
const uri = async (f: string) => { const b = await Deno.readFile(at(f)); let s = ""; for (const x of b) s += String.fromCharCode(x); return JSON.stringify("data:image/webp;base64," + btoa(s)); };
const r = await esbuild.build({ entryPoints: [at("demo.js")], bundle: true, format: "esm", write: false, charset: "utf8", external: ["three", "three/*"], define: { CARDS: await uri("../../docs/sevens/cards.webp"), BACK: await uri("../../docs/sevens/back.webp"), GRID: await Deno.readTextFile(at("../../docs/sevens/cards.json")) } });
await esbuild.stop();
const h = await Deno.readTextFile(at("page.html")), js = r.outputFiles[0].text.replaceAll("</script", "<\\/script");
if (h.split("/*APP*/").length !== 2) throw new Error("page.html 裡的 /*APP*/ 要剛好一處");
const o = h.replace("/*APP*/", () => "\n" + js); await Deno.writeTextFile(out, o); console.log(out, (o.length / 1024 | 0) + " KB");
