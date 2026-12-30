/* ============================================================
   等待畫面 b：走進書房
   ------------------------------------------------------------
   站在房間的一角往裡看：書櫃、壁爐、燈下的牌桌、四張椅子。四個人（包含我）都是立體的，每個人坐的就是牌局裡自己的位子（0 我、1 右家、2 對面、3 左家）：
   我在畫面近處右邊，看得到側臉；對面和右家正對鏡頭，朋友走進來坐下時看到的是正面。
   空位的椅子拉開著；人來了從旁邊走進來坐下，椅子收進去；人走了起身離開。
   房號、開始是桌上的牌；名字、分享、換角色印在桌布上；規則是牆上那張價目表，改規則就是走到牆邊換紅筆圈的那一格。
   換角色＝鏡頭走到左家旁邊的桌沿上面，我轉過來看鏡頭，十八張牌立在桌上。回去走同一條路。按開始＝鏡頭從房間角落往桌子上面升、轉四十度，接到抓位的銅盤。
   別人按的也走同一段，只是反過來：先聽到開局了，升上去才換頁（gate "leave"）。正站在牆邊看規則、正在挑角色就不走了，直接淡過去。

   ⚠️ 房間、座位都跟牌局同一個方向，只有鏡頭站的地方不一樣。改過兩次才到這裡：先是整間房轉半圈（按開始要轉回來、鏡頭繞大半圈），再來是我跟對面那位對調（才看得到我的臉，可是換頁那一下兩個人互換）。
   只要等待時坐的不是牌局的位子，換頁就一定要補一個對不起來的動作；要看臉就挪鏡頭，不要挪人。

   這支只管長怎樣、按了叫誰；A 是什麼見 room_scene.js 檔頭，按鈕的名字（data-k）跟那一版一樣，測試兩邊都能跑。
   人和椅子在 wait_b_folk.js，牆上那張紙在 wait_b_sheet.js。
   ============================================================ */
import { THREE, U, PPL, reduced } from "./show_kit.js";
import { CAST } from "./cast.js";
import { headOf, tex } from "./room_board.js";
import { real, fonts, carve, V, Q, SERIF, io, out3, follow } from "./room_set.js";
import { pad } from "./room_hud.js";
import { START, DRY as RAW } from "./room_glyph.js";
import { fitter, shade, inked, lying, LEAST } from "./wait_fit.js";
import { folk, HEAD, SEATED } from "./wait_b_folk.js";
import { sheet } from "./wait_b_sheet.js";
import { seam, eye, between, stand as from, lens, MOUTH } from "./seam.js";
import { DEEP } from "./table_pit.js";
import { entry } from "./folk.js";
import { CHAIR } from "./people.js";
import { overdue } from "./room_late.js";

const UP = V(0, 1, 0), CREAM = "#efe9d3", GOLD = "#f6cf7d", INK = "#1d1a17", RED = "#a3231f", DIM = "#a7a593", N = CAST.length;
const mix = (a, b, k) => a + (b - a) * k, lim = (a, x, b) => Math.max(a, Math.min(b, x)), sm = k => { k = lim(0, k, 1); return k * k * (3 - 2 * k); }, mod = (a, n) => ((a % n) + n) % n;
/* 鏡頭都走這一條：一開始就在動（不往回收），三分之一的地方最快，後面長長地停。頭一格不是滿速，大東西才不會像被踢了一腳 */
const flow = k => 1 - Math.pow(1 - k, 3) * (1 + 3 * k);

/* 鏡頭站在左邊那面牆的外面往裡看。牆是單面的，從背後看不到；釘在上面的護牆板、小書櫃、茶几、書、畫框是立體的，會變成幾條黑線和黑塊橫在人和椅子前面。
   跟前牆同一條規矩（room_look.js 的「前牆」）：鏡頭在牆外就不畫那一面，走進來了牆自己看得到，上面的東西也同一格回來。
   房間併成幾大塊了，沒辦法整件藏：把屬於那面牆的三角形排到最後面，再少畫後面那一段。順序換過不用還，少畫的那一段離開時還 */
function cutaway(house, K){
  const X0 = -14, mine = (x, z) => x < X0 + 3 && x - X0 < z + 13 /* 靠左牆比靠書櫃那面牆近 */, m4 = new THREE.Matrix4(), flip = [];
  for(const m of house.children){
    if(m.isInstancedMesh){ let n = m.count; const all = n; while(n && (m.getMatrixAt(n - 1, m4), mine(m4.elements[12], m4.elements[14]))) n--; if(n < all) flip.push(on => { m.count = on ? all : n; }); }
    else if(m.isMesh && m.geometry.index && m.geometry.index.count > 600){
      const g = m.geometry, I = g.index, q = g.attributes.position, a = [], b = []; for(let i = 0; i < I.count; i += 3){ const t = [I.getX(i), I.getX(i + 1), I.getX(i + 2)]; (mine((q.getX(t[0]) + q.getX(t[1]) + q.getX(t[2])) / 3, (q.getZ(t[0]) + q.getZ(t[1]) + q.getZ(t[2])) / 3) ? b : a).push(...t); }
      if(!b.length) continue; const n = a.length; I.array.set(a.concat(b)); I.needsUpdate = true; flip.push(on => g.setDrawRange(0, on ? Infinity : n));
    } else if(m.isGroup && mine(m.position.x, m.position.z)) for(const c of m.children) if(c.isMesh && c.visible) flip.push(on => { c.visible = on; });      /* 只藏東西不藏燈：燈的數目一變，全部的材質要重編 */
  }
  let was = true; const show = on => { if(on === was) return; was = on; for(const f of flip) f(on); }; K.on(() => show(true)); return x => show(x > X0);
}

