import test from 'node:test';
import assert from 'node:assert/strict';
import { limits, makeItem, makeWalkthrough } from '../src/model.ts';
import { exportTemplate, importTemplate } from '../src/template.ts';

const create = () =>
  makeWalkthrough({
    title: 'Personal rental title',
    address: 'Private address',
    moveInDate: '2026-07-12',
    roomNames: ['Kitchen', 'Bedroom'],
  });
const envelope = (rooms: unknown) => ({ format: 'sillnote.checklist', version: 1, rooms });
const file = (value: unknown) => new Blob([JSON.stringify(value)], { type: 'application/json' });

test('checklist export contains only ordered room names and labels even with populated move-in and move-out evidence', async () => {
  const record = create();
  const item = makeItem('Cabinet doors');
  item.moveIn = {
    condition: 'attention',
    note: 'Private observations',
    photos: [{ id: 'private-photo', name: 'personal.jpg', dataUrl: 'private photo data' }],
  };
  item.moveOut = { condition: 'good', note: 'Repaired by resident', photos: [] };
  record.rooms[0].items = [item, makeItem('Lights')];
  record.rooms[1].items = [];
  record.moveOutDate = '2026-08-01';
  const exported = exportTemplate(record);
  assert.equal(exported.type, 'application/json');
  assert.deepEqual(
    JSON.parse(await exported.text()),
    envelope([
      { name: 'Kitchen', items: ['Cabinet doors', 'Lights'] },
      { name: 'Bedroom', items: [] },
    ]),
  );
  const [restored, again] = await Promise.all([importTemplate(exported), importTemplate(exported)]);
  assert.notEqual(restored[0].id, record.rooms[0].id);
  assert.notEqual(restored[0].items[0].id, item.id);
  assert.notEqual(restored[0].id, again[0].id);
  assert.notEqual(restored[0].items[0].id, again[0].items[0].id);
  assert.deepEqual(restored[0].items[0].moveIn, { condition: 'unchecked', note: '', photos: [] });
  assert.deepEqual(restored[0].items[0].moveOut, { condition: 'unchecked', note: '', photos: [] });
  restored[0].items[0].moveIn.note = 'New private note';
  assert.equal(restored[0].items[0].moveOut.note, '');
  assert.equal(again[0].items[0].moveIn.note, '');
  assert.equal(restored[1].items.length, 0);
});

test('import requires exactly the v1 public checklist fields at every level', async () => {
  const room = { name: 'Kitchen', items: ['Sink'] };
  for (const invalid of [
    null,
    [],
    {},
    { ...envelope([room]), version: 2 },
    { ...envelope([room]), version: '1' },
    { ...envelope([room]), format: 'sillnote.walkthrough' },
    { ...envelope([room]), address: '' },
    envelope([]),
    envelope({}),
    envelope([null]),
    envelope([{ name: 'Kitchen' }]),
    envelope([{ ...room, id: 'private' }]),
    envelope([{ ...room, items: [{ label: 'Sink', note: 'private' }] }]),
    envelope([{ ...room, name: '  ' }]),
    envelope([{ ...room, name: 'Two\nlines' }]),
    envelope([{ ...room, items: [null] }]),
    envelope([{ ...room, items: ['X'.repeat(limits.label + 1)] }]),
    envelope([{ ...room, name: 'X'.repeat(limits.label + 1) }]),
    envelope(Array(limits.rooms + 1).fill(room)),
    envelope([{ ...room, items: Array(limits.items + 1).fill('Sink') }]),
  ])
    await assert.rejects(importTemplate(file(invalid)));
  await assert.rejects(importTemplate(new Blob(['{'])), /JSON/);
  await assert.rejects(
    importTemplate(
      new Blob([
        '{"format":"sillnote.checklist","version":1,"rooms":[{"name":"X","items":[],"__proto__":{}}]}',
      ]),
    ),
    /only/,
  );
});

test('validation enforces the strict byte budget before reading and rejects unexportable records', async () => {
  await assert.rejects(importTemplate(new Blob()), /256 KiB/);
  await assert.rejects(importTemplate(new Blob([new Uint8Array(256 * 1024)])), /256 KiB/);
  const record = create();
  record.rooms = [];
  assert.throws(() => exportTemplate(record), /1 and 48 rooms/);
  const large = create();
  const name = '界'.repeat(limits.label);
  large.rooms = Array.from({ length: 10 }, () => ({
    id: crypto.randomUUID(),
    name: 'Room',
    items: Array.from({ length: 100 }, () => makeItem(name)),
  }));
  assert.throws(() => exportTemplate(large), /too large/);
  large.rooms[0].items[0].label = '   ';
  assert.throws(() => exportTemplate(large), /label/);
});
