import { BOXES, euros } from '../services/catalog';
import { SUPPORT_EMAIL } from '../services/contact';
import type { Session } from '../services/Session';
import type { StoreService } from '../services/StoreService';
import { itemNames, WITHDRAW_DAYS, type Purchase } from '../services/withdrawal';
import { $, esc, Modal } from './dom';

const day = (t: number): string => new Date(t).toLocaleDateString('en-GB', { dateStyle: 'long' });
const TO_CARD = 'to the card or account you paid with. Banks usually need 5 to 10 business days.';
const HELP = `<p class="mt-4 text-sm leading-snug">Read <a class="font-extrabold underline" href="/refunds" target="_blank">how refunds work</a>. If something is wrong with a purchase, write to <a class="font-extrabold underline select-text" href="mailto:${SUPPORT_EMAIL}">${SUPPORT_EMAIL}</a>.</p>`;

/** Where a player withdraws from a purchase: pick it, see what goes back, and confirm. */
export class Withdrawal {
  readonly modal = new Modal('Withdraw from a purchase');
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
      else if (act === 'sign-in') { this.modal.close(); this.signIn('Sign in to the account you bought the box with. You can then withdraw from the purchase here, under Account.'); }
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
    if (this.step === 'loading') return '<p class="py-6 text-center" role="status">Looking up what you bought…</p>';
    if (this.step === 'failed') return `<p role="alert" class="mb-3">${esc(this.error)}</p><button class="btn c-mint w-full" data-w="again">Try again</button>${close('Close')}${HELP}`;
    if (this.step === 'done') return this.done(this.picked!) + close('Close', 'c-mint');

    const open = this.purchases.filter((p) => !p.refunded && p.due > 0);
    const past = this.purchases.filter((p) => !open.includes(p));
    const earlier = past.length ? `<h3 class="mt-5 mb-1 text-lg font-black">Earlier</h3><ul class="grid gap-1.5 text-sm leading-snug">${past.map((p) => `<li><b>${BOXES[p.box].name}</b>, bought on ${day(p.at)}. ${this.outcome(p)}</li>`).join('')}</ul>` : '';
    const p = (this.picked = open.find((o) => o.id === this.picked?.id) ?? open[0] ?? null);
    if (!p) {
      const guest = this.session.user.isGuest;
      return `<p class="leading-snug">${guest ? 'You are playing as a guest, and only accounts can buy boxes. Sign in to the account you bought the box with.' : past.length ? 'There is no purchase left to withdraw from.' : `You have not bought a box in the last ${WITHDRAW_DAYS} days, so there is nothing to withdraw from.`}</p>
        ${guest ? '<button class="btn c-mint mt-3 w-full" data-w="sign-in">Sign in</button>' : ''}${earlier}${close('Close')}${HELP}`;
    }
    const kept = itemNames(p.used);
    const sending = this.step === 'sending';
    return `<form novalidate><fieldset ${sending ? 'disabled' : ''}>
      <p class="mb-3 text-sm leading-snug">You can change your mind within ${WITHDRAW_DAYS} days, without giving a reason. What you have not played with leaves your account, and you get your money back for it.</p>
      <div class="grid gap-2" role="radiogroup" aria-label="Purchase">${open.map((o) => `
        <label class="card purchase"><input type="radio" name="purchase" value="${o.id}" ${o === p ? 'checked' : ''} /><i style="background:${BOXES[o.box].color}"></i>
          <span class="flex-1"><b class="block font-black leading-tight">${BOXES[o.box].name}</b><span class="text-sm">Bought on ${day(o.at)}</span></span><b class="pt-0.5">${euros(o.amount)}</b></label>`).join('')}</div>
      <dl class="my-4 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm leading-snug">
        ${kept ? `<dt>You keep</dt><dd><b>${kept}</b>, because you have played with ${p.used.heroes.length + p.used.towers.length + p.used.skins.length > 1 ? 'them' : 'it'}</dd>` : ''}
        <dt>You get back</dt><dd><b>${euros(p.due)}</b>${kept ? ` of ${euros(p.amount)}` : ''}, to the card or account you paid with</dd>
        <dt>Confirmation</dt><dd>By email to <span class="wrap-anywhere">${esc(this.session.user.email ?? '')}</span></dd></dl>
      <label class="text-sm font-extrabold">Your name<input class="field" name="statement" autocomplete="name" maxlength="80" /></label>
      <p role="alert" class="mt-2 text-sm font-extrabold text-[#b3261e]">${esc(this.error)}</p>
      <button class="btn c-coral mt-2 w-full" type="submit">${sending ? 'Sending…' : 'Confirm withdrawal'}</button>
      ${close('Keep the box')}</fieldset></form>${earlier}${HELP}`;
  }
  private outcome({ withdrawn, refunded }: Purchase): string {
    if (withdrawn) return `You withdrew on ${day(withdrawn.at)}. ${withdrawn.sent === null ? `${euros(withdrawn.due)} will follow.` : `${euros(withdrawn.sent)} went back.`}`;
    return refunded ? 'It was refunded.' : 'You have played with everything in it, so there is nothing to refund.';
  }
  private done({ box, withdrawn, used }: Purchase): string {
    const { due, sent } = withdrawn!;
    const kept = itemNames(used);
    return `<div role="status"><p class="mb-2 text-xl font-black leading-tight">Your withdrawal is confirmed</p>
      <p class="mb-2 leading-snug">${kept ? `You keep ${kept}. Everything else from the ${BOXES[box].name} has left your account.` : `The ${BOXES[box].name} has left your account.`}</p>
      <p class="mb-2 leading-snug">${sent === null ? `Your refund of ${euros(due)} will follow` : `${euros(sent)} is on its way back`}, ${TO_CARD}</p>
      <p class="leading-snug">A confirmation goes to <span class="wrap-anywhere">${esc(this.session.user.email ?? '')}</span>.</p></div>`;
  }
}
