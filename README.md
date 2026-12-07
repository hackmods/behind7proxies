# behind7proxies.com

"Good luck, I'm behind 7 proxies," put to the test: a two-minute game where you trace Ryan Morris
through seven proxies. At the end (or after skipping) you get `Index of /home/ryan`, a directory of
everything he's made.

Plain static files, no build step: `index.html`, `styles.css`, `game.js` (the game and the directory),
`map.js` (the world map), `links.js` (the directory's contents) and `assets/`.

## Change the links

Edit `links.js`. Each folder is a heading and each item is one row. Folders lay out in two balanced
columns on wide screens.

Deep links: `#stuff` opens the directory, `#play` / `#comedy` / `#comedy-tools` / `#code` open it at that folder
(every folder in links.js gets one), and `#hop1` to `#hop7` jump to a proxy.

The start screen offers two doors: START TRACE, or the amber "Ryan’s links" window (under the map on wide
screens, under the game on phones). The amber RYAN’S LINKS button in the top bar shows on every screen but the directory.
They also work on an open page, and Back from the directory returns to the start.

Short addresses (set in `nginx.conf`, so only on the server): `/play` and `/games` redirect to `/#play`;
`/projects`, `/stuff` and `/links` redirect to `/#stuff`.

## Check and redraw

`node tools/check/check.mjs` runs browser checks at six widths; `node tools/og/og.mjs` redraws the
link-preview picture from links.js. See [tools/README.md](tools/README.md).

## Run locally

```sh
python -m http.server 4174 --bind 127.0.0.1
```

## Deploy

CapRover app `www` on the `captain-01` machine (https://captain.behind7proxies.com):

```sh
./deploy.sh            # MACHINE=other-name ./deploy.sh to use another saved CapRover login
```

Then check https://behind7proxies.com/links.js matches your working copy.
