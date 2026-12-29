import { BOARD_ORDER, type BoardId } from './boards';
import { HEROES, HERO_ORDER, type EnemyKind, type HeroId } from './config';
import { stage, type Stars } from './levels';

// The Worker counts and pays with this file, and the page shows it, so nothing in it may touch the browser.

/**
 * Running totals the server keeps for each player. Every one comes from progress it has checked against
 * the clock: `waves` cleared, `daily` challenges played, `hard` wins above the first level, `jobs`
 * (missions) done, and for each board or hero `w_` wins, `b_` bosses beaten and `h_` waves cleared.
 */
export type Tally = Record<string, number>;
const total = (t: Tally, prefix: string): number => Object.entries(t).reduce((n, [k, v]) => (k.startsWith(prefix) ? n + v : n), 0);

// ---- missions ----

/** A player's week. `base` is their tally as it stood when the week began, and `paid` the missions done since. */
export interface Week { n: number; base: Tally; paid: MissionId[] }
export type MissionId = 'waves' | 'bosses' | 'wins' | 'boards' | 'hard' | 'crab' | 'captain' | 'daily';
export interface Mission { text: string; target: number;
  /** `t` holds what has been added this week. */
  count: (t: Tally) => number }
export const MISSIONS: Record<MissionId, Mission> = {
  waves: { text: 'Clear 60 waves', target: 60, count: (t) => t.waves ?? 0 },
  bosses: { text: 'Beat 12 bosses', target: 12, count: (t) => total(t, 'b_') },
  wins: { text: 'Win 5 battles', target: 5, count: (t) => total(t, 'w_') },
  boards: { text: 'Win on 3 different boards', target: 3, count: (t) => BOARD_ORDER.filter((id) => t[`w_${id}`]).length },
  hard: { text: 'Win 2 battles on Hard or Expert', target: 2, count: (t) => t.hard ?? 0 },
  crab: { text: 'Beat the crab in the Sandpit 4 times', target: 4, count: (t) => t.b_sandpit ?? 0 },
  captain: { text: 'Clear 20 waves with the Tin Captain', target: 20, count: (t) => t.h_captain ?? 0 },
  daily: { text: 'Play the daily challenge on 4 days', target: 4, count: (t) => t.daily ?? 0 },
};
export const MISSION_PRIZE = 50;
const AMOUNTS: MissionId[] = ['waves', 'wins', 'bosses'];
const TASKS: MissionId[] = ['boards', 'captain', 'hard', 'crab'];
/** Three a week, the same for everyone. No three come back within twelve weeks. */
export const missionsOf = (week: number): MissionId[] => [AMOUNTS[week % AMOUNTS.length], TASKS[week % TASKS.length], 'daily'];

/** The week as it stands now. One from an earlier week is over, and a new one starts from the tally of today. */
export const thisWeek = (saved: Week | null, tally: Tally, now: number): Week => (saved?.n === now ? saved : { n: now, base: tally, paid: [] });
/** How far a mission is, up to its target. */
export function done(id: MissionId, tally: Tally, { base }: Week): number {
  const { target, count } = MISSIONS[id];
  const since = Object.fromEntries(Object.entries(tally).map(([k, v]) => [k, v - (base[k] ?? 0)]).filter(([, v]) => (v as number) > 0)) as Tally;
  return Math.min(target, count(since));
}

// ---- stickers ----

export interface Progress { tally: Tally; stars: Stars; heroes: HeroId[]; highestWave: number }
export interface Sticker { name: string;
  /** What earns it, with the number for the next step put in. */
  how: (n: number) => string;
  steps: [number, number, number];
  count: (p: Progress) => number;
  art: { hero: HeroId } | { enemy: EnemyKind } | { icon: 'trophy' | 'star' | 'daily' | 'check' | 'up' | 'nova' | 'user' } }
/** Each sticker comes in paper, then silver, then gold foil. */
export const FOILS = ['Paper', 'Silver', 'Gold'] as const;
export const STICKER_PRIZES = [10, 25, 60] as const;

