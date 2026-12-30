import type { AudioEngine } from '../audio/AudioEngine';
import { t } from '../i18n';
import { icon } from './icons';

/** Parses one trusted template into an element. Player-supplied text goes through esc(). */
export function html<T extends HTMLElement = HTMLElement>(markup: string): T {
  const t = document.createElement('template');
  t.innerHTML = markup.trim();
  return t.content.firstElementChild as T;
}
export const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
export const $ = <T extends HTMLElement = HTMLElement>(root: ParentNode, sel: string): T => root.querySelector<T>(sel)!;

/** Writes text only when it changed, so per-frame HUD updates stay free. */
export function setText(el: HTMLElement, text: string): void {
  if (el.textContent !== text) el.textContent = text;
}

/**
 * Press handler for in-battle buttons. Browsers send no click for a second finger, so a
 * plain click handler would go dead while the joystick is held. The press must also begin on
 * the button, so the tap that opens a menu cannot fall through onto it.
 */
export function onPress(el: HTMLElement, fn: () => void): void {
  let id: number | null = null;
  el.addEventListener('pointerdown', (e) => { id = e.pointerId; });
  el.addEventListener('pointercancel', () => { id = null; });
  el.addEventListener('pointerup', (e) => {
    if (e.pointerId !== id) return;
    id = null;
    const r = el.getBoundingClientRect();
    if (e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) fn();
  });
  el.addEventListener('click', (e) => { if (e.detail === 0) fn(); }); // keyboard and assistive tech
}

/** Modal built on <dialog>, which brings focus trapping and Esc with it. */
export class Modal {
  readonly el: HTMLDialogElement;
  readonly body: HTMLElement;
  onClose: () => void = () => {};
  private closing = false;

  constructor(title: string, extra = '', closable = true) {
    this.el = html<HTMLDialogElement>(`
      <dialog aria-label="${title}">
        <header class="flex shrink-0 items-center plank gap-3 px-4 py-2.5 rounded-t-[22px]">
          <h2 class="flex-1 pt-1 text-2xl font-black leading-none" data-title>${title}</h2>${extra}
          ${closable ? `<button class="btn btn-square" data-close aria-label="${t('Close')}">${icon.close}</button>` : ''}
        </header>
        <div class="min-h-0 overflow-y-auto p-4" data-body></div>
      </dialog>`);
    this.body = $(this.el, '[data-body]');
    this.el.addEventListener('close', () => {
      // Browsers let a repeated Esc close any dialog, even one that cancels it.
      if (!closable && !this.closing) { this.open(); return; }
      this.closing = false;
      this.onClose();
    });
    if (closable) {
      $(this.el, '[data-close]').addEventListener('click', () => this.el.close());
      let onBackdrop = false;
      this.el.addEventListener('pointerdown', (e) => { onBackdrop = e.target === this.el; });
      this.el.addEventListener('click', (e) => { if (onBackdrop && e.target === this.el) this.el.close(); });
    } else {
      this.el.setAttribute('closedby', 'none');
      this.el.addEventListener('cancel', (e) => e.preventDefault());
    }
    document.body.append(this.el);
  }
  open(): void { if (!this.el.open) this.el.showModal(); }
  close(): void {
    if (!this.el.open) return;
    this.closing = true;
    this.el.close();
  }
}

export function clickSounds(audio: AudioEngine): void {
  document.addEventListener('click', (e) => {
    if ((e.target as Element).closest('button:not([data-quiet])')) audio.play('click');
  });
}
