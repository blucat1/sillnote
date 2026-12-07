export const conditions = ['unchecked', 'good', 'wear', 'attention', 'na'] as const;
export type Condition = (typeof conditions)[number];
export const conditionLabels: Record<Condition, string> = {
  unchecked: 'Unchecked',
  good: 'Good',
  wear: 'Normal wear',
  attention: 'Needs attention',
  na: 'Not applicable',
};

export interface Photo {
  id: string;
  dataUrl: string;
  name: string;
}

export interface Observation {
  condition: Condition;
  note: string;
  photos: Photo[];
}

export interface Item {
  id: string;
  label: string;
  moveIn: Observation;
  moveOut: Observation;
}

export interface Room {
  id: string;
  name: string;
  items: Item[];
}

export interface Walkthrough {
  id: string;
  revision: number;
  title: string;
  address: string;
  moveInDate: string;
  moveOutDate: string;
  createdAt: string;
  updatedAt: string;
  rooms: Room[];
}

export const limits = {
  label: 120,
  address: 300,
  note: 4000,
  rooms: 48,
  items: 100,
  photosPerObservation: 6,
  photosPerWalkthrough: 100,
  backupBytes: 32 * 1024 * 1024,
  inputPhotoBytes: 16 * 1024 * 1024,
  storedPhotoBytes: 700 * 1024,
  photoEdge: 1800,
} as const;

export function makeObservation(): Observation {
  return { condition: 'unchecked', note: '', photos: [] };
}

export function makeItem(label: string): Item {
  return {
    id: crypto.randomUUID(),
    label: label.trim(),
    moveIn: makeObservation(),
    moveOut: makeObservation(),
  };
}

export function makeRoom(name: string): Room {
  const items = ['Walls & ceiling', 'Flooring', 'Doors & windows'];
  if (/kitchen/i.test(name)) items.push('Counters & cabinets', 'Sink & faucet', 'Appliances');
  else if (/bath|washroom/i.test(name)) items.push('Sink & vanity', 'Shower or tub', 'Toilet');
  else if (/laundry/i.test(name)) items.push('Washer & dryer', 'Water connections');
  else if (/balcony|patio|yard|exterior/i.test(name))
    items.splice(0, items.length, 'Surface & drainage', 'Railings & fencing', 'Lighting');
  else items.push('Lighting & outlets');
  return { id: crypto.randomUUID(), name: name.trim(), items: items.map(makeItem) };
}

export function makeWalkthrough(input: {
  title: string;
  address: string;
  moveInDate: string;
  roomNames: string[];
}): Walkthrough {
  const stamp = new Date().toISOString();
  return {
    id: crypto.randomUUID(),
    revision: 0,
    title: input.title.trim(),
    address: input.address.trim(),
    moveInDate: input.moveInDate,
    moveOutDate: '',
    createdAt: stamp,
    updatedAt: stamp,
    rooms: input.roomNames.map(makeRoom),
  };
}

export function preferredPhase(record: Walkthrough): 'moveIn' | 'moveOut' {
  const hasMoveOut =
    record.moveOutDate ||
    record.rooms.some((room) =>
      room.items.some(
        (item) =>
          item.moveOut.condition !== 'unchecked' ||
          item.moveOut.note !== '' ||
          item.moveOut.photos.length > 0,
      ),
    );
  return hasMoveOut ? 'moveOut' : 'moveIn';
}
