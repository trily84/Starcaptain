// Real gravity, in kilometers and seconds. Earth sits at (0,0) and the pad is at the top (0,R).
export const MU = 398600.44, R = 6371, V_ESC = 11.186, V_ORB = 7.8;
export const MPH = 2236.94; // km/s -> miles per hour

export function newRocket(engine) {
  return { x: 0, y: R, vx: 0, vy: 0, tilt: 0, on: false, dv: engine.dv, dv0: engine.dv, acc: engine.acc / 1000, t: 0, landed: true };
}
export function info(s) {
  const r = Math.hypot(s.x, s.y), v = Math.hypot(s.vx, s.vy);
  const ux = s.x / r, uy = s.y / r;          // "up"
  const vr = s.vx * ux + s.vy * uy;          // speed going up
  const vt = s.vx * uy - s.vy * ux;          // speed going sideways (to the right)
  const E = v * v / 2 - MU / r, h = r * vt;
  const ecc = Math.sqrt(Math.max(0, 1 + 2 * E * h * h / (MU * MU)));
  const peri = h * h / MU / (1 + ecc);       // lowest point of the path
  return { r, v, vr, vt, E, h, ecc, alt: r - R, periAlt: peri - R, ux, uy, escape: E >= 0,
    orbit: E < 0 && peri - R > 90, vesc: Math.sqrt(2 * MU / r) };
}
/** tilt = angle from straight up, in radians. Positive leans toward the right (east). */
export function step(s, dt) {
  const n = Math.max(1, Math.ceil(dt / 0.5)), h = dt / n;
  for (let i = 0; i < n; i++) {
    const r = Math.hypot(s.x, s.y), ux = s.x / r, uy = s.y / r, g = MU / (r * r);
    let ax = -ux * g, ay = -uy * g;
    if (s.on && s.dv > 0) {
      const c = Math.cos(s.tilt), k = Math.sin(s.tilt);
      const thr = s.acc * (s.thr ?? 1), push = thr * (s.aim ?? 1); // thr: throttle, aim: how much of the push goes the right way
      ax += (ux * c + uy * k) * push; ay += (uy * c - ux * k) * push;
      s.dv = Math.max(0, s.dv - thr * h); if (!s.dv) s.on = false;
    }
    s.vx += ax * h; s.vy += ay * h; s.x += s.vx * h; s.y += s.vy * h; s.t += h;
    if (Math.hypot(s.x, s.y) < R) {
      const q = R / Math.hypot(s.x, s.y); s.x *= q; s.y *= q;
      if (s.t < 5) { s.vx = s.vy = 0; } else { s.landed = true; return; }
    } else s.landed = false;
  }
}
/** Where the green arrow should point: up first, then lean over to go sideways. */
export function bestTilt(s) {
  const f = info(s);
  if (f.alt < 9) return 0;
  const g = MU / (f.r * f.r), want = f.alt < 170 ? 1.0 : f.alt < 260 ? 0.35 : 0.05;
  let c = (g - f.vt * f.vt / f.r + 0.012 * (want - f.vr)) / s.acc;
  c = Math.max(-0.1, Math.min(1, c));
  const free = Math.acos(c), limit = Math.min(1.65, (f.alt - 9) / 55); // lean over gently at first
  return Math.min(free, Math.max(0.12, limit));
}
export const HIGH = 1.3, PARK = 1.2; // in Earth sizes: the engine stops before the orbit gets higher than HIGH, and a waiting rocket never flies higher than PARK
/** The highest point of the path, in Earth sizes. */
export const top = (f) => (f.escape ? Infinity : -MU / (2 * f.E) * (1 + f.ecc) / R);
/** Waiting in orbit: the ship's computer keeps the orbit small and round, so the rocket always comes back to the same place after one lap. */
export function hold(s, dt, real) {
  let r = Math.hypot(s.x, s.y); const a = Math.atan2(s.x, s.y), f = info(s), goal = Math.min(Math.max(r, R * 1.03), R * PARK);
  r += (goal - r) * Math.min(1, real * 1.4); const round = Math.sqrt(MU / r), vt = f.vt + (round - f.vt) * Math.min(1, real * 7), vr = f.vr * Math.max(0, 1 - real * 7), b = a + vt / r * dt, c = Math.cos(b), k = Math.sin(b);
  s.x = k * r; s.y = c * r; s.vx = k * vr + c * vt; s.vy = c * vr - k * vt; s.t += dt; s.landed = false;
}
/** Points of the path the rocket would follow if the engine stopped now. */
export function predict(s, max = 260) {
  const q = { ...s, on: false }, pts = [[q.x, q.y]]; const f = info(s);
  const T = f.E < 0 ? 2 * Math.PI * Math.sqrt((-MU / (2 * f.E)) ** 3 / MU) : 60000;
  let end = f.escape ? 'escape' : f.orbit ? 'orbit' : 'fall', turned = 0, a0 = Math.atan2(q.y, q.x);
  for (let i = 0; i < max; i++) {
    const r = Math.hypot(q.x, q.y);
    let dt = Math.max(4, 0.045 * Math.sqrt(r ** 3 / MU)); if (end === 'fall') dt = Math.min(dt, Math.max(4, T / 200));
    const n = 4, h = dt / n;
    for (let j = 0; j < n; j++) { // leapfrog
      let rr = Math.hypot(q.x, q.y), g = MU / rr ** 3;
      q.vx -= q.x * g * h / 2; q.vy -= q.y * g * h / 2; q.x += q.vx * h; q.y += q.vy * h;
      rr = Math.hypot(q.x, q.y); g = MU / rr ** 3; q.vx -= q.x * g * h / 2; q.vy -= q.y * g * h / 2;
    }
    pts.push([q.x, q.y]);
    const rr = Math.hypot(q.x, q.y); if (rr < R) break; if (rr > R * 14) break;
    const a = Math.atan2(q.y, q.x); let d = a - a0; if (d > Math.PI) d -= 2 * Math.PI; if (d < -Math.PI) d += 2 * Math.PI; turned += d; a0 = a;
    if (Math.abs(turned) > 2 * Math.PI) break;
  }
  return { pts, end };
}
