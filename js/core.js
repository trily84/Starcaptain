// Shared 3D helpers: one renderer, one "stage" on screen at a time.
import * as THREE from '../lib/three.module.min.js';
import { RoomEnvironment } from '../lib/RoomEnvironment.js';

export const canvas = document.getElementById('gl');
export const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'default' });
renderer.toneMapping = THREE.ACESFilmicToneMapping;
renderer.toneMappingExposure = 1.05;
// Keep the phone cool: 30 pictures a second, 1.5 dots per point, and nothing drawn where a panel hides it.
export const FPS = 30;
export let maxRatio = Math.min(window.devicePixelRatio || 1, 1.5);
renderer.setPixelRatio(maxRatio);
const pm = new THREE.PMREMGenerator(renderer);
export const envMap = pm.fromScene(new RoomEnvironment(), 0.04).texture;

renderer.shadowMap.enabled = true; renderer.shadowMap.autoUpdate = false; renderer.shadowMap.type = THREE.PCFSoftShadowMap;
export const SKY = `vec3 sky(vec3 d,vec3 s,float h){float y=max(d.y,0.);vec3 z=mix(vec3(.10,.27,.62),vec3(.004,.010,.035),h),m=mix(vec3(.34,.56,.88),vec3(.02,.06,.18),h),o=mix(vec3(.92,.90,.86),vec3(.36,.58,.86),h);vec3 c=mix(o,m,smoothstep(0.,mix(.16,.10,h),y));c=mix(c,z,smoothstep(.08,mix(.75,.35,h),y));float g=max(0.,dot(d,s));c+=vec3(1.,.72,.42)*(pow(g,6.)*.22+pow(g,40.)*.45)*(1.-.7*h);return c;}`;
export const SUN = new THREE.Vector3(-.62, .5, .62).normalize();
/** Morning sky with a real sun, used both as the backdrop and as what shiny metal reflects. */
export function skyDome(sunDisc = 0) {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { h: { value: 0 }, s: { value: SUN }, k: { value: sunDisc } }, vertexShader: `varying vec3 p;void main(){p=position;vec4 q=projectionMatrix*modelViewMatrix*vec4(position,1.);gl_Position=q.xyww;}`,
    fragmentShader: SKY + `uniform float h,k;uniform vec3 s;varying vec3 p;float hs(vec2 a){return fract(sin(dot(a,vec2(127.1,311.7)))*43758.5);}float ns(vec2 a){vec2 i=floor(a),f=fract(a);f=f*f*(3.-2.*f);return mix(mix(hs(i),hs(i+vec2(1,0)),f.x),mix(hs(i+vec2(0,1)),hs(i+vec2(1,1)),f.x),f.y);}float fb(vec2 a){float v=0.,w=.5;for(int i=0;i<5;i++){v+=w*ns(a);a=mat2(1.6,1.2,-1.2,1.6)*a;w*=.5;}return v;}
void main(){vec3 d=normalize(p);vec3 c=sky(d,s,h);if(d.y>.01){vec2 q=d.xz/(d.y+.12);float w=fb(q*vec2(1.1,2.6)+fb(q*1.3)*1.4);float ci=smoothstep(.48,.86,w)*smoothstep(.02,.22,d.y)*(1.-h);c=mix(c,vec3(1.02,.99,.96),ci*.62);}float g=dot(d,s);c+=vec3(1.,.93,.8)*smoothstep(.9994,.9998,g)*14.;c+=vec3(1.,.95,.85)*k*smoothstep(.985,.995,g);if(k>0.&&d.y<0.)c=mix(vec3(.62,.63,.60),vec3(.20,.21,.18),smoothstep(0.,-.35,d.y));gl_FragColor=vec4(c,1.);#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}`.replace(';#include', ';\n#include') });
  const o = new THREE.Mesh(new THREE.SphereGeometry(1, 48, 32), m); o.frustumCulled = false; return o;
}
let dayE, spaceE;
export function dayEnv() { if (!dayE) { const s = new THREE.Scene(), d = skyDome(22); d.scale.setScalar(50); s.add(d); dayE = pm.fromScene(s, .008, .1, 200).texture; } return dayE; }
/** Reflections in orbit: black sky, one hard bright sun, and the blue Earth filling the view below. */
export function spaceEnv() { if (!spaceE) { const s = new THREE.Scene(); s.add(new THREE.Mesh(new THREE.SphereGeometry(50, 48, 32), new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `varying vec3 p;void main(){vec3 d=normalize(p);float e=smoothstep(.02,-.25,d.y);vec3 c=mix(vec3(.004,.005,.01),vec3(.16,.34,.62)+.25*sin(d.x*9.+sin(d.z*7.)*2.)*vec3(.5,.55,.6),e);c+=vec3(.25,.5,1.)*exp(-pow((d.y+.02)*14.,2.))*.7;c+=vec3(1.,.96,.9)*40.*smoothstep(.985,.993,dot(d,normalize(vec3(.4,.55,.75))));gl_FragColor=vec4(c,1.);}` }))); spaceE = pm.fromScene(s, .01, .1, 200).texture; } return spaceE; }
export const size = { w: innerWidth, h: innerHeight };
let stage = null, last = 0, slow = 0, count = 0, drawn = 0;
export const clip = { on: false, x: 0, y: 0, w: 0, h: 0 }; // the visible part, measured from the bottom left
export const getStage = () => stage;
export function setStage(s) {
  if (stage && stage.dispose) stage.dispose();
  if (stage && stage.scene) free(stage.scene);
  stage = s; count = 0; resize();
}
function free(scene) {
  scene.traverse((o) => {
    if (o.geometry) o.geometry.dispose();
    for (const m of [].concat(o.material || [])) { if (m.map && m.map.userData.own) m.map.dispose(); m.dispose(); }
  });
}
export function resize() {
  size.w = innerWidth; size.h = innerHeight;
  renderer.setSize(size.w, size.h, false);
  if (stage && stage.camera) { stage.camera.aspect = size.w / size.h; stage.camera.updateProjectionMatrix(); }
  drawn = 0; if (stage && stage.resize) stage.resize();
}
addEventListener('resize', resize);
export function frame(ms) {
  if (ms - last * 1000 < 1000 / FPS - 5) return;
  const t = ms / 1000, raw = t - last, dt = Math.min(0.05, raw || 0.016); last = t;
  if (!stage) return;
  // Older tablets: lower the resolution a little if frames are slow.
  if (raw > 0.045 && raw < 0.5) slow++; else slow = Math.max(0, slow - 1);
  if (slow > 30 && maxRatio > 0.8) { maxRatio = Math.max(0.75, maxRatio * 0.8); renderer.setPixelRatio(maxRatio); resize(); slow = 0; }
  // A still background behind a menu needs only one picture (repeated now and then in case the phone dropped it).
  if (stage.still && drawn && t - drawn < 2) return; drawn = t;
  stage.update(dt, t);
  const p = document.querySelector('#ui .panel'), b = p && p.getBoundingClientRect(); clip.on = !!(b && b.height);
  if (clip.on) { const side = b.width < size.w * .8; clip.x = 0; clip.w = side ? Math.min(size.w, Math.ceil(b.left) + 28) : size.w; clip.h = side ? size.h : Math.min(size.h, Math.ceil(b.top) + 28); clip.y = size.h - clip.h; renderer.setScissor(clip.x, clip.y, clip.w, clip.h); }
  renderer.setScissorTest(clip.on);
  if (count++ % 2 === 0) renderer.shadowMap.needsUpdate = true; // shadows move slowly, every other picture is enough
  if (stage.render) stage.render(); else renderer.render(stage.scene, stage.camera);
}
export function startLoop() { renderer.setAnimationLoop(frame); }

