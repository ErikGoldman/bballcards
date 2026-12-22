/* The shot meter: the chance to score and what it is made of, and the maximum from where you stand. */
import { T } from '../engine/rules.ts';
import type { Game, Possession } from '../engine/game.ts';
import type { Preview, Readout } from './preview.ts';

/* A percentage on the meter, with what the highlighted card would make it. */
const meterFigure = (name: string, now: number, after: number | null, cls = '') =>
  '<span class="smg ' + cls + '"><span>' + name + '</span><b>' + now + '%</b>' + (after != null && after !== now ? '<u' + (after < now ? ' class="down"' : '') + '>&rarr; ' + after + '%</u>' : '') + '</span>';

function shotMeter(game: Game, p: Possession, next: Readout | null) {
  const f = game.forecast(), per = T.per, base = T.base[p.zone], keep = f.steal ? 0 : f.space, risk = p.space - keep;
  const offBalance = p.offBalance ? T.offBalance : 0, close = game.closeOn() ? T.close : 0;
  const after = next && next.pct, ghost = next ? Math.max(0, next.kept - keep) : 0;
  let x = 0;
  const seg = (cls: string, w: number, extra = '') => { w = Math.max(0, Math.min(100 - x, w)); const s = '<i class="' + cls + '" style="left:' + x + '%;width:' + w + '%' + extra + '"></i>'; x += w; return s };
  const ticks = (n: number) => n > 0 ? ';background-size:' + (100 / n) + '% 100%' : '';
  let bar = seg('z', base) + seg('s', keep * per, ticks(keep)) + seg('s risk', risk * per, ticks(risk)) + seg('ob', offBalance) + seg('d', f.due) + (ghost ? seg('g', ghost * per, ticks(ghost)) : '');
  const shown = f.steal ? 0 : f.pct;
  bar += '<i class="mk" style="left:' + shown + '%"></i><i class="cap" style="left:' + f.cap + '%"></i>';
  if (next && next.cap !== f.cap) bar += '<i class="cap next' + (next.cap < f.cap ? ' down' : '') + '" style="left:' + next.cap + '%"></i>';
  let lab = '<span class="z">' + p.zone + ' ' + base + '%</span><span class="s">Space +' + keep * per + '%</span>';
  if (risk) lab += '<span class="rk">' + risk + ' at risk' + (f.steal ? ': steal' : '') + '</span>';
  if (offBalance) lab += '<span class="ob">Off-balance +' + offBalance + '%</span>';
  if (f.due) lab += '<span class="d">Due +' + f.due + '%</span>';
  if (p.lift) lab += '<span class="m">Max +' + p.lift + '%</span>';
  if (close) lab += '<span class="rk">Close Out -' + close + '%</span>';
  return '<button class="sm" id="shotm" aria-label="Shot ' + shown + ' percent for ' + f.pts + ', maximum ' + f.cap + ' percent. Space ' + p.space + '.">' +
    '<span class="smh">' + meterFigure('Shot', shown, after) + '<em>for ' + f.pts + '</em></span>' +
    '<span class="smb">' + bar + '</span><span class="smc" style="--cap:' + f.cap + '%">' + meterFigure('Max', f.cap, next && next.cap, 'max') + '</span><span class="sml">' + lab + '</span></button>';
}

/* preview is what the highlighted card or button would do, or null */
export function renderShotMeter(el: HTMLElement, game: Game, preview: Preview | null, onTap: (meter: HTMLElement) => void): void {
  /* Left up after a possession ends, so the court keeps its size. */
  const p = game.state.p;
  if (!p) return;
  el.innerHTML = shotMeter(game, p, preview && preview.after);
  const meter = el.querySelector<HTMLElement>('#shotm')!;
  meter.onclick = () => onTap(meter);
}
