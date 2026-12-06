// The app. One screen: everything happens on the map (docs/design/behaviour.md).
import '@fontsource-variable/big-shoulders'
import '@fontsource-variable/instrument-sans'
import { MotionConfig } from 'motion/react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import MainScreen from './MainScreen'
import { isCostco } from './domain/station'
import { useSettings } from './state/settings'
import { useStations } from './state/useStations'
import './styles/tokens.css'
import { WIDE_FROM, cssVariables } from './ui/layout'
import { PricesAt } from './state/pricesAt'
import { warmStyle } from './ui/map/style'
import './styles/base.css'

function useDarkDevice() {
  const [dark, setDark] = useState(() => matchMedia('(prefers-color-scheme: dark)').matches)
  useEffect(() => {
    const scheme = matchMedia('(prefers-color-scheme: dark)')
    const follow = () => setDark(scheme.matches)
    scheme.addEventListener('change', follow)
    return () => scheme.removeEventListener('change', follow)
  }, [])
  return dark
}

export default function App() {
  const { stations: loaded, pricesAt, outOfDateSince } = useStations()
  const [settings, changeSettings] = useSettings()
  // without a Costco card, Costco stations are left out everywhere: the map, the cards, the list, the place search
  const { costcoCard } = settings
  const stations = useMemo(() => (costcoCard ? loaded : loaded.filter((s) => !isCostco(s))), [loaded, costcoCard])
  const deviceIsDark = useDarkDevice()
  const dark = settings.theme === 'auto' ? deviceIsDark : settings.theme === 'dark'
  // the base map's style starts coming at once, before the map's own code arrives
  useState(() => warmStyle(dark))
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  // before the first paint: every colour hangs on this attribute
  useLayoutEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light'
  }, [dark])
  useEffect(() => {
    const el = box.current!
    const observer = new ResizeObserver(() => setSize({ width: el.clientWidth, height: el.clientHeight }))
    observer.observe(el)
    return () => observer.disconnect()
  }, [])

  return (
    <MotionConfig reducedMotion="user">
      <div ref={box} className="app" style={cssVariables}>
        <PricesAt.Provider value={pricesAt}>
          <MainScreen
            stations={stations}
            outOfDateSince={outOfDateSince}
            settings={settings}
            onSettings={changeSettings}
            dark={dark}
            wide={size.width >= WIDE_FROM}
            width={size.width}
            height={size.height}
          />
        </PricesAt.Provider>
      </div>
    </MotionConfig>
  )
}
