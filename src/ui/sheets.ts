/* The sheets over the court between possessions and at the end of a game. */
import type { Game, Summary } from '../engine/game.ts';
import { burstConfetti } from './confetti.ts';
import { $, $opt } from './dom.ts';
import { plural } from './text.ts';

export interface SheetHooks { onNextPossession(): void; onPlayAgain(): void }
export interface Sheets {
  /* opens the sheet the game's phase calls for, or closes it */
  render(game: Game): void;
  close(): void;
}

/* The engine ends the game as soon as the target cannot be reached, which can leave possessions unplayed. */
const lossReason = (m: Summary) => m.possLeft > 0
  ? 'Out of reach: ' + plural(m.possLeft, 'possession') + ' left cannot make up ' + plural(m.target - m.score, 'point') + '.'
  : 'Out of possessions.';
const winMargin = (m: Summary) => m.possLeft > 0 ? 'With ' + plural(m.possLeft, 'possession') + ' to spare.' : 'On your last possession.';
const possessionTitle = (m: Summary) => m.kind === 'steal' ? 'Stolen' : m.made ? (m.pts === 3 ? 'Three!' : 'Bucket') : 'Missed';
const possessionStory = (m: Summary) => m.kind === 'steal'
  ? 'You did not clear the Pressure and had no Space to give up. No shot.'
  : 'A ' + m.pts + '-point shot from the ' + m.zone + ' at <b>' + m.pct + '%</b> with ' + m.space + ' Space' + (m.offBalance ? ' and the defender off-balance' : '') + '.';

function possessionSheet(m: Summary) {
  let h = '<h2 class="' + (m.made ? 'win' : m.kind === 'steal' ? 'bad' : '') + '">' + possessionTitle(m) + '</h2><div class="pts">+' + m.points + '</div>';
  h += '<p>' + possessionStory(m) + '</p>';
  h += '<p>Score <b>' + m.score + ' / ' + m.target + '</b> · ' + plural(m.possLeft, 'possession') + ' left</p>';
  if (m.due) h += '<p class="due">You are due: <b>+' + m.due + '%</b> on your next shot.</p>';
  return h + '<div class="row"><button class="big go" id="sgo">Next possession</button></div>';
}

function gameOverSheet(m: Summary, won: boolean) {
  return '<p class="verdict-kicker">Final</p><h2 class="verdict">' + (won ? 'You win' : 'You lose') + '</h2>' +
    '<div class="final"><b>' + m.score + '</b><span>/ ' + m.target + '</span></div>' +
    '<p class="verdict-why">' + (won ? winMargin(m) : lossReason(m)) + '</p>' +
    '<p class="last"><b>Last possession: ' + possessionTitle(m) + '</b> ' + possessionStory(m) + '</p>' +
    '<div class="row"><button class="big go" id="sgo">Play again</button></div>';
}

export function createSheets(reducedMotion: boolean, hooks: SheetHooks): Sheets {
  /* The sheet is rebuilt on every render, so the game it celebrated is remembered to celebrate once. */
  let celebrated: Game | null = null;
  function celebrateOnce(game: Game) {
    if (celebrated === game || reducedMotion) return;
    celebrated = game;
    $('#shc').classList.add('celebrate');
    burstConfetti($('#sheet'));
  }
  function open(html: string, kind: string, onGo: () => void) {
    const content = $('#shc'); content.className = 'sh ' + kind; content.innerHTML = html;
    $('#sheet').classList.add('on');
    $opt('#shc button')?.focus({ preventScroll: true });
    $('#sgo').onclick = onGo;
  }
  function close() { $('#sheet').classList.remove('on'); $('#shc').innerHTML = '' }
  return {
    close,
    render(game) {
      const { phase, summary } = game.state;
      if (!summary || (phase !== 'summary' && phase !== 'won' && phase !== 'lost')) { close(); return }
      if (phase === 'summary') { open(possessionSheet(summary), '', hooks.onNextPossession); return }
      open(gameOverSheet(summary, phase === 'won'), phase, hooks.onPlayAgain);
      if (phase === 'won') celebrateOnce(game);
    },
  };
}
