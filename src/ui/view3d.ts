/* The 3D court: poses the figures from engine snapshots and animates events. */
import * as THREE from 'three';
import type { GameEvent } from '../engine/game.ts';
import { createCourtCamera } from './camera3d.ts';
import { buildCourt, buildHoop } from './court3d.ts';
import { buildHim, buildMe, FIGURE_HEIGHT, poseHim, poseMe } from './figure3d.ts';
import { createGhosts } from './ghosts3d.ts';
import { trackPlayers } from './playerLabels.ts';
import { POSE_KEYS, poseFor, type Pose } from './pose.ts';
import { freeWidth, onResize } from './stageArea.ts';
import type { View, ViewParts } from './view.ts';

/* room between the higher head and the labels, in metres */
const HEADROOM = .15;
/* half the width he takes up with his arms out, either way he tips */
const HIS_REACH = 1.1;
const SWAY_SPEED = .006;
/* the moment the dribble and the sway are frozen at under reduced motion: the ball at hand height */
const STILL = 209;

function buildBall(scene: THREE.Scene) {
  const bc = document.createElement('canvas'); bc.width = bc.height = 64; const bctx = bc.getContext('2d')!; bctx.fillStyle = '#e8662a'; bctx.fillRect(0, 0, 64, 64); bctx.strokeStyle = '#2a1208'; bctx.lineWidth = 3; bctx.beginPath(); bctx.moveTo(0, 32); bctx.lineTo(64, 32); bctx.moveTo(32, 0); bctx.lineTo(32, 64); bctx.stroke();
  const ball = new THREE.Mesh(new THREE.SphereGeometry(.12, 12, 10), new THREE.MeshLambertMaterial({ map: new THREE.CanvasTexture(bc) })); scene.add(ball);
  const ballSh = new THREE.Mesh(new THREE.CircleGeometry(.12, 10), new THREE.MeshBasicMaterial({ color: 0, transparent: true, opacity: .35, depthWrite: false })); ballSh.rotation.x = -Math.PI / 2; ballSh.position.y = .011; scene.add(ballSh);

  return { ball, shadow: ballSh };
}

function buildLights(scene: THREE.Scene) {
  scene.add(new THREE.HemisphereLight(0xc4b0ff, 0x1a0f18, 0.8));
  const key = new THREE.DirectionalLight(0xfff0fa, 0.8); key.position.set(5, 12, 10); scene.add(key);
  const rim = new THREE.PointLight(0xff3fc0, 1.1, 14); rim.position.set(4, 5, -1); scene.add(rim);
}

export function create3dView(parts: ViewParts, R: THREE.WebGLRenderer): View {
  const { stage, reducedMotion } = parts;
  stage.insertBefore(R.domElement, stage.firstChild);
  R.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const scene = new THREE.Scene(); scene.background = new THREE.Color(0x120c1a); scene.fog = new THREE.Fog(0x120c1a, 16, 34);
  const camera = createCourtCamera(), track = trackPlayers(stage);
  buildLights(scene); buildCourt(scene, R);
  const RIM = buildHoop(scene), net = RIM.net;
  const me = buildMe(), him = buildHim(), ghosts = createGhosts(scene), { ball, shadow: ballShadow } = buildBall(scene);
  scene.add(me.root, him.root);

  const P: Pose = poseFor({ zone: 'Arc', space: 0, offBalance: null, contest: false });
  /* what the running animation adds on top of P */
  let O: Partial<Pose> = {};
  let ballMode: 'dribble' | 'free' = 'dribble', netK = 0, free = 1;
  const ballPos = new THREE.Vector3();
  function currentPose(): Pose {
    const pose = { ...P };
    for (const key of POSE_KEYS) pose[key] += O[key] ?? 0;
    return pose;
  }
  function apply(now: number) {
    const t = reducedMotion ? STILL : now, p = currentPose(), sway = reducedMotion ? 0 : Math.sin(t * SWAY_SPEED);
    poseMe(me, p); poseHim(him, p, sway); ghosts.sway(sway);
    if (ballMode === 'dribble') ballPos.set(p.px + .34, .13 + Math.abs(Math.sin(t * .0075)) * .78 + p.py, p.pz - .28);
    ball.position.copy(ballPos); if (!reducedMotion) ball.rotation.x += .08;
    ballShadow.position.set(ballPos.x, .011, ballPos.z);
    net.scale.y = 1 + netK * .35; net.position.y = 2.82 - netK * .08;
    camera.follow(p);
    placeLabels();
  }
  /* From where they stand rather than where they are mid-jump, so the labels do not bounce. */
  function placeLabels() {
    const mine = camera.onStage(P.px, FIGURE_HEIGHT + HEADROOM, P.pz), his = camera.onStage(P.dx, FIGURE_HEIGHT + HEADROOM, P.dz);
    track.follow(mine.x, his.x, Math.min(mine.y, his.y), free);
  }

  /* animation queue */
  interface Anim { e?: GameEvent; to: Pose | null; dur: number; over?: (t: number) => Partial<Pose>; start?: () => void; end?: () => void }
  interface Running extends Anim { t0: number; from: Pose }
  const Q: Anim[] = []; let cur: Running | null = null, onDone: (() => void) | null = null, onStep: ((e: GameEvent) => void) | null = null;
  const ease = (t: number) => t < .5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
  const bump = (t: number) => Math.sin(Math.PI * t);
  function mk(e: GameEvent): Anim {
    const a: Anim = { e, to: e.s ? poseFor(e.s) : null, dur: 0 };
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
  onResize(parts, () => {
    const width = stage.clientWidth || 1, height = stage.clientHeight || 1;
    free = freeWidth(parts);
    R.setSize(width, height, false); camera.resize(width, height, free);
  });
  /* Worked out from where he stands when square, so the area holds still while he tips and comes back. */
  function himBounds() {
    const origin = stage.getBoundingClientRect(), label = track.labels.him.getBoundingClientRect();
    const head = camera.onStage(0, FIGURE_HEIGHT, P.dz), feet = camera.onStage(0, 0, P.dz), reach = HIS_REACH * (feet.y - head.y) / FIGURE_HEIGHT;
    const left = origin.left + head.x - reach, right = origin.left + head.x + reach, top = label.width ? label.top : origin.top + head.y;
    return new DOMRect(Math.min(left, label.width ? label.left : left), top, Math.max(right, label.right) - Math.min(left, label.width ? label.left : left), origin.top + feet.y + 10 - top);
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
      if (cur.to) for (const key of POSE_KEYS) P[key] = cur.from[key] + (cur.to[key] - cur.from[key]) * k;
      O = cur.over ? cur.over(t) : {};
      if (t >= 1) {
        cur.end?.(); O = {}; cur = null;
        if (!Q.length && onDone) { const d = onDone; onDone = null; d() }
      }
    }
    apply(now);
    R.render(scene, camera.lens);
  }
  requestAnimationFrame(frame);

  return {
    labels: track.labels,
    himBounds,
    ghost(pose) { if (pose) ghosts.show(P, poseFor(pose)); else ghosts.hide() },
    glide(s, ms) { Q.push({ to: poseFor(s), dur: ms }) },
    play(evs, step, done) {
      ghosts.hide();
      onDone = done; onStep = step;
      for (const e of evs) Q.push(mk(e));
      if (!Q.length && !cur) { const d = onDone; onDone = null; d() }
    },
    rest(phase, s) {
      if (cur || Q.length || !s) return;
      if (phase === 'play') { ballMode = 'dribble'; Object.assign(P, poseFor(s)); apply(performance.now()) }
    },
  };
}
