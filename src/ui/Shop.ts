import { BOARDS, BOARD_ORDER } from '../game/boards';
import { DIAMONDS_FIRST_WIN, HEROES, HERO_ORDER, TOWERS, TOWER_ORDER, type HeroId, type PowerupId, type SkinId, type TowerKind } from '../game/config';
import type { Session } from '../services/Session';
import { DIAMOND_PACKS, HERO_PRICES, POWERUPS, SKINS, SKIN_ORDER, TOWER_PRICES } from '../services/catalog';
import type { CheckoutSession, StoreService } from '../services/StoreService';
import type { AudioEngine } from '../audio/AudioEngine';
import { $, html, Modal, setText } from './dom';
import { icon } from './icons';

export type ShopTab = 'powerups' | 'towers' | 'heroes' | 'skins' | 'diamonds';
const TABS: [ShopTab, string][] = [['powerups', 'Powerups'], ['towers', 'Towers'], ['heroes', 'Heroes'], ['skins', 'Tower skins'], ['diamonds', 'Diamonds']];
/** Longer than the line in the build menu, for someone deciding whether to buy. */
const PITCH: Partial<Record<TowerKind, string>> = {
  top: 'Drops a top onto the path. It rolls back along the line and hits everyone it meets, so it is best where they queue up.',
  pump: 'A jet of water pushes enemies back down the path and leaves them wet. Wet enemies take much more from a Tesla.',
  rocket: 'Rockets reach right across the board and go for the strongest enemy first. Armor does not stop them.',
  music: 'Never fires. Every tower in range shoots faster while it plays, and two boxes do not add up, so spread them out.',
};

interface Art { heroes: Record<HeroId, string>; skins: Record<SkinId, string>; towers(): Record<TowerKind, string> }

export class Shop {
  readonly modal = new Modal('Store', `<div class="chip" aria-label="Diamonds">${icon.diamond}<span data-balance></span></div>`);
  private tab: ShopTab = 'powerups';
  private pane: HTMLElement;
  private checkout: CheckoutSession | null = null;
  private busy = false;
  private notice = '';
  private session: Session;
  private store: StoreService;
  private audio: AudioEngine;
  private art: Art;

  constructor(session: Session, store: StoreService, audio: AudioEngine, art: Art) {
    this.session = session;
    this.store = store;
    this.audio = audio;
    this.art = art;
    this.modal.body.append(
      html(`<div class="mb-4 grid grid-cols-6 gap-2 sm:grid-cols-5" role="tablist">${TABS.map(([id, name], i) => `<button role="tab" class="btn !px-1.5 text-sm sm:col-span-1 ${i < 3 ? 'col-span-2' : 'col-span-3'}" data-tab="${id}">${name}</button>`).join('')}</div>`),
      (this.pane = html('<div role="tabpanel"></div>')),
    );
    this.modal.body.addEventListener('click', (e) => this.click(e));
    session.onChange(() => { if (this.modal.el.open) this.render(); });
  }

  /** Sends the player to the diamonds tab, with a line on what they were short for. */
  short(what: string): void {
    this.open('diamonds', `You need more diamonds for ${what}. ${this.session.site.packs ? 'Earn them by clearing waves, or pick up a pack.' : 'Here is how to earn them.'}`);
  }
  open(tab: ShopTab = this.tab, notice = ''): void {
    this.tab = tab;
    this.notice = notice;
    if (!this.busy) this.checkout = null;
    this.render();
    this.modal.open();
  }

