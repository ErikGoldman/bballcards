/* Where a highlighted card would leave the players: see-through figures, and an arrow on the floor if the player moves. */
import * as THREE from 'three';
import { buildHim, buildMe, poseHim, poseMe } from './figure3d.ts';
import type { Pose } from './pose.ts';

const OPACITY = .75;
/* On a drive the player's ghost is drawn going past the defender on the camera's side, not hidden behind him. */
const DRIVE_PAST = .55;
/* smaller differences than this are the same place */
const NOTICEABLE = .02;
const ARROW = { color: 0x2ee6d6, width: .2, head: .6, headLength: .55, clearance: .55, beside: 1.2 };

const differs = (a: Pose, b: Pose, keys: (keyof Pose)[]) => keys.some(k => Math.abs(a[k] - b[k]) > NOTICEABLE);

/* Lies on the floor pointing along its own +y. */
function buildArrow() {
  const paint = new THREE.MeshBasicMaterial({ color: ARROW.color, transparent: true, opacity: .8, depthWrite: false });
  const shaft = new THREE.Mesh(new THREE.PlaneGeometry(ARROW.width, 1).translate(0, .5, 0), paint);
  const tip = new THREE.Shape([new THREE.Vector2(-ARROW.head / 2, 0), new THREE.Vector2(ARROW.head / 2, 0), new THREE.Vector2(0, ARROW.headLength)]);
  const head = new THREE.Mesh(new THREE.ShapeGeometry(tip), paint);
  const root = new THREE.Group(); root.add(shaft, head);
  function point(fromZ: number, toZ: number) {
    const inward = toZ < fromZ, length = Math.abs(toZ - fromZ) - ARROW.clearance - ARROW.headLength;
    /* Beside the players on the camera's side, so neither of them hides it. */
    root.position.set(ARROW.beside, .03, fromZ + (inward ? -1 : 1) * ARROW.clearance / 2);
    root.rotation.set(-Math.PI / 2, 0, inward ? 0 : Math.PI);
    shaft.scale.y = length; head.position.y = length;
  }
  return { root, point };
}

export interface Ghosts {
  /* Only the figures that would end up somewhere else are drawn. Returns which those are. */
  show(now: Pose, next: Pose): { me: boolean; him: boolean };
  hide(): void;
  /* keeps an off-balance ghost tottering */
  sway(amount: number): void;
}

export function createGhosts(scene: THREE.Scene): Ghosts {
  const me = buildMe(OPACITY), him = buildHim(OPACITY), arrow = buildArrow(), all = [me.root, him.root, arrow.root];
  let next: Pose | null = null;
  const hide = () => { next = null; for (const part of all) part.visible = false };
  scene.add(...all); hide();
  return {
    hide,
    show(now, after) {
      next = after;
      const iMove = differs(now, after, ['pz']);
      me.root.visible = arrow.root.visible = iMove;
      him.root.visible = differs(now, after, ['dx', 'dz', 'stumble']);
      poseMe(me, { ...after, px: after.pz < now.pz ? DRIVE_PAST : after.px }); poseHim(him, after, 0);
      if (iMove) arrow.point(now.pz, after.pz);
      return { me: iMove, him: him.root.visible };
    },
    sway(amount) { if (next) poseHim(him, next, amount) },
  };
}
