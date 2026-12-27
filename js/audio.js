// Narrator voice (recorded lines, packed per place in voice/<place>.json as base64 MP3) and sound effects made in the browser.
import { allLines } from './data.js';
const lines = allLines(), el = new Audio(); el.preload = 'auto';
let playMusic = null, ctx, master, rum, rumG, rumF, musicG, unlocked = false, current = null, done = null, token = 0;
export let muted = false;
const packs = {}, raw = {}, urls = {};
/** The sound of one line, unpacked the first time it is spoken. */
const urlOf = (k) => { if (!urls[k] && raw[k]) { const s = atob(raw[k]), b = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) b[i] = s.charCodeAt(i); urls[k] = URL.createObjectURL(new Blob([b], { type: 'audio/mpeg' })); delete raw[k]; } return urls[k]; };
const packOf = (key) => { const m = /^[ptfv]_([a-z0-9]+)/.exec(key); return m && lines['t_' + m[1]] ? m[1] : 'core'; };
export function load(name) { return packs[name] ||= fetch(`voice/${name}.json`).then((r) => { if (!r.ok) throw new Error(r.status); return r.json(); }).then((o) => { Object.assign(raw, o); }).catch((e) => { delete packs[name]; throw e; }); }
const SILENT = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';

export function unlock() {
  if (!unlocked) { unlocked = true; try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    if (!current) { el.src = SILENT; el.play().catch(() => { unlocked = false; }); } }
  if (!ctx) { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : .8; master.connect(ctx.destination); setupRumble(); setupMusic(); ctx.onstatechange = started; } catch {} }
  if (ctx && ctx.state !== 'running' && !muted) wakeUp(); else started();
}
/** With the sound off or the game out of sight, the sound machine sleeps completely. */
let asleep = false, napT = 0;
function rest() { clearTimeout(napT); napT = setTimeout(() => { if (ctx && (muted || document.hidden) && ctx.state === 'running') { asleep = true; ctx.suspend().catch(() => {}); } }, 400); }
function wakeUp() { clearTimeout(napT); if (!ctx || muted || document.hidden) return; if (ctx.state === 'running') { asleep = false; return; } const was = live; ctx.resume().then(() => { asleep = false; started(); if (was && playMusic) playMusic(true); }, () => {}); }
document.addEventListener('visibilitychange', () => (document.hidden ? rest() : wakeUp()));
/** Browsers keep a page silent until the first tap. The moment sound is allowed, start the music and tell the screen. */
let live = false, liveAt = -1e9;
function started() { const on = !!ctx && (ctx.state === 'running' || asleep); if (on && muted) rest(); if (on === live) return; live = on; if (on) { liveAt = performance.now(); if (playMusic) playMusic(true); } dispatchEvent(new CustomEvent('audio', { detail: on })); }
export const isLive = () => live;
export const justStarted = () => performance.now() - liveAt < 900;
/** Try right away: some browsers allow it for a page you visit often. */
export function tryStart() { try { ctx = new (window.AudioContext || window.webkitAudioContext)(); master = ctx.createGain(); master.gain.value = muted ? 0 : .8; master.connect(ctx.destination); setupRumble(); setupMusic(); ctx.onstatechange = started; started(); } catch { ctx = null; } }
for (const e of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) addEventListener(e, unlock, true); // touch screens only allow sound when the finger lifts
export function setMuted(m) { muted = m; el.muted = m; if (master) master.gain.value = m ? 0 : .8; if (m) { stop(); rest(); } else wakeUp(); }

/** Speak one recorded line. If the file is missing, use the device's own voice. */
export function say(key, { onend } = {}) {
  stop(); const my = ++token; current = key; done = onend || null; duck(true); if (muted) { setTimeout(() => finish(my), 1200); return; }
  const fall = () => { if (my !== token) return; const t = lines[key]; if (!t || !window.speechSynthesis) return finish(my); try { const u = new SpeechSynthesisUtterance(t); u.lang = 'en-US'; u.rate = .92; u.onend = u.onerror = () => finish(my); speechSynthesis.speak(u); } catch { finish(my); } };
  el.onended = () => finish(my); el.onerror = fall; const go = () => { if (my !== token) return; if (!urlOf(key)) return fall(); el.src = urls[key]; const p = el.play(); if (p) p.catch((e) => { if (my === token && e.name === 'NotAllowedError') finish(my); }); }; if (urlOf(key)) go(); else load(packOf(key)).then(go, fall);
  dispatchEvent(new CustomEvent('voice', { detail: key }));
}
function finish(my) { if (my !== token) return; const d = done; current = done = null; duck(false); dispatchEvent(new CustomEvent('voice', { detail: null })); if (d) d(); }
export function stop() { token++; if (current) { current = done = null; el.onended = el.onerror = null; el.pause(); try { speechSynthesis.cancel(); } catch {} dispatchEvent(new CustomEvent('voice', { detail: null })); } duck(false); }
export const speaking = () => current;
let level = 0; function duck(on) { if (rumG) rumG.gain.setTargetAtTime(level * (on ? .3 : 1), ctx.currentTime, .15); if (musicG) musicG.gain.setTargetAtTime(on ? .025 : .06, ctx.currentTime, .3); }

