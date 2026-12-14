// The one screen of the app: the map, the best stations as cards, the full list, and the sheets around them.
// Rules: docs/design/behaviour.md. Look: DESIGN.md.
import { AnimatePresence } from 'motion/react'
import { Suspense, lazy, useEffect, useMemo, useState } from 'react'
import { placeName, signsOf } from './domain/looking'
import { townsWithStations } from './domain/places'
import { stationName, stationWhere, type Fuel, type Station } from './domain/station'
import type { ChangeSettings, Settings as SettingsType } from './state/settings'
import { mapLoading, useMapLoading } from './state/mapLoading'
import { useTour } from './state/tour'
import { useScreen } from './state/useScreen'
import { useWhatsNew } from './state/whatsNew'
import './styles/controls.css'
import './styles/map.css'
import './styles/card.css'
import './styles/chart.css'
import './styles/list.css'
import './styles/sheets.css'
import './styles/welcome.css'
import './styles/settings.css'
import './styles/wide.css'
import './styles/loader.css'
import './styles/tour.css'
import './styles/whatsnew.css'
import type { LayoutProps } from './ui/layout'
import { ROOMY_FROM, mapCover, wideVariables } from './ui/layout'
import { MapLoader } from './ui/MapLoader'
import { PhoneLayout } from './ui/PhoneLayout'
import { PlaceSearch } from './ui/PlaceSearch'
import { Recentre } from './ui/Recentre'
import { ReportPrice } from './ui/ReportPrice'
import { SearchHere } from './ui/SearchHere'
import { Settings } from './ui/Settings'
import { Sheet } from './ui/Sheet'
import { Toast } from './ui/Toast'
import { Tour } from './ui/Tour'
import type { Controls } from './ui/TopControls'
import { Welcome } from './ui/Welcome'
import { WhatsNew } from './ui/WhatsNew'
import { WideLayout } from './ui/WideLayout'

/** How long the stations take to come in once the map shows, delays included. Also in styles/loader.css. */
const ENTERED_MS = 1100

// the map library is most of the app's weight: everything else is on screen before it arrives
const TripPlanner = lazy(() => import('./ui/TripPlanner'))
const StationMap = lazy(() => import('./ui/map/StationMap'))

interface Props {
  stations: Station[]
  /** when the prices date from, if they are not current */
  outOfDateSince: number | null
  settings: SettingsType
  onSettings: ChangeSettings
  dark: boolean
  /** a computer: the stations stand in a column beside the map (ui/WideLayout); else the phone's layout */
  wide: boolean
  width: number
  height: number
}

