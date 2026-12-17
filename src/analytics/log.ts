/* The analytics log format. A game log is a header plus one entry per player action.
   Each entry carries what the player saw and the resulting state, so a game can be read
   back after the rules change. The card definitions themselves are found from the header's
   build; with that build's code a game also replays exactly from its seed (see replay.ts). */
import type { CardId } from '../engine/rules.ts';
import type { Effect, Forecast, GameEvent, GameState } from '../engine/game.ts';
import type { DistributiveOmit } from '../types.ts';

/* Bump when the shape of GameHeader or LogEntry changes incompatibly. */
export const LOG_SCHEMA = 2;

export interface GameHeader {
  schema: number;
  gameId: string;
  /* one page load; several games can share it */
  sessionId: string;
  /* anonymous id kept in localStorage, to tell returning players apart */
  clientId: string;
  /* git commit the client was built from; see vite.config.ts */
  build: string;
  seed: number;
  startedAt: string;
}

export type Action =
  | { type: 'start' }
  | { type: 'play'; index: number; card: CardId }
  | { type: 'endBeat' }
  | { type: 'shoot' }
  | { type: 'next' };

export interface CardOption {
  card: CardId;
  cost: number;
  playable: boolean;
  reason?: string;
  effect: Effect;
}

/* What the player could see when they chose the action. Null outside the play phase. */
export interface Decision {
  hand: CardOption[];
  forecast: Forecast;
  pressLeft: number;
  lockdown: number;
}

export type LoggedEvent = DistributiveOmit<GameEvent, 's'>;

/* path -> [before, after]; see diff.ts */
export type Changes = Record<string, [unknown, unknown]>;

export interface LogEntry {
  seq: number;
  /* milliseconds since the game was created */
  ms: number;
  action: Action;
  decision: Decision | null;
  events: LoggedEvent[];
  changes: Changes;
  state: GameState;
}

/* What the client posts to the server. */
export interface UploadBody {
  game: GameHeader;
  entries: LogEntry[];
}
