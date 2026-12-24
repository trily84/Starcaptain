// Splashdown: the capsule comes down on three parachutes, hits a real rolling ocean, dives, pops up and floats.
// The capsule has the shape of NASA's Orion. Waves are computed twice with the same numbers: on the graphics chip (to draw) and here (to float).
import { THREE, SKY, SUN, dayEnv, skyDome, tex, canvasTex, size, rand } from './core.js';
import { drawLogo } from './ships.js';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v)), smooth = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); }, TAU = Math.PI * 2;
// direction, height, length
const WAVES = [[.35, .40, 37], [.05, .27, 23], [.80, .17, 13.5], [-.45, .105, 8.1], [1.25, .060, 4.9], [-.1, .034, 2.9]].map(([a, h, l]) => ({ x: Math.cos(a), z: Math.sin(a), h, k: TAU / l, w: Math.sqrt(9.8 * TAU / l) }));
const F = (n) => n.toFixed(5);
/** Height of the sea at one spot. */
const seaAt = (x, z, t) => { let y = 0, gx = 0, gz = 0; for (const q of WAVES) { const f = (x * q.x + z * q.z) * q.k - q.w * t; y += q.h * Math.sin(f); const c = q.h * q.k * Math.cos(f); gx += c * q.x; gz += c * q.z; } return [y, gx, gz]; };

const WATER = `uniform float T,hit,calm;
vec4 sea(vec2 p,float far){vec4 r=vec4(0.);float f,c;${WAVES.map((q) => `f=(p.x*${F(q.x)}+p.y*${F(q.z)})*${F(q.k)}-${F(q.w)}*T;c=cos(f)*${F(q.h)};r+=vec4(sin(f)*${F(q.h)},c*${F(q.k * q.x)},c*${F(q.k * q.z)},0.);r.w+=sin(f)*${F(q.h * q.k)};`).join('\n')}
return r*far;}
// the ring that runs out from the splash, and the hole the capsule makes
vec2 ring(float r){if(hit<0.)return vec2(0.);float c=1.6+5.2*hit,w=1.1+hit*.55,a=1.15*exp(-hit*.62)*smoothstep(0.,.25,hit),q=(r-c)/w,e=exp(-q*q),b=(r-c*.52)/(w*.8),g=exp(-b*b);float h=a*e+a*.45*g,d=-2.*q/w*a*e-2.*b/(w*.8)*a*.45*g;float o=1.5*exp(-hit*2.4)*smoothstep(0.,.12,hit),s=exp(-r*r/9.);h-=o*s;d+=o*s*2.*r/9.;return vec2(h,d);}`;

/** Foam picture that repeats: R = net of bubbles, G = soft clouds, B = fine bubbles. */
function foamTex() {
  const N = 256, r = rand(41), cell = (n) => { const p = []; for (let i = 0; i < n * n; i++) p.push([r(), r()]); return (u, v) => { u *= n; v *= n; const iu = Math.floor(u), iv = Math.floor(v); let a = 9, b = 9; for (let y = -1; y < 2; y++) for (let x = -1; x < 2; x++) { const q = p[((iv + y + n) % n) * n + ((iu + x + n) % n)], dx = iu + x + q[0] - u, dy = iv + y + q[1] - v, d = Math.sqrt(dx * dx + dy * dy); if (d < a) { b = a; a = d; } else if (d < b) b = d; } return [a, b]; }; };
  const big = cell(7), mid = cell(15), fine = cell(34), soft = cell(4);
  const t = canvasTex(N, N, (g) => { const im = g.createImageData(N, N); for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { const u = x / N, v = y / N, wx = (u + .02 * Math.sin(TAU * (v * 3 + .2)) + 1) % 1, wy = (v + .02 * Math.sin(TAU * (u * 2 + .7)) + 1) % 1, a = big(wx, wy), b = mid(wx, wy), c = fine(u, v), s = soft(wx, wy), i = (y * N + x) * 4; im.data[i] = 255 * clamp(1 - (a[1] - a[0]) * 2.1, 0, 1) * .62 + 255 * clamp(1 - (b[1] - b[0]) * 1.9, 0, 1) * .38; im.data[i + 1] = 255 * clamp(1.15 - s[0] * 1.25, 0, 1); im.data[i + 2] = 255 * clamp(1 - c[0] * 1.3, 0, 1); im.data[i + 3] = 255; } g.putImageData(im, 0, 0); });
  t.colorSpace = THREE.NoColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.needsUpdate = true; return t;
}

