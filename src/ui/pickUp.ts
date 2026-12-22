/* Picking up a card and playing it, for mouse, touch and keyboard, as one set of states. Pure logic, no DOM:
   cardInput.ts turns pointer and key events into these events and carries out what comes back. */

/* dragged: the button or finger is down. carried: follows the mouse with no button down.
   tapped and keyed: stands up in the hand, since there is nothing for it to follow. */
export type HoldWay = 'dragged' | 'carried' | 'tapped' | 'keyed';
export interface Hold { i: number; way: HoldWay; overCourt: boolean }

export type PickUp =
  | { at: 'resting' }
  /* Not yet a tap or a drag. putsBack: it was already held, so a tap returns it. */
  | { at: 'pressed'; i: number; by: 'mouse' | 'touch'; x: number; y: number; playable: boolean; putsBack: boolean }
  | ({ at: 'held' } & Hold)
  /* An unplayable card that was tapped. It is not held, only on show, because touch has no hover to read it by. */
  | { at: 'refused'; i: number };

export type PickUpEvent =
  | { t: 'press'; i: number; by: 'mouse' | 'touch'; x: number; y: number; playable: boolean }
  | { t: 'move'; x: number; y: number; onCourt: boolean }
  | { t: 'release'; onCourt: boolean }
  /* a click or tap on anything but a card */
  | { t: 'click'; onCourt: boolean }
  /* a card's button pressed from the keyboard or a screen reader */
  | { t: 'activate'; i: number; playable: boolean }
  | { t: 'cancel' };

export interface Step { state: PickUp; play?: Hold; refuse?: number }

export const RESTING: PickUp = { at: 'resting' };
/* Moving less than this many pixels is still a tap: fingers and mice wobble. */
const DRAG_DISTANCE = 8;

const holding = (i: number, way: HoldWay, overCourt = false): Step => ({ state: { at: 'held', i, way, overCourt } });
const letGo = (hold: Hold, onCourt: boolean): Step => onCourt ? { state: RESTING, play: hold } : { state: RESTING };
const refusing = (i: number, by: 'mouse' | 'touch' | 'keyboard'): Step => ({ state: by === 'touch' ? { at: 'refused', i } : RESTING, refuse: i });

export function step(state: PickUp, e: PickUpEvent): Step {
  const same: Step = { state };
  switch (e.t) {
    case 'press':
      return { state: { at: 'pressed', i: e.i, by: e.by, x: e.x, y: e.y, playable: e.playable, putsBack: state.at === 'held' && state.i === e.i } };
    case 'move':
      if (state.at === 'held') return state.overCourt === e.onCourt ? same : { state: { ...state, overCourt: e.onCourt } };
      if (state.at !== 'pressed' || Math.hypot(e.x - state.x, e.y - state.y) < DRAG_DISTANCE) return same;
      return state.playable ? holding(state.i, 'dragged', e.onCourt) : refusing(state.i, state.by);
    case 'release':
      if (state.at === 'held' && state.way === 'dragged') return letGo(state, e.onCourt);
      if (state.at !== 'pressed') return same;
      if (state.putsBack) return { state: RESTING };
      return state.playable ? holding(state.i, state.by === 'mouse' ? 'carried' : 'tapped') : refusing(state.i, state.by);
    case 'click':
      if (state.at === 'held') return state.way === 'dragged' ? same : letGo(state, e.onCourt);
      return state.at === 'refused' ? { state: RESTING } : same;
    case 'activate':
      if (state.at === 'held' && state.i === e.i) return letGo(state, true);
      return e.playable ? holding(e.i, 'keyed') : refusing(e.i, 'keyboard');
    case 'cancel':
      return { state: RESTING };
  }
}