export function scene(K, A){
  const R = real(K), {S} = R, cam = S.camera, snd = (n, o) => { const f = K.SND.sfx[n]; if(f) f(o || {}); }, img = [];
  K.cls("r2on"); K.css(CSS);
  const got = {0:-1, 1:-1, 2:-1, 3:-1}, seated = [{}, {}, {}, {}], nameOf = i => PPL.nameOf(CAST[i]), owner = i => [1, 2, 3].find(r => got[r] === i && seated[r].kind === "human");
  const page = document.createElement("template"); page.innerHTML = `<section class="r2 wb" tabindex="-1" aria-label="${A.code() ? "房間" : "開場"}"><header class="r2-top"><b>台灣麻將</b><span>${A.records ? '<button class="r2-t" data-t="records">戰績</button>' : ""}<button class="r2-t" data-t="leave">${A.code() ? "離開房間" : "回大廳"}</button></span></header>
<p class="r2-msg" role="alert" hidden></p>
<button class="hit" data-k="code"></button><button class="hit" data-k="share" aria-label="分享連結"></button>
${[1, 2, 3].map(r => `<button class="hit" data-k="ai${r}" hidden></button><div class="r2-who" data-r="${r}" hidden><button class="r2-kick"></button></div>`).join("")}
<button class="hit" data-k="go"></button><button class="hit" data-k="rule"></button><button class="hit" data-k="me" tabindex="-1" aria-hidden="true"></button><button class="hit" data-k="sw" aria-label="換角色"></button><div class="sr" aria-live="polite"></div>
<div class="r2-pk" hidden><div class="r2-ln"></div><div class="r2-nm sr"><b></b></div><div role="radiogroup" aria-label="角色">${CAST.map((c, i) => `<button class="hit tl" role="radio" data-i="${i}"></button>`).join("")}</div><button class="hit" data-k="ok" aria-label="好了"></button></div>
<section class="r2-ch" aria-label="聊天"></section>
<div class="r2-veil" hidden></div><section class="r2-rule" role="dialog" aria-modal="true" aria-labelledby="r2RuleT" tabindex="-1" hidden></section></section>`; const D = page.content.firstElementChild; document.body.append(D); if(!document.querySelector("dialog[open]")) D.focus({preventScroll:true});
  /* 晚一步才拆：聊天的節點要先還回去，不然跟著這一頁不見 */
  K.on(() => queueMicrotask(() => { if(A.bye) A.bye(); D.remove(); })); K.on(() => PPL.keepOnly("room", null));
  const $ = q => D.querySelector(q), hit = {}; for(const b of D.querySelectorAll("[data-k]")) hit[b.dataset.k] = b;
  const who = {}; for(const e of D.querySelectorAll(".r2-who")) who[e.dataset.r] = e;
  const pk = $(".r2-pk"), ln = $(".r2-ln"), nmB = $(".r2-nm b"), tl = [...D.querySelectorAll(".tl")], ch = $(".r2-ch"), tell = t => { $(".sr").textContent = t; }, pending = overdue(K, A, D);
  if(A.host) for(const n of A.host) ch.append(n);

  /* ---- 房間 ---- */
  const house = S.room.g; let lamp = null; for(const g of house.children) if(g.isGroup && Math.abs(g.position.z - 6) < .01 && g.position.x < -9) lamp = g;
  const I0 = S.lamp.intensity, C0 = S.woodMat.clearcoat, F0 = S.fill.intensity; R.keep(S.lamp, "intensity"); R.keep(S.woodMat, "clearcoat"); R.keep(S.fill, "intensity");
  const L0 = S.lamp.position.clone(), L1 = L0.clone().add(V(-2.3, .4, 2.6)), beam = k => { lit = k; S.lamp.position.lerpVectors(L1, L0, k); S.lamp.intensity = mix(210, I0, k); S.woodMat.clearcoat = mix(.12, C0, k); S.fill.intensity = mix(.85, F0, k); S.r.shadowMap.needsUpdate = true; }; let lit = 0; R.keep(S.lamp, "position"); beam(0); K.on(() => { S.r.shadowMap.needsUpdate = true; });      /* 桌燈往鏡頭這邊挪一點：在正上方的話，立著的牌朝我們這一面、對面兩個人的臉都是暗的。
     桌燈 210：書櫃和爐火都進畫面了，桌上那一圈還是要最亮。桌沿的亮漆收掉：從桌角外面看會把補光整片反回來，變成一塊白斑。0＝這一頁的光、1＝牌局的光，坐下去的路上慢慢換 */
  if(lamp) R.keep(lamp, "position", V(12.2, -R.X.TABLE_H, 3.4));      /* 立燈原本就在鏡頭站的這一角，會擋住半張桌子：挪到壁爐的另一邊，離多遠看畫面多寬（stead）。不放對面牆角：那裡牆上本來就有一盞壁燈，兩個燈罩疊在一起 */
  /* 很寬的螢幕看得到地板的盡頭，外面是一塊黑：往鏡頭站的這一角再接三塊一樣的（抓位那一頁也是這樣接的，grab_disc.js） */
  { const f = house.children.find(m => m.isMesh && m.geometry.type === "PlaneGeometry" && Math.abs(m.rotation.x + Q) < .01 && m.position.y < -2.2 && m.geometry.parameters.width > 20); if(f){ const {width:w, height:h} = f.geometry.parameters; for(const [x, z] of [[-1, 0], [0, 1], [-1, 1]]){ const c = f.clone(); c.position.x += x * w; c.position.z += z * h; c.updateMatrix(); R.add(c, house); } } }
  const inside = cutaway(house, K);
  /* 手機是從上面看下來的，看得到燈罩裡面：沒有燈泡就是一個黑洞 */
  if(lamp){ const b = new THREE.Mesh(R.own(new THREE.CircleGeometry(.84, 32)), R.own(new THREE.MeshBasicMaterial({color:0xffdca6}))); b.rotation.x = -Q; b.position.y = 5.55; lamp.add(b); K.on(() => lamp.remove(b)); }
  /* 畫面窄一點，燈就往壁爐那邊靠：燈罩整顆看得到，又不疊到壁爐（爐台右邊那一條邊）。靠到底還是放不下才不畫，光留著（wait_fit.js 的 shade，a 也是這一條）。書櫃旁邊的壁燈在很寬的畫面會被左緣、上緣切到，同一條規則 */
  const sconce = house.children.filter(g => g.isGroup && g.children.some(c => c.isPointLight && c.distance === 9)).map(g => shade(R, g));
  const tall = lamp && shade(R, lamp), stead = () => { if(!lamp) return; const y0 = -R.X.TABLE_H, edge = Math.max(...[0, 4.64].map(y => R.px(V(12.75, y0 + y, .9))[0])); let ok = false; for(let z = 3.4; z > 1.9 && !ok; z -= .1){ lamp.position.z = z; lamp.updateMatrixWorld(true); ok = tall.box()[0] > edge + 6 && tall.whole(o.port ? 6 : 14); } if(!ok){ lamp.position.z = 3.4; lamp.updateMatrixWorld(true); } tall.draw(ok || tall.whole(6)); for(const w of sconce) w.draw(w.whole(4)); };
  if(lamp) lamp.traverse(m => { if(m.material && m.material.emissive && m.material.emissiveIntensity > .5 && m.material.emissiveIntensity < 1) R.keep(m.material, "emissiveIntensity", .5); });

  /* ---- 鏡頭 ----
     一個機位＝{p 站哪, el 往下看幾度, yaw 朝哪, f 視角}。中間的方向用角度插，不用四元數：四元數走最短的路會把地平線轉歪 */
  const eul = new THREE.Euler(), pose = () => { eul.setFromQuaternion(cam.quaternion, "YXZ"); return {p:cam.position.clone(), el:-eul.x, yaw:eul.y, f:cam.fov}; };
  const sun = S.fill.position.clone(); R.keep(S.fill, "position");      /* 補光平常從牌局的鏡頭那邊打過來。站到旁邊看，牌面、紙面全是背光：光跟著看的人走 */
  let now = null; const put = c => { now = c; inside(c.p.x); S.fill.position.copy(sun).applyAxisAngle(UP, c.yaw); R.shoot(() => ({el:c.el, yaw:c.yaw, eye:c.p, fov:c.f})); };
  /* 站到那裡量一下（字印在哪、按鈕多大），量完站回來。中間不會畫出來 */
  const stand = (plan, f) => { const k = now; R.shoot(plan.p ? () => ({el:plan.el, yaw:plan.yaw, eye:plan.p, fov:plan.f}) : plan); const c = pose(); if(f) f(); if(k) put(k); return c; };
  /* 兩個機位中間怎麼走，跟換頁的接縫同一套（seam.js）：看著的那一點走直線，多遠、多斜、偏多少各走各的，桌子一路都在畫面裡 */
  const qt = new THREE.Quaternion(), asEye = c => eye(c.p.toArray(), qt.setFromEuler(eul.set(-c.el, c.yaw, 0, "YXZ")).toArray(), c.f), way = (a, b, k) => { const e = between(a, b, k); return {p:V(...from(e)), el:e.el, yaw:e.az, f:e.fov}; };
  const fly = (to, ms, done) => { const a = asEye(now), b = asEye(to); R.run("fly", ms, k => { put(k >= 1 ? to : way(a, b, k)); if(k >= 1 && done) done(); }, flow); };

  /* ---- 桌上 ---- T＝正對角落那個鏡頭的一組：x 往畫面右邊、z 往鏡頭這邊 */
  const T = R.add(new THREE.Group()), P = R.add(new THREE.Group());      /* P＝換角色時正對鏡頭的那一組 */
  let boss = A.boss();
  const code = [...A.code()].map(c => { const t = R.tile(1, g => carve(g, c, 150, 212, 262, INK, {squeeze:236})); T.add(t); return t; });
  const DRY = new THREE.Color(RAW), WET = new THREE.Color(RED), ink = (g, c, k) => { const p = new Path2D(START[c]), f = (x, y, col) => { g.save(); g.translate(150 + x, 200 + y); g.scale(.285, .285); g.fillStyle = col; g.fill(p); g.restore(); }; f(4, 5, "rgba(255,255,255,.85)"); f(-2, -3.4, "rgba(40,10,6,.5)"); f(0, 0, "#" + DRY.clone().lerp(WET, k).getHexString()); };
  /* 牌是從桌布收下去、升上來的，桌布底下那一截不畫：桌板只有一牌厚，不切的話整張牌從桌子底下穿出來，站在角落剛好看得到。桌子中間的口打開的時候改切在口的底（收桌），掉進去的牌才看得到 */
  const TOP = .003, BED = DEEP * U - .01, cut = [new THREE.Plane(V(0, 1, 0), TOP)]; R.keep(S.r, "localClippingEnabled", true); for(const m of [R.skin.on, R.skin.off, ...code.map(t => t.front.material)]) m.clippingPlanes = cut;
  const go = [0, 1].map(i => { const t = R.tile(1); t.front.material.clippingPlanes = cut; T.add(t); t.ink = k => { const c = A.word[i]; if(t.k !== c + k){ t.k = c + k; t.face(g => ink(g, c, k)); } }; return t; });

  /* 印在桌布上的字。一行＝幾段 [字, 顏色, 截短也要留的尾巴]。
     先問畫面：在那個位置，桌布上往哪邊走多遠等於畫面上往右一點、往上一點，照那個方向把字攤開。鏡頭很低的時候桌布壓得很扁，不這樣印出來的字只剩一條線 */
  const F = 96, prints = [], print = (g, o) => { o = o || {}; const m = R.print(o.w || 5, 1.5, 200, null, {glow:o.glow || .5}); m.matrixAutoUpdate = false; g.add(m); prints.push(m); m.w = .1; m.n = 1;
    const font = z => `700 ${z}px ${SERIF}`;
    m.say = (...l) => { const key = JSON.stringify([l, m.cut || 0]); if(m.key === key) return false; m.key = key; m.lines = l; m.n = l.length; m.w = 0; m.redraw((c, w, h) => { c.textBaseline = "middle"; c.textAlign = "left"; m.full = 0; c.font = font(F); m.ink = inked(c, F, l.map(s => s.map(([t, , tail]) => t + (tail || "")).join(" "))); l.forEach((segs, i) => { c.font = font(F); const gap = F * .8, wide = s => c.measureText(s).width; let L = segs.map(([t, col, tail]) => [t, col, tail || ""]); const all = () => L.reduce((a, s, j) => a + wide(s[0] + s[2]) + (j ? gap : 0), 0); m.full = Math.max(m.full, all() / F); if(!i){ const s = L[0][0], w = all(); L[0][0] = [...s][0] + "…"; m.least = Math.min(w, all()) / F; L[0][0] = s; }
      if(m.cut){ let s = [...L[0][0]], cut = false; while(s.length > 1 && all() > F * m.cut){ s.pop(); cut = true; L[0][0] = s.join("") + "…"; } }
      const W1 = all(), z = Math.min(1, (w - 8) / W1); c.font = font(F * z); let x = w / 2 - W1 * z / 2; m.w = Math.max(m.w, W1 * z / 200); const y = h / 2 + (i - (l.length - 1) / 2) * F * 1.34; L.forEach(([t, col, tail]) => { c.fillStyle = col; c.fillText(t + tail, x, y); x += wide(t + tail) + gap * z; }); }); }); m.w = m.w || .1; return true; };
    m.clip = cut => { if((m.cut || 0) === cut || !m.lines) return; m.cut = cut; m.say(...m.lines); };
    /* full＝整行有幾個字高那麼長，least＝第一行截到只剩一個字的時候多長 */
    m.trim = (px, max) => m.clip(m.full * px > max ? Math.max(2, Math.floor(max / px * 4) / 4) : 0);
    /* al：-1 這一點是字的左緣、1 是右緣。往上那個方向攤開八成多（lying），留一點扁才看得出是印在布上的 */
    m.lay = (x, z, px, o) => { o = o || {}; const s = (a, b) => R.px(g.localToWorld(V(a, 0, b))), h = .2, a = s(x + h, z), b = s(x - h, z), c = s(x, z + h), d = s(x, z - h), xx = (a[0] - b[0]) / 2 / h, xy = (a[1] - b[1]) / 2 / h, zx = (c[0] - d[0]) / 2 / h, zy = (c[1] - d[1]) / 2 / h, D = xx * zy - zx * xy, k = px / (F / 200), f = k * lying(.84, px), u = [zy / D, -xy / D], v = [zx / D, -xx / D], at = (o.al || 0) * -m.w / 2 * k;
      m.matrix.makeBasis(V(u[0] * k, 0, u[1] * k), V(v[0] * f, 0, v[1] * f), V(0, 1, 0)).setPosition(x + u[0] * at, .012, z + u[1] * at); m.updateMatrixWorld(true); };
    m.box = () => { const x = m.w / 2, y = m.n * F * .67 / 200; return R.rect(m, [[-x, -y, 0], [x, -y, 0], [x, y, 0], [-x, y, 0]]); }; return m; };
  const share = print(T), again = print(T), wait = print(T, {w:7}), nam = [0, 1, 2, 3].map(() => print(T, {w:7})), big = print(P, {w:7}), okay = print(P);
  for(const [k, m] of Object.entries({分享連結:share, 等:wait, 再來:again, 我:nam[0], 右:nam[1], 對面:nam[2], 左:nam[3]})) m.name = "字:" + k; for(const t of go) t.name = "開始"; for(const t of code) t.name = "房號";      /* 場景裡認得出哪塊是哪塊（scripts/mahjong_room.ts 量它們有沒有碰到東西） */
  okay.say([["好了", GOLD]]); big.visible = okay.visible = false;

  /* ---- 牆上的價目表 ---- */
  const WX = 13.84 /* 牆在 14，護牆板最凸的地方 .11：紙和字要在它前面，不然會被凸條一段一段切掉 */, FLAT = 1.42, MID = -9.0 /* 腰線上面那一格護牆板：平的那一塊從多高開始、中間在哪（照 room_look.js 的 wainscot 算的）。字寫在平的地方，不壓線板；紙離壁爐台也夠遠 */, wall = sheet(K, R, V(WX, 3.95, MID), -Q), wtxt = R.print(2.4, .8, 160, null, {glow:.7}); wtxt.rotation.y = -Q; R.add(wtxt);
  /* 橫拿的手機離牆遠，紙上的字只剩四點高：這一桌打幾圈、底台多少，在「改規則」上面再寫一行 */
  const wsum = R.print(7, 1, 110, null, {glow:.7}); wsum.name = "字:牆上"; wsum.rotation.y = -Q; wsum.visible = false; R.add(wsum);
  /* 紙下面那行字：不管鏡頭站在角落還是牆邊，畫面上都一樣大。從角落看的時候量好：字寫在護牆板平的那一塊，紙再掛在字上面 */
  const under = near => { const g = wall.g, z = g.position.z, half = wall.H / 2 * g.scale.x, y = near ? g.position.y - half : 1.5, a = R.px(V(WX, y, z)), b = R.px(V(WX, y - 1, z)), k = near ? lim(20, o.f * 1.5, 28) : Math.max(o.low ? 14 : 15, o.name), u = k / .6 / Math.max(1, b[1] - a[1]), c = near ? y - .34 - u * .36 : FLAT + u * .32, u2 = 12.6 / .82 / Math.max(1, b[1] - a[1]), c2 = (A.link ? FLAT : c + u * .30) + u2 * .44, on = !near && o.low, foot = on ? c2 + u2 * .45 : c + u * .32; wsum.visible = on; wsum.scale.setScalar(u2); wsum.position.set(WX - .05, c2, z); wsum.updateMatrixWorld(true); if(!near) for(let s = o.ws; s > (o.low ? .34 : .5); s -= .03){ g.scale.setScalar(s); g.position.y = foot + (on ? .06 : .14) + wall.H / 2 * s; g.updateMatrixWorld(true); if(Math.min(...wall.pts().map(p => R.px(p)[1])) > o.st + 6) break; }      /* 橫的畫面不夠高：紙縮一點，兩顆釘子才都在畫面裡 */ wtxt.scale.setScalar(u); wtxt.position.set(WX - .05, c, z); wtxt.updateMatrixWorld(true); };
  const wsay = t => { if(wtxt.t === t) return; wtxt.t = t; wtxt.redraw((c, w, h) => { c.font = `700 96px ${SERIF}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = GOLD; c.fillText(t, w / 2, h / 2); }); };
  const wbrief = t => { if(wsum.t === t) return; wsum.t = t; wsum.redraw((c, w, h) => { c.font = `700 90px ${SERIF}`; c.textAlign = "center"; c.textBaseline = "middle"; c.fillStyle = CREAM; c.fillText(t, w / 2, h / 2, w * .98); }); };
  const law = () => { const x = A.rule(), l = A.link || (x.edit ? "改規則" : "看規則"); hit.rule.setAttribute("aria-label", A.link ? l : l + "：" + x.brief.join("，")); wall.show(x); wbrief(x.brief.join(" ").replace(/(\D) (?=\d)/g, "$1")); if(mode !== "rule") wsay(x.edit ? "改規則" : "看規則"); wtxt.visible = !A.link; again.say([[A.link || " ", GOLD]]); };

  /* ---- 人 ---- 靠鏡頭的兩位（我和左家）本來是背影：身體往中間轉一點、隔著桌角互相看著，就看得到側臉。遠的兩位臉朝這邊；換角色時我轉過來看鏡頭。
     snug＝近處兩張椅子往桌子推近一點：牌局的鏡頭看不到椅背，站在這裡看得到人跟椅背中間空一截。只有這一頁推，升上去的路上滑回原位 */
  let mode = "home", starting = false, dest = null;      /* dest＝鏡頭要停在哪：下一頁那三位都看著鏡頭，路上就先轉過去，換頁淡過去的時候臉才疊得起來 */
  const SEAT = r => r * Q, NEAR = r => r === 0 || r === 3, LEFT = r => r > 1, eyeAt = V(-14.5, 9, 20), TABLE = V(0, .4, 0), side = {3:{look:-46, nod:2}, 0:{look:46, nod:2}};
  const men = folk(K, R, {at:r => r, turn:r => r === 0 && mode === "pick" ? .38 : [.22, .10, -.12, -.22][r], snug:r => NEAR(r) ? .62 : 0, see:r => starting ? r && dest || TABLE : r === 0 && mode === "pick" ? poses.pick.p : side[r] ? side[r] : eyeAt, from:r => r === 0 || r === 2 ? 1 : -1, still:() => mode !== "home" || starting, hello:() => mode !== "pick",
    gone:() => { hold(); }, sat:r => { snd("seat", {pan:[.5, .4, -.4, -.5][r]}); }, home:() => { if(o) refresh(); }});

  /* ---- 擺法 ---- */
  const fit3 = fitter(R); let o = null, asked = false, full = A.ready ? 1 : 0, dn = 0, talk = A.talk(), tidied = null; const poses = {};      /* full 0 等人 → 1 到齊；dn 0 桌上有東西 → 1 收掉（換角色） */
  const safe = () => { const c = getComputedStyle(D); return [c.paddingLeft, c.paddingRight, c.paddingBottom, c.paddingTop].map(parseFloat); };      /* 瀏海和下面那條橫槓 */
  const hull = (r, l) => l.map(([x, y, z]) => { const a = SEAT(r); return V(x * Math.cos(a) + z * Math.sin(a), y, -x * Math.sin(a) + z * Math.cos(a)); });
  function plan(W, h){
    const port = W / h < 1.02, low = h < 520, f = port ? 15 : low ? 14 : lim(15, h * .0175, 19), [sl, sr, sb, st] = safe(); o = {W, h, port, low, f, sl, sr, sb, st};
    o.pw = port ? W - 32 : low ? lim(146, W * .27, 226) : lim(240, W * .20, 380); o.ph = f * (port || low ? 4 : 7.5) + 46; o.px = port ? 16 : W - o.pw - (low ? 12 + sr : 30); o.py = h - Math.max(sb, port ? 12 : low ? 10 : 26) - o.ph;
    o.yaw = port ? -Q / 2 : -.72; o.el = port ? .70 : low ? .42 : .40; o.fov = port ? 26 : 28; o.name = port ? lim(16, W * .027, 24) : low ? 14 : f * 1.36;
    o.x0 = 0;      /* 中間這一疊往左讓多少，橫拿的手機才讓（aside） */
    o.code = port ? [1.24, .3] : low ? [1.06, 1.18] : [1.08, .8]; o.go = port ? {s:[1.16, 1.62], z:[5.6, 1.1]} : {s:[1.1, 1.5], z:[low ? 5.7 : 5.3, low ? 1.5 : 2.3]};
    const wide = port && W > 600; o.ws = port && !wide ? .86 : .74;      /* 牆上那張紙多大。多高見 under() */
    D.style.setProperty("--f", f + "px"); D.classList.toggle("port", port); D.classList.toggle("low", low);
  }
  const home = (W, h) => { const {port, low} = o, x1 = talk && !port ? o.px + 10 : W; return {el:o.el, yaw:o.yaw, fov:o.fov, box:port ? [4, h * (talk ? .32 : .42), W - 4, talk ? o.py - 10 : h * .98] : [W * (talk ? .02 : .07), low ? h * .25 : h * .235, x1 - W * (talk ? .01 : .07), h * (low ? 1.08 : 1.04)],
    pts:[0, 1, 2, 3].flatMap(r => hull(r, [[-1.0, HEAD - .6, 6.9], [1.0, HEAD - .6, 6.9], [0, HEAD, 6.9], ...(port ? [] : r === 0 || r === 3 ? [[-1.4, -2.3, 8.2], [1.4, -2.3, 8.2]] : [])])).concat(port ? [V(-5.6, -.4, 5.6)] : [])}; };
  /* 桌子中間的牌（房號四張、「開始」兩張）在畫面上佔到哪。n 張一排、放大 s、中心在 z、斜多少 */
  const block = (n, s, z, tip = -.18) => { const m = new THREE.Matrix4().makeRotationX(tip), w = n * 1.07 * s / 2, H = []; for(const x of [-w, w]) for(const a of [-.67, .67]) for(const b of [-.42, .42]){ const q = V(0, a * s, b * s).applyMatrix4(m); H.push(T.localToWorld(V(o.x0 + x, rest(tip) * s + q.y, z + q.z))); } return fit3.poly(H); };
  const stood = (...on) => [...(code.length ? [block(4, ...o.code)] : []), ...(boss ? on.map(i => block(2, o.go.s[i], o.go.z[i], i ? -.18 : -Q)) : [])];      /* on＝「開始」的哪幾種樣子：0 躺著、1 站起來 */
  /* 「開始」站起來比房號高，頂不能高過房號的頂：後面兩位的名字印在那上面一點點，高過去就蓋到。往我們這邊站，站到一樣高 */
  const level = () => { if(!code.length || o.port) return; const s = o.go.s[1], z = o.go.z[1], top = block(4, ...o.code).y0; let k = z; while(k < z + 2 && block(2, s, k).y0 < top) k += .05; o.go = {...o.go, z:[o.go.z[0], k]}; };
  /* 每個名字想放的地方（畫面上） */
  const at = r => { const z = (o.port ? [[3.05, 3.2], [2.0, -3.5], [-2.0, -3.5], [-3.05, 3.2]] : o.low ? [[3.45, 2.75], [2.5, -4.0], [-1.75, -4.0], [-3.6, 2.75]] : [[2.5, 3.2], [1.9, -4.0], [-2.0, -4.0], [-2.7, 3.2]])[r]; return R.px(T.localToWorld(V(z[0] + (NEAR(r) ? 0 : o.x0 * .5), 0, z[1]))).slice(0, 2); };
  const bodies = l => l.flatMap(r => { const c = men.at(r).card; if(!c || !c.visible) return fit3.person(r); const d = V(Math.cos(o.yaw), 0, -Math.sin(o.yaw)).multiplyScalar(c.scale.x / 2), h = c.scale.y / 2; return [fit3.poly([-1, 1].flatMap(a => [-h, h].map(y => c.position.clone().addScaledVector(d, a).add(V(0, y, 0)))))]; /* 平面的那張比立體的人寬 */ });
  /* 橫拿的手機：我的手、臉就在中間這一疊的右邊。整疊往左讓，讓到近的兩位最短的名字（截到剩一個字加「離線」是四個多字寬；我三個字寬，底下還有一行「換角色」）都放得下為止：有人聊天、畫面更矮的時候要讓得多一點 */
  const aside = () => { if(!o.low) return; const near = bodies([0, 3]), felt = fit3.felt(); for(o.x0 = -.3; o.x0 > -.9; o.x0 -= .1) if(!fit3.settle([[[3, 0].map(r => ({at:at(r), wide:r ? 4.4 : 3, n:r ? 1 : 2, line:1.34}))]], LEAST, [...near, ...stood(1)], felt).tight) return; o.x0 = -.3; };
  /* 換角色：從房間角落往桌子這邊走過來，停在左家旁邊的桌沿上面，我轉過來，臉剛好朝鏡頭。回去走同一條路。
     給的是「頭頂在畫面哪裡、桌沿在多高」，站哪裡反推：左下整片桌布留給十八張牌。直的畫面窄，牌只能排在我前面，鏡頭要繞多一點、站高一點，三排才都落在桌布上 */
  const pick = (W, h) => {
    const {port, low} = o, [el, yaw, fov, x, y0, y1] = port ? [.52, -2.36, 60, W * .60, h * .13, h * .50] : [low ? .33 : .32, -1.86, 40, W * (low ? .76 : .735), h * (low ? .05 : .09), h * .66], q = new THREE.Quaternion().setFromEuler(eul.set(-el, yaw, 0, "YXZ")), back = q.clone().invert(), t = Math.tan(fov * Math.PI / 360), ray = V((x / W * 2 - 1) * t * W / h, (1 - y0 / h * 2) * t, -1).applyQuaternion(q), head = V(0, HEAD, SEATED), edge = V(0, 0, 5.7), at = d => head.clone().addScaledVector(ray, -d); let a = 1.5, b = 60;
    for(let i = 0; i < 40; i++){ const m = (a + b) / 2, e = edge.clone().sub(at(m)).applyQuaternion(back); if((.5 + e.y / e.z / t / 2) * h > y1) a = m; else b = m; } return {el, yaw, fov, eye:at(b)};
  };
  const read = (W, h) => ({el:0, yaw:-Q, fov:o.port ? 60 : o.low ? 50 : 44, box:o.port ? [14, h * .16, W - 14, h * .82] : [0, h * (o.low ? .07 : .09), W, h * (o.low ? .82 : .84)], pts:wall.pts(), at:wall.g.position});

  /* 桌子中間：房號、分享、開始。人到齊就不用再找人了，房號降下去，「開始」站起來填上紅漆；換角色的時候整組降下去。收桌見下面那一段 */
  const rest = a => .67 * Math.cos(a) + .42 * Math.abs(Math.sin(a));      /* 斜著、躺著的牌，中心要在多高才剛好碰到桌布 */
  function table(){
    const off = Math.max(dn, Math.min(1, full * 1.8)), up = Math.max(0, full * 1.5 - .5), [s, z] = o.code, seen = (m, a, on) => { m.material.opacity = a; m.visible = on && a > .01; };
    code.forEach((t, i) => { const h = book ? book.code[i](gone) : 0, a = -.18 - h * .12; t.scale.setScalar(s); t.rotation.x = a; t.position.set(o.x0 + (i - 1.5) * s * 1.07, (rest(.18) - 1.5 * off) * s + (t.hop || 0) - h, z); t.visible = off < .99 && t.position.y + rest(a) * s > -BED; });
    const g = o.go, S0 = mix(g.s[0], g.s[1], up), a = mix(-Q, -.18, up), sink = lim(0, dn * 1.4 - .4, 1); go.forEach((t, i) => { const w = book ? book.go[i](gone) : {x:a, y:rest(a) * S0, z:mix(g.z[0], g.z[1], up)}; t.ink(starting ? 1 : Math.round(up * 5) / 5); t.scale.setScalar(S0); t.rotation.x = w.x; t.position.set(o.x0 + (i - .5) * S0 * 1.07, w.y - rest(a) * 2.05 * sink * S0 + Math.sin(up * Math.PI) * .5, w.z); t.visible = boss && sink < .99 && t.position.y + rest(w.x) * S0 > -BED; });
    const word = (1 - sm(dn * 1.6)) * (1 - sm(gone / 200)); seen(share, (1 - Math.min(1, full * 1.8)) * word, code.length > 0); seen(wait, word, !boss); seen(again, word, !!A.link); for(const m of nam) seen(m, word, true);
    { const k = book ? book.lids(gone) : 0; S.hole.visible = k > 0; S.hole.scale.setScalar(MOUTH); S.hole.gap = k; cut[0].constant = k > 0 ? BED : TOP; }
    K.wake();
  }

  /* ---- 收桌 ----
     按下去：字退掉，桌子中間的口往兩邊退開，牌從開著的口掉進去，鏡頭同時往上升。最後一張掉到看不見，這一格就交給下一頁（seam.js），銅盤直接從這個口升上來。
     口整個開著交過去，不關：下一頁還在搬的那一下，看到的是打開的口，不是一張空桌子發呆。所以牌要留到最後才掉完，不能早早收光。
     · 到齊了：「開始」兩張倒平、滑到桌心，剛好口在底下退開，兩張直直掉下去。
     · 還有空位就開：房號四張還站在桌心，口先開，口蓋退到誰腳下誰就掉；「開始」兩張本來躺在靠我這邊，從桌布上滑過來，過了口的邊就栽進去。
     · 客人：桌上只有房號。
     · 單機「繼續」：下一頁直接是打到一半的牌局，沒有銅盤要升上來，牌掉完口就關回去。
     口蓋還在的地方就是桌布：口蓋退到誰腳下誰就掉，不穿過去。口蓋一開就很快、後面慢慢停，牌在口蓋快退完它那一張的時候就開始往下（EARLY）：以前口蓋慢慢起步、整張讓出來了才從靜止開始掉，洞開著、牌還浮在上面快兩百毫秒。book＝這一次的時間表（毫秒 → 每張牌在哪），gone＝走到第幾毫秒。沒開成就倒著走回來 */
  const LIDS = 260, HOLE = MOUTH * U, PULL = 90, EARLY = 50, GO = A.link ? 60 : 120;      /* 口蓋多久退完、口多大（房間的單位）、掉得多快、整張讓出來之前多久就開始掉（這麼久才下去 .11，還埋在那一角底下的看不出來） */
  const fall = (t0, t) => { const s = Math.max(0, t - t0) / 1000; return PULL / 2 * s * s; };
  let book = null, gone = 0, back = false;      /* back＝沒開成，正倒著走回來：走完才能再按，半路再收牌會跳一下 */
  function load(){
    const slide = full > .5, up = Math.max(0, full * 1.5 - .5), g = o.go, S0 = mix(g.s[0], g.s[1], up), a = mix(-Q, -.18, up), z0 = mix(g.z[0], g.z[1], up), [s, z] = o.code, C = Math.abs(Math.cos(o.yaw)), N = Math.abs(Math.sin(o.yaw)), first = A.link ? 440 : slide ? 600 : boss ? 250 : 490, open = t => out3(lim(0, (t - first) / LIDS, 1));
    /* 口蓋往房間的左右退，桌上這一組是斜的：這張牌最外面的角離中線多遠，口蓋就要退多遠 */
    const clear = (x, z, w, d) => { const far = Math.abs(x * Math.cos(o.yaw) + z * Math.sin(o.yaw)) + w * C + d * N + .06; let t = first; while(t < first + LIDS && open(t) * HOLE < far) t += 4; return Math.max(first, t - EARLY); }, deep = (h, t0) => t0 + Math.sqrt(2 * (h + BED) / PULL) * 1000;      /* h＝掉之前最高的地方 */ let end = first + LIDS;
    const drops = code.map((_, i) => { if(full * 1.8 > .99) return () => 0;      /* 已經降下去了 */ const t0 = clear(o.x0 + (i - 1.5) * s * 1.07, z, .5 * s, .5 * s); end = Math.max(end, deep(rest(.18) * 2 * s, t0)); return t => fall(t0, t); });
    const goes = go.map((_, i) => {
      const x = o.x0 + (i - .5) * S0 * 1.07; if(!boss) return () => ({x:a, y:rest(a) * S0, z:z0});
      if(slide){ const zc = -.1, t0 = clear(x, zc, .5 * S0, .67 * S0); end = Math.max(end, deep(.84 * S0, t0)); return t => { const r = mix(a, -Q, out3(lim(0, t / 200, 1))); return {x:r, y:rest(r) * S0 - fall(t0, t), z:mix(z0, zc, flow(lim(0, (t - GO) / (t0 - GO), 1)))}; }; }
      /* 滑過去：一下就有速度，重心過了口的邊開始往前栽，底面一路靠著那條邊滑，整張過去了才離開、翻著掉。先算好整段，畫的時候照時間拿 */
      const rim = Math.sqrt((HOLE - .04) ** 2 - (Math.abs(x) + .5 * S0) ** 2) /* 口是圓的，算外側那個角 */, H = .42 * S0, half = .67 * S0, v = 5.6, L = []; let q = 0, w = 0, d = Math.min(0, rim - z0), sp = 0, y = H, zz = z0, vy = 0, vz = 0, free = false;
      for(let t = 0; t < 1200; t += 4){ L.push({x:-Q - q, y, z:zz}); if(t < 140) continue; const dt = .004; if(!free){ sp += (v - sp) * (1 - Math.exp(-dt / .045)) + (d > 0 ? PULL * Math.sin(q) * dt : 0); d += sp * dt; if(d > 0){ w += PULL * d * Math.cos(q) / ((half * half + H * H) / 3 + d * d + H * H) * dt; q += w * dt; } const y1 = -Math.sin(q) * d + Math.cos(q) * H, z1 = rim - Math.cos(q) * d - Math.sin(q) * H; vy = (y1 - y) / dt; vz = (z1 - zz) / dt; y = y1; zz = z1; free = d > half; } else{ vy -= PULL * dt; y += vy * dt; zz += vz * dt; q += w * dt; } if(y + rest(q + Q) * S0 < -BED){ L.push({x:-Q - q, y, z:zz}); break; } }
      end = Math.max(end, L.length * 4); return t => { const k = Math.min(L.length - 1.001, t / 4), n = Math.floor(k), A0 = L[n], B0 = L[n + 1], f = k - n; return {x:mix(A0.x, B0.x, f), y:mix(A0.y, B0.y, f), z:mix(A0.z, B0.z, f)}; };
    });
    /* 「繼續」：下一頁是打到一半的牌局，桌子是平的。牌掉完口就關起來，關好才換頁 */
    const shut = end + 12; if(A.link) end = shut + LIDS; book = {lids:A.link ? t => open(t) * (1 - io(lim(0, (t - shut) / LIDS, 1))) : open, first, shut, end:end + 12, code:drops, go:goes};
  }
  K.on(() => { S.hole.visible = false; S.hole.gap = 1; S.hole.scale.setScalar(.001); });
  const label = (r, s) => s.kind === "open" ? boss ? ["放一個 AI", GOLD] : ["空位", CREAM] : [s.name, s.away ? DIM : CREAM, s.kind === "ai" && !s.plain ? " AI" : s.away ? " 離線" : ""];
  const mine = () => { const a = [A.seats()[0].name, CREAM], b = ["換角色", GOLD]; return nam[0].say(...(A.pick ? [[a], [b]] : [[a]])); };

  /* 字高固定（畫面上的點），位置跟著座位 */
  function words(){
    const p = o.name;
    const felt = fit3.felt();
    share.lay(o.x0, o.code[1] + (o.port ? 1.35 : 1.5), p * 1.02);
    /* 後面兩位跟近的兩位各一排。碰到東西怎麼讓、多小、截不截，三案同一套（wait_fit.js）。
       房號和站起來的「開始」都算進去：最後一位坐下、桌子中間換牌的時候，後面兩位的名字不用跟著動。「分享連結」和躺著的「開始」站起來就沒了，不留位子給它們 */
    const men4 = bodies([0, 1, 2, 3].filter(r => got[r] >= 0)).concat(talk ? fit3.pad(o.px, o.py, o.pw, o.ph) : []), up = full > .5, L = [[2, 1], [3, 0]].map(l => l.map(r => ({at:at(r), wide:nam[r].full, ink:nam[r].ink, n:nam[r].n, line:1.34, keep:r && got[r] < 0 ? 0 : Math.max(3, nam[r].least)})));
    /* 到齊了，桌子前面空出來：近的兩位的名字太長、「開始」兩邊寫不下，就一起寫到它下面。直拿的「開始」兩邊本來就空，不用 */
    const homes = [L]; if(up && boss && !o.port){ const b = stood(1).pop(); homes.push([L[0], L[1].map((w, i) => ({...w, at:[i ? b.x1 : b.x0, Math.max(w.at[1], b.y1 + p * 1.7)]}))]); }
    const lay = (...on) => fit3.settle(homes, p, [...men4, ...stood(...on), ...(up ? [] : [fit3.rect(share.box())])], felt); let s = up ? lay(1) : lay(0, 1); if(s.tight && !up) s = lay(0);      /* 躺著的、等一下站起來的「開始」都讓不開（很矮的橫拿又開著聊天），就只讓現在看得到的那個 */
    [[2, 1], [3, 0]].forEach((l, i) => l.forEach((r, j) => { const q = s.spots[i][j], g = T.worldToLocal(fit3.ground(q.x, q.y)); nam[r].clip(q.cut); nam[r].lay(g.x, g.z, s.px); }));
    again.lay(o.x0, o.port ? 5.1 : o.go.z[1] + 2.2, p); wait.trim(p * 1.1, o.W * .5); wait.lay(o.x0, o.go.z[0] - .2, p * 1.1);
  }
  const box = (el, b, p) => R.fit(el, b, p === undefined ? 4 : p, 44), or = (a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])], join = l => l.map(t => R.rect(t, R.corners)).reduce(or);
  const body = r => { const k = SEAT(r), on = got[r] >= 0, x = Math.sin(k) * (on ? 6.86 : 8.7), z = Math.cos(k) * (on ? 6.86 : 8.7), top = on ? HEAD : 1.4, w = on ? 1 : 1.5, y0 = on ? .1 : -1.8; const l = [[-w, top], [w, top], [-w, y0], [w, y0]].map(([a, y]) => R.px(V(x + Math.cos(o.yaw) * a, y, z - Math.sin(o.yaw) * a))); return [Math.max(4, Math.min(...l.map(q => q[0]))), Math.min(...l.map(q => q[1])), Math.min(o.W - 4, Math.max(...l.map(q => q[0]))), Math.max(...l.map(q => q[1]))]; };
  const RP = [[-1.2, -.3, 0], [1.2, -.3, 0], [1.2, .3, 0], [-1.2, .3, 0]];
  /* 「開始」站起來的路上，按鈕每一格都跟著，房號那兩顆馬上收掉：不然看到它站起來了、點下去是「複製房號」 */
  const hitGo = () => { const kb = document.activeElement; hit.go.hidden = !boss; if(boss) box(hit.go, join(go)); hit.code.hidden = hit.share.hidden = !code.length || full > .01; if(kb === hit.code || kb === hit.share) follow(kb, hit.go, hit.sw, D); };
  function hits(){
    hitGo(); if(code.length){ /* 「分享連結」夾在房號和「開始」中間：往下只到「開始」那兩張的上緣，矮的畫面不夠高就往上借房號的下緣。以前兩塊疊著，橫拿手機按在字上按到的是「開始」 */
      const c = join(code), q = share.box(), y1 = Math.max(q[3] + 3, Math.min(q[1] + 42, boss ? join(go)[1] - 1 : 1e4)), y0 = Math.min(q[1] - 2, Math.max(y1 - 44, c[1] + 32)); R.fit(hit.code, [c[0], c[1], c[2], Math.min(c[3], y0)]); R.fit(hit.share, [q[0] - 8, y0, q[2] + 8, y1]); }
    if(A.link) box(hit.rule, again.box()); else box(hit.rule, or(R.rect(wall.g, [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [a * wall.W / 2, b * wall.H / 2, .04])), R.rect(wtxt, RP)));
    hit.sw.hidden = hit.me.hidden = !A.pick; box(hit.sw, nam[0].box()); box(hit.me, body(0), 0);
    for(const r of [1, 2, 3]){ if(!hit["ai" + r].hidden) box(hit["ai" + r], or(body(r), nam[r].box())); if(!who[r].hidden){ const b = body(r), w = 92 - (b[2] - b[0]); if(w > 0) b[0] < o.W / 2 ? b[2] += w : b[0] -= w; R.fit(who[r], b); } }
  }
  const refresh = () => { if(!o || K.dead || !poses.home) return; stand(poses.home, () => { table(); words(); hits(); }); };

  /* ---- 聊天的本子 ---- 靠鏡頭最近的一層，跟著鏡頭走；用畫面上的點當單位擺，HTML 的字才疊得準 */
  const G = R.add(new THREE.Group()), fw = V(), H = {G, w:1, h:1, u:1, D:9}, one = R.own(new THREE.BoxGeometry(1, 1, 1));
  H.put = (m, x, y, s, z) => { const k = 1 - (z || 0) * H.u / H.D; m.position.set((x - H.w / 2) * k, (H.h / 2 - y) * k, z || 0); if(s) m.scale.setScalar(s * k); return k; };
  H.wood = k => R.own(new THREE.MeshStandardMaterial({map:S.woodMat.map, color:new THREE.Color(0xd9b08c).multiplyScalar(k), roughness:.74, envMapIntensity:.35}));
  H.box = (mat, wood) => { const g = wood ? R.own(one.clone()) : one, m = new THREE.Mesh(g, mat); m.size = (x, y, w, h, d, z) => { const k = H.put(m, x + w / 2, y + h / 2, 0, (z || 0) + d / 2); m.scale.set(w * k, h * k, d); if(wood){ const q = g.attributes.uv, p = g.attributes.position, e = .36 / H.u; for(let i = 0; i < q.count; i++) q.setXY(i, p.getX(i) * w / e + wood, (p.getY(i) * h + p.getZ(i) * d) / e * .62 + wood * .37); q.needsUpdate = true; } }; G.add(m); return m; };
  const board = pad(R, H); let low = 0;      /* low 0 本子在 → 1 收到畫面下面 */
  const hang = () => { if(!o) return; const c = cam; H.w = S.boxW; H.h = S.boxH; H.u = 2 * H.D * Math.tan(c.fov * Math.PI / 360) / H.h; fw.set(0, 0, -1).applyQuaternion(c.quaternion); G.position.copy(c.position).addScaledVector(fw, H.D); G.quaternion.copy(c.quaternion); G.scale.setScalar(H.u); G.updateMatrixWorld(true); };
  R.after.push(hang);
  function note(){ const on = talk && low < .99, y = o.py + low * (o.h - o.py + 40); board(o.px, y, o.pw, o.ph, on); ch.style.cssText = `width:${o.pw}px;height:${o.ph}px;transform:translate(${o.px.toFixed(1)}px,${y.toFixed(1)}px)`; ch.hidden = !on; }
  const tuck = v => { const a = low; R.run("low", a === v ? 1 : 320, k => { low = mix(a, v, k); note(); }, out3); };      /* 已經在那裡也要叫一次：正要往另一邊去的那一段才停得下來 */

  /* ---- 換角色 ---- 桌上一副牌：十八張立著，正面朝鏡頭，橫的兩排九張、直的三排六張。停在哪張就是誰，馬上算數；「好了」只是走回去 */
  const rack = [], lift = CAST.map(() => 0), aim = CAST.map(() => 0); let rise = 0, shown = -1;
  const looks = new Set(); K.on(() => looks.forEach(i => tex(CAST[i]).then(t => t && t.dispose())));      /* 上了牌桌就不用這十八張大頭了，顯示卡先還它 */
  const look = i => { if(i < 0 || looks.has(i)) return; looks.add(i); tex(CAST[i]).then(t => { if(K.dead) return; if(!t){ looks.delete(i); return; } img[i] = t.image; if(rack[i]) rack[i].k = null; marks(); }); };
  const title = i => nameOf(i) || A.seats()[0].name;      /* 沒有名字的那幾位：寫玩家自己的名字 */
  /* 牌面上的頭：放大到臉。被選走的整張暗掉、灰骨子 */
  const face = (g, i, off) => { g.save(); g.beginPath(); g.roundRect(15, 15, 270, 372, 24); g.clip(); const b = g.createRadialGradient(150, 150, 20, 150, 200, 260); b.addColorStop(0, "#46957a"); b.addColorStop(1, "#164a39"); g.fillStyle = b; g.fillRect(0, 0, 300, 402); if(img[i]){ const m = img[i], f = m.at || (m.at = headOf(m)), z = 262 / f.h, l = 150 - f.x * z, y = 42 - f.t * z; g.drawImage(m, l, y, z, z); if(y + z < 392) g.drawImage(m, 0, m.naturalHeight - 3, m.naturalWidth, 2, l, y + z - 1, z, 394 - y - z); } if(off){ g.fillStyle = "rgba(12,12,10,.62)"; g.fillRect(0, 0, 300, 402); } g.restore(); };
  function marks(){ CAST.forEach((c, i) => { const off = !!owner(i), k = off + (img[i] ? 4 : 0); if(rack[i] && rack[i].k !== k){ rack[i].k = k; rack[i].face(g => face(g, i, off)); rack[i].body.material = off ? R.skin.off : R.skin.on; } tl[i].setAttribute("aria-label", (nameOf(i) || "第 " + (i + 1) + " 位") + (off ? "，被選走了" : "")); tl[i].setAttribute("aria-checked", i === got[0]); tl[i].setAttribute("aria-disabled", off); tl[i].tabIndex = i === got[0] ? 0 : -1; }); }
  const ground = (x, y) => { const d = V(x / o.W * 2 - 1, 1 - y / o.h * 2, .5).unproject(cam).sub(cam.position), t = -cam.position.y / d.y; return P.worldToLocal(cam.position.clone().addScaledVector(d, t)); };
  /* 站在換角色的機位上量：畫面上想要牌在哪、多大，換成桌布上的哪一點 */
  function shelf(){
    const {W, h, port, low, sb, sl} = o; if(!rack.length){ R.res = 260; for(let i = 0; i < N; i++){ const t = R.tile(1), m = t.front.material; m.emissive.set(0xffffff); m.emissiveMap = m.map; m.clippingPlanes = cut; t.visible = false; P.add(t); rack.push(t); } R.res = 0; marks(); }
    P.rotation.y = pose().yaw; P.updateMatrixWorld(true); const n = o.col = port ? 6 : 9, x0 = port ? 24 : (low ? 42 : W * .055) + sl, x1 = port ? W - 24 : W * (low ? .575 : .56), gap = port ? 1.09 : 1.10, tw = o.tw = Math.min((x1 - x0) / (n + (n - 1) * (gap - 1)), port ? h * .072 : low ? 46 : h * .115), step = Math.max(tw * 1.46, low ? 62 : 70), y0 = h - Math.max(sb, port ? 14 : low ? 8 : h * .035) - tw * (port ? .42 : .22) - step * (N / n - 1), mid = (x0 + x1) / 2;
    for(let i = 0; i < N; i++){ const x = mid + (i % n - (n - 1) / 2) * tw * gap, y = y0 + (i / n | 0) * step, a = ground(x, y), b = ground(x + tw / 2, y), c = ground(x - tw / 2, y), t = rack[i]; t.at = a; t.sz = Math.hypot(b.x - c.x, b.z - c.z); }
    const p = port ? lim(25, W * .045, 36) : low ? 21 : lim(26, h * .042, 40), l = mid - (n - 1) / 2 * tw * gap - tw / 2, r = 2 * mid - l; o.ny = y0 - (low ? tw * 1.34 + p : Math.max(tw * 1.34 + p * 1.35, tw * 1.78 + p * .6)) /* 抬起來的那張不能蓋到名字 */; big.px = p; big.at = ground(l, o.ny); okay.px = p * .84; let e = r; const q = V(0, 0, 0), off = () => { q.copy(ground(e, o.ny - p * .8)); P.localToWorld(q); return Math.max(Math.abs(q.x), Math.abs(q.z)) > 5.25; }; while(e > mid && off()) e -= 2;      /* 直拿的桌沿斜斜切過來，「好了」退到桌布裡面，不然半個字壓在木框底下 */
    okay.at = ground(e, o.ny); o.room = e - l; rows();
  }
  /* 選中的那一張抬起來、往前一點，跟 a、c 同一個樣子 */
  function rows(){ rack.forEach((t, i) => { const u = lift[i] * rise; t.visible = rise > .01; t.scale.setScalar(t.sz); t.rotation.x = -(o.port ? .30 : .12); t.position.set(t.at.x, (rest(t.rotation.x) + u * .36 - (1 - rise) * 1.6) * t.sz, t.at.z + u * .26 * t.sz); t.front.material.emissiveIntensity = .16 + .22 * u; }); for(const m of [big, okay]){ m.material.opacity = rise; m.visible = rise > .01; } wtxt.material.opacity = 1 - rise; /* 很寬的畫面角落還看得到那面牆，字會剩半個：挑角色的時候又不能按，先收掉 */ K.wake(); }
  const raise = i => { const a = lift[i], b = i === shown ? 1 : 0; if(aim[i] !== b){ aim[i] = b; R.run("up" + i, 150, k => { lift[i] = a + (b - a) * k; rows(); }); } };
  const call = () => { const t = shown < 0 ? "" : title(shown); nmB.textContent = t; if(!big.at) return; big.say([[t || " ", CREAM]]); stand(poses.pick, () => { okay.lay(okay.at.x, okay.at.z, okay.px, {al:1}); big.trim(big.px, o.room - okay.full * okay.px - 24); big.lay(big.at.x, big.at.z, big.px, {al:-1}); }); };
  function pickHits(){
    const top = o.st + 50, t0 = R.rect(rack[0], R.corners.slice(0, 4))[1]; ln.style.cssText = `top:${top}px;height:${(Math.min(t0, o.ny + 24) - top).toFixed(0)}px;width:${o.W}px`;
    tl.forEach((t, i) => { const q = R.rect(rack[i], R.corners.slice(0, 4)), c = (q[0] + q[2]) / 2, w = Math.max(44, o.tw * 1.065); R.fit(t, [c - w / 2, q[1], c + w / 2, Math.max(q[3], q[1] + 44)]); }); box(hit.ok, okay.box(), 8);
  }
  const shelve = () => { const r = rise; rise = 1; poses.pick = stand(pick, () => { shelf(); }); call(); stand(poses.pick, () => { rows(); pickHits(); }); rise = r; rows(); };

  function relay(){
    const L = S.boxW, h = S.boxH; plan(L, h); T.rotation.y = o.yaw; T.updateMatrixWorld(true); mine(); poses.home = stand(home, () => { eyeAt.copy(cam.position); under(false); stead(); level(); aside(); table(); words(); hits(); }); poses.rule = stand(read, () => { under(true); wallHits(); }); stand(poses.home, () => under(false)); if(mode === "rule") stand(poses.rule, () => under(true)); if(rack.length || mode === "pick") shelve(); note(); men.face();
  }

  /* ---- 誰坐哪 ---- */
  const need = new Set(), letters = t => { for(const c of t) need.add(c); };
  /* 進房間時就在的人：模型馬上拿得到就已經坐著；比房間晚到的就走進來 */
  const open0 = performance.now(), how = () => performance.now() - open0 > 900 ? "walk" : "sit";
  const sit = (r, i, first) => { got[r] = i; if(i >= 0) look(i); men.set(r, i < 0 ? "" : CAST[i], first ? how : "walk"); };
  const hold = () => { const l = [0, 1, 2, 3].filter(r => got[r] >= 0).map(r => CAST[got[r]]); if(mode === "pick") for(const d of [1, -1]) l.push(CAST[step(got[0], d)]); PPL.keepOnly("room", [...new Set(l), ...men.leaving()]); return l; };      /* 換過的那幾位的模型丟掉，手機放不下；正走出去的那位要等他走完，先丟的話貼圖一收、他就變成一個黑影；正在挑的時候左右那兩位先拿好 */
  /* 到齊了、又有人走了 */
  function gather(first){
    const v = A.ready || boss && [1, 2, 3].every(r => seated[r].kind !== "open") ? 1 : 0; if(gather.at === v) return; gather.at = v;
    if(first){ full = v; return; }
    /* 最後一位走到、坐下了，「開始」才站起來。人拿不到（平面的那張）就照時間 */
    const t0 = performance.now(), go = () => { if(gather.at !== v) return; if(v && men.busy() && performance.now() - t0 < 3000) return K.later(120, go); if(starting) return; /* 已經在收桌了：桌上是什麼樣就那樣收 */ snd("lift"); if(v) K.later(300, () => snd("stand")); raiseGo(); }; K.later(v ? 700 : 0, go);
  }
  const raiseGo = () => { const v = gather.at, b = full; R.run("full", 620, (_, k) => { full = b + (v - b) * io(k); table(); if(k >= 1){ full = v; refresh(); } else if(poses.home) stand(poses.home, hitGo); }); };
  /* 照 A 現在說的重擺。沒變的不動 */
  function sync(first){
    if(K.dead || !o) return; if(over()) return pending.done(); const L = A.seats(); boss = A.boss();
    const kb = document.activeElement; for(const r of [1, 2, 3]){
      const s = L[r], old = seated[r], i = s.kind === "open" ? -1 : CAST.indexOf(s.ch); seated[r] = s; if(i !== got[r]) sit(r, i, first); men.dim(r, !!s.away); nam[r].cut = 0; nam[r].say([label(r, s)]);
      const ai = hit["ai" + r], w = who[r], kick = w.firstChild; ai.hidden = s.kind !== "open" || !boss; ai.setAttribute("aria-label", ["", "右手邊", "對面", "左手邊"][r] + "空位，放一個 AI"); ai.setAttribute("aria-disabled", !!s.busy);
      w.hidden = s.kind === "open" || !boss || !!s.keep; if(w.hidden || old.pid !== s.pid) w.classList.remove("on"); kick.textContent = "移除"; kick.setAttribute("aria-label", "移除 " + s.name); kick.setAttribute("aria-disabled", !!s.busy); if(kb === ai || kb === kick) follow(kb, kick, ai, D);
      if(!first && old.kind && (old.kind !== s.kind || old.pid !== s.pid)) tell(s.kind === "open" ? old.name + "離開了" : s.name + "坐下了");
    }
    /* 我自己：正在挑、還有沒送到的就先不管伺服器說什麼 */
    const me = CAST.indexOf(L[0].ch); if(!pend && me >= 0 && me !== got[0]){ sit(0, me, first); shown = me; if(mode === "pick"){ CAST.forEach((_, i) => raise(i)); call(); } }
    marks(); nam[0].cut = 0; mine(); law(); hit.go.setAttribute("aria-label", A.word); wait.cut = 0; wait.say([[A.wait() || " ", CREAM]]); hit.code.setAttribute("aria-label", "複製房號 " + A.code());
    if(starting && asked && !A.busy()) home1(); pending.say();
    hold(); hit.go.setAttribute("aria-disabled", starting || back); gather(first); if(mode === "rule") paper();
    for(const s of L) letters(s.name); letters(A.wait() || ""); font();
    const t = A.talk(); if(t !== talk){ talk = t; if(!first){ if(mode === "home" && !starting){ relay(); low = t ? 1 : low; note(); fly(poses.home, 520); if(t) tuck(0); } else{ low = 1; relay(); note(); } } }      /* 正在挑角色、看規則：本子先留在底下，回來才拿上來，不然壓在臉和牌上 */
    if(!first) refresh();
  }
  /* 字型是用到哪個字才載哪個：名字裡的字到了，把印好的字重印一次 */
  let had = 0; function font(){ if(need.size === had) return; had = need.size; fonts([...need].join("")).then(() => { if(K.dead) return; for(const m of prints) if(m.lines){ m.key = ""; m.say(...m.lines); } const t = wtxt.t; wtxt.t = ""; wsay(t); const q = wsum.t; wsum.t = ""; wbrief(q); wall.redo(); code.forEach((t, i) => t.face(g => carve(g, [...A.code()][i], 150, 212, 262, INK, {squeeze:236}))); refresh(); if(rack.length) call(); }); }

  /* ---- 換機位 ---- */
  const clear = v => { const a = dn; R.run("dn", v ? 320 : 420, (_, k) => { dn = mix(a, v, io(k)); table(); if(k >= 1 && !v) refresh(); }, null, v ? 0 : 200); };      /* 全部擺好了再量一次按鈕在哪：中途量到的是還埋在桌子裡的牌 */
  const view = m => { D.classList.toggle("pick", m === "pick"); D.classList.toggle("read", m === "rule"); D.classList.toggle("away", m !== "home"); };
  let pend = false, sending = false, timer = 0, late = 0; K.on(() => { clearTimeout(timer); clearTimeout(late); });
  function open(on){
    if(!A.pick || (mode === "pick") === on || starting || mode === "rule") return; const kb = document.activeElement; mode = on ? "pick" : "home"; view(mode);
    if(on){ shown = got[0]; for(let i = 0; i < N; i++) look(i); shelve(); lift.fill(0); aim.fill(0); lift[shown] = aim[shown] = 1; pk.hidden = false; PPL.warm(hold().slice(-2), true); } else if(pend) flush();
    clear(+on); if(talk) tuck(+on); const a = rise; R.run("rise", on ? 420 : 200, (_, k) => { rise = mix(a, +on, io(k)); rows(); }, null, on ? 180 : 0); men.face(); men.swing(0); fly(poses[mode], on ? 820 : 760, () => { if(!on && mode === "home") sync(); }); snd(on ? "rise" : "lift");
    if(on) call(); if(on && kb === hit.sw) tl[got[0]].focus({preventScroll:true}); if(!on){ if(pk.contains(kb)) hit.sw.focus({preventScroll:true}); pk.hidden = true; }
  }
  const step = (i, d) => { for(let n = 0, j = i; n < N; n++){ j = mod(j + d, N); if(!owner(j)) return j; } return i; };
  function choose(i){
    if(i === got[0] || i < 0 || owner(i)) return; const was = got[0]; got[0] = i; shown = i; look(i); marks(); raise(was); raise(i); rows(); call(); snd("clack"); tell(title(i)); K.MJ.wish = CAST[i]; pend = true; clearTimeout(timer); timer = setTimeout(flush, 360);
    clearTimeout(late); late = setTimeout(() => { if(K.dead) return; men.set(0, CAST[got[0]], "sit"); PPL.warm(hold().slice(-2), true); }, 110);      /* 一路滑過去的那幾位不用真的換上來 */
  }
  /* 送出去：滑過去的不送，停下來的才送。等回話的時候又換了，回來再送最新的那一位 */
  async function flush(){
    clearTimeout(timer); if(K.dead || sending) return; const i = got[0]; if(CAST[i] === A.seats()[0].ch){ pend = false; return sync(); }
    sending = true; const no = await A.pick(CAST[i]); sending = false; if(K.dead) return; if(got[0] !== i) return flush();
    pend = false; if(no){ const me = CAST.indexOf(A.seats()[0].ch); if(me >= 0) K.MJ.wish = CAST[me]; } sync();
  }
  /* 手指往左滑＝下一位。每滑過一張牌的寬度換一位，不用放手；輕輕甩一下也算一位 */
  let drag = null; K.listen(ln, "pointerdown", e => { drag = {id:e.pointerId, x:e.clientX, n:0}; ln.setPointerCapture(e.pointerId); });
  K.listen(ln, "pointermove", e => { if(!drag || e.pointerId !== drag.id) return; const w = Math.max(52, o.tw * 1.1), d = drag.x - e.clientX; if(Math.abs(d) > w){ drag.x = e.clientX; drag.n++; choose(step(got[0], Math.sign(d))); } });
  const up = e => { if(!drag || e.pointerId !== drag.id) return; const d = drag.x - e.clientX, n = drag.n; drag = null; if(!n && Math.abs(d) > 22) choose(step(got[0], Math.sign(d))); }; K.listen(ln, "pointerup", up); K.listen(ln, "pointercancel", up);
  let acc = 0; K.listen(ln, "wheel", e => { e.preventDefault(); acc += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; if(Math.abs(acc) > 70){ choose(step(got[0], Math.sign(acc))); acc = 0; } }, {passive:false});
  tl.forEach((t, i) => K.listen(t, "click", () => choose(i)));

  /* ---- 走到牆邊看規則 ---- 字都在紙上，這裡只有看不見的按鈕；不能改的時候一顆都沒有，讀給報讀聽的照樣有 */
  let backTo = null; const list = $(".r2-rule"), veil = $(".r2-veil");
  function paper(){
    const q = A.rule(), row = ([k, v]) => `<p class="sr">${k}，${v}</p>`, h = `<h2 class="sr" id="r2RuleT">這一桌的規則</h2>${q.edit ? q.picks.map(([n, key, l], j) => `<div role="group" aria-label="${n}">${l.map(([v, t, on], i) => `<button class="cel" data-p="${j}" data-i="${i}" data-v="${v}" aria-pressed="${!!on}"><i>${t}</i></button>`).join("")}</div>`).join("") : q.show.map(row).join("")}${q.sums.map(row).join("")}<button class="dn" aria-label="好了"></button>`;
    if(list.__h === h) return; list.__h = h; const a = document.activeElement, k = a && list.contains(a) && a.dataset.p !== undefined ? `[data-p="${a.dataset.p}"][data-v="${a.dataset.v}"]` : ""; list.innerHTML = h; stand(poses.rule, wallHits); if(k){ const b = list.querySelector(k); if(b) b.focus({preventScroll:true}); }
  }
  function wallHits(){ for(const b of list.querySelectorAll(".cel")) R.fit(b, wall.box(+b.dataset.p, +b.dataset.i)); const d = list.querySelector(".dn"); if(d) box(d, R.rect(wtxt, RP), 6); }
  function rules(on){
    if((mode === "rule") === on || starting || on && mode !== "home") return; mode = on ? "rule" : "home"; view(mode); if(on){ backTo = document.activeElement; list.__h = ""; paper(); } if(on) wall.near(true); wsay(on ? "好了" : A.rule().edit ? "改規則" : "看規則"); stand(poses[mode], () => under(on)); if(talk) tuck(+on);
    list.hidden = veil.hidden = !on; for(const e of D.children) if(e !== list && e !== veil) e.inert = on; fly(poses[mode], on ? 760 : 700, on ? null : () => { if(mode === "home"){ wall.near(false); refresh(); } }); if(on) list.focus({preventScroll:true}); else if(backTo && D.contains(backTo)) backTo.focus({preventScroll:true});
  }
  K.listen(veil, "click", () => rules(false));
  K.listen(list, "click", e => { const b = e.target.closest("button"); if(!b) return; snd("tap"); if(b.classList.contains("dn")) return rules(false); if(b.dataset.p !== undefined) A.change(A.rule().picks[+b.dataset.p][3](b.dataset.v)); });

  /* ---- 按 ---- */
  const hop = () => { snd("place"); code.forEach((t, i) => R.run("hop" + i, 260, (_, k) => { t.hop = Math.sin(k * Math.PI) * .18; table(); }, null, i * 45)); };
  /* 按完在原地換字。成了 1.8 秒後換回來；不成的不換回，會自己消失的錯誤等於沒講 */
  const said = fine => { if(K.dead) return; share.say([[fine ? "複製好了" : "複製不了", GOLD]]); tell(fine ? "複製好了" : "複製不了"); refresh(); R.run("copied", 1800, (_, k) => { if(k >= 1 && fine){ share.say([["分享連結", GOLD]]); refresh(); } }); };
  /* 金字按下去那一刻就暗一下 */
  for(const [k, m] of [["share", share], ["rule", wtxt], ["ai1", nam[1]], ["ai2", nam[2]], ["ai3", nam[3]], ["me", nam[0]], ["sw", nam[0]], ["ok", okay]]){ const e0 = m.material.emissiveIntensity, lit = v => { m.material.color.setScalar(v); m.material.emissiveIntensity = e0 * v; K.wake(); }; K.listen(hit[k], "pointerdown", () => lit(.5)); for(const e of ["pointerup", "pointerleave", "pointercancel"]) K.listen(hit[k], e, () => lit(1)); }
  K.listen(hit.code, "click", () => { hop(); A.copy(said); }); K.listen(hit.share, "click", () => { hop(); A.share(said); });
  for(const b of [hit.me, hit.sw]) K.listen(b, "click", () => open(true)); K.listen(hit.ok, "click", () => { snd("place"); open(false); });
  K.listen(hit.rule, "click", () => { snd("tap"); A.again && A.link ? A.again() : rules(true); });
  for(const r of [1, 2, 3]){
    K.listen(hit["ai" + r], "click", e => { if(e.currentTarget.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.ai(r); } });
    /* 手指點一下那個人，「移除」才出來；滑鼠移過去就出來 */
    K.listen(who[r], "click", e => { if(e.target.closest("button")){ if(e.target.getAttribute("aria-disabled") !== "true"){ snd("tap"); A.kick(r); } return; } for(const q of [1, 2, 3]) who[q].classList.toggle("on", q === r && !who[q].classList.contains("on")); });
  }
  K.listen(D, "pointerdown", e => { if(!e.target.closest(".r2-who")) for(const r of [1, 2, 3]) who[r].classList.remove("on"); });
  for(const b of D.querySelectorAll(".r2-t")) K.listen(b, "click", () => { snd("tap"); A[b.dataset.t](); });

  /* ---- 開始：從角落升到桌子上面 ----
     停在抓位那一頁看銅盤的機位前面一點（grab_disc.js 的 close），只走九成：剩下那一成由換頁之後的鏡頭接著走，同一條路、同一個方向，不會停下來再倒回去。
     單機接回打到一半的那一桌沒有抓位，停在牌局平常的取景。
     直拿的手機抓位是斜著擺桌子的，跟站在角落看過去剛好同一個角度：不用轉，直接升上去（抓位開場會把桌子轉四十五度，它的鏡頭同時從這裡的四十五度轉正，兩邊一樣快，畫面上桌子不動） */
  const above = (W, h) => { const w = W / h > 1.7, r = 9 * U * 1.05; return {el:1.05, yaw:o.port ? o.yaw : 0, fov:lens(), box:w ? [W * .01, h * .10, W * .99, h * .93] : o.port ? [W * .03, h * .2, W * .97, h * .8] : [W * .2, h * .10, W * .8, h * .93], pts:Array.from({length:12}, (_, i) => V(Math.sin(i * Q / 3) * r, 0, Math.cos(i * Q / 3) * r)).concat(w ? [V(-8.4, 2.2, 0), V(8.4, 2.2, 0), ...(o.low ? [V(0, 2.75, -7)] : [])] : [])}; };
  /* 牌局坐了人的取景。S.home 只裝得下牌桌，人坐下來之後會再退一點、壓低一點：照 S.home 停的話，換頁那一下鏡頭等於往回跳。
     ⚠️ 算法跟 people.js 的 frame 是同一套（那支現在不能動，沒辦法抽出來共用），那邊改了這裡要一起改；對不上的時候看得到：按「繼續」之後桌子會大小跳一下 */
  const home0 = () => {
    const port = S.rows === 2, short = S.boxH < 520, h = S.home, c = new THREE.PerspectiveCamera(lens(), S.boxW / S.boxH, .1, 200), v = V(0, 0, 0), aim = (d, cv, el) => { const e = Math.cos(el), n = Math.sin(el); c.position.set(0, cv * e + d * n, -cv * n + d * e); c.lookAt(0, cv * e, -cv * n); c.updateMatrixWorld(); }, px = q => (1 - v.copy(q).project(c).y) / 2 * S.boxH;
    const rack = V(0, 0, (S.mz + .75 * S.hs) * U), C = CHAIR[port ? "port" : "wide"], heads = [1, 2, 3].map(r => V(C[r].p[0], C[r].p[1] + C.top[r] * C[r].k, C[r].p[2])), top = port ? 46 : short ? 6 : 14, tan = Math.tan(c.fov * Math.PI / 360);
    aim(h.d, h.cv, S.el); const tb = px(rack), d0 = h.d * (port ? 1 : 1.124), el = S.el - (port ? 0 : short ? .22 : .175); let d = d0, cv = h.cv + (port ? 0 : .62); aim(d, cv, el);
    for(let i = 0; i < 40; i++){ const a = Math.min(...heads.map(px)), b = px(rack); d = Math.max(d0, d * (1 + ((b - a) / (tb - top) - 1) * .7)); aim(d, cv, el); cv += (tb - px(rack)) * 2 * d * tan / S.boxH * .8; aim(d, cv, el); }
    return {p:c.position.clone(), el, yaw:0, f:c.fov};
  };
  let moved = 0; const travel = () => { const a = asEye(now), to = A.link ? home0() : stand(above), b = asEye(to), m = A.link ? 1 : .9; dest = to.p; men.ready(A.link ? o.port ? "row" : "table" : o.port ? "slant" : "grab"); R.run("fly", Math.max(300, book.end - gone + 20), k => { put(way(a, b, k * m)); beam(Math.max(lit, k)); }, flow); };
  /* 伺服器說開打了（按的人不一定是我）。這時候外面的字全部會換成「牌局進行中」那一套，不能照抄 */
  const over = () => !!A.code() && !!K.MJ.NET.room && K.MJ.NET.room.phase !== "lobby";
  /* 桌上收掉，鏡頭升上去，大家同時挪到下一頁的位置。收過了不收第二次，自己按的人換頁的時候還會再被問一次。
     打字打到一半開局：本子留著，收掉的話游標跟著不見，字帶不進牌桌 */
  let stop = null; const tidy = () => tidied || (tidied = new Promise(ok => {
    stop = ok; back = false;
    pend = false; if(mode === "pick") open(false); else if(mode === "rule") rules(false);      /* 換角色、看規則到一半：先收起來 */
    const typing = ch.contains(document.activeElement); starting = true; view("go"); if(!typing) D.classList.add("off"); R.run("full", 1, () => {}); if(dn > 0){ const a = dn; R.run("dn", 180, (_, k) => { dn = mix(a, 1, k); table(); }); } if(talk && !typing) tuck(1); load(); travel();
    if(!reduced){ K.later(book.first, () => { if(starting) snd("rise", {gain:.5}); }); K.later(book.shut - 60, () => { if(starting) snd("tumble", {gain:1.4}); }); }
    const a = moved; R.run("pack", book.end, (_, k) => { gone = k * book.end; table(); men.leave(moved = mix(a, 1, sm(k * 1.06))); if(k >= 1) ok(); });
  }));
  /* 換頁的那張圖馬上要拍：桌上不准還有東西。字打到一半的：紙收掉、字留著 */
  const bare = () => { if(!ch.contains(document.activeElement)){ low = 1; note(); } G.visible = false; };
  K.gate("leave", () => { if(!tidied){ if(seam.aside(cam)) return; asked = true; } return tidy().then(() => { if(starting) bare(); }); });
  /* 還在走路的那位不交：他站著，下一頁是坐著的 */ K.own(seam.people(() => [1, 2, 3].map(r => men.at(r)).filter(m => m.A && !m.trip).map(m => entry(m.r, m.is, m.g, m.A))));
  /* 沒開成（斷線、有人剛好走了）：走回角落，口把牌送回來再關上 */
  function home1(){ starting = asked = false; back = true; pending.done(); tidied = null; stop();      /* 換頁那邊可能還在等收好：放它走，它會自己看到不開了 */ G.visible = true; D.classList.remove("off"); view("home"); relay(); fly(poses.home, 900); men.face(); const a = lit, b = moved, g = gone; moved = 0; R.run("beam", 900, k => { beam(a * (1 - k)); men.leave(b * (1 - k)); if(k >= 1) men.stay(); }, flow); R.run("pack", 460, (_, k) => { gone = g * (1 - k); if(k >= 1){ book = null; gone = 0; back = false; hit.go.setAttribute("aria-disabled", starting); } table(); if(k >= 1){ if(full !== gather.at) raiseGo(); refresh(); } }); if(dn > 0) clear(0); if(talk) tuck(0); }
  /* 按下去馬上跟伺服器說，桌子同時收：回話在路上的時間就不用另外等。換頁那邊會等桌子收好（gate "leave"） */
  K.listen(hit.go, "click", () => { if(starting || back || mode !== "home" || over()) return; hit.go.setAttribute("aria-disabled", true); snd("slam"); pending.wait(); tidy(); asked = true; A.start(); });

  K.listen(window, "keydown", e => {
    if(e.metaKey || e.ctrlKey || e.altKey || e.isComposing || document.querySelector("dialog[open]")) return; const t = e.target, stop = () => { e.preventDefault(); e.stopImmediatePropagation(); };
    if(e.repeat && e.key === "Enter" && D.contains(t) && t.closest("button")) return stop();      /* 按住 Enter 會連發：放一個 AI 之後焦點落在別顆，連發就變成放了又拿掉 */
    if(mode === "rule"){ if(e.key === "Escape"){ stop(); rules(false); } return; }
    if(mode !== "pick") return; const d = {ArrowRight:1, ArrowLeft:-1}[e.key], w = {ArrowDown:1, ArrowUp:-1}[e.key], to = i => { choose(i); if(tl.includes(document.activeElement)) tl[got[0]].focus({preventScroll:true}); };
    if(d) to(step(got[0], d)); else if(w){ let i = got[0] + w * o.col; while(i >= 0 && i < N && owner(i)) i += w * o.col; if(i >= 0 && i < N) to(i); } else if(e.key === "Home") to(step(-1, 1)); else if(e.key === "End") to(step(N, -1)); else if(e.key === "Escape" || e.key === "Enter" && !(t.closest && t.closest("button"))) open(false); else return; stop();
  }, true);

  /* ---- 坐好 ---- */
  letters("分享連結複製好了不開始等空位放一個換角色改看規則圈將底台一二三四五六七八九十百兩零自摸放槍家各付重新打牌局進行中離線房主ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789");
  share.say([["分享連結", GOLD]]); plan(S.boxW, S.boxH); mine(); sync(true); if(gather.at) full = gather.at; relay(); K.hear("size", relay2); marks();
  function relay2(){ R.shoot(() => ({el:now.el, yaw:now.yaw, eye:now.p, fov:now.f})); relay(); if(starting){ load(); return travel(); } R.run("fly", 1, () => {}); put(poses[mode]); refresh(); }      /* 走到一半轉了手機：停掉那一段，它記的是舊畫面的終點 */
  /* 進門：站在稍微後面一點的地方，往裡走一小步，燈跟著亮起來。以前是黑一下、整張畫面直接跳出來 */
  { const h = poses.home, f = V(Math.sin(h.yaw), 0, Math.cos(h.yaw)); put(reduced ? h : {...h, p:h.p.clone().addScaledVector(f, 2.6).add(V(0, .5, 0))}); if(!reduced){ const t = document.getElementById("table"), show = K.own(() => { t.style.opacity = t.style.transition = ""; }); t.style.opacity = "0"; let n = 0; const wake = K.draw(() => { if(++n < 2) return; wake(); requestAnimationFrame(() => { t.style.transition = "opacity .5s ease-out"; t.style.opacity = "1"; K.later(620, show); }); }); K.later(1500, () => { t.style.opacity = "1"; }); fly(h, 1500, refresh); } }
  K.hear("names", () => { marks(); sync(); if(rack.length) call(); });
  /* 其他人的臉隨後在背後拿：按「換角色」的時候就都在了 */
  K.later(1500, () => { let i = 0; const next = () => { if(K.dead) return; if(i < N){ look(i++); return K.later(120, next); } K.later(600, warm); }; next(); });
  /* 那副牌也先在背後立好，一次一張，在桌布底下畫一格（切掉了，看不到）：貼圖送進顯示卡、材質編好。等按了才做的話，十八張牌一起搬，鏡頭走到一半會頓四分之一秒 */
  const warm = () => { if(K.dead || !A.pick) return; if(mode !== "home" || starting || men.busy()) return K.later(700, warm); if(!rack.length) shelve(); let i = 0; const next = () => { if(K.dead || mode === "pick") return; if(i) rack[i - 1].visible = false; /* 畫到一半按了開始也要收：桌子中間的口打開，底下剩那一張就看到了 */ if(mode !== "home" || starting) return; if(i < N){ rack[i++].visible = true; K.wake(); K.later(70, next); } }; next(); };
  return {sync, open, get picking(){ return mode === "pick"; }};
}

const CSS = `
body.r2on::before{display:none!important}
body.r2on>.room{display:none!important}
body.r2on>.table{visibility:visible!important}
body.r2on>:is(.seats,.calls,.bar,.wait,.act,.start,.res){visibility:hidden!important}
.r2{--f:15px;position:fixed;inset:0;box-sizing:border-box;padding:var(--sat) var(--sar) var(--sab) var(--sal);z-index:50;overflow:hidden;outline:0;font-size:var(--f);line-height:1.5;color:var(--ink)}
.r2 [hidden]{display:none!important}
.r2 .hit,.r2-rule button{position:absolute;display:block;z-index:2;cursor:pointer;border-radius:10px;touch-action:manipulation;-webkit-tap-highlight-color:transparent}
.r2 .hit:focus-visible,.r2-rule button:focus-visible{outline:3px solid var(--brass);outline-offset:3px}
.r2 .hit[data-k=me]{z-index:1}.r2 .hit[data-k=share]{z-index:3}
.r2-top{position:absolute;z-index:6;left:calc(26px + var(--sal));right:calc(14px + var(--sar));top:calc(12px + var(--sat));display:flex;align-items:center;justify-content:space-between;min-height:44px;pointer-events:none}
.r2-top b{font:700 calc(var(--f)*1.34)/1 var(--serif);letter-spacing:.06em;text-shadow:0 1px 6px rgb(0 0 0/.8)}
.r2-t{pointer-events:auto;min-height:44px;padding:0 12px;text-shadow:0 1px 5px rgb(0 0 0/.9);border-radius:8px;transition:scale .18s var(--e-out)}.r2-t:active{scale:.96;transition-duration:.07s}
/* 出錯那句話：直接寫在書櫃的暗處，不放色塊。正中間是立燈的燈罩，寫在那裡看不到 */
.r2-msg{position:absolute;z-index:7;top:calc(62px + var(--sat));left:calc(26px + var(--sal));margin:0;max-width:40%;text-wrap:balance;font:700 max(16px,calc(var(--f)*1.12))/1.5 var(--serif);letter-spacing:.04em;color:#ffb9a3;text-shadow:0 0 4px #000,0 1px 3px #000,0 0 18px #000}
.r2.away>:is(.hit,.r2-who){visibility:hidden}
.r2.off{opacity:0;pointer-events:none;transition:opacity .13s linear}
.r2 [aria-disabled=true]{cursor:default}
.r2-who{position:absolute;z-index:2;display:grid;place-items:end center;cursor:pointer;-webkit-tap-highlight-color:transparent}
.r2-kick{min-height:44px;margin-bottom:-14px;padding:0 18px;font:700 max(16px,calc(var(--f)*1.12))/1 var(--serif);letter-spacing:.08em;text-indent:.08em;color:#fff1cf;background:#8d1a11;border-radius:5px;box-shadow:0 4px 12px rgb(0 0 0/.5);opacity:0;pointer-events:none;transition:opacity .14s,scale .18s var(--e-out)}
.r2-who.on .r2-kick,.r2-kick:focus-visible{opacity:1;pointer-events:auto}
@media (hover:hover){.r2-who:hover .r2-kick{opacity:1;pointer-events:auto}}
.r2-kick:active{scale:.96}.r2-kick[aria-disabled=true]{opacity:.4!important}
.r2-ln{position:absolute;left:0;touch-action:pan-y;cursor:grab;z-index:1}.r2-ln:active{cursor:grabbing}
.r2-veil{position:absolute;inset:0;z-index:8}
.r2-rule{position:absolute;inset:0;z-index:9;pointer-events:none;outline:0}.r2-rule button{pointer-events:auto}.r2-rule .cel i{opacity:0;font-style:normal}
/* 本子上的聊天：話、重送、跳到最新、打字框都是 chat.js 那一份，這裡只換成寫在紙上的樣子 */
.r2-ch{position:absolute;left:0;top:0;z-index:4;box-sizing:border-box;overflow:hidden;padding:calc(var(--f)*.5) calc(var(--f)*1) 0;color:${INK};--r:calc(var(--f)*1.75)}
.r2-ch>:is(.ch,.ch-bar){position:relative;inset:auto;display:flex!important;flex-direction:column;width:100%;height:100%;min-height:0;margin:0;padding:0;border:0;background:none;font-size:var(--f);pointer-events:auto}
.r2-ch>[hidden],.r2-ch>:empty{display:none!important}
.r2-ch .ch-hd{display:none}
.r2-ch .ch-list{padding:0;-webkit-mask-image:none;mask-image:none;scrollbar-width:none}
.r2-ch .ch-inner{display:block}
.r2-ch .ch-who{float:left;clear:left;margin:0 .6em 0 0!important;font-size:var(--f);line-height:var(--r);font-weight:600;color:#7a1d18}
.r2-ch .ch-m{max-width:none;margin:0!important;padding:0;border-radius:0;background:none!important;font-size:var(--f);line-height:var(--r);color:${INK}}
.r2-ch .ch-m.me{clear:left;color:#0b4a34}.r2-ch .ch-m.me.bad{color:#6a5a40}
.r2-ch .ch-fail{display:block;margin:0;padding:0;min-height:var(--r);font-size:calc(var(--f)*.94);line-height:var(--r);color:${RED}}
.r2-ch .ch-in{height:44px;padding:0;border-top:1px solid rgb(90 60 26/.42)}
.r2-ch .ch-box{height:42px;padding:0;border:0;border-radius:0;gap:0}.r2-ch .ch-in:focus-within{border-top:2px solid ${RED}}
.r2-ch .ch-box input{height:42px;font-size:max(16px,var(--f));color:${INK}}.r2-ch .ch-box input::placeholder{color:#54452c}
.r2-ch .ch-send{height:42px;line-height:42px;padding:0 0 0 10px;font-size:var(--f);color:${RED}}.r2-ch .ch-send:hover{background:none}
.r2-ch .ch-jump{right:0;bottom:50px;width:44px;height:44px;background:#e2d2a4;border:1px solid rgb(90 60 26/.4);box-shadow:0 3px 9px rgb(60 36 10/.35);color:${INK}}.r2-ch .ch-jump svg{width:18px;height:18px}
.r2-ch .ch-jump .ch-n{top:-6px;right:-6px;min-width:20px;height:20px;padding:0 6px;border-radius:10px;font-size:12px;line-height:20px;color:#fff;background:${RED}}
.r2-ch .ch-cap{position:static;display:flex;flex:1;min-height:0;gap:0;justify-content:flex-end;overflow:hidden}
.r2-ch .ch-cap:empty{display:block!important}
.r2-ch .ch-l{gap:.6em;font-size:var(--f);line-height:var(--r);text-shadow:none}.r2-ch .ch-l :is(b,span){text-shadow:none;color:${INK}!important}.r2-ch .ch-l b{max-width:46%;overflow:hidden;text-overflow:ellipsis;font-weight:600;color:#7a1d18!important}
.r2-ch .ch-l.me b{display:none}.r2-ch .ch-l.me span{color:#0b4a34!important}.r2-ch .ch-l i{color:${RED}}
.r2-ch .ch-fake{position:static;flex:none;width:100%;height:44px;padding:0;border:0;border-radius:0;border-top:1px solid rgb(90 60 26/.42);font-size:max(16px,var(--f));color:#54452c}
/* 手機點開聊天：貼著鍵盤的那一張也是紙 */
body.r2on .ch-sheet .pad{background:#ecdcb0;border-color:rgb(90 60 26/.35);color:${INK}}
body.r2on .ch-sheet .pad :is(.ch-m,.ch-box input){color:${INK}}body.r2on .ch-sheet .pad .ch-m{background:rgb(90 60 26/.12)}body.r2on .ch-sheet .pad .ch-m.me{background:rgb(11 74 52/.16)}
body.r2on .ch-sheet .pad :is(.ch-who,.ch-x){color:#7a1d18}body.r2on .ch-sheet .pad :is(.ch-send,.ch-fail){color:${RED}}body.r2on .ch-sheet .pad .ch-m.me.bad{background:none;color:#6a5a40}
body.r2on .ch-sheet .pad .ch-box{border-color:rgb(90 60 26/.5)}body.r2on .ch-sheet .pad .ch-box input::placeholder{color:#54452c}body.r2on .ch-sheet .pad .ch-jump{background:#e2d2a4;color:${INK}}
.r2.port .r2-top{left:16px;right:4px;top:calc(2px + var(--sat))}.r2.port .r2-t{padding:0 10px}.r2.low .r2-top{top:0}.r2.low .r2-msg{top:calc(42px + var(--sat))}.r2.port .r2-msg{top:calc(54px + var(--sat));left:16px;max-width:41vw}
`;
