/* 抓位要用的東西，在等待的畫面就先備好。
   按下開始到銅盤升起來，中間那一秒畫面只剩一張慢慢靠近的圖：都在等材質編好、畫盤面、把貼圖交給顯示卡。等待的時候本來就閒著，先在背後做完，按下去就演。
   · 沒有人在操作、鏡頭停著、沒有東西蓋著的時候才做，一格只花三毫秒；會讓顯示卡忙一下的（收一支編好的、交一張貼圖、試畫一次）一次一件，中間隔幾格。
   · 編的是「牌桌那幾盞燈」底下的版本：等待的畫面自己多掛了燈，直接編出來的是另外一支，坐到牌桌前一支都用不到。
   · 做到一半就按了：剩下的一次全部送去編，再接著做完（finish），不會比以前慢。
   · 沒用到（離開房間、接回打到一半的桌子）整盒丟掉：貼圖、形狀、編好的都還給系統。
   show_grab.js 拿去用，跟桌子無關的別題不看這裡。這支要小：真的重的（grab_disc.js 那幾支）掛上之後才去拿，不然等待的畫面會晚一步出來 */
import { THREE } from "./show_kit.js";
import { seam, hush } from "./seam.js";

const REST = 1, WAIT = 2;      /* 做了一件重的，讓幾格；還在等背後編 */
const parts = () => Promise.all([import("./grab_disc.js"), import("./grab_base.js"), import("./actor_skin.js")]).then(([disc, base, skin]) => ({disc, base, skin}));

class Box {
  constructor(K, only){
    const S = this.S = K.S; this.TB = K.TB; this.undo = []; this.dead = false; this.props = null; this.left = []; this.fresh = []; this.kit = {S, on:f => { this.undo.push(f); return f; }};
    /* 牌桌的燈和牌桌上的東西：要在等待的畫面把自己的擺上去之前記下來。only＝已經在牌桌上了，桌上那些都編過，只差抓位的 */
    const L = [], T = [], seen = new Set(); S.scene.traverseVisible(o => { if(o.isLight) L.push(o); });
    if(!only) for(const r of [S.scene, S.marker]) if(r) r.traverse(o => { for(const m of [].concat(o.material || [])){ const k = m.uuid + (o.isInstancedMesh ? "i" : o.isSkinnedMesh ? "s" : ""); if(!seen.has(k)){ seen.add(k); T.push(o); break; } } });
    this.table = T; const no = () => {}, me = this; this.on = [];
    this.sky = Object.create(S.scene, {children:{get:() => me.on}, traverseVisible:{value:f => L.forEach(f)}, background:{value:null}, onBeforeRender:{value:no}, onAfterRender:{value:no} /* 不要去動影子那本帳 */}); this.L = L;
    this.gen = null; this.ok = parts().then(p => { if(!this.dead) this.gen = this.work(p); });
  }
  /* 牌桌這一檔畫質是畫到哪裡：畫到畫布和畫到中間那張圖，編出來的不一樣 */
  get to(){ const {comp} = this.TB.fps(); return comp ? comp.renderTarget1 : null; }
  /* 送去編（不等） */
  make(o){ const r = this.S.r, L = r.info.programs, had = L.length, was = r.getRenderTarget(); r.setRenderTarget(this.to); r.compile(o, this.S.camera, this.sky); r.setRenderTarget(was); const n = L.slice(had); if(n.length){ this.left.push(...n); this.fresh.push(o); } return n.length ? REST : 0 /* 背後同時編好幾支，連畫面都會跟著卡一下：一次送一支 */; }
  /* 第一次真的畫，顯示卡還要再準備一次：畫在一張看不見的小圖上。直接畫到畫布的那一檔就畫在角落，同一格後面那一次會整張蓋過去 */
  draw(o){
    const {S} = this, r = S.r, to = this.to, was = r.getRenderTarget(), sh = r.shadowMap, need = sh.needsUpdate, v = o.visible, f = o.frustumCulled, vp = r.getViewport(new THREE.Vector4()); let t = null;
    if(to){ t = this.pad; if(!t){ t = this.pad = to.clone(); t.setSize(16, 16); this.undo.push(() => t.dispose()); } } else S.dirty = Math.max(S.dirty, 1);
    o.visible = true; o.frustumCulled = false; sh.needsUpdate = false; this.on = [...this.L, o]; r.setRenderTarget(t); if(!t) r.setViewport(0, 0, 16, 16);
    try{ r.render(this.sky, S.camera); } finally{ this.on = []; if(!t) r.setViewport(vp); r.setRenderTarget(was); sh.needsUpdate = need; o.visible = v; o.frustumCulled = f; }
  }
  * work({disc, base, skin}){
    const {S} = this, all = [];
    /* 人：桌邊那幾位坐回來、變暗、淡掉，各是一支。這裡拿一個小小的假人先編好、佔著，他們來的時候現成的就在 */
    { const g = new THREE.BufferGeometry(), f = n => new THREE.BufferAttribute(new Float32Array(3 * n), n); g.setAttribute("position", f(3)); g.setAttribute("normal", f(3)); g.setAttribute("uv", f(2)); g.setAttribute("skinIndex", new THREE.BufferAttribute(new Uint16Array(12), 4)); g.setAttribute("skinWeight", f(4));
      const bones = new THREE.Skeleton([new THREE.Bone()]), dot = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); dot.needsUpdate = true; this.undo.push(() => { g.dispose(); bones.dispose(); dot.dispose(); });
      const one = () => { const n = new THREE.SkinnedMesh(g); n.bind(bones, new THREE.Matrix4()); return n; }, man = () => { const n = one(); skin.dress({skin:dot, head:dot, box:[0, 1, 1, 0]}, n); return n; }, own = n => { this.undo.push(() => n.material.dispose()); all.push(n); return n; };
      own(man()); base.dimmable(own(man()).material, {value:1}); { const n = own(man()); base.dimmable(n.material, {value:1}).transparent = true; } const v = one(); v.material = base.veil(); own(v); }
    for(const o of all) yield this.make(o);
    if(S.hole) yield this.make(S.hole);      /* 桌上每一個口都是同一支 */
    const G = yield* disc.props(this.kit); this.props = G; this.undo.push(() => { G.g.removeFromParent(); G.g.traverse(o => { if(o.geometry) o.geometry.dispose(); for(const m of [].concat(o.material || [])) m.dispose(); }); });
    const mine = [], pics = new Set(); G.g.traverse(o => { if(!o.isMesh) return; mine.push(o); for(const m of [].concat(o.material)) for(const k in m) if(m[k] && m[k].isTexture) pics.add(m[k]); }); yield;
    for(const o of [...mine, ...this.table]) yield this.make(o); this.table = [];
    for(const t of pics){ S.r.initTexture(t); yield REST; }
    yield* this.collect();
    for(const o of this.fresh.splice(0)){ this.draw(o); yield REST; yield REST; }
  }
  /* 編好的一支一支收回來。還沒好就去問的話，會停在那裡等到它好 */
  * collect(){ while(this.left.length){ const i = this.left.findIndex(p => !p.program || p.isReady()); if(i < 0){ yield WAIT; continue; } const p = this.left.splice(i, 1)[0]; if(p.program){ p.getUniforms(); yield REST; } } }
  /* 一格做一點。回 true＝做完了 */
  step(){ if(this.dead || !this.gen) return false; if(this.done) return true; if(this.rest > 0){ this.rest--; return false; } const t0 = performance.now(); do{ const r = this.gen.next(); if(r.done){ this.done = true; return true; } if(r.value === REST) this.rest = 2; if(r.value) break; }while(performance.now() - t0 < 3); return false; }
  /* 已經按下去了，上一頁的畫面蓋著：沒做完的一口氣送出去，等它們在背後同時編好 */
  async finish(J){
    await this.ok; J.live(); if(this.done) return; while(!this.props) this.gen.next(); const t0 = performance.now(), G = this.props.g; G.traverse(o => { if(o.isMesh) this.make(o); }); for(const o of this.table.splice(0)) this.make(o);
    while(this.left.some(p => p.program && !p.isReady()) && performance.now() - t0 < 1500) await J.wait(12); for(const p of this.left.splice(0)) if(p.program && p.isReady()) p.getUniforms();
  }
  drop(){ if(this.dead) return; this.dead = true; if(box === this) box = null; for(const f of this.undo.splice(0).reverse()) try{ f(); }catch(e){ console.error(e); } this.table = this.left = this.fresh = this.on = []; this.gen = null; }
}

