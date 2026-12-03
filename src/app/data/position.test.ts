import { afterEach, describe, expect, it, vi } from 'vitest'
import { REFUSED, followDevicePosition } from './position'

const PERMISSION_DENIED = 1
const POSITION_UNAVAILABLE = 2

/** A device whose position is followed: `fail` reports an error to the page, as the browser would. */
function device() {
  let onError: (error: { code: number; PERMISSION_DENIED: number }) => void = () => {}
  vi.stubGlobal('window', { isSecureContext: true })
  vi.stubGlobal('navigator', {
    geolocation: {
      watchPosition: (_ok: unknown, error: typeof onError) => {
        onError = error
        return 7
      },
      clearWatch: vi.fn(),
    },
  })
  return { fail: (code: number) => onError({ code, PERMISSION_DENIED }) }
}

afterEach(() => {
  vi.unstubAllGlobals()
})

describe('following the position', () => {
  it('says so when the person takes the permission back', () => {
    const { fail } = device()
    const refused = vi.fn()
    followDevicePosition(() => {}, refused)
    fail(PERMISSION_DENIED)
    expect(refused).toHaveBeenCalledWith(REFUSED)
  })

  it('keeps the last position, silently, when the device cannot find one for a while', () => {
    const { fail } = device()
    const refused = vi.fn()
    followDevicePosition(() => {}, refused)
    fail(POSITION_UNAVAILABLE)
    expect(refused).not.toHaveBeenCalled()
  })
})
