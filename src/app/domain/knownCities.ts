// The cities people know by name: the municipalities of 40 000 residents or more, with how many live there. On the map
// the bubble of one of them is not hidden by the bubble of a place people know less (areas.ts). Written by
// `npm run cities` (scripts/cities/make.mjs) from the Répertoire des municipalités du Québec, ministère des
// Affaires municipales et de l'Habitation (CC BY 4.0), read on 2026-12-03: do not edit by hand.
import { townKeyOf } from './station'

const CITIES: [name: string, region: string, residents: number][] = [
  ['Montréal', 'Montréal', 1913561],
  ['Québec', 'Capitale-Nationale', 595190],
  ['Laval', 'Laval', 459650],
  ['Gatineau', 'Outaouais', 305437],
  ['Longueuil', 'Montérégie', 268546],
  ['Sherbrooke', 'Estrie', 184478],
  ['Lévis', 'Chaudière-Appalaches', 161582],
  ['Saguenay', 'Saguenay-Lac-Saint-Jean', 151946],
  ['Trois-Rivières', 'Mauricie', 149423],
  ['Terrebonne', 'Lanaudière', 126199],
  ['Saint-Jean-sur-Richelieu', 'Montérégie', 100967],
  ['Brossard', 'Montérégie', 98240],
  ['Repentigny', 'Lanaudière', 90815],
  ['Drummondville', 'Centre-du-Québec', 85601],
  ['Saint-Jérôme', 'Laurentides', 85366],
  ['Granby', 'Estrie', 72078],
  ['Mirabel', 'Laurentides', 68402],
  ['Blainville', 'Laurentides', 61742],
  ['Saint-Hyacinthe', 'Montérégie', 60881],
  ['Mascouche', 'Lanaudière', 56649],
  ['Châteauguay', 'Montérégie', 53484],
  ['Shawinigan', 'Mauricie', 51820],
  ['Rimouski', 'Bas-Saint-Laurent', 51598],
  ['Dollard-des-Ormeaux', 'Montréal', 50216],
  ['Victoriaville', 'Centre-du-Québec', 49854],
  ['Saint-Eustache', 'Laurentides', 47448],
  ['Salaberry-de-Valleyfield', 'Montérégie', 47098],
  ['Vaudreuil-Dorion', 'Montérégie', 46423],
  ['Rouyn-Noranda', 'Abitibi-Témiscamingue', 43077],
  ['Boucherville', 'Montérégie', 42067],
]

/** How many people live in each known city, by the key of the town (`townKey`). */
export const KNOWN_CITIES: ReadonlyMap<string, number> = new Map(
  CITIES.map(([name, region, residents]) => [townKeyOf(name, region), residents]),
)
