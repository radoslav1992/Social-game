import { isBoss, type EnemyKind } from './config';
import type { XZ } from './util';

// The Worker reads this file to work out rewards, so nothing in it may touch the browser.

export type BoardId = 'garden' | 'sandpit' | 'snow' | 'pool' | 'moon';

export interface WaveGroup { kind: EnemyKind; count: number; gap: number; delay: number }
const g = (kind: EnemyKind, count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay });

export interface Board {
  name: string;
  /** Best wave a player needs before they can pick it. */
  unlock: number;
  /** Multiplies enemy health, to make up for how long the route keeps them in range. */
  tough: number;
  /** Multiplies it once more on Hard and on Expert. Boards differ in how much more they can take before the best defence breaks. */
  harder: [hard: number, expert: number];
  /** Corners of the route. The crystal stands on the last one. */
  route: [x: number, z: number][];
  pads: XZ[];
  /** Where the hero stands on the title screen and starts each battle. */
  spot: XZ;
  boss: EnemyKind;
  /** Who walks at the front in Endless Mode, and who comes in a crowd. */
  walker: EnemyKind;
  crowd: EnemyKind;
  /** Diamonds for each cleared wave and each beaten boss. */
  pay: { wave: number; boss: number };
  /** The ten waves of the campaign. Endless Mode makes up the rest. */
  waves: WaveGroup[][];
}

