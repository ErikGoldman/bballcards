/* The 3D court. Cosmetic only: it poses figures from engine snapshots and animates events. */
import * as THREE from 'three';
import type { GameEvent, Phase, Snap } from '../engine/game.ts';

export interface View {
  /* kept above the defender's head, for status badges; the caller fills it */
  readonly himStatus: HTMLElement;
  /* the part of the viewport the defender and his status badge take up, with room for him to tip either way */
  himBounds(): DOMRect;
  /* move the figures to a pose over some time, outside of any game event */
  glide(s: Snap, ms: number): void;
  /* snap figures to the current state when no animation is running */
  rest(phase: Phase, s: Snap | null): void;
  /* animate events in order, calling step as each one starts and done after the last */
  play(evs: GameEvent[], step: (e: GameEvent) => void, done: () => void): void;
}

/* with this much Space he stands off instead of up close */
const OPEN_SPACE = 5;
/* how far to the side he is carried when off-balance */
const OFF_BALANCE_SHIFT = .55;

function around(a: DOMRect, b: DOMRect | undefined): DOMRect {
  if (!b) return a;
  const left = Math.min(a.left, b.left), top = Math.min(a.top, b.top);
  return new DOMRect(left, top, Math.max(a.right, b.right) - left, Math.max(a.bottom, b.bottom) - top);
}

function statusElement(): HTMLElement {
  const el = document.createElement('div'); el.className = 'him-status'; return el;
}

/* A plain 2D court for when WebGL is unavailable. No animation: events are stepped through at once. */
function flatView(stage: HTMLElement): View {
  const court = document.createElement('div'); court.id = 'flat';
  court.innerHTML = '<div class="hoop"></div><div class="dot him">D</div><div class="dot me">You</div><div class="note">Flat view: 3D is unavailable here.</div>';
  const himDot = court.querySelector<HTMLElement>('.him')!, meDot = court.querySelector<HTMLElement>('.me')!;
  const himStatus = statusElement(); himDot.append(himStatus);
  stage.append(court);
  const place = (el: HTMLElement, x: number, y: number) => { el.style.left = x + '%'; el.style.top = y + '%' };
  return {
    himStatus,
    himBounds: () => around(himDot.getBoundingClientRect(), himStatus.firstElementChild?.getBoundingClientRect()),
    glide(s) { this.rest('play', s) },
    rest(_phase, s) {
      court.classList.toggle('on', !!s); if (!s) return;
      const py = s.zone === 'Arc' ? 78 : s.zone === 'Mid' ? 54 : 30;
      place(meDot, 50, py);
      place(himDot, 50 + (s.offBalance === 'Left' ? -12 : s.offBalance === 'Right' ? 12 : 0), py - (s.space < OPEN_SPACE ? 10 : 20));
    },
    play(evs, step, done) { evs.forEach(step); done() },
  };
}

