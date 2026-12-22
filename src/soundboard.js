import { modelFromUrl, modelHref } from './dev-links.js';
import { createPreviewRow } from './preview-row.js';
import { soundCatalog } from './sound-catalog.js';

export function createSoundPreviews(audio, list, volumeNote, modelLink) {
  const rows = new Map();
  const playing = new Map();

  function stop(id) {
    const active = playing.get(id);
    if (!active) return;
    clearInterval(active.timer);
    clearTimeout(active.finish);
    active.channel.stop(active.cleanup);
    playing.delete(id);
    rows.get(id).setMode('');
  }

  function stopAll() {
    for (const id of playing.keys()) stop(id);
  }

  function start(item, loop) {
    stop(item.id);
    if (audio.volume === 0) {
      volumeNote.hidden = false;
      return;
    }

    audio.start();
    const channel = audio.preview();
    const cleanup = item.play(channel.out);
    const active = { channel, cleanup };
    playing.set(item.id, active);
    rows.get(item.id).setMode(loop ? 'Looping' : 'Playing');
    if (loop && !item.continuous) active.timer = setInterval(() => item.play(channel.out), item.every);
    if (!loop) {
      const duration = channel.duration === null ? item.previewDuration : channel.duration * 1000 + 850;
      active.finish = setTimeout(() => {
        if (playing.get(item.id) === active) stop(item.id);
      }, duration);
    }
  }

  function show(sounds, { groupBySection = false } = {}) {
    stopAll();
    rows.clear();
    list.replaceChildren();
    const groups = new Map();
    for (const item of sounds) {
      let group = list;
      if (groupBySection) {
        if (!groups.has(item.section)) {
          const section = document.createElement('section');
          section.className = 'sound-group';
          const heading = document.createElement('h3');
          heading.textContent = item.section;
          section.append(heading);
          list.append(section);
          groups.set(item.section, section);
        }
        group = groups.get(item.section);
      }

      const { row, label, setMode } = createPreviewRow(item.name, {
        play: () => start(item, false),
        loop: () => start(item, true),
        stop: () => stop(item.id),
      });
      row.dataset.sound = item.id;
      if (item.description) {
        const description = document.createElement('span');
        description.className = 'sound-description';
        description.textContent = item.description;
        label.append(description);
      }
      const href = modelLink?.(item);
      if (href) {
        const link = document.createElement('a');
        link.className = 'sound-model-link';
        link.href = href;
        link.textContent = 'View model';
        link.setAttribute('aria-label', `View model for ${item.name}`);
        label.append(link);
      }
      group.append(row);
      rows.set(item.id, { row, setMode, search: item.name.toLocaleLowerCase() });
    }
  }

  function filter(query) {
    for (const { row, search } of rows.values()) row.hidden = !search.includes(query);
    for (const group of list.querySelectorAll('.sound-group')) group.hidden = !group.querySelector('.sound-row:not([hidden])');
    return Boolean(list.querySelector('.sound-row:not([hidden])'));
  }

  window.addEventListener('pagehide', stopAll);
  return { show, filter, stopAll };
}

export function createSoundboard(audio) {
  const list = document.getElementById('sound-list');
  const search = document.getElementById('sound-search');
  const empty = document.getElementById('sound-empty');
  const catalog = soundCatalog(audio);
  const model = modelFromUrl();
  const related = catalog.filter((item) => item.models.includes(model));
  document.getElementById('soundboard-related').hidden = !related.length;
  const previews = createSoundPreviews(audio, list, document.getElementById('soundboard-volume-note'), (item) =>
    item.models.length ? modelHref(related.length ? model : item.models[0]) : null);
  previews.show(related.length ? related : catalog, { groupBySection: true });

  document.getElementById('soundboard-stop-all').addEventListener('click', previews.stopAll);
  search.addEventListener('input', () => {
    empty.hidden = previews.filter(search.value.trim().toLocaleLowerCase());
  });
}
