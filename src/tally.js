import { seasonAt } from './seasons.js';
import { arcBetween } from './sphere.js';

// A tally of how Wibblewom gets played, to learn what's fun without knowing who's playing: how
// long someone actually plays, where they hang about, which games and toys they play with, what
// they do first, and which ways they play, by keys, mouse, touch, the thumbstick or the buttons.
// Time only counts while they're playing, not while the game sits there with nobody at it.

// Seconds after the last press, click, tap or push that a player's taken to have wandered off,
// unless they're up on the Pegasus, taking in the view.
export const IDLE = 30;
// Where the bell is gets looked at once every this many seconds of play.
const SAMPLE = 1;
// A gap longer than this many seconds between frames is the game put away and brought back.
const PAUSE = 1;
// How many of the first things a player does get noted, in order.
const FIRSTS = 3;
// What goes on in the games with nobody playing: moles peeking out, penguins sliding, and things
// standing back up.
const ON_THEIR_OWN = new Set(['peek', 'whee', 'swoosh', 'standup']);
// Toys all about Wibblewom, by what they do, and what they're counted as.
const TOYS = { splash: 'puddles', fluff: 'dandelions', leaves: 'leaf_piles', snowman: 'snowmen', hat: 'hats' };

// A tally of play among `sites`, the games and landmarks, each { name, dir, r }.
// - `used(how)` says a way to play, such as 'keys' or 'touch_tap', was just used.
// - `tick(seconds, dir, riding)` moves time on by the real `seconds` since the last frame, with
//   the bell at `dir` and maybe riding the Pegasus.
// - `played(what, dir)` notes something that happened at `dir`, as the games and toys tell it.
// - `did(what, n)` notes something the player did, which may be among the first things they did.
// - `count(what, n)` adds to anything else worth knowing.
// - `take()` hands over everything since it was last taken, or nothing if there's nothing new.
export function createTally(sites) {
  let counts = {};
  const firsts = [];
  // Seconds of play so far, when each way to play was last used, and when anything was.
  let clock = 0;
  const usedAt = {};
  let lastUsed = -Infinity;
  // Seconds since where the bell is was last looked at.
  let since = 0;
  // Frames drawn, and the seconds they took, for how smoothly the game runs.
  let frames = 0;
  let shown = 0;
  // The game or landmark the bell is at, and whether it's played there yet this time round.
  let here = null;
  let playedHere = false;

  const count = (what, n = 1) => (counts[what] = (counts[what] ?? 0) + n);
  const first = (what) => firsts.length < FIRSTS && !firsts.includes(what) && firsts.push(what);
  function did(what, n = 1) {
    count(what, n);
    first(what);
  }

  // Look at where the bell's been for the last `span` seconds.
  function sample(span, dir, riding) {
    const site = riding ? null : sites.find((s) => arcBetween(dir, s.dir) < s.r) ?? null;
    if (site !== here) {
      here = site;
      playedHere = false;
      if (site) count(`${site.name}_visits`);
    }
    if (!riding && clock - span - lastUsed >= IDLE) return;
    count('active_seconds', span);
    count(`${seasonAt(dir)}_seconds`, span);
    if (here) count(`${here.name}_seconds`, span);
    if (riding) count('pegasus_seconds', span);
    for (const [how, at] of Object.entries(usedAt)) if (clock - at <= span) count(`input_${how}_seconds`, span);
  }

  return {
    used(how) {
      usedAt[how] = clock;
      lastUsed = clock;
    },
    tick(seconds, dir, riding) {
      if (seconds > PAUSE) return;
      clock += seconds;
      frames++;
      shown += seconds;
      since += seconds;
      if (since < SAMPLE) return;
      sample(since, dir, riding);
      since = 0;
    },
    played(what, dir) {
      if (TOYS[what]) return did(TOYS[what]);
      if (ON_THEIR_OWN.has(what) || !here || playedHere || arcBetween(dir, here.dir) >= here.r) return;
      playedHere = true;
      count(`${here.name}_plays`);
      first(here.name);
    },
    did,
    count,
    take() {
      if (!Object.keys(counts).length) return null;
      const summary = Object.fromEntries(Object.entries(counts).map(([what, n]) => [what, Math.round(n)]));
      const inputs = Object.keys(summary).filter((what) => what.startsWith('input_'));
      if (inputs.length) summary.main_input = inputs.reduce((a, b) => (summary[b] > summary[a] ? b : a)).replace(/^input_|_seconds$/g, '');
      if (firsts.length) summary.first_activities = [...firsts];
      if (shown) summary.fps = Math.round(frames / shown);
      counts = {};
      frames = 0;
      shown = 0;
      return summary;
    },
  };
}
