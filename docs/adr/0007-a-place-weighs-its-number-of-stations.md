# A place on the map weighs its number of stations

Supersedes [ADR 0006](0006-known-cities-are-told-by-their-population.md).

Where two price bubbles would overlap, one has to give way. ADR 0006 let the cities people know by name keep their bubble, and told them by their population in the Québec government's list of municipalities. It worked for Terrebonne and Laval, but it brought in a second source of data to keep up to date, a line at 40 000 residents that left out the centres of whole regions (Val-d'Or, Alma, Sept-Îles, Joliette), and an "is it a known city" test that made the rule hard to explain.

A place now weighs how many stations it has in our own prices, all fuels together, so its weight does not change with the fuel shown or the zoom:

- a bubble named after a town, and each far end of a town named after it again, weighs the whole town's stations;
- a part of a town (a borough, a sector) weighs the town's stations that are nearer its name than the middle of the town or any other part's name. Anjou is not Montréal.

Where two bubbles would overlap:

1. a place that **outranks** the other keeps the space, whatever the prices: it has at least three times the stations, counting 2 more on each side (`(a + 2) ≥ 3 × (b + 2)`). Terrebonne (31) outranks Saint-Roch-de-l'Achigan (3), Laval (71) outranks Saint-Eustache (18); 3 stations against 1 is not enough. Because it is a fixed ratio, it is an order: what a place outranks, everything that outranks it does too;
2. otherwise the one at least 5 ¢ cheaper keeps it (Saint-Roch-de-l'Achigan at 131,5 before Saint-Lin–Laurentides at 155,9). Montréal is not three times as big as Laval, so Laval can take its space when it is clearly cheaper: the project owner chose that, rather than a special case;
3. otherwise the clearly bigger one, then the cheaper.

The one that loses slides aside, up to 48 px, before it is hidden: a cheap small place next to a big one usually stays on the map, beside it. And from far out only busier places get a bubble at all: at least 5 stations with the whole valley on screen, then 4, 3, 2, and any place from zoom 9.5. A map of Abitibi from far out shows Rouyn-Noranda, Val-d'Or and Amos, not a scatter of hamlets.

The numbers are constants in `src/app/domain/areas.ts` (`CLEARLY_BIGGER`, `COUNTED_MORE`, `minWeightAt`), worked out on the prices of 1 December 2026 across the province.

## Considered options

- **Population from the Québec government's list (ADR 0006)**: rejected. A second dataset to refresh by hand each year, a threshold that has to be argued, and the rule then had two tiers (known or not) on top of the price rule.
- **Population from OpenStreetMap or Wikidata**: rejected. Patchy for small places, written by anyone, and another source to read and keep up to date.
- **The rank the base map gives each place name**: rejected. It is about how to draw labels, not how big a place is, and it changes with the map's style.
- **The number of stations a bubble speaks for at that zoom (the rule before ADR 0006)**: rejected. It follows how a bubble happens to be cut at each zoom, not the place: the far end of Terrebonne spoke for six stations. Counting the whole town, the same at every zoom, fixes that.

## Consequences

- No list of cities, no population, and no code that names a place: the weight comes from the prices the app already has, and follows the stations as they open and close.
- Busy places are not always famous: a suburb with many stations along a highway weighs more than a well-known resort town with few. Where it matters, the 5 ¢ rule and sliding aside still keep a cheaper small place on the map.
- Some remote areas look empty from far out. Stepping in shows them.
