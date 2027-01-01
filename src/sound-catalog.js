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

// Every sound there is, each { section, name, models, play(), description }, with the ids of the
// `models` that make it. One that's looped starts again once it's over, or `every` so many milliseconds.
export function soundCatalog(audio) {
  const sing = (voices, gain) => () => {
    for (const { name, at, voice } of notesBetween(0, roundBeats(voices), voices)) {
      audio.note(SONG_FREQ[name] * (voices > 1 ? roundPitch(voice) : 1), at * BEAT, gain, voices > 1 ? ROUND_PANS[voice] : 0);
    }
  };
  const sections = {
    'Music': [
      ['Wibblewom lullaby', ['wibblewom'], () => audio.lullaby(), 'One full chord cycle of the daytime background music.', lullabySeconds(false) * 1000],
      ['Wibblewom lullaby · Night', ['wibblewom'], () => audio.lullaby(true), 'The same background music, slower and lower after dark.', lullabySeconds(true) * 1000],
      ["Bell friends' song", [], sing(1, 0.18), 'Frère Jacques as one melody.'],
      ["Bell friends' round", ['jingle-tower'], sing(ROUND_VOICES, 0.16), 'Four overlapping voices. The second joins after 4.4 seconds. This is what the friends sing when they’re all home.'],
    ],
    'Bells and chimes': [
      ['Bell ring', ['bellamy'], () => audio.ring()],
      ['Little hop bell', ['bellamy'], () => audio.hop(0.8)],
      ...NOTES.map(({ name, freq }) => [`Friend bell · ${name}`, [`friend-${modelId(name)}`], () => audio.note(freq)]),
      ['Tower answer', ['jingle-tower'], () => audio.tinkle(0.8)],
      ['Prize sparkle', ['golden-bell', 'bell-balloon'], () => audio.pickup()],
      ['Fanfare', [], () => audio.fanfare()],
      ['Flower tune', FLOWERS, () => FLOWER_TUNE.forEach((freq, i) => audio.flower(freq, i * 0.24))],
      ['Single flower note', FLOWERS, () => audio.flower(783.99)],
    ],
    'World sounds': [
      ['Water splash', ['bellamy', 'wibblewom'], () => audio.splash()],
      ['Paddle splash', ['bellamy', 'wibblewom'], () => audio.paddle()],
      ['Ice swish', ['site-slide'], () => audio.swish()],
      ['Rain shower', [], () => audio.rain(4)],
      ['Leaf rustle', ['leaf-pile', 'fallen-leaves'], () => audio.rustle()],
      ['Dandelion fluff', ['dandelion'], () => audio.fluff()],
      ['Wind', [], () => audio.breeze()],
    ],
    'Game effects': [
      ['Mushroom boing', ['mushroom', 'site-fairy-ring'], () => audio.boing()],
      ['Boop', ['pumpkin', 'candy-cane', 'flower-arch', 'machine-button'], () => audio.boop(1, false)],
      ['Boop and giggle', ['house', 'topsy-house', 'blossom-tree', 'mushroom'], () => audio.boop()],
      ['Domino clack', ['domino', 'site-dominoes', 'skittle', 'site-bowling'], () => audio.knock()],
      ['Turtle gulp', ['turtle', 'site-turtles'], () => audio.gulp()],
      ['Rainbow waterfall', ['site-waterfall'], () => audio.waterfallWash(), 'The sparkling pool washing off Bellamy’s color.'],
      ['Rainbow stream chime', ['site-waterfall'], () => audio.rainbowChime(698.46), 'A stream changing Bellamy’s color.'],
      ['Finish cheer', ['racing-bunny', 'site-race'], () => audio.finishCheer()],
      ['Camera shutter', [], () => audio.shutter(), 'Taking a photo.'],
      ['Old oak grumble', ['site-oak'], () => {
        audio.call('oak', 'chatter');
        audio.rustle();
      }],
    ],
    'Pop-up book': [
      ['Page turn', ['site-popup-book'], () => audio.page()],
      ['Hooray', ['site-popup-book'], () => audio.hooray()],
      ['Clip-clop', ['site-popup-book'], () => audio.hooves(6)],
      ['Neigh', ['site-popup-book'], () => audio.neigh()],
      ['Sigh', ['site-popup-book'], () => audio.sigh()],
      ['Snore', ['site-popup-book'], () => audio.snore()],
    ],
    'Night sounds': [['Crickets and owl', [], () => audio.nightSounds()]],
    'Critter calls': Object.entries(VOICES).flatMap(([voice, animal]) => Object.entries({ hi: 'Hi', chatter: 'Chatter', hello: 'Hello', giggle: 'Giggle' })
      .map(([saying, phrase]) => [`${animal} · ${phrase}`, VOICE_MODELS[voice] ?? [voice], () => audio.call(voice, saying), (CALLS[voice] ?? SWARM_CALLS)[saying] ?? 'Available for preview only.'])),
  };
  return Object.entries(sections).flatMap(([section, sounds]) =>
    sounds.map(([name, models, play, description, every]) => ({ section, name, models, play, description, every })));
}
