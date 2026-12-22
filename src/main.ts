import '@fontsource/bangers/latin-400.css';
import './style.css';
import { createGame, type Game } from './engine/game.ts';
import { mulberry32, randomSeed } from './engine/rng.ts';
import { LOG_SCHEMA, type GameHeader } from './analytics/log.ts';
import { recordGame } from './analytics/recorder.ts';
import { Uploader } from './analytics/uploader.ts';
import { recordTutorial } from './analytics/tutorialLog.ts';
import { TutorialUploader } from './analytics/tutorialUploader.ts';
import { randomId } from './analytics/ids.ts';
import { startApp } from './ui/app.ts';
import type { ObserveTutorial } from './ui/tutorialObserver.ts';

const ANALYTICS_URL = import.meta.env.VITE_ANALYTICS_URL ?? '/api/log';
/* beside the game logs, wherever those go */
const TUTORIAL_URL = new URL('tutorial', new URL(ANALYTICS_URL, location.href)).href;
const CLIENT_ID_KEY = 'isoNight.clientId';

/* localStorage throws in some sandboxed frames; fall back to a per-page id. */
function clientId(): string {
  try {
    const known = localStorage.getItem(CLIENT_ID_KEY);
    if (known) return known;
    const id = randomId();
    localStorage.setItem(CLIENT_ID_KEY, id);
    return id;
  } catch {
    return randomId();
  }
}

const sessionId = randomId();
const client = clientId();
const uploader = new Uploader(ANALYTICS_URL);
const tutorialUploader = new TutorialUploader(TUTORIAL_URL);

function newRecordedGame(): Game {
  const seed = randomSeed();
  const header: GameHeader = {
    schema: LOG_SCHEMA, gameId: randomId(), sessionId, clientId: client, build: __BUILD__,
    seed, startedAt: new Date().toISOString(),
  };
  return recordGame(createGame(mulberry32(seed)), header, (h, entry) => uploader.push(h, entry));
}

const recordTutorialRun: ObserveTutorial = (openedBy, steps) => recordTutorial(
  { runId: randomId(), sessionId, clientId: client, build: __BUILD__, openedBy, startedAt: new Date().toISOString(), steps },
  run => tutorialUploader.push(run));

startApp(newRecordedGame, recordTutorialRun);
