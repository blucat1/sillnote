import {
  conditions,
  limits,
  type Condition,
  type Item,
  type Observation,
  type Photo,
  type Room,
  type Walkthrough,
} from './model.ts';
import { checkPhotoData, validateEmbeddedPhoto } from './photos.ts';

const storeName = 'walkthroughs';
const backupFormat = 'sillnote.walkthrough';

function object(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== 'object' || Array.isArray(value))
    throw new Error('The walkthrough contains an invalid record.');
  return value as Record<string, unknown>;
}

function text(value: unknown, label: string, max: number, required = false): string {
  if (typeof value !== 'string' || value.length > max || (required && !value.trim())) {
    throw new Error(
      label +
        (required ? ' is required and' : '') +
        ' must contain at most ' +
        max +
        ' characters.',
    );
  }
  return value;
}

function array(value: unknown, label: string, max: number): unknown[] {
  if (!Array.isArray(value) || value.length > max)
    throw new Error('Invalid ' + label + '. The limit is ' + max + '.');
  return value;
}

function instant(value: unknown): string {
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(value) ||
    !Number.isFinite(Date.parse(value)) ||
    new Date(value).toISOString() !== value
  )
    throw new Error('Invalid walkthrough timestamp.');
  return value;
}

function day(value: unknown): string {
  if (value === '') return '';
  if (
    typeof value !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(value) ||
    !Number.isFinite(Date.parse(value + 'T00:00:00.000Z')) ||
    new Date(value + 'T00:00:00.000Z').toISOString().slice(0, 10) !== value
  )
    throw new Error('Use a valid calendar date.');
  return value;
}

function parseWalkthrough(input: unknown, cloneIds = false): Walkthrough {
  const row = object(input);
  const seen = new Set<string>();
  let photoCount = 0;
  let encodedSize = 0;
  function id(value: unknown): string {
    if (typeof value !== 'string' || !/^[\w-]{1,80}$/.test(value) || seen.has(value))
      throw new Error('The walkthrough contains invalid or duplicate identifiers.');
    seen.add(value);
    return cloneIds ? crypto.randomUUID() : value;
  }
  function observation(value: unknown): Observation {
    const entry = object(value);
    if (!conditions.includes(entry.condition as Condition))
      throw new Error('An observation has an unknown condition.');
    const photos = array(
      entry.photos,
      'attachments per observation',
      limits.photosPerObservation,
    ).map((value): Photo => {
      const image = object(value);
      checkPhotoData(image.dataUrl);
      photoCount++;
      encodedSize += image.dataUrl.length;
      if (photoCount > limits.photosPerWalkthrough || encodedSize > limits.backupBytes)
        throw new Error('The walkthrough exceeds its photo storage limit.');
      return {
        id: id(image.id),
        name: text(image.name, 'Photo name', limits.label, true),
        dataUrl: image.dataUrl,
      };
    });
    return {
      condition: entry.condition as Condition,
      note: text(entry.note, 'Observation note', limits.note),
      photos,
    };
  }
  if (!Number.isSafeInteger(row.revision) || Number(row.revision) < 0)
    throw new Error('Invalid walkthrough revision.');
  const moveInDate = day(row.moveInDate),
    moveOutDate = day(row.moveOutDate);
  if (moveInDate && moveOutDate && moveOutDate < moveInDate)
    throw new Error('Move-out date must be on or after the move-in date.');
  return {
    id: id(row.id),
    title: text(row.title, 'Walkthrough title', limits.label, true).trim(),
    address: text(row.address, 'Address', limits.address),
    createdAt: instant(row.createdAt),
    updatedAt: instant(row.updatedAt),
    revision: cloneIds ? 0 : Number(row.revision),
    moveInDate,
    moveOutDate,
    rooms: array(row.rooms, 'rooms per walkthrough', limits.rooms).map((value): Room => {
      const room = object(value);
      return {
        id: id(room.id),
        name: text(room.name, 'Room name', limits.label, true).trim(),
        items: array(room.items, 'items per room', limits.items).map((value): Item => {
          const item = object(value);
          return {
            id: id(item.id),
            label: text(item.label, 'Item name', limits.label, true).trim(),
            moveIn: observation(item.moveIn),
            moveOut: observation(item.moveOut),
          };
        }),
      };
    }),
  };
}

