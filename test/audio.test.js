import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio, hushes } from '../src/audio.js';

// Stands in for any part of the browser's sound, counting the tones started.
let started, refuse;
const part = () => new Proxy(() => {}, {
  get: (_, name) => name === 'start' ? () => started++ : part(),
  set: () => true,
  apply: () => part(),
});

class AudioContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 10;
  destination = part();
  createBuffer = (_, length) => ({ getChannelData: () => new Float32Array(length) });
  async resume() {
    if (refuse) throw new DOMException('Failed to start the audio device', 'InvalidStateError');
    this.state = 'running';
  }
}
for (const name of ['Gain', 'Convolver', 'BufferSource', 'BiquadFilter', 'StereoPanner', 'Oscillator']) {
  AudioContext.prototype[`create${name}`] = part;
}

const settle = () => new Promise((done) => setImmediate(done));

describe('when a phone refuses to play sound', () => {
  let problems;
  const noticed = (reason) => problems.push(reason);
  beforeEach(() => {
    started = 0;
    refuse = true;
    problems = [];
    vi.stubGlobal('AudioContext', AudioContext);
    vi.stubGlobal('window', new EventTarget());
    process.on('unhandledRejection', noticed);
  });
  afterEach(() => {
    process.off('unhandledRejection', noticed);
    vi.unstubAllGlobals();
  });

  it.each([
    ['starting', (audio) => audio.start()],
    ['coming back to the game', async (audio) => {
      refuse = false;
      audio.start();
      await settle();
      refuse = true;
      audio.setAway(false);
    }],
  ])('carries on quietly after %s, then plays from a later tap', async (_, begin) => {
    const audio = createAudio({ previewOnly: true });
    await begin(audio);
    await settle();
    audio.ring();
    expect(problems).toEqual([]);
    expect(started).toBe(0);

    window.dispatchEvent(new Event('pointerup'));
    await settle();
    audio.ring();
    expect(started).toBe(0);

    refuse = false;
    window.dispatchEvent(new Event('pointerup'));
    await settle();
    audio.ring();
    expect(started).toBeGreaterThan(0);
  });
});

describe('while the game is away', () => {
  beforeEach(() => {
    refuse = false;
    vi.stubGlobal('AudioContext', AudioContext);
  });
  afterEach(() => vi.unstubAllGlobals());

  it('plays nothing, then plays again once it is back', () => {
    const audio = createAudio({ previewOnly: true });
    audio.start();
    audio.setAway(true);
    started = 0;
    audio.ring();
    audio.setVolume(0.5);
    audio.ring();
    expect(started).toBe(0);
    audio.setAway(false);
    audio.ring();
    expect(started).toBeGreaterThan(0);
  });
});

describe('hushing with the M key', () => {
  const on = (selector) => ({ closest: (list) => (list.split(', ').includes(selector) ? {} : null) });
  const press = (state) => hushes({ code: 'KeyM', repeat: false, metaKey: false, ctrlKey: false, altKey: false, target: on('button'), ...state });

  it('hushes from anywhere but a text field', () => {
    expect(press({})).toBe(true);
    expect(press({ target: on('textarea') })).toBe(false);
  });

  it('leaves other keys, shortcuts and a key held down alone', () => {
    for (const state of [{ code: 'KeyN' }, { metaKey: true }, { ctrlKey: true }, { altKey: true }, { repeat: true }]) expect(press(state)).toBe(false);
  });
});
