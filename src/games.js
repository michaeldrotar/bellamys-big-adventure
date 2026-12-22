import { apples } from './apples.js';
import { bowling } from './bowling.js';
import { bubbles } from './bubbles.js';
import { dominoes } from './dominoes.js';
import { machine } from './machine.js';
import { moles } from './moles.js';
import { race } from './race.js';
import { slide } from './slide.js';
import { stepping } from './stepping.js';
import { turtles } from './turtles.js';
import { waterfall } from './waterfall.js';

// Little games to stumble on round Wibblewom, each in a clearing of its own and known by its
// `name`. Nothing is scored. Whatever happens is told to `on(what, at, kind)`, as with everything
// else to play with.
export const GAMES = Object.entries({ race, moles, turtles, dominoes, machine, slide, waterfall, apples, bowling, bubbles, stepping })
  .map(([name, game]) => ({ name, ...game }));

// Set up every game, and every landmark, in the clearing the world kept for it. Returns
// `update(t, dt, bell, on)`, with the bell's { dir, height, vel, grounded, radius }, and
// `startAt(name)` for where the bell starts at the game or landmark called `name`.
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
    // The spot to start on, `dir`, and the `middle` of the place, or null with no place by that name.
    startAt(name) {
      const i = world.sites.findIndex((site) => site.name === name);
      return i < 0 ? null : { dir: games[i].start, middle: world.sites[i].dir };
    },
  };
}
