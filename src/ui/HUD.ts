import type { Engine } from '../game/Engine';
import { CAMPAIGN_WAVES, HEROES, type HeroId, type PowerupId } from '../game/config';
import { t } from '../i18n';
import type { Session } from '../services/Session';
import { POWERUPS } from '../services/catalog';
import { $, html, onPress, setText } from './dom';
import { icon, type IconName } from './icons';

/** The pictures on each hero's Q and E buttons. */
const SIGNS: Record<HeroId, [IconName, IconName]> = {
  captain: ['dash', 'nova'], snowbot: ['dash', 'nova'], sparky: ['slam', 'nova'], rex: ['dash', 'roar'], pip: ['plunder', 'broadside'], cosmo: ['jet', 'well'], presto: ['vanish', 'rabbit'],
};

export interface HudActions { power(id: PowerupId): void; pause(): void; mute(): void }

export class HUD {
  readonly el: HTMLElement;
  private engine: Engine;
  private session: Session;
  private lastGold = -1;
  private abilities: { q: HTMLElement; e: HTMLElement };

  constructor(engine: Engine, session: Session, actions: HudActions) {
    this.engine = engine;
    this.session = session;
    const round = (act: string, color: string, size: string, key: string, badge = ''): string => `
      <div class="ability-wrap"><button class="ability ${size}" style="--c:${color}" data-quiet data-act="${act}"></button>
      ${badge ? `<span class="key c-sun" data-count="${badge}">0</span>` : ''}
      <span class="key key-hint" style="${badge ? 'right:auto;left:-5px;' : ''}">${key}</span></div>`;
    this.el = html(`
      <div class="hud" hidden>
        <div class="flex flex-wrap items-start gap-2" style="grid-area:stats">
          <div class="chip" role="status" aria-label="${t('Core health')}">${icon.heart}<span data-lives></span></div>
          <div class="chip" role="status" aria-label="${t('Gold')}">${icon.gold}<span data-gold></span></div>
        </div>
        <div class="flex items-start justify-center gap-2" style="grid-area:wave">
          <div class="chip justify-center !px-3 whitespace-nowrap"><span data-wave></span></div>
          <button class="btn c-mint whitespace-nowrap !py-0 !min-h-[42px]" data-quiet data-act="next"><span class="pt-0.5" data-next></span></button>
        </div>
        <div class="flex items-start justify-end gap-2" style="grid-area:tools">
          <button class="btn btn-square !h-[42px] !min-h-[42px] text-lg" data-act="speed" aria-label="${t('Game speed')}"><span class="pt-1" data-speed>1x</span></button>
          <button class="btn btn-square !h-[42px] !min-h-[42px]" data-act="mute"></button>
          <button class="btn btn-square !h-[42px] !min-h-[42px]" data-act="pause" aria-label="${t('Pause')}">${icon.pause}</button>
        </div>
        <div class="hud-actions">
          <div class="contents" data-powers>${round('meteor', '#f7efde', 'small', '1', 'meteor')}
          ${round('freeze', '#f7efde', 'small', '2', 'freeze')}</div>
          ${round('q', 'var(--color-toy)', 'big', 'Q')}
          ${round('e', 'var(--color-coral)', 'big', 'E')}
        </div>
      </div>`);
    const on = (act: string, fn: () => void): void => onPress($(this.el, `[data-act=${act}]`), fn);
    const instant = (act: string, fn: () => void): void => {
      const b = $(this.el, `[data-act=${act}]`);
      b.addEventListener('pointerdown', (e) => { e.preventDefault(); fn(); });
      b.addEventListener('click', (e) => { if (e.detail === 0) fn(); });
    };
    // Abilities fire on touch-down rather than release, so they feel immediate.
    instant('q', () => engine.abilityQ() || engine.audio.play('deny'));
    instant('e', () => engine.abilityE() || engine.audio.play('deny'));
    on('meteor', () => actions.power('meteor'));
    on('freeze', () => actions.power('freeze'));
    on('next', () => this.callNext());
    on('speed', () => this.toggleSpeed());
    on('mute', actions.mute);
    on('pause', actions.pause);
    $(this.el, '[data-act=meteor]').innerHTML = icon.meteor;
    $(this.el, '[data-act=freeze]').innerHTML = icon.freeze;
    this.abilities = { q: $(this.el, '[data-act=q]'), e: $(this.el, '[data-act=e]') };
    this.setMuted(engine.audio.muted);
  }

  show(on: boolean): void {
    this.el.hidden = !on;
    if (!on) return;
    const def = HEROES[this.engine.hero.id];
    for (const [i, k] of (['q', 'e'] as const).entries()) {
      this.abilities[k].innerHTML = icon[SIGNS[this.engine.hero.id][i]];
      this.abilities[k].setAttribute('aria-label', t(def[k].name));
      this.abilities[k].title = t(def[k].name);
    }
    this.syncPowerups();
  }
  callNext(): void {
    if (this.engine.waves.callNext()) this.engine.audio.play('coin');
    else this.engine.audio.play('deny');
  }
  toggleSpeed(): void {
    this.engine.speed = this.engine.speed === 1 ? 2 : 1;
    setText($(this.el, '[data-speed]'), `${this.engine.speed}x`);
    $(this.el, '[data-act=speed]').classList.toggle('c-sun', this.engine.speed === 2);
  }
  setMuted(muted: boolean): void {
    const b = $(this.el, '[data-act=mute]');
    b.innerHTML = muted ? icon.mute : icon.sound;
    b.setAttribute('aria-label', t(muted ? 'Turn sound on' : 'Turn sound off'));
  }
  syncPowerups(): void {
    $(this.el, '[data-powers]').hidden = this.engine.challenge !== null; // everyone plays the daily challenge without them
    for (const id of ['meteor', 'freeze'] as const) {
      const n = this.session.profile.powerups[id];
      setText($(this.el, `[data-count=${id}]`), String(n));
      $(this.el, `[data-act=${id}]`).setAttribute('aria-label', t('{0}, {1} left', t(POWERUPS[id].name), n));
    }
  }

  update(): void {
    if (this.el.hidden) return;
    const { engine } = this;
    const { waves, hero } = engine;
    setText($(this.el, '[data-lives]'), String(engine.lives));
    if (engine.gold !== this.lastGold) {
      setText($(this.el, '[data-gold]'), String(engine.gold));
      this.lastGold = engine.gold;
    }
    setText($(this.el, '[data-wave]'), waves.wave === 0 ? t('Get ready') : waves.endless ? t('Wave {0}', waves.wave) : t('Wave {0} of {1}', waves.wave, CAMPAIGN_WAVES));
    const next = $(this.el, '[data-act=next]');
    next.hidden = !waves.canCall;
    if (waves.canCall) {
      const s = Math.max(0, Math.ceil(waves.countdown));
      setText($(this.el, '[data-next]'), waves.wave === 0 ? t('Start wave 1') + (waves.held ? '' : ` (${s})`) : t('Call wave {0} for +{1} ({2})', waves.wave + 1, waves.earlyBonus, s));
    }
    this.abilities.q.style.setProperty('--cd', (hero.cdQ / hero.def.q.cooldown).toFixed(3));
    this.abilities.e.style.setProperty('--cd', (hero.cdE / hero.def.e.cooldown).toFixed(3));
  }
}
