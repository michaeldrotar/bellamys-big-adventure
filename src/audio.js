// Every sound is synthesised with Web Audio: bells, splashes, the wind and the music.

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
// How far ahead the music's beats are set to play, in seconds, so they keep good time.
const LOOKAHEAD = 0.5;
// How loud everything is with the volume all the way up.
const LOUDEST = 0.9;
// How quickly the sound fades away when the game is hidden, and back in when it's seen again, as
// time constants in seconds. It rests once it has faded.
const HIDE_FADE = 0.08;
const SHOW_FADE = 0.4;
const REST_AFTER = HIDE_FADE * 5;
// Critters' calls, and the old oak's grumbles: a little glide in pitch through a `wave`, said
// through a mouth `formant` if they have one, and said more times, higher, the more there is to say.
const VOICES = {
  bunny: { wave: 'sine', from: 1100, to: 1700, length: 0.07, gap: 0.1, gain: 0.1 },
  bird: { wave: 'sine', from: 2800, to: 3900, length: 0.05, gap: 0.08, gain: 0.07 },
  duck: { wave: 'sawtooth', from: 440, to: 330, length: 0.13, gap: 0.18, formant: 1000, gain: 0.12 },
  penguin: { wave: 'square', from: 380, to: 560, length: 0.15, gap: 0.2, formant: 800, gain: 0.08 },
  dinglet: { wave: 'triangle', from: 1320, to: 1480, length: 0.07, gap: 0.09, gain: 0.05 },
  mole: { wave: 'triangle', from: 700, to: 1000, length: 0.08, gap: 0.1, gain: 0.06 },
  oak: { wave: 'sawtooth', from: 210, to: 130, length: 0.3, gap: 0.34, formant: 600, gain: 0.14 },
};
const SAYINGS = { hi: { times: 1, lift: 1 }, chatter: { times: 2, lift: 0.92 }, hello: { times: 2, lift: 1.1 }, giggle: { times: 4, lift: 1.25 } };
const BELL_PARTIALS = [[0.5, 0.45], [1, 1], [1.19, 0.55], [1.5, 0.45], [2, 0.4], [2.5, 0.22], [2.66, 0.2], [3.01, 0.15], [4.1, 0.08]];