export const BOARDS: Record<BoardId, Board> = {
  garden: {
    name: 'Garden', unlock: 0, tough: 1, harder: [1.45, 2],
    route: [[-12.4, -4.8], [-6.5, -4.8], [-6.5, 4.2], [-1, 4.2], [-1, -4.4], [5, -4.4], [5, 3.7], [10.4, 3.7]],
    pads: [
      { x: -9.6, z: -2.1 }, { x: -9.3, z: 2.2 }, { x: -3.75, z: -2.5 }, { x: -3.75, z: 1.4 }, { x: -3.75, z: 6.8 },
      { x: 2, z: -1.7 }, { x: 2, z: 2.1 }, { x: 2, z: -6.9 }, { x: 7.8, z: -2.7 }, { x: 7.8, z: 0.9 },
    ],
    spot: { x: 7.8, z: 6.6 },
    boss: 'boss', walker: 'grunt', crowd: 'swarm', pay: { wave: 2, boss: 20 },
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
    name: 'Sandpit', unlock: 5, tough: 1.55, harder: [1.12, 1.43],
    route: [[-12.4, -4.9], [9.8, -4.9], [9.8, 4.6], [-6.5, 4.6], [-6.5, -0.3], [4.2, -0.3]],
    pads: [
      { x: -9.2, z: -1.9 }, { x: -9.2, z: 2.2 }, { x: -4, z: -2.6 }, { x: 0, z: -2.6 }, { x: 7.2, z: -2.3 },
      { x: -3.6, z: 2.15 }, { x: 0.4, z: 2.15 }, { x: 7.2, z: 2 }, { x: -2.5, z: 7.1 }, { x: 2, z: -7.2 },
    ],
    spot: { x: 6.4, z: 7 },
    boss: 'crab', walker: 'grunt', crowd: 'swarm', pay: { wave: 3, boss: 35 },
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
  // A loop that crosses itself, so the towers inside it see everyone twice.
  snow: {
    name: 'Snow Day', unlock: 10, tough: 1.65, harder: [1.25, 1.68],
    route: [[-12.4, -1.6], [5, -1.6], [5, 5.2], [-4.6, 5.2], [-4.6, -6.2], [10.4, -6.2], [10.4, 1.6]],
    pads: [
      { x: -7.4, z: 1.1 }, { x: -7.4, z: -4.2 }, { x: -2, z: -3.9 }, { x: 2.2, z: -3.9 }, { x: -2, z: 2.6 },
      { x: 0.3, z: 0.75 }, { x: 2.5, z: 2.7 }, { x: 7.1, z: -3.4 }, { x: 7.6, z: -0.3 }, { x: -7.2, z: 4.4 },
    ],
    spot: { x: 8.3, z: 6 },
    boss: 'snowman', walker: 'grunt', crowd: 'snowling', pay: { wave: 4, boss: 50 },
    waves: [
      [g('snowling', 11, 0.9)],
      [g('grunt', 7, 1.1), g('snowling', 10, 0.5, 5)],
      [g('snowling', 16, 0.45), g('runner', 6, 0.8, 5)],
      [g('grunt', 10, 0.8), g('tank', 3, 2.6, 6), g('snowling', 10, 0.4, 10)],
      [g('grunt', 8, 0.9), g('snowman', 1, 0, 4), g('runner', 6, 0.8, 9)],
      [g('runner', 14, 0.55), g('snowling', 20, 0.35, 5)],
      [g('tank', 6, 1.8), g('grunt', 12, 0.6, 5)],
      [g('snowling', 34, 0.26), g('runner', 12, 0.5, 6), g('tank', 4, 2, 8)],
      [g('tank', 9, 1.4), g('grunt', 14, 0.5, 5), g('snowling', 20, 0.3, 11)],
      [g('grunt', 10, 0.6), g('snowman', 1, 0, 5), g('tank', 6, 1.8, 7), g('runner', 14, 0.45, 12)],
    ],
  },
  // Swimming lanes, up and back and up again. Nearly every tower reaches two of them.
  pool: {
    name: 'Paddling Pool', unlock: 12, tough: 2.2, harder: [1.02, 1.28],
    route: [[-12.4, 5.1], [8.9, 5.1], [8.9, 0.1], [-8.6, 0.1], [-8.6, -4.9], [10.4, -4.9]],
    pads: [
      { x: -5.2, z: -2.4 }, { x: 6.8, z: -2.4 }, { x: -1.2, z: -2.4 }, { x: 2.8, z: -2.4 }, { x: -6, z: 2.6 },
      { x: -2, z: 2.6 }, { x: 2, z: 2.6 }, { x: 11.3, z: 2.6 }, { x: -11.1, z: -2.4 }, { x: 0.8, z: -7.15 },
    ],
    spot: { x: 6.1, z: 2.6 },
    boss: 'duck', walker: 'frog', crowd: 'duckling', pay: { wave: 4, boss: 60 },
    waves: [
      [g('duckling', 12, 0.8)],
      [g('frog', 7, 1.1), g('duckling', 8, 0.5, 6)],
      [g('duckling', 18, 0.4), g('frog', 6, 1, 5)],
      [g('frog', 9, 0.8), g('tank', 3, 2.6, 5), g('duckling', 10, 0.4, 10)],
      [g('duckling', 14, 0.45), g('duck', 1, 0, 4), g('frog', 6, 0.9, 9)],
      [g('frog', 16, 0.55), g('runner', 8, 0.6, 6)],
      [g('duckling', 32, 0.28), g('tank', 5, 1.9, 5)],
      [g('frog', 14, 0.55), g('tank', 6, 1.7, 6), g('duckling', 16, 0.3, 11)],
      [g('tank', 9, 1.4), g('frog', 14, 0.5, 5), g('runner', 12, 0.5, 12)],
      [g('duckling', 24, 0.3), g('duck', 1, 0, 5), g('tank', 6, 1.7, 8), g('frog', 14, 0.5, 13)],
    ],
  },
  // Three long switchbacks, with the crystal tucked behind the last.
  moon: {
    name: 'Moon Base', unlock: 15, tough: 1.9, harder: [1.1, 1.29],
    route: [[-12.4, 5.6], [-2, 5.6], [-2, 0], [-8.4, 0], [-8.4, -5.6], [9.8, -5.6], [9.8, 1.4], [4, 1.4]],
    pads: [
      { x: -9.2, z: 2.8 }, { x: -5.2, z: 2.8 }, { x: -5.4, z: -2.8 }, { x: -1.6, z: -2.9 }, { x: 2.1, z: -2.9 },
      { x: 6.7, z: -2.5 }, { x: 0.8, z: 1.7 }, { x: 0.8, z: 5.1 }, { x: 7.2, z: 4.2 }, { x: -11.1, z: -2.8 },
    ],
    spot: { x: 4, z: 6.6 },
    boss: 'saucer', walker: 'alien', crowd: 'swarm', pay: { wave: 5, boss: 70 },
    waves: [
      [g('alien', 7, 1.2)],
      [g('alien', 8, 1.0), g('swarm', 10, 0.5, 5)],
      [g('runner', 10, 0.8), g('alien', 7, 0.9, 6)],
      [g('tank', 3, 2.6), g('alien', 9, 0.8, 5)],
      [g('swarm', 16, 0.4), g('saucer', 1, 0, 4), g('alien', 6, 0.9, 9)],
      [g('alien', 16, 0.55), g('runner', 10, 0.6, 6)],
      [g('swarm', 28, 0.3), g('tank', 5, 1.9, 5)],
      [g('alien', 14, 0.6), g('tank', 6, 1.7, 6), g('runner', 10, 0.5, 11)],
      [g('tank', 9, 1.4), g('alien', 16, 0.5, 6), g('swarm', 20, 0.3, 13)],
      [g('alien', 14, 0.5), g('saucer', 1, 0, 5), g('tank', 6, 1.7, 8), g('swarm', 24, 0.3, 14)],
    ],
  },
};
export const BOARD_ORDER: BoardId[] = ['garden', 'sandpit', 'snow', 'pool', 'moon'];

export const isBossWave = (wave: number): boolean => wave % 5 === 0;

/** The groups in a wave. `count` sends that many times as many of everyone but bosses, in the same time. */
export function waveGroups(board: BoardId, wave: number, count = 1): WaveGroup[] {
  const groups = usual(board, wave);
  return count === 1 ? groups : groups.map((w) => (isBoss(w.kind) ? w : { ...w, count: Math.round(w.count * count), gap: w.gap / count }));
}
/** Wave numbers are 1-based. Past the campaign, waves are generated for Endless Mode. */
function usual(board: BoardId, wave: number): WaveGroup[] {
  const { waves, boss, walker, crowd } = BOARDS[board];
  if (wave <= waves.length) return waves[wave - 1];
  const n = wave - waves.length;
  const groups = [
    g(walker, 12 + n, 0.55),
    g('runner', 8 + n, 0.45, 4),
    g('tank', 5 + Math.floor(n * 0.8), 1.3, 6),
    g(crowd, 18 + n * 2, 0.25, 11),
  ];
  if (isBossWave(wave)) groups.push(g(boss, 1 + Math.floor(n / 10), 6, 5));
  return groups;
}
