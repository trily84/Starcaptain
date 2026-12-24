// The rockets themselves. Each one follows the build of a real family of rockets: a landing booster, a shiny steel giant,
// a space plane on a big tank, a Moon rocket with an escape tower, a triple booster and an orange Moon rocket.
// Heights are in the game's own size (a rocket is 10 to 12 tall, the ground is 0, engines hang below y = .9).
import { THREE, canvasTex, rand } from './core.js';
import { GLTFLoader } from '../lib/GLTFLoader.js';

const TAU = Math.PI * 2, cl = (v, a, b) => Math.max(a, Math.min(b, v)), memo = {}, once = (k, f) => (memo[k] ||= f());
const keep = (t, gray) => { t.userData.own = 0; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 8; if (gray) t.colorSpace = THREE.NoColorSpace; return t; };
const rep = (t, x, y) => { const c = t.clone(); c.repeat.set(x, y); c.needsUpdate = true; return c; };

// ---------- pictures for the skins ----------
const X = {
  // stringers: the fine upright ribs on the joints between stages
  ribs: () => once('ribs', () => keep(canvasTex(1024, 32, (g, w, h) => { for (let x = 0; x < w; x++) { const s = Math.sin(x / w * TAU * 64), n = Math.cos(x / w * TAU * 64) * (Math.abs(s) > .2 ? 1 : .3); g.fillStyle = `rgb(${128 + n * 92 | 0},128,${225 - Math.abs(n) * 40 | 0})`; g.fillRect(x, 0, 1, h); } }), true)),
  // soot from flying through its own flames on the way down
  soot: () => once('soot2', () => keep(canvasTex(1024, 1024, (g, w, h) => { const r = rand(23); g.fillStyle = '#fff'; g.fillRect(0, 0, w, h); const q = g.createLinearGradient(0, 0, 0, h); q.addColorStop(0, 'rgba(120,112,104,.05)'); q.addColorStop(.35, 'rgba(96,88,82,.18)'); q.addColorStop(.8, 'rgba(66,60,56,.42)'); q.addColorStop(1, 'rgba(40,36,34,.72)'); g.fillStyle = q; g.fillRect(0, 0, w, h); for (let i = 0; i < 1300; i++) { const x = r() * w, l = 60 + r() * 520, y = h * (.25 + .75 * r()), a = r() < .3 ? 'rgba(255,255,255,' : 'rgba(44,40,38,', k = g.createLinearGradient(0, y - l, 0, y); k.addColorStop(0, a + '0)'); k.addColorStop(1, a + (.03 + r() * .09).toFixed(3) + ')'); g.fillStyle = k; g.fillRect(x, y - l, 1 + r() * r() * 11, l); } for (const y of [.06, .30, .52, .74, .93]) { g.fillStyle = 'rgba(30,30,32,.38)'; g.fillRect(0, y * h, w, 3); g.fillStyle = 'rgba(255,255,255,.4)'; g.fillRect(0, y * h + 3, w, 3); } }))),
  // sprayed-on foam, orange and uneven
  foam: () => once('foam', () => keep(canvasTex(1024, 1024, (g, w, h) => { const r = rand(5); g.fillStyle = '#b4602c'; g.fillRect(0, 0, w, h); for (let i = 0; i < 1500; i++) { const x = r() * w, y = r() * h, R = 8 + r() * 80, k = g.createRadialGradient(x, y, 0, x, y, R), c = r() < .5 ? '206,122,62' : '138,62,24'; k.addColorStop(0, `rgba(${c},.13)`); k.addColorStop(1, `rgba(${c},0)`); g.fillStyle = k; g.fillRect(x - R, y - R, 2 * R, 2 * R); } for (let y = 0; y < h; y += 5) { g.fillStyle = `rgba(${r() < .5 ? '90,38,12' : '230,150,90'},${r() * .10})`; g.fillRect(0, y, w, 5); } for (let i = 0; i < 26; i++) { g.fillStyle = 'rgba(226,170,104,.55)'; g.fillRect(r() * w, r() * h, 10 + r() * 34, 8 + r() * 20); } for (let y = 0; y < h; y += 256) { g.fillStyle = 'rgba(94,40,14,.5)'; g.fillRect(0, y, w, 3); } }))),
  bumps: () => once('bumps', () => keep(canvasTex(512, 512, (g, w, h) => { const r = rand(6); g.fillStyle = '#808080'; g.fillRect(0, 0, w, h); for (let i = 0; i < 5200; i++) { const v = r() * 255 | 0, s = 2 + r() * 9; g.fillStyle = `rgba(${v},${v},${v},.22)`; g.beginPath(); g.arc(r() * w, r() * h, s, 0, 7); g.fill(); } for (let y = 0; y < h; y += 8) { g.fillStyle = `rgba(0,0,0,${r() * .25})`; g.fillRect(0, y, w, 2); } }), true)),
  weave: () => once('weave', () => keep(canvasTex(64, 64, (g) => { g.fillStyle = '#808080'; g.fillRect(0, 0, 64, 64); for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? '#a4a4a4' : '#5c5c5c'; g.fillRect(x * 8, y * 8, 8, 8); } }), true)),
  grid: () => once('grid', () => keep(canvasTex(256, 256, (g, w) => { g.clearRect(0, 0, w, w); g.strokeStyle = '#fff'; g.lineWidth = 9; g.beginPath(); for (let i = -8; i <= 16; i++) { g.moveTo(i * 32, 0); g.lineTo(i * 32 + 256, 256); g.moveTo(i * 32, 0); g.lineTo(i * 32 - 256, 256); } g.stroke(); g.lineWidth = 26; g.strokeRect(0, 0, w, w); }))),
};
const M = {
  carbon: () => new THREE.MeshPhysicalMaterial({ color: '#15171a', roughness: .42, metalness: .2, bumpMap: rep(X.weave(), 60, 30), bumpScale: .25, clearcoat: .5, clearcoatRoughness: .3, side: THREE.DoubleSide }),
  foam: () => new THREE.MeshStandardMaterial({ map: rep(X.foam(), 2, 2), bumpMap: rep(X.bumps(), 6, 10), bumpScale: 1.4, roughness: .92, side: THREE.DoubleSide }),
  grid: (c = '#c9ccd0') => new THREE.MeshStandardMaterial({ color: c, map: X.grid(), alphaTest: .4, metalness: 1, roughness: .42, side: THREE.DoubleSide }),
  tps: () => new THREE.MeshStandardMaterial({ color: '#cfa56a', roughness: .9 }),
};

