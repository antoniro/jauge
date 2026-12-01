// The one screen of the app: the map, the best stations as cards, the full list, and the sheets around them.
// Rules: docs/design/behaviour.md. Look: DESIGN.md.
import { AnimatePresence } from 'motion/react'
import { Suspense, lazy, useMemo } from 'react'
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
import { LIST_PEEK, PhoneLayout } from './ui/PhoneLayout'
import { PlaceSearch } from './ui/PlaceSearch'
import { ReportPrice } from './ui/ReportPrice'
import { SearchHere } from './ui/SearchHere'
import { Settings } from './ui/Settings'
import { Sheet } from './ui/Sheet'
import { StationCount, StationList } from './ui/StationList'
import { Toast } from './ui/Toast'
import { Welcome } from './ui/Welcome'
import { WideLayout } from './ui/WideLayout'

// the map library is most of the app's weight: everything else is on screen before it arrives
const StationMap = lazy(() => import('./ui/map/StationMap'))

interface Props {
  stations: Station[]
  settings: SettingsType
  onSettings: ChangeSettings
  dark: boolean
  /** the list sits beside the map instead of under it */
  wide: boolean
  height: number
}

export default function MainScreen({ stations, settings, onSettings, dark, wide, height }: Props) {
  const { screen, shown, front, locating, notice, actions } = useScreen(stations, settings)
  const { looking, sheet } = screen
  const { fuel } = settings
  const towns = useMemo(() => townsWithStations(stations), [stations])
  const signs = useMemo(() => signsOf(shown), [shown])

  const ranking = shown.kind === 'ranking' ? shown : null
  const selected = ranking?.cards[front].ranked.station
  const unfolded = ranking != null && screen.unfolded
  const reported = typeof sheet === 'object' ? ranking?.ranking.list.find((r) => r.station.id === sheet?.report) : null

  const controls = {
    placeName: placeName(looking),
    atPosition: looking.at === 'position',
    locating,
    fuel,
    fillLitres: settings.fillLitres,
    // the answer for another fuel is its own best fill-up, not the station that was in front
    onFuel: (fuel: Fuel) => {
      onSettings({ fuel })
      actions.select(null)
    },
    onLitres: (fillLitres: number) => onSettings({ fillLitres }),
    onPlace: () => actions.openSheet('place'),
    onSettings: () => actions.openSheet('settings'),
  }
  const count = shown.kind === 'nothing' ? null : <StationCount shown={shown} />
  const list = (
    <StationList fuel={fuel} shown={shown} selectedId={selected?.id} onPick={actions.pick} onUnfold={actions.unfold} />
  )

  // what the map must leave clear, in px
  const margins = wide
    ? { top: 90, bottom: !ranking || unfolded ? 40 : 250, left: sheet ? 900 : unfolded ? 444 + 360 + 48 : 484 }
    : { top: 128, bottom: shown.kind === 'nothing' ? 0 : ranking ? LIST_PEEK + 238 : LIST_PEEK, left: 64 }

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
          selected={selected ?? null}
          position={looking.at === 'position' ? looking.position : null}
          start={ranking?.start ?? null}
          bounds={!ranking && looking.at === 'place' ? looking.place.bounds : null}
          marginTop={margins.top}
          marginBottom={margins.bottom}
          marginLeft={margins.left}
          onPick={actions.pick}
          onAway={actions.wander}
        />
      </Suspense>
      <Toast text={notice} />
      {wide ? (
        <WideLayout
          height={height}
          controls={controls}
          shown={shown}
          front={front}
          unfolded={unfolded}
          fuel={fuel}
          actions={actions}
          count={count}
          list={list}
        />
      ) : (
        <PhoneLayout
          height={height}
          dark={dark}
          controls={controls}
          shown={shown}
          front={front}
          screen={screen}
          fuel={fuel}
          actions={actions}
          count={count}
          list={list}
        />
      )}
      <SearchHere place={ranking && !screen.listOpen ? screen.away : null} onSearch={actions.searchHere} />

      <AnimatePresence>
        {screen.welcome && (
          <Welcome
            key="welcome"
            dark={dark}
            wide={wide}
            locating={locating}
            onNear={actions.locate}
            onChoose={controls.onPlace}
          />
        )}
      </AnimatePresence>
      <Sheet open={sheet === 'place'} onClose={actions.closeSheet} wide={wide} label="Choisir un endroit">
        <PlaceSearch towns={towns} locating={locating} onTown={actions.lookAtPlace} onMyPosition={actions.locate} />
      </Sheet>
      <Sheet open={sheet === 'settings'} onClose={actions.closeSheet} wide={wide} label="Réglages">
        <Settings settings={settings} onChange={onSettings} />
      </Sheet>
      <Sheet open={reported != null} onClose={actions.closeSheet} wide={wide} label="Signaler un prix inexact">
        {reported && <ReportPrice fuel={fuel} ranked={reported} />}
      </Sheet>
    </div>
  )
}
