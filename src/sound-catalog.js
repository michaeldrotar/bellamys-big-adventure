import { lullabySeconds } from './audio.js';
import { modelId } from './dev-links.js';
import { BEAT, FLOWER_TUNE, NOTES, ROUND_VOICES, notesBetween, roundBeats, roundPitch } from './song.js';

const VOICES = [
  ['bunny', 'Bunny'], ['bird', 'Bird'], ['duck', 'Duck'], ['penguin', 'Penguin'],
  ['dinglet', 'Dinglet'], ['mole', 'Mole'], ['oak', 'Old oak'],
];
const SAYINGS = [['hi', 'Hi'], ['chatter', 'Chatter'], ['hello', 'Hello'], ['giggle', 'Giggle']];
const SWARM_CALLS = {
  hi: 'When it notices Bellamy or replies to a ring.',
  chatter: 'An occasional call when Bellamy is nearby during the day.',
  hello: 'When it reaches Bellamy and starts following.',
  giggle: 'When tapped or during a game of chase.',
};
const CALL_USES = {
  dinglet: { ...SWARM_CALLS, hi: 'Replies to Bellamy’s ring.', hello: null, giggle: 'When tapped.' },
  mole: { hi: 'When it pops out of its hole.', giggle: 'When Bellamy lands on it.' },
  oak: { chatter: 'The Old Oak grumbles when Bellamy rings nearby.' },
};
const SONG_FREQ = Object.fromEntries(NOTES.map(({ name, freq }) => [name, freq]));
const ROUND_PANS = [-0.65, 0.65, -0.32, 0.32];

function sound(section, name, play, every = 3000, { models = [], description, continuous = false, previewDuration = 3000 } = {}) {
  return { id: modelId(`${section}-${name}`), section, name, play, every, models, description, continuous, previewDuration };
}

