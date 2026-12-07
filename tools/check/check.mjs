// Checks the site in a real browser: layout at phone to ultrawide widths, the directory, the hash links,
// the traced ending, and that the no-JavaScript list carries every link.
//   node tools/check/check.mjs                              (the working copy on disk)
//   SITE=https://behind7proxies.com node tools/check/check.mjs   (a deployed copy)
// Exits 1 if anything fails.
import fs from 'node:fs';
import path from 'node:path';
import { root, playwright, siteUrl, readLinks, finishTrace, settle } from '../shared.mjs';

const WIDTHS = [375, 768, 1024, 1280, 1920, 2560];
const links = readLinks();
const hrefs = links.flatMap(f => f.items.map(i => i.href));
const failures = [];
let passes = 0;
const check = (ok, what) => { if (ok) passes++; else failures.push(what); };

// Static: the <noscript> fallback should list every link in links.js.
const indexHtml = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const noscript = indexHtml.match(/<noscript>([\s\S]*?)<\/noscript>/)?.[1] || '';
for (const href of hrefs) check(noscript.includes(`href="${href}"`), `noscript list is missing ${href}`);
check(fs.existsSync(path.join(root, 'assets', 'og.jpg')), 'assets/og.jpg is missing');

const { chromium } = playwright();
const browser = await chromium.launch();
const errors = [];

async function open(width, hash, height = 900) {
  const page = await browser.newPage({ viewport: { width, height }, reducedMotion: 'reduce' });
  page.on('pageerror', e => errors.push(`${width}px ${hash || '/'}: ${e.message}`));
  page.on('console', m => { if (m.type() === 'error' && !/fonts\.g/.test(m.text())) errors.push(`${width}px ${hash || '/'}: ${m.text()}`); });
  await page.goto(siteUrl(hash));
  await settle(page);
  return page;
}

// What the directory looks like right now, measured in page coordinates.
const measureHub = page => page.evaluate(() => {
  const box = el => { const r = el.getBoundingClientRect(); return { left: r.left, top: r.top + scrollY, width: r.width, height: r.height, bottom: r.bottom + scrollY }; };
  const dirs = [...document.querySelectorAll('.hub__dir')].map(box);
  const lefts = [...new Set(dirs.map(d => Math.round(d.left)))];
  return {
    overflow: document.documentElement.scrollWidth > innerWidth + 1,
    pageHeight: document.documentElement.scrollHeight,
    crt: box(document.querySelector('.crt')),
    map: box(document.querySelector('.map')),
    log: box(document.querySelector('.log')),
    stage: box(document.querySelector('.stage')),
    columnBottoms: lefts.map(l => Math.max(...dirs.filter(d => Math.round(d.left) === l).map(d => d.bottom))),
    narrowestDesc: Math.min(...[...document.querySelectorAll('.hub__desc')].map(d => d.getBoundingClientRect().width)),
    hrefs: [...document.querySelectorAll('.hub__dir a')].map(a => a.getAttribute('href')),
    isHub: document.querySelector('.crt').classList.contains('is-hub')
  };
});

