// Launch: a pad scene, then a real-gravity climb around the Earth.
import { THREE, renderer, envMap, dayEnv, spaceEnv, tex, starfield, atmosphere, glow, points, softTex, canvasTex, size, rand } from './core.js';
import { buildShip, flame, flameCols } from './ships.js';
import { buildPad } from './pad.js';
import * as P from './physics.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const RED = '#ff5b4a', YEL = '#ffd23c', GRN = '#4be08a';
export const zone = (f) => (f.escape ? 'escape' : f.orbit ? 'orbit' : 'fall');

/** cb: {hud(state), event(name)} */
export function launchStage(cfg, engine, cb) {
  const ship = buildShip(cfg), rocket = P.newRocket(engine), camera = new THREE.PerspectiveCamera(46, 1, .1, 30000);
  // ---------- pad ----------
  const pad = new THREE.Scene(), site = buildPad(pad); pad.add(ship); ship.position.y = .5;
  const plume = flame(flameCols(cfg, engine), cfg.ship === 'steel' ? .95 : .72, 15, .55); plume.position.y = .35; ship.add(plume); if (engine.solid) for (const s of [-1, 1]) { const b = flame(flameCols(cfg, engine), .46, 13, .55); b.position.set(s * (ship.userData.R + .56), .4, cfg.ship === 'plane' ? -.75 : 0); ship.add(b); (plume.twins ||= []).push(b); }
  const burn = (p, t, k) => { ship.userData.fire(p, t); for (const f of [plume, ...(plume.twins || [])]) f.userData.set(p * k, t); };
  const cm = new THREE.SpriteMaterial({ map: tex('img/puff.png'), transparent: true, depthWrite: false });
  // ---------- space ----------
  const sc = new THREE.Scene(); sc.environment = spaceEnv(); sc.environmentIntensity = 1; sc.add(starfield(4000, 2200)); const K = 1 / 100, ER = P.R * K;
  const sl = new THREE.DirectionalLight('#fff', 3.2); sl.position.set(50, 60, 90); sc.add(sl, new THREE.AmbientLight('#7f97c0', .5));
  const earth = new THREE.Group(), em = new THREE.Mesh(new THREE.SphereGeometry(ER, 128, 96), new THREE.MeshStandardMaterial({ map: tex('earth'), roughness: .85, envMapIntensity: .1 })), ec = new THREE.Mesh(new THREE.SphereGeometry(ER * 1.004, 96, 64), new THREE.MeshStandardMaterial({ alphaMap: tex('earthclouds', false), transparent: true, depthWrite: false, roughness: 1, envMapIntensity: .2 })); earth.add(em, ec); earth.rotation.set(.9, -.55, 0); sc.add(earth, atmosphere(ER, '#6db8ff', 1.022, 2));
  const pathG = new THREE.BufferGeometry(), pathA = new Float32Array(300 * 3); pathG.setAttribute('position', new THREE.BufferAttribute(pathA, 3)); const pathM = new THREE.LineDashedMaterial({ color: YEL, dashSize: 1.2, gapSize: .8 }), path = new THREE.Line(pathG, pathM); path.frustumCulled = false; sc.add(path);
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 90); dots.frustumCulled = false; sc.add(dots);
  const ar = new THREE.Group(), as = new THREE.Shape([[-.16, .3], [.16, .3], [.16, 1.6], [.42, 1.6], [0, 2.25], [-.42, 1.6], [-.16, 1.6]].map((q) => new THREE.Vector2(...q))); const am = new THREE.MeshBasicMaterial({ color: GRN, transparent: true, opacity: .9, side: THREE.DoubleSide, depthTest: false, toneMapped: false }), arrow = new THREE.Mesh(new THREE.ShapeGeometry(as), am); arrow.renderOrder = 5; ar.add(arrow); sc.add(ar);
  const holder = new THREE.Group(), blip = glow('#ffffff', 1, .0); sc.add(holder, blip);
  // ---------- splashdown ----------
  let splash = null; const makeSplash = () => { const s = new THREE.Scene(); s.environment = dayEnv(); s.background = new THREE.Color('#8cc8f2'); s.environmentIntensity = .7; s.fog = new THREE.Fog('#bfe0f5', 60, 420); s.add(new THREE.HemisphereLight('#dff0ff', '#2a5f8a', 1.6)); const l = new THREE.DirectionalLight('#fff4dc', 2.6); l.position.set(20, 40, 40); s.add(l); const w = new THREE.Mesh(new THREE.PlaneGeometry(900, 900, 90, 90), new THREE.MeshStandardMaterial({ color: '#1f6fa8', roughness: .25, metalness: .1, flatShading: true })); w.rotation.x = -Math.PI / 2; s.add(w); for (let i = 0; i < 26; i++) { const c = new THREE.Sprite(cm); const r = rand(i + 3); c.position.set((r() - .5) * 340, 26 + r() * 70, -90 - r() * 160); c.scale.set(60 + r() * 50, 24 + r() * 20, 1); s.add(c); }
    const cap = new THREE.Group(), pts = [[.001, 0], [1.5, .15], [1.72, .5], [.62, 2.4], [.001, 2.5]].map((q) => new THREE.Vector2(...q)); cap.add(new THREE.Mesh(new THREE.LatheGeometry(pts, 40), new THREE.MeshStandardMaterial({ color: '#e8ebee', metalness: .3, roughness: .4 }))); const b = new THREE.Mesh(new THREE.CylinderGeometry(1.55, 1.68, .26, 40), new THREE.MeshStandardMaterial({ color: cfg.trim, roughness: .5 })); b.position.y = .72; cap.add(b); const ch = new THREE.Group(); const ct = canvasTex(512, 64, (g) => { for (let i = 0; i < 16; i++) { g.fillStyle = i % 2 ? '#ffffff' : '#ff6a1a'; g.fillRect(i * 32, 0, 32, 64); } }); for (let i = 0; i < 3; i++) { const a = i * 2.094 + .5, c = new THREE.Mesh(new THREE.SphereGeometry(3.4, 40, 16, 0, 6.2832, 0, 1.35), new THREE.MeshStandardMaterial({ map: ct, side: THREE.DoubleSide, roughness: .9 })); c.position.set(Math.cos(a) * 3.2, 10.5, Math.sin(a) * 3.2); c.rotation.set(Math.sin(a) * .28, 0, -Math.cos(a) * .28); ch.add(c); const lp = []; for (let k = 0; k < 10; k++) { const q = k * .6283; lp.push(new THREE.Vector3(0, 2.4, 0), new THREE.Vector3(c.position.x + Math.cos(q) * 3.2, 11.1, c.position.z + Math.sin(q) * 3.2)); } ch.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp), new THREE.LineBasicMaterial({ color: '#f4f4f4', transparent: true, opacity: .7 }))); } cap.add(ch); s.add(cap); return { s, w, cap, ch, t: 0, base: w.geometry.attributes.position.array.slice() }; };

  let phase = 'pad', t0 = 0, scale = 0, view = 11, count = -1, steer = 0, help = false, orbitLap = 0, zoomOut = 0, winT = 0, flash = 0, space = false, tilted = 0, lastZone = 'fall', pTimer = 0, coast = 0, dead = false, pred = null, shake = 0, spins = 0, fx = { x: 0 };
  const m4 = new THREE.Matrix4(), c0 = new THREE.Color();
  const api = { scene: pad, camera, rocket, get phase() { return phase; }, get help() { return help; }, set help(v) { help = v; }, steer(v) { steer = v; },
    startCount() { if (phase === 'pad' && count < 0) { count = 6.01; } },
    toggle() { if (phase === 'pad') return api.startCount(); if (phase === 'fly' || phase === 'orbit') { if (engine.solid && rocket.on) return; if (rocket.dv > 0) { rocket.on = !rocket.on; if (rocket.on) { phase = 'fly'; orbitLap = 0; zoomOut = Math.min(zoomOut, 1); } } } },
    refuel() { rocket.dv = rocket.dv0 * .5; rocket.dv0 = rocket.dv; }, 
    info: () => P.info(rocket), best: () => P.bestTilt(rocket),
    update(dt, t) {
      if (dead) return; flash = Math.max(0, flash - dt * 1.1); const f0 = P.info(rocket);
      if (count > 0 && phase === 'pad') { const a = Math.ceil(count - 1); count -= dt; const b = Math.ceil(count - 1); if (b !== a && b >= 0) cb.event('n' + b); if (count < 3.2) site.emit(count < 1.8 ? 3 : 1, 'trench'); if (count <= 1) { count = 0; phase = 'fly'; rocket.on = true; rocket.landed = false; t0 = t; cb.event('liftoff'); } }
      if (phase === 'fly' || phase === 'orbit') {
        const best = P.bestTilt(rocket);
        if (steer) rocket.tilt += steer * dt * 1.0; if (rocket.on) { const d = best - rocket.tilt; if (help && !steer) rocket.tilt += d * Math.min(1, dt * 1.8); else if (!steer && Math.abs(d) < .3) rocket.tilt += d * Math.min(1, dt * .8); } rocket.tilt = Math.max(-1.9, Math.min(1.9, rocket.tilt)); tilted = Math.max(tilted, Math.abs(rocket.tilt));
        const z0 = zone(f0); coast = rocket.on ? 0 : coast + dt;
        let want; if (!space) want = Math.min(6, 1.2 + (t - t0) * .9); else if (rocket.on) want = 15; else if (z0 === 'fall') want = Math.min(130, 15 + coast * 22); else if (z0 === 'orbit') want = coast < 1.2 ? 15 : 520; else want = 60;
        scale += (want - scale) * Math.min(1, dt * 2.2); P.step(rocket, dt * scale);
        const f = P.info(rocket), z = zone(f); f.zone = z;
        if (!space && f.alt > 13) { space = true; flash = 1; cb.event('space'); holder.add(ship); ship.position.set(0, -5, 0); api.scene = sc; camera.near = .05; camera.far = 9000; camera.updateProjectionMatrix(); }
        if (z !== lastZone) { if (z === 'orbit') cb.event('orbitspeed'); lastZone = z; }
        if (phase === 'fly' && z === 'orbit' && !rocket.on && coast > 1) { phase = 'orbit'; orbitLap = 0; }
        if (phase === 'orbit') { orbitLap += dt; if (orbitLap > 5 && !api.told) { api.told = true; cb.event(rocket.dv > 0 ? 'inorbit' : 'orbitdry'); } }
        if (z === 'escape' && space && f.alt > 100) { rocket.on = false; phase = 'win'; winT = 0; cb.event('escape'); }
        else if ((space && f.alt < 45 && f.vr < 0) || (rocket.landed && rocket.t > 6)) { phase = 'splash'; rocket.on = false; flash = 1; splash = makeSplash(); api.scene = splash.s; cb.event('fall', { straight: tilted < .6 && f0.vt < 5 && !rocket.dv }); }
      }
      if (phase === 'win') { winT += dt; P.step(rocket, dt * (40 + winT * 160)); if (winT > 4.2 && !api.done) { api.done = true; cb.event('won'); } }
      const f = P.info(rocket), pw = rocket.on ? 1 : phase === 'pad' && count > 0 && count < 1.6 ? .5 : phase === 'win' && winT < 1 ? 1 - winT : 0; f.zone = zone(f);
      if (phase === 'splash') upSplash(dt, t); else if (space) upSpace(dt, t, f, pw); else upPad(dt, t, f, pw);
      cb.hud({ f, dv: rocket.dv / rocket.dv0, on: rocket.on, phase, space, power: pw, tilt: rocket.tilt, best: P.bestTilt(rocket), flash, pred, count, dt });
    } };
  function upPad(dt, t, f, pw) {
    const y = f.alt * 170, x = rocket.x * 170, high = smooth(3, 13, f.alt); ship.position.set(x, .5 + y, 0); ship.rotation.z = -rocket.tilt; burn(pw, t, Math.min(1, .22 + y / 14) * (engine.id === 'hydrogen' ? .8 : 1));
    if (pw && y < 70) { site.emit(y < 25 ? 4 : 2, 'trench'); if (y < 10) site.emit(2, 'deck'); } if (pw && y > 6) site.emit(3, 'trail', x, y - 9, 0); if (!pw && phase === 'pad' && Math.random() < dt * 9) site.emit(1, 'vent', x, 4.4 + Math.random() * 2, 0);
    const port = size.w < size.h, near = smooth(0, 46, y), shk = pw * (y < 200 ? .05 : .02), az = .44 * (1 - near) + .14 * near, dist = (port ? 31 : 24) + near * (port ? 3 : 8), cy = 5.1 + y, lift = -3.2 + near * 5.5; camera.up.set(0, 1, 0);
    camera.position.set(x + Math.sin(az) * dist + (Math.random() - .5) * shk, cy + lift + (Math.random() - .5) * shk, Math.cos(az) * dist); camera.lookAt(x + (Math.random() - .5) * shk, cy + (port ? -1 : .4), 0); camera.clearViewOffset();
    site.update(dt, t, { x, y, power: pw, armsOpen: !(phase === 'pad' && count < 0), high, cam: camera.position }); flash = Math.max(flash, smooth(11.5, 13, f.alt));
  }
  function upSpace(dt, t, f, pw) {
    ec.rotation.y += dt * .004; const px = rocket.x * K, py = rocket.y * K, up = Math.atan2(f.ux, f.uy); // rotation of local up
    const port = size.w < size.h, wantZ = phase === 'orbit' || (!rocket.on && phase === 'fly' && coast > .8) || phase === 'win' ? 1 : 0; zoomOut += (wantZ - zoomOut) * Math.min(1, dt * (wantZ ? .9 : 2));
    const near = 6 + 13 * smooth(1.5, 7.5, f.v), whole = Math.max(ER * 1.45, Math.min(ER * (phase === 'win' ? 4 : 5), f.r * K * (f.zone === 'fall' ? 1.12 : 1.2), 330)); view += ((near * (1 - zoomOut) + whole * zoomOut) - view) * Math.min(1, dt * 2.4);
    const q = Math.max(0, Math.min(1, (view - near) / Math.max(1, whole - near))) * (zoomOut > .02 ? 1 : 0); const halfV = Math.tan(camera.fov * Math.PI / 360), D = view / (halfV * Math.min(1, camera.aspect * (port ? 1.25 - .25 * q : 1))) , roll = up * (1 - q), ox = px * (1 - q), oy = py * (1 - q); const drop = view * .1 * (1 - q);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.position.set(ox - Math.sin(roll) * drop, oy - Math.cos(roll) * drop, D); camera.lookAt(ox - Math.sin(roll) * drop, oy - Math.cos(roll) * drop, 0); camera.clearViewOffset(); if (port) camera.setViewOffset(size.w, size.h, 0, size.h * .06, size.w, size.h);
    const s = view * (.036 + .008 * (1 - zoomOut)); holder.position.set(px, py, s * 2); holder.scale.setScalar(s); holder.rotation.z = -(up + rocket.tilt); if (!rocket.on && phase !== 'fly') { const d = Math.atan2(rocket.vx, rocket.vy); holder.rotation.z = -d; } ship.rotation.set(0, .5, 0); burn(pw, t, .42);
    blip.position.set(px, py, s * 1.5); blip.scale.setScalar(s * 16); blip.material.opacity = zoomOut * .35;
    const d = P.bestTilt(rocket) - rocket.tilt, showA = rocket.on; ar.visible = showA; ar.position.set(px, py, s * 3); ar.rotation.z = -(up + P.bestTilt(rocket)); ar.scale.setScalar(s * 4.6); arrow.position.y = .6 + .08 * Math.sin(t * 6); am.opacity = Math.abs(d) < .17 ? .55 : .95;
    if ((pTimer -= dt) < 0) { pTimer = .12; pred = P.predict(rocket); pred.x = rocket.x; pred.y = rocket.y; const pts = pred.pts, n = Math.min(300, pts.length), col = c0.set(pred.end === 'escape' ? GRN : pred.end === 'orbit' ? YEL : RED); for (let i = 0; i < n; i++) pathA.set([pts[i][0] * K, pts[i][1] * K, .02], i * 3); pathG.setDrawRange(0, n); pathG.attributes.position.needsUpdate = true; path.computeLineDistances(); pathM.color.copy(col); pathM.dashSize = view * .03; pathM.gapSize = view * .02; let k = 0; const gap = view * .075; let acc = 0; for (let i = 1; i < n && k < 90; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * K; let q = gap - acc; while (q < L && k < 90) { const u = q / L, r = view * .0085; m4.makeScale(r, r, r).setPosition((a[0] + (b[0] - a[0]) * u) * K, (a[1] + (b[1] - a[1]) * u) * K, .1); dots.setMatrixAt(k++, m4); q += gap; } acc = (acc + L) % gap; } dots.count = k; dots.instanceMatrix.needsUpdate = true; dots.material.color.copy(col); path.visible = false; }
  }
  function upSplash(dt, t) { const s = splash; s.t += dt; const a = s.w.geometry.attributes.position; for (let i = 0; i < a.count; i++) a.array[i * 3 + 2] = Math.sin(s.base[i * 3] * .12 + t * 1.3) * .45 + Math.sin(s.base[i * 3 + 1] * .17 + t * 1.7) * .4; a.needsUpdate = true; const y = Math.max(0, 30 - s.t * 7); if (y === 0 && !s.hit) { s.hit = s.t; cb.event('splash'); } s.cap.position.y = y + (y ? 0 : Math.sin(t * 1.6) * .25); s.cap.rotation.z = Math.sin(t * 1.2) * (y ? .06 : .1); if (s.hit) { const k = Math.min(1, (s.t - s.hit) / 2.2); s.ch.scale.set(1 + k * .3, 1 - k * .93, 1 + k * .3); s.ch.position.y = -k * .4; s.ch.rotation.z = -k * .5; if (k >= 1 && !api.done) { api.done = true; cb.event('fell'); } } camera.up.set(0, 1, 0); camera.near = .1; const port = size.w < size.h; camera.position.set(9, 5 + y * .72, port ? 34 : 25); camera.lookAt(0, y * .92 + (s.hit ? 3 : 6), 0); camera.clearViewOffset(); camera.updateProjectionMatrix(); }
  api.dispose = () => { dead = true; site.dispose(); };
  return api;
}

