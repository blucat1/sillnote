import { createHash } from 'node:crypto';
import { setTimeout } from 'node:timers/promises';

const root = new URL('https://blucat1.github.io/sillnote/');
const expected = process.argv[2];

async function request(path, version) {
  const url = new URL(path, root);
  if (url.origin !== root.origin || !url.pathname.startsWith(root.pathname))
    throw new Error('Unexpected asset origin or path.');
  url.searchParams.set('release', version);
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(path + ' returned HTTP ' + response.status);
  return response;
}

async function check() {
  const release = await (await request('release.json', expected || Date.now().toString())).json();
  if (!/^[a-f0-9]{40}$/.test(release.revision) || (expected && expected !== release.revision))
    throw new Error('The expected release is not yet public.');
  if (
    !Array.isArray(release.assets) ||
    release.assets.length > 100 ||
    !['index.html', 'sw.js', 'app.webmanifest'].every((p) =>
      release.assets.some((a) => a.path === p),
    )
  )
    throw new Error('Invalid release manifest.');
  const homepage = await (await request('./', release.revision)).arrayBuffer();
  const hash = (bytes) => createHash('sha256').update(Buffer.from(bytes)).digest('hex');
  if (hash(homepage) !== release.assets.find((a) => a.path === 'index.html').sha256)
    throw new Error('The public home did not serve the published app.');
  for (let start = 0; start < release.assets.length; start += 4) {
    await Promise.all(
      release.assets.slice(start, start + 4).map(async (asset) => {
        if (
          typeof asset.path !== 'string' ||
          !/^[a-zA-Z0-9_./-]+$/.test(asset.path) ||
          !/^[a-f0-9]{64}$/.test(asset.sha256)
        )
          throw new Error('Malformed asset digest.');
        const response = await request(asset.path, release.revision);
        if (hash(await response.arrayBuffer()) !== asset.sha256)
          throw new Error(asset.path + ' differs from the published build.');
      }),
    );
  }
  console.log(
    'Verified public home and ' +
      release.assets.length +
      ' assets at ' +
      root.href +
      ' for ' +
      release.revision,
  );
}

for (let attempt = 1; ; attempt++) {
  try {
    await check();
    break;
  } catch (error) {
    if (attempt === 6) throw error;
    console.warn('Public check attempt ' + attempt + ': ' + error.message);
    await setTimeout(10000);
  }
}
