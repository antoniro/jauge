# Jauge

Where to fill up in Quebec, ranked by what you really save.

Most gas-price apps sort stations by price. Jauge sorts them by **real savings**: what you save on your fill-up compared with the station you would have gone to anyway, minus what the extra driving costs. A station that is 3 cents cheaper but 12 km away can cost you money, and Jauge says so.

Prices come from the [Régie de l'énergie](https://regieessencequebec.ca), to which every Quebec station must report its own prices. Jauge shows them as published.

<p>
  <img src="docs/design/img/main.webp" width="260" alt="Main screen: the map with price signs and the best station's card">
  <img src="docs/design/img/unfolded.webp" width="260" alt="A station's card unfolded: where the savings come from, other fuels, price chart">
  <img src="docs/design/img/main-dark.webp" width="260" alt="Main screen in dark mode">
</p>

## Status

**The app is online at https://jauge.ca/** and is still being built. This repository holds:

- the design documentation;
- the job that fetches the Régie's prices every few minutes and records each change (its output is on the [`data` branch](../../tree/data));
- the app, in progress: the main screen already runs on the live prices and the recorded history.

## Documentation

| File | What it covers |
|---|---|
| [`PRODUCT.md`](PRODUCT.md) | What Jauge is, who it is for, what is decided and what is open |
| [`DESIGN.md`](DESIGN.md) | How it looks: colours, type, shapes, components, rules |
| [`docs/design/behaviour.md`](docs/design/behaviour.md) | How it behaves: savings, reference station, map, cards, settings |
| [`docs/data.md`](docs/data.md) | Where the prices come from, what the collecting job saves, and the file formats |
| [`docs/roads.md`](docs/roads.md) | The road tiles road distances are measured on: how they are built from OpenStreetMap, and their format |
| [`GLOSSARY.md`](GLOSSARY.md) | The words used in the code, the interface and the docs |
| [`docs/adr/`](docs/adr) | Decisions that are hard to undo, and why they were made |
| [`docs/later.md`](docs/later.md) | What is decided or noticed but not done yet |

## Run it

You need Node 22 or newer.

```sh
npm install
npm run dev     # the app, at http://localhost:5173/
npm test        # the rules (ranking, what the screen shows, history) and the price collector
npm run e2e       # the main flows in a real browser, on fixed data (uses the Chrome installed on your machine)
npm run e2e:smoke # a fast ~30 s subset of the main browser flows
npm run shots     # save screenshots of the main screens in shots/ (no comparison)
npm run lint    # oxlint; `npm run format` formats with Prettier
npm run build   # type-check and build
```

## How the code is organised

```
src/app/
  domain/    the rules, with no browser and no React: ranking by real savings, where the person is
             looking and what the screen shows there, price history, area prices
  state/     what the screen remembers: settings, which card is in front, what is open
  data/      where prices, history and the device's position come from
  ui/        the components; ui/map/ is the only place that talks to MapLibre
  styles/    one stylesheet per part of the screen; tokens.css holds the colours and fonts
  assets/    the banners' logos, which are not ours: LOGOS.md there says where each comes from
scripts/
  collect/   the job that fetches the Régie's prices and records each change (run by GitHub)
  relief/    paints the background relief images
  parts/     lists the named parts of big towns for the map's bubbles (run each month by GitHub)
  roads/     builds the road tiles from OpenStreetMap (run every three months by GitHub)
e2e/         browser tests of the main flows, on fixed data
```

A rule lives in `domain/` or `state/screen.ts` and has a test beside it; components only show what those modules worked out. The words used in the code are those of [`GLOSSARY.md`](GLOSSARY.md).

## Built with

React, TypeScript, Vite, [Motion](https://motion.dev) and [MapLibre](https://maplibre.org), with map tiles from [OpenFreeMap](https://openfreemap.org) (© OpenStreetMap contributors). Icons: [Lucide](https://lucide.dev), and two from [Tabler](https://tabler.io/icons). Typefaces: Big Shoulders and Instrument Sans.

## Data and credit

Station names, addresses and prices are published by the Régie de l'énergie du Québec. Jauge is not affiliated with the Régie. If a price is wrong, it has to be corrected at the source: report it to the Régie.

The names of boroughs and sectors on the map's price bubbles (`src/app/domain/townParts.json`, brought up to date each month) come from OpenStreetMap, © OpenStreetMap contributors, under the [Open Database Licence](https://www.openstreetmap.org/copyright).

The road tiles road distances are measured on are made from OpenStreetMap data, © OpenStreetMap contributors, under the same licence; the speeds and rules a car follows come from [OSRM](https://github.com/Project-OSRM/osrm-backend)'s car profile (BSD 2-Clause). See [`docs/roads.md`](docs/roads.md).

## Licence

[MIT](LICENSE), for the code. The brand logos in [`src/app/assets/logos/`](src/app/assets/logos/LOGOS.md) are trademarks of their owners and are not covered by this licence; that page lists where each one comes from, and any of them is removed on request.
