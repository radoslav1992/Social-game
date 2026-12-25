import { HEROES, HERO_ORDER, type HeroId } from '../game/config';
import type { Session } from '../services/Session';
import { HERO_PRICES } from '../services/catalog';
import { $, esc, html } from './dom';
import { icon } from './icons';

export interface MenuActions {
  play(endless: boolean): void;
  preview(id: HeroId): void;
  unlock(id: HeroId): void;
  shop(): void;
  diamonds(): void;
  account(): void;
}

const PAINTS = ['#e2513f', '#f4b52e', '#3b7fd6', '#58a85c'];
const TITLE = ['Toybox', 'Bastion'].map((word, w) => [...word].map((l, i) =>
  `<i data-l="${l}" style="--c:${PAINTS[(i + w * 2) % 4]};--r:${((i * 37 + w * 11) % 9) - 4}deg" aria-hidden="true">${l}</i>`).join('')).join('<br>');

/** Title screen: the chosen hero stands on the real board, with the menu beside them. */
export class MainMenu {
  readonly el = html('<div class="absolute inset-0"></div>');
  private session: Session;
  private art: Record<HeroId, string>;
  private actions: MenuActions;
  private shown: HeroId = 'captain';
  private equipped: HeroId = 'captain';

  constructor(session: Session, art: Record<HeroId, string>, actions: MenuActions) {
    this.session = session;
    this.art = art;
    this.actions = actions;
    session.onChange(() => {
      if (this.el.hidden) return;
      // Keep a locked hero on show while they read about it, unless the equipped hero changed.
      if (session.profile.hero === this.equipped) this.render();
      else this.sync();
    });
    this.el.addEventListener('click', (e) => this.click(e));
  }
  show(on: boolean): void {
    this.el.hidden = !on;
    if (on) this.sync();
  }
  private sync(): void {
    this.shown = this.equipped = this.session.profile.hero;
    this.actions.preview(this.shown);
    this.render();
  }
  private click(e: MouseEvent): void {
    const b = (e.target as Element).closest<HTMLElement>('[data-go]');
    if (!b) return;
    switch (b.dataset.go) {
      case 'play': this.actions.play(false); break;
      case 'endless': this.actions.play(true); break;
      case 'shop': this.actions.shop(); break;
      case 'diamonds': this.actions.diamonds(); break;
      case 'account': this.actions.account(); break;
      case 'unlock': this.actions.unlock(this.shown); break;
      case 'hero': {
        const id = b.dataset.id as HeroId;
        const { heroes, hero } = this.session.profile;
        this.shown = id;
        this.actions.preview(id);
        if (heroes.includes(id) && id !== hero) this.session.equip({ kind: 'hero', id }); // redraws the menu itself
        else this.render();
        $(this.el, `[data-id=${id}]`).focus({ preventScroll: true });
      }
    }
  }
  private render(): void {
    const { user, profile: p } = this.session;
    const hero = HEROES[this.shown];
    const owned = p.heroes.includes(this.shown);
    this.el.innerHTML = `
      <div class="menu-top absolute inset-x-0 top-0 flex items-center justify-end gap-2 p-3">
        <button class="btn !min-h-[42px] !px-3 !py-0" data-go="account">${icon.user}<span class="max-w-28 truncate pt-0.5">${esc(user.name)}</span></button>
        <button class="btn !min-h-[42px] !px-3 !py-0" data-go="diamonds" aria-label="${p.diamonds} diamonds. Get more">${icon.diamond}<span class="pt-0.5 tabular-nums">${p.diamonds}</span></button>
        <button class="btn !min-h-[42px] c-sun !px-3 !py-0" data-go="shop">${icon.shop}<span class="pt-0.5">Store</span></button>
      </div>
      <div class="menu-main">
        <h1 class="title" aria-label="Toybox Bastion">${TITLE}</h1>
        <div class="menu-card panel">
          <div class="menu-heroes" role="group" aria-label="Choose a hero">${HERO_ORDER.map((id) => {
            const has = p.heroes.includes(id);
            return `<button class="btn relative !p-1 ${id === this.shown ? 'c-toy' : ''}" data-go="hero" data-id="${id}" aria-pressed="${id === this.shown}" aria-label="${HEROES[id].name}${has ? '' : ', locked'}">
              <img src="${this.art[id]}" alt="" class="menu-face rounded-xl" draggable="false" />${has ? '' : `<i class="absolute -right-2 -top-2 size-7">${icon.lock}</i>`}</button>`;
          }).join('')}</div>
          <p class="menu-blurb"><b class="block text-xl font-black">${hero.name}</b>${hero.blurb}</p>
          <div class="menu-go">
            ${owned ? '<button class="btn flex-1 c-coral !min-h-[58px] text-2xl" data-go="play">Play</button>'
              : `<button class="btn flex-1 c-sun !min-h-[58px] text-xl" data-quiet data-go="unlock">Unlock ${icon.diamond}<span>${HERO_PRICES[this.shown]}</span></button>`}
            ${p.endlessUnlocked
              ? `<button class="btn c-mint !min-h-[58px]" data-go="endless" ${owned ? '' : 'disabled'}>Endless</button>`
              : `<button class="btn !min-h-[58px]" disabled title="Clear wave 10 to unlock">${icon.lock}<span class="text-left text-sm leading-tight">Endless<br>Clear wave 10</span></button>`}
          </div>
          <p class="text-sm">${p.highestWave ? `Your best run cleared wave ${p.highestWave}.` : 'Ten waves, two bosses, one crystal to protect.'}</p>
        </div>
      </div>`;
  }
}
