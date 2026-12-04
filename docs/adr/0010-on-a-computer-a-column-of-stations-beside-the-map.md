# On a computer, the stations stand in one column beside the map, and a click only selects

Until December 2026 a wide screen showed a 420 px panel with the list, the selected station's card docked at the bottom left of the map, and the place search, the settings and the price report as a second panel beside the list. It had two faults the project owner kept running into: the settings covered the selected card, and a click on a list row changed the reference without saying so. Three rounds of mockups (from scratch, then a mix of two of them, tried by the owner on their own screen) settled what follows.

## The layout

- **One column of stations at the left, the map has the rest.** The column is 356 px wide under 1400 px of window, 380 px up to 1800, 400 px up to 2300, 420 px beyond: a big monitor gives its room to the map instead of spreading the column out. It floats 16 px from the window's edges.
- **Two views of the same stations**, behind a two-sided switch in the column's head: "Fiches", the phone's cards one above the other, and "Liste", the phone's rows. The cards are what a window opens on when it shows at least three of them whole between the column's head and its foot (from about 860 px of height); a shorter window opens on the list. Once the person has chosen a view, that one is kept on every visit, whatever the window. The overview of a place has no cards, so no switch.
- **The controls stay at the top of the map**: where the person is looking at its left, beside the column; the fill-up (one button and its menu, as on the phone) and the settings at its right. What they open hangs under them, over the map only. The settings are one narrow column under their button and never reach the column of stations; the fill-up's menu and the settings never hang one over the other. The price report opens beside the "Prix inexact ?" button that asked for it. The button back to the person keeps a corner of its own, at the bottom right.
- **Under 1200 px of width the window gets the phone's layout** (the switch was at 900 px). Between the two, the column and the row of controls left too little of the map to be worth a layout of their own; very small computer screens are rare.

## What a click does

- **A click selects, and nothing opens.** A click on a card, a row or a price on the map makes that station the selected one (the white card in front; in the list, a raised white card on the column's grey floor) and sends the map to it. Any station of the list can be selected this way, down to the last row: it is only looked at. **Only "Ma référence" changes the reference.**
- **Details open on purpose**: from the round chevron button of the card or the row (solid black on the selected station), or with Enter. They unfold where the station is, in the column, and close from the same button, with Escape, or when another station is selected.
- **The map never moves because something opened or closed.** The part of it left clear is the same in every state, so there is nothing to make room for. It moves when the person selects a station, taps a bubble, or asks for their position again.
- **In the overview of a place** a click also only selects: the selected row (the cheapest station at first) says what the fill-up costs there and offers "Partir d'ici", which makes the station the starting point and the reference, as a tap on its row does on a phone.

On a phone nothing changes: a tap on a station without a card still makes it the reference, and the selected row tapped again still unfolds its card.

## Considered options

- **The selected station's card always open beside the list** (round 1): every row could be read without a click, but the pair took 750 px and more, and the card in a column of its own repeated what the row or the card beside it already said.
- **Details opening beside the column, over the map** (round 2, tried side by side with opening in place): the other stations stay in view, but a second panel grows over the map and the map has to move out from under it. In place is the phone's own gesture, and keeps the map still.
- **A click that opens the details at once** (round 2): one click fewer, but comparing stations then means folding and unfolding the column under the mouse at every click. Selecting first lets the person walk down the stations with the map following, and open only the one they want to read.
- **A layout of its own between 900 and 1200 px**: not worth its upkeep (see above).

## Consequences

- The map's part left clear no longer depends on what is open on a wide screen (`mapCover`), and the wide layout no longer needs the second panel beside the list.
- A station too far to be compared from where the person is (past the limit of a reference, ADR 0003) has no card to show: a click on its price on the map still makes it the starting point in its town, as on a phone.
- The list's rows and the cards are the phone's own pieces. What differs is who answers a click: the wide layout has its own list (`ui/wide/ColumnList`) around the shared rows, and the card knows it stands in a column (`StationCard`, `column`).
- With a mouse (or the keyboard) on a station in the column, its price on the map stands out, and the price under the mouse says whose it is; a station the map does not show waits as a small price with an arrow at the map's edge. The arrow keys, Page Up, Page Down, Home and End go from station to station; "/" opens the place search. In the page, the controls and the stations come before the map's prices.
