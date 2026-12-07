import type { Walkthrough, Observation, Photo } from './model';

function image(file: string, name: string): Photo {
  return { id: file, dataUrl: './art/' + file, name };
}

const observation = (
  condition: Observation['condition'],
  note: string,
  ...photos: Photo[]
): Observation => ({
  condition,
  note,
  photos,
});

export const sample: Walkthrough = {
  id: 'example',
  revision: 0,
  title: 'Cedar Apartment',
  address: 'Unit 4B · Example property',
  createdAt: '2025-08-18T12:00:00Z',
  updatedAt: '2026-08-16T12:00:00Z',
  moveInDate: '2025-08-18',
  moveOutDate: '2026-08-16',
  rooms: [
    {
      id: 'living',
      name: 'Living room',
      items: [
        {
          id: 'floor',
          label: 'Flooring',
          moveIn: observation(
            'wear',
            'Two shallow scuffs beside the window. Floorboards sit flush.',
            image(
              'living-room.jpg',
              'Living room overview showing wood floorboards beside the windows',
            ),
          ),
          moveOut: observation('wear', 'Same two scuffs visible after furniture was removed.'),
        },
        {
          id: 'wall',
          label: 'Walls & ceiling',
          moveIn: observation(
            'good',
            'Paint is even just to the right of the light switch by the living room door.',
            image(
              'living-room-wall-move-in.svg',
              'Move-in illustration showing intact paint to the right of the light switch',
            ),
          ),
          moveOut: observation(
            'attention',
            'A chip exposes the layer beneath the paint just to the right of the same switch.',
            image(
              'living-room-wall-move-out.svg',
              'Move-out illustration showing chipped paint to the right of the same light switch',
            ),
          ),
        },
        {
          id: 'light',
          label: 'Lighting',
          moveIn: observation('good', 'Overhead and wall lights switch on.'),
          moveOut: observation('good', 'Both sets of lights switch on.'),
        },
      ],
    },
    {
      id: 'kitchen',
      name: 'Kitchen',
      items: [
        {
          id: 'counter',
          label: 'Counters & cabinets',
          moveIn: observation(
            'good',
            'Counter edges are intact. Cabinet doors close evenly.',
            image('kitchen.jpg', 'Kitchen overview showing counters and cabinet fronts'),
          ),
          moveOut: observation('good', 'Surfaces cleaned and doors checked.'),
        },
        {
          id: 'tap',
          label: 'Sink & faucet',
          moveIn: observation('good', 'No visible drips around the base.'),
          moveOut: observation('unchecked', ''),
        },
      ],
    },
  ],
};
