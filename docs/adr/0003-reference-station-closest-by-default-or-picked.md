# Savings are measured against a reference station: the closest by default, or one the person picks

Real savings need something to be compared with. We compare with the station the person would have gone to anyway. Nobody tells us which one that is, so we assume the closest station that sells their fuel, and let the person replace it: tapping a station that is not among the ranked cards, or pressing "Ma référence" on any station, makes it the reference, and everything is recalculated against it. Tapping a station that already has a card only selects it, because people tap those to see what they would save there, and turning each into the reference would show "0,00 $" instead.

Because the reference is where the person would have driven anyway, distance counts both ways: a station farther than the reference pays for the extra driving, and a station closer than a picked reference is credited with the driving it saves. Without that credit, picking a cheap station 24 km away made a station 9 km away, one cent dearer, look like a loss.

For the same reason the stations compared are not only those within the search radius of the person: every station no farther than the reference, and those around it, can be the better fill-up. With a picked reference, or one beyond the radius, the compared area reaches past the reference by the search radius. Without this, picking Costco Lévis (23,2 km) from Sainte-Foy hid Costco Sainte-Foy (13,5 km, same price) and the card said "Rien de mieux autour". In the countryside, where the closest station can be 51 km away, this goes past 50 km.

A picked reference is never more than 50 km from the person's position, the widest search radius the settings offer. Past that, nobody drives there and back for a price gap, and crediting every nearby station with that trip was absurd: from downtown Montreal, picking a Québec City station credited a station 2,7 km away with 82,34 $ of savings. So a station that far, when tapped, becomes the starting point in its town, as a place chosen by hand would (docs/adr/0004); and a picked reference the person has driven more than 50 km away from is dropped, the closest station taking over. It stays dropped: when it only stopped counting, driving back brought it back without a word (picked 49,98 km away, it came back at 22,91 $ of savings where the closest station gave 3,71 $), and near the limit it came and went with the wobble of the position. We first capped the compared area at 50 km instead, which still credited the whole trip.

An earlier version kept the closest station as the only reference and showed a picked station as a separate "your selection" card with a third row suggesting a better option. It mixed two comparisons in one card (savings against the closest, and a suggestion against the pick) and made cards change height. One reference at a time removed both problems.

## Considered options

- Compare with the average price nearby: rejected, an average is not a place you can drive to, so the detour has no meaning.
- Make every tapped station the reference: rejected for the reason above.
- For a far station, keep the position as the starting point and measure from the station only: rejected, it needs a third kind of starting point (a position that is not where distances start) where a place chosen by hand already does exactly this.
