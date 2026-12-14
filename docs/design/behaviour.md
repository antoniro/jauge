# How Jauge behaves

This is the companion to [`DESIGN.md`](../../DESIGN.md). That file says how things look; this one says what they do. Words in **bold** on first use are defined in [`GLOSSARY.md`](../../GLOSSARY.md).

Every rule here was tried in throwaway mockups and agreed with the project owner in November 2026. The screenshots come from those mockups. The last section lists what the app still approximates.

## The screens

| Screen | What it is for |
|---|---|
| First open | Says what Jauge does and asks where to look |
| Tour | A few pointers over the main screen, once |
| What is new | Something added since, told once to those who knew Jauge before it |
| Main screen | The map, the best stations as cards, the full list |
| Unfolded card | One station's details, in place (on a computer, also under a row of the list) |
| Place search | Look somewhere else |
| Settings | Your car, your radius, your preferences; who made Jauge |
| Report a price | Tell the Régie a price is wrong |

There is no separate station page and no navigation bar. Everything happens on the main screen.

## Real savings

For the chosen **fuel type**, every station is compared with the **reference station**:

```
price saving = (reference price − station price) × fill volume
detour cost  = (litres to the station − litres to the reference) × trips × reference price
litres       = town km × town consumption + highway km × highway consumption
real savings = price saving − detour cost
```

- *Extra distance* is how much farther the station is than the reference. It is counted there and back by default (*trips* = 2), for someone who goes to fill up and comes back. Set to "Aller simple" (see "Settings"), it is counted once (*trips* = 1), for someone on their way somewhere: a station ahead on their way costs about nothing extra and one behind them the whole round trip, so one way is about right on average, though not for a given station. The detour line always says which one counted ("aller-retour" or "aller simple"). Finding the best station on the way to a destination is the real answer to that case, planned in [issue #2](https://github.com/antoniro/jauge/issues/2).
- A station's distance is its **road distance**: the length of the fastest route from the starting point, as Google Maps or Waze would pick it, measured on the phone from OpenStreetMap's roads ([ADR 0008](../adr/0008-road-distances-on-the-phone-from-our-own-tiles.md), [`docs/roads.md`](../roads.md)). A station across the river from Saint-Roch is 29,5 km away by the bridges, not 7,1 km.
- The litres a trip burns count each kind of road at its own consumption: highway driving (roads driven at 80 km/h or more) burns less per kilometre than town driving ([ADR 0009](../adr/0009-fuel-by-road-type.md)). The person sets one average; town and highway are worked out from it as for a regular car (8,0 on average is 9,0 in town and 6,8 on the highway), unless they set both themselves (see "Settings").
- A station closer than the reference has a negative extra distance: the person would have driven to the reference anyway, so the driving they skip is money saved, and the detour cost is negative. This only happens with a position and a picked reference. The default reference is the closest station, and in a place the reference is where distances start, so nothing is closer than either.
- Where there is no road distance, the distance is the **estimated distance**, the straight line multiplied by 1.3, shown with "≈", and its detour burns the average consumption: while the road tiles load, for a station no road reaches (an island, a road cut off), when the site has no road tiles, and when a route through Ontario, New Brunswick or the United States might be faster than any inside Quebec. Only estimated distances carry "≈". A detour line mixing an estimate with a road distance carries it too.
- Defaults: 50 L, 8 L/100 km.
- Real savings can be zero or negative. Amounts are written from what the person pays, compared with the reference: "−1,35 $ sur ton plein de 50 L" when they pay less (green), "+12,06 $ sur ton plein de 50 L" when they pay more (red), "0,00 $ sur ton plein de 50 L" when it makes no difference. The words stay the same and always say the litres the amount is for (on the narrowest phones, 320 px, they shorten to "sur 50 L"); the sign and colour give the direction. A plus never means a saving. The list shows the same signed amounts. The unfolded card's two lines add up to the amount: the price difference ("−2,00 $") and the detour ("+0,65 $"). For a station closer than the reference, the second line is the driving saved instead: "Moins de route", "30,8 km de moins, aller-retour", "−3,67 $". Because each road burns its own fuel, the line's kilometres and its amount can point different ways: a station farther by the highway can cost less fuel than the town route to the reference ("Détour", "2,0 km de plus, aller-retour", "−0,05 $").
- Amounts are rounded once, to whole cents, half a cent away from zero (so a gain and a loss of the same size read the same): the price saving and the detour cost each, and the real savings are the one minus the other. Everything uses these cents: the card, the two lines (which therefore always add up), the list and its bars, the ranking, the best fill-up, and the three states of the reference's card (0 ¢, 1–49 ¢, 50 ¢ and up). A station that saves 0,00 $ is not better than the reference: on equal cents the reference ranks first, and a 0,00 $ row has no bar. Every metre counts: with 25 L of Super at 20 L/100 km, 47 m there and back costs 2 cents, so a 50-cent price saving is really 48 cents — "Bon choix" rather than "Il y a mieux". When such a distance would be written "0,0 km" next to cents it costs or saves, the line says "moins de 0,1 km" instead, without "≈": it is not a rounded figure. The second line says "Moins de route" when the station is closer, "Détour" otherwise; a station a few metres closer that saves no cent of driving reads as no detour at all ("Détour", "0,0 km de plus, aller-retour", "0,00 $"), not "Moins de route 0,0 km de moins".
- Stations within the **search radius** are ranked from the highest real savings down. The radius is 10 km by road, widened to 25 km when fewer than five stations are found, unless the person sets it. It is counted in road kilometres: "à moins de 10 km" leaves out a station 3 km away in a straight line but 22 km by the bridges.

### When road distances arrive

- A new ranking (the app opens, "Ma position", a station tapped in a place, the person drives 150 m on) waits up to half a second for its road distances, as far as the area compared reaches (in Auto, 25 km when 10 km by road holds fewer than five stations). Until then the screen stays as it was: nothing yet on first opening, the place the person was looking at, or the ranking from where they were.
- If they take longer (the first time in an area, on a slow network: the tiles around Montréal are about 0,8 MB), the ranking shows with estimated distances, with "≈", and the road distances come in when they arrive: the list's rows slide to their new places and the amounts roll, as when the litres change. The card in front stays the card in front, whatever the new ranking, also when they come in two steps (the first ones widen the area, Auto from 10 to 25 km, and the wider ones follow), even when its road distance puts it past the limit of a reference: the others take their places around it (the best fill-up's "Meilleur plein" shortcut appears on it if it is no longer the best). It stays there until the next starting point, until the person changes what is in front (another card tapped, another fuel, a reference picked), or until new prices take its price for the fuel away: then it is let go at once, even while road distances are still to come, and its price coming back does not bring it back to the front. Unfolding it or opening its price report keeps it there. A card the person had selected or unfolded before the road distances came stays in front the same way, still open.
- A picked reference the person has driven too far from is dropped on the road distances from where they are now, once those are in, not on the estimates: one whose estimate is past the limit but whose straight line is not is measured by road first.
- When some of the tiles around cannot be downloaded (or the list of tiles itself, while the network or the site fails), the distances still to measure stay estimated rather than send routes the long way round the missing piece (road distances already measured from the same spot stay), nothing is let go on those estimates, and the app tries again a minute later. A picked reference with no price for the fuel chosen is still let go at once: no road distance can bring it back, so going back to its fuel does not bring it back either. A page left open while newer tiles were published takes the new ones as soon as an old one is missing.
- The tiles are kept in the browser, so the next visit in the same area has its road distances at once.
- The person would drive to the reference anyway, so every station on this side of it, and the ones around it, can be the better fill-up. When the reference is picked, or lies beyond the radius (in the countryside the closest station can be 30 km away), the area compared reaches past the reference by the search radius, in whole km: a reference picked 23,2 km away with a 10 km radius compares every station within 34 km. In the countryside that can go past 50 km: with the closest station 51 km away, a cheaper one at 52 km is compared. It stops at the limit below, though: a station past it is too far to drive for, so it is not compared and gets no card (a far pick once compared a Costco 84 km away, whose card offered "Ma référence", which then set the position aside). The count line gives that distance and counts the stations within it, so "141 stations à moins de 29 km" is true both ways: every station that close is listed, and none farther.

