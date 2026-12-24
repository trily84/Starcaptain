// Player pictures: an astronaut in a real NASA suit, with a face behind the glass, a mission patch and a name tag.
// An avatar is saved as small numbers: { face, suit, color, visor, badge }. The finished portrait is saved next to it as a small picture.
// Suits: NASA 3D Resources. Faces: Microsoft Rocketbox (MIT license). Both were cut down to head and chest (models/crew).
import { THREE, renderer, envMap, size, freeRect, centerIn, fitDist, canvasTex, starfield, glow, getStage } from './core.js';
import { drawLogo, LOGOS } from './ships.js';

export const FACES = 16;
export const SUITS = [['launch', 'Launch suit'], ['planet', 'Planet suit'], ['silver', 'Classic suit']];
export const COLORS = ['#e8590c', '#1c56b8', '#b3161f', '#e3e7ea', '#20242b', '#1f7a4d', '#5b34a8', '#e0a20f'];
export const VISORS = [['Clear', '#cfe6ff'], ['Gold', '#e0a030'], ['Blue', '#2f7de0'], ['Mirror', '#c58a2a']];
const LIM = { face: FACES, suit: 3, color: 8, visor: 4, badge: 10 };

/** Checks an avatar from a save or from the internet. */
export const clean = (a) => { if (!a || typeof a !== 'object' || !('face' in a)) return null; const o = {}; for (const k in LIM) { const n = +a[k]; o[k] = Number.isInteger(n) && n >= 0 && n < LIM[k] ? n : 0; } return o; };
export const okPicture = (u) => typeof u === 'string' && u.length < 40000 && /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(u);
export const random = () => { const o = {}; for (const k in LIM) o[k] = (Math.random() * LIM[k]) | 0; if (o.visor === 3) o.visor = 0; return o; };

// ---------- loading the packed models ----------
const cache = new Map(), once = (k, f) => { if (!cache.has(k)) cache.set(k, f().catch((e) => { cache.delete(k); throw e; })); return cache.get(k); };
const model = (n) => once('m' + n, async () => {
  const r = await fetch(`models/crew/${n}.bin`); if (!r.ok) throw new Error(n); const b = await r.arrayBuffer(), hl = new DataView(b).getUint32(0, true), h = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, hl))), out = {}; let at = 4 + hl; const take = (T, c) => { const a = new T(b, at, c); at += Math.ceil(a.byteLength / 4) * 4; return a; };
  for (const p of h.parts) { const g = new THREE.BufferGeometry(), q = take(Int16Array, p.v * 3), f = new Float32Array(p.v * 3); for (let i = 0; i < f.length; i++) f[i] = q[i] / 32767 * h.s + h.o[i % 3]; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); if (p.nm) g.setAttribute('normal', new THREE.BufferAttribute(take(Int8Array, p.v * 4), 4, true)); if (p.uv) g.setAttribute('uv', new THREE.BufferAttribute(take(Uint16Array, p.v * 2), 2, true)); g.setIndex(new THREE.BufferAttribute(take(p.v > 65535 ? Uint32Array : Uint16Array, p.i), 1)); out[p.n] = g; }
  return out; });
const L = new THREE.TextureLoader(), pic = (u, srgb = true) => once(u, async () => { const t = await L.loadAsync('models/crew/' + u); if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; });

