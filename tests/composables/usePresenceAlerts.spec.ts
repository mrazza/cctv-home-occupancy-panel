import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { usePresenceAlerts } from '../../app/composables/usePresenceAlerts'

describe('usePresenceAlerts composable', () => {
  const originalNotification = (globalThis as any).Notification
  const originalAudioContext = (globalThis as any).AudioContext
  const originalWebkitAudioContext = (globalThis as any).webkitAudioContext
  const originalLocalStorage = (globalThis as any).localStorage
  let store: Map<string, string>
  let mockStorage: Storage

  beforeEach(() => {
    store = new Map()
    mockStorage = {
      getItem: vi.fn((k: string) => store.get(k) ?? null),
      setItem: vi.fn((k: string, v: string) => { store.set(k, v) }),
      removeItem: vi.fn((k: string) => { store.delete(k) }),
      clear: vi.fn(() => { store.clear() }),
      key: vi.fn(() => null),
      get length() { return store.size }
    }
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: mockStorage })
    vi.restoreAllMocks()
    delete (globalThis as any).AudioContext
    delete (globalThis as any).webkitAudioContext
    delete (globalThis as any).Notification
  })

  afterEach(() => {
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: originalLocalStorage })
    ;(globalThis as any).Notification = originalNotification
    ;(globalThis as any).AudioContext = originalAudioContext
    ;(globalThis as any).webkitAudioContext = originalWebkitAudioContext
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  it('defaults to muted, toggles and persists preference, and requests notification permission', () => {
    const requestPermission = vi.fn().mockResolvedValue('granted')
    ;(globalThis as any).Notification = Object.assign(vi.fn(), {
      permission: 'default',
      requestPermission
    })

    const { alertsEnabled, toggleAlerts } = usePresenceAlerts()
    expect(alertsEnabled.value).toBe(false)

    toggleAlerts()
    expect(alertsEnabled.value).toBe(true)
    expect(localStorage.getItem('cctv-panel:alerts-enabled')).toBe('true')
    expect(requestPermission).toHaveBeenCalledTimes(1)

    toggleAlerts()
    expect(alertsEnabled.value).toBe(false)
    expect(localStorage.getItem('cctv-panel:alerts-enabled')).toBe('false')
  })

  it('handles localStorage failures gracefully', () => {
    vi.mocked(mockStorage.getItem).mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.mocked(mockStorage.setItem).mockImplementation(() => {
      throw new Error('quota')
    })

    const { alertsEnabled, toggleAlerts } = usePresenceAlerts()
    expect(alertsEnabled.value).toBe(false)
    toggleAlerts()
    expect(alertsEnabled.value).toBe(true)
  })

  it('plays Web Audio chime and triggers desktop notification when hidden', () => {
    localStorage.setItem('cctv-panel:alerts-enabled', 'true')
    const osc = {
      type: '',
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn()
    }
    const gain = {
      gain: { setValueAtTime: vi.fn(), exponentialRampToValueAtTime: vi.fn() },
      connect: vi.fn()
    }
    const AudioCtxMock = vi.fn().mockImplementation(function () {
      return {
        currentTime: 1,
        destination: {},
        createOscillator: () => osc,
        createGain: () => gain
      }
    })
    ;(globalThis as any).webkitAudioContext = AudioCtxMock

    const NotificationMock = Object.assign(vi.fn(), {
      permission: 'granted',
      requestPermission: vi.fn()
    })
    ;(globalThis as any).Notification = NotificationMock
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })

    const { notifyEvent, playChime } = usePresenceAlerts()
    notifyEvent({ id: 1, event_type: 'ENTER', timestamp: '' })
    expect(AudioCtxMock).toHaveBeenCalledTimes(1)
    expect(osc.start).toHaveBeenCalled()
    expect(NotificationMock).toHaveBeenCalledWith('CCTV Occupancy Panel', { body: 'Occupant entered' })

    // Also test AudioContext error swallowing
    AudioCtxMock.mockImplementationOnce(function () {
      throw new Error('autoplay blocked')
    })
    playChime('LEAVE')
  })

  it('does nothing when muted or AudioContext is missing', () => {
    const { alertsEnabled, notifyEvent, playChime } = usePresenceAlerts()
    notifyEvent({ id: 1, event_type: 'PORCH_VISIT', timestamp: '' })
    playChime('ENTER')
    expect(alertsEnabled.value).toBe(false)

    // Enabled without AudioContext
    alertsEnabled.value = true
    notifyEvent({ id: 2, event_type: 'FORCE_RESET', timestamp: '' })
  })
})
