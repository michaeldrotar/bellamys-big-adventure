import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';
import { parseAst } from 'vite';
import { PARTS } from '../scripts/film.js';

it('still has everything that the demo video is recorded with', () => {
  const { body } = parseAst(readFileSync(new URL('../src/main.js', import.meta.url), 'utf8'));
  const names = body.map((part) => part.declaration ?? part)
    .flatMap((part) => (part.declarations ?? [part]).map(({ id }) => id?.name));
  expect(PARTS.filter((name) => !names.includes(name))).toEqual([]);
});