const boss = (board: BoardId, enemy: EnemyKind, name: string): Sticker =>
  ({ name, how: (n) => `Beat this boss ${n} times`, steps: [3, 15, 60], count: ({ tally }) => tally[`b_${board}`] ?? 0, art: { enemy } });
const wonAt = (stars: Stars, level: 2 | 3): number => BOARD_ORDER.filter((id) => stars[stage(id, level)]).length;
const boards = (n: number, level: string): string => (n === BOARD_ORDER.length ? `Win on every board on ${level}` : `Win on ${n === 1 ? 'a board' : `${n} boards`} on ${level}`);

const HERO_STICKERS = Object.fromEntries(HERO_ORDER.map((id): [string, Sticker] => [`h_${id}`,
  { name: HEROES[id].name, how: (n) => `Clear ${n} waves with ${HEROES[id].name}`, steps: [30, 150, 600], count: ({ tally }) => tally[`h_${id}`] ?? 0, art: { hero: id } }])) as Record<`h_${HeroId}`, Sticker>;
const REST = {
  b_garden: boss('garden', 'boss', 'Jack-in-the-Box'),
  b_sandpit: boss('sandpit', 'crab', 'Crab'),
  b_snow: boss('snow', 'snowman', 'Snowman'),
  b_pool: boss('pool', 'duck', 'Duck'),
  b_moon: boss('moon', 'saucer', 'Saucer'),
  waves: { name: 'Wave Breaker', how: (n) => `Clear ${n.toLocaleString('en-GB')} waves`, steps: [100, 750, 3000], count: ({ tally }) => tally.waves ?? 0, art: { icon: 'nova' } },
  wins: { name: 'Crystal Guard', how: (n) => `Win ${n} battles`, steps: [5, 40, 200], count: ({ tally }) => total(tally, 'w_'), art: { icon: 'trophy' } },
  far: { name: 'Long Haul', how: (n) => `Clear ${n} waves in one battle`, steps: [12, 16, 20], count: ({ highestWave }) => highestWave, art: { icon: 'up' } },
  hard: { name: 'Tough Toys', how: (n) => boards(n, 'Hard'), steps: [1, 3, 5], count: ({ stars }) => wonAt(stars, 2), art: { icon: 'star' } },
  expert: { name: 'Toymaster', how: (n) => boards(n, 'Expert'), steps: [1, 3, 5], count: ({ stars }) => wonAt(stars, 3), art: { icon: 'star' } },
  daily: { name: 'Early Bird', how: (n) => `Play the daily challenge on ${n} days`, steps: [5, 30, 120], count: ({ tally }) => tally.daily ?? 0, art: { icon: 'daily' } },
  jobs: { name: 'Odd Jobs', how: (n) => `Finish ${n} weekly missions`, steps: [3, 20, 80], count: ({ tally }) => tally.jobs ?? 0, art: { icon: 'check' } },
  friends: { name: 'Full House', how: (n) => `Have ${n} heroes`, steps: [3, 5, 7], count: ({ heroes }) => heroes.length, art: { icon: 'user' } },
} satisfies Record<string, Sticker>;
export type StickerId = keyof typeof REST | keyof typeof HERO_STICKERS;
export const STICKERS = { ...REST, ...HERO_STICKERS } as Record<StickerId, Sticker>;
export const STICKER_ORDER = Object.keys(STICKERS) as StickerId[];
/** The best foil of each sticker a player has: 1 for paper, 3 for gold. */
export type Album = Partial<Record<StickerId, number>>;
/** The foil they have earned, whether or not it has been given to them yet. */
export const foil = (id: StickerId, p: Progress): number => { const n = STICKERS[id].count(p); return STICKERS[id].steps.filter((s) => n >= s).length; };
export const stickerCount = (album: Album): number => Object.values(album).reduce((n, s) => n + s, 0);
