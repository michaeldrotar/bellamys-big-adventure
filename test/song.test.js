import { describe, expect, it } from 'vitest';
import { NOTES } from '../src/choir.js';
import { SONG_BEATS, notesBetween, roundBeats } from '../src/song.js';

describe('the song', () => {
  it('is sung by the bell friends, all seven of them', () => {
    const names = new Set(notesBetween(0, SONG_BEATS, 1).map((note) => note.name));
    expect([...names].sort()).toEqual(NOTES.map((note) => note.name).sort());
  });

  it('is sung once as a round, each voice coming in after the last, every note in time', () => {
    const round = notesBetween(0, Infinity, 4);
    const once = notesBetween(0, SONG_BEATS, 1);
    expect(round).toHaveLength(once.length * 4);
    expect([0, 1, 2, 3].map((voice) => round.find((note) => note.voice === voice).at)).toEqual([0, 8, 16, 24]);
    expect(round.at(-1).at).toBeLessThan(roundBeats(4));
    expect(round.map((note) => note.at)).toEqual([...round.map((note) => note.at)].sort((a, b) => a - b));
    expect(notesBetween(roundBeats(4), Infinity, 4)).toEqual([]);
  });
});
