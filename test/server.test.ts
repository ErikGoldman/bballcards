import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../server/api.ts';
import { describeMilestone } from '../server/discord.ts';
import type { Milestone } from '../server/milestones.ts';
import { openEmptyDatabase } from '../server/sqliteFile.ts';
import { replay } from '../src/analytics/replay.ts';
import type { GameHeader, LogEntry, UploadBody } from '../src/analytics/log.ts';
import { playRecorded } from './helpers.ts';

const TOKEN = 'secret';
const sql = openEmptyDatabase();
after(() => sql.close());

const announced: Milestone[] = [];
const request = (path: string, init?: RequestInit, token: string | undefined = TOKEN) =>
  handleApi(new Request('http://test' + path, init), { sql, adminToken: token, announce: m => announced.push(m) });
const post = (body: unknown) => request('/api/log', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
const get = (path: string, sent = TOKEN, required: string | undefined = TOKEN) => request(path, { headers: { authorization: 'Bearer ' + sent } }, required);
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
  /* a late, older batch must not move the game's progress back */

  const log = await getJson('/api/games/' + header.gameId);
  assert.equal(log.entries.length, entries.length);
  assert.equal(log.phase, game.state.phase);
  assert.equal(log.score, game.state.score);
  assert.equal(log.build, header.build);
  assert.deepEqual(replay({ ...header, seed: log.seed }, log.entries), { ok: true });
});

test('a game is announced once when it starts and once when it ends, however it is uploaded', async () => {
  const { header, entries, game } = playRecorded(43);
  announced.length = 0;
  await upload(header, entries.slice(0, 3));
  assert.deepEqual(announced.map(m => m.kind), ['started']);
  await upload(header, entries);
  await upload(header, entries);
  assert.deepEqual(announced.map(m => m.kind), ['started', 'finished']);
  const won = game.state.phase === 'won';
  assert.deepEqual(announced[1], { kind: 'finished', clientId: header.clientId, won, score: game.state.score });
  assert.match(describeMilestone(announced[1]), won ? /won with/ : /lost with/);
});

test('an announcement cannot carry the uploader\'s markup', () => {
  const text = describeMilestone({ kind: 'started', clientId: 'abc', build: '`@everyone` [x](http://y)'.repeat(5), gamesByClient: 2 });
  assert.equal(text, '🏀 player `abc` started their 2nd game (build `@everyone [x](http:/`)');
});

test('stats aggregate across games of one build', async () => {
  for (const seed of [100, 101, 102]) { const r = playRecorded(seed); await upload(r.header, r.entries) }
  const builds = await getJson('/api/builds');
  assert.deepEqual(builds.map((b: { build: string }) => b.build), ['test']);
  const s = await getJson('/api/stats');
  assert.equal(s.games.games, 5);
  assert.equal(s.games.finished, 5);
  const cardNames = s.cards.map((c: { card: string }) => c.card);
  assert.equal(new Set(cardNames).size, cardNames.length, 'one row per card');
  assert.ok(s.cards.length > 0 && s.cards.every((c: { played: number; playable_seen: number }) => c.played <= c.playable_seen));
  assert.ok(s.possessions.reduce((n: number, p: { n: number }) => n + p.n, 0) >= 5);
});

test('malformed uploads are rejected', async () => {
  const { header, entries } = playRecorded(7);
  assert.equal((await post({ entries: entries.slice(0, 2) })).status, 400, 'no header');
  assert.equal((await post({ game: { ...header, gameId: '../etc' }, entries: [] })).status, 400);
  assert.equal((await post({ game: header, entries: [{ seq: -1 }] })).status, 400);
  assert.equal((await request('/api/log', { method: 'POST', body: '{nope' })).status, 400);
});

test('reading data needs the admin token', async () => {
  assert.equal((await get('/api/stats', 'wrong')).status, 401);
  assert.equal((await get('/nope', 'wrong')).status, 404, 'a missing page is not an auth failure');
  assert.equal((await get('/api/stats', 'undefined', undefined)).status, 401, 'closed when no token is configured');
});
