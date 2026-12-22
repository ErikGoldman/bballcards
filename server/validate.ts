/* Checks the fields the server stores in columns or relies on. The rest of each
   entry is kept as opaque JSON, so new client fields need no server change. */
import type { GameHeader, LogEntry, UploadBody } from '../src/analytics/log.ts';
import type { TutorialRun } from '../src/analytics/tutorialLog.ts';

const ID = /^[A-Za-z0-9_-]{1,64}$/;
const MAX_ENTRIES = 100;
const MAX_TUTORIAL_STEPS = 50;

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isId = (v: unknown): v is string => typeof v === 'string' && ID.test(v);
const isInt = (v: unknown): v is number => Number.isInteger(v);
const isShortStr = (v: unknown): v is string => typeof v === 'string' && v.length <= 200;

function headerError(h: Obj): string | null {
  if (!isId(h.gameId) || !isId(h.sessionId) || !isId(h.clientId)) return 'bad ids';
  if (!isInt(h.schema) || !isInt(h.seed)) return 'bad schema or seed';
  if (!isShortStr(h.build) || !isShortStr(h.startedAt)) return 'bad build or startedAt';
  return null;
}

function entryError(e: unknown): string | null {
  if (!isObj(e)) return 'entry is not an object';
  if (!isInt(e.seq) || e.seq < 0 || !isInt(e.ms)) return 'bad seq or ms';
  if (!isObj(e.action) || !isShortStr(e.action.type)) return 'bad action';
  if (e.action.type === 'play' && !isShortStr(e.action.card)) return 'bad card';
  if (!isObj(e.state) || !isShortStr(e.state.phase) || !isInt(e.state.score)) return 'bad state';
  return null;
}

export type Parsed = { ok: true; body: UploadBody } | { ok: false; error: string };

export function parseUpload(x: unknown): Parsed {
  if (!isObj(x)) return { ok: false, error: 'body is not an object' };
  if (!isObj(x.game)) return { ok: false, error: 'missing game' };
  const err = headerError(x.game);
  if (err) return { ok: false, error: err };
  if (!Array.isArray(x.entries) || x.entries.length > MAX_ENTRIES) return { ok: false, error: 'bad entries' };
  for (const e of x.entries) {
    const err = entryError(e);
    if (err) return { ok: false, error: err };
  }
  return { ok: true, body: { game: x.game as unknown as GameHeader, entries: x.entries as LogEntry[] } };
}

function tutorialRunError(r: Obj): string | null {
  if (!isId(r.runId) || !isId(r.sessionId) || !isId(r.clientId)) return 'bad ids';
  if (!isInt(r.schema)) return 'bad schema';
  if (!isShortStr(r.build) || !isShortStr(r.startedAt) || !isShortStr(r.openedBy)) return 'bad build, startedAt or openedBy';
  if (!Array.isArray(r.steps) || r.steps.length > MAX_TUTORIAL_STEPS || !r.steps.every(isShortStr)) return 'bad steps';
  if (!Array.isArray(r.shownMs) || !r.shownMs.length || r.shownMs.length > r.steps.length || !r.shownMs.every(isInt)) return 'bad shownMs';
  if (r.outcome === null ? r.endedMs !== null : !isShortStr(r.outcome) || !isInt(r.endedMs)) return 'bad outcome or endedMs';
  return null;
}

export type ParsedTutorialRun = { ok: true; run: TutorialRun } | { ok: false; error: string };

export function parseTutorialRun(x: unknown): ParsedTutorialRun {
  if (!isObj(x)) return { ok: false, error: 'body is not an object' };
  const error = tutorialRunError(x);
  return error ? { ok: false, error } : { ok: true, run: x as unknown as TutorialRun };
}
