# The road tiles

Jauge measures how far each station is by road from where the person starts, on the phone, from Quebec's roads as OpenStreetMap draws them. Nothing is asked of a routing service: the roads come with the site, as small files called tiles. Why: [ADR 0008](adr/0008-road-distances-on-the-phone-from-our-own-tiles.md).

- The job: [`.github/workflows/roads.yml`](../.github/workflows/roads.yml), every three months (the 5th of January, April, July and October) and by hand
- The code: [`scripts/roads/`](../scripts/roads) (`read_osm.py` reads the extract, `profile.mjs` decides which roads a car may use and how fast, `graph.mjs` builds the network, `tiles.mjs` cuts it, `build.mjs` runs it all; the tests are beside them)
- What reads them: [`src/app/roads/`](../src/app/roads) (`tile.ts` reads a tile, `network.ts` puts tiles together and finds the routes)

## What each run does

1. Downloads OpenStreetMap France's extract of Quebec (`quebec.osm.pbf`, about 1,2 GB) and its outline (`quebec.poly`), and the latest stations from the `data` branch. Its outline takes in the roads just across the border, so the stations of Gatineau are measured by road; Geofabrik's outline stops at the Ottawa River (there, 33 of 59 stations got a road distance, against 56). If OpenStreetMap France fails, the job takes Geofabrik's extract of the same map, with its own outline.
2. `read_osm.py` (Python, [pyosmium](https://osmcode.org/pyosmium/)) reads every road a car could use, its nodes and the tags the rules need, and the nodes that are barriers or traffic lights. About a minute, 4,3 GB of memory.
3. `build.mjs` (Node) builds the network, cuts it into tiles, puts each station on its road, and writes the folder below. About 20 seconds.
4. The folder is published as a release of this repository, `roads-<version>`, with one file, `roads-<version>.tar.gz`. The version is the date of the OpenStreetMap data and a fingerprint of the tiles and station matches (`2026-12-03-1a2b3c4d`): the same map built again with other stations or other rules is a new version in its own folder, so a phone never mixes the tiles of two builds. A release is never replaced; a run that builds the very same tiles publishes nothing.
5. The job starts the checks on `main`, whose last step puts the newest release's tiles on the site, under `roads/<version>/`, with a copy of its `index.json` as `roads/latest.json`.

So the site always serves the tiles of the newest release; the app reads `roads/latest.json` to know which.

## The rules a car follows

The route measured is the **fastest** one, the one Google Maps or Waze picks when "Y aller" opens them, so that our kilometres match theirs. Which roads a car may take, which way, and how fast, follow [OSRM](https://github.com/Project-OSRM/osrm-backend)'s car profile (`profiles/car.lua`, BSD 2-Clause licence, © Project OSRM contributors):

- road types and their speeds: motorway 90 km/h, trunk 85, primary 65, secondary 55, tertiary 40, residential and unclassified 25, service 15, living street 10, ramps slower;
- a posted limit replaces the speed of the type, at 80 % (`maxspeed=100` is driven at 80 km/h); an advisory limit first;
- unpaved, rough or bad surfaces cap the speed (gravel 40 km/h);
- access: closed to cars (`no`, `private`, `customers`, `delivery`, agricultural…) is left out; the most specific tag wins (`motor_vehicle=yes` beats `access=no`);
- one-ways, against the drawing (`oneway=-1`) too, and implied on motorways and roundabouts;
- bollards, blocks and other barriers stop cars; gates, tolls and lowered kerbs do not;
- 2 seconds at each traffic light;
- narrow roads, alleys, side roads and alternating one-ways are avoided when choosing a route (OSRM's penalties), but driven at their speed;
- ferries are not taken.

Left out on purpose:

- **Turn costs and turn restrictions.** They need a search over turns rather than junctions, a bigger and slower network on the phone. Against 69 trips measured by OSRM itself, our distances are within 5 % for 59 of the 68 we measure (median error 0,6 %), and the trips we miss most are ferries (below).
- **Parking aisles, driveways and drive-throughs.** They make the tiles much bigger and a route does not pass through them; a person or a station is put on the street next to them.
- **Ferries.** The Lévis–Québec ferry is 10 km where the bridges are 35: a person going for gas takes the bridge.
- **Roads used only to start or end a route** (OSRM's "restricted": private, delivery, customers) are left out; "destination" (no through traffic) is kept.

## Highway driving

Each road is also marked as highway driving or not, for the fuel the car burns there ([ADR 0009](adr/0009-fuel-by-road-type.md)): a road driven at **60 km/h or more** by the rules above, that is a posted 80 km/h or more, or a motorway, expressway or main road with no posted limit. Natural Resources Canada rates cars on two tests: a city test of stop-and-go traffic at 34 km/h on average, and a highway test that is "a mixture of open highway and rural road driving" at 78 km/h on average ([fuel consumption testing](https://natural-resources.canada.ca/energy-efficiency/transportation-energy-efficiency/fuel-consumption-testing)). A road at 60 km/h and more is driven like the highway test, rural roads at 90 km/h included; streets at 50 km/h and under, with their stops, like the city test. Ramps usually count as city driving (20 to 45 km/h when no limit is posted): they are short, and the car speeds up on them; like any road, one posted at 80 km/h or more counts as highway.

## Where roads leave Quebec

The extract stops at its outline of Quebec, a little past the border. Roads that cross it are cut there, and the junction where one leaves is marked in its tile. When a route out there and back in could be faster than ours (counted at 120 km/h in a straight line out there, so it is never underestimated), the app does not give a road distance for that station: it shows its estimate, with "≈". How often that happens depends on the outline: OpenStreetMap France's (the tiles of 3 December 2026) reaches far enough into Ottawa that every Gatineau station is measured; with Geofabrik's tighter one, about a third of the stations near the Ottawa River kept their estimate.

## Files

`roads/<version>/`:

| File | What it holds |
|---|---|
| `index.json` | `{ format, version, tileDeg, osm, tiles: { "<x>_<y>": compressed size } }`: the tiles that exist (others are water or outside Quebec) |
| `<x>_<y>.bin.gz` | One tile, gzipped. `x` and `y` are the longitude and latitude divided by 0,25° and rounded down: `-296_185.bin.gz` covers 46,25° to 46,5° N, 74° to 73,75° W |
| `stations.json` | Where each station meets its road: `{ version, stations: { "<id>": [tile, edge in that tile, how far along it (0 to 1), lat, lon] } }`. A station added or moved since is put on its road by the app; one more than 2 km from any road is not in it, and keeps its estimate |
| `LICENSE.txt`, `README.txt` | The licence (below) and where the tiles come from |

Quebec is about 1 300 tiles, 3,4 MB in all. Around Montréal a 10 km search downloads about 0,8 MB, around Québec City 0,2 MB, in the Beauce 0,05 MB; the browser keeps them for the next visit.

### A tile

Unsigned numbers are varints (7 bits per byte, low bits first, the high bit set on every byte but the last); signed ones are zigzag varints (0, −1, 1, −2… written 0, 1, 2, 3…). Positions are in 1e-5 degrees. One after the other:

1. **Header**: format (1), number of junctions, number of edges, number of border junctions.
2. **Junctions**: latitude and longitude of each, signed, as the difference from the previous one (the first from the tile's south-west corner). They are sorted along a Z-order curve, so neighbours are close in the file and the differences small.
3. **Out-degree**: for each junction, how many edges start from it. Each edge is stored once, in the tile of its first end; a two-way road can be driven back from its second end.
4. **Flags**: one byte per edge: road type in the low 4 bits (0 motorway, 1 motorway link, 2 trunk, 3 trunk link, 4 primary, 5 primary link, 6 secondary, 7 secondary link, 8 tertiary, 9 tertiary link, 10 unclassified, 11 residential, 12 living street, 13 service), 16 = one-way (from its first end to its second), 32 = highway driving.
5. **Rate**: one byte per edge, the speed the route is chosen by, in km/h (traffic lights and OSRM's penalties included).
6. **Other end**: per edge, `2 × zigzag(its index − the first end's index)` when it is in the same tile; otherwise `2 × ((dy + 1) × 3 + (dx + 1)) + 1` for the tile next to it (`dx`, `dy` from −1 to 1), then its index in that tile. Long roads are cut every kilometre, so an edge never reaches further than the next tile.
7. **Length**: per edge, the metres it is longer than the straight line between its ends (computed by `chordM` in `tile.ts`; most roads between two junctions are almost straight, so this is usually a small number).
8. **Border junctions**: their indices, each as the difference from the previous one.

## Licence

The tiles are made from OpenStreetMap data, © OpenStreetMap contributors, and are a database under the [Open Database License](https://opendatacommons.org/licenses/odbl/1-0/) (ODbL), as `LICENSE.txt` in each folder says. Where the app shows road distances it credits "© les contributeurs d'OpenStreetMap", linked to [openstreetmap.org/copyright](https://www.openstreetmap.org/copyright). `stations.json` is kept apart from the tiles: the stations are the Régie's, not OpenStreetMap's.

## Run it yourself

```sh
python3 -m venv /tmp/osm && /tmp/osm/bin/pip install osmium==4.3.2
curl -LO https://download.openstreetmap.fr/extracts/north-america/canada/quebec.osm.pbf
curl -LO https://download.openstreetmap.fr/polygons/north-america/canada/quebec.poly
mkdir -p /tmp/raw && /tmp/osm/bin/python -I scripts/roads/read_osm.py quebec.osm.pbf /tmp/raw
node scripts/roads/build.mjs /tmp/raw quebec.poly public/data/stations.json /tmp/roads
node --test "scripts/roads/*.test.mjs"   # the rules and the format
```
