/* 表情動作：點一下，你的角色就做給全桌看。身體怎麼動在 emote_acts.js、道具在 emote_props.js、入口那一排在 emote_bar.js，這裡管「誰、站哪裡、什麼時候讓開」。
   · 別人（座位 1～3）：桌邊本來就坐著人，直接叫他做。他正在摸牌打牌就等他做完，等太久就算了；做到一半輪到他動，牌桌會叫他去拿牌（actor_table.js 的 act），軌道從當下的姿勢接過去，不會跳。
   · 自己：桌上沒有身體。平常不在，點了才從自己那排牌後面的牌口升上來，做完沉下去。站的位置照自己那排牌的上緣算：
     低於那條線的地方本來就被自己的牌擋住，所以腰以下、伸進來的手臂都不用管；高於那條線才看得到，也就不會蓋到牌面。
     桌上什麼都不等他。要讓開的時候（吃碰的字出來、自己的牌要從他身上飛過去、結算）他馬上沉下去。
   · 連線：自己做的同時送一則廣播（net.js 的 emote），別人那邊看到的是坐在我位子上的我。收到的當成別人亂塞的：名字不在表上、不是桌上的真人、太密的都不理。
   · 沒有人物素材：入口不出現，牌局照打 */
import { THREE, U, PPL, reduced } from "./show_kit.js";
import { ACTS, actor, facing } from "./actor.js";
import { EMOTES, shape, on } from "./emote_acts.js";
import { stage } from "./emote_props.js";
import { bar } from "./emote_bar.js";
const V = (x, y, z) => new THREE.Vector3(x, y, z), UP = V(0, 1, 0), clamp = (v, a, b) => Math.min(b, Math.max(a, v)), deg = Math.PI / 180, R = (a, b) => a + Math.random() * (b - a);
const PAN = [0, .55, 0, -.55], FAR = [0, .35, .6, .35], NAMES = new Set(EMOTES.map(x => x[0]));
const COOL = 1600;                             /* 兩次之間至少隔多久 */
const FREE = /^(|idle|think|sort|talk|relax|still)$/;      /* 桌邊的人在做這些的時候可以插進去 */
const FRONT = .34, SEEN = 46 * deg;            /* 胸口離脊椎多遠；鏡頭看他的角度：直拿的鏡頭很陡，只看得到頭頂，人往後仰到剩這麼多 */
let hear = null, wired = null;                 /* NET.on 沒有取消：整頁只掛一次，轉給現在這張桌子 */

