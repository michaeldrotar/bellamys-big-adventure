import * as THREE from 'three';
import { layout } from './clearing.js';
import { RAINBOW } from './pegasus.js';
import { platformUnder } from './physics.js';
import { GOLD, Kit, WHITE, bellGeometry, model, smiley, sphere, surfaceZ, torus, wobble } from './props.js';
import { groundAt } from './terrain.js';
import { CHIMES } from './waterfall.js';

// Stepping stones across a spring meadow: a winding path of giant bells, one in each colour of the
// rainbow. Hop up onto one and it rings its note, its colour's note in the rainbow waterfall but an
// octave lower, from C on red up to C on violet. Hop along them all, either way, for a whole
// scale and a cheer. Ring nearby and they ring their scale back, red to violet.

// Each stone is `r` round and `high`, `gap` apart along a path winding through the middle of the
// clearing, and close enough to walk from the top of one onto the next.
const STONE = { r: 1.5, high: 1.5, gap: 3 };
const HALF = [{ x: 0, z: 0 }];
for (let z = 0; HALF.length <= RAINBOW.length >> 1; z += 0.02) {
  const at = { x: 2.2 * Math.sin(z * 0.4), z };
  if (Math.hypot(at.x - HALF.at(-1).x, at.z - HALF.at(-1).z) >= STONE.gap) HALF.push(at);
}
const PATH = [...HALF.slice(1).reverse().map(({ x, z }) => ({ x: -x, z: -z })), ...HALF];
// How long a stone squashes and wobbles once it's stepped on, and how long after a ring the stones
// start ringing their scale back, and how far apart.
const WOBBLE = 0.6;
const ECHO = { wait: 0.4, gap: 0.22 };

// A giant bell, smiling back down the path.
export function stone(color = RAINBOW[0]) {
  const { r, high } = STONE;
  const kit = new Kit();
  kit.add('base', bellGeometry(r, high, 28), color);
  kit.add('base', torus(r * 0.97, 0.14, Math.PI * 2, 32), WHITE, { at: [0, 0.08, 0], rot: [Math.PI / 2, 0, 0] });
  kit.add('base', sphere(0.2, 10, 8), GOLD, { at: [0, high + 0.05, 0] });
  smiley(kit, { y: 0.4 * high, depth: (x, y) => surfaceZ(y / high, r, x), size: 0.5 });
  return model(kit.build());
}

export const stepping = {
  season: 'spring',
  r: 11,
  bare: () => false,

  create(world, site) {
    const ground = layout(site);
    const stones = PATH.map(({ x, z }, i) => {
      const object = stone(RAINBOW[i]);
      world.root.add(ground.put(new THREE.Group().add(object), x, z, -0.05, Math.PI));
      // Something to bump into, to walk along the tops of, and to tap to go stand on.
      const dir = ground.dirAt(x, z);
      const top = { dir, r: STONE.r - 0.05, reach: STONE.gap / 2, top: groundAt(dir).height + STONE.high - 0.1 };
      world.colliders.push(top);
      world.platforms.push(top);
      world.perches.push(top);
      return { x, z, object, top, rung: -Infinity, due: Infinity };
    });
    const tops = stones.map((s) => s.top);
    // The stone the bell's standing on, if any, and the last few it rang, in turn.
    let on = null;
    const steps = [];
    const up = stones.map((_, i) => i).join();
    const down = stones.map((_, i) => stones.length - 1 - i).join();

    function update(t, dt, bell, say) {
      const under = bell.grounded ? platformUnder(tops, bell.dir, bell.height) : on?.top;
      const now = stones.find((s) => s.top === under) ?? null;
      // Each step onto a stone rings it, and so does each hop on the spot.
      if (now && (now !== on || bell.landed)) {
        const i = stones.indexOf(now);
        now.rung = t;
        say('chime', ground.spot(now.x, now.z, STONE.high + 0.5), CHIMES[i] / 2);
        steps.push(i);
        if (steps.length > stones.length) steps.shift();
        if (steps.join() === up || steps.join() === down) {
          say('cheer', ground.spot(now.x, now.z, STONE.high + 1.5));
          steps.length = 0;
        }
      }
      on = now;
      stones.forEach((s, i) => {
        if (t < s.due) return;
        Object.assign(s, { rung: t, due: Infinity });
        say('chime', ground.spot(s.x, s.z, STONE.high + 0.5), CHIMES[i] / 2);
      });
      for (const s of stones) {
        const squash = wobble(t - s.rung, WOBBLE, 0.12);
        s.object.scale.set(1 + squash, 1 - squash, 1 + squash);
      }
    }
    const ring = (t) => stones.forEach((s, i) => (s.due = t + ECHO.wait + i * ECHO.gap));
    // Just before red, the bottom of the scale.
    const [first, next] = PATH;
    return { update, ring, start: ground.dirAt(first.x * 2 - next.x, first.z * 2 - next.z) };
  },
};