let box = null;
export const ready = {
  get box(){ return box; },
  drop(){ if(box) box.drop(); },
  /* 抓位要開始了：拿走就是他的，用完由他丟。沒有先備就當場備 */
  take(K){ const b = box || new Box(K, true); box = null; return b; },
  /* 開始在背後備。want()＝這一頁接下來真的會抓位嗎 */
  start(K, want, only){
    ready.drop(); const S = K.S, cam = S.camera, at = cam.position.clone(), face = cam.quaternion.clone(); let calm = performance.now() + 500, go = false, b = box = new Box(K, only);
    /* 剛按過、正在打字、鏡頭在滑：讓它先。按的就是開始，那就不用讓了，做一點是一點 */
    const busy = e => { calm = performance.now() + 400; if(e.type === "click" && e.target.closest && e.target.closest("[data-k=go]")) go = true; }; const ears = ["pointerdown", "pointerup", "click", "keydown", "wheel", "touchmove"].map(t => K.listen(window, t, busy, {capture:true, passive:true})), end = () => { off(); ears.forEach(f => f()); };
    const off = K.tick((_, t) => {
      if(b.dead || b !== box){ end(); return false; } if(S.doze || !want()) return false; if(!go){ if(cam.position.distanceTo(at) > .03 || cam.quaternion.angleTo(face) > .004) calm = Math.max(calm, t + 250); at.copy(cam.position); face.copy(cam.quaternion); if(t < calm || hush.on || seam.on || document.hidden) return false; }
      const n = S.dirty; if(b.step()) end(); return S.dirty > n ? undefined : false;      /* 自己沒有要重畫；只有借畫布試畫的那一格要 */
    });
    return b;
  }
};

/* 掛在等待的畫面（show.js：一個人的開場、連線的房間） */
export default K => {
  const MJ = K.MJ, solo = MJ.SHOW.page === "start"; ready.start(K, () => MJ.SHOW.can("grab") && !(solo ? (MJ.now("menu") || {}).has : MJ.NET.room && MJ.NET.room.phase !== "lobby"));
  /* 接下來是牌桌就留著給它，去別的地方就丟掉 */ K.on(() => { if(MJ.SHOW.page !== "table") ready.drop(); });
};
