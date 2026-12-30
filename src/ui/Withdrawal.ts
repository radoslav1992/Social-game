import { home, lang, locale, t } from '../i18n';
import { BOXES, euros as price } from '../services/catalog';
import { SUPPORT_EMAIL } from '../services/contact';
import type { Session } from '../services/Session';
import type { StoreService } from '../services/StoreService';
import { itemNames, WITHDRAW_DAYS, type Purchase } from '../services/withdrawal';
import { $, esc, Modal } from './dom';

const day = (time: number): string => new Date(time).toLocaleDateString(locale, { dateStyle: 'long' });
const euros = (cents: number): string => price(cents, lang);
const HELP = `<p class="mt-4 text-sm leading-snug">${t('Read {0}. If something is wrong with a purchase, write to {1}.', `<a class="font-extrabold underline" href="${home}refunds" target="_blank">${t('how refunds work')}</a>`, `<a class="font-extrabold underline select-text" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>`)}</p>`;

/** Where a player withdraws from a purchase: pick it, see what goes back, and confirm. */
export class Withdrawal {
  readonly modal = new Modal(t('Withdraw from a purchase'));
  private step: 'loading' | 'failed' | 'form' | 'sending' | 'done' = 'loading';
  private purchases: Purchase[] = [];
  private picked: Purchase | null = null;
  private name = '';
  private error = '';
  private session: Session;
  private store: StoreService;
  /** Opens the form to sign in, with a line on why. */
  private signIn: (why: string) => void;

  constructor(session: Session, store: StoreService, signIn: (why: string) => void) {
    this.session = session;
    this.store = store;
    this.signIn = signIn;
    this.modal.el.style.width = 'min(94vw, 480px)';
    const { body } = this.modal;
    body.addEventListener('input', (e) => { this.name = (e.target as HTMLInputElement).name === 'statement' ? (e.target as HTMLInputElement).value : this.name; });
    body.addEventListener('change', (e) => {
      const { name, value } = e.target as HTMLInputElement;
      if (name !== 'purchase') return;
      this.picked = this.purchases.find((p) => p.id === value)!;
      this.error = '';
      this.render();
      $(body, `[name=purchase][value="${value}"]`).focus();
    });
    body.addEventListener('submit', (e) => { e.preventDefault(); void this.confirm(); });
    body.addEventListener('click', (e) => {
      const act = (e.target as Element).closest<HTMLElement>('[data-w]')?.dataset.w;
      if (act === 'close') this.modal.close();
      else if (act === 'again') void this.load();
      else if (act === 'sign-in') { this.modal.close(); this.signIn(t('Sign in to the account you bought the box with. You can then withdraw from the purchase here, under Account.')); }
    });
  }
  open(): void {
    this.name = this.session.user.isGuest ? '' : this.session.user.name;
    this.modal.open();
    void this.load();
  }

  private async load(): Promise<void> {
    this.step = 'loading';
    this.error = '';
    this.render();
    try {
      this.purchases = await this.store.purchases();
      this.step = 'form';
    } catch (e) {
      this.error = (e as Error).message;
      this.step = 'failed';
    }
    this.render();
  }
  private async confirm(): Promise<void> {
    if (!this.picked || this.step !== 'form') return;
    this.step = 'sending';
    this.error = '';
    this.render();
    try {
      this.picked = await this.store.withdraw(this.picked, this.name);
      this.step = 'done';
    } catch (e) {
      this.error = (e as Error).message;
      this.step = 'form';
      // Something may have changed since the list was made, such as the amount. The message says what.
      this.purchases = await this.store.purchases().catch(() => this.purchases);
    }
    this.render();
  }