/** Small round map in the corner: Earth, and the path you would follow. */
export function drawPathMap(cv, pred, t) {
  const g = cv.getContext('2d'), W = cv.width, c = W / 2; g.clearRect(0, 0, W, W); g.save(); g.beginPath(); g.arc(c, c, c - 2, 0, 7); g.fillStyle = 'rgba(6,10,18,.82)'; g.fill(); g.clip();
  let far = P.R * 1.3; if (pred) { let m = 0; for (const [x, y] of pred.pts) m = Math.max(m, Math.hypot(x, y)); far = Math.max(P.R * 1.5, Math.min(m * 1.08, P.R * 4)); } const k = c * .92 / far, r = P.R * k;
  const q = g.createRadialGradient(c - r * .4, c - r * .4, r * .1, c, c, r); q.addColorStop(0, '#6cc0ff'); q.addColorStop(1, '#134a94'); g.fillStyle = q; g.beginPath(); g.arc(c, c, r, 0, 7); g.fill(); g.fillStyle = '#57a863'; g.beginPath(); g.ellipse(c - r * .25, c - r * .25, r * .36, r * .26, .6, 0, 7); g.ellipse(c + r * .3, c + r * .32, r * .26, r * .36, .3, 0, 7); g.fill();
  if (pred) { g.strokeStyle = pred.end === 'escape' ? GRN : pred.end === 'orbit' ? YEL : RED; g.lineWidth = W * .022; g.setLineDash([W * .035, W * .025]); g.lineDashOffset = -t * 20; g.beginPath(); pred.pts.forEach(([x, y], i) => i ? g.lineTo(c + x * k, c - y * k) : g.moveTo(c + x * k, c - y * k)); g.stroke(); g.setLineDash([]); g.fillStyle = '#fff'; g.beginPath(); g.arc(c + pred.x * k, c - pred.y * k, W * .03, 0, 7); g.fill(); }
  g.restore();
}
