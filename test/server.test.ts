import { test, after } from 'node:test';
import assert from 'node:assert/strict';
import { handleApi } from '../server/api.ts';
import { describeMilestone } from '../server/discord.ts';
import type { Milestone } from '../server/milestones.ts';
import { openEmptyDatabase } from '../server/sqliteFile.ts';
import { replay } from '../src/analytics/replay.ts';
import type { GameHeader, LogEntry, UploadBody } from '../src/analytics/log.ts';
import { recordTutorial, type TutorialRun } from '../src/analytics/tutorialLog.ts';
import type { TutorialOutcome } from '../src/ui/tutorialObserver.ts';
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

/* Records a trip through a three-step tutorial that takes a second a step, keeping every version the uploader would send. */
function recordedTutorial(runId: string, stepsShown: number, outcome: TutorialOutcome | null): TutorialRun[] {
  const versions: TutorialRun[] = [];
  let clock = 0;
  const observer = recordTutorial(
    { runId, sessionId: 's1', clientId: 'c1', build: 'test', openedBy: 'firstVisit', startedAt: new Date(0).toISOString(), steps: ['One', 'Two', 'Three'] },
    run => versions.push(run), () => clock += 1000);
  for (let i = 0; i < stepsShown; i++) observer.onStep(i);
  if (outcome) observer.onEnd(outcome);
  return versions;
}
const postTutorial = (body: unknown) => request('/api/tutorial', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });

test('tutorial runs keep their furthest version and add up to a funnel', async () => {
  const finished = recordedTutorial('t1', 3, 'finished'), skipped = recordedTutorial('t2', 2, 'skipped'), left = recordedTutorial('t3', 1, null);
  for (const run of [...finished, ...skipped, ...left]) assert.equal((await postTutorial(run)).status, 200);
  /* late, older versions must not move a run back */
  for (const run of [finished[0], finished[2], skipped[1]]) assert.equal((await postTutorial(run)).status, 200);

  const { tutorial } = await getJson('/api/stats?build=test');
  assert.deepEqual(tutorial.runs, [{ opened_by: 'firstVisit', runs: 3, finished: 1, skipped: 1, left_open: 1, avg_seconds_to_finish: 4 }]);
  assert.deepEqual(tutorial.steps, [
    { opened_by: 'firstVisit', step: 1, title: 'One', shown: 3, skipped_here: 0, left_here: 1, avg_seconds: 1 },
    { opened_by: 'firstVisit', step: 2, title: 'Two', shown: 2, skipped_here: 1, left_here: 0, avg_seconds: 1 },
    { opened_by: 'firstVisit', step: 3, title: 'Three', shown: 1, skipped_here: 0, left_here: 0, avg_seconds: 1 },
  ]);
});

test('malformed tutorial runs are rejected', async () => {
  const [run] = recordedTutorial('t9', 1, null);
  assert.equal((await postTutorial({ ...run, runId: '../etc' })).status, 400);
  assert.equal((await postTutorial({ ...run, shownMs: [] })).status, 400, 'nothing shown');
  assert.equal((await postTutorial({ ...run, shownMs: [0, 1, 2, 3] })).status, 400, 'more shown than there are steps');
  assert.equal((await postTutorial({ ...run, outcome: 'finished' })).status, 400, 'ended with no time');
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
