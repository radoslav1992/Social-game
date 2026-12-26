export type TowerKind = 'crossbow' | 'cannon' | 'freeze' | 'tesla' | 'top' | 'pump' | 'rocket' | 'music';
export type EnemyKind = 'grunt' | 'runner' | 'tank' | 'swarm' | 'snowling' | 'alien' | 'frog' | 'duckling' | 'boss' | 'crab' | 'snowman' | 'saucer' | 'duck';
export type HeroId = 'captain' | 'snowbot' | 'sparky' | 'rex' | 'pip' | 'cosmo' | 'presto';
export type SkinId = 'classic' | 'candy' | 'arcade' | 'trophy' | 'circus' | 'space' | 'pirate' | 'jungle';
export type PowerupId = 'meteor' | 'freeze';
/** Whom a tower goes for among those in range: the one closest to the crystal, the one furthest from it, the one with the most health, or the nearest. */
export type Aim = 'first' | 'last' | 'tough' | 'near';
export const AIMS: Aim[] = ['first', 'last', 'tough', 'near'];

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
/** Lives a win needs to keep for one, two and three stars. */
export const STAR_LIVES = [1, 10, 18];
export const starsFor = (lives: number): number => STAR_LIVES.filter((n) => lives >= n).length;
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
  /** How far a spinning top runs up the route. */
  run: number;
  /** How much faster this makes the towers in range, where 0.2 is a fifth. */
  boost: number;
  /** How far a jet of water drives enemies back along the route. */
  push: number;
}
export interface TowerDef {
  name: string;
  role: string;
  /** Whom it goes for until the player says otherwise. */
  aim?: Aim;
  tiers: [TowerTier, TowerTier, TowerTier];
}
const tier = (cost: number, damage: number, rate: number, range: number, extra: Partial<TowerTier> = {}): TowerTier =>
  ({ cost, damage, rate, range, splash: 0, slow: 0, chains: 0, run: 0, boost: 0, push: 0, ...extra });

