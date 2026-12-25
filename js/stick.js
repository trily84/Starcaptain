// The control stick: a real 3D stick at the bottom right of the cockpit. Hold the top and push it with one finger.
// It always keeps the same size on the screen, so small hands can grab it on a phone and on a tablet.
import { THREE, size, spaceEnv, discard } from './core.js';

const Z = -10, MAX = .5, REST = .72, LEN = .80; // depth, how far it tips, how much it leans to the player, pivot to the top
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function makeStick() {
  // It has its own picture and its own long lens, drawn on top of the cockpit. That way it never looks bent at the edge of a wide screen.
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(14, 1, 1, 40); scene.environment = spaceEnv(); scene.environmentIntensity = .9; const sun = new THREE.DirectionalLight('#e8f2ff', 2.4); sun.position.set(-3, 6, 5); const rim = new THREE.DirectionalLight('#5fb8ff', 1.6); rim.position.set(4, 1, -3); scene.add(sun, rim, new THREE.AmbientLight('#8fa4c0', .7));
  const root = new THREE.Group(), lean = new THREE.Group(), arm = new THREE.Group(); scene.add(root); root.add(lean); lean.add(arm); lean.rotation.x = REST;
  const M = (color, metalness, roughness, o = {}) => new THREE.MeshStandardMaterial({ color, metalness, roughness, ...o });
  const metal = M('#8d98a3', .9, .28), dark = M('#262c34', .6, .45), rubber = M('#101317', .1, .8), red = M('#e2331d', .25, .3, { emissive: '#5a0d04', emissiveIntensity: .6 }), glow = new THREE.MeshBasicMaterial({ color: '#7df3ff', toneMapped: false });
  const add = (g, m, par, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); par.add(o); return o; };
  const lathe = (p, n = 40) => new THREE.LatheGeometry(p.map(([x, y]) => new THREE.Vector2(x, y)), n);
  // socket
  add(lathe([[0, -.10], [.34, -.10], [.36, -.06], [.36, .0], [.33, .035], [.25, .045], [.235, .02], [0, .02]]), dark, lean); add(new THREE.TorusGeometry(.30, .014, 10, 48), glow, lean, 0, .043).rotation.x = Math.PI / 2;
  for (let i = 0; i < 8; i++) { const a = (i + .5) * Math.PI / 4; add(new THREE.CylinderGeometry(.016, .016, .02, 10), metal, lean, Math.cos(a) * .335, .038, Math.sin(a) * .335); }
  // rubber boot: each fold follows the stick a little more than the one below it
  const folds = []; for (let i = 0; i < 6; i++) folds.push(add(new THREE.TorusGeometry(.20 - i * .023, .032, 10, 32), rubber, lean, 0, .06 + i * .036)); folds.forEach((f) => { f.rotation.x = Math.PI / 2; });
  // shaft, hand grip and the big round top
  add(new THREE.CylinderGeometry(.05, .06, .36, 20), metal, arm, 0, .24); add(lathe([[0, .30], [.085, .30], [.098, .33], [.088, .40], [.098, .46], [.088, .52], [.10, .58], [.12, .62], [0, .63]], 28), rubber, arm);
  add(new THREE.CylinderGeometry(.135, .115, .05, 32), metal, arm, 0, .645); add(new THREE.TorusGeometry(.142, .016, 10, 40), glow, arm, 0, .672).rotation.x = Math.PI / 2;
  const top = add(new THREE.SphereGeometry(.17, 36, 24), red, arm, 0, LEN); add(new THREE.TorusGeometry(.085, .010, 8, 32), M('#ffffff', .1, .4), arm, 0, LEN + .148).rotation.x = Math.PI / 2;
  // a soft ring that says "grab me"
  const halo = new THREE.Mesh(new THREE.RingGeometry(.205, .235, 48), new THREE.MeshBasicMaterial({ color: '#7df3ff', transparent: true, depthTest: false, depthWrite: false, toneMapped: false })); root.add(halo);

  const S = { x: 0, y: 0, held: false, used: false, px: 0, cx: 0, cy: 0, r: 0 }, v = new THREE.Vector3(); let id = null, gx = 0, gy = 0, tx = 0, ty = 0, call = 0;
  /** Puts the stick at the bottom right. Runs again when the phone or tablet is turned. */
  S.place = () => { const w = size.w, h = size.h; camera.aspect = w / h; camera.updateProjectionMatrix(); const px = S.px = clamp(Math.min(w, h) * .44, 150, 250), u = 2 * Math.tan(camera.fov * Math.PI / 360) * -Z / h; root.scale.setScalar(px * u); const cx = w - px * .56 - 6, cy = h - px * .17; root.position.set((cx - w / 2) * u, (h / 2 - cy) * u, Z); spot(); };
  const spot = () => { root.updateMatrix(); lean.updateMatrix(); arm.updateMatrix(); v.set(0, LEN, 0).applyMatrix4(arm.matrix).applyMatrix4(lean.matrix); halo.position.copy(v); v.applyMatrix4(root.matrix); const f = 1 / Math.tan(camera.fov * Math.PI / 360); S.cx = size.w / 2 + v.x * f / -v.z * size.h / 2; S.cy = size.h / 2 - v.y * f / -v.z * size.h / 2; };
  /** Finger down: true when it is on the top of the stick (with some extra room for small fingers). */
  S.down = (e) => { if (S.held || Math.hypot(e.clientX - S.cx, e.clientY - S.cy) > Math.max(56, S.px * .34)) { if (!S.held) call = 1.6; return false; } S.held = S.used = true; id = e.pointerId; gx = e.clientX; gy = e.clientY; tx = ty = 0; return true; };
  S.move = (e) => { if (!S.held || e.pointerId !== id) return; const R = S.px * .34; tx = (e.clientX - gx) / R; ty = (gy - e.clientY) / R; const l = Math.hypot(tx, ty); if (l > 1) { tx /= l; ty /= l; } };
  S.up = (e) => { if (!e || e.pointerId === id) { S.held = false; id = null; tx = ty = 0; } };
  const curve = (q) => { const a = Math.abs(q); return a < .07 ? 0 : Math.sign(q) * Math.pow((a - .07) / .93, 1.25); };
  Object.defineProperties(S, { vx: { get: () => (S.held ? curve(tx) : 0) }, vy: { get: () => (S.held ? curve(ty) : 0) } });
  /** ax, ay: where the computer or the keys push the stick when no finger is on it. */
  S.update = (dt, t, ax = 0, ay = 0) => { const k = Math.min(1, dt * (S.held ? 26 : 11)); S.x += ((S.held ? tx : clamp(ax, -1, 1)) - S.x) * k; S.y += ((S.held ? ty : clamp(ay, -1, 1)) - S.y) * k;
    arm.rotation.set(-S.y * MAX, 0, -S.x * MAX); folds.forEach((f, i) => { const q = (i + 1) / 7, h = .06 + i * .036; f.rotation.set(Math.PI / 2 - S.y * MAX * q, -S.x * MAX * q, 0); f.position.set(Math.sin(S.x * MAX * q) * h, h, -Math.sin(S.y * MAX * q) * h); });
    call = Math.max(0, call - dt); const want = !S.held && (!S.used || call > 0), p = .5 + .5 * Math.sin(t * 6); halo.visible = want; halo.scale.setScalar(1 + p * .22); halo.material.opacity = .95 - p * .5; red.emissiveIntensity = S.held ? 1.5 : want ? .6 + p * .7 : .6; glow.color.set(S.held ? '#a8ffd0' : '#7df3ff'); spot(); };
  S.draw = (r) => { const a = r.autoClear; r.autoClear = false; r.clearDepth(); r.render(scene, camera); r.autoClear = a; };
  S.view = [scene, camera]; S.dispose = () => discard(scene);
  return S;
}