export function createAudio() {
  let ctx = null;
  let master;
  let sfx;
  // How loud it is, from 0 (silent) to 1, and how loud it was before it was last hushed.
  let volume = 0.88;
  let unhushed = volume;
  // Whether the game is out of sight, and the wait before the sound rests once it is.
  let hidden = false;
  let resting;
  const level = () => LOUDEST * volume * volume;
  // Fade to how loud it should be, silent while hidden, with a time constant of `seconds`.
  const fade = (seconds) => master.gain.setTargetAtTime(hidden ? 0 : level(), ctx.currentTime, seconds);
  // The music, and how loud it plays: it hushes while the bell friends' song is heard.
  let music;
  let musicLevel = 1;
  let noise;
  let wind;
  // How dark and how wintry it is where the bell is.
  const mood = { dark: 0, cold: 0 };

  // Stereo noise that dies away over `seconds` (or doesn't, with no `fade`).
  function impulse(seconds, fade = 3) {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** fade;
    }
    return buffer;
  }

  // Endless wind: noise through a filter that opens up as it gusts.
  function blow() {
    const source = ctx.createBufferSource();
    source.buffer = impulse(4, 0);
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.Q.value = 0.8;
    const gain = ctx.createGain();
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(master);
    source.start();
    return { filter, gain };
  }

  // A soft pluck, through the reverb.
  function pluck(freq, { when = 0, gain = 0.05, decay = 2.4, out = sfx } = {}) {
    const t0 = ctx.currentTime + when;
    for (const [ratio, amp] of [[1, 1], [2, 0.12], [3.01, 0.04]]) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      const life = decay / Math.sqrt(ratio);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain * amp, t0 + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + life);
      osc.connect(g).connect(out);
      osc.start(t0);
      osc.stop(t0 + life + 0.05);
    }
  }

  // A warm chord that swells in, holds for `length` seconds and fades away.
  function pad(freqs, when, length) {
    const t0 = ctx.currentTime + when;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(0.012, t0 + 1.2);
    g.gain.setValueAtTime(0.012, t0 + length - 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length + 1.2);
    filter.connect(g).connect(music);
    for (const freq of freqs) {
      for (const detune of [-6, 6]) {
        const osc = ctx.createOscillator();
        osc.type = 'triangle';
        osc.frequency.value = freq;
        osc.detune.value = detune;
        osc.connect(filter);
        osc.start(t0);
        osc.stop(t0 + length + 1.3);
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
  let beat = 0;
  let nextBeat = 0;
  let tune = 2;
  let night = false;
  function play() {
    const now = ctx.currentTime;
    if (nextBeat < now) nextBeat = now + 0.05;
    while (nextBeat < now + LOOKAHEAD) {
      const bar = Math.floor(beat / WALTZ.beats);
      const chord = LULLABY[Math.floor(bar / WALTZ.bars) % LULLABY.length];
      const downbeat = beat % WALTZ.beats === 0;
      const newChord = downbeat && bar % WALTZ.bars === 0;
      if (newChord) night = mood.dark > 0.5;
      const pitch = night ? NIGHT_PITCH : 1;
      const length = WALTZ.beat * (night ? NIGHT_SLOW : 1);
      const when = nextBeat - now;
      if (newChord) pad(chord.slice(1).map((f) => f * pitch), when, length * WALTZ.beats * WALTZ.bars);
      if (downbeat) {
        pluck(chord[0] / 2 * pitch, { when, gain: 0.05, decay: 2.6, out: music });
        tune = nearestInChord(tune, chord);
      } else {
        tune = Math.min(PENTATONIC.length - 1, Math.max(0, tune + [-2, -1, -1, 1, 1, 2][Math.floor(Math.random() * 6)]));
      }
      if (downbeat || (bar % 4 !== 3 && Math.random() < 0.6)) pluck(PENTATONIC[tune] * pitch, { when, gain: 0.04, decay: 1.8, out: music });
      nextBeat += length;
      beat++;
    }
  }

  // Crickets and, once in a while, an owl, out in the dark.
  let nextOwl = 0;
  function nightTime() {
    if (mood.dark < 0.5) return;
    const quiet = (mood.dark - 0.5) * 2;
    if (Math.random() < 0.3) {
      for (let i = 0; i < 3; i++) {
        glide({ wave: 'sine', from: 3300, to: 3100, length: 0.04, gain: 0.008 * quiet, when: i * 0.07, pan: Math.random() * 2 - 1 });
      }
    }
    if (ctx.currentTime > nextOwl) {
      nextOwl = ctx.currentTime + 12 + Math.random() * 14;
      const pan = Math.random() * 1.6 - 0.8;
      [0, 0.45, 0.75].forEach((when, i) => glide({ wave: 'sine', from: 400, to: i ? 360 : 380, length: i ? 0.4 : 0.25, gain: 0.04 * quiet, when, pan }));
    }
  }

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = level();
    master.connect(ctx.destination);
    sfx = ctx.createGain();
    const reverb = ctx.createConvolver();
    reverb.buffer = impulse(2.8);
    const wet = ctx.createGain();
    wet.gain.value = 0.35;
    sfx.connect(master);
    sfx.connect(reverb).connect(wet).connect(master);

    noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;

    music = ctx.createGain();
    music.gain.value = musicLevel;
    music.connect(sfx);
    wind = blow();
    setInterval(() => {
      if (!ready()) return;
      play();
      nightTime();
    }, 250);
  }

  // `pan` places it from the left (-1) to the right (1).
  function bell(freq, { when = 0, gain = 0.3, decay = 2.5, pan = 0 } = {}) {
    const t0 = ctx.currentTime + when;
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    panner.connect(sfx);
    for (const [ratio, amp] of BELL_PARTIALS) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      const life = decay / (0.6 + ratio * 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain * amp, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + life);
      osc.connect(g).connect(panner);
      osc.start(t0);
      osc.stop(t0 + life + 0.05);
    }
  }

  // `pan` places it from the left (-1) to the right (1).
  function noiseBurst({ duration, type, from, to, gain, when = 0, pan = 0 }) {
    const t0 = ctx.currentTime + when;
    const src = ctx.createBufferSource();
    src.buffer = noise;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.Q.value = 1.2;
    filter.frequency.setValueAtTime(from, t0);
    filter.frequency.exponentialRampToValueAtTime(to, t0 + duration);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + duration * 0.4);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + duration);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    src.connect(filter).connect(g).connect(panner).connect(sfx);
    src.start(t0);
    src.stop(t0 + duration);
  }

  // A gliding tone, from the left (-1) to the right (1).
  function glide({ wave, from, to, length, formant, gain, when = 0, pan = 0 }) {
    const t0 = ctx.currentTime + when;
    const osc = ctx.createOscillator();
    osc.type = wave;
    osc.frequency.setValueAtTime(from, t0);
    osc.frequency.exponentialRampToValueAtTime(to, t0 + length);
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.0001, t0);
    g.gain.exponentialRampToValueAtTime(gain, t0 + length * 0.2);
    g.gain.exponentialRampToValueAtTime(0.0001, t0 + length);
    const panner = ctx.createStereoPanner();
    panner.pan.value = pan;
    let voice = osc;
    if (formant) {
      voice = ctx.createBiquadFilter();
      voice.type = 'bandpass';
      voice.frequency.value = formant;
      voice.Q.value = 2;
      osc.connect(voice);
    }
    voice.connect(g).connect(panner).connect(sfx);
    osc.start(t0);
    osc.stop(t0 + length + 0.02);
  }

  const ready = () => ctx && volume > 0 && !hidden;

  function setVolume(next) {
    volume = Math.min(1, Math.max(0, next)) || 0;
    if (volume > 0) unhushed = volume;
    if (ctx) fade(0.05);
    return volume;
  }

  return {
    start() {
      if (!ctx) init();
      if (ctx.state === 'suspended') ctx.resume();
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
      if (!ctx) return;
      const gust = 0.5 + 0.5 * Math.sin(t * 0.21) * Math.sin(t * 0.083 + 2);
      const now = ctx.currentTime;
      wind.gain.gain.setTargetAtTime((0.015 + cold * 0.025) * (0.4 + gust), now, 0.4);
      wind.filter.frequency.setTargetAtTime(280 + gust * 520 + cold * 250, now, 0.4);
    },
    // While the game is hidden, everything fades quickly away and rests, then picks up softly again
    // where it left off once the game is seen.
    setHidden(next) {
      hidden = next;
      if (!ctx) return;
      clearTimeout(resting);
      fade(hidden ? HIDE_FADE : SHOW_FADE);
      if (hidden) resting = setTimeout(() => ctx.suspend(), REST_AFTER * 1000);
      else ctx.resume();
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
    // A hop, softer the smaller it is.
    hop(size = 1) {
      if (!ready()) return;
      bell(PENTATONIC[Math.floor(Math.random() * 5)], { gain: 0.12 * size, decay: 1.2 });
    },
    ring() {
      if (!ready()) return;
      bell(523.25, { gain: 0.3, decay: 4 });
    },
    splash(volume = 1) {
      if (!ready()) return;
      noiseBurst({ duration: 0.4, type: 'lowpass', from: 1800, to: 300, gain: 0.3 * volume });
    },
    // Dandelion fluff blowing away: a breath and a twinkle.
    fluff() {
      if (!ready()) return;
      noiseBurst({ duration: 0.7, type: 'bandpass', from: 900, to: 2400, gain: 0.08 });
      pluck(659.25, { gain: 0.04, decay: 1 });
      pluck(880, { when: 0.12, gain: 0.04, decay: 1 });
    },
    // Rain pattering down for `time` seconds, now and then plinking a note.
    rain(time) {
      if (!ready()) return;
      for (let k = 0; k < time; k++) noiseBurst({ duration: 1.8, type: 'bandpass', from: 2600, to: 1800, gain: 0.05, when: k });
      for (let i = 0; i < time * 4; i++) pluck(PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)] * 2, { when: Math.random() * time, gain: 0.025, decay: 0.8 });
    },
    // Kicking up a pile of leaves: a crunchy rustle.
    rustle() {
      if (!ready()) return;
      for (let i = 0; i < 6; i++) {
        noiseBurst({ duration: 0.07 + Math.random() * 0.06, type: 'bandpass', from: 3200, to: 1600, gain: 0.12, when: i * 0.05 + Math.random() * 0.03 });
      }
    },
    // The tower answering a ring: a high, glassy tinkle, louder when it's near.
    tinkle(volume) {
      if (!ready() || volume <= 0) return;
      [1318.5, 1567.98, 2093].forEach((f, i) => bell(f, { when: 0.5 + i * 0.12, gain: 0.12 * volume, decay: 1.2 }));
    },
    // Landing on a mushroom: a springy boing.
    boing() {
      if (!ready()) return;
      const t0 = ctx.currentTime;
      const osc = ctx.createOscillator();
      osc.frequency.setValueAtTime(160, t0);
      osc.frequency.exponentialRampToValueAtTime(560, t0 + 0.22);
      const wobble = ctx.createOscillator();
      wobble.frequency.value = 18;
      const depth = ctx.createGain();
      depth.gain.value = 40;
      wobble.connect(depth).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(0.22, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.45);
      osc.connect(g).connect(sfx);
      for (const o of [osc, wobble]) {
        o.start(t0);
        o.stop(t0 + 0.5);
      }
    },
    // Stepping onto ice: a swish, `volume` loud.
    swish(volume = 1) {
      if (!ready() || volume <= 0) return;
      noiseBurst({ duration: 0.6, type: 'bandpass', from: 1200, to: 4200, gain: 0.12 * volume });
    },
    pickup() {
      if (!ready()) return;
      [1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => bell(f, { when: i * 0.07, gain: 0.14, decay: 1.4 }));
    },
    // A bell friend's own note, `when` seconds from now, from `pan` left or right.
    note(freq, when = 0, gain = 0.22, pan = 0) {
      if (!ready() || gain <= 0) return;
      bell(freq, { when, gain, decay: 2.2, pan });
    },
    // Something booped: a ring and, if it `giggle`s, a giggle, lower for bigger things (`size` 1 and up).
    boop(size = 1, giggle = true) {
      if (!ready()) return;
      const low = 1 / Math.min(Math.max(size, 1), 3);
      bell(PENTATONIC[Math.floor(Math.random() * 5)] * low, { gain: 0.14, decay: 1.4 });
      if (giggle) [1.5, 1.33, 1.2].forEach((step, i) => bell(659.25 * step * low, { when: 0.12 + i * 0.08, gain: 0.05, decay: 0.6 }));
    },
    // A domino knocking into the next: a woody clack, higher the further along the chain it is.
    knock(step = 0) {
      if (!ready()) return;
      const freq = 520 * 2 ** (Math.min(step, 30) / 20);
      glide({ wave: 'triangle', from: freq, to: freq * 0.7, length: 0.06, gain: 0.1 });
      noiseBurst({ duration: 0.03, type: 'highpass', from: 3000, to: 2500, gain: 0.04 });
    },
    // A hungry turtle gobbling a berry: a gulp and a happy little chirp.
    gulp() {
      if (!ready()) return;
      glide({ wave: 'sine', from: 420, to: 140, length: 0.18, gain: 0.2 });
      glide({ wave: 'sine', from: 900, to: 1400, length: 0.1, gain: 0.06, when: 0.2 });
    },
    // A flower's note, as the bell runs through.
    flower(freq) {
      if (!ready()) return;
      pluck(freq, { gain: 0.06, decay: 1.2 });
    },
    // A critter's `voice` saying `what` (hi, chatter, hello or giggle).
    call(voice, what, volume = 1, pan = 0) {
      if (!ready() || volume <= 0) return;
      const v = VOICES[voice];
      const { times, lift } = SAYINGS[what];
      for (let i = 0; i < times; i++) {
        const up = lift * (1 + i * 0.07);
        glide({ ...v, from: v.from * up, to: v.to * up, gain: v.gain * volume, when: i * v.gap, pan });
      }
    },
    fanfare() {
      if (!ready()) return;
      [523.25, 659.25, 783.99, 1046.5, 1318.5, 1567.98].forEach((f, i) => bell(f, { when: i * 0.11, gain: 0.18, decay: 2.5 }));
      [523.25, 659.25, 783.99].forEach((f) => bell(f, { when: 0.8, gain: 0.15, decay: 4 }));
    },
  };
}
