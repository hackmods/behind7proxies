# tools

Helpers for the site. None of this is deployed (`deploy.sh` and the Dockerfile only ship the site files).

Both tools need Playwright. The site has no package.json, so they borrow the copy in
`../ontario-school-finder/node_modules/playwright`. To use another copy, point `PLAYWRIGHT` at the
`playwright` package folder.

## check/check.mjs: browser checks

```sh
node tools/check/check.mjs
SITE=https://behind7proxies.com node tools/check/check.mjs   # a deployed copy
```

Opens the site at 375, 768, 1024, 1280, 1920 and 2560 px wide and checks:

- nothing scrolls sideways; no description squeezed under 200 px
- the directory shows every link in `links.js`, and the `<noscript>` list carries them too
- wide screens: the directory spans the full width under the map, its two columns end close together,
  and no empty column sits beside it
- the start screen: the amber RYAN'S LINKS button is on screen (also mid-trace, on phones too), the links
  window shows with a button per folder, each folder button lands on its folder, and on wide screens OPEN THE
  LINKS is above the fold and the two columns end together
- `#play` focuses the first game on screen; `#play` set on an open page works; Back returns to the intro
- the real ending: wins proxy 7, opens the directory, TRACE AGAIN restores the intro
- no console errors
- with `SITE=` only (they need nginx): `/play`, `/games`, `/projects` and `/stuff` land on the right part of the directory

Exits 1 on any failure. Run it after changing `links.js`, `styles.css` or `game.js`.

## og/og.mjs: the link-preview picture

```sh
node tools/og/og.mjs
```

Plays the game to the end, takes the map and trace route from the page, and writes `assets/og.jpg`
(1200x630) with the headline and the first four games in the `play/` folder. Rerun it when the games
change, then bump the `?v=` on `og:image` in `index.html` so chat apps fetch the new picture.
