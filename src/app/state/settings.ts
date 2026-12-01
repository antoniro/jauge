// What the person set once for the whole app, remembered between visits.
import { useCallback, useEffect, useState } from 'react'
import type { Choices } from '../domain/looking'
import { keep, recall } from './kept'

export type Settings = Choices

const KEY = 'jauge.settings'
const DEFAULTS: Settings = { fuel: 'R', fillLitres: 50, consumption: 8, radiusKm: null }

export type ChangeSettings = (change: Partial<Settings>) => void

export function useSettings(): [Settings, ChangeSettings] {
  const [settings, setSettings] = useState<Settings>(() => ({ ...DEFAULTS, ...recall<Partial<Settings>>(KEY) }))
  useEffect(() => keep(KEY, settings), [settings])
  const change = useCallback<ChangeSettings>((change) => setSettings((current) => ({ ...current, ...change })), [])
  return [settings, change]
}
