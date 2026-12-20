import { ref } from 'vue'
import type { CctvEvent, EventType } from '../types'

const STORAGE_KEY = 'cctv-panel:alerts-enabled'

const EVENT_LABELS: Record<EventType, string> = {
  ENTER: 'Occupant entered',
  LEAVE: 'Occupant left',
  PORCH_VISIT: 'Porch visit detected',
  INFERRED_ENTER: 'Inferred arrival recorded',
  FORCE_RESET: 'Occupancy state reset'
}

const CHIME_FREQUENCIES: Record<EventType, [number, number]> = {
  ENTER: [523.25, 659.25],
  INFERRED_ENTER: [493.88, 622.25],
  LEAVE: [587.33, 440.0],
  PORCH_VISIT: [440.0, 523.25],
  FORCE_RESET: [392.0, 392.0]
}

function readStoredPreference(): boolean {
  try {
    return globalThis.localStorage?.getItem(STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

function writeStoredPreference(enabled: boolean): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, String(enabled))
  } catch {
    // Ignore storage quota or restricted-context failures
  }
}

export function usePresenceAlerts() {
  const alertsEnabled = ref<boolean>(readStoredPreference())

  const toggleAlerts = () => {
    alertsEnabled.value = !alertsEnabled.value
    writeStoredPreference(alertsEnabled.value)

    if (
      alertsEnabled.value &&
      typeof Notification !== 'undefined' &&
      Notification.permission === 'default'
    ) {
      Notification.requestPermission()
    }
  }

  const playChime = (eventType: EventType) => {
    if (!alertsEnabled.value) return
    const AudioCtx = (globalThis as any).AudioContext ?? (globalThis as any).webkitAudioContext
    if (!AudioCtx) return
    try {
      const ctx = new AudioCtx()
      const [freq1, freq2] = CHIME_FREQUENCIES[eventType]
      const now = ctx.currentTime
      const osc = ctx.createOscillator()
      const gain = ctx.createGain()
      osc.type = 'sine'
      osc.frequency.setValueAtTime(freq1, now)
      osc.frequency.setValueAtTime(freq2, now + 0.12)
      gain.gain.setValueAtTime(0.08, now)
      gain.gain.exponentialRampToValueAtTime(0.001, now + 0.3)
      osc.connect(gain)
      gain.connect(ctx.destination)
      osc.start(now)
      osc.stop(now + 0.3)
    } catch {
      // Ignore Web Audio autoplay or headless environment errors
    }
  }

  const notifyEvent = (event: CctvEvent) => {
    if (!alertsEnabled.value) return
    playChime(event.event_type)

    if (
      typeof Notification !== 'undefined' &&
      Notification.permission === 'granted' &&
      typeof document !== 'undefined' &&
      document.hidden
    ) {
      const label = EVENT_LABELS[event.event_type]
      new Notification('CCTV Occupancy Panel', { body: label })
    }
  }

  return {
    alertsEnabled,
    toggleAlerts,
    playChime,
    notifyEvent
  }
}
