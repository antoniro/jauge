# Glossary

The words Jauge uses, in the code, in the interface and in the documentation. Jauge is an open-source web app that shows where to buy gas near you in Quebec, using the prices stations must publish with the Régie de l'énergie.

Use the word in bold. The words after _Avoid_ mean the same thing and are not used.

## Stations and prices

**Régie**:
The Régie de l'énergie, the Quebec agency that receives the prices each Station reports and publishes them. The app only relays what the Régie publishes.
_Avoid_: Revenu Québec, the government, the API

**Station**:
A gas station listed by the Régie, with its brand, address and the prices it currently posts.
_Avoid_: Gas bar, pump, outlet

**Fuel type**:
One of the three grades the Régie lists: Regular (Régulier), Super and Diesel. The person picks one, and every comparison uses only that grade.
_Avoid_: Grade, octane, product

**Posted price**:
What a Station currently charges for one litre of a Fuel type, in cents, as reported to the Régie.
_Avoid_: Pump price, current price, rate

**Price discrepancy**:
A difference between a Station's Posted price and what it actually charges at the pump, usually because the Station has not updated its price with the Régie.
_Avoid_: Wrong price, app error, bug

**Stale price**:
A Posted price that has not changed for 3 days or more, counted to when the prices on screen date from, which usually means the Station stopped updating it with the Régie. Cards and list rows mark it with a clock and the days.
_Avoid_: Old price, outdated price, frozen price

**Out-of-date prices**:
Posted prices the app could not refresh for more than an hour. From the moment they turn an hour old, the app says since when, instead of showing them as current. Not the same as a Stale price, which is about one Station.
_Avoid_: Stale data, old prices

**Price change**:
The moment a Station's Posted price for a Fuel type becomes a different number. A Station can have several in one day.
_Avoid_: Update, tick

**Price history**:
Every Price change recorded for a Station, starting from the day this app began collecting them. Between two changes the price is flat.
_Avoid_: Trend, archive

## Savings

**Fill volume**:
How many litres the person plans to buy on this stop. It defaults to 50 L and the person can change it.
_Avoid_: Tank size, tank capacity

**Fuel consumption**:
How much fuel the person's vehicle uses, in litres per 100 km. It defaults to 8 L/100 km on average and the person can change it. It is also known, or worked out, for town and highway driving apart: a regular car burns 1.32 times more in town than on the highway, and the average is 55 % town and 45 % highway, as in Natural Resources Canada's ratings; the person can set both (a hybrid burns less in town).
_Avoid_: Mileage, efficiency, MPG

**Road distance**:
How far a Station is from the Starting point by road: the length of the fastest route, the one a GPS app picks, measured on the phone from OpenStreetMap's roads. Part of it is highway driving (roads driven at 80 km/h or more), the rest town driving. Written without "≈".
_Avoid_: Driving distance, route length, real distance

**Estimated distance**:
A Station's distance when no Road distance is known: the straight line multiplied by 1.3. Always written with "≈", and its driving burns the average Fuel consumption.
_Avoid_: Approximate distance, straight-line distance (that is the line before the 1.3)

**Search radius**:
How far around the Starting point the app looks for Stations to rank, by Road distance (and, in an Overview, how far around the middle of the Place it lists them, by Estimated distance). It defaults to 10 km, widens to 25 km when fewer than 5 Stations are found, and the person can change it. When the Reference station is picked or lies beyond it, the Stations compared reach past the Reference station by the same distance, but never past the farthest a Reference station can be.
_Avoid_: Range, zone, area

**Reference station**:
The Station every other one is compared against: the one the person would have gone to anyway. By default it is the closest Station that sells the chosen Fuel type; the person can pick another, up to 50 km from their Position, or in the countryside as far as the closest Station plus the search radius, in whole km (one farther becomes the Starting point instead). Shown as "Ta référence".
_Avoid_: Baseline station, default station, nearest

**Detour cost**:
What the extra driving to reach a Station costs, compared with going to the Reference station, counting the trip there and back, or one way when the person sets the detour to "Aller simple": the litres it burns (town and highway kilometres each at their own Fuel consumption), at the Reference station's Posted price. It is negative for a Station closer than the Reference station, or reached on roads that burn less: the driving saved.
_Avoid_: Travel cost, driving cost

**Real savings**:
The money saved on the Fill volume at a Station's Posted price, compared with the Reference station, minus the Detour cost. Both parts are rounded to whole cents first, so the amount is exactly what the two shown parts add up to. It can be zero or negative.
_Avoid_: Savings, discount, net saving

