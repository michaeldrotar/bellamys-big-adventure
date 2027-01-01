import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createAudio } from '../src/audio.js';

// Stands in for any part of the browser's sound, counting the tones started.
let started, refuse, focused;
const part = () => new Proxy(class {}, {
  get: (_, name) => name === 'start' ? () => started++ : part(),
  set: () => true,
  apply: () => part(),
  construct: () => part(),
});

class AudioContext {
  state = 'suspended';
  currentTime = 0;
  sampleRate = 10;
  destination = part();
  createGain = part;
  createBuffer = (_, length) => ({ getChannelData: () => new Float32Array(length) });
  async resume() {
    if (refuse) throw new DOMException('Failed to start the audio device', 'InvalidStateError');
    this.state = 'running';
  }
  async suspend() {
    this.state = 'suspended';
  }
}
const settle = () => new Promise((done) => setImmediate(done));

beforeEach(() => {
  started = 0;
  refuse = false;
  focused = true;
  vi.stubGlobal('AudioContext', AudioContext);
  for (const name of ['Gain', 'Convolver', 'AudioBufferSource', 'BiquadFilter', 'StereoPanner', 'Oscillator']) vi.stubGlobal(`${name}Node`, part());
  vi.stubGlobal('window', new EventTarget());
  vi.stubGlobal('document', Object.assign(new EventTarget(), { hidden: false, hasFocus: () => focused }));
});
afterEach(() => vi.unstubAllGlobals());
const focus = (on) => {
  focused = on;
  window.dispatchEvent(new Event(on ? 'focus' : 'blur'));
};

describe('when a phone refuses to play sound', () => {
  let problems;
  const noticed = (reason) => problems.push(reason);
  beforeEach(() => {
    refuse = true;
    problems = [];
    process.on('unhandledRejection', noticed);
  });
  afterEach(() => process.off('unhandledRejection', noticed));

  it.each([
    ['starting', (audio) => audio.start()],
    ['coming back to the game', async (audio) => {
      refuse = false;
      audio.start();
      await settle();
      vi.useFakeTimers({ toFake: ['setTimeout'] });
      focus(false);
      vi.advanceTimersByTime(1000);
      vi.useRealTimers();
      refuse = true;
      focus(true);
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
  const heard = (audio) => {
    started = 0;
    audio.ring();
    return started > 0;
  };

  it('plays nothing, then plays again once it is back', () => {
    let playing = true;
    const audio = createAudio({ previewOnly: true, playing: () => playing });
    audio.start();
    playing = false;
    audio.follow();
    expect(heard(audio)).toBe(false);
    audio.setVolume(0.5);
    expect(heard(audio)).toBe(false);
    playing = true;
    audio.follow();
    expect(heard(audio)).toBe(true);
  });

  it('is silent while another window is in use, as on the homepage, and plays again after', () => {
    const audio = createAudio({ previewOnly: true });
    audio.start();
    focus(false);
    expect(heard(audio)).toBe(false);
    audio.start();
    expect(heard(audio)).toBe(false);
    focus(true);
    expect(heard(audio)).toBe(true);
  });

  it('plays while another window is in use if asked to', () => {
    let background = false;
    const audio = createAudio({ previewOnly: true, background: () => background });
    audio.start();
    focus(false);
    expect(heard(audio)).toBe(false);
    background = true;
    audio.follow();
    expect(heard(audio)).toBe(true);
  });
});

it('hushes at once, and turns back up to where it was', () => {
  const audio = createAudio({ previewOnly: true });
  audio.start();
  audio.setVolume(0.4);
  expect(audio.toggleMute()).toBe(0);
  audio.ring();
  expect(started).toBe(0);
  expect(audio.toggleMute()).toBe(0.4);
  audio.ring();
  expect(started).toBeGreaterThan(0);
});
