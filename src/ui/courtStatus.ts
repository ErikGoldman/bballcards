/* The stats around the court. Each side's stats stand over that player: your Space and shot over you,
   his Pressure and whether he is off-balance over him. Energy has a tile by the hand, where it is spent. */
import { T } from '../engine/rules.ts';
import type { Game } from '../engine/game.ts';
import { IC } from './icons.ts';
import type { PlayerLabels } from './playerLabels.ts';
import { readout, type Preview, type Readout } from './preview.ts';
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

type StatKey = 'energy' | 'press' | 'space' | 'shot' | 'offBalance';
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

/* What his Pressure will do when the beat settles, and nothing once it is cleared: the 0 says that. */
function threat({ pressLeft, space, kept }: Readout) {
  if (!pressLeft) return '';
  return space ? 'Takes ' + (space - kept) + ' Space' : 'Steals the ball';
}
function pressureView(now: Readout, next: Readout, total: number): StatView {
  /* Pressure left and no Space at risk means the preview is the beat settling: he has taken his share, so say what that was. */
  const settled = next.pressLeft > 0 && next.kept === next.space, note = threat(settled ? now : next);
  return { value: String(now.pressLeft), of: total ? String(total) : undefined, next: changed(now.pressLeft, next.pressLeft), good: next.pressLeft < now.pressLeft, note, state: note ? 'danger' : 'clear',
    aria: 'The defender\u2019s Pressure: ' + now.pressLeft + ' left of ' + total + '. ' + note };
}
const spaceView = (now: Readout, next: Readout): StatView => ({
  value: String(now.space), next: changed(now.space, next.space), good: next.space > now.space, note: '', aria: 'Your Space: ' + now.space });
const shotView = (now: Readout, next: Readout): StatView => ({
  value: now.pct + '%', next: next.pct !== now.pct ? next.pct + '%' : undefined, good: next.pct > now.pct, note: '', aria: 'Your shot: ' + now.pct + ' percent' });
/* A status rather than a stat: there is nothing to show unless he has it or is about to. */
function offBalanceView(now: Readout, next: Readout): StatView {
  const state = next.offBalance === now.offBalance ? (now.offBalance ? 'on' : 'absent') : next.offBalance ? 'coming' : 'going';
  const aria = { on: 'The defender is off-balance', absent: '', coming: 'The defender would be off-balance', going: 'Off-balance would be removed' }[state];
  return { value: 'Off-balance', note: '+' + T.offBalance + '% shot', state, aria };
}
const energyView = (now: Readout, next: Readout): StatView => ({
  value: String(now.energy), of: String(T.energy), next: changed(now.energy, next.energy), good: true, note: '', aria: 'Energy: ' + now.energy + ' of ' + T.energy });

export function createCourtStatus({ labels, energy, reducedMotion, onTip }: CourtStatusParts): CourtStatus {
  /* Built once and only refilled, so an animation survives a hover. */
  const stat = (host: HTMLElement, key: StatKey, cls: string, icon: string, name: string) => { const s = buildStat(key, cls, icon, name, root => onTip(key, root)); host.append(s.root); return s };
  const stats = {
    space: stat(labels.me, 'space', 'main', IC.sep, 'Your Space'), shot: stat(labels.me, 'shot', 'strip', '', 'Shot'),
    press: stat(labels.him, 'press', 'main', IC.press, 'Pressure'), offBalance: stat(labels.him, 'offBalance', 'strip', IC.offBalance, ''),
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
      const now = readout(game), next = preview?.after ?? now;
      fillStat(stats.space, spaceView(now, next)); fillStat(stats.shot, shotView(now, next));
      fillStat(stats.press, pressureView(now, next, p.look.press)); fillStat(stats.offBalance, offBalanceView(now, next));
      fillStat(stats.energy, energyView(now, next));
      announceSpaceChange(game.state.possNo, now.space);
    },
  };
}
