# Road distances are measured on the phone, from road tiles we build from OpenStreetMap

Until now a station's distance was the straight line multiplied by 1.3, always shown with "≈". Against 69 trips from real positions to real stations, measured by a routing engine (OSRM, fastest route), that estimate was off by 10 % in the middle and by 24 % or more for one trip in ten; across the St. Lawrence it was off by three quarters (Saint-Roch to a station in Lévis: 7,1 km estimated, 29,7 km by the bridges). Savings depend on the detour, so the ranking was wrong exactly where people cross a river or a highway.

The project owner decided (December 2026) that distances are real road distances, computed by us, on the phone, with no server of our own, no paid service and no key:

- A GitHub job builds the road network of Quebec from OpenStreetMap every three months, cuts it into tiles of a quarter of a degree (about 1 300 tiles, 3,3 MB in all), and publishes them as a release; the site serves the newest ones (`docs/roads.md`).
- The app downloads the tiles around the starting point (the search radius plus 5 km), keeps them in the browser's cache, and finds the route to every station in one search, in a worker so the screen never waits for it.
- The route is the **fastest** one, as a GPS app picks it, because "Y aller" opens Google Maps or Waze and people follow it: our kilometres have to match theirs. The rules (speeds by road type, posted limits, access, one-ways, barriers, traffic lights) are those of OSRM's car profile, a well-tested open-source router, rather than speeds of our own.
- Where there is no road distance (tiles still loading or missing, a station no road reaches, a route that might be faster through Ontario, New Brunswick or the United States), the app shows the estimate as before, with "≈". Only estimates carry "≈".

Measured on the 69 trips with the tiles published on 4 December 2026: median error 0,6 % (was 10 %), 59 of the 68 measured within 5 % (was 21 of 69). The trips we miss most are ferries, which we leave out (the Lévis–Québec ferry is 10 km where the bridges are 35); one Gatineau trip is given the estimate because a way through Ottawa might be faster.

## Considered options

- **A routing service (OSRM's demo, OpenRouteService, Google, Mapbox)**: rejected. A demo server is not for production use, the others need a key or cost money, and each would see every person's position. A key cannot be kept secret in a static site.
- **Our own routing server**: rejected. Jauge has no server (ADR 0001) and is a hobby project.
- **The shortest route instead of the fastest**: rejected after measuring. It was within 5 % for 34 trips of 69; the fastest route for 58 of 67. People drive the fastest one.
- **Speeds of our own per road type**: tried in the feasibility study (49 of 69 within 5 %). OSRM's profile is better tested and does better.
- **One file for all of Quebec**: rejected, 3,3 MB before the first answer; tiles around the person are 0,05 to 1 MB.
- **Turn costs and turn restrictions**: left out for now; they need a search over turns, a bigger and slower network on the phone, for a small gain on these trips.

## Consequences

- The tiles are OpenStreetMap data under the ODbL: published with their licence, and credited in the app wherever road distances are shown.
- The tiles are three months old at most. A new road can be missing for a while; a closed one can still be used.
- The first search in a new area waits for its tiles (0,05 to 1 MB); the estimate shows meanwhile.
