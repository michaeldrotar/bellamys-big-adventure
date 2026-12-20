const $ = (id) => document.getElementById(id);

// Show one of the pictures drawn in index.html in an <svg>'s <use>.
function setIcon(svg, icon) {
  svg.querySelector('use').setAttribute('href', `#i-${icon}`);
}

export function createHud() {
  const toastEl = $('toast');
  const toastIcon = toastEl.querySelector('svg');
  const toastText = toastEl.querySelector('.text');
  const slider = $('volume');
  let toastTimer = 0;

  return {
    // A little bell for each bell friend in its own colour: pale while it hides, brighter while it
    // follows the bell, and full once it's home.
    setChoir(friends) {
      const choir = $('choir');
      if (choir.children.length !== friends.length) {
        choir.innerHTML = friends.map((friend) => `<svg class="i" style="--note: #${friend.color.toString(16).padStart(6, '0')}"><use href="#i-bell" /></svg>`).join('');
      }
      friends.forEach((friend, i) => {
        if (choir.children[i].getAttribute('class') !== `i ${friend.state}`) choir.children[i].setAttribute('class', `i ${friend.state}`);
      });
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
    // A button to take the whole screen, or give it back once it's taken.
    showFullScreen(show, full) {
      const button = $('fullscreen-btn');
      button.hidden = !show;
      button.setAttribute('aria-label', full ? 'Leave full screen' : 'Full screen');
      setIcon(button, full ? 'exit-fullscreen' : 'fullscreen');
    },
    // Everything's ready: show the start card's pictures and its buttons.
    showReady() {
      document.body.classList.remove('loading');
    },
    hideStart() {
      $('start').hidden = true;
    },
  };
}