/** Free part of the screen that no panel covers. */
export function freeRect(panel) {
  const W = size.w, H = size.h; if (!panel) return { x: 0, y: 0, w: W, h: H };
  const b = panel.getBoundingClientRect(), top = 56;
  if (b.width < W * 0.8) return { x: 0, y: top, w: Math.max(80, b.left), h: H - top };
  return { x: 0, y: top, w: W, h: Math.max(80, b.top - top) };
}
/** Slide the picture so its middle lands in the middle of the free part. */
export function centerIn(cam, f) {
  cam.setViewOffset(size.w, size.h, size.w / 2 - (f.x + f.w / 2), size.h / 2 - (f.y + f.h / 2), size.w, size.h);
}
/** Distance needed for something of half-height hh and half-width hw to fit in the free part. */
export function fitDist(cam, f, hh, hw = hh) {
  const k = Math.tan(cam.fov * Math.PI / 360) / (size.h / 2);
  return Math.max(hh / (k * f.h / 2), hw / (k * f.w / 2));
}

const loader = new THREE.TextureLoader(), cache = new Map();
export function tex(name, srgb = true) {
  const key = name + srgb; if (cache.has(key)) return cache.get(key);
  const t = loader.load(name.includes('.') ? name : `img/${name}.jpg`, () => { (t.userData.twins || []).forEach((c) => { c.needsUpdate = true; }); });
  if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = THREE.RepeatWrapping; t.anisotropy = 4;
  cache.set(key, t); return t;
}
/** A second copy of a picture with its own tiling. It waits for the picture if that is still loading. */
export function twin(t, x, y = x) { const c = t.clone(); c.userData = { own: 1 }; c.wrapS = c.wrapT = THREE.RepeatWrapping; c.repeat.set(x, y); if (t.image) c.needsUpdate = true; else { c.version = 0; (t.userData.twins ||= []).push(c); } return c; }
export function canvasTex(w, h, draw) {
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; t.userData.own = 1; return t;
}
let glowT, softT;
export function glowTex() {
  return glowT ||= keep(canvasTex(128, 128, (g) => { const r = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(.12, 'rgba(255,255,255,.75)'); r.addColorStop(.35, 'rgba(255,255,255,.22)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); }));
}
export function softTex() {
  return softT ||= keep(canvasTex(128, 128, (g) => { for (let i = 0; i < 26; i++) { const a = i * 2.4, d = 26 * Math.sqrt(i / 26), x = 64 + Math.cos(a) * d, y = 64 + Math.sin(a) * d, R = 20 + (i * 7 % 16);
    const r = g.createRadialGradient(x, y, 0, x, y, R); r.addColorStop(0, 'rgba(255,255,255,.13)'); r.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = r; g.fillRect(0, 0, 128, 128); } }));
}
const keep = (t) => { t.userData.own = 0; return t; };
export function glow(color, s, opacity = 1) {
  const m = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTex(), color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity, toneMapped: false }));
  m.scale.setScalar(s); return m;
}
export const rand = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

export function points(pos, col, siz, { map = glowTex(), scale = 1, opacity = 1, depthTest = true } = {}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('aS', new THREE.BufferAttribute(siz, 1));
  const m = new THREE.ShaderMaterial({ uniforms: { map: { value: map }, k: { value: scale }, o: { value: opacity }, h: { value: 1 } }, transparent: true, depthWrite: false, depthTest, blending: THREE.AdditiveBlending,
    vertexShader: `attribute float aS;attribute vec3 color;varying vec3 vC;uniform float k,h;const float mx=90.;void main(){vC=color;vec4 p=modelViewMatrix*vec4(position,1.);gl_Position=projectionMatrix*p;gl_PointSize=clamp(aS*k*h/-p.z,1.,mx);}`,
    fragmentShader: `uniform sampler2D map;uniform float o;varying vec3 vC;void main(){float a=texture2D(map,gl_PointCoord).a;gl_FragColor=vec4(vC*a*o,1.);}` });
  const p = new THREE.Points(g, m); p.onBeforeRender = () => { m.uniforms.h.value = renderer.domElement.height * 0.6; }; p.frustumCulled = false; return p;
}
/** Far background: colored stars plus a faint band of the Milky Way. */
export function starfield(R = 900, n = 2600, seed = 7) {
  const r = rand(seed), pos = new Float32Array(n * 3), col = new Float32Array(n * 3), s = new Float32Array(n), v = new THREE.Vector3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    v.set(r() * 2 - 1, (r() * 2 - 1) * (i % 3 ? 1 : .22), r() * 2 - 1); if (v.lengthSq() < .01) v.set(1, 0, 0);
    v.normalize(); v.applyAxisAngle(new THREE.Vector3(0, 0, 1), .5).multiplyScalar(R).toArray(pos, i * 3);
    c.setHSL([.6, .58, .1, .08, .62][i % 5], .55, .55 + r() * .4).multiplyScalar(.35 + r() ** 3 * 1.6).toArray(col, i * 3); s[i] = R * (.0045 + r() ** 8 * .02);
  }
  const g = new THREE.Group(); g.add(points(pos, col, s));
  const m = 90, p2 = new Float32Array(m * 3), c2 = new Float32Array(m * 3), s2 = new Float32Array(m);
  for (let i = 0; i < m; i++) { const a = r() * 6.283; v.set(Math.cos(a), (r() - .5) * .22, Math.sin(a)).normalize().applyAxisAngle(new THREE.Vector3(0, 0, 1), .5).multiplyScalar(R).toArray(p2, i * 3); c.setHSL(.6 + r() * .06, .35, .035 + r() * .03).toArray(c2, i * 3); s2[i] = R * .5; }
  const band = points(p2, c2, s2, { map: softTex() }); band.material.vertexShader = band.material.vertexShader.replace('90.', '420.'); g.add(band); return g;
}
/** Thin glowing air around a planet. */
export function atmosphere(r, color, k = 1.045, power = 3.2) {
  return new THREE.Mesh(new THREE.SphereGeometry(r * k, 64, 48), new THREE.ShaderMaterial({
    uniforms: { c: { value: new THREE.Color(color) }, l: { value: new THREE.Vector3(.8, .35, .85).normalize() }, p: { value: power } }, transparent: true, side: THREE.BackSide, blending: THREE.AdditiveBlending, depthWrite: false,
    vertexShader: `varying vec3 n,w,v;void main(){n=normalize(normalMatrix*normal);w=normalize(mat3(modelMatrix)*normal);vec4 p=modelViewMatrix*vec4(position,1.);v=normalize(-p.xyz);gl_Position=projectionMatrix*p;}`,
    fragmentShader: `uniform vec3 c,l;uniform float p;varying vec3 n,w,v;void main(){float e=clamp(-dot(normalize(n),normalize(v)),0.,1.);float f=smoothstep(0.,.42,e);float a=f*f*(.03+1.1*smoothstep(-.35,.6,dot(normalize(w),l)));gl_FragColor=vec4(c*a*1.1,1.);}` }));
}
export const NOISE = `
float hash(vec3 p){p=fract(p*.3183099+.1);p*=17.;return fract(p.x*p.y*p.z*(p.x+p.y+p.z));}
float noise(vec3 x){vec3 i=floor(x),f=fract(x);f=f*f*(3.-2.*f);return mix(mix(mix(hash(i),hash(i+vec3(1,0,0)),f.x),mix(hash(i+vec3(0,1,0)),hash(i+vec3(1,1,0)),f.x),f.y),mix(mix(hash(i+vec3(0,0,1)),hash(i+vec3(1,0,1)),f.x),mix(hash(i+vec3(0,1,1)),hash(i+vec3(1,1,1)),f.x),f.y),f.z);}
float fbm(vec3 p){float a=.5,s=0.;for(int i=0;i<5;i++){s+=a*noise(p);p=p*2.03+vec3(1.7,9.2,3.1);a*=.5;}return s;}`;
export { THREE };
