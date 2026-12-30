// Finds every text a player can read, so that a test can see that each has a Bulgarian version.
import { readdirSync, readFileSync } from 'node:fs';
import { BOARDS } from '../src/game/boards';
import { HEROES, TOWERS } from '../src/game/config';
import { TWISTS } from '../src/game/daily';
import { MISSIONS, STICKERS } from '../src/game/goals';
import { LEVELS } from '../src/game/levels';
import { EFFECT } from '../src/game/workshop';
import { BOXES, POWERUPS, SKINS } from '../src/services/catalog';
import { SUPPORT_EMAIL } from '../src/services/contact';
import { WITHDRAW_DAYS, WITHDRAW_LABEL } from '../src/services/withdrawal';
import { PAGE_TEXTS } from '../worker/site';
import { MAX_NAME } from '../worker/withdraw';

const files = (dir) => readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.ts') && !f.startsWith('i18n')).map((f) => `${dir}/${f}`);
const CODE = [...files('src'), ...files('worker')].map((f) => readFileSync(f, 'utf8')).join('\n');
const QUOTED = /'((?:[^'\\\n]|\\.)*)'/g;
const literals = (code) => [...code.matchAll(QUOTED)].map((m) => m[1].replace(/\\(.)/g, '$1'));

/** What is between the bracket at `from` and the one that closes it. */
function inside(code, from) {
  const open = code[from];
  const close = { '(': ')', '{': '}', '[': ']' }[open];
  let depth = 0;
  for (let i = from; i < code.length; i++) {
    if (code[i] === "'") i += /^'(?:[^'\\\n]|\\.)*'/.exec(code.slice(i, i + 500))?.[0].length - 1 || 0;
    else if (code[i] === open) depth++;
    else if (code[i] === close && --depth === 0) return code.slice(from + 1, i);
  }
  return '';
}
/** The texts in a call of t, tn or say: not what they are compared to, nor what is in a page's markup. */
const spoken = [...CODE.matchAll(/\b(?:t|tn|say|sayer\(lang\))\(/g)].flatMap((m) => {
  const call = inside(CODE, m.index + m[0].length - 1).replace(/`[^`]*`/g, '').replace(/[!=]== '[^']*'|\w+\('[^']*'\)/g, '');
  return literals(call);
}).filter((s) => /[a-z]/i.test(s) && s !== ' / ');
/** Tables of texts inside a file. */
const table = (name) => { const at = CODE.indexOf(`const ${name}`); return literals(inside(CODE, CODE.indexOf(' = ', at) + 3)); };
const TABS = table('TABS: [ShopTab').filter((s) => /^[A-Z]/.test(s));

/** What the server answers with when something cannot be done. It is always in English, and the game puts it into the player's language. */
const errors = [...CODE.matchAll(/ApiError\(\d+, (?:'((?:[^'\\]|\\.)*)'|`([^`]*)`)/g)].flatMap(([, plain, filled]) => {
  if (plain) return [plain.replace(/\\(.)/g, '$1')];
  if (filled.startsWith('Win on')) return [1, 2].map((l) => `Win on ${LEVELS[l].name} first.`);
  return [filled.replace('${MAX_NAME}', MAX_NAME).replace('${WITHDRAW_DAYS}', WITHDRAW_DAYS).replace('${SUPPORT_EMAIL}', SUPPORT_EMAIL)];
});
/** These two only ever go to Stripe, which reads no Bulgarian. */
const STRIPE = ['The signature does not match.', 'That payment is not known yet.'];

export const NICKNAMES = [table('FIRST = ['), table('SECOND')];
export const TEXTS = [...new Set([
  ...spoken, ...errors.filter((e) => !STRIPE.includes(e)), ...PAGE_TEXTS, WITHDRAW_LABEL,
  ...table('BENCH_NAMES'), ...table('NEVER'), ...table('PITCH'), ...TABS, 'Terms', 'Privacy', 'Refunds', 'terms', 'refunds',
  ...table('damage: Line'), ...table('shots: Line'), ...table('lines: Record<TowerKind, Line'), 'Range',
  ...Object.values(BOARDS).map((b) => b.name),
  ...Object.values(TOWERS).flatMap((d) => [d.name, d.role]),
  ...Object.values(HEROES).flatMap((h) => [h.name, h.blurb, h.q.name, h.e.name]),
  ...Object.values(TWISTS).flatMap((x) => [x.name, x.line]),
  ...Object.values(LEVELS).flatMap((l) => [l.name, l.line]),
  ...Object.values(MISSIONS).map((m) => m.text),
  ...Object.values(STICKERS).flatMap((s) => [s.name, ...s.steps.map((n) => s.how(n))]),
  ...Object.values(EFFECT).flatMap((f) => [1, 2, 3].map((n) => f(n)[0])),
  ...Object.values(BOXES).flatMap((b) => [b.name, b.blurb]),
  ...Object.values(SKINS).flatMap((s) => [s.name, s.blurb]),
  ...Object.values(POWERUPS).flatMap((p) => [p.name, p.blurb]),
])].filter(Boolean);
