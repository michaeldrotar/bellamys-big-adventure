// The least time between two frames, in milliseconds, a little under the time they really take, so
// a screen's own steady beat decides. Playing looks smooth at 60 frames a second or so, on faster
// screens too, and drawing more would only take more power.
const SMOOTH = 9.5;

// Whether to draw another frame, `since` milliseconds after the last. At the `full` rate, it's every
// frame the screen offers.
export const due = (since, full) => full || since >= SMOOTH;