export default K => {
  const S = K.S, X = stage(K, () => go()); let me = null, no = 0, want = "", off = null, run = 0, last = -1e9, up = 0, vel = 0, high = false, spot = null, over = true;
  const body = () => { const s = K.MJ.SHOW.kit("sit"); return s && s.body; }, who = r => { if(!r) return me && me.a; const b = body(), g = b && b.rigs[r]; return g ? g.A : null; };

  /* ---- 表演用的東西 ---- 動作只說「拿出來」「丟出去」，掛在哪、往哪飛在這裡 */
  const cam = V(), q1 = new THREE.Quaternion(), m4 = new THREE.Matrix4(), bx = V(), by = V(), bz = V();
  const kit = (r, A, low) => {
    const wp = v => A.root.localToWorld(v.clone()), dir = v => v.applyQuaternion(A.root.getWorldQuaternion(q1)), size = A.size || 1;
    /* 頭上那一點現在在哪 */
    const live = v => { const c = A.cur; return v.clone().applyEuler(new THREE.Euler(c.nod * deg, (c.turn + c.look) * deg, c.tilt * deg, "YXZ")).add(A.at("Head")); };
    /* 拿在手上、正面朝鏡頭：長的那一邊順著 u。stiff＝長邊一定照 u 走，正面能朝多少算多少（香不能為了朝鏡頭往臉上倒） */
    const show = (g, p, u, stiff) => { bz.copy(A.root.worldToLocal(cam.copy(S.camera.position))).sub(p).normalize(); by.copy(u); if(stiff) bz.addScaledVector(by, -by.dot(bz)).normalize(); else by.addScaledVector(bz, -u.dot(bz)).normalize(); bx.crossVectors(by, bz); g.position.copy(p); g.quaternion.setFromRotationMatrix(m4.makeBasis(bx, by, bz)); };
    const tip = s => V(0, 0, 1).applyQuaternion(A.palm(s)), G = shape(A); let bub = null;
    /* 只用一隻手的動作：左右兩家朝著牌桌坐、臉轉過來看你，用離你遠的那隻往桌子上面伸：靠你這隻會擋在自己臉前面；直拿的左右兩家用靠畫面中間那隻，伸到外面會壓到名牌、跑出畫面；自己也是。對家橫的時候名牌在畫面左邊，用右邊那隻 */
    const l = A.base.look, side = !r ? me.x > 0 ? -1 : 1 : K.port && r !== 2 ? r - 2 : r === 2 && !K.port ? 1 : Math.abs(l) > 14 ? -Math.sign(l) : -A.me.side;
    const F = {low, side, mute:false, last:null,
      /* 自己：臉上那一點有沒有蓋到自己的牌面。牌頂那一條綠邊可以碰到；在牌後面的（沒有比胸口前面）被牌擋住，不算 */
      over:p => p.z > FRONT && p.y - low - me.tan * (p.z - FRONT) < me.brim - .08,
      /* 手放在 a 的時候，要怎麼轉手背才正對著看的人（給 hand 的 p、w、r）。鏡頭在每一家的方向都不一樣，電腦、直拿、自己冒出來的那一位也不一樣，寫死一個角度只有一家看得懂 */
      show(h, a){ const c = A.root.worldToLocal(S.camera.position.clone()).sub(V(...a)), sg = h === "L" ? 1 : -1; return {p:-90 - Math.atan2(c.y, Math.hypot(c.x, c.z)) / deg, w:sg * (A.yaw(h === "L" ? "Left" : "Right", a[0], a[2]) - Math.atan2(c.x, c.z)) / deg, r:180}; },
      sound(k, g){ if(F.mute){ F.last = [k, g]; return; } const f = K.SND.sfx[k]; if(f) f({pan:PAN[r], far:FAR[r], gain:g}); },
      jolt(power){ if(!reduced && K.TB.jolt) K.TB.jolt({r, power}); },
      put(burst){ if(burst && bub) bub.burst(); else X.clear(r); },
      finger(s){ const h = s > 0 ? "Left" : "Right", k = clamp((G.T + .5) * .44, .95, 1.25); X.finger(r, A, g => { const u = tip(h), p = A.hand(h).addScaledVector(u, .24); u.lerp(UP, .75); show(g, p, u); g.position.addScaledVector(by, -.42 * k).addScaledVector(bz, .09); }, k, s > 0); },
      /* 香往前倒到不戳到臉為止：下巴、鼻子、額頭各看一次 */
      incense(){ const face = [G.chin, G.N, V(0, G.T * .5, G.F * .96)]; X.incense(r, A, g => { const p = A.hand("Left").add(A.hand("Right")).multiplyScalar(.5), e = Math.max(90 * deg + (A.cur.lp + A.cur.rp) / 2 * deg, ...face.map(f => { const q = live(f).sub(p); return q.y > 0 && q.y < 1.4 ? Math.atan2(q.z + .20, q.y) : 0; })), u = V(0, Math.cos(e), Math.sin(e)); show(g, p.addScaledVector(u, .06), u, true); }, 1.05); },
      dust(){ X.dust(r, ["Left", "Right"].map(h => wp(A.hand(h).addScaledVector(tip(h), .25)))); },
      bubble(ms){ const n = G.N.clone().add(V(.09, -.07, 0)); bub = X.bubble(r, A, g => { g.position.copy(live(n)); g.position.addScaledVector(dir2(), g.scale.x * .9); }, t => { const k = Math.min(1, t / ms); return .06 + .38 * k * (.66 + .34 * Math.sin(t / 128 - 1.2)); }); function dir2(){ return V(.25, -.12, 1).normalize().applyEuler(new THREE.Euler(A.cur.nod * deg, (A.cur.turn + A.cur.look) * deg, 0, "YXZ")); } },
      tears(ms, rate){ X.tears(r, (i, p, v) => { const s = i ? 1 : -1; p.copy(wp(live(V(s * G.E.x, G.E.y, G.E.z + .03)))); dir(v.set(s * R(1.5, 2.3), R(2.2, 3.1), low === undefined ? R(.5, 1.1) : R(-.5, .1)).applyEuler(new THREE.Euler(0, (A.cur.turn + A.cur.look) * deg, 0))).multiplyScalar(size); }, ms, .03, rate); },
      hearts(h){ const a = wp(A.hand(h).addScaledVector(tip(h), .4)); [1, 2, 3].forEach((d, i) => { const t = (r + d) % 4, x = who(t), b = t && x ? x.root.localToWorld(V(0, x.headTop() - .7, .9)) : t ? V([0, 6, 0, -6][t], 2, [0, 0, -6, 0][t]) : V(R(-.4, .4), 1.7, 4.3); K.later(i * 90, () => X.heart(r, a.clone(), b, t ? .62 : .78, 780 + a.distanceTo(b) * 26, i * 2)); }); },
      wad(h){ X.wad(r, A, g => { const u = tip(h); show(g, A.hand(h).addScaledVector(u, .30).add(V(0, .15, .02)), V(0, .55, 1).normalize()); g.rotateZ(.12); }, .72); },
      cash(h, n, gap){ X.cash(r, n, (i, p, v) => { p.copy(wp(A.hand(h).addScaledVector(tip(h), .35))); const s = h === "Left" ? 1 : -1; dir(v.set((i % 3 ? s : -s) * R(.3, 3.6), R(3.4, 6), low === undefined ? R(.4, 3.4) : R(-3.2, -.2))).multiplyScalar(size); }, gap, p => Math.max(Math.abs(p.x), Math.abs(p.z)) < 5.9 ? .035 : -2.25); }
    }; return F;
  };

  /* ---- 做 ---- */
  /* 系統開了減少動態：直接擺出最看得懂的那一格，停一下就收。只留一聲。上一個還沒收就做下一個的話，上一個由這裡收，它自己醒來時不准動到新的 */
  const freeze = (r, A, name) => {
    X.drop(r); loose(A); const F = A.fx, n = ACTS[name](A, {}).still; F.mute = true; A.go(name, {}); for(let t = 0; t < n; t += 20){ A.tick(20); X.step(20); } F.mute = false; if(F.last) F.sound(...F.last);
    const c = Object.assign({}, A.cur), still = {q:1, T:1500, b:{}, L:{}, R:{}}; for(const k in c){ const h = /^[lr][xyzopwrctkhf]$/.test(k) ? k[0] === "l" ? still.L : still.R : null; (h || still.b)[h ? k[1] : k] = [1, 1500].map(t => [t, h ? c[k] : c[k] - A.base[k]]); } A.set(c);
    return A.play("still", still).then(cut => { if(A.fx === F){ X.drop(r); loose(A); } if(!cut) A.set(A.base); return cut; });
  };
  /* 手指和手的大小還給原本的動作：做完、被打斷、減少動態的定格，都要走這裡 */
  const loose = A => { const ms = reduced ? 0 : 160; if(A.fingers) for(const s of ["Left", "Right"]){ A.fingers.to(s, null, 0, ms); A.fingers.swell(s, 1, ms); } };
  const play = (r, A, name, low) => { A.fx = kit(r, A, low); return reduced ? freeze(r, A, name) : A.go(name, {}).then(cut => { X.clear(r, cut); loose(A); return cut; }); };
  const others = r => { for(const t of [1, 2, 3]){ const A = who(t), B = who(r); if(t === r || !A || !B || Math.random() > .9) continue; K.later(160 + Math.random() * 320, () => A.eye(A.root.worldToLocal(B.root.localToWorld(V(0, B.headTop() - .8, 0))), .6, 1300)); } };
  function act(r, name){
    if(over || K.MJ.dealing || !NAMES.has(name)) return false;
    if(!r) return mine(name); let tries = 0;
    const ask = () => { const b = body(), g = b && b.rigs[r]; if(!g || over) return; if(!FREE.test(g.A.acting) && !NAMES.has(g.A.acting)){ if(++tries < 14) K.later(110, ask); return; } g.cut(); g.think = 0; play(r, g.A, name); others(r); }; ask(); return true;
  }

  /* ---- 自己站哪裡 ---- 自己那排牌（直拿是上面那排）背面的上緣，鏡頭從那裡擦過去 */
  const lip = () => { const h = S.hs, k = S.rows - 1, s = Math.sin(S.al), c = Math.cos(S.al), y = (.13 + .42 * s + k * S.tier) * h, z = S.mz - k * S.tz * h; return V(0, (y + 1.34 * c * h - .42 * s * h) * U, (z - 1.34 * s * h - .42 * c * h) * U); };
  let tight = 1; const size = () => (K.port ? .86 : K.short ? .92 : .84) * tight;
  function stand(x){
    const {g, a} = me, L = lip(), k = size(), th = Math.atan2(S.camera.position.y - L.y, S.camera.position.z - L.z), tilt = Math.max(0, th - SEEN), s = Math.tan(th - tilt), H = {lx:.46, lz:.30, lw:52, lp:4, lr:8, lc:.12, rx:-.46, rz:.32, rw:52, rp:4, rr:8, rc:.12, lean:2};
    /* 整個人轉過來對著鏡頭：手跟臉同一個方向，合掌、拿東西才會在臉的正前方 */
    g.scale.setScalar(k); g.rotation.set(-tilt, Math.atan2(S.camera.position.x - x, S.camera.position.z - L.z), 0, "YXZ"); a.wall = null; let low = .6;
    for(let i = 0; i < 3; i++){
      g.position.copy(V(0, low, FRONT).multiplyScalar(-k).applyQuaternion(g.quaternion)).add(V(x, L.y - .05 * Math.tan(th), L.z - .05)); g.updateMatrixWorld(true);
      a.rebase(Object.assign({}, H, {ly:low + .16, ry:low + .16}, i ? facing(g, a, S.camera) : {})); const c = on(a, {}, a.chin); low = Math.min(.66, c.y - s * (c.z - FRONT) - .04);
    }
    a.desk = low + .04; a.edge0 = .75; a.size = k; me.low = low; me.tan = s; { const h = .84 * S.hs * U / k, v = V(0, h * Math.sin(S.al), h * Math.cos(S.al)).applyQuaternion(q1.copy(g.quaternion).invert()); me.brim = v.y - s * v.z; }      /* brim＝牌頂那一條綠邊有多寬 */ me.at = g.position.clone(); me.lip = V(x, L.y - .05 * Math.tan(th), L.z - .05); me.k = k; me.x = x;
    me.least = K.port ? .02 : .5; me.drop = K.port ? 0 : (a.headTop() - low + .5) * k;
    /* 牌口（直拿不沉下去，不用）：背面那一邊開在看得到的地方，靠我這邊藏在牌後面。寬只比腰寬一點：再寬兩旁就露出一塊黑的方塊 */
    const z1 = L.z - .02, z0 = Math.max(L.z - 1.30 * k, 3.60); me.hole.position.set((x + Math.sign(x) * .03) / U, .012, (z0 + z1) / 2 / U); me.hole.userData.d = K.port ? 0 : (z1 - z0) / U; me.hole.scale.x = 1.2 * k / U;
  }
  /* 挑一個不擋東西的地方：不准蓋到吃碰的字和名牌；自己攤出來的牌、打出去的牌能避就避 */
  const rects = () => [...document.querySelectorAll(".ak button,.ak-t,.pk .t,.seat,.ta-l,.talk button,.em-go")].map(n => n.getBoundingClientRect()).filter(q => q.width);
  /* arm＝大手伸到哪一邊（1 畫面右邊、-1 左邊），一律往畫面中間伸：往外伸會蓋到手牌、別人的名牌。1.2＝手舉起來的手肘；鏡頭在上面，越高的地方在畫面上越往外，上下都看 */
  const covers = (x, arm) => { const L = lip(), k = size(), p = (dx, y, z) => K.TB.toScreen(V(x + dx * k, y, z).multiplyScalar(1 / U)), a = arm < 0 ? -1.9 : -1.2, b = arm > 0 ? 1.9 : 1.2, low = [a, b].map(d => p(d, L.y, L.z - .3).x), top = [a, b].map(d => p(d, L.y + 1.7 * k, L.z - .6).x), x0 = Math.min(low[0], top[0]), x1 = Math.max(low[1], top[1]), y0 = p(0, L.y + 2.5 * k, L.z - .9).y, y1 = p(0, L.y, L.z).y; return x0 < -12 || x1 > innerWidth + 12 || rects().some(q => q.right > x0 && q.left < x1 && q.bottom > y0 && q.top < y1); };
  const place = wide => {
    const D = K.D, own = D ? [...D.flowers[0], ...D.melds[0].flat()] : [], riv = D ? D.river[0] : [], near = (l, x, w) => l.filter(id => Math.abs(K.tile(id).p.x * U - x) < w).length;
    /* 吃碰的大牌擺出來的時候兩邊剩的地方窄：人縮小一點站進去，還是不行就不管那隻手 */
    for(const [t, arm] of wide ? [[1, 1], [.74, 1], [1, 0]] : [[1, 0], [.74, 0]]){ tight = t; let best = null, most = 1e9; (K.port ? [-1.7, 1.7, -1, 1, 0, -2.3, 2.3] : [-2.6, 2.6, -2.1, 2.1, -3.1, 3.1, -1.6, 1.6, 0, -3.4, 3.4]).forEach((x, i) => { const c = i * .4 + near(own, x, .95) * 1.5 + near(riv, x, .8) * .6; if(c < most && !covers(x, x > 0 ? -arm : arm)){ most = c; best = x; } }); if(best !== null) return best; } return null;
  };

  /* ---- 自己的進出 ---- 腰定在牌的上緣，人從那裡長出來、縮回去。電腦、橫拿的鏡頭斜斜看：邊縮邊沉到牌後面，縮一半是因為整個人沉下去會從桌子下緣露出來。
     直拿的鏡頭幾乎從正上方看，往上升本來就只是變大；手牌跟牌牆中間又只有一條縫，整顆頭沉下去會被桌面、牌牆切成一塊一塊，所以只縮不沉 */
  const rise = () => { const {g} = me, s = me.least + (1 - me.least) * up, k = me.k * s; g.scale.setScalar(k); g.position.set(0, -me.low, -FRONT).multiplyScalar(k).applyQuaternion(g.quaternion).add(me.lip); if(me.drop){ g.position.y -= me.drop * s * (1 - up); g.position.z -= .12 * (1 - up); } };
  function mine(name){
    const t = performance.now(); if(!me || t - last < COOL) return false; last = t; if(K.net) K.MJ.NET.emote(name); K.SND.unlock();
    const turn = ++run; if(!high && up < .02){ spot = place(name === "finger"); if(spot === null){ others(0); return true; } stand(spot); } high = true; rise(); me.g.visible = me.hole.visible = true; go(); others(0);
    play(0, me.a, name, me.low).then(() => { if(turn === run) sink(); }); return true;
  }
  const sink = fast => { if(!high) return; run++; high = false; if(me.a.acting) me.a.relax(); if(fast) vel = Math.min(vel, -3); go(); };
  const go = () => { if(!off) off = K.tick(frame); };
  function frame(s, ms, dt){
    const d = dt * 1000; let busy = false;
    if(me && (high || up > .001 || me.g.visible)){
      busy = true; if(reduced){ up = high ? 1 : -1; vel = 0; } const om = high ? 15 : 19, to = high ? 1 : -.04, h = d / 1000, E = Math.exp(-om * h), z = up - to, k = vel + om * z; up = to + (z + k * h) * E; vel = (vel - om * k * h) * E; if(!high && up < 0){ up = 0; vel = 0; me.g.visible = me.hole.visible = false; me.a.set(me.a.base); }
      rise(); me.hole.scale.y = Math.max(.001, me.hole.userData.d * Math.min(1, up * 3.2)); me.a.tick(d);
    }
    if(X.any()){ busy = true; if(!reduced) X.step(d); }      /* 人先動、道具再跟：倒過來會慢一格，手跟泡棉手分開 */
    if(!busy){ off(); off = null; return false; }
  }

  /* ---- 把自己載好 ---- 桌邊三位先坐，我的在後面慢慢來 */
  const lose = () => { if(!me) return; const o = me; me = null; high = false; up = vel = 0; o.a.dispose(); o.g.removeFromParent(); o.hole.removeFromParent(); o.hole.geometry.dispose(); o.hole.material.dispose(); o.hold.forEach(t => t.dispose()); ui.set(false); };
  async function come(ch){
    const turn = ++no; lose(); if(!ch) return; await K.wait(1200);
    for(let i = 0; i < 6 && turn === no; i++){
      const m = await PPL.model(ch), a = m && turn === no && !K.dead ? await actor(ch) : null; if(K.dead || turn !== no){ if(a) a.dispose(); return; }
      /* 桌邊換人的時候 people.js 只留那三位的模型，我這份的貼圖會被收走。先傳上顯示卡、自己多記一份（同一張圖顯示卡只放一次），正本收掉也還在；
         來不及、已經被收掉的，圖的寬會變成 0：重拿一次 */
      if(a && m.skin.image.width && (!m.head || m.head.image.width)){
        const hold = [m.skin, m.head].filter(Boolean).map(t => { const c = t.clone(); S.r.initTexture(c); return c; }), g = new THREE.Group(), hole = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), S.slots[0].material.clone()); hole.rotation.x = -Math.PI / 2; hole.visible = g.visible = false;
        /* 腰以下永遠在桌子裡，收起來才不會從牌的下面伸出一雙腳 */
        for(const n of ["LeftUpperLeg", "RightUpperLeg"]) a.B[n].scale.setScalar(.001);
        g.add(a.root); S.scene.add(g); S.deck.add(hole); me = {a, g, hole, hold, ch, low:.6}; shape(a); X.warm(); ui.set(!over); return;
      }
      if(a) a.dispose(); await K.wait(a ? 400 : 21000);
    }
  }
  K.on(() => { no++; lose(); });

  /* ---- 接牌局 ---- */
  const ui = bar(K, {list:EMOTES, cool:COOL, go:name => act(0, name)});
  const set = on_ => { over = !on_; ui.set(on_ && !!me); if(over){ sink(true); } };
  K.hear("seats", () => { const ch = K.seat(0).ch || ""; if(ch === want) return; want = ch; come(ch); });
  K.hear("restore", () => set(K.G && K.G.phase !== "over")); K.hear("turn", () => { if(over && K.G.phase !== "over") set(true); }); K.hear("deal take sort over settle final", () => set(false));      /* take sort：發牌發到一半才掛上來（重新整理）會先收到 restore，那時手牌還在排 */
  /* 直接換到別的牌面、視窗變了：站的地方不對了，先下去 */
  K.hear("size restore", () => sink(true));
  /* 吃碰的字出來、自己攤牌：站的地方會擋到就讓開 */
  K.hear("ask", () => K.later(30, () => { if(high && covers(me.x)) sink(true); }));
  K.hear("chi pong kong flower", e => { if(!e.seat && high) sink(true); });
  /* 自己摸牌、打牌：牌會從他身上飛過去才讓 */
  const cross = (a, b) => { const z = me.at.z, k = (z - a.z * U) / ((b.z - a.z) * U || 1e-6), x = k > 0 && k < 1 ? (a.x + (b.x - a.x) * k) * U : 99; return Math.abs(x - me.x) < 1.05 * size(); };
  K.hear("draw discard", (e, t) => { if(e.seat || !high) return; const id = e.tile === undefined ? e.id : e.tile, p = id === undefined || !K.tile(id) ? null : K.tile(id).p; if(!p || (t === "draw" ? cross(p, V(14, 0, S.mz)) : cross(p, V(0, 0, 6)))) sink(true); });

  /* ---- 連線 ---- */
  const N = K.MJ.NET; hear = e => { if(!K.net || !N.room) return; const r = N.around().findIndex(s => s.kind === "human" && s.pid === e.pid); if(r > 0) act(r, e.name); }; const h0 = hear; if(wired !== N){ wired = N; N.on("emote", e => { if(hear) hear(e); }); } K.on(() => { if(hear === h0) hear = null; });
  K.emote = {act, sink:() => sink(true), get up(){ return up; }, get me(){ return me; }, get props(){ return X.any(); }};
};
