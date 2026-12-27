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
function tone(f, d = .15, type = 'sine', v = .25, when = 0, to) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime + when, o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(f, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + d); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + .01); g.gain.exponentialRampToValueAtTime(.001, t + d); o.connect(g).connect(master); o.start(t); o.stop(t + d + .02); }
function burst(d, f0, f1, v) { if (!ctx || ctx.state !== 'running') return; const t = ctx.currentTime, s = ctx.createBufferSource(), f = ctx.createBiquadFilter(), g = ctx.createGain(); s.buffer = noiseBuf(d); f.type = 'lowpass'; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(f1, t + d); g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(.001, t + d); s.connect(f).connect(g).connect(master); s.start(t); }
export const sfx = {
  click: () => tone(620, .07, 'triangle', .16), pick: () => { tone(520, .1, 'triangle', .18); tone(780, .14, 'triangle', .16, .07); }, beep: () => tone(880, .18, 'square', .07),
  coin: () => { const n = performance.now(); sfx.k = n - (sfx.at || 0) < 900 ? Math.min(8, (sfx.k || 0) + 1) : 0; sfx.at = n; tone(660 * 2 ** ([0, 2, 4, 7, 9, 12, 14, 16, 19][sfx.k] / 12), .22, 'sine', .2); }, // catching stars in a row plays a little tune
  star: () => { tone(880, .15, 'sine', .22); tone(1320, .3, 'sine', .2, .08); }, bump: () => { burst(.35, 900, 90, .6); tone(120, .25, 'sine', .4, 0, 50); }, boom: () => { burst(3.2, 1800, 40, 1); tone(70, 2.4, 'sine', .6, 0, 25); },
  // switches of the launch panels
  flip: () => { burst(.05, 5200, 1400, .5); tone(1500, .03, 'square', .07); tone(190, .07, 'triangle', .3, .015); }, thunk: () => { burst(.16, 1500, 140, .8); tone(95, .22, 'sine', .5, .02, 48); }, hiss: () => burst(1.5, 6500, 2400, .16),
  hum: () => { tone(55, 1.3, 'sawtooth', .10, 0, 165); tone(110, 1.3, 'triangle', .16, 0, 330); }, radio: () => { burst(.3, 3200, 2200, .22); tone(1250, .09, 'square', .05, .32); tone(1250, .09, 'square', .05, .46); }, boot: () => [392, 523, 659, 1047].forEach((f, i) => tone(f, .12, 'square', .05, i * .09)), motor: () => { tone(120, 1.8, 'sawtooth', .07, 0, 150); burst(1.8, 700, 420, .25); }, nope: () => tone(180, .16, 'triangle', .2),
  gust: () => burst(1.7, 260, 1500, .35),
  win: () => [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, .5, 'triangle', .2, i * .12)), warp: () => { tone(80, 1.6, 'sawtooth', .1, 0, 700); burst(1.6, 300, 4000, .2); }, splash: () => { burst(.5, 700, 60, 1); tone(85, .5, 'sine', .55, 0, 32); burst(2.6, 5200, 350, .55); setTimeout(() => burst(2.2, 3600, 500, .22), 700); }, wave: () => { burst(2.8, 520, 1500, .10); }, sad: () => { tone(440, .3, 'triangle', .18); tone(349, .5, 'triangle', .18, .25); } };