  private click(e: MouseEvent): void {
    const b = (e.target as Element).closest<HTMLElement>('[data-tab],[data-do]');
    if (!b || this.busy) return;
    this.notice = '';
    if (b.dataset.tab) {
      this.tab = b.dataset.tab as ShopTab;
      this.checkout = null;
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
      case 'pack': void this.startCheckout(id); break;
      case 'pay': void this.pay(); break;
      case 'cancel': this.checkout = null; this.render(); break;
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
    this.short('that');
  }
  private fail(e: Error): void {
    this.busy = false;
    this.notice = e.message;
    this.audio.play('deny');
    this.render();
  }
  private async startCheckout(id: string): Promise<void> {
    const pack = DIAMOND_PACKS.find((p) => p.id === id);
    if (!pack) return;
    this.busy = true;
    try {
      this.checkout = await this.store.startCheckout(pack);
      this.busy = false;
      this.render();
    } catch (e) { this.fail(e as Error); }
  }
  private async pay(): Promise<void> {
    if (!this.checkout) return;
    const { pack } = this.checkout;
    this.busy = true;
    this.render();
    let problem: Error | null = null;
    await this.store.finishCheckout(this.checkout).catch((e: Error) => { problem = e; });
    this.busy = false;
    this.checkout = null;
    if (problem) { this.fail(problem); return; }
    this.notice = `${pack.diamonds} diamonds added.`;
    this.audio.play('buy');
    this.render();
  }

  private render(): void {
    const p = this.session.profile;
    setText($(this.modal.el, '[data-balance]'), String(p.diamonds));
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-tab]')) {
      const on = b.dataset.tab === this.tab;
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('c-toy', on);
    }
    const note = this.notice ? `<p role="status" class="mb-3 card px-3 pt-2 pb-1.5 text-sm">${this.notice}</p>` : '';
    this.pane.innerHTML = note + (this.checkout ? this.viewCheckout(this.checkout) : this.views[this.tab]());
  }

  private price = (n: number): string => `<i class="size-5">${icon.diamond}</i><span class="pt-0.5">${n}</span>`;
  private owned = (kind: 'hero' | 'skin', id: string, current: boolean): string =>
    current ? `<div class="flex min-h-11 items-center justify-center gap-1 font-extrabold"><i class="size-6">${icon.check}</i>In use</div>`
      : `<button class="btn w-full" data-do="use-${kind}" data-id="${id}">Use</button>`;
  private views: Record<ShopTab, () => string> = {
    powerups: () => `<div class="grid gap-3 sm:grid-cols-2">${(['meteor', 'freeze'] as const).map((id) => `
      <div class="flex items-center gap-3 card p-3">
        <i class="size-14 shrink-0">${icon[id]}</i>
        <div class="flex-1"><div class="text-lg font-black leading-tight">${POWERUPS[id].name}</div>
          <div class="text-sm leading-snug">${POWERUPS[id].blurb}</div><div class="text-sm font-extrabold">You have ${this.session.profile.powerups[id]}</div></div>
        <button class="btn c-sun !px-3" data-quiet data-do="power" data-id="${id}" aria-label="Buy ${POWERUPS[id].name} for ${POWERUPS[id].price} diamonds">${this.price(POWERUPS[id].price)}</button>
      </div>`).join('')}</div>`,
    towers: () => `<div class="grid gap-3 sm:grid-cols-3">${TOWER_ORDER.filter((id) => TOWER_PRICES[id]).map((id) => {
      const [d, p] = [TOWERS[id], this.session.profile];
      return `<div class="flex gap-3 card p-3 sm:flex-col">
        <img src="${this.art.towers()[id]}" alt="" class="aspect-square w-24 self-center max-[359px]:w-18 rounded-xl sm:w-full" />
        <div class="flex flex-1 flex-col"><div class="text-lg font-black leading-tight">${d.name}</div>
          <p class="mb-2 flex-1 text-sm leading-snug">${PITCH[id]}</p>
          ${p.towers.includes(id) ? `<div class="flex min-h-11 items-center gap-1 font-extrabold leading-tight"><i class="size-6 shrink-0">${icon.check}</i>Yours to build in any battle</div>`
          : `<button class="btn w-full c-sun" data-quiet data-do="tower" data-id="${id}" aria-label="Unlock ${d.name} for ${TOWER_PRICES[id]} diamonds">Unlock ${this.price(TOWER_PRICES[id])}</button>`}
        </div></div>`;
    }).join('')}</div>`,
    heroes: () => `<div class="grid grid-cols-1 gap-3 sm:grid-cols-3">${HERO_ORDER.map((id) => {
      const [d, p] = [HEROES[id], this.session.profile];
      return `<div class="flex gap-3 card p-3 sm:flex-col">
        <img src="${this.art.heroes[id]}" alt="" class="aspect-square w-24 self-center max-[359px]:w-18 rounded-xl sm:w-full" />
        <div class="flex flex-1 flex-col"><div class="text-lg font-black leading-tight">${d.name}</div>
          <p class="mb-1 text-sm leading-snug">${d.blurb}</p><p class="mb-2 flex-1 text-sm leading-snug">Q: ${d.q.name}<br>E: ${d.e.name}</p>
          ${p.heroes.includes(id) ? this.owned('hero', id, p.hero === id) : `<button class="btn w-full c-sun" data-quiet data-do="hero" data-id="${id}" aria-label="Unlock ${d.name} for ${HERO_PRICES[id]} diamonds">Unlock ${this.price(HERO_PRICES[id])}</button>`}
        </div></div>`;
    }).join('')}</div>`,
    skins: () => `<div class="grid grid-cols-2 gap-3 sm:grid-cols-4">${SKIN_ORDER.map((id) => {
      const [s, p] = [SKINS[id], this.session.profile];
      return `<div class="flex flex-col card p-2.5">
        <img src="${this.art.skins[id]}" alt="" class="mb-2 aspect-square w-full rounded-xl" />
        <div class="font-black leading-tight">${s.name}</div><p class="mb-2 flex-1 text-sm leading-snug">${s.blurb}</p>
        ${p.skins.includes(id) ? this.owned('skin', id, p.skin === id) : `<button class="btn w-full c-sun !px-2" data-quiet data-do="skin" data-id="${id}" aria-label="Unlock ${s.name} for ${s.price} diamonds">${this.price(s.price)}</button>`}
      </div>`;
    }).join('')}</div>`,
    diamonds: () => (this.session.site.packs ? this.packs() : this.earning()),
  };
  private packs = (): string => `<div class="grid gap-3 sm:grid-cols-3">${DIAMOND_PACKS.map((k, i) => `
      <div class="flex items-center gap-3 card p-3 sm:flex-col sm:text-center">
        <div class="flex shrink-0 items-end justify-center sm:h-20">${Array.from({ length: i + 1 }, (_, n) => `<i class="-mx-2" style="width:${34 + i * 8 + (n === 1 ? 10 : 0)}px">${icon.diamond}</i>`).join('')}</div>
        <div class="flex-1 pl-2 sm:pl-0"><div class="text-xl font-black leading-tight tabular-nums">${k.diamonds}</div><div class="text-sm leading-snug">${k.name} pack. ${k.note}.</div></div>
        <button class="btn c-sun sm:w-full" data-do="pack" data-id="${k.id}" aria-label="Buy ${k.diamonds} diamonds for ${k.price}">${k.price}</button>
      </div>`).join('')}</div>`;
  /** Shown while packs are not for sale. */
  private earning = (): string => {
    const row = (what: string, n: number): string => `<dt>${what}</dt><dd class="flex items-center justify-end gap-1 font-extrabold tabular-nums"><i class="size-5">${icon.diamond}</i><span class="pt-0.5">${n}</span></dd>`;
    return `<div class="grid gap-3 sm:grid-cols-2">${BOARD_ORDER.map((id) => {
      const { name, pay, unlock } = BOARDS[id];
      return `<div class="card p-3"><h3 class="mb-2 flex items-center gap-2 text-lg font-black leading-tight"><i class="size-7">${icon[id]}</i><span class="pt-1">${name}</span></h3>
        <dl class="grid grid-cols-[1fr_auto] items-center gap-y-1.5">${row('Each wave you clear', pay.wave)}${row('Each boss you beat', pay.boss)}</dl>
        ${this.session.profile.highestWave < unlock ? `<p class="mt-2 text-sm">Opens when you clear wave ${unlock}.</p>` : ''}</div>`;
    }).join('')}<dl class="card grid grid-cols-[1fr_auto] items-center p-3">${row('Your first win, on any board', DIAMONDS_FIRST_WIN)}</dl></div>`;
  };
  private viewCheckout({ pack }: CheckoutSession): string {
    return `<div class="mx-auto max-w-sm card p-4">
      <h3 class="mb-3 text-xl font-black">Check out</h3>
      <div class="flex items-center gap-2 border-b-2 border-dashed border-ink/30 pb-3"><i class="size-8">${icon.diamond}</i><span class="flex-1">${pack.name} pack, ${pack.diamonds} diamonds</span><b>${pack.price}</b></div>
      ${this.store.payments.simulated ? '<p class="my-3 text-sm leading-snug">This is a test checkout. No card is needed and nothing is charged.</p>' : ''}
      <div class="flex gap-2"><button class="btn" data-do="cancel" ${this.busy ? 'disabled' : ''}>Back</button>
      <button class="btn flex-1 c-mint" data-do="pay" ${this.busy ? 'disabled' : ''}>${this.busy ? 'Processing…' : `Pay ${pack.price}`}</button></div></div>`;
  }
}
