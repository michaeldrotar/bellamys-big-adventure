const $ = (id) => document.getElementById(id);

const css = (color) => `#${color.toString(16).padStart(6, '0')}`;

// How far above or below the little bells a finger can stray and still play them.
const STRAY = 48;
// Which of the little bells, side by side in `boxes`, a finger at `x`, `y` plays: the nearest one
// across, or -1 once it strays too far from them all.
export function bellUnder(x, y, boxes) {
  const missed = (box) => Math.max(box.left - x, x - box.right, 0);
  const nearest = boxes.reduce((best, box, i) => (missed(box) < missed(boxes[best]) ? i : best), 0);
  const box = boxes[nearest];
  return missed(box) > STRAY || y < box.top - STRAY || y > box.bottom + STRAY ? -1 : nearest;
}

// The bells a finger rings sliding from bell `from` to bell `to`, in order, with none skipped however
// fast it goes. Coming from none, it rings just the one it's on.
export function slide(from, to) {
  if (to < 0 || from === to) return [];
  if (from < 0) return [to];
  const way = Math.sign(to - from);
  return Array.from({ length: Math.abs(to - from) }, (_, i) => from + way * (i + 1));
}

// How a little bell at the top swings from its loop as it rings.
const SWING = [{ transform: 'none' }, { transform: 'rotate(-28deg) scale(1.2)' }, { transform: 'rotate(20deg) scale(1.2)' }, { transform: 'none' }];

// Show one of the pictures drawn in play.html in an <svg>'s <use>.
function setIcon(svg, icon) {
  svg.querySelector('use').setAttribute('href', `#i-${icon}`);
}

// Where Bellamy is on the map, and the last thing tapped, each on its own line.
export function createMapLabel() {
  const label = $('map');
  label.hidden = false;
  const lines = { here: '', tapped: '' };
  const show = (line, text) => {
    if (lines[line] === text) return;
    lines[line] = text;
    label.textContent = `${lines.here}\n${lines.tapped}`.trim();
  };
  return { here: (text) => show('here', text), tapped: (text) => show('tapped', text) };
}

export function createFpsCounter() {
  const label = $('fps');
  label.hidden = false;
  let since;
  let frames = 0;

  document.addEventListener('visibilitychange', () => {
    since = undefined;
    frames = 0;
  });

  return (now) => {
    if (document.hidden) return;
    if (since === undefined) {
      since = now;
      return;
    }

    frames += 1;
    const duration = now - since;
    if (duration < 1000) return;

    label.textContent = `${Math.round(frames * 1000 / duration)} FPS`;
    since = now;
    frames = 0;
  };
}

