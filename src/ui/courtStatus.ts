/* The stats around the court. Each side's stats stand over that player: your Space and position over you,
   his Pressure and balance over him. Energy has a tile by the hand, where it is spent. */
import { T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { IC, zoneIcon } from './icons.ts';
import type { PlayerLabels } from './playerLabels.ts';
import { readout, type Change, type Preview, type Readout } from './preview.ts';
import { signed } from './text.ts';
import type { TipTopic } from './tips.ts';

export interface CourtStatusParts {
  /* follow the players */
  labels: PlayerLabels;
  /* holds the Energy tile */
  energy: HTMLElement;
  reducedMotion: boolean;
  /* anchor is what was tapped */
  onTip(topic: TipTopic, anchor: HTMLElement): void;
}

export interface CourtStatus {
  /* preview is what the highlighted card or button would do, or null */
  render(game: Game, preview: Preview | null): void;
}

type StatKey = 'energy' | 'press' | 'space' | 'zone' | 'offBalance';
interface Stat { root: HTMLButtonElement; note: HTMLElement; value: HTMLElement; after: HTMLElement }
/* next is the previewed value, if it would change; good says whether that is what the player wants */
interface StatView { value: string; of?: string; next?: string; good?: boolean; note: string; state?: string; aria: string }

function buildStat(key: StatKey, cls: string, icon: string, name: string, onTap: (root: HTMLElement) => void): Stat {
  const root = document.createElement('button');
  root.className = 'stat-box ' + cls + ' ' + key;
  root.innerHTML = icon + '<span class="sn">' + name + '</span><span class="so"></span><span class="sv"><b></b><u></u></span>';
  root.onclick = () => onTap(root);
  const part = (selector: string) => root.querySelector<HTMLElement>(selector)!;
  return { root, note: part('.so'), value: part('b'), after: part('u') };
}

function fillStat(stat: Stat, v: StatView) {
  stat.value.textContent = v.value; stat.note.textContent = v.note;
  /* The total gives its place to the previewed value, so the box needs no more room while previewing. */
  stat.after.textContent = v.next ? '\u2192 ' + v.next : v.of ? '/' + v.of : '';
  stat.after.className = v.next ? (v.good ? 'good' : 'bad') : 'of';
  stat.root.dataset.state = v.state ?? '';
  stat.root.setAttribute('aria-label', v.aria + (v.next ? ', becomes ' + v.next : ''));
}

/* the previewed value when it differs from the current one */
const changed = <V>(now: V, next: V) => next !== now ? String(next) : undefined;

/* What his Pressure will do when the beat settles. */
function threat({ pressLeft, space, kept }: Readout) {
  if (!pressLeft) return { note: '\u2713 Cleared', state: 'clear' };
  return { note: space ? 'Takes ' + (space - kept) + ' Space' : 'Steals the ball', state: 'danger' };
}
function pressureView(now: Readout, next: Readout, total: number): StatView {
  /* Pressure left and no Space at risk means the preview is the beat settling: he has taken his share, so say what that was. */
  const settled = next.pressLeft > 0 && next.kept === next.space;
  const { note, state } = total ? threat(settled ? now : next) : { note: 'None this beat', state: 'clear' };
  return { value: String(now.pressLeft), of: total ? String(total) : undefined, next: changed(now.pressLeft, next.pressLeft), good: next.pressLeft < now.pressLeft, note, state,
    aria: 'His Pressure: ' + now.pressLeft + ' left of ' + total + '. ' + note };
}
const spaceView = (now: Readout, next: Readout): StatView => ({
  value: String(now.space), next: changed(now.space, next.space), good: next.space > now.space, note: '+' + next.space * T.per + '% shot',
  aria: 'Your Space: ' + now.space });
const zoneView = (now: Readout, next: Readout): StatView => ({
  value: now.zone, next: changed(now.zone, next.zone), good: true, note: T.pts[next.zone] + ' pts',
  aria: 'You are at the ' + now.zone + ', worth ' + T.pts[now.zone] });
function balanceView(now: Readout, next: Readout): StatView {
  const name = (r: Readout) => r.offBalance ? 'Off-balance' : 'Balanced', state = next.offBalance === now.offBalance ? '' : next.offBalance ? 'tipping' : 'recovering';
  return { value: name(next), note: next.offBalance ? '+' + T.offBalance + '% shot' : '', state: state || (now.offBalance ? 'tipped' : 'steady'),
    aria: 'He is ' + name(now).toLowerCase() + (state ? ', becomes ' + name(next).toLowerCase() : '') };
}
const energyView = (now: Readout, next: Readout): StatView => ({
  value: String(now.energy), of: String(T.energy), next: changed(now.energy, next.energy), good: true, note: '', aria: 'Energy: ' + now.energy + ' of ' + T.energy });

/* Whose label a change floats over, and whether it is good for the player. A move and energy already show on their own stat. */
function floatFor(change: Change): { over: keyof PlayerLabels; good: boolean } | null {
  switch (change.kind) {
    case 'space': case 'shot': case 'max': return { over: 'me', good: change.amount > 0 };
    case 'pressure': return { over: 'him', good: change.amount < 0 };
    case 'offBalance': return { over: 'him', good: change.knocked };
    case 'steal': return { over: 'him', good: false };
    case 'move': case 'energy': case 'draw': return null;
  }
}
function floatsOver(whose: keyof PlayerLabels, changes: Change[]) {
  return changes.map(change => {
    const float = floatFor(change);
    return float?.over === whose ? '<i class="' + (float.good ? 'good' : 'bad') + '">' + change.text + '</i>' : '';
  }).join('');
}

export function createCourtStatus({ labels, energy, reducedMotion, onTip }: CourtStatusParts): CourtStatus {
  /* Built once and only refilled, so an animation survives a hover. */
  const stat = (host: HTMLElement, key: StatKey, cls: string, icon: string, name: string) => { const s = buildStat(key, cls, icon, name, root => onTip(key, root)); host.append(s.root); return s };
  function floats(host: HTMLElement) { const el = document.createElement('div'); el.className = 'floats'; el.setAttribute('aria-hidden', 'true'); host.append(el); return el }
  const float = { me: floats(labels.me), him: floats(labels.him) };
  const stats = {
    space: stat(labels.me, 'space', 'main', IC.sep, 'Your Space'), zone: stat(labels.me, 'zone', 'strip', zoneIcon(['Paint', 'Mid', 'Arc']), ''),
    press: stat(labels.him, 'press', 'main', IC.press, 'His Pressure'), offBalance: stat(labels.him, 'offBalance', 'strip', IC.offBalance, ''),
    energy: stat(energy, 'energy', 'tile', IC.mom, 'Energy'),
  };
  let lastSpace = { possNo: -1, space: 0 };

  function announceSpaceChange(possNo: number, space: number) {
    if (possNo === lastSpace.possNo && space !== lastSpace.space) popSpaceChange(space - lastSpace.space);
    lastSpace = { possNo, space };
  }
  /* Web Animations rather than CSS, so the reduced-motion check and the cleanup live in one place. */
  function popSpaceChange(change: number) {
    if (reducedMotion) return;
    const pop = document.createElement('i'), { root, value } = stats.space;
    pop.className = 'pop ' + (change < 0 ? 'bad' : 'good'); pop.textContent = signed(change); root.append(pop);
    pop.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-40px)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => pop.remove();
    value.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
  }

  return {
    render(game, preview) {
      /* Kept up after a possession ends: only the first one has nothing to show before it. */
      const p = game.state.p;
      labels.me.hidden = labels.him.hidden = energy.hidden = !p;
      if (!p) return;
      const now = readout(game), next = preview?.after ?? now, changes = preview?.changes ?? [];
      fillStat(stats.space, spaceView(now, next)); fillStat(stats.zone, zoneView(now, next));
      fillStat(stats.press, pressureView(now, next, p.look.press)); fillStat(stats.offBalance, balanceView(now, next));
      fillStat(stats.energy, energyView(now, next));
      float.me.innerHTML = floatsOver('me', changes); float.him.innerHTML = floatsOver('him', changes);
      announceSpaceChange(game.state.possNo, now.space);
    },
  };
}
