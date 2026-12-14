import { describe, expect, it } from 'vitest';
import { NOTES } from '../src/choir.js';
import { SONG_BEATS, notesBetween, roundBeats } from '../src/song.js';

describe('the song', () => {
  it('is sung by the bell friends, all seven of them', () => {
    const names = new Set(notesBetween(0, SONG_BEATS).map((note) => note.name));
    expect([...names].sort()).toEqual(NOTES.map((note) => note.name).sort());
  });

  it('starts over once it ends, with every note due once and in time', () => {
    const once = notesBetween(0, SONG_BEATS);
    expect(notesBetween(SONG_BEATS - 0.5, SONG_BEATS + 0.5)).toEqual([{ name: 'C', at: SONG_BEATS, voice: 0 }]);
    expect(notesBetween(0, SONG_BEATS * 2)).toHaveLength(once.length * 2);
    expect(once.map((note) => note.at)).toEqual([...once.map((note) => note.at)].sort((a, b) => a - b));
  });

  it('can be sung once as a round, each voice coming in after the last', () => {
    const round = notesBetween(0, Infinity, 4);
    const once = notesBetween(0, SONG_BEATS);
    expect(round).toHaveLength(once.length * 4);
    expect([0, 1, 2, 3].map((voice) => round.find((note) => note.voice === voice).at)).toEqual([0, 8, 16, 24]);
    expect(round.at(-1).at).toBeLessThan(roundBeats(4));
    expect(notesBetween(roundBeats(4), Infinity, 4)).toEqual([]);
  });
});
