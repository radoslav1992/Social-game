import { PALETTE as P } from '../game/config';
import type { BoardId } from '../game/boards';
import { GLOSS, type Toy } from './Toy';
import {
  bathDuck, beachBall, BLOWN_RAIL, boardwalk, bucket, canes, crater, crystals, decking, dish, flamingo, flowers, gift, icepath, igloo, lilies, lumps, mats, OAK_RAIL, palm, paintedRail, paving,
  pine, rocket, sailboat, sandcastle, shells, shrub, swimRing, tree,
  type Rail, type Row,
} from './scenery';
import type { Ground } from './textures';

type Rnd = () => number;
interface Place { x: number; z: number }

/** What makes one board look different from the next. The pads, the gate and the crystal's stand are the same on all of them. */
export interface Theme {
  route(t: Toy, rows: Row[], rnd: Rnd): void;
  /** Stands the i-th prop on a spot and returns how wide a shadow it needs. */
  prop(t: Toy, s: Place, i: number, rnd: Rnd): number;
  /** Small things strewn on the ground: how many, and how far apart. */
  bits: { count: number; apart: number; draw(t: Toy, spots: Place[], rnd: Rnd): void };
  grass: { count: number; color: number };
  pebbles: [number, number];
  ground: Ground;
  /** Whether the ground has the grain of cloth or of stone. */
  soft: boolean;
  rail: Rail;
  /** What drifts through the air. */
  air?: 'snow' | 'bubbles';
  /** The ground lies under shallow water, and the props float on it. */
  water?: boolean;
}

const BRICKS = [P.red, P.yellow, P.blue, P.cream];

