import { describe, expect, it } from 'vitest';
import { ringHint } from '../src/hunt.js';

describe('ringing to listen', () => {
  it('hears what is near louder, and tells how close it is', () => {
    const near = ringHint(5);
    const far = ringHint(90);
    expect(near.volume).toBeGreaterThan(far.volume);
    expect(near.band).toBeLessThan(far.band);
  });
});
