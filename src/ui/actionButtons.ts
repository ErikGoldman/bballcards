/* The End beat and Shoot buttons, each saying what it would lead to. */
import { T } from '../engine/rules.ts';
import type { Forecast, Game, Possession } from '../engine/game.ts';
import { $ } from './dom.ts';
import { IC } from './icons.ts';
import { possessionInPlay } from './preview.ts';

const outOfMoves = (game: Game, p: Possession) => p.energy === 0 || !p.hand.some((_, i) => game.canPlay(i).ok);
const shotOutcome = (f: Forecast) => f.steal ? 'He steals it first' : f.futile ? 'A ' + f.pts + ' is not enough to win' : f.pct + '% for ' + f.pts;

export function renderActionButtons(game: Game): void {
  const end = $<HTMLButtonElement>('#end'), shoot = $<HTMLButtonElement>('#shoot'), p = possessionInPlay(game);
  const label = (endNote: string, shootNote: string) => {
    end.innerHTML = 'End beat<small>' + endNote + '</small>';
    shoot.innerHTML = IC.ball + 'Shoot<small>' + shootNote + '</small>';
  };
  if (!p) { end.disabled = shoot.disabled = true; end.classList.remove('nudge'); label('&nbsp;', '&nbsp;'); return }
  const last = p.beat >= T.beats, f = game.forecast();
  end.disabled = last; end.classList.toggle('nudge', !last && outOfMoves(game, p));
  shoot.disabled = false; shoot.classList.toggle('risk', f.steal || f.futile);
  label(last ? 'Last beat: shoot' : 'Next: beat ' + (p.beat + 1), shotOutcome(f));
}
