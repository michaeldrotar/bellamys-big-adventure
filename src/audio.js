// Every sound is synthesised with Web Audio: bells, splashes, snores and the music.

const PENTATONIC = [523.25, 587.33, 659.25, 783.99, 880, 1046.5, 1174.66, 1318.5];
// Critters' calls: a little glide in pitch through a `wave`, said through a mouth `formant` if
// they have one, and said more times, higher, the more there is to say.
const VOICES = {
  bunny: { wave: 'sine', from: 1100, to: 1700, length: 0.07, gap: 0.1, gain: 0.1 },
  bird: { wave: 'sine', from: 2800, to: 3900, length: 0.05, gap: 0.08, gain: 0.07 },
  duck: { wave: 'sawtooth', from: 440, to: 330, length: 0.13, gap: 0.18, formant: 1000, gain: 0.12 },
  penguin: { wave: 'square', from: 380, to: 560, length: 0.15, gap: 0.2, formant: 800, gain: 0.08 },
};
const SAYINGS = { hi: { times: 1, lift: 1 }, hello: { times: 2, lift: 1.1 }, giggle: { times: 4, lift: 1.25 } };
const BELL_PARTIALS = [[0.5, 0.45], [1, 1], [1.19, 0.55], [1.5, 0.45], [2, 0.4], [2.5, 0.22], [2.66, 0.2], [3.01, 0.15], [4.1, 0.08]];

export function createAudio() {
  let ctx = null;
  let master;
  let sfx;
  let muted = false;
  // Whether the music box plays: it hushes while the bell friends sing.
  let musicBox = true;
  let noise;

  function impulse(seconds) {
    const length = ctx.sampleRate * seconds;
    const buffer = ctx.createBuffer(2, length, ctx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const data = buffer.getChannelData(ch);
      for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length) ** 3;
    }
    return buffer;
  }

  function pad(freqs, type, cutoff, level) {
    const out = ctx.createGain();
    out.gain.value = 0;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    filter.connect(out);
    for (const f of freqs) {
      const osc = ctx.createOscillator();
      osc.type = type;
      osc.frequency.value = f;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.1 + Math.random() * 0.2;
      const depth = ctx.createGain();
      depth.gain.value = f * 0.004;
      lfo.connect(depth).connect(osc.frequency);
      const g = ctx.createGain();
      g.gain.value = level / freqs.length;
      osc.connect(g).connect(filter);
      osc.start();
      lfo.start();
    }
    out.connect(master);
    return out;
  }

  function init() {
    ctx = new AudioContext();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.7;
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

    pad([261.63, 329.63, 392, 493.88], 'triangle', 1400, 0.12).gain.value = 1;

    // A music box.
    const note = () => PENTATONIC[Math.floor(Math.random() * PENTATONIC.length)];
    setInterval(() => {
      if (!ctx || muted || !musicBox) return;
      if (Math.random() < 0.55) bell(note() * 2, { gain: 0.035, decay: 1.6 });
    }, 380);
  }

  function bell(freq, { when = 0, gain = 0.3, decay = 2.5 } = {}) {
    const t0 = ctx.currentTime + when;
    for (const [ratio, amp] of BELL_PARTIALS) {
      const osc = ctx.createOscillator();
      osc.frequency.value = freq * ratio;
      const g = ctx.createGain();
      const life = decay / (0.6 + ratio * 0.4);
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(gain * amp, t0 + 0.006);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + life);
      osc.connect(g).connect(sfx);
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

  const ready = () => ctx && !muted;

  return {
    start() {
      if (!ctx) init();
      if (ctx.state === 'suspended') ctx.resume();
    },
    setMusicBox(on) {
      musicBox = on;
    },
    toggleMute() {
      muted = !muted;
      if (ctx) master.gain.setTargetAtTime(muted ? 0 : 0.7, ctx.currentTime, 0.05);
      return muted;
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
    splash() {
      if (!ready()) return;
      noiseBurst({ duration: 0.4, type: 'lowpass', from: 1800, to: 300, gain: 0.3 });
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
    // Stepping onto ice: a swish.
    swish() {
      if (!ready()) return;
      noiseBurst({ duration: 0.6, type: 'bandpass', from: 1200, to: 4200, gain: 0.12 });
    },
    pickup() {
      if (!ready()) return;
      [1046.5, 1318.5, 1567.98, 2093].forEach((f, i) => bell(f, { when: i * 0.07, gain: 0.14, decay: 1.4 }));
    },
    // A doorbell, going in or out of a home.
    door() {
      if (!ready()) return;
      bell(784, { gain: 0.18, decay: 1.2 });
      bell(622.25, { when: 0.3, gain: 0.18, decay: 1.6 });
    },
    // A bell friend's own note, `when` seconds from now.
    note(freq, when = 0, gain = 0.22) {
      if (!ready()) return;
      bell(freq, { when, gain, decay: 2.2 });
    },
    // A sleeping bell friend, breathing in and snoring out, from `pan` left or right.
    snore(volume, pan = 0) {
      if (!ready() || volume <= 0) return;
      noiseBurst({ duration: 0.9, type: 'bandpass', from: 380, to: 820, gain: 0.12 * volume, pan });
      noiseBurst({ duration: 1.1, type: 'lowpass', from: 700, to: 180, gain: 0.22 * volume, when: 1, pan });
    },
    // A critter's `voice` saying `what` (hi, hello or giggle).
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
