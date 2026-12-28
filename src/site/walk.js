// The walk round Wibblewom on the homepage: once round, in degrees, from the top of the page to the
// bottom, while a day goes by.

// Friends hop along behind Bellamy this many bells apart.
export const TRAIL = 0.72;

const smooth = (from, to, x) => {
  const k = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return k * k * (3 - 2 * k);
};
// Up from 0 to 1 over the first pair of turns, then back down over the second.
const between = (turn, [a, b], [c, d]) => smooth(a, b, turn) * (1 - smooth(c, d, turn));

// How far round the page is, scrolled to `scroll`, between its `stops`, each a `scroll` and a `turn`.
// Kept `still`, it goes straight to the nearest one.
export function turnAt(stops, scroll, still = false) {
  if (still) return stops.reduce((best, stop) => (Math.abs(stop.scroll - scroll) < Math.abs(best.scroll - scroll) ? stop : best)).turn;
  const next = stops.findIndex((stop) => stop.scroll > scroll);
  if (next === 0) return stops[0].turn;
  if (next < 0) return stops.at(-1).turn;
  const [a, b] = [stops[next - 1], stops[next]];
  return a.turn + ((b.turn - a.turn) * (scroll - a.scroll)) / (b.scroll - a.scroll);
}

// Where a friend hiding `at` is, round from Bellamy: right there till Bellamy's gone by, then the
// `order`th in line behind, `trail` apart.
export const placeOf = (at, order, turn, trail) => Math.max(at - turn, -order * trail);

// How much dusk and night there is, and how high round the sky the sun and moon are, in degrees. It
// starts in the morning and ends the next one.
export const dayAt = (turn) => ({
  dusk: between(turn, [130, 185], [335, 360]),
  night: between(turn, [200, 240], [300, 328]),
  sunAt: turn < 260 ? 16 + turn * 0.82 : (turn - 340) * 0.8,
  moonAt: Math.min(230, Math.max(-50, (turn - 200) * 2.35)),
});
