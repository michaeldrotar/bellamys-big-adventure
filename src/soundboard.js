import { $, element, group, modelFromUrl, modelHref, previewAudio, searchList, soundRow } from './dev-tools.js';
import { soundCatalog } from './sound-catalog.js';

const audio = previewAudio();
const catalog = soundCatalog(audio);
const model = modelFromUrl();
const related = catalog.filter(({ models }) => models.includes(model));
$('related').hidden = !related.length;

const stops = [];
function row(sound) {
  const link = related.length ? model : sound.models[0];
  const { row, stop } = soundRow(audio, sound, ...(link ? [element('a', { href: modelHref(link), ariaLabel: `View model for ${sound.name}` }, 'View model')] : []));
  stops.push(stop);
  return row;
}
const sections = Map.groupBy(related.length ? related : catalog, ({ section }) => section);
$('list').append(...[...sections].map(([name, sounds]) => group(name, sounds.map(row))));
$('stop-all').addEventListener('click', () => stops.forEach((stop) => stop()));
searchList();
