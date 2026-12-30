import type { HeroId, PowerupId, SkinId, TowerKind } from '../game/config';
import type { Lang } from '../i18n/words';

/** What things cost. The server charges from this file and the store displays it. Diamonds are only ever earned. */
export const HERO_PRICES: Record<HeroId, number> = { captain: 0, snowbot: 250, sparky: 400, rex: 500, pip: 575, cosmo: 650, presto: 700 };
/** The towers that cost nothing here are the ones every player starts with. */
export const TOWER_PRICES: Record<TowerKind, number> = { crossbow: 0, cannon: 0, freeze: 0, tesla: 0, top: 180, pump: 220, rocket: 300, music: 260 };
export const SKINS: Record<SkinId, { name: string; price: number; blurb: string }> = {
  classic: { name: 'Classic', price: 0, blurb: 'Straight out of the box' },
  candy: { name: 'Candy Shop', price: 150, blurb: 'Bubblegum pink and mint' },
  arcade: { name: 'Midnight Arcade', price: 220, blurb: 'Deep violet with neon trim' },
  trophy: { name: 'Trophy Room', price: 350, blurb: 'Polished gold on dark wood' },
  circus: { name: 'Big Top', price: 200, blurb: 'Ringmaster red with gold trim' },
  space: { name: 'Space Station', price: 250, blurb: 'White panels and glowing teal' },
  pirate: { name: 'Treasure Ship', price: 240, blurb: 'Navy blue, brass and old timber' },
  jungle: { name: 'Jungle', price: 180, blurb: 'Leafy green and warm bamboo' },
};
export const SKIN_ORDER: SkinId[] = ['classic', 'candy', 'arcade', 'trophy', 'circus', 'space', 'pirate', 'jungle'];
export const POWERUPS: Record<PowerupId, { name: string; price: number; blurb: string }> = {
  meteor: { name: 'Meteor Strike', price: 25, blurb: 'Flattens the biggest crowd on the board' },
  freeze: { name: 'Global Freeze', price: 20, blurb: 'Stops every enemy for 5 seconds' },
};

/** What a player keeps for good, by the lists it is kept in. */
export const LISTS = ['heroes', 'towers', 'skins'] as const;
export interface Items { heroes: HeroId[]; towers: TowerKind[]; skins: SkinId[] }
export const DIAMONDS: Record<keyof Items, Record<string, number>> = {
  heroes: HERO_PRICES, towers: TOWER_PRICES, skins: Object.fromEntries(Object.entries(SKINS).map(([id, s]) => [id, s.price])),
};

/**
 * What can be bought with money. The store shows everything inside a box before it is paid for, nothing
 * is ever left to chance, and all of it can be earned with diamonds as well. Keep it that way: paid random
 * contents count as gambling in some countries, and the EU is about to ban them for anyone under 18.
 */
export interface Box extends Items { name: string; blurb: string;
  /** In euro cents, tax included. */
  price: number;
  color: string }
export type BoxId = 'circus' | 'space' | 'pirate' | 'jungle' | 'towers' | 'skins' | 'heroes' | 'all';

const bought = <K extends string>(prices: Record<K, number>): K[] => (Object.keys(prices) as K[]).filter((id) => prices[id] > 0);
const HEROES_SOLD = bought(HERO_PRICES);
const TOWERS_SOLD = bought(TOWER_PRICES);
const SKINS_SOLD = SKIN_ORDER.filter((id) => SKINS[id].price > 0);
export const BOXES: Record<BoxId, Box> = {
  circus: { name: 'Circus Box', blurb: 'A magician, his music and a tent full of red and gold.', price: 499, color: '#c9343f', heroes: ['presto'], towers: ['music'], skins: ['circus'] },
  space: { name: 'Space Box', blurb: 'Everything for a trip to the moon.', price: 499, color: '#3e566f', heroes: ['cosmo'], towers: ['rocket'], skins: ['space'] },
  pirate: { name: 'Pirate Box', blurb: 'A captain, a pump for the bilge and a ship to match.', price: 499, color: '#2f5f8a', heroes: ['pip'], towers: ['pump'], skins: ['pirate'] },
  jungle: { name: 'Jungle Box', blurb: 'A dinosaur with room to roar.', price: 499, color: '#3f8a45', heroes: ['rex'], towers: ['top'], skins: ['jungle'] },
  towers: { name: 'Tower Pack', blurb: 'All four extra towers.', price: 499, color: '#a8663a', heroes: [], towers: TOWERS_SOLD, skins: [] },
  skins: { name: 'Skin Pack', blurb: 'All seven tower skins.', price: 499, color: '#b8528f', heroes: [], towers: [], skins: SKINS_SOLD },
  heroes: { name: 'Hero Pack', blurb: 'All six extra heroes.', price: 999, color: '#c47a1f', heroes: HEROES_SOLD, towers: [], skins: [] },
  all: { name: 'The Whole Toybox', blurb: 'Every hero, tower and skin in the toybox today.', price: 1499, color: '#7a4a9c', heroes: HEROES_SOLD, towers: TOWERS_SOLD, skins: SKINS_SOLD },
};
export const BOX_ORDER = Object.keys(BOXES) as BoxId[];
export const euros = (cents: number, lang: Lang = 'en'): string => (lang === 'bg' ? `${(cents / 100).toFixed(2).replace('.', ',')} €` : `€${(cents / 100).toFixed(2)}`);
/** What a player would get from a box that they do not have yet. */
export const missing = (box: Box, has: Items): number =>
  LISTS.reduce((n, list) => n + (box[list] as string[]).filter((id) => !(has[list] as string[]).includes(id)).length, 0);
