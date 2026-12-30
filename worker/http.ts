import type { Lang, Say } from '../src/i18n/words';
import { homeFor, sayer } from './site';

/** An error whose message is safe, and useful, to show the player. */
export class ApiError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export interface Env {
  DB: D1Database;
  ASSETS: Fetcher;
  /** The address of the Bulgarian version, once it has one of its own. */
  BG_SITE?: string;
  AUTH_LIMIT: RateLimit;
  WRITE_LIMIT: RateLimit;
  /** Secrets, set in Cloudflare and never in the repository. Without both, nothing is for sale. See "Selling boxes" in README.md. */
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  /** Emails of the accounts that see the boxes before everyone else does. */
  SHOP_TESTERS?: string;
  /** Only in the tests: the address of a stand-in for Stripe. */
  STRIPE_API?: string;
  /** Both are missing until a sending domain is set up. See "Password reset emails" in README.md. */
  EMAIL?: SendEmail;
  MAIL_FROM?: string;
}

/** One request, with the cookies it wants to set collected along the way. */
export class Ctx {
  readonly req: Request;
  readonly env: Env;
  readonly url: URL;
  readonly headers = new Headers({ 'content-type': 'application/json', 'cache-control': 'no-store' });

  /** Lets work go on after the reply has been sent. */
  readonly later: (work: Promise<unknown>) => void;

  constructor(req: Request, env: Env, exec: ExecutionContext) {
    this.req = req;
    this.env = env;
    this.later = (work) => exec.waitUntil(work);
    this.url = new URL(req.url);
  }
  /** What the player reads. It is for emails and Stripe: every message to the game is in English, and put into their language there. */
  get lang(): Lang { return this.req.headers.get('x-lang') === 'bg' ? 'bg' : 'en'; }
  get say(): Say { return sayer(this.lang); }
  /** The address of the game in their language. */
  get home(): string { return homeFor(this.url, this.env, this.lang); }
  get ip(): string { return this.req.headers.get('cf-connecting-ip') ?? 'local'; }

  cookie(name: string): string | null {
    for (const part of (this.req.headers.get('cookie') ?? '').split(';')) {
      const at = part.indexOf('=');
      if (at > 0 && part.slice(0, at).trim() === name) return part.slice(at + 1).trim() || null;
    }
    return null;
  }
  setCookie(name: string, value: string, maxAge: number): void {
    const secure = this.url.protocol === 'https:' ? '; Secure' : '';
    this.headers.append('set-cookie', `${name}=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}${secure}`);
  }

  async body(): Promise<Record<string, unknown>> {
    if (!this.req.headers.get('content-type')?.startsWith('application/json')) throw new ApiError(415, 'Send JSON.');
    const text = await this.req.text();
    if (text.length > 4096) throw new ApiError(413, 'That request is too large.');
    try {
      const data: unknown = JSON.parse(text);
      if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>;
    } catch { /* reported below */ }
    throw new ApiError(400, 'That request could not be read.');
  }

  async limit(limiter: RateLimit, key: string): Promise<void> {
    if (!(await limiter.limit({ key })).success) throw new ApiError(429, 'Too many tries. Wait a minute, then try again.');
  }
}

export const text = (v: unknown): string => (typeof v === 'string' ? v : '');
/** Narrows an untrusted value to one of a record's own keys. */
export function oneOf<K extends string>(v: unknown, options: Record<K, unknown>): K {
  if (typeof v !== 'string' || !Object.hasOwn(options, v)) throw new ApiError(400, 'Unknown item.');
  return v as K;
}
