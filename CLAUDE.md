# Iso Night

A prototype deckbuilder about one-on-one basketball offense, in the spirit of Slay the Spire. The player only ever has the ball. This file is the handoff from the design conversation: what exists, the current rules, what the designer likes, and what is still undecided.

## Files and commands

A TypeScript project built with Vite. Node 24 or newer runs the `.ts` files directly (type stripping), so the sim, tests and server need no build step.

- `npm run dev`: the game with hot reload. Analytics posts are proxied to `localhost:8787`, so run `npm run serve` alongside to collect them.
- `npm run build`: type-checks (`tsconfig.json` for the browser, `tsconfig.node.json` for node code) and builds into `dist/`.
- `npm run serve`: serves `dist/` and collects analytics into SQLite (`node:sqlite`, no dependencies). Env: `PORT` (8787), `DB_PATH` (`data/iso-night.db`), `ADMIN_TOKEN` (if set, required as `Authorization: Bearer` on every `GET /api` route).
- `npm run sim -- [runs] [target] [possessions]`: balance and robustness check (`SHOOT_AT` env sets the bots' shot threshold). It imports the engine directly.
- `npm test`: replay and server tests.
- `npm run report [build]`: prints play stats from the database.

## How the code is laid out

- **Engine** (`src/engine/`): pure rules, no DOM or THREE, typed. `game.ts` has `createGame(rng, saved)`, which returns `state`, `playCard(i)`, `endBeat()`, `shoot()`, `next()`, `canPlay(i)`, `costOf(id)`, `effectOf(id)`, `forecast()`, `fork()` and a few helpers. Actions return a list of events that the view animates. `rng.ts` is the seeded RNG every game uses.
- **Tuning** lives in `T`, the defender's looks in `LOOKS`, cards in `CARDS`, the starter deck in `DECK`, all in `src/engine/rules.ts`. Adding a card means adding its id to the `CardId` union, its entry in `CARDS`, and any special case in `effectOf`.
- **UI** (`src/ui/app.ts`): `renderHUD`, `renderBeat`, `renderChips` (includes `shotMeter`), `renderHand`, `renderInfo`, `renderAct`, `renderSheet`. "Play again" builds a new game, with a new seed, through the factory passed to `startApp`.
- **3D view** (`src/ui/view3d.ts`): cosmetic. It reads `snap()` from the engine and plays event animations. three.js r128 is bundled from npm. It falls back to a flat 2D court if WebGL is unavailable.
- **Layout**: `src/style.css`. Phone first, a roomier tier at 720px, and a two-column desktop layout at 1100px.

## Analytics

- **What is logged** (`src/analytics/log.ts`): per game, a header with the seed, an anonymous client id (localStorage), a session id (page load) and the build: the git commit the bundle was built from, with `-dirty` if there were uncommitted changes, or `dev` with no commits. For every action that changed something: the action, what the player saw when choosing (each card in hand with cost, playability and reason, and its live effect; the shot forecast; Pressure left), the engine events, a path-level diff of the state, and the full state after.
- **Reading old games**: entries carry the state and each card's live cost and effect, so they say what happened even after card values change. For the card definitions themselves, check out the game's build; with that code, `replay()` in `src/analytics/replay.ts` re-runs a game exactly from its seed and actions. Deploy only committed builds, since a `-dirty` build cannot be traced to exact code.
- **Recording** (`recorder.ts`) wraps a `Game`, so the UI is unaware of it. **Uploading** (`uploader.ts`) is best effort: it batches entries with the small game header, keeps them queued while offline, and beacons them when the tab is hidden. The server ignores a repeated `(gameId, seq)`, so resending is safe. Set `VITE_ANALYTICS_URL` at build time to post somewhere other than `/api/log` on the same origin (the server sends no CORS headers yet).
- **Storage** (`server/db.ts`): tables `games` (one row each, with its build and the latest phase and score) and `entries` (one row per action, whole entry as JSON). Query with SQLite's JSON functions; `server/queries.ts` has examples. Stats are always split by build.
- **Read API**: `GET /api/builds`, `GET /api/stats?build=<build>` (default: newest), `GET /api/games?limit=`, `GET /api/games/<id>` (header fields and every entry).
- If `LOG_SCHEMA` changes shape, bump it so old rows can be told apart.

## Current rules

- **Goal**: score `T.target` points (12) in `T.poss` possessions (7) against one defender, The Gambler. The game is lost as soon as the target is out of reach: when the best shot (`T.pts`, a three today) on every possession left would still fall short. Running out of possessions is the same rule with none left.
- **Beats**: a possession is up to 3 beats. Each beat you draw 5 cards, get 3 energy, and the defender shows a look. Your hand is discarded at the end of the beat.
- **Space**: the good thing you build. It carries between beats within a possession. Each point is +5% on your shot. Drive spends it.
- **Position**: Arc, Mid or Paint. It carries between beats. You start each possession at the Arc and only move with cards.
- **Shot**: base for the zone, plus 5% per Space, plus the lean bonus, minus Close Out, capped per zone.

  | Zone | Points | Base | Ceiling | Lean bonus |
  |---|---|---|---|---|
  | Arc | 3 | 5% | 50% | +15% |
  | Mid | 2 | 35% | 80% | +30% |
  | Paint | 2 | 55% | 90% | +15% |

- **Set shot**: from the Arc only, each unspent energy when you shoot adds +10% and lifts the ceiling by the same amount, up to 80%.
- **Pressure**: each look brings a Pressure number. Cards reduce it. If any is left when the beat settles, you lose half your Space, rounded against you, and with 0 Space he steals the ball. Shooting settles the current beat first.
- **Looks** (Pressure plus one rule for that beat): Reach In (dribble moves cost 1 more), Body Up (Drive costs 2 more Space), Wall Up (no Drive), Close Out (shots 15% worse except in the Paint), Sag Off (first 3 Space made is lost), Trap (draw 1 fewer).
- **Lean**: a status on the defender. It gives the shot bonus above and lasts until a card uses it.
- **Lockdown**: his Pressure goes up by 1 every 3 possessions.

### Starter deck (15 cards)

| Card | Cost | Effect |
|---|---|---|
| Crossover x2 | 1 | +3 Space, or +5 as the first card this beat. He leans. |
| In-and-Out | 1 | He leans. Draw 1. |
| Hesitation | 1 | Double the Space you made this beat. |
| Drive x2 | 0 | Spend 3 Space to move in a zone. If he is leaning, use the lean instead. |
| Snatch Back | 1 | Use his lean: +7 Space. |
| Spin Move | 2 | Use his lean: clear all his Pressure. Not leaning: -2 Pressure. |
| Stepback x2 | 1 | +5 Space. Move out a zone. Inside the Arc only. |
| Back It Out | 1 | -6 Pressure. Move out a zone. Inside the Arc only. |
| Protect the Ball x2 | 1 | -5 Pressure. |
| Pump Fake | 0 | Only when his Pressure is higher than your Space: he leans. |
| Size Up | 1 | Draw 2. Free as the first card this beat. |

## What the designer likes (keep these)

- The gamble of pushing your luck or stopping early.
- Choosing which card to play first when several have a first-card bonus.
- Banking a lean, spending it, or keeping it for the shot.
- Driving or backing out in response to the defender's look.
- Persistence between beats: getting out of a situation you put yourself in.
- Pressure as "avoid something bad" and Space as "make something good happen".

## Design principles that came out of the conversation

- Keep the concept count low. Add layers one at a time, and only if the core is fun without them.
- Cards should not be plain plus or minus on a number. Order and state should matter.
- The defender must create a problem the player has to solve, as enemies do in Slay the Spire.
- Winning a beat must not mean "got closer to the basket". A three-point shooter build has to be viable.
- Use two terms, Space and Pressure. Earlier names (Open, Shake, Coverage, Guard, Advantage) were removed.

## Open decisions (discussed, not implemented)

1. **Pressure should not be negative Space.** The designer wants ignoring Pressure to be a short-term gain against a long-term cost, like taking damage in Slay the Spire. Proposal on the table: a game-long **Composure** bar of about 20. Uncleared Pressure comes off Composure point for point and never touches Space. At 0 Composure he steals the ball and it refills partway.
2. **Does shooting settle the look or dodge it?** Today shooting settles it. The designer read it as "Pressure only hits the next beat". Dodging feeds the stop-early gamble but makes last-beat Pressure meaningless.
3. **If Composure goes in**: what happens at 0, whether anything restores it, and whether Pump Fake's condition should change (for example "only when he brings 5 or more Pressure").
4. **Set shot tuning**: +10% per energy may make an 80% three too common. 7% is the fallback.

## Layers cut for now, to add back later

Momentum, Heat, make it take it (a highlight bucket keeps the possession), defender Stamina and fouls, defender memory and counter moves, Exert and Tired Legs, passives, multiple decks, a second defender (The Wall), reward picks between games, and a run structure.

## Balance notes

- `sim/sim.ts` has two bots: one searches every order of plays within a beat, one plays left to right. At 12 in 7 over the default 600 games the searching bot wins 41.0% and the left-to-right bot 7.5% (38.1% and 7.8% over 3000).
- The searching bot does not plan across beats, so it understates the set shot and midrange pull-up.
- Besides wins and plays, the sim reports per bot: steals, which beat the shot came on, the share of shots at the zone's cap (`forecast().pct` equal to `forecast().cap`, so the set shot's lifted ceiling counts), and wasted Space (`forecast().spare`: Space held at the shot above what reached the cap). Measured over 600 games:

  | | Searching bot | Left-to-right bot |
  |---|---|---|
  | Shots by zone | 67% Arc, 24% Mid, 9% Paint | 59% Arc, 31% Mid, 10% Paint |
  | Possessions stolen | 6.7% | 18.5% |
  | Shot on beat 1 / 2 / 3 | 16.6% / 45.6% / 37.9% | 6.7% / 15.4% / 78.0% |
  | Shots at the cap | 73.4% (Arc 67.0%, Mid 93.7%, Paint 67.9%) | 42.3% (Arc 47.0%, Mid 38.5%, Paint 26.1%) |
  | Wasted Space per shot | 1.55 (2.11 per capped shot) | 0.95 (2.24 per capped shot) |

- Read the cap and beat numbers with the bots' shot rule in mind: before the last beat they shoot as soon as the shot is at its cap (or `SHOOT_AT` is met), so an early shot is at the cap almost by construction. Wasted Space is what the bot overshot by within the beat it capped.
