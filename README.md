# Star Captain

A 3D space explorer game for kids. Build a rocket, learn about gravity, launch from Earth and visit 51 places.

Live at https://star-captain.netlify.app

- Plain JavaScript modules and a bundled copy of three.js. No build step: Netlify serves these files as they are.
- To run it on a computer: `python3 -m http.server 8123`, then open http://localhost:8123.
- Saves: `js/cloud.js`. A copy stays on the device and one goes to Supabase (`supabase/starcaptain_players.sql`). Players sign in by name only.
- Saves from two devices are combined, never overwritten: stickers and shop items add up, stars are counted per device, and the newest ship design wins.
- `js/resume.js` loads the page again whenever a kid comes back to the game, so the newest save and version are always on screen. It then opens the same screen again.
- `sw.js` keeps the game working without internet. After adding or removing files, update its FILES list and raise the CACHE number.
- Voices are recorded ahead of time in `voice/`. Image and model credits are inside the game (info button).
