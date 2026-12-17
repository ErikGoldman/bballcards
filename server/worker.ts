/* The Cloudflare Worker. The built game in dist/ is served as static assets before this runs
   (see wrangler.jsonc), so only requests that match no file reach it. */
import { handleApi } from './api.ts';
import { d1Sql } from './d1.ts';
import { describeMilestone, postToDiscord } from './discord.ts';
import type { Announce } from './milestones.ts';

interface Env {
  DB: D1Database;
  /* a secret: `wrangler secret put ADMIN_TOKEN`, or .dev.vars locally */
  ADMIN_TOKEN?: string;
  /* a secret, set the same way: a Discord channel webhook to tell when a game starts or ends. Optional. */
  DISCORD_WEBHOOK?: string;
}

function announcer(webhookUrl: string | undefined, ctx: ExecutionContext): Announce {
  if (!webhookUrl) return () => {};
  /* waitUntil: the player's upload is answered without waiting on Discord */
  return m => ctx.waitUntil(postToDiscord(webhookUrl, describeMilestone(m)));
}

export default {
  fetch: (req: Request, env: Env, ctx: ExecutionContext) =>
    handleApi(req, { sql: d1Sql(env.DB), adminToken: env.ADMIN_TOKEN, announce: announcer(env.DISCORD_WEBHOOK, ctx) }),
};
