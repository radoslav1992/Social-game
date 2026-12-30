import { HEROES, TOWERS } from '../game/config';
import type { Say } from '../i18n/words';
import { DIAMONDS, LISTS, SKINS, type BoxId, type Items } from './catalog';

/**
 * The right to change one's mind about a purchase. The law of the EU gives it for 14 days, and words both buttons:
 * this one, and "Confirm withdrawal" after it. Everyone gets it here. public/refunds.html explains it to players.
 */
export const WITHDRAW_DAYS = 14;
export const WITHDRAW_LABEL = 'Withdraw from contract here';

/** A box someone paid for. Amounts are in euro cents. */
export interface Purchase { id: string; box: BoxId; at: number; amount: number;
  /** What they have fought a battle with, and so keep. */
  used: Items;
  /** What they would get back now. */
  due: number;
  /** `sent` stays null until the money is on its way. */
  withdrawn: { at: number; due: number; sent: number | null } | null;
  /** Taken back in some other way. */
  refunded: boolean }

const worth = (items: Items): number => LISTS.reduce((n, list) => n + items[list].reduce((m, id) => m + (DIAMONDS[list][id] ?? 0), 0), 0);
/** The share of a price that is owed for what has not been used. Each thing counts for what it costs in diamonds. */
export const owed = (amount: number, items: Items, used: Items): number => Math.ceil((amount * (worth(items) - worth(used))) / worth(items));

export const itemNames = (items: Items, say: Say): string => {
  const names = [...items.heroes.map((id) => say(HEROES[id].name)), ...items.towers.map((id) => say(TOWERS[id].name)), ...items.skins.map((id) => say('{0} skin', say(SKINS[id].name)))];
  return names.length > 1 ? say('{0} and {1}', names.slice(0, -1).join(', '), names.at(-1)!) : names.join('');
};
