# The cities people know are told by their official population

Superseded by [ADR 0007](0007-a-place-weighs-its-number-of-stations.md): a place now weighs its number of stations, and the population list is gone.

On the map, where two price bubbles would overlap, one at least 5 ¢/L cheaper used to keep the space, whatever the size of its place. That let a village hide a city: Saint-Roch-de-l'Achigan at 131,5 took the place of Terrebonne at 142,9, and a suburb one cent cheaper took Laval's. A map that does not name Montréal, Laval or Terrebonne is hard to read, whatever it says about prices: people find their way by the cities they know. So a city people know by name is now never hidden by the bubble of a place they know less, and the price rule only decides between places known as well as each other.

"Known" had to be something we can point to, not a list picked by hand. We use the population the Québec government gives each municipality in its Répertoire des municipalités (ministère des Affaires municipales et de l'Habitation, open data, CC BY 4.0), which carries the figures of the yearly population decree:

- a **known city** is a municipality of 40 000 residents or more: 30 today, from Montréal (1 913 561) down to Boucherville (42 067);
- a known city is better known than any place that is not one, and than a known city less than half its size: Laval next to Saint-Eustache, Longueuil next to Boucherville;
- two known cities closer in size than that (Terrebonne and Repentigny), or two places that are not on the list, are known as well as each other: there the 5 ¢ still decide, then the number of stations, then the price.

Why 40 000: the list has a gap there. Boucherville has 42 067 residents and the next municipality, Côte-Saint-Luc, 37 875. Above the line are every city the project owner named (Montréal, Laval, Terrebonne, Longueuil, Gatineau, Québec, Sherbrooke, Lévis, Trois-Rivières) and the centres of most regions (Saguenay, Drummondville, Rimouski, Shawinigan, Victoriaville, Rouyn-Noranda); below it the list turns into a long run of suburbs.

The list is a file written by a script (`npm run cities` writes `src/app/domain/knownCities.ts`), to be made again once a year when the decree changes. The threshold and the "half its size" rule are one constant each (`KNOWN_FROM` in `scripts/cities/make.mjs`, `CLEARLY_BIGGER` in `src/app/domain/areas.ts`).

## Considered options

- A list picked by hand: rejected, nobody could say why a city is on it or not.
- The number of stations in the town, which the app already has: rejected, it is what the old rule used, and it follows how a bubble happens to be cut at each zoom, not the city (the far end of Terrebonne speaks for six stations).
- 100 000 residents or more only (the eleven biggest cities): rejected, it leaves out cities everyone in their region knows (Drummondville, Saint-Jérôme, Granby, Rimouski), which a cheaper village could then hide.
- Two classes only, known or not: rejected, a suburb of 50 000 on the list could then hide Montréal by being 5 ¢ cheaper.

## Consequences

- A cheaper village next to a known city can be left without a bubble from far out. Its price is still there: stepping in on the city's bubble breaks it apart, and the village shows.
- A bubble named after a part of a city (Anjou, Chomedey) is not the city, and is treated like any other place.
- Some towns that are the centre of their surroundings are under the line (Val-d'Or, Alma, Sept-Îles, Joliette). They are usually the biggest place around and keep their bubble by the number of stations, but a village 5 ¢ cheaper can still take it.
- Population is not fame: a suburb of 45 000 is on the list and a well-known resort town of 10 000 is not. It is a figure anyone can check, and it is right for the cities that matter most here.
