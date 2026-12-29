/* 手指推牌出去：牌黏著手指走，放手那一刻才決定打出去還是收回來。
   以前是往上滑過 46 像素就自己打出去：滑的時候牌不動，手指還按著牌就飛了，想反悔也來不及。
   只管「牌跟著手指」這件事。什麼時候可以打、打出去之後怎麼飛，還是 game.js 和 table.js 的事 */
import { U } from "./table.js";
import { tame, thrown, speed, SLOP, mul, exp, STIFF } from "./motion.js";

export function createDrag(TB){
  let o = null; const arr = v => [v.x, v.y, v.z];
  /* 牌還是我拿著的那張嗎：這時候桌子整個重擺、或它被別的動作拿走了，就不要再跟它搶 */
  const mine = () => o && !o.t.busy && o.t.goal === o.home;
  const drop = () => { const x = o; o = null; return x; };
  /* 手指的一像素是桌上多遠：在牌現在這個深度、平行畫面的那個平面上走，牌跟手指才會一比一 */
  const plane = t => { const S = TB.debug().S, c = S.camera, m = c.matrixWorld.elements, p = c.position, d = -((t.p.x * U - p.x) * m[8] + (t.p.y * U - p.y) * m[9] + (t.p.z * U - p.z) * m[10]); return {S, k:2 * d * Math.tan(c.fov * Math.PI / 360) / S.boxH / U, r:[m[0], m[1], m[2]], u:[m[4], m[5], m[6]]}; };
  const back = (x, v) => { x.t.v = tame(v, arr(x.t.p), arr(x.home.p), 2.4 / STIFF); x.t.a = [0, 0, 0]; x.t.go(x.home, {spring:true, end:() => TB.debug().S.tiles[x.id] === x.t && x.put && x.put()}); };
  return {
    get id(){ return o ? o.id : null; }, get pid(){ return o ? o.pid : null; },
    /* 開始推。y0＝手指按下去的高度：從那裡扣掉 SLOP 算起，牌起步時不會往前跳一段 */
    start(id, e, y0){
      const S = TB.debug().S, t = S.tiles[id]; if(!t || t.busy || !t.goal) return false;
      o = Object.assign({id, t, pid:e.pointerId, home:t.goal, p0:arr(t.p), q0:[t.q.x, t.q.y, t.q.z, t.q.w], x0:e.clientX, y0:y0 - SLOP, slip:Math.max(0, y0 - SLOP - e.clientY - 24) /* 第一下就離得很遠（機器卡了一下）：先少跟一點，接下來幾下補上，不要一格跳過去 */, L:[], c0:TB.clock(), t0:performance.now(), put:null}, plane(t)); this.move(e); return true;
    },
    move(e){
      if(!o) return; if(!mine()){ o = null; return; }
      const dx = e.clientX - o.x0, dy = o.y0 - e.clientY - o.slip, up = dy < 0 ? dy * .22 : dy /* 往下拉：牌已經在牌尺上了，拉不太動 */, {t, k, r, u, p0, q0} = o; o.slip *= .75; o.L.push([e.timeStamp, e.clientX, e.clientY]); if(o.L.length > 24) o.L.shift();
      t.p.set(p0[0] + (r[0] * dx + u[0] * up) * k, p0[1] + (r[1] * dx + u[1] * up) * k, p0[2] + (r[2] * dx + u[2] * up) * k);
      /* 推出去的牌手指會壓著它往前倒一點。離牌尺越遠倒越多，倒到這裡就不再倒 */
      const a = -.30 * (1 - Math.exp(-Math.max(0, up) / 110)), q = mul(q0, exp([a, 0, 0])); t.q.set(q[0], q[1], q[2], q[3]).normalize();
      o.S.moved.add(t); o.S.dirty = Math.max(o.S.dirty, 3);
    },
    /* 放手。up＝離按下去的地方往上多遠；can＝這時候准不准打。回 true＝打出去（牌留在手指放開的地方，帶著手指的速度，接下來怎麼飛是牌桌的事） */
    end(e, up, can, put){
      if(!mine()){ o = null; return false; }
      const x = drop(), [vx, vy] = speed(x.L, e.timeStamp), go = can && thrown(up, -vy), ms = performance.now() - x.t0, rate = ms > 60 ? Math.min(4, Math.max(.5, (TB.clock() - x.c0) / ms)) : 1, k = x.k / rate /* 牌桌的時鐘可能調快了 */;
      const v = [0, 1, 2].map(i => (x.r[i] * vx - x.u[i] * vy) * k); if(!go){ x.put = put; back(x, v); return false; }
      x.t.v = v; x.t.a = [0, 0, 0]; x.t.air = Math.max(0, x.t.p.y - x.home.p.y); return true;
    },
    /* 沒有要放手，是被打斷了（來電話、時間到電腦替我打了）：收回來 */
    cancel(){ if(!mine()){ o = null; return; } back(drop(), [0, 0, 0]); }
  };
}