export function createView(stage: HTMLElement, reducedMotion: boolean): View {
  let R: THREE.WebGLRenderer;
  try { R = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'low-power' }) } catch { return flatView(stage) }
  if (!R.getContext()) return flatView(stage);

  stage.insertBefore(R.domElement, stage.firstChild);
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120c1a); scene.fog = new THREE.Fog(0x120c1a, 16, 34);
  const cam = new THREE.PerspectiveCamera(46, 1, 0.1, 80);
  scene.add(new THREE.HemisphereLight(0xc4b0ff, 0x1a0f18, 0.8));
  const key = new THREE.DirectionalLight(0xfff0fa, 0.8); key.position.set(-5, 12, 8); scene.add(key);
  const rimL = new THREE.PointLight(0xff3fc0, 1.1, 14); rimL.position.set(4, 5, -1); scene.add(rimL);
  const M = (c: number, o?: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({ color: c, ...o });
  const B = (c: number) => new THREE.MeshBasicMaterial({ color: c });
  const ZPOS = { Arc: 8.0, Mid: 5.7, Paint: 2.4 };

  buildCourt(scene, R, M);
  const RIM = buildHoop(scene, M, B);
  const net = RIM.net;

  /* figures */
  function fig(jer: number, sh: number, skin: number, shoe: number, ring: number) {
    const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
    const mj = M(jer), ms = M(sh), mk = M(skin), mo = M(shoe);
    const legG = new THREE.CylinderGeometry(.08, .065, .86, 6); legG.translate(0, -.43, 0);
    [-.12, .12].forEach(x => { const l = new THREE.Mesh(legG, mk); l.position.set(x, .92, 0); body.add(l); const s = new THREE.Mesh(new THREE.BoxGeometry(.13, .1, .26), mo); s.position.set(0, -.86, -.04); l.add(s) });
    const shorts = new THREE.Mesh(new THREE.BoxGeometry(.44, .3, .27), ms); shorts.position.y = .88; body.add(shorts);
    const torso = new THREE.Mesh(new THREE.BoxGeometry(.48, .6, .27), mj); torso.position.y = 1.32; body.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(.14, 10, 8), mk); head.position.y = 1.8; body.add(head);
    const armG = new THREE.CylinderGeometry(.055, .045, .66, 6); armG.translate(0, -.33, 0);
    const arms = [-.31, .31].map(x => { const pv = new THREE.Group(); pv.position.set(x, 1.56, 0); body.add(pv); pv.add(new THREE.Mesh(armG, mk)); return pv });
    const shadow = new THREE.Mesh(new THREE.CircleGeometry(.42, 16), new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: .35, depthWrite: false })); shadow.rotation.x = -Math.PI / 2; shadow.position.y = .012; g.add(shadow);
    /* on the shadow, which already lies flat and stays on the floor when he jumps */
    const halo = new THREE.Mesh(new THREE.RingGeometry(.5, .58, 32), new THREE.MeshBasicMaterial({ color: ring, transparent: true, opacity: .85, depthWrite: false })); halo.position.z = .002; shadow.add(halo);
    scene.add(g); return { g, body, arms, shadow };
  }
  const me = fig(0xf3efe4, 0xc0213a, 0x8d5a3b, 0xff4766, 0xffd21f);
  const him = fig(0x8b3dff, 0xe9e2f2, 0x6b4330, 0x111111, 0xc13cff); him.g.rotation.y = Math.PI;
  /* the player's dribble hand and off hand */
  me.arms[1].rotation.x = .5; me.arms[0].rotation.x = .15;
  const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bctx = bc.getContext('2d')!; bctx.fillStyle = '#e8662a'; bctx.fillRect(0, 0, 64, 64); bctx.strokeStyle = '#2a1208'; bctx.lineWidth = 3; bctx.beginPath(); bctx.moveTo(0, 32); bctx.lineTo(64, 32); bctx.moveTo(32, 0); bctx.lineTo(32, 64); bctx.stroke();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(bc) })); scene.add(ball);
  const ballSh = new THREE.Mesh(new THREE.CircleGeometry(.12, 10), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .35, depthWrite: false })); ballSh.rotation.x = -Math.PI / 2; ballSh.position.y = .011; scene.add(ballSh);

  /* pose: p* is the player, d* the defender; pt/dtz tilt, da arm raise, df arm reach */
  const KEYS = ['px', 'py', 'pz', 'pt', 'dx', 'dy', 'dz', 'dtz', 'da', 'df'] as const;
  type Pose = Record<typeof KEYS[number], number>;
  function target(s: Snap): Pose {
    const pz = ZPOS[s.zone], side = s.offBalance === 'Left' ? -1 : s.offBalance === 'Right' ? 1 : 0;
    return { px: 0, py: 0, pz, pt: 0, dx: side * OFF_BALANCE_SHIFT, dy: 0, dz: pz - (s.space < OPEN_SPACE ? 1.05 : 2.15), dtz: side * .22, da: s.contest ? 1 : .18, df: 0 };
  }
  const P: Pose = target({ zone: 'Arc', space: 0, offBalance: null, contest: false });
  let O: Partial<Pose> = {};
  let ballMode: 'dribble' | 'free' = 'dribble', netK = 0;
  const ballPos = new THREE.Vector3();
  function apply(t: number) {
    const v = (k: keyof Pose) => P[k] + (O[k] || 0);
    me.g.position.set(v('px'), v('py'), v('pz')); me.body.rotation.z = v('pt');
    me.shadow.position.y = .012 - v('py');
    him.g.position.set(v('dx'), v('dy'), v('dz')); him.shadow.position.y = .012 - v('dy');
    him.body.rotation.z = v('dtz');
    const da = v('da'), df = v('df');
    him.arms[0].rotation.z = -(.25 + da * 2.6); him.arms[1].rotation.z = .25 + da * 2.6;
    him.arms[0].rotation.x = df * 1.3; him.arms[1].rotation.x = df * 1.5;
    if (ballMode === 'dribble') ballPos.set(v('px') + .34, .13 + Math.abs(Math.sin(t * .0075)) * .78 + v('py'), v('pz') - .28);
    ball.position.copy(ballPos); ball.rotation.x += .08;
    ballSh.position.set(ballPos.x, .011, ballPos.z);
    net.scale.y = 1 + netK * .35; net.position.y = 2.82 - netK * .08;
  }

  /* animation queue */
  interface Anim { e?: GameEvent; to: Pose | null; dur: number; over?: (t: number) => Partial<Pose>; start?: () => void; end?: () => void }
  interface Running extends Anim { t0: number; from: Pose }
  const Q: Anim[] = []; let cur: Running | null = null, onDone: (() => void) | null = null, onStep: ((e: GameEvent) => void) | null = null;
  const ease = (t: number) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const bump = (t: number) => Math.sin(Math.PI * t);
  function mk(e: GameEvent): Anim {
    const a: Anim = { e, to: e.s ? target(e.s) : null, dur: 0 };
    switch (e.t) {
      case 'poss': a.dur = 380; a.start = () => { ballMode = 'dribble' }; break;
      case 'flip': { const d = e.side === 'Left' ? -1 : 1; a.dur = 420; a.over = t => ({ px: -d * .45 * bump(t), py: .22 * bump(t), pt: -d * .25 * bump(t) }); break }
      case 'move':
        if (e.kind === 'in') { a.dur = 520; a.over = t => ({ py: .08 * bump(t), pt: .1 * bump(t) }) }
        else { a.dur = 460; a.over = t => ({ py: .3 * bump(t) }) }
        break;
      case 'freeze': a.dur = 300; a.over = t => ({ py: -.08 * bump(t) }); break;
      case 'bite': a.dur = 560; a.over = t => ({ dy: .5 * bump(t) }); break;
      case 'intent':
        if (e.kind === 'reach') {
          a.dur = 620; a.over = t => ({ dz: .75 * bump(t), df: bump(t) });
          if (e.res === 'turnover') a.end = () => { ballMode = 'free'; ballPos.set(P.dx, .9, P.dz + .4) };
        } else { a.dur = 560; a.over = t => ({ dz: .5 * bump(t), df: .6 * bump(t) }) }
        break;
      case 'shot': shotAnim(a, e.made); break;
      case 'card': a.dur = 160; break;
    }
    if (reducedMotion) a.dur = 0;
    return a;
  }
  function shotAnim(a: Anim, made: boolean) {
    let from: THREE.Vector3 | null = null;
    a.dur = 700;
    a.start = () => { ballMode = 'free'; from = new THREE.Vector3(P.px + .1, 2.2, P.pz - .35) };
    a.over = t => {
      if (!from) return {};
      const k = .8;
      if (t < k) {
        const u = t / k; const end = made ? new THREE.Vector3(RIM.x, RIM.y + .15, RIM.z) : new THREE.Vector3(RIM.x + .12, RIM.y + .08, RIM.z + .25);
        const peak = Math.max(from.y, end.y) + 1.5;
        ballPos.set(from.x + (end.x - from.x) * u, from.y + (end.y - from.y) * u + (peak - Math.max(from.y, end.y)) * 4 * u * (1 - u), from.z + (end.z - from.z) * u);
      } else {
        const u = (t - k) / (1 - k);
        if (made) { ballPos.set(RIM.x, RIM.y + .15 - .75 * u, RIM.z); netK = bump(u) }
        else ballPos.set(RIM.x + .12 + .9 * u, RIM.y + .08 + .4 * bump(u) - .5 * u * u, RIM.z + .25 + 1 * u);
      }
      return { py: .45 * bump(Math.min(1, t * 1.6)) };
    };
    a.end = () => { netK = 0 };
  }
  function size() {
    const w = stage.clientWidth || 1, h = stage.clientHeight || 1; R.setSize(w, h, false); cam.aspect = w / h;
    const portrait = w / h < 1; cam.fov = portrait ? 54 : 42; cam.position.set(1.3, portrait ? 6.2 : 5.4, portrait ? 15.6 : 14.2); cam.lookAt(0, 1.1, 4.4); cam.updateProjectionMatrix();
  }
  new ResizeObserver(size).observe(stage); size();
  const himStatus = statusElement(); stage.append(himStatus);
  /* OFF_BALANCE_REACH: how far either side of centre his raised arms get when he tips */
  const HIM_HEIGHT = 2.15, OFF_BALANCE_REACH = 1.7, FOOT_ROOM = .35;
  const projected = new THREE.Vector3();
  function onStage(x: number, y: number, z: number) {
    projected.set(x, y, z).project(cam);
    return { x: (projected.x + 1) / 2 * stage.clientWidth, y: (1 - projected.y) / 2 * stage.clientHeight };
  }
  const badge = () => himStatus.firstElementChild as HTMLElement | null;
  function overHisHead() {
    const at = him.g.position, head = onStage(at.x, at.y + HIM_HEIGHT, at.z);
    /* On a short phone stage his head sits near the top edge, so keep the badge from being clipped there. */
    return { x: head.x, y: Math.max((badge()?.offsetHeight ?? 0) + 4, head.y) };
  }
  function placeHimStatus() {
    const head = overHisHead();
    himStatus.style.transform = 'translate(' + head.x.toFixed(1) + 'px,' + head.y.toFixed(1) + 'px)';
  }
  /* Worked out from where he stands when balanced, so the area holds still while he tips and comes back. */
  function himBounds() {
    const z = him.g.position.z, origin = stage.getBoundingClientRect();
    const head = onStage(0, HIM_HEIGHT, z), feet = onStage(0, 0, z + FOOT_ROOM);
    const reach = onStage(OFF_BALANCE_REACH, 0, z).x - feet.x, badgeReach = onStage(OFF_BALANCE_SHIFT, HIM_HEIGHT, z).x - head.x + (badge()?.offsetWidth ?? 150) / 2 + 6;
    const half = Math.max(reach, badgeReach), top = Math.max(0, head.y - (badge()?.offsetHeight ?? 44) - 4);
    return new DOMRect(origin.left + head.x - half, origin.top + top, 2 * half, feet.y - top);
  }
  function frame(now: number) {
    requestAnimationFrame(frame);
    if (!cur && Q.length) {
      cur = { ...Q.shift()!, t0: now, from: { ...P } };
      if (cur.e?.text && onStep) onStep(cur.e);
      cur.start?.();
    }
    if (cur) {
      const t = cur.dur ? Math.min(1, (now - cur.t0) / cur.dur) : 1, k = ease(t);
      if (cur.to) for (const key of KEYS) P[key] = cur.from[key] + (cur.to[key] - cur.from[key]) * k;
      O = cur.over ? cur.over(t) : {};
      if (t >= 1) {
        cur.end?.(); O = {}; cur = null;
        if (!Q.length && onDone) { const d = onDone; onDone = null; d() }
      }
    }
    apply(now);
    placeHimStatus();
    R.render(scene, cam);
  }
  requestAnimationFrame(frame);

  return {
    himStatus,
    himBounds,
    glide(s, ms) { Q.push({ to: target(s), dur: ms }) },
    play(evs, step, done) {
      onDone = done; onStep = step;
      for (const e of evs) Q.push(mk(e));
      if (!Q.length && !cur) { const d = onDone; onDone = null; d() }
    },
    rest(phase, s) {
      if (cur || Q.length || !s) return;
      if (phase === 'play') { ballMode = 'dribble'; Object.assign(P, target(s)); apply(performance.now()) }
    },
  };
}

