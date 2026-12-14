# Gatineau to Montréal

This offline sample is from Jauge’s published road tiles, build `2026-12-03-c101ec5a`, © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), [ODbL](https://opendatacommons.org/licenses/odbl/1-0/).

The worker test uses the same departure, arrival and pumps as the original measurement on the complete tiles. Prices are fixed for the test. This checks for changes to Jauge’s routing and fuel calculations. It does not verify navigation against a second routing service.

To reproduce the sample, use the tiles requested by the trip worker for the endpoints in [worker.test.ts](../../../src/app/roads/worker.test.ts). As in [fixture.mjs](../../../scripts/roads/fixture.mjs), assemble the tiles and cut the retained roads into tiles again. Keep border junction flags, roads of classes 0–5, and all streets whose first junction is within 0.015 degrees (Euclidean distance in latitude and longitude) of either endpoint or either pump. The station matches from the complete tiles do not apply to this reduced road network. The worker locates the pumps by their coordinates.
