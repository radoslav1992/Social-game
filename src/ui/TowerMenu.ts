import type { Engine } from '../game/Engine';
import { AIMS, TOWERS, TOWER_ORDER, type Aim, type TowerKind, type TowerTier } from '../game/config';
import type { Tower } from '../game/Towers';
import { clamp } from '../game/util';
import { decimal, lang, t } from '../i18n';
import { $, html, onPress, setText } from './dom';
import { icon } from './icons';

/** How each way of aiming reads on the tower's card. */
const AIM_NAMES: Record<Aim, string> = { first: t('First in line'), last: t('Last in line'), tough: t('Strongest'), near: t('Nearest') };

/** Clockwise from the top, with the pad in the middle. */
const SQUARE = [[0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1]];

/** Build menu around empty pads, upgrade/sell card on towers. */
export class TowerMenu {
  readonly el = html('<div class="absolute inset-0"></div>');
  private engine: Engine;
  private thumbs: Record<TowerKind, string>;
  private owned: () => TowerKind[];
  /** The pad it is open on, or -1. */
  pad = -1;
  private refresh: () => void = () => {};
  private lastGold = -1;

  constructor(engine: Engine, thumbs: Record<TowerKind, string>, owned: () => TowerKind[]) {
    this.engine = engine;
    this.owned = owned;
    this.thumbs = thumbs;
    engine.events.on('padTap', (pad, tower) => (pad === this.pad ? this.close() : this.open(pad, tower)));
    engine.events.on('emptyTap', () => this.close());
    engine.events.on('resize', () => this.close());
  }
  setThumbs(thumbs: Record<TowerKind, string>): void { this.thumbs = thumbs; }
  get isOpen(): boolean { return this.pad >= 0; }
  /** The towers this player can build. */
  private get kinds(): TowerKind[] { return TOWER_ORDER.filter((k) => this.owned().includes(k)); }
  /** Where each button sits around the pad. Eight no longer fit a ring on a narrow phone, so they make a square. */
  private get places(): [x: number, y: number][] {
    const n = this.kinds.length;
    if (n > 7) return SQUARE.map(([x, y]) => [x * 87, y * 92]);
    const r = [80, 90, 98, 112][n - 4] ?? 80;
    return Array.from({ length: n }, (_, i) => [Math.sin((i / n) * Math.PI * 2) * r * 1.02, -Math.cos((i / n) * Math.PI * 2) * r]);
  }
  /** Half the space the open menu takes up. */
  get reach(): number { return Math.max(...this.places.map(([x]) => x)) + 46; }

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
    const { kinds, places } = this;
    const [wide, tall] = [Math.max(...places.map(([px]) => px)) + 44, Math.max(...places.map(([, py]) => -py)) + 56];
    const x = clamp(at.x, wide, innerWidth - wide);
    const y = clamp(at.y, Math.min(tall + 52, innerHeight / 2), innerHeight - tall); // leaves the gold in view above it
    const items = kinds.map((kind, i) => {
      const def = TOWERS[kind];
      const b = html<HTMLButtonElement>(`
        <button class="radial-item" data-quiet style="left:${x + places[i][0]}px;top:${y + places[i][1]}px;animation-delay:${i * 25}ms" aria-label="${t('Build {0} for {1} gold. {2}', t(def.name), def.tiers[0].cost, t(def.role))}">
          <img src="${this.thumbs[kind]}" alt="" class="size-10 rounded-xl" draggable="false" />
          <span class="text-center text-[11px] font-bold leading-[1.05]">${t(def.name)}</span>
          <span class="flex items-center gap-1 text-sm font-extrabold leading-none"><i class="size-4">${icon.gold}</i><b class="pt-0.5">${def.tiers[0].cost}</b></span>
        </button>`);
      const preview = (): void => engine.showRange(engine.map.pads[pad], engine.towers.tuned(kind, 0).range);
      b.addEventListener('pointerenter', preview);
      b.addEventListener('focus', preview);
      onPress(b, () => {
        if (engine.build(pad, kind)) this.close();
        else engine.audio.play('deny');
      });
      return b;
    });
    this.el.replaceChildren(...items);
    engine.showRange(engine.map.pads[pad], engine.towers.tuned('crossbow', 0).range);
    this.refresh = () => items.forEach((b, i) => b.setAttribute('aria-disabled', String(engine.gold < TOWERS[kinds[i]].tiers[0].cost)));
  }

  private openTower(tower: Tower): void {
    const { engine } = this;
    const def = TOWERS[tower.kind];
    const W = lang === 'bg' ? 270 : 236; // its words are longer
    const at = engine.padScreen(tower.pad);
    const card = html(`
      <div class="panel toast absolute p-3" style="width:${W}px">
        <div class="flex items-center gap-2.5">
          <img src="${this.thumbs[tower.kind]}" alt="" class="size-12 rounded-xl" draggable="false" />
          <div><div class="pt-0.5 text-lg font-black leading-none">${t(def.name)}</div><div class="text-sm font-semibold">${t('Level {0} of 3', tower.tier + 1)}</div></div>
        </div>
        <dl class="my-2.5 grid grid-cols-[1fr_auto] gap-x-3 text-sm leading-snug">${statRows(tower)}</dl>
        ${tower.kind === 'music' ? '' : `<button class="btn mb-2.5 w-full !justify-start !px-2.5" data-quiet data-aim><i class="size-6">${icon.aim}</i><span class="flex-1 pt-0.5 text-left text-sm">${t('Aims at')}</span><span class="pt-0.5 text-sm" data-aimed aria-live="polite">${AIM_NAMES[tower.aim]}</span></button>`}
        <div class="flex gap-2">
          ${tower.next ? `<button class="btn flex-1 c-mint !px-2" data-quiet data-up>${icon.up}<span class="flex items-center gap-1">${t('Upgrade')} <b data-cost>${tower.next.cost}</b></span></button>` : `<div class="flex-1 self-center text-sm font-bold">${t('Fully upgraded')}</div>`}
          <button class="btn !px-2.5" data-quiet data-sell>${t('Sell {0}', tower.sellValue)}</button>
        </div>
      </div>`);
    this.el.replaceChildren(card);
    const h = card.offsetHeight;
    const above = at.y - h - 70 > 60;
    card.style.left = `${clamp(at.x - W / 2, 10, innerWidth - W - 10)}px`;
    card.style.top = `${clamp(above ? at.y - h - 70 : at.y + 34, 10, innerHeight - h - 14)}px`;
    if (!above && at.y + 34 + h > innerHeight - 14) card.style.left = `${at.x > innerWidth / 2 ? at.x - W - 46 : at.x + 46}px`;
    engine.showRange(tower, tower.stats.range, tower.next?.range ?? 0);
    const up = card.querySelector<HTMLButtonElement>('[data-up]');
    if (up) onPress(up, () => {
      if (up.disabled) return;
      if (!engine.upgrade(tower)) { engine.audio.play('deny'); return; }
      this.open(tower.pad, tower);
    });
    const aim = card.querySelector<HTMLButtonElement>('[data-aim]');
    if (aim) onPress(aim, () => {
      tower.aim = AIMS[(AIMS.indexOf(tower.aim) + 1) % AIMS.length];
      setText($(aim, '[data-aimed]'), AIM_NAMES[tower.aim]);
      engine.audio.play('click');
    });
    onPress($(card, '[data-sell]'), () => { engine.sell(tower); this.close(); });
    this.refresh = () => {
      if (!up || !tower.next) return;
      const short = tower.next.cost - engine.gold;
      up.disabled = short > 0;
      setText($(card, '[data-cost]'), String(tower.next.cost));
    };
  }
}

