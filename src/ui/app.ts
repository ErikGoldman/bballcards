/* DOM rendering and input. Reads the engine; all rule changes go through Game actions. */
import { T, CARDS, DEF, type CardId, type Token } from '../engine/rules.ts';
import type { Effect, Forecast, Game, GameEvent, PlayCheck, Possession, Snap, Summary } from '../engine/game.ts';
import { IC, zoneIcon } from './icons.ts';
import { cardArt, defenderPortrait } from './art.ts';
import { createView } from './view3d.ts';
import { previewPlay, readout, type Readout } from './preview.ts';
import { cardIndexAt, enableCardDrag } from './drag.ts';
import { announceBeat } from './beatReveal.ts';
import { burstConfetti } from './confetti.ts';
import { runTutorial, tutorialSeen, type TutorialStep } from './tutorial.ts';
import type { ObserveTutorial, TutorialOpener } from './tutorialObserver.ts';

function $<E extends HTMLElement = HTMLElement>(s: string): E {
  const el = document.querySelector<E>(s);
  if (!el) throw new Error('Missing element ' + s);
  return el;
}
const $opt = (s: string) => document.querySelector<HTMLElement>(s);
const esc = (s: unknown) => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const CONNECTORS = { then: '<i class="cn" aria-label="then">&rarr;</i>', or: '<i class="cn">or</i>' };
/* The chip's class is its icon's name, which is what colours it by resource. */
/* A card in the hand, as this beat's look leaves it. Example cards have none and show what is printed. */
interface Live { effect: Effect; check: PlayCheck }
/* A printed value the look has overruled: the old one crossed out, the new one in the look's colour. */
const overruled = (printed: string, now: string) => '<s>' + printed + '</s><b class="rd">' + now + '</b>';
const walledOff = (icon: Token[0], live: Live | null) => icon === 'in' && !!live && !live.check.ok && !!live.check.byLook;
function chipLabel([, label, role]: Token, live: Live | null) {
  const e = live?.effect;
  if (e && role === 'gain' && e.lost) return overruled('+' + (e.gain + e.lost), '+' + e.gain);
  return label ? '<b>' + esc(label) + '</b>' : '';
}
const chip = (token: Token, title: string, live: Live | null) =>
  '<span class="tk ' + token[0] + (walledOff(token[0], live) ? ' walled' : '') + '" title="' + title + '">' + IC[token[0]] + chipLabel(token, live) + '</span>';
/* Body Up's extra Space is owed whichever way Drive is paid for, so it gets a line of its own. */
const lookSurcharge = (live: Live | null) => live?.effect.spendUp ? '<span class="fxl"><span class="tk sep rd">' + IC.sep + '<b>-' + live.effect.spendUp + ' more</b></span></span>' : '';
function fxTokens(id: CardId, live: Live | null) {
  const c = CARDS[id], title = esc(c.text);
  return c.tok.map(line => '<span class="fxl">' + line.map(part => typeof part === 'string' ? CONNECTORS[part] : chip(part, title, live)).join('') + '</span>').join('') + lookSurcharge(live);
}
function costBadge(printed: number, live: Live | null) {
  const cost = live ? live.effect.cost : printed, up = live?.effect.costUp ?? 0;
  return '<span class="cost' + (up ? ' rd' : cost ? '' : ' free') + '" title="Energy cost">' + IC.mom + (up ? overruled(String(cost - up), String(cost)) : cost) + '</span>';
}
const signed = (n: number) => (n > 0 ? '+' : '') + n;
/* the previewed value when it differs from the current one */
const changed = <V>(now: V, next: V | undefined) => next !== undefined && next !== now ? String(next) : undefined;

