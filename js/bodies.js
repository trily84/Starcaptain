// Everything you can visit. makeBody(place) -> {group, update(dt,t), radius, wide, actions}
import { GLTFLoader } from '../lib/GLTFLoader.js';
import { THREE, tex, glow, glowTex, softTex, points, atmosphere, NOISE, rand, canvasTex, size, clip } from './core.js';

const LIGHT = new THREE.Vector3(.8, .35, .85).normalize();
const OUT = `\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n`;
const V3 = (...a) => new THREE.Vector3(...a);

function starMat(color, hot, cell = 3.2, speed = .06) {
  return new THREE.ShaderMaterial({ uniforms: { t: { value: 0 }, a: { value: new THREE.Color(color) }, b: { value: new THREE.Color(hot) }, c: { value: cell }, s: { value: speed } },
    vertexShader: `varying vec3 p,n,v;void main(){p=position;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}`,
    fragmentShader: NOISE + `uniform float t,c,s;uniform vec3 a,b;varying vec3 p,n,v;void main(){vec3 q=normalize(p)*c;float k=fbm(q+vec3(0,t*s,0)+1.4*fbm(q*1.7-vec3(t*s*1.3,0,0)));float g=noise(q*9.+t*s*6.);float e=max(0.,dot(normalize(n),normalize(v)));k=smoothstep(.28,.78,k);vec3 col=mix(a*.42,a,smoothstep(0.,.45,k));col=mix(col,b,smoothstep(.5,1.,k)*.95);col*=.86+.28*g;col=mix(a*1.25,col,smoothstep(0.,.5,e));gl_FragColor=vec4(col*1.55,1.);${OUT}}` });
}
function corona(color, r) {
  const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 }, c: { value: new THREE.Color(color) } },
    vertexShader: `varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: NOISE + `uniform float t;uniform vec3 c;varying vec2 u;void main(){float d=length(u)*3.;float a=atan(u.y,u.x);float n=fbm(vec3(cos(a)*2.6,sin(a)*2.6,d*.7-t*.12));float f=smoothstep(3.,.9,d)*pow(max(.001,1./max(d,.9)),2.6)*(.45+1.25*n);gl_FragColor=vec4(c*f*1.5,1.);}` });
  const o = new THREE.Mesh(new THREE.PlaneGeometry(r * 6, r * 6), m); o.onBeforeRender = (_, __, cam) => {}; return o;
}
function makeStar(p) {
  const g = new THREE.Group(), m = starMat(p.color, p.hot, p.big ? 1.7 : 3.4, p.big ? .035 : .06), s = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), m), c = corona(p.color, 1); g.add(c, s, glow(p.color, 5.5, .35));
  const loops = []; for (let i = 0; i < 7; i++) { const a = i * 2.4, L = new THREE.Mesh(new THREE.TorusGeometry(.06 + (i % 3) * .03, .012, 8, 40, Math.PI), new THREE.MeshBasicMaterial({ color: p.hot, transparent: true, opacity: .4, blending: THREE.AdditiveBlending, toneMapped: false })); L.position.set(Math.cos(a) * .985, Math.sin(a) * .985, (i % 2 ? .1 : -.1)); L.rotation.z = a - Math.PI / 2; L.rotation.y = 0; loops.push(L); s.add(L); }
  return { group: g, radius: 1.35, update(dt, t, cam) { m.uniforms.t.value = c.material.uniforms.t.value = t; s.rotation.y += dt * .04; if (cam) c.quaternion.copy(cam.quaternion); if (p.big) s.scale.setScalar(1 + .025 * Math.sin(t * .8)); loops.forEach((l, i) => l.scale.y = 1 + .25 * Math.sin(t + i)); } };
}
function makeGlobe(p) {
  const g = new THREE.Group(), ax = new THREE.Group(), map = tex(p.tex); g.add(ax); ax.rotation.z = p.tilt ?? .3;
  const smooth = ['jupiter', 'saturn', 'uranus', 'neptune', 'venusclouds', 'titanclouds'].includes(p.tex);
  const mat = new THREE.MeshStandardMaterial({ map, roughness: p.id === 'europa' || p.id === 'enceladus' ? .55 : .95, metalness: 0, envMapIntensity: .0 });
  if (!smooth && p.tex !== 'earth') { mat.bumpMap = map; mat.bumpScale = p.id === 'pluto' || p.id === 'io' ? .8 : 1.5; }
  const s = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), mat); s.scale.y = p.flat || 1; s.rotation.y = { earth: -1.2, mars: 1, jupiter: 3.6, pluto: 0.2, mimas: 0, iapetus: 1.7, miranda: 2.2, triton: 0, ceres: .75 }[p.id] || 0; ax.add(s);
  if (p.atm) ax.add(atmosphere(1, p.atm)); const ups = [];
  if (p.clouds) { const c = new THREE.Mesh(new THREE.SphereGeometry(1.012, 96, 64), new THREE.MeshStandardMaterial({ alphaMap: tex(p.clouds, false), transparent: true, depthWrite: false, roughness: 1, color: '#fff' })); ax.add(c); ups.push((dt) => c.rotation.y += dt * .055); c.rotation.y = -1; }
  if (p.rings) {
    const geo = new THREE.RingGeometry(1.24, 2.27, 160, 1), pos = geo.attributes.position, uv = geo.attributes.uv; for (let i = 0; i < pos.count; i++) uv.setXY(i, (Math.hypot(pos.getX(i), pos.getY(i)) - 1.24) / 1.03, .5);
    const rt = tex('img/saturnrings.png');
    const m = new THREE.ShaderMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, uniforms: { m: { value: rt }, l: { value: LIGHT } }, vertexShader: `varying vec2 u;varying vec3 w,o;void main(){u=uv;w=(modelMatrix*vec4(position,1.)).xyz;o=(modelMatrix*vec4(0.,0.,0.,1.)).xyz;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `uniform sampler2D m;uniform vec3 l;varying vec2 u;varying vec3 w,o;void main(){vec4 c=texture2D(m,vec2(u.x,.5));vec3 d=w-o;float b=dot(d,l);float k=length(d-b*l);float sh=b<0.?smoothstep(.93,1.,k):1.;gl_FragColor=vec4(c.rgb*1.35*(.06+.94*sh),min(1.,c.a*1.15));${OUT}}` });
    const r = new THREE.Mesh(geo, m); r.rotation.x = Math.PI / 2; ax.add(r); ax.rotation.x = .12; ax.rotation.z = .42;
  }
  if (p.thinrings) for (const [r, w, o] of [[1.44, .01, .4], [1.52, .01, .4], [1.6, .012, .45], [1.7, .03, .75]]) { const q = new THREE.Mesh(new THREE.RingGeometry(r, r + w, 128), new THREE.MeshBasicMaterial({ color: '#b7c6cc', transparent: true, opacity: o, side: THREE.DoubleSide, depthWrite: false })); q.rotation.x = Math.PI / 2; ax.add(q); }
  const spray = (at, n, spread, h, col, size) => { const k = 260, ps = new Float32Array(k * 3), cs = new Float32Array(k * 3), ss = new Float32Array(k), c = new THREE.Color(col), r = rand(n * 7 + 1), sd = Array.from({ length: k }, () => [r(), r() * 6.283, Math.sqrt(r()), r()]), dir = at.clone().normalize(), e1 = V3(dir.z, 0, -dir.x); if (e1.lengthSq() < .01) e1.set(1, 0, 0); e1.normalize(); const e2 = dir.clone().cross(e1), v = V3(); for (let i = 0; i < k; i++) { c.toArray(cs, i * 3); }
    const o = points(ps, cs, ss, { scale: 1.5 }); s.add(o); ups.push((dt, t) => { for (let i = 0; i < k; i++) { const q = sd[i], l = (q[0] + t * (.18 + q[3] * .1)) % 1; v.copy(at).addScaledVector(dir, l * h * (1.6 - l * .7)); const w = spread * l * q[2]; v.addScaledVector(e1, Math.cos(q[1]) * w).addScaledVector(e2, Math.sin(q[1]) * w).toArray(ps, i * 3); ss[i] = size * (.4 + l) ; const f = (1 - l) * .5; cs[i * 3] = c.r * f; cs[i * 3 + 1] = c.g * f; cs[i * 3 + 2] = c.b * f; } o.geometry.attributes.position.needsUpdate = o.geometry.attributes.aS.needsUpdate = o.geometry.attributes.color.needsUpdate = true; }); };
  if (p.geysers) { spray(V3(.05, -.99, .08), 1, .4, 1.0, '#d8ecff', .2); spray(V3(-.1, -.985, .02), 2, .32, .85, '#d8ecff', .18); spray(V3(.14, -.98, -.05), 3, .36, .9, '#d8ecff', .18); ax.rotation.x = -.5; }
  if (p.glow) for (let i = 0; i < 9; i++) { const a = i * 2.4, y = Math.sin(i * 1.7) * .7, q = Math.sqrt(1 - y * y), at = V3(Math.cos(a) * q, y, Math.sin(a) * q); const gl = glow(p.glow, .16, .95); gl.position.copy(at).multiplyScalar(1.005); s.add(gl); if (i % 3 === 0) spray(at, i + 4, .22, .22, '#ff9a5c', .06); }
  const actions = []; let peek = false;
  if (p.under) actions.push({ label: 'Peek under the clouds', alt: 'Bring back the clouds', run() { peek = !peek; mat.map = tex(peek ? p.under : p.tex); mat.bumpMap = peek ? mat.map : null; mat.bumpScale = 2.2; mat.needsUpdate = true; return peek; } });
  return { group: g, radius: p.rings ? 1.45 : p.thinrings ? 1.3 : 1.12, wide: p.rings ? 2.2 : 0, lit: 1, actions, update(dt, t) { s.rotation.y += dt * (p.fast ? .16 : .06) * (p.id === 'venus' ? -1 : 1); ups.forEach((f) => f(dt, t)); } };
}
function lump(seed, amp, top, det = 40) { // bumpy rock shape
  const g = new THREE.IcosahedronGeometry(1, det), pos = g.attributes.position, v = V3(), r = rand(seed), ph = Array.from({ length: 24 }, () => [V3(r() - .5, r() - .5, r() - .5).normalize(), 1.4 + r() * 5, r() * 6.28]);
  for (let i = 0; i < pos.count; i++) { v.fromBufferAttribute(pos, i).normalize(); let d = 0; ph.forEach(([k, f, o]) => { d += Math.sin(v.dot(k) * f * 2 + o) / f; }); let q = 1 + d * amp; if (top) q *= 1 - .2 * Math.abs(v.y) ** 1.1 + .06 * Math.exp(-((v.y / .16) ** 2)); v.multiplyScalar(q).toArray(pos.array, i * 3); }
  g.computeVertexNormals(); return g;
}
function rockMesh(t, seed, amp, top, bump = 5) { const map = tex(t); return new THREE.Mesh(lump(seed, amp, top), new THREE.MeshStandardMaterial({ map, bumpMap: map, bumpScale: bump, roughness: 1 })); }
function makeRock(p) {
  if (p.plain) { const g = new THREE.Group(), s = rockMesh(p.tex, 8, p.amp, false, p.bump); s.scale.set(...p.shape); g.add(s); g.rotation.z = .2; return { group: g, radius: 1.15, lit: 1, update(dt) { s.rotation.y += dt * .13; } }; }
  const g = new THREE.Group(), s = rockMesh(p.tex, 5, .035, true), r = rand(9), n = 900; g.add(s);
  const b = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(1, 0), new THREE.MeshStandardMaterial({ color: '#8d8a86', roughness: 1, flatShading: true }), n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), pos = s.geometry.attributes.position, v = V3(), c = new THREE.Color();
  for (let i = 0; i < n; i++) { v.fromBufferAttribute(pos, (r() * pos.count) | 0); const z = .006 + r() ** 9 * .075; q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); m.compose(v, q, V3(z, z * (.6 + r() * .4), z)); b.setMatrixAt(i, m); b.setColorAt(i, c.setScalar(.45 + r() * .7)); } s.add(b);
  const k = 70, ps = new Float32Array(k * 3), cs = new Float32Array(k * 3).fill(.5), ss = new Float32Array(k); for (let i = 0; i < k; i++) { v.set(r() - .5, r() - .5, r() - .5).normalize().multiplyScalar(1.1 + r() * .7).toArray(ps, i * 3); ss[i] = .012 + r() * .02; } g.add(points(ps, cs, ss)); g.rotation.z = .2;
  return { group: g, radius: 1.12, lit: 1, update(dt) { s.rotation.y += dt * .16; } };
}
function makeComet(p) {
  const g = new THREE.Group(), s = rockMesh(p.tex, 12, .11); s.scale.set(.3, .2, .22); g.add(s, glow('#8fd8ff', 3.4, .75), glow('#e8ffff', 1.5, .8));
  const n = 2600, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), r = rand(3), d = Array.from({ length: n }, () => [r(), r() - .5, r() - .5, r()]), dust = new THREE.Color('#ffe2b0'), ion = new THREE.Color('#58b8ff'), o = points(ps, cs, ss); g.add(o);
  return { group: g, radius: 1.15, wide: 2.0, lit: 1, off: -.9, update(dt, t) { s.rotation.x += dt * .12; s.rotation.y += dt * .2;
    for (let i = 0; i < n; i++) { const q = d[i], l = (q[0] + t * .05 * (1 + q[3])) % 1, I = i % 3 === 0, w = (I ? .35 : 1.5) * l + .22; ps[i * 3] = -l * (I ? 6.4 : 5.4); ps[i * 3 + 1] = q[1] * w + (I ? 1.15 * l : .15 * l - 1.0 * l * l) * 1.1; ps[i * 3 + 2] = q[2] * w; ss[i] = .34 + l * 1.0; const c = I ? ion : dust, f = (1 - l) ** 1.5 * (I ? .3 : .15); cs[i * 3] = c.r * f; cs[i * 3 + 1] = c.g * f; cs[i * 3 + 2] = c.b * f; } for (const k in o.geometry.attributes) o.geometry.attributes[k].needsUpdate = true; } };
}
/** Arrokoth: two flat lumps stuck together. */
function makeSnowman(p) {
  const g = new THREE.Group(), s = new THREE.Group(), a = rockMesh(p.tex, 21, .02, false, 4), b = rockMesh(p.tex, 34, .025, false, 4); a.scale.set(.78, .74, .42); a.position.x = -.5; b.scale.set(.56, .52, .42); b.position.x = .72; b.rotation.y = Math.PI; s.add(a, b); g.add(s); s.rotation.set(.25, .2, .45);
  for (const m of [a, b]) m.material.color.set('#ffd8c4'); return { group: g, radius: 1.2, wide: 1.4, lit: 1, update(dt) { s.rotation.y += dt * .14; } };
}
const EXO = { rock: ['#4a2f26', '#a8643f', '#d9b08a', .15], ocean: ['#0c3a66', '#4f7f5a', '#e8f1f5', .5], gas: ['#8a6a4a', '#d9b98c', '#f6e6c6', 0], lava: ['#120a08', '#38170e', '#ff6a14', 0], blue: ['#123a9c', '#2f6fe0', '#cfe4ff', 0] };
function exoMat(style, l, cols) {
  const c = cols || EXO[style], k = Object.keys(EXO).indexOf(style);
  return new THREE.ShaderMaterial({ defines: { K: k }, uniforms: { t: { value: 0 }, a: { value: new THREE.Color(c[0]) }, b: { value: new THREE.Color(c[1]) }, c: { value: new THREE.Color(c[2]) }, l: { value: l } , sc: { value: new THREE.Color('#fff') } },
    vertexShader: `varying vec3 p,w,n,v;void main(){p=position;w=normalize(mat3(modelMatrix)*normal);n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}`,
    fragmentShader: NOISE + `uniform float t;uniform vec3 a,b,c,l,sc;varying vec3 p,w,n,v;void main(){vec3 q=normalize(p),col;float em=0.;float d=max(0.,dot(normalize(w),l)*1.05+.05);float e=1.-max(0.,dot(normalize(n),normalize(v)));
#if K==0
float h=fbm(q*2.6);float r=fbm(q*9.+h*3.);col=mix(a,b,smoothstep(.3,.6,h));col=mix(col,c,smoothstep(.55,.8,r)*.7);col*=.7+.6*fbm(q*22.);float ice=smoothstep(.72,.9,abs(q.y)+.2*r);col=mix(col,vec3(.9,.85,.82),ice*.8);
#elif K==1
float h=fbm(q*2.1+3.);float land=smoothstep(.5,.54,h);col=mix(a*(.7+.6*fbm(q*5.)),mix(b,vec3(.55,.42,.28),smoothstep(.55,.7,fbm(q*6.))),land);float ice=smoothstep(.68,.8,abs(q.y)+.15*fbm(q*8.));col=mix(col,vec3(.93),ice);float cl=smoothstep(.5,.75,fbm(q*vec3(3.,6.,3.)+vec3(t*.03,0,0)+fbm(q*4.)));col=mix(col,vec3(1.),cl*.85);col+=(1.-land)*(1.-cl)*pow(max(0.,dot(reflect(-l,normalize(w)),normalize(cameraPosition-w))),24.)*.6;
#elif K==2
float y=q.y+.05*fbm(q*vec3(3.,9.,3.)+vec3(t*.02,0,0));float s1=fbm(vec3(y*9.,1.,2.)),s2=fbm(vec3(y*26.,4.,q.x*.6));col=mix(a,b,smoothstep(.25,.6,s1));col=mix(col,c,smoothstep(.4,.7,s2)*.7);
#else
float h=fbm(q*3.2+fbm(q*3.+vec3(0,t*.02,0))*1.2);float ck=abs(noise(q*4.+h*2.)-.5);float r2=abs(fbm(q*7.+vec3(t*.01))-.48);float lv=smoothstep(.055,0.,min(ck,r2*1.3))+smoothstep(.62,.72,h)*.9;col=mix(a,b,h);em=clamp(lv,0.,1.4)*(.75+.35*sin(t*1.5+h*20.));
#endif
col*=.015+d*1.35*sc;col+=c*em*1.9*float(K==3);col+=mix(b,c,.5)*pow(e,3.)*(.1+d)*.75;gl_FragColor=vec4(col,1.);${OUT}}` });
}
function makeExo(p) {
  const g = new THREE.Group(); let s, m;
  if (p.style === 'blue') { m = new THREE.MeshStandardMaterial({ map: tex(p.tex), roughness: .9 }); s = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), m); g.add(atmosphere(1, '#5aa0ff', 1.07)); } else { m = exoMat(p.style, LIGHT, p.cols); s = new THREE.Mesh(new THREE.SphereGeometry(1, 96, 64), m); if (p.ember) g.add(atmosphere(1, p.ember, 1.03), glow(p.ember, 3.1, .2)); else if (p.puff) { g.add(atmosphere(1, p.puff, 1.16, 2), glow(p.puff, 3.4, .28)); } else if (p.tiny) {} else if (p.style !== 'lava') g.add(atmosphere(1, p.style === 'ocean' ? '#8fc4ff' : p.style === 'gas' ? '#ffe0b0' : '#ffb090', 1.04)); else g.add(glow('#ff4a10', 3.2, .3)); }
  s.rotation.z = .2; g.add(s); const L = LIGHT.clone().setZ(-1.1).normalize(), suns = [[p.star, p.tiny ? .09 : p.siblings ? .55 : .95, V3(4.6, 1.9, -9)]]; if (p.shape) s.scale.set(...p.shape); const spinner = new THREE.Group(); g.add(spinner); spinner.rotation.z = .2; if (p.shape) { s.rotation.z = 0; spinner.add(s); } if (p.star2) suns.push([p.star2, .42, V3(6.6, 2.9, -9.5)]);
  const ups = []; for (const [c, r, at] of suns) { const sm = starMat(c, '#fff0c8', 3), o = new THREE.Mesh(new THREE.SphereGeometry(r, 48, 32), sm); o.position.copy(at); const a = glow(c, r * 7, .75); a.position.copy(at); g.add(o, a); ups.push((t) => sm.uniforms.t.value = t); }
  if (p.siblings) for (let i = 0; i < 4; i++) { const e = new THREE.Mesh(new THREE.SphereGeometry(.12 + .05 * (i % 2), 32, 24), exoMat(['rock', 'ocean', 'rock', 'gas'][i], LIGHT)); e.position.set(-3.4 + i * 1.55, 1.55 + .3 * Math.sin(i * 2), -3 - i * .5); g.add(e); }
  if (p.ring) { const q = new THREE.Mesh(new THREE.RingGeometry(1.98, 2.08, 160), new THREE.MeshBasicMaterial({ color: '#c8d2da', transparent: true, opacity: .55, side: THREE.DoubleSide, depthWrite: false })); q.rotation.x = Math.PI / 2; spinner.add(q); }
  for (let i = 0; i < (p.moons || 0); i++) { const e = new THREE.Mesh(new THREE.SphereGeometry(i ? .07 : .11, 24, 16), new THREE.MeshStandardMaterial({ color: '#d5dade', roughness: 1 })); g.add(e); ups.push((t) => { const a = t * (i ? .3 : .2) + i * 2.6, r = i ? 1.75 : 2.45; e.position.set(Math.cos(a) * r, .5 + i * .55, Math.sin(a) * r); }); }
  const streaks = []; if (p.style === 'blue') { const n = 420, ps = new Float32Array(n * 6), r = rand(2), sd = Array.from({ length: n }, () => [r() * 6.283, (r() - .5) * 1.7, 1.03 + r() * .1, .03 + r() * .09]); const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(ps, 3)); const l = new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: '#e6f4ff', transparent: true, opacity: .5, blending: THREE.AdditiveBlending })); l.frustumCulled = false; g.add(l); ups.push((t) => { sd.forEach((q, i) => { const a = q[0] + t * (.5 + q[2]), c = Math.sqrt(Math.max(0, 1 - q[1] ** 2 * .98)) * q[2]; ps.set([Math.cos(a) * c, q[1] * q[2], -Math.sin(a) * c, Math.cos(a - q[3]) * c, q[1] * q[2], -Math.sin(a - q[3]) * c], i * 6); }); geo.attributes.position.needsUpdate = true; }); }
  return { group: g, radius: p.puff ? 1.2 : 1.12, wide: p.ring ? 1.9 : 0, lit: 1, pitch: p.ring ? .3 : 0, update(dt, t) { s.rotation.y += dt * (p.spin || .06); if (m.uniforms) m.uniforms.t.value = t; ups.forEach((f) => f(t)); } };
}
function makeGalaxy(p) {
  const g = new THREE.Group(), n = 26000, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), r = rand(p.blue ? 21 : 11), c = new THREE.Color(), gs = () => (r() + r() + r() - 1.5) / 1.5, arms = 2, tw = p.blue ? 3.3 : 3.9;
  for (let i = 0; i < n; i++) { const core = i < n * .22; let x, y, z, d; if (core) { d = Math.abs(gs()) * .42; const a = r() * 6.283, b = Math.acos(2 * r() - 1); x = Math.sin(b) * Math.cos(a) * d * 1.25; z = Math.sin(b) * Math.sin(a) * d; y = Math.cos(b) * d * .62; c.setHSL(.09 + r() * .03, .8, .5); c.multiplyScalar(.34); ss[i] = .02 + r() * .03; }
    else { d = .2 + 1.75 * Math.pow(r(), .75); const arm = i % arms, sp = .13 + .1 * d, minor = r() < .42; const a = Math.log(d / .2 + .55) * tw * .72 + arm * Math.PI * 2 / arms + (minor ? r() * 6.28 : gs() * (.62 + .1 / d) + (r() < .3 ? 1.57 : 0)); x = Math.cos(a) * d; z = Math.sin(a) * d; y = gs() * .035; const pink = r() < .045; pink ? c.setHSL(.93, .9, .5) : (d < .6 + r() * .25 ? c.setRGB(1, .82, .6) : c.setRGB(.66 + r() * .3, .78, 1)); c.multiplyScalar(pink ? .8 : .22 + .7 * r() ** 3); ss[i] = pink ? .055 : .02 + r() ** 5 * .04; }
    ps.set([x, y, z], i * 3); c.toArray(cs, i * 3); }
  const st = points(ps, cs, ss); g.add(st); const m = 420, p2 = new Float32Array(m * 3), c2 = new Float32Array(m * 3), s2 = new Float32Array(m); for (let i = 0; i < m; i++) { const d = .25 + 1.55 * r(), a = Math.log(d / .2 + .55) * tw * .72 + (i % 2) * Math.PI + (i % 5 ? 0 : 1.57) + gs() * .4; p2.set([Math.cos(a) * d, gs() * .02, Math.sin(a) * d], i * 3); (d < .65 ? c.setRGB(1, .75, .5) : c.setRGB(.62, .74, 1)).multiplyScalar(i % 9 ? .05 : .09).toArray(c2, i * 3); if (i % 9 === 4) { c.setRGB(1, .35, .55).multiplyScalar(.09).toArray(c2, i * 3); } s2[i] = i % 9 === 4 ? .2 : .55 + r() * .5; } st.add(points(p2, c2, s2, { map: softTex() }));
  const cg = glow('#ffd9a0', 1.1, .8), cg2 = glow('#ffb870', 2.4, .22); g.add(cg, cg2); const inner = new THREE.Group(); inner.add(...g.children.slice()); g.add(inner); inner.rotation.x = .75; inner.rotation.z = -.25;
  return { group: g, radius: 1.5, wide: 1.75, update(dt) { st.rotation.y += dt * .035; } };
}
function makeNebula() {
  const g = new THREE.Group(), r = rand(31), v = V3(), t0 = tex('p_orion'); const plane = (s, z, o, rot) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(s, s), new THREE.MeshBasicMaterial({ map: t0, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); m.position.z = z; m.rotation.z = rot; g.add(m); return m; };
  plane(5.4, -.6, 1, 0).position.set(-.5, -1.1, -.6);
  const n = 520, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), c = new THREE.Color(), pal = ['#ff4f8a', '#ff7aa8', '#b04cff', '#3aa6ff', '#ffb070', '#2fd0c8'];
  for (let i = 0; i < n; i++) { const a = r() * 6.283, d = Math.pow(r(), .6) * 1.9, y = (r() - .5) * .9; v.set(Math.cos(a) * d * (1 + .3 * Math.sin(a * 3)), Math.sin(a) * d * .8 + y * .3, y).toArray(ps, i * 3); c.set(pal[Math.min(5, (d * 2.6 + r() * 1.6) | 0)]).multiplyScalar(.03 + .055 * r() * (2 - d)).toArray(cs, i * 3); ss[i] = .5 + r() * .8; }
  const cl = points(ps, cs, ss, { map: softTex() }); cl.material.vertexShader = cl.material.vertexShader.replace('90.', '520.'); g.add(cl);
  const babies = []; for (let i = 0; i < 26; i++) { const q = i < 5 ? .22 : 1.5, b = glow(i % 4 ? '#cfe2ff' : '#ffe6b8', i < 5 ? .5 : .1 + r() * .22, 1); b.position.set((r() - .5) * q * 1.6, (r() - .5) * q, (r() - .2) * q * .7); g.add(b); babies.push([b, b.scale.x, r() * 6]); }
  return { group: g, radius: 1.35, sway: 1, update(dt, t) { babies.forEach(([b, s, o]) => b.scale.setScalar(s * (1 + .18 * Math.sin(t * 2 + o)))); } };
}
/** Whirlpool Galaxy: the real photo, with twinkling stars in front and behind. */
function makeWhirlpool() {
  const g = new THREE.Group(), tilt = new THREE.Group(), r = rand(51), n = 700, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), c = new THREE.Color(); g.add(tilt); tilt.rotation.x = -.3;
  const ph = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: tex('m51c'), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, color: '#d8d8d8' })); ph.position.y = -.05; tilt.add(ph);
  for (let i = 0; i < n; i++) { const arm = i % 2, u = r(), a = 1.2 + u * 5.2 + arm * Math.PI, d = .12 + u * .72; ps.set([.18 + Math.cos(a) * d * .78 + (r() - .5) * .12, -.33 + Math.sin(a) * d * 1.05 + (r() - .5) * .12, (r() - .5) * .12], i * 3); (i % 6 ? c.setRGB(.7, .82, 1) : c.setRGB(1, .45, .65)).multiplyScalar(.1 + .5 * r() ** 3).toArray(cs, i * 3); ss[i] = .02 + r() * .03; }
  tilt.add(points(ps, cs, ss)); const cg = glow('#ffe2b8', .55, .5); cg.position.set(.02, -.35, .02); tilt.add(cg);
  return { group: g, radius: 1.45, sway: 1, update(dt, t) { cg.scale.setScalar(.55 + .03 * Math.sin(t)); } };
}
/** Helix Nebula: the real photo with glowing gas around it in 3D. */
function makeHelix() {
  const g = new THREE.Group(), r = rand(5), c = new THREE.Color(), n = 3200, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), gs = () => (r() + r() + r() - 1.5) / 1.5, a0 = new THREE.Color('#3fd8d0'), a1 = new THREE.Color('#ffb050'), a2 = new THREE.Color('#ff3a28');
  for (let i = 0; i < n; i++) { const a = r() * 6.283, two = i % 2, d = i % 6 === 0 ? r() * .6 : .78 + gs() * .3 + two * .16, x = Math.cos(a) * d * 1.12, y = Math.sin(a) * d * .95, u = Math.min(1, Math.max(0, (d - .35) / .85)); ps.set([x, y, gs() * .16 + (two ? .22 : -.22) * Math.sin(a + 1)], i * 3); (u < .5 ? c.copy(a0).lerp(a1, u * 2) : c.copy(a1).lerp(a2, u * 2 - 1)).multiplyScalar(i % 3 ? .05 : .35 * r() ** 2).toArray(cs, i * 3); ss[i] = i % 3 ? .22 + r() * .2 : .025 + r() * .03; }
  const gas = points(ps, cs, ss, { map: softTex() }); g.add(gas); const ph = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 3.5), new THREE.MeshBasicMaterial({ map: tex('p_helix'), transparent: true, opacity: .8, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide })); g.add(ph); const st = glow('#dff0ff', .3, 1); g.add(st);
  return { group: g, radius: 1.35, sway: 1, update(dt, t) { gas.rotation.z += dt * .012; st.scale.setScalar(.3 + .04 * Math.sin(t * 3)); } };
}

