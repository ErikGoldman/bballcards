# Iso Night

A prototype deckbuilder about one-on-one basketball offense, in the spirit of Slay the Spire. The player only ever has the ball. This file is the handoff from the design conversation: what exists, the current rules, what the designer likes, and what is still undecided.

## Files and commands

A TypeScript project built with Vite, deployed as a Cloudflare Worker with a D1 database. Node 24 or newer runs the `.ts` files directly (type stripping), so the sim, tests and scripts need no build step.

- `npm run dev`: the game with hot reload. Analytics posts are proxied to `localhost:8787`, so run `npm run serve` alongside to collect them.
- `npm run build`: type-checks (`tsconfig.json` for the browser, `tsconfig.node.json` for node code) and builds into `dist/`.
- `npm run serve`: builds, then runs the Worker locally with Wrangler on port 8787: the game from `dist/` plus the analytics API, with a local D1 database kept under `.wrangler/`. The read API's token comes from `.dev.vars` (`ADMIN_TOKEN=...`, not committed).
- `npm run deploy`: refuses if anything is uncommitted, then builds, applies new migrations to the deployed database and deploys. One-time setup: `npx wrangler login`, `npx wrangler d1 create iso-night` (put the id it prints in `wrangler.jsonc`), `npx wrangler secret put ADMIN_TOKEN`. Optional: `npx wrangler secret put DISCORD_WEBHOOK` (a Discord channel webhook URL) to be pinged when a game starts or ends.
- `npm run pull`: copies the deployed database to `data/iso-night-live.db` (`-- --local` copies the local one instead).
- `npm run sim -- [runs] [target] [possessions]`: balance and robustness check (`SHOOT_AT` env sets the bots' shot threshold; `TUNE` env overrides numbers in `T` for the run, for example `TUNE=cap.Arc=65,offBalance=5`; `WITHOUT` env takes one copy of each named card out of the deck, for example `WITHOUT=setshot,drive`). It imports the engine directly.
- `npm run sim:ahead -- [runs] [target] [possessions]`: the same check with the slow look-ahead bot only (`BOTS` env picks bots: `plan`, `patient`, `first`, `ahead`).
- `npm test`: engine, replay, preview and API tests. The API tests run the same handler against an in-memory SQLite database built from `migrations/`.
- `npm run report [build]`: prints play stats from a SQLite file: the pulled copy by default, or `DB_PATH`. Games recorded before the move to Cloudflare are in `data/iso-night.db`.

## How the code is laid out

- **Engine** (`src/engine/`): pure rules, no DOM or THREE, typed. `game.ts` has `createGame(rng, saved)`, which returns `state`, `playCard(i)`, `endBeat()`, `shoot()`, `next()`, `canPlay(i)`, `costOf(id)`, `effectOf(id)`, `forecast()`, `fork()` and a few helpers. Actions return a list of events that the view animates. `rng.ts` is the seeded RNG every game uses.
- **Tuning** lives in `T`, the defender's looks in `LOOKS`, cards in `CARDS`, the starter deck in `DECK`, all in `src/engine/rules.ts`. Adding a card means adding its id to the `CardId` union, its entry in `CARDS`, any special case in `effectOf`, and its placeholder art in `CARD_ART` (`src/ui/art.ts`).
- **UI** (`src/ui/`): `app.ts` holds the highlighted card and the open tip, and says whether the player may do something in one place (`check(action)`, which `attempt(action)` asks before `act()` runs it). It wires the parts together. Each part is told what to draw, usually `(game, preview)` where `preview` is what the highlighted card would do, or null, and reports back through hooks; none reads another part or the shared state:
  - `topBar.ts`: score to go, possessions left, the beat tracker and this beat's rule.
  - `courtStatus.ts`: the stats, each with the player it belongs to: Your Space and position in the label over the player, His Pressure (with what it is about to take) and his balance in the label over the defender, and the Energy tile beside the hand. Built once and refilled. A preview shows on the stats themselves and as small tags over them ("+5 Space", "+30% shot"); every row has a fixed size, so nothing moves when it comes and goes.
  - `shotMeter.ts`: the shot above the bar and the maximum hanging from the dotted line under it, each with what the highlighted card would make it.
  - `hand.ts`: the cards in the hand and every way of pointing at one. It reports one highlighted card (held, else hovered, else focused, else just refused) and the card being held. `cardFace.ts` is what is printed on a card.
  - `popup.ts`: the one popup, placed by `placePopup` (`popupPlace.ts`, pure geometry): over the highlighted card with what it would do now, warnings, or why it cannot be played; or beside a tapped stat, the rule or the meter with its tip, until the next click or Esc. For a card it stays over the card's place in the hand even while the card is carried, so it never moves over the players. `tips.ts` is what it says. Screen readers get the same from the card's label and from `announce()` (`dom.ts`). `actionButtons.ts`: End beat and Shoot. `sheets.ts`: the sheets between possessions and at the end of a game. "Play again" builds a new game, with a new seed, through the factory passed to `startApp`.
- **Previews** (`src/ui/preview.ts`): `previewCard` plays a card on a `fork()` and returns the numbers after it, the pose both players would end up in, the list of changes (each with a kind, an amount and a short label), and warnings about parts of the card that would do nothing. Highlighting a card shows it on the stats, the shot meter and the popup. `previewEndBeat` and `previewShoot` say what his Pressure would do, read from `forecast()`, since ending the beat on a fork would make up a look and a hand; pointing at either button with the mouse or the keyboard shows it (`watchActionButtons`). A fork keeps the real deck order, so only the number of cards drawn may leave this file, never the cards. `test/preview.test.ts` checks that, every card's changes, and that previews change nothing, log nothing and leave the rng alone.
- **The hand** (`src/ui/hand.ts`): a held fan. Each card keeps one element for as long as it is in the hand (`placesBefore` in `handChange.ts` works out which are still there), so cards slide, get dealt and leave. `fan.ts` is the geometry, with no DOM. The raised card stands up at full size while its hit area stays put, or it would flicker at the edge. `raisedBox(i)` says where a card stands when raised, for the popup. On phones a card at rest shows only its cost, its art and its name running down the visible strip.
- **Playing a card**: click or drag picks it up, and only the court plays it (inside `#stage` and not on a button); a click elsewhere, Esc or right-click puts it back, and never also presses what was clicked. A tap raises the card and a tap on the court plays it, since a card cannot follow a finger that is not down. From the keyboard, Enter picks up and Enter again plays. An unplayable card is never held: it shakes, the popup's reason stands out, and `onRefused` reports it. Over the court a carried card shrinks to its art, name and cost, so it does not hide what it previews. `pickUp.ts` is all of this as a pure state machine (`test/pickUp.test.ts`); `cardInput.ts` feeds it page events, `carriedCard.ts` is the copy that follows the pointer, and `courtTarget.ts` marks the court (`#app.holding`, `#stage.armed`) and words the hint for each way of holding.
- **Looks on cards**: a card in the hand shows what this beat's look does to it, in the look banner's colour (`--read`): Reach In crosses out the cost and prints the new one, Sag Off does the same to the Space gain (the chip marked `'gain'` in the card's `tok`), Body Up adds a "-2 more" chip to Drive, and Wall Up strikes Drive's move chip. The engine reports these through `Effect.costUp`, `Effect.spendUp`, `Effect.lost` and `PlayCheck.byLook`, so the UI holds no look rules.
- **Tutorial** (`src/ui/tutorial.ts`): eleven steps, each spotlighting one part of the play screen (the last knocks the defender off-balance through `demonstrateOffBalance`); the steps and their demonstrations are in `src/ui/tour.ts`. There is no intro screen: the game starts on load, and on a player's first visit the tutorial runs on the first beat in place of the beat announcement, then sets `isoNight.tutorialSeen` in localStorage. The ? button runs it again.
- **Tutorial observer** (`src/ui/tutorialObserver.ts`): `runTutorial` reports each step shown and how the run ended (finished or skipped) to an observer that `startApp` is given, which is how analytics hears of it. The types are in their own DOM-free file because node code imports them.
- **Game over** (`gameOverSheet` in `sheets.ts`): a win or a loss gets its own sheet (verdict, final score, why, and the last possession as a footnote), apart from the between-possession summary. A win pops the verdict in and drops confetti (`src/ui/confetti.ts`) once per game; skipped under reduced motion.
- **Beat announcement** (`src/ui/beatReveal.ts`): when a beat starts, the new look pops up over the court with the beat marker stepping forward, then shrinks into the beat bar. Skipped under reduced motion. The End beat button pulses (`.nudge`) when energy is 0 or no card in hand is playable.
- **Court view** (`src/ui/view.ts`): cosmetic. The `View` interface, and the choice between the 3D court (`view3d.ts`, three.js bundled from npm) and a flat 2D one (`flatView.ts`) when WebGL is unavailable; both lay the court out with the hoop on the right. It poses the figures from `snap()` through `poseFor` (`pose.ts`, pure numbers), and the gap between the players grows with Space. `ghost(pose)` shows where a highlighted card would leave them (`ghosts3d.ts`). `labels.me` and `labels.him` follow the players' heads, side by side (`playerLabels.ts`, `labelLayout.ts`), and their contents belong to the caller. The camera (`camera3d.ts`) stands to the side so the player never hides the defender, and `stageArea.ts` keeps both clear of the shot panel. Figures are in `figure3d.ts`, scenery in `court3d.ts`.
- **Art** (`src/ui/art.ts`): placeholders only. Each card's art panel comes from its `CARD_ART` entry (a tone and an icon) through `cardArt()`, and the defender's portrait from `defenderPortrait()`; swap those for real images.
- **Layout and skin**: `src/style.css`, which starts with the palette, shape and size tokens (sizes change per tier by overriding the tokens), then one section per component, then the tiers. Phone first: one column, with the shot meter and End beat / Shoot right under it, the hand at the bottom with the Energy tile in a narrow column of its own to its left (`#energy`, at every size). From 720px the court is the stage: the shot meter with End beat and Shoot (`#side`) sits on it at the right and the last event at the bottom left, and a full-width hand below. Where a card has no room for its own text the popup carries it (`.pn-text`), and from 720px the hand leaves it more headroom there (`--hand-room`). The overlays are grid items sharing the stage's grid area, not children of `#stage`, so the phone can give them their own rows. Display face: Bangers, bundled from `@fontsource/bangers`. The colours say whose a stat is: cool (teal, blue) for the player and hot (red, pink) for the defender, on the labels, the card chips, the kits and the floor rings. The court must not change size during a game, since that reads as a zoom, so the rows around it have a fixed height: the rule and the meter's list of parts always take the room of two lines, and both stay up between possessions. Short phones have tiers of their own (`max-height`) that shrink the other rows.

## Analytics

- **What is logged** (`src/analytics/log.ts`): per game, a header with the seed, an anonymous client id (localStorage), a session id (page load) and the build: the git commit the bundle was built from, with `-dirty` if there were uncommitted changes, or `dev` with no commits. For every action that changed something: the action, what the player saw when choosing (each card in hand with cost, playability and reason, and its live effect; the shot forecast; Pressure left), the engine events, a path-level diff of the state, and the full state after.
- **Reading old games**: entries carry the state and each card's live cost and effect, so they say what happened even after card values change. For the card definitions themselves, check out the game's build; with that code, `replay()` in `src/analytics/replay.ts` re-runs a game exactly from its seed and actions. Deploy only committed builds, since a `-dirty` build cannot be traced to exact code.
- **Recording** (`recorder.ts`) wraps a `Game`, so the UI is unaware of it. **Uploading** (`uploader.ts`) is best effort: it holds a game back until the player's first action (a game is dealt on every page load, so an untouched one is only a visit), then batches entries with the small game header, keeps them queued while offline, and beacons them when the tab is hidden. The server ignores a repeated `(gameId, seq)`, so resending is safe. Set `VITE_ANALYTICS_URL` at build time to post somewhere other than `/api/log` on the same origin (the server sends no CORS headers yet).
- **Tutorial runs** (`tutorialLog.ts`, `tutorialUploader.ts`): one `TutorialRun` per trip through the tutorial, kept apart from game logs because its events are not game actions and must not reach `replay()`. It holds who opened it (`firstVisit` or `helpButton`), every step's title, when each step shown came up, and the outcome (`finished`, `skipped`, or null if the player left in the middle). The whole run is posted to `/api/tutorial` each time it gets further, and the server keeps the furthest version (table `tutorial_runs`), so there is no queue and resending is safe. Unlike a game, a run is sent even if the player never acts. `TUTORIAL_SCHEMA` is its version. `/api/stats` and `npm run report` show, per build, runs by outcome and a row per step: how many runs were shown it, how many skipped or left there, and the average time on it.
- **Storage**: tables `games` (one row each, with its build and the latest phase and score) and `entries` (one row per action, whole entry as JSON), defined in `migrations/`; a schema change is a new numbered file there. Query with SQLite's JSON functions; `server/queries.ts` has examples. Stats are always split by build.
- **Server** (`server/`): `api.ts` is the whole API as a function from a web `Request` to a `Response`, over the small `Sql` interface in `sql.ts`. `worker.ts` gives it D1 (`d1.ts`); the tests and the report give it a SQLite file (`sqliteFile.ts`). Static files never reach the Worker: Cloudflare serves `dist/` first. `store.ts` writes an upload in three statements however many entries it holds, because a free Worker gets 50 D1 queries per request.
- **Discord pings** (`server/milestones.ts`, `server/discord.ts`): an upload that creates a game or first takes it to won or lost is a milestone, found by comparing the game's row before and after the save, so resends do not ping twice. The Worker posts each to the `DISCORD_WEBHOOK` secret, if set, without holding up the upload; a failed ping is logged and dropped. An abandoned game never pings an ending. To try it locally, put `DISCORD_WEBHOOK=...` in `.dev.vars`.
- **Read API** (every route needs `Authorization: Bearer <ADMIN_TOKEN>`, and is closed if no token is configured): `GET /api/builds`, `GET /api/stats?build=<build>` (default: newest; includes the tutorial funnel), `GET /api/games?limit=`, `GET /api/games/<id>` (header fields and every entry).
- If `LOG_SCHEMA` changes shape, bump it so old rows can be told apart.

## Current rules

- **Goal**: score `T.target` points (6) in `T.poss` possessions (4) against one defender, The Gambler. The game is lost as soon as the target is out of reach: when the best shot (`T.pts`, a three today) on every possession left would still fall short. Running out of possessions is the same rule with none left.
- **Beats**: a possession is up to 3 beats. Each beat you draw 5 cards, get 3 energy, and the defender shows a look. Your hand is discarded at the end of the beat.
- **Space**: the good thing you build. It carries between beats within a possession. Each point is +5% on your shot. Drive spends it.
- **Position**: Arc, Mid or Paint. It carries between beats. You start each possession at the Arc and only move with cards.
- **Shot**: base for the zone, plus 5% per Space, plus the off-balance bonus, minus Close Out, capped per zone.

  | Zone | Points | Base | Ceiling |
  |---|---|---|---|
  | Arc | 3 | 5% | 55% |
  | Mid | 2 | 35% | 80% |
  | Paint | 2 | 55% | 90% |

- **Lift**: Stepback (and Set Shot) raise the ceiling of the zone you are in by 15%. A lift carries between beats and is lost when you move, so it never stacks and cannot be taken to another zone. It ended with the beat at first, but then the Stepback three needed a Drive, a Stepback and 10 or more Space all on one beat, and the designer never got to take one.

- **Pressure**: each look brings a Pressure number. Cards reduce it. If any is left when the beat settles, you lose half your Space, rounded against you, and with 0 Space he steals the ball. Shooting settles the current beat first.
- **Looks** (Pressure plus one rule for that beat): Reach In (dribble moves cost 1 more), Body Up (Drive costs 2 more Space), Wall Up (no Drive), Close Out (shots 15% worse except in the Paint), Sag Off (first 3 Space made is lost), Trap (draw 1 fewer).
- **Due**: rubber banding for cold streaks. A missed shot banks a fifth of its percentage (`T.dueShare`) as Due, which is added to the next shot and its ceiling (never past 100%). Misses stack; a make clears it. A steal does not change it. It is shown as its own segment on the shot meter, so the displayed percentage is always the real chance.
- **Off-balance**: a status on the defender, good for the player. It adds +15% to the shot in every zone (`T.offBalance`) and lasts until a card uses it up, which lets him recover. It was called lean until playtesters could not tell whether a leaning defender was good or bad for them; the history and balance notes below still say lean.

### Starter deck (15 cards)

| Card | Cost | Effect |
|---|---|---|
| Crossover x2 | 1 | +3 Space, or +5 as the first card this beat. Knock him off-balance. |
| In-and-Out | 1 | Knock him off-balance. Draw 1. |
| Hesitation | 1 | Double the Space you made this beat. |
| Drive x2 | 0 | Spend 3 Space to move in a zone. If he is off-balance, he recovers and you spend none. |
| Snatch Back | 1 | If he is off-balance: +7 Space, and he recovers. |
| Spin Move | 2 | If he is off-balance: clear all Pressure, and he recovers. If not: -2 Pressure. |
| Stepback x2 | 1 | +5 Space. Move out a zone: your maximum shot there is +15% until you move. Inside the Arc only. |
| Back It Out | 1 | -6 Pressure. Move out a zone. Inside the Arc only. |
| Protect the Ball x2 | 1 | -5 Pressure. |
| Pump Fake | 0 | Only when his Pressure is higher than your Space: knock him off-balance. |
| Size Up | 1 | Draw 2. Free as the first card this beat. |

Defined but not in the starter deck, kept for reward picks: **Set Shot** (cost 2): your maximum shot from where you stand is +15% until you move. In the starter deck it lowered the look-ahead bot's win rate by about 4 points.

## What the designer likes (keep these)

- The gamble of pushing your luck or stopping early.
- Choosing which card to play first when several have a first-card bonus.
- Knocking him off-balance, then using that up on a card or keeping it for the shot.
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
4. **Beat 3 and the three.** History: the set shot was a global rule (each unspent energy at the Arc gave +10% and lifted the ceiling), and the look-ahead bot took 796 of 798 shots from the Arc. Making it lift the ceiling only fixed the mix but meant every card played at the Arc lowered the maximum. It is now gone. The Arc has a flat 55% ceiling, Stepback lifts the ceiling where it lands, and the lean is +15% everywhere (the Mid's +30% was mostly wasted against its ceiling). With a flat ceiling and no lift the bot shows a cliff: at 50%, 60% and 65% the Arc is 19%, 20% and 39% of shots, at 70% it is 85%, so reaching 70% from the Arc must cost something; a Stepback three is exactly 70%. Rejected on the way: Set Shot in the starter deck (about 4 points of win rate lost, and buffing it only moved shots to the Arc), Stepback playable at the Arc (97.9% wins), and a lift that travels (two Stepbacks made a 90% three, Stepback then Drive a 100% two). Not fixed: the bot shoots on beat 3 about 87% of the time whatever the rule, with steals near 4%, so staying costs too little (see decision 1). Tabled by the designer: run-level stakes (the equivalents of health and money) are expected to change the stay-or-shoot choice, and deckbuilding carries strategy even where playing a deck is rote, so revisit once those exist.
5. **Run structure (direction agreed, not designed).** Games are short (6 in 4) so there are more card picks between them. Luck should be amortized across a run, not within a game: a game is usually won, and how well it was won or lost carries forward (for example spare possessions buying a better reward, or a run-long resource such as Composure taking the damage). Difficulty ramps across games, which is the job Lockdown did within one.

## Layers cut for now, to add back later

Lockdown (his Pressure rose by 1 every 3 possessions; removed when games were shortened to 4 possessions), Momentum, Heat, make it take it (a highlight bucket keeps the possession), defender Stamina and fouls, defender memory and counter moves, Exert and Tired Legs, passives, multiple decks, a second defender (The Wall), reward picks between games, and a run structure.

## Balance notes

- `sim/sim.ts` has two simple bots: one searches every order of plays within a beat, one plays left to right. On the current rules (6 in 4, Due, 55% Arc ceiling, Stepback lift, flat lean) the searching bot wins 71.3% and the left-to-right bot 31.8% (3000 games). The searching bot takes 88% of its shots from the Arc: four 55% threes win about three games in four, so plain Arc shooting is a strong simple plan. Earlier figures: 64.5% and 32.2% with the old set shot rule, 58.2% and 29.0% before Due, 38.1% and 7.8% at 12 in 7 with Lockdown.
- The searching bot does not plan across beats, so it understates the midrange pull-up.
- **Look-ahead bot** (`sim/solver.ts`, `npm run sim:ahead -- [runs]`): scores every line by the chance of winning the game, worked out backwards from the end, so it weighs staying a beat against shooting, knows what the score requires and accounts for Due. It reads the engine, so a rule change needs no retraining. It is near-optimal, not optimal; its header comment lists the approximations. About 2 minutes for 300 games, nearly all of it up front. On the current rules it wins 88.6% of 1000 games (its own estimate: 83.7%), with shots 47% Arc, 31% Mid, 22% Paint and 86% of them on beat 3. With the Arc ceiling at 50% the mix is 24% / 46% / 30%. While the lift ended with the beat the mix was 34% / 36% / 29% at a 55% ceiling and 58% / 20% / 22% at 60%.
- **Is good play one habit?** (Measured before the Stepback lift, with a 60% Arc ceiling, the Mid lean at +30% and Set Shot in the deck.) The patient bot (`BOTS=patient`) is the searching bot with one rule added: never shoot before the last beat. It wins 68.7% against the searching bot's 65.7% (3000 games), far short of the look-ahead bot's 84.3%. Both take about 80% of their shots from the Arc where the look-ahead bot takes 34%, so most of the gap is planning across beats: which zone to shoot from and what to carry.
- **Card ablation** (measured before the Stepback lift, with a 60% Arc ceiling, the Mid lean at +30% and Set Shot in the deck; look-ahead bot, 1500 games each, one copy of the card removed from the 16-card deck; the full deck wins 84.3%, and a difference under about 2.6 points is noise). Win rate without the card: Crossover 74.9%, In-and-Out 80.4%, Size Up 81.3%, Pump Fake 82.1%, Snatch Back 82.2%, Protect the Ball 83.1%, Drive 84.1%, Spin Move 86.0%, Hesitation 88.1%, Stepback 88.3%, Set Shot 88.6%, Back It Out 89.3%. So Crossover and In-and-Out carry the deck, and Hesitation, Stepback, Set Shot and Back It Out make it worse for a near-perfect player: each is dead in hand unless something else is already true. Without one Drive the bot wins as often but takes 96% of its shots from the Arc.
- **Set Shot variants** (Measured before the Stepback lift, with a 60% Arc ceiling, the Mid lean at +30% and Set Shot in the deck.) (300 games each): cost 1, lasting the whole possession, or both, moved the Arc to 53%, 58% and 72% of shots without raising the win rate (84.0%, 86.3%, 85.7%, against 84.7% as it is and 88.6% with no Set Shot). Making it stronger changes where the bot shoots, not how often it wins.
- Besides wins and plays, the sim reports per bot: steals, which beat the shot came on, the share of shots at the zone's cap (`forecast().pct` equal to `forecast().cap`, so Set Shot's lifted ceiling counts), and wasted Space (`forecast().spare`: Space held at the shot above what reached the cap). Measured over 600 games at 12 in 7 with Lockdown (at 6 in 4 the shape is the same: 76.5% of the searching bot's shots at the cap, Mid 96.0%):

  | | Searching bot | Left-to-right bot |
  |---|---|---|
  | Shots by zone | 67% Arc, 24% Mid, 9% Paint | 59% Arc, 31% Mid, 10% Paint |
  | Possessions stolen | 6.7% | 18.5% |
  | Shot on beat 1 / 2 / 3 | 16.6% / 45.6% / 37.9% | 6.7% / 15.4% / 78.0% |
  | Shots at the cap | 73.4% (Arc 67.0%, Mid 93.7%, Paint 67.9%) | 42.3% (Arc 47.0%, Mid 38.5%, Paint 26.1%) |
  | Wasted Space per shot | 1.55 (2.11 per capped shot) | 0.95 (2.24 per capped shot) |

- Read the cap and beat numbers with the bots' shot rule in mind: before the last beat they shoot as soon as the shot is at its cap (or `SHOOT_AT` is met), so an early shot is at the cap almost by construction. Wasted Space is what the bot overshot by within the beat it capped.