for (const width of WIDTHS) {
  const at = `${width}px`;

  const intro = await open(width, '');
  check(!(await intro.evaluate(() => document.documentElement.scrollWidth > innerWidth + 1)), `${at} intro scrolls sideways`);
  // The way to the links has to be obvious: the header button and the links window are both on screen.
  const entry = await intro.evaluate(() => {
    const seen = el => { if (!el) return null; const r = el.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, width: r.width, height: r.height, hidden: el.hidden }; };
    return {
      header: seen(document.querySelector('#links')), open: seen(document.querySelector('#open-links')),
      door: seen(document.querySelector('#door')), stage: seen(document.querySelector('.stage')),
      folders: [...document.querySelectorAll('.links-card__dirs a')].map(a => a.getAttribute('href')), vh: innerHeight
    };
  });
  check(entry.header && !entry.header.hidden && entry.header.top >= 0 && entry.header.bottom <= entry.vh, `${at} header LINKS button is not on screen`);
  check(entry.open && entry.open.height >= 40, `${at} OPEN THE LINKS button is missing or small`);
  check(entry.folders.length === links.length, `${at} links window does not list every folder`);
  check(entry.door && !entry.door.hidden, `${at} links window is hidden on the start screen`);
  if (width >= 1000) {
    check(entry.open && entry.open.bottom <= entry.vh, `${at} OPEN THE LINKS is below the fold`);
    // Two doors side by side: the links column and the game column end together.
    check(Math.abs(entry.door.bottom - entry.stage.bottom) <= 40, `${at} start screen columns end ${Math.round(Math.abs(entry.door.bottom - entry.stage.bottom))}px apart`);
  }
  // Every folder button opens the directory at that folder.
  for (const href of entry.folders) {
    await intro.click(`.links-card__dirs a[href="${href}"]`);
    await intro.waitForSelector('.hub', { timeout: 3000 }).catch(() => {});
    const landed = await intro.evaluate(h => document.activeElement?.closest('.hub__dir')?.id === 'dir-' + h.slice(1), href);
    check(landed, `${at} folder button ${href} does not focus that folder`);
    await intro.goBack();
    await intro.waitForSelector('.intro', { timeout: 3000 }).catch(() => {});
  }
  // Hash links on an open page, and Back.
  await intro.evaluate(() => { location.hash = 'play'; });
  await intro.waitForSelector('.hub', { timeout: 3000 }).catch(() => {});
  check(!!(await intro.$('.hub')), `${at} setting #play on an open page did not open the directory`);
  await intro.goBack();
  await intro.waitForSelector('.intro', { timeout: 3000 }).catch(() => {});
  check(!!(await intro.$('.intro')), `${at} Back from #play did not return to the intro`);
  await intro.close();

  const hub = await open(width, '#stuff');
  const m = await measureHub(hub);
  check(!m.overflow, `${at} directory scrolls sideways`);
  check(await hub.evaluate(() => document.querySelector('#links').hidden && document.querySelector('#door').hidden), `${at} header button or links window still shows on the directory`);
  check(hrefs.every(h => m.hrefs.includes(h)) && m.hrefs.length === hrefs.length, `${at} directory links differ from links.js`);
  check(m.narrowestDesc >= 200, `${at} a description is squeezed to ${Math.round(m.narrowestDesc)}px`);
  if (m.columnBottoms.length > 1) {
    const spread = Math.max(...m.columnBottoms) - Math.min(...m.columnBottoms);
    check(spread <= 160, `${at} directory columns end ${Math.round(spread)}px apart`);
  }
  if (width >= 1000) {
    check(m.isHub, `${at} directory is not in the wide layout`);
    check(m.stage.width >= m.crt.width * 0.9, `${at} directory does not span the full width`);
    check(Math.abs(m.log.height - m.map.height) <= 2, `${at} log and map are not side by side`);
  }
  // Anything sitting beside the directory must not leave a long empty column next to it.
  const beside = el => el.left >= m.stage.left + m.stage.width - 1 || m.stage.left >= el.left + el.width - 1;
  const besideBottom = Math.max(0, ...[m.map, m.log].filter(beside).map(el => el.bottom));
  if (besideBottom) check(m.stage.bottom - besideBottom <= 200, `${at} ${Math.round(m.stage.bottom - besideBottom)}px empty column beside the directory`);
  check(m.pageHeight - m.stage.bottom <= 120, `${at} ${Math.round(m.pageHeight - m.stage.bottom)}px of empty page under the directory`);
  await hub.close();

  const play = await open(width, '#play');
  await play.waitForTimeout(100);
  const focus = await play.evaluate(() => {
    const a = document.activeElement;
    return { inPlay: !!a.closest('#dir-play'), first: a === document.querySelector('#dir-play a'), top: a.getBoundingClientRect().top, vh: innerHeight };
  });
  check(focus.inPlay && focus.first, `${at} #play does not focus the first game`);
  check(focus.top >= 0 && focus.top < focus.vh, `${at} #play leaves the first game off screen`);
  await play.close();
}

// Short addresses (nginx.conf) need a real server, so they are checked only with SITE=.
if (process.env.SITE) {
  for (const [short, expectHash, selector] of [['play', '#play', '#dir-play'], ['games', '#play', '#dir-play'], ['projects', '#stuff', '.hub'], ['stuff', '#stuff', '.hub']]) {
    const page = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
    await page.goto(siteUrl(short));
    await page.waitForSelector(selector, { timeout: 5000 }).catch(() => {});
    const url = new URL(page.url());
    check(url.pathname === '/' && url.hash === expectHash && !!(await page.$(selector)), `/${short} does not open ${expectHash} (landed on ${page.url()})`);
    await page.close();
  }
}

// Mid-trace on a phone the page scrolls to the puzzle: the sticky bar keeps RYAN'S LINKS on screen,
// and the map still lines up just under the bar.
for (const width of [320, 375]) {
  const page = await browser.newPage({ viewport: { width, height: 700 }, reducedMotion: 'reduce' });
  await page.goto(siteUrl('#hop2'));
  await page.waitForSelector('.hop');
  await page.waitForTimeout(200);
  const m = await page.evaluate(() => {
    const r = s => document.querySelector(s).getBoundingClientRect();
    return { links: r('#links'), bar: r('.bar'), map: r('.map'), scrolled: scrollY, vh: innerHeight };
  });
  check(m.links.top >= 0 && m.links.bottom <= m.vh, `${width}px RYAN'S LINKS is off screen mid-trace`);
  check(m.scrolled > 0 && m.map.top >= m.bar.bottom - 1, `${width}px mid-trace the map is hidden under the bar`);
  await page.close();
}

// The real ending: win proxy 7, open the directory.
const traced = await browser.newPage({ viewport: { width: 1280, height: 800 }, reducedMotion: 'reduce' });
traced.on('pageerror', e => errors.push(`traced: ${e.message}`));
await traced.goto(siteUrl('#hop3'));
await traced.waitForSelector('.hop');
check(await traced.evaluate(() => !document.querySelector('#links').hidden), 'header LINKS button is hidden during the trace');
check(await traced.evaluate(() => document.querySelector('#door').hidden), 'links window shows during the trace');
await finishTrace(traced);
await traced.click('#open');
await traced.waitForSelector('.hub');
check(!!(await traced.$('#brag')), 'traced ending has no COPY MY BRAG button');
check(await traced.evaluate(() => document.querySelector('.crt').classList.contains('is-hub')), 'traced ending is not in the wide layout');
await traced.click('#again');
check(await traced.evaluate(() => !!document.querySelector('.intro') && !document.querySelector('.crt').classList.contains('is-hub')), 'TRACE AGAIN does not restore the intro layout');
await traced.close();

await browser.close();
for (const e of errors) failures.push(`console: ${e}`);

console.log(`${passes} checks passed${failures.length ? `, ${failures.length} failed:` : '.'}`);
for (const f of failures) console.log(`  FAIL ${f}`);
process.exit(failures.length ? 1 : 0);
