// The game used to live at playbellamy.com. Browsers keep saves per address, so the old address
// sends them along in the link, and they are put in place here before the game reads them.
const OLD = 'https://www.playbellamy.com';
const HEAD = '#moved=';
const PREFIX = 'bellamys-big-adventure:';
const DONE = `${PREFIX}moved`;

// Only the old address may send saves: anybody could write a link.
export function sent(hash, referrer) {
  if (!hash.startsWith(HEAD) || !referrer.startsWith(`${OLD}/`)) return null;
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

if (typeof location !== 'undefined' && location.hash?.startsWith(HEAD)) {
  const saves = sent(location.hash, document.referrer);
  history.replaceState(null, '', location.pathname + location.search);
  try {
    if (saves) settle(saves, localStorage);
  } catch {
    // Play also works when storage is unavailable.
  }
}
