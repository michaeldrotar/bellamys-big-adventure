import { seasonAt } from './seasons.js';
import { arcBetween } from './sphere.js';

// A tally of how Wibblewom gets played, to learn what's fun without knowing who's playing: how
// long someone actually plays, where they hang about, which games and toys they play with, which
// pastimes they keep coming back to, and which ways they play, by keys, mouse, touch, the
// thumbstick or the buttons.
// Time spent playing is counted apart from time the game sits there with nobody at it, which is
// counted as idle, Pegasus rides included, so a ride left to fly on its own shows up as idle.

// Seconds after the last press, click, tap, push or drag that a player's taken to have wandered off.
export const IDLE = 30;
// Where the bell is gets looked at once every this many seconds of play.
const SAMPLE = 1;
// A gap longer than this many seconds between frames is the game put away and brought back.
const PAUSE = 1;
// Frames a second below which play's taken to be slow, and a frame longer than this many seconds is
// a hitch, a moment the game visibly stalls.
const SLOW = 30;
const HITCH = 0.1;
// How many times a pastime gets taken up before it's taken as chosen, not just come across.
const KEEPS = 3;
// The pastime each thing done is part of. Everything played in the games is a game, and arriving
// at a game or landmark is exploring.
const PASTIMES = {
  friends_found: 'hide_and_seek', golden_bells: 'hide_and_seek',
  boops: 'critters',
  bounces: 'toys', puddles: 'toys', dandelions: 'toys', leaf_piles: 'toys', snowmen: 'toys', hats: 'toys', floating_bells: 'toys', acorns_kicked: 'toys',
  notes: 'music', tunes_sung_back: 'music', flowers: 'music',
  pegasus_rides: 'exploring',
  books_read: 'reading', pages_turned: 'reading',
};
// What goes on in the games with nobody playing: moles peeking out, penguins sliding, and things
// standing back up.
const ON_THEIR_OWN = new Set(['peek', 'whee', 'swoosh', 'standup']);
// Toys all about Wibblewom, by what they do, and what they're counted as.
const TOYS = { splash: 'puddles', fluff: 'dandelions', leaves: 'leaf_piles', snowman: 'snowmen', hat: 'hats', kick: 'acorns_kicked' };
// Things done in the games that are counted too, besides being a play at the game.
const DONE = { pop: 'bubbles_popped', bonk: 'bounces', snap: 'turtle_jumps', rainbow: 'waterfall_streams', wash: 'washes' };
// The kind of each toy or thing done, counted apart from the other kinds of it, from what the game
// says about it, where that's not already the kind's name. Anything else the game says, such as a
// note to play, isn't a kind.
const KINDS = { bonk: () => 'mole', rainbow: ({ name }) => name };
const kindOf = (what, said) => KINDS[what]?.(said) ?? (typeof said === 'string' ? said : null);

