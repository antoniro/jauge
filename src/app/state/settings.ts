// What the person set once for the whole app, remembered between visits.
import { useCallback, useEffect, useState } from 'react'
import type { RouteApp } from '../domain/directions'
import type { Choices } from '../domain/looking'
import { keep, recall } from './kept'

export interface Settings extends Choices {
  /** the maps app "Y aller" opens */
  routeApp: RouteApp
  /** 'auto' follows the device */
  theme: 'auto' | 'light' | 'dark'
  /** the person has a Costco card; without one, Costco stations, whose gas is for members only, are left out */
  costcoCard: boolean
}

const KEY = 'jauge.settings'
const DEFAULTS: Settings = {
  fuel: 'R',
  fillLitres: 50,
  consumption: 8,
  consumptionMode: 'average',
  consumptionSplit: null,
  radiusKm: null,
  detourCounted: 'roundTrip',
  routeApp: 'google',
  theme: 'auto',
  costcoCard: true,
}

export type ChangeSettings = (change: Partial<Settings>) => void

/**
 * The settings from what was kept. Kept before the mode had its own setting, a pair meant it was in use (the average
 * kept with it was the pair's own, and stays the average's number).
 */
export function settingsFrom(kept: Partial<Settings> | null): Settings {
  const settings = { ...DEFAULTS, ...kept }
  if (kept?.consumptionMode !== 'average' && kept?.consumptionMode !== 'split')
    settings.consumptionMode = settings.consumptionSplit ? 'split' : 'average'
  return settings
}

export function useSettings(): [Settings, ChangeSettings] {
  const [settings, setSettings] = useState<Settings>(() => settingsFrom(recall<Partial<Settings>>(KEY)))
  useEffect(() => keep(KEY, settings), [settings])
  const change = useCallback<ChangeSettings>((change) => setSettings((current) => ({ ...current, ...change })), [])
  return [settings, change]
}
