// 排七的規則測試：node scripts/sevens_test.mjs [每種人數幾局，預設 3000]
// 抓得到：規則、算錢、電腦亂來。抓不到：畫面長怎樣、點不點得到（那要開瀏覽器）。
// 對帳用的「能不能出」在這裡另外寫一份、寫法不同（攤成 52 格的有無表），不拿 engine 的 fits 來驗 engine。
import * as E from "../docs/sevens/engine.js";
let bad = 0, ran = 0; const ok = (c, what) => { ran++; if(!c){ bad++; if(bad < 30) console.log("✗ " + what); } }, N = +process.argv[2] || 3000;
const id = (s, r) => s * 13 + r - 1, deckFrom = hands => { const n = hands.length, d = Array(52), it = hands.map(h => h.slice()); for(let i = 0; i < 52; i++) d[i] = it[(1 + i) % n].shift(); return d; };
const byHand = (on, x) => { const r = x % 13; return r === 6 ? !on[x] : r < 6 ? !!on[x + 1] : !!on[x - 1]; };

// 一、整局打完：每一步都用另一份規則對帳
for(let n = 3; n <= 6; n++){
  let forcedAK = 0, pass = 0;
  for(let g = 0; g < N; g++){
    const r = E.rng(g * 7919 + n), M = E.newMatch({n, dealer:g % n}), G = E.startHand(M, E.shuffled(r)), size = G.hands.map(h => h.length);
    ok(Math.max(...size) - Math.min(...size) <= 1 && size.reduce((a, b) => a + b) === 52, `${n} 人第 ${g} 局：發牌張數 ${size}`);
    ok(G.hands[G.turn].includes(6), `${n} 人第 ${g} 局：先出的人手上沒有黑桃 7`);
    const on = Array(52).fill(false), seen = Array(n).fill(0); let steps = 0;
    while(G.phase === "play" && steps < 60){
      const s = G.turn, h = G.hands[s], o = E.options(G, s), can = steps ? h.filter(x => byHand(on, x)) : [6];
      ok(JSON.stringify(o.play || []) === JSON.stringify(can), `${n} 人第 ${g} 局第 ${steps} 手：能出的牌不對 ${o.play} / ${can}`);
      ok(!(o.play && o.cover), "有得出的時候不准蓋");
      if(o.cover && !seen[s]){ const ak = x => x % 13 === 0 || x % 13 === 12, only = h.every(ak); if(only) forcedAK++; ok(only ? o.cover.length === h.length : !o.cover.some(ak) && o.cover.length === h.filter(x => !ak(x)).length, "第一張蓋牌：A、K 的規則不對"); }
      else if(o.cover) ok(o.cover.length === h.length, "第二張起什麼都能蓋");
      for(let q = 0; q < n; q++) if(q !== s) ok(E.options(G, q) === null, "沒輪到的人不能動");
      const snap = JSON.stringify(G), no = can.length ? {t:"cover", id:h[0]} : {t:"play", id:h[0]};
      ok(E.act(G, s, no) === null && JSON.stringify(G) === snap, "不合規則的一步要被擋，桌子不能動");
      const a = g % 3 ? E.think(G, s, r) : (() => { const t = o.play ? "play" : "cover", l = o[t]; return {t, id:l[r() * l.length | 0]}; })(), ev = E.act(G, s, a);
      ok(!!ev, "電腦打的一步要合規則"); if(!ev) break;
      if(a.t === "play") on[a.id] = true; else { seen[s]++; pass++; }
      steps++;
      const all = [...G.hands.flat(), ...G.cover.flat(), ...on.flatMap((v, i) => v ? [i] : [])]; ok(all.length === 52 && new Set(all).size === 52, "牌不多不少 52 張");
    }
    ok(G.phase === "over" && steps === 52, `${n} 人第 ${g} 局：52 手要打完，實際 ${steps}`);
    const R = G.result; ok(R.delta.reduce((a, b) => a + b, 0) === 0, "輸贏加起來是零"); ok(R.delta.every(Number.isInteger), "金額是整數");
    ok(R.pts.every(p => p >= R.pts[R.win]), "贏的人點數最少"); ok(R.pts.every((p, s) => p === G.cover[s].reduce((a, x) => a + x % 13 + 1, 0)), "點數＝蓋的牌加起來");
  }
  ok(pass > 0, "有人蓋過牌"); ok(forcedAK > 0, `${n} 人：要測到「只剩 A、K」那種情形，不然那條規則等於沒測`);
}

