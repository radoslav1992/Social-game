import type { HeroId, PowerupId, SkinId } from '../game/config';
import { api, RequestError } from './api';
import { HERO_PRICES, POWERUPS, SKINS, type DiamondPack } from './catalog';
import type { Session } from './Session';
import type { PlayerState } from './types';

export interface CheckoutSession { id: string; pack: DiamondPack }

/**
 * The payment seam. With Stripe or Lemon Squeezy, `create` returns a hosted checkout URL to
 * redirect to and `confirm` reloads the profile once the provider's webhook has paid out.
 */
export interface PaymentProvider {
  readonly simulated: boolean;
  create(pack: DiamondPack): Promise<CheckoutSession>;
  confirm(checkoutId: string): Promise<PlayerState>;
}

export class SimulatedPayments implements PaymentProvider {
  readonly simulated = true;
  async create(pack: DiamondPack): Promise<CheckoutSession> {
    const { orderId } = await api<{ orderId: string }>('orders', { packId: pack.id });
    return { id: orderId, pack };
  }
  confirm(orderId: string): Promise<PlayerState> { return api(`orders/${orderId}/confirm`, {}); }
}

export class StoreService {
  readonly payments: PaymentProvider;
  private session: Session;
  constructor(session: Session, payments: PaymentProvider) {
    this.session = session;
    this.payments = payments;
  }

  startCheckout(pack: DiamondPack): Promise<CheckoutSession> { return this.payments.create(pack); }
  async finishCheckout(checkout: CheckoutSession): Promise<void> {
    await this.session.run(() => this.payments.confirm(checkout.id));
  }

  /** Each buy resolves to false when the player cannot afford it, and throws if the server fails. */
  buyHero(id: HeroId): Promise<boolean> { return this.buy('hero', id, HERO_PRICES[id]); }
  buySkin(id: SkinId): Promise<boolean> { return this.buy('skin', id, SKINS[id].price); }
  buyPowerup(id: PowerupId): Promise<boolean> { return this.buy('powerup', id, POWERUPS[id].price); }

  private async buy(kind: string, id: string, price: number): Promise<boolean> {
    if (this.session.profile.diamonds < price) return false;
    try {
      await this.session.run(() => api<PlayerState>('buy', { kind, id }));
      return true;
    } catch (e) {
      if (e instanceof RequestError && e.status === 402) return false;
      throw e;
    }
  }
}