  private render(): void {
    const { body } = this.modal;
    body.setAttribute('aria-busy', String(this.step === 'loading' || this.step === 'sending'));
    body.innerHTML = this.view();
    const name = body.querySelector<HTMLInputElement>('[name=statement]');
    if (name) name.value = this.name;
  }
  private view(): string {
    const close = (label: string, look = ''): string => `<button class="btn mt-3 w-full ${look}" type="button" data-w="close">${label}</button>`;
    if (this.step === 'loading') return `<p class="py-6 text-center" role="status">${t('Looking up what you bought…')}</p>`;
    if (this.step === 'failed') return `<p role="alert" class="mb-3">${esc(this.error)}</p><button class="btn c-mint w-full" data-w="again">${t('Try again')}</button>${close(t('Close'))}${HELP}`;
    if (this.step === 'done') return this.done(this.picked!) + close(t('Close'), 'c-mint');

    const open = this.purchases.filter((p) => !p.refunded && p.due > 0);
    const past = this.purchases.filter((p) => !open.includes(p));
    const earlier = past.length ? `<h3 class="mt-5 mb-1 text-lg font-black">${t('Earlier')}</h3><ul class="grid gap-1.5 text-sm leading-snug">${past.map((p) => `<li>${t('{0}, bought on {1}.', `<b>${t(BOXES[p.box].name)}</b>`, day(p.at))} ${this.outcome(p)}</li>`).join('')}</ul>` : '';
    const p = (this.picked = open.find((o) => o.id === this.picked?.id) ?? open[0] ?? null);
    if (!p) {
      const guest = this.session.user.isGuest;
      return `<p class="leading-snug">${guest ? t('You are playing as a guest, and only accounts can buy boxes. Sign in to the account you bought the box with.') : past.length ? t('There is no purchase left to withdraw from.') : t('You have not bought a box in the last {0} days, so there is nothing to withdraw from.', WITHDRAW_DAYS)}</p>
        ${guest ? `<button class="btn c-mint mt-3 w-full" data-w="sign-in">${t('Sign in')}</button>` : ''}${earlier}${close(t('Close'))}${HELP}`;
    }
    const kept = itemNames(p.used, t);
    const sending = this.step === 'sending';
    const address = `<span class="wrap-anywhere">${esc(this.session.user.email ?? '')}</span>`;
    return `<form novalidate><fieldset ${sending ? 'disabled' : ''}>
      <p class="mb-3 text-sm leading-snug">${t('You can change your mind within {0} days, without giving a reason. What you have not played with leaves your account, and you get your money back for it.', WITHDRAW_DAYS)}</p>
      <div class="grid gap-2" role="radiogroup" aria-label="${t('Purchase')}">${open.map((o) => `
        <label class="card purchase"><input type="radio" name="purchase" value="${o.id}" ${o === p ? 'checked' : ''} /><i style="background:${BOXES[o.box].color}"></i>
          <span class="flex-1"><b class="block font-black leading-tight">${t(BOXES[o.box].name)}</b><span class="text-sm">${t('Bought on {0}', day(o.at))}</span></span><b class="pt-0.5">${euros(o.amount)}</b></label>`).join('')}</div>
      <dl class="my-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm leading-snug">
        ${kept ? `<dt>${t('You keep')}</dt><dd>${t(p.used.heroes.length + p.used.towers.length + p.used.skins.length > 1 ? '{0}, because you have played with them' : '{0}, because you have played with it', `<b>${kept}</b>`)}</dd>` : ''}
        <dt>${t('You get back')}</dt><dd>${kept ? t('{0} of {1}, to the card or account you paid with', `<b>${euros(p.due)}</b>`, euros(p.amount)) : t('{0}, to the card or account you paid with', `<b>${euros(p.due)}</b>`)}</dd>
        <dt>${t('Confirmation')}</dt><dd>${t('By email to {0}', address)}</dd></dl>
      <label class="text-sm font-extrabold">${t('Your name')}<input class="field" name="statement" autocomplete="name" maxlength="80" /></label>
      <p role="alert" class="mt-2 text-sm font-extrabold text-[#b3261e]">${esc(this.error)}</p>
      <button class="btn c-coral mt-2 w-full" type="submit">${t(sending ? 'Sending…' : 'Confirm withdrawal')}</button>
      ${close(t('Keep the box'))}</fieldset></form>${earlier}${HELP}`;
  }
  private outcome({ withdrawn, refunded }: Purchase): string {
    if (withdrawn) return withdrawn.sent === null ? t('You withdrew on {0}. {1} will follow.', day(withdrawn.at), euros(withdrawn.due)) : t('You withdrew on {0}. {1} went back.', day(withdrawn.at), euros(withdrawn.sent));
    return t(refunded ? 'It was refunded.' : 'You have played with everything in it, so there is nothing to refund.');
  }
  private done({ box, withdrawn, used }: Purchase): string {
    const { due, sent } = withdrawn!;
    const kept = itemNames(used, t);
    return `<div role="status"><p class="mb-2 text-xl font-black leading-tight">${t('Your withdrawal is confirmed')}</p>
      <p class="mb-2 leading-snug">${kept ? t('You keep {0}. Everything else from the {1} has left your account.', kept, t(BOXES[box].name)) : t('The {0} has left your account.', t(BOXES[box].name))}</p>
      <p class="mb-2 leading-snug">${sent === null ? t('Your refund of {0} will follow, to the card or account you paid with.', euros(due)) : t('{0} is on its way back, to the card or account you paid with.', euros(sent))} ${t('Banks usually need 5 to 10 business days.')}</p>
      <p class="leading-snug">${t('A confirmation goes to {0}.', `<span class="wrap-anywhere">${esc(this.session.user.email ?? '')}</span>`)}</p></div>`;
  }
}
