/* The Cloudflare Worker. The built game in dist/ is served as static assets before this runs
   (see wrangler.jsonc), so only requests that match no file reach it. */
import { handleApi } from './api.ts';
import { d1Sql } from './d1.ts';

interface Env {
  DB: D1Database;
  /* a secret: `wrangler secret put ADMIN_TOKEN`, or .dev.vars locally */
  ADMIN_TOKEN?: string;
}

export default {
  fetch: (req: Request, env: Env) => handleApi(req, d1Sql(env.DB), env.ADMIN_TOKEN),
};
