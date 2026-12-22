# TODO: playtest feedback, round 1

**Status: all ten tasks are done** on the `playtest-round-1` branch. What is left over is at the end.

What playtesters told us:

- They did not realize the cards were cards.
- They could not tell what a card was about to do, or why it could not be played, without looking in several places.
- They could not tell whose stat Pressure was and whose Space was.
- "Leaning" did not read as good for the player. He might be leaning in to block.
- The tutorial told them things instead of having them play.

## How to use this file

Each task is a brief for one agent. Read `CLAUDE.md`, this section and "Agreed design", then your task.

| Wave | Tasks | Runs |
|---|---|---|
| 1 | 1.1, 1.2, 1.3 | one agent, in order |
| 2 | A, B | in parallel, separate worktrees |
| 3 | C, D, E | in parallel, separate worktrees |
| 4 | F, then G | in order |

Merge a wave before starting the next. C and D both touch the hand, so merge C first and rebase D on it.

Every task is done only when:

- `npm test` and `npm run build` pass.
- The change has been looked at in a real browser at 1440x900 and 390x844, in a playable game and not only on load.
- It works under `prefers-reduced-motion: reduce`: same information, no movement.
- It has been graded as the user's instructions ask (B+ or better), and the grade is in the report.

Stay inside your task's files where you can. If the clean way to do something is outside them, say so in the report instead of working around it. If a brief would force flags, special cases or workarounds, stop and report that.

## Agreed design

- **No rule changes.** Pressure still halves Space, or steals the ball at 0 Space. The Composure idea in `CLAUDE.md` is deliberately left for later.
- **Picking up a card.** A click or a drag picks it up. Releasing or clicking on the court plays it. Anywhere else, Esc or right-click puts it back. There is no Play button.
- **Touch.** A tap raises the card and shows its preview; a tap on the court plays it. Dragging also works.
- **Ownership.** Pressure and off-balance belong to the defender and are attached to him ("His Pressure"). Space and position belong to the player and are attached to them ("Your Space").
- **One place to look.** Everything a card would do is shown on the court, including the change in shot chance (for example "+10% shot"). Energy stays beside the hand, and the full shot meter stays by Shoot.
- **Off-balance** replaces "lean" and "leaning" everywhere. He is knocked off-balance; a card that uses it up lets him recover.
- **End beat and Shoot** are previewed like cards.
- **Never reveal hidden information.** Previews must not show which cards would be drawn or what the next look is.

---

## Wave 1: foundations (one agent, in order)

### 1.1 Split `app.ts`

`src/ui/app.ts` holds nearly all the UI, so parallel work would collide there.

- Move these into their own files: the hand and card faces, the court status (tiles and badge), the shot meter, tips and info line, and the sheets.
- Leave `app.ts` with the shared UI state, `act()`, and the wiring between the parts.
- Give each part explicit inputs, not a shared bag of everything.

**Done when:** the game looks and behaves as before, and A to E can each work mainly in their own files.

### 1.2 Rename lean to off-balance

- Rename in card text and chips, tips, tutorial, log lines, refusal reasons and summary sheets.
- Rename in code too: engine, `T.lean`, view, sim, solver, tests, styles. Code and player should use the same word.
- Suggested wording: "Knock him off-balance." and "If he is off-balance: +7 Space, and he recovers."
- The logged state changes shape, so bump `LOG_SCHEMA`. Do 1.3's change to `Snap` under the same bump.
- Fix the Position tip in `TIP.zone`: it says a lean is "worth double" at Mid, but the bonus is the same in every zone.
- Update `CLAUDE.md`. Leave historical balance notes readable.

**Done when:** a search for `lean` finds only historical notes and unrelated words such as "clean" and "boolean", "Off-balance" fits on a card chip at 390px, and the sim gives the same results as before for the same arguments.

### 1.3 Complete the preview

`src/ui/preview.ts` returns numbers only, and `nowLine` in the UI leaves things out.

