# Experiment log

One entry per analysed play session, newest first. Each entry names the build the game ran on, so the rules in force can be checked out. "Seq" is the entry number in the analytics log. Alternative lines were checked by replaying the game from its seed and playing the alternative on a fork.

## 2026-12-17, games 8 to 10: three wins (short game with Due)

- **Build:** `d732728-dirty`: uncommitted short game (6 in 4) with Due, no Lockdown, restyled UI. Log schema 4.
- **Games:** `a510120bd4a81b1f64fc1ec0bc8a852d` (won 8 in 3 possessions), `ba54dfcaf0a43ec3e752cffdba8cea10` (won 6 in 2), `6203ee051799a54577151d5a441ae125` (won 6 in 4). Three to six minutes each.

### What happened

| Game | Shots (zone, chance, result) | Possessions to spare |
|---|---|---|
| 8 | Arc 75% made, Mid 80% made, Arc 70% made | 1 |
| 9 | Arc 60% made, Arc 65% made | 2 |
| 10 | Paint 60% made, Paint 90% made, Mid 80% missed, Mid 81% made | 0 |

### Conclusions

1. **Luck swung back.** 8 makes in 9 shots where about 6.6 were expected, after the cold run of the earlier games.
2. **Due did its job the one time it came up.** Game 10: the miss at 80% banked 16%, and the last possession, needing any make, was an 81% Mid shot that would have been 65% without it.
3. **Possessions to spare took all three values (2, 1, 0) in three games,** so it does separate a comfortable win from a close one. It is still only three steps.
4. **Play was more varied than the look-ahead bot's.** The bot takes nearly every shot as a beat-3 three. Game 10 was played inside (two Paint shots, two Mid), and game 8 mixed zones. The dominant plan exists but is not the only one a person finds.
5. **The energy-versus-ceiling misplay happened again.** Game 8, last shot: 80% with three energy in hand; playing Crossover spent one, lowered the ceiling, and the shot went up at 70%. Same pattern as game 7 (65% to 60%) and games 2 and 3. The preview shows the lower number in green.
6. **A whole beat with nothing to do.** Game 9 opened on Sag Off (no Pressure) with Drive, Pump Fake, Stepback and Back It Out unplayable and only Protect the Ball in hand. After 43 seconds the beat was ended with no card played.
7. **Beat 1 otherwise unchanged:** a steal threat on most first beats, Stepback or Back It Out dead in most opening hands.

## 2026-12-17, game 7: lost 0 in 4 (short game)

- **Build:** `d732728-dirty`: uncommitted short game (6 in 4), no Lockdown, restyled UI with the beat popup. Log schema 3.
- **Game:** `feb0bd0df0e03e3dd51d275acc7850cf`. About 3 minutes. (`58dff8d48c8ee92a7e13c4cef591ac6a` before it was abandoned after one possession.)

### What happened

| Poss. | Shot on beat | Zone | Shot | Result |
|---|---|---|---|---|
| 1 | 3 | Arc | 60% | missed |
| 2 | 2 | Arc | 75% | missed |
| 3 | 2 | Arc | 60% (cap) | missed, game over by the early loss |

### Conclusions

1. **A pure bad-luck loss.** Three threes at 60%, 75% and 60% all miss 4% of the time. Two makes in four at those odds wins about 87% of games. This is the case a run has to absorb.
2. **Two short games, two extreme streaks.** Game 6 opened with misses at 80% and 90% (2%); this one missed three good threes (4%). With four rolls a game, streaks decide results far more often than the single-shot odds suggest.
3. **The plan was all threes from the first possession,** which is correct at 6 in 4 and means Mid, Paint and the Drive cards were only used as a way back out to the Arc (possession 3: Pump Fake, Drive, Protect, Stepback).
4. **One small misplay, the same family as before.** Possession 3: after Crossover the shot was 65% (cap 70%). Protect the Ball then cleared the Pressure but cost an energy, lowering the set-shot cap to 60%, and the shot was taken at 60%. Shooting before the Protect was 5% better.
5. **The preview may have hidden that.** The shot preview shows the after value in the same green whether it is better or worse, so "65% → 60%" reads as an improvement at a glance.
6. **Beat 1 again:** a steal threat on all three first beats; Stepback or Back It Out unplayable in every opening hand.

## 2026-12-17, game 6: won 6 in 4 (first short game)

- **Build:** `d732728-dirty`: uncommitted short game (6 in 4), Lockdown removed, restyled UI. Log schema 3.
- **Game:** `93758d9fcf7613025b26a7f40c2bb44f`, seed in the database. About 5 minutes.

### What happened

| Poss. | Shot on beat | Zone | Shot | Result | Needed after |
|---|---|---|---|---|---|
| 1 | 3 | Mid | 80% (cap) | missed | 6 in 3 |
| 2 | 3 | Paint | 90% (cap) | missed | 6 in 2 |
| 3 | 2 | Arc | 60% (cap) | made, 3 | 3 in 1 |
| 4 | 2 | Arc | 65% | made, 3 | won |

### Conclusions

