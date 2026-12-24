// The rules of a launch, without any pictures. launch.js draws it, main.js talks about it.
// Pilot jobs: keep the nose in the green ring, slow down in rough air, drop the empty booster, stop in orbit, start the last burn in the green zone.
import * as P from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const RING = .17, WIDE = .36;      // radians: inside the ring, and still close enough
export const ROUGH = [5, 13.5];           // km up where the air pushes hardest
export const SLOW = [.35, .72];           // the green part of the throttle
const SPLIT = .43, ARC = .42;             // share of the fuel in the booster, half width of the burn zone (radians)

export function newFlight(engine, { help = false, level = 0 } = {}) {
  const r = P.newRocket(engine), amp = [.75, .9, 1, 1.12][Math.min(3, level)];
  r.dv = r.dv0 = engine.dv + ({ kero: 1.4, methane: 1.3, hydrogen: 1.0, solid: 1.95 }[engine.id] || 1.3); /* spare fuel, tested so every engine is equally fair */ r.thr = 1; r.aim = 1;
  const F = {
    r, engine, help, part: 'wait', stage: 1, t: 0, pt: 0, scale: 1, thr: 1, nose: { p: 0, y: 0 }, cmd: { p: 0, y: 0 }, ring: { p: 0, y: 0 }, off: 0, shake: 0, gust: 0, info: P.info(r),
    boost0: r.dv0 * SPLIT, sweep: 0, burnAt: 0, laps: 0, rough: '', score: { good: 0, all: 0, thr: 0, thrAll: 0, drop: null, stop: null, burn: null }, dry: false,
    /** fuel left in the part that is burning now, 0..1 */
    get tank() { const b = r.dv0 - F.boost0; return F.stage === 1 ? clamp((r.dv - b) / F.boost0, 0, 1) : clamp(r.dv / b, 0, 1); },
  };
  let ev = () => {}, nextGust = 5, seed = Math.random() * 60, orbitT = 0, last = 0;
  const go = (part) => { F.part = part; F.pt = 0; ev(part); };
  F.start = () => { r.on = true; r.landed = false; go('up'); };
  F.steer = (dp, dy) => { F.cmd.p = clamp(F.cmd.p + dp, F.nose.p - .5, F.nose.p + .5); F.cmd.y = clamp(F.cmd.y + dy, -.75, .75); };
  F.throttle = (v) => { if (!(engine.solid && F.stage === 1)) F.thr = clamp(v, .2, 1); };
  /** Where the burn zone is: 0 = in the middle of it, negative = not there yet. */
  F.toBurn = () => { const a = Math.atan2(r.x, r.y); let d = a - F.burnAt; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  /** The big button. What it does depends on what is needed now. */
  F.action = () => {
    if (F.part === 'drop') { const m = Math.abs(F.sweep); F.score.drop = m < .28 ? 1 : m < .62 ? .6 : .3; F.stage = 2; F.boost0 = Math.min(F.boost0, r.dv0); go('light'); return m < .28 ? 'great' : 'ok'; }
    if (F.part === 'light') { r.on = true; F.gust = .25 * (Math.random() < .5 ? -1 : 1); go('second'); return 'fire'; }
    if (F.part === 'second' && F.info.orbit) { F.score.stop = clamp(1.25 - orbitT / 4, .3, 1); r.on = false; go('coast'); return 'stop'; }
    if (F.part === 'coast') { const d = Math.abs(F.toBurn()); if (d > ARC || F.pt < 1) { ev('early'); return 'early'; } F.score.burn = d < ARC * .55 ? 1 : .6; r.on = r.dv > 0; F.thr = 1; F.cmd.y = F.nose.y = 0; F.nose.p = F.cmd.p = F.ring.p = P.bestTilt(r); F.gust = .3; go('burn'); return 'fire'; }
    if (!r.on && r.dv > 0 && (F.part === 'second' || F.part === 'up' || F.part === 'burn')) { r.on = true; return 'fire'; }
  };
  F.refuel = () => { r.dv = 3.9; r.dv0 = r.dv + F.boost0; F.dry = false; };
  F.rating = () => { const s = F.score, st = s.all ? s.good / s.all : 0, o = { steer: st > .62 ? 2 : st > .34 ? 1 : 0, thr: engine.solid ? 1 : s.thrAll && s.thr / s.thrAll > .5 ? 1 : 0, drop: s.drop === 1 ? 1 : 0, burn: s.burn === 1 ? 1 : 0 }; o.total = o.steer + o.thr + o.drop + o.burn; o.pct = st; return o; };
  F.update = (dt, cb) => {
    ev = cb; F.t += dt; F.pt += dt; const f = F.info = P.info(r);
    if (F.part === 'wait' || F.part === 'win' || F.part === 'fell') return;
    // ---------- how fast time runs ----------
    const rough = F.part === 'up' && f.alt > ROUGH[0] && f.alt < ROUGH[1]; let want = 15;
    if (F.part === 'up') want = f.alt < ROUGH[0] ? Math.min(6, 1.2 + F.t * .9) : rough ? 2.7 : Math.min(13, 3 + (f.alt - ROUGH[1]) * .4);
    else if (F.part === 'drop' || F.part === 'light') want = 2.5; else if (F.part === 'coast') want = F.pt < 1.5 ? 20 : Math.abs(F.toBurn()) < ARC * 1.05 ? 85 : 400;
    else if (!r.on) want = Math.min(260, F.scale + dt * 60);
    F.scale += (want - F.scale) * Math.min(1, dt * (F.part === 'coast' ? 5 : 2.2));
    // ---------- the green ring and the wind ----------
    const air = clamp(1 - f.alt / 60, 0, 1), k = F.t + seed, b = P.bestTilt(r); F.ring.p += (b - F.ring.p) * Math.min(1, dt * 1.6);
    const w = (F.part === 'up' ? .10 + .16 * air * clamp(f.alt / 6, 0, 1) : .17) * amp * clamp((F.t - 4) / 4, 0, 1); F.ring.y = w * (Math.sin(k * .55) + .6 * Math.sin(k * 1.13 + 2)); const lift = w * .45 * Math.sin(k * .8 + 1);
    F.goal = F.part === 'coast' || !r.on ? null : { p: F.ring.p + lift, y: F.ring.y };
    if (r.on && (nextGust -= dt) < 0) { nextGust = 4.5 + Math.random() * 3; if (F.t > 7) { F.gust = (Math.random() < .5 ? -1 : 1) * (.18 + .16 * air) * amp; ev('gust', F.gust); } }
    const push = F.gust * Math.min(1, dt * 3.2); F.cmd.y += push; F.cmd.p += push * .35; F.gust -= push;
    // ---------- pointing the nose: it is a heavy rocket, so it follows the stick a little late ----------
    if (F.goal) { const c = F.cmd, g = F.goal, h = F.help ? 2.6 : 0, near = Math.hypot(c.p - g.p, c.y - g.y) < WIDE; c.p += (g.p - c.p) * Math.min(1, dt * (h || (near ? .22 : 0))); c.y += (g.y - c.y) * Math.min(1, dt * h); }
    if (F.part === 'coast') { const pro = Math.atan2(f.vt, f.vr); F.nose.p += (pro - F.nose.p) * Math.min(1, dt * 2); F.nose.y *= Math.exp(-dt * 2); F.cmd.p = F.nose.p; F.cmd.y = F.nose.y; }
    else for (const a of ['p', 'y']) F.nose[a] += clamp((F.cmd[a] - F.nose[a]) * 4, -.9, .9) * dt;
    F.nose.p = clamp(F.nose.p, -1.2, 2.2); r.tilt = F.nose.p; F.off = F.goal ? Math.hypot(F.nose.p - F.goal.p, F.nose.y - F.goal.y) : 0;
    r.aim = Math.cos(F.nose.y) * (F.goal && F.off > WIDE ? .62 : 1);
    if (F.goal && F.t > 5) { F.score.all += dt; if (F.off < RING * 1.25) F.score.good += dt; else if (F.off < WIDE) F.score.good += dt * .4; }
    // ---------- rough air ----------
    if (rough && !F.rough) { F.rough = 'in'; ev('rough'); } if (F.rough === 'in' && f.alt >= ROUGH[1]) { F.rough = 'out'; ev('clear'); }
    if (F.help && !engine.solid && F.part === 'up') F.thr += ((rough ? .55 : 1) - F.thr) * Math.min(1, dt * 1.5);
    r.thr = engine.solid && F.stage === 1 ? 1 : F.thr; let bad = 0; if (rough) { bad = clamp((r.thr - SLOW[1]) / .28, 0, 1); if (F.pt > 0) { F.score.thrAll += dt; if (r.thr <= SLOW[1] + .01) F.score.thr += dt; } r.dv = Math.max(0, r.dv - bad * .055 * dt); }
    F.shake = (r.on ? .12 + .25 * air : 0) + (rough ? .25 + bad * .9 : 0) + Math.min(.5, Math.abs(F.gust) * 2);
    P.step(r, dt * F.scale); const n = F.info = P.info(r);
    // ---------- what happens next ----------
    F.sweep = Math.sin(F.pt * 2.5 - 1.6);
    if (F.part === 'up' && r.dv <= r.dv0 - F.boost0) { r.on = false; F.sweep = -1; go('drop'); }
    if (F.help && F.part === 'drop' && F.pt > 1.2 && Math.abs(F.sweep) < .15) F.action();
    if (F.part === 'second') { orbitT = n.orbit ? orbitT + dt : 0; if (n.orbit && !last) ev('orbitspeed'); last = n.orbit; if (orbitT > (F.help ? 2.5 : 4.5)) { F.action(); ev('autostop'); } }
    if (F.part === 'coast') { if (!F.burnAt) F.burnAt = Math.atan2(r.x, r.y) + 4.35; const d = F.toBurn(), z = Math.abs(d) < ARC; if (z !== F.inZone) { F.inZone = z; ev(z ? 'zone' : F.pt > 3 && d > 0 ? 'missed' : 'x'); if (!z && F.pt > 3) F.laps++; } if (r.dv < .4 && !F.dry) { F.dry = true; ev('dry'); } }
    if (n.escape && n.alt > 100 && (F.part === 'burn' || F.part === 'second')) { r.on = false; go('win'); return; }
    if (F.part === 'burn' && !r.on && r.dv <= 0 && !F.dry) { if (n.orbit) { F.dry = true; F.burnAt = 0; go('coast'); ev('dry'); } }
    if ((n.alt > 13 && n.vr < 0 && n.alt < 45 && !n.orbit) || (r.landed && F.t > 6) || (F.t > 12 && n.alt < 1)) go('fell');
  };
  return F;
}
export { ARC };
