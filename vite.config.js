import { readFileSync } from 'node:fs';
import { defineConfig } from 'vite';
import { viteSingleFile } from 'vite-plugin-singlefile';

// The game builds into one self-contained HTML file, so it can be handed to someone and played by
// opening it.
export default defineConfig(({ mode }) => {
  if (mode === 'test') return {};
  const icon = `data:image/svg+xml,${encodeURIComponent(readFileSync('assets/icon.svg', 'utf8'))}`;
  return {
    base: './',
    plugins: [
      {
        name: 'inline-icon',
        transformIndexHtml: { order: 'pre', handler: (html) => html.replace('./assets/icon.svg', icon) },
      },
      viteSingleFile(),
      {
        name: 'game-file',
        generateBundle: {
          order: 'post',
          handler(_, bundle) {
            const page = bundle['index.html'];
            delete bundle['index.html'];
            this.emitFile({ type: 'asset', fileName: 'bellamys-big-adventure.html', source: page.source });
          },
        },
      },
    ],
  };
});
