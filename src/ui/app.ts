/* DOM rendering and input. Reads the engine; all rule changes go through Game actions. */
import { T, CARDS, DEF, type CardId } from '../engine/rules.ts';
import type { Forecast, Game, GameEvent, Possession, Summary } from '../engine/game.ts';
import { IC, zoneIcon } from './icons.ts';
import { cardArt, defenderPortrait } from './art.ts';
import { createView } from './view3d.ts';
import { previewPlay, readout, type Readout } from './preview.ts';
import { cardIndexAt, enableCardDrag } from './drag.ts';
import { announceBeat } from './beatReveal.ts';

function $<E extends HTMLElement = HTMLElement>(s: string): E {
  const el = document.querySelector<E>(s);
  if (!el) throw new Error('Missing element ' + s);
  return el;
}
const $opt = (s: string) => document.querySelector<HTMLElement>(s);
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const tk = (ic: string, txt: string, cls: string, label: string) => '<span class="tk ' + cls + '" title="' + label + '">' + ic + (txt ? '<b>' + txt + '</b>' : '') + '</span>';
function fxTokens(id: CardId) {
  const c = CARDS[id];
  return c.tok.map(t => tk(IC[t[0]], t[1], t[2] || '', esc(c.text))).join('');
}
const signed = (n: number) => (n > 0 ? '+' : '') + n;
/* the previewed value when it differs from the current one */
const changed = <V>(now: V, next: V | undefined) => next !== undefined && next !== now ? String(next) : undefined;