// ---------- the shuttle comes from NASA's own 3D models ----------
let shuttle = null, coming = null;
export const loadShuttle = () => (coming ||= new Promise((ok, no) => new GLTFLoader().load('models/shuttle.glb', (g) => { shuttle = g.scene; ok(shuttle); }, undefined, no)).catch((e) => { coming = null; throw e; }));

/** Shapes shared by all rockets. K = the kit from ships.js (materials, group, helpers). */
function tools(K) {
  const { G, mesh, cyl, lathe, uvY, mats } = K, V2 = (x, y) => new THREE.Vector2(x, y);
  const T = {
    lt: (p, m, n = 72, at = G) => { const o = new THREE.Mesh(uvY(lathe(p, n)), m); at.add(o); return o; },
    ring: (r, y, h, m, at = G) => { const o = mesh(cyl(r, r, h, 64, true), m, 0, y, 0); at.add(o); return o; },
    hoop: (r, y, t, m, at = G) => { const o = mesh(new THREE.TorusGeometry(r, t, 8, 72), m, 0, y, 0); o.rotation.x = Math.PI / 2; at.add(o); return o; },
    /** Curve of a nose cone: from radius r at y0 to a small round tip at y1. */
    ogive: (r, y0, y1, n = 22, k = 1.75, tip = .62) => { const p = []; for (let i = 0; i <= n; i++) { const t = i / n; p.push([r * Math.pow(Math.max(0, 1 - Math.pow(t, k)), tip) + .001, y0 + (y1 - y0) * t]); } return p; },
    /** A part that hugs the round body: half width w(v) and lift up(v, u) along its height. */
    hug: (r, y0, y1, a, w, up, m, at = G, nu = 10, nv = 26) => { const P = [], I = []; for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) { const v = j / nv, u = i / nu * 2 - 1, q = a + u * w(v), R = r + up(v, u); P.push(Math.sin(q) * R, y0 + (y1 - y0) * v, Math.cos(q) * R); } for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const k = j * (nu + 1) + i; I.push(k, k + 1, k + nu + 1, k + 1, k + nu + 2, k + nu + 1); } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(P.flatMap((_, i) => (i % 3 ? [] : [(i / 3 % (nu + 1)) / nu, Math.floor(i / 3 / (nu + 1)) / nv])), 2)); g.setIndex(I); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); at.add(o); return o; },
    pipe: (r, y0, y1, a, m = mats.body, t = .028, at = G) => T.hug(r, y0, y1, a, () => t / r * 1.5, (v, u) => t * 1.5 * Math.sqrt(1 - u * u * .98) * Math.min(1, v * 30, (1 - v) * 30), m, at, 8, 14),
    fins: (n, off, f, at = G) => { for (let i = 0; i < n; i++) { const g = new THREE.Group(); g.rotation.y = off + i * TAU / n; g.add(f(i)); at.add(g); } },
    /** Tapered wing-like fin with a sharp edge. pts: outline as [distance out, height]. */
    fin: (pts, th, m) => { const s = new THREE.Shape(pts.map((p) => V2(...p))), e = new THREE.ExtrudeGeometry(s, { depth: th, bevelEnabled: true, bevelSize: th * .6, bevelThickness: th * .4, bevelSegments: 2 }); e.translate(0, 0, -th / 2); return new THREE.Mesh(e, m); },
    bolts: (r, y, n, s, m, at = G) => { const o = new THREE.InstancedMesh(new THREE.BoxGeometry(s, s * 2.2, s * .8), m, n), d = new THREE.Object3D(); for (let i = 0; i < n; i++) { const a = i / n * TAU; d.position.set(Math.sin(a) * r, y, Math.cos(a) * r); d.rotation.y = a; d.updateMatrix(); o.setMatrixAt(i, d.matrix); } at.add(o); },
    /** Upright ribs. pat: dark blocks painted between them, like on Moon rockets. */
    ribbed: (p, col, at = G, pat = 0, n = 2) => { const m = new THREE.MeshStandardMaterial({ color: col, normalMap: rep(X.ribs(), n, 1), normalScale: new THREE.Vector2(.9, .9), roughness: .5, side: THREE.DoubleSide }); if (pat) { m.color.set('#fff'); const t = canvasTex(512, 8, (g) => { g.fillStyle = col; g.fillRect(0, 0, 512, 8); g.fillStyle = '#17181b'; for (let i = 0; i < pat; i++) g.fillRect((i + .25) * 512 / pat, 0, 256 / pat, 8); }); m.map = t; } return T.lt(p, m, 96, at); },
    /** Solid booster: segments, joints, nose cone, skirt. */
    srb: (x, z, r, y0, y1, seg, m, nose) => { const g = new THREE.Group(); g.position.set(x, 0, z); G.add(g); const top = y1 - r * 3.0, bot = y0 + r * 2.0; T.lt([[r * 1.42, y0], [r * 1.36, y0 + r * .3], [r, bot]], m, 48, g); T.lt([[r, bot], [r, top]], m, 48, g); T.lt([[r * 1.03, top], [r * 1.03, top + r * .7]], m, 48, g); T.lt([[r * 1.03, top + r * .7], [r * .30, y1 - r * .25], [r * .16, y1 - r * .06], [.001, y1]], nose, 48, g); for (let i = 0; i <= seg; i++) { const y = bot + (top - bot) * i / seg; T.ring(r * 1.035, y, .06, i % seg ? mats.dark : m, g); T.hoop(r * 1.03, y + .05, r * .035, m, g); T.hoop(r * 1.03, y - .05, r * .035, m, g); } T.pipe(r, bot, top, x > 0 ? .5 : -.5, m, .022, g); for (let i = 0; i < 4; i++) { const a = i * TAU / 4 + .4, b = mesh(cyl(r * .10, r * .13, r * .7, 10), m, Math.sin(a) * r * 1.35, y0 + r * .5, Math.cos(a) * r * 1.35); g.add(b); } return g; },
    strut: (x0, y0, z0, x1, y1, z1, t, m) => { const a = new THREE.Vector3(x0, y0, z0), b = new THREE.Vector3(x1, y1, z1), o = mesh(cyl(t, t, a.distanceTo(b), 8), m); o.position.copy(a).lerp(b, .5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.clone().sub(a).normalize()); G.add(o); return o; },
    /** Launch escape tower: lattice, motor and tip. Pulls the crew away in an emergency. */
    tower: (r, y0, y1, m, tip) => { const h = y1 - y0, a = y0 + h * .36; for (let i = 0; i < 4; i++) { const q = i * TAU / 4 + .785, p = q + TAU / 4, c = Math.cos, s = Math.sin; T.strut(c(q) * r, y0, s(q) * r, c(q) * r * .45, a, s(q) * r * .45, .012, mats.metal); T.strut(c(q) * r, y0, s(q) * r, c(p) * r * .7, (y0 + a) / 2, s(p) * r * .7, .008, mats.metal); T.strut(c(q) * r * .7, (y0 + a) / 2, s(q) * r * .7, c(p) * r * .45, a, s(p) * r * .45, .008, mats.metal); } T.lt([[r * .72, a - .02], [r * .52, a + .05], [r * .52, y1 - h * .24], [r * .66, y1 - h * .22], [r * .66, y1 - h * .12], [r * .28, y1 - h * .03], [.001, y1]], m, 32); T.ring(r * .54, a + h * .2, .05, tip); },
    /** Landing legs, folded up against the body. */
    legs: (r, y0, h, m, at = G, off = Math.PI / 4) => { for (let i = 0; i < 4; i++) { const a = off + i * TAU / 4; T.hug(r, y0, y0 + h, a, (v) => (v < .2 ? .20 + .10 * Math.sin(v / .2 * 1.57) : .30 * Math.pow(1 - (v - .2) / .8, .8) + .035) / (r / .5) * .95, (v, u) => .012 + (.075 * (1 - v * .55)) * Math.sqrt(Math.max(0, 1 - u * u * .92)) * Math.min(1, v * 14, (1 - v) * 9), m, at, 12, 34); T.hug(r, y0 + h * .82, y0 + h * 1.02, a, () => .05, (v, u) => .05 * Math.sqrt(1 - u * u * .9), mats.metal, at, 6, 6); } },
    gridfins: (r, y, w, h, m, at = G, off = 0, out = 0) => T.fins(4, off, () => { const g = new THREE.Group(), b = new THREE.Mesh(new THREE.BoxGeometry(w, h, .05), m), hub = mesh(new THREE.BoxGeometry(w * .45, h * .28, .10), mats.dark, 0, h * .5, .0); g.add(b, hub); if (out) { g.rotation.x = -Math.PI / 2; b.position.y = h * .55; hub.position.y = 0; g.position.set(0, y, r); } else { b.position.y = 0; g.position.set(0, y, r + .055); } const q = new THREE.Group(); q.add(g); return q; }, at),
  };
  return T;
}

