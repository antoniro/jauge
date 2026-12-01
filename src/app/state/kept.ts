// Small things remembered in the browser between visits. Private browsing can refuse both ways: then nothing is kept.
export function recall<T>(key: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(key) ?? 'null')
  } catch {
    return null
  }
}

export function keep(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // nothing to do: the app works the same, it just forgets
  }
}
