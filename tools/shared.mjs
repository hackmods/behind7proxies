// Helpers shared by the tools: find Playwright, open the site, read links.js.
import { createRequire } from 'node:module';
import { fileURLToPath, pathToFileURL } from 'node:url';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

export const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// The site has no package.json, so Playwright is borrowed: PLAYWRIGHT=<path to the playwright package>,
// or the copy in ../ontario-school-finder/node_modules (the same arrangement roastbattletracker uses).
export function playwright() {
  const require = createRequire(import.meta.url);
  const candidates = [process.env.PLAYWRIGHT, path.join(root, '..', 'ontario-school-finder', 'node_modules', 'playwright')].filter(Boolean);
  for (const where of candidates) {
    try { return require(where); } catch { /* try the next one */ }
  }
  console.error('Playwright not found. Set PLAYWRIGHT to the playwright package folder (see tools/README.md).');
  process.exit(2);
}

// SITE=https://behind7proxies.com checks a deployed copy; the default is the working copy on disk.
export const siteUrl = (hash = '') => (process.env.SITE ? process.env.SITE.replace(/\/?$/, '/') : pathToFileURL(path.join(root, 'index.html')).href) + hash;

export function readLinks() {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'links.js'), 'utf8'), sandbox);
  return sandbox.window.B7P_LINKS;
}

// Wins proxy 7 by drumming left/right keys, then waits for the finale. Leaves the page on the finale screen.
export async function finishTrace(page) {
  await page.goto(siteUrl('#hop7'));
  await page.waitForSelector('.duel__pad');
  for (let i = 0; i < 60 && !(await page.$('#next')); i++) await page.keyboard.press(i % 2 ? 'KeyL' : 'KeyA');
  await page.click('#next');
  await page.waitForSelector('#open');
}

// The boot-in animation moves things while it runs; measure only once it is over.
export async function settle(page) {
  await page.evaluate(() => Promise.all(document.getAnimations()
    .filter(a => a.effect?.getTiming().iterations !== Infinity)
    .map(a => a.finished.catch(() => {}))));
}
