---
name: Jauge
description: Where to fill up in Quebec, ranked by what you really save. A pale map, black price signs, one orange.
colors:
  beton: "#E6E8EC"
  papier: "#FFFFFF"
  papier-2: "#F1F2F5"
  commande: "#343A43"
  asphalte: "#14171C"
  gravier: "#565C66"
  gravier-pale: "#8A909A"
  enseigne: "#000000"
  sur-enseigne: "#FFFFFF"
  cone: "#FF5B1F"
  sur-cone: "#000000"
  cone-encre: "#C83C00"
  panneau: "#FFC629"
  gain: "#137A3D"
  nuit-gain: "#73D590"
  perte: "#A03F40"
  nuit-perte: "#ED8B88"
  sur-panneau: "#000000"
  carte-terre: "#E9EBEF"
  carte-eau: "#C9D4E2"
  carte-route: "#FFFFFF"
  nuit-beton: "#0D0F12"
  nuit-papier: "#181B20"
  nuit-papier-2: "#21252B"
  nuit-commande: "#343A43"
  nuit-asphalte: "#F1F3F6"
  nuit-gravier: "#A9AFB9"
  nuit-gravier-pale: "#6F7682"
  nuit-enseigne: "#CFD3D9"
  nuit-sur-enseigne: "#000000"
  nuit-cone-encre: "#FF7C4A"
  nuit-carte-terre: "#14171B"
  nuit-carte-eau: "#07090B"
  nuit-carte-route: "#2B3037"
typography:
  display:
    fontFamily: "Big Shoulders Variable, Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "64px"
    fontWeight: 850
    lineHeight: 0.96
    letterSpacing: "-0.005em"
  display-thin:
    fontFamily: "Big Shoulders Variable, Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "46px"
    fontWeight: 300
    lineHeight: 0.96
  amount:
    fontFamily: "Big Shoulders Variable, Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "34px"
    fontWeight: 800
    lineHeight: 1
  price:
    fontFamily: "Big Shoulders Variable, Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "21px"
    fontWeight: 700
    lineHeight: 1
    letterSpacing: "0.02em"
  title:
    fontFamily: "Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 680
    lineHeight: 1.15
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "16px"
    fontWeight: 500
    lineHeight: 1.35
  secondary:
    fontFamily: "Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "14px"
    fontWeight: 500
    lineHeight: 1.3
  caption:
    fontFamily: "Instrument Sans Variable, system-ui, sans-serif"
    fontSize: "12px"
    fontWeight: 500
    lineHeight: 1.3
rounded:
  tag: "9px"
  block: "14px"
  card: "26px"
  sheet: "28px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "12px"
  lg: "16px"
  xl: "20px"
components:
  price-tag:
    backgroundColor: "{colors.enseigne}"
    textColor: "{colors.sur-enseigne}"
    typography: "{typography.price}"
    rounded: "{rounded.tag}"
    padding: "4px 8px 5px"
  price-tag-best:
    backgroundColor: "{colors.cone}"
    textColor: "{colors.sur-cone}"
  price-tag-quiet:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.asphalte}"
    rounded: "8px"
    padding: "4px 7px 5px"
  station-card:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.asphalte}"
    rounded: "{rounded.card}"
    padding: "16px 16px 14px"
    width: "326px"
  button-go:
    backgroundColor: "{colors.cone}"
    textColor: "{colors.sur-cone}"
    rounded: "{rounded.pill}"
    height: "44px"
    padding: "0 18px 0 16px"
  button-go-quiet:
    backgroundColor: "{colors.enseigne}"
    textColor: "{colors.sur-enseigne}"
  button-outline:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.asphalte}"
    rounded: "{rounded.pill}"
    height: "44px"
  row-strip:
    backgroundColor: "{colors.papier-2}"
    textColor: "{colors.asphalte}"
    rounded: "13px"
    height: "36px"
  row-strip-better:
    backgroundColor: "{colors.cone}"
    textColor: "{colors.sur-cone}"
    rounded: "14px"
    height: "48px"
  chip:
    backgroundColor: "{colors.commande}"
    textColor: "{colors.nuit-asphalte}"
    rounded: "{rounded.pill}"
    height: "40px"
  sheet:
    backgroundColor: "{colors.papier}"
    textColor: "{colors.asphalte}"
    rounded: "{rounded.sheet}"
    padding: "0 20px 28px"
---

# Design System: Jauge

This file describes how Jauge looks. How it behaves (what a tap does, how savings are calculated, what the map shows at each zoom) is in [`docs/design/behaviour.md`](docs/design/behaviour.md). What the product is and for whom is in [`PRODUCT.md`](PRODUCT.md).

The design was worked out in throwaway mockups, which are not kept in this repository. The screenshots in `docs/design/img/` come from them. The app's styles are in `src/app/styles/` (one sheet per area: `tokens.css` holds the colours and type, then `card.css`, `map.css`, `list.css` and so on); where the code and this file disagree, this file wins.

![Main screen on a phone](docs/design/img/main.webp)

## Overview

**Creative North Star: "The price sign and the road"**

