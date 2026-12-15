// What the game says. Little ringers can't read yet, so it's a picture first and only a word or two.
// Each `icon` is one of the pictures drawn in index.html.

// Hot and cold, from right here to far away.
const WARMTH = [
  { icon: 'hot', text: 'Hot hot hot!' },
  { icon: 'warm', text: 'Warm!' },
  { icon: 'cool', text: 'Cool…' },
  { icon: 'cold', text: 'Cold!' },
];

export const SAY = {
  start: { icon: 'bell', text: 'Find the bells! Ring!' },
  found: { icon: 'star', text: 'Ding! Found you!' },
  home: { icon: 'notes', text: 'Home!' },
  notYet: { icon: 'seek', text: 'Find them all first!' },
  won: { icon: 'star', text: 'Yay! Everyone is home!' },
  play: { icon: 'notes', text: 'Tap the bells!' },
  seek: { icon: 'seek', text: 'Hide and seek! Find them!' },
  prize: { icon: 'rainbow', text: 'Follow the rainbow!' },
  // How warm a ring says the bell is, for each thing it can listen for.
  warmth: { friend: WARMTH, tower: WARMTH },
};
