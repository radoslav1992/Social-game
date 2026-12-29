import { BOARDS, type BoardId } from './boards';

// The Worker reads this file to work out rewards, so nothing in it may touch the browser.

export type Level = 1 | 2 | 3;
export interface LevelDef { name: string; line: string;
  /** One in this many enemies is golden: larger, much tougher, and worth more. 0 for none. */
  golden: number;
  /** One in this many arrives in a soap bubble, which takes every hit until a hero bursts it. 0 for none. */
  bubbled: number;
  /** Multiplies what the board pays, rounded for each wave and boss. */
  pay: number;
  /** Diamonds for the first win on each board. */
  first: number }

export const LEVELS: Record<Level, LevelDef> = {
  1: { name: 'Normal', line: 'The way it comes out of the box.', golden: 0, bubbled: 0, pay: 1, first: 0 },
  2: { name: 'Hard', line: 'Tougher enemies, and golden ones among them.', golden: 6, bubbled: 0, pay: 1.5, first: 50 },
  3: { name: 'Expert', line: 'Tougher still, and some come in bubbles that only heroes burst quickly.', golden: 6, bubbled: 6, pay: 2, first: 100 },
};
export const LEVEL_ORDER: Level[] = [1, 2, 3];
export const isLevel = (v: unknown): v is Level => v === 1 || v === 2 || v === 3;

/** What enemy health is multiplied by on a board, at a level. */
export const toughness = (board: BoardId, level: Level): number => BOARDS[board].tough * (level === 1 ? 1 : BOARDS[board].harder[level - 2]);

/** What a golden enemy has more of, and how much of its health the soap bubble around one can take. */
export const GOLDEN = { hp: 2.4, size: 1.22, gold: 2.5 };
export const SOAPY = 0.5;

/** One board at one level. The first level has the board's own name, as it did when it was the only one. */
export type StageId = BoardId | `${BoardId}2` | `${BoardId}3`;
export type Stars = Partial<Record<StageId, number>>;
export const stage = (board: BoardId, level: Level): StageId => (level === 1 ? board : `${board}${level}`);
/** A level opens with a win on the one before it. */
export const isOpen = (stars: Stars, board: BoardId, level: Level): boolean => level === 1 || (stars[stage(board, (level - 1) as Level)] ?? 0) > 0;
export const starCount = (stars: Stars): number => Object.values(stars).reduce((n, s) => n + s, 0);

/** What a board pays at a level. */
export const payAt = (pay: { wave: number; boss: number }, level: Level): { wave: number; boss: number } =>
  ({ wave: Math.round(pay.wave * LEVELS[level].pay), boss: Math.round(pay.boss * LEVELS[level].pay) });
