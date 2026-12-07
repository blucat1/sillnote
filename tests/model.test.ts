import 'fake-indexeddb/auto';
import test from 'node:test';
import assert from 'node:assert/strict';
import {
  conditions,
  conditionLabels,
  limits,
  makeWalkthrough,
  preferredPhase,
} from '../src/model.ts';
import {
  deleteWalkthrough,
  exportBackup,
  importBackup,
  listWalkthroughs,
  saveWalkthrough,
  StorageConflictError,
} from '../src/storage.ts';
import { inspectImage, preparePhoto } from '../src/photos.ts';

const seed = () =>
  makeWalkthrough({
    title: ' Our apartment ',
    address: '12 Main',
    moveInDate: '2026-05-01',
    roomNames: ['Kitchen', 'Bedroom'],
  });

test('new rooms and phases have independent evidence and unique identifiers', () => {
  const doc = seed();
  assert.equal(doc.title, 'Our apartment');
  assert.equal(doc.revision, 0);
  const first = doc.rooms[0].items[0];
  first.moveIn.note = 'Small mark';
  assert.equal(first.moveOut.note, '');
  assert.deepEqual(conditions, ['unchecked', 'good', 'wear', 'attention', 'na']);
  assert.notEqual(conditionLabels.unchecked, conditionLabels.na);
  assert.equal(
    doc.rooms[0].items.some((i) => i.label === 'Appliances'),
    true,
  );
  assert.equal(
    doc.rooms[1].items.some((i) => i.label === 'Appliances'),
    false,
  );
});

test('backup restores an independent record preserving dates, timestamps, evidence and both phases', async () => {
  const original = seed();
  original.revision = 4;
  original.rooms[0].items[0].moveIn = {
    condition: 'wear',
    note: 'Mark under the sill',
    photos: [],
  };
  original.rooms[0].items[0].moveOut = { condition: 'good', note: 'Repainted', photos: [] };
  const fresh = await importBackup(exportBackup(original));
  assert.notEqual(fresh.id, original.id);
  assert.notEqual(fresh.rooms[0].id, original.rooms[0].id);
  assert.notEqual(fresh.rooms[0].items[0].id, original.rooms[0].items[0].id);
  assert.equal(fresh.revision, 0);
  assert.equal(fresh.moveInDate, original.moveInDate);
  assert.equal(fresh.createdAt, original.createdAt);
  assert.deepEqual(fresh.rooms[0].items[0].moveIn, original.rooms[0].items[0].moveIn);
  assert.deepEqual(fresh.rooms[0].items[0].moveOut, original.rooms[0].items[0].moveOut);
});

test('rejects malformed backups, invalid dates, duplicate IDs, oversized notes and external image URLs', async () => {
  await assert.rejects(importBackup(new Blob(['not json'])), /JSON/);
  await assert.rejects(importBackup(new Blob(['{"version":3}'])), /supported/);
  const invalids = [
    (r: ReturnType<typeof seed>) => {
      r.moveInDate = '2026-02-30';
    },
    (r: ReturnType<typeof seed>) => {
      r.moveOutDate = '2025-12-31';
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[0].id = r.id;
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[0].items[0].moveIn.note = 'a'.repeat(limits.note + 1);
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[0].items[0].moveIn.photos.push({
        id: 'p1',
        name: 'x',
        dataUrl: 'https://example.com/x.jpg',
      });
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[0].items[0].moveIn.photos.push({
        id: 'p1',
        name: 'x',
        dataUrl: 'data:image/jpeg;base64,PGh0bWw+',
      });
    },
  ];
  for (const modify of invalids) {
    const row = seed();
    modify(row);
    await assert.rejects(
      importBackup(
        new Blob([
          JSON.stringify({ format: 'sillnote.walkthrough', version: 1, walkthrough: row }),
        ]),
      ),
    );
  }
});

test('rejects conflicting caller revisions before opening a database', async () => {
  await assert.rejects(saveWalkthrough(seed(), 3), StorageConflictError);
});

