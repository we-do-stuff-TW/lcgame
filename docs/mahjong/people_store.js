/* ============================================================
   人物素材：名字、平面頭像、立體的人，從哪裡拿、拿不到怎麼辦
   ------------------------------------------------------------
   程式裡只認代號（cast.js 的 p01～p18）。名字、臉、模型都不在這個公開的 repo 裡，執行時才去素材庫拿。

   三條規矩：
   · 不擋路。每一支都不會丟例外：拿不到就是 ""（名字）或 null（圖、模型），叫的人退回原本的名牌與頭像。
   · 用到哪一位才載哪一位，同一位只載一次。失敗的 20 秒後才准再試，不會一直敲。
   · 位址只有 BASE 一個地方。換一批素材＝換最後那一段版本，舊的留著，快取就不會混到。

   素材庫裡：cast.json（[{id, name}]）、pNN_c.webp 去背的平面頭像、pNN.glb 模型、pNN.webp 全身貼圖、pNN_f.webp 臉
   ============================================================ */
import { isCast } from "./cast.js";

const BASE = "https://psuchtzacdppdpltpglg.supabase.co/storage/v1/object/public/mj-people/v1/";
/* 本機開發可以用 ?ppl=/__ppl/ 指到別處；上線的網址不准：連結傳出去就能把別人的圖塞進來 */
const local = typeof location === "undefined" || location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
const other = local && typeof location !== "undefined" && new URLSearchParams(location.search).get("ppl");
export const base = other ? other.replace(/\/*$/, "/") : BASE;
const TMO = 25000, AGAIN = 20000;

const FILE = {face:"_c.webp", model:".glb", skin:".webp", head:"_f.webp"};
export const url = (ch, what) => base + ch + FILE[what];
const get = async (u, as) => { const r = await fetch(u, {signal:AbortSignal.timeout ? AbortSignal.timeout(TMO) : undefined}); if(!r.ok) throw new Error(u.slice(base.length) + " " + r.status); return r[as](); };

/* 同一個東西只拿一次；失敗回 null，過一陣子才准再試 */
const got = new Map();
function once(key, f){
  const o = got.get(key); if(o && !(o.bad && performance.now() - o.bad > AGAIN)) return o.p;
  const x = {bad:0, v:null}; x.p = f().then(v => x.v = v, e => { x.bad = performance.now(); console.warn("人物素材拿不到：" + (e && e.message || e)); return null; }); got.set(key, x); return x.p;
}

/* ---- 名字 ---- */
let NAMES = {}; const heard = new Set();
/* 還沒載到、名單上沒寫名字的那幾位都回 ""：叫的人用自己原本的名字 */
export const nameOf = ch => NAMES[ch] || "";
export const names = () => once("cast", async () => { const L = await get(base + "cast.json", "json"); NAMES = Object.fromEntries(L.filter(x => x && isCast(x.id) && x.name).map(x => [x.id, String(x.name)])); for(const f of heard) f(); return NAMES; });
/* 名字到了叫一次（已經到了就不叫，直接用 nameOf） */
export const onNames = f => { heard.add(f); return () => heard.delete(f); };

/* ---- 平面頭像 ---- 回載好、解好的 <img>（可以直接畫進畫布），拿不到回 null */
export const face = ch => !isCast(ch) ? Promise.resolve(null) : once("face:" + ch, async () => { const m = new Image(); m.crossOrigin = "anonymous"; m.alt = ""; m.src = url(ch, "face"); await m.decode(); return m; });
/* 已經載好的才給，沒好回 null：給一邊畫一邊問的地方 */
export const faceNow = ch => { const o = got.get("face:" + ch); return o && o.v || null; };

/* ---- 立體的人 ---- 回 {id, scene, animations, box, skin, head}，拿不到回 null。
   scene 是正本，同一位在別處也可能在用：要擺進場景請自己 clone（SkeletonUtils.clone），材質自己做。
   skin 全身貼圖、head 臉的貼圖、box 臉投在哪裡（模型檔裡記的）。貼圖已經設好顏色空間與方向 */
let tools = null;
const three = () => tools || (tools = Promise.all([import("three"), import("three/addons/loaders/GLTFLoader.js")]).then(([T, G]) => ({T, gltf:new G.GLTFLoader()}), e => { tools = null; throw e; }));
export const model = ch => !isCast(ch) ? Promise.resolve(null) : once("model:" + ch, async () => {
  const [{T, gltf}, buf] = await Promise.all([three(), get(url(ch, "model"), "arrayBuffer")]), g = await gltf.parseAsync(buf, ""), box = (g.asset.extras || {}).face || null;
  /* 圖先在背後解好再交給顯卡，牌桌不會頓一下；瀏覽器不會這招就用一般的 <img> */
  const pixels = async b => { try{ return await createImageBitmap(b, {imageOrientation:"none", premultiplyAlpha:"none", colorSpaceConversion:"none"}); }catch(e){ const m = new Image(), u = URL.createObjectURL(b); try{ m.src = u; await m.decode(); return m; }finally{ URL.revokeObjectURL(u); } } };
  const tex = async what => { const t = new T.Texture(await pixels(await get(url(ch, what), "blob"))); t.colorSpace = T.SRGBColorSpace; t.flipY = false; t.anisotropy = 8; t.needsUpdate = true; return t; };
  const [skin, head] = await Promise.all([tex("skin"), box ? tex("head") : null]); return {id:ch, scene:g.scene, animations:g.animations || [], box, skin, head};
});
/* 誰（table 桌邊三位、me 自己做動作、room 開房那頁）現在要用哪幾位。沒有人要的模型就丟掉：一位的貼圖展開有十幾 MB，打一晚上換過十幾位，手機會被系統收掉。
   各記各的：以前只有一張名單，桌邊換一個人，就把我自己那一份也收走。要先登記再拿（model），不然拿到一半會被別人那次收掉。
   給 null＝這一頁不用了，先不丟：下一頁（牌桌）多半是同一批人，等它登記好再收 */
const using = new Map();
export function keepOnly(who, list){
  if(!list) return void using.delete(who); using.set(who, list); const all = new Set([...using.values()].flat());
  for(const [k, o] of got) if(k.startsWith("model:") && !all.has(k.slice(6))){ got.delete(k); o.p.then(m => { if(!m) return; for(const t of [m.skin, m.head]) if(t){ t.dispose(); if(t.image && t.image.close) t.image.close(); } m.scene.traverse(n => { if(n.geometry) n.geometry.dispose(); }); }); }
}
/* 先在背後拿（頭像、模型都要的話給 true）。不等、不報 */
export const warm = (list, too) => { for(const ch of list) if(isCast(ch)){ face(ch); if(too) model(ch); } };
