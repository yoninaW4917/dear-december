// Shared helpers for the screenshot / social-image scripts.
// Uses puppeteer-core with a locally installed Chrome or Edge (no download).
import { existsSync } from 'node:fs';
import puppeteer from 'puppeteer-core';

const CANDIDATES = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
];

export function findBrowser() {
  const found = CANDIDATES.find((p) => p && existsSync(p));
  if (!found) {
    throw new Error('No Chrome or Edge found. Set CHROME_PATH to a Chromium-based browser executable.');
  }
  return found;
}

export async function launch() {
  return puppeteer.launch({
    executablePath: findBrowser(),
    headless: true,
    args: ['--ignore-gpu-blocklist', '--enable-gpu', '--enable-unsafe-swiftshader', '--autoplay-policy=user-gesture-required', '--hide-scrollbars'],
  });
}

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export const BASE_URL = (process.env.SCREENSHOT_URL || 'http://localhost:5173/').replace(/\/?$/, '/');

export async function assertServer() {
  try {
    const res = await fetch(BASE_URL);
    if (!res.ok) throw new Error(String(res.status));
  } catch {
    throw new Error(`Nothing is answering at ${BASE_URL}. Start it with \`npm run dev\` (or set SCREENSHOT_URL).`);
  }
}