type MatFn = (c: number, o?: THREE.MeshLambertMaterialParameters) => THREE.MeshLambertMaterial;

/* court texture: x[-8,8], z[-2,14]; plus the skyline, fence and light poles */
function buildCourt(scene: THREE.Scene, R: THREE.WebGLRenderer, M: MatFn) {
  const TS = 1024, cv = document.createElement('canvas'); cv.width = cv.height = TS; const cx = cv.getContext('2d')!;
  const X = (x: number) => (x + 8) / 16 * TS, Z = (z: number) => (z + 2) / 16 * TS, U = (m: number) => m / 16 * TS;
  cx.fillStyle = '#1d1726'; cx.fillRect(0, 0, TS, TS);
  for (let i = 0; i < 5000; i++) { cx.fillStyle = Math.random() < .5 ? 'rgba(255,255,255,.035)' : 'rgba(0,0,0,.08)'; cx.fillRect(Math.random() * TS, Math.random() * TS, 2, 2) }
  const arcPath = () => { cx.beginPath(); const a = Math.asin(6.6 / 6.75); cx.moveTo(X(-6.6), Z(-1.2)); cx.lineTo(X(-6.6), Z(Math.cos(a) * 6.75)); cx.arc(X(0), Z(0), U(6.75), Math.PI / 2 + a, Math.PI / 2 - a, true); cx.lineTo(X(6.6), Z(-1.2)) };
  cx.fillStyle = '#251d31'; arcPath(); cx.closePath(); cx.fill();
  cx.fillStyle = '#8c2a83'; cx.fillRect(X(-2.45), Z(-1.2), U(4.9), U(5.8));
  cx.strokeStyle = '#f1e9ff'; cx.lineWidth = 5; arcPath(); cx.stroke();
  cx.strokeRect(X(-2.45), Z(-1.2), U(4.9), U(5.8));
  cx.beginPath(); cx.arc(X(0), Z(4.6), U(1.8), 0, Math.PI); cx.stroke();
  cx.setLineDash([14, 12]); cx.beginPath(); cx.arc(X(0), Z(4.6), U(1.8), Math.PI, 0); cx.stroke(); cx.setLineDash([]);
  cx.beginPath(); cx.moveTo(0, Z(-1.2)); cx.lineTo(TS, Z(-1.2)); cx.stroke();
  cx.beginPath(); cx.arc(X(0), Z(0), U(1.25), 0, Math.PI); cx.stroke();
  cx.font = '900 54px Impact,"Arial Narrow",sans-serif'; cx.textAlign = 'center'; cx.fillStyle = 'rgba(255,255,255,.13)';
  cx.fillText('PAINT', X(0), Z(3.2)); cx.fillText('MID', X(-4.3), Z(4.2)); cx.fillText('ARC', X(4.9), Z(7.7));
  const ctex = new THREE.CanvasTexture(cv); ctex.anisotropy = Math.min(4, R.capabilities.getMaxAnisotropy());
  const court = new THREE.Mesh(new THREE.PlaneGeometry(16, 16), new THREE.MeshLambertMaterial({ map: ctex }));
  court.rotation.x = -Math.PI / 2; court.position.set(0, 0, 6); scene.add(court);
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(80, 80), M(0x0d0a12)); ground.rotation.x = -Math.PI / 2; ground.position.y = -0.01; scene.add(ground);

  /* skyline backdrop */
  const sc = document.createElement('canvas'); sc.width = 1024; sc.height = 384; const sx = sc.getContext('2d')!;
  const gr = sx.createLinearGradient(0, 0, 0, 384); gr.addColorStop(0, '#0a0710'); gr.addColorStop(1, '#2e1245'); sx.fillStyle = gr; sx.fillRect(0, 0, 1024, 384);
  let bx = 0;
  while (bx < 1024) {
    const w = 40 + Math.random() * 90, h = 90 + Math.random() * 220; sx.fillStyle = '#110b18'; sx.fillRect(bx, 384 - h, w, h);
    for (let wy = 384 - h + 10; wy < 380; wy += 16) for (let wx = bx + 6; wx < bx + w - 8; wx += 13) if (Math.random() < .22) { sx.fillStyle = Math.random() < .7 ? '#ffd21f' : '#ff7ae0'; sx.fillRect(wx, wy, 5, 7) }
    bx += w + 4;
  }
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(64, 24), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(sc), fog: false }));
  sky.position.set(0, 9, -16); scene.add(sky);
  /* fence */
  const fm = M(0x3d3150);
  for (let i = -4; i <= 4; i++) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.4, 5), fm); post.position.set(i * 2, 1.7, -3.4); scene.add(post) }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(16, .06, .06), fm); rail.position.set(0, 3.4, -3.4); scene.add(rail);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(16, 3.4), new THREE.MeshBasicMaterial({ color: 0x8a6fb0, wireframe: true, transparent: true, opacity: .18 })); mesh.position.set(0, 1.7, -3.41); scene.add(mesh);
  /* light poles */
  ([[-7.6, -2.6], [7.6, -2.6], [-8.4, 10], [8.4, 10]] as const).forEach(([x, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 7, 6), M(0x2a2236)); pole.position.set(x, 3.5, z); scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.9, .25, .5), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })); lamp.position.set(x * 0.92, 7, z); scene.add(lamp);
  });
}

