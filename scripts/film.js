// What the recording needs from inside the game: these names in src/main.js.
export const PARTS = ['canvas', 'picture', 'player', 'view', 'world', 'touch', 'friends', 'prizes', 'ride', 'saddle', 'bell', 'beam', 'ring', 'start', 'placeBell'];

// src/main.js, given as `code`, handing them to `window.film` once it's ready to play.
export const opened = (code) => `${code}\nwindow.film({ ${PARTS.join(', ')} });\n`;
