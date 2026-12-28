// The game used to live at playbellamy.com. Browsers keep saves per address, so the old address
// sends them along in the link, and they are put in place here before the game reads them. Older
// links open the homepage, which puts them in place too, then goes on to the game.
const OLD = 'https://www.playbellamy.com';
const HEAD = '#moved=';
const PREFIX = 'bellamys-big-adventure:';
const DONE = `${PREFIX}moved`;

// Anybody could write a link, so when a browser hides where it came from, `trust` asks the player.
export function sent(hash, referrer, trust) {
  if (!hash.startsWith(HEAD) || !(referrer ? referrer.startsWith(`${OLD}/`) : trust())) return null;
  try {
    const bytes = Uint8Array.from(atob(hash.slice(HEAD.length)), (c) => c.charCodeAt(0));
    const saves = Object.entries(JSON.parse(new TextDecoder().decode(bytes)));
    return Object.fromEntries(saves.filter(([key, value]) => key.startsWith(PREFIX) && typeof value === 'string'));
  } catch {
    return null;
  }
}

// An adventure lasts an afternoon, so one already begun here is kept without asking.
export function settle(saves, storage) {
  if (storage.getItem(DONE)) return;
  for (const [key, value] of Object.entries(saves)) {
    if (storage.getItem(key) === null) storage.setItem(key, value);
  }
  storage.setItem(DONE, '1');
}

// Whether this page was opened by a link from the old address.
export const arriving = typeof location !== 'undefined' && Boolean(location.hash?.startsWith(HEAD));

if (arriving) {
  const { hash } = location;
  history.replaceState(null, '', location.pathname + location.search);
  try {
    const saves = sent(hash, document.referrer, () => !localStorage.getItem(DONE) && confirm('Bring your adventure here from playbellamy.com?'));
    if (saves) settle(saves, localStorage);
  } catch {
    // Play also works when storage is unavailable.
  }
}