export function createHud() {
  const toastEl = $('toast');
  const toastBadge = toastEl.querySelector('.badge');
  const toastText = toastEl.querySelector('.text');
  // One's always on show, and one's with the settings.
  const sliders = [$('volume'), $('loudness')];
  let toastTimer = 0;
  // Image URLs of the portraits, by name.
  let portraits = {};
  // A friend's face, or a bell in its colour if there's no portrait of it.
  const face = ({ name, color }) => (portraits[name]
    ? `<img class="i" src="${portraits[name]}" alt="">`
    : `<svg class="i" style="--bell: ${css(color)}"><use href="#i-bell" /></svg>`);

  return {
    // Each bell friend's face: pale while it hides, brighter while it
    // follows the bell, and full once it's home, when it grows into a big key that rings it, with
    // the number key that rings it too. The one whose light is showing the way, if any, is `calling`.
    setChoir(friends, calling = null) {
      const choir = $('choir');
      if (choir.children.length !== friends.length) {
        choir.innerHTML = friends.map((friend, i) => `<button style="--note: ${css(friend.color)}; --place: ${i}" aria-label="Ring ${friend.name}">${face(friend)}<kbd>${i + 1}</kbd></button>`).join('');
      }
      friends.forEach((friend, i) => {
        const bell = choir.children[i];
        const look = friend === calling ? `${friend.state} calling` : friend.state;
        if (bell.className === look) return;
        bell.className = look;
        bell.disabled = friend.state !== 'home';
      });
    },
    // Invite little ringers to play the bells at the top: they hop one after another, with a hand
    // sliding across to show how if it's `showHow`.
    inviteChoir(invite, showHow) {
      $('choir').classList.toggle('inviting', invite);
      $('choir-hand').toggleAttribute('hidden', !(invite && showHow));
    },
    // Hear about a little bell at the top being pressed, by its place in the choir. Like a piano
    // key, it rings the moment it's pressed, a finger on each rings them together, and a finger
    // sliding across rings each one it comes to.
    onChoir(handler) {
      const choir = $('choir');
      // The bell each finger's on.
      const fingers = new Map();
      const showHeld = () => [...choir.children].forEach((bell, i) => bell.toggleAttribute('data-held', [...fingers.values()].includes(i)));
      const play = (event) => {
        const bells = [...choir.children];
        const to = bellUnder(event.clientX, event.clientY, bells.map((bell) => bell.getBoundingClientRect()));
        slide(fingers.get(event.pointerId) ?? -1, to).forEach(handler);
        fingers.set(event.pointerId, to);
        showHeld();
      };
      choir.addEventListener('pointerdown', (event) => {
        if (event.button !== 0 || !choir.querySelector('.home')) return;
        event.preventDefault();
        choir.setPointerCapture(event.pointerId);
        play(event);
      });
      choir.addEventListener('pointermove', (event) => fingers.has(event.pointerId) && play(event));
      const letGo = (event) => {
        if (fingers.delete(event.pointerId)) showHeld();
      };
      for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) choir.addEventListener(type, letGo);
    },
    // Swing the little bell at the top at place `i` as its friend rings.
    ringChoir(i) {
      $('choir').children[i].querySelector('.i').animate(SWING, { duration: 450, easing: 'ease-out' });
    },
    // Show the little bell at the top at place `i` as the one a controller's on, or none for -1.
    pickBell(i) {
      [...$('choir').children].forEach((bell, k) => bell.toggleAttribute('data-picked', k === i));
    },
    // Fill in every picture of a character on the page. Resolves once they're all ready to show.
    showPortraits(pictures) {
      portraits = pictures;
      const showing = [];
      for (const img of document.querySelectorAll('img[data-portrait]')) {
        if (!pictures[img.dataset.portrait]) continue;
        img.src = pictures[img.dataset.portrait];
        showing.push(img.decode().catch(() => {}));
      }
      return Promise.all(showing);
    },
    // Make the button to press next bounce, or none.
    nudge(id) {
      for (const button of document.querySelectorAll('.buttons .nudge')) button.classList.remove('nudge');
      if (id) $(id).classList.add('nudge');
    },
    // Say something with a picture: an `icon`, the portrait named `face`, or the `faces` of some
    // friends.
    toast({ icon = 'bell', face: named, faces = [], text }, seconds = 3) {
      const pictures = named ? (portraits[named] ? `<img class="i" src="${portraits[named]}" alt="">` : '') : faces.map(face).join('');
      toastBadge.innerHTML = pictures || `<svg class="i"><use href="#i-${icon}" /></svg>`;
      toastEl.classList.toggle('crowd', faces.length > 1);
      toastText.textContent = text;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('show'), seconds * 1000);
    },
    // Show how loud it is, from 0 to 1, on the sliders, the speaker and the switch.
    setVolume(volume) {
      for (const slider of sliders) {
        slider.value = volume;
        slider.style.setProperty('--fill', `${volume * 100}%`);
      }
      $('sound-on').checked = volume > 0;
      setIcon($('mute-btn'), volume === 0 ? 'hush' : volume < 0.5 ? 'quiet' : 'sound');
    },
    // Hear about a slider being moved, then let go of the one that's always there so the keys play the
    // game again.
    onVolume(handler) {
      for (const slider of sliders) slider.addEventListener('input', () => handler(Number(slider.value)));
      sliders[0].addEventListener('change', () => sliders[0].blur());
    },
    onButton(id, handler) {
      $(id).addEventListener('click', (event) => {
        event.currentTarget.blur();
        handler();
      });
    },
    // A button for a game of hide and seek, once everyone's home.
    showSeek(show) {
      $('seek-btn').hidden = !show;
    },
    // A button to read the pop-up book, while Bellamy's near it.
    showRead(show) {
      // Setting it every frame, even to what it is, would lay the page out again.
      if ($('read-btn').hidden === show) $('read-btn').hidden = !show;
    },
    // A button to take the whole screen, or give it back once it's taken.
    showFullScreen(show, full) {
      const button = $('fullscreen-btn');
      button.hidden = !show;
      button.setAttribute('aria-label', full ? 'Leave full screen' : 'Full screen');
      setIcon(button, full ? 'exit-fullscreen' : 'fullscreen');
    },
    hideStart() {
      $('start').hidden = true;
    },
    showContinue(count) {
      const start = $('start');
      start.querySelector('.say').textContent = `${count} ${count === 1 ? 'friend' : 'friends'} found`;
      start.querySelector('.story').hidden = true;
      start.querySelector('.todo').hidden = true;
      $('start-label').textContent = 'Keep playing';
      $('anyway-btn').textContent = 'Keep playing';
      start.hidden = false;
    },
  };
}