// ---------- space machines: NASA 3D models ----------
const glb = new GLTFLoader(), MODELS = {}, loadModel = (n) => (MODELS[n] ||= glb.loadAsync(`models/${n}.glb`).then((m) => m.scene));
/** Mars all around: a dusty sky and stony ground. The dust hides where the ground ends. */
function marsGround() {
  const g = new THREE.Group(), sky = new THREE.Color('#c98a5c'), G = new THREE.PlaneGeometry(120, 120, 120, 120), pos = G.attributes.position; G.rotateX(-Math.PI / 2);
  for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i), d = Math.hypot(x, z); pos.setY(i, Math.max(0, Math.min(1, (d - 4) / 14)) * (1.1 * Math.sin(x * .21 + 1) * Math.sin(z * .17) + .5 * Math.sin(x * .5 + z * .37)) + Math.max(0, d - 26) * .06 * (1 + Math.sin(Math.atan2(z, x) * 5))); } G.computeVertexNormals();
  g.add(new THREE.Mesh(G, new THREE.ShaderMaterial({ uniforms: { s: { value: sky }, l: { value: LIGHT } }, vertexShader: `varying vec3 w,n;void main(){vec4 q=modelMatrix*vec4(position,1.);w=q.xyz;n=normal;gl_Position=projectionMatrix*viewMatrix*q;}`,
    fragmentShader: NOISE + `uniform vec3 s,l;varying vec3 w,n;void main(){if(length(w.xz)>50.)discard;vec3 p=vec3(w.x,0.,w.z);float a=fbm(p*.5),b=fbm(p*2.3+4.),k=noise(p*22.),d=length(w.xz);vec3 c=mix(vec3(.34,.13,.055),vec3(.62,.31,.16),smoothstep(.25,.7,a*.6+b*.5));c*=.72+.5*k*b+.18*noise(p*60.);float peb=smoothstep(.72,.8,noise(p*34.));c=mix(c,vec3(.24,.12,.08),peb*.5);c*=.35+.85*max(0.,dot(normalize(n),l)*1.5);c*=1.-.62*smoothstep(1.25,.45,length((w.xz-vec2(-.3,-.25))*vec2(1.,1.25)));c=mix(c,s,smoothstep(5.,42.,d));gl_FragColor=vec4(c,1.);${OUT}}` })));
  g.add(new THREE.Mesh(new THREE.SphereGeometry(58, 32, 24), new THREE.ShaderMaterial({ side: THREE.BackSide, uniforms: { s: { value: sky } }, vertexShader: `varying vec3 p;void main(){p=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `uniform vec3 s;varying vec3 p;void main(){float h=normalize(p).y;vec3 c=mix(s,vec3(.42,.27,.2),smoothstep(0.,.75,h));float u=max(0.,dot(normalize(p),normalize(vec3(.8,.5,.6))));c+=vec3(.75,.85,1.)*(.25*pow(u,18.)+smoothstep(.9994,.9998,u)*2.);gl_FragColor=vec4(c,1.);${OUT}}` })));
  const r = rand(14), n = 260, m = new THREE.InstancedMesh(lump(3, .12, false, 2), new THREE.MeshStandardMaterial({ color: '#7a4630', roughness: 1, flatShading: true }), n), M = new THREE.Matrix4(), q = new THREE.Quaternion(); for (let i = 0; i < n; i++) { const a = r() * 6.283, d = 2.3 + r() ** 1.5 * 17, z = .025 + r() ** 6 * .2; q.setFromEuler(new THREE.Euler(r() * 6, r() * 6, r() * 6)); M.compose(V3(Math.cos(a) * d, z * .25, Math.sin(a) * d), q, V3(z * 1.3, z * .8, z)); m.setMatrixAt(i, M); } g.add(m); return g;
}
function makeCraft(p, far) {
  if (far && p.back === 'mars') return makeGlobe({ id: 'mars', tex: 'mars', atm: '#ffb48a' });
  const g = new THREE.Group(), s = new THREE.Group(), ups = []; g.add(s);
  loadModel(p.model).then((src) => { const o = src.clone(true), b = new THREE.Box3().setFromObject(o), c = b.getCenter(V3()), z = b.getSize(V3()); if (p.model === 'voyager') { c.set(0, 0, 0); let n = 0; const v = V3(); o.updateMatrixWorld(true); o.traverse((q) => { if (q.isMesh) for (let i = 0; i < q.geometry.attributes.position.count; i += 7) { c.add(v.fromBufferAttribute(q.geometry.attributes.position, i).applyMatrix4(q.matrixWorld)); n++; } }); c.divideScalar(n); } // the long arm sticks out, so center on the dish
    const k = (p.model === 'voyager' ? 3.5 : 2.3) / Math.max(z.x, z.y, z.z);
    o.traverse((q) => { if (!q.isMesh) return; if (q.isSkinnedMesh) { q.visible = false; return; } /* one loose cable */ q.frustumCulled = false; { q.material = q.material.clone(); q.material.metalness = Math.min(.45, q.material.metalness); q.material.roughness = Math.max(.42, q.material.roughness); q.material.side = THREE.DoubleSide; q.material.envMapIntensity = p.back === 'mars' ? .15 : p.model === 'voyager' ? .5 : 1; }
      if (p.model === 'iss') { q.updateWorldMatrix(true, false); const G = q.geometry = q.geometry.index ? q.geometry.toNonIndexed() : q.geometry.clone(), P = G.attributes.position, C = new Float32Array(P.count * 3), v = V3(), gold = new THREE.Color('#d08a34'), white = new THREE.Color('#e8eaee');
        for (let i = 0; i < P.count; i += 3) { let far = 0, out = 0; for (let j = 0; j < 3; j++) { v.fromBufferAttribute(P, i + j).applyMatrix4(q.matrixWorld); far = Math.max(far, Math.abs(v.y - c.y)); out = Math.max(out, Math.abs(v.z - c.z)); } const k = out > z.z * .24 && far > z.y * .09 ? gold : white; for (let j = 0; j < 3; j++) k.toArray(C, (i + j) * 3); } G.setAttribute('color', new THREE.BufferAttribute(C, 3)); q.material.vertexColors = true; q.material.color.set('#ffffff'); } });
    const w = new THREE.Group(); o.position.sub(c);  w.add(o); w.scale.setScalar(k); if (p.back === 'mars') { w.position.y = z.y * k / 2 - 1; } s.add(w); }).catch(() => {});
  if (p.model === 'iss') s.rotation.set(.35, .5, 0); if (p.model === 'hubble') s.rotation.set(.5, .2, .55); if (p.model === 'voyager') s.rotation.set(.35, 0, .1); if (p.model === 'webb') s.rotation.set(.12, 0, 0);
  if (p.back === 'earth') { const e = makeGlobe({ id: 'earth', tex: 'earth', clouds: 'earthclouds', atm: '#6db8ff' }); if (far) { e.group.scale.setScalar(2.2); e.group.position.set(-1.4, -2.9, -3.6); } else { e.group.scale.setScalar(13); e.group.position.set(-3, -15.6, -7); } g.add(e.group); ups.push((dt, t) => e.update(dt * .25, t)); }
  if (p.back === 'mars') { const m = marsGround(); m.position.y = -1; g.add(m, new THREE.HemisphereLight('#ffdcbc', '#8a4a2c', 1.5)); }
  if (p.model === 'voyager') { const sun = glow('#fff4d8', 1.1, 1); sun.position.set(-7, 3.2, -16); g.add(sun); }
  return { group: g, radius: p.back === 'mars' ? 1.35 : 1.12, wide: p.back === 'mars' ? 1.45 : 0, lit: 1, light: p.model === 'voyager' ? V3(-.4, .5, .9) : p.model === 'webb' ? V3(.3, .5, .9) : undefined, yaw: p.yaw || 0, pitch: p.back === 'mars' ? .16 : p.back ? .2 : .1, low: p.back === 'mars' ? .03 : p.back ? -.12 : undefined, update(dt, t) { if (p.back !== 'mars') s.rotation.y += dt * .05; ups.forEach((f) => f(dt, t)); } };
}
function makeSupernova() {
  const g = new THREE.Group(), sm = starMat('#ff5a1e', '#ffd08a', 1.8, .1), s = new THREE.Mesh(new THREE.SphereGeometry(.55, 64, 48), sm), halo = glow('#ff7a30', 3, .6), flash = glow('#ffffff', 1, 0), core = glow('#a8d8ff', .3, 0); g.add(s, halo, flash, core);
  const n = 9000, ps = new Float32Array(n * 3), cs = new Float32Array(n * 3), ss = new Float32Array(n), r = rand(77), v = V3(), c = new THREE.Color(), dirs = [], pal = ['#ff5a3a', '#ff9a4a', '#58d0ff', '#7affd0', '#ff5aa0', '#fff0c8'];
  for (let i = 0; i < n; i++) { v.set(r() * 2 - 1, r() * 2 - 1, r() * 2 - 1).normalize(); const f = Math.abs(Math.sin(v.x * 7 + 3 * Math.sin(v.y * 5)) * Math.sin(v.y * 8 + 2 * Math.sin(v.z * 6))), q = (i % 5 ? .72 + .35 * f + r() * .06 : r() * .8); dirs.push([v.x * 1.2 * q, v.y * .95 * q, v.z * q]); c.set(pal[Math.min(5, (f * 4 + r() * 2.2) | 0)]).multiplyScalar(.5 + 2.2 * f * r()).toArray(cs, i * 3); ss[i] = .035 + r() * .07; }
  const o = points(ps, cs, ss); g.add(o); const m = 220, p2 = new Float32Array(m * 3), c2 = new Float32Array(m * 3), s2 = new Float32Array(m), puffs = points(p2, c2, s2, { map: softTex() }); puffs.material.vertexShader = puffs.material.vertexShader.replace('90.', '420.'); g.add(puffs); const photo = [0, 1].map((k) => { const q = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('p_crab'), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0, rotation: k * 2.1 })); g.add(q); return q; }); const pd = dirs.filter((_, i) => i % 41 === 0).slice(0, m);
  let T = -1; const api = { group: g, radius: 1.5, actions: [{ label: 'Make it explode!', alt: 'Make it explode again!', run() { T = 0; api.onBoom && api.onBoom(); return true; } }],
    update(dt, t) { sm.uniforms.t.value = t; if (T >= 0) T += dt; const e = T < 0 ? 0 : T;
      const shrink = e > 0 && e < 1.1 ? 1 - .55 * (e / 1.1) ** 2 : 1; s.visible = e < 1.1; s.scale.setScalar((1 + .05 * Math.sin(t * 5)) * shrink); halo.material.opacity = e < 1.1 ? .6 + e * .4 : Math.max(0, .5 - (e - 1.1) * .3);
      const x = Math.max(0, e - 1.1); flash.material.opacity = x > 0 ? Math.min(1, 1.6 * Math.exp(-x * 1.7)) : 0; flash.scale.setScalar(1 + 22 * Math.min(1, x * 2.5)); core.material.opacity = x > 1.5 ? .9 : 0; core.scale.setScalar(.22 + .05 * Math.sin(t * 40));
      o.visible = puffs.visible = x > 0; photo.forEach((q) => q.visible = x > 0); if (x > 0) { const R = 1.75 * (1 - Math.exp(-x * .75)) + Math.min(x, 30) * .008; photo.forEach((q, k) => { q.scale.setScalar(R * (k ? 1.9 : 2.7)); q.material.opacity = Math.min(1, Math.max(0, x - .5) * .7) * (k ? .25 : .9); }); const f = 1 - .93 * Math.min(1, x / 3.2); for (let i = 0; i < n; i++) { const d = dirs[i]; ps[i * 3] = d[0] * R; ps[i * 3 + 1] = d[1] * R; ps[i * 3 + 2] = d[2] * R; } o.material.uniforms.o.value = f; o.geometry.attributes.position.needsUpdate = true; pd.forEach((d, i) => { p2.set([d[0] * R * .95, d[1] * R * .95, d[2] * R * .95], i * 3); s2[i] = .75 * R; c.set(pal[i % 5]).multiplyScalar(.05 * Math.max(.12, 1 - x / 3)).toArray(c2, i * 3); }); for (const k in puffs.geometry.attributes) puffs.geometry.attributes[k].needsUpdate = true; } } };
  api.jump = (s) => { T = s; }; return api;
}
function label3(text, w = 1.5) { const t = canvasTex(512, 96, (g) => { g.font = '700 50px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.lineWidth = 10; g.strokeStyle = 'rgba(0,0,0,.8)'; g.strokeText(text, 256, 48); g.fillStyle = '#fff'; g.fillText(text, 256, 48); }); const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthTest: false, toneMapped: false })); s.scale.set(w, w * 96 / 512, 1); return s; }
function makeWhiteDwarf() {
  const g = new THREE.Group(), m = starMat('#a9ccff', '#ffffff', 5, .03), s = new THREE.Mesh(new THREE.SphereGeometry(.62, 64, 48), m); s.position.x = -.85; const h1 = glow('#a8d0ff', 3.8, .75), h2 = glow('#ffffff', 2.1, .7); h1.position.x = h2.position.x = -.85; g.add(h1, h2, s);
  const e = new THREE.Mesh(new THREE.SphereGeometry(.62, 64, 48), new THREE.MeshStandardMaterial({ map: tex('earth'), roughness: .9 })); e.position.x = .95; e.rotation.y = -1.2; g.add(e); const a = atmosphere(.62, '#6db8ff'); a.position.x = .95; g.add(a);
  const l1 = label3('White dwarf'), l2 = label3('Earth'); l1.position.set(-.85, -.95, 0); l2.position.set(.95, -.95, 0); g.add(l1, l2); const big = glow('#dfeaff', 3.6, 1); big.position.set(5, 3.6, -14); g.add(big);
  return { group: g, radius: 1.15, wide: 1.75, lit: 1, light: V3(-1, .1, .55), sway: 1, update(dt, t) { m.uniforms.t.value = t; s.rotation.y += dt * .1; e.rotation.y += dt * .1; h1.scale.setScalar(3.8 + .12 * Math.sin(t * 2)); } };
}
function makePulsar() {
  const g = new THREE.Group(), sp = new THREE.Group(), m = starMat('#9fd4ff', '#ffffff', 7, .4), s = new THREE.Mesh(new THREE.SphereGeometry(.34, 48, 32), m); sp.add(s); g.add(sp, glow('#7fc4ff', 2.4, .7)); const ax = new THREE.Group(); ax.rotation.z = .5; sp.add(ax);
  const bm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { t: { value: 0 } }, vertexShader: `varying vec2 u;varying vec3 n,v;void main(){u=uv;n=normalize(normalMatrix*normal);vec4 q=modelViewMatrix*vec4(position,1.);v=normalize(-q.xyz);gl_Position=projectionMatrix*q;}`, fragmentShader: `uniform float t;varying vec2 u;varying vec3 n,v;void main(){float d=1.-u.y;float e=pow(abs(dot(normalize(n),normalize(v))),1.6);gl_FragColor=vec4(vec3(.5,.8,1.)*e*pow(1.-d,1.4)*(2.2+.4*sin(d*40.-t*30.)),1.);}` });
  [1, -1].forEach((k) => { const c = new THREE.Mesh(new THREE.CylinderGeometry(.03, .5, 5.5, 40, 1, true), bm); c.position.y = 2.95 * k; if (k > 0) c.rotation.x = Math.PI; ax.add(c); });
  for (let i = 0; i < 10; i++) for (const L of [.85, 1.35]) { const pts = []; for (let j = 0; j <= 40; j++) { const th = .32 + (Math.PI - .64) * j / 40, r = L * Math.sin(th) ** 2; pts.push(V3(Math.sin(th) * r, Math.cos(th) * r, 0)); } const l = new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), new THREE.LineBasicMaterial({ color: '#8a7bff', transparent: true, opacity: .4, blending: THREE.AdditiveBlending })); l.rotation.y = i * .6283; ax.add(l); }
  return { group: g, radius: 1.5, update(dt, t) { m.uniforms.t.value = bm.uniforms.t.value = t; sp.rotation.y += dt * 4.2; } };
}
/** far = seen through the cockpit window (simpler backgrounds). */
export function makeBody(p, far) { return ({ globe: makeGlobe, rock: makeRock, comet: makeComet, exo: makeExo, star: makeStar, nebula: makeNebula, supernova: makeSupernova, whitedwarf: makeWhiteDwarf, pulsar: makePulsar, galaxy: makeGalaxy, snowman: makeSnowman, helix: makeHelix, whirlpool: makeWhirlpool, craft: makeCraft }[p.kind] || makeBlackHoleFar)(p, far); }
/** Far-away picture of the black hole for the cockpit window. */
function makeBlackHoleFar() { const g = new THREE.Group(), s = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex('img/t_blackhole.jpg'), color: '#b8a89a', blending: THREE.AdditiveBlending, depthWrite: false, transparent: true })); s.scale.set(4.4, 3.3, 1); g.add(s); return { group: g, radius: 1.6, update() {} }; }

/** The black hole. Each pixel follows a ray of light as gravity bends it, so the back of the ring shows above and below. */
export function blackHolePass(renderer) {
  const m = new THREE.ShaderMaterial({ depthTest: false, depthWrite: false, uniforms: { t: { value: 0 }, asp: { value: 1 }, off: { value: new THREE.Vector2() }, f: { value: 1 }, cp: { value: V3(0, 1, 14) }, ex: { value: V3() }, ey: { value: V3() }, ez: { value: V3() } },
    vertexShader: `varying vec2 u;void main(){u=position.xy;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: NOISE + `uniform float t,asp,f;uniform vec2 off;uniform vec3 cp,ex,ey,ez;varying vec2 u;
const float IN=2.7,OUTR=10.5;
vec3 sky(vec3 d){vec3 c=vec3(0.);for(int i=0;i<2;i++){float s=i==0?70.:150.;vec3 q=d*s,b=floor(q);float h=hash(b+float(i)*17.);if(h>.985){vec3 o=vec3(hash(b+1.),hash(b+2.),hash(b+3.))*.6+.2;float k=length(q-b-o);c+=mix(vec3(1.,.8,.6),vec3(.7,.85,1.),hash(b+5.))*smoothstep(.22,0.,k)*(h-.985)*70.;}}float n=fbm(d*3.);c+=vec3(.025,.03,.05)*smoothstep(.4,.8,n)*(1.-abs(d.y));return c;}
vec4 disk(vec3 p){float r=length(p.xz);if(r<IN||r>OUTR)return vec4(0.);float a=atan(p.z,p.x);float w=1.7/pow(r,1.5);float T=mod(t,40.);
float k1=a+(t)*w*0.+r*.0;vec3 q1;float sp=t*.9*w*2.2;float x=a+sp;q1=vec3(cos(x)*1.4,sin(x)*1.4,r*3.1);float n=fbm(q1*1.6);float n2=noise(vec3(cos(x)*3.,sin(x)*3.,r*11.));float n3=noise(vec3(cos(x)*1.2,sin(x)*1.2,r*30.));
float den=.35+1.1*smoothstep(.25,.75,n)*(.55+.45*n2)+.3*n3;float e=smoothstep(IN,IN+.35,r)*smoothstep(OUTR,5.2,r);float hot=pow(IN/r,1.55);vec3 c=mix(vec3(1.,.42,.12),vec3(1.,.93,.8),smoothstep(.12,.85,hot));c*=(.22+1.75*hot)*den;float dop=1.+.28*(-p.x/r*ex.x-p.z/r*ex.z)*0.+.22*dot(normalize(vec3(-p.z,0.,p.x)),-ez);c*=dop;return vec4(c,clamp(e*(.35+.75*den),0.,1.)*e);}
void main(){vec2 s=(u-off)*vec2(asp,1.)*f;vec3 d=normalize(ez+ex*s.x+ey*s.y),p=cp;vec3 col=vec3(0.);float al=1.;vec3 hv=cross(p,d);float h2=dot(hv,hv);bool hit=false;float mn=100.;
float b=dot(p,d);float dp=sqrt(max(0.,dot(p,p)-b*b));if(b<0.&&dp<12.){float j=max(0.,-b-13.);p+=d*j;}
for(int i=0;i<150;i++){float r=length(p);mn=min(mn,r);if(r<1.02){hit=true;break;}if(r>14.5&&dot(p,d)>0.)break;float st=clamp(r*.115,.045,1.1);if(abs(p.y)<st*abs(d.y)*1.5)st*=.8;vec3 a=-1.5*h2*p/pow(r,5.);vec3 np=p+d*st+.5*a*st*st;vec3 nd=d+a*st;
if(p.y*np.y<0.){float k=p.y/(p.y-np.y);vec4 c=disk(mix(p,np,k));col+=al*c.rgb*c.a;al*=1.-c.a*.88;if(al<.02)break;}
float rr=length(np.xz);if(rr>IN&&rr<8.)col+=al*vec3(1.,.55,.25)*exp(-abs(np.y)*5.)*.012*st*pow(IN/rr,1.)*3.;p=np;d=nd;}
if(!hit)col+=al*sky(normalize(d));col+=vec3(1.,.8,.55)*.35*al*exp(-pow((mn-1.5)*7.,2.))*float(!hit);
col*=1.05;col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14);gl_FragColor=vec4(pow(clamp(col,0.,1.),vec3(.4545)),1.);}` });
  const scene = new THREE.Scene(), cam = new THREE.Camera(), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m); quad.frustumCulled = false; scene.add(quad);
  const rt = new THREE.WebGLRenderTarget(4, 4, { minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, type: THREE.UnsignedByteType, depthBuffer: false }), s2 = new THREE.Scene(), cm = new THREE.ShaderMaterial({ depthTest: false, uniforms: { m: { value: rt.texture }, px: { value: new THREE.Vector2() } }, vertexShader: `varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D m;uniform vec2 px;varying vec2 u;void main(){vec3 c=texture2D(m,u).rgb,b=vec3(0.);for(int i=0;i<16;i++){float a=float(i)*2.4,r=sqrt(float(i)+.5)*3.2;vec3 s=texture2D(m,u+vec2(cos(a),sin(a))*r*px).rgb;b+=max(vec3(0.),s-.45);}gl_FragColor=vec4(c+b/16.*.75,1.);}` });
  const q2 = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), cm); q2.frustumCulled = false; s2.add(q2);
  return { u: m.uniforms, render(yaw, pitch, dist, off, fscale, t, quality = .6) {
    const b = renderer.getDrawingBufferSize(new THREE.Vector2()), w = Math.max(64, Math.round(Math.min(b.x * quality, 1100))), h = Math.max(64, Math.round(w * b.y / b.x)); if (rt.width !== w || rt.height !== h) rt.setSize(w, h);
    rt.scissorTest = clip.on; if (clip.on) rt.scissor.set(0, Math.max(0, Math.floor(clip.y / size.h * h) - 16), Math.min(w, Math.ceil(clip.w / size.w * w) + 16), h); else rt.scissor.set(0, 0, w, h);
    const U = m.uniforms, cp = U.cp.value.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch)).multiplyScalar(dist); U.ez.value.copy(cp).multiplyScalar(-1 / dist); U.ex.value.set(Math.cos(yaw), 0, -Math.sin(yaw)); U.ey.value.crossVectors(U.ex.value, U.ez.value); U.asp.value = b.x / b.y; U.off.value.copy(off); U.f.value = fscale; U.t.value = t; cm.uniforms.px.value.set(1 / w, 1 / h);
    renderer.setRenderTarget(rt); renderer.render(scene, cam); renderer.setRenderTarget(null); renderer.render(s2, cam); }, dispose() { rt.dispose(); m.dispose(); cm.dispose(); } };
}
export { LIGHT };