- Return the resulting `Snap` as well, so the view can pose ghosts.
- In `Snap`, replace the two-valued `gap` with the amount of Space. The view can keep its two distances until task B.
- Describe everything the card would do: Space, Pressure, off-balance, move and destination, raised maximum, number of cards drawn, energy, and change in shot chance and maximum.
- Report when part or all of a card would do nothing. Examples: Hesitation with no Space made, knocking him off-balance when he already is, clearing Pressure when none is left. This is a warning; such cards stay playable.
- Preview End beat and Shoot from `forecast()`: Space lost or ball stolen. Do not run `endBeat()` on a fork for this, because it would produce a made-up look and hand.
- Keep it free of DOM code, so it can be tested under node.

**Done when:** tests cover every card in `CARDS`, the "does nothing" cases, and that no preview exposes drawn cards or the next look. The existing tests that previews change and log nothing still pass.

---

## Wave 2

### A. A hand that looks like a hand

**Files:** the hand module, the hand and card sections of `style.css`.

- Fan the cards: overlapping, rotated around a point below the screen, middle card highest.
- Hovering raises, straightens and enlarges a card, and its neighbours make room. Keep the hover area still while the card moves, or it will flicker at the edge.
- Every card in the hand must be at least partly visible at 390px with no sideways scrolling. Test with more than five cards (Size Up and In-and-Out draw).
- Each card's name and cost stay readable while overlapped.
- `renderHand` rebuilds the hand's HTML on every change, which would kill these animations. Keep one element per card. The hand can hold two of the same card, so the card id is not a unique key.
- Animate dealing, closing the gap after a play, and discarding.
- `#hand` clips its overflow today. Raised cards and task D's popup must not be clipped.

**Done when:** all of the above holds, and resizing or an empty hand does not change the court's size.

### B. Court view: both players, ghosts, stumble

**Files:** `src/ui/view3d.ts`.

- Move the camera so the player no longer hides the defender in any zone, at both sizes.
- Make the gap between the players grow smoothly with Space, up to a sensible limit.
- Replace the lean pose. He shifts sideways with raised arms, which looks like blocking. He should look beaten: tipping backwards, arms flailing, with a small wobble while it lasts.
- Add ghosts: given a previewed `Snap`, show translucent figures of both players where they would end up, with an arrow along the floor when the player moves. The off-balance ghost should animate.
- Provide label anchors that follow each player, replacing the single `himStatus`. They must not overlap each other or leave the stage in any zone.
- Support all of it in the flat 2D view.

**Done when:** ghosts appear and disappear cleanly with quick hovering, never remain after a card is played, and someone shown only the picture can tell he is off-balance.

---

## Wave 3

### C. Pick up and play (needs A)

**Files:** `src/ui/drag.ts`, the hand module.

- Click picks the card up and it follows the mouse. Press-and-drag does the same and ends on release.
- The court is the only place that plays a card, for both. This replaces the "anywhere above the hand" rule.
- Clicking anywhere else, Esc or right-click puts it back. Clicking another card switches to it.
- While a card is held, clicking Shoot, End beat or a stat only puts the card down. It must not also press the button.
- Touch: as in "Agreed design". The hand no longer scrolls, so a drag can start in any direction.
- Keyboard: Enter picks up, Enter again plays, Esc puts back.
- An unplayable card does not stick. Trying to pick it up reports the refusal, which D shows.
- Remove the Play button.
- Model this as one set of explicit states, not separate click and drag paths.

**Done when:** the state logic is tested, and mouse, touch and keyboard have each been tried in a browser.

### D. Popup on the card (needs A; merge after C)

**Files:** the tips module, its styles, and where the hand uses it.

- A small popup attached to the hovered or held card shows what it would do now, any "does nothing" warning, or why it cannot be played. Use the text from 1.3.
- Trying to play an unplayable card shakes it and makes its reason stand out.
- Colour reasons caused by this beat's look in the look's colour (`PlayCheck.byLook`).
- The popup stays on screen for the outermost cards and does not cover the ghosts.
- Use the same popup for tips on stats, attached to the thing tapped. Then remove `#info` and the footer line on cards.

**Done when:** nothing about a card is explained away from that card or the court, and screen readers still get the reason.

### E. Stats on the court (needs B)

**Files:** the court status module, the tile and stage sections of `style.css`.

