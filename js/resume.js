// Back from another app, another tab or a dark screen: load the page again, so the newest save and the newest version of the game
// are on the screen before anyone can play. Without internet the page cannot load again, so the game just goes on.
export function onReturn({ cover, before, short, offline }) {
  let gone = 0, busy = false;
  async function back() {
    if (busy) return; busy = true; const off = cover();
    for (let i = 0; i < 3; i++) {
      const c = new AbortController(), t = setTimeout(() => c.abort(), 4000);
      try { const r = await fetch('/?' + Date.now(), { method: 'HEAD', cache: 'no-store', signal: c.signal }); if (r.ok) { before(); location.reload(); return; } } catch { } finally { clearTimeout(t); }
      await new Promise(f => setTimeout(f, 700));
    }
    busy = false; off(); offline();
  }
  document.addEventListener('visibilitychange', () => { if (document.hidden) gone = Date.now(); else if (gone && Date.now() - gone > 1500) back(); else short(); });
  addEventListener('pageshow', e => { if (e.persisted) back(); }); document.addEventListener('resume', back);
  // a device left open that nobody touches keeps following the newest play from other devices
  let touched = Date.now(); const idle = () => Date.now() - touched > 90000;
  for (const e of ['pointerdown', 'touchstart', 'keydown']) document.addEventListener(e, () => { const was = idle(); touched = Date.now(); if (was && !busy) short(); }, { capture: true, passive: true });
  setInterval(() => { if (idle() && !document.hidden && !busy) short(); }, 30000);
}
