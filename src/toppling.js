import { arcBetween } from './sphere.js';
import { groundAt } from './terrain.js';

// Things stood up in a clearing for the bell to bump into, each knocking over the next, clack after
// clack. A while after it all stops, they hop back up one by one.

// How long each takes to fall, to knock the next, and to stand back up.
const FALL = 0.3;
const KNOCK = 0.12;
const RISE = 0.35;

// Each of `things` is at `x`, `z` on the `ground` and tips over from its foot by its `tipping` part.
// They're `r` round and `high`, rest for `wait`, and hop up `hop` high, each `next` after the last.
// The `way` one falls is up to the game: `pushed(thing, from)` says which way it goes when the bell
// bumps it from there, `fell(thing)` lists the [thing, way] of any it falls onto, and `lean(thing)`
// how far over it ends up.
export function createToppling(ground, things, { r, high, wait, hop, next, pushed, fell, lean }) {
  for (const thing of things) {
    const dir = ground.dirAt(thing.x, thing.z);
    // Standing `up`, `down` or `rising`, and since when; how far into the clatter it is; when it's
    // due to be knocked over; and how far over it was leaning when it started to rise.
    Object.assign(thing, { dir, floor: groundAt(dir).height, state: 'up', at: 0, step: 0, due: Infinity, leant: 0 });
  }

  const toppling = {
    // When something last happened.
    busy: -Infinity,

    topple(thing, way, step, t, on) {
      Object.assign(thing, { state: 'down', at: t, way, step, due: Infinity });
      toppling.busy = t;
      on('clack', ground.spot(thing.x, thing.z, 0.5), step);
      for (const [other, way] of fell(thing)) {
        if (other.state === 'up' && other.due === Infinity) Object.assign(other, { due: t + KNOCK, step: step + 1, way });
      }
    },

    update(t, bell, on) {
      for (const thing of things) {
        if (thing.state !== 'up') continue;
        if (thing.due <= t) {
          toppling.topple(thing, thing.way, thing.step, t, on);
        } else if (arcBetween(bell.dir, thing.dir) < bell.radius + r && bell.height < thing.floor + high) {
          toppling.topple(thing, pushed(thing, ground.xz(bell.dir)), 0, t, on);
        }
      }
      if (t - toppling.busy > wait) {
        things.filter(({ state }) => state === 'down').forEach((thing, k) =>
          Object.assign(thing, { state: 'rising', at: t + k * next, step: k, leant: thing.tipping.rotation.x }));
      }
      for (const thing of things) {
        const { state, at, tipping } = thing;
        if (state === 'down') {
          tipping.rotation.x = lean(thing) * Math.min(1, ((t - at) / FALL) ** 2);
        } else if (state === 'rising' && t >= at) {
          const k = Math.min(1, (t - at) / RISE);
          tipping.rotation.x = thing.leant * (1 - k);
          tipping.position.y = Math.sin(k * Math.PI) * hop;
          if (k < 1) continue;
          thing.state = 'up';
          on('standup', ground.spot(thing.x, thing.z, 0.5), thing.step);
        }
      }
    },
  };
  return toppling;
}
