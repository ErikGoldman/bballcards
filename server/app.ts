/* Serves the built game from dist/ and collects analytics into SQLite. */
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, join, normalize, resolve, sep } from 'node:path';
import { openDb, type Db } from './db.ts';
import { parseUpload } from './validate.ts';
import { builds, gameLog, listGames, stats } from './queries.ts';

const MAX_BODY = 1 << 20;
const STATIC_ROOT = resolve(import.meta.dirname, '../dist');
const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.ico': 'image/x-icon',
};

class HttpError extends Error {
  readonly status: number;
  constructor(status: number, message: string) { super(message); this.status = status }
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.writeHead(status, { 'content-type': 'application/json' });
  res.end(JSON.stringify(body));
}

async function readJson(req: IncomingMessage): Promise<unknown> {
  const chunks: Buffer[] = []; let size = 0;
  for await (const chunk of req as AsyncIterable<Buffer>) {
    size += chunk.length;
    if (size > MAX_BODY) throw new HttpError(413, 'body too large');
    chunks.push(chunk);
  }
  try { return JSON.parse(Buffer.concat(chunks).toString('utf8')) } catch { throw new HttpError(400, 'invalid JSON') }
}

function requireAdmin(req: IncomingMessage, token: string | undefined) {
  if (token && req.headers.authorization !== 'Bearer ' + token) throw new HttpError(401, 'unauthorized');
}

async function serveStatic(path: string, res: ServerResponse) {
  let file: string, data: Buffer;
  try {
    file = normalize(join(STATIC_ROOT, path === '/' ? 'index.html' : decodeURIComponent(path)));
    if (!file.startsWith(STATIC_ROOT + sep)) throw new Error('outside root');
    data = await readFile(file);
  } catch {
    throw new HttpError(404, 'not found');
  }
  res.writeHead(200, { 'content-type': TYPES[extname(file)] ?? 'application/octet-stream' });
  res.end(data);
}

async function route(db: Db, adminToken: string | undefined, req: IncomingMessage, res: ServerResponse) {
  const url = new URL(req.url ?? '/', 'http://localhost');
  const path = url.pathname;

  if (req.method === 'POST' && path === '/api/log') {
    const parsed = parseUpload(await readJson(req));
    if (!parsed.ok) throw new HttpError(400, parsed.error);
    db.saveLog(parsed.body.game, parsed.body.entries);
    return sendJson(res, 200, { ok: true });
  }
  if (req.method !== 'GET') throw new HttpError(405, 'method not allowed');
  if (!path.startsWith('/api/')) return serveStatic(path, res);

  requireAdmin(req, adminToken);
  if (path === '/api/builds') return sendJson(res, 200, builds(db));
  if (path === '/api/stats') {
    const build = url.searchParams.get('build') ?? String(builds(db)[0]?.build ?? '');
    return sendJson(res, 200, stats(db, build));
  }
  if (path === '/api/games') return sendJson(res, 200, listGames(db, Math.min(500, Number(url.searchParams.get('limit')) || 50)));
  const one = /^\/api\/games\/([A-Za-z0-9_-]{1,64})$/.exec(path);
  if (one) {
    const log = gameLog(db, one[1]);
    if (!log) throw new HttpError(404, 'no such game');
    return sendJson(res, 200, log);
  }
  throw new HttpError(404, 'not found');
}

/* adminToken, if set, is required as a Bearer token on every GET /api route: they expose the collected data. */
export function startServer(opts: { port: number; dbPath: string; adminToken?: string }) {
  const db = openDb(opts.dbPath);
  const server = createServer((req, res) => {
    route(db, opts.adminToken, req, res).catch(err => {
      if (err instanceof HttpError) return sendJson(res, err.status, { error: err.message });
      console.error(err);
      sendJson(res, 500, { error: 'internal error' });
    });
  });
  server.listen(opts.port);
  return { server, db };
}

