/* The two elements that follow the players around the court. Their contents belong to the caller. */
import { placeLabels } from './labelLayout.ts';

export interface PlayerLabels { readonly me: HTMLElement; readonly him: HTMLElement }

export interface LabelTrack {
  labels: PlayerLabels;
  /* The labels stand on the line y pixels down the stage; right is where its free part ends. */
  follow(meX: number, himX: number, y: number, right: number): void;
}

/* onResize is called when a label's contents change size, for views that do not redraw every frame. */
export function trackPlayers(stage: HTMLElement, onResize: () => void = () => {}): LabelTrack {
  const make = (whose: string) => { const el = document.createElement('div'); el.className = 'player-label ' + whose; stage.append(el); return el };
  const labels = { me: make('me'), him: make('him') };
  /* Remembered, because asking the page every frame would force a layout every frame. */
  const size = new Map<Element, { width: number; height: number }>();
  const sizeOf = (el: Element) => size.get(el) ?? { width: 0, height: 0 };
  const watcher = new ResizeObserver(changes => {
    for (const { target } of changes) { const { offsetWidth: width, offsetHeight: height } = target as HTMLElement; size.set(target, { width, height }) }
    onResize();
  });
  watcher.observe(labels.me); watcher.observe(labels.him);
  function put(el: HTMLElement, x: number, y: number) {
    /* On a short stage a tall label would be cut off at the top. */
    el.style.transform = 'translate(' + x.toFixed(1) + 'px,' + Math.max(4, y - sizeOf(el).height).toFixed(1) + 'px)';
  }
  return {
    labels,
    follow(meX, himX, y, right) {
      const at = placeLabels({ headX: meX, width: sizeOf(labels.me).width }, { headX: himX, width: sizeOf(labels.him).width }, right);
      put(labels.me, at.me, y); put(labels.him, at.him, y);
    },
  };
}
