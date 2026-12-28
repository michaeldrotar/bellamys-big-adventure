// The bell friends on the homepage sing a tune back, as they do at the Jingle Tower.

// They start this long after the last note, with no gap longer than this, in milliseconds.
const WAIT = 1500;
const LONGEST = 1200;

// `ring(i)` rings friend `i`, and `singing(on)` says when they start and stop.
export function createEcho({ ring, singing }) {
  let tune = [];
  let timers = [];
  let busy = false;

  function hush() {
    timers.forEach(clearTimeout);
    timers = [];
    tune = [];
    if (busy) singing(false);
    busy = false;
  }

  function singBack() {
    busy = true;
    singing(true);
    let at = 0;
    timers = tune.map(({ i, time }, k) => {
      if (k) at += Math.min(LONGEST, time - tune[k - 1].time);
      return setTimeout(() => ring(i), at);
    });
    timers.push(setTimeout(hush, at + 900));
  }

  return {
    // Someone plays friend `i`, hushing any singing to start a new tune.
    play(i) {
      if (busy) hush();
      timers.forEach(clearTimeout);
      tune.push({ i, time: Date.now() });
      ring(i);
      timers = [setTimeout(singBack, WAIT)];
    },
    hush,
  };
}