// ---------- materials ----------
/** Suit cloth: big soft folds, small wrinkles and a woven grain, worked out from the position, so no picture is needed. */
function cloth(color, o = {}) {
  const m = new THREE.MeshPhysicalMaterial({ color, roughness: .82, metalness: 0, sheen: .35, sheenRoughness: .6, sheenColor: new THREE.Color(color).lerp(new THREE.Color('#fff'), .5), ...o.m });
  m.onBeforeCompile = (s) => { s.uniforms.fold = { value: o.fold ?? 1 }; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vO;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvO=position;');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>
varying vec3 vO;uniform float fold;
float h3(vec3 p){p=fract(p*.3183+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float n3(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(h3(i),h3(i+vec3(1,0,0)),f.x),mix(h3(i+vec3(0,1,0)),h3(i+vec3(1,1,0)),f.x),f.y),mix(mix(h3(i+vec3(0,0,1)),h3(i+vec3(1,0,1)),f.x),mix(h3(i+vec3(0,1,1)),h3(i+vec3(1,1,1)),f.x),f.y),f.z);}
float ht(vec3 p){vec3 w=p+.05*vec3(n3(p*9.),n3(p*9.+7.),n3(p*9.+13.));float a=1.-abs(2.*n3(w*vec3(8.,26.,8.))-1.),b=1.-abs(2.*n3(w*vec3(24.,52.,24.)+3.)-1.);return a*a*a*.0042+b*b*.0012+n3(p*vec3(420.,420.,420.))*.00022;}`)
      .replace('#include <color_fragment>', '#include <color_fragment>\nfloat hh=ht(vO)/.0056;diffuseColor.rgb*=mix(1.,.72+.36*hh,fold)*(.94+.12*n3(vO*14.));')
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
{float H=ht(vO)*fold;vec3 sx=dFdx(-vViewPosition),sy=dFdy(-vViewPosition),r1=cross(sy,normal),r2=cross(normal,sx);float d=dot(sx,r1);vec3 g=sign(d)*(dFdx(H)*r1+dFdy(H)*r2);normal=normalize(abs(d)*normal-g*1.15);}`); };
  return m;
}
const std = (color, roughness, metalness, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o });
const EYE = { launch: [0, 1.80, -.035, 1.0], planet: [0, 2.025, .03, 1.42], silver: [0, 1.875, .0, 1.06] }, ROOM = { launch: [.142, .150, .165], planet: [.20, .165, .20], silver: [.128, .140, .150] };