/** The fill-up menu is open: the person is choosing, the tour waits for them. */
const fillMenuOpen = () => document.querySelector('.fuel-chip[aria-expanded="true"]') != null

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
  const { screen, shown, held, front, activeId, report, locating, notice, mapAsked, actions } = useScreen(
    stations,
    settings,
  )
  // while a new starting point waits for its road distances, a request to the map waits with it: the map then
  // frames what is shown once they are in, not what was shown before
  const [asked, setAsked] = useState(mapAsked)
  if (!held && asked !== mapAsked) setAsked(mapAsked)
  const { looking, sheet } = screen
  const [planning, setPlanning] = useState(false)
  const departure = planning && looking.at === 'place' ? stations.find((s) => s.id === looking.startId) : null
  const openTrip = () => {
    actions.closeSheet()
    setPlanning(true)
  }
  /** the map shows the person where it last put them (it says so itself) */
  const [centred, setCentred] = useState(false)
  const { fuel } = settings
  const towns = useMemo(() => townsWithStations(stations), [stations])
  const signs = useMemo(() => signsOf(shown, screen.selectedId), [shown, screen.selectedId])

  const ranking = shown.kind === 'ranking' ? shown : null
  /**
   * The station the map shows as selected: the one whose card is in front; in the overview of a place, the one the
   * person selected there (a wide screen), and none until they do: the overview is about the place.
   */
  const selected = useMemo(() => {
    if (shown.kind === 'ranking') return shown.cards[front]?.station ?? null
    if (shown.kind !== 'overview') return null
    return shown.stations.find((station) => station.id === screen.selectedId) ?? null
  }, [shown, front, screen.selectedId])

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
  }
  const cover = mapCover(wide ? width : null, { cards: ranking != null, list: shown.kind !== 'nothing' })
  // On first opening the map's gauge waits for the screen too: the prices, the position being asked for, the road
  // distances of the first ranking. The map then opens on what is in front, not on what comes before it.
  const settling = stations.length === 0 || held || locating
  useEffect(() => mapLoading.settling(settling), [settling])
  // While the gauge is up the stations wait for the map (the prices and the ranking are often there first), then
  // come in with it as it fades in (styles/loader.css). A map already showing changes nothing.
  const { shown: mapShown } = useMapLoading()
  const [arriving, setArriving] = useState<'waiting' | 'entering' | null>(mapShown ? null : 'waiting')
  if (mapShown && arriving === 'waiting') setArriving('entering')
  useEffect(() => {
    if (arriving !== 'entering') return
    const done = setTimeout(() => setArriving(null), ENTERED_MS)
    return () => clearTimeout(done)
  }, [arriving])

  // The tour waits for a screen at rest: the map there, nothing loading, nothing open over what it points at
  const mapReady = useMapLoading().ready
  const tour = useTour(
    { cards: ranking != null, overview: shown.kind === 'overview' },
    mapReady &&
      !settling &&
      !screen.welcome &&
      sheet == null &&
      !planning &&
      !screen.unfolded &&
      (wide || !screen.listOpen),
    fillMenuOpen,
  )
  // Someone who took the tour before "Sur mon trajet" was there has its stop alone left: it is announced to them
  // instead, once, when that stop would have shown
  const news = useWhatsNew(tour.stops)
  const announced = () => {
    news.done()
    tour.next()
  }
  // "Essayer" opens the planner at once: its code arrives while the announcement is read
  useEffect(() => {
    if (news.feature) void import('./ui/TripPlanner')
  }, [news.feature])
  // what would keep the tour waiting is closed with the settings: an unfolded card, the phone's list
  const replayTour = () => {
    actions.closeSheet()
    actions.fold()
    actions.setListOpen(false)
    tour.replay()
  }

  return (
    <div
      className={wide ? 'main-screen wide' : 'main-screen'}
      style={wide ? wideVariables(width) : undefined}
      data-arriving={arriving ?? undefined}
    >
      {/* before the map in the page: with the keyboard, the controls and the stations come before the map's prices */}
      {wide && (
        <WideLayout
          onTrip={openTrip}
          {...layout}
          activeId={activeId}
          stations={stations}
          towns={towns}
          report={report}
          locating={locating}
          onSettingsChange={onSettings}
          onReplay={replayTour}
        />
      )}
      <Suspense>
        <StationMap
          dark={dark}
          stations={stations}
          fuel={fuel}
          signs={signs}
          bestId={ranking ? ranking.best.station.id : signs[0]?.id}
          referenceId={ranking?.reference.station.id}
          selected={selected}
          compared={ranking && !ranking.cards[front]?.isReference ? ranking.reference.station : null}
          position={looking.at === 'position' ? looking.position : null}
          asked={asked}
          start={ranking?.start ?? null}
          bounds={!ranking && looking.at === 'place' ? looking.place.bounds : null}
          coverTop={cover.top}
          coverBottom={cover.bottom}
          coverLeft={cover.left}
          // on a wide screen a click on a price only selects its station; on a phone a tap picks it
          onPick={wide ? actions.inspect : actions.pick}
          onAway={actions.wander}
          onCentred={setCentred}
        />
      </Suspense>
      {planning && (
        <Suspense>
          <TripPlanner
            dark={dark}
            towns={towns}
            stations={stations}
            settings={settings}
            initial={
              looking.at === 'position'
                ? { ...looking.position, name: 'Ma position' }
                : looking.at === 'place'
                  ? departure
                    ? {
                        lat: departure.lat,
                        lon: departure.lon,
                        name: stationName(departure) + ', ' + stationWhere(departure),
                      }
                    : looking.place
                  : null
            }
            onClose={() => {
              setPlanning(false)
              requestAnimationFrame(() => document.querySelector<HTMLElement>('.place-chip')?.focus())
            }}
          />
        </Suspense>
      )}
      <MapLoader cover={cover} wide={wide} />
      <Toast text={notice} />
      {!wide && <PhoneLayout {...layout} />}
      <Recentre
        shown={looking.at === 'position' && (wide || !screen.listOpen) && arriving !== 'waiting'}
        centred={centred}
        lift={wide ? 0 : cover.bottom}
        onRecentre={actions.showOnMap}
      />
      {/* the phone's open list covers the map; a wide screen has no such list, whatever a narrower window left open */}
      <SearchHere place={ranking && (wide || !screen.listOpen) ? screen.away : null} onSearch={actions.searchHere} />

      <AnimatePresence>
        {screen.welcome && (
          <Welcome
            key="welcome"
            wide={width >= ROOMY_FROM}
            locating={locating}
            onNear={actions.locate}
            onChoose={controls.onPlace}
          />
        )}
      </AnimatePresence>
      {/* On a wide screen what opens hangs from its control (WideLayout); only the place search of the first-open
          screen, which covers those controls, is a panel of its own, in the middle of the window */}
      <Sheet
        open={sheet === 'place' && (!wide || screen.welcome)}
        onClose={actions.closeSheet}
        wide={wide}
        label="Choisir un endroit"
      >
        <PlaceSearch
          onTrip={openTrip}
          towns={towns}
          locating={locating}
          onTown={actions.lookAtPlace}
          onMyPosition={actions.locate}
        />
      </Sheet>
      <AnimatePresence>
        {news.feature ? (
          <WhatsNew
            key="news"
            wide={wide}
            onClose={announced}
            onTry={() => {
              announced()
              openTrip()
            }}
          />
        ) : (
          tour.stops.length > 0 && <Tour key="tour" tour={tour} wide={wide} onOpenSettings={controls.onSettings} />
        )}
      </AnimatePresence>
      {!wide && (
        <>
          <Sheet open={sheet === 'settings'} onClose={actions.closeSheet} wide={false} label="Réglages">
            <Settings settings={settings} onChange={onSettings} onFuel={controls.onFuel} onReplay={replayTour} />
          </Sheet>
          <Sheet open={report != null} onClose={actions.closeSheet} wide={false} label="Signaler un prix inexact">
            {report && <ReportPrice fuel={fuel} ranked={report} />}
          </Sheet>
        </>
      )}
    </div>
  )
}
