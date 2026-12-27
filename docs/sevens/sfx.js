/* 紙牌的聲音，全部當場合成。紙＝一撮高頻雜訊，頭快尾短。
   每一下的音高、長短都抖一點，同一個聲音連放才不像罐頭。 */
let ac = null, nb = null, out = null, loud = true; const R = (a, b) => a + Math.random() * (b - a);
export function unlock(){ try{ if(!ac){ ac = new (window.AudioContext || window.webkitAudioContext)(); out = ac.createGain(); out.gain.value = loud ? 1.1 : 0; out.connect(ac.destination); nb = ac.createBuffer(1, ac.sampleRate * .5 | 0, ac.sampleRate); const d = nb.getChannelData(0); for(let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; } if(ac.state !== "running") ac.resume(); }catch(e){ /* 沒有聲音照樣能玩 */ } }
export function setOn(v){ loud = v; if(out) out.gain.setTargetAtTime(v ? 1.1 : 0, ac.currentTime, .02); }
const on = f => (...a) => { if(ac && ac.state === "running") f(ac.currentTime + .004, ...a); };
function hiss(t, dur, f0, f1, g, q = .8){ const s = ac.createBufferSource(), b = ac.createBiquadFilter(), e = ac.createGain(); s.buffer = nb; s.loop = true; b.type = "bandpass"; b.Q.value = q; const k = R(.9, 1.12); b.frequency.setValueAtTime(f0 * k, t); b.frequency.exponentialRampToValueAtTime(f1 * k, t + dur); e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(g, t + Math.min(.012, dur * .25)); e.gain.exponentialRampToValueAtTime(.0001, t + dur); s.connect(b); b.connect(e); e.connect(out); s.start(t, Math.random() * .3); s.stop(t + dur + .02); }
function tone(t, f, dur, g, f1, type = "sine"){ const o = ac.createOscillator(), e = ac.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if(f1) o.frequency.exponentialRampToValueAtTime(f1, t + dur); e.gain.setValueAtTime(.0001, t); e.gain.exponentialRampToValueAtTime(g, t + .005); e.gain.exponentialRampToValueAtTime(.0001, t + dur); o.connect(e); e.connect(out); o.start(t); o.stop(t + dur + .02); }
export const snd = {
  deal:on(t => hiss(t, .06, 5200, 2600, .10)), lift:on(t => hiss(t, .05, 3400, 5200, .07)), slide:on(t => hiss(t, .20, 2600, 1500, .15, .6)), under:on(t => hiss(t, .22, 1700, 900, .16, .6)), flip:on(t => { hiss(t, .035, 4200, 6200, .12); hiss(t + .045, .04, 2600, 1500, .12); }),
  gather:on(t => { for(let i = 0; i < 6; i++) hiss(t + i * .042, .06, 3600 - i * 200, 1800, .08); }),
  run:on((t, i) => { const f = [294, 330, 370, 440, 494, 587, 659][i >> 1] || 587; tone(t, f, .5, .10, 0, "triangle"); tone(t, f * 2, .25, .04); }), win:on(t => [294, 440, 587, 740].forEach((f, i) => { tone(t + i * .07, f, .9, .12, 0, "triangle"); tone(t + i * .07, f * 2, .4, .04); }))
};