function asBackup(record: Walkthrough): Blob {
  const blob = new Blob(
    [JSON.stringify({ format: backupFormat, version: 1, walkthrough: record })],
    { type: 'application/json' },
  );
  if (blob.size > limits.backupBytes)
    throw new Error(
      'This walkthrough exceeds 32 MiB. Remove some photos or split it into two walkthroughs.',
    );
  return blob;
}

export function exportBackup(record: Walkthrough): Blob {
  return asBackup(parseWalkthrough(record));
}

export async function importBackup(file: Blob): Promise<Walkthrough> {
  if (!file.size || file.size > limits.backupBytes)
    throw new Error('Select a Sillnote JSON backup up to 32 MiB.');
  let parsed: unknown;
  try {
    parsed = JSON.parse(await file.text());
  } catch {
    throw new Error('This file could not be read as JSON. Choose a Sillnote backup.');
  }
  const envelope = object(parsed);
  if (envelope.format !== backupFormat || envelope.version !== 1)
    throw new Error('This file is not a supported Sillnote backup.');
  const record = parseWalkthrough(envelope.walkthrough, true);
  for (const room of record.rooms) {
    for (const item of room.items) {
      for (const phase of [item.moveIn, item.moveOut]) {
        for (const photo of phase.photos) await validateEmbeddedPhoto(photo.dataUrl);
      }
    }
  }
  return record;
}

export class StorageConflictError extends Error {
  constructor() {
    super(
      'This walkthrough changed in another tab or was deleted. Download a backup of your edits before reopening it.',
    );
    this.name = 'StorageConflictError';
  }
}

function storageError(error: DOMException | null): Error {
  if (error?.name === 'QuotaExceededError')
    return new Error(
      'Browser storage is full. Download a backup, then remove old walkthroughs or photos.',
    );
  return new Error(
    'Sillnote could not access browser storage. Check browser storage permissions and download a backup of any edits.',
  );
}

function database(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === 'undefined') {
      reject(
        new Error(
          'This browser does not provide local database storage. Try a browser with IndexedDB enabled.',
        ),
      );
      return;
    }
    let blocked = false;
    const request = indexedDB.open('sillnote', 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName, { keyPath: 'id' });
    request.onblocked = () => {
      blocked = true;
      reject(new Error('Close other Sillnote tabs to finish opening this database.'));
    };
    request.onerror = () => reject(storageError(request.error));
    request.onsuccess = () => {
      const db = request.result;
      if (blocked) {
        db.close();
        return;
      }
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

export async function listWalkthroughs(): Promise<Walkthrough[]> {
  const db = await database();
  try {
    return await new Promise<Walkthrough[]>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readonly');
      const get = transaction.objectStore(storeName).getAll();
      transaction.onabort = () => reject(storageError(transaction.error));
      transaction.oncomplete = () =>
        resolve(
          (get.result as Walkthrough[]).sort(
            (a, b) => b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
          ),
        );
    });
  } finally {
    db.close();
  }
}

/** Read and compare the revision in the same readwrite transaction as the mutation. */
async function mutate(id: string, revision: number, next?: Walkthrough): Promise<void> {
  const db = await database();
  try {
    await new Promise<void>((resolve, reject) => {
      const transaction = db.transaction(storeName, 'readwrite');
      const store = transaction.objectStore(storeName);
      const get = store.get(id);
      let conflict = false;
      get.onsuccess = () => {
        const current: Walkthrough | undefined = get.result;
        if (current ? current.revision !== revision : !next || revision !== 0) {
          conflict = true;
          transaction.abort();
          return;
        }
        if (next) store.put(next);
        else store.delete(id);
      };
      transaction.onabort = () =>
        reject(conflict ? new StorageConflictError() : storageError(transaction.error));
      transaction.oncomplete = () => resolve();
    });
  } finally {
    db.close();
  }
}

export async function saveWalkthrough(
  record: Walkthrough,
  expectedRevision: number,
): Promise<Walkthrough> {
  const safe = parseWalkthrough(record);
  if (safe.revision !== expectedRevision || expectedRevision >= Number.MAX_SAFE_INTEGER)
    throw new StorageConflictError();
  const next = { ...safe, revision: expectedRevision + 1, updatedAt: new Date().toISOString() };
  asBackup(next);
  await mutate(next.id, expectedRevision, next);
  return next;
}

export async function deleteWalkthrough(id: string, revision: number): Promise<void> {
  await mutate(id, revision);
}
