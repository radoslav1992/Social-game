import type { EnemyKind } from './config';
import type { XZ } from './util';

// The Worker reads this file to work out rewards, so nothing in it may touch the browser.

export type BoardId = 'garden' | 'sandpit';

export interface WaveGroup { kind: EnemyKind; count: number; gap: number; delay: number }
const g = (kind: EnemyKind, count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay });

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
  boss: EnemyKind;
  /** Diamonds for each cleared wave and each beaten boss. */
  pay: { wave: number; boss: number };
  /** The ten waves of the campaign. Endless Mode makes up the rest. */
  waves: WaveGroup[][];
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
    boss: 'boss', pay: { wave: 2, boss: 20 },
    waves: [
      [g('grunt', 8, 1.3)],
      [g('grunt', 8, 1.1), g('runner', 5, 0.9, 6)],
      [g('swarm', 16, 0.4), g('grunt', 7, 1.0, 5)],
      [g('grunt', 10, 0.9), g('runner', 8, 0.7, 5), g('tank', 2, 3, 8)],
      [g('grunt', 8, 1.0), g('boss', 1, 0, 4), g('swarm', 14, 0.4, 9)],
      [g('runner', 14, 0.6), g('tank', 3, 2.4, 4), g('grunt', 8, 0.8, 8)],
      [g('swarm', 30, 0.3), g('tank', 5, 2.0, 5)],
      [g('grunt', 16, 0.6), g('runner', 12, 0.5, 6), g('tank', 6, 1.8, 8)],
      [g('tank', 10, 1.4), g('swarm', 26, 0.28, 5), g('runner', 12, 0.5, 12)],
      [g('grunt', 14, 0.6), g('boss', 1, 0, 5), g('tank', 6, 1.8, 8), g('swarm', 24, 0.3, 14)],
    ],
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
    boss: 'crab', pay: { wave: 3, boss: 35 },
    // Beetles and clockwork mice lead here, with tanks behind them.
    waves: [
      [g('swarm', 14, 0.7)],
      [g('runner', 9, 1.0), g('swarm', 8, 0.5, 6)],
      [g('grunt', 9, 0.9), g('swarm', 14, 0.4, 5)],
      [g('tank', 3, 3), g('runner', 10, 0.7, 5)],
      [g('swarm', 16, 0.45), g('crab', 1, 0, 4), g('runner', 8, 0.8, 9)],
      [g('grunt', 16, 0.6), g('swarm', 16, 0.35, 6)],
      [g('runner', 18, 0.5), g('tank', 4, 2.2, 5)],
      [g('swarm', 38, 0.25), g('tank', 5, 1.9, 4), g('grunt', 8, 0.8, 9)],
      [g('tank', 9, 1.5), g('runner', 18, 0.45, 5), g('grunt', 10, 0.6, 12)],
      [g('swarm', 26, 0.3), g('crab', 1, 0, 5), g('tank', 6, 1.8, 8), g('runner', 16, 0.45, 14)],
    ],
  },
};
export const BOARD_ORDER: BoardId[] = ['garden', 'sandpit'];

export const isBossWave = (wave: number): boolean => wave % 5 === 0;

/** Wave numbers are 1-based. Past the campaign, waves are generated for Endless Mode. */
export function waveGroups(board: BoardId, wave: number): WaveGroup[] {
  const { waves, boss } = BOARDS[board];
  if (wave <= waves.length) return waves[wave - 1];
  const n = wave - waves.length;
  const groups = [
    g('grunt', 12 + n, 0.55),
    g('runner', 8 + n, 0.45, 4),
    g('tank', 5 + Math.floor(n * 0.8), 1.3, 6),
    g('swarm', 18 + n * 2, 0.25, 11),
  ];
  if (isBossWave(wave)) groups.push(g(boss, 1 + Math.floor(n / 10), 6, 5));
  return groups;
}