1. **The score now changes what a shot is worth.** At 0 with two possessions left only threes could win. In possession 3 an 80% Mid two was available on beat 1 and correctly refused; the possession was spent getting back out to the Arc for a 60% three. This is a new kind of decision that the 7-possession game did not produce.
2. **It also removes zones.** Once two threes are needed, Mid and Paint are worthless, and Drive with them. A short game can narrow to one viable plan after one or two misses.
3. **Luck is as large as predicted.** Missing an 80% and a 90% shot back to back is a 2% event; winning from there took a 60% and a 65% three, 39% together. One more miss would have ended it on possession 3 by the early loss.
4. **Shot choices were sound.** At each shot the alternatives in hand were checked on a fork and none was better at that moment. The one open question is possession 3: Stepback then Crossover would have left 11 Space and a lean at the Arc with a full-energy beat to come (up to 80%), against shooting at 60% immediately.
5. **Paint is the strongest plan on paper at this length.** Three makes in four at 90% is 95%; two threes in four at 60% is 82%; three twos in four at 80% is 82%. But a Paint shot took all three beats here.
6. **Beat 1 is unchanged:** a steal threat on all four first beats, with Stepback and Back It Out unplayable in the opening hand each time.
7. **A win like this has no "quality" to carry forward:** it came on the last possession with nothing to spare. Possessions left over can only be 0, 1 or 2 in a 4-possession game, which is coarse for a run-level reward.

## 2026-12-17, games 3 to 5: lost 6, lost 4, one unfinished

- **Build:** `d732728-dirty`. The engine and rules are unchanged from `b591ee0`; the dirt is the UI rework, which was mid-restyle while these were played, so what was on screen cannot be reconstructed.
- **Games:** `ee42e5ddd08fd46a92fb06f6aaaa1c2c` (lost 6 after 6 possessions), `48b6d3a7b277556d4432e509747304fd` (lost 4 after 5), `90a6a556b1a5e4ce36d41d5ee0c5ca1e` (5 points with 3 possessions left when read).
- **Not games:** about 50 other rows on this build are 0 or 1 action long. They are the UI subagents' screenshot runs posting to the same database.

### Numbers across all five real games (29 possessions)

| Game | Result | Expected points per possession |
|---|---|---|
| 1 | lost 9 | 1.61 |
| 2 | won 13 | 1.79 |
| 3 | lost 6 | 1.53 |
| 4 | lost 4 | 1.43 |
| 5 | unfinished | 1.85 |

Winning needs 1.71 per possession.

