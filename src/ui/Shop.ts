import { BOARDS, BOARD_ORDER } from '../game/boards';
import { DIAMONDS_FIRST_WIN, HEROES, HERO_ORDER, TOWERS, TOWER_ORDER, type HeroId, type PowerupId, type SkinId, type TowerKind } from '../game/config';
import { home, lang, t } from '../i18n';
import { PORTAL } from '../services/portal';
import type { Session } from '../services/Session';
import { BOXES, BOX_ORDER, HERO_PRICES, POWERUPS, SKINS, SKIN_ORDER, TOWER_PRICES, euros, missing, type BoxId } from '../services/catalog';
import type { StoreService } from '../services/StoreService';
import { WITHDRAW_DAYS, WITHDRAW_LABEL } from '../services/withdrawal';
import type { AudioEngine } from '../audio/AudioEngine';
import { $, html, Modal, setText } from './dom';
import { icon } from './icons';

export type ShopTab = 'boxes' | 'powerups' | 'towers' | 'heroes' | 'skins' | 'diamonds';
const TABS: [ShopTab, string][] = [['boxes', 'Boxes'], ['powerups', 'Powerups'], ['towers', 'Towers'], ['heroes', 'Heroes'], ['skins', 'Tower skins'], ['diamonds', 'Diamonds']];
/** Longer than the line in the build menu, for someone deciding whether to buy. */
const PITCH: Partial<Record<TowerKind, string>> = {
  top: 'Drops a top onto the path. It rolls back along the line and hits everyone it meets, so it is best where they queue up.',
  pump: 'A jet of water pushes enemies back down the path and leaves them wet. Wet enemies take much more from a Tesla.',
  rocket: 'Rockets reach right across the board and go for the strongest enemy first. Armor does not stop them.',
  music: 'Never fires. Every tower in range shoots faster while it plays, and two boxes do not add up, so spread them out.',
};

interface Art { heroes: Record<HeroId, string>; skins: Record<SkinId, string>; towers(): Record<TowerKind, string> }

export class Shop {
  readonly modal = new Modal(t('Store'), `<div class="chip" aria-label="${t('Diamonds')}">${icon.diamond}<span data-balance></span></div>`);
  private tab: ShopTab = 'powerups';
  private pane: HTMLElement;
  /** The box whose payment page is being opened. */
  private leaving: BoxId | null = null;
  private busy = false;
  private notice = '';
  private session: Session;
  private store: StoreService;
  private audio: AudioEngine;
  private art: Art;
  /** Opens the form for a new account, with a line on why. */
  private register: (why: string) => void;
  /** Opens the dialog for changing one's mind about a purchase. */
  private withdraw: () => void;

  constructor(session: Session, store: StoreService, audio: AudioEngine, art: Art, register: (why: string) => void, withdraw: () => void) {
    this.session = session;
    this.store = store;
    this.audio = audio;
    this.art = art;
    this.register = register;
    this.withdraw = withdraw;
    this.modal.body.append(
      html(`<div class="mb-4 tabs" role="tablist">${TABS.map(([id, name]) => `<button role="tab" class="btn !px-1.5 text-sm" data-tab="${id}">${t(name)}</button>`).join('')}</div>`),
      (this.pane = html('<div role="tabpanel"></div>')),
    );
    this.modal.body.addEventListener('click', (e) => this.click(e));
    session.onChange(() => { if (this.modal.el.open) this.render(); });
  }

  /** Sends the player to the diamonds tab, with a line on what they were short for. */
  short(hero = false): void {
    this.open('diamonds', t(hero ? 'You need more diamonds for that hero. Here is how to earn them.' : 'You need more diamonds for that. Here is how to earn them.'));
  }
  open(tab: ShopTab = this.tab, notice = ''): void {
    this.tab = tab;
    this.notice = notice;
    this.render();
    this.modal.open();
  }