/* newGame is called for the first game and for every "Play again", observeTutorial for every trip through the tutorial. */
export function startApp(newGame: () => Game, observeTutorial: ObserveTutorial): void {
  const RM = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  /* sel is the tapped card, hover the card under the mouse, dragging the card being dragged; -1 for none */
  let G = newGame(), sel = -1, hover = -1, dragging = -1, busy = false, tipText = '';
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
    if (e.lean > 0 && !pos().leaning) o.push('adds lean'); if (e.lean < 0) o.push('removes lean');
    return o.join(', ');
  }
  const TIP = {
    energy: () => '<b>Energy.</b> You get ' + T.energy + ' each beat to pay for cards.',
    press: () => '<b>Pressure.</b> Bring it down to 0 before the beat ends, or before you shoot. If you do not, you lose half your Space, and with no Space he steals the ball. It resets every beat.',
    rule: () => '<b>' + esc(pos().look.name) + '.</b> ' + esc(pos().look.rule) + ' This only lasts for the current beat.',
    space: () => '<b>Space.</b> It carries from beat to beat. Every point is +' + T.per + '% on your shot. Drive spends it to move in.',
    lean: () => '<b>He is leaning.</b> Your shot is +' + T.lean + '% while it lasts. It stays until a card removes it: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears his Pressure).',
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
    renderBeats(); renderTiles(now, next); renderShot(next); renderLeanBadge(now && leanDemo !== null ? { ...now, leaning: leanDemo } : now, next);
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
  /* A percentage on the meter, with what the highlighted card would make it. */
  const meterFigure = (name: string, now: number, after: number | null, cls = '') =>
    '<span class="smg ' + cls + '"><span>' + name + '</span><b>' + now + '%</b>' + (after != null && after !== now ? '<u' + (after < now ? ' class="down"' : '') + '>&rarr; ' + after + '%</u>' : '') + '</span>';
  function shotMeter(p: Possession, f: Forecast, next: Readout | null) {
    const per = T.per, base = T.base[p.zone], keep = f.steal ? 0 : f.space, risk = p.space - keep;
    const lean = p.leaning ? T.lean : 0, close = G.closeOn() ? T.close : 0;
    const after = next && next.pct, ghost = next ? Math.max(0, next.kept - keep) : 0;
    let x = 0;
    const seg = (cls: string, w: number, extra = '') => { w = Math.max(0, Math.min(100 - x, w)); const s = '<i class="' + cls + '" style="left:' + x + '%;width:' + w + '%' + extra + '"></i>'; x += w; return s };
    const ticks = (n: number) => n > 0 ? ';background-size:' + (100 / n) + '% 100%' : '';
    let bar = seg('z', base) + seg('s', keep * per, ticks(keep)) + seg('s risk', risk * per, ticks(risk)) + seg('l', lean) + seg('d', f.due) + (ghost ? seg('g', ghost * per, ticks(ghost)) : '');
    const shown = f.steal ? 0 : f.pct;
    bar += '<i class="mk" style="left:' + shown + '%"></i><i class="cap" style="left:' + f.cap + '%"></i>';
    if (next && next.cap !== f.cap) bar += '<i class="cap next' + (next.cap < f.cap ? ' down' : '') + '" style="left:' + next.cap + '%"></i>';
    let lab = '<span class="z">' + p.zone + ' ' + base + '%</span><span class="s">Space ' + keep + ' x ' + per + '% = ' + keep * per + '%</span>';
    if (risk) lab += '<span class="rk">' + risk + ' Space at risk' + (f.steal ? ': steal' : '') + '</span>';
    if (lean) lab += '<span class="l">Lean +' + lean + '%</span>';
    if (f.due) lab += '<span class="d">Due +' + f.due + '%</span>';
    if (p.lift) lab += '<span class="m">Max +' + p.lift + '% here</span>';
    if (close) lab += '<span class="rk">Close Out -' + close + '%</span>';
    return '<button class="sm" id="shotm" aria-label="Shot ' + shown + ' percent for ' + f.pts + ', maximum ' + f.cap + ' percent. Space ' + p.space + '.">' +
      '<span class="smh">' + meterFigure('Shot', shown, after) + '<em>for ' + f.pts + '</em></span>' +
      '<span class="smb">' + bar + '</span><span class="smc" style="--cap:' + f.cap + '%">' + meterFigure('Max', f.cap, next && next.cap, 'max') + '</span><span class="sml">' + lab + '</span></button>';
  }
  function renderShot(next: Readout | null) {
    const el = $('#shot');
    if (!playing()) { el.innerHTML = ''; return }
    const demo = shotDemoSpace === null ? null : shotWithSpace(shotDemoSpace);
    el.innerHTML = demo ? shotMeter(demo.p, demo.f, null) : shotMeter(pos(), G.forecast(), next);
    $('#shotm').onclick = () => showTip(TIP.space());
  }
  /* The tutorial's shot step fills and drains the meter by showing it for a made-up amount of Space. null: no demo. */
  let shotDemoSpace: number | null = null;
  /* The shot as it would be with this much Space and his Pressure cleared, worked out on a copy of the game. */
  function shotWithSpace(space: number) {
    const copy = G.fork(), p = copy.state.p!;
    p.space = space; p.guard = p.look.press;
    return { p, f: copy.forecast() };
  }
  const SHOT_DEMO = { tick: 220, holdTicks: 4, mostSpace: 20 };
  function spaceToReachCeiling() {
    let space = 0;
    while (space < SHOT_DEMO.mostSpace && shotWithSpace(space).f.pct < shotWithSpace(space).f.cap) space++;
    return space;
  }
  function demonstrateShotMeter() {
    if (RM) return () => {};
    const full = spaceToReachCeiling();
    let space = 0, step = 1, hold = 0;
    const show = () => { shotDemoSpace = space; renderShot(null) };
    const timer = window.setInterval(() => {
      if (hold) { hold--; return }
      space += step;
      if (space <= 0 || space >= full) { step = -step; hold = SHOT_DEMO.holdTicks }
      show();
    }, SHOT_DEMO.tick);
    show();
    return () => { clearInterval(timer); shotDemoSpace = null; renderReadouts() };
  }
  /* The tiles are built once and only refilled, so the Space change animation survives a hover. */
  const tiles = buildTiles(key => $(key === 'energy' ? '#energy' : '#tiles'), key => showTip(TIP[key]()));
  let lastSpace = { possNo: -1, space: 0 };
  function renderTiles(now: Readout | null, next: Readout | null) {
    $('#tiles').hidden = $('#energy').hidden = !now; if (!now) return;
    const need = pos().look.press;
    fillTile(tiles.energy, { value: now.energy + '<small>/' + T.energy + '</small>', next: changed(now.energy, next?.energy), sub: '', label: 'Energy: ' + now.energy + ' of ' + T.energy });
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
    const shown = willLean && next ? next : now, bonus = T.lean;
    const [cls, label] = willLean ? [' ghost', 'Leans'] : willUse ? [' used', 'Removed'] : ['', 'Leaning'];
    const tip = 'Leaning: +' + bonus + '% on your shot until a card removes it.';
    return '<button class="lean' + cls + '" title="' + tip + '" aria-label="' + tip + '">' + IC[shown.side === 'Left' ? 'leanLeft' : 'leanRight'] + '<span><b>' + label + '</b><em>+' + bonus + '% shot</em></span></button>';
  }
  function cardFace(id: CardId, footer: string, live: Live | null) {
    const c = CARDS[id];
    return cardArt(id) + costBadge(c.cost, live) +
      '<h3>' + esc(c.name) + '</h3><span class="body"><span class="fx">' + fxTokens(id, live) + '</span><p>' + esc(c.text) + '</p><span class="ft">' + footer + '</span></span>';
  }
  /* A card to look at, outside the hand: its printed cost, nothing live, not playable. */
  const exampleCard = (id: CardId) => '<span class="card example" role="img" aria-label="' + esc(CARDS[id].name + '. ' + CARDS[id].text) + '">' + cardFace(id, '', null) + '</span>';
  const exampleCards = (...ids: CardId[]) => '<div class="tut-cards">' + ids.map(exampleCard).join('') + '</div>';
  function cardHTML(id: CardId, i: number) {
    const c = CARDS[id]; let cls = 'card', ft = '';
    const cp = G.canPlay(i);
    if (!cp.ok) { cls += ' off'; ft = '<span class="why' + (cp.byLook ? ' rd' : '') + '">' + esc(cp.reason) + '</span>' }
    else { const n = nowLine(id); if (n) ft = '<span class="now">Now: <b>' + n + '</b></span>' }
    if (i === sel) cls += ' sel';
    const card = '<button class="' + cls + '" data-i="' + i + '" aria-label="' + esc(c.name + '. ' + c.text) + '">' + cardFace(id, ft, { effect: G.effectOf(id), check: cp }) + '</button>';
    return '<div class="slot">' + card + (i === sel && cp.ok ? playButton(id, i) : '') + '</div>';
  }
  /* Beside the card in its slot, not inside it: a button cannot hold another button. */
  const playButton = (id: CardId, i: number) => '<button class="play" data-play="' + i + '" aria-label="Play ' + esc(CARDS[id].name) + '">' + IC.play + 'Play</button>';
  function renderHand() {
    const h = $('#hand'); const sl = h.scrollLeft;
    if (!playing()) { h.innerHTML = ''; return }
    h.innerHTML = pos().hand.map((id, i) => cardHTML(id, i)).join(''); h.scrollLeft = sl;
    h.querySelectorAll<HTMLElement>('.card').forEach(b => b.onclick = () => {
      if (busy) return; const i = +b.dataset.i!; sel = sel === i ? -1 : i; tipText = '';
      renderHand(); renderInfo(); renderReadouts();
    });
    h.querySelectorAll<HTMLElement>('.play').forEach(b => b.onclick = () => act(() => G.playCard(+b.dataset.play!)));
  }
  /* Ignored mid-animation: the state has already moved on, and the readouts catch up when it ends. */
  function setHover(i: number) { if (!busy && i !== hover) { hover = i; renderReadouts(); renderInfo() } }
  function setDragging(i: number) { dragging = i; $('#app').classList.toggle('dragging', i >= 0); renderReadouts(); renderInfo() }
  /* Touch has no hover: a tap selects, and the selection drives the preview and offers the Play button instead. */
  function listenToHand(hand: HTMLElement) {
    hand.addEventListener('pointerover', e => { if (e.pointerType === 'mouse') setHover(cardIndexAt(e.target)) });
    hand.addEventListener('pointerleave', () => setHover(-1));
    /* The court is shown as the target, but dropping anywhere above the hand plays the card, as in most card games:
       on a phone the shot meter lies between the two. Back over the hand or below it cancels. */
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
      sb.disabled = false; sb.classList.toggle('risk', f.steal || f.futile);
      sb.innerHTML = IC.ball + 'Shoot<small>' + (f.steal ? 'He steals it first' : f.futile ? 'A ' + f.pts + ' is not enough to win' : f.pct + '% for ' + f.pts) + '</small>';
    } else { eb.disabled = true; eb.classList.remove('nudge'); sb.disabled = true; eb.innerHTML = 'End beat<small>&nbsp;</small>'; sb.innerHTML = IC.ball + 'Shoot<small>&nbsp;</small>' }
  }
  function renderLog(text?: string) { $('#log').textContent = text ?? (G.state.log || '') }
  function renderAll() { renderHUD(); renderReadouts(); renderHand(); renderInfo(); renderAct(); renderLog(); View.rest(G.state.phase, shownSnap()); renderSheet() }
  /* The tutorial's lean step shows him leaning or square whatever the game says, without touching the game. null: no demo. */
  let leanDemo: boolean | null = null;
  function shownSnap(): Snap | null {
    const s = G.snap();
    return s && leanDemo !== null && playing() ? { ...s, lean: leanDemo ? readout(G).side : 'Square' } : s;
  }
  const LEAN_DEMO = { move: 450, leaning: 1700, square: 900 };
  function demonstrateLean() {
    let timer = 0;
    function show(leaning: boolean) {
      leanDemo = leaning; renderReadouts();
      const s = shownSnap(); if (s) View.glide(s, RM ? 0 : LEAN_DEMO.move);
      if (!RM) timer = window.setTimeout(() => show(!leaning), LEAN_DEMO.move + (leaning ? LEAN_DEMO.leaning : LEAN_DEMO.square));
    }
    show(true);
    return () => { clearTimeout(timer); leanDemo = null; renderReadouts(); const s = shownSnap(); if (s) View.glide(s, 0) };
  }

  /* sheets */
  function openSheet(html: string, kind = '') { const sh = $('#shc'); sh.className = 'sh ' + kind; sh.innerHTML = html; $('#sheet').classList.add('on'); $opt('#shc button')?.focus({ preventScroll: true }) }
  function closeSheet() { $('#sheet').classList.remove('on'); $('#shc').innerHTML = '' }
  /* tutorial */
  const tutorialSteps = (): TutorialStep[] => [
    { target: '#score', title: 'Welcome to Iso Night', body: '<p>Iso Night is a 1v1 basketball deckbuilding game. You have a limited number of possessions to score a target number of points.</p>' },
    { target: '.steps', title: 'Three beats', body: '<p>Each possession is up to ' + T.beats + ' beats. Every beat you draw a new hand and get your energy back. This bar shows which beat you are on.</p>' },
    { target: '.rule', title: 'Defensive look', body: '<p>Each beat the defender shows a look. It changes one rule for that beat only, so read it before you play.</p>' },
    { target: '.tile.energy', title: 'Energy', body: '<p>Cards cost energy, shown in the corner of each card. You get ' + T.energy + ' each beat.</p>' },
    { target: '.tile.space', title: 'Space', body: '<p>Build Space from your defender by playing certain cards. Each point of Space adds a ' + T.per + '% chance to make your shot and carries into the next beat.</p>' + exampleCards('hesi') },
    { target: '.tile.press', title: 'Pressure', body: '<p>The defender brings Pressure every beat. If you end a beat with any Pressure you lose half your Space, or, if you have 0 Space, the ball is stolen for a turnover. Cards like this clear it.</p>' + exampleCards('protect') },
    { target: '#shot', stage: demonstrateShotMeter, title: 'Your shot', body: '<p>The shot meter shows your chance to score. Increase it by clearing Pressure and building Space.</p>' },
    { target: '.smg.max', title: 'Maximum', body: '<p>Every spot on the floor has a maximum shot: ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint. The dotted line on the meter marks it, and Space past it is wasted. Drive in for a higher maximum, or raise it with a card such as Stepback.</p>' },
    { target: '#shoot', title: 'Shoot', body: '<p>Press Shoot when you like your chances. Make or miss, the possession is over.</p>' },
    { target: '#end', title: 'End beat', body: '<p>Done playing cards but not ready to shoot? End the beat to face a new look with a fresh hand. Your accumulated Space and position on the court carry over between beats.</p>' },
    { target: () => View.himBounds(), stage: demonstrateLean, title: 'Lean', body: '<p>Some cards make your defender lean. This adds ' + T.lean + '% to your shot percentage, or some cards have extra bonuses against a leaning defender.</p>' + exampleCards('inout', 'spin') },
  ];
  let tutorialDue: TutorialOpener | null = tutorialSeen() ? null : 'firstVisit';
  function startTutorial(openedBy: TutorialOpener) {
    tutorialDue = null;
    const steps = tutorialSteps();
    runTutorial(steps, observeTutorial(openedBy, steps.map(s => s.title)));
  }
  /* Its steps point at the play screen, so between possessions it waits for the next beat to start. */
  function replayTutorial() { if (playing()) startTutorial('helpButton'); else tutorialDue = 'helpButton' }
  const plural = (n: number, word: string) => n + ' ' + word + (n === 1 ? '' : 's');
  /* The engine ends the game as soon as the target cannot be reached, which can leave possessions unplayed. */
  const lossReason = (m: Summary) => m.possLeft > 0
    ? 'Out of reach: ' + plural(m.possLeft, 'possession') + ' left cannot make up ' + plural(m.target - m.score, 'point') + '.'
    : 'Out of possessions.';
  const possessionTitle = (m: Summary) => m.kind === 'steal' ? 'Stolen' : m.made ? (m.pts === 3 ? 'Three!' : 'Bucket') : 'Missed';
  const possessionStory = (m: Summary) => m.kind === 'steal'
    ? 'You did not clear his Pressure and had no Space to give up. No shot.'
    : 'A ' + m.pts + '-point shot from the ' + m.zone + ' at <b>' + m.pct + '%</b> with ' + m.space + ' Space' + (m.lean ? ' and him leaning' : '') + '.';
  function possessionSheet(m: Summary) {
    let h = '<h2 class="' + (m.made ? 'win' : m.kind === 'steal' ? 'bad' : '') + '">' + possessionTitle(m) + '</h2><div class="pts">+' + m.points + '</div>';
    h += '<p>' + possessionStory(m) + '</p>';
    h += '<p>Score <b>' + m.score + ' / ' + m.target + '</b> · ' + plural(m.possLeft, 'possession') + ' left</p>';
    if (m.due) h += '<p class="due">You are due: <b>+' + m.due + '%</b> on your next shot.</p>';
    return h + '<div class="row"><button class="big go" id="sgo">Next possession</button></div>';
  }
  const winMargin = (m: Summary) => m.possLeft > 0 ? 'With ' + plural(m.possLeft, 'possession') + ' to spare.' : 'On your last possession.';
  function gameOverSheet(m: Summary, won: boolean) {
    return '<p class="verdict-kicker">Final</p><h2 class="verdict">' + (won ? 'You win' : 'You lose') + '</h2>' +
      '<div class="final"><b>' + m.score + '</b><span>/ ' + m.target + '</span></div>' +
      '<p class="verdict-why">' + (won ? winMargin(m) : lossReason(m)) + '</p>' +
      '<p class="last"><b>Last possession: ' + possessionTitle(m) + '</b> ' + possessionStory(m) + '</p>' +
      '<div class="row"><button class="big go" id="sgo">Play again</button></div>';
  }
  /* The sheet is rebuilt on every render, so the game it celebrated is remembered to celebrate once. */
  let celebrated: Game | null = null;
  function celebrateOnce() {
    if (celebrated === G || RM) return;
    celebrated = G;
    $('#shc').classList.add('celebrate');
    burstConfetti($('#sheet'));
  }
  function renderSheet() {
    if (busy) return;
    const S = G.state, ph = S.phase;
    if (ph !== 'summary' && ph !== 'won' && ph !== 'lost') { closeSheet(); return }
    const m = S.summary!;
    if (ph === 'summary') { openSheet(possessionSheet(m)); $('#sgo').onclick = () => act(() => G.next()); return }
    openSheet(gameOverSheet(m, ph === 'won'), ph);
    if (ph === 'won') celebrateOnce();
    $('#sgo').onclick = () => act(() => { G = newGame(); return G.start() });
  }
  let announcedBeat = '';
  function newBeatStarted(): boolean {
    if (!playing()) { announcedBeat = ''; return false }
    const beat = G.state.possNo + ':' + pos().beat;
    if (beat === announcedBeat) return false;
    announcedBeat = beat;
    return true;
  }
  /* A waiting tutorial takes the place of the beat announcement, since its first steps cover the same ground. */
  function greetNewBeat() {
    if (!newBeatStarted()) return;
    if (tutorialDue) { startTutorial(tutorialDue); return }
    const p = pos();
    announceBeat($('#stage'), $('#beats'), { beat: p.beat, beats: T.beats, look: p.look.name, rule: p.look.rule });
  }
  function act(fn: () => GameEvent[]) {
    if (busy) return;
    const evs = fn(); if (!evs.length) { renderAll(); return }
    sel = hover = -1; tipText = ''; busy = true; $('#app').classList.add('busy'); closeSheet();
    View.play(evs, e => { if (e.text) renderLog(e.text) }, () => { busy = false; $('#app').classList.remove('busy'); renderAll(); greetNewBeat() });
  }
  $('#end').onclick = () => act(() => G.endBeat());
  $('#shoot').onclick = () => act(() => G.shoot());
  $('#help').onclick = replayTutorial;
  View.himStatus.onclick = () => showTip(TIP.lean());
  listenToHand($('#hand'));

  renderAll();
  act(() => G.start());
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
