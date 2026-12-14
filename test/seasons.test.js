import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { SEASONS, seasonAt, seasonWeights } from '../src/seasons.js';

describe('seasons', () => {
  it('go round the tower from spring to winter, blending where they meet', () => {
    const round = [[0, 0, 1], [1, 0, 0], [0, 0, -1], [-1, 0, 0]].map(([x, y, z]) => new THREE.Vector3(x, 0.5, z).normalize());
    expect(round.map(seasonAt)).toEqual(SEASONS);
    for (const dir of round) {
      const weights = seasonWeights(dir);
      expect(weights.reduce((a, b) => a + b)).toBeCloseTo(1);
      expect(SEASONS[weights.indexOf(Math.max(...weights))]).toBe(seasonAt(dir));
    }
  });
});