// A tally of play among `sites`, the games and landmarks, each { name, dir, r }.
// - `used(how)` says a way to play, such as 'keys' or 'touch_tap', was just used.
// - `tick(seconds, { dir, riding, muted, upright, painted })` moves time on by the real `seconds`
//   since the last frame, with the bell at `dir`, maybe riding the Pegasus, with the sound off, the
//   screen taller than it's wide, or the bell `painted` a colour by the waterfall.
// - `played(what, dir, kind)` notes something that happened at `dir`, as the games and toys tell it.
// - `did(what, n, kind)` notes something the player did, part of one of the pastimes, maybe of some
//   `kind`, counted apart from the other kinds of it.
// - `count(what, n)` adds to anything else worth knowing.
// - `take()` hands over everything since it was last taken, or nothing if there's nothing new.
export function createTally(sites) {
  let counts = {};
  // Seconds of play so far, when each way to play was last used, and when anything was.
  let clock = 0;
  const usedAt = {};
  let lastUsed = -Infinity;
  // Seconds since where the bell is was last looked at.
  let since = 0;
  // Frames drawn, and the seconds they took, for how smoothly the game runs, with the frames drawn
  // since the bell was last looked at, and the fewest frames a second there's been.
  let frames = 0;
  let shown = 0;
  let sampled = 0;
  let lowest = Infinity;
  // The game or landmark the bell is at, and whether it's played there yet this time round.
  let here = null;
  let playedHere = false;
  // How many times each pastime's been taken up, the ones chosen, in order, and the one last taken
  // up, and when.
  const tries = {};
  const chosen = [];
  let pastime = null;
  let pastimeAt = -Infinity;

  const count = (what, n = 1) => (counts[what] = (counts[what] ?? 0) + n);
  function takeUp(what) {
    if (!what) return;
    tries[what] = (tries[what] ?? 0) + 1;
    if (tries[what] === KEEPS) chosen.push(what);
    pastime = what;
    pastimeAt = clock;
  }
  // Count `what`, or the `kind` of it.
  const countKind = (what, n, kind) => count(kind ? `${what}_${kind.replaceAll(' ', '_')}` : what, n);
  function did(what, n = 1, kind = null) {
    countKind(what, n, kind);
    takeUp(PASTIMES[what]);
  }

  // Look at where the bell's been and how it's been played for the last `span` seconds.
  function sample(span, { dir, riding, muted, upright, painted }) {
    const site = riding ? null : sites.find((s) => arcBetween(dir, s.dir) < s.r) ?? null;
    if (site !== here) {
      here = site;
      playedHere = false;
      if (site) {
        count(`${site.name}_visits`);
        takeUp('exploring');
      }
    }
    if (clock - span - lastUsed >= IDLE) {
      count('idle_seconds', span);
      if (riding) count('pegasus_idle_seconds', span);
      return;
    }
    count('active_seconds', span);
    count(`${seasonAt(dir)}_seconds`, span);
    count(`pastime_${riding ? 'exploring' : clock - span - pastimeAt < IDLE ? pastime : 'wandering'}_seconds`, span);
    count(muted ? 'muted_seconds' : 'sound_seconds', span);
    count(upright ? 'upright_seconds' : 'sideways_seconds', span);
    if (painted) count(`painted_${painted}_seconds`, span);
    if (here) count(`${here.name}_seconds`, span);
    if (riding) count('pegasus_seconds', span);
    for (const [how, at] of Object.entries(usedAt)) if (clock - at <= span) count(`input_${how}_seconds`, span);
  }

  return {
    used(how) {
      usedAt[how] = clock;
      lastUsed = clock;
    },
    tick(seconds, state) {
      if (seconds > PAUSE) return;
      clock += seconds;
      frames++;
      sampled++;
      shown += seconds;
      since += seconds;
      if (seconds > HITCH) count('hitches');
      if (since < SAMPLE) return;
      const rate = sampled / since;
      if (rate < SLOW) count('slow_seconds', since);
      lowest = Math.min(lowest, rate);
      sample(since, state);
      since = 0;
      sampled = 0;
    },
    played(what, dir, kind) {
      if (TOYS[what]) return did(TOYS[what], 1, kindOf(what, kind));
      const done = DONE[what];
      if (done) {
        countKind(done, 1, kindOf(what, kind));
        takeUp('games');
      }
      if (ON_THEIR_OWN.has(what) || !here || playedHere || arcBetween(dir, here.dir) >= here.r) return;
      playedHere = true;
      count(`${here.name}_plays`);
      if (!done) takeUp('games');
    },
    did,
    count,
    take() {
      if (!Object.keys(counts).length) return null;
      const summary = Object.fromEntries(Object.entries(counts).map(([what, n]) => [what, Math.round(n)]));
      const inputs = Object.keys(summary).filter((what) => what.startsWith('input_'));
      if (inputs.length) summary.main_input = inputs.reduce((a, b) => (summary[b] > summary[a] ? b : a)).replace(/^input_|_seconds$/g, '');
      if (chosen.length) summary.pastimes_chosen = [...chosen];
      if (shown) summary.fps = Math.round(frames / shown);
      if (lowest < Infinity) summary.fps_low = Math.round(lowest);
      counts = {};
      frames = 0;
      shown = 0;
      lowest = Infinity;
      return summary;
    },
  };
}
