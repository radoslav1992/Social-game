// The real Worker, plus a way for the tests to change the database. Going through the server keeps
// it the only one writing: a second program would lock the file and make a request fail now and then.
import worker from '../worker/index.ts';

/** A stand-in for Stripe that keeps checkouts and refunds in memory. Opening the payment page pays at once. */
const checkouts = new Map();
const refunds = [];
/** Payments whose refunds it turns down. */
const stuck = new Set();
async function stripe(request, path) {
  if (path === '/v1/refunds') {
    if (request.method === 'GET') return Response.json({ data: refunds.filter((r) => r.payment_intent === new URL(request.url).searchParams.get('payment_intent')) });
    const { payment_intent, amount } = Object.fromEntries(new URLSearchParams(await request.text()));
    if (stuck.has(payment_intent)) return Response.json({ error: { message: 'Not now' } }, { status: 402 });
    const once = request.headers.get('idempotency-key');
    if (!refunds.some((r) => r.once === once)) refunds.push({ payment_intent, once, amount: Number(amount), status: 'succeeded', created: Math.floor(Date.now() / 1000) });
    return Response.json(refunds.find((r) => r.once === once));
  }
  if (path.startsWith('/stuck/')) {
    const payment = path.slice('/stuck/'.length);
    if (request.method === 'DELETE') stuck.delete(payment); else stuck.add(payment);
    return new Response(null, { status: 204 });
  }
  const [, id] = /^\/v1\/checkout\/sessions\/(\w+)$/.exec(path) ?? [];
  if (request.method === 'POST' && path === '/v1/checkout/sessions') {
    const form = Object.fromEntries(new URLSearchParams(await request.text()));
    const id = `cs_test_${crypto.randomUUID().replaceAll('-', '')}`;
    const metadata = Object.fromEntries(Object.entries(form).filter(([k]) => k.startsWith('metadata[')).map(([k, v]) => [k.slice(9, -1), v]));
    const made = { id, url: `${new URL(request.url).origin}/api/test/stripe/pay/${id}`, payment_status: 'unpaid', metadata, payment_intent: null, amount_total: Number(form['line_items[0][price_data][unit_amount]']), currency: form['line_items[0][price_data][currency]'], form };
    checkouts.set(id, made);
    return Response.json(made);
  }
  if (id) return checkouts.has(id) ? Response.json(checkouts.get(id)) : Response.json({ error: { message: 'No such session' } }, { status: 404 });
  const paying = checkouts.get(path.replace('/pay/', ''));
  Object.assign(paying, { payment_status: 'paid', payment_intent: `pi_${paying.id}` });
  return new Response(null, { status: 303, headers: { location: paying.form.success_url.replace('{CHECKOUT_SESSION_ID}', paying.id) } });
}

export default {
  async fetch(request, env, context) {
    const { pathname } = new URL(request.url);
    if (pathname.startsWith('/api/test/stripe/')) return stripe(request, pathname.slice('/api/test/stripe'.length));
    if (pathname === '/api/test/hourly') {
      await worker.scheduled(null, env, context);
      return new Response(null, { status: 204 });
    }
    if (pathname !== '/api/test/sql') return worker.fetch(request, env, context);
    const { results } = await env.DB.prepare(await request.text()).all();
    return Response.json(results);
  },
};