function statRows(tower: Tower): string {
  type Line = [string, (s: TowerTier) => string];
  const damage: Line = ['Damage', (s) => String(s.damage)];
  const shots: Line = ['Shots per second', (s) => decimal(s.rate, 1)];
  const lines: Record<TowerKind, Line[]> = {
    crossbow: [damage, shots],
    cannon: [damage, shots],
    freeze: [damage, shots, ['Slow', (s) => `${Math.round(s.slow * 100)}%`]],
    tesla: [['Damage per second', damage[1]], ['Targets', (s) => String(1 + s.chains)]],
    top: [damage, ['Seconds between tops', (s) => decimal(1 / s.rate, 1)], ['Rolls for', (s) => decimal(s.run, 1)]],
    pump: [damage, ['Jets per second', (s) => decimal(s.rate, 2)], ['Pushes back', (s) => decimal(s.push, 1)]],
    rocket: [damage, ['Seconds between rockets', (s) => decimal(1 / s.rate, 1)], ['Burst', (s) => decimal(s.splash, 1)]],
    music: [['Speeds towers up by', (s) => `${Math.round(s.boost * 100)}%`]],
  };
  return [...lines[tower.kind], ['Range', (s) => decimal(s.range, 1)] as Line].map(([name, f]) => {
    const [a, b] = [f(tower.stats), tower.next ? f(tower.next) : ''];
    return `<dt>${t(name)}</dt><dd class="text-right font-extrabold tabular-nums">${a}${b && b !== a ? ` <span class="rounded-md bg-sun px-1">${b}</span>` : ''}</dd>`;
  }).join('');
}