function noiseBuf(sec, brown) { const b = ctx.createBuffer(1, ctx.sampleRate * sec, ctx.sampleRate), d = b.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; if (brown) { l = (l + .02 * w) / 1.02; d[i] = l * 3.5; } else d[i] = w; } return b; }
let rumB, rumT = 0;
function rumOn() { clearTimeout(rumT); if (rum) return; rum = ctx.createBufferSource(); rum.buffer = (rumB ||= noiseBuf(3, true)); rum.loop = true; rum.connect(rumF); rum.start(); }
function rumOff() { clearTimeout(rumT); rumT = setTimeout(() => { if (rum) { rum.stop(); rum.disconnect(); rum = null; } }, 1200); }
function setupRumble() { rumF = ctx.createBiquadFilter(); rumF.type = 'lowpass'; rumF.frequency.value = 420; rumG = ctx.createGain(); rumG.gain.value = 0; rumF.connect(rumG).connect(master); if (level > 0) rumOn(); }
export function rumble(v, freq = 420) { level = v; if (!rumG) return; if (v > 0) rumOn(); else rumOff(); rumG.gain.setTargetAtTime(v * (current ? .3 : 1), ctx.currentTime, .12); rumF.frequency.setTargetAtTime(freq, ctx.currentTime, .2); }
function setupMusic() { // slow, quiet space chords
  musicG = ctx.createGain(); musicG.gain.value = .06; const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 900; musicG.connect(f).connect(master);
  const chords = [[130.8, 196, 261.6, 329.6, 493.9], [110, 164.8, 220, 329.6, 392], [87.3, 174.6, 261.6, 349.2, 440], [98, 146.8, 246.9, 293.7, 440]]; let i = 0;
  let timer; const play = (first) => { clearTimeout(timer); timer = setTimeout(play, 8000); if (ctx.state === 'running' && !document.hidden && !muted) { const t = ctx.currentTime, fade = first === true ? .7 : 3; for (const n of chords[i % 4]) for (const d of [-3, 3]) { const o = ctx.createOscillator(), g = ctx.createGain(); o.type = 'triangle'; o.frequency.value = n; o.detune.value = d; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.22, t + fade); g.gain.linearRampToValueAtTime(0, t + 9.5); o.connect(g).connect(musicG); o.start(t); o.stop(t + 9.6); } i++; } };
  playMusic = play; }
let loud = 1; // makes one panel sound louder or softer as a whole
function tone(f, d = .15, type = 'sine', v = .25, when = 0, to) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * loud, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(master); o.start(t); o.stop(t + d + .02); }
function burst(d, f0, f1, v) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(d); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f).connect(g).connect(master); s.start(t); }
export const sfx = {
  click: () => tone(620, .07, 'triangle', .16), pick: () => { tone(520, .1, 'triangle', .18); tone(780, .14, 'triangle', .16, .07); }, beep: () => tone(880, .18, 'square', .07),
  coin: () => { const n = performance.now(); sfx.k = n - (sfx.at || 0) < 900 ? Math.min(8, (sfx.k || 0) + 1) : 0; sfx.at = n; tone(660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][sfx.k] / 12), .22, 'sine', .2); }, // catching stars in a row plays a little tune
  star: () => { tone(880, .15, 'sine', .22); tone(1320, .3, 'sine', .2, .08); }, bump: () => { burst(.35, 900, 90, .6); tone(120, .25, 'sine', .4, 0, 50); }, boom: () => { burst(3.2, 1800, 40, 1); tone(70, 2.4, 'sine', .6, 0, 25); },
  gust: () => burst(1.7, 260, 1500, .35),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .5, 'triangle', .2, i * .12)), warp: () => { tone(80, 1.6, 'sawtooth', .1, 0, 700); burst(1.6, 300, 4000, .2); }, splash: () => { burst(.5, 700, 60, 1); tone(85, .5, 'sine', .55, 0, 32); burst(2.6, 5200, 350, .55); setTimeout(() => burst(2.2, 3600, 500, .22), 700); }, wave: () => { burst(2.8, 520, 1500, .10); }, sad: () => { tone(440, .3, 'triangle', .18); tone(349, .5, 'triangle', .18, .25); } };

