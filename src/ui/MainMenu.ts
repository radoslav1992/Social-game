import { BOARDS, BOARD_ORDER, type BoardId } from '../game/boards';
import { HEROES, HERO_ORDER, type HeroId } from '../game/config';
import { DAILY_PRIZE, STREAK_PRIZE, standing, type Twist } from '../game/daily';
import type { Session } from '../services/Session';
import { HERO_PRICES } from '../services/catalog';
import { $, esc, html } from './dom';
import { icon } from './icons';
import { stars } from './stars';
import { left } from './time';

export interface MenuActions {
  play(endless: boolean, challenge: boolean): void;
  /** The daily challenge, and when it ends. */
  today(): { board: BoardId; twist: Twist; ends: number };
  /** The battle this player left part way through, if any. */
  saved(): { board: BoardId; wave: number; endless: boolean; challenge: boolean } | null;
  resume(): void;
  preview(id: HeroId): void;
  /** The board in play. Falls back to the first one if the saved pick is locked for this player. */
  board(): BoardId;
  pickBoard(id: BoardId): void;
  /** Shows a board without picking it. */
  showBoard(id: BoardId): void;
  /** Reports the strip left free for the hero on upright screens, as fractions of the height. */
  hole(top: number, bottom: number): void;
  unlock(id: HeroId): void;
  shop(): void;
  diamonds(): void;
  account(): void;
  ranking(): void;
}

const days = (n: number): string => `${n} ${n === 1 ? 'day' : 'days'}`;

const PAINTS = ['#e2513f', '#f4b52e', '#3b7fd6', '#58a85c'];
const TITLE = ['Toybox', 'Bastion'].map((word, w) => [...word].map((l, i) =>
  `<i data-l="${l}" style="--c:${PAINTS[(i + w * 2) % 4]};--r:${((i * 37 + w * 11) % 9) - 4}deg" aria-hidden="true">${l}</i>`).join('')).join(' <br>');

/** Title screen: the chosen hero stands on the real board, with the menu beside them. */
export class MainMenu {
  readonly el = html('<div class="absolute inset-0"></div>');
  private session: Session;
  private art: Record<HeroId, string>;
  private actions: MenuActions;
  private shown: HeroId = 'captain';
  private equipped: HeroId = 'captain';
  /** They chose a new battle over the saved one, so offer the usual buttons. */
  private anew = false;
  /** A board they are looking at but cannot play yet. */
  private peek: BoardId | null = null;
  /** They are looking at the daily challenge, and `told` while its rules are up in place of the hero's line. */
  private challenge = false;
  private told = false;