**Best fill-up**:
The Station with the highest Real savings in the Search radius. Shown as "Le meilleur plein"; it is the one thing drawn in the accent colour.
_Avoid_: Best deal, cheapest, winner

**Selected station**:
The Station whose card is in front and which the map is showing. Selecting a Station does not change the Reference station. On a computer, selecting is all a click on a Station does, whatever the Station: its Details stay closed, and only "Ma référence" changes the Reference station.
_Avoid_: Chosen station, favourite, target, active station

**Details**:
What a Station's card unfolds to show (on a computer, a row of the list too): where its Real savings come from, its other Fuel types, its Price history, "Ma référence" and "Prix inexact ?". On a computer they open only on purpose, from the Station's round chevron button or with Enter, and close when another Station is selected.
_Avoid_: Station page, panel, expanded view

**Fill-up cost**:
What the Fill volume costs at a Station's Posted price: "66,55 $ pour ton plein de 50 L". Shown on a computer for the Selected station of an Overview, where nothing is compared yet. It is a price to pay, not Real savings.
_Avoid_: Total, amount (the amount of a card is its Real savings)

**Better option**:
On a Reference station: the Best fill-up, when it saves at least 1 ¢ more, shown in the orange row below ("Il y a mieux" from $0.50 up, "Bon choix, à quelques sous près" for 1–49 ¢).
_Avoid_: Recommendation, suggestion

## Where the person is looking

**Position**:
Where the person actually is, as given by their device, kept up to date while the app is in view. Only a Position puts a "you are here" dot on the map.
_Avoid_: Location, GPS, current place

**Place**:
A town, neighbourhood or spot on the map the person chose to look at by hand. A Place is never treated as a Position.
_Avoid_: Location, city, address

**Overview**:
What the person sees after choosing a Place and before picking a Starting point: the map of the Place with every price, and a list sorted by Posted price. Nothing is ranked by Real savings yet.
_Avoid_: Browse mode, explore

**Starting point**:
Where distances and Detour costs are measured from: the person's Position, or, after choosing a Place, the Station they tapped there (which is then also the Reference station). On a computer a click in an Overview only selects, and "Partir d'ici" on the Selected station makes it the Starting point. A Station tapped too far from the Position to be the Reference station becomes the Starting point in its town, as if that town had been chosen by hand; so does any Station whose "Partir d'ici" is used around the Position (one the person drives past anyway).
_Avoid_: Origin, anchor, home

**Area price**:
The lowest Posted price among the Stations of one town (of one Town part inside a big town, of a few towns close together from further out), shown on the map when it is zoomed out under the name of the place most of those Stations are in. With the whole province on screen, of one administrative region.
_Avoid_: Average price, cluster

**Town part**:
A named part of a town that is wider than one map bubble: a borough, a sector, a town merged into a city (Rosemont in Montréal, Sainte-Foy in Québec). Its name and where it is written come from the base map; the list ships with the app and is made again each month.
_Avoid_: Neighbourhood (smaller than what is meant), district

**Place weight**:
How much a place counts on the map: how many Stations it has, whatever their Fuel type. A Town part weighs the Stations of its town nearer its name than the middle of the town or another part's name. Where two Area prices would overlap, a place with three times the weight of the other (counting 2 more on each side) keeps the space, whatever the prices; from far out, only places heavy enough get an Area price at all.
_Avoid_: Size, importance, population, known city

## Around the app

**Tour**:
The few pointers shown over the real screen the first time, one Stop at a time, each lighting up one thing on it ("Revoir la visite" in the settings shows them again). The only instruction text in the app.
_Avoid_: Onboarding, tutorial, walkthrough, coach marks

**Stop**:
One pointer of the Tour, about one thing on screen: where to start in an Overview, the Reference station and how to take another, the fill-up, the settings. Each is shown once.
_Avoid_: Step, slide, hint

**Version**:
Which build of the app is running: the day of the commit it was built from and that commit's short name, shown in À propos and carried by a problem report.
_Avoid_: Release, build number

## On a computer

**Column**:
On a computer (a window 1200 px wide or more), where the Stations stand: one column at the left of the map, with the name and the station count at its head and the source of the prices at its foot.
_Avoid_: Side panel, sidebar, drawer

**View**:
One of the two ways the Column shows a ranking, chosen with the switch in its head: "Fiches", the Stations' cards one above the other, or "Liste", one row per Station. The Column opens on the cards when the window shows at least three of them whole; the View the person chose is kept.
_Avoid_: Mode, tab, layout
