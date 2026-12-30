import { TOWERS, type EnemyKind, type HeroId, type TowerKind } from '../game/config';
import { weekEnds } from '../game/daily';
import { FOILS, MISSIONS, MISSION_PRIZE, STICKERS, STICKER_ORDER, STICKER_PRIZES, done, missionsOf, stickerCount, type StickerId } from '../game/goals';
import { starCount } from '../game/levels';
import { EFFECT, STEPS, TRACK_ORDER, spent, type Bench, type TrackId } from '../game/workshop';
import { locale, t } from '../i18n';
import type { Session } from '../services/Session';
import type { Profile } from '../services/types';
import { html, Modal } from './dom';
import { icon } from './icons';
import { left } from './time';

export type GoalTab = 'missions' | 'stickers' | 'workshop';
const TABS: [GoalTab, string][] = [['missions', t('Missions')], ['stickers', t('Stickers')], ['workshop', t('Workshop')]];
const BENCH_NAMES: Record<Exclude<TrackId, TowerKind>, string> = { hero: 'Hero training', purse: 'Piggy bank', crystal: 'Crystal polish', scrap: 'Spare parts' };
const NEVER = ['', 'Paper sticker', 'Silver sticker', 'Gold sticker'];

export interface GoalArt { heroes: Record<HeroId, string>; towers(): Record<TowerKind, string>; bosses(): Partial<Record<EnemyKind, string>> }

/** Stars a player has won and not put to use. */
export const freeStars = ({ stars, workshop }: Profile): number => starCount(stars) - spent(workshop);
/** How many of them there are, if they are enough for anything still on offer. */
export function toSpend(p: Profile): number {
  const free = freeStars(p);
  return TRACK_ORDER.some((id) => usable(p, id) && (p.workshop[id] ?? 0) < STEPS && (p.workshop[id] ?? 0) < free) ? free : 0;
}
const usable = (p: Profile, id: TrackId): boolean => !(id in TOWERS) || p.towers.includes(id as TowerKind);

const bar = (part: number, whole: number, label: string): string =>
  `<span class="meter" role="img" aria-label="${label}"><i style="width:${Math.round((100 * part) / whole)}%"></i></span>`;

/** One sticker as it looks in the album. `foil` is 0 for one that is still missing. */
export function sticker(id: StickerId, foil: number, art: GoalArt, size = ''): string {
  const { art: a } = STICKERS[id];
  const picture = 'icon' in a ? `<span>${icon[a.icon]}</span>` : `<img src="${'hero' in a ? art.heroes[a.hero] : art.bosses()[a.enemy]}" alt="" draggable="false" />`;
  return `<i class="sticker foil-${foil} ${size}" role="img" aria-label="${t(NEVER[foil] || 'Not earned yet')}">${picture}</i>`;
}

/** What there is to work toward: three missions a week, the sticker album, and the workshop where stars are spent. */
export class Goals {
  readonly modal = new Modal(t('Goals'));
  private tab: GoalTab = 'missions';
  private session: Session;
  private art: GoalArt;
  private pane = html('<div role="tabpanel"></div>');

  constructor(session: Session, art: GoalArt) {
    this.session = session;
    this.art = art;
    this.modal.body.append(html(`<div class="mb-4 grid grid-cols-3 gap-2" role="tablist">${TABS.map(([id, name]) => `<button role="tab" class="btn !px-1.5 text-sm" data-tab="${id}">${name}</button>`).join('')}</div>`), this.pane);
    this.modal.body.addEventListener('click', (e) => this.click(e));
    session.onChange(() => { if (this.modal.el.open) this.render(); });
  }
  open(tab: GoalTab = this.tab): void {
    this.tab = tab;
    this.render();
    this.modal.open();
    this.modal.body.scrollTop = 0;
  }

  private click(e: MouseEvent): void {
    const b = (e.target as Element).closest<HTMLElement>('[data-tab],[data-step],[data-clear]');
    if (!b) return;
    if (b.dataset.tab) { this.open(b.dataset.tab as GoalTab); return; }
    const bench: Bench = { ...this.session.profile.workshop };
    if (b.dataset.step) {
      const id = b.dataset.id as TrackId;
      const step = (bench[id] ?? 0) + Number(b.dataset.step);
      if (step) bench[id] = step;
      else delete bench[id];
      this.session.setWorkshop(bench); // draws the pane again
      this.focus(id, b.dataset.step);
    } else this.session.setWorkshop({});
  }
  /** Keeps the keyboard where it was. A button that has just gone dead hands over to its neighbour. */
  private focus(id: TrackId, step: string): void {
    const pair = [...this.pane.querySelectorAll<HTMLButtonElement>(`[data-id=${id}]`)];
    (pair.find((x) => x.dataset.step === step && !x.disabled) ?? pair.find((x) => !x.disabled))?.focus({ preventScroll: true });
  }

