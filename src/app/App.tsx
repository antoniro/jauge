// The app. One screen: everything happens on the map (docs/design/behaviour.md).
import '@fontsource-variable/big-shoulders'
import '@fontsource-variable/instrument-sans'
import { MotionConfig } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import MainScreen from './MainScreen'
import { useSettings } from './state/settings'
import { useStations } from './state/useStations'
import './styles/tokens.css'
import './styles/base.css'

/** From this width on, the list sits beside the map instead of under it. */
const WIDE_FROM = 900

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
  const { stations } = useStations()
  const [settings, changeSettings] = useSettings()
  const dark = useDarkDevice()
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: window.innerWidth, height: window.innerHeight })

  useEffect(() => {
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
      <div ref={box} className="app">
        <MainScreen
          stations={stations}
          settings={settings}
          onSettings={changeSettings}
          dark={dark}
          wide={size.width >= WIDE_FROM}
          height={size.height}
        />
      </div>
    </MotionConfig>
  )
}