// 二、算錢：手排的結果，一筆一筆用手算的答案
const fake = (cover, last, done) => ({n:cover.length, hands:cover.map(() => []), cover, last, done:done || cover.map((_, i) => i)});
const amt = G => E.settle(G).delta.join();
ok(amt(fake([[], [id(0, 5)], [id(1, 13), id(2, 2)]], [id(0, 3), null, null])) === "40,-10,-30", "脫手 ×2：5→10、15→30");
ok(amt(fake([[id(0, 1)], [id(0, 5)], [id(1, 13), id(2, 2)]], [id(0, 3), null, null])) === "20,-5,-15", "贏家有蓋牌：不加倍");
ok(amt(fake([[id(0, 1)], [id(0, 13), id(1, 13), id(2, 13), id(0, 1) + 1], [id(3, 3)]], [id(0, 3), null, null])) === "85,-82,-3", "超過 40 點 ×2：41→82");
ok(amt(fake([[id(0, 1)], [id(0, 13), id(1, 13), id(2, 13), id(1, 1)], [id(3, 3)]], [id(0, 3), null, null])) === "43,-40,-3", "剛好 40 點不加倍");
ok(amt(fake([[], [id(0, 5)], [id(3, 3)]], [id(1, 7), null, null])) === "64,-40,-24", "最後一張是 7 ×4，再跟脫手相乘");
ok(E.settle(fake([[id(0, 6)], [id(1, 2), id(2, 4)], [id(3, 9)]], [1, 1, 1], [1, 0, 2])).win === 0, "同點比張數");
ok(E.settle(fake([[id(0, 6)], [id(1, 6)], [id(3, 9)]], [1, 1, 1], [1, 0, 2])).win === 1, "同點同張數比誰先出完");
ok(E.settle(fake([[], [], [id(3, 9)]], [1, 1, 1])).delta[1] === 0, "兩家都沒蓋：沒贏的那家付 0");

// 三、一場：總分累計、多拿一張的人輪流
for(const n of [3, 5, 6]){ const M = E.newMatch({n, rounds:n}), big = Array(n).fill(0), r = E.rng(n); let more = true, k = 0;
  while(more){ const G = E.startHand(M, E.shuffled(r)); G.hands.forEach((h, s) => { if(h.length > (52 / n | 0)) big[s]++; }); while(G.phase === "play") E.act(G, G.turn, E.think(G, G.turn, r)); more = E.endHand(M, G); k++; }
  ok(k === n && new Set(big).size === 1, `${n} 人打 ${n} 局：多拿一張的次數要一樣 ${big}`); ok(M.total.reduce((a, b) => a + b, 0) === 0, "整場加起來是零"); ok(M.log.length === n && M.total.every((t, s) => t === M.log.reduce((a, l) => a + l[s], 0)), "計分表每一局加起來要等於總分"); }

// 四、電腦會想：一家會想對三家亂出，要明顯贏過 25%
{ let w = 0; const K = 4000; for(let g = 0; g < K; g++){ const r = E.rng(g + 5), G = E.startHand(E.newMatch({n:4, dealer:g % 4}), E.shuffled(r)), me = g >> 2 & 3; while(G.phase === "play"){ const s = G.turn, o = E.options(G, s), t = o.play ? "play" : "cover"; E.act(G, s, s === me ? E.think(G, s, r) : {t, id:o[t][r() * o[t].length | 0]}); } if(G.result.win === me) w++; }
  ok(w / K > .35, `會想的電腦只贏 ${(100 * w / K).toFixed(1)}%`); console.log(`會想的電腦對三家亂出：贏 ${(100 * w / K).toFixed(1)}%`); }
// 五、電腦不偷看：別人的手牌對調，它的決定不能變
for(let g = 0; g < 400; g++){ const r = E.rng(g + 99), G = E.startHand(E.newMatch({n:4}), E.shuffled(r)); for(let k = 0; k < 20; k++) E.act(G, G.turn, E.think(G, G.turn)); if(G.phase !== "play") continue;
  const a = JSON.stringify(E.think(G, G.turn)), H = structuredClone(G), o = [0, 1, 2, 3].filter(s => s !== G.turn); [H.hands[o[0]], H.hands[o[1]]] = [H.hands[o[1]], H.hands[o[0]]]; H.cover[o[0]] = H.cover[o[0]].map(() => 0); ok(JSON.stringify(E.think(H, H.turn)) === a, "電腦的決定跟著別人的手牌變了＝偷看"); }
// 六、引擎裡不准有碰畫面、碰時間的東西（要能原封不動搬去伺服器）
{ const src = (await import("node:fs")).readFileSync(new URL("../docs/sevens/engine.js", import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").replace(/\/\/.*$/gm, ""); ok(src.length > 2000, "讀得到引擎原始碼"); for(const w of ["window", "document", "Date.", "Math.random", "performance"]) ok(!src.includes(w), "引擎裡出現 " + w); }
console.log(bad ? `✗ ${bad} / ${ran} 條沒過` : `✓ ${ran} 條全過`); process.exit(bad ? 1 : 0);
