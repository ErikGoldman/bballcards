/* Everything above the court: the score, the opponent, the beat tracker and this beat's rule. */
import { DEF, T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { defenderPortrait } from './art.ts';
import { $, esc } from './dom.ts';
import { IC } from './icons.ts';

const stat = (label: string, value: string) => '<span class="stat"><small>' + label + '</small><b>' + value + '</b></span>';

export function renderScore(game: Game): void {
  const S = game.state, toGo = Math.max(0, S.target - S.score);
  $('#score').innerHTML = stat('Score to go', toGo + '<small> pts</small>') + stat('Possessions', S.possLeft + '<small> left</small>');
  $('#def').innerHTML = '<span class="vs"><small>VS</small> ' + esc(DEF.name) + '</span>' + defenderPortrait();
}

export function renderBeats(game: Game, onRuleTap: (rule: HTMLElement) => void): void {
  /* Left up after a possession ends, so the court keeps its size. */
  const el = $('#beats'), p = game.state.p;
  if (!p) return;
  const look = p.look;
  let h = '<ol class="steps" aria-label="Phase ' + p.beat + ' of ' + T.beats + '">';
  for (let i = 1; i <= T.beats; i++) {
    const [cls, name] = i < p.beat ? ['done', 'Done'] : i === p.beat ? ['now', esc(look.name)] : ['', '???'];
    h += '<li class="' + cls + '"><span class="n">' + i + '</span><span class="bl">Phase ' + i + ':</span><b>' + name + '</b></li>';
  }
  el.innerHTML = h + '</ol><button class="rule" aria-label="This phase: ' + esc(look.rule) + '">' + IC.eye + '<b>' + esc(look.name) + '</b><span>' + esc(look.rule) + '</span></button>';
  const rule = el.querySelector<HTMLElement>('.rule')!;
  rule.onclick = () => onRuleTap(rule);
}