function makeOcean(foam, u) {
  // round net: very fine in the middle, wide at the horizon
  const R = 132, S = 176, pos = new Float32Array((R * S + 1) * 3), idx = []; for (let i = 0; i < R; i++) { const r = 2.6 * (Math.exp((i + 1) * .0545) - 1); for (let j = 0; j < S; j++) { const a = (j + (i % 2) * .5) / S * TAU, k = (i * S + j + 1) * 3; pos[k] = Math.cos(a) * r; pos[k + 2] = Math.sin(a) * r; } }
  for (let j = 0; j < S; j++) idx.push(0, 1 + (j + 1) % S, 1 + j); for (let i = 0; i < R - 1; i++) for (let j = 0; j < S; j++) { const a = 1 + i * S + j, b = 1 + i * S + (j + 1) % S, c = a + S, d = b + S; idx.push(a, b, c, b, d, c); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setIndex(idx);
  const nm = tex('waternormals', false); nm.wrapS = nm.wrapT = THREE.RepeatWrapping;
  const m = new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { ...u, nm: { value: nm }, fm: { value: foam }, s: { value: SUN }, cap: { value: new THREE.Vector4(0, 0, 0, 0) } },
    vertexShader: `${WATER}
varying vec3 vP;varying vec2 vQ;void main(){vec2 p=position.xz;float d=length(p),far=1.-smoothstep(120.,520.,d);vec4 w=sea(p,far);vec2 g=ring(d);vec3 q=vec3(p.x,w.x+g.x,p.y);q.xz-=w.yz*1.15*min(1.,d*.2);vQ=p;vec4 a=modelMatrix*vec4(q,1.);vP=a.xyz;gl_Position=projectionMatrix*viewMatrix*a;}`,
    fragmentShader: `${WATER}
${SKY}
uniform sampler2D nm,fm;uniform vec3 s;uniform vec4 cap;varying vec3 vP;varying vec2 vQ;
void main(){vec3 E=vP-cameraPosition;float D=length(E);E/=D;float r=length(vQ),far=1.-smoothstep(120.,520.,r);vec4 w=sea(vQ,far);vec2 g=ring(r);vec2 dir=vQ/max(r,.01);
vec2 sl=w.yz+dir*g.y;float dt=1./(1.+D*.018);
vec2 n1=texture2D(nm,vQ*.045+vec2(T*.013,T*.009)).xy*2.-1.,n2=texture2D(nm,vQ*.021*vec2(1.,-1.)+vec2(-T*.008,T*.012)).xy*2.-1.,n3=texture2D(nm,vQ.yx*.19+vec2(T*.035,-T*.022)).xy*2.-1.;
sl+=(n1*.20+n2*.16)*(.35+.65*dt)+n3*.13*dt*dt;
vec3 N=normalize(vec3(-sl.x,1.,-sl.y));float nv=max(dot(N,-E),.02),fr=.02+.98*pow(1.-nv,5.);fr=mix(fr,min(fr,.62),smoothstep(30.,500.,D));
vec3 Rf=reflect(E,N);Rf.y=abs(Rf.y)+.015;Rf=normalize(Rf);vec3 sk=sky(Rf,s,0.)*vec3(.62,.72,.84);
float up=clamp((w.x+g.x)*.55+.45,0.,1.4),sun=max(dot(N,s),0.);
vec3 deep=vec3(.0035,.030,.052),lit=vec3(.012,.150,.165);vec3 body=mix(deep,lit,up*up*(.26+.42*sun)+.05);body+=vec3(.01,.16,.14)*pow(max(0.,dot(E,normalize(vec3(s.x,0.,s.z)))),3.)*smoothstep(.15,.9,up)*.55;
vec3 c=mix(body,sk,fr);float sp=max(dot(Rf,s),0.);c+=vec3(1.,.93,.80)*(pow(sp,420.)*9.*dt+pow(sp,60.)*.35);
// foam: white caps, the ring, and the churned patch round the capsule
float a1=texture2D(fm,vQ*.21+w.yz*.10+vec2(T*.010,0.)).r,a2=texture2D(fm,vQ*.57-w.yz*.07-vec2(0.,T*.013)).r,b1=texture2D(fm,vQ*1.7).b,so=texture2D(fm,vQ*.026+vec2(T*.004)).g;
float net=a1*.58+a2*.42,m=smoothstep(.62,1.25,w.x+w.w*.55+so*.35)*.62*far;
vec2 cq=vQ-cap.xy;float cr=length(cq),ang=atan(cq.y,cq.x);
if(hit>0.){float rr=1.6+5.2*hit;m+=exp(-pow((r-rr+.2)/(.8+hit*.32),2.))*1.15*exp(-hit*.42);
float R0=2.6+7.5*(1.-exp(-hit*.55)),ed=R0*(1.+.13*sin(ang*3.+1.)+.09*sin(ang*7.+hit*.3));m+=(1.-smoothstep(ed*.45,ed,r))*(.34+.70*exp(-hit*.22));}
float col=cap.z*(1.-smoothstep(.05,.85,abs(cr-2.55)-.12*sin(ang*5.+T*1.4)))*(.62+.25*sin(ang*3.-T*.9));m+=max(col,0.);
m=clamp(m,0.,1.);float th=1.-m,fo=smoothstep(th,th+.34,net+.06)*step(.02,m);fo=max(fo,smoothstep(.90,1.,m)*.62);fo*=.62+.38*b1;fo*=1.-.35*smoothstep(3.,14.,r)*smoothstep(2.,8.,hit);
vec3 fc=vec3(.80,.86,.90)*(.42+.72*sun)+vec3(.04,.07,.09);
c=mix(c,vec3(.03,.24,.25)*(.6+.6*sun),clamp(m*.75,0.,.6)*(1.-fo));c=mix(c,fc,clamp(fo,0.,1.)*.95);
c*=1.-.55*cap.z*(1.-smoothstep(1.9,3.5,length(cq+s.xz*1.0)))*(1.-fo*.55); // shade under the capsule
c*=1.-cap.w*.40*(1.-smoothstep(1.5,5.5,r));
float fog=1.-exp(-D*.00085);c=mix(c,sky(normalize(vec3(E.x,.012,E.z)),s,0.),clamp(fog*1.05,0.,1.));
gl_FragColor=vec4(c,1.);
#include <tonemapping_fragment>
#include <colorspace_fragment>
}` });
  const o = new THREE.Mesh(g, m); o.frustumCulled = false; return o;
}

