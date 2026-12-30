import { BOARDS, BOARD_ORDER, type BoardId } from '../game/boards';
import { HEROES, HERO_ORDER, type HeroId } from '../game/config';
import { DAILY_PRIZE, STREAK_PRIZE, standing, type Twist } from '../game/daily';
import { missionsOf } from '../game/goals';
import { LEVELS, LEVEL_ORDER, isOpen, payAt, stage, type Level, type Stars } from '../game/levels';
import { home, other, t, tn } from '../i18n';
import { PORTAL } from '../services/portal';
import type { Session } from '../services/Session';
import { HERO_PRICES } from '../services/catalog';
import { $, esc, html } from './dom';
import { toSpend } from './Goals';
import { icon } from './icons';
import { stars } from './stars';
import { left } from './time';

export interface MenuActions {
  play(endless: boolean, challenge: boolean): void;
  /** The daily challenge, and when it ends. */
  today(): { board: BoardId; twist: Twist; ends: number };
  /** The battle this player left part way through, if any. */
  saved(): { board: BoardId; level: Level; wave: number; endless: boolean; challenge: boolean } | null;
  resume(): void;
  preview(id: HeroId): void;
  /** The board in play. Falls back to the first one if the saved pick is locked for this player. */
  board(): BoardId;
  pickBoard(id: BoardId): void;
  /** The level to play at: their pick, or the highest open on this board if that is lower. */
  level(board: BoardId): Level;
  pickLevel(level: Level): void;
  /** Shows a board without picking it. */
  showBoard(id: BoardId): void;
  /** Reports the strip left free for the hero on upright screens, as fractions of the height. */
  hole(top: number, bottom: number): void;
  unlock(id: HeroId): void;
  shop(): void;
  diamonds(): void;
  account(): void;
  ranking(): void;
  goals(): void;
}

/** The highest level they have won on a board, and with how many stars. */
export function best(won: Stars, board: BoardId): { level: Level; stars: number } {
  const level = [...LEVEL_ORDER].reverse().find((l) => won[stage(board, l)]) ?? 1;
  return { level, stars: won[stage(board, level)] ?? 0 };
}

const days = (n: number): string => tn(n, '{0} day', '{0} days');