/* Returns the rim's position, with the net mesh that bounces on a make. */
function buildHoop(scene: THREE.Scene, M: MatFn, B: (c: number) => THREE.MeshBasicMaterial) {
  const hoop = new THREE.Group(); scene.add(hoop);
  const hp = new THREE.Mesh(new THREE.CylinderGeometry(.1, .12, 3.9, 8), M(0x2c2438)); hp.position.set(0, 1.95, -2.2); hoop.add(hp);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(.12, .12, 1.6), M(0x2c2438)); arm.position.set(0, 3.75, -1.45); hoop.add(arm);
  const bb = new THREE.Mesh(new THREE.BoxGeometry(1.8, 1.05, .06), new THREE.MeshLambertMaterial({ color: 0xeaf2f7, transparent: true, opacity: .85 })); bb.position.set(0, 3.5, -0.66); hoop.add(bb);
  const sq = new THREE.Mesh(new THREE.PlaneGeometry(.59, .45), B(0xff3fc0)); sq.position.set(0, 3.3, -0.62); hoop.add(sq);
  const sq2 = new THREE.Mesh(new THREE.PlaneGeometry(.49, .35), new THREE.MeshLambertMaterial({ color: 0xeaf2f7 })); sq2.position.set(0, 3.3, -0.615); hoop.add(sq2);
  const rim = new THREE.Mesh(new THREE.TorusGeometry(.23, .022, 6, 20), B(0xff6a2a)); rim.rotation.x = Math.PI / 2; rim.position.set(0, 3.05, -0.2); hoop.add(rim);
  const net = new THREE.Mesh(new THREE.CylinderGeometry(.23, .14, .45, 10, 3, true), new THREE.MeshBasicMaterial({ color: 0xffffff, wireframe: true, transparent: true, opacity: .7 })); net.position.set(0, 2.82, -0.2); hoop.add(net);
  return { x: 0, y: 3.05, z: -0.2, net };
}
