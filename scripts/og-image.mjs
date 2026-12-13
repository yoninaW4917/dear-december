// Renders the social preview (public/og-image.png, 1200×630) from the live
// tree, plus the iOS home-screen icon (public/apple-touch-icon.png, 180×180).
//   npm run dev            (in another terminal)
//   npm run og-image
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BASE_URL, assertServer, launch, sleep } from './browser.mjs';

const PUBLIC = fileURLToPath(new URL('../public/', import.meta.url));

// Typeset over the scene with the site's own fonts (already loaded by the page).
const OVERLAY = `
  .hud, .demo-banner, .sr-only-focusable, nav { display: none !important; }
  .og {
    position: fixed; top: 0; left: 0; width: 1200px; height: 630px; z-index: 99; pointer-events: none;
    display: grid; align-content: center; padding: 0 0 0 76px;
    background: linear-gradient(90deg, rgba(5, 9, 22, 0.88) 0%, rgba(5, 9, 22, 0.55) 38%, transparent 62%);
    color: #f6efe2;
  }
  .og__eyebrow { font: 500 15px/1 var(--font-sans); letter-spacing: 0.42em; text-transform: uppercase; color: #e6cd95; }
  .og__title { margin: 22px 0 0; font: italic 400 112px/0.9 var(--font-serif); letter-spacing: -0.01em; }
  .og__tag { margin: 26px 0 0; max-width: 15em; font: 400 30px/1.25 var(--font-serif); color: rgba(246, 239, 226, 0.78); }
`;

const browser = await launch();
try {
  await assertServer();

  const page = await browser.newPage();
  // A wider stage, cropped from the left, puts the tree right of the type.
  await page.setViewport({ width: 1780, height: 630, deviceScaleFactor: 1 });
  await page.goto(`${BASE_URL}?quality=high`, { waitUntil: 'networkidle0' });
  await sleep(800);
  await page.keyboard.press('Escape');
  await page.locator('::-p-text(Hang an ornament)').wait();
  await sleep(5000);
  await page.addStyleTag({ content: OVERLAY });
  await page.evaluate(() => {
    const el = document.createElement('div');
    el.className = 'og';
    el.innerHTML =
      '<p class="og__eyebrow">★ An ornament for someone you love</p>' +
      '<h1 class="og__title">Dear December</h1>' +
      '<p class="og__tag">Little ornaments. Lovely people.<br>A December to remember.</p>';
    document.body.append(el);
  });
  await sleep(300);
  await page.screenshot({ path: `${PUBLIC}og-image.png`, clip: { x: 0, y: 0, width: 1200, height: 630 } });
  console.log('  ✓ public/og-image.png');

  const icon = await browser.newPage();
  await icon.setViewport({ width: 180, height: 180, deviceScaleFactor: 1 });
  const svg = readFileSync(`${PUBLIC}favicon.svg`, 'utf8').replace('rx="14"', 'rx="0"');
  await icon.setContent(`<style>html,body{margin:0;background:#0b1224}svg{display:block;width:180px;height:180px}</style>${svg}`);
  await icon.screenshot({ path: `${PUBLIC}apple-touch-icon.png` });
  console.log('  ✓ public/apple-touch-icon.png');
} finally {
  await browser.close();
}
