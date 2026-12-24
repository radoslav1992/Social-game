import type { HeroId, PowerupId, SkinId } from '../game/config';
import type { Session } from './Session';

export interface DiamondPack { id: string; name: string; diamonds: number; price: string; note: string }
export const DIAMOND_PACKS: DiamondPack[] = [
  { id: 'pack_starter', name: 'Starter', diamonds: 200, price: '$1.99', note: 'A pocketful' },
  { id: 'pack_value', name: 'Value', diamonds: 600, price: '$4.99', note: '20% more per dollar' },
  { id: 'pack_mega', name: 'Mega', diamonds: 1500, price: '$9.99', note: '50% more per dollar' },
];
export const HERO_PRICES: Record<HeroId, number> = { captain: 0, snowbot: 250, sparky: 400 };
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

export interface CheckoutSession { id: string; pack: DiamondPack }

/**
 * The payment seam. With Stripe or Lemon Squeezy, `create` asks your server for a hosted
 * checkout and redirects to it, and `confirm` asks your server whether the webhook marked the
 * order paid. Real diamonds must be granted by that server, never by the browser.
 */
export interface PaymentProvider {
  readonly simulated: boolean;
  create(pack: DiamondPack, userId: string): Promise<CheckoutSession>;
  confirm(sessionId: string): Promise<'paid' | 'failed'>;
}

const wait = (ms: number): Promise<void> => new Promise((r) => setTimeout(r, ms));

export class SimulatedPayments implements PaymentProvider {
  readonly simulated = true;
  private open = new Set<string>();
  async create(pack: DiamondPack): Promise<CheckoutSession> {
    const id = `sim_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
    this.open.add(id);
    return { id, pack };
  }
  async confirm(sessionId: string): Promise<'paid' | 'failed'> {
    await wait(700);
    return this.open.delete(sessionId) ? 'paid' : 'failed';
  }
}

export class StoreService {
  readonly payments: PaymentProvider;
  private session: Session;
  constructor(session: Session, payments: PaymentProvider) {
    this.session = session;
    this.payments = payments;
  }

  startCheckout(pack: DiamondPack): Promise<CheckoutSession> {
    return this.payments.create(pack, this.session.user.id);
  }
  async finishCheckout(checkout: CheckoutSession): Promise<boolean> {
    if ((await this.payments.confirm(checkout.id)) !== 'paid') return false;
    this.session.update((p) => { p.diamonds += checkout.pack.diamonds; });
    return true;
  }

  /** Each buy returns false, and changes nothing, when the player cannot afford it. */
  buyHero(id: HeroId): boolean {
    if (this.session.profile.heroes.includes(id)) return true;
    return this.spend(HERO_PRICES[id], (p) => { p.heroes.push(id); p.hero = id; });
  }
  buySkin(id: SkinId): boolean {
    if (this.session.profile.skins.includes(id)) return true;
    return this.spend(SKINS[id].price, (p) => { p.skins.push(id); p.skin = id; });
  }
  buyPowerup(id: PowerupId): boolean {
    return this.spend(POWERUPS[id].price, (p) => { p.powerups[id] += 1; });
  }
  private spend(price: number, grant: (p: Session['profile']) => void): boolean {
    if (this.session.profile.diamonds < price) return false;
    this.session.update((p) => { p.diamonds -= price; grant(p); });
    return true;
  }
}
