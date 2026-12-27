// What the game says, with a picture first and a few words.
// Each `icon` is one of the pictures drawn in index.html.

export const SAY = {
  start: { icon: 'bell', text: 'Ring to find your friends!' },
  found: { icon: 'star', text: 'Ding! Found you!' },
  allFound: { icon: 'rainbow', text: 'Found everyone! Follow the light home!' },
  home: { icon: 'notes', text: 'Home!' },
  notYet: { icon: 'seek', text: 'Find them all first!' },
  won: { icon: 'star', text: 'Yay! Everyone is home!' },
  play: { icon: 'notes', text: "Slide across the bells! They'll sing it back!" },
  seek: { icon: 'seek', text: 'Hide and seek! Find them!' },
  // Shown with the bell in the colour of the friend whose light it is.
  light: { icon: 'bell', text: 'Follow the light to me!' },
};
