// What the game says, with a picture first and a few words.
// Each `icon` is one of the pictures drawn in play.html, and each `face` one of the portraits.
// Friends are always shown by their own faces, since nearly everything on Wibblewom is a bell.

export const SAY = {
  seek: (friends) => ({ faces: friends, text: 'Hide and seek! Look out for these friends!' }),
  start: { icon: 'bell', text: 'Ring! A friend will answer!' },
  // Said by the friend whose light it is.
  light: (friend) => ({ faces: [friend], text: `Look for my ${friend.shade} light in the sky!` }),
  golden: { face: 'gold', text: 'Golden bells help you find friends!' },
  found: (friends) => ({ faces: friends, text: 'Ding! Found you!' }),
  notYet: (friends) => ({ faces: friends, text: 'Still hiding!' }),
  allFound: { face: 'tower', text: "Everyone's found! Take them home!" },
  home: { icon: 'notes', text: 'Home!' },
  won: { icon: 'star', text: 'Yay! Everyone is home!' },
  play: { icon: 'notes', text: "Slide across the bells! They'll sing it back!" },
};
