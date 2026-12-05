# The detour's fuel counts town and highway driving apart, and the ranking waits half a second for road distances

With road distances (ADR 0008) we know not only how far a station is, but on which roads: the fastest route to a station 7 km away across Québec City is 3 km of autoroute. A car does not burn the same on both: Natural Resources Canada rates each model in town and on the highway, and a regular car burns about a third more in town. The project owner decided (December 2026) that the detour's cost uses that.

## The rule

```
litres of a trip = town km × town consumption + highway km × highway consumption
detour cost      = (litres to the station − litres to the reference) × 2 × reference price
```

The × 2 is the default, "Aller-retour"; with "Aller simple" in the settings it is × 1 (see [behaviour.md](../design/behaviour.md), "Real savings").

- **Highway driving** is a road driven at 80 km/h or more: in our road tiles, a road whose driving speed by OSRM's rules is 60 km/h or more (a posted 80 km/h and up, taken at 80 %, or a motorway, expressway or main road with no posted limit). Natural Resources Canada's highway test is "a mixture of open highway and rural road driving" averaging 78 km/h; its city test is stop-and-go traffic averaging 34 km/h with 23 stops. A rural road at 90 km/h is driven like the highway test, not the city one, so counting only motorways and expressways as highway would charge country detours as town driving. Ramps usually count as town driving (20 to 45 km/h when no limit is posted): they are short, and the car speeds up on them; like any road, one posted at 80 km/h or more counts as highway. The flag is set per road when the tiles are built (`scripts/roads/profile.mjs`, `HIGHWAY_FROM_KMH`).
- **One number by default.** People know one consumption, if any. From the average they set, the pair is worked out as for a regular car: the combined rating is 55 % city and 45 % highway, and the median city-to-highway ratio of the 2025 ratings is 1.32 (669 conventional models; 1.31 over 576 in 2026; the few that burn less in town, hybrids, left out). 8,0 L/100 km is 8,98 in town and 6,80 on the highway, which average back to 8,0.
- **The pair, optionally.** A hybrid burns less in town than on the highway, the opposite of the usual gap; one average cannot say that. The settings offer "Ville et route", two numbers filled in from the average the first time. After that the two are independent: switching only changes which one counts and never changes the other's numbers (a hybrid's pair is not worked out again from the average, nor the average from the pair). With the pair in use, a distance whose roads are not known burns the pair's 55/45 average. A car picture sets the average and switches to it.
- **Estimated distances** (no road distance known) burn the average: we do not know their roads.
- Both distances, there and back, are the same route: we measure one way, as before.

The amount on a card is still the price saving minus the detour cost, each rounded to whole cents (unchanged). The detour line's kilometres and its cents can now point different ways (a station farther by the highway can burn less than the town route to the reference); the line says which way the kilometres go, and the amount what the fuel costs.

## When the distances arrive

The road distances come from a worker and sometimes from the network: on a first visit in Montréal, 0,8 MB of tiles. A ranking that changes under the person's eyes is worse than one that comes a moment later, but waiting with an empty screen is worse still. So a new ranking waits up to half a second for its road distances, showing what it showed before (nothing, an overview, the ranking from 150 m back); after that it shows with estimates, marked "≈", and takes the road distances when they come: rows slide to their new places and amounts roll, as when the litres change. The card in front is kept in front, as a selected card is, because it is what the person is reading. The search radius, the closest station and how far a reference can be are all decided on road distances when they are known.

## Considered options

- **Motorways and expressways (and their ramps) as highway, everything else as town**: simpler to say, but it charges a 20 km detour on a rural route at 90 km/h as stop-and-go driving, about 30 % too much.
- **One consumption for all roads**: what the app did. It undercharges town detours (9,0 against 8,0) and overcharges highway ones (6,8), so it favours the station across town over the one down the autoroute.
- **A fixed pair of town and highway numbers, or a choice of car models**: rejected; one average is what people know, and the pair is there for those whose car differs.
- **Show the estimate at once and swap in the road distances**: rejected; the first answer would often be wrong for a moment, and the cards would reshuffle on every opening. Half a second is short enough not to be noticed when the tiles are cached, which is every visit after the first in an area.
- **Wait for the road distances however long they take**: rejected; on a slow network the first visit would show nothing for seconds.

## Consequences

- Detours in town cost about 12 % more than before (8,98 against 8,0 L/100 km), highway detours about 15 % less.
- Hybrids should set their pair; with one average they are charged as a regular car.
- The settings' control for the pair is a minimal one, waiting for its design.