// ---------- the launch panels: every switch has its own sound, built from short bits of noise and tones ----------
let hiss = null; const vary = (n, k = .07) => n * (1 - k + Math.random() * 2 * k), ok = () => ctx && ctx.state === 'running';
/** A bit of noise around one pitch: a click, a hiss, a fan. rise: how long it takes to get loud. */
function hit(when, d, f, q, v, to = f, rise = .002) { if (!ok()) return; hiss ||= noiseBuf(2); const t = ctx.currentTime + when, s = ctx.createBufferSource(), b = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = hiss; s.loop = true; b.type = 'bandpass'; b.Q.value = q; b.frequency.setValueAtTime(f, t); b.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(.0001, t); g.gain.exponentialRampToValueAtTime(v * loud, t + rise); g.gain.exponentialRampToValueAtTime(.0001, t + d); s.connect(b).connect(g).connect(master); s.start(t, Math.random()); s.stop(t + d + .02); }
/** A tone that swells and fades, like a motor that starts and stops. */
function motor(when, d, f, to, v, type = 'sawtooth', cut = 900) { if (!ok()) return; const t = ctx.currentTime + when, o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); o.frequency.exponentialRampToValueAtTime(to, t + d * .7); l.type = 'lowpass'; l.frequency.value = cut; g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v * loud, t + d * .3); g.gain.setValueAtTime(v * loud, t + d * .7); g.gain.linearRampToValueAtTime(0, t + d); o.connect(l).connect(g).connect(master); o.start(t); o.stop(t + d + .02); }
/** Struck metal: a few tones that do not fit together, as in a real plate or bell. */
const metal = (when, f, d, v) => [1, 2.32, 3.87, 5.1].forEach((k, i) => tone(f * k, d / (1 + i * .6), 'sine', v / (1 + i), when));
const snap = (w = 0, k = 1, v = 1) => { const p = vary(k); hit(w, .022, 3400 * p, 2.5, 1.1 * v); hit(w + .013, .035, 1900 * p, 3, .9 * v); tone(230 * p, .06, 'triangle', .22 * v, w + .008, 120); };
export const panel = {
  toggle: () => snap(), press: () => { hit(0, .04, 900, 1.5, 1); tone(150, .07, 'sine', .3, 0, 90); hit(.09, .025, 2300, 3, .5); }, cover: () => { motor(0, .22, 620, 1050, .05, 'triangle', 3000); hit(.02, .18, 2600, 9, .35, 3900, .05); snap(.21, 1.35, .7); },
  nope: () => { hit(0, .03, 700, 2, .7); tone(165, .11, 'square', .06, .03); tone(131, .16, 'square', .06, .17); },
  battery: () => { hit(.03, .12, 420, 1.2, 1.4, 160); tone(150, .28, 'sine', .4, .03, 75); motor(.12, 1.5, 48, 120, .13, 'sawtooth', 420); motor(.2, 1.4, 200, 800, .035, 'sine', 3000); [0, 1, 2].forEach((i) => tone(990, .07, 'square', .035, .75 + i * .13)); },
  lights: () => [0, .11, .17, .34].forEach((w, i) => { tone(vary(3100, .1), .09, 'sine', .07, w); hit(w, .02, 5200, 4, .5); motor(w, i === 3 ? .7 : .07, 120, 121, .07, 'square', 1500); }),
  air: () => { hit(0, 1.9, 320, .8, .42, 1500, .9); motor(0, 1.9, 70, 235, .06, 'triangle', 1200); hit(.05, .3, 5200, 1, .25, 3000, .03); },
  radio: () => { hit(0, .34, 2400, .7, .35, 3300, .02); tone(700, .3, 'sine', .04, .04, 2300); tone(2525, .16, 'sine', .07, .36); /* far away voices, too scratchy to understand */ let w = .58; for (let i = 0; i < 7; i++) { const d = .05 + Math.random() * .09, f = vary(135, .2); motor(w, d + .04, f, f * vary(1, .15), .16, 'sawtooth', vary(1500, .4)); hit(w, d, vary(1700, .3), 3, .16); w += d + .025; } hit(.55, w - .5, 2700, 1, .07, 2700, .05); tone(2475, .16, 'sine', .07, w + .08); },
  hatch: () => { motor(0, .55, 95, 62, .10, 'sawtooth', 700); hit(0, .5, 850, 7, .3, 420, .2); hit(.55, .22, 260, 1, 2, 110); tone(135, .5, 'sine', .38, .55, 68); metal(.56, 187, .9, .10); [0, 1, 2].forEach((i) => snap(.86 + i * .12, .62, .7)); hit(1.24, .6, 4800, .8, .28, 2300, .04); },
  computer: () => { for (let i = 0; i < 9; i++) tone([660, 880, 1175, 990, 1480][Math.random() * 5 | 0], .035, 'square', .035, i * .055); hit(0, .5, 1400, 6, .10, 1900, .05); [523, 784, 1047].forEach((f, i) => tone(f, .4, 'triangle', .14, .56 + i * .09)); },
  power: () => { for (let i = 0; i < 6; i++) snap(i * .055, .8 + i * .06, .5); hit(.4, .1, 380, 1.2, 1.3, 170); tone(160, .25, 'sine', .36, .4, 80); motor(.42, 1.3, 90, 360, .09, 'sawtooth', 900); },
  arms: () => { [0, 1, 2].forEach((i) => tone(1180, .16, 'square', .04, .05 + i * .42)); motor(.05, 1.7, 88, 128, .12, 'sawtooth', 620); hit(.05, 1.7, 640, 2.5, .28, 900, .25); hit(1.72, .2, 300, 1, 1.5, 130); tone(140, .35, 'sine', .36, 1.72, 70); metal(1.73, 240, .6, .06); },
  eng1: () => engine(1), eng2: () => engine(1.28),
  /** The teams: every GO sounds a little higher than the one before. */
  go: (n) => { panel.press(); const f = 523 * 2 ** ([0, 2, 4, 7][n] / 12); tone(f, .16, 'triangle', .2, .07); tone(f * 1.5, .34, 'triangle', .2, .19); tone(f * 3, .3, 'sine', .05, .19); },
  full: () => { hit(0, .5, 3800, .8, .4, 1500, .02); hit(.02, .09, 420, 1.2, 1.2, 200); metal(.12, 880, .9, .16); metal(.36, 1175, 1.1, .16); }, mark: (n) => { hit(0, .018, 2600, 4, .5); tone(440 + n * 55, .06, 'sine', .08); },
  door: () => { hit(0, .5, 500, .9, .5, 2200, .22); hit(.46, .09, 330, 1.2, 1, 160); tone(150, .16, 'sine', .25, .46, 80); }, beeps: () => { const f = [1320, 1568, 1175, 1760][Math.random() * 4 | 0], n = 1 + (Math.random() * 3 | 0); for (let i = 0; i < n; i++) tone(f, .05, 'sine', .035, i * .11); },
};
for (const [k, v] of Object.entries({ toggle: 2, press: 1.4, cover: 2, nope: 2, lights: 2, air: 2.2, radio: 1.9, computer: 1.9, eng1: 2.1, eng2: 2.1, mark: 1.8, beeps: 1.5 })) { const f = panel[k]; panel[k] = (...a) => { const was = loud; loud = v; f(...a); loud = was; }; }
function engine(k) { for (let i = 0; i < 6; i++) hit(.02 + i * .07, .018, 4600 * k, 5, .8); motor(.3, 1.6, 60 * k, 210 * k, .12, 'sawtooth', 700); motor(.35, 1.6, 310 * k, 1500 * k, .035, 'sine', 4000); hit(.42, 1.4, 300 * k, .9, .5, 900 * k, .5); }
/** The fuel pump: it runs as long as the button is held, and sounds higher as the tank fills up. */
let pu = null;
export function pump(on, fuel = 0) {
  if (on && !pu && ok()) { const t = ctx.currentTime, o = ctx.createOscillator(), l = ctx.createBiquadFilter(), g = ctx.createGain(), n = ctx.createBufferSource(), b = ctx.createBiquadFilter(), w = ctx.createOscillator(), wg = ctx.createGain(), h = ctx.createGain(); hiss ||= noiseBuf(2);
    o.type = 'sawtooth'; l.type = 'lowpass'; l.frequency.value = 520; n.buffer = hiss; n.loop = true; b.type = 'bandpass'; b.Q.value = 5; w.frequency.value = 7; wg.gain.value = 260; h.gain.value = .75; w.connect(wg).connect(b.frequency); o.connect(l).connect(g); n.connect(b).connect(h).connect(g); g.connect(master); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.2, t + .18); for (const q of [o, n, w]) q.start(t); pu = { o, n, w, b, g }; panel.press(); }
  if (!pu) return; const t = ctx.currentTime; if (on) { pu.o.frequency.setTargetAtTime(58 + 70 * fuel, t, .08); pu.b.frequency.setTargetAtTime(420 + 900 * fuel, t, .08); pu.w.frequency.setTargetAtTime(6 + 8 * fuel, t, .1); return; }
  const { o, n, w, g } = pu; pu = null; o.frequency.cancelScheduledValues(t); o.frequency.setTargetAtTime(28, t, .16); g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, .11); for (const q of [o, n, w]) q.stop(t + .8); n.onended = () => g.disconnect();
}