The best-ranked station is the **best fill-up**. It is the one orange thing on the screen.

## Reference station

The reference is the station the person would have gone to anyway.

1. By default it is the closest station that sells the chosen fuel.
2. The person can pick another one. On a phone, tapping a station that has no card (a grey dot, a light price tag, or a list row outside the first twelve) makes it the reference. So does "Ma référence" in any unfolded card, and on a computer that button is the only way: a click there only selects a station (see "On a computer").
   - With a position, a station more than 50 km away (the widest search radius) is not where the person would go anyway: past that, the driving there and back costs more than any price gap, and crediting every nearby station with that trip gave a station 2,7 km away 82,34 $ of savings. In the countryside, where the closest station is itself nearly that far, the limit is never stricter than the default reference: it is the closest station's distance plus the search radius, in whole km like the area compared, when that is more than 50 km (at 47.26, −71.86 the closest station is 51,1 km away, so Saint-Raymond at 52,4 km can be the reference; the limit there is 77 km, as far as the closest station's list reaches). The same limit decides everywhere: tapping a station, "Ma référence", the stations compared and given a card, and a reference left behind (below). Tapping a station past it, or "Ma référence" on it, makes it the **starting point** instead, exactly as if the person had chosen its town by hand and tapped it there (see "Position and place"): savings are measured from it, the place chip shows its town, and the × returns to that town's overview. "Ma position" in the place search comes back to the position; the next visit still starts from the position.
   - A reference picked while near is dropped once the person has driven past that limit from it: the closest station is the reference again. It stays dropped: driving back toward it does not bring it back, and one picked near the limit does not come and go as the position wobbles. The same goes for a pick that stops counting for any other reason: a smaller search radius that puts it past the limit, a fuel it does not sell, new prices without its price, or a fuel no station sells at all, so that nothing is ranked. The rule is simple: a pick is kept only while what is on screen uses it as the reference. It is forgotten then, so putting the radius or the fuel back does not bring it back without a word (at 47.26, −71.86, Saint-Raymond's Esso picked at 56,3 km came back with the radius set to 5 km and back to Auto, and the best fill-up went 5,50 $, 4,67 $, 5,50 $; in Brossard, Shell La Prairie picked for regular came back after a switch to diesel while no diesel price was known, and the best fill-up showed 16,00 $ instead of 2,58 $ against the closest station).
3. A picked reference goes to the front of the cards with a "Ta référence ×" label. The × returns to the default reference; the card of the station that was released stays in front, compared with the default reference, even when it now ranks too low for a card or lies beyond the area compared (it is then not in the list). It keeps that card until another station is selected, or until it lies past the limit of a reference (a smaller radius): then it is let go, as below.
4. The reference's card does not show "0,00 $": its answer, in the place of an amount, is whether going elsewhere is worth it, in three states:
   - **"Il y a mieux"** ("autour" on a computer) when the best fill-up beats it by 50 cents or more;
   - **"Bon choix"** with **"à quelques sous près"** (on two short lines beside it) when the best fill-up beats it by 1 to 49 cents;
   - **"Rien de mieux"** ("autour" on a computer), as large as an amount, only when nothing at all saves even a cent.

   In both of the first two states, the headline words are set smaller, because the answer is the row under them: a box in the solid orange of the best fill-up, showing that station — its badge, then its name with its price under it in a white pill ("133,1 ¢/L"), and at the right end what it saves in large figures ("−1,53 $", or "−0,30 $"), then a chevron. A name too long for the box is cut short; the saving always shows whole. On this card the price to look at is that station's, so the reference's own price pill is a step smaller than on other cards. The saving rolls like any other amount when the litres change. Tapping the box leads to that station's card. The amount sits in that row, never in the headline, so it can't be read as the reference's own. With "Rien de mieux", the row under a picked reference shows the proof: the next station and what it would cost ("la suivante +4,34 $"). On the default reference with nothing better, the row says why it is the reference: "La plus proche de toi".
5. Tapping a station that already has a card only brings that card forward. It does not change the reference. On a computer that goes for every station of the list: one ranked too low for a card gets one while it is selected, compared with the reference like any other.

Everything recalculates against the reference at once: cards, list, map.

The reference is always marked: an outlined "Référence" sign on the map, an outlined label and price on its card, an outlined tag in the list. Every other card says what it is compared with ("vs Petro-Canada 141,9"); tapping that row goes to the reference. Every row that leads to another station's card ends with a chevron pointing right ("vs" the reference, the orange row, "la suivante"); a row that only states a fact has none.

## Position and place

Jauge never pretends to know where the person is.

**With a position** ("Ma position", from the device): the map shows a dot where the person is. Distances and detours start there. While the app is in view, the position follows the person as they drive: once they have moved 150 m or more, distances, savings and the ranking start from where they are now. Smaller moves are ignored, since a position given without GPS wobbles by tens of metres while standing still and the list would only jitter (150 m of driving changes a detour by about 4 cents). A picked reference, the card in front and whatever is open stay as they were, except a reference left beyond the limit (see "Reference station"); choosing "Ma position" again does the same. Once a card's details or its price report are open, that station stays in front even if another becomes the best fill-up as the person moves. The map moves only when the person asks it to (see "The map"). As they drive, or when new prices arrive, the dot, the dotted line and the signs follow, but the map stays where the person left it, even when new prices bring another station in front; it frames again when they select a station or choose "Ma position" (even standing still, after they moved the map away). Where the map left clear is too thin to frame the person and the station together (a phone held on its side, under the cards), it centres on the person in what is left. While the app is hidden the device is not asked.

**With a place chosen by hand** (from the search, or "Chercher ici"): there is no dot and no ranking at first. The person sees an **overview**:

![Overview of a place](img/overview.webp)

- the map fitted to the place;
- every station's price, the way the map shows stations without a card (light tags up close, town bubbles further out), except the lowest of all, which takes the orange sign, since nothing is ranked yet. No other station gets a solid sign: black means a station has a card. Until December 2026 the eight lowest got black signs, which read as a ranking that did not exist, and a bubble beside one could show a lower price from outside the place;
- the list sorted by posted price, one line per station: the stations the map of the place shows, and any other within the search radius of its middle;
- no cards.

Tapping a station there makes it the **starting point**: it becomes the reference, and distances and savings are calculated from it as if the person were standing there. The cards appear. (On a computer a click only selects the station, and "Partir d'ici" on its row does this: see "On a computer".) The × on "Ta référence" returns to the overview. The map then only steps back: it zooms out around the middle of what the person is looking at, as far out as the place is shown in its overview, and does not travel back to the middle of the place. Already that far out, it does not move.

In a place, the reference and the starting point are always the same station. Tapping another station without a card moves both to it, and so does "Ma référence" in an unfolded card. If the person switches to a fuel the starting point does not sell, the screen returns to the overview for that fuel; switching back brings the starting point back.

![After choosing a starting point](img/anchored.webp)

"Chercher ici" appears when the person has moved the map until their own spot has left the screen. It opens an overview of what they are looking at.

If the device refuses to give a position, the place search opens. The same happens if the person takes the permission back while the app is following them: nothing is calculated from where they were any more. That holds too when they choose "Ma position" and the device refuses before the app has noticed; when the device only cannot find them, the last position stays.

## The map

What the map shows depends on how far out it is zoomed:

| Zoom | Stations with a card | Other stations |
|---|---|---|
| Close | Solid price signs standing on their dot | Light price tags over their dot |
| Middle | Solid price signs standing on their dot; from further out, only the best, the reference and the selected one keep their sign, the others their dot | Dots, plus one bubble per town, or per named part of a big town, with its lowest price |
| Far (the whole province) | No sign: only their dot | One bubble per administrative region with its lowest price |

- Every station that sells the fuel has a small dot where it really is, at every zoom, whether it has a card or not. A price stands above the dot: a light tag for a station without a card, a solid sign for one with a card, lifted so that its pointer ends on top of the dot. Until December 2026 a station with a card had only its sign, and from further out nothing at all once the sign was gone.
- Wherever signs are shown (every zoom but the whole province), the best fill-up's sign is on the map, and nothing is ever drawn over it. Everything else makes way: the selected station's sign and the reference's move to another side of their station (and pick a side that keeps them out from under the cards and the edges of the map, when one is free), another station's sign shrinks to a dot, a town's or a region's bubble slides aside or steps back, a light tag steps back. Selecting the station next to the best one used to take the orange sign off the map: the selected sign came first and covered it.

- "Close" also starts as soon as the screen holds few enough stations to read every price (about 55): on a phone, or in the countryside, that comes earlier than in a city on a large screen. While the person moves the map, it only goes back to bubbles once the screen holds clearly more (70), so panning at the edge doesn't flicker. The same margin holds while the app glides the camera somewhere (a station, a place or "Ma position" framed), so nothing flips back and forth on the way; once there, the view it landed on decides alone (up to 55: prices), so the same view always looks the same, whatever the map showed before. A window that changes size is not the person moving the map: after the app framed a view, the new size decides alone too. It never starts further out than a town and its surroundings (about 35 km across a phone): from there on the map shows town bubbles, however few stations the screen holds.
- The light price tags are as readable as the signs: full-contrast text, same size, with a fine outline so they stand apart from the map in the dark.
- A bubble only advertises a price found around it. Stations are grouped by the town their address ends with, not by administrative region: a region is far too big to say where a price is (Montérégie runs from Saint-Zotique to Saint-Jean, and in 10 regions out of 17 the cheapest station was more than 20 km from the region's bubble). Region bubbles are kept for the whole province only, where they are all there is room for.
- A town is one town however its stations spell it. The Régie writes some addresses in capitals, drops an accent or shortens "Saint" now and then: the names are written the way French place names are ("Saint-Roch-de-l'Achigan", "Val-d'Or", "L'Île-Perrot": small words inside a name in lower case), and the spelling most of a town's stations use names it.
- The groups follow the zoom. From far out, towns close together share a bubble; up close, a town wider than a bubble reaches is cut into parts. At any zoom a bubble's stations are within about a bubble's width of each other on screen: 20 km at the furthest, 10 km one zoom level closer, 5 km the next, about 1 km in town.
- A bubble is named after the place most of its stations are in, not after its cheapest station: the town with the most stations in the group (of two with as many, the bigger town). From far out that is the big place people know (Montréal, with Laval and Longueuil inside it at the furthest), not the village that happens to be cheapest. The bubble sits in the middle of that town's stations, and its cheapest station is never farther from it than a bubble reaches.
- A town's name is written once, in the middle of the town. Its other parts take the name of the borough or sector they are in, and sit where the base map writes that name: Rosemont, Verdun or Anjou in Montréal, Chomedey in Laval, Sainte-Foy in Québec, Chicoutimi and Jonquière in Saguenay. Each of those names is also written once: the cheapest stations around it give the price, and the bubble speaks for all of that part of town. So a dense city gets bubbles like everywhere else, each under a name of its own.
- Those names come with the app, not from the base map as it draws: it only writes them from close up, and only some of them on a crowded screen. They are the names the base map itself has for the parts of the towns that are wider than a bubble (about 120 of them), kept in a data file that a script writes (`npm run parts`). GitHub runs it again each month on the latest stations, and saves the file only when a name changed. Two names of one town less than 1 km apart are both left out (they are voting districts or blocks, not parts people tell apart), and so are the few names in a short skip list (`scripts/parts/skip.json`). A double name keeps its first half ("Rosemont–La Petite-Patrie" is Rosemont), unless a town already has it ("Mercier–Hochelaga-Maisonneuve" is Hochelaga-Maisonneuve, Mercier being a town on the south shore).
- Where a town has no named part (Brossard, or the far end of a town stretched along a road), the town's name is written again there only when its price is lower than the one in the middle, or a long way from it (about a phone's width); otherwise the town's bubble speaks for those stations too. And whatever the map holds, a name is on screen once at a time: of two bubbles with the same name, only the cheaper is shown.
- From far out the map shows only the busier places, so it is not a carpet of villages: a bubble needs a place of at least 5 stations with the whole valley on screen (under zoom 8), 4 with Montréal and its suburbs on a phone (from zoom 8), 3 (from 9), 2 (from 9.5), and any place from zoom 10, about a town and its surroundings. Until December 2026 it took 3 stations from zoom 8 and 2 from 8.5, so villages like Sainte-Martine (3 stations) crowded the view of Montréal. Empty-looking remote areas from far out are expected: stepping in shows them.
- What a place weighs is how many stations it has in our own prices, whatever their fuel, so it does not change with the fuel or the zoom. A bubble named after a town weighs as much as the whole town, and so does each far end of it named after the town again. A part of a town (Anjou, Chomedey) weighs as many of the town's stations as are nearer its name than the middle of the town or any other part's name: Anjou is not Montréal. Why stations and not population: [ADR 0007](../adr/0007-a-place-weighs-its-number-of-stations.md).
- Bubbles keep at least 40 px of map between them, so the map is not tiled with them. Until December 2026 they sat 3 px apart and a view of Montréal on a phone held about 30.
- Where two bubbles would be closer than that, a clearly bigger place keeps the space, whatever the prices: one with at least three times the stations of the other, counting 2 more on each side (31 stations against 3, 7 against 1, but not 3 against 1), or with twice the stations and at least 20 more (Montréal's 187 against Laval's 71, Laval against Terrebonne's 31, but not 16 against 6, where the price still decides). North of Montréal, Terrebonne at 142,9 (31 stations) shows rather than Saint-Roch-de-l'Achigan at 131,5 (3); Laval (71) is not hidden by Saint-Eustache (18), and Montréal is not hidden by Laval. Until December 2026 only three times counted, and Laval, 5 ¢ cheaper, took central Montréal's space.
- Otherwise one at least 5 ¢ cheaper keeps the space, whatever the size of its place: Saint-Roch-de-l'Achigan at 131,5 shows rather than Saint-Lin–Laurentides at 155,9. The 5 ¢ are counted on the prices as shown, to the tenth of a cent: 4,9 ¢ cheaper is not enough. Otherwise the clearly bigger one keeps it (about four times as many stations), and of two alike, the cheaper.
- The bubble that loses does not simply go: it slides out of the way, straight up, down, left or right, the shortest way that clears the signs and every bubble that wins over it, never more than 48 px in all (about its own height), so it stays over the place it speaks for. Where it lands, the bubbles it wins over make way, and may slide in turn. It slides there (DESIGN.md, "Price signs"). Only with no such move does it step back: Saint-Roch-de-l'Achigan at 131,5 stays on the map beside Terrebonne at zoom 8.5. A bubble that stepped back comes back when it has room again. The same bubbles always give the same answer, so nothing flickers as the map moves.
- Signs come first: a bubble never covers one. A bubble that a sign would stand on moves aside the same way, in the same single move as away from the bubbles, or steps back. It matters most in a place chosen by hand: the orange sign of its lowest price stands in the town itself, often right where the town's bubble is (with Montréal chosen, the island once had no bubble at all).
- A long name takes two lines ("Saint-Jean-" over "sur-Richelieu") instead of being cut short. So does a region's ("Saguenay-Lac-" over "Saint-Jean"); only a region name too long even for two lines keeps what comes before its first hyphen ("Gaspésie").
- The round "i" that opens the base map's credits (under the controls, on the right) is drawn over the map. No bubble and no light tag sits under it: a bubble that would slides aside or steps back, as it does for a sign, and a light tag steps back; each comes back once the map has moved it clear.
- Bubbles and light tags follow the map while it moves. During a drag or a zoom, which ones are shown is worked out again about ten times a second, not once the map has stopped, and a little past the edges of the screen, so the next ones are already there when the map brings them in. One that is still wanted stays as it is; one that arrives grows in and one that leaves fades out (DESIGN.md, "Price signs"); with reduced motion they appear and go at once.
- That is when the person moves the map. When the app takes it somewhere (a station selected, a place or "Ma position" chosen, the button back to the person, a bubble tapped), the prices and the bubbles step off the map for the way and come back once it is there, worked out for where it stopped: moved with it, they made a slow phone drop most of the glide's frames. The selected station's sign and the best one's stay and travel with the map, and so do the dots, the person's dot and the dotted line. A short move (a card unfolding) moves them with the map instead, and so does a glide that stays close in, a town and its surroundings or closer at both ends (zoom 11 and up): there are few prices and bubbles there, and seeing them all the way is worth the little work. A flight to another town rises on the way, so they step off for it all the same. With reduced motion the camera jumps, and nothing steps off.
- From further out than a town and its surroundings, the person's stations would pile up on one spot: only the best, the reference and the selected one keep their sign there; the others keep their dot. Over the whole province no sign is left, the orange best one included (decided in December 2026: one station's price says nothing about regions, and it sat on their bubbles); on a computer, a station pointed at in the column still shows its price there meanwhile.
- Tapping a bubble steps in around it: the map zooms in where the bubble is, and never travels across to somewhere else. It frames the bubble's stations, at least a good zoom level closer (so the bubble breaks apart into smaller ones, or into prices), with its cheapest station on screen. When the stations are too spread for that it frames the bubble and its cheapest station, and when even those are too far apart (a region bubble), it steps in on the bubble itself, close enough for the region's towns to show.
- The person's own best stations keep their signs and win the space; a bubble that would cover them moves aside, or is hidden when a small move is not enough. Where several of them are on one spot, the most important keeps its sign (best, selected, reference, then rank) and the others shrink to dots beside it.
- The selected station's sign and the reference's stay readable. When the place above their station is taken (the best station's sign, when the two stations are at one crossing, or from far out), the sign hangs under its station, or sits beside it, its pointer still on the station; when the two stations are on one spot at that zoom, it moves away a step at a time until it is clear, which puts it right under the other sign. Neither ever covers the best price: the best sign is placed first, then the selected one, then the reference.
- A dot is drawn whole and alone, or not at all. This goes for the dots that signs shrink to and for the small grey dots of the stations: one that would reach under a sign or a bubble, even by its edge, or would touch another dot (the person's own included), is left out. A sign stands clear of its own station's dot, so that dot shows; under another station's sign it is left out like any other. The sign or the dot beside it stands for both stations until the map is close enough to tell them apart; the light tags keep clear of the dots that signs shrink to. Of two grey dots that would touch, a station with a card keeps its dot (the better ranked of two), then the cheaper station; one that is left out fades away, and comes back the same way.
- The map moves only when the person asks it to. Asking is: selecting a station (its sign, its dot, its card, its list row, "Meilleur plein", a row that leads to another card), tapping the card in front, on a phone unfolding it, choosing a place or "Ma position", "Chercher ici", tapping a bubble, the button back to their position. The map then shows both the starting point and the selected station, with a dotted line between them, clear of the cards and controls, even when that station was already in front (new prices had brought it there while the map stayed put, say). When the selected station's card is compared with the reference ("vs" on it), the reference's sign is framed too, the map zooming out only as far as that takes; the best fill-up's sign is not. Where what is left clear has no room for all three, the map frames the first two. Clear means the whole sign, not just its dot: the room left around them counts the sign standing above its dot, the card's tab and the page dots, so the selected station's sign and the person's dot are never under the top controls or the cards; the map zooms out a little further when it must.
- Nothing else moves it: not a new position as the person drives, not new prices, not the litres, the fuel or any setting, not a position the device takes back, even when one of these puts another station in front (in Brossard, the map moved away, going from 50 L to 25 L makes Costco the best fill-up: its card comes in front, its sign turns orange, the line goes to it, and the map stays). The dot, the line and the signs follow; the map is where the person left it.
- Not even the first move to the person: on a slow phone the cards show before the map has loaded, and once it has, it goes to what is in front. If the person has already moved the map by then, it stays where they put it, and the button back to their position shows it is not on them.
- Nothing that opens or closes moves it. On a phone the sheets and the list cover it; on a computer the details open inside the column of stations and what opens from a control hangs over the map, so the part of the map left clear is the same in every state. (One thing is not a move of its own: when the window changes size, or the cards first appear on a phone, what the map was showing slides to the part now left clear, as long as the map is still where the last request put it.)
- Letting go of what the map was showing never sends it somewhere else. Releasing a starting point (the × on "Ta référence" in a place) zooms out in place (see "Position and place"); releasing a reference picked around a position leaves the map exactly where it is, since the released station keeps its card.
- A position with nothing ranked around it (no station sells the fuel) centres the map on the person.
- With a position, a round button on the map brings it back to the person: the map shows them again, with the selected station, exactly as choosing "Ma position" again does. Nothing else changes: not the reference, not the card in front, not what is open, and the device is not asked again. Its icon says where the map is: the target is filled in while the map is where it last put the person, and only outlined once they moved the map (a drag, a zoom, a tap on a bubble) or drove out of the part of the map left clear. In a place chosen by hand there is no position, so no button.
- The map is never rotated or tilted.

## Cards

The cards are the twelve best-ranked stations, best first, plus the reference if it is not among them, and, last, a reference just released that would otherwise have no card.

- Swiping the row, tapping a neighbour, tapping a sign on the map and tapping a list row all select a station. The map follows. Tapping the card already in front (outside its buttons) shows its station on the map again.
- On a phone the selected card sits in the middle of the screen, folded or unfolded. The edge of the card before it and of the card after it show on each side, so both can be tapped; the first card has nothing on its left, the last nothing on its right. The bigger the phone, the more of them shows: a thin edge on a small phone, about 40 px of each on the biggest ones, where the card stays a little narrower than the screen would allow so that they are plain to see. The row slides to the middle with the same spring whichever way it goes.
- On a phone, tapping the name row of the selected card unfolds it in place. Tapping it again, pressing Escape, or tapping outside folds it. (On a computer the round chevron button does: see "On a computer".)
- A selected station whose card goes away (a smaller radius puts it past the limit, new prices take its price away, nothing is ranked any more) is let go (when it loses its price, at once, without waiting for road distances still to come): its card folds and the first card comes in front. An open card never silently turns into another station's (at 47.26, −71.86, the released Petro-Canada rue George-Muir, unfolded, became Saint-Raymond's rue Saint-Joseph card when the radius went from Auto to 5 km, and came back with Auto), and putting the setting back does not bring it back.
- On a phone, going to another station while a card is unfolded keeps the new card unfolded. On a computer, selecting another station closes the details.
- Escape closes one thing at a time: an open sheet first, then the unfolded card, then the open list.
- Every card is the same height when folded: name, amounts, one comparison row, "Y aller".
- A selected card that is not the best shows an orange "Meilleur plein" shortcut. The best station's page dot is orange.
- "Y aller" always leads to the card's own station, and shows that station's badge after the words. On the reference's card it sits under the better station's row; the badge keeps it from being taken for the way to that station.
- "Y aller" opens directions in the person's maps app. The first time, it asks which one (Google Maps, Waze, Apple Plans); the answer can be changed in settings.

Unfolded, a card adds:

1. **Why this amount**: the price difference and the detour (or the driving saved), as two lines.
2. **The other two fuels** at that station.
3. **The price chart**: 7 days by default, 30 on request. Every price change shows, including several in one day. Sliding along the chart reads the price at any moment. On a computer whose window is at least 900 px tall, it is drawn taller.
4. **"Ma référence"**: makes this station the reference, or releases it. Around the person's position, beside it, **"Partir d'ici"**: distances and savings start from this station, as if the person stood there, and it is the reference too. It is for a station they drive past anyway: picked only as the reference, closer stations would count driving saved that is not. Its town becomes the place looked at, as for a station too far to drive for (see "Position and place"): the card folds, the place chip names the town, and "Ma position" in the place search brings the position back. The next visit still asks for the position.
5. **"Prix inexact ?"**, under them, quieter: opens the report sheet.

A card's and a list row's price is marked when it is **stale**: unchanged for 3 days or more, counted to when the prices on screen date from. A small clock and the days ("5 j") end the line under the station's name; the address or the town gives way. The map's signs do not carry it.

## The list

- Shows every station in the radius, ranked, two lines each, with a bar for the savings.
- On a phone it is a strip under the cards that opens over the map, by dragging or with "Liste". The top controls stay visible. Opening it shows rows immediately.
- Tapping a row selects that station and closes the list. Tapping the row that is already selected unfolds its card.
- The strip always shows the station count and the source of the prices.
- On a computer the list is one of the two views of the column, and a row only selects (see "On a computer").

## Top controls

- **Place chip**: where the person is looking. Opens the place search ("Ma position", then places).
- **Fill-up**: the fuel and the litres, the two things that say what the person is buying. They are one setting each for the whole app, so they live at the top, never on a card, and again in the settings.
  - **Fuel**: Régulier, Super, Diesel. One at a time. These are the three grades the Régie publishes, under these names (its "super" is 91 octane; mid-grade 89 and 94 are not published). The switch shows the words only: octane numbers under them were tried and made it cramped and uneven beside Diesel.
  - **Litres**: 10 to 120, in steps of 5.
- **Settings**.

The top is one row: the place chip on the left, the fill-up and the settings on the right (on a computer, the same row across the top of the map). The fill-up is one button that says both values ("Régulier | 50 L") and opens a small menu under it:

- The menu holds the three fuels side by side and, under them, the litres as − 50 L +. Both act at once: the button, the cards and the map follow while the menu stays open.
- Nothing in the menu closes it. A tap anywhere else, the button again, or Escape does.
- The tap that closes it does nothing more: it does not also press the card, the map, the list or the control that was under the finger. The next tap goes through.
- Escape closes the menu alone: a list or a card open under it stays as it was.
- It hangs over whatever is under the row, the map or the open list.
- With the keyboard, it opens on the fuel in use, the arrow keys change the fuel, and leaving it with Tab closes it.
- After a fuel is picked there, the screen takes the new fuel a fifth of a second later, once the marker has landed on it: ranking every station again holds the screen for a moment, and that moment must not fall in the middle of the marker's slide. With reduced motion there is no slide and no wait.
- On a small phone the button says less so that the place stays whole: no pump icon under 380 px, the fuel alone under 350 px (the litres are then one tap away, and on the card).
- On a computer the settings hang under their own button, right beside it: the menu and the settings never hang one over the other. Opening the menu closes the settings; with the menu open, the click on the settings button closes the menu like a click anywhere else, and the next one opens the settings.
- With a mouse, a press that closes the menu is followed at once by presses that count: the wait for "the tap that closes it" ends at the next press.

Changing fuel or litres updates every amount in place; numbers roll. Changing fuel brings that fuel's first card to the front (its best fill-up, or the picked reference) and closes a price report about the old fuel. With a card unfolded, the new first card unfolds in its place and is held in front like any card being read, so the next position cannot swap it for another.

## Settings

![Settings](img/settings.webp)

- **Ton plein**: the fuel and the litres, the same two as at the top of the screen. Changing them here or there is the same thing: the other place shows the new value at once.
- **Ta voiture**: "Consommation de carburant", then the two ways to give it, side by side: one average ("Moyenne", the default) or two numbers, in town and on the highway ("Ville et autoroute"). With the average: three drawings, each a range of consumption (up to 7, 7.5 to 9.5, 10 and more, in L/100 km), the highlighted one following the number, and a stepper for the exact number in steps of 0.5; under it, what the average comes to in town and on the highway ("Soit 9,0 L/100 km en ville et 6,8 L/100 km sur l'autoroute."). With the pair: a stepper for each, named on its left ("Ville", "Autoroute"), filled in from the average the first time (9,0 and 6,8 for 8,0); under them, the average they come to ("Soit 8,0 L/100 km en moyenne."), weighted 55 % town and 45 % highway as Natural Resources Canada's combined rating is. Every number keeps its "L/100 km". The drawings set the average, so they show with it only. A hybrid, which burns less in town than on the highway, needs the pair.
- **Détour**: how the extra distance counts, "Aller-retour" (the default) or "Aller simple" (see "Real savings"). It changes every amount, the ranking and the detour line's last words.
- **Rayon de recherche**: Auto, 5, 10, 25, 50 km.
- **Stations**: "J'ai une carte Costco", a switch, on by default. Its (i) shows why under it: "Les stations Costco sont réservées aux membres. Sans carte, Jauge ne les montre pas." Off, Costco stations are left out everywhere: the map, the cards, the list, an overview, the place search. A Costco picked as the reference, selected, or started from in a place is let go as if new prices had come without it; switching the card back on does not bring it back.
- **Itinéraire**: which maps app "Y aller" opens (Google Maps, Waze, Apple Plans).
- **Thème**: Auto (follows the device), Clair, Sombre.
- **Langue** (Français, English) is drawn in the picture above but not offered yet: it arrives with the English wording.
- **À propos**, at the foot, under a thin line: "Conçu et développé par Anthony Gbegan (antoniro) · Studio Letonna", the handle linking to its GitHub profile. Then three rows: "Code source sur GitHub" (the repository), "Signaler un problème" (GitHub's problem form, with the version already filled in) and "Revoir la visite" (the settings close and the tour starts again, see "The tour"). Then, small: wrong prices go to the Régie through "Prix inexact ?", and the version: the day of the commit the app was built from and the commit's short name ("Version 2026-12-05 · 668d60c7").

GitHub offers two forms in French, "Signaler un problème" and "Proposer une idée", and no blank issue; a third link there sends a wrong price to the Régie (`.github/ISSUE_TEMPLATE/`).

## Reporting a wrong price

"Prix inexact ?" opens a small sheet showing the station, the fuel and the price, one sentence saying that stations report their own prices to the Régie, and a button that opens the Régie's site. The sheet stays about the station that opened it, whatever is on screen since: another card in front, its own card gone, or a place back to its overview because its starting point lost its price. It closes only if new prices take that station, or its price for the fuel, away, rather than show another station.

![Report sheet](img/report.webp)

The Régie's site has no page per station and no form another site can submit to. Its own report button writes an e-mail to its enquiries address with the station's details filled in. Writing the same e-mail from Jauge was tried and set aside for now; it remains an option.

## First open

![First open](img/welcome-dark.webp)

Shown once. The name, three lines saying what Jauge does, two buttons ("Autour de moi", "Choisir un endroit"), and the source of the prices.

## The tour

After the first open, a few pointers over the real screen say where things are. The screen is dimmed deeply but for one thing, in a light with a white ring and a soft glow, so that it is the one bright thing on screen, and a small dark panel beside it (with a thin light border, in both themes) says what that thing is: a title, one or two sentences, "Passer" and "Suivant" ("Compris" on the last), and "2 / 4" when there are several. When the last stop is the settings, its buttons are "Plus tard" and "Ouvrir les réglages", which ends the tour with the settings open, to set the car at once. The keyboard is on the main button as soon as a stop shows. Nothing under it can be tapped or reached with the keyboard while it shows; Escape is "Passer".

The cards explain themselves (the amount "sur ton plein", "vs" the reference), so the tour only points at what is easy to miss: how to change the reference, and the controls that change every amount.

- **Around the person**: the reference ("Ta station de référence": Jauge compares every station with it within a radius, which the settings change; to change it, open a station's details and tap "Ma référence"). The light is on the card in front when that card is the reference, its label included (its last row is about another station: the better one, or "la suivante"); otherwise on that card's "vs" row, which names the reference. Then the place chip ("Changer d’endroit ou planifier un trajet": it shows the prices somewhere else, and "Sur mon trajet" is behind it too, which finds the stop that really saves money on the way to a destination, detour included), the fill-up button ("Ton plein": choose the fuel and how many litres; the savings are worked out from them) and the settings button ("Tes réglages": what else counts in the calculation, as a short list: the car's average consumption, the detour counted there and back or one way, the search radius; then, apart, a sentence saying the maps app, the theme and À propos are there too).
- **In a place chosen by hand**: there are no cards yet, so the overview gets "Choisis ta station de référence" over the list (choose a station on the map or in the list below; Jauge takes it as the reference and says whether there is better around; on a computer, the list on the left, then "Partir d'ici"), then the place chip, the fill-up and the settings. The reference's stop waits for the first cards, alone, with the same words.
- Each stop is shown once, and counts as seen once passed: a tour cut short (the app closed) starts again from the next stop. The overview's stop waits, for someone who started from their position, until their first overview. "Passer" counts every stop as seen, those still to come included. "Revoir la visite" in the settings shows them again, as far as what is on screen allows.
- It starts once the screen is at rest for a moment (0,7 s): the map loaded, nothing waiting (prices, position, road distances), nothing open (a sheet, a report, an unfolded card, the phone's list, the fill-up menu). A stop whose thing is not on screen for 1,5 s is passed.
- On the dev server only, `/?premiere-visite` forgets the place, the tour seen and what was announced, to see a first visit again on a phone.
- A thing partly out of view (a row low in the column's list, on a short window) is scrolled into view first (again if the window changes size), and the light keeps to what shows of it.
- The light glides from one thing to the next with the cards' spring; the words go under it when they fit, else over it, else beside it, and always stay inside the window (on a very short one, their words scroll and their buttons stay in view). With reduced motion, everything is simply there.
- The words are the same on a phone and on a computer, except where a tap is a click: each layout points at its own controls (on a computer, in the column's view in use: the card as on a phone, or the reference's row of the list).

## What is new

Something added to Jauge is told once, and only once, to each person: by the tour to someone new, by a small panel ("Nouveauté") to someone who knew Jauge before it. So far there is one: "Sur mon trajet".

- **Who is new** is decided as the app opens: someone who never chose where to look and never saw the tour. Everything there is counts as announced to them at once, and the tour shows it among its stops.
- **Someone who knew Jauge before** took the tour without the place chip's stop, so that stop is all the tour has left for them. When it would show (the screen at rest, as for the tour), the panel shows in its place: the "Nouveauté" label, a small drawing of a drive (a ring where it starts, a square where it ends, the direct road faint and dashed, the drive through the best stop under its orange price sign), "Le meilleur plein, sur ton trajet", two sentences (a destination anywhere in Quebec, by address, neighbourhood, town or postal code; the stop that really saves, detour included), where to find it again (the place chip, then "Sur mon trajet"), and two buttons. "Essayer" opens "Sur mon trajet" at once. "Plus tard", the cross, Escape and a press beside the panel only close it. Any of them counts it as seen, and the tour's stop with it: neither shows again.
- Someone who knew Jauge before and still has other stops to see is told by the tour, with its stop among the others, and gets no panel.
- "Revoir la visite" shows the whole tour again, the place chip's stop included; the panel does not come back.
- On a phone the panel is a sheet standing on the bottom edge, which rises from it; on a computer, a panel in the middle of the window, 420 px wide. The screen behind is dimmed as under a sheet. The drive draws itself once and its sign pops in; with reduced motion, everything is simply there. The keyboard is on "Essayer", and goes back where it was once the panel closes.
- On the dev server only, `/?nouveaute` makes the visitor someone who took the tour before "Sur mon trajet", to see the panel again.

## On a computer

A window 1200 px wide or more gets its own layout ([ADR 0010](../adr/0010-on-a-computer-a-column-of-stations-beside-the-map.md)); a narrower one gets the phone's. Everything above holds; this is what differs.

**The column of stations.** At the left, one column, 16 px from the window's edges: its head (the name, a two-sided switch, the station count, and the reference the person picked, if any), the stations, and its foot (the source of the prices, always in view). The map has the rest of the window.

- The head and the foot never move and never hide. The stations scroll between them and are cut along their edges, in both views; an edge shows only while something is under it.
- A picked reference is named in the head, whatever is scrolled: a click on it goes to that station, its × lets the pick go.
- Beside the cards, one dot per card, as under the phone's cards: the selected card's dot is long, the best card's orange, and the cards in view have brighter dots than those scrolled away. A click on a dot selects that card, and the column goes to it. The list has none.

- The switch chooses between two views of the same ranking. **Fiches**: the cards, one above the other, standing on the map. **Liste**: the rows, on one panel. The column opens on the cards when the window shows at least three of them whole between its head and its foot (from about 860 px of height), on the list otherwise. Once the person has pressed the switch, their view is kept on every visit, whatever the window.
- Switching plays each card turning into its row, or back, and opens on the selected station. Only the switch plays it: not the stations arriving on screen, and not a switch made while details are open (the card is folding back). With reduced motion one view simply takes the place of the other.
- The overview of a place has no cards: it is the list, and the switch is not shown. Nothing else moves when it goes: not the name, not the count, not the controls.
- Under 1400 px of width the column is narrower: the rows' prices are written without "¢/L", as on the map's signs, so that station names stay whole.

**Selecting, and opening details.** These are two things.

- One click on a station selects it: on its card, on its row, or on its price on the map (a sign, a light tag, a dot). The selected station is unmistakable: in the cards, the white card in front, the others a step smaller on greyer paper; in the list, a raised white card on the column's grey floor; in the dark, a lighter surface. The mouse over a station is only a tint. The map goes to the selected station on that click, also when it was selected already.
- Selecting never changes the reference, whatever the station: every row of the list can be looked at, down to the last. A station ranked too low for a card gets one while it is selected. A selected station that is not ranked at all (a price clicked past the area compared, a reference just released) has its row in the list as well while it is selected: the last one, without a rank. Only "Ma référence", in a station's details, makes it the reference (and in a place, the starting point). One exception, because there is nothing to show otherwise: a station too far to be compared from here (past the limit of a reference) has no card, so a click on its price on the map makes it the starting point in its town, as on a phone.
- A station's details open only on purpose: with the round chevron button of its card or its row, or with Enter. That button is solid black on the selected station, the one black button of the column. Opening the details of a station that was not selected selects it.
- They close with the same button, with Escape, and when another station is selected. Switching between "Liste" and "Fiches" closes them too: they belong to the card or the row they are open in.
- They unfold in place, downward, in about 0,28 s (0,22 s to fold back), without a bounce: the content is laid out once and only uncovered, so nothing in it moves. The top edge of the station stays still; the column scrolls only when the details would not fit under it, just enough, in step with them. A station clicked while another one's details fold back above it stays under the mouse. With reduced motion they are simply there, after a short fade.
- Unfolded, a row shows what an unfolded card shows (see "Cards"), under its own line: the full address, what the station is compared with, why its amount, the other fuels, the chart, "Ma référence", "Prix inexact ?" and "Y aller".
- A card of the column has no "Meilleur plein" shortcut: the best card is the first of the column.

**The overview of a place.** The list by posted price, as on a phone, and one station selected: the cheapest until the person selects another. The selected row says what the fill-up costs there, since nothing is compared yet ("66,55 $ pour ton plein de 50 L", rolling with the litres), and offers "Partir d'ici": that makes the station the starting point and the reference, and the ranking starts, with any details that were open on the row closed. A click on a row or on a price only selects, as everywhere on a computer; the map goes to the station, close enough to read the prices around it (it shows the whole place until a station is selected by hand). A row's details there are its other fuels, the chart, "Prix inexact ?" and "Y aller". A station on the map that the overview does not list is picked as on a phone.

**The controls.** One row at the top of the map: the place chip at its left, beside the column; the fill-up and the settings at its right. They do not move, whatever opens.

- What a control opens hangs under it, over the map: the place search under the place chip (a click anywhere else closes it), the fill-up's menu under its button, the settings as one narrow column under theirs (they stay open while the person changes things and watches the amounts follow; their ✕, their button or Escape closes them). None of them reaches the column of stations.
- "Prix inexact ?" opens the price report as a small panel beside the column, level with that button.
- The keyboard goes into what opens (the place search opens ready to type in), and back to what opened it when it closes.
- "Chercher ici" and short messages appear under the row of controls. The button back to the person keeps the bottom right corner of the map.
- On the first-open screen there are no controls yet: "Choisir un endroit" opens the place search as a panel in the middle of the window.

**The map.** It never moves because something opened or closed: not the details, not the settings, the menu, the place search or the price report, not the switch between the two views. It moves when a station is selected, when a bubble is tapped, and when the person asks for their position (see "The map").

**The mouse and the keyboard.**

- The mouse on a station's card or row makes its price on the map stand out; a station without a price on the map at that moment (a dot, or nothing from far out) gets a sign meanwhile. The keyboard on a row does the same.
- A station pointed at that way while the map does not show it waits at the edge of the map, as a small price with an arrow toward it. The map itself does not move for the mouse.
- The mouse on a price on the map names its station, with how far it is and what it would save ("Référence" on the reference), and its row or its card lights up in the column.
- The up and down arrows go from station to station (Page Up and Page Down by a screenful, Home and End to the first and the last), in the order the column shows them; the map follows, and open details close, as with a click. On a card or a row, Space selects and Enter opens its details; anywhere else Enter is about the selected station. "/" opens the place search. Escape closes one thing at a time: what hangs from a control, then the details.
- With Tab, the controls come first, then the column of stations, then the prices on the map.

## Words

- French first, informal ("tu"). English follows the device language.
- No instruction text anywhere, except the tour (see "The tour"), shown once.
- An action keeps one name everywhere: "Y aller", "Ma référence", "Meilleur plein", "Prix inexact ?".
- The source line is "Prix déclarés par les stations à la Régie de l'énergie" (shortened to "…à la Régie" where space is tight).
- Prices are asked for again every five minutes while the app is open and in view, so they are normally at most half an hour old. When they could not be refreshed for more than an hour, the source line says so instead, in full ink behind a small warning sign: "Prix de la Régie pas à jour depuis le 22 nov. à 14 h" (on a phone, where the line is short, "Prix pas à jour depuis le 22 nov. à 14 h"). It says so the moment the prices on screen turn an hour old, without waiting for a request to come back. Each source of prices (ours, then the copy shipped with the site, then the Régie's own feed) has 8 seconds to answer in full: one that answers an error, or stalls even after it began, is given up and the next one is asked. Old prices never pass for current ones.

## Not designed yet

- Empty and error screens (the mascot Gazou belongs here). Loading is the map's gauge (DESIGN.md, "Motion, in general").
- The English wording.
- The privacy note.
- Pull to refresh.
- What the chart shows before a week of history exists ("depuis le …").

## What the app still approximates

The app started from the mockups and is replacing their stand-ins one by one. Still to do:

| Today | Meant to be |
|---|---|
| A station's town is the last part of its address, and its neighbourhood the nearest one the base map names | Official neighbourhood and town boundaries |
| Place search only knows towns that have a station | A real place search (addresses, towns, postal codes) |
| The app is in French only, with no language setting | English, following the device, with a switch in settings |
| "Y aller" opens Google Maps directly | Asks once which app |
| If our data cannot be reached, the app shows the copy shipped with the site and says when its prices date from | Falls back to the Régie's own feed |
| Road distances ignore turns (a left turn costs nothing) and ferries, and know the roads only a little past Quebec's border | Turn costs; roads farther outside Quebec |

Already replaced: the 26 banners whose logo we have show it and every other station a plain pump, prices come from our collector, the price chart draws recorded changes, nothing is ranked from an invented position, a computer gets its own layout, the route app and theme settings do what they say, and distances are by road instead of the straight line × 1.3.

## Sur mon trajet

The place menu opens a separate one-stop planner. Changing its departure or destination leaves the nearby search untouched. Town suggestions use the middle of local stations. Submitting a search sends the typed query to [Natural Resources Canada](https://natural-resources.canada.ca/maps-tools-publications/satellite-elevation-air-photos/geolocation-service). For a Quebec postal code alone, only the first three characters are sent. The result is labelled as a postal area. The app keeps neither search nor trip between visits.

The device measures the fastest direct drive on the available Quebec roads, then the drive via each station, respecting one-way roads on both legs. Driving times are estimates without traffic or time at the pump. Only the trip to the pump must fit the optional remaining range. The extra time for the whole drive must fit the detour limit (10 minutes initially). The best stop comes first, with the amount paid compared with the quickest stop and what the stop adds to the direct drive; pressing that answer unfolds the sum behind the amount. The map below shows the drive through the best stop as a solid line, the direct drive as a faint dashed line where the two part (alone and solid when no stop fits), the best stop’s price and up to four alternatives. Credits sit beneath the map. Changing the limits updates the results in place. “Modifier” brings back the departure and destination. The sheet keeps one height while the two ends are chosen; what is offered under a field folds in and out under it, and the sheet springs to its new height between the two ends and the answer.

The reference is the eligible stop that adds the least driving time (compared to the millisecond), then the closest by road from departure. Each alternative saves the price difference on the chosen fill, less the difference in fuel burned over both legs at the reference price, using the same city and highway rates as nearby search. The five best options are shown. Google Maps gets the trip with one stop when opened. The other navigation links go to the station.

The road worker loads tiles along the straight line joining the endpoints, with 15–50 km on either side and a limit of 180 tiles. A road that bends farther away can be missed. Unlike nearby search, a trip keeps its Quebec route even when a shortcut through another province or country might exist. Navigation apps may choose a different route. Where no route can be measured the app gives no estimate.
