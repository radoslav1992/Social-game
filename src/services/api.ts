/** A failed request. `status` is 0 when the server could not be reached at all. */
export class RequestError extends Error {
  readonly status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

export async function api<T>(path: string, body?: Record<string, unknown>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api/${path}`, {
      method: body ? 'POST' : 'GET',
      headers: body ? { 'content-type': 'application/json' } : {},
      body: body && JSON.stringify(body),
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new RequestError(0, 'The server could not be reached. Check your connection and try again.');
  }
  const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
  if (!res.ok || !data) throw new RequestError(res.status || 500, data?.error ?? 'The server had a problem. Try again in a moment.');
  return data;
}