test('photo headers verify dimensions before processing a mislabeled or oversized image', async () => {
  await assert.rejects(
    preparePhoto(new File(['<svg></svg>'], 'image.jpg', { type: 'image/jpeg' })),
    /valid JPEG/,
  );
  const png = new Uint8Array(33);
  png.set([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);
  const view = new DataView(png.buffer);
  view.setUint32(16, 800);
  view.setUint32(20, 900);
  assert.deepEqual(inspectImage(png), { type: 'image/png', width: 800, height: 900 });
  view.setUint32(16, 100000);
  assert.throws(() => inspectImage(png), /too large/);
  assert.throws(() => inspectImage(Uint8Array.from([255, 216, 255, 233])), /valid JPEG/);
});

test('create, restore and delete are transactional and a stale tab cannot overwrite or resurrect records', async () => {
  const draft = seed();
  const created = await saveWalkthrough(draft, 0);
  assert.equal(created.revision, 1);
  assert.deepEqual(
    (await listWalkthroughs()).find((r) => r.id === draft.id),
    created,
  );
  await assert.rejects(saveWalkthrough(draft, 0), StorageConflictError);
  const writes = await Promise.allSettled(
    ['North unit', 'South unit'].map((title) => saveWalkthrough({ ...created, title }, 1)),
  );
  const [winner] = writes.filter((r) => r.status === 'fulfilled');
  const [loser] = writes.filter((r) => r.status === 'rejected');
  assert.ok(winner && loser && loser.reason instanceof StorageConflictError);
  const saved = winner.value;
  assert.equal(saved.revision, 2);
  await assert.rejects(deleteWalkthrough(saved.id, 1), StorageConflictError);
  const clone = await saveWalkthrough(await importBackup(exportBackup(saved)), 0);
  assert.deepEqual((await listWalkthroughs()).map((r) => r.id).sort(), [clone.id, saved.id].sort());
  await deleteWalkthrough(saved.id, 2);
  await assert.rejects(saveWalkthrough(saved, 2), StorageConflictError);
  await assert.rejects(deleteWalkthrough(saved.id, 2), StorageConflictError);
  assert.deepEqual(await listWalkthroughs(), [clone]);
  await deleteWalkthrough(clone.id, 1);
  assert.deepEqual(await listWalkthroughs(), []);
});

test('file and per-observation photo bounds reject large inputs before decoding', async () => {
  const original = seed();
  const photos = original.rooms[0].items[0].moveIn.photos;
  const invalid = {
    id: 'p1',
    name: 'photo.jpg',
    dataUrl: 'data:image/jpeg;base64,' + 'A'.repeat(Math.ceil(limits.storedPhotoBytes / 3) * 4 + 4),
  };
  photos.push(invalid);
  assert.throws(() => exportBackup(original), /oversized photo/);
  photos.splice(0);
  for (let i = 0; i <= limits.photosPerObservation; i++)
    photos.push({ id: 'p' + i, name: 'x.jpg', dataUrl: 'data:image/jpeg;base64,AA==' });
  assert.throws(() => exportBackup(original), /attachments per observation/);
  await assert.rejects(
    preparePhoto(new File([new Uint8Array(limits.inputPhotoBytes + 1)], 'too-big.jpg')),
    /16 MiB/,
  );
});

test('reopening a walkthrough selects move-out when it has a date, rating, notes, or photos', () => {
  const edits = [
    (r: ReturnType<typeof seed>) => {
      r.moveOutDate = '2026-12-31';
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[1].items[0].moveOut.condition = 'na';
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[1].items[0].moveOut.note = 'Returned keys';
    },
    (r: ReturnType<typeof seed>) => {
      r.rooms[1].items[0].moveOut.photos.push({ id: 'p1', name: 'keys.jpg', dataUrl: '' });
    },
  ];
  const baseline = seed();
  baseline.rooms[0].items[0].moveIn.condition = 'attention';
  assert.equal(preferredPhase(baseline), 'moveIn');
  for (const edit of edits) {
    const record = seed();
    edit(record);
    assert.equal(preferredPhase(record), 'moveOut');
  }
});
