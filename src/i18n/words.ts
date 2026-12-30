// The Worker reads this file too, so nothing in it may touch the browser.

export type Lang = 'en' | 'bg';
/** What the English texts are in another language. {0}, {1} … stand for values, and may change places. */
export type Words = Record<string, string>;
/** Says an English text in some language. One that is missing stays English. */
export type Say = (text: string, ...values: (string | number)[]) => string;

export const speaker = (words: Words): Say => (text, ...values) => {
  const said = words[text] ?? text;
  return values.length ? said.replace(/\{(\d)\}/g, (_, i) => String(values[Number(i)])) : said;
};
/** How each language writes dates and numbers. */
export const LOCALE: Record<Lang, string> = { en: 'en-GB', bg: 'bg-BG' };
/** The game's address in English. */
export const SITE = 'https://toyboxbastion.com';
