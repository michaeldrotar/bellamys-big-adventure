import * as THREE from 'three';
import { FIND_REACH, WAVE_SPEED } from './choir.js';
import { arcBetween } from './sphere.js';

// Bell houses ring like bells when a ring reaches them, one after another. Each lifts `lift` up off
// the ground over `rise` seconds, swings to and fro from its top `swings` times over `ring`
// seconds, `swing` far at first, singing out its note as it first swings out, then settles back
// down over `fall` seconds. Each starts at least `gap` seconds after the last and sings a note
// higher, low and round like a big bell.
const PEAL = { lift: 2, rise: 0.4, swing: 0.35, swings: 2, ring: 1.6, fall: 0.5, gap: 0.3 };
const NOTES = [261.63, 293.66, 329.63, 392, 440, 523.25];
const TIME = PEAL.rise + PEAL.ring + PEAL.fall;

// How far out of place something `top` high gets while it peals.
export const pealMotion = (top) => PEAL.lift + top * Math.sin(PEAL.swing);

const matrix = new THREE.Matrix4();
const turn = new THREE.Matrix4();
const point = new THREE.Vector3();

// Returns `add(placed, copies, top, hides)` for a copy of something that peals, standing at the
// matrix `placed`, drawn as its [mesh, index] in each layer, `copies`, `top` high and hiding what's
// behind the sphere `hides`, if it does, except while it peals; `ring(t, dir, on, around, reach)`
// for a ring at `dir`, which rings every one within `reach` of `around`, the nearest the ring first,
// each telling `on` as it sings, and gives how many it rings; and `update(t)`.
export function createPeal() {
  const ringers = [];
  return {
    add(placed, copies, top, hides) {
      const at = new THREE.Vector3().setFromMatrixPosition(placed);
      ringers.push({ placed, copies, top, hides, hiding: hides?.radius, at, dir: at.clone().normalize(), size: placed.getMaxScaleOnAxis(), rang: -Infinity, note: 0, sang: true, on: null });
    },
    ring(t, dir, on, around = dir, reach = FIND_REACH) {
      const ringing = ringers
        .filter((r) => t > r.rang + TIME && arcBetween(r.dir, around) < reach)
        .map((r) => ({ r, far: arcBetween(r.dir, dir) }))
        .sort((a, b) => a.far - b.far)
        .slice(0, NOTES.length);
      let last = -Infinity;
      ringing.forEach(({ r, far }, i) => {
        last = Math.max(t + far / WAVE_SPEED, last + PEAL.gap);
        Object.assign(r, { rang: last, note: NOTES[i], sang: false, on });
      });
      return ringing.length;
    },
    update(t) {
      for (const r of ringers) {
        const since = t - r.rang;
        if (r.rang === -Infinity || since < 0) continue;
        const lift = PEAL.lift * THREE.MathUtils.smoothstep(since, 0, PEAL.rise) * (1 - THREE.MathUtils.smoothstep(since, PEAL.rise + PEAL.ring, TIME));
        const u = THREE.MathUtils.clamp((since - PEAL.rise) / PEAL.ring, 0, 1);
        const swing = Math.sin(u * Math.PI * 2 * PEAL.swings) * PEAL.swing * (1 - u);
        matrix.copy(r.placed).multiply(turn.makeTranslation(0, lift + r.top, 0)).multiply(turn.makeRotationZ(swing)).multiply(turn.makeTranslation(0, -r.top, 0));
        const done = since >= TIME;
        if (done) {
          matrix.copy(r.placed);
          r.rang = -Infinity;
        }
        if (r.hides) r.hides.radius = done ? r.hiding : 0;
        for (const [mesh, i] of r.copies) {
          mesh.setMatrixAt(i, matrix);
          mesh.instanceMatrix.needsUpdate = true;
        }
        if (!r.sang && u >= 1 / (4 * PEAL.swings)) {
          r.sang = true;
          r.on('chime', point.copy(r.dir).multiplyScalar((lift + r.top * 0.6) * r.size).add(r.at), r.note);
        }
      }
    },
  };
}