// ---------- the capsule ----------
const BOT = .72, TOP = 3.16, RB = 2.5, RT = .96, SL = Math.atan2(RB - RT, TOP - BOT); // cone of 32.5 degrees, like Orion
function makeCapsule(cfg) {
  const G = new THREE.Group(), std = (color, roughness, metalness = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness, metalness, ...o }), add = (g, m, p = G, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(g, m); o.position.set(x, y, z); p.add(o); return o; }, lathe = (l, n = 96) => new THREE.LatheGeometry(l.map((q) => new THREE.Vector2(...q)), n);
  const W = 2048, H = 768, r = rand(9);
  // tiles: every row has its own joints; browned by the hot air, darkest at the bottom and on one side
  const rows = []; for (let y = 0, i = 0; y < H; i++) { const h = 62 + (i % 3) * 7; rows.push([y, Math.min(h, H - y), Math.round(44 - i * 2.2), r()]); y += h; }
  const each = (f) => rows.forEach(([y, h, n, o]) => { const w = W / n; for (let i = 0; i < n; i++) f((i + o) * w % W, y, w, h, i); });
  const skin = canvasTex(W, H, (g) => { g.fillStyle = '#d9dad6'; g.fillRect(0, 0, W, H); each((x, y, w, h) => { const v = 208 + r() * 26; g.fillStyle = `rgb(${v},${v - 1},${v - 5})`; g.fillRect(x, y, w, h); if (x + w > W) g.fillRect(x - W, y, w, h); });
    const q = g.createLinearGradient(0, 0, 0, H); q.addColorStop(0, 'rgba(70,52,38,.10)'); q.addColorStop(.42, 'rgba(92,64,42,.24)'); q.addColorStop(.78, 'rgba(58,40,28,.62)'); q.addColorStop(1, 'rgba(22,17,14,.94)'); g.fillStyle = q; g.fillRect(0, 0, W, H);
    for (let i = 0; i < 420; i++) { const x = r() * W, side = .35 + .65 * Math.pow(.5 + .5 * Math.cos((x / W) * TAU - 1), 1.5), l = (120 + r() * 460) * side, w = 3 + r() * 20, y0 = H - l, k = g.createLinearGradient(0, H, 0, y0); k.addColorStop(0, `rgba(${24 + r() * 30},${18 + r() * 18},14,${.20 + r() * .28})`); k.addColorStop(1, 'rgba(60,42,30,0)'); g.fillStyle = k; g.beginPath(); g.moveTo(x - w / 2, H); g.quadraticCurveTo(x - w * .3, H - l * .5, x + (r() - .5) * 12, y0); g.quadraticCurveTo(x + w * .3, H - l * .5, x + w / 2, H); g.fill(); }
    for (let i = 0; i < 900; i++) { g.fillStyle = `rgba(30,22,16,${r() * .22})`; g.beginPath(); g.arc(r() * W, H * (.25 + .75 * Math.sqrt(r())), .6 + r() * 2.4, 0, 7); g.fill(); }
    g.strokeStyle = 'rgba(28,24,22,.62)'; g.lineWidth = 2.2; each((x, y, w, h) => { g.strokeRect(x, y, w, h); if (x + w > W) g.strokeRect(x - W, y, w, h); });
    // stripe, name and badge, a little burnt too
    g.globalAlpha = .84; g.fillStyle = cfg.trim; g.fillRect(0, 96, W, 40); g.globalAlpha = .9; const put = (u, y, f) => { g.save(); g.translate(u * W, y); f(); g.restore(); }; for (const u of [.847, .30]) put(u, 330, () => drawLogo(g, cfg.logo, 210, cfg.trim)); g.font = '800 92px Lexend, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillStyle = '#20262e'; for (const u of [.172, .5, .69]) put(u, 330, () => { const n = String(cfg.name || 'Star Captain'); const k = Math.min(.8, 330 / g.measureText(n).width); g.scale(k, k); g.fillText(n, 0, 0); }); g.globalAlpha = 1; });
  const bump = canvasTex(W / 2, H / 2, (g) => { g.scale(.5, .5); g.fillStyle = '#b8b8b8'; g.fillRect(0, 0, W, H); each((x, y, w, h) => { const v = 172 + r() * 34 | 0; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(x + 3, y + 3, w - 6, h - 6); if (x + w > W) g.fillRect(x - W + 3, y + 3, w - 6, h - 6); g.strokeStyle = '#1c1c1c'; g.lineWidth = 4; g.strokeRect(x, y, w, h); if (x + w > W) g.strokeRect(x - W, y, w, h); }); }); bump.colorSpace = THREE.NoColorSpace; for (const t of [skin, bump]) { t.wrapS = THREE.RepeatWrapping; t.anisotropy = 8; }
  const hull = new THREE.MeshPhysicalMaterial({ map: skin, bumpMap: bump, bumpScale: 2.2, roughness: .62, metalness: .04, clearcoat: 0, clearcoatRoughness: .12 }), char = canvasTex(1024, 256, (g) => { const im = g.createImageData(1024, 256), d = im.data; for (let i = 0; i < d.length; i += 4) { const v = 24 + r() * 20; d[i] = v + 9; d[i + 1] = v + 3; d[i + 2] = v; d[i + 3] = 255; } g.putImageData(im, 0, 0); for (let i = 0; i < 260; i++) { g.fillStyle = r() < .5 ? `rgba(120,92,66,${r() * .20})` : `rgba(6,5,5,${r() * .5})`; g.beginPath(); g.ellipse(r() * 1024, r() * 256, 4 + r() * 26, 2 + r() * 9, r() * 3, 0, 7); g.fill(); } g.strokeStyle = 'rgba(0,0,0,.6)'; g.lineWidth = 2; for (let y = 0; y < 256; y += 32) for (let x = (y / 32 % 2) * 21; x < 1024; x += 42.67) g.strokeRect(x, y, 42.67, 32); });
  const shield = new THREE.MeshPhysicalMaterial({ map: char, bumpMap: char, bumpScale: 3, roughness: .88, clearcoat: 0, clearcoatRoughness: .15 }), steel = std('#8e959c', .35, .9), dark = std('#14171b', .5, .5), glass = new THREE.MeshPhysicalMaterial({ color: '#05090f', roughness: .04, metalness: .3, clearcoat: 1, envMapIntensity: 1.8 });
  const sp = []; for (let i = 0; i <= 14; i++) { const a = i / 14 * .405; sp.push([Math.sin(a) * 5.95 + .0001, 5.95 - Math.cos(a) * 5.95]); } sp.push([2.45, .53], [2.535, .60], [2.545, .67], [2.53, .72]); add(lathe(sp), shield); add(new THREE.TorusGeometry(2.525, .022, 8, 120), dark, G, 0, BOT + .01).rotation.x = Math.PI / 2;
  { const c = new THREE.CylinderGeometry(RT, RB, TOP - BOT, 112, 8, true); const o = add(c, hull, G, 0, (TOP + BOT) / 2); o.rotation.y = 0; }
  // top: ring, open parachute bay and tunnel
  add(lathe([[RT, TOP], [RT + .015, TOP + .05], [.93, TOP + .10], [.88, TOP + .10], [.86, TOP - .22], [.56, TOP - .24], [.56, TOP + .26], [.60, TOP + .30], [.60, TOP + .36], [.52, TOP + .39], [.40, TOP + .39], [.38, TOP + .30], [.001, TOP + .28]], 72), std('#a9adb0', .55, .55)); for (let i = 0; i < 6; i++) { const a = i / 6 * TAU, b = add(new THREE.BoxGeometry(.30, .30, .05), dark, G, Math.cos(a) * .72, TOP - .05, Math.sin(a) * .72); b.rotation.y = -a; } const bolts = new THREE.InstancedMesh(new THREE.CylinderGeometry(.02, .02, .02, 8), steel, 30), mx = new THREE.Matrix4(); for (let i = 0; i < 30; i++) { const a = i / 30 * TAU; bolts.setMatrixAt(i, mx.makeTranslation(Math.cos(a) * .905, TOP + .105, Math.sin(a) * .905)); } G.add(bolts);
  // things that sit on the cone: a = around, v = height from 0 (bottom) to 1 (top)
  const on = (a, v) => { const o = new THREE.Group(), y = BOT + (TOP - BOT) * v, q = RB + (RT - RB) * v, i = new THREE.Group(); o.rotation.y = a; i.position.set(0, y, q); i.rotation.x = -SL; o.add(i); G.add(o); return i; };
  const rr = (w, h, c) => { const s = new THREE.Shape(), x = w / 2, y = h / 2; s.moveTo(-x + c, -y); s.lineTo(x - c, -y); s.quadraticCurveTo(x, -y, x, -y + c); s.lineTo(x, y - c); s.quadraticCurveTo(x, y, x - c, y); s.lineTo(-x + c, y); s.quadraticCurveTo(-x, y, -x, y - c); s.lineTo(-x, -y + c); s.quadraticCurveTo(-x, -y, -x + c, -y); return s; }, plate = (w, h, c, d, m, p, z = 0, hole) => { const s = rr(w, h, c); if (hole) s.holes.push(rr(...hole)); return add(new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: true, bevelSize: .012, bevelThickness: .012, bevelSegments: 2, curveSegments: 8 }), m, p, 0, 0, z); };
  const frame = std('#6b6258', .55, .6), hatchM = std('#b9b2a6', .6, .1);
  for (const [a, v, w, h] of [[-.30, .62, .40, .46], [.30, .62, .40, .46], [1.62, .60, .34, .34], [-1.62, .60, .34, .34]]) { const p = on(a, v); plate(w + .16, h + .16, .10, .03, frame, p, -.012, [w, h, .07]); plate(w, h, .07, .004, glass, p, -.006); for (const x of [-1, 1]) for (const y of [-1, 1]) add(new THREE.CylinderGeometry(.013, .013, .02, 8), steel, p, x * (w / 2 + .045), y * (h / 2 + .045), .035).rotation.x = Math.PI / 2; }
  { const p = on(0, .235); plate(1.06, .86, .16, .035, dark, p, -.03); plate(1.00, .80, .14, .05, hatchM, p, -.02); plate(.40, .34, .09, .03, frame, p, .035, [.28, .22, .06]); plate(.28, .22, .06, .004, glass, p, .036); const h = add(new THREE.TorusGeometry(.09, .016, 8, 20, Math.PI), steel, p, .34, -.05, .05); h.rotation.set(0, Math.PI / 2, 0); h.rotation.order = 'ZYX'; for (const y of [-.24, .24]) add(new THREE.BoxGeometry(.10, .12, .05), steel, p, -.51, y, .045); }
  for (let i = 0; i < 4; i++) { const p = on(i * Math.PI / 2 + Math.PI / 4 + .12, .13); plate(.62, .26, .06, .012, frame, p, -.012); for (const x of [-.15, .15]) { const n = add(new THREE.CylinderGeometry(.085, .05, .05, 24, 1, true), std('#4a4541', .5, .8, { side: THREE.DoubleSide }), p, x, 0, .02); n.rotation.x = Math.PI / 2; add(new THREE.CircleGeometry(.082, 24), std('#050505', 1), p, x, 0, .012); } } for (const a of [2.3, -2.2]) { const p = on(a, .42); plate(.46, .30, .05, .02, std('#7d756b', .6, .4), p, -.012); for (const x of [-.12, 0, .12]) add(new THREE.CylinderGeometry(.03, .03, .03, 12), dark, p, x, 0, .02).rotation.x = Math.PI / 2; }
  // orange balloons that keep it the right way up, and a blinking lamp
  const bags = [], bm = new THREE.MeshPhysicalMaterial({ color: '#f0641a', roughness: .5, clearcoat: .5, clearcoatRoughness: .35, map: canvasTex(256, 128, (g) => { g.fillStyle = '#fff'; g.fillRect(0, 0, 256, 128); g.strokeStyle = 'rgba(120,40,0,.55)'; g.lineWidth = 2; for (let i = 0; i < 8; i++) { g.beginPath(); g.moveTo(i * 32, 0); g.lineTo(i * 32, 128); g.stroke(); } g.fillStyle = 'rgba(255,255,255,.0)'; }) });
  for (let i = 0; i < 5; i++) { const a = i / 5 * TAU + .63, b = new THREE.Group(); b.position.set(Math.cos(a) * .72, TOP + .06, Math.sin(a) * .72); const s = new THREE.Mesh(new THREE.SphereGeometry(.56, 32, 22), bm); s.scale.set(1, 1.06, 1); s.position.set(Math.cos(a) * .30, .46, Math.sin(a) * .30); s.rotation.y = i; b.add(s); b.scale.setScalar(.001); G.add(b); bags.push(b); }
  const lamp = add(new THREE.SphereGeometry(.05, 12, 8), new THREE.MeshBasicMaterial({ color: '#fff' }), G, 0, TOP + .45); add(new THREE.CylinderGeometry(.012, .012, .12, 6), steel, G, 0, TOP + .38);
  return { G, bags, lamp, wet(k) { hull.clearcoat = k * .75; hull.roughness = .62 - k * .16; shield.clearcoat = k * .8; hull.color.setScalar(1 - k * .10); } };
}

