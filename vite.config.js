import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The game builds into one self-contained HTML file, so it can be handed to someone and played by
// opening it.
export default defineConfig(({ mode }) => {
  if (mode === 'test') return {};
  const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync('assets/icon.svg', 'utf8'))}`;
  const siteUrl = `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL || 'playbellamy.com'}`;
  return {
    base: './',
    build: { modulePreload: false },
    plugins: [
      {
        name: 'page-metadata',
        transformIndexHtml: {
          order: 'pre',
          handler: (html) => html.replace('./assets/icon.svg', icon).replaceAll('%SITE_URL%', siteUrl),
        },
      },
      viteSingleFile(),
      {
        name: 'game-file',
        generateBundle: {
          order: 'post',
          handler(_, bundle) {
            const page = bundle['index.html'];
            const notices = readFileSync('THIRD_PARTY_NOTICES.txt', 'utf8');
            delete bundle['index.html'];
            this.emitFile({
              type: 'asset',
              fileName: 'bellamys-big-adventure.html',
              source: `<!--\n${notices}-->\n${page.source}`,
            });
          },
        },
      },
    ],
  };
});
