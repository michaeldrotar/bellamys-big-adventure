// Where to measure how much processor, graphics and memory the game uses. Each scene starts on a loaded
// `path`, and its `enter(page)`, given a Playwright page, returns once it's ready to measure. The game's
// dice are fixed, so the friends hide, the critters wander and the prizes float the same way every
// time. Its clock starts at noon on every visit, so it's always daytime.
const PATH = '/play';
const SAVE = 'bellamys-big-adventure:save';

// Load the game again with fixed dice, carrying on from `save` or else fresh, until it's ready to play.
async function open(page, save = null) {
  await page.addInitScript(() => {
    let a = 12345;
    Math.random = () => {
      a = (a + 0x6d2b79f5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  });
  await page.evaluate(([key, state]) => {
    localStorage.clear();
    if (state) localStorage.setItem(key, JSON.stringify({ ...state, at: Date.now() }));
  }, [SAVE, save]);
  await page.reload({ waitUntil: 'load' });
  await page.waitForTimeout(4000);
}

async function play(page) {
  await open(page);
  await page.getByRole('button', { name: 'Play', exact: true }).click();
  // The friends dash off to hide, and the card's gone.
  await page.waitForTimeout(7000);
}

export default {
  // Everyone's gathered in front of the Jingle Tower.
  'Title screen': { path: PATH, enter: (page) => open(page) },
  'Standing still': { path: PATH, enter: play },
  // Round and round in front of the tower, so that there's always more to run to.
  'Running': {
    path: PATH,
    async enter(page) {
      await play(page);
      // The keys are still down when it's measured.
      await page.keyboard.down('ArrowUp');
      await page.keyboard.down('ArrowRight');
      await page.waitForTimeout(1500);
    },
  },
  // The heaviest place: at the bottom of Wibblewom all four seasons are in sight at once.
  'Where the seasons meet': {
    path: PATH,
    async enter(page) {
      await open(page, { version: 1, clock: 90, friends: [], pose: { dir: [0.279, -0.96, -0.034], height: 0 } });
      await page.waitForTimeout(3000);
    },
  },
};
