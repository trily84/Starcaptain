// Launch: outside on the pad for the countdown, then inside the cockpit with a window and a live map of the Earth.
// The rules (fuel, wind, boosters, orbit) are in ascent.js. This file only draws.
import { THREE, renderer, ready, spaceEnv, tex, starfield, atmosphere, glow, size, NOISE, discard } from './core.js';
import { buildShip, flame, flameCols } from './ships.js';
import { buildPad } from './pad.js';
import { makeCabin } from './cabin.js';
import { makeSplashdown } from './sea.js';
import { newFlight, RING, WIDE, ARC, SLOW } from './ascent.js';
import * as P from './physics.js';

const smooth = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); }, clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const RED = '#ff5b4a', YEL = '#ffd23c', GRN = '#4be08a';
export const zone = (f) => (f.escape ? 'escape' : f.orbit ? 'orbit' : 'fall');
const INSIDE = 4.6; // seconds after lift off until we jump into the cockpit

/** cb: {hud(state), event(name)}   opt: {help, level} */
export function launchStage(cfg, engine, cb, opt = {}) {
  const ship = buildShip(cfg), F = newFlight(engine, opt), rocket = F.r, camera = new THREE.PerspectiveCamera(46, 1, .1, 30000); let fov = 46;
  const setFov = (v) => { if (fov !== v) { fov = v; camera.fov = v; camera.updateProjectionMatrix(); } };
  // ---------- pad ----------
  const pad = new THREE.Scene(), ground = buildPad(pad); let site = ground; pad.add(ship); ship.position.y = .5;
  const plume = flame(flameCols(cfg, engine), cfg.ship === 'steel' ? .95 : .72, 15, .55); plume.position.set(0, .35, ship.userData.mainZ); ship.add(plume); const tw = ship.userData.twins; if (tw) for (const s of [-1, 1]) { const b = flame(tw.solid && !engine.solid ? ['#ffffff', '#ffd24a', '#ff8a1e'] : flameCols(cfg, engine), tw.solid ? .46 : .6, 13, .55); b.position.set(s * tw.x, tw.solid ? tw.y + .1 : .4, tw.z); ship.add(b); (plume.twins ||= []).push(b); }
  const burn = (p, t, k) => { ship.userData.fire(p, t); for (const f of [plume, ...(plume.twins || [])]) f.userData.set(p * k, t); };
  // ---------- space: used for the map screen and for the view from outside ----------
  const sc = new THREE.Scene(); sc.environment = spaceEnv(); sc.environmentIntensity = 1; const band = starfield(4000, 2200); sc.add(band); const K = 1 / 100, ER = P.R * K;
  const sl = new THREE.DirectionalLight('#fff', 3.2); sl.position.set(50, 60, 90); sc.add(sl, new THREE.AmbientLight('#7f97c0', .5));
  const earth = new THREE.Group(), em = new THREE.Mesh(new THREE.SphereGeometry(ER, 128, 96), new THREE.MeshStandardMaterial({ map: tex('earth'), roughness: .85, envMapIntensity: .1 })), ec = new THREE.Mesh(new THREE.SphereGeometry(ER * 1.004, 96, 64), new THREE.MeshStandardMaterial({ alphaMap: tex('earthclouds', false), transparent: true, depthWrite: false, roughness: 1, envMapIntensity: .2 })); earth.add(em, ec); earth.rotation.set(-.6, -.12, 0); sc.add(earth, atmosphere(ER, '#6db8ff', 1.022, 2));
  const dots = new THREE.InstancedMesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshBasicMaterial({ toneMapped: false }), 90); dots.frustumCulled = false; sc.add(dots);
  const holder = new THREE.Group(), blip = glow('#ffffff', 1, 0), mark = new THREE.Group(); sc.add(holder, blip, mark);
  { const tri = new THREE.Shape([[0, 1.5], [.85, -1], [0, -.45], [-.85, -1]].map((q) => new THREE.Vector2(...q))), a = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: '#0a1220', depthTest: false, toneMapped: false })), b = new THREE.Mesh(new THREE.ShapeGeometry(tri), new THREE.MeshBasicMaterial({ color: '#ffffff', depthTest: false, toneMapped: false })); a.scale.setScalar(1.45); a.position.y = -.05; a.renderOrder = 8; b.renderOrder = 9; mark.add(a, b); } // the white arrow that is you, on the map
  const spent = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 4.4, 28), new THREE.MeshStandardMaterial({ color: cfg.trim, metalness: .4, roughness: .4 })), bell = new THREE.Mesh(new THREE.CylinderGeometry(.35, .8, 1.1, 24, 1, true), new THREE.MeshStandardMaterial({ color: '#3a3e44', metalness: .9, roughness: .35, side: THREE.DoubleSide })); bell.position.y = -2.7; spent.add(bell); spent.visible = false; holder.add(spent);
  let arc = null; const arcM = new THREE.MeshBasicMaterial({ color: GRN, transparent: true, opacity: .75, side: THREE.DoubleSide, depthTest: false, toneMapped: false }); { const o = new THREE.Mesh(new THREE.PlaneGeometry(.001, .001), arcM); o.visible = false; sc.add(o); } // the green burn zone on the orbit
  // ---------- splashdown ----------
  let splash = null, setup = false; // sea.js. setup: the screen stays white until the sea is ready
  // ---------- inside: what the window shows ----------
  const win = new THREE.Scene(); win.environment = spaceEnv(); win.environmentIntensity = .7; const rt = new THREE.WebGLRenderTarget(720, 576, { samples: 2 }); rt.texture.colorSpace = THREE.NoColorSpace; const inCam = new THREE.PerspectiveCamera(62, 1, .02, 9000), mapCam = new THREE.PerspectiveCamera(46, 1.25, .05, 9000); win.add(inCam);
  const CB = makeCabin(inCam, cfg, { launch: { texture: rt.texture } }), stars = starfield(2600, 3200, 5); win.add(stars, new THREE.AmbientLight('#8899bb', .35)); stars.renderOrder = 0;
  // Each pixel looks along one ray: does it hit the ground, or only air? That gives a true horizon at every height.
  const sky = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.BackSide, uniforms: { h: { value: .1 }, map: { value: tex('earth') }, cl: { value: tex('earthclouds', false) }, U: { value: new THREE.Vector3() }, E: { value: new THREE.Vector3() }, N: { value: new THREE.Vector3() }, hot: { value: 0 } },
    vertexShader: `varying vec3 p;void main(){p=position;vec4 q=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position*100.,1.);gl_Position=q.xyww;}`,
    fragmentShader: NOISE + `uniform float h,hot;uniform sampler2D map,cl;uniform vec3 U,E,N;varying vec3 p;const float R=6371.;
void main(){vec3 d=normalize(p);float H=max(h,.02),b=(R+H)*d.y,c=H*(2.*R+H),q=b*b-c;float thick=exp(-H/11.);vec3 sun=normalize(vec3(.35,.55,-.6));vec3 col;float a=1.;
if(b<0.&&q>0.){float t=c/(-b+sqrt(q));vec3 g=vec3(0.,R+H,0.)+d*t,n=g/R;vec3 e=normalize(n.x*-N+n.y*U-n.z*E);vec2 uv=vec2(atan(e.x,e.z)/6.28318+.5,asin(clamp(e.y,-1.,1.))/3.14159+.5);uv.x=fract(uv.x);
 vec3 land=textureLod(map,uv,0.).rgb;float cd=textureLod(cl,uv,0.).r;vec2 k=vec2(atan(e.x,e.z),asin(e.y))*R;float near=exp(-t/260.);float f=fbm(vec3(k*.045,1.)),f2=fbm(vec3(k*.4,3.));cd=max(cd,smoothstep(.5,.78,f*.75+f2*.3*near+.1*(1.-near))*(.2+.8*near));land*=.85+.35*f2*near;col=mix(land*1.25,vec3(.95,.97,1.),clamp(cd,0.,1.)*.9);col*=1.15;
 float fog=1.-exp(-t/(60.+H*7.));vec3 air=mix(vec3(.36,.60,.90),vec3(.14,.36,.85),smoothstep(2.,60.,H));col=mix(col,air,fog*mix(.92,.62,smoothstep(3.,90.,H)));}
else{float m=max(0.,-b),low=length(vec3(0.,R+H,0.)+d*m)-R;float limb=exp(-max(low,0.)/mix(9.,26.,smoothstep(10.,150.,H)));vec3 day=mix(vec3(.40,.64,.92),vec3(.035,.13,.50),smoothstep(-.02,.42,d.y))*mix(.72,1.,smoothstep(0.,.3,d.y));day=mix(day,vec3(.012,.04,.20),smoothstep(3.,14.,H)*smoothstep(0.,.5,d.y));float s=pow(max(0.,dot(d,sun)),220.)*2.5+pow(max(0.,dot(d,sun)),9.)*.16*(.3+thick);col=day*thick+vec3(.30,.62,1.)*limb*1.15*(1.-thick*.8)+vec3(1.,.95,.85)*s;a=clamp(thick*1.35+limb*1.2+s,0.,1.);}
col=mix(col,vec3(1.,.45,.15),hot*.35*smoothstep(.2,1.,fbm(d*5.+vec3(0.,h*3.,0.))));gl_FragColor=vec4(col,a);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` }), dome = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), sky); dome.frustumCulled = false; dome.renderOrder = 1; win.add(dome);
  const puffs = Array.from({ length: 16 }, (_, i) => { const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('img/cloud.png'), transparent: true, depthWrite: false, opacity: 0, rotation: i * 1.7 })); m.renderOrder = 2; m.userData = { z: Math.random(), a: Math.random() * 6.28, d: .25 + Math.random() }; win.add(m); return m; });
  // the guide: a green ring to chase and a cross that is your nose
  const NZ = -2, gm = (c, o = 1) => new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, toneMapped: false, depthWrite: false }), guide = new THREE.Group(), ringM = gm(GRN), r2 = Math.tan(RING) * 2, ring = new THREE.Group(), cross = new THREE.Group(), needle = new THREE.Group(), needM = gm('#ffffff', .95); inCam.add(guide); guide.add(ring, cross, needle);
  ring.add(new THREE.Mesh(new THREE.RingGeometry(r2 * .93, r2 * 1.05, 64), ringM)); for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(new THREE.PlaneGeometry(.022, .07), ringM); b.position.set(Math.sin(i * 1.5708) * r2 * 1.13, Math.cos(i * 1.5708) * r2 * 1.13, 0); b.rotation.z = -i * 1.5708; ring.add(b); } const halo = glow(GRN, r2 * 4.4, .16); ring.add(halo);
  { const w = gm('#ffffff'), k = gm('#08101c', .6); for (const [m, e, z] of [[k, .012, -.002], [w, 0, 0]]) { const d = new THREE.Mesh(new THREE.CircleGeometry(.018 + e, 20), m); d.position.z = z; cross.add(d); for (const s of [-1, 1]) { const l = new THREE.Mesh(new THREE.PlaneGeometry(.10 + e * 2, .016 + e * 2), m); l.position.set(s * .115, 0, z); cross.add(l); } const v = new THREE.Mesh(new THREE.PlaneGeometry(.016 + e * 2, .06 + e * 2), m); v.position.set(0, .08, z); cross.add(v); } const t = new THREE.Mesh(new THREE.ShapeGeometry(new THREE.Shape([[-.045, 0], [.045, 0], [0, .085]].map((q) => new THREE.Vector2(...q)))), needM); for (let i = 0; i < 3; i++) { const c = t.clone(); c.position.y = .19 + i * .075; needle.add(c); } }

  guide.traverse((o) => { o.renderOrder = 5; });

  let phase = 'pad', view = 'out', count = -1, liftT = 0, zoomOut = 0, winT = 0, flash = 0, dead = false, pred = null, pTimer = 0, sTimer = 0, mapT = 0, mapZ = 0, vOut = 11, jolt = 0, dropT = -1, wantOut = false, bank = 0, heat = 0;
  const m4 = new THREE.Matrix4(), v3 = new THREE.Vector3(), CAPE = [28.5 * Math.PI / 180, -80.6 * Math.PI / 180], EU = new THREE.Vector3(Math.cos(CAPE[0]) * Math.sin(CAPE[1]), Math.sin(CAPE[0]), Math.cos(CAPE[0]) * Math.cos(CAPE[1])), EE = new THREE.Vector3(Math.cos(CAPE[1]), 0, -Math.sin(CAPE[1])), EN = EU.clone().cross(EE);
  const event = (n) => {
    if (n === 'light') { jolt = 1; dropT = 0; } if (n === 'second' || n === 'burn') { jolt = .6; } if (n === 'burn' && arc) arc.visible = false;
    if (n === 'win') { phase = 'win'; winT = 0; } if (n === 'fell') { phase = 'splash'; flash = 1; splash = makeSplashdown(cfg, camera, (n) => { if (n === 'landed') api.done = true; cb.event(n); }); setup = true; const q = splash, go = () => { if (q === splash) setup = false; }; ready(q.s, camera, q.s).then(go, go); }
    cb.event(n);
  };
  const api = { busy: true, camera, rocket, F, get scene() { return phase === 'splash' ? splash.s : view === 'in' ? win : F.t > 0 && (F.info.alt > 13 || !site) ? sc : pad; }, get phase() { return phase; }, get inside() { return view === 'in'; }, get help() { return F.help; }, set help(v) { F.help = v; },
    /** The finger pulls the view: the ring moves with it. */
    stick: CB.stick, steer: F.steer, throttle: F.throttle, outside(v) { wantOut = v; },
    startCount() { if (phase === 'pad' && count < 0) count = 6.01; }, action() { return phase === 'fly' ? F.action() : null; }, refuel() { F.refuel(); }, steam(n = 26) { for (let i = 0; i < n; i++) site && site.emit(1, 'vent', (Math.random() - .5) * 2, 3 + Math.random() * 8, 0); },
    resize() { camera.fov = fov; inCam.aspect = camera.aspect; inCam.fov = camera.aspect < 1 ? 76 : 62; inCam.updateProjectionMatrix(); CB.build(); mapCam.aspect = CB.map.w / CB.map.h; mapCam.updateProjectionMatrix(); },
    update(dt, t) {
      if (dead) return; flash = setup ? 1 : Math.max(0, flash - dt * 1.3); jolt = Math.max(0, jolt - dt * 1.4);
      if (count > 0 && phase === 'pad') { const a = Math.ceil(count - 1); count -= dt; const b = Math.ceil(count - 1); if (b !== a && b >= 0) cb.event('n' + b); if (count < 3.2) site.emit(count < 1.8 ? 3 : 1, 'trench'); if (count <= 1) { count = 0; phase = 'fly'; liftT = 0; F.start(); cb.event('liftoff'); } }
      if (phase === 'fly') { liftT += dt; { const q = CB.stick; if (q.held && view === 'in') F.steer(-q.vy * .6 * dt, q.vx * .6 * dt); } F.update(dt, event); if (view === 'out' && liftT > INSIDE && !api.went) { api.went = true; flash = 1; cb.event('inside'); } if (phase === 'fly') { const v = api.went && !wantOut && !(dropT >= 0 && dropT < 2.4) ? 'in' : 'out'; if (v !== view) { view = v; if (api.went) flash = Math.max(flash, .55); } } }
      if (dropT >= 0) dropT += dt;
      if (phase === 'win') { winT += dt; if (winT > 1.1 && view === 'in') { view = 'out'; flash = .9; } P.step(rocket, dt * (40 + winT * 160)); if (winT > 5 && !api.done) { api.done = true; cb.event('won'); } }
      const f = phase === 'win' ? P.info(rocket) : F.info, on = rocket.on, pw = on ? .35 + .65 * rocket.thr : phase === 'pad' && count > 0 && count < 1.6 ? .5 : phase === 'win' && winT < 1 ? 1 - winT : 0; f.zone = zone(f);
      if (phase !== 'pad' && phase !== 'splash' && (pTimer -= dt) < 0) { pTimer = .12; pred = P.predict(rocket); pred.x = rocket.x; pred.y = rocket.y; }
      if (F.part === 'coast' && !arc && F.burnAt) { const r = Math.hypot(rocket.x, rocket.y) * K, w = ER * .055; arc = new THREE.Mesh(new THREE.RingGeometry(r - w, r + w, 40, 1, Math.PI / 2 - F.burnAt - ARC, ARC * 2), arcM); arc.renderOrder = 6; sc.add(arc); } if (arc) { arc.visible = F.part === 'coast'; arc.material.opacity = F.inZone ? .95 : .5 + .25 * Math.sin(t * 5); }
      if (phase === 'splash') { if (!setup) splash.update(dt, t); } else if (view === 'in') upIn(dt, t, f, pw); else if (f.alt > 13 || !site) upOut(dt, t, f, pw); else upPad(dt, t, f, pw);
      cb.hud({ f, F, on, phase, inside: view === 'in', power: pw, flash, pred, count, dt, dropping: dropT >= 0 && dropT < 2.4 });
    },
    render() { if (setup) return; if (view === 'in' && phase !== 'splash') { if (mapT++ % 3 === 0) { const c = renderer.getScissorTest(); renderer.setScissorTest(false); renderer.setRenderTarget(rt); renderer.render(sc, mapCam); renderer.setRenderTarget(null); renderer.setScissorTest(c); } renderer.render(win, inCam); CB.stick.draw(renderer); } else renderer.render(api.scene, camera); } };

  /** Places the dots of the path. v = half the height of the picture, in scene units. */
  function drawPath(v) {
    if (!pred) return; const pts = pred.pts, n = pts.length, gap = v * .085; let acc = 0, k = 0; for (let i = 1; i < n && k < 90; i++) { const a = pts[i - 1], b = pts[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]) * K; let q = gap - acc; while (q < L && k < 90) { const u = q / L, r = v * .0135; m4.makeScale(r, r, r).setPosition((a[0] + (b[0] - a[0]) * u) * K, (a[1] + (b[1] - a[1]) * u) * K, .1); dots.setMatrixAt(k++, m4); q += gap; } acc = (acc + L) % gap; } dots.count = k; dots.instanceMatrix.needsUpdate = true; dots.material.color.set(pred.end === 'escape' ? GRN : pred.end === 'orbit' ? YEL : RED);
  }
  /** From the pilot's seat. */
  function upIn(dt, t, f, pw) {
    const W = CB.win, cy = (W.sill + W.top) / 2 / -W.z * -NZ, hx = W.x / -W.z * -NZ, hy = (W.top - W.sill) / 2 / -W.z * -NZ, del = Math.atan(cy / -NZ), N = F.nose, alt = f.alt, part = F.part;
    // the sky: straight ahead is the nose, tipped a bit toward the ground so the horizon shows up early
    bank += (clamp(-N.y * .5, -.3, .3) - bank) * Math.min(1, dt * 4); const sh = F.shake * .012 + jolt * .03, look = Math.PI / 2 - Math.min(N.p + .52, 1.86) - del; inCam.position.set((Math.random() - .5) * sh, (Math.random() - .5) * sh, 0); inCam.rotation.set(look, -N.y, bank * .5, 'YXZ');
    dome.position.copy(inCam.position); stars.position.copy(inCam.position); heat += ((F.rough === 'in' && rocket.thr > SLOW[1] ? 1 : 0) - heat) * Math.min(1, dt * 2); const u = sky.uniforms; u.h.value = Math.max(.05, alt); u.hot.value = heat; const a = Math.atan2(rocket.x, rocket.y); u.U.value.copy(EU).multiplyScalar(Math.cos(a)).addScaledVector(EE, Math.sin(a)); u.E.value.copy(EE).multiplyScalar(Math.cos(a)).addScaledVector(EU, -Math.sin(a)); u.N.value.copy(EN); win.environmentIntensity = .45 + .75 * Math.exp(-alt / 14);
    inCam.updateMatrixWorld(); const den = clamp(1.15 - alt / 13, 0, 1); for (const p of puffs) { const s = p.userData; if (den > 0) { s.z += dt * (.35 + f.v * 1.5); if (s.z > 1) { s.z = 0; s.a = Math.random() * 6.28; s.d = .25 + Math.random(); } const D = 60 * (1 - s.z) + 1.5; v3.set(Math.cos(s.a) * s.d * 9, Math.sin(s.a) * s.d * 9 + cy / -NZ * D, -D).applyMatrix4(inCam.matrixWorld); p.position.copy(v3); p.scale.setScalar(16 + s.d * 12); p.material.opacity = den * .30 * Math.min(1, s.z * 3) * Math.min(1, (1 - s.z) * 5); p.visible = true; } else p.visible = false; }
    // guide ring
    const G = F.goal; guide.position.set(0, cy, NZ); guide.visible = part !== 'win'; ring.visible = !!G; if (G) { const ex = Math.tan(clamp(G.y - N.y, -1, 1)) * -NZ, ey = -Math.tan(clamp(G.p - N.p, -1, 1)) * -NZ, lx = hx - r2 * .8, ly = hy - r2 * .55, over = Math.abs(ex) > lx || Math.abs(ey) > ly; ring.position.set(clamp(ex, -lx, lx), clamp(ey, -ly, ly), 0); const c = F.off < RING * 1.25 ? GRN : F.off < WIDE ? YEL : RED; ringM.color.set(c); halo.material.color.set(c); halo.material.opacity = F.off < RING * 1.25 ? .16 : .08; ring.scale.setScalar(1 + .03 * Math.sin(t * 5)); needle.visible = F.off > RING * 1.25 || over; needle.rotation.z = Math.atan2(-ex, ey); needM.color.set(c); needM.opacity = .6 + .4 * Math.sin(t * 9); } else needle.visible = false;
    CB.cab.position.set(bank * .03, Math.sin(t * 1.3) * .002 - jolt * .012, 0); CB.cab.rotation.z = -bank * .06; CB.stick.update(dt, t, part === 'coast' ? 0 : (F.help ? (F.cmd.y - N.y) * 3 : 0), part === 'coast' || !F.help ? 0 : -(F.cmd.p - N.p) * 3);
    // ---------- map camera: close to the rocket at first, then the whole Earth ----------
    let far = 0, top = f.r; if (pred) for (const [x, y] of pred.pts) { const q = Math.abs(Math.atan2(x, y) - a); far = Math.max(far, Math.min(q, 6.283 - q)); top = Math.max(top, Math.min(Math.hypot(x, y), P.R * 3)); } const z1 = part === 'coast' ? 1 : clamp((far - .1) / 1.5, 0, 1); mapZ += (z1 - mapZ) * Math.min(1, dt * 1.1); const Z = smooth(0, 1, mapZ), asp = Math.min(1, mapCam.aspect), v = (ER * .20 * (1 - Z) + Math.max(ER * (part === 'coast' ? 1.5 : 1.36), Math.min(top * K * 1.12, ER * (f.escape ? 3 : 1.9))) * Z) / asp, roll = a * (1 - Z), up0 = ER * 1.03, cx = Math.sin(a + .12 * (1 - Z)) * up0 * (1 - Z), cyy = Math.cos(a + .12 * (1 - Z)) * up0 * (1 - Z), Dm = v / Math.tan(mapCam.fov * Math.PI / 360);
    mapCam.up.set(Math.sin(roll), Math.cos(roll), 0); mapCam.position.set(cx, cyy, Dm); mapCam.lookAt(cx, cyy, 0); holder.visible = band.children[1].visible = false; mark.visible = true; mark.position.set(rocket.x * K, rocket.y * K, .3); mark.rotation.z = part === 'coast' || f.v > .3 ? -Math.atan2(rocket.vx, rocket.vy) : 0; mark.scale.setScalar(v * .052); blip.position.set(rocket.x * K, rocket.y * K, .2); blip.scale.setScalar(v * (.26 + .05 * Math.sin(t * 6))); blip.material.opacity = .4; ec.rotation.y += dt * .004; drawPath(v);
    if ((sTimer -= dt) < 0) { sTimer = .12; screens(t, f); const al = F.off > WIDE || heat > .4; CB.blink(t, al ? (Math.sin(t * 9) > 0 ? '#ff2a10' : '#2a0500') : null); }
    CB.warm.color.set(pw > .5 ? '#ff9a4a' : '#ffb070'); CB.warm.intensity = .12 + pw * .25 + heat * 1.2 + jolt; CB.key.intensity = .9 + 1.2 * Math.exp(-alt / 14);
  }
  function screens(t, f) {
    const s = CB.screens.info, g = s.g, w = s.w, h = s.h, font = (n, b = 700) => { g.font = `${b} ${n}px Lexend, sans-serif`; }; g.clearRect(0, 0, w, h); const lab = (tx, val, x, al) => { g.textAlign = al; font(14, 600); g.fillStyle = '#9fd8ff'; g.fillText(tx, x, 24); font(25, 800); g.fillStyle = '#fff'; g.fillText(val, x, 50); }; const gr = g.createLinearGradient(0, 0, 0, 74); gr.addColorStop(0, 'rgba(3,10,24,.82)'); gr.addColorStop(1, 'rgba(3,10,24,0)'); g.fillStyle = gr; g.fillRect(0, 0, w, 74);
    lab('Miles an hour', (Math.round(f.v * P.MPH / 100) * 100).toLocaleString('en-US'), 14, 'left'); lab('Miles up', Math.round(Math.max(0, f.alt) * .6214).toLocaleString('en-US'), w - 14, 'right');
const k = F.tank, bw = w * .30, bx = w / 2 - bw / 2 + 12; g.textAlign = 'center'; font(14, 600); g.fillStyle = '#9fd8ff'; g.fillText('Fuel', bx + bw / 2, 24); g.strokeStyle = '#fff'; g.lineWidth = 2; g.beginPath(); g.roundRect(bx, 31, bw, 19, 8); g.stroke(); g.fillStyle = k < .15 ? RED : GRN; g.beginPath(); g.roundRect(bx + 3, 34, Math.max(3, (bw - 6) * k), 13, 5); g.fill();
    const z = zone(f), go = F.part === 'coast' && F.inZone, col = go || z === 'escape' ? GRN : z === 'orbit' ? YEL : RED, word = F.part === 'coast' ? (go ? 'Now!' : 'Wait for green') : z === 'escape' ? 'Breaks free' : z === 'orbit' ? 'Goes around' : 'Falls back'; font(20, 800); const tw = g.measureText(word).width; g.fillStyle = col; g.beginPath(); g.roundRect(w / 2 - tw / 2 - 15, h - 42, tw + 30, 32, 16); g.fill(); g.fillStyle = '#0a1220'; g.fillText(word, w / 2, h - 19); s.t.needsUpdate = true;
    const side = (n, title, draw) => { const s = CB.screens[n], g = s.g, q = g.createRadialGradient(s.w / 2, s.h / 2, 10, s.w / 2, s.h / 2, s.w * .7); q.addColorStop(0, '#0b3a78'); q.addColorStop(1, '#041430'); g.fillStyle = q; g.fillRect(0, 0, s.w, s.h); g.strokeStyle = 'rgba(70,170,255,.45)'; g.lineWidth = 2; g.strokeRect(5, 5, s.w - 10, s.h - 10); g.fillStyle = '#63d2ff'; g.font = '600 19px Lexend, sans-serif'; g.textAlign = 'left'; g.textBaseline = 'alphabetic'; g.fillText(title, 16, 30); draw(g, s.w, s.h); s.t.needsUpdate = true; };
    if (inCam.aspect >= 1) {
      side('eng', 'Engine power', (g, w) => { const p = rocket.on ? rocket.thr : 0, r = (a, b, c, l) => { g.strokeStyle = c; g.lineWidth = l; g.beginPath(); g.arc(w / 2, 150, 78, a, b); g.stroke(); }; r(Math.PI * .8, Math.PI * 2.2, 'rgba(40,110,180,.45)', 18); if (F.rough === 'in') r(Math.PI * (.8 + 1.4 * SLOW[0]), Math.PI * (.8 + 1.4 * SLOW[1]), 'rgba(75,224,138,.8)', 26); if (p) r(Math.PI * .8, Math.PI * (.8 + 1.4 * p), '#ffb23c', 14); g.fillStyle = '#fff'; g.textAlign = 'center'; g.font = '800 40px Lexend, sans-serif'; g.fillText(Math.round(p * 100) + '%', w / 2, 164); });
      side('nav', 'Steering', (g, w) => { const cx = w / 2, cy = 138, G = F.goal; g.strokeStyle = 'rgba(99,210,255,.4)'; g.lineWidth = 2; for (const r of [30, 60, 90]) { g.beginPath(); g.arc(cx, cy, r, 0, 7); g.stroke(); } if (G) { g.strokeStyle = F.off < RING * 1.25 ? GRN : F.off < WIDE ? YEL : RED; g.lineWidth = 7; g.beginPath(); g.arc(cx + clamp((G.y - F.nose.y) * 170, -90, 90), cy + clamp((G.p - F.nose.p) * 170, -70, 70), 25, 0, 7); g.stroke(); } g.fillStyle = '#fff'; g.beginPath(); g.arc(cx, cy, 6, 0, 7); g.fill(); });
    }
    { const s = CB.screens.mini, g = s.g; g.fillStyle = '#04122c'; g.fillRect(0, 0, s.w, s.h); g.fillStyle = '#63d2ff'; for (let i = 0; i < 5; i++) for (let j = 0; j < 9; j++) if (Math.sin(i * 7.3 + j * 3.1 + Math.floor(t * 2 + i)) > -.1) g.fillRect(16 + j * 19, 18 + i * 21, 13, 9); s.t.needsUpdate = true; }
  }
  function upPad(dt, t, f, pw) {
    const y = f.alt * 170, x = rocket.x * 170, high = smooth(3, 13, f.alt); ship.position.set(x, .5 + y, 0); ship.rotation.z = -rocket.tilt; burn(pw, t, Math.min(1, .22 + y / 14) * (engine.id === 'hydrogen' ? .8 : 1));
    if (pw && y < 70) { site.emit(y < 25 ? 4 : 2, 'trench'); if (y < 10) site.emit(2, 'deck'); } if (pw && y > 6) site.emit(3, 'trail', x, y - 9, 0); if (!pw && F.part === 'wait' && Math.random() < dt * 9) site.emit(1, 'vent', x, 4.4 + Math.random() * 2, 0);
    const port = size.w < size.h, near = smooth(0, 46, y), shk = pw * (y < 200 ? .05 : .02), az = .44 * (1 - near) + .14 * near, dist = (port ? 31 : 24) + near * (port ? 3 : 8), cy = 5.1 + y, lift = -3.2 + near * 5.5; camera.up.set(0, 1, 0); setFov(46);
    camera.position.set(x + Math.sin(az) * dist + (Math.random() - .5) * shk, cy + lift + (Math.random() - .5) * shk, Math.cos(az) * dist); camera.lookAt(x + (Math.random() - .5) * shk, cy + (port ? -1 : .4), 0); camera.clearViewOffset();
    site.update(dt, t, { x, y, power: pw, armsOpen: !(F.part === 'wait' && count < 0), high, cam: camera.position });
  }
  /** From outside, in space. */
  function upOut(dt, t, f, pw) {
    if (ship.parent !== holder) { holder.add(ship); site.dispose(); discard(pad); site = null; /* the launch pad is far below now */ ship.position.set(0, -ship.userData.top / 2, 0); ship.userData.showDrive(true); } setFov(46); camera.near = .05; camera.far = 9000; camera.updateProjectionMatrix(); ec.rotation.y += dt * .004; holder.visible = band.children[1].visible = true; mark.visible = false; dots.visible = true;
    const px = rocket.x * K, py = rocket.y * K, up = Math.atan2(f.ux, f.uy), port = size.w < size.h, wantZ = F.part === 'coast' || phase === 'win' ? 1 : 0; zoomOut += (wantZ - zoomOut) * Math.min(1, dt * (wantZ ? .9 : 2));
    const near = 6 + 11 * smooth(1.5, 7.5, f.v), whole = Math.max(ER * 1.45, Math.min(ER * (phase === 'win' ? 4 : 5), f.r * K * 1.2, 330)); vOut += ((near * (1 - zoomOut) + whole * zoomOut) - vOut) * Math.min(1, dt * 2.4);
    const q = clamp((vOut - near) / Math.max(1, whole - near), 0, 1) * (zoomOut > .02 ? 1 : 0), D = vOut / (Math.tan(camera.fov * Math.PI / 360) * Math.min(1, camera.aspect * (port ? 1.25 - .25 * q : 1))), roll = up * (1 - q), ox = px * (1 - q), oy = py * (1 - q), drop = vOut * .1 * (1 - q);
    camera.up.set(Math.sin(roll), Math.cos(roll), 0); camera.position.set(ox - Math.sin(roll) * drop, oy - Math.cos(roll) * drop, D); camera.lookAt(ox - Math.sin(roll) * drop, oy - Math.cos(roll) * drop, 0); camera.clearViewOffset();
    const s = vOut * (.036 + .008 * (1 - zoomOut)) * (dropT >= 0 && dropT < 2.4 ? 1.3 : 1); holder.position.set(px, py, s * 2); holder.scale.setScalar(s); holder.rotation.z = F.part === 'coast' || phase === 'win' ? -Math.atan2(rocket.vx, rocket.vy) : -(up + rocket.tilt); ship.rotation.set(0, .5, 0); burn(pw, t, .42);
    spent.visible = dropT >= 0 && dropT < 2.4; if (spent.visible) { const k = dropT, R = ship.userData.R || 1; spent.scale.setScalar(R * .95); spent.position.set(k * k * .5, -7.2 - k * 1.6 - k * k * 1.1, 0); spent.rotation.set(0, k * .6, -k * .32); }
    blip.position.set(px, py, s * 1.5); blip.scale.setScalar(s * 16); blip.material.opacity = zoomOut * .35; drawPath(vOut);
  }
  // while the kid checks the rocket, everything that comes later is made ready: the cockpit, the map, and the view from space
  api.warm = [[pad, camera], [win, inCam], CB.stick.view, [sc, mapCam, sc, rt], [sc, camera], [ship, camera, sc]];
  api.dispose = () => { dead = true; if (splash) splash.dispose(); if (site) site.dispose(); rt.dispose(); for (const q of [win, sc]) discard(q); if (site) discard(pad); CB.stick.dispose(); };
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
