import { SELL_RATE, TOWER_ORDER, type TowerKind, type TowerTier } from './config';

// The Worker reads this file too, so nothing in it may touch the browser.

/** Every star won on a board can be put into one of these, and taken out again for nothing. */
export type TrackId = TowerKind | 'hero' | 'purse' | 'crystal' | 'scrap';
/** How many steps of each a player has. */
export type Bench = Partial<Record<TrackId, number>>;
export const TRACK_ORDER: TrackId[] = ['hero', 'purse', 'crystal', 'scrap', ...TOWER_ORDER];
export const STEPS = 3;
/** The first step costs one star, the second two and the third three. */
export const spent = (bench: Bench): number => Object.values(bench).reduce((n, step) => n + (step * (step + 1)) / 2, 0);

/** What one step adds. */
const ADD = { crossbow: 0.08, cannon: 0.1, freeze: 0.04, tesla: 0.08, top: 0.15, pump: 0.12, rocket: 0.1, music: 0.04, hero: 0.1, purse: 25, crystal: 1, scrap: 0.1 } satisfies Record<TrackId, number>;
const percent = (id: TrackId, step: number): string => `${Math.round(ADD[id] * step * 100)}%`;
/** What a number of steps does, as a player reads it: a text, and the value that goes where {0} is. */
export const EFFECT: Record<TrackId, (step: number) => [text: string, value: string | number]> = {
  hero: (n) => ['Every hero hits {0} harder', percent('hero', n)],
  purse: (n) => ['Start with {0} more gold', ADD.purse * n],
  crystal: (n) => [n === 1 ? '{0} more life for the crystal' : '{0} more lives for the crystal', ADD.crystal * n],
  scrap: (n) => ['Selling a tower returns {0}', `${Math.round((SELL_RATE + ADD.scrap * n) * 100)}%`],
  crossbow: (n) => ['Shoots {0} faster', percent('crossbow', n)],
  cannon: (n) => ['Bursts {0} wider', percent('cannon', n)],
  freeze: (n) => ['Slows {0} more', percent('freeze', n)],
  tesla: (n) => ['Hits {0} harder', percent('tesla', n)],
  top: (n) => ['Rolls {0} further', percent('top', n)],
  pump: (n) => ['Pushes {0} further', percent('pump', n)],
  rocket: (n) => ['Hits {0} harder', percent('rocket', n)],
  music: (n) => ['Speeds towers up by {0} more', percent('music', n)],
};

const at = (bench: Bench, id: TrackId): number => ADD[id] * (bench[id] ?? 0);
export const heroPower = (bench: Bench): number => 1 + at(bench, 'hero');
export const extraGold = (bench: Bench): number => at(bench, 'purse');
export const extraLives = (bench: Bench): number => at(bench, 'crystal');
export const sellRate = (bench: Bench): number => SELL_RATE + at(bench, 'scrap');

export function improved(kind: TowerKind, t: TowerTier, bench: Bench): TowerTier {
  const more = at(bench, kind);
  if (!more) return t;
  switch (kind) {
    case 'crossbow': return { ...t, rate: t.rate * (1 + more) };
    case 'cannon': return { ...t, splash: t.splash * (1 + more) };
    case 'freeze': return { ...t, slow: t.slow + more };
    case 'tesla': case 'rocket': return { ...t, damage: Math.round(t.damage * (1 + more)) };
    case 'top': return { ...t, run: t.run * (1 + more) };
    case 'pump': return { ...t, push: t.push * (1 + more) };
    case 'music': return { ...t, boost: t.boost + more };
  }
}

/** Reads what a page has sent, and nothing else. Null if it makes no sense. */
export function readBench(v: unknown): Bench | null {
  if (typeof v !== 'object' || v === null) return null;
  const bench: Bench = {};
  for (const id of TRACK_ORDER) {
    const step = (v as Record<string, unknown>)[id] ?? 0;
    if (!Number.isInteger(step) || (step as number) < 0 || (step as number) > STEPS) return null;
    if (step) bench[id] = step as number;
  }
  return bench;
}
