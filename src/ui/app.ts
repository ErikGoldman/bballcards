/* Wires the UI parts to a game: holds what the player is pointing at, runs actions and redraws. */
import { T } from '../engine/rules.ts';
import type { Game, GameEvent } from '../engine/game.ts';
import { previewAction, renderActionButtons, watchActionButtons, type Action } from './actionButtons.ts';
import { announceBeat } from './beatReveal.ts';
import { markCourt } from './courtTarget.ts';
import { createCourtStatus } from './courtStatus.ts';
import { $, announce, shake } from './dom.ts';
import { createHand } from './hand.ts';
import { createPopup } from './popup.ts';
import type { Box } from './popupPlace.ts';
import { possessionInPlay, previewCard, type Preview } from './preview.ts';
import { freePlay, type PlayerAction, type Session } from './session.ts';
import { createSheets } from './sheets.ts';
import { renderShotMeter } from './shotMeter.ts';
import { playersArea } from './stageArea.ts';
import { cardNoteHTML, refusalHTML, tipHTML, type TipTopic } from './tips.ts';
import { renderBeats, renderScore } from './topBar.ts';
import { createTutorial, tutorialSeen } from './tutorial.ts';
import type { ObserveTutorial } from './tutorialObserver.ts';
import { createView } from './view.ts';

