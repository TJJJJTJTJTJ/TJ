// Writes sw.js: the list of files kept on the phone for offline use, stamped with a version.
// Run `npm run release` after changing any file, otherwise phones keep the old version.
import { createHash } from 'node:crypto';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const FOLDERS = ['css', 'js', 'vendor', 'data', 'icons'];

export function buildServiceWorker() {
  const files = FOLDERS.flatMap((folder) =>
    readdirSync(root + folder, { recursive: true, withFileTypes: true })
      .filter((entry) => entry.isFile() && !entry.name.endsWith('.md'))
      .map((entry) => `${entry.parentPath}/${entry.name}`.replace(/\/+/g, '/').slice(root.length)),
  ).sort();
  files.unshift('index.html', 'manifest.webmanifest');

  const hash = createHash('sha256');
  for (const file of files) hash.update(file).update(readFileSync(root + file));
  const template = readFileSync(root + 'tools/sw-template.js', 'utf8');
  hash.update(template);

  return template
    .replace('VERSION', hash.digest('hex').slice(0, 12))
    .replace('[/* FILES */]', JSON.stringify(files.map((file) => (file === 'index.html' ? './' : file)), null, 2));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  writeFileSync(root + 'sw.js', buildServiceWorker());
}
