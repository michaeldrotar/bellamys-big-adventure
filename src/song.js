// The song the bell friends sing at the Jingle Tower: Frère Jacques, about bells ringing in the
// morning. Each note is a friend's name and how many beats it lasts.
const TUNE = [
  ['C', 1], ['D', 1], ['E', 1], ['C', 1], ['C', 1], ['D', 1], ['E', 1], ['C', 1],
  ['E', 1], ['F', 1], ['high G', 2], ['E', 1], ['F', 1], ['high G', 2],
  ['high G', 0.5], ['A', 0.5], ['high G', 0.5], ['F', 0.5], ['E', 1], ['C', 1],
  ['high G', 0.5], ['A', 0.5], ['high G', 0.5], ['F', 0.5], ['E', 1], ['C', 1],
  ['C', 1], ['G', 1], ['C', 2], ['C', 1], ['G', 1], ['C', 2],
];

// Seconds in a beat.
export const BEAT = 0.55;

let beat = 0;
const SONG = TUNE.map(([name, length]) => {
  const note = { name, beat };
  beat += length;
  return note;
});
export const SONG_BEATS = beat;
// As a round, each voice comes in this many beats after the one before.
const ROUND_GAP = 8;
// How many beats a round with `voices` voices lasts, from the first voice's start to the last's end.
export const roundBeats = (voices) => (voices - 1) * ROUND_GAP + SONG_BEATS;

// The notes due from beat `from` up to beat `to`, each with the beat it's `at` and which voice
// sings it. With no `voices`, one voice loops the song for ever; as a round, each voice sings it
// once.
export function notesBetween(from, to, voices = 0) {
  const due = [];
  const sing = (start, voice) => {
    for (const note of SONG) {
      const at = start + note.beat;
      if (at >= from && at < to) due.push({ name: note.name, at, voice });
    }
  };
  if (voices) {
    for (let voice = 0; voice < voices; voice++) sing(voice * ROUND_GAP, voice);
    return due.sort((a, b) => a.at - b.at);
  }
  for (let loop = Math.floor(from / SONG_BEATS); loop * SONG_BEATS < to; loop++) sing(loop * SONG_BEATS, 0);
  return due;
}
