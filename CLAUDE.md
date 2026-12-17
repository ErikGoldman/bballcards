# Iso Night

A prototype deckbuilder about one-on-one basketball offense, in the spirit of Slay the Spire. The player only ever has the ball. This file is the handoff from the design conversation: what exists, the current rules, what the designer likes, and what is still undecided.

## Files and commands

A TypeScript project built with Vite, deployed as a Cloudflare Worker with a D1 database. Node 24 or newer runs the `.ts` files directly (type stripping), so the sim, tests and scripts need no build step.

- `npm run dev`: the game with hot reload. Analytics posts are proxied to `localhost:8787`, so run `npm run serve` alongside to collect them.
- `npm run build`: type-checks (`tsconfig.json` for the browser, `tsconfig.node.json` for node code) and builds into `dist/`.
- `npm run serve`: builds, then runs the Worker locally with Wrangler on port 8787: the game from `dist/` plus the analytics API, with a local D1 database kept under `.wrangler/`. The read API's token comes from `.dev.vars` (`ADMIN_TOKEN=...`, not committed).
- `npm run deploy`: refuses if anything is uncommitted, then builds, applies new migrations to the deployed database and deploys. One-time setup: `npx wrangler login`, `npx wrangler d1 create iso-night` (put the id it prints in `wrangler.jsonc`), `npx wrangler secret put ADMIN_TOKEN`. Optional: `npx wrangler secret put DISCORD_WEBHOOK` (a Discord channel webhook URL) to be pinged when a game starts or ends.
- `npm run pull`: copies the deployed database to `data/iso-night-live.db` (`-- --local` copies the local one instead).
- `npm run sim -- [runs] [target] [possessions]`: balance and robustness check (`SHOOT_AT` env sets the bots' shot threshold). It imports the engine directly.
- `npm run sim:ahead -- [runs] [target] [possessions]`: the same check with the slow look-ahead bot only (`BOTS` env picks bots: `plan`, `first`, `ahead`).
- `npm test`: engine, replay, preview and API tests. The API tests run the same handler against an in-memory SQLite database built from `migrations/`.
- `npm run report [build]`: prints play stats from a SQLite file: the pulled copy by default, or `DB_PATH`. Games recorded before the move to Cloudflare are in `data/iso-night.db`.

## How the code is laid out

- **Engine** (`src/engine/`): pure rules, no DOM or THREE, typed. `game.ts` has `createGame(rng, saved)`, which returns `state`, `playCard(i)`, `endBeat()`, `shoot()`, `next()`, `canPlay(i)`, `costOf(id)`, `effectOf(id)`, `forecast()`, `fork()` and a few helpers. Actions return a list of events that the view animates. `rng.ts` is the seeded RNG every game uses.
- **Tuning** lives in `T`, the defender's looks in `LOOKS`, cards in `CARDS`, the starter deck in `DECK`, all in `src/engine/rules.ts`. Adding a card means adding its id to the `CardId` union, its entry in `CARDS`, any special case in `effectOf`, and its placeholder art in `CARD_ART` (`src/ui/art.ts`).
- **UI** (`src/ui/app.ts`): `renderHUD` (top bar: score to go and possessions left), `renderBeats` (beat tracker and this beat's rule), `renderTiles` (Energy, Pressure, Space and Position tiles, built once by `buildTiles` and refilled), `renderShot` (`shotMeter`), `renderHand`, `renderInfo` (the highlighted card's text), `renderAct` (End beat and Shoot), `renderSheet`. Cards are played by dragging them out of the hand; a tap or click only selects, to preview. "Play again" builds a new game, with a new seed, through the factory passed to `startApp`.
- **Card previews** (`src/ui/preview.ts`): hovering, selecting or dragging a card plays it on a `fork()` and shows the difference on Energy, Space, Pressure, zone, lean and the shot. The readout leaves out the hand on purpose, since a fork keeps the real deck order and would reveal draws. `test/preview.test.ts` checks that previews change nothing, log nothing and leave the rng alone.
- **Drag to play** (`src/ui/drag.ts`): pointer events, so mouse and touch both work; releasing above the hand plays the card. A press that moves less than 8px is a tap and selects, as before.
- **Tutorial** (`src/ui/tutorial.ts`): ten steps, each spotlighting one part of the play screen (the last poses the defender leaning through `demonstrateLean`); the steps themselves are `tutorialSteps()` in `app.ts`. There is no intro screen: the game starts on load, and on a player's first visit the tutorial runs on the first beat in place of the beat announcement, then sets `isoNight.tutorialSeen` in localStorage. The ? button runs it again.
- **Game over** (`gameOverSheet` in `app.ts`): a win or a loss gets its own sheet (verdict, final score, why, and the last possession as a footnote), apart from the between-possession summary. A win pops the verdict in and drops confetti (`src/ui/confetti.ts`) once per game; skipped under reduced motion.
- **Beat announcement** (`src/ui/beatReveal.ts`): when a beat starts, the new look pops up over the court with the beat marker stepping forward, then shrinks into the beat bar. Skipped under reduced motion. The End beat button pulses (`.nudge`) when energy is 0 or no card in hand is playable.
- **3D view** (`src/ui/view3d.ts`): cosmetic. It reads `snap()` from the engine and plays event animations, and keeps `himStatus` (the lean badge) over the defender's head. three.js r128 is bundled from npm. It falls back to a flat 2D court if WebGL is unavailable.
- **Art** (`src/ui/art.ts`): placeholders only. Each card's art panel comes from its `CARD_ART` entry (a tone and an icon) through `cardArt()`, and the defender's portrait from `defenderPortrait()`; swap those for real images.
- **Layout and skin**: `src/style.css`, which starts with the palette, shape and size tokens (sizes change per tier by overriding the tokens), then one section per component, then the tiers. Phone first: one column, with the shot meter and End beat / Shoot right under it, the hand at the bottom, and the info line floating over the bottom of the court. From 720px the court is the stage: the stat tiles sit on it at the left, the shot meter with End beat and Shoot (`#side`) at the right, the last event at the top, and the info line and a full-width hand below. The overlays are grid items sharing the stage's grid area, not children of `#stage`, so the phone can give them their own rows. Display face: Bangers, bundled from `@fontsource/bangers`.

## Analytics

- **What is logged** (`src/analytics/log.ts`): per game, a header with the seed, an anonymous client id (localStorage), a session id (page load) and the build: the git commit the bundle was built from, with `-dirty` if there were uncommitted changes, or `dev` with no commits. For every action that changed something: the action, what the player saw when choosing (each card in hand with cost, playability and reason, and its live effect; the shot forecast; Pressure left), the engine events, a path-level diff of the state, and the full state after.
- **Reading old games**: entries carry the state and each card's live cost and effect, so they say what happened even after card values change. For the card definitions themselves, check out the game's build; with that code, `replay()` in `src/analytics/replay.ts` re-runs a game exactly from its seed and actions. Deploy only committed builds, since a `-dirty` build cannot be traced to exact code.
- **Recording** (`recorder.ts`) wraps a `Game`, so the UI is unaware of it. **Uploading** (`uploader.ts`) is best effort: it holds a game back until the player's first action (a game is dealt on every page load, so an untouched one is only a visit), then batches entries with the small game header, keeps them queued while offline, and beacons them when the tab is hidden. The server ignores a repeated `(gameId, seq)`, so resending is safe. Set `VITE_ANALYTICS_URL` at build time to post somewhere other than `/api/log` on the same origin (the server sends no CORS headers yet).
- **Storage**: tables `games` (one row each, with its build and the latest phase and score) and `entries` (one row per action, whole entry as JSON), defined in `migrations/`; a schema change is a new numbered file there. Query with SQLite's JSON functions; `server/queries.ts` has examples. Stats are always split by build.
- **Server** (`server/`): `api.ts` is the whole API as a function from a web `Request` to a `Response`, over the small `Sql` interface in `sql.ts`. `worker.ts` gives it D1 (`d1.ts`); the tests and the report give it a SQLite file (`sqliteFile.ts`). Static files never reach the Worker: Cloudflare serves `dist/` first. `store.ts` writes an upload in three statements however many entries it holds, because a free Worker gets 50 D1 queries per request.
- **Discord pings** (`server/milestones.ts`, `server/discord.ts`): an upload that creates a game or first takes it to won or lost is a milestone, found by comparing the game's row before and after the save, so resends do not ping twice. The Worker posts each to the `DISCORD_WEBHOOK` secret, if set, without holding up the upload; a failed ping is logged and dropped. An abandoned game never pings an ending. To try it locally, put `DISCORD_WEBHOOK=...` in `.dev.vars`.
- **Read API** (every route needs `Authorization: Bearer <ADMIN_TOKEN>`, and is closed if no token is configured): `GET /api/builds`, `GET /api/stats?build=<build>` (default: newest), `GET /api/games?limit=`, `GET /api/games/<id>` (header fields and every entry).
- If `LOG_SCHEMA` changes shape, bump it so old rows can be told apart.

## Current rules

- **Goal**: score `T.target` points (6) in `T.poss` possessions (4) against one defender, The Gambler. The game is lost as soon as the target is out of reach: when the best shot (`T.pts`, a three today) on every possession left would still fall short. Running out of possessions is the same rule with none left.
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
- **Due**: rubber banding for cold streaks. A missed shot banks a fifth of its percentage (`T.dueShare`) as Due, which is added to the next shot and its ceiling (never past 100%). Misses stack; a make clears it. A steal does not change it. It is shown as its own segment on the shot meter, so the displayed percentage is always the real chance.
- **Lean**: a status on the defender. It gives the shot bonus above and lasts until a card removes it.

### Starter deck (15 cards)

| Card | Cost | Effect |
|---|---|---|
| Crossover x2 | 1 | +3 Space, or +5 as the first card this beat. Add lean. |
| In-and-Out | 1 | Add lean. Draw 1. |
| Hesitation | 1 | Double the Space you made this beat. |
| Drive x2 | 0 | Spend 3 Space to move in a zone. If he is leaning, remove the lean instead. |
| Snatch Back | 1 | Remove lean: +7 Space. |
| Spin Move | 2 | Remove lean and clear all Pressure. Not leaning: -2 Pressure. |
| Stepback x2 | 1 | +5 Space. Move out a zone. Inside the Arc only. |
| Back It Out | 1 | -6 Pressure. Move out a zone. Inside the Arc only. |
| Protect the Ball x2 | 1 | -5 Pressure. |
| Pump Fake | 0 | Only when his Pressure is higher than your Space: add lean. |
| Size Up | 1 | Draw 2. Free as the first card this beat. |

## What the designer likes (keep these)

- The gamble of pushing your luck or stopping early.
- Choosing which card to play first when several have a first-card bonus.
- Banking a lean, spending it, or keeping it for the shot.
- Driving or backing out in response to the defender's look.
- Persistence between beats: getting out of a situation you put yourself in.
- Pressure as "avoid something bad" and Space as "make something good happen".
- An occasional beat with nothing worth playing is fine; that is why a possession has three. Dead plays (a card played for no effect) are also left allowed, since synergies sometimes need them.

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
5. **Run structure (direction agreed, not designed).** Games are short (6 in 4) so there are more card picks between them. Luck should be amortized across a run, not within a game: a game is usually won, and how well it was won or lost carries forward (for example spare possessions buying a better reward, or a run-long resource such as Composure taking the damage). Difficulty ramps across games, which is the job Lockdown did within one.

## Layers cut for now, to add back later

Lockdown (his Pressure rose by 1 every 3 possessions; removed when games were shortened to 4 possessions), Momentum, Heat, make it take it (a highlight bucket keeps the possession), defender Stamina and fouls, defender memory and counter moves, Exert and Tired Legs, passives, multiple decks, a second defender (The Wall), reward picks between games, and a run structure.

## Balance notes

- `sim/sim.ts` has two bots: one searches every order of plays within a beat, one plays left to right. At 6 in 4 with Due the searching bot wins 64.5% and the left-to-right bot 32.2% (3000 games); before Due they won 58.2% and 29.0%. At the earlier 12 in 7 with Lockdown they won 38.1% and 7.8%.
- The searching bot does not plan across beats, so it understates the set shot and midrange pull-up.
- **Look-ahead bot** (`sim/solver.ts`, `npm run sim:ahead -- [runs]`): scores every line by the chance of winning the game, worked out backwards from the end, so it weighs staying a beat against shooting, knows what the score requires and accounts for Due. It reads the engine, so a rule change needs no retraining. It is near-optimal, not optimal; its header comment lists the approximations. About 2 minutes for 300 games, nearly all of it up front. At 6 in 4 with Due it wins 94.0% of 300 games (its own estimate: 92.1%), taking 796 of 798 shots from the Arc and 85% of them on beat 3.
- Besides wins and plays, the sim reports per bot: steals, which beat the shot came on, the share of shots at the zone's cap (`forecast().pct` equal to `forecast().cap`, so the set shot's lifted ceiling counts), and wasted Space (`forecast().spare`: Space held at the shot above what reached the cap). Measured over 600 games at 12 in 7 with Lockdown (at 6 in 4 the shape is the same: 76.5% of the searching bot's shots at the cap, Mid 96.0%):

  | | Searching bot | Left-to-right bot |
  |---|---|---|
  | Shots by zone | 67% Arc, 24% Mid, 9% Paint | 59% Arc, 31% Mid, 10% Paint |
  | Possessions stolen | 6.7% | 18.5% |
  | Shot on beat 1 / 2 / 3 | 16.6% / 45.6% / 37.9% | 6.7% / 15.4% / 78.0% |
  | Shots at the cap | 73.4% (Arc 67.0%, Mid 93.7%, Paint 67.9%) | 42.3% (Arc 47.0%, Mid 38.5%, Paint 26.1%) |
  | Wasted Space per shot | 1.55 (2.11 per capped shot) | 0.95 (2.24 per capped shot) |

- Read the cap and beat numbers with the bots' shot rule in mind: before the last beat they shoot as soon as the shot is at its cap (or `SHOOT_AT` is met), so an early shot is at the cap almost by construction. Wasted Space is what the bot overshot by within the beat it capped.