- Replace the Pressure, Space and Position tiles with labels attached to the players: "His Pressure" and Off-balance on the defender, "Your Space" and position on the player.
- Give each side one colour family, matching the jerseys or floor rings, and use it for that side's chips on the cards.
- Preview changes on the same labels: old and new value, plus floating ghost labels such as "+5 Space", "-5 Pressure", "Off-balance" and "+10% shot".
- Show the shot change on the player's side. The full meter stays by Shoot.
- Hovering or focusing End beat shows him taking the Space or the ball. Do the same for Shoot when Pressure is left. On touch, show the danger on the labels without needing a hover.
- On phones, give the space freed by the tiles to the court.
- Keep Energy beside the hand.

**Done when:** the labels are readable in every zone at both sizes, with everything previewed at once, and nothing covers either player.

---

## Wave 4

### F. Interactive tutorial (needs everything above)

**Files:** `src/ui/tutorial.ts`, a new lesson file, tests.

Replace the tour with one short possession the player plays for real. Open with the goal: make Space, which raises your shot chance, then take the shot.

`createGame(rng, saved)` can already run it with no engine changes. This was checked against the engine:

- `saved` starts in phase `play`, at the Arc, beat 1, 3 energy, look Trap with 4 Pressure, hand `crossover, protect, drive, snatch`, and `draw` set to `['hesi', 'pump', 'drive', 'protect', 'crossover']` (drawn from the end).
- With `rng = () => 0`, beat 2 is always Reach In with 4 Pressure, and the shot always goes in.

| Step | Shot after | Teaches |
|---|---|---|
| Start | 0% | the goal, and his Pressure |
| Crossover | 30% | Space, off-balance, the first-card bonus |
| Protect the Ball | 45% | clearing Pressure |
| Drive | 60% | using off-balance to move in |
| End beat | 45% | a new look, new Pressure, and what carries over |
| Crossover | 75% | Reach In makes it cost 2 |
| Protect the Ball | 80% | reaching Mid's maximum |
| Drive | 90% | a higher maximum in the Paint |
| Shoot | scores | the possession ends |

- Only the taught action works. Anything else gently points back to it. Do this with one general "is this action allowed" check, not tutorial conditions spread through the UI.
- Keep each step to a sentence or two. Let the ghosts and labels do the explaining.
- Skip stays available throughout.
- The lesson game must not reach the game analytics. Keep reporting steps and outcome through `TutorialObserver`.
- After a first visit, start a normal game. After the ? button, return the player to the game they left, unchanged.
- `start()` does nothing on a game that is already in play, so the lesson needs its own way in.
- Remove the old tour's demo code (`demonstrateLean`, `demonstrateShotMeter` and their state), as renamed or moved by wave 1.

**Done when:** a test plays the lesson through the engine and checks every shot figure above, so a later card change that breaks it is caught. It can be completed with mouse, touch and keyboard.

### G. Final pass

- Play full games, win and loss, at desktop and phone sizes, with reduced motion, and in the flat view.
- Check short screens (the `max-height` tiers in `style.css`).
- Remove styles and code nothing uses any more.
- Update `CLAUDE.md` to match: layout, previews, picking up cards, tutorial, naming.

**Done when:** `CLAUDE.md` describes the game as it now is, and anything unresolved is listed at the end of this file.

---

## Later, not part of this round

- Pressure and Composure (`CLAUDE.md`, open decisions 1 to 3). Playtest this round first and see whether Pressure is still confusing.

## Left over from this round

- Not tried on a real phone or with a screen reader. Touch and labels were only checked in a headless browser.
- Players who saw the old tour are marked as having seen the tutorial, so they get the new lesson only from the ? button. Changing `SEEN_KEY` in `src/ui/tutorial.ts` would show it to everyone once.
- `/api/stats` counts a tutorial as finished when the lesson's shot is made, and its steps are new, so compare it by build.
- On short desktop windows (around 900x590) the popup covers the players' feet for cards with long text. In small windows (720px wide and under 800px tall) the "Click to play" hint overlaps his stats.
- The lesson's percentages are typed into its wording. `test/lesson.test.ts` checks the ones it knows to look for, so reworded steps need a look there.
