import { SITE, speaker, type Lang, type Say } from '../src/i18n/words';
import bg from '../src/i18n/bg';
import type { Env } from './http';

/**
 * The website in two languages. English is at `/`. Bulgarian is at `/bg/`, until BG_SITE in wrangler.jsonc names
 * an address of its own: it then has that whole address, and `/bg/` leads there. The game's page exists once, in
 * index.html, and is put into Bulgarian here. The pages around it are in public/ and public/bg/.
 */

const ENGLISH: Say = speaker({});
const BULGARIAN: Say = speaker(bg);
export const sayer = (lang: Lang): Say => (lang === 'bg' ? BULGARIAN : ENGLISH);

/** The pages there are in both languages. */
const BOTH = ['/', '/how-to-play', '/terms', '/privacy', '/refunds'];
/** Every text in index.html, the longer before any it contains. */
export const PAGE_TEXTS = [
  'Toybox Bastion: free 3D tower defense in your browser',
  'A free 3D tower defense game in your browser. Build towers on a tabletop toy set, then join the fight as a hero you steer yourself. Nothing to install.',
  'Toybox Bastion is a 3D game, so it needs JavaScript. Turn it on for this page and reload.',
  'The game could not be downloaded. Check your connection, then reload the page.',
  'Toybox Bastion battlefield', 'Loading Toybox Bastion', 'Building the bastion', 'How to play', 'Tower defense', 'Toybox Bastion',
];

const PHRASES = new RegExp(PAGE_TEXTS.map((phrase) => phrase.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|'), 'g');

/** Where a request is on the website: its language, its address in that language, and what comes before that. */
export interface Place { lang: Lang; path: string; root: '' | '/bg' }
const ownSite = (env: Env): URL | null => (env.BG_SITE ? new URL(env.BG_SITE) : null);
export function placeOf(url: URL, env: Env): Place {
  if (ownSite(env)?.host === url.host) return { lang: 'bg', path: url.pathname, root: '' };
  return /^\/bg(\/|$)/.test(url.pathname) ? { lang: 'bg', path: url.pathname.slice(3), root: '/bg' } : { lang: 'en', path: url.pathname, root: '' };
}
/** The full address of a page in a language, for search engines. */
const address = (env: Env, lang: Lang, path: string): string => (lang === 'en' ? SITE : ownSite(env)?.origin ?? `${SITE}/bg`) + path;
/** Where a player's game is, for links in emails and back from Stripe. */
export const homeFor = (url: URL, env: Env, lang: Lang): string => `${url.origin}${lang === 'bg' && ownSite(env)?.host !== url.host ? '/bg' : ''}/`;

const moved = (to: string, status = 301): Response => new Response(null, { status, headers: { location: to } });

export async function page(req: Request, url: URL, env: Env): Promise<Response> {
  const { lang, path, root } = placeOf(url, env);
  const own = ownSite(env);
  if (own && root) return moved(own.origin + (path || '/') + url.search);
  // On its own address /bg would be the same page twice. Without the slash, links on the page would lead elsewhere.
  if (lang === 'bg' && !root && /^\/bg(\/|$)/.test(path)) return moved(path.slice(3) || '/');
  if (!path) return moved(`/bg/${url.search}`);

  let res: Response;
  if (lang === 'en') res = await env.ASSETS.fetch(req);
  else if (path === '/' || path === '/sitemap.xml' || path === '/robots.txt') res = await env.ASSETS.fetch(new Request(new URL(path, url))); // made from the English one
  else res = await env.ASSETS.fetch(new Request(new URL(`/bg${path}`, url), req));
  const to = res.headers.get('location'); // the same page without a slash or .html at its end
  if (to && !root && lang === 'bg') return moved(to.replace(/^\/bg/, '') || '/', res.status);
  if (!res.ok && res.status !== 404) return res;

  const headers = new Headers(res.headers);
  if (res.ok && BOTH.includes(path)) {
    headers.append('link', [['en', 'en'], ['bg', 'bg'], ['x-default', 'en']].map(([hreflang, l]) => `<${address(env, l as Lang, path)}>; rel="alternate"; hreflang="${hreflang}"`).join(', '));
  }
  const sitemap = path === '/sitemap.xml';
  if (lang === 'en' && !(sitemap && own)) return new Response(res.body, { status: res.status, headers });

  let text = await res.text();
  headers.delete('etag'); // it stands for the page as it was
  if (sitemap && own) text = text.replace(/ *<url>.*?<\/url>\n/g, (line) => (line.includes('/bg/') === (lang === 'bg') ? line : ''));
  if (lang === 'bg' && path === '/robots.txt') text = text.replace(SITE, address(env, 'bg', '').replace(/\/bg$/, ''));
  if (lang === 'bg' && path === '/') {
    text = text.replace(PHRASES, (phrase) => BULGARIAN(phrase)).replace('<html lang="en">', '<html lang="bg">').replace(`rel="canonical" href="${SITE}/"`, `rel="canonical" href="${SITE}/bg/"`)
      .replace(`property="og:url" content="${SITE}/"`, `property="og:url" content="${SITE}/bg/"`).replace(`"url": "${SITE}/"`, `"url": "${SITE}/bg/"`)
      .replaceAll('/share.jpg', '/pages/share-bg.jpg').replace('href="/manifest.webmanifest"', 'href="manifest.webmanifest"').replaceAll('href="/how-to-play"', 'href="how-to-play"');
  }
  if (own) text = text.replaceAll(`${SITE}/bg/`, `${own.origin}/`);
  return new Response(text, { status: res.status, headers });
}
