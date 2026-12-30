import { BOARDS, BOARD_ORDER, type BoardId } from '../game/boards';
import { HEROES, HERO_ORDER, type HeroId } from '../game/config';
import { DAILY_PRIZE, STREAK_PRIZE, standing, type Twist } from '../game/daily';
import { missionsOf } from '../game/goals';
import { LEVELS, LEVEL_ORDER, isOpen, payAt, stage, type Level, type Stars } from '../game/levels';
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
        <button class="btn relative !min-h-[42px] !px-2.5 !py-0" data-go="goals" aria-label="Goals${spare ? `, ${spare} ${spare === 1 ? 'star' : 'stars'} to use` : ''}">${icon.goals}<span class="menu-goals pt-0.5">Goals</span>${spare ? `<span class="menu-badge"><i class="star">${icon.star}</i>${spare}</span>` : ''}</button>
        ${PORTAL ? '' : `<button class="btn min-w-[42px] !min-h-[42px] !px-3 !py-0" data-go="account" aria-label="Account: ${esc(user.name)}">${icon.user}<span class="menu-name max-w-28 truncate pt-0.5">${esc(user.name)}</span></button>
        <button class="btn !min-h-[42px] !px-2.5 !py-0" data-go="ranking" aria-label="This week's leaderboard">${icon.trophy}</button>`}
        <button class="btn !min-h-[42px] !px-3 !py-0" data-go="diamonds" aria-label="${p.diamonds} diamonds. Get more">${icon.diamond}<span class="pt-0.5 tabular-nums">${p.diamonds}</span></button>
        <button class="btn !min-h-[42px] c-sun !px-3 !py-0" data-go="shop" aria-label="Store">${icon.shop}<span class="menu-store pt-0.5">Store</span></button>
      </div>
      <div class="menu-main">
        <h1 class="title" aria-label="Toybox Bastion">${TITLE}</h1>
        <div class="menu-card panel ${levels ? 'has-levels' : ''}">
          <div class="menu-heroes" role="group" aria-label="Choose a hero">${HERO_ORDER.map((id) => {
            const has = p.heroes.includes(id);
            return `<button class="btn relative !p-1 ${id === this.shown ? 'c-toy' : ''}" data-go="hero" data-id="${id}" aria-pressed="${id === this.shown}" aria-label="${HEROES[id].name}${has ? '' : ', locked'}">
              <img src="${this.art[id]}" alt="" class="menu-face rounded-xl" draggable="false" />${has ? '' : `<i class="absolute -right-2 -top-2 size-7">${icon.lock}</i>`}</button>`;
          }).join('')}</div>
          <p class="menu-blurb"><b class="block text-xl font-black">${this.told ? `${today.twist.name} <span class="daily-prize" aria-label="Up to ${DAILY_PRIZE.wave * DAILY_PRIZE.waves} extra diamonds">${icon.diamond}+${DAILY_PRIZE.wave * DAILY_PRIZE.waves}</span>` : hero.name}</b>${this.told ? today.twist.line : hero.blurb}</p>
          <div class="menu-boards" role="group" aria-label="Choose a board">${BOARD_ORDER.map((id) => {
            const { name } = BOARDS[id];
            const locked = p.highestWave < BOARDS[id].unlock;
            const won = best(p.stars, id);
            const show = id === board && !challenge ? { level, stars: p.stars[stage(id, level)] ?? 0 } : won;
            const badge = locked ? `<i class="absolute -right-2 -top-2 size-6">${icon.lock}</i>` : '';
            return id === board && !challenge
              ? `<button class="btn c-toy relative" data-go="board" data-board="${id}" aria-pressed="true">${icon[id]}<span class="text-left leading-tight"><span class="board-name">${name}<br></span>${locked ? '<span class="text-sm">Locked</span>' : stars(show.stars, 'size-4', show.level)}</span></button>`
              : `<button class="btn relative" data-go="board" data-board="${id}" aria-pressed="false" aria-label="${name}, ${locked ? 'locked' : `${won.stars} of 3 stars${won.level > 1 ? ` on ${LEVELS[won.level].name}` : ''}`}">${icon[id]}${locked ? '' : stars(won.stars, 'size-3', won.level)}${badge}</button>`;
          }).join('')}<button class="btn relative ${challenge ? 'c-toy' : ''}" data-go="daily" aria-pressed="${challenge}" aria-label="Daily challenge: ${today.twist.name}, ${BOARDS[today.board].name}${streak ? `. ${days(streak)} in a row` : ''}">${icon.daily}${streak ? `<i class="daily-streak">${streak}</i>` : ''}<span class="daily-tag">Daily</span><span class="daily-name">Daily challenge<br><span class="text-sm">${BOARDS[today.board].name}</span></span></button></div>
          ${levels ? `<div class="menu-levels" role="group" aria-label="Choose a level">${LEVEL_ORDER.map((l) => {
            const open = isOpen(p.stars, board, l);
            return `<button class="btn ${l === level ? 'c-toy' : ''}" data-go="level" data-level="${l}" aria-pressed="${l === level}" ${open ? '' : `disabled title="Win on ${LEVELS[(l - 1) as Level].name} first"`}>${LEVELS[l].name}${open ? stars(p.stars[stage(board, l)] ?? 0, '', l) : `<i>${icon.lock}</i>`}</button>`;
          }).join('')}</div>` : ''}
          <div class="menu-go">
            ${owned && peek ? `<button class="btn flex-1" disabled>${icon.lock}<span class="pt-0.5">Clear wave ${unlock} to open ${BOARDS[board].name}</span></button>`
              : saved ? `<button class="btn flex-1 c-coral" data-go="resume"><span class="text-xl leading-none">Continue<span class="block pt-0.5 text-sm">${saved.challenge ? 'Daily challenge, ' : `${BOARDS[saved.board].name}, ${saved.level > 1 ? `${LEVELS[saved.level].name}, ` : ''}${saved.endless ? 'Endless ' : ''}`}wave ${saved.wave}</span></span></button>
              <button class="btn" data-go="anew">New battle</button>` : `${owned ? `<button class="btn flex-1 c-coral text-2xl" data-go="play"><span>Play<span class="play-board">${BOARDS[board].name}${level > 1 ? `, ${LEVELS[level].name}` : ''}</span></span></button>`
              : `<button class="btn flex-1 c-sun text-xl" data-quiet data-go="unlock">Unlock ${icon.diamond}<span>${HERO_PRICES[this.shown]}</span></button>`}
            ${challenge ? PORTAL ? '' : `<button class="btn" data-go="ranking">${icon.trophy}<span class="text-left text-sm leading-tight">Best<br>today</span></button>` : p.endlessUnlocked
              ? `<button class="btn c-mint" data-go="endless" ${owned && !peek ? '' : 'disabled'}>Endless</button>`
              : `<button class="btn" disabled title="Clear wave 10 to unlock">${icon.lock}<span class="text-left text-sm leading-tight">Endless<br>Clear wave 10</span></button>`}`}
          </div>
          <p class="menu-best text-sm">${challenge ? `Same battle for everyone, no powerups. The first ${DAILY_PRIZE.waves} waves pay ${DAILY_PRIZE.wave} extra diamonds each. ${!streak ? `Every seventh day in a row pays ${STREAK_PRIZE.diamonds}.` : p.streak.last === day ? `That is ${days(streak)} in a row: every seventh pays ${STREAK_PRIZE.diamonds}.` : `Today makes it ${streak + 1} days in a row: every seventh pays ${STREAK_PRIZE.diamonds}.`} Next one in ${left(today.ends)}.`
            : level > 1 ? `${LEVELS[level].line} Pays ${pay.wave} diamonds a wave and ${pay.boss} a boss.`
            : p.highestWave ? `Missions this week: ${p.week.paid.length} of ${missions.length} done. ${p.highestWave >= BOARDS.sandpit.unlock ? `This board pays ${pay.wave} diamonds a wave and ${pay.boss} a boss.` : ''}` : 'Ten waves, two bosses, one crystal to protect.'}${challenge || PORTAL ? '' : ' <a class="whitespace-nowrap font-extrabold underline pointer-events-auto" href="/how-to-play">How to play</a>'}</p>
        </div>
      </div>`;
    this.measure();
  }
}