// ---------- the parachutes ----------
function makeChutes(foam) {
  const R = 5.4, NU = 15, NV = 80, GORE = 20, out = [], g0 = canvasTex(1024, 256, (g) => { for (let i = 0; i < GORE; i++) { for (let j = 0; j < 8; j++) { const o = j < 1 || (j > 1 && j < 5 ? i % 2 === 0 : j > 6); g.fillStyle = o ? '#ec5f1d' : '#f3efe6'; g.fillRect(i * 1024 / GORE, j * 32, 1024 / GORE + 1, 33); } } for (let i = 0; i < GORE; i++) { const x = i * 1024 / GORE, q = g.createLinearGradient(x, 0, x + 1024 / GORE, 0); q.addColorStop(0, 'rgba(40,20,10,.42)'); q.addColorStop(.16, 'rgba(40,20,10,0)'); q.addColorStop(.84, 'rgba(40,20,10,0)'); q.addColorStop(1, 'rgba(40,20,10,.42)'); g.fillStyle = q; g.fillRect(x, 0, 1024 / GORE, 256); } g.strokeStyle = 'rgba(60,40,30,.30)'; g.lineWidth = 1; for (let y = 8; y < 256; y += 8) { g.beginPath(); g.moveTo(0, y); g.lineTo(1024, y); g.stroke(); } }); g0.wrapS = THREE.RepeatWrapping; g0.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({ map: g0, side: THREE.DoubleSide, roughness: .85, emissive: '#ffffff', emissiveMap: g0, emissiveIntensity: .16 }), lm = new THREE.LineBasicMaterial({ color: '#f1ede2', transparent: true, opacity: .75 }), idx = []; for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV; j++) { const a = i * (NV + 1) + j, b = a + NV + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  for (let c = 0; c < 3; c++) { const a = c * TAU / 3 + .5, g = new THREE.BufferGeometry(), n = NU * (NV + 1), base = new Float32Array(n * 3), uv = new Float32Array(n * 2), flat = new Float32Array(n * 3), r = rand(c + 3), lean = new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(Math.sin(a) * .30, 0, -Math.cos(a) * .30)), at = new THREE.Vector3(Math.cos(a) * 5.7, 24.5 + c * .8, Math.sin(a) * 5.7), v = new THREE.Vector3(), rim = [];
    for (let i = 0; i < NU; i++) for (let j = 0; j <= NV; j++) { const u = i / (NU - 1), th = .10 + u * 1.32, f = j / NV * TAU, lobe = Math.abs(Math.sin(f * GORE / 2)), k = (i * (NV + 1) + j), q = R * Math.sin(th) * (1 + .055 * lobe * u), y = R * .72 * Math.cos(th) - (1 - lobe) * .0 + lobe * .10 * u - (u > .95 ? (1 - lobe) * .22 : 0); v.set(Math.cos(f) * q, y, Math.sin(f) * q).applyMatrix4(lean).add(at); base.set([v.x, v.y, v.z], k * 3); uv.set([j / NV, u], k * 2); if (i === NU - 1 && j % (NV / GORE) === 0 && j < NV) rim.push(v.clone());
      // where this bit of cloth ends up on the water: a crumpled sheet
      const fr = (.3 + u * 3.9) * (1 + .22 * Math.sin(f * 3 + c * 2) + .12 * Math.sin(f * 5 + c)); flat.set([Math.cos(f) * fr * 1.25, .05 + .16 * Math.abs(Math.sin(f * 7 + u * 5 + c)) * (1 - u * .5) + .10 * Math.sin(u * 9 + f * 4), Math.sin(f) * fr * .8], k * 3); }
    g.setAttribute('position', new THREE.BufferAttribute(base.slice(), 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); const mesh = new THREE.Mesh(g, mat); mesh.frustumCulled = false;
    const knot = new THREE.Vector3(0, 8.6, 0), lp = []; for (const p of rim) lp.push(knot, p); lp.push(new THREE.Vector3(Math.cos(a) * .5, TOP + .1, Math.sin(a) * .5), knot); const lines = new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lp), lm.clone()); lines.frustumCulled = false; const to = [[-17, -8], [-5, -21], [12, -20]][c]; out.push({ mesh, lines, base, flat, to, r: r(), at }); }
  return { list: out, mat, NU, NV };
}