  private click(e: MouseEvent): void {
    const b = (e.target as Element).closest<HTMLElement>('[data-tab],[data-do]');
    if (!b || this.busy) return;
    this.notice = '';
    if (b.dataset.tab) {
      this.tab = b.dataset.tab as ShopTab;
      this.render();
      return;
    }
    const id = b.dataset.id ?? '';
    switch (b.dataset.do) {
      case 'hero': void this.bought(this.store.buyHero(id as HeroId)); break;
      case 'tower': void this.bought(this.store.buyTower(id as TowerKind)); break;
      case 'skin': void this.bought(this.store.buySkin(id as SkinId)); break;
      case 'power': void this.bought(this.store.buyPowerup(id as PowerupId)); break;
      case 'use-hero': this.session.equip({ kind: 'hero', id: id as HeroId }); break;
      case 'use-skin': this.session.equip({ kind: 'skin', id: id as SkinId }); break;
      case 'box': void this.checkout(id as BoxId); break;
      case 'withdraw': this.withdraw(); break;
    }
  }
  /** One request at a time, so a double tap cannot buy twice. */
  private async bought(purchase: Promise<boolean>): Promise<void> {
    this.busy = true;
    try {
      if (await purchase) { this.audio.play('buy'); return; }
    } catch (e) {
      this.fail(e as Error);
      return;
    } finally { this.busy = false; }
    this.audio.play('deny');
    this.short();
  }
  private fail(e: Error): void {
    this.busy = false;
    this.notice = e.message;
    this.audio.play('deny');
    this.render();
  }
  /** Goes to Stripe's payment page. The button stays pressed until the browser has left. */
  private async checkout(id: BoxId): Promise<void> {
    if (this.session.user.isGuest) { this.register(t('Make a free account first, so that your box is never lost.')); return; }
    this.busy = true;
    this.leaving = id;
    this.render();
    try { await this.store.checkout(id); } catch (e) {
      this.leaving = null;
      this.fail(e as Error);
    }
  }
  /** The browser can bring this page back exactly as it was left. */
  back(): void {
    if (!this.leaving) return;
    this.leaving = null;
    this.busy = false;
    this.render();
  }
  /** Back from Stripe with a payment to show for it. */
  async opened(checkout: string): Promise<void> {
    this.open('boxes', t('One moment, your box is being opened.'));
    try {
      const { box, paid } = await this.store.confirm(checkout);
      this.notice = t(paid ? '{0} is yours. Have fun!' : 'Your payment is on its way. {0} opens as soon as it arrives.', t(BOXES[box].name));
      this.audio.play('buy');
    } catch (e) { this.notice = (e as Error).message; }
    this.render();
  }