export const THEMES: Record<BoardId, Theme> = {
  garden: {
    route: paving,
    prop(t, s, i, rnd) {
      if (i % 5 === 4) {
        const yaw = rnd() * 3;
        const count = 1 + Math.floor(rnd() * 3);
        for (let k = 0; k < count; k++) {
          const col = BRICKS[(i + k) % 4];
          const turn = yaw + k * 0.5;
          t.box(0.84, 0.3, 0.44, col, { p: [s.x, 0.15 + k * 0.3, s.z], r: [0, turn, 0], f: GLOSS }, 0.025);
          for (const o of [-0.2, 0.2]) t.cyl(0.115, 0.115, 0.08, col, { p: [s.x + Math.cos(turn) * o, 0.34 + k * 0.3, s.z - Math.sin(turn) * o], f: GLOSS }, 16);
        }
        return 0.75;
      }
      if (i % 5 < 2) { shrub(t, s.x, s.z, 0.95 + rnd() * 0.35, rnd); return 0.95; }
      tree(t, s.x, s.z, 0.85 + rnd() * 0.4, rnd);
      return 1;
    },
    bits: { count: 70, apart: 0.34, draw: flowers },
    grass: { count: 620, color: 0x86b04a },
    pebbles: [0xb7a990, 0x9a9184],
    ground: { low: [88, 140, 66], high: [128, 180, 82], dry: [90, 24, 26], edge: '124,104,62', bed: '150,122,82', dark: '20,34,16' },
    soft: true,
    rail: OAK_RAIL,
  },
  sandpit: {
    route: boardwalk,
    prop(t, s, i, rnd) {
      if (i % 5 < 2) { sandcastle(t, s.x, s.z, 0.8 + rnd() * 0.3, rnd); return 1.05; }
      if (i % 5 < 4) { palm(t, s.x, s.z, 0.85 + rnd() * 0.3, rnd); return 0.7; }
      bucket(t, s.x, s.z, BRICKS[(i >> 2) % 3], rnd);
      return 0.7;
    },
    bits: { count: 34, apart: 0.9, draw: shells },
    grass: { count: 60, color: 0xb3ad62 },
    pebbles: [0xb7a990, 0x9a9184],
    ground: {
      low: [204, 170, 116], high: [234, 202, 150], dry: [0, 0, 0], edge: '146,108,62', bed: '160,122,74', dark: '74,46,16',
      dimples: { count: 520, shade: '110,74,34', lit: '255,238,204', strength: 1 }, specks: { count: 9000, dark: 'rgba(104,70,34,.3)', light: 'rgba(255,246,224,.55)' },
    },
    soft: false,
    rail: paintedRail(0x4f8fa3, 0x4a899d),
  },
  snow: {
    route: icepath,
    prop(t, s, i, rnd) {
      if (i % 7 === 2) { igloo(t, s.x, s.z, 0.95 + rnd() * 0.15, rnd); return 1.15; }
      if (i % 7 === 4) { gift(t, s.x, s.z, [P.red, P.green, P.blue][i % 3], [P.cream, P.yellow, P.cream][i % 3], rnd); return 0.8; }
      if (i % 7 === 6) { canes(t, s.x, s.z, 1.1, rnd); return 0.6; }
      pine(t, s.x, s.z, 0.95 + rnd() * 0.4, rnd);
      return 0.95;
    },
    bits: { count: 60, apart: 0.7, draw: lumps },
    grass: { count: 34, color: 0xb59c62 },
    pebbles: [0xdfeaf3, 0x93a3b3],
    ground: {
      low: [206, 222, 236], high: [240, 246, 251], dry: [0, 0, 0], edge: '188,212,230', bed: '150,186,212', dark: '66,98,132',
      dimples: { count: 420, shade: '140,170,200', lit: '255,255,255', strength: 0.8 }, specks: { count: 5000, dark: 'rgba(150,180,206,.28)', light: 'rgba(255,255,255,.9)' }, tracks: 'rgba(120,152,186,.5)',
    },
    soft: true,
    rail: paintedRail(0x9a3430, 0x922f2c),
    air: 'snow',
  },
  pool: {
    route: mats,
    prop(t, s, i, rnd) {
      const k = i % 6;
      if (k === 0) { flamingo(t, s.x, s.z, 0.95 + rnd() * 0.15, rnd); return 0.85; }
      if (k === 1) { beachBall(t, s.x, s.z, 0.95 + rnd() * 0.15, rnd); return 0.5; }
      if (k === 3) { sailboat(t, s.x, s.z, 1.05 + rnd() * 0.15, [P.red, 0x2f7fd6, P.green][i % 3], rnd); return 0.6; }
      if (k === 4) { bathDuck(t, s.x, s.z, 0.85 + rnd() * 0.25, rnd); return 0.5; }
      swimRing(t, s.x, s.z, 0.9 + rnd() * 0.2, [P.red, P.green, 0x2f7fd6][i % 3], rnd);
      return 0.78;
    },
    bits: { count: 34, apart: 0.75, draw: lilies },
    grass: { count: 0, color: 0 },
    pebbles: [0xffffff, 0xffffff],
    ground: { low: [96, 190, 214], high: [146, 220, 232], dry: [0, 0, 0], edge: '30,110,160', bed: '24,96,150', dark: '10,60,110', tiles: { size: 0.67, grout: 'rgba(236,250,255,.75)' } },
    soft: false,
    rail: BLOWN_RAIL,
    air: 'bubbles',
    water: true,
  },
  moon: {
    route: decking,
    prop(t, s, i, rnd) {
      if (i % 6 === 1) { rocket(t, s.x, s.z, 1 + rnd() * 0.2, [P.red, 0x2fa8a0, P.yellow][i % 3], rnd); return 0.85; }
      if (i % 6 === 3) { dish(t, s.x, s.z, 1.05 + rnd() * 0.15, rnd); return 0.8; }
      if (i % 6 === 5) { crystals(t, s.x, s.z, 0.95 + rnd() * 0.3, rnd); return 0.7; }
      crater(t, s.x, s.z, 0.9 + rnd() * 0.3, rnd);
      return 1.05;
    },
    bits: { count: 30, apart: 0.8, draw: () => {} },
    grass: { count: 0, color: 0 },
    pebbles: [0xb4b6c4, 0x7d8094],
    ground: {
      low: [118, 120, 142], high: [164, 166, 184], dry: [0, 0, 0], edge: '92,94,116', bed: '70,72,96', dark: '26,24,48',
      dimples: { count: 260, shade: '54,54,82', lit: '214,216,232', strength: 1 }, specks: { count: 8000, dark: 'rgba(50,50,78,.34)', light: 'rgba(226,228,242,.5)' }, craters: 46,
    },
    soft: false,
    rail: paintedRail(0x3f3a78, 0x3a3570),
  },
};