/* newGame is called for the first game and for every "Play again", observeTutorial for every trip through the tutorial. */
export function startApp(newGame: () => Game, observeTutorial: ObserveTutorial): void {
  const reducedMotion = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* the game on screen, and the player's own, which is another one while the tutorial runs */
  let session = freePlay(newGame()), own = session;
  /* highlighted is the card in the hand to preview, -1 for none */
  let highlighted = -1, holding = false, busy = false;
  /* put off until the events being shown are over */
  let postponed: (() => void) | null = null;
  /* the open tip and what was tapped for it */
  let tip: { html: string; anchor: Box } | null = null;
  /* the End beat or Shoot button being pointed at */
  let pointedAction: Action | null = null;

  const view = createView({ stage: $('#stage'), panel: $('#side'), reducedMotion });
  const popup = createPopup(reducedMotion);
  const courtStatus = createCourtStatus({ labels: view.labels, energy: $('#energy'), reducedMotion, onTip: showTip });
  const sheets = createSheets(reducedMotion, {
    onNextPossession: () => act(() => session.game.next()),
    onPlayAgain: () => act(() => { session = own = freePlay(newGame()); return session.game.start() }),
  });
  const hand = createHand($('#hand'), $('#stage'), reducedMotion, {
    ready: () => !busy,
    check: i => session.check({ t: 'play', i }),
    wants: i => session.wants({ t: 'play', i }),
    onPlay: i => attempt({ t: 'play', i }),
    /* The card is highlighted at this point, so the popup already gives the reason. */
    onRefused: i => { const verdict = session.check({ t: 'play', i }); popup.stress(); if (!verdict.ok) announce(verdict.reason) },
    onHighlight: i => { if (i === highlighted) return; highlighted = i; if (!busy) renderHighlight() },
    onHold: hold => { holding = !!hold; markCourt($('#app'), $('#stage'), hold); if (!busy) renderPopup() },
  });

  function showTip(topic: TipTopic, anchor: HTMLElement) {
    const p = possessionInPlay(session.game); if (!p) return;
    tip = { html: tipHTML(topic, p), anchor: anchor.getBoundingClientRect() }; renderPopup();
    announce($('#popup').textContent!);
  }
  function closeTip() { if (tip) { tip = null; renderPopup() } }
  /* The coach says what the card it asks for does, so the popup waits until the card is picked up. */
  const coachSpeaksForHighlighted = () => !holding && session.wants({ t: 'play', i: highlighted });
  function renderPopup() {
    if (highlighted >= 0 && possessionInPlay(session.game) && !coachSpeaksForHighlighted()) popup.show(cardNoteHTML(session.game, highlighted, checkHighlighted()), hand.raisedBox(highlighted), [playersArea($('#stage'))]);
    else if (tip) popup.show(tip.html, tip.anchor);
    else popup.hide();
  }

  const checkHighlighted = () => session.check({ t: 'play', i: highlighted });
  /* what the highlighted card or button would change, or null if nothing is highlighted or it cannot be played */
  function previewHighlighted(): Preview | null {
    if (highlighted >= 0) return checkHighlighted().ok ? previewCard(session.game, highlighted) : null;
    return pointedAction && previewAction(session.game, pointedAction);
  }

  const drawShotMeter = (shown: Game, preview: Preview | null) => renderShotMeter($('#shot'), shown, preview, meter => showTip('shot', meter));
  function renderReadouts() {
    const { game } = session, preview = previewHighlighted();
    renderBeats(game, rule => showTip('rule', rule)); courtStatus.render(game, preview); drawShotMeter(game, preview); view.ghost(preview && preview.pose);
  }
  function renderHighlight() { renderReadouts(); renderPopup() }
  const renderLog = (text: string) => { $('#log').textContent = text };
  function renderAll() {
    const { game } = session;
    renderScore(game); renderReadouts(); hand.render(game); renderPopup(); renderActionButtons(session); renderLog(game.state.log);
    view.rest(game.state.phase, game.snap());
    if (busy) return;
    tutorial.render();
    /* The coach has the last word on the lesson's possession, not the summary. */
    if (tutorial.isOpen()) sheets.close(); else sheets.render(game);
  }

  const beatOnScreen = () => { const p = possessionInPlay(session.game); return p ? session.game.state.possNo + ':' + p.beat : '' };
  let announcedBeat = '';
  function greetNewBeat() {
    const p = possessionInPlay(session.game), beat = beatOnScreen(), isNew = beat !== announcedBeat;
    announcedBeat = beat;
    if (p && isNew) announceBeat($('#stage'), $('#beats'), { beat: p.beat, beats: T.beats, look: p.look.name, rule: p.look.rule });
  }
  function settle() {
    busy = false; $('#app').classList.remove('busy');
    const next = postponed; postponed = null;
    if (next) next(); else { renderAll(); greetNewBeat() }
  }
  function act(perform: () => GameEvent[]) {
    if (busy) return;
    const events = perform(); if (!events.length) { renderAll(); return }
    pointedAction = null; tip = null; busy = true; $('#app').classList.add('busy'); sheets.close(); hand.removeSpent(session.game); popup.hide();
    view.play(events, e => { if (e.text) renderLog(e.text) }, settle);
  }
  function whenSettled(then: () => void) { if (busy) postponed = then; else then() }

  function attempt(action: PlayerAction, button?: HTMLElement) {
    const verdict = session.check(action);
    if (verdict.ok) act(() => session.perform(action));
    else if (button) refuseButton(button, verdict.reason);
  }
  function refuseButton(button: HTMLElement, reason: string) {
    tip = { html: refusalHTML(reason), anchor: button.getBoundingClientRect() }; renderPopup();
    popup.stress(); shake(button, reducedMotion); announce(reason);
  }

  function putOnScreen(next: Session) { session = next; tip = null; hand.removeSpent(session.game) }
  function startOwnGame() {
    /* Drawn before the opening animation, so the court has its final size from the start. */
    const opening = own.game.start();
    renderAll();
    act(() => opening);
  }
  const tutorial = createTutorial(reducedMotion, observeTutorial, {
    /* The coach introduces the lesson, so its first beat is not announced. */
    onEnter: lesson => { putOnScreen(lesson); announcedBeat = beatOnScreen(); renderAll() },
    onLeave: () => whenSettled(() => {
      putOnScreen(own);
      if (own.game.state.phase === 'intro') startOwnGame(); else { renderAll(); greetNewBeat() }
    }),
    onReadOn: renderAll,
    drawMeter: shown => drawShotMeter(shown, null),
    askedCard: () => hand.raisedBox(session.game.state.p!.hand.findIndex((_, i) => session.wants({ t: 'play', i }))),
  });

  $('#end').onclick = () => attempt({ t: 'endBeat' }, $('#end'));
  $('#shoot').onclick = () => attempt({ t: 'shoot' }, $('#shoot'));
  $('#help').onclick = () => whenSettled(() => tutorial.open('helpButton'));
  /* Capture, so that this comes before the tap opens another. */
  document.addEventListener('click', closeTip, true);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeTip() });
  addEventListener('resize', () => { tip = null; if (!busy) renderPopup() });
  /* Mid-animation it is only remembered: the redraw at the end picks it up. */
  watchActionButtons(action => { pointedAction = action; if (!busy) renderReadouts() });

  if (tutorialSeen()) startOwnGame(); else tutorial.open('firstVisit');
}
