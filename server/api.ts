/* The analytics API: POST /api/log collects play logs, POST /api/tutorial tutorial runs, and the GET routes read them back.
   Web-standard Request and Response only, so it runs in a Worker and under Node's tests alike. */
import type { Sql } from './sql.ts';
import { saveAndFindMilestones, type Announce } from './milestones.ts';
import { saveTutorialRun } from './store.ts';
import { parseTutorialRun, parseUpload } from './validate.ts';
import { builds, gameLog, listGames, stats } from './queries.ts';

const MAX_BODY = 1 << 20;

export interface Api {
  sql: Sql;
  /* the read routes' password; they are closed without one */
  adminToken: string | undefined;
  announce: Announce;
}

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status }
}

const json = (status: number, body: unknown) => Response.json(body, { status });

async function readJson(req: Request): Promise<unknown> {
  const text = await req.text();
  if (text.length > MAX_BODY) throw new HttpError(413, 'body too large');
  try { return JSON.parse(text) } catch { throw new HttpError(400, 'invalid JSON') }
}

/* The GET routes expose everything collected, so with no token configured they are closed rather than open. */
function requireAdmin(req: Request, token: string | undefined) {
  if (!token || req.headers.get('authorization') !== 'Bearer ' + token) throw new HttpError(401, 'unauthorized');
}

async function route(req: Request, { sql, adminToken, announce }: Api): Promise<Response> {
  const url = new URL(req.url), path = url.pathname;

  if (req.method === 'POST' && path === '/api/log') {
    const parsed = parseUpload(await readJson(req));
    if (!parsed.ok) throw new HttpError(400, parsed.error);
    (await saveAndFindMilestones(sql, parsed.body.game, parsed.body.entries)).forEach(announce);
    return json(200, { ok: true });
  }
  if (req.method === 'POST' && path === '/api/tutorial') {
    const parsed = parseTutorialRun(await readJson(req));
    if (!parsed.ok) throw new HttpError(400, parsed.error);
    await saveTutorialRun(sql, parsed.run);
    return json(200, { ok: true });
  }
  if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
  if (!path.startsWith('/api/')) throw new HttpError(404, 'not found');

  requireAdmin(req, adminToken);
  if (path === '/api/builds') return json(200, await builds(sql));
  if (path === '/api/stats') {
    const build = url.searchParams.get('build') ?? String((await builds(sql))[0]?.build ?? '');
    return json(200, await stats(sql, build));
  }
  if (path === '/api/games') return json(200, await listGames(sql, Math.min(500, Number(url.searchParams.get('limit')) || 50)));
  const one = /^\/api\/games\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (one) {
    const log = await gameLog(sql, one[1]);
    if (!log) throw new HttpError(404, 'no such game');
    return json(200, log);
  }
  throw new HttpError(404, 'not found');
}

export async function handleApi(req: Request, api: Api): Promise<Response> {
  try {
    return await route(req, api);
  } catch (err) {
    if (err instanceof HttpError) return json(err.status, { error: err.message });
    console.error(err);
    return json(500, { error: 'internal error' });
  }
}
