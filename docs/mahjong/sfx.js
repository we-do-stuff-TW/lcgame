/* ============================================================
   聲音 — 跟牌有關的是真牌錄音（snd/，Francis 12-27 挑的「甲」），其餘當場合成
   ------------------------------------------------------------
   錄音載到之前、或載不到的時候，用下面合成的頂著，不會沒聲音。
   出處：snd/README.md。discard、slam、grab、stack、fall 大多剪自 RTB45 的 "Mahjong.wav"（CC BY 4.0，規則頁最下面有署名，不能拿掉）。
   合成的那份：麻將牌是密實的樹脂塊，相碰是「幾個共振峰很快滅掉」：四個模態＋一小撮高頻雜訊。
   每一下的音高、長短都抖一點——同一個聲音連放三次耳朵就認得出是罐頭。
   pan 左右、far 遠近（遠的悶一點、殘響多一點）由牌桌那邊照座位給。
   ============================================================ */
let ac = null, out = null, wet = null, noise = null, on = true;
const R = (a, b) => a + Math.random() * (b - a);
export function setOn(v){ on = v; if(out) out.gain.setTargetAtTime(v ? 2.3 : 0, ac.currentTime, .02); }
/* 瀏覽器規定要有一次點擊才准出聲 */
export function unlock(){ if(!ac) init(new (window.AudioContext || window.webkitAudioContext)()); if(ac.state === "suspended") ac.resume(); load(); }
export function init(ctx){
  ac = ctx; out = ac.createGain(); out.gain.value = on ? 2.3 : 0;
  const lim = ac.createDynamicsCompressor(); lim.threshold.value = -9; lim.ratio.value = 6; lim.attack.value = .002; lim.release.value = .12; out.connect(lim); lim.connect(ac.destination);
  noise = ac.createBuffer(1, ac.sampleRate, ac.sampleRate); const d = noise.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  /* 書房的殘響：短、暗（書和地毯都吸音） */
  const ir = ac.createBuffer(2, ac.sampleRate * .42 | 0, ac.sampleRate); for(let c = 0; c < 2; c++){ const x = ir.getChannelData(c); let lp = 0; for(let i = 0; i < x.length; i++){ const t = i / x.length; lp += ((Math.random() * 2 - 1) - lp) * (.5 - .38 * t); x[i] = lp * Math.pow(1 - t, 3.2); } }
  const cv = ac.createConvolver(); cv.buffer = ir; wet = ac.createGain(); wet.gain.value = .5; wet.connect(cv); cv.connect(out);
}
function bus(o, g){
  const a = ac.createGain(); a.gain.value = g * (o.gain === undefined ? 1 : o.gain) * (1 - (o.far || 0) * .45); let n = a;
  const lp = ac.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 13000 - (o.far || 0) * 9500; n.connect(lp); n = lp;
  if(ac.createStereoPanner){ const p = ac.createStereoPanner(); p.pan.value = o.pan || 0; n.connect(p); n = p; }
  n.connect(out); const w = ac.createGain(); w.gain.value = .22 + (o.far || 0) * .5; n.connect(w); w.connect(wet); return a;
}
function hiss(dst, t, dur, f, q, g, type){ const s = ac.createBufferSource(); s.buffer = noise; const b = ac.createBiquadFilter(); b.type = type || "bandpass"; b.frequency.value = f; b.Q.value = q; const e = ac.createGain(); e.gain.setValueAtTime(g, t); e.gain.exponentialRampToValueAtTime(.0004, t + dur); s.connect(b); b.connect(e); e.connect(dst); s.start(t, Math.random() * .8, dur + .02); }
function tone(dst, t, f, dur, g, f2, type){ const s = ac.createOscillator(); s.type = type || "sine"; s.frequency.setValueAtTime(f, t); if(f2) s.frequency.exponentialRampToValueAtTime(f2, t + dur); const e = ac.createGain(); e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(g, t + .0012); e.gain.exponentialRampToValueAtTime(.0003, t + dur); s.connect(e); e.connect(dst); s.start(t); s.stop(t + dur + .02); }
/* 牌碰牌：四個模態。size 大＝低一點、長一點 */
function tile(dst, t, g, pitch, ring){
  const p = pitch * R(.94, 1.07), k = ring || 1;
  tone(dst, t, 1480 * p, .034 * k, .30 * g); tone(dst, t, 2690 * p, .026 * k, .34 * g); tone(dst, t, 4180 * p, .018 * k, .22 * g); tone(dst, t, 6350 * p, .011 * k, .12 * g);
  hiss(dst, t, .007, 5200 * p, .7, .85 * g);
}
/* 隔著絨布敲到木頭：悶悶的一聲 */
const thump = (dst, t, g, f) => { tone(dst, t, f || 168, .085, .62 * g, (f || 168) * .55); hiss(dst, t, .022, 620, .8, .5 * g); };
const pluck = (dst, t, f, g, d) => { tone(dst, t, f, d, .34 * g, 0, "triangle"); tone(dst, t, f * 2.003, d * .55, .13 * g); tone(dst, t, f * 3.01, d * .3, .07 * g); hiss(dst, t, .006, 3200, 1, .3 * g); };
const go = fn => o => { if(!ac || !on || ac.state !== "running" && !ac.startRendering) return; fn(o || {}, ac.currentTime + .004); };
/* ---- 真牌錄音 ---- 每個動作幾個輪流，不連兩次一樣；左右照座位，遠的悶一點。整組都到了才換過去 */
const FILES = {discard:6, slam:1, grab:4, stack:4, fall:4, shuffle:1}, clips = {}, last = {}; let busy = false, tries = 0;
async function load(){
  if(busy || tries > 2 || Object.keys(FILES).every(k => clips[k])) return; busy = true; tries++; const c = ac;
  await Promise.all(Object.keys(FILES).filter(k => !clips[k]).map(async k => { try{
    clips[k] = await Promise.all(Array.from({length:FILES[k]}, async (_, i) => { const a = await fetch(new URL(`./snd/${k}-${i + 1}.mp3`, import.meta.url)); if(!a.ok) throw new Error(a.status); const b = await c.decodeAudioData(await a.arrayBuffer());
      /* mp3 前面都有一小段空的，每家瀏覽器剪得不一樣：從真的有聲音的地方開始放，不然牌落地了聲音才到 */
      const d = b.getChannelData(0); let m = 0, at = 0; for(const v of d) m = Math.max(m, Math.abs(v)); while(at < d.length && Math.abs(d[at]) < m * .06) at++; return {b, at:Math.max(0, at / b.sampleRate - .002)}; }));
  }catch(e){ /* 這一組照舊用合成的；下次碰畫面再試，最多三次 */ } })); busy = false;
}
/* syn＝載到之前頂著的那個；len＝只放前面這幾秒，尾巴收掉 */
const real = (k, g, syn, len) => o => {
  const l = clips[k]; if(!l) return syn(o); if(!ac || !on || ac.state !== "running") return; o = o || {}; let i = Math.random() * l.length | 0; if(l.length > 1 && i === last[k]) i = (i + 1) % l.length; last[k] = i;
  const s = ac.createBufferSource(), a = ac.createGain(), f = ac.createBiquadFilter(), t = ac.currentTime, far = o.far || 0, v = g / 2.3 /* out 那一關會再乘 2.3 */ * (o.gain === undefined ? 1 : o.gain) * (1 - far * .4);
  s.buffer = l[i].b; s.playbackRate.value = l.length > 1 ? R(.98, 1.02) : R(.94, 1.06); f.type = "lowpass"; f.frequency.value = 16000 - far * 9000; a.gain.value = v; if(len){ a.gain.setValueAtTime(v, t + len * .6); a.gain.linearRampToValueAtTime(0, t + len); }
  s.connect(a); a.connect(f); let n = f; if(ac.createStereoPanner){ const p = ac.createStereoPanner(); p.pan.value = o.pan || 0; n.connect(p); n = p; } n.connect(out); s.start(t, l[i].at); if(len) s.stop(t + len);
};
export const sfx = {
  /* 打出來：先拍到布上、牌身響一下，邊角再彈一小下 */
  discard:go((o, t) => { const b = bus(o, .62); thump(b, t, .9); tile(b, t + .001, .95, .92, 1.25); tile(b, t + R(.038, .055), .26, 1.12); }),
  slam:go((o, t) => { const b = bus(o, .85); thump(b, t, 1.25, 140); tile(b, t, 1.2, .82, 1.6); tile(b, t + .045, .4, 1.05); tile(b, t + .082, .18, 1.2); }),
  place:go((o, t) => { const b = bus(o, .42); thump(b, t, .5, 190); tile(b, t, .6, 1.0); tile(b, t + R(.02, .04), .3, 1.1); }),
  clack:go((o, t) => { const b = bus(o, .5); tile(b, t, .9, 1.06, 1.1); tile(b, t + .016, .55, .98); tile(b, t + .034, .4, 1.14); }),
  grab:go((o, t) => { const b = bus(o, .26); tile(b, t, .6, 1.18); tile(b, t + R(.015, .03), .4, 1.3); }),
  stand:go((o, t) => { const b = bus(o, .30); tile(b, t, .7, 1.02); thump(b, t, .25, 230); }),
  fall:go((o, t) => { const b = bus(o, .34); tile(b, t, .8, R(.95, 1.2)); thump(b, t, .35, 210); }),
  hover:go((o, t) => { const b = bus(o, .05); tile(b, t, .5, 1.5, .6); }),
  sort:go((o, t) => { const b = bus(o, .20); for(let i = 0; i < 15; i++) tile(b, t + .05 + i * .026 + R(0, .02), R(.3, .8), R(1, 1.3)); }),
  die:go((o, t) => { const b = bus(o, .20); tone(b, t, 2100 * R(.9, 1.15), .022, .5); tone(b, t, 3900 * R(.9, 1.15), .014, .34); hiss(b, t, .006, 6800, .8, .7); tone(b, t, 640, .05, .16); }),
  tumble:go((o, t) => { const b = bus(Object.assign({}, o, {pan:R(-.4, .4)}), .24); tile(b, t, R(.4, .9), R(.75, 1.25)); tile(b, t + R(.02, .06), R(.2, .5), R(.8, 1.3)); }),
  /* 桌子肚子裡洗牌：一百多下，悶的 */
  shuffle:go((o, t) => { const b = bus({far:.95, gain:1}, .30); for(let i = 0; i < 110; i++){ const x = i / 110; tile(b, t + x * 1.15 + R(0, .02), R(.12, .6) * Math.sin(Math.PI * Math.min(1, x * 1.1 + .06)), R(.55, 1.05)); } hum(b, t, 1.2, .3); }),
  rise:go((o, t) => { const b = bus({far:.5}, .5); hum(b, t, .66, .5); }),
  lift:go((o, t) => { const b = bus({far:.3}, .4); hum(b, t, .36, .45); }),
  seat:go((o, t) => { const b = bus(o, .5); thump(b, t, .9, 104); for(let i = 0; i < 9; i++) tile(b, t + R(0, .045), R(.1, .3), R(.8, 1.1)); }),
  puck:go((o, t) => { const b = bus(o, .45); thump(b, t, .8, 150); tone(b, t, 980, .05, .3); }),
  call:go((o, t) => { const b = bus(o, .34); tone(b, t, 520, .09, .4, 470); tone(b, t, 1330, .05, .2); hiss(b, t, .012, 1800, 1, .4); }),
  /* 胡：五聲音階一路撥上去，最後留一個泛音 */
  win:go((o, t) => { const b = bus({far:0, pan:(o.pan || 0) * .5}, .5); [294, 370, 440, 587, 740, 880].forEach((f, i) => pluck(b, t + .05 + i * .062, f, .75 - i * .04, .9 + i * .12)); pluck(b, t + .50, 1175, .5, 1.9); }),
  tick:go((o, t) => { const b = bus(o, .28); pluck(b, t, [440, 494, 587, 659, 740, 880, 988, 1175][Math.min(7, o.i || 0)], .6, .5); }),
  sum:go((o, t) => { const b = bus(o, .4); pluck(b, t, 294, .7, 1.2); pluck(b, t + .012, 440, .6, 1.2); pluck(b, t + .024, 587, .6, 1.4); }),
  draw:go((o, t) => { const b = bus(o, .32); pluck(b, t, 370, .6, .8); pluck(b, t + .16, 294, .6, 1.1); }),
  tap:go((o, t) => { const b = bus(o, .12); tone(b, t, 1200, .02, .4); hiss(b, t, .006, 3000, 1, .4); }),
  /* ---- 表情動作 ---- 人聲用鋸齒波過兩個共振峰，聽得出是人在出聲就好，不學真人 */
  gasp:go((o, t) => air(bus(o, .30), t, .26, 900, 2600, .5)),
  /* 兩隻手掌拍在桌上：桌子肚子響一聲，全桌的牌跟著跳起來再落下 */
  bang:go((o, t) => { const b = bus(o, 1); thump(b, t, 1.5, 96); thump(b, t + .016, 1.2, 128); hiss(b, t, .05, 1500, .6, 1.1); tone(b, t, 210, .14, .4, 120); for(let i = 0; i < 22; i++) tile(b, t + .05 + Math.pow(Math.random(), 1.5) * .34, R(.10, .45), R(.8, 1.2)); }),
  rummage:go((o, t) => { const b = bus(o, .34); for(let i = 0; i < 6; i++){ air(b, t + i * .045 + R(0, .015), .05, R(700, 1600), R(1200, 2600), R(.3, .6)); } tile(b, t + .10, .3, .9); tile(b, t + .19, .25, 1.1); }),
  pop:go((o, t) => { const b = bus(o, .5); tone(b, t, 260, .075, .8, 1050); hiss(b, t + .012, .012, 2400, 1, .5); }),
  whoosh:go((o, t) => air(bus(o, .34), t, .22, 500, 1900, .6)),
  /* 泡棉互相磨：嘰 */
  squeak:go((o, t) => { const b = bus(o, .14); say(b, t, .07, 820 * R(.95, 1.05), 1260, 1900, 3200, .9); say(b, t + .085, .06, 1180, 900, 1900, 3200, .7); }),
  /* 劃火柴，點著 */
  strike:go((o, t) => { const b = bus(o, .34); air(b, t, .11, 3200, 5200, .7); hiss(b, t + .10, .30, 1500, .6, .5); }),
  /* 銅磬 */
  bell:go((o, t) => { const b = bus(o, .26); [[1, 1.5, .5], [2.02, 1.0, .26], [2.76, .8, .22], [4.1, .45, .12], [5.43, .3, .08]].forEach(([k, d, g]) => tone(b, t, 742 * k, d, g)); hiss(b, t, .008, 4200, 1, .4); }),
  sob:go((o, t) => { const b = bus(o, .42); [0, .30, .62, .92, 1.24].forEach((d, i) => { say(b, t + d, .24, 330 - i * 14, 225 - i * 10, 760, 1180, .8, 9); }); }),
  sniff:go((o, t) => { const b = bus(o, .26); air(b, t, .14, 1500, 3000, .6); air(b, t + .24, .18, 1600, 3300, .5); }),
  haha:go((o, t) => { const b = bus(o, .5); [.04, .31, .56, .79, 1.0].forEach((d, i) => { hiss(b, t + d - .02, .05, 1400, .7, .28); say(b, t + d, .17, 262 - i * 8, 196 - i * 6, 820, 1240, 1); }); }),
  /* 吸氣是震的，吐氣是哨音 */
  snore:go((o, t) => { const b = bus(o, .40); for(let i = 0; i < 11; i++) say(b, t + i * .032, .034, 74 + i * 2, 70, 380, 900, .35 + i * .06); air(b, t, .36, 260, 620, .5); tone(b, t + .46, 880, .24, .05, 640); }),
  /* 額頭撞桌子：空心的 */
  bonk:go((o, t) => { const b = bus(o, .8); tone(b, t, 330, .11, .9, 215, "triangle"); thump(b, t, 1.2, 150); for(let i = 0; i < 7; i++) tile(b, t + .04 + R(0, .16), R(.08, .25), R(.9, 1.2)); }),
  mwah:go((o, t) => { const b = bus(o, .46); say(b, t, .12, 240, 300, 320, 900, .5); tone(b, t + .12, 620, .05, .6, 1700); hiss(b, t + .125, .03, 2600, 1.2, .7); say(b, t + .15, .2, 330, 230, 760, 1200, .5); }),
  /* 一張一張往外撥 */
  cash:go((o, t) => { const b = bus(o, .22); for(let i = 0; i < 11; i++){ const x = t + i * .15; air(b, x, .05, 2200, 4600, .6); hiss(b, x + .05, .02, 5200, .8, .5); hiss(b, x + .085, .014, 3600, 1, .3); } })
};
/* 音量照他挑的時候聽的那一份 */
for(const [n, k, g, len] of [["discard", "discard", 1.5], ["slam", "slam", 1.35], ["grab", "grab", .36], ["stand", "stack", .28], ["place", "stack", .6], ["clack", "stack", .8], ["fall", "fall", .36], ["tumble", "fall", .25], ["sort", "fall", .3], ["shuffle", "shuffle", .55, 1.7]]) sfx[n] = real(k, g, sfx[n], len);
/* 一口氣：從小到大再收，f1 掃到 f2 */
function air(dst, t, dur, f1, f2, g){ const s = ac.createBufferSource(); s.buffer = noise; const f = ac.createBiquadFilter(); f.type = "bandpass"; f.Q.value = 1.1; f.frequency.setValueAtTime(f1, t); f.frequency.exponentialRampToValueAtTime(f2, t + dur); const e = ac.createGain(); e.gain.setValueAtTime(.0004, t); e.gain.exponentialRampToValueAtTime(g, t + dur * .7); e.gain.exponentialRampToValueAtTime(.0004, t + dur); s.connect(f); f.connect(e); e.connect(dst); s.start(t, Math.random() * .5, dur + .02); }
/* 出一聲：音高 f1 滑到 f2，嘴形是 a、b 兩個共振峰；wob＝抖（哭） */
function say(dst, t, dur, f1, f2, a, b, g, wob){
  const s = ac.createOscillator(), e = ac.createGain(); s.type = "sawtooth"; s.frequency.setValueAtTime(f1, t); s.frequency.exponentialRampToValueAtTime(f2, t + dur); e.gain.setValueAtTime(.0004, t); e.gain.exponentialRampToValueAtTime(g, t + Math.min(.03, dur * .3)); e.gain.exponentialRampToValueAtTime(.0006, t + dur);
  if(wob){ const w = ac.createOscillator(), d = ac.createGain(); w.frequency.value = wob; d.gain.value = f1 * .05; w.connect(d); d.connect(s.frequency); w.start(t); w.stop(t + dur + .02); }
  for(const [f, q, k] of [[a, 5, 1], [b, 7, .7], [2700, 6, .22]]){ const p = ac.createBiquadFilter(); p.type = "bandpass"; p.frequency.value = f; p.Q.value = q; const m = ac.createGain(); m.gain.value = k; s.connect(p); p.connect(m); m.connect(e); } e.connect(dst); s.start(t); s.stop(t + dur + .02);
}
function hum(dst, t, dur, g){ const s = ac.createBufferSource(); s.buffer = noise; s.loop = true; const f = ac.createBiquadFilter(); f.type = "lowpass"; f.frequency.setValueAtTime(110, t); f.frequency.linearRampToValueAtTime(260, t + dur * .6); f.frequency.linearRampToValueAtTime(140, t + dur); const e = ac.createGain(); e.gain.setValueAtTime(.0001, t); e.gain.linearRampToValueAtTime(g * 2.2, t + dur * .25); e.gain.linearRampToValueAtTime(.0001, t + dur); s.connect(f); f.connect(e); e.connect(dst); s.start(t); s.stop(t + dur + .02); tone(dst, t, 58, dur, g * .5, 74); }
