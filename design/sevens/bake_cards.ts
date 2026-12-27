// 排七的牌面：從 11 正在跑的那一頁，把立體牌用的圖集（52 張）與牌背原樣取出來，存成一張 webp。
//   deno run -A design/sevens/bake_cards.ts
// 11 改了牌面就重跑一次；不在這裡另外畫一份。圖集每格怎麼排，寫在旁邊的 cards.json（11 的點數 14 是 A）。
import { Browser } from "../../scripts/_browser.ts";
const OUT = new URL("../../docs/sevens/", import.meta.url), b = await Browser.start({ gl: true, hooks: true });
try {
  // 牌背與黑桃 A 上印的是「11 UP & DOWN」。畫法照 11，只在畫字那一刻把字換掉（換完重載一次，讓頁面從頭畫）。
  // 牌背（小畫布）的「11」換成「7」；黑桃 A 中間那個（大圖集）不寫字——排七裡一張 A 中間印著大大的 7 會看錯
  await b.open("?lang=zh&dim=3&hold=1");
  await b.cdp("Page.addScriptToEvaluateOnNewDocument", { source: `{ const f = CanvasRenderingContext2D.prototype.fillText, W = {"11":"7", "UP & DOWN":"SEVENS"}; window.__swap = {}; CanvasRenderingContext2D.prototype.fillText = function(t, ...a){ if(W[t]){ __swap[t] = (__swap[t] || 0) + 1; if(t === "11" && this.canvas.width > 1000) return; t = W[t]; } return f.call(this, t, ...a); }; }` });
  await b.cdp("Page.reload", {}); await new Promise((r) => setTimeout(r, 400));
  await b.until(`return !!(UD.dim && document.body.classList.contains("is3d") && UD.__3d && UD.__3d().S && UD.__3d().S.atlas && UD.sync3d)`, "立體牌桌起來了", 15000);
  // 桌上沒有局也沒關係：UD.G 是頁面自己的那一局，改它的牌組設定再同步，圖集就會重畫成 52 張
  await b.eval(`if(!UD.G) throw new Error("頁面上沒有局"); UD.G.cfg.decks = 1; UD.G.cfg.minRank = 2; UD.G.cfg.jokers = 0; UD.sync3d(); return 1`);
  await b.until(`const S = UD.__3d().S; return S.minRank === 2 && !S.jokers && S.artRev > 0 && Object.keys(S.atlas.cell).length === 52`, "52 張的圖集", 15000);
  const r = await b.eval<{ w: number; h: number; cols: number; rows: number; cell: Record<string, { c: number; r: number }>; face: string; back: string; bw: number; bh: number; deck: string }>(`
    const S = UD.__3d().S, A = S.atlas, c = A.tex.image, bk = [...S.mats.values(), S.backMat].filter(Boolean).find(m => m === S.backMat) || S.backMat, k = bk && bk.map ? bk.map.image : null;
    return {w:c.width, h:c.height, cols:A.cols, rows:A.rows, cell:A.cell, face:c.toDataURL("image/webp", .9), back:k ? k.toDataURL("image/webp", .9) : "", bw:k ? k.width : 0, bh:k ? k.height : 0, deck:UD.deck().id};`);
  const save = async (n: string, u: string) => { const d = Uint8Array.from(atob(u.split(",")[1]), (c) => c.charCodeAt(0)); await Deno.writeFile(new URL(n, OUT), d); return d.length; };
  const sw = await b.eval<Record<string, number>>(`return window.__swap`); if (!(sw["11"] >= 2 && sw["UP & DOWN"] >= 2)) throw new Error("字沒換到：" + JSON.stringify(sw));
  if (!r.back) throw new Error("找不到牌背的貼圖");
  console.log(r.deck, r.w, r.h, r.cols, r.rows, "牌面", (await save("cards.webp", r.face)) / 1024 | 0, "KB 牌背", r.bw, r.bh, (await save("back.webp", r.back)) / 1024 | 0, "KB");
  await Deno.writeTextFile(new URL("cards.json", OUT), JSON.stringify({ cols: r.cols, rows: r.rows, cell: Object.fromEntries(Object.entries(r.cell).map(([k, v]) => [k, [v.c, v.r]])) }));
} finally { await b.close(); }
