/* 測試用的演出清單：mahjong_show.ts 把它端成 /mahjong/show.js。每個都是照 show_kit.js 的規矩寫的小模組，有乖的、有故意壞掉的。
   window.__t 是記事本：{ev 收到哪些事件, …} */
const T = window.__t = {ev:[], seats:[], gates:[], plate:0, call:0, draw:0, sfx:0, ends:[], acts:0, shot:0};
const one = (name, at, f, more) => ({name, at, load:() => Promise.resolve(Object.assign({default:f}, more))});
export const SHOWS = [
  /* 乖的：每一種掛法都用一次，離開之後一點痕跡都不能留 */
  one("good", "table", K => {
    K.css("#tGood{position:fixed;left:0;top:0;z-index:99}"); K.cls("t-good"); K.add('<b id="tGood"></b>'); K.on(() => T.ends.push("good"));
    const m = K.put(new K.THREE.Mesh(new K.THREE.BoxGeometry(1, 1, 1), new K.THREE.MeshBasicMaterial({color:0xff0000}))); m.name = "tGood"; m.position.set(0, 4, 0);
    K.hear("*", (v, e) => { T.ev.push(e); if(e === "seats") T.seats.push(v); if(e === "settle") T.settle = {hands:v.hands.map(h => ({sure:h.sure, n:h.hand.length + (h.got === null ? 0 : 1) + h.melds.flat().length, bad:h.hand.concat(h.melds.flat(), h.flowers).filter(id => id < 0).length})), names:v.names, shown:!v.box.hidden}; });
    K.over("plate", o => { T.plate++; return {x:o.x, y:o.y + 3}; }); K.over("call", (r, w) => { T.call++; T.last = [r, w]; return true; }); K.over("shot", h => { T.shot++; return {d:h.d * 1.25, cv:h.cv, el:h.el}; });
    K.sfx("discard", (o, next) => { T.sfx++; return next(o); }); K.draw(() => { T.draw++; }); K.tick(s => { m.rotation.y = s; return false; }); K.later(100, () => { T.later = 1; });
    K.gate("settle", async () => { T.gates.push("settle"); await K.wait(150); });
  }),
  /* 掛上去就壞 */ one("bad1", "table", K => { K.add('<i id="tBad1"></i>'); throw new Error("測試：掛上去就壞"); }),
  /* 先蓋掉按鈕列，再壞在每一格裡：按鈕列要回來 */ one("bad2", "table", K => { K.over("acts", () => { T.acts++; return true; }); K.hear("ask", () => { let n = 0; K.tick(() => { if(++n > 12) throw new Error("測試：每一格壞掉"); }); }); }),
  /* 等到一半離開 */ one("late", "table", async K => { K.on(() => T.ends.push("late")); await K.wait(1e9); K.add('<i id="tLate"></i>'); }),
  /* 檔案載不到 */ {name:"gone", at:"table", load:() => import("./show_nothing.js")},
  /* 抓位 */ one("grab", "table", K => { K.gate("grab", async ({grab, seats}) => { T.grab = grab; T.sat = seats.map(s => s.ch); await K.wait(400); T.gates.push("grab"); }); }, {grab:true}),
  one("room", "room", K => { K.add('<b id="tRoom"></b>'); T.room = [0, 1, 2, 3].map(r => K.seat(r)); K.hear("room", R => { T.rooms = (T.rooms || 0) + 1; }); }),
  one("start", "start", K => { K.add('<b id="tStart"></b>'); K.hear("menu", v => { T.menu = v; }); }),
];
