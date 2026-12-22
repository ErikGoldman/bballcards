/* Wires the UI parts to a game: holds what the player is pointing at, runs actions and redraws. */
import { T } from '../engine/rules.ts';
import type { Game, GameEvent, PlayCheck } from '../engine/game.ts';
import { previewAction, renderActionButtons, watchActionButtons, type Action } from './actionButtons.ts';
import { announceBeat } from './beatReveal.ts';
import { markCourt } from './courtTarget.ts';
import { createCourtStatus } from './courtStatus.ts';
import { $ } from './dom.ts';
import { createHand } from './hand.ts';
import { possessionInPlay, previewCard, type Preview } from './preview.ts';
import { createSheets } from './sheets.ts';
import { renderShotMeter } from './shotMeter.ts';
import { renderInfoLine, tipHTML, type InfoSubject, type TipTopic } from './tips.ts';
import { renderBeats, renderScore } from './topBar.ts';
import { tourSteps } from './tour.ts';
import { runTutorial, tutorialSeen } from './tutorial.ts';
import type { ObserveTutorial, TutorialOpener } from './tutorialObserver.ts';
import { createView } from './view.ts';

/* What the player can choose to do during a beat. */
export type PlayerAction = { t: 'play'; i: number } | { t: 'endBeat' } | { t: 'shoot' };

/* newGame is called for the first game and for every "Play again", observeTutorial for every trip through the tutorial. */
export function startApp(newGame: () => Game, observeTutorial: ObserveTutorial): void {
  const reducedMotion = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* highlighted is the card in the hand to preview, -1 for none */
  let game = newGame(), highlighted = -1, busy = false, tip = '';
  /* the End beat or Shoot button being pointed at */
  let pointedAction: Action | null = null;

  const view = createView({ stage: $('#stage'), panel: $('#side'), reducedMotion });
  const courtStatus = createCourtStatus({ labels: view.labels, energy: $('#energy'), reducedMotion, onTip: showTip });
  const sheets = createSheets(reducedMotion, {
    onNextPossession: () => act(() => game.next()),
    onPlayAgain: () => act(() => { game = newGame(); return game.start() }),
  });
  const hand = createHand($('#hand'), $('#stage'), reducedMotion, {
    ready: () => !busy,
    playable: i => check({ t: 'play', i }).ok,
    onPlay: i => attempt({ t: 'play', i }),
    /* The card is highlighted at this point, so its reason is already on show. */
    onRefused: () => {},
    onHighlight: i => { if (i === highlighted) return; highlighted = i; if (!busy) renderHighlight() },
    onHold: hold => { tip = ''; markCourt($('#app'), $('#stage'), hold) },
  });

  function showTip(topic: TipTopic) {
    const p = possessionInPlay(game); if (!p) return;
    tip = tipHTML(topic, p); renderInfo();
  }

  const infoSubject = (): InfoSubject => highlighted >= 0 ? { card: highlighted } : tip ? { tip } : null;
  /* what the highlighted card or button would change, or null if nothing is highlighted or it cannot be played */
  const previewHighlighted = (): Preview | null => highlighted >= 0 ? previewCard(game, highlighted) : pointedAction && previewAction(game, pointedAction);

  const drawShotMeter = (shown: Game, preview: Preview | null = null) => renderShotMeter($('#shot'), shown, preview, () => showTip('space'));
  function renderReadouts() {
    const preview = previewHighlighted();
    renderBeats(game, () => showTip('rule')); courtStatus.render(game, preview); drawShotMeter(game, preview); view.ghost(preview && preview.pose);
  }
  const renderInfo = () => renderInfoLine($('#info'), game, infoSubject());
  function renderHighlight() { renderReadouts(); renderInfo() }
  const renderLog = (text: string) => { $('#log').textContent = text };
  function renderAll() {
    renderScore(game); renderReadouts(); hand.render(game); renderInfo(); renderActionButtons(game); renderLog(game.state.log);
    view.rest(game.state.phase, game.snap());
    if (!busy) sheets.render(game);
  }

  let tutorialDue: TutorialOpener | null = tutorialSeen() ? null : 'firstVisit';
  function startTutorial(openedBy: TutorialOpener) {
    tutorialDue = null;
    const steps = tourSteps({ game, view, reducedMotion, drawShotMeter, drawCourtStatus: shown => courtStatus.render(shown, null) });
    runTutorial(steps, observeTutorial(openedBy, steps.map(s => s.title)));
  }
  /* Its steps point at the play screen, so between possessions it waits for the next beat to start. */
  function replayTutorial() { if (possessionInPlay(game)) startTutorial('helpButton'); else tutorialDue = 'helpButton' }

  let announcedBeat = '';
  /* A waiting tutorial takes the place of the beat announcement, since its first steps cover the same ground. */
  function greetNewBeat() {
    const p = possessionInPlay(game), beat = p ? game.state.possNo + ':' + p.beat : '';
    const isNew = beat !== announcedBeat;
    announcedBeat = beat;
    if (!p || !isNew) return;
    if (tutorialDue) { startTutorial(tutorialDue); return }
    announceBeat($('#stage'), $('#beats'), { beat: p.beat, beats: T.beats, look: p.look.name, rule: p.look.rule });
  }
  function act(perform: () => GameEvent[]) {
    if (busy) return;
    const events = perform(); if (!events.length) { renderAll(); return }
    pointedAction = null; tip = ''; busy = true; $('#app').classList.add('busy'); sheets.close(); hand.removeSpent(game);
    view.play(events, e => { if (e.text) renderLog(e.text) }, () => { busy = false; $('#app').classList.remove('busy'); renderAll(); greetNewBeat() });
  }

  /* The one place that says whether the player may do something, however they went about it. */
  const check = (action: PlayerAction): PlayCheck => action.t === 'play' ? game.canPlay(action.i) : { ok: true };
  function attempt(action: PlayerAction) {
    if (!check(action).ok) return;
    act(() => action.t === 'play' ? game.playCard(action.i) : action.t === 'endBeat' ? game.endBeat() : game.shoot());
  }

  $('#end').onclick = () => attempt({ t: 'endBeat' });
  $('#shoot').onclick = () => attempt({ t: 'shoot' });
  $('#help').onclick = replayTutorial;
  /* Mid-animation it is only remembered: the redraw at the end picks it up. */
  watchActionButtons(action => { pointedAction = action; if (!busy) renderReadouts() });

  /* Drawn before the opening animation, so the court has its final size from the start. */
  const opening = game.start();
  renderAll();
  act(() => opening);
}
