import { SKINS } from '../services/catalog';
import { HEROES } from '../game/config';
import type { Session } from '../services/Session';
import { $, esc, Modal } from './dom';

export class Account {
  readonly modal = new Modal('Account');
  private view: 'register' | 'signin' = 'register';
  private session: Session;

  constructor(session: Session) {
    this.session = session;
    this.modal.el.style.width = 'min(94vw, 440px)';
  }
  open(): void {
    this.render();
    this.modal.open();
  }
  private render(error = ''): void {
    const { user, profile: p } = this.session;
    if (!user.isGuest) {
      this.modal.body.innerHTML = `
        <p class="text-2xl font-black leading-tight">${esc(user.name)}</p><p class="mb-3 text-sm select-text">${esc(user.email ?? '')}</p>
        <dl class="mb-4 grid grid-cols-[1fr_auto] gap-y-1 rounded-2xl border-[3px] border-ink bg-white p-3">
          <dt>Highest wave</dt><dd class="font-extrabold">${p.highestWave}</dd>
          <dt>Diamonds</dt><dd class="font-extrabold">${p.diamonds}</dd>
          <dt>Heroes</dt><dd class="text-right font-extrabold">${p.heroes.map((h) => HEROES[h].name).join(', ')}</dd>
          <dt>Tower skins</dt><dd class="text-right font-extrabold">${p.skins.map((s) => SKINS[s].name).join(', ')}</dd>
        </dl><p role="alert" class="text-sm font-extrabold text-[#b3261e]" data-error></p><button class="btn w-full" data-out>Sign out</button>`;
      $(this.modal.body, '[data-out]').addEventListener('click', () => void this.session.signOut().then(() => this.render(), (e: Error) => { $(this.modal.body, '[data-error]').textContent = e.message; }));
      return;
    }
    const reg = this.view === 'register';
    this.modal.body.innerHTML = `
      <div class="mb-3 grid grid-cols-2 gap-2">
        <button class="btn ${reg ? '!bg-toy' : ''}" data-view="register" aria-pressed="${reg}">Register</button>
        <button class="btn ${reg ? '' : '!bg-toy'}" data-view="signin" aria-pressed="${!reg}">Sign in</button></div>
      <p class="mb-3 text-sm leading-snug">${reg ? 'You are playing as a guest. Registering keeps your diamonds, heroes and best wave, and lets you play on any device.' : 'Signing in switches to that account. Your guest progress stays on this device.'}</p>
      <form class="grid gap-3" novalidate>
        ${reg ? '<label class="text-sm font-extrabold">Player name<input class="field" name="name" autocomplete="nickname" maxlength="20" /></label>' : ''}
        <label class="text-sm font-extrabold">Email<input class="field" name="email" type="email" autocomplete="email" /></label>
        <label class="text-sm font-extrabold">Password<input class="field" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" /></label>
        <p role="alert" class="text-sm font-extrabold text-[#b3261e]" data-error>${esc(error)}</p>
        <button class="btn !bg-mint" type="submit">${reg ? 'Register' : 'Sign in'}</button>
      </form>`;
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-view]')) {
      b.addEventListener('click', () => { this.view = b.dataset.view as typeof this.view; this.render(); });
    }
    const form = $<HTMLFormElement>(this.modal.body, 'form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const val = (k: string): string => String(f.get(k) ?? '');
      const go = $<HTMLButtonElement>(form, '[type=submit]');
      go.disabled = true;
      const job = reg ? this.session.register(val('name'), val('email'), val('password')) : this.session.signIn(val('email'), val('password'));
      job.then(() => this.render(), (err: Error) => {
        go.disabled = false;
        $(form, '[data-error]').textContent = err.message;
      });
    });
  }
}
