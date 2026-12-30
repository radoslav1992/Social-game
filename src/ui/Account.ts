import { BOARD_ORDER } from '../game/boards';
import { SKINS } from '../services/catalog';
import { SUPPORT_EMAIL } from '../services/contact';
import { HEROES, TOWERS } from '../game/config';
import { LEVEL_ORDER, starCount } from '../game/levels';
import { home, other, t } from '../i18n';
import type { Session } from '../services/Session';
import { WITHDRAW_LABEL } from '../services/withdrawal';
import { $, esc, Modal } from './dom';

const HELP = `<p class="mt-4 text-center text-sm">${t('Need help? Read {0}, or write to {1}', `<a class="font-extrabold underline" href="${home}how-to-play">${t('how to play')}</a>`, `<a class="font-extrabold underline select-text" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`)}</p>
  <p class="mt-1 text-center text-sm">${[['terms', 'Terms'], ['privacy', 'Privacy'], ['refunds', 'Refunds']].map(([page, name]) => `<a class="px-1.5 font-extrabold underline" href="${home}${page}">${t(name)}</a>`).join(' ')} <a class="px-1.5 font-extrabold underline" href="${other.href}" lang="${other.lang}" hreflang="${other.lang}">${other.name}</a></p>`;

export class Account {
  readonly modal = new Modal(t('Account'));
  private view: 'register' | 'signin' | 'forgot' | 'reset' = 'register';
  /** From an emailed link, while its new password is being chosen. */
  private token = '';
  /** What an account is needed for, when something asked for one. */
  private why = '';
  private session: Session;
  /** Opens the dialog for changing one's mind about a purchase. */
  private withdraw: () => void;

