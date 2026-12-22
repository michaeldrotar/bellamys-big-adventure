import { apples } from './apples.js';
import { bowling } from './bowling.js';
import { bubbles } from './bubbles.js';
import { dominoes } from './dominoes.js';
import { machine } from './machine.js';
import { moles } from './moles.js';
import { race } from './race.js';
import { slide } from './slide.js';
import { arcBetween } from './sphere.js';
import { stepping } from './stepping.js';
import { turtles } from './turtles.js';
import { waterfall } from './waterfall.js';

// Little games to stumble on round Wibblewom, each in a clearing of its own and known by its
// `name`. Nothing is scored. Whatever happens is told to `on(what, at, kind)`, as with everything
// else to play with.
export const GAMES = Object.entries({ race, moles, turtles, dominoes, machine, slide, waterfall, apples, bowling, bubbles, stepping })
  .map(([name, game]) => ({ name, ...game }));

// A ring reaches a game or landmark from anywhere in its clearing, or this far out of it.
const HEARD = 6;

// Set up every game, and every landmark, in the clearing the world kept for it. Returns
// `update(t, dt, bell, on)`, with the bell's { dir, height, vel, grounded, radius },
// `ring(t, dir, on)` for a ring at `dir`, answered by every one near enough that answers rings,
// which gives the names of those that do, and `startAt(name)` for where the bell starts at the
// game or landmark called `name`.
export function createGames(world, rng) {
  const games = world.sites.map((site) => site.create(world, site, rng));
  let wasGrounded = true;
  return {
    update(t, dt, bell, on) {
      // Whether the bell's just come down from a jump.
      const landing = { ...bell, landed: bell.grounded && !wasGrounded };
      wasGrounded = bell.grounded;
      for (const game of games) game.update(t, dt, landing, on);
    },
    ring(t, dir, on) {
      const heard = [];
      world.sites.forEach((site, i) => {
        if (!games[i].ring || arcBetween(dir, site.dir) >= site.r + HEARD) return;
        games[i].ring(t, dir, on);
        heard.push(site.name);
      });
      return heard;
    },
    // The spot to start on, `dir`, and the `middle` of the place, or null with no place by that name.
    startAt(name) {
      const i = world.sites.findIndex((site) => site.name === name);
      return i < 0 ? null : { dir: games[i].start, middle: world.sites[i].dir };
    },
  };
}
