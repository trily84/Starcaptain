// Back from another app, another tab or a dark screen: the game goes on exactly where it was. It never loads the page again by itself.
// It only looks quietly for news from other devices (stickers, stars, new players).
export function onReturn({ news, away }) {
  let gone = 0, touched = Date.now(); const idle = () => Date.now() - touched > 90000;
  document.addEventListener('visibilitychange', () => { if (document.hidden) { gone = Date.now(); away(); } else if (gone && Date.now() - gone > 1500) news(); });
  addEventListener('pageshow', (e) => { if (e.persisted) news(); });
  // a device left open that nobody touches: look once a minute for the first ten minutes, and again at the next touch
  for (const e of ['pointerdown', 'keydown']) document.addEventListener(e, () => { const was = idle(); touched = Date.now(); if (was) news(); }, { capture: true, passive: true });
  setInterval(() => { if (idle() && Date.now() - touched < 600000 && !document.hidden) news(); }, 60000);
}