const PAINTS = ['#e2513f', '#f4b52e', '#3b7fd6', '#58a85c'];
/** Its two lines, letter by letter. */
const TITLE = t('Toybox / Bastion').split(' / ').map((line, w) => [...line].map((l, i) =>
  l === ' ' ? l : `<i data-l="${l}" style="--c:${PAINTS[(i + w * 2) % 4]};--r:${((i * 37 + w * 11) % 9) - 4}deg" aria-hidden="true">${l}</i>`).join('')).join(' <br>');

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
      case 'goals': this.actions.goals(); break;
      case 'level':
        this.actions.pickLevel(Number(b.dataset.level) as Level);
        this.render();
        $(this.el, `[data-level="${b.dataset.level}"]`).focus({ preventScroll: true });
        break;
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
    const name = user.isGuest ? t('Guest') : esc(user.name);
    const hero = HEROES[this.shown];
    const owned = p.heroes.includes(this.shown);
    const { board, peek, challenge } = this;
    const today = this.actions.today();
    const day = this.session.today;
    const streak = standing(p.streak, day);
    const saved = owned && !peek && !challenge && !this.anew ? this.actions.saved() : null;
    const { unlock } = BOARDS[board];
    // The harder levels stay out of sight until this board has been won once.
    const levels = owned && !peek && !challenge && !saved && isOpen(p.stars, board, 2);
    const level = challenge ? 1 : this.actions.level(board);
    const pay = payAt(BOARDS[board].pay, level);
    const spare = toSpend(p);
    const missions = missionsOf(p.week.n);
    this.el.innerHTML = `
      <div class="menu-top absolute inset-x-0 top-0 flex items-center justify-end gap-2 p-3">
        <button class="btn relative !min-h-[42px] !px-2.5 !py-0" data-go="goals" aria-label="${t('Goals')}${spare ? `, ${tn(spare, '{0} star to use', '{0} stars to use')}` : ''}">${icon.goals}<span class="menu-goals pt-0.5">${t('Goals')}</span>${spare ? `<span class="menu-badge"><i class="star">${icon.star}</i>${spare}</span>` : ''}</button>
        ${PORTAL ? '' : `<button class="btn min-w-[42px] !min-h-[42px] !px-3 !py-0" data-go="account" aria-label="${t('Account: {0}', name)}">${icon.user}<span class="menu-name max-w-28 truncate pt-0.5">${name}</span></button>
        <button class="btn !min-h-[42px] !px-2.5 !py-0" data-go="ranking" aria-label="${t('This week’s leaderboard')}">${icon.trophy}</button>`}
        <button class="btn !min-h-[42px] !px-3 !py-0" data-go="diamonds" aria-label="${t('{0} diamonds. Get more', p.diamonds)}">${icon.diamond}<span class="pt-0.5 tabular-nums">${p.diamonds}</span></button>
        <button class="btn !min-h-[42px] c-sun !px-3 !py-0" data-go="shop" aria-label="${t('Store')}">${icon.shop}<span class="menu-store pt-0.5">${t('Store')}</span></button>
      </div>
      <div class="menu-main">
        <h1 class="title" aria-label="${t('Toybox Bastion')}">${TITLE}</h1>
        <div class="menu-card panel ${levels ? 'has-levels' : ''}">
          <div class="menu-heroes" role="group" aria-label="${t('Choose a hero')}">${HERO_ORDER.map((id) => {
            const has = p.heroes.includes(id);
            return `<button class="btn relative !p-1 ${id === this.shown ? 'c-toy' : ''}" data-go="hero" data-id="${id}" aria-pressed="${id === this.shown}" aria-label="${has ? t(HEROES[id].name) : t('{0}, locked', t(HEROES[id].name))}">
              <img src="${this.art[id]}" alt="" class="menu-face rounded-xl" draggable="false" />${has ? '' : `<i class="absolute -right-2 -top-2 size-7">${icon.lock}</i>`}</button>`;
          }).join('')}</div>
          <p class="menu-blurb"><b class="block text-xl font-black">${this.told ? `${t(today.twist.name)} <span class="daily-prize" aria-label="${t('Up to {0} extra diamonds', DAILY_PRIZE.wave * DAILY_PRIZE.waves)}">${icon.diamond}+${DAILY_PRIZE.wave * DAILY_PRIZE.waves}</span>` : t(hero.name)}</b>${t(this.told ? today.twist.line : hero.blurb)}</p>
          <div class="menu-boards" role="group" aria-label="${t('Choose a board')}">${BOARD_ORDER.map((id) => {
            const name = t(BOARDS[id].name);
            const locked = p.highestWave < BOARDS[id].unlock;
            const won = best(p.stars, id);
            const show = id === board && !challenge ? { level, stars: p.stars[stage(id, level)] ?? 0 } : won;
            const badge = locked ? `<i class="absolute -right-2 -top-2 size-6">${icon.lock}</i>` : '';
            return id === board && !challenge
              ? `<button class="btn c-toy relative" data-go="board" data-board="${id}" aria-pressed="true">${icon[id]}<span class="text-left leading-tight"><span class="board-name">${name}<br></span>${locked ? `<span class="text-sm">${t('Locked')}</span>` : stars(show.stars, 'size-4', show.level)}</span></button>`
              : `<button class="btn relative" data-go="board" data-board="${id}" aria-pressed="false" aria-label="${locked ? t('{0}, locked', name) : `${name}, ${won.level > 1 ? t('{0} of 3 stars on {1}', won.stars, t(LEVELS[won.level].name)) : t('{0} of 3 stars', won.stars)}`}">${icon[id]}${locked ? '' : stars(won.stars, 'size-3', won.level)}${badge}</button>`;
          }).join('')}<button class="btn relative ${challenge ? 'c-toy' : ''}" data-go="daily" aria-pressed="${challenge}" aria-label="${t('Daily challenge: {0}, {1}', t(today.twist.name), t(BOARDS[today.board].name))}${streak ? `. ${t('{0} in a row', days(streak))}` : ''}">${icon.daily}${streak ? `<i class="daily-streak">${streak}</i>` : ''}<span class="daily-tag">${t('Daily')}</span><span class="daily-name">${t('Daily challenge')}<br><span class="text-sm">${t(BOARDS[today.board].name)}</span></span></button></div>
          ${levels ? `<div class="menu-levels" role="group" aria-label="${t('Choose a level')}">${LEVEL_ORDER.map((l) => {
            const open = isOpen(p.stars, board, l);
            return `<button class="btn ${l === level ? 'c-toy' : ''}" data-go="level" data-level="${l}" aria-pressed="${l === level}" ${open ? '' : `disabled title="${t('Win on {0} first', t(LEVELS[(l - 1) as Level].name))}"`}>${t(LEVELS[l].name)}${open ? stars(p.stars[stage(board, l)] ?? 0, '', l) : `<i>${icon.lock}</i>`}</button>`;
          }).join('')}</div>` : ''}
          <div class="menu-go">
            ${owned && peek ? `<button class="btn flex-1" disabled>${icon.lock}<span class="pt-0.5">${t('Clear wave {0} to open {1}', unlock, t(BOARDS[board].name))}</span></button>`
              : saved ? `<button class="btn flex-1 c-coral" data-go="resume"><span class="text-xl leading-none">${t('Continue')}<span class="block pt-0.5 text-sm">${saved.challenge ? t('Daily challenge') : t(BOARDS[saved.board].name)}, ${!saved.challenge && saved.level > 1 ? `${t(LEVELS[saved.level].name)}, ` : ''}${t(!saved.challenge && saved.endless ? 'Endless wave {0}' : 'wave {0}', saved.wave)}</span></span></button>
              <button class="btn" data-go="anew">${t('New battle')}</button>` : `${owned ? `<button class="btn flex-1 c-coral text-2xl" data-go="play"><span>${t('Play')}<span class="play-board">${t(BOARDS[board].name)}${level > 1 ? `, ${t(LEVELS[level].name)}` : ''}</span></span></button>`
              : `<button class="btn flex-1 c-sun text-xl" data-quiet data-go="unlock">${t('Unlock')} ${icon.diamond}<span>${HERO_PRICES[this.shown]}</span></button>`}
            ${challenge ? PORTAL ? '' : `<button class="btn" data-go="ranking">${icon.trophy}<span class="text-left text-sm leading-tight">${t('Best<br>today')}</span></button>` : p.endlessUnlocked
              ? `<button class="btn c-mint" data-go="endless" ${owned && !peek ? '' : 'disabled'}>${t('Endless')}</button>`
              : `<button class="btn" disabled title="${t('Clear wave 10 to unlock')}">${icon.lock}<span class="text-left text-sm leading-tight">${t('Endless<br>Clear wave 10')}</span></button>`}`}
          </div>
          <p class="menu-best text-sm">${challenge ? `${t('Same battle for everyone, no powerups. The first {0} waves pay {1} extra diamonds each.', DAILY_PRIZE.waves, DAILY_PRIZE.wave)} ${!streak ? t('Every seventh day in a row pays {0}.', STREAK_PRIZE.diamonds) : p.streak.last === day ? t('That is {0} in a row: every seventh pays {1}.', days(streak), STREAK_PRIZE.diamonds) : t('Today makes it {0} days in a row: every seventh pays {1}.', streak + 1, STREAK_PRIZE.diamonds)} ${t('Next one in {0}.', left(today.ends))}`
            : level > 1 ? `${t(LEVELS[level].line)} ${t('Pays {0} diamonds a wave and {1} a boss.', pay.wave, pay.boss)}`
            : p.highestWave ? `${t('Missions this week: {0} of {1} done.', p.week.paid.length, missions.length)} ${p.highestWave >= BOARDS.sandpit.unlock ? t('This board pays {0} diamonds a wave and {1} a boss.', pay.wave, pay.boss) : ''}` : t('Ten waves, two bosses, one crystal to protect.')}${challenge || PORTAL ? '' : ` <a class="whitespace-nowrap font-extrabold underline pointer-events-auto" href="${home}how-to-play">${t('How to play')}</a> <a class="ml-1 whitespace-nowrap font-extrabold underline pointer-events-auto" href="${other.href}" lang="${other.lang}" hreflang="${other.lang}">${other.name}</a>`}</p>
        </div>
      </div>`;
    this.measure();
  }
}
