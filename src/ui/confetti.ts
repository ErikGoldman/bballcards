/* A burst of paper falling over an element, for a win. Cosmetic: the pieces remove themselves. */

const COLOURS = ['var(--act)', 'var(--brand-hot)', 'var(--space)', 'var(--pos)', '#fff'];
const PIECES = 90;

const between = (lo: number, hi: number) => lo + Math.random() * (hi - lo);

function dropPiece(layer: HTMLElement, index: number) {
  const piece = document.createElement('i');
  piece.style.left = between(0, 100) + '%';
  piece.style.background = COLOURS[index % COLOURS.length];
  piece.style.width = between(6, 11) + 'px';
  piece.style.height = between(10, 18) + 'px';
  layer.append(piece);
  const drift = between(-120, 120), spin = between(-720, 720);
  piece.animate([
    { transform: 'translate(0,-10vh) rotate(0deg)', opacity: 1 },
    { opacity: 1, offset: .8 },
    { transform: 'translate(' + drift + 'px,110vh) rotate(' + spin + 'deg)', opacity: 0 },
  ], { duration: between(1800, 3200), delay: between(0, 700), easing: 'cubic-bezier(.2,.6,.4,1)', fill: 'backwards' }).onfinish = () => {
    piece.remove();
    if (!layer.childElementCount) layer.remove();
  };
}

export function burstConfetti(over: HTMLElement): void {
  const layer = document.createElement('div');
  layer.className = 'confetti';
  layer.setAttribute('aria-hidden', 'true');
  over.append(layer);
  for (let i = 0; i < PIECES; i++) dropPiece(layer, i);
}
