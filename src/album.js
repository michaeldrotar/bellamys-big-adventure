import { ALBUM_SIZE, openPhotos, photoName, snap } from './photos.js';

const $ = (id) => document.getElementById(id);

// The album's button hops as a new photo goes in.
const POP = [{ transform: 'scale(1)' }, { transform: 'scale(1.35)' }, { transform: 'scale(1)' }];
// How the photo just taken shows, as a Polaroid that comes out as the flash fades, how long it's
// there to see, in milliseconds, and how long it takes to fly into the album. It sits tilted, as
// the page lays it out.
const FLASH = 600;
const SHOWN = 1100;
const FLIGHT = 650;
const TILT = 'rotate(-4deg)';
const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// A camera to take photos of Wibblewom, and an album of them to look back at, share, save or let
// go of. `say(text)` tells the player when a photo can't be kept, and `taken()` hears about every
// photo that is.
export function createAlbum({ canvas, audio, say, taken = () => {} }) {
  const dialog = $('album');
  const button = $('album-btn');
  const views = { list: $('album-list'), photo: $('album-view'), remove: $('album-remove') };
  const big = $('album-photo');
  const save = $('album-save');
  const share = $('album-share');
  const gentle = matchMedia('(prefers-reduced-motion: reduce)');
  const store = openPhotos();
  // Every photo, newest first.
  let photos = [];
  // The photo being looked at.
  let showing = null;
  // Whether a photo's been asked for, and whether one's still being kept.
  let wanted = false;
  let busy = false;
  // Whether the browser's been asked to look after the photos.
  let askedToKeep = false;

  // Each picture's address, made once and let go of with the photo.
  const addresses = new Map();
  function address(picture) {
    if (!addresses.has(picture)) addresses.set(picture, URL.createObjectURL(picture));
    return addresses.get(picture);
  }
  function forget(photo) {
    for (const picture of [photo.photo, photo.thumb]) {
      URL.revokeObjectURL(addresses.get(picture));
      addresses.delete(picture);
    }
  }
  const described = ({ takenAt }) => `Photo from ${new Date(takenAt).toLocaleString()}`;
  const fileOf = (photo) => new File([photo.photo], photoName(photo.takenAt), { type: photo.photo.type });

  function show(view) {
    for (const [name, card] of Object.entries(views)) card.hidden = name !== view;
  }

  function fill() {
    button.hidden = photos.length === 0;
    $('album-empty').hidden = photos.length > 0;
    $('album-grid').replaceChildren(...photos.map((photo) => {
      const pick = document.createElement('button');
      pick.type = 'button';
      pick.className = 'album-thumb';
      const thumb = new Image();
      thumb.src = address(photo.thumb);
      thumb.alt = described(photo);
      pick.append(thumb);
      pick.addEventListener('click', () => look(photo));
      return pick;
    }));
  }

  // Show `photo` big, as a picture the browser can copy and save like any other.
  function look(photo) {
    showing = photo;
    Object.assign(big, { src: address(photo.photo), alt: described(photo), width: photo.width, height: photo.height });
    Object.assign(save, { href: big.src, download: photoName(photo.takenAt) });
    share.hidden = !navigator.canShare?.({ files: [fileOf(photo)] });
    show('photo');
  }

  share.addEventListener('click', () => navigator.share({ files: [fileOf(showing)] }).catch(() => {}));
  $('album-back').addEventListener('click', () => show('list'));
  $('album-bin').addEventListener('click', () => {
    $('album-remove-photo').src = address(showing.thumb);
    show('remove');
  });
  $('album-keep').addEventListener('click', () => show('photo'));
  $('album-forget').addEventListener('click', () => {
    const photo = showing;
    store.then((kept) => kept.remove(photo.id)).then(() => {
      photos = photos.filter((kept) => kept !== photo);
      forget(photo);
      fill();
      show('list');
    }).catch(() => show('photo'));
  });

  store.then((kept) => kept.list()).then((list) => {
    photos = list.reverse();
    fill();
  }).catch(() => {});

  // Ask the browser not to clear the photos away when it's short of room.
  function keepSafe() {
    if (askedToKeep) return;
    askedToKeep = true;
    navigator.storage?.persisted?.().then((safe) => safe || navigator.storage.persist()).catch(() => {});
  }

  // The photo just taken comes out as a Polaroid as the flash fades, and then flies into the album.
  async function develop(photo) {
    const print = $('polaroid');
    const picture = print.querySelector('img');
    Object.assign(picture, { src: address(photo.photo), width: photo.width, height: photo.height });
    await picture.decode().catch(() => {});
    print.hidden = false;
    const card = print.firstElementChild;
    card.animate([{ opacity: 0, transform: gentle.matches ? TILT : 'scale(1.15) rotate(0deg)' }, { opacity: 1, transform: TILT }], { duration: 350, easing: 'ease-out' });
    picture.animate([{ filter: 'brightness(1.5) saturate(0.4)' }, { filter: 'none' }], { duration: 500, easing: 'ease-out' });
    await wait(SHOWN);
    const from = card.getBoundingClientRect();
    const to = button.getBoundingClientRect();
    if (gentle.matches || !to.width) {
      await card.animate([{ opacity: 1 }, { opacity: 0 }], { duration: 300 }).finished;
    } else {
      const flown = `translate(${to.x + to.width / 2 - (from.x + from.width / 2)}px, ${to.y + to.height / 2 - (from.y + from.height / 2)}px)`;
      const shrunk = to.height / card.offsetHeight;
      await card.animate([
        { transform: TILT, easing: 'cubic-bezier(0.45, 0, 0.7, 0.35)' },
        { transform: `${flown} scale(${shrunk}) rotate(-14deg)`, opacity: 1, offset: 0.88 },
        { transform: `${flown} scale(${shrunk * 0.7}) rotate(-14deg)`, opacity: 0 },
      ], { duration: FLIGHT }).finished;
    }
    print.hidden = true;
  }

  async function keep() {
    busy = true;
    $('flash').animate([{ opacity: gentle.matches ? 0.3 : 0.95 }, { opacity: 0 }], { duration: FLASH, easing: 'ease-out' });
    audio.shutter();
    // The picture's copied straight away, while it's still there to copy.
    const taking = snap(canvas);
    let photo;
    let kept;
    try {
      kept = await store;
      photo = await taking;
      photo.id = await kept.add(photo);
    } catch {
      say("There's no room to keep any more photos.");
      busy = false;
      return;
    }
    // The album's button turns up for the first photo once it's flown in.
    if (button.hidden) button.style.visibility = 'hidden';
    photos.unshift(photo);
    fill();
    taken();
    if (kept.kept) keepSafe();
    await develop(photo).catch(() => {});
    button.style.visibility = '';
    button.animate(POP, { duration: 400, easing: 'ease-out' });
    busy = false;
  }

  return {
    // Whether there's room for a photo, and the last one's in the album: when it's full, it says so.
    ready() {
      if (busy || wanted) return false;
      if (photos.length < ALBUM_SIZE) return true;
      say("The album's full! Let a photo go to make room.");
      return false;
    },
    // Take a photo as soon as the next frame's drawn.
    snap() {
      wanted = true;
    },
    // Whether a photo's waiting for the next frame.
    get waiting() {
      return wanted;
    },
    // Each frame's just been drawn: take the photo if one's been asked for.
    drawn() {
      if (!wanted) return;
      wanted = false;
      if (!busy) keep();
    },
    open() {
      show('list');
      dialog.showModal();
    },
  };
}
