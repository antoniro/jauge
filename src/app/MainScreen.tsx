// The one screen of the app: the map, the best stations as cards, the full list, and the sheets around them.
// Rules: docs/design/behaviour.md. Look: DESIGN.md.
import { AnimatePresence } from 'motion/react'
import { Suspense, lazy, useMemo, useState } from 'react'
import { placeName, signsOf } from './domain/looking'
import { townsWithStations } from './domain/places'
import type { Fuel, Station } from './domain/station'
import type { ChangeSettings, Settings as SettingsType } from './state/settings'
import { useScreen } from './state/useScreen'
import './styles/controls.css'
import './styles/map.css'
import './styles/card.css'
import './styles/chart.css'
import './styles/list.css'
import './styles/sheets.css'
import './styles/welcome.css'
import './styles/settings.css'
import './styles/wide.css'
import type { LayoutProps } from './ui/layout'
import { mapCover } from './ui/layout'
import { PhoneLayout } from './ui/PhoneLayout'
import { PlaceSearch } from './ui/PlaceSearch'
import { Recentre } from './ui/Recentre'
import { ReportPrice } from './ui/ReportPrice'
import { SearchHere } from './ui/SearchHere'
import { Settings } from './ui/Settings'
import { Sheet } from './ui/Sheet'
import { StationList } from './ui/StationList'
import { Toast } from './ui/Toast'
import type { Controls } from './ui/TopControls'
import { Welcome } from './ui/Welcome'
import { WideLayout } from './ui/WideLayout'

// the map library is most of the app's weight: everything else is on screen before it arrives
const StationMap = lazy(() => import('./ui/map/StationMap'))

interface Props {
  stations: Station[]
  /** when the prices date from, if they are not current */
  outOfDateSince: number | null
  settings: SettingsType
  onSettings: ChangeSettings
  dark: boolean
  /** the list sits beside the map instead of under it */
  wide: boolean
  width: number
  height: number
}

export default function MainScreen({
  stations,
  outOfDateSince,
  settings,
  onSettings,
  dark,
  wide,
  width,
  height,
}: Props) {
  const { screen, shown, held, front, report, locating, notice, mapAsked, actions } = useScreen(stations, settings)
  // while a new starting point waits for its road distances, a request to the map waits with it: the map then
  // frames what is shown once they are in, not what was shown before
  const [asked, setAsked] = useState(mapAsked)
  if (!held && asked !== mapAsked) setAsked(mapAsked)
  const { looking, sheet } = screen
  /** the map shows the person where it last put them (it says so itself) */
  const [centred, setCentred] = useState(false)
  const { fuel } = settings
  const towns = useMemo(() => townsWithStations(stations), [stations])
  const signs = useMemo(() => signsOf(shown), [shown])

  const ranking = shown.kind === 'ranking' ? shown : null
  const selected = ranking?.cards[front] ?? null
  const unfolded = ranking != null && screen.unfolded

  const controls: Controls = {
    placeName: placeName(looking),
    atPosition: looking.at === 'position',
    locating,
    fuel,
    fillLitres: settings.fillLitres,
    onFuel: (fuel: Fuel) => {
      onSettings({ fuel })
      actions.changeFuel(fuel)
    },
    onLitres: (fillLitres) => onSettings({ fillLitres }),
    onPlace: () => actions.openSheet('place'),
    onSettings: () => actions.openSheet('settings'),
  }
  const layout: LayoutProps = {
    width,
    height,
    controls,
    shown,
    front,
    screen,
    settings,
    actions,
    outOfDateSince,
    list: (
      <StationList
        fuel={fuel}
        shown={shown}
        selectedId={selected?.station.id}
        onPick={actions.pick}
        onUnfold={actions.unfold}
      />
    ),
  }
  const cover = mapCover(wide, {
    cards: ranking != null,
    list: shown.kind !== 'nothing',
    unfolded,
    sheet: sheet != null,
  })

  return (
    <div className={wide ? 'main-screen wide' : 'main-screen'}>
      <Suspense>
        <StationMap
          dark={dark}
          stations={stations}
          fuel={fuel}
          signs={signs}
          bestId={ranking ? ranking.best.station.id : signs[0]?.id}
          referenceId={ranking?.reference.station.id}
          selected={selected?.station ?? null}
          position={looking.at === 'position' ? looking.position : null}
          asked={asked}
          start={ranking?.start ?? null}
          bounds={!ranking && looking.at === 'place' ? looking.place.bounds : null}
          coverTop={cover.top}
          coverBottom={cover.bottom}
          coverLeft={cover.left}
          onPick={actions.pick}
          onAway={actions.wander}
          onCentred={setCentred}
        />
      </Suspense>
      <Toast text={notice} />
      {wide ? <WideLayout {...layout} /> : <PhoneLayout {...layout} />}
      <Recentre
        shown={looking.at === 'position' && (wide || !screen.listOpen)}
        centred={centred}
        lift={wide ? 0 : cover.bottom}
        onRecentre={actions.showOnMap}
      />
      <SearchHere place={ranking && !screen.listOpen ? screen.away : null} onSearch={actions.searchHere} />

      <AnimatePresence>
        {screen.welcome && (
          <Welcome key="welcome" wide={wide} locating={locating} onNear={actions.locate} onChoose={controls.onPlace} />
        )}
      </AnimatePresence>
      <Sheet open={sheet === 'place'} onClose={actions.closeSheet} wide={wide} label="Choisir un endroit">
        <PlaceSearch towns={towns} locating={locating} onTown={actions.lookAtPlace} onMyPosition={actions.locate} />
      </Sheet>
      <Sheet open={sheet === 'settings'} onClose={actions.closeSheet} wide={wide} label="Réglages">
        <Settings settings={settings} onChange={onSettings} onFuel={controls.onFuel} />
      </Sheet>
      <Sheet open={report != null} onClose={actions.closeSheet} wide={wide} label="Signaler un prix inexact">
        {report && <ReportPrice fuel={fuel} ranked={report} />}
      </Sheet>
    </div>
  )
}
