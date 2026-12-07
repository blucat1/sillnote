import { limits, makeItem, type Room, type Walkthrough } from './model.ts';

const format = 'sillnote.checklist';
const maxBytes = 256 * 1024;

type ChecklistRoom = { name: string; items: string[] };

function fields(value: unknown, keys: string[]): value is Record<string, unknown> {
  return (
    !!value &&
    typeof value === 'object' &&
    !Array.isArray(value) &&
    Object.keys(value).length === keys.length &&
    keys.every((key) => Object.hasOwn(value, key))
  );
}

function label(value: unknown, field: string): string {
  if (
    typeof value !== 'string' ||
    !value.trim() ||
    value.length > limits.label ||
    /\p{Cc}/u.test(value)
  ) {
    throw new Error(field + ' must be a single line of 1–' + limits.label + ' characters.');
  }
  return value.trim();
}

function checklistRooms(value: unknown): ChecklistRoom[] {
  if (!Array.isArray(value) || !value.length || value.length > limits.rooms) {
    throw new Error('A checklist needs between 1 and ' + limits.rooms + ' rooms.');
  }
  return value.map((room, i) => {
    if (!fields(room, ['name', 'items']))
      throw new Error('A checklist room can contain only a name and an item list.');
    const name = label(room.name, 'Room ' + (i + 1) + ' name');
    if (!Array.isArray(room.items) || room.items.length > limits.items) {
      throw new Error(
        'Each checklist room needs an item list with at most ' + limits.items + ' items.',
      );
    }
    return { name, items: room.items.map((item) => label(item, 'Checklist item label')) };
  });
}

export function exportTemplate(record: Walkthrough): Blob {
  // Build a fresh allowlisted shape. Walkthroughs contain addresses, dates and evidence.
  const rooms = checklistRooms(
    record.rooms.map((room) => ({ name: room.name, items: room.items.map((item) => item.label) })),
  );
  const blob = new Blob([JSON.stringify({ format, version: 1, rooms })], {
    type: 'application/json',
  });
  if (blob.size >= maxBytes)
    throw new Error(
      'This checklist is too large to share. Shorten the item labels or use fewer rooms to stay under 256 KiB.',
    );
  return blob;
}

export async function importTemplate(file: Blob): Promise<Room[]> {
  if (!file.size || file.size >= maxBytes)
    throw new Error('Choose a Sillnote checklist file smaller than 256 KiB.');
  let data: unknown;
  try {
    data = JSON.parse(await file.text());
  } catch {
    throw new Error('This file could not be read as JSON. Choose a Sillnote checklist.');
  }
  if (
    !fields(data, ['format', 'version', 'rooms']) ||
    data.format !== format ||
    data.version !== 1
  ) {
    throw new Error(
      'This file is not a supported Sillnote checklist. Restore personal backups from the workspace.',
    );
  }
  return checklistRooms(data.rooms).map(({ name, items }) => ({
    id: crypto.randomUUID(),
    name,
    items: items.map(makeItem),
  }));
}