export const TOWERS: Record<TowerKind, TowerDef> = {
  crossbow: { name: 'Crossbow Nest', role: 'Fast, one target',
    tiers: [tier(60, 9, 1.9, 4.8), tier(75, 17, 2.3, 5.3), tier(140, 30, 2.9, 5.9)] },
  cannon: { name: 'Brass Cannon', role: 'Splash damage',
    tiers: [tier(100, 26, 0.75, 4.5, { splash: 1.6 }), tier(115, 50, 0.82, 4.9, { splash: 1.8 }), tier(200, 95, 0.9, 5.4, { splash: 2.2 })] },
  freeze: { name: 'Slushie Dispenser', role: 'Slows enemies',
    tiers: [tier(80, 5, 1.0, 4.2, { splash: 1.4, slow: 0.35 }), tier(85, 10, 1.15, 4.6, { splash: 1.7, slow: 0.45 }), tier(150, 20, 1.3, 5.1, { splash: 2.1, slow: 0.55 })] },
  tesla: { name: 'Tesla Bobble', role: 'High-damage beam',
    tiers: [tier(150, 31, 0, 3.9), tier(170, 60, 0, 4.3, { chains: 1 }), tier(290, 116, 0, 4.8, { chains: 2 })] },
  top: { name: 'Top Spinner', role: 'Hits a whole line',
    tiers: [tier(120, 27, 0.5, 4.4, { run: 5 }), tier(130, 52, 0.56, 4.8, { run: 6.5 }), tier(230, 100, 0.62, 5.3, { run: 8 })] },
  pump: { name: 'Water Pump', role: 'Pushes enemies back',
    tiers: [tier(90, 9, 0.5, 4.4, { push: 1.1 }), tier(110, 18, 0.56, 4.8, { push: 1.5 }), tier(190, 36, 0.62, 5.3, { push: 2 })] },
  rocket: { name: 'Firework Rack', role: 'Long range, ignores armor', aim: 'tough',
    tiers: [tier(130, 48, 0.32, 7.5, { splash: 0.9 }), tier(140, 92, 0.36, 8.3, { splash: 1.1 }), tier(240, 175, 0.4, 9.2, { splash: 1.4 })] },
  music: { name: 'Music Box', role: 'Speeds up towers nearby',
    tiers: [tier(110, 0, 0, 6, { boost: 0.2 }), tier(120, 0, 0, 7, { boost: 0.3 }), tier(210, 0, 0, 8, { boost: 0.4 })] },
};
export const TOWER_ORDER: TowerKind[] = ['crossbow', 'cannon', 'freeze', 'tesla', 'top', 'pump', 'rocket', 'music'];
/** How long a jet leaves an enemy soaked, in seconds, and how much more electricity then hurts it. */
export const SOAK = { time: 3, shock: 1.4 };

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
  snowling: { hp: 19, speed: 2.1, armor: 0, gold: 2, leak: 1, radius: 0.36, height: 0.95 },
  alien: { hp: 50, speed: 2.1, armor: 1, gold: 8, leak: 1, radius: 0.48, height: 1.5 },
  frog: { hp: 48, speed: 2.05, armor: 1, gold: 8, leak: 1, radius: 0.48, height: 1.15 },
  duckling: { hp: 18, speed: 2.25, armor: 0, gold: 2, leak: 1, radius: 0.36, height: 0.95 },
  boss: { hp: 1300, speed: 0.95, armor: 4, gold: 140, leak: 10, radius: 1.25, height: 3.5 },
  crab: { hp: 1050, speed: 1.05, armor: 5, gold: 140, leak: 10, radius: 1.3, height: 3 },
  snowman: { hp: 1100, speed: 0.95, armor: 4, gold: 140, leak: 10, radius: 1.3, height: 3.6 },
  saucer: { hp: 1100, speed: 1, armor: 5, gold: 140, leak: 10, radius: 1.45, height: 2.7 },
  duck: { hp: 1000, speed: 0.95, armor: 4, gold: 140, leak: 10, radius: 1.35, height: 3.2 },
};
const BOSSES: EnemyKind[] = ['boss', 'crab', 'snowman', 'saucer', 'duck'];
export const isBoss = (kind: EnemyKind): boolean => BOSSES.includes(kind);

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
  /** How Q moves them: for how long, how fast, and how high if it is a leap. */
  dash: { time: number; speed: number; air: number };
}
export const HEROES: Record<HeroId, HeroDef> = {
  captain: { name: 'Tin Captain', blurb: 'Wades in with a sword and a very large shield.',
    speed: 6.2, range: 2.5, damage: 15, rate: 1.7, melee: true,
    q: { name: 'Shield Dash', cooldown: 6 }, e: { name: 'Sword Nova', cooldown: 14 }, dash: { time: 0.28, speed: 22, air: 0 } },
  snowbot: { name: 'Snowbot', blurb: 'Lobs snowballs that burst and slow the crowd.',
    speed: 5.6, range: 5.2, damage: 15, rate: 1.6, melee: false,
    q: { name: 'Ice Slide', cooldown: 7 }, e: { name: 'Blizzard Nova', cooldown: 15 }, dash: { time: 0.28, speed: 22, air: 0 } },
  sparky: { name: 'Sparky', blurb: 'Zaps two at once and overclocks nearby towers.',
    speed: 5.9, range: 4.2, damage: 18, rate: 1.5, melee: false,
    q: { name: 'Wrench Slam', cooldown: 7 }, e: { name: 'Overclock Nova', cooldown: 16 }, dash: { time: 0.42, speed: 9.5, air: 2 } },
  rex: { name: 'Clockwork Rex', blurb: 'Bites hard and roars until enemies run back.',
    speed: 5.8, range: 2.4, damage: 25, rate: 1.25, melee: true,
    q: { name: 'Stampede', cooldown: 7.5 }, e: { name: 'Mighty Roar', cooldown: 16 }, dash: { time: 0.46, speed: 18, air: 0 } },
  pip: { name: 'Pirate Pip', blurb: 'Blasts everyone in front and pockets extra gold.',
    speed: 6, range: 3.8, damage: 19, rate: 1.05, melee: false,
    q: { name: 'Pickpocket Dash', cooldown: 7 }, e: { name: 'Broadside', cooldown: 16 }, dash: { time: 0.34, speed: 21, air: 0 } },
  cosmo: { name: 'Cosmo', blurb: 'Fires a ray through everything in a line.',
    speed: 5.7, range: 5.6, damage: 17, rate: 1.2, melee: false,
    q: { name: 'Lift-off', cooldown: 7 }, e: { name: 'Gravity Well', cooldown: 17 }, dash: { time: 0.6, speed: 12, air: 3 } },
  presto: { name: 'Presto', blurb: 'Throws cards that hop from one enemy to the next.',
    speed: 5.9, range: 4.8, damage: 20, rate: 1.45, melee: false,
    q: { name: 'Vanish', cooldown: 7 }, e: { name: 'Abracadabra', cooldown: 15 }, dash: { time: 0.32, speed: 17, air: 3 } },
};
export const HERO_ORDER: HeroId[] = ['captain', 'snowbot', 'sparky', 'rex', 'pip', 'cosmo', 'presto'];

export const hpScale = (wave: number): number => Math.pow(1.235, wave - 1);
export const waveClearGold = (wave: number): number => 20 + wave * 6;

export const DIAMONDS_FIRST_WIN = 100;