/* newGame is called for the first game and for every "Play again". */
export function startApp(newGame: () => Game): void {
  const RM = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* sel is the tapped card, hover the card under the mouse, dragging the card being dragged; -1 for none */
  let G = newGame(), sel = -1, hover = -1, dragging = -1, busy = false, howtoOpen = false, tipText = '';
  const View = createView($('#stage'), RM);
  /* hover and drag are fleeting, so they win over a selection for what the readouts preview */
  const transient = () => dragging >= 0 ? dragging : hover;
  const highlighted = () => transient() >= 0 ? transient() : sel;

  /* the current possession; only valid while playing() */
  const pos = (): Possession => G.state.p!;
  const playing = () => G.state.phase === 'play' && !!G.state.p;
  function nowLine(id: CardId) {
    const e = G.effectOf(id), o: string[] = [];
    if (e.space) o.push((e.space > 0 ? '+' : '') + e.space + ' Space'); if (e.relief) o.push('-' + e.relief + ' Pressure');
    if (e.lean > 0 && !pos().leaning) o.push('he leans'); if (e.lean < 0) o.push('uses lean');
    return o.join(', ');
  }
  const TIP = {
    energy: () => '<b>Energy.</b> You get ' + T.energy + ' each beat to pay for cards. At the Arc, each energy you have not spent when you shoot adds +' + T.set + '% (a set shot).',
    press: () => '<b>Pressure.</b> Bring it down to 0 before the beat ends, or before you shoot. If you do not, you lose half your Space, and with no Space he steals the ball. It resets every beat.',
    rule: () => '<b>' + esc(pos().look.name) + '.</b> ' + esc(pos().look.rule) + ' This only lasts for the current beat.',
    space: () => '<b>Space.</b> It carries from beat to beat. Every point is +' + T.per + '% on your shot. Drive spends it to move in.',
    lean: () => '<b>He is leaning.</b> Your shot is +' + T.lean.Arc + '% while it lasts, or +' + T.lean.Mid + '% from Mid, where you can pull up before he recovers. It stays until a card uses it: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears his Pressure).',
    zone: () => '<b>Where you are.</b> Your shot starts at ' + T.base.Arc + '% from the Arc (worth 3), ' + T.base.Mid + '% from Mid and ' + T.base.Paint + '% in the Paint (worth 2), plus ' + T.per + '% per Space. The most a shot can be is ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint. Mid is the pull-up spot: a lean is worth double there. Position carries between beats.',
  };
  function showTip(html: string) { tipText = html; renderInfo() }

  const stat = (label: string, value: string) => '<span class="stat"><small>' + label + '</small><b>' + value + '</b></span>';
  function renderHUD() {
    const S = G.state, toGo = Math.max(0, S.target - S.score);
    $('#score').innerHTML = stat('Score to go', toGo + '<small> pts</small>') + stat('Possessions', S.possLeft + '<small> left</small>');
    $('#def').innerHTML = '<span class="vs"><small>VS</small> ' + esc(DEF.name) + '</span>' + defenderPortrait();
  }
  /* what the highlighted card would change, or null if nothing is highlighted or it cannot be played */
  function previewHighlighted(): Readout | null {
    const i = highlighted();
    return playing() && i >= 0 && i < pos().hand.length ? previewPlay(G, i) : null;
  }
  function renderReadouts() {
    const next = previewHighlighted(), now = playing() ? readout(G) : null;
    renderBeats(); renderTiles(now, next); renderShot(next); renderLeanBadge(now, next);
  }
  function renderBeats() {
    const el = $('#beats');
    if (!playing()) { el.innerHTML = ''; return }
    const p = pos(), look = p.look;
    let h = '<ol class="steps" aria-label="Beat ' + p.beat + ' of ' + T.beats + '">';
    for (let i = 1; i <= T.beats; i++) {
      const [cls, name] = i < p.beat ? ['done', 'Done'] : i === p.beat ? ['now', esc(look.name)] : ['', '???'];
      h += '<li class="' + cls + '"><span class="n">' + i + '</span><span class="bl">Beat ' + i + ':</span><b>' + name + '</b></li>';
    }
    el.innerHTML = h + '</ol><button class="rule" aria-label="This beat: ' + esc(look.rule) + '">' + IC.eye + '<b>' + esc(look.name) + '</b><span>' + esc(look.rule) + '</span></button>';
    el.querySelector<HTMLElement>('.rule')!.onclick = () => showTip(TIP.rule());
  }
  function shotMeter(p: Possession, f: Forecast, next: Readout | null) {
    const per = T.per, base = T.base[p.zone], keep = f.steal ? 0 : f.space, risk = p.space - keep;
    const lean = p.leaning ? T.lean[p.zone] : 0, close = G.closeOn() ? T.close : 0, setB = f.set;
    const after = next && next.pct, ghost = next ? Math.max(0, next.kept - keep) : 0;
    let x = 0;
    const seg = (cls: string, w: number, extra = '') => { w = Math.max(0, Math.min(100 - x, w)); const s = '<i class="' + cls + '" style="left:' + x + '%;width:' + w + '%' + extra + '"></i>'; x += w; return s };
    const ticks = (n: number) => n > 0 ? ';background-size:' + (100 / n) + '% 100%' : '';
    let bar = seg('z', base) + seg('s', keep * per, ticks(keep)) + seg('s risk', risk * per, ticks(risk)) + seg('l', lean) + seg('e', setB) + seg('d', f.due) + (ghost ? seg('g', ghost * per, ticks(ghost)) : '');
    const shown = f.steal ? 0 : f.pct;
    bar += '<i class="mk" style="left:' + shown + '%"></i><i class="cap" style="left:' + f.cap + '%"></i>';
    let lab = '<span class="z">' + p.zone + ' ' + base + '%</span><span class="s">Space ' + keep + ' x ' + per + '% = ' + keep * per + '%</span>';
    if (risk) lab += '<span class="rk">' + risk + ' Space at risk' + (f.steal ? ': steal' : '') + '</span>';
    if (lean) lab += '<span class="l">Lean +' + lean + '%</span>';
    if (setB) lab += '<span class="e">Set shot +' + setB + '%</span>';
    if (f.due) lab += '<span class="d">Due +' + f.due + '%</span>';
    if (close) lab += '<span class="rk">Close Out -' + close + '%</span>';
    return '<button class="sm" id="shotm" aria-label="Shot ' + shown + ' percent for ' + f.pts + '. Space ' + p.space + '.">' +
      '<span class="smh"><span>Shot</span><b>' + shown + '%</b>' + (after != null && after !== shown ? '<u' + (after < shown ? ' class="down"' : '') + '>&rarr; ' + after + '%</u>' : '') + '<em>for ' + f.pts + ' · max ' + f.cap + '%</em></span>' +
      '<span class="smb">' + bar + '</span><span class="sml">' + lab + '</span></button>';
  }
  function renderShot(next: Readout | null) {
    const el = $('#shot');
    if (!playing()) { el.innerHTML = ''; return }
    el.innerHTML = shotMeter(pos(), G.forecast(), next);
    $('#shotm').onclick = () => showTip(TIP.space());
  }
  /* The tiles are built once and only refilled, so the Space change animation survives a hover. */
  const tiles = buildTiles($('#tiles'), key => showTip(TIP[key]()));
  let lastSpace = { possNo: -1, space: 0 };
  function renderTiles(now: Readout | null, next: Readout | null) {
    const host = $('#tiles'); host.hidden = !now; if (!now) return;
    const need = pos().look.press;
    fillTile(tiles.energy, { value: String(now.energy), next: changed(now.energy, next?.energy), sub: 'of ' + T.energy, label: 'Energy: ' + now.energy + ' of ' + T.energy });
    fillTile(tiles.press, { ...pressureTile(now.pressLeft, need), next: changed(now.pressLeft, next?.pressLeft) });
    fillTile(tiles.space, { value: String(now.space), next: changed(now.space, next?.space), sub: '+' + now.space * T.per + '%', label: 'Space: ' + now.space, state: next && next.space < now.space ? 'down' : undefined });
    fillTile(tiles.zone, { value: now.zone, next: changed(now.zone, next?.zone), sub: T.pts[now.zone] + 'pt', label: 'You are at the ' + now.zone + ', worth ' + T.pts[now.zone] });
    const possNo = G.state.possNo;
    if (possNo === lastSpace.possNo && now.space !== lastSpace.space) popSpaceChange(tiles.space, now.space - lastSpace.space);
    lastSpace = { possNo, space: now.space };
  }
  /* Web Animations rather than CSS, so the reduced-motion check and the cleanup live in one place. */
  function popSpaceChange(tile: Tile, change: number) {
    if (RM) return;
    const pop = document.createElement('i');
    pop.className = 'pop' + (change < 0 ? ' down' : ''); pop.textContent = signed(change); tile.root.append(pop);
    pop.animate([{ opacity: 1, transform: 'translateY(0)' }, { opacity: 0, transform: 'translateY(-40px)' }], { duration: 1100, easing: 'ease-out' }).onfinish = () => pop.remove();
    tile.value.animate([{ transform: 'scale(1.45)' }, { transform: 'scale(1)' }], { duration: 450, easing: 'ease-out' });
  }
  let shownLeanBadge = '';
  /* Only rewritten when it changes, so its entrance animation plays once per lean rather than on every hover. */
  function renderLeanBadge(now: Readout | null, next: Readout | null) {
    const h = now ? leanBadge(now, next) : '';
    if (h !== shownLeanBadge) { shownLeanBadge = h; View.himStatus.innerHTML = h }
  }
  function leanBadge(now: Readout, next: Readout | null) {
    const willLean = !!next && !now.leaning && next.leaning, willUse = !!next && now.leaning && !next.leaning;
    if (!now.leaning && !willLean) return '';
    const shown = willLean && next ? next : now, bonus = T.lean[shown.zone];
    const [cls, label] = willLean ? [' ghost', 'Leans'] : willUse ? [' used', 'Used'] : ['', 'Leaning'];
    const tip = 'Leaning: +' + bonus + '% on your shot until a card uses it.';
    return '<button class="lean' + cls + '" title="' + tip + '" aria-label="' + tip + '">' + IC[shown.side === 'Left' ? 'leanLeft' : 'leanRight'] + '<span><b>' + label + '</b><em>+' + bonus + '% shot</em></span></button>';
  }
  function cardHTML(id: CardId, i: number) {
    const c = CARDS[id]; let cls = 'card', ft = '';
    const cp = G.canPlay(i);
    if (!cp.ok) { cls += ' off'; ft = '<span class="why">' + esc(cp.reason) + '</span>' }
    else { const n = nowLine(id); if (n) ft = '<span class="now">Now: <b>' + n + '</b></span>' }
    if (i === sel) cls += ' sel';
    const cost = G.costOf(id);
    return '<button class="' + cls + '" data-i="' + i + '" aria-label="' + esc(c.name + '. ' + c.text) + '">' + cardArt(id) +
      '<span class="cost' + (cost ? '' : ' free') + '" title="Energy cost">' + IC.mom + cost + '</span>' +
      '<h3>' + esc(c.name) + '</h3><span class="body"><span class="fx">' + fxTokens(id) + '</span><p>' + esc(c.text) + '</p><span class="ft">' + ft + '</span></span></button>';
  }
  function renderHand() {
    const h = $('#hand'); const sl = h.scrollLeft;
    if (!playing()) { h.innerHTML = ''; return }
    h.innerHTML = pos().hand.map((id, i) => cardHTML(id, i)).join(''); h.scrollLeft = sl;
    h.querySelectorAll<HTMLElement>('.card').forEach(b => b.onclick = () => {
      if (busy) return; const i = +b.dataset.i!; sel = sel === i ? -1 : i; tipText = '';
      renderHand(); renderInfo(); renderReadouts();
    });
  }
  /* Ignored mid-animation: the state has already moved on, and the readouts catch up when it ends. */
  function setHover(i: number) { if (!busy && i !== hover) { hover = i; renderReadouts(); renderInfo() } }
  function setDragging(i: number) { dragging = i; $('#app').classList.toggle('dragging', i >= 0); renderReadouts(); renderInfo() }
  /* Touch has no hover: a tap selects, and the selection drives the preview instead. */
  function listenToHand(hand: HTMLElement) {
    hand.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') setHover(cardIndexAt(e.target)) });
    hand.addEventListener('pointerleave', () => setHover(-1));
    /* Dropping anywhere above the hand plays the card, as in most card games; back over the hand or below it cancels. */
    const aboveHand = (_x: number, y: number) => y < hand.getBoundingClientRect().top;
    enableCardDrag(hand, {
      canDrag: i => !busy && G.canPlay(i).ok,
      isDropTarget: aboveHand,
      onStart: setDragging,
      onArmed: armed => $('#stage').classList.toggle('armed', armed),
      onEnd: (i, dropped) => {
        $('#stage').classList.remove('armed'); setDragging(-1);
        if (dropped) act(() => G.playCard(i));
      },
    });
  }
  function renderInfo() {
    /* a hovered or dragged card shows over a tip, and a tip over the selected card */
    const el = $('#info'), card = transient() >= 0 ? transient() : tipText ? -1 : sel;
    if (card < 0 && tipText) { el.innerHTML = tipText; return }
    if (!playing() || card < 0 || card >= pos().hand.length) { el.innerHTML = ''; return }
    const id = pos().hand[card], c = CARDS[id], cp = G.canPlay(card), n = nowLine(id);
    el.innerHTML = '<b>' + esc(c.name) + '.</b> ' + esc(c.text) + (cp.ok ? (n ? ' Right now: <b>' + n + '</b>.' : '') : ' <span class="warn">' + esc(cp.reason) + '.</span>');
  }
  const outOfMoves = (p: Possession) => p.energy === 0 || !p.hand.some((_, i) => G.canPlay(i).ok);
  function renderAct() {
    const on = playing();
    const eb = $<HTMLButtonElement>('#end'), sb = $<HTMLButtonElement>('#shoot');
    if (on) {
      const p = pos(), last = p.beat >= T.beats, f = G.forecast();
      eb.disabled = last; eb.classList.toggle('nudge', !last && outOfMoves(p)); eb.innerHTML = 'End beat<small>' + (last ? 'Last beat: shoot' : 'Next: beat ' + (p.beat + 1)) + '</small>';
      sb.disabled = false; sb.classList.toggle('risk', f.steal);
      sb.innerHTML = IC.ball + 'Shoot<small>' + (f.steal ? 'He steals it first' : f.pct + '% for ' + f.pts) + '</small>';
    } else { eb.disabled = true; eb.classList.remove('nudge'); sb.disabled = true; eb.innerHTML = 'End beat<small>&nbsp;</small>'; sb.innerHTML = IC.ball + 'Shoot<small>&nbsp;</small>' }
  }
  function renderLog(text?: string) { $('#log').textContent = text ?? (G.state.log || '') }
  function renderAll() { renderHUD(); renderReadouts(); renderHand(); renderInfo(); renderAct(); renderLog(); View.rest(G.state.phase, G.snap()); renderSheet() }

  /* sheets */
  function openSheet(html: string) { $('#shc').innerHTML = html; $('#sheet').classList.add('on'); $opt('#shc button')?.focus({ preventScroll: true }) }
  function closeSheet() { $('#sheet').classList.remove('on'); $('#shc').innerHTML = '' }
  const LEGEND: [string, string][] = [[IC.mom, 'Energy: ' + T.energy + ' each beat'], [IC.sep, 'Space: banked, +' + T.per + '% each'], [IC.press, 'Pressure: clear it each beat'], [IC.eye, 'This beat only: his threat'], [IC.mom, 'Unspent at the Arc: set shot'], [IC.leanRight, 'Lean: +' + T.lean.Arc + '% shot, or use it'], [IC.in, 'Move in a zone'], [IC.out, 'Move out a zone']];
  function howto(btn: string) {
    return '<h2>How to play</h2>' +
      '<p>Score <b>' + T.target + ' points in ' + T.poss + ' possessions</b>. The game ends early if the target goes out of reach.</p><ul>' +
      '<li><b>A possession is up to ' + T.beats + ' beats.</b> Each beat you draw ' + T.draw + ' cards and get ' + T.energy + ' energy.</li>' +
      '<li><b>Space and position carry from beat to beat.</b> Your shot is a base for where you stand (Arc ' + T.base.Arc + '% for 3, Mid ' + T.base.Mid + '% and Paint ' + T.base.Paint + '% for 2) plus ' + T.per + '% per Space. Each spot has a ceiling: ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid, ' + T.cap.Paint + '% in the Paint.</li>' +
      '<li><b>Each beat he brings Pressure and one threat.</b> Clear the Pressure or you lose half your Space, and with no Space he steals the ball. The threat changes a rule for that beat only.</li>' +
      '<li><b>Lean.</b> Some moves make him lean. While he leans your shot is +' + T.lean.Arc + '%, and +' + T.lean.Mid + '% from Mid. It lasts until you use it: Drive moves in for free, Snatch Back gives +7 Space, Spin Move clears his Pressure.</li>' +
      '<li><b>Shoot whenever you like.</b> The current beat is settled first.</li>' +
      '<li><b>Set shot.</b> From the Arc, each energy you have not spent when you shoot adds +' + T.set + '% and lifts the ceiling, up to ' + (T.cap.Arc + T.set * T.energy) + '%.</li>' +
      '<li><b>Due.</b> Miss, and ' + Math.round(T.dueShare * 100) + '% of that shot is added to your next one and its ceiling. It keeps building until you make one.</li>' +
      '<li><b>Order matters.</b> Openers want to go first, Hesitation doubles what you made this beat, Drive spends Space to move in, and Stepback or Back It Out give ground back. Each card shows what it would do right now.</li>' +
      '</ul>' +
      '<div class="lg">' + LEGEND.map(x => '<span>' + x[0] + x[1] + '</span>').join('') + '</div>' +
      '<div class="row"><button class="big go" id="hgo">' + btn + '</button></div>';
  }
  function showHowto() { howtoOpen = true; openSheet(howto('Got it')); $('#hgo').onclick = () => { howtoOpen = false; closeSheet(); renderSheet() } }
  const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
  /* The engine ends the game as soon as the target cannot be reached, which can leave possessions unplayed. */
  const lossReason = (m: Summary) => m.possLeft > 0
    ? 'Out of reach: ' + plural(m.possLeft, 'possession') + ' left cannot make up ' + plural(m.target - m.score, 'point') + '.'
    : 'Out of possessions.';
  function renderSheet() {
    if (howtoOpen || busy) return;
    const S = G.state, ph = S.phase;
    if (ph === 'play') { closeSheet(); return }
    if (ph === 'intro') { openSheet(howto('Start')); $('#hgo').onclick = () => act(() => G.start()); return }
    const m = S.summary!;
    const title = m.kind === 'steal' ? 'Stolen' : m.made ? (m.pts === 3 ? 'Three!' : 'Bucket') : 'Missed';
    let h = '<h2 class="' + (m.made ? 'win' : m.kind === 'steal' ? 'bad' : '') + '">' + title + '</h2><div class="pts">+' + m.points + '</div>';
    h += m.kind === 'steal' ? '<p>You did not clear his Pressure and had no Space to give up. No shot.</p>' : '<p>A ' + m.pts + '-point shot from the ' + m.zone + ' at <b>' + m.pct + '%</b> with ' + m.space + ' Space' + (m.lean ? ' and him leaning' : '') + '.</p>';
    h += '<p>Score <b>' + m.score + ' / ' + m.target + '</b> · ' + plural(m.possLeft, 'possession') + ' left</p>';
    if (m.due && ph === 'summary') h += '<p class="due">You are due: <b>+' + m.due + '%</b> on your next shot.</p>';
    if (ph === 'summary') {
      h += '<div class="row"><button class="big go" id="sgo">Next possession</button></div>'; openSheet(h); $('#sgo').onclick = () => act(() => G.next()); return;
    }
    h += ph === 'won' ? '<p class="tag">You win</p>' : '<p class="warn">' + lossReason(m) + '</p>';
    h += '<div class="row"><button class="big go" id="sgo">Play again</button></div>'; openSheet(h);
    $('#sgo').onclick = () => act(() => { G = newGame(); return G.start() });
  }
  let announcedBeat = '';
  function announceNewBeat() {
    if (!playing()) { announcedBeat = ''; return }
    const p = pos(), beat = G.state.possNo + ':' + p.beat;
    if (beat === announcedBeat) return;
    announcedBeat = beat;
    announceBeat($('#stage'), $('#beats'), { beat: p.beat, beats: T.beats, look: p.look.name, rule: p.look.rule });
  }
  function act(fn: () => GameEvent[]) {
    if (busy) return;
    const evs = fn(); if (!evs.length) { renderAll(); return }
    sel = hover = -1; tipText = ''; busy = true; $('#app').classList.add('busy'); closeSheet();
    View.play(evs, e => { if (e.text) renderLog(e.text) }, () => { busy = false; $('#app').classList.remove('busy'); renderAll(); announceNewBeat() });
  }
  $('#end').onclick = () => act(() => G.endBeat());
  $('#shoot').onclick = () => act(() => G.shoot());
  $('#help').onclick = () => showHowto();
  View.himStatus.onclick = () => showTip(TIP.lean());
  listenToHand($('#hand'));

  renderAll();
}

type TileKey = 'energy' | 'press' | 'space' | 'zone';
interface Tile { root: HTMLButtonElement; value: HTMLElement; after: HTMLElement; sub: HTMLElement }

const TILE_SPEC: [TileKey, string, string][] = [
  ['energy', IC.mom, 'Energy'], ['press', IC.press, 'Pressure'], ['space', IC.sep, 'Space'], ['zone', zoneIcon(['Paint', 'Mid', 'Arc']), 'Position'],
];

function buildTiles(host: HTMLElement, onTap: (key: TileKey) => void): Record<TileKey, Tile> {
  const made = {} as Record<TileKey, Tile>;
  for (const [key, icon, label] of TILE_SPEC) {
    const root = document.createElement('button');
    root.className = 'tile ' + key;
    root.innerHTML = '<span class="tl">' + icon + '<span class="tn">' + label + '</span><span class="ts"></span></span><span class="tv"><b></b><u></u></span>';
    root.onclick = () => onTap(key);
    host.append(root);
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
