import type { HeroId, PowerupId, SkinId, TowerKind } from '../game/config';

/** Prices and packs. The server charges from this file and the store displays it. */
export interface DiamondPack { id: string; name: string; diamonds: number; price: string; note: string }
export const DIAMOND_PACKS: DiamondPack[] = [
  { id: 'pack_starter', name: 'Starter', diamonds: 200, price: '$1.99', note: 'A pocketful' },
  { id: 'pack_value', name: 'Value', diamonds: 600, price: '$4.99', note: '20% more per dollar' },
  { id: 'pack_mega', name: 'Mega', diamonds: 1500, price: '$9.99', note: '50% more per dollar' },
];
export const HERO_PRICES: Record<HeroId, number> = { captain: 0, snowbot: 250, sparky: 400, rex: 500, pip: 575, cosmo: 650, presto: 700 };
/** The towers that cost nothing here are the ones every player starts with. */
export const TOWER_PRICES: Record<TowerKind, number> = { crossbow: 0, cannon: 0, freeze: 0, tesla: 0, top: 180, pump: 220, rocket: 300, music: 260 };
export const SKINS: Record<SkinId, { name: string; price: number; blurb: string }> = {
  classic: { name: 'Classic', price: 0, blurb: 'Straight out of the box' },
  candy: { name: 'Candy Shop', price: 150, blurb: 'Bubblegum pink and mint' },
  arcade: { name: 'Midnight Arcade', price: 220, blurb: 'Deep violet with neon trim' },
  trophy: { name: 'Trophy Room', price: 350, blurb: 'Polished gold on dark wood' },
};
export const SKIN_ORDER: SkinId[] = ['classic', 'candy', 'arcade', 'trophy'];
export const POWERUPS: Record<PowerupId, { name: string; price: number; blurb: string }> = {
  meteor: { name: 'Meteor Strike', price: 25, blurb: 'Flattens the biggest crowd on the board' },
  freeze: { name: 'Global Freeze', price: 20, blurb: 'Stops every enemy for 5 seconds' },
};
