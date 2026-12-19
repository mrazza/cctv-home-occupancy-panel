import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSafeConfig } from './useSafeConfig'
import type {
  OccupancyStatus,
  CctvEvent,
  NearMissItem,
  OfflineDiagnostics,
  TrajectoryOverlay,
  Toast,
  ToastType,
  LightboxState
} from '../types'

const STATUS_TIMEOUT_MS = 5000
const MAX_EVENTS_LIMIT = 100

export function useOccupancy() {
  const config = useSafeConfig()
  
  const status = ref<OccupancyStatus>({
    is_someone_home: false,
    current_occupancy: 0,
    system_state: 'OFFLINE',
    last_updated: '',
    last_processed_frame: ''
  })

  const isOffline = computed(() => (status.value?.system_state ?? 'OFFLINE') === 'OFFLINE')
  const offlineDiagnostics = ref<OfflineDiagnostics | null>(null)
  const lastSuccessAt = ref<string | null>(null)
  const nowMs = ref<number>(Date.now())

  const events = ref<CctvEvent[]>([])
  const eventsLimit = ref<number>(10)
  const nearMisses = ref<NearMissItem[]>([])
  const nearMissesLoading = ref<boolean>(false)
  const nearMissesUnavailable = ref<boolean>(false)
  const nearMissesError = ref<string | null>(null)

  const toasts = ref<Toast[]>([])
  const lightbox = ref<LightboxState>({
    isOpen: false,
    imageSrc: '',
    videoSrc: '',
    title: '',
    subtitle: '',
    trajectory: null
  })

  const statusPollIntervalValue = config.public.statusPollInterval
  const eventsPollIntervalValue = config.public.eventsPollInterval

  let statusPollInterval: ReturnType<typeof setInterval> | null = null
  let eventsPollInterval: ReturnType<typeof setInterval> | null = null
  let clockInterval: ReturnType<typeof setInterval> | null = null
  let isFetchingStatus = false

  // Load current system presence metrics with timeout and in-flight guard
  const fetchStatus = async () => {
    if (isFetchingStatus) return
    isFetchingStatus = true
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), STATUS_TIMEOUT_MS)
    try {
      const response = await fetch('/api/status', { signal: controller.signal })
      if (!response.ok) {
        let message = response.statusText || `HTTP ${response.status}`
        try {
          const errBody = await response.json()
          if (errBody?.statusMessage || errBody?.message) {
            message = errBody.statusMessage ?? errBody.message
          }
        } catch {
          // Keep default statusText / HTTP code message
        }
        offlineDiagnostics.value = {
          endpoint: '/api/status',
          statusCode: response.status,
          message,
          isTimeout: false,
          lastSuccessAt: lastSuccessAt.value
        }
        status.value = {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'OFFLINE',
          last_updated: status.value.last_updated || '',
          last_processed_frame: status.value.last_processed_frame || ''
        }
        return
      }
      const data = await response.json()
      status.value = data
      lastSuccessAt.value = new Date().toISOString()
      offlineDiagnostics.value = null
      nowMs.value = Date.now()
    } catch (error: any) {
      const isTimeout = error?.name === 'AbortError'
      offlineDiagnostics.value = {
        endpoint: '/api/status',
        statusCode: null,
        message: isTimeout ? 'Request timed out' : (error?.message || 'Network error'),
        isTimeout,
        lastSuccessAt: lastSuccessAt.value
      }
      status.value = {
        is_someone_home: false,
        current_occupancy: 0,
        system_state: 'OFFLINE',
        last_updated: status.value.last_updated || '',
        last_processed_frame: status.value.last_processed_frame || ''
      }
    } finally {
      clearTimeout(timeoutId)
      isFetchingStatus = false
    }
  }

  // Load historical events
  const fetchEvents = async () => {
    try {
      const response = await fetch(`/api/events?limit=${eventsLimit.value}`)
      if (!response.ok) throw new Error('API server returned error code')
      const data = await response.json()
      events.value = data
    } catch (error) {
      console.error('Failed to poll events:', error)
    }
  }

  // Load near-miss diagnostics on demand when user opens the Near-Misses tab
  const fetchNearMisses = async () => {
    nearMissesLoading.value = true
    try {
      const response = await fetch('/api/near_misses?limit=20')
      if (response.status === 404) {
        nearMissesUnavailable.value = true
        nearMisses.value = []
        nearMissesError.value = null
        return
      }
      if (!response.ok) {
        nearMissesUnavailable.value = false
        nearMissesError.value = `Failed to load near-misses (HTTP ${response.status})`
        return
      }
      const data = await response.json()
      nearMisses.value = data
      nearMissesUnavailable.value = false
      nearMissesError.value = null
    } catch (error: any) {
      nearMissesUnavailable.value = false
      nearMissesError.value = error?.message || 'Failed to load near-misses'
    } finally {
      nearMissesLoading.value = false
    }
  }

  const handleLoadMore = async () => {
    eventsLimit.value = Math.min(MAX_EVENTS_LIMIT, eventsLimit.value + 10)
    await fetchEvents()
  }

  // Manual force reset override trigger handler
  const handleReconcile = async (payload: { is_someone_home: boolean; current_occupancy: number }) => {
    try {
      const response = await fetch('/api/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      })

      if (!response.ok) {
        throw new Error(`Server returned error: ${response.statusText}`)
      }

      const result = await response.json()
      
      if (result.status === 'success') {
        addToast('Presence state manually reconciled.', 'success')
        // Instantly refresh states following override action
        await fetchStatus()
        await fetchEvents()
      } else {
        throw new Error(result.message || 'Operation failed')
      }
    } catch (error: any) {
      addToast(`Failed to reconcile state: ${error.message}`, 'error')
    }
  }

  // Toast handling utility
  const addToast = (message: string, type: ToastType = 'info') => {
    const id = Date.now() + Math.random().toString(36).substr(2, 9)
    toasts.value.push({ id, message, type })
    
    // Auto dismiss toast after 5 seconds
    setTimeout(() => {
      dismissToast(id)
    }, 5000)
  }

  const dismissToast = (id: string) => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }

  // Lightbox utility handlers
  const openLightbox = (details: {
    imageSrc?: string
    videoSrc?: string
    title: string
    subtitle: string
    trajectory?: TrajectoryOverlay | null
  }) => {
    lightbox.value = {
      isOpen: true,
      imageSrc: details.imageSrc || '',
      videoSrc: details.videoSrc || '',
      title: details.title,
      subtitle: details.subtitle,
      trajectory: details.trajectory || null
    }
  }

  const closeLightbox = () => {
    lightbox.value.isOpen = false
  }

  onMounted(() => {
    fetchStatus()
    fetchEvents()
    
    // Set up polling intervals and reactive clock ticker
    statusPollInterval = setInterval(fetchStatus, statusPollIntervalValue)
    eventsPollInterval = setInterval(fetchEvents, eventsPollIntervalValue)
    clockInterval = setInterval(() => {
      nowMs.value = Date.now()
    }, 1000)
  })

  onUnmounted(() => {
    clearInterval(statusPollInterval!)
    clearInterval(eventsPollInterval!)
    clearInterval(clockInterval!)
  })

  return {
    status,
    isOffline,
    offlineDiagnostics,
    lastSuccessAt,
    nowMs,
    events,
    eventsLimit,
    nearMisses,
    nearMissesLoading,
    nearMissesUnavailable,
    nearMissesError,
    toasts,
    lightbox,
    fetchStatus,
    fetchEvents,
    fetchNearMisses,
    handleLoadMore,
    handleReconcile,
    addToast,
    dismissToast,
    openLightbox,
    closeLightbox
  }
}
