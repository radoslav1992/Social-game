import { BOARDS, BOARD_ORDER, type BoardId } from '../game/boards';
import { nickname as called, t, tn } from '../i18n';
import { randomNickname } from '../services/nicknames';
import type { Session } from '../services/Session';
import type { Leaderboard } from '../services/types';
import { $, esc, html, Modal } from './dom';
import { icon } from './icons';
import { left } from './time';

const waves = (n: number): string => tn(n, '{0} wave', '{0} waves');

type List = BoardId | 'daily';

/** This week's leaderboard for each board, and today's for the daily challenge. Anyone can read it; only players who pick a name are on it. */
export class Ranking {
  readonly modal = new Modal(t('Leaderboard'));
  private session: Session;
  private board: List = 'garden';
  private data: Leaderboard | null = null;
  private problem = '';
  /** The name on offer, while the player is choosing one. */
  private offer: string | null = null;
  private busy = false;
  /** Tells a late reply for one board from the reply for the board now on show. */
  private asked = 0;
  private pane = html('<div></div>');

  constructor(session: Session) {
    this.session = session;
    this.modal.el.style.width = 'min(94vw, 460px)';
    this.modal.body.append(
      html(`<div class="mb-3 grid grid-cols-2 gap-2" role="tablist">${BOARD_ORDER.map((id) => `<button role="tab" class="btn !justify-start !px-2.5" data-tab="${id}">${icon[id]}<span class="pt-0.5">${t(BOARDS[id].name)}</span></button>`).join('')}
        <button role="tab" class="btn !justify-start !px-2.5" data-tab="daily">${icon.daily}<span class="pt-0.5">${t('Daily')}</span></button></div>`),
      this.pane,
    );
    this.modal.body.addEventListener('click', (e) => this.click(e));
  }
  open(board: List): void {
    this.offer = null;
    this.load(board);
    this.modal.open();
  }

  private load(board: List): void {
    const turn = ++this.asked;
    if (board !== this.board) this.data = null;
    this.board = board;
    this.problem = '';
    this.render();
    this.session.leaderboard(board).then((data) => { if (turn === this.asked) this.data = data; }, (e: Error) => { if (turn === this.asked) this.problem = e.message; })
      .finally(() => { if (turn === this.asked) this.render(); });
  }
  private click(e: MouseEvent): void {
    const b = (e.target as Element).closest<HTMLElement>('[data-tab],[data-do]');
    if (!b || this.busy) return;
    if (b.dataset.tab) { this.load(b.dataset.tab as List); return; }
    switch (b.dataset.do) {
      case 'again': this.load(this.board); break;
      case 'offer': this.offer = randomNickname(); this.problem = ''; this.render(); this.modal.body.scrollTop = 0; $(this.pane, '[data-do=join]').focus({ preventScroll: true }); break;
      case 'cancel': this.offer = null; this.problem = ''; this.render(); break;
      case 'join': void this.name(this.offer); break;
      case 'leave': void this.name(null); break;
    }
  }
  private async name(name: string | null): Promise<void> {
    this.busy = true;
    this.render();
    try {
      await this.session.setNickname(name);
      this.busy = false;
      this.offer = null;
      this.load(this.board);
    } catch (e) {
      this.busy = false;
      this.problem = (e as Error).message;
      this.render();
    }
  }

  private render(): void {
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-tab]')) {
      const on = b.dataset.tab === this.board;
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('c-toy', on);
    }
    const { data } = this;
    const day = this.board === 'daily';
    this.pane.innerHTML = `
      <p class="mb-3 text-sm leading-snug">${t(day ? 'Today’s best, by waves cleared.' : 'This week’s best, by waves cleared in one battle.')}${data ? ` ${t(day ? 'A new challenge starts in {0}.' : 'A new week starts in {0}.', left(data.ends))}` : ''}</p>
      ${this.problem ? `<p role="alert" class="mb-3 text-sm font-extrabold text-[#b3261e]">${esc(this.problem)}</p>` : ''}
      ${data ? this.me(data) + this.list(data) : this.problem ? `<button class="btn w-full" data-do="again">${t('Try again')}</button>` : `<p class="card p-4 text-center">${t('Loading…')}</p>`}`;
  }
  private list({ top, you }: Leaderboard): string {
    if (!top.length) return `<p class="card p-4 text-center leading-snug">${t(this.board === 'daily' ? 'Nobody is on this list yet today.' : 'Nobody is on this list yet this week.')}</p>`;
    const row = (rank: number, name: string, wave: number, mine: boolean): string =>
      `<li class="flex items-center gap-3 rounded-xl px-3 pt-2 pb-1.5 ${mine ? 'bg-sun font-extrabold' : ''}"><span class="w-7 text-right font-extrabold tabular-nums">${rank}</span>
        <span class="min-w-0 flex-1 truncate">${esc(called(name))}${mine ? ` ${t('(you)')}` : ''}</span><span class="tabular-nums">${waves(wave)}</span></li>`;
    const { nickname } = this.session.profile;
    const below = you && nickname && !top.some((r) => r.you) ? row(you.rank, nickname, you.wave, true) : '';
    return `<ol class="card grid p-1.5">${top.map((r, i) => row(i + 1, r.name, r.wave, r.you)).join('')}${below}</ol>`;
  }
  /** The player's own part, above the list so nobody has to scroll for it: joining, changing name or leaving. */
  private me({ you }: Leaderboard): string {
    const { nickname } = this.session.profile;
    const off = this.busy ? 'disabled' : '';
    if (this.offer !== null) {
      return `<div class="mb-3 card p-3 text-center"><p class="text-sm">${t('Everyone will see you as')}</p><p class="mb-3 text-2xl font-black" aria-live="polite">${called(this.offer)}</p>
        <div class="grid grid-cols-2 gap-2"><button class="btn !px-2" data-do="offer" ${off}>${t('Another name')}</button><button class="btn c-mint !px-2" data-do="join" ${off}>${t('Use this name')}</button>
        <button class="btn col-span-2" data-do="cancel" ${off}>${t('Cancel')}</button></div></div>`;
    }
    if (nickname) {
      return `<p class="mb-2 leading-snug">${you ? t('You are number {0} with {1}.', you.rank, waves(you.wave)) : t(this.board === 'daily' ? 'You are {0}. Clear a wave in the challenge to get on the list.' : 'You are {0}. Clear a wave on this board to get on the list.', called(nickname))}</p>
        <div class="mb-3 grid grid-cols-2 gap-2"><button class="btn !px-2" data-do="offer" ${off}>${t('Change name')}</button><button class="btn !px-2" data-do="leave" ${off}>${t('Leave the list')}</button></div>`;
    }
    return `<div class="mb-3 card p-3"><p class="mb-3 text-sm leading-snug">${you ? t('You cleared {0}, which would put you at number {1}.', waves(you.wave), you.rank) : t('You are not on the list.')} ${t('Pick a made-up name to join. Your player name and email are never shown.')}</p>
      <button class="btn w-full c-mint" data-do="offer" ${off}>${t('Pick a name')}</button></div>`;
  }
}
