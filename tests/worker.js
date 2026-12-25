// The real Worker, plus a way for the tests to change the database. Going through the server keeps
// it the only one writing: a second program would lock the file and make a request fail now and then.
import worker from '../worker/index.ts';

export default {
  async fetch(request, env, context) {
    if (new URL(request.url).pathname !== '/api/test/sql') return worker.fetch(request, env, context);
    const { results } = await env.DB.prepare(await request.text()).all();
    return Response.json(results);
  },
};
