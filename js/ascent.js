// The rules of a launch, without any pictures. launch.js draws it, main.js talks about it.
// Pilot jobs: power up, fly through the green rings, lean into the wind, slow down in rough air, drop the empty booster,
// go around old satellites, stop in orbit, catch gold stars there, and start the last burn in the green zone.
// Everything that comes toward the rocket is on its way for 3 to 5 seconds, so a kid has time to see it and to steer.
import * as P from './physics.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const RING = .17, WIDE = .36;      // radians: inside the ring, and still close enough
export const ROUGH = [5, 13.5];           // km up where the air pushes hardest
export const SLOW = [.35, .72];           // the green part of the throttle
const SPLIT = .43, ARC = .42;             // share of the fuel in the booster, half width of the burn zone (radians)

export function newFlight(engine, { help = false, level = 0 } = {}) {
  const r = P.newRocket(engine), amp = [.75, .9, 1, 1.12][Math.min(3, level)];
  r.dv = r.dv0 = engine.dv + ({ kero: 1.4, methane: 1.3, hydrogen: 1.0, solid: 2.15 }[engine.id] || 1.3); /* spare fuel, tested so every engine is equally fair */ r.thr = 1; r.aim = 1;
  const F = {
    r, engine, help, part: 'wait', stage: 1, t: 0, pt: 0, scale: 1, thr: 1, nose: { p: 0, y: 0 }, cmd: { p: 0, y: 0 }, ring: { p: 0, y: 0 }, off: 0, shake: 0, gust: 0, info: P.info(r),
    boost0: r.dv0 * SPLIT, gate: null, next: null, junk: null, passed: null, warn: null, power: 0, hoops: 0, gold: 0, sweep: 0, burnAt: 0, fills: 0, laps: 0, rough: '', score: { good: 0, all: 0, thr: 0, thrAll: 0, drop: null, stop: null, burn: null }, dry: false,
    /** fuel left in the part that is burning now, 0..1 */
    get tank() { const b = r.dv0 - F.boost0; return F.stage === 1 ? clamp((r.dv - b) / F.boost0, 0, 1) : clamp(r.dv / b, 0, 1); },
  };
  r.dv = r.dv0 += engine.solid ? 1.4 : .6; // a little more for the second part, for pilots who are still learning
  let ev = () => {}, nextGust = 3.5, side = Math.random() < .5 ? -1 : 1, nth = 0, orbitT = 0, last = 0, fall = 0;
  const go = (part) => { F.part = part; F.pt = 0; F.goal = F.gate = F.next = F.junk = F.warn = null; nth = 0; ev(part); };
  // ---------- the rings: p and y say how far from straight ahead, T is the time until the rocket is there ----------
  const LIFE = [4.6, 4.4, 4.1, 3.8][Math.min(3, level)];
  const make = () => {
    const n = nth++, w = F.part === 'burn' ? .07 : F.part === 'up' && F.rough === 'in' ? .13 : F.part === 'up' ? .2 + .07 * Math.random() : .24; side = -side;
    const g = { p: n ? (Math.random() - .5) * .12 : 0, y: n || F.part === 'second' ? side * w * amp : 0, L: F.part === 'burn' ? 2.3 : F.part === 'coast' ? 3.3 : F.part === 'second' ? 3.6 : LIFE, gold: F.part === 'coast' }; g.T = g.L; return g;
  };
  /** Moves the rings closer, and says what happened when one goes by. */
  const rings = (dt, turnsLeft) => {
    const from = F.part === 'up' ? 5.2 : F.part === 'coast' ? 1.2 : .1; if (F.pt < from) return;
    if (!F.gate) { const g = F.next || make(); F.next = null; if (g.gold && g.L + .5 > turnsLeft) return; F.gate = g; if (!g.gold) F.next = make(); if (F.part === 'second' && nth < 5) { F.junk = { p: 0, y: nth < 4 ? 0 : -g.y, T: g.T - .5, L: g.T - .5 }; if (nth < 4) ev('junk'); } }
    const g = F.gate; g.T -= dt; if (F.junk && (F.junk.T -= dt) < 0) { const j = F.junk; F.junk = null; if (!F.help && Math.hypot(F.nose.p - F.ring.p - j.p, F.nose.y - j.y) < .11) { F.shake = 1; ev('bonk'); } else ev('dodge'); }
    if (g.T > 0) return; const d = Math.hypot(F.nose.p - F.ring.p - g.p, F.nose.y - g.y), hit = d < RING * 1.25; F.passed = { ...g, hit, t: 0 }; F.gate = null;
    if (g.gold) { if (hit) { F.gold++; ev('gold'); } return; } F.score.all++; F.score.good += hit ? 1 : d < WIDE ? .4 : 0; if (hit) F.hoops++; ev(hit ? 'hoop' : 'nohoop');
  };
  F.start = (power = 0) => { F.power = power; r.on = true; r.landed = false; go('up'); };
  F.steer = (dp, dy) => { if (F.warn) F.warn.lean -= dy * F.warn.s; F.cmd.p = clamp(F.cmd.p + dp, F.nose.p - .5, F.nose.p + .5); F.cmd.y = clamp(F.cmd.y + dy, -.75, .75); };
  F.throttle = (v) => { if (!(engine.solid && F.stage === 1)) F.thr = clamp(v, .2, 1); };
  /** Where the burn zone is: 0 = in the middle of it, negative = not there yet. */
  F.toBurn = () => { const a = Math.atan2(r.x, r.y); let d = a - F.burnAt; while (d > Math.PI) d -= 2 * Math.PI; while (d < -Math.PI) d += 2 * Math.PI; return d; };
  /** The big button. What it does depends on what is needed now. */
  F.action = () => {
    if (F.part === 'drop') { const m = Math.abs(F.sweep); F.score.drop = m < .28 ? 1 : m < .62 ? .6 : .3; F.stage = 2; F.boost0 = Math.min(F.boost0, r.dv0); go('light'); return m < .28 ? 'great' : 'ok'; }
    if (F.part === 'light') { r.on = true; go('second'); return 'fire'; }
    if (F.part === 'second' && F.info.orbit) { F.score.stop = clamp(1.25 - orbitT / 4, .3, 1); r.on = false; go('coast'); return 'stop'; }
    if (F.part === 'coast') { const d = Math.abs(F.toBurn()); if (d > ARC || F.pt < 1) { ev('early'); return 'early'; } F.score.burn = d < ARC * .55 ? 1 : .6; r.on = r.dv > 0; F.thr = 1; F.cmd.y = F.nose.y = 0; F.nose.p = F.cmd.p = F.ring.p = Math.atan2(F.info.vt, F.info.vr); go('burn'); return 'fire'; }
    if (!r.on && r.dv > 0 && (F.part === 'second' || F.part === 'up' || F.part === 'burn')) { r.on = true; return 'fire'; }
  };
  F.refuel = () => { r.dv = 3.9 + 1.3 * F.fills++; /* more each time, so everybody gets there */ r.dv0 = r.dv + F.boost0; F.dry = false; };
  F.rating = () => { const s = F.score, st = s.all ? s.good / s.all : 0, o = { steer: st > .62 ? 2 : st > .34 ? 1 : 0, thr: engine.solid ? 1 : s.thrAll && s.thr / s.thrAll > .5 ? 1 : 0, drop: s.drop === 1 ? 1 : 0, burn: s.burn === 1 ? 1 : 0 }; o.total = o.steer + o.thr + o.drop + o.burn; o.pct = st; return o; };
  F.update = (dt, cb) => {
    ev = cb; F.t += dt; F.pt += dt; const f = F.info = P.info(r);
    if (F.part === 'wait' || F.part === 'win' || F.part === 'fell') return;
    // ---------- how fast time runs ----------
    const rough = F.part === 'up' && f.alt > ROUGH[0] && f.alt < ROUGH[1]; let want = 15;
    if (F.part === 'up') want = f.alt < ROUGH[0] ? Math.min(6, 1.2 + F.t * .9) : rough ? 2.7 : Math.min(15.5, 3 + (f.alt - ROUGH[1]) * .45);
    else if (F.part === 'drop' || F.part === 'light') want = 2.5; else if (F.part === 'coast') want = F.pt < 1.5 ? 20 : Math.abs(F.toBurn()) < ARC * 1.05 ? 85 : 400;
    else if (!r.on) want = Math.min(260, F.scale + dt * 160);
    F.scale += (want - F.scale) * Math.min(1, dt * (F.part === 'coast' ? 5 : 2.2));
    // ---------- the green ring and the wind ----------
    const air = clamp(1 - f.alt / 60, 0, 1), b = F.part === 'coast' || F.part === 'burn' ? Math.atan2(f.vt, f.vr) : P.bestTilt(r); F.ring.p += (b - F.ring.p) * Math.min(1, dt * 1.6);
    if (F.passed) F.passed.t += dt; const turn = Math.sqrt(P.MU / f.r ** 3) * 400;
    if ((r.on && F.part !== 'drop' && F.part !== 'light') || F.part === 'coast') rings(dt, F.part === 'coast' ? (F.burnAt ? (-F.toBurn() - ARC) / turn : 9) : 99); else F.gate = F.next = F.junk = null;
    F.goal = F.gate ? { p: F.ring.p + F.gate.p, y: F.gate.y } : null;
    // wind only blows where there is air. It is announced first, so there is time to lean into it.
    if (F.warn) { const w = F.warn; if ((w.t -= dt) < 0) { const brave = w.lean > .07; F.gust = w.s * (.13 + .13 * air) * amp * (F.help ? .3 : brave ? .55 : 1); F.warn = null; nextGust = 4.5 + Math.random() * 2; ev(brave ? 'leaned' : 'gust'); } }
    else if (F.part === 'up' && F.pt > 7 && f.alt < 45 && (nextGust -= dt) < 0) { F.warn = { s: Math.random() < .5 ? -1 : 1, t: 2.1, lean: 0 }; ev(F.warn.s > 0 ? 'windL' : 'windR'); }
    const push = F.gust * Math.min(1, dt * 1.8); F.cmd.y += push; F.cmd.p += push * .35; F.gust -= push;
    // ---------- pointing the nose: it is a heavy rocket, so it follows the stick a little late ----------
    if (F.goal) { const c = F.cmd, g = F.goal, h = F.help ? 2.6 : 0, near = Math.hypot(c.p - g.p, c.y - g.y) < WIDE; c.p += (g.p - c.p) * Math.min(1, dt * (h || (near ? .3 : 0))); c.y += (g.y - c.y) * Math.min(1, dt * h); }
    if (F.part === 'coast' && !F.goal) { const c = F.cmd, k = Math.min(1, dt * 2); c.p += (F.ring.p - c.p) * k; c.y -= c.y * k; } // nothing to catch: look straight ahead again
    for (const a of ['p', 'y']) F.nose[a] += clamp((F.cmd[a] - F.nose[a]) * 4, -.9, .9) * dt;
    F.nose.p = clamp(F.nose.p, -1.2, 2.2); r.tilt = F.nose.p; F.off = F.goal ? Math.hypot(F.nose.p - F.goal.p, F.nose.y - F.goal.y) : 0;
    r.aim = Math.cos(F.nose.y) * (F.goal && F.off > WIDE + .12 ? .62 : 1);
    // ---------- rough air ----------
    if (rough && !F.rough) { F.rough = 'in'; ev('rough'); } if (F.rough === 'in' && f.alt >= ROUGH[1]) { F.rough = 'out'; ev('clear'); }
    if (F.help && !engine.solid && F.part === 'up') F.thr += ((rough ? .55 : 1) - F.thr) * Math.min(1, dt * 1.5);
    r.thr = engine.solid && F.stage === 1 ? 1 : F.thr; let bad = 0; if (rough) { bad = clamp((r.thr - SLOW[1]) / .28, 0, 1); if (F.pt > 0) { F.score.thrAll += dt; if (r.thr <= SLOW[1] + .01) F.score.thr += dt; } r.dv = Math.max(0, r.dv - bad * .055 * dt); }
    F.shake = (r.on ? .12 + .25 * air : 0) + (rough ? .25 + bad * .9 : 0) + Math.min(.5, Math.abs(F.gust) * 2);
    if (F.part === 'coast') P.hold(r, dt * F.scale, dt); else P.step(r, dt * F.scale); const n = F.info = P.info(r);
    // ---------- what happens next ----------
    F.sweep = Math.sin(F.pt * 1.9 - 1.6);
    if (F.part === 'up' && r.dv <= r.dv0 - F.boost0) { r.on = false; F.sweep = -1; go('drop'); }
    if (F.help && F.part === 'drop' && F.pt > 1.2 && Math.abs(F.sweep) < .15) F.action();
    if (F.part === 'second') { orbitT = n.orbit ? orbitT + dt : 0; if (n.orbit && !last) ev('orbitspeed'); last = n.orbit; if (orbitT > (F.help ? 2.5 : 4.5) || (n.orbit && P.top(n) > P.HIGH && orbitT > .8)) { F.action(); ev('autostop'); } }
    if (F.part === 'coast') { if (!F.burnAt) F.burnAt = Math.atan2(r.x, r.y) + 4.35; const d = F.toBurn(), z = Math.abs(d) < ARC; if (z !== F.inZone) { F.inZone = z; ev(z ? 'zone' : F.pt > 3 && d > 0 ? 'missed' : 'x'); if (!z && F.pt > 3) F.laps++; } if (F.help && F.laps && Math.abs(d) < ARC * .4) { F.action(); return; } /* the helper does it on the second lap */ if (r.dv < .4 && !F.dry) { F.dry = true; ev('dry'); } }
    if (n.escape && n.alt > 100 && (F.part === 'burn' || F.part === 'second')) { r.on = false; go('win'); return; }
    // out of fuel in the last burn: back to the small round orbit, get fuel there, and try again
    if (F.part === 'burn' && !r.on && r.dv <= 0) { F.burnAt = 0; F.inZone = undefined; go('coast'); F.dry = true; ev('dry'); }
    // out of fuel before there was an orbit: it falls back. Nobody has to wait until a very long fall is over.
    if (F.part === 'second' && !r.on && r.dv <= 0 && !n.orbit && !n.escape && (fall += dt) > 7) { go('fell'); return; }
    if ((n.alt > 13 && n.vr < 0 && n.alt < 45 && !n.orbit) || (r.landed && F.t > 6) || (F.t > 12 && n.alt < 1)) go('fell');
  };
  return F;
}
export { ARC };
