# Left for later

Things decided or noticed but not done yet, so they don't get lost. Last updated 2026-12-04. Remove an item when it ships.

## Features already decided

- **"À peine mieux" headline.** When the best station saves only 1–49 ¢ on a fill-up, the reference card says "À peine mieux" instead of an amount; "Rien de mieux" stays only for when nothing at all is better.
- **Costco setting.** A setting "I have a Costco card", ON by default, with a small info icon (tap/hover) saying Costco gas needs a membership. When off, Costco stations are left out.
- **Old-price marker.** A small marker on a station whose price hasn't changed for 3 days or more (today only the unfolded chart says "inchangé depuis N jours").
- **"Start from this station" with a real position.** In a place chosen by hand, "Partir d'ici" already exists. Still open: letting someone who uses their position start from a station they pass anyway (a far reference keeps counting the driving saved by closer stations).
- **Taller price chart on big computer screens** (was in the computer-layout mockup, not built).

## Look and wording to polish

- **Consumption setting** ("Moyenne" / "Ville et route"): its look and wording are still the minimal version built with road distances.
- **Detour line on a card**: it can now say a station is farther but uses less fuel (highway); the wording needs a pass.
- **Phone cards**: when road distances arrive late and reorder the cards, the cards next to the front one jump instead of sliding.
- **Computer animations still below 60 fps on a slow laptop**: opening details on a card (~40 fps); picking another station while details are open (18–31 fps, the map's own move); the first frame of a Liste ↔ Fiches switch (~0.4 s).
- **Design doc pictures** (`docs/design/img/`) still show older layouts; screenshots aren't committed, so refresh them only on purpose.

## Map and data

- **Border towns**: road distances fall back to the "≈" estimate when a route might pass through Ontario, New Brunswick or the US. Could be fixed by adding a ~20 km strip of the neighbouring OpenStreetMap extracts to the road build.
- **Turn restrictions** aren't used by the road search (accuracy is already good without them).
- **Borough names**: Brossard and Terrebonne have none, so up close they get one bubble per screen.
- **A grey station dot can peek from under a light price tag** (check whether the 2026-12-04 dot fix changed this).
- **`npm run parts`** relies on libraries that come with MapLibre but aren't listed in `package.json`.
- **`scripts/roads/build.mjs`** misreads node files under 4 KB (harmless for the real map, only seen on tiny test maps).

## Tests and housekeeping

- **Reference pictures are local** (git-ignored), so each machine keeps its own. On the desktop, 7 phone pictures were out of date on 2026-12-04; the phone dark pictures (`dark-main`, `dark-unfolded`) show see-through corners at the list strip that only appear over the tests' empty map (an unfinished fix idea is in the desktop's `~/handoff/jauge/test-race/unfolded-corner-wip.patch`).
- **Timing-sensitive test**: "the card kept in front between the two steps lets go once it loses its price" (wide) failed once in a full run and passed alone.
- **A one-off hang on GitHub** ("a screen made bigger shows what that view shows", phone) couldn't be reproduced; failed GitHub runs now keep a step-by-step recording to show where it got stuck if it happens again.
- **History notes** (can't be fixed without rewriting history, which we don't do): commit `4760dd3c`'s message calls holes in the Quebec outline "other provinces' enclaves", unverified; two intermediate commits of the computer layout (`7c2037ff`, `509107f1`) don't build on their own.
