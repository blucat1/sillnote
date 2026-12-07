import { readdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const dir = new URL('../dist/', import.meta.url);
const files = (await readdir(dir, { recursive: true, withFileTypes: true }))
  .filter((entry) => entry.isFile() && !['sw.js', 'release.json', '.nojekyll'].includes(entry.name))
  .map((entry) =>
    relative(fileURLToPath(dir), join(entry.parentPath, entry.name)).split(sep).join('/'),
  )
  .sort();
const digest = createHash('sha256');
for (const file of files) {
  digest.update(file);
  digest.update(await readFile(new URL(file, dir)));
}
const version = digest.digest('hex').slice(0, 18);
await writeFile(
  new URL('sw.js', dir),
  `const scope = self.registration.scope;
const prefix = 'sillnote:' + scope + ':';
const cacheName = prefix + '${version}';
const urls = ${JSON.stringify(files)}.map(path => new URL(path, scope).href);
const shell = new URL('index.html', scope).href;
self.addEventListener('install', event => {
  event.waitUntil(caches.open(cacheName).then(cache => cache.addAll(urls.map(url => new Request(url, {cache:'reload'})))));
});
self.addEventListener('activate', event => {
  event.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(key => key.startsWith(prefix) && key !== cacheName).map(key => caches.delete(key)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', event => {
  if (event.request.method !== 'GET') return;
  const requested = new URL(event.request.url);
  const page = event.request.mode === 'navigate' && (requested.pathname === new URL(scope).pathname || requested.pathname === new URL(shell).pathname);
  if (!page && !urls.includes(requested.href)) return;
  event.respondWith(caches.open(cacheName).then(cache => cache.match(page ? shell : requested.href, {ignoreVary: true})).then(hit => hit || fetch(event.request)));
});
`,
);
console.log('Offline app shell prepared with ' + files.length + ' local files.');
const releaseFiles = [...files, 'sw.js'];
const assets = await Promise.all(
  releaseFiles.map(async (path) => ({
    path,
    sha256: createHash('sha256')
      .update(await readFile(new URL(path, dir)))
      .digest('hex'),
  })),
);
await writeFile(
  new URL('release.json', dir),
  JSON.stringify({ revision: process.env.GITHUB_SHA || 'local', assets }),
);
