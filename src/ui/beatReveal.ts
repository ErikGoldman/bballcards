/* When a beat starts, the new look pops up over the court, then shrinks into its place in the beat bar. */

export interface BeatAnnouncement { beat: number; beats: number; look: string; rule: string }

const ADVANCE_MS = 350, HOLD_MS = 900, RECEDE_MS = 320;
const reducedMotion = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
const escapeHtml = (s: string) => s.replace(/[&<>"]/g, c => '&#' + c.charCodeAt(0) + ';');

function buildPopup(a: BeatAnnouncement): HTMLElement {
  const pop = document.createElement('div');
  pop.className = 'beat-pop';
  /* The beat bar carries the same content for assistive tech. */
  pop.setAttribute('aria-hidden', 'true');
  let steps = '';
  for (let i = 1; i <= a.beats; i++) steps += '<i>' + i + '</i>';
  pop.innerHTML = '<span class="bp-steps" style="--count:' + a.beats + '">' + steps + '</span>' +
    '<small>Phase ' + a.beat + '</small><b>' + escapeHtml(a.look) + '</b><span>' + escapeHtml(a.rule) + '</span>';
  return pop;
}

/* The marker starts on the previous beat (off the left edge for beat 1) and slides onto the new one. */
function advanceMarker(pop: HTMLElement, beat: number) {
  const steps = pop.querySelector<HTMLElement>('.bp-steps')!;
  steps.style.setProperty('--at', String(beat - 2));
  void steps.offsetWidth;
  steps.style.setProperty('--at', String(beat - 1));
  steps.children[beat - 1].classList.add('now');
}

function recedeInto(pop: HTMLElement, bar: HTMLElement): Animation {
  const from = pop.getBoundingClientRect(), to = bar.getBoundingClientRect();
  const dx = to.left + to.width / 2 - (from.left + from.width / 2), dy = to.top + to.height / 2 - (from.top + from.height / 2);
  const scale = Math.min(1, to.height / from.height);
  return pop.animate(
    [{ transform: 'none', opacity: 1 }, { transform: 'translate(' + dx + 'px,' + dy + 'px) scale(' + scale + ')', opacity: 0 }],
    { duration: RECEDE_MS, easing: 'cubic-bezier(.5,0,.8,.4)', fill: 'forwards' });
}

/* over: the element the popup is centred on. bar: where it recedes to; it is dimmed until the popup lands. */
export function announceBeat(over: HTMLElement, bar: HTMLElement, a: BeatAnnouncement): void {
  document.querySelector('.beat-pop')?.remove();
  bar.classList.remove('arriving');
  if (reducedMotion()) return;

  const pop = buildPopup(a), stage = over.getBoundingClientRect();
  pop.style.left = stage.left + stage.width / 2 + 'px';
  pop.style.top = stage.top + stage.height * 0.4 + 'px';
  document.body.append(pop);
  bar.classList.add('arriving');
  advanceMarker(pop, a.beat);

  setTimeout(() => {
    /* A newer announcement may have replaced this popup while it was held. */
    if (!pop.isConnected) return;
    recedeInto(pop, bar).onfinish = () => { pop.remove(); bar.classList.remove('arriving') };
  }, ADVANCE_MS + HOLD_MS);
}
