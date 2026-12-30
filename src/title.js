import { NOTES } from './song.js';

// Write `text` in `title`, each letter in one of the friends' colors, as title.css draws them.
export function colorTitle(title, text) {
  let letters = 0;
  title.replaceChildren(...text.split(' ').flatMap((word) => {
    const span = document.createElement('span');
    for (const letter of word) {
      const b = document.createElement('b');
      b.textContent = letter;
      b.style.setProperty('--note', `#${NOTES[letters % NOTES.length].color.toString(16)}`);
      b.style.setProperty('--place', letters++);
      span.append(b);
    }
    return [span, ' '];
  }));
}
