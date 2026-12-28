import type { HeroId, PowerupId, SkinId, TowerKind } from '../game/config';
import { api, RequestError } from './api';
import { HERO_PRICES, POWERUPS, SKINS, TOWER_PRICES, type BoxId } from './catalog';
import type { Session } from './Session';
import type { PlayerState } from './types';
import type { Purchase } from './withdrawal';

export class StoreService {
  private session: Session;
  constructor(session: Session) { this.session = session; }

  /** Leaves for Stripe's payment page. */
  async checkout(box: BoxId): Promise<void> {
    const { url } = await api<{ url: string }>('checkout', { box });
    location.assign(url);
  }
  /** Back from it. `paid` is false for ways of paying that take a while, whose box opens when the money arrives. */
  confirm(checkout: string): Promise<PlayerState & { box: BoxId; paid: boolean }> {
    return this.session.run(() => api('checkout/confirm', { session: checkout }));
  }

  /** Boxes bought lately. Progress still on its way goes first, so what was just played with is counted. */
  async purchases(): Promise<Purchase[]> { return (await this.session.run(() => api<PlayerState & { purchases: Purchase[] }>('purchases'))).purchases; }
  /** `due` is what the player was shown, so that nothing else can happen to them. */
  async withdraw({ id, due }: Purchase, name: string): Promise<Purchase> {
    return (await this.session.run(() => api<PlayerState & { purchase: Purchase }>('withdraw', { purchase: id, due, name }))).purchase;
  }

  /** Each buy resolves to false when the player cannot afford it, and throws if the server fails. */
  buyHero(id: HeroId): Promise<boolean> { return this.buy({ kind: 'hero', id }, HERO_PRICES[id]); }
  buyTower(id: TowerKind): Promise<boolean> { return this.buy({ kind: 'tower', id }, TOWER_PRICES[id]); }
  buySkin(id: SkinId): Promise<boolean> { return this.buy({ kind: 'skin', id }, SKINS[id].price); }
  buyPowerup(id: PowerupId): Promise<boolean> { return this.buy({ kind: 'powerup', id, have: this.session.profile.powerups[id] }, POWERUPS[id].price); }

  private async buy(item: Record<string, unknown>, price: number): Promise<boolean> {
    if (this.session.profile.diamonds < price) return false;
    try {
      await this.session.run(() => api<PlayerState>('buy', item));
      return true;
    } catch (e) {
      if (e instanceof RequestError && e.status === 402) return false;
      throw e;
    }
  }
}
