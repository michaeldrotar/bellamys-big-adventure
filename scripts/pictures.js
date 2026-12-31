// Draws the pictures on the homepage, public/home, from the game's own models: the whole of
// Wibblewom by day and by night, Bellamy, the bell friends, the sun and the moon. Then draws the
// picture shown with a shared link from the top of the homepage, and the icons from assets/icon.svg.
//   npm install --no-save playwright
//   npm run pictures
//   npm run pictures -- icons    only the icons
//   npm run pictures -- share    only the share picture
// Uses the installed Chrome, and starts the game's server itself.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';

const { chromium } = await import('playwright');

const path = (relative) => fileURLToPath(new URL(relative, import.meta.url));
const PUBLIC = path('../public/');
const OUT = `${PUBLIC}home/`;
const PORT = 5198;

async function drawHome(browser) {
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
  await page.close();
}

// The homepage's title and Wibblewom, with Bellamy big on top, and nothing to press.
async function drawShare(browser) {
  const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
  await page.goto(`http://localhost:${PORT}/`, { waitUntil: 'networkidle' });
  await page.addStyleTag({ content: `
    body > :not(.stage, main), .hero .lede, .hero .play, .hero .free, .hero .onward { display: none !important; }
    .hero h1 { font-size: 124px; translate: 0 -108px; }
    .hero .title { display: block; width: 900px; margin: auto; }
    #bellamy { scale: 3.4; transform-origin: bottom; }
  ` });
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: `${PUBLIC}bellamy-share.png` });
  await page.close();
}

// An .ico file holding each of these PNGs.
function ico(pngs) {
  const head = Buffer.alloc(6 + pngs.length * 16);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(pngs.length, 4);
  let offset = head.length;
  pngs.forEach(({ size, png }, i) => {
    const at = 6 + i * 16;
    head.writeUInt8(size, at);
    head.writeUInt8(size, at + 1);
    head.writeUInt16LE(1, at + 4);
    head.writeUInt16LE(32, at + 6);
    head.writeUInt32LE(png.length, at + 8);
    head.writeUInt32LE(offset, at + 12);
    offset += png.length;
  });
  return Buffer.concat([head, ...pngs.map(({ png }) => png)]);
}

// Home screens round the corners themselves, so only the browser tab's icon keeps its own.
async function drawIcons(browser) {
  const svg = readFileSync(path('../assets/icon.svg'), 'utf8');
  const page = await browser.newPage();
  const draw = async (size, picture, wide = 100) => {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body { margin: 0 } svg { display: block; width: ${wide}vw; margin: ${(100 - wide) / 2}vw; overflow: visible }</style>${picture}`);
    return page.screenshot({ omitBackground: true });
  };
  const square = svg.replace(' rx="14"', '');
  for (const [name, size] of [['icon-192', 192], ['icon-512', 512], ['apple-touch-icon', 180]]) writeFileSync(`${PUBLIC}${name}.png`, await draw(size, square));
  // Android cuts its own shape out of the middle, so the sky goes on past the edges to give Bellamy room.
  writeFileSync(`${PUBLIC}icon-maskable.png`, await draw(512, square.replace('<rect width="64" height="64"', '<rect x="-32" y="-32" width="128" height="128"'), 76));
  const pngs = [];
  for (const size of [16, 32, 48]) pngs.push({ size, png: await draw(size, svg) });
  writeFileSync(`${PUBLIC}favicon.ico`, ico(pngs));
  await page.close();
}

const only = process.argv[2];
const server = await createServer({ root: path('..'), logLevel: 'error', server: { port: PORT, hmr: false, watch: null } });
let browser;
try {
  await server.listen();
  browser = await chromium.launch({ channel: 'chrome', args: ['--enable-gpu', '--ignore-gpu-blocklist'] });
  if (!only) await drawHome(browser);
  if (only !== 'icons') await drawShare(browser);
  if (only !== 'share') await drawIcons(browser);
} finally {
  await browser?.close();
  await server.close();
}
