import { BOARD_ORDER, type BoardId } from './boards';
import { START_GOLD, START_LIVES } from './config';

// The Worker reads this file too, so nothing in it may touch the browser.

/** What changes for a day. Every number multiplies the usual one, except the gold and health a battle starts with. */
export interface Twist {
  name: string;
  line: string;
  hp: number; speed: number; size: number; count: number;
  /** Gold dropped by each enemy. */
  gold: number;
  tower: number; range: number; hero: number;
  startGold: number; lives: number;
  night: boolean;
}
export type TwistId = 'rush' | 'crowd' | 'dark' | 'rich' | 'giants' | 'hero' | 'glass';

export const PLAIN: Twist = { name: '', line: '', hp: 1, speed: 1, size: 1, count: 1, gold: 1, tower: 1, range: 1, hero: 1, startGold: START_GOLD, lives: START_LIVES, night: false };
export const TWISTS: Record<TwistId, Twist> = {
  rush: { ...PLAIN, name: 'Sugar Rush', line: 'Enemies run faster but have less health.', speed: 1.35, hp: 0.75 },
  crowd: { ...PLAIN, name: 'Double Trouble', line: 'Twice as many enemies, with half the health and half the gold.', count: 2, hp: 0.5, gold: 0.5, size: 0.86 },
  dark: { ...PLAIN, name: 'Lights Out', line: 'Towers see less far in the dark but hit harder.', night: true, range: 0.82, tower: 1.3 },
  rich: { ...PLAIN, name: 'Piggy Bank', line: 'You start with 600 gold, but enemies drop half as much.', startGold: 600, gold: 0.5 },
  giants: { ...PLAIN, name: 'Big Toys', line: 'Enemies are huge and slow, with far more health.', hp: 1.45, speed: 0.8, size: 1.28 },
  hero: { ...PLAIN, name: 'Hero Time', line: 'Your hero hits three times as hard. Towers hit a lot softer.', hero: 3, tower: 0.65 },
  glass: { ...PLAIN, name: 'Cracked Crystal', line: 'The crystal has only 5 health, but enemies are weaker.', lives: 5, hp: 0.85 },
};
const TURNS = Object.keys(TWISTS) as TwistId[];

const DAY = 24 * 60 * 60 * 1000;
/** Days are counted in UTC, so that everyone gets the same challenge at the same time. */
export const dayOf = (time: number): number => Math.floor(time / DAY);
export const dayEnds = (day: number): number => (day + 1) * DAY;

const WEEK = 7 * DAY;
/** Day 0 of the clock was a Thursday, so weeks that start on Monday are three days ahead of it. */
const OFFSET = 3 * DAY;
/** Weeks run from Monday to Sunday, UTC. */
export const weekOf = (time: number): number => Math.floor((time + OFFSET) / WEEK);
export const weekEnds = (week: number): number => (week + 1) * WEEK - OFFSET;

/** The challenge for a day. Board and twist both change daily, and no pair comes back within 35 days. */
export const daily = (day: number): { board: BoardId; twist: Twist } => ({ board: BOARD_ORDER[(day * 2) % BOARD_ORDER.length], twist: TWISTS[TURNS[(day * 3) % TURNS.length]] });

/** Diamonds on top of what the board pays: this much for each of the first waves cleared that day. */
export const DAILY_PRIZE = { wave: 10, waves: 10 };

/** Days in a row with at least one wave cleared. Every seventh pays extra, as soon as its first wave is cleared. */
export interface Streak { days: number;
  /** The last of those days. */
  last: number }
export const STREAK_PRIZE = { every: 7, diamonds: 100 };
/** How many days in a row still stand: a streak lasts until a whole day has gone by without a battle. */
export const standing = ({ days, last }: Streak, today: number): number => (last >= today - 1 ? days : 0);