- **Shots:** 12 Mid, 12 Arc, 3 Paint, 1 steal (plus game 5's unfinished possession). 17 on beat 2, 11 on beat 3, none on beat 1.
- **Beat 1:** 21 of 29 first beats opened with a steal threat (every look but Sag Off, because a possession starts at 0 Space). 45% of cards in hand were unplayable at the start of beat 1, against 24% and 22% on beats 2 and 3.
- **Unplayable at the start of a beat:** Snatch Back 17 of 19, Back It Out 18 of 21, Stepback 34 of 46, Drive 30 of 45, Pump Fake 10 of 24.
- **Played, of times seen at a beat start:** Stepback 6 of 46, Back It Out 3 of 21, Size Up 23 of 27.

### Conclusions

1. **The result is mostly shot luck.** Good play produced 1.6 to 1.85 expected points per possession against a requirement of 1.71, so a game is roughly seven weighted coin flips around break-even. With the early loss, two misses in the first four possessions usually end it.
2. **Beat 1 is the least free beat.** It starts at 0 Space, usually under a steal threat, with nearly half the hand unplayable. It is spent paying the look, not making a choice. No shot was ever taken on it.
3. **Stepback and Back It Out are close to dead cards.** Three of the 15 cards need "inside the Arc", and every possession starts at the Arc. When they were played, it was mostly by driving in and stepping straight back out in the same beat (game 3 seq 11 to 12 and 46 to 47, game 5 seq 9 to 10 and 13 to 15).
4. **Size Up is not a decision.** It is free and played almost every time, usually first, where it also removes the Crossover's first-card bonus.
5. **Late Pressure needs two cards.** Looks of 6 to 8 Pressure in possessions 4 to 6 (Close Out 8, Reach In 7) take two of three energy to clear, at the point where a trailing player most needs to build a shot.
6. **The one steal was avoidable.** Game 4, seq 41: at Mid with 0 Space and 2 Pressure left, Stepback would have made Space and prevented it; In-and-Out and a second Drive reached the Paint with 0 Space and the ball was stolen. The forecast showed the steal throughout, so either it was not visible in the in-progress UI or it was not understood.
7. **Mid is still the default.** 9 of 12 Mid shots were at the 80% cap.

## 2026-12-16, game 2: won 13 in 7

- **Build:** `b591ee0` (clean; logged as `b591ee0fdfc1`)
- **Game:** `d16f8d8fce18ace8a149dd1c7d8e9c69`, seed 2526110064, log schema 2
- **Rules of note:** as in CLAUDE.md at that commit. First game with the early loss rule (it did not trigger).

### What happened

| Poss. | Shot on beat | Zone | Shot | Cap | Result |
|---|---|---|---|---|---|
| 1 | 2 | Mid | 80% | 80% | made, 2 |
| 2 | 2 | Arc | 60% | 60% | made, 3 |
| 3 | 2 | Mid | 75% | 80% | made, 2 |
| 4 | 2 | Mid | 80% | 80% | missed |
| 5 | 3 | Arc | 55% | 80% | made, 3 |
| 6 | 3 | Arc | 65% | 80% | missed |
| 7 | 3 | Arc | 80% | 80% | made, 3 |

- The shots taken were worth 12.5 points on average and win 67% of the time. The win was earned, not lucky.
- Four threes in seven shots, against mostly Mid twos in game 1.

### Conclusions

1. **The set shot already rewards long possessions, but only at the Arc.** Possessions 5 to 7 were all the same shape: build Space for two beats, then shoot on beat 3 with all 3 energy for +30% and an 80% cap. Ending the beat at a capped 50% to come back for 65% or 80% (seq 55, 65) was a real stay-or-shoot gamble, which is what the cap discussion is trying to create.
2. **A set-shot beat has no card play.** On all three beat-3 shots no card was played, and in two of them that was correct (seq 56, 66): every card costs 10% and lowers the cap by 10%. The final hand is mostly ignored.
3. **Pressure had bite this time.** With the shot below its cap, uncleared Pressure on the shot beat halved Space and cost 20% (seq 44) and 15% (seq 56). It cost nothing at seq 66, where 17 banked Space left the shot capped anyway. Game 1's "Pressure costs nothing" was a consequence of capped Mid shots, not of Pressure itself.
4. **Mid still caps almost for free.** The two 80% Mid shots needed 5 and 3 Space. Mid stays the zone where there is nothing left to build after one Crossover.
5. **Shot value is hard to read.** Three times a better shot was available and not taken, each time because of how energy, the cap and Pressure interact:
   - Seq 4: shooting at once was a 75% three (2.25 points). Three more cards produced an 80% two (1.60). The same miss as game 1, seq 23.
   - Seq 14: Protect then shoot was 70%. In-and-Out, then Protect, was 60%: the lean it added was above the lowered cap.
   - Seq 44: Crossover then shoot was 70% (the lean and Space outweigh the energy). Shooting with nothing played was 55%.
   - Together about 1.4 points, more than a tenth of the target. A preview of the shot after each card (in progress in the UI) should address this directly.
6. **First-card order matters and is easy to get wrong.** Seq 22: Protect, Crossover, Snatch Back gave 75%; Crossover first gives 80%. Seq 9: Size Up first made the Crossover +3, not +5 (seen three times in game 1 as well).
7. **A played card can be redrawn in the same beat.** Seq 27 to 28: Size Up was played with an empty draw pile, the discard was reshuffled, and Size Up came straight back (now at cost 1). Not a bug in itself, but unintended with a 15-card deck.
8. **Persistence produced a good moment.** Seq 32 to 33: ending a beat at Mid with 0 Space and a banked lean ran into Trap with 6 Pressure, a steal unless answered. Spin Move spent the lean to clear it. This is the "get out of a situation you put yourself in" the design wants.

### What this means for the open design questions

- **Cap:** the stay-longer incentive should be extended from the Arc to the other zones, not invented from scratch. A cap lift for each look beaten would reward playing cards, while the set shot rewards not playing them; the two pull against each other on the shot beat and need to be designed together.
- **Mid:** trim its own numbers (base or lean bonus). Card Space is not the lever.
- **Composure:** less urgent than game 1 suggested. Pressure already costs something when the shot is under its cap; fixing the caps may be enough to give it bite.
- **Sample:** two games by one player. The sim confirms the Mid finding (94% of the searching bot's Mid shots are capped) but its bots shoot at the cap by rule and cannot judge the stay-or-shoot gamble.

## 2026-12-16, game 1: lost 9 in 7

- **Build:** `dev` (before the first commit, so the exact code cannot be recovered; rules were the same as `b591ee0` minus the early loss)
- **Game:** `8b9400570cc2e91795b372d530231911`, seed 576552539, log schema 1

### Conclusions

1. **Unlucky, and also the wrong plan.** The shots taken were worth 11.3 points on average, about a 50% chance to win. A diet of capped Mid twos cannot reliably reach 12: seven 80% twos need 6 makes (about 58%), seven 60% threes need 4 (about 71%).
2. **Every shot sat at its cap**, so extra Space was worthless and ignoring Pressure cost nothing. Five of seven shots came on beat 2, as soon as the shot capped.
3. **Biggest miss:** seq 23, where shooting at once was a 70% set-shot three (2.1 points).
4. **The game was lost after seq 41** (2 points, 3 possessions left) and played on for three possessions without saying so. Fixed in `b591ee0`: the game now ends when the target is out of reach.
5. **Dead plays:** Pump Fake, Protect the Ball and Spin Move can be played for no effect. Left alone on purpose: synergies sometimes need a dead card played, and it does no harm.
