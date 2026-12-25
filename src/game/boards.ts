import type { XZ } from './util';

export type BoardId = 'garden' | 'sandpit';

export interface Board {
  name: string;
  /** Best wave a player needs before they can pick it. */
  unlock: number;
  /** Multiplies enemy health, to make up for how long the route keeps them in range. */
  tough: number;
  /** Corners of the route. The crystal stands on the last one. */
  route: [x: number, z: number][];
  pads: XZ[];
  /** Where the hero stands on the title screen and starts each battle. */
  spot: XZ;
}

export const BOARDS: Record<BoardId, Board> = {
  garden: {
    name: 'Garden', unlock: 0, tough: 1,
    route: [[-12.4, -4.8], [-6.5, -4.8], [-6.5, 4.2], [-1, 4.2], [-1, -4.4], [5, -4.4], [5, 3.7], [10.4, 3.7]],
    pads: [
      { x: -9.6, z: -2.1 }, { x: -9.3, z: 2.2 }, { x: -3.75, z: -2.5 }, { x: -3.75, z: 1.4 }, { x: -3.75, z: 6.8 },
      { x: 2, z: -1.7 }, { x: 2, z: 2.1 }, { x: 2, z: -6.9 }, { x: 7.8, z: -2.7 }, { x: 7.8, z: 0.9 },
    ],
    spot: { x: 7.8, z: 6.6 },
  },
  // Winds once around the board and ends in the middle, so an inner tower covers two stretches.
  sandpit: {
    name: 'Sandpit', unlock: 5, tough: 1.45,
    route: [[-12.4, -4.9], [9.8, -4.9], [9.8, 4.6], [-6.5, 4.6], [-6.5, -0.3], [4.2, -0.3]],
    pads: [
      { x: -9.2, z: -1.9 }, { x: -9.2, z: 2.2 }, { x: -4, z: -2.6 }, { x: 0, z: -2.6 }, { x: 7.2, z: -2.3 },
      { x: -3.6, z: 2.15 }, { x: 0.4, z: 2.15 }, { x: 7.2, z: 2 }, { x: -2.5, z: 7.1 }, { x: 2, z: -7.2 },
    ],
    spot: { x: 6.4, z: 7 },
  },
};
export const BOARD_ORDER: BoardId[] = ['garden', 'sandpit'];