const HULLS = {
  // slim booster that lands on its legs, with a wide nose for cargo
  arrow(K) {
    const T = tools(K), { mats, G, core } = K, r = .5, F = .67, carbon = M.carbon(); core(T, G, r, 7.0, carbon); T.legs(r, 1.0, 2.55, carbon);
    T.lt([[r + .004, 7.0], [r + .004, 7.72]], carbon); T.gridfins(r, 7.36, .30, .44, M.grid('#8d9299'), G, Math.PI / 4); T.hoop(r + .006, 7.72, .012, mats.metal); T.ring(r + .006, 6.88, .10, mats.trim);
    T.lt([[r, 7.72], [r, 8.55]], mats.body); T.pipe(r, 7.8, 8.5, 1.9); T.lt([[r, 8.55], [F, 8.86]], mats.body); T.lt([[F, 8.86], [F, 10.15]], mats.body); T.lt(T.ogive(F, 10.15, 11.6), mats.body); T.ring(F + .006, 8.95, .10, mats.trim); T.ring(F + .004, 10.12, .035, mats.trim);
    for (const s of [0, Math.PI]) T.hug(F, 8.9, 10.15, s + Math.PI / 2, () => .012, () => .006, mats.dark, G, 2, 4); T.bolts(F + .004, 8.9, 40, .018, mats.metal);
    return { R: r, base: .9, top: 11.6, logo: [9.55, F, 1.0], name: [3.75, 6.7, r], rAt: (y) => (y < 8.55 ? r : y < 10.2 ? F : F * .8), cores: [[0, 0, r]] };
  },
  // stainless steel giant: ring by ring, black heat tiles on one side, four flaps
  steel(K) {
    const T = tools(K), { mats, G, mesh } = K, r = .74, S = .748; T.lt([[r, .7], [r, 6.35]], mats.body, 96); for (let y = 1.1; y < 6.3; y += .37) T.hoop(r + .001, y, .0045, mats.metal);
    T.fins(4, Math.PI / 4, () => { const g = new THREE.Group(); T.hug(r, .75, 3.0, 0, (v) => .17 * (1 - v * .45), (v, u) => .13 * Math.sqrt(1 - u * u * .96) * Math.min(1, (1 - v) * 3), mats.body, g, 10, 20); return g; }); T.pipe(r, 3.1, 6.2, 1.2, mats.metal, .03); T.pipe(r, 1.2, 6.2, -1.9, mats.metal, .03); T.ring(r + .006, .92, .30, mats.dark); T.ring(r + .006, 5.62, .13, mats.trim);
    T.gridfins(r, 6.02, .58, .50, M.grid('#8f959c'), G, Math.PI / 4, 1);
    // open ring between the two parts, so the upper engines can light early
    T.lt([[r - .03, 6.35], [r - .03, 6.80]], mats.dark); T.bolts(r - .01, 6.575, 44, .05, mats.metal); { const o = G.children[G.children.length - 1]; o.scale.y = 1; } T.hoop(r, 6.36, .025, mats.metal); T.hoop(r, 6.79, .025, mats.metal); T.fins(22, 0, () => mesh(new THREE.BoxGeometry(.045, .42, .03), mats.metal, 0, 6.575, r));
    T.lt([[r, 6.8], [r, 9.55]], mats.body, 96); for (let y = 7.1; y < 9.6; y += .37) T.hoop(r + .001, y, .0045, mats.metal); const nose = T.ogive(r, 9.55, 12.1, 26, 1.9, .60); T.lt(nose, mats.body, 96);
    const half = (p) => G.add(new THREE.Mesh(K.uvY(new THREE.LatheGeometry(p.map((q) => new THREE.Vector2(...q)), 64, Math.PI * .57, Math.PI * .86)), mats.tile)); half([[S, 6.82], [S, 9.55]]); half(nose.map((q) => [q[0] * 1.010, q[1] + .003]));
    // flaps: steel on the sunny side, tiles on the hot side
    const flap = (pts, y, s, x, lean) => { const g = new THREE.Group(), a = T.fin(pts, .07, mats.trim), b = T.fin(pts.map((q) => [q[0] * 1.004, q[1]]), .03, mats.tile); b.position.z = -.065; g.add(a, b, mesh(new THREE.CapsuleGeometry(.07, (pts[pts.length - 1][1] - pts[0][1]) * .82, 6, 14), mats.body, .01, (pts[pts.length - 1][1] + pts[0][1]) / 2, 0)); g.position.set(x * s, y, -.12); g.scale.x = s; g.rotation.z = lean * s; G.add(g); };
    for (const s of [-1, 1]) { flap([[0, 0], [.62, .04], [.66, .20], [.60, 1.0], [0, 1.72]], 6.95, s, r - .02, 0); flap([[0, 0], [.40, .10], [.42, .22], [.30, .72], [0, 1.02]], 10.15, s, r * .90, .20); }
    for (let i = 0; i < 5; i++) { const a = (i - 2) * .30, w = mesh(new THREE.SphereGeometry(.075, 18, 12), mats.glass, Math.sin(a) * .655, 10.55, Math.cos(a) * .655); w.scale.set(1, 1.5, .5); w.rotation.set(-.18, a, 0, 'YXZ'); G.add(w); } T.hug(r, 9.2, 9.42, .95, () => .2, () => .004, mats.dark, G, 4, 2);
    return { R: r, base: .7, top: 12.1, logo: [8.35, r, 1.12], name: [2.0, 5.35, r], rAt: (y) => (y < 9.6 ? r : r * .8), cores: [[0, 0, r]], wide: 1.6 };
  },
  // three-stage Moon rocket: black and white blocks to see it turn, ribbed joints, escape tower
  capsule(K) {
    const T = tools(K), { mats, G, mesh, cyl } = K, A = .68, B = .45, C = .29, W = K.paper; const roll = (y0, y1, n, r = A, o = 0) => { for (let i = 0; i < n; i++) T.hug(r, y0, y1, o + i * TAU / n, () => Math.PI / n / 2, () => .004, mats.dark, G, 10, 2); };
    T.lt([[A, .95], [A, 2.95]], mats.body, 96); roll(.98, 1.75, 4, A, Math.PI / 4); T.ribbed([[A + .004, 2.95], [A + .004, 3.35]], W); T.lt([[A, 3.35], [A, 3.85]], mats.body, 96); T.ribbed([[A + .004, 3.85], [A + .004, 4.45]], W, G, 4); T.hoop(A + .006, 4.15, .014, mats.metal); T.ring(A + .008, 3.80, .09, mats.trim);
    // round engine covers and fins at the bottom
    T.fins(4, Math.PI / 4, () => { const g = new THREE.Group(), c = mesh(new THREE.CylinderGeometry(.05, .27, .95, 28, 1, false), mats.body, 0, 1.22, A - .02); c.scale.z = .85; const f = T.fin([[A + .10, 1.42], [A + .56, 1.02], [A + .58, .80], [A + .14, .82]], .05, mats.trim); f.rotation.y = -Math.PI / 2; g.add(c, f); return g; });
    T.lt([[A, 4.45], [A, 6.15]], mats.body, 96); T.ribbed([[A + .004, 6.15], [A + .004, 6.42]], W); T.ribbed([[A, 6.42], [B, 7.15]], W, G, 4, 1); T.pipe(A, 1.9, 3.8, 1.3); T.pipe(A, 1.9, 3.8, -1.3); T.pipe(A, 4.5, 6.1, 1.3); T.pipe(A, 4.5, 6.1, -1.3); T.hoop(A + .004, 4.46, .012, mats.metal);
    T.lt([[B, 7.15], [B, 8.35]], mats.body, 72); T.ring(B + .006, 7.24, .10, mats.trim); T.ribbed([[B + .004, 8.18], [B + .004, 8.42]], W); T.ring(B + .008, 8.49, .13, mats.dark); T.pipe(B, 7.3, 8.15, 1.7, mats.body, .022);
    T.lt([[B, 8.55], [C, 9.62]], mats.body, 72); T.hoop((B + C) / 2, 9.08, .006, mats.dark); T.lt([[C, 9.62], [C, 10.25]], new THREE.MeshStandardMaterial({ color: '#c3c8cd', metalness: .95, roughness: .28, side: THREE.DoubleSide }), 64); for (let i = 0; i < 4; i++) { const a = i * TAU / 4, q = mesh(new THREE.BoxGeometry(.09, .12, .03), mats.metal, Math.sin(a) * C, 9.98, Math.cos(a) * C); q.rotation.y = a; G.add(q); } T.lt([[C + .004, 10.25], [C + .004, 10.29], [.055, 10.74], [.05, 10.78]], mats.body, 64); { const w = mesh(new THREE.BoxGeometry(.09, .08, .03), mats.glass, 0, 10.46, .20); w.rotation.x = -.5; G.add(w); } T.tower(.075, 10.74, 11.95, mats.body, mats.trim);
    return { R: A, base: .9, top: 11.95, logo: [2.42, A, .98], name: [4.55, 6.08, A], rAt: (y) => (y < 6.45 ? A : y < 7.15 ? A * .85 : y < 8.55 ? B : y < 9.62 ? (B + C) / 2 : C), cores: [[0, 0, A]] };
  },
  // three landing boosters side by side
  heavy(K) {
    const T = tools(K), { mats, G, core, mesh, solid } = K, r = .43, F = .60, D = .985, carbon = M.carbon(); core(T, G, r, 7.0, carbon); T.lt([[r + .004, 7.0], [r + .004, 7.62]], carbon); T.ring(r + .006, 6.88, .10, mats.trim); T.hoop(r + .006, 7.62, .012, mats.metal);
    T.lt([[r, 7.62], [r, 8.5]], mats.body); T.lt([[r, 8.5], [F, 8.8]], mats.body); T.lt([[F, 8.8], [F, 10.0]], mats.body); T.lt(T.ogive(F, 10.0, 11.35), mats.body); T.ring(F + .006, 8.89, .10, mats.trim); T.ring(F + .004, 9.98, .035, mats.trim); T.bolts(F + .004, 8.84, 36, .018, mats.metal);
    if (!solid) for (const s of [-1, 1]) { const g = new THREE.Group(); g.position.x = s * D; G.add(g); core(T, g, r, 6.75, carbon); T.lt([[r + .004, 6.75], [r + .004, 7.2]], carbon, 64, g); T.lt([[r, 7.2], ...T.ogive(r, 7.35, 8.35, 18, 1.8, .6)], mats.body, 64, g); T.ring(r + .006, 7.25, .09, mats.trim, g); T.legs(r, 1.0, 2.4, carbon, g); T.gridfins(r, 6.98, .27, .38, M.grid('#8d9299'), g, Math.PI / 4); }
    else for (const s of [-1, 1]) T.srb(s * D, 0, r, .55, 7.9, 4, mats.white, mats.trim);
    for (const s of [-1, 1]) for (const y of [1.25, 6.95]) for (const z of [-.18, .18]) { T.strut(s * .30, y, z * 1.6, s * (D - .28), y, z * 1.6, .03, mats.dark); }
    return { R: r, base: .9, top: 11.35, logo: [9.42, F, .95], name: [2.9, 6.6, r], rAt: (y) => (y < 8.5 ? r : F), cores: solid ? [[0, 0, r]] : [[0, 0, r], [-D, 0, r], [D, 0, r]], side: solid ? { x: D, z: 0, r, y: .55 } : null, wide: 1.9, stand: .95 };
  },
  // big orange tank, two white boosters, wide white nose
  mega(K) {
    const T = tools(K), { mats, G, mesh } = K, r = .62, F = .66, D = r + .40, q = .30, foam = K.finish || M.foam(), tps = M.tps(); T.lt([[r, .95], [r, 5.05]], foam, 96); T.ring(r - .006, .98, .34, mats.white); for (const y of [2.6, 4.2]) T.hoop(r + .001, y, .010, foam);
    T.ribbed([[r + .006, 5.05], [r + .006, 5.75]], K.finish ? '#d8a04a' : '#b9652f'); T.lt([[r, 5.75], [r, 7.35]], foam, 96); T.hoop(r + .004, 5.05, .013, tps); T.hoop(r + .004, 5.75, .013, tps); T.pipe(r, 1.2, 7.2, .85, tps, .030); T.pipe(r, 1.2, 5.0, -.85, tps, .022); { let i = 0; for (const [a, y] of [[.42, 6.9], [-.5, 6.5], [.55, 5.9], [-.4, 4.75], [.35, 1.55]]) { const b = mesh(new THREE.BoxGeometry(.11 + (i % 2) * .05, .12, .05), tps, Math.sin(a) * r, y, Math.cos(a) * r); b.rotation.y = a; G.add(b); i++; } }
    T.lt([[r, 7.35], [r + .01, 7.42], [F, 7.72]], mats.body, 96); T.lt([[F, 7.72], [F, 9.75]], mats.body, 96); T.lt(T.ogive(F, 9.75, 11.5), mats.body, 96); T.ring(F + .006, 7.86, .11, mats.trim); T.ring(F + .004, 9.72, .04, mats.trim); T.bolts(F + .004, 7.74, 44, .018, mats.metal); for (const s of [1, -1]) T.hug(F, 7.95, 9.7, s * Math.PI / 2, () => .010, () => .006, mats.dark, G, 2, 4);
    for (const s of [-1, 1]) { T.srb(s * D, 0, q, .12, 7.45, 5, mats.white, mats.trim); for (const y of [1.15, 6.35]) for (const z of [-.13, .13]) T.strut(s * (r - .05), y + (y < 2 ? .22 : 0), z * 2, s * (D - q + .02), y, z, .024, mats.white); }
    return { R: r, base: .9, top: 11.5, logo: [8.78, F, 1.12], name: [2.05, 4.85, r], ink: K.finish ? null : '#ffffff', rAt: (y) => (y < 7.4 ? r : F), cores: [[0, 0, r]], side: { x: D, z: 0, r: q, y: .12 }, wide: 1.8, stand: D };
  },
  // space plane on a big orange tank, from NASA's shuttle models. Units there are inches.
  plane(K) {
    const T = tools(K), { mats, G, mesh } = K, k = .0047, H = 2211 * k, zT = -.55, zO = zT + 336.5 * k, sx = 250.5 * k, holder = new THREE.Group(); G.add(holder); const spec = { R: .78, base: .55, top: H, logo: [8.12, .785, .92], logoZ: zT, name: [2.35, 5.35, .503], nameZ: zO + .055, nameFlat: .86, ink: null, rAt: (y) => (y < 7 ? .46 : .785), cores: [], side: { x: sx, z: zT, r: 77 * k, y: .0 }, wide: 2.3, stand: sx, stripeZ: zO + .055,
      mains: [[0, .92, zO + .40, .13], [-.235, .86, zO + .02, .13], [.235, .86, zO + .02, .13]] };
    const yX = (x) => (1557 - 765 + x) * k; // orbiter nose (765) sits 1557 inches above the ground
    const put = (sc) => { if (holder.userData.gone) return; const place = (n, y0, x, z) => { const o = sc.getObjectByName(n).clone(true), g = new THREE.Group(); g.add(o); o.traverse((m) => { if (!m.isMesh) return; m.castShadow = m.receiveShadow = true; const id = m.material.name; m.material = K.shuttleMat(n, id, m.material); }); g.matrixAutoUpdate = false; { const v = (a, b, c) => new THREE.Vector3(a, b, c); if (n === 'tank') g.matrix.makeBasis(v(0, k, 0), v(0, 0, k), v(k, 0, 0)); else g.matrix.makeBasis(v(0, k, 0), v(-k, 0, 0), v(0, 0, k)); g.matrix.setPosition(x, y0, z); } g.matrixWorldNeedsUpdate = true; holder.add(g); return g; };
      place('orbiter', yX(0), 0, zO); place('tank', H - 939 * k, 0, zT + 23 * k); place('srb', 891 * k, -sx, zT); place('srb', 891 * k, sx, zT); };
    if (shuttle) put(shuttle); else loadShuttle().then(put).catch(() => {}); spec.gone = () => { holder.userData.gone = 1; };
    // closed doors over the cargo hold
    const door = (r2, y0, y1, m) => { const g = new THREE.CylinderGeometry(r2, r2, y1 - y0, 40, 1, true, -1.42, 2.84), o = mesh(K.uvY(g), m, 0, (y0 + y1) / 2, zO + .055); o.scale.z = .86; G.add(o); return o; }; const d0 = yX(-313), d1 = yX(430); door(.499, d0, d1, mats.body); for (let i = 0; i <= 4; i++) { const y = d0 + (d1 - d0) * i / 4, o = mesh(new THREE.TorusGeometry(.500, .0035, 6, 48, 2.84), mats.dark, 0, y, zO + .055); o.rotation.set(-Math.PI / 2, 0, 0); o.rotation.z = Math.PI / 2 - 1.42 - Math.PI / 2 + Math.PI; o.scale.y = .86; o.visible = false; G.add(o); }
    { const o = mesh(new THREE.BoxGeometry(.010, d1 - d0, .010), mats.dark, 0, (d0 + d1) / 2, zO + .055 + .499 * .86); G.add(o); }
    for (const s of [-1, 1]) { T.strut(s * .30, yX(-420), zO - .55, s * .42, yX(-420) - .12, zT + .62, .03, mats.white); T.strut(s * .30, yX(-420), zO - .55, s * .16, yX(-420) - .30, zT + .72, .025, mats.white); T.strut(s * .06, yX(470), zO - .42, s * .20, yX(470) - .10, zT + .74, .022, mats.white); }
    return spec;
  },
};
/** Builds one rocket into K.G and tells where its engines, name, badge and boosters are. */
export const buildHull = (id, K) => (HULLS[id] || HULLS.arrow)(K);
/** Two solid boosters for a rocket that has none of its own. */
export const addBoosters = (K, x, r, y0, y1) => { const T = tools(K); for (const s of [-1, 1]) { T.srb(s * x, 0, r, y0, y1, 4, K.mats.white, K.mats.trim); for (const y of [1.6, 5.4]) for (const z of [-.1, .1]) T.strut(s * (x - r - .16), y, z, s * (x - r + .03), y, z, .028, K.mats.dark); } return { x, z: 0, r, y: y0 }; };
export { X as skins };
