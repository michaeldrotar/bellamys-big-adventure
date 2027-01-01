import { readFileSync } from 'node:fs';
import { offline } from 'stubworks/offline';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

const SITE_URL = 'https://bellamy.stayputgames.com';

const metadata = () => {
  const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync('assets/icon.svg', 'utf8'))}`;
  return {
    name: 'page-metadata',
    transformIndexHtml: {
      order: 'pre',
      handler: (html) => html.replace('./assets/icon.svg', icon).replaceAll('%SITE_URL%', SITE_URL),
    },
  };
};

// Give the built `page` the name `fileName`, with its HTML passed through `finish`.
const renamed = (page, fileName, finish = (html) => html) => ({
  name: 'rename-page',
  generateBundle: {
    order: 'post',
    handler(_, bundle) {
      const { source } = bundle[page];
      delete bundle[page];
      this.emitFile({ type: 'asset', fileName, source: finish(source) });
    },
  },
});

// The game, play.html, builds into one self-contained HTML file, so it can be handed to someone and
// played by opening it.
const game = {
  base: './',
  build: { modulePreload: false, rolldownOptions: { input: 'play.html' } },
  plugins: [
    metadata(),
    viteSingleFile(),
    renamed('play.html', 'bellamys-big-adventure.html', (html) => `<!--\n${readFileSync('THIRD_PARTY_NOTICES.txt', 'utf8')}-->\n${html}`),
  ],
};

// The homepage, index.html, is built after it, with the privacy page and terms. It isn't called
// index.html on the website, since that would be shown at the old address too, before vercel.json
// could say otherwise.
const homepage = {
  build: {
    emptyOutDir: false,
    copyPublicDir: false,
    rolldownOptions: { input: ['index.html', 'privacy.html', 'terms.html'] },
  },
  plugins: [metadata(), renamed('index.html', 'home.html'), offline({ pages: { '/play': 'bellamys-big-adventure.html' } })],
};

// The development server hosts both, the homepage at / and the game at /play.
export default defineConfig(({ mode, command }) => {
  if (mode === 'test') return {};
  if (command === 'serve') return { plugins: [metadata()] };
  return mode === 'homepage' ? homepage : game;
});
