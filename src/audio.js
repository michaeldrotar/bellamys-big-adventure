// Every sound is synthesised with Web Audio: bells, splashes, the wind and the music.
import { openSound } from 'stubworks/sound';

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
// The music: a soft lullaby in waltz time, a music box wandering up and down the pentatonic scale
// over warm chords and a low note at the start of each bar. Each beat lasts `beat` seconds, with
// `beats` to a bar and a chord for every `bars` bars. At night it plays slower and a fourth lower.
const LULLABY = [
  [261.63, 329.63, 392, 523.25],
  [220, 261.63, 329.63, 440],
  [174.61, 220, 261.63, 349.23],
  [196, 246.94, 293.66, 392],
];
const WALTZ = { beat: 0.62, beats: 3, bars: 2 };
const NIGHT_PITCH = 0.75;
const NIGHT_SLOW = 1.35;
const LULLABY_BEATS = LULLABY.length * WALTZ.beats * WALTZ.bars;
export const lullabySeconds = (night) => LULLABY_BEATS * WALTZ.beat * (night ? NIGHT_SLOW : 1);
// How far ahead the music's beats are set to play, in seconds, so they keep good time.
const LOOKAHEAD = 0.5;
// How loud everything is with the volume all the way up.
const LOUDEST = 0.9;
// How long after it falls silent the sound rests, in seconds: while the game's away, soon, to pick up
// where it left off, or, hushed, once every note's died away.
const REST_AFTER = { away: 0.4, hushed: 12 };
// How quickly it turns up or down, as a time constant in seconds.
const TURN = 0.03;
// Critters' calls, and the old oak's grumbles: a little glide in pitch through a `wave`, said
// through a mouth `formant` if they have one, and said more times, higher, the more there is to say.
const VOICES = {
  bunny: { from: 1100, to: 1700, length: 0.07, gap: 0.1, gain: 0.1 },
  bird: { from: 2800, to: 3900, length: 0.05, gap: 0.08, gain: 0.07 },
  duck: { wave: 'sawtooth', from: 440, to: 330, length: 0.13, gap: 0.18, formant: 1000, gain: 0.12 },
  penguin: { wave: 'square', from: 380, to: 560, length: 0.15, gap: 0.2, formant: 800, gain: 0.08 },
  dinglet: { wave: 'triangle', from: 1320, to: 1480, length: 0.07, gap: 0.09, gain: 0.05 },
  mole: { wave: 'triangle', from: 700, to: 1000, length: 0.08, gap: 0.1, gain: 0.06 },
  oak: { wave: 'sawtooth', from: 210, to: 130, length: 0.3, gap: 0.34, formant: 600, gain: 0.14 },
};
const SAYINGS = { hi: { times: 1, lift: 1 }, chatter: { times: 2, lift: 0.92 }, hello: { times: 2, lift: 1.1 }, giggle: { times: 4, lift: 1.25 } };
const PLUCK_PARTIALS = [[1, 1], [2, 0.12], [3.01, 0.04]];
const BELL_PARTIALS = [[0.5, 0.45], [1, 1], [1.19, 0.55], [1.5, 0.45], [2, 0.4], [2.5, 0.22], [2.66, 0.2], [3.01, 0.15], [4.1, 0.08]];

