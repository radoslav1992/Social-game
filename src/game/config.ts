export type TowerKind = 'crossbow' | 'cannon' | 'freeze' | 'tesla';
export type EnemyKind = 'grunt' | 'runner' | 'tank' | 'swarm' | 'boss';
export type HeroId = 'captain' | 'snowbot' | 'sparky';
export type SkinId = 'classic' | 'candy' | 'arcade' | 'trophy';
export type PowerupId = 'meteor' | 'freeze';

/** The paints and metals the whole toy set shares, plus three brighter tones for markers. */
export const PALETTE = {
  red: 0xd9483f,
  yellow: 0xf0b429,
  blue: 0x2f6fc4,
  green: 0x3f9b63,
  cream: 0xf3e6cb,
  oak: 0xa9784a,
  brass: 0xe9b653,
  steel: 0xc4ccd6,
  markBlue: 0x4d96ff,
  markGold: 0xffd34d,
  markRed: 0xff6b6b,
} as const;

export const START_GOLD = 190;
export const START_LIVES = 20;
export const CAMPAIGN_WAVES = 10;
export const SELL_RATE = 0.7;

export interface TowerTier {
  cost: number;
  damage: number;
  /** Shots per second. Ignored by the tesla tower, whose damage is per second. */
  rate: number;
  range: number;
  splash: number;
  slow: number;
  chains: number;
}
export interface TowerDef {
  name: string;
  role: string;
  tiers: [TowerTier, TowerTier, TowerTier];
}
const tier = (cost: number, damage: number, rate: number, range: number, splash = 0, slow = 0, chains = 0): TowerTier =>
  ({ cost, damage, rate, range, splash, slow, chains });

export const TOWERS: Record<TowerKind, TowerDef> = {
  crossbow: { name: 'Crossbow Nest', role: 'Fast, one target',
    tiers: [tier(60, 9, 1.9, 4.8), tier(75, 17, 2.3, 5.3), tier(140, 30, 2.9, 5.9)] },
  cannon: { name: 'Brass Cannon', role: 'Splash damage',
    tiers: [tier(100, 26, 0.75, 4.5, 1.6), tier(115, 50, 0.82, 4.9, 1.8), tier(200, 95, 0.9, 5.4, 2.2)] },
  freeze: { name: 'Slushie Dispenser', role: 'Slows enemies',
    tiers: [tier(80, 5, 1.0, 4.2, 1.4, 0.35), tier(85, 10, 1.15, 4.6, 1.7, 0.45), tier(150, 20, 1.3, 5.1, 2.1, 0.55)] },
  tesla: { name: 'Tesla Bobble', role: 'High-damage beam',
    tiers: [tier(150, 36, 0, 3.9), tier(170, 70, 0, 4.3, 0, 0, 1), tier(290, 135, 0, 4.8, 0, 0, 2)] },
};
export const TOWER_ORDER: TowerKind[] = ['crossbow', 'cannon', 'freeze', 'tesla'];

export interface EnemyDef {
  hp: number;
  speed: number;
  armor: number;
  gold: number;
  leak: number;
  radius: number;
  height: number;
}
export const ENEMIES: Record<EnemyKind, EnemyDef> = {
  grunt: { hp: 44, speed: 1.8, armor: 0, gold: 7, leak: 1, radius: 0.5, height: 1.45 },
  runner: { hp: 28, speed: 3.2, armor: 0, gold: 6, leak: 1, radius: 0.45, height: 1.15 },
  tank: { hp: 170, speed: 1.15, armor: 5, gold: 17, leak: 3, radius: 0.7, height: 1.75 },
  swarm: { hp: 15, speed: 2.4, armor: 0, gold: 2, leak: 1, radius: 0.32, height: 0.8 },
  boss: { hp: 1300, speed: 0.95, armor: 4, gold: 140, leak: 10, radius: 1.25, height: 3.5 },
};

export interface HeroDef {
  name: string;
  blurb: string;
  speed: number;
  range: number;
  damage: number;
  rate: number;
  melee: boolean;
  q: { name: string; cooldown: number };
  e: { name: string; cooldown: number };
}
export const HEROES: Record<HeroId, HeroDef> = {
  captain: { name: 'Tin Captain', blurb: 'Wades in with a sword and a very large shield.',
    speed: 6.2, range: 2.5, damage: 15, rate: 1.7, melee: true,
    q: { name: 'Shield Dash', cooldown: 6 }, e: { name: 'Sword Nova', cooldown: 14 } },
  snowbot: { name: 'Snowbot', blurb: 'Lobs snowballs that slow whatever they hit.',
    speed: 5.6, range: 5.2, damage: 13, rate: 1.6, melee: false,
    q: { name: 'Ice Slide', cooldown: 7 }, e: { name: 'Blizzard Nova', cooldown: 15 } },
  sparky: { name: 'Sparky', blurb: 'Zaps two at once and overclocks nearby towers.',
    speed: 5.9, range: 4.2, damage: 18, rate: 1.5, melee: false,
    q: { name: 'Wrench Slam', cooldown: 7 }, e: { name: 'Overclock Nova', cooldown: 16 } },
};
export const HERO_ORDER: HeroId[] = ['captain', 'snowbot', 'sparky'];

export interface WaveGroup { kind: EnemyKind; count: number; gap: number; delay: number }
const g = (kind: EnemyKind, count: number, gap: number, delay = 0): WaveGroup => ({ kind, count, gap, delay });

const CAMPAIGN: WaveGroup[][] = [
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
];

export const isBossWave = (wave: number): boolean => wave % 5 === 0;

/** Wave numbers are 1-based. Past the campaign, waves are generated for Endless Mode. */
export function waveGroups(wave: number): WaveGroup[] {
  if (wave <= CAMPAIGN.length) return CAMPAIGN[wave - 1];
  const n = wave - CAMPAIGN.length;
  const groups = [
    g('grunt', 12 + n, 0.55),
    g('runner', 8 + n, 0.45, 4),
    g('tank', 5 + Math.floor(n * 0.8), 1.3, 6),
    g('swarm', 18 + n * 2, 0.25, 11),
  ];
  if (isBossWave(wave)) groups.push(g('boss', 1 + Math.floor(n / 10), 6, 5));
  return groups;
}
export const hpScale = (wave: number): number => Math.pow(1.235, wave - 1);
export const waveClearGold = (wave: number): number => 20 + wave * 6;

export const DIAMONDS_PER_WAVE = 2;
export const DIAMONDS_PER_BOSS = 20;
export const DIAMONDS_FIRST_WIN = 100;
