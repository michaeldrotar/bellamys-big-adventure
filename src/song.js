// The seven bell friends, each with its own colour and its own note of the song, from the big low G to
// the little high A.
export const NOTES = [
  { name: 'G', freq: 392, color: 0xc77dff, shade: 'purple' },
  { name: 'C', freq: 523.25, color: 0xff5d73, shade: 'red' },
  { name: 'D', freq: 587.33, color: 0xff9f45, shade: 'orange' },
  { name: 'E', freq: 659.25, color: 0xffe156, shade: 'yellow' },
  { name: 'F', freq: 698.46, color: 0x7be07b, shade: 'green' },
  { name: 'high G', freq: 783.99, color: 0x5ec8ff, shade: 'blue' },
  { name: 'A', freq: 880, color: 0x7a7cff, shade: 'indigo' },
];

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
export const ROUND_VOICES = 4;
export const roundPitch = (voice) => voice % 2 ? 2 : 1;
export const FLOWER_TUNE = [523.25, 587.33, 659.25, 783.99, 880, 783.99, 659.25, 587.33];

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

// The notes due from beat `from` up to beat `to` of the song sung once as a round in `voices`
// voices, each with the beat it's `at` and which voice sings it.
export function notesBetween(from, to, voices) {
  const due = [];
  for (let voice = 0; voice < voices; voice++) {
    for (const note of SONG) {
      const at = voice * ROUND_GAP + note.beat;
      if (at >= from && at < to) due.push({ name: note.name, at, voice });
    }
  }
  return due.sort((a, b) => a.at - b.at);
}