  private render(): void {
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-tab]')) {
      const on = b.dataset.tab === this.tab;
      b.setAttribute('aria-selected', String(on));
      b.classList.toggle('c-toy', on);
    }
    const p = this.session.profile;
    this.pane.innerHTML = this.tab === 'missions' ? this.missions(p) : this.tab === 'stickers' ? this.stickers(p) : this.workshop(p);
  }

  private missions({ week, tally }: Profile): string {
    return `<p class="mb-3 leading-snug">${t('Three missions a week, each worth {0} diamonds. New ones come in {1}.', MISSION_PRIZE, left(weekEnds(week.n)))}</p>
      <ul class="grid gap-2.5">${missionsOf(week.n).map((id) => {
        const { text, target } = MISSIONS[id];
        const paid = week.paid.includes(id);
        const n = paid ? target : done(id, tally, week);
        return `<li class="card flex items-center gap-3 p-3 ${paid ? 'mission-done' : ''}"><div class="min-w-0 flex-1"><p class="mb-1.5 text-lg font-extrabold leading-tight">${t(text)}</p>${bar(n, target, t('{0} of {1}', n, target))}</div>
          <div class="w-16 shrink-0 text-center text-sm font-extrabold tabular-nums leading-tight">${paid ? `<i class="mx-auto mb-0.5 block size-7">${icon.check}</i>${t('Done')}` : `<span class="flex items-center justify-center gap-1"><i class="size-5">${icon.diamond}</i>${MISSION_PRIZE}</span>${n}/${target}`}</div></li>`;
      }).join('')}</ul>
      <p class="mt-3 text-sm leading-snug">${t('Any battle counts, the daily challenge too. Diamonds arrive as soon as a mission is done.')}</p>`;
  }

  private stickers(p: Profile): string {
    const has = stickerCount(p.stickers);
    return `<p class="mb-3 leading-snug">${t('{0} of {1} so far. Each sticker comes in paper, then silver, then gold, and pays {2}, {3} and {4} diamonds.', has, STICKER_ORDER.length * FOILS.length, ...STICKER_PRIZES)}</p>
      <ul class="album">${STICKER_ORDER.map((id) => {
        const { name, how, steps, count } = STICKERS[id];
        const foil = p.stickers[id] ?? 0;
        const next = steps[Math.min(foil, steps.length - 1)];
        const n = Math.min(next, count(p));
        return `<li>${sticker(id, foil, this.art)}<b>${t(name)}</b><small>${foil === steps.length ? t('All three collected') : n >= next ? t('Yours after the next wave you clear') : t(how(next), next.toLocaleString(locale))}</small>${foil === steps.length ? '' : `${bar(n, next, t('{0} of {1}', n, next))}<small class="tabular-nums">${n}/${next}</small>`}</li>`;
      }).join('')}</ul>`;
  }

  private workshop(p: Profile): string {
    const [all, free] = [starCount(p.stars), freeStars(p)];
    const { workshop: bench } = p;
    const thumbs = this.art.towers();
    const pictures: Record<Exclude<TrackId, TowerKind>, string> = { hero: `<img src="${this.art.heroes[p.hero]}" alt="" class="size-12 rounded-xl" draggable="false" />`, purse: icon.gold, crystal: icon.heart, scrap: icon.wrench };
    return `<div class="mb-3 flex items-center gap-3"><p class="flex-1 leading-snug">${t(all ? 'Every star you win on a board can be used here. Move them whenever you like.' : 'Win a battle to earn stars, then use them here to make your heroes and towers better.')} ${t('The daily challenge is played without them.')}</p>
        <div class="chip shrink-0" role="status" aria-label="${t('{0} of {1} stars free', free, all)}">${icon.star}<span>${free}</span></div></div>
      <ul class="grid gap-2 sm:grid-cols-2">${TRACK_ORDER.map((id) => {
        const step = bench[id] ?? 0;
        const own = usable(p, id);
        const name = t(id in TOWERS ? TOWERS[id as TowerKind].name : BENCH_NAMES[id as keyof typeof BENCH_NAMES]);
        const picture = id in TOWERS ? `<img src="${thumbs[id as TowerKind]}" alt="" class="size-12 rounded-xl" draggable="false" />` : pictures[id as keyof typeof pictures];
        const pips = Array.from({ length: STEPS }, (_, i) => `<i class="${i < step ? 'on' : ''}"></i>`).join('');
        return `<li class="card bench ${own ? '' : 'opacity-60'}"><span class="grid size-12 shrink-0 place-items-center">${picture}</span>
          <div class="min-w-0 flex-1"><b class="block leading-tight">${name}</b><small class="block leading-tight">${own ? t(...EFFECT[id](Math.max(1, step))) : t('In the store')}</small><span class="pips" role="img" aria-label="${t('{0} of {1}', step, STEPS)}">${pips}</span></div>
          ${own ? `<button class="btn" data-step="-1" data-id="${id}" ${step ? '' : 'disabled'} aria-label="${t('{0}: take a step back', name)}">${icon.minus}</button>
          <button class="btn c-sun" data-step="1" data-id="${id}" ${step < STEPS && free > step ? '' : 'disabled'} aria-label="${step < STEPS ? t(step ? '{0}: next step for {1} stars, {2}' : '{0}: next step for {1} star, {2}', name, step + 1, t(...EFFECT[id](step + 1)).toLowerCase()) : t('{0}: finished', name)}">${step < STEPS ? `${step + 1}<i class="star size-4">${icon.star}</i>` : icon.check}</button>` : `<i class="size-7">${icon.lock}</i>`}</li>`;
      }).join('')}</ul>
      ${spent(bench) ? `<button class="btn mt-3 w-full" data-clear>${t('Take all stars back')}</button>` : ''}`;
  }
}
