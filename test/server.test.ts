import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import type { AddressInfo } from 'node:net';
import { startServer } from '../server/app.ts';
import { replay } from '../src/analytics/replay.ts';
import type { GameHeader, LogEntry, UploadBody } from '../src/analytics/log.ts';
import { playRecorded } from './helpers.ts';

const TOKEN = 'secret';
const { server, db } = startServer({ port: 0, dbPath: ':memory:', adminToken: TOKEN });
const base = 'http://localhost:' + (server.address() as AddressInfo).port;
after(() => { server.close(); db.db.close() });

const post = (body: unknown) => fetch(base + '/api/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (path: string, token = TOKEN) => fetch(base + path, { headers: { authorization: 'Bearer ' + token } });
/* response shapes are asserted field by field below */
const getJson = async (path: string): Promise<any> => (await get(path)).json();

async function upload(header: GameHeader, entries: LogEntry[], batch = 8) {
  for (let i = 0; i < entries.length; i += batch) {
    const body: UploadBody = { game: header, entries: entries.slice(i, i + batch) };
    assert.equal((await post(body)).status, 200);
  }
}

test('a game uploaded in batches comes back whole and replays', async () => {
  const { header, entries, game } = playRecorded(42);
  await upload(header, entries);
  await upload(header, entries.slice(0, 5));

  const log = await getJson('/api/games/' + header.gameId);
  assert.equal(log.entries.length, entries.length);
  assert.equal(log.phase, game.state.phase);
  assert.equal(log.score, game.state.score);
  assert.equal(log.build, header.build);
  assert.deepEqual(replay({ ...header, seed: log.seed }, log.entries), { ok: true });
});

test('stats aggregate across games of one build', async () => {
  for (const seed of [100, 101, 102]) { const r = playRecorded(seed); await upload(r.header, r.entries) }
  const builds = await getJson('/api/builds');
  assert.deepEqual(builds.map((b: { build: string }) => b.build), ['test']);
  const s = await getJson('/api/stats');
  assert.equal(s.games.games, 4);
  assert.equal(s.games.finished, 4);
  const cardNames = s.cards.map((c: { card: string }) => c.card);
  assert.equal(new Set(cardNames).size, cardNames.length, 'one row per card');
  assert.ok(s.cards.length > 0 && s.cards.every((c: { played: number; playable_seen: number }) => c.played <= c.playable_seen));
  assert.ok(s.possessions.reduce((n: number, p: { n: number }) => n + p.n, 0) >= 4);
});

test('malformed uploads are rejected', async () => {
  const { header, entries } = playRecorded(7);
  assert.equal((await post({ entries: entries.slice(0, 2) })).status, 400, 'no header');
  assert.equal((await post({ game: { ...header, gameId: '../etc' }, entries: [] })).status, 400);
  assert.equal((await post({ game: header, entries: [{ seq: -1 }] })).status, 400);
  const res = await fetch(base + '/api/log', { method: 'POST', body: '{nope' });
  assert.equal(res.status, 400);
});

test('reading data needs the admin token', async () => {
  assert.equal((await get('/api/stats', 'wrong')).status, 401);
});
