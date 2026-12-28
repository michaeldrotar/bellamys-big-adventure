import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../src/audio.js';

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
      audio.setHidden(false);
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
