import type { Lang } from '../src/i18n/words';
import { SUPPORT_EMAIL } from '../src/services/contact';
import type { Env } from './http';
import { sayer } from './site';

/** Needs both the Cloudflare Email Service binding and an address on a domain set up for sending. */
export const canMail = (env: Env): boolean => !!env.EMAIL && !!env.MAIL_FROM;

/** `link` is made here, from a hex token, so it needs no escaping. The player's name is left out because it would. */
export async function sendReset(env: Env, to: string, link: string, lang: Lang): Promise<void> {
  if (!env.EMAIL || !env.MAIL_FROM) return;
  const say = sayer(lang);
  const why = say('Someone asked to reset the password for this email on Toybox Bastion.');
  const choose = say('Choose a new password');
  const end = say('The link works once, for one hour. If this was not you, ignore this email and your password stays the same.');
  await env.EMAIL.send({
    from: { email: env.MAIL_FROM, name: say('Toybox Bastion') },
    to,
    replyTo: SUPPORT_EMAIL,
    subject: say('Reset your Toybox Bastion password'),
    text: `${why}\n\n${choose}: ${link}\n\n${end}\n`,
    html: `<!DOCTYPE html><html lang="${lang}"><body style="margin:0;padding:24px;background:#fbf4e4;color:#2e1f16;font:16px/1.5 system-ui,sans-serif">
<p>${why}</p>
<p><a href="${link}" style="display:inline-block;padding:12px 20px;border-radius:12px;background:#7cc47f;color:#2e1f16;font-weight:bold;text-decoration:none">${choose}</a></p>
<p>${end}</p></body></html>`,
  });
}

const esc = (s: string): string => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

/** Sends plain text. An empty line starts a new paragraph. */
export async function sendNotice(env: Env, to: string, subject: string, text: string, lang: Lang = 'en'): Promise<void> {
  if (!env.EMAIL || !env.MAIL_FROM) throw new Error('Email is not set up.');
  await env.EMAIL.send({
    from: { email: env.MAIL_FROM, name: sayer(lang)('Toybox Bastion') }, to, replyTo: SUPPORT_EMAIL, subject, text: `${text}\n`,
    html: `<!DOCTYPE html><html lang="${lang}"><body style="margin:0;padding:24px;background:#fbf4e4;color:#2e1f16;font:16px/1.5 system-ui,sans-serif">${text.split('\n\n').map((p) => `
<p>${esc(p).replaceAll('\n', '<br>')}</p>`).join('')}</body></html>`,
  });
}