export async function build(a, name) {
  const suit = SUITS[a.suit][0], [S, F, skin, bump] = await Promise.all([model(suit), model('f' + a.face), pic(`f${a.face}.jpg`), pic(`f${a.face}n.jpg`, false)]), hair = F.hair ? await pic(`f${a.face}h.webp`) : null;
  const G = new THREE.Group(), c = COLORS[a.color], own = [], add = (g, m, par = G) => { const o = new THREE.Mesh(g, m); own.push(m); par.add(o); return o; }, light = new THREE.Color(c).getHSL({}).l > .8;
  const white = '#c6cacd', steel = std('#aab2ba', .28, .95), black = std('#15181c', .55, .1), accent = light ? '#2a62b8' : c;
  const cloths = { body: suit === 'launch' ? cloth(c, { fold: .75 }) : suit === 'silver' ? cloth(a.color === 3 ? '#b9c0c7' : '#c3c9ce', { m: { metalness: .72, roughness: .42, sheen: 0 } }) : cloth(white, { fold: .7 }), shell: cloth(white, { fold: .22, m: { roughness: .55, sheen: 0 } }) };
  const mats = { body: cloths.body, shell: cloths.shell, helmet: std('#dfe2e4', .28, .05, { side: THREE.DoubleSide }), metal: steel, trim: suit === 'launch' ? std('#2b2f35', .5, .6) : std(accent, .6, .1), strap: cloth(accent, { fold: .4 }), seal: black, collar: std(accent, .35, .6), glove: black, patch: cloth(accent, { fold: .3 }) };
  for (const n in S) if (mats[n]) add(S[n], mats[n]);
  if (suit === 'planet') { const l = add(new THREE.SphereGeometry(1, 40, 28), std('#9aa3ab', .8, 0, { side: THREE.BackSide })); l.position.set(0, 2.03, 0); l.scale.set(.238, .235, .236); own.push(l.geometry); const q = add(new THREE.TorusGeometry(.158, .024, 14, 56), steel); q.position.set(0, 1.838, .045); q.rotation.x = Math.PI / 2 - .12; own.push(q.geometry); const d = add(new THREE.TorusGeometry(.128, .022, 12, 48), black); d.position.set(0, 1.850, .045); d.rotation.x = Math.PI / 2 - .12; own.push(d.geometry); }
  // patch and name tag, sewn on the chest
  const sew = (n, t, r = .75) => { if (S[n]) { const o = add(S[n], new THREE.MeshStandardMaterial({ map: t, roughness: r, transparent: true, alphaTest: .35, polygonOffset: true, polygonOffsetFactor: -2 })); o.renderOrder = 2; } };
  sew('badge', canvasTex(256, 256, (g) => { g.translate(128, 128); const disc = (r, f) => { g.beginPath(); g.arc(0, 0, r, 0, 7); g.fillStyle = f; g.fill(); }; disc(126, '#f4f4ef'); disc(114, light ? '#1c3f86' : c === '#e8590c' ? '#14233f' : '#14233f'); g.strokeStyle = '#e8b43a'; g.lineWidth = 5; g.beginPath(); g.arc(0, 0, 100, 0, 7); g.stroke(); g.fillStyle = '#fff'; for (const [x, y, r] of [[-62, -52, 3], [58, -62, 4], [70, 30, 3], [-72, 26, 4], [-34, 76, 3], [40, 74, 3]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); } drawLogo(g, LOGOS[a.badge] || 'star', 118, '#fff'); g.globalAlpha = .10; g.strokeStyle = '#000'; g.lineWidth = 1; for (let i = -128; i < 128; i += 4) { g.beginPath(); g.moveTo(i, -128); g.lineTo(i + 40, 128); g.stroke(); } }));
  sew('tag', canvasTex(512, 164, (g) => { g.fillStyle = '#10141b'; g.beginPath(); g.roundRect(3, 3, 506, 158, 26); g.fill(); g.strokeStyle = '#e8b43a'; g.lineWidth = 7; g.beginPath(); g.roundRect(14, 14, 484, 136, 20); g.stroke(); const t = String(name || 'Captain').toUpperCase().slice(0, 14); let f = 92; do g.font = `800 ${f}px Lexend, sans-serif`; while (g.measureText(t).width > 440 && (f -= 4) > 24); g.fillStyle = '#f6f3e6'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(t, 256, 88); }));
  // the face inside the helmet: hair that is too big for the helmet is pressed in
  const H = new THREE.Group(), [ex, ey, ez, es] = EYE[suit], R = ROOM[suit]; H.position.set(ex, ey, ez); H.scale.setScalar(es * (a.face === 0 || a.face === 1 || a.face === 4 || a.face === 6 ? 1.07 : 1)); G.add(H); const k = H.scale.x;
  const fit = (g0) => { const g = g0.clone(), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i) * k, y = p.getY(i) * k - .005, z = p.getZ(i) * k + .055, l = Math.hypot(x / R[0], y / R[1], z / R[2]); if (l > 1 && y > -.10) p.setXYZ(i, x / l / k, (y / l + .005) / k, (z / l - .055) / k); } own.push(g); return g; };
  add(fit(F.head), new THREE.MeshPhysicalMaterial({ map: skin, normalMap: bump, normalScale: new THREE.Vector2(.8, .8), roughness: .56, sheen: .25, sheenColor: new THREE.Color('#ff9a7a'), sheenRoughness: .5 }), H);
  if (F.hair && hair) { const h = add(fit(F.hair), std('#fff', .6, 0, { map: hair, transparent: true, alphaTest: .12, side: THREE.DoubleSide }), H); h.renderOrder = 1; }
  // glass
  const V = [{ color: '#dcecff', opacity: .10, roughness: .02, metalness: 0 }, { color: '#e39a22', opacity: .36, roughness: .05, metalness: .7 }, { color: '#2f7de0', opacity: .34, roughness: .05, metalness: .5 }, { color: '#d08a22', opacity: 1, roughness: .07, metalness: 1 }][a.visor];
  if (S.visor) { const v = add(S.visor, new THREE.MeshPhysicalMaterial({ ...V, transparent: a.visor < 3, clearcoat: 1, clearcoatRoughness: .02, envMapIntensity: a.visor === 3 ? 2.2 : 1.7, depthWrite: a.visor === 3 })); v.renderOrder = 5; }
  G.userData = { head: H, free: () => own.forEach((o) => { if (o.map && o.map.isCanvasTexture) o.map.dispose(); o.dispose(); }) }; return G;
}

