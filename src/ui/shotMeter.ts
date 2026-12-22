/* The shot meter: the chance to score and what it is made of, and the maximum from where you stand.
   With a preview it shows the shot as it would be: what is gained is green, in the place it would take. */
import { T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { readout, type Preview, type Readout } from './preview.ts';

export interface ShotMeter {
  /* preview is what the highlighted card or button would do, or null */
  render(game: Game, preview: Preview | null): void;
}

/* The parts of the bar from left to right. points is their width in percent, steps how many ticks they are divided into. */
interface Part { points: number; steps?: number }
const PARTS = { zone: 'z', zoneGain: 'g', space: 's', spaceGain: 'g', risk: 's risk', offBalance: 'ob', offBalanceGain: 'g', due: 'd' };
type PartName = keyof typeof PARTS;

function partsOf(now: Readout, next: Readout): Record<PartName, Part> {
  const zone = Math.min(T.base[now.zone], T.base[next.zone]), kept = Math.min(now.kept, next.kept);
  const spaces = (count: number): Part => ({ points: count * T.per, steps: count });
  const offBalance = next.offBalance ? T.offBalance : 0;
  return {
    zone: { points: zone }, zoneGain: { points: T.base[next.zone] - zone },
    space: spaces(kept), spaceGain: spaces(next.kept - kept), risk: spaces(next.space - next.kept),
    offBalance: { points: now.offBalance ? offBalance : 0 }, offBalanceGain: { points: now.offBalance ? 0 : offBalance },
    due: { points: next.due },
  };
}

function legend(now: Readout, next: Readout): string {
  const item = (cls: string, text: string, gained = false) => '<span class="' + cls + (gained ? ' gained' : '') + '">' + text + '</span>', risk = next.space - next.kept;
  return item('z', next.zone + ' ' + T.base[next.zone] + '%', T.base[next.zone] > T.base[now.zone]) +
    item('s', 'Space +' + next.kept * T.per + '%', next.kept > now.kept) +
    (risk ? item('rk', risk + ' at risk') : '') +
    (next.offBalance ? item('ob', 'Off-balance +' + T.offBalance + '%', !now.offBalance) : '') +
    (next.due ? item('d', 'Due +' + next.due + '%') : '') +
    (next.lift ? item('m', 'Max +' + next.lift + '%', next.lift > now.lift) : '') +
    (next.close ? item('rk', 'Close Out -' + next.close + '%') : '');
}

const figure = (name: string) => '<span>' + name + '</span><b></b><u></u>';
function fillFigure(el: HTMLElement, now: number, next: number) {
  el.querySelector('b')!.textContent = now + '%';
  const after = el.querySelector('u')!;
  after.textContent = next === now ? '' : '\u2192 ' + next + '%';
  after.classList.toggle('down', next < now);
}

export function createShotMeter(host: HTMLElement, onTap: (meter: HTMLElement) => void): ShotMeter {
  /* Built once and only refilled, so that everything on it slides to its new place. */
  host.innerHTML = '<button class="sm" id="shotm" hidden><span class="smh"><span class="smg">' + figure('Shot') + '</span><em></em></span>' +
    '<span class="smb">' + Object.entries(PARTS).map(([name, cls]) => '<i class="' + cls + '" data-part="' + name + '"></i>').join('') + '<i class="mk"></i><i class="cap"></i></span>' +
    '<span class="smc"><span class="smg max">' + figure('Max') + '</span></span><span class="sml"></span></button>';
  const find = (selector: string) => host.querySelector<HTMLElement>(selector)!;
  const meter = find('.sm'), shot = find('.smh .smg'), max = find('.smg.max');
  meter.onclick = () => onTap(meter);

  function drawBar(now: Readout, next: Readout) {
    let left = 0;
    for (const [name, { points, steps }] of Object.entries(partsOf(now, next))) {
      const el = find('[data-part=' + name + ']'), width = Math.min(100 - left, points);
      el.classList.toggle('empty', !width);
      el.style.left = left + '%'; el.style.width = width + '%'; el.style.backgroundSize = steps ? 100 / steps + '% 100%' : '';
      left += width;
    }
  }
  return {
    render(game, preview) {
      /* Left up after a possession ends, so the court keeps its size. */
      if (!game.state.p) return;
      const now = readout(game), next = preview?.after ?? now, { pts } = game.forecast();
      meter.hidden = false;
      meter.setAttribute('aria-label', 'Shot ' + now.pct + ' percent for ' + pts + ', maximum ' + now.cap + ' percent. Space ' + now.space + '.');
      fillFigure(shot, now.pct, next.pct); fillFigure(max, now.cap, next.cap); find('em').textContent = 'for ' + pts;
      drawBar(now, next);
      meter.style.setProperty('--pct', next.pct + '%'); meter.style.setProperty('--cap', next.cap + '%');
      meter.dataset.maxGoes = next.cap > now.cap ? 'up' : next.cap < now.cap ? 'down' : '';
      find('.sml').innerHTML = legend(now, next);
    },
  };
}
