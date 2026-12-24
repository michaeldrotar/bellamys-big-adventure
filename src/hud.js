const $ = (id) => document.getElementById(id);

// How a little bell at the top swings from its loop as it rings.
const SWING = [{ transform: 'none' }, { transform: 'rotate(-28deg) scale(1.2)' }, { transform: 'rotate(20deg) scale(1.2)' }, { transform: 'none' }];

// Show one of the pictures drawn in index.html in an <svg>'s <use>.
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
  const toastIcon = toastEl.querySelector('svg');
  const toastText = toastEl.querySelector('.text');
  const slider = $('volume');
  let toastTimer = 0;

  return {
    // A little bell for each bell friend in its own colour: pale while it hides, brighter while it
    // follows the bell, and full once it's home, when it grows into a button that rings it, with
    // the number key that rings it too.
    setChoir(friends) {
      const choir = $('choir');
      if (choir.children.length !== friends.length) {
        choir.innerHTML = friends.map((friend, i) => `<button style="--note: #${friend.color.toString(16).padStart(6, '0')}" aria-label="Ring ${friend.name}"><svg class="i"><use href="#i-bell" /></svg><kbd>${i + 1}</kbd></button>`).join('');
      }
      friends.forEach((friend, i) => {
        const bell = choir.children[i];
        if (bell.className === friend.state) return;
        bell.className = friend.state;
        bell.disabled = friend.state !== 'home';
      });
    },
    // Hear about a little bell at the top being pressed, by its place in the choir. Like a piano
    // key, it rings the moment it's pressed, and a finger on each rings them together.
    onChoir(handler) {
      const choir = $('choir');
      choir.addEventListener('pointerdown', (event) => {
        const bell = event.target.closest('button');
        if (!bell || bell.disabled) return;
        event.preventDefault();
        handler([...choir.children].indexOf(bell));
      });
    },
    // Swing the little bell at the top at place `i` as its friend rings.
    ringChoir(i) {
      $('choir').children[i].querySelector('.i').animate(SWING, { duration: 450, easing: 'ease-out' });
    },
    // Fill in every picture of a character on the page. Resolves once they're all ready to show.
    showPortraits(pictures) {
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
    // Say something with a picture: `{ icon, text }`.
    toast({ icon, text }, seconds = 3) {
      setIcon(toastIcon, icon);
      toastText.textContent = text;
      toastEl.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove('show'), seconds * 1000);
    },
    // Show how loud it is, from 0 to 1, on the slider and the speaker.
    setVolume(volume) {
      slider.value = volume;
      slider.style.setProperty('--fill', `${volume * 100}%`);
      setIcon($('mute-btn'), volume === 0 ? 'hush' : volume < 0.5 ? 'quiet' : 'sound');
    },
    // Hear about the slider being moved, then let go of it so the keys play the game again.
    onVolume(handler) {
      slider.addEventListener('input', () => handler(Number(slider.value)));
      slider.addEventListener('change', () => slider.blur());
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
      $('read-btn').hidden = !show;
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
