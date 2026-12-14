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
  start: { icon: 'bell', text: 'Wake the bells! Ring!' },
  woke: { icon: 'star', text: 'Ding! Awake!' },
  home: { icon: 'notes', text: 'Home!' },
  won: { icon: 'star', text: 'Everyone is awake!' },
  play: { icon: 'notes', text: 'Tap the bells!' },
  again: { icon: 'sleepy', text: 'Everyone fell asleep again!' },
  prize: { icon: 'rainbow', text: 'Follow the rainbow!' },
  homeSweetHome: { icon: 'home', text: 'Home sweet home!' },
  // How warm a ring says the bell is, for each thing it can listen for.
  warmth: { friend: WARMTH, tower: WARMTH },
};
