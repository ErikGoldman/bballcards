/* The stats on and around the court: the Pressure, Space, Position and Energy tiles, and the badge over the defender. */
import { T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { signed } from './dom.ts';
import { IC, zoneIcon } from './icons.ts';
import { possessionInPlay, readout, type Readout } from './preview.ts';
import type { TipTopic } from './tips.ts';

export interface CourtStatusParts {
  /* holds the Pressure, Space and Position tiles */
  tiles: HTMLElement;
  /* holds the Energy tile */
  energy: HTMLElement;
  /* kept over the defender's head by the view */
  himStatus: HTMLElement;
  reducedMotion: boolean;
  onTip(topic: TipTopic): void;
}

export interface CourtStatus {
  /* next is what the highlighted card would make of it, or null */
  render(game: Game, next: Readout | null): void;
}

type TileKey = 'energy' | 'press' | 'space' | 'zone';
interface Tile { root: HTMLButtonElement; value: HTMLElement; after: HTMLElement; sub: HTMLElement }

const TILE_SPEC: [TileKey, string, string][] = [
  ['energy', IC.mom, 'Energy'], ['press', IC.press, 'Pressure'], ['space', IC.sep, 'Space'], ['zone', zoneIcon(['Paint', 'Mid', 'Arc']), 'Position'],
];

/* Energy sits by the hand, where it is spent; the others sit on the court. */
function buildTiles(hostOf: (key: TileKey) => HTMLElement, onTap: (key: TileKey) => void): Record<TileKey, Tile> {
  const made = {} as Record<TileKey, Tile>;
  for (const [key, icon, label] of TILE_SPEC) {
    const root = document.createElement('button');
    root.className = 'tile ' + key;
    root.innerHTML = '<span class="tl">' + icon + '<span class="tn">' + label + '</span><span class="ts"></span></span><span class="tv"><b></b><u></u></span>';
    root.onclick = () => onTap(key);
    hostOf(key).append(root);
    made[key] = { root, value: root.querySelector('b')!, after: root.querySelector('u')!, sub: root.querySelector('.ts')! };
  }
  return made;
}

/* value and sub are HTML; next is the previewed value, if the highlighted card would change it */
interface TileView { value: string; next?: string; sub: string; label: string; state?: 'ok' | 'none' | 'down' }

function fillTile(t: Tile, v: TileView) {
  t.value.innerHTML = v.value; t.sub.innerHTML = v.sub;
  t.after.textContent = v.next ? '\u2192 ' + v.next : '';
  t.root.dataset.state = v.state ?? '';
  t.root.setAttribute('aria-label', v.label + (v.next ? ', becomes ' + v.next : ''));
}

function pressureTile(left: number, need: number): TileView {
  const label = 'Pressure: ' + left + ' left of ' + need;
  if (!need) return { value: '0', sub: 'none', label, state: 'none' };
  if (!left) return { value: '0', sub: '&#10003; Cleared', label, state: 'ok' };
  return { value: String(left), sub: 'of ' + need, label };
}

/* the previewed value when it differs from the current one */
const changed = <V>(now: V, next: V | undefined) => next !== undefined && next !== now ? String(next) : undefined;

function leanBadge(now: Readout, next: Readout | null) {
  const willLean = !!next && !now.leaning && next.leaning, willUse = !!next && now.leaning && !next.leaning;
  if (!now.leaning && !willLean) return '';
  const shown = willLean && next ? next : now, bonus = T.lean;
  const [cls, label] = willLean ? [' ghost', 'Leans'] : willUse ? [' used', 'Removed'] : ['', 'Leaning'];
  const tip = 'Leaning: +' + bonus + '% on your shot until a card removes it.';
  return '<button class="lean' + cls + '" title="' + tip + '" aria-label="' + tip + '">' + IC[shown.side === 'Left' ? 'leanLeft' : 'leanRight'] + '<span><b>' + label + '</b><em>+' + bonus + '% shot</em></span></button>';
}

export function createCourtStatus(parts: CourtStatusParts): CourtStatus {
  /* The tiles are built once and only refilled, so the Space change animation survives a hover. */
  const tiles = buildTiles(key => key === 'energy' ? parts.energy : parts.tiles, parts.onTip);
  parts.himStatus.onclick = () => parts.onTip('lean');
  let lastSpace = { possNo: -1, space: 0 }, shownLeanBadge = '';

  function renderTiles(now: Readout, next: Readout | null, pressNeed: number) {
    fillTile(tiles.energy, { value: now.energy + '<small>/' + T.energy + '</small>', next: changed(now.energy, next?.energy), sub: '', label: 'Energy: ' + now.energy + ' of ' + T.energy });
    fillTile(tiles.press, { ...pressureTile(now.pressLeft, pressNeed), next: changed(now.pressLeft, next?.pressLeft) });
    fillTile(tiles.space, { value: String(now.space), next: changed(now.space, next?.space), sub: '+' + now.space * T.per + '%', label: 'Space: ' + now.space, state: next && next.space < now.space ? 'down' : undefined });
    fillTile(tiles.zone, { value: now.zone, next: changed(now.zone, next?.zone), sub: T.pts[now.zone] + 'pt', label: 'You are at the ' + now.zone + ', worth ' + T.pts[now.zone] });
  }
  function announceSpaceChange(possNo: number, space: number) {
    if (possNo === lastSpace.possNo && space !== lastSpace.space) popSpaceChange(tiles.space, space - lastSpace.space);
    lastSpace = { possNo, space };
  }
  /* Web Animations rather than CSS, so the reduced-motion check and the cleanup live in one place. */
  function popSpaceChange(tile: Tile, change: number) {
    if (parts.reducedMotion) return;
    const pop = document.createElement('i');
    pop.className = 'pop' + (change < 0 ? ' down' : ''); pop.textContent = signed(change); tile.root.append(pop);
    pop.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-40px)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => pop.remove();
    tile.value.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
  }
  /* Only rewritten when it changes, so its entrance animation plays once per lean rather than on every hover. */
  function showLeanBadge(html: string) {
    if (html !== shownLeanBadge) { shownLeanBadge = html; parts.himStatus.innerHTML = html }
  }

  return {
    render(game, next) {
      const p = possessionInPlay(game);
      parts.tiles.hidden = parts.energy.hidden = !p;
      if (!p) { showLeanBadge(''); return }
      const now = readout(game);
      renderTiles(now, next, p.look.press);
      announceSpaceChange(game.state.possNo, now.space);
      showLeanBadge(leanBadge(now, next));
    },
  };
}