  constructor(session: Session, withdraw: () => void) {
    this.session = session;
    this.withdraw = withdraw;
    this.modal.el.style.width = 'min(94vw, 440px)';
  }
  open(why = ''): void {
    this.why = why;
    this.render();
    this.modal.open();
  }
  openSignIn(why: string): void {
    this.view = 'signin';
    this.open(why);
  }
  /** Opens on the form for a new password, whoever is signed in. */
  openReset(token: string): void {
    this.token = token;
    this.view = 'reset';
    this.open();
  }
  private render(): void {
    const { user, profile: p } = this.session;
    if (this.view === 'forgot' || this.view === 'reset') { this.renderReset(this.view === 'reset'); return; }
    if (!user.isGuest) {
      this.modal.body.innerHTML = `
        <p class="text-2xl font-black leading-tight">${esc(user.name)}</p><p class="mb-3 text-sm select-text">${esc(user.email ?? '')}</p>
        <dl class="mb-4 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 card p-3">
          <dt>${t('Highest wave')}</dt><dd class="text-right font-extrabold">${p.highestWave}</dd>
          <dt>${t('Stars')}</dt><dd class="text-right font-extrabold">${t('{0} of {1}', starCount(p.stars), BOARD_ORDER.length * LEVEL_ORDER.length * 3)}</dd>
          <dt>${t('Diamonds')}</dt><dd class="text-right font-extrabold">${p.diamonds}</dd>
          <dt>${t('Heroes')}</dt><dd class="text-right font-extrabold">${p.heroes.map((h) => t(HEROES[h].name)).join(', ')}</dd>
          <dt>${t('Towers')}</dt><dd class="text-right font-extrabold">${p.towers.map((k) => t(TOWERS[k].name)).join(', ')}</dd>
          <dt>${t('Tower skins')}</dt><dd class="text-right font-extrabold">${p.skins.map((s) => t(SKINS[s].name)).join(', ')}</dd>
        </dl><p role="alert" class="text-sm font-extrabold text-[#b3261e]" data-error></p><button class="btn w-full" data-out>${t('Sign out')}</button>
        <p class="mt-4 mb-1.5 text-center text-sm">${t('Changed your mind about a box you bought?')}</p><button class="btn w-full" data-withdraw>${t(WITHDRAW_LABEL)}</button>${HELP}`;
      $(this.modal.body, '[data-withdraw]').addEventListener('click', this.withdraw);
      $(this.modal.body, '[data-out]').addEventListener('click', () => void this.session.signOut().then(() => this.render(), (e: Error) => { $(this.modal.body, '[data-error]').textContent = e.message; }));
      return;
    }
    const reg = this.view === 'register';
    this.modal.body.innerHTML = `
      <div class="mb-3 grid grid-cols-2 gap-2">
        <button class="btn ${reg ? 'c-toy' : ''}" data-view="register" aria-pressed="${reg}">${t('Register')}</button>
        <button class="btn ${reg ? '' : 'c-toy'}" data-view="signin" aria-pressed="${!reg}">${t('Sign in')}</button></div>
      ${this.why ? `<p class="mb-3 card px-3 pt-2 pb-1.5 text-sm">${this.why}</p>` : ''}<p class="mb-3 text-sm leading-snug">${t(reg ? 'You are playing as a guest. Registering keeps your diamonds, heroes and best wave, and lets you play on any device.' : 'Signing in switches to that account. Your guest progress stays on this device.')}</p>
      <form class="grid gap-3" novalidate>
        ${reg ? `<label class="text-sm font-extrabold">${t('Player name')}<input class="field" name="name" autocomplete="nickname" maxlength="20" /></label>` : ''}
        <label class="text-sm font-extrabold">${t('Email')}<input class="field" name="email" type="email" autocomplete="email" /></label>
        <label class="text-sm font-extrabold">${t('Password')}<input class="field" name="password" type="password" autocomplete="${reg ? 'new-password' : 'current-password'}" /></label>
        <p role="alert" class="text-sm font-extrabold text-[#b3261e]" data-error></p>
        <button class="btn c-mint" type="submit">${t(reg ? 'Register' : 'Sign in')}</button>
        ${!reg && this.session.site.resets ? `<button class="btn" type="button" data-view="forgot">${t('Forgot your password?')}</button>` : ''}
      </form>${HELP}`;
    this.wire((val) => (reg ? this.session.register(val('name'), val('email'), val('password')) : this.session.signIn(val('email'), val('password'))), () => this.render());
  }
  /** Asking for a link by email, and choosing the new password it leads to. */
  private renderReset(chosen: boolean): void {
    this.modal.body.innerHTML = `
      <p class="mb-3 text-sm leading-snug" data-info>${t(chosen ? 'Choose a new password. You will be signed out on your other devices.' : 'Enter the email you registered with, and we will send you a link to choose a new password.')}</p>
      <form class="grid gap-3" novalidate>
        <label class="text-sm font-extrabold">${t('Email')}<input class="field" name="email" type="email" autocomplete="email" /></label>
        ${chosen ? `<label class="text-sm font-extrabold">${t('New password')}<input class="field" name="password" type="password" autocomplete="new-password" /></label>` : ''}
        <p role="alert" class="text-sm font-extrabold text-[#b3261e]" data-error></p>
        <button class="btn c-mint" type="submit">${t(chosen ? 'Save password' : 'Email me a link')}</button>
        <button class="btn" type="button" data-view="signin">${t('Back to sign in')}</button>
      </form>${HELP}`;
    this.wire((val) => (chosen ? this.session.resetPassword(this.token, val('email'), val('password')) : this.session.forgot(val('email'))), () => {
      if (chosen) { this.view = 'signin'; this.render(); return; }
      $(this.modal.body, '[data-info]').textContent = t('If that email has an account, a link is on its way. It works for one hour. Check your spam folder too.');
      $(this.modal.body, 'label').remove();
      $(this.modal.body, '[type=submit]').remove();
    });
  }
  /** Hooks up the view buttons and the form. Any error is shown above the submit button. */
  private wire(send: (val: (name: string) => string) => Promise<void>, sent: () => void): void {
    for (const b of this.modal.body.querySelectorAll<HTMLElement>('[data-view]')) {
      b.addEventListener('click', () => { this.view = b.dataset.view as typeof this.view; this.render(); });
    }
    const form = $<HTMLFormElement>(this.modal.body, 'form');
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const f = new FormData(form);
      const go = $<HTMLButtonElement>(form, '[type=submit]');
      go.disabled = true;
      $(form, '[data-error]').textContent = '';
      send((k) => String(f.get(k) ?? '')).then(sent, (err: Error) => {
        go.disabled = false;
        $(form, '[data-error]').textContent = err.message;
      });
    });
  }
}
