// Writes the list of game files, with a fingerprint of each one, into sw.js. Netlify runs this on every deploy.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..'), out = [];
const walk = (d) => { for (const n of readdirSync(join(root, d)).sort()) { const f = `${d}/${n}`; if (statSync(join(root, f)).isDirectory()) walk(f); else out.push(f); } };
for (const d of ['font', 'icons', 'img', 'lib', 'models', 'voice']) walk(d); out.push('manifest.webmanifest');
const code = []; for (const d of ['css', 'js']) { const a = out.length; walk(d); code.push(...out.splice(a)); }
const mark = (f) => createHash('sha256').update(readFileSync(join(root, f))).digest('hex').slice(0, 10), p = join(root, 'sw.js'), s = readFileSync(p, 'utf8');
const list = `// LIST START (written by tools/files.mjs)\nconst CODE = [\n  '/',\n${code.map((f) => `  '/${f}',\n`).join('')}];\nconst FILES = {\n${out.map((f) => `  '/${f}': '${mark(f)}',\n`).join('')}};\n// LIST END`;
writeFileSync(p, s.replace(/\/\/ LIST START[\s\S]*?\/\/ LIST END/, () => list)); console.log(`${code.length} code files, ${out.length} other files`);
