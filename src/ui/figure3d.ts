/* The two players as simple jointed figures, and how a Pose moves their joints. */
import * as THREE from 'three';
import type { Pose } from './pose.ts';

interface Kit { jersey: number; shorts: number; skin: number; shoes: number; ring: number }
/* Cool for you and hot for him, like the stats over their heads. */
const MY_KIT: Kit = { jersey: 0xf3efe4, shorts: 0x12a99b, skin: 0x8d5a3b, shoes: 0x2ee6d6, ring: 0x2ee6d6 };
const HIS_KIT: Kit = { jersey: 0xe0264a, shorts: 0x2a0c18, skin: 0x6b4330, shoes: 0x111111, ring: 0xff4766 };

export const FIGURE_HEIGHT = 1.95;
const FLOOR_CLEARANCE = .012;

export interface Figure {
  root: THREE.Group;
  /* turns about the feet */
  body: THREE.Group;
  /* everything above the hips, which turns about them */
  trunk: THREE.Group;
  arms: THREE.Group[];
  legs: THREE.Mesh[];
  shadow: THREE.Mesh;
  /* 1 is as built, less is fainter */
  fade(strength: number): void;
}

/* Front is -z. opacity below 1 makes a ghost. */
function buildFigure(kit: Kit, opacity: number): Figure {
  const see = { transparent: opacity < 1, opacity };
  const cloth = (color: number) => new THREE.MeshLambertMaterial({ color, ...see });
  const flat = (color: number, strength: number) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity: strength * opacity, depthWrite: false });
  const root = new THREE.Group(), body = new THREE.Group(), trunk = new THREE.Group(); root.add(body);
  const skin = cloth(kit.skin), HIP = .92;
  trunk.position.y = HIP; body.add(trunk);
  const part = (geometry: THREE.BufferGeometry, material: THREE.Material, y: number) => { const m = new THREE.Mesh(geometry, material); m.position.y = y - HIP; trunk.add(m) };
  part(new THREE.BoxGeometry(.44, .3, .27), cloth(kit.shorts), .88);
  part(new THREE.BoxGeometry(.48, .6, .27), cloth(kit.jersey), 1.32);
  part(new THREE.SphereGeometry(.14, 10, 8), skin, 1.8);
  const legShape = new THREE.CylinderGeometry(.08, .065, .86, 6); legShape.translate(0, -.43, 0);
  const legs = [-.12, .12].map(x => {
    const leg = new THREE.Mesh(legShape, skin); leg.position.set(x, HIP, 0); body.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(.13, .1, .26), cloth(kit.shoes)); shoe.position.set(0, -.86, -.04); leg.add(shoe);
    return leg;
  });
  const armShape = new THREE.CylinderGeometry(.055, .045, .66, 6); armShape.translate(0, -.33, 0);
  const arms = [-.31, .31].map(x => { const shoulder = new THREE.Group(); shoulder.position.set(x, 1.56 - HIP, 0); shoulder.add(new THREE.Mesh(armShape, skin)); trunk.add(shoulder); return shoulder });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(.42, 16), flat(0x000000, .35)); shadow.rotation.x = -Math.PI / 2; root.add(shadow);
  /* on the shadow, which already lies flat and stays on the floor when he jumps */
  const halo = new THREE.Mesh(new THREE.RingGeometry(.5, .58, 32), flat(kit.ring, .85)); halo.position.z = .002; shadow.add(halo);
  const looks: { material: THREE.Material; opacity: number; transparent: boolean }[] = [];
  root.traverse(o => { if (o instanceof THREE.Mesh) { const material = o.material as THREE.Material; looks.push({ material, opacity: material.opacity, transparent: material.transparent }) } });
  const fade = (strength: number) => { for (const { material, opacity, transparent } of looks) { material.opacity = opacity * strength; material.transparent = transparent || strength < 1 } };
  return { root, body, trunk, arms, legs, shadow, fade };
}

export function buildMe(opacity = 1): Figure {
  const me = buildFigure(MY_KIT, opacity);
  /* the dribble hand and the off hand */
  me.arms[1].rotation.x = .5; me.arms[0].rotation.x = .15;
  return me;
}
export function buildHim(opacity = 1): Figure {
  const him = buildFigure(HIS_KIT, opacity);
  him.root.rotation.y = Math.PI;
  return him;
}

function standAt(f: Figure, x: number, y: number, z: number) {
  f.root.position.set(x, y, z);
  f.shadow.position.y = FLOOR_CLEARANCE - y;
}
export function poseMe(me: Figure, p: Pose) {
  standAt(me, p.px, p.py, p.pz);
  me.body.rotation.z = p.pt;
}

const mix = (from: number, to: number, share: number) => from + (to - from) * share;
/* Beaten: falling back on one heel with a foot kicked up and the arms wheeling for balance. sway is -1 to 1 and keeps him tottering. */
export function poseHim(him: Figure, p: Pose, sway: number) {
  const fall = Math.abs(p.stumble), side = Math.sign(p.stumble) || 1;
  /* The kicked leg and the high arm are on the side he falls towards. He faces the player, so his sides are mirrored. */
  const [kick, plant] = side > 0 ? [0, 1] : [1, 0];
  const out = (arm: number) => arm === 0 ? -1 : 1;
  standAt(him, p.dx, p.dy, p.dz);
  him.body.rotation.set(fall * (.34 + .07 * sway), 0, -side * fall * .1);
  him.trunk.rotation.x = fall * (.3 + .08 * sway);
  him.legs[kick].rotation.x = fall * (1 + .12 * sway); him.legs[plant].rotation.x = -fall * .12;
  const raised = .25 + p.da * 2.15;
  him.arms[kick].rotation.set(mix(p.df * 1.5, 0, fall), 0, out(kick) * mix(raised, 2.35 + .35 * sway, fall));
  him.arms[plant].rotation.set(mix(p.df * 1.5, .5, fall), 0, out(plant) * mix(raised, 1.35 - .35 * sway, fall));
}
