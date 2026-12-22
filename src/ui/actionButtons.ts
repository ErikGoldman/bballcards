/* The End beat and Shoot buttons, each saying what it would lead to. */
import { T } from '../engine/rules.ts';
import type { Forecast, Game, Possession } from '../engine/game.ts';
import { $ } from './dom.ts';
import { IC } from './icons.ts';
import { possessionInPlay, previewEndBeat, previewShoot } from './preview.ts';
import type { PlayerAction, Session } from './session.ts';

const outOfMoves = (game: Game, p: Possession) => p.energy === 0 || !p.hand.some((_, i) => game.canPlay(i).ok);
const shotOutcome = (f: Forecast) => f.steal ? 'He steals it first' : f.futile ? 'A ' + f.pts + ' cannot win it' : f.pct + '% for ' + f.pts;

export function renderActionButtons(session: Session): void {
  const { game } = session;
  const end = $<HTMLButtonElement>('#end'), shoot = $<HTMLButtonElement>('#shoot'), p = possessionInPlay(game);
  const label = (endNote: string, shootNote: string) => {
    end.innerHTML = 'End phase<small>' + endNote + '</small>';
    shoot.innerHTML = IC.ball + 'Shoot<small>' + shootNote + '</small>';
  };
  if (!p) { end.disabled = shoot.disabled = true; end.classList.remove('nudge'); label('&nbsp;', '&nbsp;'); return }
  const last = p.beat >= T.beats, f = game.forecast();
  /* Refused ones stay enabled, so that pressing one can say why. */
  const mark = (button: HTMLElement, action: PlayerAction) => {
    button.classList.toggle('refused', !session.check(action).ok); button.classList.toggle('wanted', session.wants(action));
  };
  mark(end, { t: 'endBeat' }); mark(shoot, { t: 'shoot' });
  end.disabled = last; end.classList.toggle('nudge', !last && !session.wants({ t: 'endBeat' }) && session.check({ t: 'endBeat' }).ok && outOfMoves(game, p));
  shoot.disabled = false; shoot.classList.toggle('risk', f.steal || f.futile);
  label(last ? 'Last phase: shoot' : 'Next: phase ' + (p.beat + 1), shotOutcome(f));
}

/* What each button would do, by the button's id. */
const ACTION_PREVIEWS = { end: previewEndBeat, shoot: previewShoot };
export type Action = keyof typeof ACTION_PREVIEWS;
export const previewAction = (game: Game, action: Action) => ACTION_PREVIEWS[action](game);

/* Tells of the button under the mouse or holding keyboard focus, and null once there is none.
   Touch is left out: a tap acts at once, so there is nothing to preview. */
export function watchActionButtons(onPoint: (action: Action | null) => void): void {
  for (const action of Object.keys(ACTION_PREVIEWS) as Action[]) {
    const button = $('#' + action);
    button.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') onPoint(action) });
    button.addEventListener('pointerleave', () => onPoint(null));
    button.addEventListener('focus', () => { if (button.matches(':focus-visible')) onPoint(action) });
    button.addEventListener('blur', () => onPoint(null));
  }
}