  private render(): void {
    const { profile: p, site } = this.session;
    if (this.tab === 'boxes' && !site.boxes) this.tab = 'powerups';
    setText($(this.modal.el, '[data-balance]'), String(p.diamonds));
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-tab]')) {
      const on = b.dataset.tab === this.tab;
      b.hidden = b.dataset.tab === 'boxes' && !site.boxes;
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('c-toy', on);
    }
    const note = this.notice ? `<p role="status" class="mb-3 card px-3 pt-2 pb-1.5 text-sm">${this.notice}</p>` : '';
    this.pane.innerHTML = note + this.views[this.tab]();
  }

  private price = (n: number): string => `<i class="size-5">${icon.diamond}</i><span class="pt-0.5">${n}</span>`;
  private owned = (kind: 'hero' | 'skin', id: string, current: boolean): string =>
    current ? `<div class="flex min-h-11 items-center justify-center gap-1 font-extrabold"><i class="size-6">${icon.check}</i>${t('In use')}</div>`
      : `<button class="btn w-full" data-do="use-${kind}" data-id="${id}">${t('Use')}</button>`;
  private views: Record<ShopTab, () => string> = {
    powerups: () => `<div class="grid gap-3 sm:grid-cols-2">${(['meteor', 'freeze'] as const).map((id) => `
      <div class="flex items-center gap-3 card p-3">
        <i class="size-14 shrink-0">${icon[id]}</i>
        <div class="flex-1"><div class="text-lg font-black leading-tight">${t(POWERUPS[id].name)}</div>
          <div class="text-sm leading-snug">${t(POWERUPS[id].blurb)}</div><div class="text-sm font-extrabold">${t('You have {0}', this.session.profile.powerups[id])}</div></div>
        <button class="btn c-sun !px-3" data-quiet data-do="power" data-id="${id}" aria-label="${t('Buy {0} for {1} diamonds', t(POWERUPS[id].name), POWERUPS[id].price)}">${this.price(POWERUPS[id].price)}</button>
      </div>`).join('')}</div>`,
    towers: () => `<div class="grid gap-3 sm:grid-cols-3">${TOWER_ORDER.filter((id) => TOWER_PRICES[id]).map((id) => {
      const [d, p] = [TOWERS[id], this.session.profile];
      return `<div class="flex gap-3 card p-3 sm:flex-col">
        <img src="${this.art.towers()[id]}" alt="" class="aspect-square w-24 self-center max-[359px]:w-18 rounded-xl sm:w-full" />
        <div class="flex flex-1 flex-col"><div class="text-lg font-black leading-tight">${t(d.name)}</div>
          <p class="mb-2 flex-1 text-sm leading-snug">${t(PITCH[id]!)}</p>
          ${p.towers.includes(id) ? `<div class="flex min-h-11 items-center gap-1 font-extrabold leading-tight"><i class="size-6 shrink-0">${icon.check}</i>${t('Yours to build in any battle')}</div>`
          : `<button class="btn w-full c-sun" data-quiet data-do="tower" data-id="${id}" aria-label="${t('Unlock {0} for {1} diamonds', t(d.name), TOWER_PRICES[id])}">${t('Unlock')} ${this.price(TOWER_PRICES[id])}</button>`}
        </div></div>`;
    }).join('')}</div>`,
    heroes: () => `<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">${HERO_ORDER.map((id) => {
      const [d, p] = [HEROES[id], this.session.profile];
      return `<div class="flex gap-3 card p-3 sm:flex-col">
        <img src="${this.art.heroes[id]}" alt="" class="aspect-square w-24 self-center max-[359px]:w-18 rounded-xl sm:w-full" />
        <div class="flex flex-1 flex-col"><div class="text-lg font-black leading-tight">${t(d.name)}</div>
          <p class="mb-1 text-sm leading-snug">${t(d.blurb)}</p><p class="mb-2 flex-1 text-sm leading-snug">Q: ${t(d.q.name)}<br>E: ${t(d.e.name)}</p>
          ${p.heroes.includes(id) ? this.owned('hero', id, p.hero === id) : `<button class="btn w-full c-sun" data-quiet data-do="hero" data-id="${id}" aria-label="${t('Unlock {0} for {1} diamonds', t(d.name), HERO_PRICES[id])}">${t('Unlock')} ${this.price(HERO_PRICES[id])}</button>`}
        </div></div>`;
    }).join('')}</div>`,
    skins: () => `<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">${SKIN_ORDER.map((id) => {
      const [s, p] = [SKINS[id], this.session.profile];
      return `<div class="flex flex-col card p-2.5">
        <img src="${this.art.skins[id]}" alt="" class="mb-2 aspect-square w-full rounded-xl" />
        <div class="font-black leading-tight">${t(s.name)}</div><p class="mb-2 flex-1 text-sm leading-snug">${t(s.blurb)}</p>
        ${p.skins.includes(id) ? this.owned('skin', id, p.skin === id) : `<button class="btn w-full c-sun !px-2" data-quiet data-do="skin" data-id="${id}" aria-label="${t('Unlock {0} for {1} diamonds', t(s.name), s.price)}">${this.price(s.price)}</button>`}
      </div>`;
    }).join('')}</div>`,
    diamonds: () => this.earning(),
    boxes: () => this.boxes(),
  };
  private boxes = (): string => {
    if (PORTAL) return ''; // nothing is sold for money there
    const link = (page: string): string => `<a class="font-extrabold underline" href="${home}${page}" target="_blank">${t(page)}</a>`;
    const p = this.session.profile;
    const has = { heroes: p.heroes as string[], towers: p.towers as string[], skins: p.skins as string[] };
    const card = (id: BoxId): string => {
      const box = BOXES[id];
      const inside = [
        ...box.heroes.map((k) => [t(HEROES[k].name), this.art.heroes[k], has.heroes.includes(k)] as const),
        ...box.towers.map((k) => [t(TOWERS[k].name), this.art.towers()[k], has.towers.includes(k)] as const),
        ...box.skins.map((k) => [t('{0} skin', t(SKINS[k].name)), this.art.skins[k], has.skins.includes(k)] as const),
      ];
      const [left, all] = [missing(box, p), inside.length];
      return `<article class="box" style="--box:${box.color}">
        <h3>${t(box.name)}</h3>
        <ul class="box-in ${all > 7 ? 'box-many' : all === 4 || all === 7 ? 'box-some' : ''}">${inside.map(([name, src, mine]) => `<li ${mine ? 'data-mine' : ''}><img src="${src}" alt="" />${mine ? `<i>${icon.check}</i>` : ''}<span>${name}</span></li>`).join('')}</ul>
        <p>${t(box.blurb)}${left && left < all ? ` <b>${t('You already have {0} of these {1}.', all - left, all)}</b>` : ''}</p>
        ${left ? `<button class="btn c-sun" data-do="box" data-id="${id}" ${this.leaving ? 'disabled' : ''} aria-label="${t('Buy {0} for {1}', t(box.name), euros(box.price, lang))}">${this.leaving === id ? t('Opening the payment page…') : euros(box.price, lang)}</button>`
        : `<div class="flex min-h-11 items-center justify-center gap-1 font-extrabold"><i class="size-6">${icon.check}</i>${t('All yours')}</div>`}</article>`;
    };
    return `<p class="mb-3 text-sm leading-snug">${t('What you see is what you get, for one payment with tax included. Everything here can also be earned by playing.')}</p>
      <div class="grid gap-3 sm:grid-cols-2">${BOX_ORDER.map(card).join('')}</div>
      <p class="mt-4 text-sm leading-snug">${t('You pay on Stripe’s secure page, and your box opens right away. If you change your mind within {0} days, you get your money back for whatever you have not played with. See {1} and {2}.', WITHDRAW_DAYS, link('refunds'), link('terms'))}</p>
      <button class="btn mt-3 w-full" data-do="withdraw">${t(WITHDRAW_LABEL)}</button>`;
  };
  private earning = (): string => {
    const row = (what: string, n: number): string => `<dt>${what}</dt><dd class="flex items-center justify-end gap-1 font-extrabold tabular-nums"><i class="size-5">${icon.diamond}</i><span class="pt-0.5">${n}</span></dd>`;
    return `<div class="grid gap-3 sm:grid-cols-2">${BOARD_ORDER.map((id) => {
      const { name, pay, unlock } = BOARDS[id];
      return `<div class="card p-3"><h3 class="mb-2 flex items-center gap-2 text-lg font-black leading-tight"><i class="size-7">${icon[id]}</i><span class="pt-1">${t(name)}</span></h3>
        <dl class="grid grid-cols-[1fr_auto] items-center gap-y-1.5">${row(t('Each wave you clear'), pay.wave)}${row(t('Each boss you beat'), pay.boss)}</dl>
        ${this.session.profile.highestWave < unlock ? `<p class="mt-2 text-sm">${t('Opens when you clear wave {0}.', unlock)}</p>` : ''}</div>`;
    }).join('')}<dl class="card grid grid-cols-[1fr_auto] items-center p-3">${row(t('Your first win, on any board'), DIAMONDS_FIRST_WIN)}</dl></div>`;
  };
}
