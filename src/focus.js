// Getting about the cards with a controller: which button, switch or slider it's on, and which comes
// next each way.

// Which of `boxes`, in reading order, comes after the one at `at`, going `way`. Left and right follow
// that order, up and down go to the nearest of the row before or after, and all go round at the ends,
// so every one can be reached.
export function next(boxes, at, way) {
  const { length } = boxes;
  if (way === 'left' || way === 'right') return (at + (way === 'left' ? -1 : 1) + length) % length;
  const rows = [];
  boxes.forEach((box, i) => {
    const last = boxes[i - 1];
    if (last && box.left >= last.right - 1 && box.top < last.bottom && box.bottom > last.top) rows.at(-1).push(i);
    else rows.push([i]);
  });
  const row = rows[(rows.findIndex((r) => r.includes(at)) + (way === 'up' ? -1 : 1) + rows.length) % rows.length];
  const middle = ({ left, right }) => (left + right) / 2;
  const far = (i) => Math.abs(middle(boxes[i]) - middle(boxes[at]));
  return row.reduce((a, b) => (far(b) < far(a) ? b : a));
}

const shown = (element) => element.checkVisibility({ visibilityProperty: true });
// The card on top of the game, if any: one that's opened, or else the one to start or reload with.
export const cardOnTop = () => document.querySelector('dialog[open]') ?? [...document.querySelectorAll('#recovery, #start')].find(shown) ?? null;

// The start card's links lead to pages that a controller can't come back from.
const CHOICES = 'button, input, a[href]:not(#start a)';
const choices = (card) => [...card.querySelectorAll(CHOICES)].filter(shown);

export function createFocus() {
  // Where it last was on each card, to come back to.
  const last = new WeakMap();
  const sheet = (element) => element.closest('.card');

  function on(element) {
    element.focus({ preventScroll: true });
    (element.closest('.setting') ?? element).scrollIntoView({ block: 'nearest' });
  }

  return {
    // Make sure something on `card` has the focus: where it last was there, or else the first choice.
    keep(card) {
      const all = choices(card);
      let now = document.activeElement;
      if (!all.includes(now)) {
        now = all.find((element) => element === last.get(sheet(element))) ?? all[0];
        if (!now) return;
        on(now);
      }
      last.set(sheet(now), now);
    },
    // Move on `way`, or, on a slider, slide it left or right.
    go(card, way) {
      const now = document.activeElement;
      if (now.type === 'range' && (way === 'left' || way === 'right')) {
        if (way === 'left') now.stepDown();
        else now.stepUp();
        now.dispatchEvent(new Event('input', { bubbles: true }));
        return;
      }
      const all = choices(card);
      on(all[next(all.map((element) => element.getBoundingClientRect()), all.indexOf(now), way)]);
    },
    press: () => document.activeElement.click(),
    // Go back from `card` to wherever it was opened from, if there's anywhere to go.
    back(card) {
      const button = [...card.querySelectorAll('[data-back]')].find(shown);
      if (button) button.click();
      else card.close?.();
    },
  };
}
