# Experiment log

One entry per analysed play session, newest first. Each entry names the build the game ran on, so the rules in force can be checked out. "Seq" is the entry number in the analytics log. Alternative lines were checked by replaying the game from its seed and playing the alternative on a fork.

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
