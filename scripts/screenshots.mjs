// Captures the README screenshots from a running dev or preview server.
//   npm run dev            (in another terminal)
//   npm run screenshots    → docs/screenshots/*.png
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { BASE_URL, assertServer, launch, sleep } from './browser.mjs';

const OUT = fileURLToPath(new URL('../docs/screenshots/', import.meta.url));
mkdirSync(OUT, { recursive: true });

const DESKTOP = { width: 1440, height: 900, deviceScaleFactor: 1 };
const MOBILE = { width: 390, height: 844, deviceScaleFactor: 2, isMobile: true, hasTouch: true };
const MOBILE_UA =
  'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';

async function openTree(page, query = '?quality=high') {
  await page.goto(`${BASE_URL}${query}`, { waitUntil: 'networkidle0' });
  await sleep(800);
  await page.keyboard.press('Escape'); // skip the title card
  await page.locator('::-p-text(Hang an ornament)').wait();
  await sleep(4500); // lights come up, camera settles
}

async function shot(page, name) {
  await page.screenshot({ path: `${OUT}${name}.png` });
  console.log(`  ✓ ${name}.png`);
}

async function flow(page, prefix) {
  await openTree(page);
  await shot(page, `${prefix}-tree`);

  await page.locator('::-p-text(Hang an ornament)').click();
  await sleep(2200);
  await page.locator('::-p-text(Teddy Bear)').click();
  await sleep(1400);
  await shot(page, `${prefix}-ornament-box`);

  await page.locator('.box__actions .btn--primary').click();
  await sleep(1000);
  await page.type('textarea', 'Thank you for every late-night call and every “I’m outside”. Here’s to more snowy walks.');
  await page.type('input[placeholder="your name or nickname"]', 'Maya');
  await sleep(400);
  await shot(page, `${prefix}-letter`);

  await page.locator('::-p-text(Choose a spot)').click();
  await sleep(2400);
  await page.keyboard.press('ArrowRight'); // pick the next free spot, as a keyboard user would
  await sleep(1400);
  await shot(page, `${prefix}-placement`);

  await page.locator('::-p-text(Hang my ornament)').click();
  await sleep(2800);
  await shot(page, `${prefix}-delivered`);
}

const browser = await launch();
try {
  await assertServer();
  console.log(`Capturing ${BASE_URL}`);

  // Desktop: the whole visitor flow.
  const desktop = await browser.newPage();
  await desktop.setViewport(DESKTOP);
  await flow(desktop, 'desktop');

  // Desktop: 2D fallback for devices without capable WebGL.
  await openTree(desktop, '?quality=2d');
  await shot(desktop, 'desktop-2d-fallback');

  // Owner dashboard (demo) and the Christmas reveal.
  await desktop.goto(`${BASE_URL}#/owner`, { waitUntil: 'networkidle0' });
  await desktop.locator('::-p-text(Enter the demo dashboard)').click();
  await sleep(1200);
  await shot(desktop, 'desktop-dashboard');
  await desktop.goto(`${BASE_URL}#/owner/letters`, { waitUntil: 'networkidle0' });
  await sleep(800);
  await desktop.locator('::-p-text(Preview the reveal)').click();
  await sleep(1200);
  await shot(desktop, 'desktop-reveal-envelope');
  await desktop.locator('::-p-text(Break the seal)').click();
  await sleep(2400);
  await shot(desktop, 'desktop-reveal-letter');
  await desktop.close();

  // Mobile (Instagram Story sized).
  const mobile = await browser.newPage();
  await mobile.setUserAgent(MOBILE_UA);
  await mobile.setViewport(MOBILE);
  await flow(mobile, 'mobile');
  await mobile.close();
} finally {
  await browser.close();
}