// ---------- water in the air ----------
function makeSpray(foam) {
  const g = new THREE.Group(), r = rand(77), U = { h: { value: -1 }, px: { value: 600 }, map: { value: null }, fm: { value: foam } };
  const pts = (n, f, frag, o = {}) => { const p0 = [], v0 = [], q = []; for (let i = 0; i < n; i++) f(i, p0, v0, q); const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(p0, 3)); b.setAttribute('v', new THREE.Float32BufferAttribute(v0, 3)); b.setAttribute('q', new THREE.Float32BufferAttribute(q, 4)); const m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U, map: { value: o.map || null } }, vertexShader: `attribute vec3 v;attribute vec4 q;uniform float h,px;varying float A,B;varying vec2 S;void main(){float t=h-q.x,L=t/q.z;vec3 p=position;float k=${F(o.drag ?? .35)},e=(1.-exp(-k*t))/k;p+=v*e;p.y-=${F(o.g ?? 9.8)}*.5*t*t;A=(t<0.||L>1.||p.y<-.6)?0.:${o.fade || '1.-L*L'};B=q.w;S=vec2(cos(q.w*6.28),sin(q.w*6.28));vec4 a=modelViewMatrix*vec4(p,1.);gl_Position=projectionMatrix*a;gl_PointSize=A<=0.?0.:min(${F(o.max ?? 60)},q.y*(${o.grow || '1.'})*px/-a.z);if(A<=0.)gl_Position=vec4(2.,2.,2.,1.);}`, fragmentShader: frag }); const s = new THREE.Points(b, m); s.frustumCulled = false; s.renderOrder = o.order || 5; g.add(s); return s; };
  const END = '\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}';
  // drops: thrown out in a crown, a tall middle jet, and small late ones
  pts(1500, (i, p, v, q) => { const a = r() * TAU, jet = i % 5 === 0, z = 1.9 + r() * .9, up = jet ? 7 + r() * 5.5 : 3 + r() * 6.5, o = jet ? 1 + r() * 2 : 2.2 + r() * 5.2; p.push(Math.cos(a) * z, -.1, Math.sin(a) * z); v.push(Math.cos(a) * o, up, Math.sin(a) * o); q.push(r() * r() * .55, .022 + r() * r() * .085, 1.2 + r() * 1.4, r()); }, `varying float A,B;varying vec2 S;void main(){vec2 u=gl_PointCoord*2.-1.;float d=dot(u,u);if(d>1.)discard;float l=.55+.45*dot(normalize(vec3(u.x,-u.y,sqrt(1.-d))),normalize(vec3(-.4,.7,.5)));gl_FragColor=vec4(vec3(.80,.90,.96)*(.60+.62*l),A*smoothstep(1.,.35,d)*.8);${END}`, { max: 46, order: 7 });
  // torn sheets of white water
  const soft = tex('img/puff.png');
  pts(150, (i, p, v, q) => { const a = r() * TAU, z = 2 + r() * .7, up = 2.6 + r() * 7.2, o = 1.4 + r() * 4.2; p.push(Math.cos(a) * z, -.2, Math.sin(a) * z); v.push(Math.cos(a) * o, up, Math.sin(a) * o); q.push(r() * .35, 1.0 + r() * 1.5, .9 + r() * 1.1, r()); }, `uniform sampler2D fm;varying float A,B;varying vec2 S;void main(){vec2 u=gl_PointCoord*2.-1.;float d=length(u);if(d>1.)discard;vec2 w=mat2(S.x,-S.y,S.y,S.x)*u*.17+B*7.;float n=texture2D(fm,w).r*.55+texture2D(fm,w*2.7).b*.45;float a=smoothstep(.30+d*.62,.62+d*.55,n+A*.25)*A;if(a<.02)discard;gl_FragColor=vec4(mix(vec3(.52,.70,.78),vec3(.95,.98,1.),smoothstep(.35,-.5,u.y)*.7+n*.4),a*.85);${END}`, { max: 420, drag: .5, grow: '.55+1.1*L', order: 6 });
  // fine mist that hangs in the wind
  pts(54, (i, p, v, q) => { const a = r() * TAU, z = 1 + r() * 2.4; p.push(Math.cos(a) * z, .3 + r(), Math.sin(a) * z); v.push(Math.cos(a) * (1 + r() * 3) + 1.1, 1.2 + r() * 3.4, Math.sin(a) * (1 + r() * 3)); q.push(.05 + r() * .5, 3.4 + r() * 3.2, 2.6 + r() * 2.6, r()); }, `uniform sampler2D map;varying float A,B;varying vec2 S;void main(){vec2 u=mat2(S.x,-S.y,S.y,S.x)*(gl_PointCoord-.5)*.98+.5;float a=texture2D(map,u).a;gl_FragColor=vec4(vec3(.90,.94,.97),a*A*.15);${END}`, { map: soft, max: 500, g: .5, drag: 1.1, grow: '.5+1.1*L', fade: 'sin(3.1416*pow(L,.6))', order: 8 });
  // the crown: two thin walls of water that rise, lean out and fall back in rags
  const walls = [[2.35, 7.6, 3.1, 0], [2.7, 5.4, 4.4, .10]].map(([R0, up, out, dl]) => { const c = new THREE.CylinderGeometry(1, 1, 1, 128, 14, true), m = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { h: U.h, fm: { value: foam } }, vertexShader: `uniform float h;varying vec2 S;varying float K;varying vec3 N;void main(){float t=max(h-${F(dl)},0.),a=atan(position.z,position.x),v=position.y+.5;float j=1.+.20*sin(a*9.+${F(R0)})+.16*sin(a*17.+2.)+.10*sin(a*31.);float top=max(0.,(${F(up)}*j*t-4.9*t*t));float H=top*v;float R=${F(R0)}+${F(out)}*t*(.30+.70*v*v)*(.9+.1*j);vec3 p=vec3(cos(a)*R,H-.35,sin(a)*R);S=vec2(a/6.2832,v);K=(h<${F(dl)}||top<=0.)?0.:t;N=normalize(vec3(cos(a),.35,sin(a)));gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);}`, fragmentShader: `uniform sampler2D fm;varying vec2 S;varying float K;varying vec3 N;void main(){if(K<=0.)discard;vec2 u=vec2(S.x*5.,S.y*.55-K*.35);float n=texture2D(fm,u).r*.5+texture2D(fm,u*vec2(2.6,2.1)).b*.5;float a=smoothstep(.12+S.y*.52+K*.22,.40+S.y*.52+K*.22,n);a*=smoothstep(1.75,.7,K);if(a<.02)discard;float l=.62+.45*max(dot(N,normalize(vec3(-.62,.5,.62))),0.);gl_FragColor=vec4(mix(vec3(.38,.66,.72),vec3(.92,.96,.98),smoothstep(.25,.75,n+S.y*.3))*l,a*.86);${END}` }), o = new THREE.Mesh(c, m); o.frustumCulled = false; o.renderOrder = 5; g.add(o); return o; });
  return { g, U, walls };
}

