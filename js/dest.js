// Looking around a destination: drag to spin, pinch or scroll to zoom.
import { THREE, renderer, starfield, spaceEnv, freeRect, centerIn, fitDist, size } from './core.js';
import { makeBody, blackHolePass, LIGHT } from './bodies.js';

export function destStage(place, getPanel) {
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(38, 1, .01, 4000); let yaw = 0, pitch = 0, zoom = 1, vy = .0, intro = 0;
  if (place.kind === 'blackhole') {
    const bh = blackHolePass(renderer); yaw = .5; pitch = .085; const off = new THREE.Vector2();
    return { scene, camera, drag(dx, dy) { yaw -= dx * .006; pitch = Math.max(-1.2, Math.min(1.2, pitch + dy * .004)); }, zoomBy(k) { zoom = Math.max(.45, Math.min(1.5, zoom / k)); }, actions: [], update(dt, t) { yaw += dt * .012; intro = Math.min(1, intro + dt * .4); this.t = t; }, dispose: () => bh.dispose(),
      render() { const f = freeRect(getPanel()); off.set((f.x + f.w / 2) / size.w * 2 - 1, 1 - (f.y + f.h / 2) / size.h * 2); const ax = size.w / size.h, need = Math.max(.3 * 2 / (f.h / size.h * 2) * .82, .66 / (f.w / size.w) / ax * .74); bh.render(yaw, pitch, 17, off, need * zoom * (1.9 - .9 * (1 - (1 - intro) ** 3)), this.t || 0, size.w * renderer.getPixelRatio() > 1500 ? .5 : .7); } };
  }
  const b = makeBody(place), low = b.low ?? -1.3; yaw = b.yaw || 0; pitch = b.pitch || 0; const holder = new THREE.Group(); holder.add(b.group); scene.add(holder, starfield()); const L = new THREE.DirectionalLight('#fff', 3.2); L.position.copy(b.light || LIGHT).multiplyScalar(10); scene.add(L, new THREE.AmbientLight('#8899bb', .35)); if (place.kind === 'craft') { scene.environment = spaceEnv(); scene.environmentIntensity = .7; } if (b.off) b.group.position.x = -b.off * 1.1;
  return { scene, camera, actions: b.actions || [], body: b, drag(dx, dy) { yaw -= dx * .007; pitch = Math.max(low, Math.min(1.3, pitch + dy * .006)); vy = -dx * .007; }, zoomBy(k) { zoom = Math.max(.42, Math.min(1.7, zoom / k)); },
    update(dt, t) { intro = Math.min(1, intro + dt * .45); vy *= Math.exp(-dt * 4); yaw += vy * dt * 60; const f = freeRect(getPanel()), d = Math.max(fitDist(camera, f, b.radius * 1.12), fitDist(camera, f, .1, (b.wide || b.radius) * 1.08) * (b.wide ? .92 : 1)) * zoom * (1 + 2.2 * (1 - intro) ** 3), sw = b.sway ? .22 * Math.sin(t * .25) : 0, y = yaw + sw; camera.position.set(Math.sin(y) * Math.cos(pitch) * d, Math.sin(pitch) * d, Math.cos(y) * Math.cos(pitch) * d); camera.lookAt(0, 0, 0); centerIn(camera, f); b.update(dt, t, camera); } };
}
