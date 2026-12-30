import { TOWERS, HEROES } from '../game/config';
import type { Engine } from '../game/Engine';
import type { Tower } from '../game/Towers';
import { clamp } from '../game/util';
import { t } from '../i18n';
import { storage } from '../services/storage';
import { $, html, onPress, setText } from './dom';
import type { TowerMenu } from './TowerMenu';

const KEY = 'toybox.guided';
/** A pad between two stretches of the route, on every board. */
const FIRST_PAD = 2;
/** What the card should not cover. */
const CLEAR = '.chip, .hud .btn, .ability, .joy-base, .radial-item';

/** Where a step points: the middle of something on the screen, and half its size. */
interface Spot { x: number; y: number; w: number; h: number; plain?: boolean }
interface Step {
  done(): boolean;
  /** What to say and where to point, or null while there is nothing to do yet. */
  show(): { text: string; at: Spot } | null;
}

/** Walks a new player through their first wave: one short prompt at a time, each ending when they have done it. */
export class Guide {
  readonly el = html(`<div class="absolute inset-0" hidden>
    <div class="guide-ring" data-ring></div>
    <div class="guide-card card" role="status" data-card><p data-text></p><button class="btn" data-skip>${t('Skip')}</button></div></div>`);
  private engine: Engine;
  private menu: TowerMenu;
  private touch: () => boolean;
  private finished: () => void;
  private steps: Step[] = [];
  private from = { x: 0, z: 0 };
  /** What was last shown, so the card is only placed again when something moved. */
  private last = '';

  constructor(engine: Engine, menu: TowerMenu, touch: () => boolean, finished: () => void) {
    this.engine = engine;
    this.menu = menu;
    this.touch = touch;
    this.finished = finished;
    onPress($(this.el, '[data-skip]'), () => this.end());
  }
  /** True until it has been finished or skipped once on this device. */
  get fresh(): boolean { return storage.get(KEY) === null; }
  get active(): boolean { return this.steps.length > 0; }

  start(): void {
    const { hero, waves } = this.engine;
    this.from = { x: hero.x, z: hero.z };
    waves.held = true;
    this.steps = this.script();
  }
  /** Puts it away without counting it as seen, for when the battle ends early. */
  stop(): void {
    this.steps = [];
    this.engine.waves.held = false;
    this.el.hidden = true;
  }
  private end(): void {
    storage.set(KEY, '1');
    this.stop();
  }

  private script(): Step[] {
    const { engine, menu } = this;
    const { towers, waves, hero, enemies } = engine;
    const touch = this.touch();
    const pad = (i: number, half = 34, plain = false): Spot => ({ ...engine.padScreen(i), w: half, h: half, plain });
    const box = (selector: string): Spot => {
      const b = $(document, selector).getBoundingClientRect();
      return { x: b.x + b.width / 2, y: b.y + b.height / 2, w: b.width / 2 + 5, h: b.height / 2 + 5 };
    };
    const ready = (): Tower | undefined => towers.list.find((t) => t.next && engine.gold >= t.next.cost);
    return [
      {
        done: () => towers.list.length > 0,
        show: () => (menu.isOpen
          ? { text: t('Pick a tower. The {0} is a good first one.', t(TOWERS.crossbow.name)), at: pad(menu.pad, menu.reach, true) }
          : { text: t(touch ? 'Tap this pad to build a tower.' : 'Click this pad to build a tower.'), at: pad(FIRST_PAD) }),
      },
      {
        done: () => Math.hypot(hero.x - this.from.x, hero.z - this.from.z) > 1.5,
        show: () => (touch
          ? { text: t('Drag here to move your hero. They fight anything nearby.'), at: box('.joy-base') }
          : { text: t('Move your hero with W, A, S and D or the arrow keys. They fight anything nearby.'), at: { ...engine.rig.project(hero.x, 1, hero.z), w: 40, h: 40 } }),
      },
      { done: () => waves.wave > 0, show: () => ({ text: t('You can build more towers first. When you are ready, start the wave.'), at: box('[data-act=next]') }) },
      {
        done: () => hero.cdE > 0,
        show: () => (enemies.list.some((e) => e.dist > 3) ? { text: t('Get close to the enemies, then use {0}.', t(HEROES[hero.id].e.name)), at: box('[data-act=e]') } : null),
      },
      {
        done: () => towers.list.some((t) => t.tier > 0),
        show: () => {
          const tower = ready();
          return tower && !menu.isOpen ? { text: t(touch ? 'You have enough gold for an upgrade. Tap this tower.' : 'You have enough gold for an upgrade. Click this tower.'), at: pad(tower.pad) } : null;
        },
      },
    ];
  }

  /** Runs every frame, since the board, the enemies and the player's gold all move. */
  update(): void {
    if (!this.active) return;
    const { engine } = this;
    while (this.steps[0]?.done()) {
      this.steps.shift();
      this.from = { x: engine.hero.x, z: engine.hero.z };
    }
    if (!this.active) {
      this.end();
      this.finished();
      return;
    }
    const now = engine.mode === 'battle' && engine.rig.settled ? this.steps[0].show() : null;
    this.el.hidden = !now;
    if (!now) { this.last = ''; return; }
    const { x, y, w, h, plain } = now.at;
    const key = [now.text, x, y, w, h, innerWidth, innerHeight].join();
    if (key === this.last) return;
    this.last = key;
    const ring = $(this.el, '[data-ring]');
    ring.hidden = !!plain;
    ring.style.cssText = `width:${w * 2}px;height:${h * 2}px;translate:${x - w}px ${y - h}px`;
    const card = $(this.el, '[data-card]');
    setText($(card, '[data-text]'), now.text);
    const [cw, ch, gap] = [card.offsetWidth, card.offsetHeight, 12];
    const taken = [...document.querySelectorAll(CLEAR)].map((e) => e.getBoundingClientRect());
    taken.push(new DOMRect(x - w, y - h, w * 2, h * 2));
    // Above, below, right or left of it: whichever covers the least.
    const [px, py] = ([[x - cw / 2, y - h - gap - ch], [x - cw / 2, y + h + gap], [x + w + gap, y - ch / 2], [x - w - gap - cw, y - ch / 2]] as const)
      .map(([l, t]): [number, number, number] => {
        const [left, top] = [clamp(l, 8, innerWidth - cw - 8), clamp(t, 8, innerHeight - ch - 8)];
        const covered = taken.reduce((sum, b) => sum + Math.max(0, Math.min(left + cw, b.right) - Math.max(left, b.left)) * Math.max(0, Math.min(top + ch, b.bottom) - Math.max(top, b.top)), 0);
        return [left, top, covered];
      }).reduce((best, next) => (next[2] < best[2] ? next : best));
    card.style.translate = `${px}px ${py}px`;
  }
}
