import * as THREE from 'three';
import { addOutline, glow, lineMaterial, rimmed, toon, toonGradient } from './materials.js';
import { bellGeometry, bellRadiusAt } from './props.js';
import { createPuppet } from './puppet.js';

const BODY_HEIGHT = 1.6;
const LIP = 0.32;
// How much bigger the eyes are than a plain sphere 0.15 across.
const EYE = 1.13;

// Poses for a photo, one picked at random each time: a skip up into the air, a smile and a wave, a
// wink and a grin, and a cheesy grin with jazz hands. Each says how its eyes and mouth look, how
// high each arm goes, from 0 by its side to 1 up in the air, which arms wave, and how far it leans.
const POSES = [
  { eyes: 'happy', mouth: 'grin', arms: [1, 1], wave: [false, false], lean: 0, skip: true },
  { eyes: 'open', mouth: 'smile', arms: [0.1, 1.1], wave: [false, true], lean: 0.14 },
  { eyes: 'wink', mouth: 'grin', arms: [1.2, -0.2], wave: [false, false], lean: -0.16 },
  { eyes: 'happy', mouth: 'cheese', arms: [0.6, 0.6], wave: [true, true], lean: 0 },
];
// When a pose turns round to the camera, strikes the pose, is at its best for the photo, lets go of
// it and has turned back, in seconds. A skip leaps from `leap` to `land`, `height` high.
const POSE = { turned: 0.3, struck: 0.5, best: 0.75, letGo: 1.05, done: 1.5, leap: 0.5, land: 1, height: 0.6 };
const ease = THREE.MathUtils.smoothstep;

// A soft line round something `color`: a darker shade of the same colour.
const lineFor = (color) => new THREE.Color(color).multiplyScalar(0.42).getHex();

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

