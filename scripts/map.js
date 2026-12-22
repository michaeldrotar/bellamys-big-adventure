// Puts anything new on Wibblewom's map, src/map.json: any game, landmark or kind of thing that isn't
// on it yet gets a spot where it fits, and everything already on it stays just where it is.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { GAMES } from '../src/games.js';
import { LANDMARKS } from '../src/landmarks.js';
import { buildWorld } from '../src/world.js';

const FILE = new URL('../src/map.json', import.meta.url);
const map = existsSync(FILE) ? JSON.parse(readFileSync(FILE, 'utf8')) : undefined;
const world = buildWorld({ sites: [...GAMES, ...LANDMARKS], map });

// One site or thing to a line, so every change to the map is a change to its own line.
const line = (values) => JSON.stringify(values).replaceAll(',', ', ');
const listed = (entries, show) => entries.map(([name, value]) => `    ${JSON.stringify(name)}: ${show(value)}`).join(',\n');
const rows = (list) => (list.length ? `[\n${list.map((row) => `      ${line(row)}`).join(',\n')}\n    ]` : '[]');
writeFileSync(FILE, ['{', '  "sites": {', listed(Object.entries(world.map.sites), line), '  },', '  "things": {', listed(Object.entries(world.map.things), rows), '  }', '}', ''].join('\n'));
if (world.misfits.length) console.warn(`On the map without the room they need: ${world.misfits.join(', ')}`);
