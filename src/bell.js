import * as THREE from 'three';
import { addOutline, glow, rimmed, toon, toonGradient } from './materials.js';
import { bellGeometry, bellRadiusAt } from './props.js';

const BODY_HEIGHT = 1.6;
const LIP = 0.32;

// Point on the bell's face at normalised height t, x across from the centre.
function onFace(t, x, lift = 0) {
  const r = bellRadiusAt(t);
  return new THREE.Vector3(x, LIP + t * BODY_HEIGHT, Math.sqrt(Math.max(0, r * r - x * x)) + lift);
}

const mesh = (geometry, material, { cast = false, scale, at, rot } = {}) => {
  const m = new THREE.Mesh(geometry, material);
  m.castShadow = cast;
  if (scale) m.scale.set(...scale);
  if (at) m.position.copy(at);
  if (rot) m.rotation.set(...rot);
  return m;
};

// Bellamy: a little golden bell who toddles about on two tiny feet, wearing a halo. Its bell
// friends are made the same way, each its own `color`.
export function createBell({ color } = {}) {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  const gold = rimmed(new THREE.MeshToonMaterial({ color: color ?? 0xffcf3d, emissive: 0x3a2200, gradientMap: toonGradient() }));
  const shell = mesh(bellGeometry(1, BODY_HEIGHT, 48), gold, { cast: true });
  shell.position.y = LIP;
  addOutline(shell, 1.05);
  body.add(shell);

  // Anime-style shine across the upper left of the body.
  const shine = glow(0xffffff, { intensity: 1.4, opacity: 0.85 });
  body.add(
    mesh(new THREE.SphereGeometry(1, 12, 8), shine, { at: onFace(0.72, -0.34, 0.01), scale: [0.07, 0.2, 0.03], rot: [0, -0.45, 0.35] }),
    mesh(new THREE.SphereGeometry(1, 12, 8), shine, { at: onFace(0.58, -0.47, 0.0), scale: [0.04, 0.07, 0.02], rot: [0, -0.6, 0.35] }),
  );

  const clapper = mesh(new THREE.SphereGeometry(0.2, 16, 12), toon(0xc9952a), { cast: true });
  clapper.position.y = 0.28;
  body.add(clapper);

  const feet = [-1, 1].map((side) => {
    const foot = mesh(new THREE.SphereGeometry(1, 14, 10), toon(0xff9f45), { cast: true, scale: [0.22, 0.13, 0.32] });
    foot.position.set(side * 0.38, 0.12, 0.12);
    addOutline(foot, 1.12);
    root.add(foot);
    return foot;
  });

  const loop = mesh(new THREE.TorusGeometry(0.16, 0.06, 10, 24), gold, { at: new THREE.Vector3(0, LIP + BODY_HEIGHT + 0.12, 0) });
  body.add(loop);

  // A ribbon bow on the loop.
  const ribbon = toon(0xff6fae);
  const bow = new THREE.Group();
  for (const side of [-1, 1]) {
    bow.add(mesh(new THREE.ConeGeometry(0.16, 0.34, 12), ribbon, { at: new THREE.Vector3(side * 0.2, 0, 0), rot: [0, 0, side * Math.PI / 2] }));
  }
  bow.add(mesh(new THREE.SphereGeometry(0.08, 10, 8), ribbon));
  bow.position.set(0, LIP + BODY_HEIGHT + 0.02, 0.12);
  body.add(bow);

  const ink = toon(0x2b1a2f);
  const face = new THREE.Group();
  const openEyes = [];
  const happyEyes = [];
  const sleepyEyes = [];
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.15, 18, 14), ink, { at: onFace(0.5, side * 0.25, -0.03), scale: [1, 1.3, 0.6] });
    eye.add(
      mesh(new THREE.SphereGeometry(0.05, 10, 8), glow(0xffffff, { intensity: 1.3 }), { at: new THREE.Vector3(0.04, 0.05, 0.12) }),
      mesh(new THREE.SphereGeometry(0.025, 8, 6), glow(0xffffff, { intensity: 1.3 }), { at: new THREE.Vector3(-0.05, -0.05, 0.12) }),
    );
    openEyes.push(eye);
    const happy = mesh(new THREE.TorusGeometry(0.11, 0.03, 6, 16, Math.PI), ink, { at: onFace(0.5, side * 0.25, 0) });
    happy.visible = false;
    happyEyes.push(happy);
    const sleepy = mesh(happy.geometry, ink, { at: onFace(0.47, side * 0.25, 0), rot: [0, 0, Math.PI] });
    sleepy.visible = false;
    sleepyEyes.push(sleepy);
    const cheek = mesh(new THREE.SphereGeometry(0.12, 12, 8), glow(0xff8fb8, { opacity: 0.9 }), {
      at: onFace(0.36, side * 0.44, -0.03), scale: [1.3, 0.75, 0.4],
    });
    face.add(eye, happy, sleepy, cheek);
  }
  const smile = mesh(new THREE.TorusGeometry(0.09, 0.026, 8, 16, Math.PI), ink, { at: onFace(0.37, 0, 0), rot: [-0.1, 0, Math.PI] });
  const gasp = mesh(new THREE.SphereGeometry(0.09, 12, 10), ink, { at: onFace(0.36, 0, -0.02), scale: [0.9, 1.1, 0.5] });
  gasp.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(0xff6f91), { at: new THREE.Vector3(0, -0.04, 0.05), scale: [1, 0.6, 0.5] }));
  face.add(smile, gasp);
  body.add(face);

  const halo = mesh(new THREE.TorusGeometry(0.42, 0.06, 10, 32), glow(0xfff3a0, { intensity: 1.8 }), { rot: [Math.PI / 2, 0, 0] });
  halo.position.y = 2.5;
  body.add(halo);

  let phase = 0;
  let squash = 0;
  let wobble = 0;
  let joy = 0;
  let blink = 2;

  return {
    object: root,
    radius: 0.9,
    land(impact) {
      squash = Math.min(1, squash + impact);
    },
    ring() {
      wobble = 1;
      joy = 0.9;
    },
    // `asleep`, it breathes slowly and snores with its eyes shut.
    animate({ t, dt, speed, grounded, vy, surprised = false, asleep = false }) {
      const moving = Math.min(1, speed / 6);
      phase += dt * (7 + speed * 1.4) * (grounded ? 1 : 0.2);
      const hop = grounded ? Math.abs(Math.sin(phase)) * 0.2 * moving : 0;
      squash = Math.max(0, squash - dt * 3.5);
      wobble = Math.max(0, wobble - dt * 1.4);
      joy = Math.max(0, joy - dt);
      const stretch = grounded ? 0 : THREE.MathUtils.clamp(vy * 0.02, -0.12, 0.15);
      const s = Math.sin(squash * Math.PI) * 0.35;
      const breathe = asleep ? Math.sin(t * 1.6) * 0.05 : Math.sin(t * 2.4) * 0.015;
      body.position.y = hop;
      body.scale.set(1 + s * 0.6 - stretch * 0.5 - breathe, 1 - s + stretch + breathe, 1 + s * 0.6 - stretch * 0.5 - breathe);
      body.rotation.x = moving * 0.16;
      body.rotation.z = Math.sin(phase) * 0.09 * moving + Math.sin(t * 28) * wobble * 0.22 + (asleep ? 0.12 : 0);
      clapper.position.x = Math.sin(phase + 1) * 0.06 * moving;
      feet.forEach((foot, i) => {
        const step = Math.sin(phase + i * Math.PI) * moving;
        foot.position.z = 0.12 + step * 0.22;
        foot.position.y = 0.12 + Math.max(0, step) * 0.12 + (grounded ? 0 : -0.05);
      });
      halo.position.y = 2.5 + Math.sin(t * 2) * 0.06;

      const airborne = surprised || (!grounded && Math.abs(vy) > 4);
      smile.visible = !airborne && !asleep;
      gasp.visible = airborne || asleep;
      gasp.scale.set(0.9, 1.1, 0.5).multiplyScalar(asleep ? 0.75 + Math.sin(t * 1.6) * 0.25 : 1);
      blink -= dt;
      const closed = blink < 0.12;
      openEyes.forEach((eye, i) => {
        eye.visible = joy <= 0 && !asleep;
        eye.scale.y = closed ? 0.15 : 1.3;
        happyEyes[i].visible = joy > 0 && !asleep;
        sleepyEyes[i].visible = asleep;
      });
      if (blink < 0) blink = 2 + Math.random() * 3;
    },
  };
}
