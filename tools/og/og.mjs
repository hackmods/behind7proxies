// Redraws assets/og.jpg, the 1200x630 picture link previews show.
//   node tools/og/og.mjs
// It plays the real game to the end so the map and trace route come from map.js and game.js,
// then lays the headline and the first games from links.js (the play/ folder) over it.
import fs from 'node:fs';
import path from 'node:path';
import { root, playwright, readLinks, finishTrace } from '../shared.mjs';

const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const play = readLinks().find(f => f.dir === 'play/');
const games = (play?.items || []).slice(0, 4);
const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');

const { chromium } = playwright();
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 }, reducedMotion: 'reduce' });
await finishTrace(page);
await page.waitForTimeout(300);
const map = await page.$eval('#map', svg => svg.outerHTML);

await page.setContent(`<!doctype html><html><head><meta charset="utf-8">
<link href="https://fonts.googleapis.com/css2?family=VT323&display=swap" rel="stylesheet">
<style>${css}
  html, body { width: 1200px; height: 630px; overflow: hidden; }
  body { position: relative; background: radial-gradient(120% 100% at 40% 30%, #0a1c11 0%, var(--bg) 70%); }
  .og-map { position: absolute; left: 20px; right: 20px; top: 26px; opacity: .45; }
  .og-map svg { display: block; width: 100%; height: auto; max-height: none; }
  .og-map .map__num { font-size: 7px; }
  .og-text { position: absolute; left: 60px; top: 52px; width: 900px; }
  .og-dom { font-size: 34px; color: var(--white); letter-spacing: .04em; }
  .og-quote { margin-top: 10px; font-size: 104px; line-height: .92; color: var(--white); text-shadow: 0 0 14px rgba(93, 255, 143, .55); }
  .og-cta { margin-top: 18px; font-size: 36px; color: var(--amber); letter-spacing: .04em; text-shadow: 0 0 8px rgba(255, 194, 74, .45); }
  .og-play {
    position: absolute; left: 60px; right: 120px; bottom: 40px; padding: 12px 20px 14px;
    background: rgba(7, 18, 11, .88); border: 1px solid var(--faint);
  }
  .og-play h2 { font-size: 32px; color: var(--amber); }
  .og-play h2 span { font-size: 24px; color: var(--dim); }
  .og-play ul { display: grid; grid-template-columns: repeat(${Math.max(games.length, 1)}, auto); justify-content: space-between; gap: 18px; margin: 4px 0 0; padding: 0; list-style: none; }
  .og-play li { font-size: 30px; color: var(--white); white-space: nowrap; }
  .og-play li::before { content: "▸ "; color: var(--green); }
</style></head><body>
  <div class="og-map">${map}</div>
  <div class="og-text">
    <p class="og-dom">behind7proxies.com</p>
    <h1 class="og-quote">“Good luck, I’m behind 7&nbsp;proxies.”</h1>
    <p class="og-cta">CALL THE BLUFF. TRACE HIM. ▸</p>
  </div>
  <section class="og-play">
    <h2>~/play/ <span>${esc(play?.note || '')}</span></h2>
    <ul>${games.map(g => `<li>${esc(g.name)}</li>`).join('')}</ul>
  </section>
</body></html>`);
await page.evaluate(() => document.fonts.ready);
const out = path.join(root, 'assets', 'og.jpg');
await page.screenshot({ path: out, type: 'jpeg', quality: 88 });
await browser.close();
console.log(`wrote ${path.relative(root, out)} (${games.map(g => g.name).join(', ')})`);