Everything comes from what you actually look at when you buy gas in Quebec: the black price sign on its pole with tall narrow numerals, the pump with its grade buttons and rolling figures, grey asphalt and concrete, and one orange traffic cone. The map is the screen. Prices sit on it as small black signs. One station is orange: the one worth going to.

The interface is quiet so the answer can be loud. There is almost no explanatory text. A control must be understood from its shape, its icon and where it sits, the way a pump or a dashboard is understood.

Rejected on purpose: frosted glass panels, a card for every figure, cream backgrounds with terracotta, labels in capital letters above headings, strings of facts joined by middle dots, price colour-coding from green to red, and any sentence that tells the person what to do.

**Key characteristics:**

- A pale, cool map where the roads are the brightest thing.
- True black price signs in a tall, narrow numeral face.
- One accent, used only for the best option and the main action.
- Numbers roll like a pump display when they change.
- Sentence case everywhere. Icons before words.

## Colors

Cool greys taken from concrete and asphalt, true black for signs, and one orange. The names are French because the things are.

### Primary

- **Cône** (`cone`): the only accent. It marks the best fill-up (its map sign, its card label, its price, its bar in the list, its row on the reference's card), the main action ("Y aller" on the best card, "Autour de moi"), the needle of the icon, and the "now" dot of the price chart. Text on it is black (`sur-cone`).
- **Cône encre** (`cone-encre`, `nuit-cone-encre` in dark): the same orange darkened or lightened so small orange marks stay readable on the surface. Used for small icons, and for the keyboard focus ring in the light theme. The place pin sits on Commande, so it takes the dark theme's in both themes.

### Signal

- **Jaune panneau** (`panneau`, black on it): the yellow of a road warning sign. It appears in one place, the small warning triangle beside a message that something is not as it should be (prices out of date). It is never decoration, never a background, and never says anything about a price.
- **Gain** and **Perte** (`gain` / `nuit-gain`, `perte` / `nuit-perte`): a calm green and a calm red, clear but never as bright as a traffic light, for one thing only: the amount a station makes the person pay less or more than at the reference, and the words beside it. Amounts are written from what the person pays, so less is "−1,35 $" in Gain and more is "+1,61 $" in Perte; a plus never means a saving. Nothing else takes these colours: not the row, not the bar, not the price. The sign and the words still say it without the colour. One amount does without them: the better station's saving on the reference's card sits on Cône, where everything is black (6.8:1) and the minus sign alone gives the direction.

### Neutral

- **Béton** (`beton` / `nuit-beton`): the page behind everything, and the welcome screen.
- **Papier** (`papier` / `nuit-papier`): anything raised: cards, sheets, the list. Not what floats over the map: that is Commande.
- **Papier 2** (`papier-2` / `nuit-papier-2`): an inset inside a raised thing: the comparison row in a card, the chart block, a search field, a segmented control's track. On a computer, also the paper of a card that is not the selected one.
- **Commande** (`commande` / `nuit-commande`, the same graphite in both themes): what floats over the map: the place chip, the fill-up chip, the settings button, the button back to my position, and the page dots beside a computer's column. One material in both themes, and the tone does the lifting, so a control never reads as one more bubble. On the pale map it is a clear step darker than the map and than the Papier bubbles and tags (9.6:1 against the map's land, where Papier is 1.2:1); on the dark map, where a shadow shows little, a clear step lighter than the map, its roads and Papier (1.6:1 against the map's land, where Papier is 1.04:1). Its text and icons are the dark theme's inks in both themes: Nuit asphalte (10.3:1), Nuit gravier for the arrows and the "L" (5.2:1), Nuit cône encre for the place pin (4.5:1). Until December 2026 it was Papier in the light theme, the colour of the bubbles. A control is never the colour of the map it sits on, nor of what is pinned to it. "Chercher ici" and "Liste" are not Commande: they are actions, in Enseigne.
- **Asphalte** (`asphalte` / `nuit-asphalte`): text and icons.
- **Gravier** (`gravier` / `nuit-gravier`): secondary text. This is the lightest grey allowed for text.
- **Gravier pâle** (`gravier-pale` / `nuit-gravier-pale`): placeholders and decorative marks only. It fails 4.5:1 on Papier, so it never carries information.
- **Enseigne** (`enseigne` / `nuit-enseigne`): price signs and the selected state of switches. True black in light mode; a soft light grey in dark mode, where the roles flip. It is a step below Nuit asphalte on purpose: a full near-white block glares on a dark screen at night (made softer in December 2026).
- **Carte** (`carte-terre`, `carte-eau`, `carte-route` and their `nuit-` versions): the map's land, water and roads. The map is recoloured to these; the map provider's own colours are never shown.

### Named Rules

**The One Cone Rule.** Orange means "the best one" or "the main thing to do here". If a screen shows orange in a third meaning, remove it. The only other colour is the yellow of the warning triangle, which is a sign, not an accent.

**The No Traffic-Light Rule.** Prices are never coloured from green to red. Cheap and expensive are shown by rank, by the amount and by the length of a bar. The only green and red are the Gain and Perte of an amount, kept calmer than a signal; the best station stays the one in Cône.

**The Flip Rule.** In dark mode the sign colour becomes light and its text black. Do not keep black signs on a dark map.

## Typography

**Numbers and display:** Big Shoulders (variable, 100 to 900), then Instrument Sans.
**Everything else:** Instrument Sans (variable), then the system sans.

**Character:** Big Shoulders is tall and narrow like the numerals on a price pole and on highway signs. It is used very heavy when small and can go very light when huge. Instrument Sans is quiet, slightly narrow, and handles French accents well.

### Hierarchy

- **Display** (`display`, `display-thin`): the welcome screen only. Three stacked lines, thin, heavy, thin: "Le plein / moins cher, / détour compris."
- **Amount** (`amount`): the answer on a card, usually the savings. 34 px, or 28 px when it has more than five characters or is words ("Rien de mieux"). On a computer a card is read from further away: 40 px and 34 px. "Il y a mieux" and "Bon choix" (with "à quelques sous près" on two short 12 px lines beside it) lead into the orange row under them, so they are smaller: 20 px, 24 px on a computer. The answer is then the saving in the orange row under them: 24 px, 28 px on a computer, whatever its length.
- **Price** (`price`): a price inside a sign or pill, always followed by a small "¢/L". 15 px on map signs, 20 to 21 px in pills. On the reference's card its own pill is a step smaller, 19 px, because the price to look at there is the better station's. In a grey comparison row the price stands alone, without "¢/L", at 16 px. In the orange row it keeps its "¢/L": 16 px, 17 px on a computer. In the list of a computer narrower than 1400 px, a row's price stands alone too, so that station names stay whole.
- **Title** (`title`): a station's name.
- **Body** (`body`): buttons and inputs.
- **Secondary** (`secondary`): addresses, distances, the words beside an amount.
- **Caption** (`caption`): labels on small tags, chart axes, the source line. Nothing is smaller than this.

The working scale is 12, 14, 16, 20, 28 px. Sizes between two steps exist only for numbers in Big Shoulders.

### Named Rules

**The Sign Rule.** A price is written the way the station's sign writes it: `171,9` then `¢/L` (`171.9` in English), with tabular figures. Never `1,719 $`.

**The Sentence Case Rule.** No capital-letter labels, no letter-spaced captions, no label sitting above a heading.

**The Rolling Rule.** A number that changes because of something the person did (litres, fuel, reference) rolls digit by digit like a pump display. Text never rolls.

## Layout

**Phone.** The map fills the screen. Three layers sit on it:

1. Top: one row, 14 px from the edges. The place chip on the left; the fill-up chip ("Régulier | 50 L") and the settings button on the right. The fill-up chip never shrinks: a long place name is cut short instead. Under 380 px the chip loses its pump icon, and under 350 px its litres too, so that "Ma position" stays whole beside it.
2. Bottom: a row of station cards. The card in front sits in the middle of the screen, and the edges of the card before it and of the card after it peek in on each side by the same amount (the first card has nothing on its left, the last nothing on its right). Unfolded, it stays in the middle. A card is 326 px wide on screens from 358 to 426 px, which leaves 16 to 50 px on each side: the bigger the phone, the more of the neighbours shows (about 7 px of each at 360, 22 px at 390, 34 px at 414). A wider screen keeps the 50 px, about 40 px of each neighbour, and widens the card (330 px on a 430 px phone, 400 px at most); a narrower one keeps 16 px and narrows it (288 px on a 320 px phone). The cards touch in the row: the ones that are not in front are drawn a little smaller, which leaves about 10 px beside the card in front. Page dots under the row, in the middle.
3. Under the cards: an 80 px strip with the station count, the source line and the "Liste" button. Dragging it up, or pressing the button, opens the full list over the map, leaving the top controls visible.

With a position, one round button sits on the map itself, at its right edge, 24 px above the cards (14 px from the edge): back to my position. It belongs to the map, so the list and the dimming of an unfolded card pass over it.

The map keeps the selected station and the starting point clear of these layers.

**A computer** (a window 1200 px wide or more; a narrower one gets the phone's layout). The map fills the window. Two things sit on it, 16 px from its edges:

1. At the left, one column of stations. Its width follows the window, and stays narrow so that the map keeps the room: 356 px under 1400 px of window, 380 px up to 1800, 400 px up to 2300, 420 px beyond. Top to bottom: its head, 76 px on the relief (the name, a two-sided "Liste | Fiches" switch, then the station count), 40 px taller while the person has picked a reference, which it names in an outlined Papier chip ("Ta référence", the badge, the name, the price; the chip leads to that station, its × lets the pick go); the stations; its foot, 28 px, with the source line. The head and the foot have the same shape in both views: rounded on the outside (26 px), straight where the stations meet them, and what scrolls is cut along those two straight lines, never faded and never seen past a corner. A hairline and a short shadow show under the head only while stations have gone up under it, and above the foot only while more wait under it. The stations are shown one of two ways. As **cards** ("Fiches"): the phone's cards, one above the other, 14 px apart, standing on the map with nothing behind them, the head and the foot two strips of their own (the foot with the Low shadow). Beside them, the phone's page dots stood up: one per card, on a narrow Commande pill 6 px right of the column, in the middle of the room between the head and the foot; the selected card's dot is the long one (18 px), the best card's is Cône, the cards in view have brighter dots (60%) than those scrolled away (42%: fainter, a dot no longer shows on graphite). A click on a dot selects its card. As a **list** ("Liste"): the phone's rows on one panel from the head down to the foot; no dots. A window that shows three whole cards opens on the cards (from about 860 px of height), a shorter one on the list.
2. Across the top of the map, one row of controls, 44 px tall: the place chip at the left, right beside the column; the fill-up chip and the settings button at the right. What they open hangs under them (see Sheets and panels).

The button back to my position has the bottom right corner of the map. "Chercher ici" and short messages appear under the row of controls. Nothing dims the map, and nothing ever covers the column.

**The selected station on a computer.** One station is selected, and it must be unmistakable, since a click only selects. In the cards: the selected card is white (Papier), full size, with the High shadow; the others rest a step back: 94% of their size from their left edge, on Papier 2, with the Low shadow. In the list: the rows lie flat on the column's floor (Béton), parted by hairlines; the selected row is a raised white card (Papier, Low shadow), with whatever it unfolds inside the same card. In the dark the selected one is the lighter surface (Papier 2 lightened by a tenth of Asphalte), the others stay on Papier. The round chevron button of the selected station is solid Enseigne, the one black button of the column; on the others it is a faint disc. The mouse over a station is weaker than all of this: a 5% tint on a row, a card leaning 6 px to the right.

**Spacing.** Multiples of 4 px. 8 px between related items, 12 px between groups inside a card, 16 px of padding inside cards, 20 px inside sheets.

**Touch.** Every control is at least 44 px tall or has a 44 px hit area. Smaller-looking controls (the 26 px card labels, the 40 px chips, the 32 px chevron buttons and the 30 px view switch of a computer) extend their hit area invisibly.

## Elevation & Depth

Depth says "this floats over the map", and how high. There are four steps, lowest first, plus flat insets. What is drawn on the map (signs, tags, bubbles, the dotted line) stays under every control, card, list and sheet, whatever its own stacking inside the map; the shadows make that order visible: a bubble lies on the map, a control floats well above it.

### Shadow Vocabulary

- **Map** (`--shadow-map`, `0 3px 8px -2px rgba(0,0,0,.35)`): what is pinned to the map: price signs, light tags, area and region bubbles. Short and close to the ground. The Papier ones (tags, bubbles) also carry a hairline, which keeps them apart from the map in the dark.
- **Low** (`--shadow-1`, `0 1px 3px rgba(20,23,28,.14), 0 8px 20px -4px rgba(20,23,28,.26)`): small things that sit on a surface rather than on the map: the card labels, "Meilleur plein", the second button of the welcome screen.
- **Control** (`--shadow-control`, `0 1px 0 rgba(255,255,255,.2) inset, 0 1px 2px rgba(20,23,28,.16), 0 5px 12px -2px rgba(20,23,28,.22), 0 16px 30px -8px rgba(20,23,28,.4)`): what floats over the map: the place chip, the fill-up chip, the settings button, the button back to my position, the page dots of a computer. Longer and deeper than Map, so a control never reads as one more bubble. The light line along its top edge gives the graphite its relief, and is stronger than in the dark (.2 against .14): among so much light the eye barely sees it.
- **High** (`--shadow-2`, `0 2px 8px rgba(20,23,28,.14), 0 14px 36px -8px rgba(20,23,28,.34), 0 24px 52px -16px rgba(20,23,28,.38)`): station cards, panels, the "Chercher ici" pill, the menu under the fill-up chip.
- In dark mode Low, Control and High use darker, wider shadows with a faint light line along the top edge (`0 1px 0 rgba(255,255,255,.09) inset`; `.14` on the controls, which carry the line in both themes). Map has no such line: on the dark map a bubble is a flat outlined tag, a control a lit, raised pill in Commande, lighter than everything pinned to the map.

### Named Rules

**The No Glass Rule.** Surfaces over the map are solid. No blur, no translucency.

**The Outline-Is-A-State Rule.** A 1.5 to 2 px Asphalte outline means "this is the reference" (its map sign, its card label, its price pill, its list tag) or "an unselected choice" (an outlined button). It is not decoration.

## Shapes

Three families, each with a meaning:

- **Pills** (fully round): things you press and things that are a single value: buttons, chips, switches, price pills, card labels.
- **Soft rectangles**: containers. Cards 26 px, sheets 28 px on their free corners, blocks inside a card 13 to 14 px.
- **Signs**: map price signs, 9 px corners with a small pointer underneath, like a tag pinned to the spot: the pointer ends on top of the station's dot. Stations without a card get a smaller, pointer-less tag floating over their dot.

The topographic relief (soft embossed contour lines) is the only texture. It appears behind the welcome screen, behind the list's header strip, and over the map while it loads, nowhere else.

Brand badges are round: a white disc with a fine outline, in both themes. In the dark the whole badge, disc and logo together, is dimmed to the tone of Nuit enseigne, so it does not glare and a logo's own white still matches its disc. A banner whose logo we have shows it there, exactly as its owner publishes it: only scaled, and set in the middle. That is 26 banners, about 96 stations out of 100: the ten largest (Esso, Petro-Canada, Shell, Ultramar, Harnois, Irving, Sonic, Couche-Tard, Crevier, Canadian Tire) and every smaller one whose logo its owner publishes, from Nutrinor and Costco down to banners with a single station. A banner's compact mark is used when it has one (the shell, the owl, the triangle), its full logo otherwise; Petro-Canada is the one exception, shown as its maple leaf without the name under it, which cannot be read at this size. Each logo is sized by eye so that all weigh about the same: a wide wordmark takes nearly the whole width, a square stays clear of the outline at its corners. Every other station, with or without a banner, shows one grey pump icon in the same disc. Never initials, never a logo drawn by us. The ten largest banners' logos come with the app; a smaller banner's is fetched when a badge first shows it, and the badge shows the pump if that fails. The logo files and where each comes from are in `src/app/assets/logos/` (see its `LOGOS.md`); they belong to their owners and are not under the MIT licence.

## Components

### Price signs (map)

- **With a card** (`price-tag`): Enseigne background, the price in Big Shoulders, pointer underneath. The best one is Cône (`price-tag-best`). The selected one is 1.38 times larger.
- **The dot**: every station has a small grey dot where it is (Asphalte, see-through, with an outline in the map's colour; it grows from 1.5 px to 7 px across the zooms), with or without a card. A sign is lifted until its pointer ends on the outer edge of the dot, so the dot always shows under it. The dotted line to the selected station is drawn over the dots: it ends in the middle of that station's dot.
- **The best sign is always there**, wherever signs are shown: at every zoom but the whole province, where the map is about regions and shows no sign at all. It is drawn above everything else on the map. Nothing takes its place and nothing covers it.
- **Reference**: Papier background, 2 px Asphalte outline, the word "Référence" above the price.
- **Without a card** (`price-tag-quiet`): Papier tag with Asphalte numbers at the same size as a sign, with a fine outline, over the station's grey dot. It differs from a sign by its colour, not by being hard to read. Shown when zoomed in, or as soon as the screen holds few enough stations to read them all.
- **Town and region bubbles**: Papier with a hairline and the Map shadow, like the light tags: they are part of the map, not controls. A place name in Caption over its lowest price. A name wider than 88 px takes two centred lines of about the same length, cut after a hyphen or a space; it is never cut short with an ellipsis unless two lines are not enough. Shown when zoomed out: towns in between, regions for the whole province.
- Bubbles and light tags never pop in or out. One that comes onto the map grows into place with the spring (bubbles from 80% in 0.36 s, tags rising 4 px in 0.3 s, both fading in over 0.2 s); one that leaves, or gives its place to something more important, shrinks back and fades in 0.16 s, quicker than it came. A bubble that is still wanted is the same bubble: it slides with the map and is never drawn again, and when its lowest price changes only the number does. A town bubble that moves aside, for a sign or for a bubble that wins the space, slides there in 0.16 s, and back the same way.
- While the app glides the camera somewhere from further out than a town and its surroundings (zoom 11), or flies to another town, the prices and the bubbles fade out in 0.12 s and are off the map for the way; the selected sign and the best one ride along. A glide that stays at zoom 11 or closer at both ends keeps everything on the map and moves it along: there are few of them up close. Once the camera stops they come back in three waves over 0.18 s, from the selected station outwards: each fades in over 0.24 s while growing from 80% with the spring. The fades run on the graphics chip, so a busy phone does not make them stutter.
- When two signs would overlap, the less important one shrinks to a dot, which takes the place of the station's small dot. Importance: best, selected, reference, rank, then cheapest. A dot is drawn whole and alone or not at all: one that would reach under a sign or a bubble, or touch another dot (the grey dots of the other stations and the person's own included), is not drawn. Several stations on one spot read as one sign and a dot or two, never as a black heap or a dark sliver. A grey dot that is left out fades in 0.16 s.
- The selected sign and the reference sign are the two that may leave the top of their station to stay readable (the best sign has the place above, at one crossing or from far out): they hang under the station or sit beside it, pointer turned towards the station, and glide there with the signs' spring. The selected one still grows from its pointer.
- Signs drop in once when the map first appears, nearest first. After that they only move with the map.

### Station card

![A card unfolded](docs/design/img/unfolded.webp)

- **Folded**, top to bottom: brand badge, name and address with a round chevron (on Papier 2; on a phone in the dark, on the controls' grey, as the settings button, since Papier 2 hardly shows on a dark card; the column of a computer keeps its own, see below); the answer in large type beside the price pill; one comparison row; the "Y aller" button with the station's own badge after the words and the distance at its right end.
- **The answer** is what the person came for, so it is never pale. Paying less is in Gain ("−2,58 $ sur ton plein de 50 L"), paying more in Perte ("+1,61 $ sur ton plein de 50 L"): the sign and the colour give the direction, the words say the amount is for the whole fill-up, not per litre, and for how many litres. The words sit beside the amount on two short lines, "sur ton plein" over "de 50 L" (12 px, 14 px on a wide screen), in the amount's colour; the litres roll with the amount. A 320 px phone has no room for the first line and keeps "sur 50 L". The reference saves nothing against itself, so its card answers the question it raises instead: "Rien de mieux autour" when nothing saves even a cent, "Bon choix" with "à quelques sous près" (on two short lines beside it) when the best fill-up saves 1 to 49 cents, or "Il y a mieux" from 50 cents up. With "Il y a mieux" or "Bon choix", those words are set small and the row under them is the answer: the better station in a solid Cône box (`row-strip-better`), the one coloured box of the card, 48 px tall (52 px on a wide screen). It sits 6 px under the words (7 px on a wide screen) and the usual 8 px above "Y aller", so this card is exactly as tall as any other. In it, from the left: the station's badge (30 px); its name in bold on one line, with its price under it in a white pill that keeps its "¢/L"; then, at the right end, what it saves ("−4,64 $") and the chevron of a row that leads somewhere. The saving never shrinks and never touches the station: at least 12 px stay between them, and a name too long for its place is cut short with an ellipsis ("Station-service d…"). Everything on the orange is black, so the saving is not in Gain here. The box keeps the 14 px corners of a block, and holds a badge, a name and a price, so it is not taken for "Y aller", which is a pill. The amount belongs to that station, so it lives in its row and never beside the reference's own price. A zero is never shown as the answer.
- **A row that leads to another station's card** ends with a small chevron pointing right (16 px): the "vs" row leads to the reference, the orange row to the better station, "la suivante" to the next one. It is Gravier on a grey row and black on the orange one. A row that only states a fact ("La plus proche de toi", "Seule station autour") has none.
- **"Y aller" shows where it goes**: the card's own badge, 22 px, right after the words, verb then destination. On the reference's card the button sits under another station's row, and the badge says without a word that it leads to the reference, not to that station. The badge's outline takes the button's text colour, so its white disc still shows on the white button of dark mode.
- **Label** on the top edge, left: "Le meilleur plein" (Cône) or "Ta référence" (outlined, with a small × when the person chose it).
- **Way back**, top edge, right: an orange "Meilleur plein" pill on any selected card that is not the best.
- **Unfolded**: the card grows upward in place. Under the comparison row appear where the savings come from (price difference, detour), the other two fuels, the price chart, then "Ma référence" (around the position, "Partir d'ici" beside it, the two sharing the width) and, under them, the quieter "Prix inexact ?". "Y aller" stays at the bottom. The chevron turns. On the narrowest phones (360 px and less) the two outlined buttons tighten (13 px words) so that each stays on one line.
- **Stale price**: a price unchanged for 3 days or more ends the line under the name with a 12 px clock and the days ("5 j"), 12 px semibold in Gravier: quiet, but readable, never Gravier pâle. The address gives way to it (it is cut short first). The same mark ends a list row's second line, after the town.
- **Motion**: 0.42 s, `cubic-bezier(.16, 1, .3, 1)`, the content fading in just after. Neighbouring cards are 94% scale; on a phone they fade out and the map dims while a card is unfolded.
- **In the column of a computer** the card is the same, with three differences. Its chevron is a real button, 34 px, the one way into its details and out (the card itself only selects); it points down when the details are closed and turns over when they are open. A card that carries no label shows its rank in the label's place, a small Papier disc with the number in Big Shoulders. And it unfolds downward, quicker and without a bounce: 0.28 s to open (`cubic-bezier(.25, .4, .2, 1)`), 0.22 s to fold back, the content laid out once and only uncovered, so that nothing in it moves; with reduced motion it is simply there after a short fade. It has no "Meilleur plein" shortcut: the best card is the first of the column.
- The best card's "Y aller" is Cône (`button-go`); every other card's is Enseigne (`button-go-quiet`).

### Price chart

![Price chart](docs/design/img/chart.webp)

- A smooth line: flat while the price holds, a short soft ramp at each change. It never rises above or dips below a real price.
- 3 px Asphalte line that fades toward the past; the area under it fades to nothing; a Cône dot with a ring marks now.
- Two dotted levels, the highest and lowest price of the period, labelled on the right. Day lines and weekday labels underneath (dates for 30 days).
- A "7 jours / 30 jours" switch on the left. On the right, when the price last changed. Sliding a finger or the mouse along the chart moves the dot and replaces that text with the price and time under the finger.
- The line draws itself once when the card unfolds.
- On a computer whose window is at least 900 px tall, the plot is half as tall again (120 units of the drawing instead of 80); the labels and the line keep their sizes.

### Buttons

- **Main** (`button-go`): Cône pill, 44 px in cards, 52 to 56 px in sheets and on the welcome screen. Pressed: scales to 95%.
- **Quiet main** (`button-go-quiet`): same shape in Enseigne.
- **Outline** (`button-outline`): 1.5 px Asphalte outline. Selected: filled Enseigne. Used for "Ma référence" (a pin stuck in) and "Partir d'ici" (a map pin).
- **Quiet**: words and a 16 px icon in Gravier, no outline, as tall as the others to tap (44 px); Asphalte under the mouse. Used for "Prix inexact ?", which is about the Régie's data rather than the comparison.
- **Round**: a circle with one icon. Over the map it is 44 px in Commande (settings, back to my position); inside a sheet or a panel it lies flat on Papier 2 (close). The chevron button of a computer's cards and rows is one too, 32 to 34 px: a faint disc, solid Enseigne on the selected station.
- **Back to my position**: the round button on the map, with a target icon and no word. Its icon is its state, as in any maps app: the target with its centre filled in while the map is on the person, the bare outline of the target once the map was moved away. The centre pops in with the spring when the map comes back.
- **Focus**: 2 px outline, 2 px offset, on every control, in Cône encre in the light theme and in Cône in the dark. Cône is too pale on the light map (2.6:1 on its land, 2.1:1 on its water), where Cône encre is 4.3:1 and 3.4:1 (5.1:1 on Papier). What floats over the map also fills the 2 px between itself and the ring with Papier, so the ring keeps its contrast over the water and over the control's own shadow.

### Chips and switches

- **Chip** (`chip`): a Commande pill, 40 px tall (44 px in the row of controls of a computer), holding what is chosen and a small down arrow in Gravier (Nuit gravier in the light theme, on graphite). It opens the choice.
- **Place chip**: pin or target icon in orange, the place name. Opens the place search.
- **Fill-up chip**: a pump icon in Gravier, the fuel, a thin upright line, then the litres written as the stepper writes them (the number in Big Shoulders, a quiet "L"). Its arrow turns over while its menu is open. When the fuel changes the chip takes its new width with a spring and the new word rises into place; the litres roll.
- **Fill-up menu**: a Papier panel with 28 px corners, 238 px wide, hanging 8 px under the fill-up chip, its right edge on the chip's. Two Papier 2 tracks, 6 px apart: the fuel switch, and under it the litres stepper. It grows out of the chip (from 86%, with a quick spring) and its two rows arrive in turn, 0.05 s apart; it leaves faster than it came (0.14 s). It opens with its values in place: nothing rolls until the person changes something.
- **Fuel switch**: the three fuels side by side in a pill; the selected one sits on an Enseigne thumb that slides between them. In the fill-up menu.
- **Litres stepper**: minus, the number and "L", plus, on a Papier 2 track with two round Papier buttons (44 px). The number rolls. The same one in the fill-up menu and in the settings.
- **Segmented control**: Papier 2 track, selected option on Enseigne. Used in settings and on the chart.
- **View switch** (computer): two sides in a pill, "Liste" and "Fiches", each with its icon, in the column's head. The side in use sits on an Enseigne thumb that slides to the other (0.42 s, a slight overshoot). The track is a 9% tint of Asphalte, so it shows on the relief.
- **Car size**: three vehicles from the icon sets: a small car, a car and an SUV. Each stands for a range of consumption; the highlighted one follows the number. They set the average, so they show under "Moyenne" only.
- **Consumption stepper**: as the litres stepper, the number followed by "L/100 km". Each of the town and highway pair is named on its left, in Asphalte 15 px semibold ("Ville", "Autoroute"), the buttons and the number kept to the right. Under the stepper(s), one line in Gravier 13 px says what the numbers come to.
- **Switch**: a setting on or off. A Papier 2 row, its words on the left in Asphalte 15 px semibold (they switch it too), a round (i) right after them when the setting needs a reason (it shows the reason under the row, in Gravier 13 px), and the switch at the right end: a 44 × 26 px track, a 22% tint of Asphalte when off, Enseigne when on, never Cône; its Papier knob slides with the spring. Used for "J'ai une carte Costco".

### List rows

![The list](docs/design/img/list.webp)

Two lines per station: rank, badge, name, distance and town, price pill; under them a bar whose length is the savings, and the signed amount. The best row has a Cône rank and bar. The reference row shows an outlined "Référence" tag instead of an amount. The selected row sits on Papier 2.

On a computer the rows are the same, in the column, with a round chevron button at the end of the second line (in an overview, at the end of the row): the row selects, the button opens the details under it. The selected row is a raised white card (see Layout), and the price pill takes the colour of what the station is, as on its card: Cône for the best, outlined for the reference. In an overview the selected row has a second line: what the fill-up costs there in Big Shoulders 25 px, plain Asphalte ("66,55 $", then "pour ton plein / de 50 L" on two short lines in Gravier), and an outlined "Partir d'ici" button, 38 px, at its right end. In an overview (see behaviour), rows are a single line with no bar and no amount. Distances are written "4,2 km" when measured by road and "≈ 4,2 km" when estimated. Under the last row, when distances are by road, "Routes © les contributeurs d’OpenStreetMap" (linked to OpenStreetMap's copyright page) is set like the source line.

### Sheets and panels

On a phone, a sheet rises from the bottom over a 42% black scrim, with a grab handle and a round close button; dragging it down closes it.

On a computer nothing rises and nothing dims: what a control opens hangs beside that control, as a Papier panel with 28 px corners and the High shadow, and grows out of it (from 90%, with the quick spring of the fill-up menu; it leaves in 0.14 s). The place search, 360 px wide, hangs under the place chip. The settings, one column 372 px wide, hang under their button, right edges aligned, set a little tighter than on a phone so that they fit a short window. The price report, 344 px wide, sits beside the column of stations, level with the "Prix inexact ?" button that opened it. They are over the map only: none reaches the column.

**On the map, with a mouse.** The price under the mouse grows a little (1.3 times; a light tag takes the look of a sign), and a small Papier tip with 14 px corners and the Low shadow stands above it: the station's badge (22 px), its name in bold over how far it is, and what it would save in Big Shoulders 20 px, in Gain or Perte ("Référence" in an outlined pill on the reference). The price of the station under the mouse in the column grows the same way. When the map does not show that station, a small Enseigne tag (Cône for the best fill-up) with its price and an arrow toward it waits at the edge of the map.

### Icons

From [Lucide](https://lucide.dev) (ISC licence), all set the same way in `src/app/ui/icons.tsx`: rounded 1.7 px strokes at 16 or 18 px, in the text colour. No emoji, no typed symbols standing in for icons. Two exceptions: the arrow of "Y aller" is solid, and the warning triangle is filled Jaune panneau with a black edge and mark, like the road sign. The vehicles of the settings are three shapes at three sizes (28, 40 and 50 px), so that small, medium and large read at a glance; the small car and the SUV come from [Tabler](https://tabler.io/icons) (MIT licence), which draws in the same style, because Lucide has a single car seen from the side and no SUV. Only one thing is drawn for this app: the gauge beside the name, which is its logo. The brand badges hold the banners' own logos, or the same Lucide pump as the fill-up chip (in Gravier, at half the badge's width) for a station whose logo we do not have.

The app icon is an upright fuel gauge: the arc and its marks, an orange needle, a small pump in the bottom right corner, and no letters (`public/icon.svg`). Until December 2026 it had an F at the top and an E at the bottom; they were taken out because they could not be read at a phone's icon size. The icons a phone puts on its home screen (`public/*.png`) are made from it with ImageMagick: drawn square, since the phone rounds the corners itself, and the maskable one with the drawing at 84 % of its size, so that Android's round masks never cut into it. When the icon changes, they are made again. Beside the name it is reduced to the arc and the needle.

![App icon](docs/design/img/icon.webp)

### Motion, in general

- Things that follow the finger use springs (stiffness about 330, damping about 34) and keep their momentum on release.
- One opening moment: on first open, the three title lines rise in turn, then the buttons.
- While the map loads, the app's gauge stands on the relief in the middle of the part of the map left clear, drawn in Asphalte with its orange needle. The needle rises from E as the map gets its code, its style, its first tiles and the prices, creeping on while a part is slow, damped like a real gauge's and swaying a degree or two; at F it settles, and the relief fades away onto the map (0.46 s), the gauge lifting a little as it goes. A load quicker than 0.3 s shows no gauge, only the relief giving way. The page itself shows the same gauge before the app's code has arrived. No words. While the gauge is up, only the controls at the top stand on the relief: the cards, their dots and the list's strip (on a computer, the column) wait for the map, even when the prices and the ranking are there first, and come in as the relief fades, lightly one after the other: the strip slides up, the cards rise and fade in, then the dots; on a computer the column slides in from the left and its cards rise (about 0.9 s in all, an even ease-out, never a pop). With reduced motion they fade in. A map that never loads gives way after 12 s all the same, and the stations come in then.
- The camera glides to what is nearby; to another town it flies, rising on the way and coming down there, so the map never crosses country whose tiles are not there yet. The tiles of where it goes are asked for as it leaves. It sets off once the page draws its frames on time again (at most 0,4 s after the tap): started under the work a tap sets off (cards coming in, the list closing), it lost its first frames and seemed to jump there. The town bubbles of every zoom are worked out ahead of time, while the page has nothing else to do, so the first glide in has nothing to work out on the way.
- Nothing else moves by itself.
- What opens from a control grows out of that control (the fill-up menu from its chip) and leaves faster than it came.
- With reduced motion, every movement becomes an instant change or a fade.

## Do's and Don'ts

### Do:

- **Do** keep orange for the best option and the main action only.
- **Do** write prices as `171,9 ¢/L` in Big Shoulders with tabular figures.
- **Do** make every control explain itself with an icon and a familiar shape.
- **Do** keep the source line ("Prix déclarés par les stations à la Régie") visible on the main screen at all times, once the map shows (while it loads, the stations and their strip wait for it).
- **Do** give every pressable thing a 44 px hit area and a visible focus ring.
- **Do** let a changed number roll, and let a changed layout move with a spring.
- **Do** check both themes; in dark mode signs are light with black text.

### Don't:

- **Don't** add instruction or hint text ("tap here", "swipe to see more").
- **Don't** colour prices green, yellow or red.
- **Don't** use frosted glass, blur, or see-through panels over the map.
- **Don't** put a border and a shadow on the same raised surface. (The Papier tags and bubbles on the map are the exception: their hairline is what shows them on the dark map.)
- **Don't** write labels in capital letters or join facts with middle dots.
- **Don't** use Gravier pâle for text that carries information.
- **Don't** draw a curve through prices that never existed; the chart's ramps connect real prices only.
- **Don't** cover the column of stations with another panel on a computer, and don't move the map because something opened.
- **Don't** show a brand as initials, draw a logo ourselves, or alter a real one: no recolouring, cropping, stretching or redrawing. The one exception is written down in `src/app/assets/logos/LOGOS.md`: Petro-Canada's leaf, shown without the name under it.