/** The whole scene. event: 'splash' when it hits, 'wave' now and then, 'landed' when the talking can start. */
export function makeSplashdown(cfg, camera, event) {
  const s = new THREE.Scene(); s.environment = dayEnv(); s.environmentIntensity = .62; const sky = skyDome(1); sky.scale.setScalar(2600); s.add(sky); const sun = new THREE.DirectionalLight('#fff0d8', 3.0); sun.position.copy(SUN).multiplyScalar(50); s.add(sun, new THREE.HemisphereLight('#cfe4ff', '#12475c', .9));
  const foam = foamTex(), u = { T: { value: 0 }, hit: { value: -1 }, calm: { value: 0 } }, sea = makeOcean(foam, u), cap = makeCapsule(cfg), ch = makeChutes(), spray = makeSpray(foam); s.add(sea, cap.G, spray.g); const rig = new THREE.Group(); s.add(rig); for (const c of ch.list) { rig.add(c.lines); s.add(c.mesh); }
  const V0 = 8.2, Y0 = 47; let y = Y0, vy = -V0, hit = -1, tx = .05, tz = -.04, wx = 0, wz = 0, done = false, wave = 4, dist = 0, slack = 0, cx = 0, look = 0; const up = new THREE.Vector3(), q = new THREE.Quaternion(), Y = new THREE.Vector3(0, 1, 0), fixed = Y0;
  const api = { s, get hit() { return hit; }, landed: false,
    update(dt, t) {
      dt = Math.min(dt, .05); u.T.value = t; const [h, gx, gz] = seaAt(0, 0, t); if (hit >= 0) hit += dt;
      // floating: the deeper it sits, the harder the water pushes; the splash hole lets it dive first
      if (hit < 0) { y += vy * dt; tx = Math.sin(t * .9) * .05; tz = Math.sin(t * .7 + 1) * .06; if (y < h - .15) { hit = 0; wx = .55; wz = -.75; event('splash'); } }
      else { for (let i = 0; i < 2; i++) { const d = dt / 2, sub = clamp(h - y, 0, 3.0), hole = 1 - .72 * Math.exp(-hit * 3.2); vy += (-9.8 + 9.8 * (sub / 1.12) * hole - (sub > 0 ? vy * (1.0 + .32 * Math.abs(vy)) : 0)) * d; y += vy * d; wx += ((gz * .5 - tx) * 7.5 - wx * 1.8) * d; wz += ((-gx * .5 - tz) * 7.5 - wz * 1.8) * d; tx += wx * d; tz += wz * d; } if ((wave -= dt) < 0) { wave = 3.6 + Math.sin(t * 3) * .9; event('wave'); } }
      cap.G.position.set(0, y, 0); cap.G.rotation.set(tx, .55 + (hit > 0 ? Math.sin(hit * .13) * .30 : 0), tz, 'YXZ'); cap.wet(smooth(0, .5, hit)); const c = sea.material.uniforms.cap.value; c.z = smooth(-.1, .6, hit); c.w = hit < 0 ? smooth(14, 0, y) : 0;
      cap.bags.forEach((b, i) => { const k = smooth(0, 1, (hit - 2.3 - i * .22) / .9); b.scale.setScalar(Math.max(.001, k * (1 + .10 * Math.sin(Math.min(1, k) * 9) * (1 - k)))); }); cap.lamp.visible = hit > 0 && (t * 1.2) % 1 < .14;
      u.hit.value = hit; spray.U.h.value = hit; spray.g.visible = hit >= 0 && hit < 6; spray.U.px.value = size.h * Math.min(1.5, window.devicePixelRatio || 1) / (2 * Math.tan(camera.fov * Math.PI / 360));
      // parachutes: full on the way down, then they sink to the side and lie on the waves
      slack = hit < 0 ? 0 : hit; rig.position.set(0, y, 0); rig.rotation.set(tx * .3, 0, tz * .3);
      ch.list.forEach((o, n) => { const a = o.mesh.geometry.attributes.position, p = a.array, b = o.base, f = o.flat, w = hit < 0 ? .5 * (1 + Math.sin(t * 2.1 + n * 2)) * .035 : 0; o.lines.material.opacity = .75 * (1 - smooth(.1, 1.1, slack)); o.lines.visible = slack < 1.1; if (slack > 9 && ((t * 30) | 0) % 2) return;
        for (let i = 0; i < ch.NU; i++) { const uu = i / (ch.NU - 1), k = smooth(.15 + (1 - uu) * .9 + n * .35, 4.3 + (1 - uu) * 1.0 + n * .5, slack), side = smooth(-.6, 2.6 + n * .3, slack); for (let j = 0; j <= ch.NV; j++) { const e = (i * (ch.NV + 1) + j) * 3, br = 1 + w * uu; let X = o.at.x + (b[e] - o.at.x) * br, YY = b[e + 1] + y, Z = o.at.z + (b[e + 2] - o.at.z) * br; if (slack > 0) { const fx = o.to[0] + f[e], fz = o.to[1] + f[e + 2]; X += o.to[0] * side; Z += o.to[1] * side; const ruf = Math.sin(j * .7 + t * 5 + i) * .25 * Math.sin(k * Math.PI) * uu; X += (fx - X) * k; Z += (fz - Z) * k; const g = k > .3 ? seaAt(X, Z, t)[0] : 0; YY += (g + f[e + 1] - YY) * k + ruf; if (YY < g - .02 && k > .3) YY = g + .02; } p[e] = X; p[e + 1] = YY; p[e + 2] = Z; } } a.needsUpdate = true; if (slack > 0 || ((t * 30) | 0) % 3 === 0) o.mesh.geometry.computeVertexNormals(); });
      // camera: far away for the parachutes, close to the water for the splash, then a slow drift around
      const port = size.w < size.h, near = port ? 20 : 14.5, far = port ? 74 : 60, k = smooth(Y0 * .92, 1.5, hit < 0 ? y : 0), ang = 1.02 - (hit > 0 ? Math.min(hit, 40) * .016 : 0) + (1 - k) * .25; dist = far + (near - far) * k; const px = Math.cos(ang) * dist, pz = Math.sin(ang) * dist, sh = hit >= 0 && hit < 1.2 ? (1.2 - hit) * .20 : 0; const cy = Math.max(seaAt(px, pz, t)[0] * .4 + (port ? 5.4 : 4.0) + (1 - k) * 6, seaAt(px, pz, t)[0] + .9);
      camera.up.copy(Y); camera.near = .2; camera.far = 5200; camera.fov = 44; camera.clearViewOffset(); camera.position.set(px + Math.sin(t * 61) * sh, cy + Math.sin(t * 53) * sh, pz + Math.sin(t * 47) * sh); const ly = hit < 0 ? y + 1.8 + (1 - k) * 13 : 1.9 + smooth(.1, .8, hit) * 1.0 - smooth(1.5, 4, hit) * 1.0 + y * .25; camera.lookAt(0, ly, 0);
      if (api.landed) look += (1 - look) * Math.min(1, dt * 2.2); if (look > .001) { if (port) camera.setViewOffset(size.w, size.h, 0, size.h * .20 * look, size.w, size.h); else camera.setViewOffset(size.w, size.h, size.w * .20 * look, 0, size.w, size.h); } camera.updateProjectionMatrix();
      if (hit > 6.2 && !done) { done = true; api.landed = true; event('landed'); }
    },
    dispose() { s.traverse((o) => { if (o.geometry) o.geometry.dispose(); const m = o.material; if (m) { for (const k of ['map', 'bumpMap', 'emissiveMap']) if (m[k] && m[k].isCanvasTexture) m[k].dispose(); m.dispose(); } }); foam.dispose(); } };
  return api;
}