// Sound is heard while `playing()`, and while another window's in use only with `background()`.
export function createAudio({ previewOnly = false, playing = () => true, background = () => false } = {}) {
  let ctx = null;
  let sound = null;
  let master;
  // Where what's being played goes: the game's sounds, the music, or a preview on the soundboard.
  let out;
  let reverb;
  // When the last sound there'll be for now ends.
  let end = 0;
  // How loud it is, from 0 (silent) to 1, and how loud it was before it was last hushed.
  let volume = 0.88;
  let unhushed = volume;
  const level = () => LOUDEST * volume * volume;
  // The music, and how loud it plays: it hushes while the bell friends' song is heard.
  let music;
  let musicLevel = 1;
  let noise;
  let wind;
  // How dark and how wintry it is where the bell is.
  const mood = { dark: 0, cold: 0 };

  const gainOf = (gain) => new GainNode(ctx, { gain });
  const filterOf = (type, frequency, Q = 1) => new BiquadFilterNode(ctx, { type, frequency, Q });

  // Noise that dies away over `seconds` (or doesn't, with no `fade`).
  function hiss(seconds, fade = 0, channels = 1) {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(channels, length, ctx.sampleRate);
    for (let ch = 0; ch < channels; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** fade;
    }
    return buffer;
  }

  function playInto(bus, play) {
    const before = out;
    out = bus;
    const played = play();
    out = before;
    return played;
  }

  // Leads to `to`, with an echo as in a little room.
  function room(to) {
    const input = gainOf(1);
    input.connect(to);
    input.connect(new ConvolverNode(ctx, { buffer: reverb })).connect(gainOf(0.35)).connect(to);
    return input;
  }

  // Endless wind: noise through a filter that opens up as it gusts.
  function blow(to) {
    const source = new AudioBufferSourceNode(ctx, { buffer: hiss(4, 0, 2), loop: true });
    const filter = filterOf('bandpass', 350, 0.8);
    const gain = gainOf(0);
    source.connect(filter).connect(gain).connect(to);
    source.start();
    return { source, filter, gain };
  }

  function playFor(source, from, to, offset) {
    source.start(from, offset);
    source.stop(to);
    end = Math.max(end, to);
  }

  // From time `t0`, swells from silence up to `gain` over `attack` seconds, then dies away, `length`
  // seconds in all.
  function swell(t0, attack, length, gain) {
    const g = gainOf(1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    return g;
  }

  // Leads to what's playing, from the left (-1) to the right (1).
  function placed(pan) {
    const panner = new StereoPannerNode(ctx, { pan });
    panner.connect(out);
    return panner;
  }

  // From time `t0`, slides from one frequency to another over `length` seconds.
  function slide(frequency, t0, from, to, length) {
    frequency.setValueAtTime(from, t0);
    frequency.exponentialRampToValueAtTime(to, t0 + length);
  }

  // A tone struck at `freq`, made of several, each [how many times higher, how loud, how many seconds it
  // lasts].
  function strike(freq, tones, { when, attack, gain, to = out }) {
    const t0 = ctx.currentTime + when;
    for (const [ratio, amp, life] of tones) {
      const osc = new OscillatorNode(ctx, { frequency: freq * ratio });
      osc.connect(swell(t0, attack, life, gain * amp)).connect(to);
      playFor(osc, t0, t0 + life + 0.05);
    }
  }
  function pluck(freq, { when = 0, gain = 0.05, decay = 2.4 } = {}) {
    strike(freq, PLUCK_PARTIALS.map(([ratio, amp]) => [ratio, amp, decay / Math.sqrt(ratio)]), { when, attack: 0.015, gain });
  }
  function bell(freq, { when = 0, gain = 0.3, decay = 2.5, pan = 0 } = {}) {
    if (gain <= 0) return;
    strike(freq, BELL_PARTIALS.map(([ratio, amp]) => [ratio, amp, decay / (0.6 + ratio * 0.4)]), { when, attack: 0.006, gain, to: placed(pan) });
  }

  // Noise through a filter that slides.
  function burst({ duration, type = 'bandpass', from, to, gain, when = 0, pan = 0, attack = duration * 0.4, offset = 0 }) {
    if (gain <= 0) return;
    const t0 = ctx.currentTime + when;
    const source = new AudioBufferSourceNode(ctx, { buffer: noise });
    const filter = filterOf(type, from, 1.2);
    slide(filter.frequency, t0, from, to, duration);
    source.connect(filter).connect(swell(t0, attack, duration, gain)).connect(placed(pan));
    playFor(source, t0, t0 + duration, offset);
  }

  // A gliding tone, said through a mouth `formant` if it has one.
  function glide({ wave = 'sine', from, to, length, formant, gain, when = 0, pan = 0 }) {
    if (gain <= 0) return;
    const t0 = ctx.currentTime + when;
    const osc = new OscillatorNode(ctx, { type: wave });
    slide(osc.frequency, t0, from, to, length);
    const voice = formant ? osc.connect(filterOf('bandpass', formant, 2)) : osc;
    voice.connect(swell(t0, length * 0.2, length, gain)).connect(placed(pan));
    playFor(osc, t0, t0 + length + 0.02);
  }

  // A warm chord that swells in, holds for `length` seconds and fades away.
  function pad(freqs, when, length) {
    const t0 = ctx.currentTime + when;
    const filter = filterOf('lowpass', 900);
    const g = gainOf(1);
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.012, t0 + 1.2);
    g.gain.setValueAtTime(0.012, t0 + length - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length + 1.2);
    filter.connect(g).connect(out);
    for (const frequency of freqs) {
      for (const detune of [-6, 6]) {
        const osc = new OscillatorNode(ctx, { type: 'triangle', frequency, detune });
        osc.connect(filter);
        playFor(osc, t0, t0 + length + 1.3);
      }
    }
  }

  // Whether `freq` is one of the notes of `chord`, in any octave.
  const inChord = (freq, chord) => chord.some((note) => {
    const octaves = Math.log2(freq / note);
    return Math.abs(octaves - Math.round(octaves)) < 0.02;
  });

  // The step of the scale nearest step `from` that's a note of `chord`.
  function nearestInChord(from, chord) {
    for (let away = 0; away < PENTATONIC.length; away++) {
      for (const step of [from + away, from - away]) {
        if (PENTATONIC[step] && inChord(PENTATONIC[step], chord)) return step;
      }
    }
    return from;
  }

  // The lullaby, a beat at a time, set to play a little ahead. The music box steps up or down the
  // scale on most beats, lands on a note of the chord at the start of each bar, and takes a breath
  // every fourth bar. Night and day only change with the chord.
  let nextBeat = 0;
  const waltz = { beat: 0, tune: 2, night: false };
  function waltzBeat(state, when, dark) {
    const bar = Math.floor(state.beat / WALTZ.beats);
    const chord = LULLABY[Math.floor(bar / WALTZ.bars) % LULLABY.length];
    const downbeat = state.beat % WALTZ.beats === 0;
    const newChord = downbeat && bar % WALTZ.bars === 0;
    if (newChord) state.night = dark;
    const pitch = state.night ? NIGHT_PITCH : 1;
    const length = WALTZ.beat * (state.night ? NIGHT_SLOW : 1);
    if (newChord) pad(chord.slice(1).map((f) => f * pitch), when, length * WALTZ.beats * WALTZ.bars);
    if (downbeat) {
      pluck(chord[0] / 2 * pitch, { when, gain: 0.05, decay: 2.6 });
      state.tune = nearestInChord(state.tune, chord);
    } else {
      state.tune = Math.min(PENTATONIC.length - 1, Math.max(0, state.tune + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
    }
    if (downbeat || (bar % 4 !== 3 && Math.random() < 0.6)) {
      pluck(PENTATONIC[state.tune] * pitch, { when, gain: 0.04, decay: 1.8 });
    }
    state.beat++;
    return length;
  }

  function play() {
    const now = ctx.currentTime;
    if (nextBeat < now) nextBeat = now + 0.05;
    while (nextBeat < now + LOOKAHEAD) nextBeat += playInto(music, () => waltzBeat(waltz, nextBeat - now, mood.dark > 0.5));
  }

  // Crickets and, once in a while, an owl, out in the dark.
  let nextOwl = 0;
  const chirp = (i, pan, loud = 1) => glide({ from: 3300, to: 3100, length: 0.04, gain: 0.008 * loud, when: i * 0.07, pan });
  const hoot = (pan, loud = 1, after = 0) => [0, 0.45, 0.75].forEach((when, i) => {
    glide({ from: 400, to: i ? 360 : 380, length: i ? 0.4 : 0.25, gain: 0.04 * loud, when: after + when, pan });
  });
  function nightTime() {
    if (mood.dark < 0.5) return;
    const loud = (mood.dark - 0.5) * 2;
    if (Math.random() < 0.3) for (let i = 0; i < 3; i++) chirp(i, Math.random() * 2 - 1, loud);
    if (ctx.currentTime > nextOwl) {
      nextOwl = ctx.currentTime + 12 + Math.random() * 14;
      hoot(Math.random() * 1.6 - 0.8, loud);
    }
  }

  function init() {
    ctx = new AudioContext();
    sound = openSound(ctx, { audible: () => playing() && volume > 0, background, linger: (away) => REST_AFTER[away ? 'away' : 'hushed'] });
    master = gainOf(level());
    master.connect(sound.out).connect(ctx.destination);
    reverb = hiss(2.8, 3, 2);
    noise = hiss(2);
    out = room(master);
    music = gainOf(musicLevel);
    music.connect(out);
    if (!previewOnly) {
      wind = blow(master);
      setInterval(() => {
        if (!ready()) return;
        play();
        nightTime();
      }, 250);
    }
  }

  const ready = () => sound?.open && !sound.blocked;

  function plop(strength, length) {
    burst({ duration: 0.035, attack: 0.004, type: 'lowpass', from: 1150, to: 450, gain: 0.1 * strength });
    glide({ from: 360, to: 145, length, gain: 0.06 * strength });
  }

  function waterSplash(strength, duration) {
    burst({ duration: duration * 0.6, attack: 0.007, type: 'lowpass', from: 1400, to: 340, gain: 0.48 * strength });
    burst({ duration, attack: 0.012, offset: 0.3, from: 3900, to: 1300, gain: 0.28 * strength });
    for (const [at, pitch, pan] of [[0.18, 490, -0.28], [0.35, 720, 0.34], [0.62, 560, -0.15]]) {
      const when = at * duration;
      burst({ duration: duration * 0.24, attack: 0.006, offset: at, from: pitch * 4, to: pitch * 2, gain: 0.17 * strength, when, pan });
      glide({ from: pitch, to: pitch * 1.32, length: duration * 0.18, gain: 0.07 * strength, when, pan });
    }
  }

  // A critter's `voice` saying `what` (hi, chatter, hello or giggle).
  function call(voice, what, volume = 1, pan = 0, pitch = 1, when = 0) {
    const v = VOICES[voice];
    const { times, lift } = SAYINGS[what];
    for (let i = 0; i < times; i++) {
      const up = pitch * lift * (1 + i * 0.07);
      glide({ ...v, from: v.from * up, to: v.to * up, gain: v.gain * volume, when: when + i * v.gap, pan });
    }
  }

  function setVolume(next) {
    volume = Math.min(1, Math.max(0, next)) || 0;
    if (volume > 0) unhushed = volume;
    if (ctx) {
      master.gain.setTargetAtTime(level(), ctx.currentTime, TURN);
      sound.follow();
    }
    return volume;
  }

  // `volume` is how loud, from 0 to 1, and `pan` places a sound from the left (-1) to the right (1).
  const sounds = {
    call,
    // A hop, softer the smaller it is.
    hop: (size = 1) => bell(PENTATONIC[Math.floor(Math.random() * 5)], { gain: 0.12 * size, decay: 1.2 }),
    ring: () => bell(523.25, { decay: 4 }),
    splash: (volume = 1) => plop(volume, 0.12),
    paddle: () => plop(0.53, 0.075),
    rainbowChime(freq) {
      waterSplash(0.5, 0.26);
      pluck(freq / 2, { when: 0.05, gain: 0.16, decay: 1.4 });
    },
    waterfallWash() {
      waterSplash(0.62, 0.38);
      LULLABY[0].forEach((freq, i) => pluck(freq, { when: 0.1 + i * 0.09, gain: 0.13, decay: 1.25 }));
    },
    finishCheer(volume = 1, pan = 0) {
      [261.63, 392, 440, 523.25].forEach((freq, i) => pluck(freq, { when: i * 0.085, gain: 0.14, decay: 1.6 }));
      call('bunny', 'giggle', volume * 0.8, pan, 0.4, 0.16);
    },
    // Dandelion fluff blowing away: a breath and a twinkle.
    fluff() {
      burst({ duration: 0.7, from: 900, to: 2400, gain: 0.08 });
      pluck(659.25, { gain: 0.04, decay: 1 });
      pluck(880, { when: 0.12, gain: 0.04, decay: 1 });
    },
    // Rain pattering down for `time` seconds, now and then plinking a note.
    rain(time) {
      for (let k = 0; k < time; k++) burst({ duration: 1.8, from: 2600, to: 1800, gain: 0.05, when: k });
      for (let i = 0; i < time * 4; i++) pluck(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)] * 2, { when: Math.random() * time, gain: 0.025, decay: 0.8 });
    },
    // Kicking up a pile of leaves: a crunchy rustle.
    rustle() {
      for (let i = 0; i < 6; i++) burst({ duration: 0.07 + Math.random() * 0.06, from: 3200, to: 1600, gain: 0.12, when: i * 0.05 + Math.random() * 0.03 });
    },
    // The tower answering a ring: a high, glassy tinkle, louder when it's near.
    tinkle: (volume) => [1318.5, 1567.98, 2093].forEach((freq, i) => bell(freq, { when: 0.5 + i * 0.12, gain: 0.12 * volume, decay: 1.2 })),
    // Landing on a mushroom: a springy boing.
    boing() {
      const t0 = ctx.currentTime;
      const osc = new OscillatorNode(ctx);
      slide(osc.frequency, t0, 160, 560, 0.22);
      const wobble = new OscillatorNode(ctx, { frequency: 18 });
      wobble.connect(gainOf(40)).connect(osc.frequency);
      osc.connect(swell(t0, 0.02, 0.45, 0.22)).connect(out);
      for (const o of [osc, wobble]) playFor(o, t0, t0 + 0.5);
    },
    // Stepping onto ice.
    swish: (volume = 1) => burst({ duration: 0.6, from: 1200, to: 4200, gain: 0.12 * volume }),
    pickup: () => [1046.5, 1318.5, 1567.98, 2093].forEach((freq, i) => bell(freq, { when: i * 0.07, gain: 0.14, decay: 1.4 })),
    // A bell friend's own note, `when` seconds from now.
    note: (freq, when = 0, gain = 0.22, pan = 0) => bell(freq, { when, gain, decay: 2.2, pan }),
    // Something booped: a ring or, if it `giggle`s, a giggle, lower for bigger things (`size` 1 and up).
    boop(size = 1, giggle = true) {
      const low = 1 / Math.min(Math.max(size, 1), 3);
      const freq = PENTATONIC[Math.floor(Math.random() * 5)] * low;
      if (!giggle) return bell(freq, { gain: 0.14, decay: 1.4 });
      pluck(freq / 2, { gain: 0.17, decay: 0.95 });
      [390, 350, 310].forEach((from, i) => glide({ from: from * low, to: from * low * 1.27, length: 0.12, when: 0.11 + i * 0.09, gain: 0.09 }));
    },
    // A domino knocking into the next: a woody clack, higher the further along the chain it is.
    knock(step = 0) {
      const from = 520 * 2 ** (Math.min(step, 30) / 20);
      glide({ wave: 'triangle', from, to: from * 0.7, length: 0.06, gain: 0.1 });
      burst({ duration: 0.03, type: 'highpass', from: 3000, to: 2500, gain: 0.04 });
    },
    // A hungry turtle gobbling a berry: a gulp and a happy little chirp.
    gulp() {
      glide({ from: 420, to: 140, length: 0.18, gain: 0.2 });
      glide({ from: 900, to: 1400, length: 0.1, gain: 0.06, when: 0.2 });
    },
    // A flower's note, as the bell runs through.
    flower: (freq, when = 0) => pluck(freq, { when, gain: 0.06, decay: 1.2 }),
    // A stiff page turning: a papery swish and a soft flop as it lands.
    page() {
      burst({ duration: 0.38, from: 1500, to: 3600, gain: 0.13 });
      burst({ duration: 0.09, attack: 0.008, type: 'lowpass', from: 700, to: 260, gain: 0.22, when: 0.4 });
    },
    // A camera taking a photo: the shutter clicking open and clacking shut.
    shutter() {
      burst({ duration: 0.035, attack: 0.003, type: 'highpass', from: 5000, to: 3500, gain: 0.14 });
      burst({ duration: 0.06, attack: 0.004, from: 2200, to: 900, gain: 0.18, when: 0.08 });
      glide({ wave: 'triangle', from: 1500, to: 800, length: 0.05, gain: 0.06, when: 0.08 });
    },
    // A little crowd going hooray and clapping.
    hooray() {
      for (let i = 0; i < 9; i++) {
        const pitch = 300 * 2 ** (((i * 5) % 12) / 12);
        const voice = { wave: 'sawtooth', formant: 850 + (i % 3) * 180, gain: 0.05, pan: (i / 8) * 1.4 - 0.7 };
        const when = Math.random() * 0.12;
        glide({ ...voice, from: pitch, to: pitch * 1.4, length: 0.32, when });
        glide({ ...voice, from: pitch * 1.4, to: pitch * 1.15, length: 0.75, when: when + 0.24 });
      }
      for (let i = 0; i < 26; i++) {
        burst({ duration: 0.05, attack: 0.004, from: 1700, to: 1100, gain: 0.13, when: 0.25 + Math.random() * 1.3, pan: Math.random() * 1.6 - 0.8, offset: Math.random() });
      }
    },
    // Hooves on the ground, `steps` of them, clip-clop.
    hooves(steps = 1) {
      for (let i = 0; i < steps; i++) {
        const from = i % 2 ? 620 : 820;
        glide({ wave: 'triangle', from, to: from * 0.6, length: 0.05, gain: 0.13, when: i * 0.17 });
      }
    },
    // A little horse neighing, lower at a lower `pitch`.
    neigh(pitch = 1) {
      for (let i = 0; i < 7; i++) {
        const from = (980 - i * 75) * pitch;
        glide({ wave: 'sawtooth', from, to: from * 0.84, length: 0.09, formant: 1300, gain: 0.11 - i * 0.01, when: i * 0.075 });
      }
    },
    // A long breath out, sad and falling, or, at a higher `pitch`, a yawn.
    sigh(pitch = 1) {
      glide({ wave: 'triangle', from: 400 * pitch, to: 520 * pitch, length: 0.4, formant: 700, gain: 0.12 });
      glide({ wave: 'triangle', from: 520 * pitch, to: 240 * pitch, length: 0.9, formant: 700, gain: 0.14, when: 0.32 });
    },
    // A sleeper's soft snore, in and out.
    snore() {
      burst({ duration: 0.8, from: 260, to: 420, gain: 0.16 });
      burst({ duration: 0.9, from: 900, to: 420, gain: 0.06, when: 1 });
    },
    fanfare() {
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((freq, i) => bell(freq, { when: i * 0.11, gain: 0.18 }));
      [523.25, 659.25, 783.99].forEach((freq) => bell(freq, { when: 0.8, gain: 0.15, decay: 4 }));
    },
    // The rest are for the soundboard: once through the music, a steady breeze, which goes on till
    // what it gives back is called, and a little of what's heard after dark.
    lullaby(night = false) {
      const state = { beat: 0, tune: 2, night };
      let when = 0;
      while (state.beat < LULLABY_BEATS) when += waltzBeat(state, when, night);
    },
    breeze() {
      const { source, filter, gain } = blow(out);
      filter.frequency.value = 520;
      gain.gain.value = 0.035;
      return () => source.stop();
    },
    nightSounds() {
      for (let i = 0; i < 3; i++) chirp(i, -0.3);
      hoot(0.2, 1, 0.5);
    },
  };
  // While it's silent there's nothing to play.
  for (const [name, play] of Object.entries(sounds)) sounds[name] = (...how) => (ready() ? play(...how) : undefined);

  return {
    ...sounds,
    start() {
      if (ctx) sound.follow();
      else init();
    },
    // Lets the soundboard `play` something by itself, and `stop` it without stopping anything else.
    preview() {
      const channel = gainOf(1);
      channel.connect(master);
      const input = room(channel);
      return {
        // Gives back how many seconds it lasts, unless it goes on till `cleanup` ends it.
        play(something) {
          end = 0;
          const cleanup = playInto(input, something);
          return { cleanup, duration: end ? end - ctx.currentTime : null };
        },
        stop(cleanup) {
          channel.gain.setTargetAtTime(0, ctx.currentTime, 0.012);
          setTimeout(() => {
            cleanup?.();
            channel.disconnect();
          }, 100);
        },
      };
    },
    // How loud the music plays, from 0 (hushed) to 1, fading there over a second or two.
    setMusic(level) {
      if (level === musicLevel) return;
      musicLevel = level;
      if (ctx) music.gain.setTargetAtTime(level, ctx.currentTime, 0.6);
    },
    // Where the bell is: `dark` from 0 by day to 1 at night and `cold` from 0 to 1 deep in winter,
    // at `t` seconds in. The wind gusts and dies down.
    ambience({ dark, cold, t }) {
      Object.assign(mood, { dark, cold });
      if (ctx?.state !== 'running') return;
      const gust = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.083 + 2);
      const now = ctx.currentTime;
      wind.gain.gain.setTargetAtTime((0.015 + cold * 0.025) * (0.4 + gust), now, 0.4);
      wind.filter.frequency.setTargetAtTime(280 + gust * 520 + cold * 250, now, 0.4);
    },
    // Look again at whether it may be heard, after what `playing` or `background` says has changed.
    follow() {
      sound?.follow();
    },
    get volume() {
      return volume;
    },
    // Set how loud it is, and get back the volume it's set to.
    setVolume,
    // Hush, or turn the sound back up to where it was.
    toggleMute() {
      return setVolume(volume > 0 ? 0 : unhushed);
    },
  };
}
