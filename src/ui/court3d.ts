/* The still scenery: the court, its backdrop and the hoop. */
import * as THREE from 'three';
import { CAMERA_AZIMUTH } from './camera3d.ts';

export const M = (c: number, o?: THREE.MeshLambertMaterialParameters) => new THREE.MeshLambertMaterial({ color: c, ...o });
const B = (c: number) => new THREE.MeshBasicMaterial({ color: c });

/* court texture: x[-8,8], z[-2,14]; plus the skyline, fence and light poles */
export function buildCourt(scene: THREE.Scene, R: THREE.WebGLRenderer) {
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
  /* turned to read straight from the camera's side of the court */
  const floorText = (text: string, x: number, z: number) => { cx.save(); cx.translate(X(x), Z(z)); cx.rotate(-CAMERA_AZIMUTH); cx.fillText(text, 0, 0); cx.restore() };
  floorText('PAINT', .55, 1.95); floorText('MID', 3.9, 4.4); floorText('ARC', 5, 8.4);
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
  const skyline = new THREE.CanvasTexture(sc); skyline.wrapS = THREE.RepeatWrapping; skyline.repeat.x = 3;
  const sky = new THREE.Mesh(new THREE.CylinderGeometry(26, 26, 20, 48, 1, true), new THREE.MeshBasicMaterial({ map: skyline, fog: false, side: THREE.BackSide }));
  sky.position.set(0, 7, 4); scene.add(sky);
  buildFence(scene, 16, 0, -3.4, 0); buildFence(scene, 18, -8.6, 5.6, Math.PI / 2);
  /* light poles: none on the near right, where one would stand between the camera and the players */
  ([[-7.6, -2.6], [7.6, -2.6], [-8.4, 10]] as const).forEach(([x, z]) => {
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(.08, .1, 7, 6), M(0x2a2236)); pole.position.set(x, 3.5, z); scene.add(pole);
    const lamp = new THREE.Mesh(new THREE.BoxGeometry(.9, .25, .5), new THREE.MeshBasicMaterial({ color: 0xfff3d6 })); lamp.position.set(x * 0.92, 7, z); scene.add(lamp);
  });
}

function buildFence(scene: THREE.Scene, length: number, x: number, z: number, turn: number) {
  const fence = new THREE.Group(), metal = M(0x3d3150);
  for (let at = -length / 2; at <= length / 2; at += 2) { const post = new THREE.Mesh(new THREE.CylinderGeometry(.05, .05, 3.4, 5), metal); post.position.set(at, 1.7, 0); fence.add(post) }
  const rail = new THREE.Mesh(new THREE.BoxGeometry(length, .06, .06), metal); rail.position.y = 3.4; fence.add(rail);
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(length, 3.4), new THREE.MeshBasicMaterial({ color: 0x8a6fb0, wireframe: true, transparent: true, opacity: .18, side: THREE.DoubleSide })); mesh.position.y = 1.7; fence.add(mesh);
  fence.position.set(x, 0, z); fence.rotation.y = turn; scene.add(fence);
}

/* Returns the rim's position, with the net mesh that bounces on a make. */
export function buildHoop(scene: THREE.Scene) {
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
