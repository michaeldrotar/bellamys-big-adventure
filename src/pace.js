// The least time between two frames, in milliseconds, a little under the time they really take, so
// a screen's own steady beat decides. Playing looks smooth at 60 frames a second or so, on faster
// screens too, and drawing more would only take more power.
const SMOOTH = 9.5;
// The same for about 30 frames a second, for a game that's only out of the corner of an eye.
const SLOW = 29;

// Whether to draw another frame, `since` milliseconds after the last. At the `full` rate, it's every
// frame the screen offers. `slow`, it's about 30 a second whatever the rate.
export const due = (since, full, slow = false) => (slow ? since >= SLOW : full || since >= SMOOTH);
