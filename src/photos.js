// Photos of Wibblewom, kept exactly as they were taken. Each is copied from the game's picture the
// moment it's drawn and kept as a JPEG, with a little copy for the album, so a photo never changes
// however the game does.

// The longest side of a photo, and of its little copy, in pixels, and how finely each is kept.
const PHOTO = { size: 1600, quality: 0.9 };
const THUMB = { size: 400, quality: 0.8 };
// How many photos the album holds.
export const ALBUM_SIZE = 50;

const DB_NAME = 'bellamys-big-adventure';
const DB_VERSION = 1;
const STORE = 'photos';

// What a photo taken at `takenAt` is called when it's saved or shared.
export function photoName(takenAt) {
  const at = new Date(takenAt);
  const two = (n) => String(n).padStart(2, '0');
  const day = `${at.getFullYear()}-${two(at.getMonth() + 1)}-${two(at.getDate())}`;
  return `bellamy-${day}-${two(at.getHours())}${two(at.getMinutes())}${two(at.getSeconds())}.jpg`;
}

// A copy of `source` no bigger than `size` across or down.
function shrink(source, size) {
  const scale = Math.min(1, size / Math.max(source.width, source.height));
  const copy = document.createElement('canvas');
  copy.width = Math.round(source.width * scale);
  copy.height = Math.round(source.height * scale);
  const pen = copy.getContext('2d');
  pen.imageSmoothingQuality = 'high';
  pen.drawImage(source, 0, 0, copy.width, copy.height);
  return copy;
}

const jpeg = (canvas, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The photo could not be kept'))), 'image/jpeg', quality);
});

// Take a photo of what `canvas` shows. Call it right after a frame's drawn, before the browser
// clears the picture. Resolves to the photo, its little copy, how big it is, and when it was taken.
export function snap(canvas, takenAt = Date.now()) {
  const photo = shrink(canvas, PHOTO.size);
  const thumb = shrink(photo, THUMB.size);
  return Promise.all([jpeg(photo, PHOTO.quality), jpeg(thumb, THUMB.quality)])
    .then(([photoBlob, thumbBlob]) => ({ takenAt, width: photo.width, height: photo.height, photo: photoBlob, thumb: thumbBlob }));
}

const done = (request) => new Promise((resolve, reject) => {
  request.onsuccess = () => resolve(request.result);
  request.onerror = () => reject(request.error);
});

// The photos kept in this browser, oldest first, to `list()`, `add(photo)` and `remove(id)`. Where
// the browser can't keep them, they're `kept` just for this visit.
export async function openPhotos() {
  try {
    const open = indexedDB.open(DB_NAME, DB_VERSION);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: 'id', autoIncrement: true });
    const db = await done(open);
    // Make way for a newer game in another tab that keeps its photos differently.
    db.onversionchange = () => db.close();
    // A change is only kept once it's all been written.
    const change = (how) => new Promise((resolve, reject) => {
      const transaction = db.transaction(STORE, 'readwrite');
      const request = how(transaction.objectStore(STORE));
      transaction.oncomplete = () => resolve(request.result);
      transaction.onabort = transaction.onerror = () => reject(transaction.error ?? request.error);
    });
    return {
      kept: true,
      list: () => done(db.transaction(STORE).objectStore(STORE).getAll()),
      add: (photo) => change((store) => store.add(photo)),
      remove: (id) => change((store) => store.delete(id)),
    };
  } catch {
    const photos = new Map();
    let next = 1;
    return {
      kept: false,
      list: async () => [...photos.values()],
      add: async (photo) => {
        const id = next++;
        photos.set(id, { ...photo, id });
        return id;
      },
      remove: async (id) => photos.delete(id),
    };
  }
}