// Bellamy: a little golden bell who toddles about on two tiny feet, swinging two little arms, with
// cream trim round its rim like the bell houses wear. Its bell friends are made the same way, each
// its own `color`.
export function createBell({ color = 0xffcf3d } = {}) {
  const root = new THREE.Group();
  // All of it, feet and all, to turn round to the camera for a photo.
  const stance = new THREE.Group();
  const body = new THREE.Group();
  root.add(stance);
  stance.add(body);

  const line = lineFor(color);
  const gold = rimmed(new THREE.MeshToonMaterial({ color, emissive: 0x3a2200, gradientMap: toonGradient() }));
  // The body is a touch deeper in colour toward the rim.
  const geometry = bellGeometry(1, BODY_HEIGHT, 64, 40);
  const { position } = geometry.attributes;
  const shade = new Float32Array(position.count * 3).map((_, i) => 0.82 + 0.18 * Math.min(1, position.getY(Math.floor(i / 3)) / BODY_HEIGHT));
  geometry.setAttribute('color', new THREE.BufferAttribute(shade, 3));
  const shell = mesh(geometry, rimmed(new THREE.MeshToonMaterial({ color, emissive: 0x3a2200, vertexColors: true, gradientMap: toonGradient() })), { cast: true });
  shell.position.y = LIP;
  // The lines round its body and arms, in a darker shade of its colour.
  const outlines = [addOutline(shell, 1.02, line)];
  body.add(shell);

  const cream = toon(0xfff3d6);
  const flat = [Math.PI / 2, 0, 0];
  body.add(
    mesh(new THREE.TorusGeometry(bellRadiusAt(0.03) + 0.02, 0.08, 10, 48), cream, { cast: true, at: new THREE.Vector3(0, LIP + 0.03 * BODY_HEIGHT, 0), rot: flat }),
    mesh(new THREE.TorusGeometry(bellRadiusAt(0.2), 0.04, 8, 48), cream, { at: new THREE.Vector3(0, LIP + 0.2 * BODY_HEIGHT, 0), rot: flat }),
  );

  // Little arms at its sides, held out a bit, that swing as it walks.
  const arms = [-1, 1].map((side) => {
    const shoulder = new THREE.Group();
    shoulder.position.set(side * (bellRadiusAt(0.34) - 0.06), LIP + 0.34 * BODY_HEIGHT, 0.06);
    const arm = mesh(new THREE.SphereGeometry(1, 16, 12), gold, { cast: true, scale: [0.13, 0.17, 0.14], at: new THREE.Vector3(side * 0.03, -0.14, 0) });
    outlines.push(addOutline(arm, 1.1, line));
    shoulder.add(arm);
    body.add(shoulder);
    return shoulder;
  });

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
    addOutline(foot, 1.08, lineFor(0xff9f45));
    stance.add(foot);
    return foot;
  });

  const loop = mesh(new THREE.TorusGeometry(0.16, 0.06, 10, 24), gold, { at: new THREE.Vector3(0, LIP + BODY_HEIGHT + 0.12, 0) });
  body.add(loop);

  const ink = toon(0x2b1a2f);
  const face = new THREE.Group();
  const openEyes = [];
  const happyEyes = [];
  const sleepyEyes = [];
  for (const side of [-1, 1]) {
    const eye = mesh(new THREE.SphereGeometry(0.15, 18, 14), ink, { at: onFace(0.5, side * 0.27, -0.03), scale: [EYE, 1.3 * EYE, 0.6 * EYE] });
    eye.add(
      mesh(new THREE.SphereGeometry(0.05, 10, 8), glow(0xffffff, { intensity: 1.3 }), { at: new THREE.Vector3(0.04, 0.05, 0.12) }),
      mesh(new THREE.SphereGeometry(0.025, 8, 6), glow(0xffffff, { intensity: 1.3 }), { at: new THREE.Vector3(-0.05, -0.05, 0.12) }),
    );
    openEyes.push(eye);
    const happy = mesh(new THREE.TorusGeometry(0.11 * EYE, 0.03, 6, 16, Math.PI), ink, { at: onFace(0.5, side * 0.27, 0) });
    happy.visible = false;
    happyEyes.push(happy);
    const sleepy = mesh(happy.geometry, ink, { at: onFace(0.47, side * 0.27, 0), rot: [0, 0, Math.PI] });
    sleepy.visible = false;
    sleepyEyes.push(sleepy);
    const cheek = mesh(new THREE.SphereGeometry(0.12, 12, 8), glow(0xff8fb8, { opacity: 0.9 }), {
      at: onFace(0.35, side * 0.47, -0.03), scale: [1.3, 0.75, 0.4],
    });
    face.add(eye, happy, sleepy, cheek);
  }
  const smile = mesh(new THREE.TorusGeometry(0.09, 0.026, 8, 16, Math.PI), ink, { at: onFace(0.37, 0, 0), rot: [-0.1, 0, Math.PI] });
  const gasp = mesh(new THREE.SphereGeometry(0.09, 12, 10), ink, { at: onFace(0.36, 0, -0.02), scale: [0.9, 1.1, 0.5] });
  gasp.add(mesh(new THREE.SphereGeometry(0.05, 8, 6), toon(0xff6f91), { at: new THREE.Vector3(0, -0.04, 0.05), scale: [1, 0.6, 0.5] }));
  // A big open grin with a tongue, and, wider, a cheesy one showing its teeth, sat flat on the face.
  const grin = mesh(new THREE.CircleGeometry(0.12, 24, Math.PI, Math.PI), ink, { at: onFace(0.38, 0, 0.012), rot: [-0.24, 0, 0] });
  const teeth = mesh(new THREE.PlaneGeometry(0.19, 0.035), toon(0xffffff), { at: new THREE.Vector3(0, -0.02, 0.002) });
  grin.add(
    mesh(new THREE.CircleGeometry(0.045, 16), toon(0xff6f91), { at: new THREE.Vector3(0, -0.075, 0.001), scale: [1.3, 0.8, 1] }),
    teeth,
  );
  face.add(smile, gasp, grin);
  body.add(face);

  let phase = 0;
  let squash = 0;
  let wobble = 0;
  let joy = 0;
  let blink = 2;
  // How much of a twirl is left to spin, from 1 down to 0.
  let spin = 0;
  // How far the arms are raised, from 0 down by its sides to 1 up in the air.
  let raised = 0;
  let hat = null;
  // What a hat goes in, to stay on its crown.
  let crown = body;
  // The pose it's striking for a photo, how long it's been striking it, and which way it turns to
  // face the camera, and the pose it struck last.
  let posing = null;
  let struck = null;

  return {
    object: root,
    radius: 0.9,
    // Draw it all at once from here on, but for a hat. Returns `cull(view)`, to call before each time
    // it's drawn.
    combine() {
      const { cull, follow } = createPuppet(root, [stance, body, ...arms, clapper, ...feet, loop, ...openEyes, ...happyEyes, ...sleepyEyes, smile, gasp, grin, teeth], 'bell');
      crown = follow(body);
      if (hat) crown.add(hat);
      return cull;
    },
    get hatKind() { return hat?.userData.kind ?? null; },
    land(impact) {
      squash = Math.min(1, squash + impact);
    },
    ring() {
      wobble = 1;
      joy = 0.9;
    },
    // Turn all over `to`, lines and all, or back to its own colour.
    paint(to = color) {
      gold.color.set(to);
      shell.material.color.set(to);
      for (const outline of outlines) outline.material = lineMaterial(lineFor(to));
    },
    // A happy spin all the way round, high in the air.
    twirl() {
      spin = 1;
      joy = 1;
    },
    // Turn round `toward` the camera, by that much from the way it faces, and strike a pose for a
    // photo, picked at random but never the same one twice running. Returns how many seconds it'll
    // be till the pose is at its best.
    pose(toward) {
      const choices = POSES.filter((kind) => kind !== struck);
      struck = choices[Math.floor(Math.random() * choices.length)];
      posing = { kind: struck, t: 0, toward, landed: false };
      return POSE.best;
    },
    get posing() {
      return posing !== null;
    },
    // Put on a `hat` that sits on the bell's crown, in place of its loop, or take it off with none.
    // Returns the hat it had on.
    wear(next) {
      const old = hat;
      if (hat) crown.remove(hat);
      hat = next;
      loop.visible = !hat;
      if (hat) crown.add(hat);
      return old;
    },
    // `asleep`, it breathes slowly with its eyes shut. `swimming`, it bobs and paddles its feet;
    // `sliding`, it leans back and holds its feet still.
    animate({ t, dt, speed, grounded, vy, surprised = false, asleep = false, swimming = false, sliding = false }) {
      if (posing && (posing.t += dt) >= POSE.done) posing = null;
      const p = posing?.t ?? 0;
      const kind = posing?.kind;
      // How far round to the camera it's turned, and how much of the pose it's striking, each 0 to 1.
      const round = posing ? ease(p, 0, POSE.turned) * (1 - ease(p, POSE.done - POSE.turned, POSE.done)) : 0;
      const strike = posing ? ease(p, POSE.turned - 0.1, POSE.struck) * (1 - ease(p, POSE.letGo, POSE.letGo + 0.2)) : 0;
      const leap = (p - POSE.leap) / (POSE.land - POSE.leap);
      if (kind?.skip && leap >= 1 && !posing.landed) {
        posing.landed = true;
        squash = Math.max(squash, 0.5);
      }
      stance.rotation.y = round * (posing?.toward ?? 0);
      stance.position.y = kind?.skip && leap > 0 && leap < 1 ? 4 * leap * (1 - leap) * POSE.height : 0;
      const moving = Math.min(1, speed / 6);
      phase += sliding ? 0 : dt * (swimming ? 13 : (7 + speed * 1.4) * (grounded ? 1 : 0.2));
      const hop = swimming ? Math.sin(t * 3) * 0.06 : grounded && !sliding ? Math.abs(Math.sin(phase)) * 0.2 * moving : 0;
      spin = Math.max(0, spin - dt * 1.6);
      squash = Math.max(0, squash - dt * 3.5);
      wobble = Math.max(0, wobble - dt * 1.4);
      joy = Math.max(0, joy - dt);
      const stretch = grounded ? 0 : THREE.MathUtils.clamp(vy * 0.02, -0.12, 0.15);
      const s = Math.sin(squash * Math.PI) * 0.35;
      const breathe = asleep ? Math.sin(t * 1.6) * 0.05 : Math.sin(t * 2.4) * 0.015;
      body.position.y = hop;
      body.scale.set(1 + s * 0.6 - stretch * 0.5 - breathe, 1 - s + stretch + breathe, 1 + s * 0.6 - stretch * 0.5 - breathe);
      body.rotation.x = sliding ? -0.14 * moving : moving * (swimming ? 0.3 : 0.16);
      body.rotation.y = (1 - (1 - spin) ** 3) * Math.PI * 2;
      body.rotation.z = (swimming ? Math.sin(t * 2.5) * 0.1 : sliding ? Math.sin(t * 5) * 0.06 * moving : Math.sin(phase) * 0.09 * moving)
        + Math.sin(t * 28) * wobble * 0.22 + (asleep ? 0.12 : 0) + strike * (kind?.lean ?? 0);
      clapper.position.x = Math.sin(phase + 1) * 0.06 * moving;
      feet.forEach((foot, i) => {
        const step = Math.sin(phase + i * Math.PI) * (swimming ? 1 : moving);
        foot.position.z = 0.12 + step * 0.22;
        foot.position.y = 0.12 + Math.max(0, step) * 0.12 + (grounded ? 0 : -0.05);
      });

      const airborne = surprised || (!grounded && Math.abs(vy) > 4);
      // Arms go up in the air and when it's happy, and droop when it's asleep.
      raised += ((airborne || joy > 0 ? 1 : asleep ? -0.4 : 0) - raised) * (1 - Math.exp(-10 * dt));
      arms.forEach((arm, i) => {
        const side = i ? 1 : -1;
        arm.rotation.x = -Math.sin(phase + i * Math.PI) * (swimming ? 1 : moving) * 0.7;
        const usual = side * (0.75 + raised * (1.3 + Math.sin(t * 18) * 0.2 * Math.min(1, joy * 2)));
        const posed = kind ? side * (0.75 + kind.arms[i] * 1.3 + (kind.wave[i] ? Math.sin(t * 14) * 0.35 : 0)) : 0;
        arm.rotation.z = THREE.MathUtils.lerp(usual, posed, strike);
      });
      // Striking a pose, its face is the pose's.
      const look = strike > 0.5 ? kind : null;
      const mouth = look?.mouth ?? (airborne || asleep ? 'gasp' : 'smile');
      smile.visible = mouth === 'smile';
      smile.scale.setScalar(look ? 1.3 : 1);
      gasp.visible = mouth === 'gasp';
      gasp.scale.set(0.9, 1.1, 0.5).multiplyScalar(asleep ? 0.75 + Math.sin(t * 1.6) * 0.25 : 1);
      grin.visible = mouth === 'grin' || mouth === 'cheese';
      grin.scale.x = mouth === 'cheese' ? 1.35 : 1;
      teeth.visible = mouth === 'cheese';
      blink -= dt;
      const closed = blink < 0.12 && !look;
      const eyes = look?.eyes ?? (asleep ? 'sleepy' : joy > 0 ? 'happy' : 'open');
      openEyes.forEach((eye, i) => {
        const shut = eyes === 'happy' || (eyes === 'wink' && i === 0);
        eye.visible = eyes !== 'sleepy' && !shut;
        eye.scale.y = (closed ? 0.15 : 1.3) * EYE;
        happyEyes[i].visible = shut;
        sleepyEyes[i].visible = eyes === 'sleepy';
      });
      if (blink < 0) blink = 2 + Math.random() * 3;
    },
  };
}