const lights = (s) => { s.environment = envMap; s.environmentIntensity = .42; const k = new THREE.DirectionalLight('#fff0dd', 2.5), r = new THREE.DirectionalLight('#4fa3ff', 3.4), l = new THREE.DirectionalLight('#ff9d5c', 1.1), f = new THREE.PointLight('#fff3e4', .22, 1.2, 1.4); k.position.set(-2.2, 2.6, 4); r.position.set(3, 2.2, -2.6); l.position.set(-3.4, .8, -2); f.position.set(0, 1.78, .36); s.add(k, r, l, f); };
const backdrop = (c) => canvasTex(256, 256, (g) => { const q = g.createRadialGradient(128, 104, 8, 128, 128, 190), m = new THREE.Color(c).lerp(new THREE.Color('#2a5c9c'), .7); q.addColorStop(0, '#' + m.clone().multiplyScalar(.95).getHexString()); q.addColorStop(.55, '#12233d'); q.addColorStop(1, '#060a13'); g.fillStyle = q; g.fillRect(0, 0, 256, 256); g.fillStyle = '#fff'; for (let i = 0; i < 26; i++) { g.globalAlpha = .2 + (i * 37 % 10) / 16; const z = i % 5 ? 1 : 1.8; g.fillRect((i * 97) % 256, (i * 61) % 256, z, z); } });

/** The finished portrait as a small JPEG: this is what the player cards show, so the first screen needs no 3D models. */
export async function portrait(a, name, px = 224, q = .84) {
  const g = await build(a, name), s = new THREE.Scene(), c = new THREE.PerspectiveCamera(17, 1, .05, 60); lights(s); s.add(g); g.rotation.y = .30; g.userData.head.rotation.y = -.10; s.background = backdrop(COLORS[a.color]); const y = a.suit === 1 ? 1.96 : a.suit === 2 ? 1.83 : 1.745; c.position.set(0, y + .04, a.suit === 1 ? 2.75 : 2.1); c.lookAt(0, y, 0);
  const pr = renderer.getPixelRatio(), n = Math.min(px * 2, size.w * pr, size.h * pr) | 0, H = renderer.domElement.height, sc = renderer.getScissorTest(), cv = document.createElement('canvas'); cv.width = cv.height = px;
  renderer.setScissorTest(true); renderer.setScissor(0, 0, n / pr, n / pr); renderer.setViewport(0, 0, n / pr, n / pr); renderer.render(s, c); const x = cv.getContext('2d'); x.imageSmoothingQuality = 'high'; x.drawImage(renderer.domElement, 0, H - n, n, n, 0, 0, px, px);
  renderer.setScissorTest(sc); renderer.setViewport(0, 0, size.w, size.h); g.userData.free(); s.background.dispose(); const st = getStage(); if (st) { if (st.render) st.render(); else renderer.render(st.scene, st.camera); } return cv.toDataURL('image/jpeg', q);
}

/** The big astronaut on the "make your astronaut" screen. */
export function avatarStage(get, panel, name, busy) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, .05, 4000); lights(scene); scene.add(starfield(1200, 2600)); const gl = glow('#2f7fd8', 3.4, .5); gl.position.set(0, 1.8, -1.6); scene.add(gl); const h = new THREE.Group(); scene.add(h); let g = null, turn = 0, want = 0, n = 0, dead = false, cy = 1.7;
  const api = { scene, camera, async rebuild() { const id = ++n; busy(true); try { const x = await build(get(), name); if (dead || id !== n) return x.userData.free(); if (g) { h.remove(g); g.userData.free(); } g = x; h.add(g); } catch { if (id === n) return busy(false, true); } if (id === n) busy(false); }, dragBy(dx) { want = Math.max(-1.6, Math.min(1.6, want + dx * .010)); },
    update(dt, t) { want *= Math.exp(-dt * .45); turn += (want - turn) * Math.min(1, dt * 8); const f = freeRect(panel()), s = get().suit, y = s === 1 ? 1.84 : s === 2 ? 1.74 : 1.66; cy += (y - cy) * Math.min(1, dt * 5); const d = fitDist(camera, f, s === 1 ? .50 : .40, .36); camera.position.set(0, cy + .05, d); camera.lookAt(0, cy, 0); centerIn(camera, f); h.rotation.y = turn + .20 + Math.sin(t * .6) * .12; h.position.y = Math.sin(t * 1.2) * .004; if (g) { const q = g.userData.head; q.rotation.y = -.10 + Math.sin(t * .47) * .13 - turn * .15; q.rotation.x = Math.sin(t * .8) * .025; } },
    dispose() { dead = true; if (g) { h.remove(g); g.userData.free(); } } };
  api.rebuild(); return api;
}
