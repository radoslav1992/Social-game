import { LOCALE, SITE, speaker, type Lang, type Words } from './words';

/** The page says which language it is in: the server hands out the same page in each. See worker/site.ts. */
export const lang: Lang = document.documentElement.lang === 'bg' ? 'bg' : 'en';
// Every file with a text in it waits for this, so a text may be looked up as soon as its file loads.
const words: Words = lang === 'bg' ? (await Promise.all([import('./bg'), import('./bg.css')]))[0].default : {};

/** Says an English text in the language of the page: t('Wave {0}', 3). */
export const t = speaker(words);
/** For a text that differs between one and many. {0} is the number. */
export const tn = (n: number, one: string, many: string, ...more: (string | number)[]): string => t(n === 1 ? one : many, n, ...more);
/** A number with so many decimals. */
export const decimal = (n: number, digits: number): string => n.toLocaleString(LOCALE[lang], { minimumFractionDigits: digits, maximumFractionDigits: digits });
export const locale = LOCALE[lang];

/** Where the game and its pages are. Bulgarian lives under /bg until it has an address of its own. */
export const home = location.pathname.startsWith('/bg') ? '/bg/' : '/';
/** The same game in the other language. */
export const other = lang === 'en' ? { href: '/bg/', lang: 'bg', name: 'Български' } : { href: home === '/' ? `${SITE}/` : '/', lang: 'en', name: 'English' };

/** The face everything is written in. The usual one has no Cyrillic. */
export const FACE = lang === 'bg' ? 'Shantell Sans Variable' : 'Grandstander Variable';

/** A name from the leaderboard. It is kept in English, and the word for its first half has to agree with the second. */
export function nickname(name: string): string {
  const [first, second, number] = name.split(' ');
  const [gender, thing] = (words[second] ?? '').split(' ');
  const kinds = words[first]?.split(' ');
  return kinds && thing ? `${kinds['мжс'.indexOf(gender)]} ${thing} ${number}` : name;
}
