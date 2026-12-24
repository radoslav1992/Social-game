import type { Engine } from '../game/Engine';
import { TOWERS, TOWER_ORDER, type TowerKind, type TowerTier } from '../game/config';
import { PADS } from '../game/Map';
import type { Tower } from '../game/Towers';
import { clamp } from '../game/util';
import { $, html, onPress, setText } from './dom';
import { icon } from './icons';

/** Radial build menu on empty pads, upgrade/sell card on towers. */
export class TowerMenu {
  readonly el = html('<div class="absolute inset-0"></div>');
  private engine: Engine;
  private thumbs: Record<TowerKind, string>;
  private pad = -1;
  private refresh: () => void = () => {};
  private lastGold = -1;

  constructor(engine: Engine, thumbs: Record<TowerKind, string>) {
    this.engine = engine;
    this.thumbs = thumbs;
    engine.events.on('padTap', (pad, tower) => (pad === this.pad ? this.close() : this.open(pad, tower)));
    engine.events.on('emptyTap', () => this.close());
    engine.events.on('resize', () => this.close());
  }
  setThumbs(thumbs: Record<TowerKind, string>): void { this.thumbs = thumbs; }
  get isOpen(): boolean { return this.pad >= 0; }

  close(): void {
    this.pad = -1;
    this.el.replaceChildren();
    this.engine.showRange(null);
  }
  update(): void {
    if (this.pad < 0 || this.engine.gold === this.lastGold) return;
    this.lastGold = this.engine.gold;
    this.refresh();
  }

  private open(pad: number, tower: Tower | null): void {
    this.close();
    this.pad = pad;
    this.lastGold = -1;
    this.engine.audio.play('click');
    if (tower) this.openTower(tower);
    else this.openBuild();
    this.update();
  }

  private openBuild(): void {
    const { engine, pad } = this;
    const at = engine.padScreen(pad);
    const R = 80;
    const x = clamp(at.x, R + 48, innerWidth - R - 48);
    const y = clamp(at.y, R + 58, innerHeight - R - 56);
    const spots = [[0, -1], [1, 0], [0, 1], [-1, 0]];
    const items = TOWER_ORDER.map((kind, i) => {
      const def = TOWERS[kind];
      const b = html<HTMLButtonElement>(`
        <button class="radial-item" data-quiet style="left:${x + spots[i][0] * R * 1.02}px;top:${y + spots[i][1] * R}px;animation-delay:${i * 25}ms" aria-label="Build ${def.name} for ${def.tiers[0].cost} gold. ${def.role}">
          <img src="${this.thumbs[kind]}" alt="" class="size-10 rounded-xl" draggable="false" />
          <span class="text-center text-[11px] font-bold leading-[1.05]">${def.name}</span>
          <span class="flex items-center gap-1 text-sm font-extrabold leading-none"><i class="size-4">${icon.gold}</i><b class="pt-0.5">${def.tiers[0].cost}</b></span>
        </button>`);
      const preview = (): void => engine.showRange(PADS[pad], def.tiers[0].range);
      b.addEventListener('pointerenter', preview);
      b.addEventListener('focus', preview);
      onPress(b, () => {
        if (engine.build(pad, kind)) this.close();
        else engine.audio.play('deny');
      });
      return b;
    });
    this.el.replaceChildren(...items);
    engine.showRange(PADS[pad], TOWERS.crossbow.tiers[0].range);
    this.refresh = () => items.forEach((b, i) => b.setAttribute('aria-disabled', String(engine.gold < TOWERS[TOWER_ORDER[i]].tiers[0].cost)));
  }

  private openTower(t: Tower): void {
    const { engine } = this;
    const def = TOWERS[t.kind];
    const W = 236;
    const at = engine.padScreen(t.pad);
    const card = html(`
      <div class="panel toast absolute p-3" style="width:${W}px">
        <div class="flex items-center gap-2.5">
          <img src="${this.thumbs[t.kind]}" alt="" class="size-12 rounded-xl border-2 border-ink" draggable="false" />
          <div><div class="pt-0.5 text-lg font-black leading-none">${def.name}</div><div class="text-sm font-semibold">Level ${t.tier + 1} of 3</div></div>
        </div>
        <dl class="my-2.5 grid grid-cols-[1fr_auto] gap-x-3 text-sm leading-snug">${statRows(t)}</dl>
        <div class="flex gap-2">
          ${t.next ? `<button class="btn flex-1 !bg-mint disabled:!bg-[#e4e9f2] !px-2" data-quiet data-up>${icon.up}<span class="flex items-center gap-1">Upgrade <b data-cost>${t.next.cost}</b></span></button>` : '<div class="flex-1 self-center text-sm font-bold">Fully upgraded</div>'}
          <button class="btn !px-2.5" data-quiet data-sell>Sell ${t.sellValue}</button>
        </div>
      </div>`);
    this.el.replaceChildren(card);
    const h = card.offsetHeight;
    const above = at.y - h - 70 > 60;
    card.style.left = `${clamp(at.x - W / 2, 10, innerWidth - W - 10)}px`;
    card.style.top = `${clamp(above ? at.y - h - 70 : at.y + 34, 10, innerHeight - h - 14)}px`;
    if (!above && at.y + 34 + h > innerHeight - 14) card.style.left = `${at.x > innerWidth / 2 ? at.x - W - 46 : at.x + 46}px`;
    engine.showRange(t, t.stats.range, t.next?.range ?? 0);
    const up = card.querySelector<HTMLButtonElement>('[data-up]');
    if (up) onPress(up, () => {
      if (up.disabled) return;
      if (!engine.upgrade(t)) { engine.audio.play('deny'); return; }
      this.open(t.pad, t);
    });
    onPress($(card, '[data-sell]'), () => { engine.sell(t); this.close(); });
    this.refresh = () => {
      if (!up || !t.next) return;
      const short = t.next.cost - engine.gold;
      up.disabled = short > 0;
      setText($(card, '[data-cost]'), String(t.next.cost));
    };
  }
}

function statRows(t: Tower): string {
  const beam = t.kind === 'tesla';
  const rows: [string, (s: TowerTier) => string][] = [
    [beam ? 'Damage per second' : 'Damage', (s) => String(s.damage)],
    ...(beam ? [['Targets', (s: TowerTier) => String(1 + s.chains)] as [string, (s: TowerTier) => string]] : [['Shots per second', (s: TowerTier) => s.rate.toFixed(1)] as [string, (s: TowerTier) => string]]),
    ...(t.kind === 'freeze' ? [['Slow', (s: TowerTier) => `${Math.round(s.slow * 100)}%`] as [string, (s: TowerTier) => string]] : []),
    ['Range', (s) => s.range.toFixed(1)],
  ];
  return rows.map(([name, f]) => {
    const [a, b] = [f(t.stats), t.next ? f(t.next) : ''];
    return `<dt>${name}</dt><dd class="text-right font-extrabold tabular-nums">${a}${b && b !== a ? ` <span class="rounded-md bg-sun px-1">${b}</span>` : ''}</dd>`;
  }).join('');
}