export function soundCatalog(audio) {
  const sounds = [
    sound('Music', 'Wibblewom lullaby', (out) => audio.lullaby(out), lullabySeconds(false) * 1000, {
      models: ['wibblewom'], description: 'One full chord cycle of the daytime background music.',
    }),
    sound('Music', 'Wibblewom lullaby · Night', (out) => audio.lullaby(out, true), lullabySeconds(true) * 1000, {
      models: ['wibblewom'], description: 'The same background music, slower and lower after dark.',
    }),
    sound('Music', "Bell friends' song", (out) => {
      for (const note of notesBetween(0, roundBeats(1), 1)) audio.note(SONG_FREQ[note.name], note.at * BEAT, 0.18, 0, out);
    }, roundBeats(1) * BEAT * 1000 + 1200, { description: 'Frère Jacques as one melody.' }),
    sound('Music', "Bell friends' round", (out) => {
      for (const note of notesBetween(0, roundBeats(ROUND_VOICES), ROUND_VOICES)) {
        audio.note(SONG_FREQ[note.name] * roundPitch(note.voice), note.at * BEAT, 0.16, ROUND_PANS[note.voice], out);
      }
    }, roundBeats(ROUND_VOICES) * BEAT * 1000 + 4500, {
      models: ['jingle-tower'], description: 'Four overlapping voices. The second joins after 4.4 seconds. This is what the friends sing when they’re all home.',
    }),
    sound('Bells and chimes', 'Bell ring', (out) => audio.ring(out), 5100, { models: ['bellamy'] }),
    sound('Bells and chimes', 'Little hop bell', (out) => audio.hop(0.8, out), 1900, { models: ['bellamy'] }),
    ...NOTES.map(({ name, freq }) => sound('Bells and chimes', `Friend bell · ${name}`, (out) => audio.note(freq, 0, 0.22, 0, out), 3000, { models: [`friend-${modelId(name)}`] })),
    sound('Bells and chimes', 'Tower answer', (out) => audio.tinkle(0.8, out), 2300, { models: ['jingle-tower'] }),
    sound('Bells and chimes', 'Prize sparkle', (out) => audio.pickup(out), 2700, { models: ['golden-bell', 'bell-balloon'] }),
    sound('Bells and chimes', 'Fanfare', (out) => audio.fanfare(out), 4800),
    sound('Bells and chimes', 'Flower tune', (out) => FLOWER_TUNE.forEach((freq, i) => audio.flower(freq, out, i * 0.24)), 4200, { models: ['bellflower', 'sunflower', 'summer-flower', 'snowdrop'] }),
    sound('Bells and chimes', 'Single flower note', (out) => audio.flower(783.99, out), 2300, { models: ['bellflower', 'sunflower', 'summer-flower', 'snowdrop'] }),
    sound('World sounds', 'Water splash', (out) => audio.splash(1, out), 2300, { models: ['bellamy', 'wibblewom'] }),
    sound('World sounds', 'Paddle splash', (out) => audio.paddle(out), 2300, { models: ['bellamy', 'wibblewom'] }),
    sound('World sounds', 'Ice swish', (out) => audio.swish(1, out), 2300, { models: ['site-slide'] }),
    sound('World sounds', 'Rain shower', (out) => audio.rain(4, out), 6500),
    sound('World sounds', 'Leaf rustle', (out) => audio.rustle(out), 2200, { models: ['leaf-pile', 'fallen-leaves'] }),
    sound('World sounds', 'Dandelion fluff', (out) => audio.fluff(out), 2600, { models: ['dandelion'] }),
    sound('World sounds', 'Wind', (out) => audio.windPreview(out), 0, { continuous: true, previewDuration: 5000 }),
    sound('Game effects', 'Mushroom boing', (out) => audio.boing(out), 1800, { models: ['mushroom', 'site-fairy-ring'] }),
    sound('Game effects', 'Boop', (out) => audio.boop(1, false, out), 2000, { models: ['pumpkin', 'candy-cane', 'flower-arch', 'machine-button'] }),
    sound('Game effects', 'Boop and giggle', (out) => audio.boop(1, true, out), 2500, { models: ['house', 'topsy-house', 'blossom-tree', 'mushroom'] }),
    sound('Game effects', 'Domino clack', (out) => audio.knock(0, out), 1700, { models: ['domino', 'site-dominoes', 'skittle', 'site-bowling'] }),
    sound('Game effects', 'Turtle gulp', (out) => audio.gulp(out), 1800, { models: ['turtle', 'site-turtles'] }),
    sound('Game effects', 'Rainbow waterfall', (out) => audio.waterfallWash(out), 3000, {
      models: ['site-waterfall'], description: 'The sparkling pool washing off Bellamy’s color.',
    }),
    sound('Game effects', 'Rainbow stream chime', (out) => audio.rainbowChime(698.46, out), 3000, {
      models: ['site-waterfall'], description: 'A stream changing Bellamy’s color.',
    }),
    sound('Game effects', 'Finish cheer', (out) => audio.finishCheer(1, 0, out), 3500, { models: ['racing-bunny', 'site-race'] }),
    sound('Game effects', 'Camera shutter', (out) => audio.shutter(out), 1500, { description: 'Taking a photo.' }),
    sound('Game effects', 'Old oak grumble', (out) => {
      audio.call('oak', 'chatter', 1, 0, out);
      audio.rustle(out);
    }, 2400, { models: ['site-oak'] }),
    ...[
      ['Page turn', (out) => audio.page(out)], ['Hooray', (out) => audio.hooray(out)], ['Clip-clop', (out) => audio.hooves(6, out)],
      ['Neigh', (out) => audio.neigh(1, out)], ['Sigh', (out) => audio.sigh(1, out)], ['Snore', (out) => audio.snore(out)],
    ].map(([name, play]) => sound('Pop-up book', name, play, 2800, { models: ['site-popup-book'] })),
    sound('Night sounds', 'Crickets and owl', (out) => audio.nightSounds(out), 4000),
  ];

  const voiceModels = {
    bunny: ['bunny', 'racing-bunny'],
    penguin: ['penguin', 'sliding-penguin'],
    mole: ['mole', 'site-moles'],
    oak: ['site-oak'],
  };
  for (const [voice, animal] of VOICES) {
    const models = voiceModels[voice] ?? [voice];
    for (const [saying, phrase] of SAYINGS) {
      const description = voice === 'penguin' && saying === 'giggle'
        ? 'When tapped, during a game of chase, or when jumping for joy by the slide.'
        : (CALL_USES[voice] ?? SWARM_CALLS)[saying] ?? 'Available for preview only.';
      sounds.push(sound('Critter calls', `${animal} · ${phrase}`, (out) => audio.call(voice, saying, 1, 0, out), 2600, { models, description }));
    }
  }

  return sounds;
}
