import { lullabySeconds } from './audio.js';
import { modelId } from './dev-tools.js';
import { BEAT, FLOWER_TUNE, NOTES, ROUND_VOICES, notesBetween, roundBeats, roundPitch } from './song.js';

const FLOWERS = ['bellflower', 'sunflower', 'summer-flower', 'snowdrop'];
const SONG_FREQ = Object.fromEntries(NOTES.map(({ name, freq }) => [name, freq]));
const ROUND_PANS = [-0.65, 0.65, -0.32, 0.32];

// What the critters say, and when.
const VOICES = { bunny: 'Bunny', bird: 'Bird', duck: 'Duck', penguin: 'Penguin', dinglet: 'Dinglet', mole: 'Mole', oak: 'Old oak' };
const SWARM_CALLS = {
  hi: 'When it notices Bellamy or replies to a ring.',
  chatter: 'An occasional call when Bellamy is nearby during the day.',
  hello: 'When it reaches Bellamy and starts following.',
  giggle: 'When tapped or during a game of chase.',
};
const CALLS = {
  penguin: { ...SWARM_CALLS, giggle: 'When tapped, during a game of chase, or when jumping for joy by the slide.' },
  dinglet: { ...SWARM_CALLS, hi: 'Replies to Bellamy’s ring.', hello: null, giggle: 'When tapped.' },
  mole: { hi: 'When it pops out of its hole.', giggle: 'When Bellamy lands on it.' },
  oak: { chatter: 'The Old Oak grumbles when Bellamy rings nearby.' },
};
const VOICE_MODELS = { bunny: ['bunny', 'racing-bunny'], penguin: ['penguin', 'sliding-penguin'], mole: ['mole', 'site-moles'], oak: ['site-oak'] };

// Every sound there is, each { section, name, models, play(out), description }, with the ids of the
// `models` that make it. One that's looped starts again once it's over, or `every` so many milliseconds.
export function soundCatalog(audio) {
  const sing = (voices, gain) => (out) => {
    for (const { name, at, voice } of notesBetween(0, roundBeats(voices), voices)) {
      audio.note(SONG_FREQ[name] * (voices > 1 ? roundPitch(voice) : 1), at * BEAT, gain, voices > 1 ? ROUND_PANS[voice] : 0, out);
    }
  };
  const sections = {
    'Music': [
      ['Wibblewom lullaby', ['wibblewom'], (out) => audio.lullaby(out), 'One full chord cycle of the daytime background music.', lullabySeconds(false) * 1000],
      ['Wibblewom lullaby · Night', ['wibblewom'], (out) => audio.lullaby(out, true), 'The same background music, slower and lower after dark.', lullabySeconds(true) * 1000],
      ["Bell friends' song", [], sing(1, 0.18), 'Frère Jacques as one melody.'],
      ["Bell friends' round", ['jingle-tower'], sing(ROUND_VOICES, 0.16), 'Four overlapping voices. The second joins after 4.4 seconds. This is what the friends sing when they’re all home.'],
    ],
    'Bells and chimes': [
      ['Bell ring', ['bellamy'], (out) => audio.ring(out)],
      ['Little hop bell', ['bellamy'], (out) => audio.hop(0.8, out)],
      ...NOTES.map(({ name, freq }) => [`Friend bell · ${name}`, [`friend-${modelId(name)}`], (out) => audio.note(freq, 0, 0.22, 0, out)]),
      ['Tower answer', ['jingle-tower'], (out) => audio.tinkle(0.8, out)],
      ['Prize sparkle', ['golden-bell', 'bell-balloon'], (out) => audio.pickup(out)],
      ['Fanfare', [], (out) => audio.fanfare(out)],
      ['Flower tune', FLOWERS, (out) => FLOWER_TUNE.forEach((freq, i) => audio.flower(freq, out, i * 0.24))],
      ['Single flower note', FLOWERS, (out) => audio.flower(783.99, out)],
    ],
    'World sounds': [
      ['Water splash', ['bellamy', 'wibblewom'], (out) => audio.splash(1, out)],
      ['Paddle splash', ['bellamy', 'wibblewom'], (out) => audio.paddle(out)],
      ['Ice swish', ['site-slide'], (out) => audio.swish(1, out)],
      ['Rain shower', [], (out) => audio.rain(4, out)],
      ['Leaf rustle', ['leaf-pile', 'fallen-leaves'], (out) => audio.rustle(out)],
      ['Dandelion fluff', ['dandelion'], (out) => audio.fluff(out)],
      ['Wind', [], (out) => audio.windPreview(out)],
    ],
    'Game effects': [
      ['Mushroom boing', ['mushroom', 'site-fairy-ring'], (out) => audio.boing(out)],
      ['Boop', ['pumpkin', 'candy-cane', 'flower-arch', 'machine-button'], (out) => audio.boop(1, false, out)],
      ['Boop and giggle', ['house', 'topsy-house', 'blossom-tree', 'mushroom'], (out) => audio.boop(1, true, out)],
      ['Domino clack', ['domino', 'site-dominoes', 'skittle', 'site-bowling'], (out) => audio.knock(0, out)],
      ['Turtle gulp', ['turtle', 'site-turtles'], (out) => audio.gulp(out)],
      ['Rainbow waterfall', ['site-waterfall'], (out) => audio.waterfallWash(out), 'The sparkling pool washing off Bellamy’s color.'],
      ['Rainbow stream chime', ['site-waterfall'], (out) => audio.rainbowChime(698.46, out), 'A stream changing Bellamy’s color.'],
      ['Finish cheer', ['racing-bunny', 'site-race'], (out) => audio.finishCheer(1, 0, out)],
      ['Camera shutter', [], (out) => audio.shutter(out), 'Taking a photo.'],
      ['Old oak grumble', ['site-oak'], (out) => {
        audio.call('oak', 'chatter', 1, 0, out);
        audio.rustle(out);
      }],
    ],
    'Pop-up book': [
      ['Page turn', ['site-popup-book'], (out) => audio.page(out)],
      ['Hooray', ['site-popup-book'], (out) => audio.hooray(out)],
      ['Clip-clop', ['site-popup-book'], (out) => audio.hooves(6, out)],
      ['Neigh', ['site-popup-book'], (out) => audio.neigh(1, out)],
      ['Sigh', ['site-popup-book'], (out) => audio.sigh(1, out)],
      ['Snore', ['site-popup-book'], (out) => audio.snore(out)],
    ],
    'Night sounds': [['Crickets and owl', [], (out) => audio.nightSounds(out)]],
    'Critter calls': Object.entries(VOICES).flatMap(([voice, animal]) => Object.entries({ hi: 'Hi', chatter: 'Chatter', hello: 'Hello', giggle: 'Giggle' })
      .map(([saying, phrase]) => [`${animal} · ${phrase}`, VOICE_MODELS[voice] ?? [voice], (out) => audio.call(voice, saying, 1, 0, out), (CALLS[voice] ?? SWARM_CALLS)[saying] ?? 'Available for preview only.'])),
  };
  return Object.entries(sections).flatMap(([section, sounds]) =>
    sounds.map(([name, models, play, description, every]) => ({ section, name, models, play, description, every })));
}
