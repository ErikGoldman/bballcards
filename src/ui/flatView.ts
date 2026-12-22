/* A plain 2D court for when WebGL is unavailable, laid out like the 3D one: the hoop is on the right.
   No animation: events are stepped through at once, and CSS slides the dots. */
import type { Snap } from '../engine/game.ts';
import type { Zone } from '../engine/rules.ts';
import { trackPlayers } from './playerLabels.ts';
import { openness } from './pose.ts';
import { freeWidth, onResize } from './stageArea.ts';
import type { View, ViewParts } from './view.ts';

/* shares of the free width */
const ZONE_X: Record<Zone, number> = { Arc: .24, Mid: .44, Paint: .64 }, OPEN_GAP = .12;
const DOT = 36, TIGHT_GAP = DOT + 8;

export function createFlatView(parts: ViewParts): View {
  const { stage } = parts, court = document.createElement('div'); court.id = 'flat';
  court.innerHTML = Object.keys(ZONE_X).map(zone => '<div class="spot" data-zone="' + zone + '">' + zone + '</div>').join('') + '<div class="hoop"></div>' +
    '<div class="path" hidden></div><div class="dot him ghost" hidden>D</div><div class="dot me ghost" hidden>You</div><div class="dot him">D</div><div class="dot me">You</div><div class="note">Flat view: 3D is unavailable here.</div>';
  stage.append(court);
  const part = (selector: string) => court.querySelector<HTMLElement>(selector)!;
  const me = part('.me:not(.ghost)'), him = part('.him:not(.ghost)'), meGhost = part('.me.ghost'), himGhost = part('.him.ghost'), path = part('.path');
  const track = trackPlayers(stage, draw);
  let shown: Snap | null = null, ghost: Snap | null = null;

  const setX = (el: HTMLElement, x: number) => { el.style.left = x + 'px' };
  function spots(s: Snap) {
    const width = freeWidth(parts), meX = ZONE_X[s.zone] * width;
    return { meX, himX: meX + TIGHT_GAP + OPEN_GAP * width * openness(s.space), hoopX: .93 * width, width };
  }
  function putHim(el: HTMLElement, s: Snap, x: number) { setX(el, x); el.dataset.offBalance = s.offBalance ?? '' }
  function draw() {
    court.classList.toggle('on', !!shown); if (!shown) return;
    const now = spots(shown);
    court.querySelectorAll<HTMLElement>('.spot').forEach(el => setX(el, ZONE_X[el.dataset.zone as Zone] * now.width));
    setX(part('.hoop'), now.hoopX); setX(me, now.meX); putHim(him, shown, now.himX);
    drawGhost(shown, now);
    track.follow(now.meX, now.himX, me.offsetTop + court.offsetTop - DOT / 2, now.width);
  }
  function drawGhost(from: Snap, now: ReturnType<typeof spots>) {
    const next = ghost && spots(ghost), moves = !!next && next.meX !== now.meX;
    meGhost.hidden = path.hidden = !moves;
    himGhost.hidden = !next || (next.himX === now.himX && ghost!.offBalance === from.offBalance);
    if (!next) return;
    setX(meGhost, next.meX); putHim(himGhost, ghost!, next.himX);
    path.classList.toggle('out', next.meX < now.meX);
    setX(path, Math.min(now.meX, next.meX)); path.style.width = Math.abs(next.meX - now.meX) + 'px';
  }
  onResize(parts, draw);
  return {
    labels: track.labels,
    himBounds() {
      const dot = him.getBoundingClientRect(), label = track.labels.him.getBoundingClientRect();
      if (!label.width) return dot;
      const left = Math.min(dot.left, label.left), top = Math.min(dot.top, label.top);
      return new DOMRect(left, top, Math.max(dot.right, label.right) - left, Math.max(dot.bottom, label.bottom) - top);
    },
    ghost(pose) { ghost = pose; draw() },
    glide(s) { shown = s; draw() },
    rest(_phase, s) { shown = s; draw() },
    play(evs, step, done) { ghost = null; draw(); evs.forEach(step); done() },
  };
}
