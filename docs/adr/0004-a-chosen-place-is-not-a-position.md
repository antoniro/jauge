# A place chosen by hand is never treated as the person's position

When someone looks at another town, the first mockup placed them on a station in the middle of that town and calculated detours from there, as if their device had reported that spot. The numbers looked precise and meant nothing. We now keep two cases apart. With a real position from the device, distances start from the person. With a place chosen by hand, the app shows an overview first (the map of the place, every price, a list sorted by posted price, no ranking by savings), and the station the person then taps becomes the starting point: it is the reference, and distances and savings are measured from it.

A position, unlike a place, moves: while the app is in view it follows the person (moves under 150 m are ignored), and the reference they picked stays, until they are too far from it (more than 50 km, or farther in the countryside: docs/adr/0003); then it is dropped for good. If they take back the permission to use it, the position is dropped and the place search opens, as when the device refuses at first.

Tapping a station too far from the position (more than 50 km, or farther in the countryside) is treated as choosing its town by hand and tapping it there (docs/adr/0003): the station becomes the starting point, and the position is set aside until the person asks for "Ma position" again. The place is not remembered for the next visit, which starts from the position as the person last chose.

The cost is one more tap before savings appear when looking at another place. In exchange the app never shows a saving it cannot justify.

It follows that in a place the reference station and the starting point are one and the same: picking another reference there moves the starting point with it. Keeping them apart would bring back distances measured from a spot nobody is standing on.

## Considered options

- Use the centre of the town as a stand-in position: rejected, it invents a position.
- Rank by posted price only when there is no position: kept as the overview, but not as the end state, because the detour is the point of the app.
