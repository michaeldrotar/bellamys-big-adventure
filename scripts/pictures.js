// Draws the pictures on the homepage, public/home, from the game's own models: the whole of
// Wibblewom by day and by night, Bellamy, the bell friends, the sun and the moon.
//   npm install --no-save playwright
//   npm run pictures
// Uses the installed Chrome, and starts the game's server itself.
import { mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = await import('playwright');

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const OUT = path('../public/home/');
const PORT = 5198;

const server = await createServer({ root: path('..'), logLevel: 'error', server: { port: PORT, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage();
  page.on('pageerror', (error) => console.error(error.message));
  await page.route('**/blank', (route) => route.fulfill({ contentType: 'text/html', body: '<!doctype html>' }));
  await page.goto(`http://localhost:${PORT}/blank`);
  const pictures = await page.evaluate(async () => (await import('/scripts/draw-pictures.js')).drawPictures());
  mkdirSync(OUT, { recursive: true });
  for (const [name, url] of Object.entries(pictures)) {
    const bytes = Buffer.from(url.split(',')[1], 'base64');
    writeFileSync(`${OUT}${name}`, bytes);
    console.log(name, `${Math.round(bytes.length / 1024)} KB`);
  }
} finally {
  await browser?.close();
  await server.close();
}