  constructor(session: Session, art: Record<HeroId, string>, actions: MenuActions) {
    this.session = session;
    this.art = art;
    this.actions = actions;
    session.onChange(() => {
      if (this.el.hidden) return;
      if (this.peek && session.profile.highestWave >= BOARDS[this.peek].unlock) this.look(this.peek);
      // Keep a locked hero on show while they read about it, unless the equipped hero changed.
      if (session.profile.hero === this.equipped) this.render();
      else this.sync();
    });
    this.el.addEventListener('click', (e) => this.click(e));
  }
  show(on: boolean): void {
    this.el.hidden = !on;
    this.anew = false;
    this.peek = null;
    this.challenge = this.told = false;
    if (on) this.sync();
  }
  /** The board to show behind the menu. */
  get board(): BoardId { return this.challenge ? this.actions.today().board : this.peek ?? this.actions.board(); }
  /** The leaderboard that goes with what is on show. */
  get list(): BoardId | 'daily' { return this.challenge ? 'daily' : this.board; }
  private look(id: BoardId): void {
    this.challenge = this.told = false;
    this.peek = this.session.profile.highestWave < BOARDS[id].unlock ? id : null;
    if (this.peek) this.actions.showBoard(id);
    else this.actions.pickBoard(id);
  }
  showDaily(): void {
    this.challenge = this.told = true;
    this.peek = null;
    this.actions.showBoard(this.board);
    this.render();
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
      case 'play': this.actions.play(false, this.challenge); break;
      case 'endless': this.actions.play(true, false); break;
      case 'resume': this.actions.resume(); break;
      case 'anew':
        this.anew = true;
        this.render();
        $(this.el, '[data-go=play]').focus({ preventScroll: true });
        break;
      case 'shop': this.actions.shop(); break;
      case 'diamonds': this.actions.diamonds(); break;
      case 'account': this.actions.account(); break;
      case 'ranking': this.actions.ranking(); break;
      case 'unlock': this.actions.unlock(this.shown); break;
      case 'board':
        this.look(b.dataset.board as BoardId);
        this.render();
        $(this.el, `[data-board=${b.dataset.board}]`).focus({ preventScroll: true });
        break;
      case 'daily':
        this.showDaily();
        $(this.el, '[data-go=daily]').focus({ preventScroll: true });
        break;
      case 'hero': {
        this.told = false;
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
  measure(): void {
    if (this.el.hidden) return;
    const [title, card] = ['.title', '.menu-card'].map((s) => $(this.el, s).getBoundingClientRect());
    this.actions.hole(title.bottom / innerHeight, card.top / innerHeight);
  }
  private render(): void {
    const { user, profile: p } = this.session;
    const hero = HEROES[this.shown];
    const owned = p.heroes.includes(this.shown);
    const { board, peek, challenge } = this;
    const today = this.actions.today();
    const day = this.session.today;
    const streak = standing(p.streak, day);
    const saved = owned && !peek && !challenge && !this.anew ? this.actions.saved() : null;
    const { pay, unlock } = BOARDS[board];
    this.el.innerHTML = `
      <div class="menu-top absolute inset-x-0 top-0 flex items-center justify-end gap-2 p-3">
        <button class="btn min-w-0 !min-h-[42px] !px-3 !py-0" data-go="account" aria-label="Account: ${esc(user.name)}">${icon.user}<span class="menu-name max-w-28 truncate pt-0.5">${esc(user.name)}</span></button>
        <button class="btn !min-h-[42px] !px-2.5 !py-0" data-go="ranking" aria-label="This week's leaderboard">${icon.trophy}</button>
        <button class="btn !min-h-[42px] !px-3 !py-0" data-go="diamonds" aria-label="${p.diamonds} diamonds. Get more">${icon.diamond}<span class="pt-0.5 tabular-nums">${p.diamonds}</span></button>
        <button class="btn !min-h-[42px] c-sun !px-3 !py-0" data-go="shop" aria-label="Store">${icon.shop}<span class="menu-store pt-0.5">Store</span></button>
      </div>
      <div class="menu-main">
        <h1 class="title" aria-label="Toybox Bastion">${TITLE}</h1>
        <div class="menu-card panel">
          <div class="menu-heroes" role="group" aria-label="Choose a hero">${HERO_ORDER.map((id) => {
            const has = p.heroes.includes(id);
            return `<button class="btn relative !p-1 ${id === this.shown ? 'c-toy' : ''}" data-go="hero" data-id="${id}" aria-pressed="${id === this.shown}" aria-label="${HEROES[id].name}${has ? '' : ', locked'}">
              <img src="${this.art[id]}" alt="" class="menu-face rounded-xl" draggable="false" />${has ? '' : `<i class="absolute -right-2 -top-2 size-7">${icon.lock}</i>`}</button>`;
          }).join('')}</div>
          <p class="menu-blurb"><b class="block text-xl font-black">${this.told ? `${today.twist.name} <span class="daily-prize" aria-label="Up to ${DAILY_PRIZE.wave * DAILY_PRIZE.waves} extra diamonds">${icon.diamond}+${DAILY_PRIZE.wave * DAILY_PRIZE.waves}</span>` : hero.name}</b>${this.told ? today.twist.line : hero.blurb}</p>
          <div class="menu-boards" role="group" aria-label="Choose a board">${BOARD_ORDER.map((id) => {
            const { name } = BOARDS[id];
            const locked = p.highestWave < BOARDS[id].unlock;
            const won = p.stars[id] ?? 0;
            const badge = locked ? `<i class="absolute -right-2 -top-2 size-6">${icon.lock}</i>` : '';
            return id === board && !challenge
              ? `<button class="btn c-toy relative" data-go="board" data-board="${id}" aria-pressed="true">${icon[id]}<span class="text-left leading-tight"><span class="board-name">${name}<br></span>${locked ? '<span class="text-sm">Locked</span>' : stars(won)}</span></button>`
              : `<button class="btn relative" data-go="board" data-board="${id}" aria-pressed="false" aria-label="${name}, ${locked ? 'locked' : `${won} of 3 stars`}">${icon[id]}${locked ? '' : stars(won, 'size-3')}${badge}</button>`;
          }).join('')}<button class="btn relative ${challenge ? 'c-toy' : ''}" data-go="daily" aria-pressed="${challenge}" aria-label="Daily challenge: ${today.twist.name}, ${BOARDS[today.board].name}${streak ? `. ${days(streak)} in a row` : ''}">${icon.daily}${streak ? `<i class="daily-streak">${streak}</i>` : ''}<span class="daily-tag">Daily</span><span class="daily-name">Daily challenge<br><span class="text-sm">${BOARDS[today.board].name}</span></span></button></div>
          <div class="menu-go">
            ${owned && peek ? `<button class="btn flex-1" disabled>${icon.lock}<span class="pt-0.5">Clear wave ${unlock} to open ${BOARDS[board].name}</span></button>`
              : saved ? `<button class="btn flex-1 c-coral" data-go="resume"><span class="text-xl leading-none">Continue<span class="block pt-0.5 text-sm">${saved.challenge ? 'Daily challenge, ' : `${BOARDS[saved.board].name}, ${saved.endless ? 'Endless ' : ''}`}wave ${saved.wave}</span></span></button>
              <button class="btn" data-go="anew">New battle</button>` : `${owned ? `<button class="btn flex-1 c-coral text-2xl" data-go="play"><span>Play<span class="play-board">${BOARDS[board].name}</span></span></button>`
              : `<button class="btn flex-1 c-sun text-xl" data-quiet data-go="unlock">Unlock ${icon.diamond}<span>${HERO_PRICES[this.shown]}</span></button>`}
            ${challenge ? `<button class="btn" data-go="ranking">${icon.trophy}<span class="text-left text-sm leading-tight">Best<br>today</span></button>` : p.endlessUnlocked
              ? `<button class="btn c-mint" data-go="endless" ${owned && !peek ? '' : 'disabled'}>Endless</button>`
              : `<button class="btn" disabled title="Clear wave 10 to unlock">${icon.lock}<span class="text-left text-sm leading-tight">Endless<br>Clear wave 10</span></button>`}`}
          </div>
          <p class="menu-best text-sm">${challenge ? `Everyone gets the same battle, with no powerups. The first ${DAILY_PRIZE.waves} waves each pay ${DAILY_PRIZE.wave} extra diamonds, once a day. ${!streak ? `Every seventh day in a row pays ${STREAK_PRIZE.diamonds}.` : `${p.streak.last === day ? `You have played ${days(streak)} in a row` : `Play today to make it ${streak + 1} days in a row`}: every seventh pays ${STREAK_PRIZE.diamonds}.`} The next one starts in ${left(today.ends)}.`
            : p.highestWave ? `Your best run cleared wave ${p.highestWave}. ${p.highestWave >= BOARDS.sandpit.unlock ? `This board pays ${pay.wave} diamonds a wave and ${pay.boss} a boss.` : ''}` : 'Ten waves, two bosses, one crystal to protect.'}${challenge ? '' : ' <a class="whitespace-nowrap font-extrabold underline pointer-events-auto" href="/how-to-play">How to play</a>'}</p>
        </div>
      </div>`;
    this.measure();
  }
}
