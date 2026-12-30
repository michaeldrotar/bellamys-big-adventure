// How smoothly the game runs, worked out just as the other Stay Put Games do, so they can be
// compared. The screen's frames are counted for a second in every ten, and only while `playing()`.
const SECOND = 1000;
const REST = 9000;
// How long it waits to look again while nobody's playing, in milliseconds.
const WAIT = 2000;
// Fewer frames a second than this is slow.
const SLOW = 30;

export function createSmoothness(playing) {
  let seconds = 0;
  let drawn = 0;
  let slow = 0;
  let taken = 0;

  function sample() {
    if (!playing()) return void setTimeout(sample, WAIT);
    const began = taken;
    let frames = 0;
    let since;
    requestAnimationFrame(function frame(now) {
      since ??= now;
      if (now - since < SECOND) {
        frames++;
        return void requestAnimationFrame(frame);
      }
      // One the game was put away in says nothing about how it runs.
      if (began === taken && now - since < 2 * SECOND) {
        const rate = (frames * 1000) / (now - since);
        seconds++;
        drawn += rate;
        if (rate < SLOW) slow++;
      }
      setTimeout(sample, REST);
    });
  }
  setTimeout(sample, WAIT);

  return {
    // The average frames a second since it was last taken, and the share of the time that was slow,
    // if any of it was counted.
    take() {
      const found = seconds ? { fps: Math.round(drawn / seconds), slow_share: Math.round((slow / seconds) * 100) / 100 } : {};
      seconds = drawn = slow = 0;
      taken++;
      return found;
    },
  };
}
