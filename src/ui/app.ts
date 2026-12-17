/* DOM rendering and input. Reads the engine; all rule changes go through Game actions. */
import { T, CARDS, DEF, type CardId } from '../engine/rules.ts';
import type { Forecast, Game, GameEvent, Possession, Summary } from '../engine/game.ts';
import { IC, zoneIcon } from './icons.ts';
import { createView } from './view3d.ts';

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
function pips(n: number, on: number, cls: string) { let h = '<span class="pips ' + cls + '">'; for (let i = 0; i < n; i++) h += '<i class="' + (i < on ? 'on' : '') + '"></i>'; return h + '</span>' }

/* newGame is called for the first game and for every "Play again". */
export function startApp(newGame: () => Game): void {
  const RM = !!window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
  let G = newGame(), sel = -1, busy = false, howtoOpen = false, tipText = '';
  const View = createView($('#stage'), RM);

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
    press: () => '<b>Pressure.</b> Bring it down to 0 before the beat ends, or before you shoot. If you do not, you lose half your Space, and with no Space he steals the ball. It resets every beat.',
    rule: () => '<b>' + esc(pos().look.name) + '.</b> ' + esc(pos().look.rule) + ' This only lasts for the current beat.',
    space: () => '<b>Space.</b> It carries from beat to beat. Every point is +' + T.per + '% on your shot. Drive spends it to move in.',
    lean: () => '<b>He is leaning.</b> Your shot is +' + T.lean.Arc + '% while it lasts, or +' + T.lean.Mid + '% from Mid, where you can pull up before he recovers. It stays until a card uses it: Drive (moves in for free), Snatch Back (+7 Space) or Spin Move (clears his Pressure).',
    zone: () => '<b>Where you are.</b> Your shot starts at ' + T.base.Arc + '% from the Arc (worth 3), ' + T.base.Mid + '% from Mid and ' + T.base.Paint + '% in the Paint (worth 2), plus ' + T.per + '% per Space. The most a shot can be is ' + T.cap.Arc + '% from the Arc, ' + T.cap.Mid + '% from Mid and ' + T.cap.Paint + '% in the Paint. Mid is the pull-up spot: a lean is worth double there. Position carries between beats.',
  };
  const isTip = (k: string | undefined): k is keyof typeof TIP => !!k && k in TIP;
  function showTip(html: string) { tipText = html; renderInfo() }

  function renderHUD() {
    const S = G.state, L = S.p ? G.lock() : 0;
    $('#score').innerHTML = S.score + '<small>/' + S.target + '</small><span class="poss" title="Possessions left" aria-label="' + S.possLeft + ' possessions left">' + IC.ball + pips(T.poss, S.possLeft, 'p') + '</span>';
    $('#def').innerHTML = '<b>' + esc(DEF.name) + '</b><span class="ln" title="Lockdown: added to the Pressure he brings. Goes up every ' + T.lockEvery + ' possessions.">' + IC.guard + ' Lockdown <b style="display:inline;font-size:inherit;margin-left:4px">+' + L + '</b></span>';
  }
  function pressMeter(have: number, need: number, ok: boolean) {
    const left = Math.max(0, need - have);
    return '<button class="mt press' + (ok ? ' ok' : '') + '" data-tip="press" aria-label="Pressure: ' + left + ' left of ' + need + '">' + IC.press + '<span class="mb"><span class="ml"><b>Pressure</b><em>' + (ok ? '&#10003; 0' : left) + '<small> of ' + need + '</small></em></span><span class="mbar"><i style="width:' + (need ? left / need * 100 : 0) + '%"></i></span></span></button>';
  }
  function renderBeat() {
    const e = $('#secs'), b = $('#beat');
    if (!playing()) { e.innerHTML = ''; b.innerHTML = ''; return }
    const p = pos();
    e.innerHTML = IC.mom + p.energy + '<small>/' + T.energy + '</small>'; e.title = 'Energy this beat';
    const it = p.look, f = G.forecast();
    let h = '<span class="bh"><span class="bts" aria-label="Beat ' + p.beat + ' of ' + T.beats + '">';
    for (let i = 1; i <= T.beats; i++) h += '<i class="' + (i < p.beat ? 'done' : i === p.beat ? 'now' : '') + '">' + i + '</i>';
    h += '</span><b class="inm">' + esc(it.name) + '</b></span><span class="mts">';
    h += it.press ? pressMeter(p.guard, it.press, f.held) : '<span class="mt none">' + IC.press + '<span class="mb"><span class="ml"><b>No Pressure</b></span></span></span>';
    h += '<button class="mt rule" data-tip="rule" aria-label="Threat: ' + esc(it.rule) + '">' + IC.eye + '<span class="mb"><span class="ml"><b>This beat</b></span><span class="rl">' + esc(it.rule) + '</span></span></button>';
    b.innerHTML = h + '</span>';
    b.querySelectorAll<HTMLElement>('button.mt').forEach(x => x.onclick = () => { const k = x.dataset.tip; if (isTip(k)) showTip(TIP[k]()) });
  }
  function shotMeter(p: Possession, f: Forecast) {
    const per = T.per, base = T.base[p.zone], keep = f.steal ? 0 : f.space, risk = p.space - keep;
    const lean = p.leaning ? T.lean[p.zone] : 0, close = G.closeOn() ? T.close : 0, setB = f.set;
    /* preview of the selected card */
    let after: number | null = null, ghost = 0;
    if (sel >= 0 && sel < p.hand.length && G.canPlay(sel).ok) { const F = G.fork(); F.playCard(sel); const ff = F.forecast(); after = ff.steal ? 0 : ff.pct; ghost = Math.max(0, (ff.steal ? 0 : ff.space) - keep) }
    let x = 0;
    const seg = (cls: string, w: number, extra = '') => { w = Math.max(0, Math.min(100 - x, w)); const s = '<i class="' + cls + '" style="left:' + x + '%;width:' + w + '%' + extra + '"></i>'; x += w; return s };
    const ticks = (n: number) => n > 0 ? ';background-size:' + (100 / n) + '% 100%' : '';
    let bar = seg('z', base) + seg('s', keep * per, ticks(keep)) + seg('s risk', risk * per, ticks(risk)) + seg('l', lean) + seg('e', setB) + (ghost ? seg('g', ghost * per, ticks(ghost)) : '');
    const shown = f.steal ? 0 : f.pct;
    bar += '<i class="mk" style="left:' + shown + '%"></i><i class="cap" style="left:' + f.cap + '%"></i>';
    let lab = '<span class="z">' + p.zone + ' ' + base + '%</span><span class="s">Space ' + keep + ' x ' + per + '% = ' + keep * per + '%</span>';
    if (risk) lab += '<span class="rk">' + risk + ' Space at risk' + (f.steal ? ': steal' : '') + '</span>';
    if (lean) lab += '<span class="l">Lean +' + lean + '%</span>';
    if (setB) lab += '<span class="e">Set shot +' + setB + '%</span>';
    if (close) lab += '<span class="rk">Close Out -' + close + '%</span>';
    return '<button class="sm" id="shotm" aria-label="Shot ' + shown + ' percent for ' + f.pts + '. Space ' + p.space + '.">' +
      '<span class="smh"><span>Shot</span><b>' + shown + '%</b>' + (after != null && after !== shown ? '<u>&rarr; ' + after + '%</u>' : '') + '<em>for ' + f.pts + ' · max ' + f.cap + '%</em></span>' +
      '<span class="smb">' + bar + '</span><span class="sml">' + lab + '</span></button>';
  }
  function renderChips() {
    if (!playing()) { $('#chips').innerHTML = ''; return }
    const p = pos(), f = G.forecast();
    let h = '<button class="chip big2" id="zonec" aria-label="You are at the ' + p.zone + ', worth ' + T.pts[p.zone] + '">' + zoneIcon([p.zone]) + '<span>' + p.zone + '</span><b>' + T.pts[p.zone] + 'pt</b></button>';
    if (p.leaning) h += '<button class="chip big2 hot" id="leanc" aria-label="He is leaning: plus ' + T.lean[p.zone] + ' percent on your shot">' + IC[p.side === 'Left' ? 'leanLeft' : 'leanRight'] + '<span>Leaning</span><b>+' + T.lean[p.zone] + '%</b></button>';
    h += shotMeter(p, f);
    $('#chips').innerHTML = h;
    $('#shotm').onclick = () => showTip(TIP.space());
    $('#zonec').onclick = () => showTip(TIP.zone());
    const leanc = $opt('#leanc'); if (leanc) leanc.onclick = () => showTip(TIP.lean());
  }
  function cardHTML(id: CardId, i: number) {
    const c = CARDS[id]; let cls = 'card', ft = '';
    const cp = G.canPlay(i);
    if (!cp.ok) { cls += ' off'; ft = '<span class="why">' + esc(cp.reason) + '</span>' }
    else { const n = nowLine(id); if (n) ft = '<span class="now">Now: <b>' + n + '</b></span>' }
    if (i === sel) cls += ' sel';
    const cost = G.costOf(id);
    return '<button class="' + cls + '" data-i="' + i + '" aria-label="' + esc(c.name + '. ' + c.text) + '">' +
      '<span class="top"><span class="cost' + (cost ? '' : ' free') + '">' + cost + '</span><span class="ty">' + IC.mom + '</span></span>' +
      '<h3>' + esc(c.name) + '</h3><span class="fx">' + fxTokens(id) + '</span><p>' + esc(c.text) + '</p><span class="ft">' + ft + '</span></button>';
  }
  function renderHand() {
    const h = $('#hand'); const sl = h.scrollLeft;
    if (!playing()) { h.innerHTML = ''; return }
    h.innerHTML = pos().hand.map((id, i) => cardHTML(id, i)).join(''); h.scrollLeft = sl;
    h.querySelectorAll<HTMLElement>('.card').forEach(b => b.onclick = () => {
      if (busy) return; const i = +b.dataset.i!; sel = sel === i ? -1 : i; tipText = '';
      renderHand(); renderAct(); renderInfo(); renderChips();
    });
  }
  function renderInfo() {
    const el = $('#info');
    if (tipText) { el.innerHTML = tipText; return }
    if (!playing()) { el.innerHTML = ''; return }
    const p = pos();
    if (sel >= 0 && sel < p.hand.length) {
      const id = p.hand[sel], c = CARDS[id], cp = G.canPlay(sel), n = nowLine(id);
      el.innerHTML = '<b>' + esc(c.name) + '.</b> ' + esc(c.text) + (cp.ok ? (n ? ' Right now: <b>' + n + '</b>.' : '') : ' <span class="warn">' + esc(cp.reason) + '.</span>'); return;
    }
    const left = G.pressLeft();
    el.innerHTML = (p.look.press ? (left ? '<b>' + left + ' Pressure</b> left to clear, or you lose half your Space. ' : 'Pressure cleared. ') : '') + esc(p.look.rule);
  }
  function renderAct() {
    const on = playing();
    const pb = $<HTMLButtonElement>('#play'), eb = $<HTMLButtonElement>('#end'), sb = $<HTMLButtonElement>('#shoot');
    if (on && sel >= 0 && sel < pos().hand.length) { pb.disabled = !G.canPlay(sel).ok; pb.innerHTML = 'Play<small>' + esc(CARDS[pos().hand[sel]].name) + '</small>' }
    else { pb.disabled = true; pb.innerHTML = 'Play<small>Tap a card</small>' }
    if (on) {
      const p = pos(), last = p.beat >= T.beats, f = G.forecast();
      eb.disabled = last; eb.innerHTML = 'End beat<small>' + (last ? 'Last beat: shoot' : 'Beat ' + (p.beat + 1) + ' of ' + T.beats + ' next') + '</small>';
      sb.disabled = false; sb.classList.toggle('risk', f.steal);
      sb.innerHTML = f.steal ? 'Shoot<small>He steals it first</small>' : 'Shoot · ' + f.pct + '% for ' + f.pts + '<small>' + f.parts.map((x, k) => (k ? (x[1] < 0 ? '- ' : '+ ') : '') + x[0] + ' ' + Math.abs(x[1])).join(' ') + (f.lose ? ' (after losing ' + f.lose + ' Space)' : '') + '</small>';
    } else { eb.disabled = true; sb.disabled = true; eb.innerHTML = 'End beat<small>&nbsp;</small>'; sb.innerHTML = 'Shoot<small>&nbsp;</small>' }
  }
  function renderLog(text?: string) { $('#log').textContent = text ?? (G.state.log || '') }
  function renderAll() { renderHUD(); renderBeat(); renderChips(); renderHand(); renderInfo(); renderAct(); renderLog(); View.rest(G.state.phase, G.snap()); renderFlat(); renderSheet() }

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
      '<li><b>Order matters.</b> Openers want to go first, Hesitation doubles what you made this beat, Drive spends Space to move in, and Stepback or Back It Out give ground back. Each card shows what it would do right now.</li>' +
      '<li>His Pressure goes up every ' + T.lockEvery + ' possessions.</li></ul>' +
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
    if (ph === 'summary') {
      if (m.lockUp) h += '<p class="warn">He locks in: Lockdown +' + m.lockUp + ' on his Pressure.</p>';
      h += '<div class="row"><button class="big go" id="sgo">Next possession</button></div>'; openSheet(h); $('#sgo').onclick = () => act(() => G.next()); return;
    }
    h += ph === 'won' ? '<p class="tag">You win</p>' : '<p class="warn">' + lossReason(m) + '</p>';
    h += '<div class="row"><button class="big go" id="sgo">Play again</button></div>'; openSheet(h);
    $('#sgo').onclick = () => act(() => { G = newGame(); return G.start() });
  }
  function renderFlat() {
    const f = $('#flat'); if (View.ok) { f.classList.remove('on'); return }
    f.classList.add('on'); const s = G.snap(); if (!s) { f.innerHTML = ''; return }
    const py = s.zone === 'Arc' ? 78 : s.zone === 'Mid' ? 54 : 30, dy = py - (s.gap === 'Tight' ? 10 : 20), dx = 50 + (s.lean === 'Left' ? -12 : s.lean === 'Right' ? 12 : 0);
    f.innerHTML = '<div class="band" style="top:0;bottom:0;background:#18405c"></div><div class="hoop"></div><div class="dot him" style="left:' + dx + '%;top:' + dy + '%">D</div><div class="dot me" style="left:50%;top:' + py + '%">You</div><div class="note">Flat view: 3D is unavailable here.</div>';
  }
  function act(fn: () => GameEvent[]) {
    if (busy) return;
    const evs = fn(); if (!evs.length) { renderAll(); return }
    sel = -1; tipText = ''; busy = true; $('#app').classList.add('busy'); closeSheet();
    View.play(evs, e => { if (e.text) renderLog(e.text) }, () => { busy = false; $('#app').classList.remove('busy'); renderAll() });
  }
  $('#play').onclick = () => { if (sel >= 0) act(() => G.playCard(sel)) };
  $('#end').onclick = () => act(() => G.endBeat());
  $('#shoot').onclick = () => act(() => G.shoot());
  $('#help').onclick = () => showHowto();

  renderAll();
}
