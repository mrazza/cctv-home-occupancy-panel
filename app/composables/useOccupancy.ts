import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSafeConfig } from './useSafeConfig'
import { usePresenceAlerts } from './usePresenceAlerts'
import type {
  OccupancyStatus,
  CctvEvent,
  NearMissItem,
  NearMissLabel,
  DaemonConfig,
  OccupancyStats,
  StatsWindow,
  EventFilterId,
  OfflineDiagnostics,
  Toast,
  ToastType,
  ToastAction,
  LightboxMediaItem,
  LightboxState
} from '../types'

const FETCH_TIMEOUT_MS = 5000
const MAX_EVENTS_LIMIT = 100
const NEAR_MISS_PAGE_SIZE = 20

const FILTER_TO_EVENT_TYPES: Record<EventFilterId, string> = {
  all: '',
  occupancy: 'ENTER,LEAVE,INFERRED_ENTER',
  porch: 'PORCH_VISIT',
  resets: 'FORCE_RESET,INFERRED_ENTER'
}

export function useOccupancy() {
  const config = useSafeConfig()
  const { alertsEnabled, toggleAlerts, notifyEvent } = usePresenceAlerts()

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
  const lastPollLatencyMs = ref<number | null>(null)
  const sseConnected = ref<boolean>(false)
  const nowMs = ref<number>(Date.now())

  const events = ref<CctvEvent[]>([])
  const eventsLimit = ref<number>(10)
  const eventsTotalCount = ref<number>(0)
  const activeEventFilter = ref<EventFilterId>('all')
  const lowLightOnly = ref<boolean>(false)
  const knownEventIds = new Set<number>()
  let hasLoadedInitialEvents = false

  const stats = ref<OccupancyStats | null>(null)
  const statsWindow = ref<StatsWindow>('24h')
  const statsLoading = ref<boolean>(false)

  const daemonConfig = ref<DaemonConfig | null>(null)

  const nearMisses = ref<NearMissItem[]>([])
  const nearMissesTotalCount = ref<number>(0)
  const nearMissesLoading = ref<boolean>(false)
  const nearMissesUnavailable = ref<boolean>(false)
  const nearMissesError = ref<string | null>(null)

  const toasts = ref<Toast[]>([])
  const lightboxItems = ref<LightboxMediaItem[]>([])
  const lightboxIndex = ref<number>(0)
  const lightbox = ref<LightboxState>({
    isOpen: false,
    imageSrc: '',
    videoSrc: '',
    title: '',
    subtitle: '',
    metaPills: undefined,
    trajectory: null
  })

  const statusPollIntervalValue = config.public.statusPollInterval
  const eventsPollIntervalValue = config.public.eventsPollInterval

  let statusPollInterval: ReturnType<typeof setInterval> | null = null
  let eventsPollInterval: ReturnType<typeof setInterval> | null = null
  let clockInterval: ReturnType<typeof setInterval> | null = null
  let eventSource: EventSource | null = null
  let isFetchingStatus = false
  let isFetchingEvents = false

  const markStatusOffline = (statusCode: number | null, message: string, isTimeout: boolean) => {
    offlineDiagnostics.value = {
      endpoint: '/api/status',
      statusCode,
      message,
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
  }

  const applyOnlineStatus = (data: OccupancyStatus) => {
    const wasOffline = isOffline.value
    status.value = data
    lastSuccessAt.value = new Date().toISOString()
    offlineDiagnostics.value = null
    nowMs.value = Date.now()
    if (wasOffline && data.system_state !== 'OFFLINE') {
      fetchConfig()
      fetchEvents()
      fetchStats()
      if (!eventSource) {
        connectSse()
      }
    }
  }

  const matchesActiveEventFilter = (evt: CctvEvent): boolean => {
    if (lowLightOnly.value) {
      const lux = evt.roi_luminance ?? evt.luminance
      const threshold = daemonConfig.value?.thresholds?.low_light_luminance ?? 50
      if (lux === null || lux === undefined || lux >= threshold) {
        return false
      }
    }
    switch (activeEventFilter.value) {
      case 'occupancy':
        return evt.event_type === 'ENTER' || evt.event_type === 'LEAVE' || evt.event_type === 'INFERRED_ENTER'
      case 'porch':
        return evt.event_type === 'PORCH_VISIT'
      case 'resets':
        return evt.event_type === 'FORCE_RESET' || evt.event_type === 'INFERRED_ENTER'
      default:
        return true
    }
  }

  const buildEventsUrl = () => {
    const params = new URLSearchParams({ limit: String(eventsLimit.value) })
    const typeFilter = FILTER_TO_EVENT_TYPES[activeEventFilter.value]
    if (typeFilter) {
      params.set('event_type', typeFilter)
    }
    if (lowLightOnly.value) {
      params.set('low_light_only', 'true')
    }
    return `/api/events?${params.toString()}`
  }

  // Load current system presence metrics with timeout and in-flight guard
  const fetchStatus = async () => {
    if (isFetchingStatus) return
    isFetchingStatus = true
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    const startedAt = Date.now()
    try {
      const response = await fetch('/api/status', { signal: controller.signal })
      lastPollLatencyMs.value = Math.max(0, Date.now() - startedAt)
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
        markStatusOffline(response.status, message, false)
        return
      }
      const data = await response.json()
      applyOnlineStatus(data)
    } catch (error: any) {
      const isTimeout = error?.name === 'AbortError'
      markStatusOffline(
        null,
        isTimeout ? 'Request timed out' : (error?.message || 'Network error'),
        isTimeout
      )
    } finally {
      clearTimeout(timeoutId)
      isFetchingStatus = false
    }
  }

  // Load historical events with timeout, in-flight guard, and X-Total-Count support
  const fetchEvents = async () => {
    if (isFetchingEvents) return
    isFetchingEvents = true
    const controller = new AbortController()
    const timeoutId = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS)
    try {
      const response = await fetch(buildEventsUrl(), { signal: controller.signal })
      if (!response.ok) throw new Error('API server returned error code')
      const data: CctvEvent[] = await response.json()
      const totalHeader = response.headers?.get?.('X-Total-Count')
      const parsedTotal = totalHeader ? Number(totalHeader) : NaN
      eventsTotalCount.value = Number.isFinite(parsedTotal) && parsedTotal >= 0 ? parsedTotal : data.length

      if (hasLoadedInitialEvents) {
        for (const evt of data) {
          if (!knownEventIds.has(evt.id)) {
            knownEventIds.add(evt.id)
            notifyEvent(evt)
          }
        }
      } else {
        for (const evt of data) {
          knownEventIds.add(evt.id)
        }
        hasLoadedInitialEvents = true
      }

      events.value = data
    } catch (error) {
      console.error('Failed to poll events:', error)
    } finally {
      clearTimeout(timeoutId)
      isFetchingEvents = false
    }
  }

  const fetchStats = async (window?: StatsWindow) => {
    const targetWindow = window ?? statsWindow.value
    statsWindow.value = targetWindow
    statsLoading.value = true
    try {
      const response = await fetch(`/api/stats?window=${targetWindow}`)
      if (!response.ok) {
        stats.value = null
        return
      }
      stats.value = await response.json()
    } catch {
      stats.value = null
    } finally {
      statsLoading.value = false
    }
  }

  const fetchConfig = async () => {
    try {
      const response = await fetch('/api/config')
      if (!response.ok) return
      daemonConfig.value = await response.json()
    } catch {
      // Optional endpoint — ignore silently when unavailable
    }
  }

  // Load near-miss diagnostics on demand when user opens the Near-Misses tab
  const fetchNearMisses = async (append = false) => {
    nearMissesLoading.value = true
    const offset = append ? nearMisses.value.length : 0
    try {
      const response = await fetch(`/api/near_misses?limit=${NEAR_MISS_PAGE_SIZE}&offset=${offset}`)
      if (response.status === 404) {
        nearMissesUnavailable.value = true
        nearMisses.value = []
        nearMissesTotalCount.value = 0
        nearMissesError.value = null
        return
      }
      if (!response.ok) {
        nearMissesUnavailable.value = false
        nearMissesError.value = `Failed to load near-misses (HTTP ${response.status})`
        return
      }
      const data: NearMissItem[] = await response.json()
      nearMisses.value = append ? [...nearMisses.value, ...data] : data
      const totalHeader = response.headers?.get?.('X-Total-Count')
      const parsedTotal = totalHeader ? Number(totalHeader) : NaN
      nearMissesTotalCount.value = Number.isFinite(parsedTotal) && parsedTotal >= 0
        ? parsedTotal
        : nearMisses.value.length
      nearMissesUnavailable.value = false
      nearMissesError.value = null
    } catch (error: any) {
      nearMissesUnavailable.value = false
      nearMissesError.value = error?.message || 'Failed to load near-misses'
    } finally {
      nearMissesLoading.value = false
    }
  }

  const labelNearMiss = async (metaFilename: string, label: NearMissLabel) => {
    try {
      const response = await fetch(`/api/near_misses/${encodeURIComponent(metaFilename)}/label`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ label })
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      const updated: NearMissItem = await response.json()
      nearMisses.value = nearMisses.value.map(item =>
        item.meta_filename === metaFilename ? { ...item, ...updated, label } : item
      )
      addToast('Near-miss label saved.', 'success')
    } catch (error: any) {
      addToast(`Failed to label near-miss: ${error.message}`, 'error')
    }
  }

  const deleteNearMiss = async (metaFilename: string) => {
    try {
      const response = await fetch(`/api/near_misses/${encodeURIComponent(metaFilename)}`, {
        method: 'DELETE'
      })
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`)
      }
      nearMisses.value = nearMisses.value.filter(item => item.meta_filename !== metaFilename)
      nearMissesTotalCount.value = Math.max(0, nearMissesTotalCount.value - 1)
      if (typeof status.value.near_miss_count === 'number' && status.value.near_miss_count > 0) {
        status.value.near_miss_count--
      }
      addToast('Near-miss clip dismissed.', 'info')
    } catch (error: any) {
      addToast(`Failed to dismiss near-miss: ${error.message}`, 'error')
    }
  }

  const setEventFilter = async (filter: EventFilterId, lowLight: boolean) => {
    activeEventFilter.value = filter
    lowLightOnly.value = lowLight
    await fetchEvents()
  }

  const handleLoadMore = async () => {
    eventsLimit.value = Math.min(MAX_EVENTS_LIMIT, eventsLimit.value + 10)
    await fetchEvents()
  }

  const applyMutationResult = async (result: any) => {
    if (result?.occupancy_status) {
      status.value = { ...status.value, ...result.occupancy_status }
      lastSuccessAt.value = new Date().toISOString()
      offlineDiagnostics.value = null
    } else {
      await fetchStatus()
    }
    await fetchEvents()
    await fetchStats()
  }

  // Manual force reset override trigger handler
  const handleReconcile = async (payload: { is_someone_home: boolean; current_occupancy: number; reason?: string }) => {
    try {
      const body: { is_someone_home: boolean; current_occupancy: number; reason?: string } = {
        is_someone_home: payload.is_someone_home,
        current_occupancy: payload.current_occupancy
      }
      if (payload.reason) {
        body.reason = payload.reason
      }
      const response = await fetch('/api/reset', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      })

      if (!response.ok) {
        throw new Error(`Server returned error: ${response.statusText}`)
      }

      const result = await response.json()

      if (result.status === 'success') {
        addToast('Presence state manually reconciled.', 'success')
        await applyMutationResult(result)
      } else {
        throw new Error(result.message || 'Operation failed')
      }
    } catch (error: any) {
      addToast(`Failed to reconcile state: ${error.message}`, 'error')
    }
  }

  // Immediate +1 / -1 quick adjustment with atomic /api/adjust and /api/reset fallback
  const handleQuickAdjust = async (delta: 1 | -1, isUndo = false) => {
    const reason = isUndo ? 'Undo quick adjustment' : 'Quick UI adjustment'
    try {
      let response = await fetch('/api/adjust', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ delta, reason })
      })

      if (response.status === 404) {
        const nextCount = Math.max(0, status.value.current_occupancy + delta)
        response = await fetch('/api/reset', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            is_someone_home: nextCount > 0,
            current_occupancy: nextCount,
            reason
          })
        })
      }

      if (!response.ok) {
        throw new Error(`Server returned error: ${response.statusText || `HTTP ${response.status}`}`)
      }

      const result = await response.json()
      if (result.status !== 'success') {
        throw new Error(result.message || 'Operation failed')
      }

      await applyMutationResult(result)

      const label = delta === 1 ? 'Added 1 occupant.' : 'Removed 1 occupant.'
      const undoAction: ToastAction | undefined = isUndo
        ? undefined
        : {
            label: 'Undo',
            onClick: () => {
              handleQuickAdjust(delta === 1 ? -1 : 1, true)
            }
          }
      addToast(isUndo ? 'Quick adjustment undone.' : label, 'success', undoAction)
    } catch (error: any) {
      addToast(`Failed to adjust occupancy: ${error.message}`, 'error')
    }
  }

  // SSE real-time push connection with automatic fallback to polling
  const closeSse = () => {
    if (eventSource) {
      eventSource.close()
      eventSource = null
    }
    sseConnected.value = false
  }

  const connectSse = () => {
    if (typeof EventSource === 'undefined') return
    closeSse()
    const source = new EventSource('/api/stream/events')
    eventSource = source

    source.onopen = () => {
      sseConnected.value = true
    }

    source.addEventListener('status', (evt: MessageEvent) => {
      try {
        const data: OccupancyStatus = JSON.parse(evt.data)
        applyOnlineStatus(data)
      } catch {
        // Ignore malformed SSE status frames
      }
    })

    source.addEventListener('activity', (evt: MessageEvent) => {
      try {
        const activity: CctvEvent = JSON.parse(evt.data)
        const isNew = !knownEventIds.has(activity.id)
        knownEventIds.add(activity.id)
        if (matchesActiveEventFilter(activity)) {
          events.value = [activity, ...events.value.filter(e => e.id !== activity.id)].slice(0, eventsLimit.value)
          if (isNew) {
            eventsTotalCount.value++
          }
        }
        if (isNew) {
          notifyEvent(activity)
        }
        fetchStats()
      } catch {
        // Ignore malformed SSE activity frames
      }
    })

    source.addEventListener('near_miss', (evt: MessageEvent) => {
      try {
        const item: NearMissItem = JSON.parse(evt.data)
        nearMisses.value = [item, ...nearMisses.value.filter(n => n.meta_filename !== item.meta_filename)]
        nearMissesTotalCount.value = Math.max(nearMissesTotalCount.value + 1, nearMisses.value.length)
      } catch {
        // Ignore malformed SSE near-miss frames
      }
    })

    source.onerror = () => {
      sseConnected.value = false
      if (source.readyState === EventSource.CLOSED) {
        closeSse()
      }
    }
  }

  const retryConnection = async () => {
    await fetchStatus()
    await fetchConfig()
    await fetchEvents()
    await fetchStats()
    if (!sseConnected.value) {
      connectSse()
    }
  }

  // Toast handling utility
  const addToast = (message: string, type: ToastType = 'info', action?: ToastAction) => {
    const id = Date.now() + Math.random().toString(36).slice(2, 11)
    toasts.value.push({ id, message, type, action })

    // Auto dismiss toast after 5 seconds
    setTimeout(() => {
      dismissToast(id)
    }, 5000)
  }

  const dismissToast = (id: string) => {
    toasts.value = toasts.value.filter(t => t.id !== id)
  }

  // Lightbox utility handlers with gallery navigation
  const applyLightboxItem = (item: LightboxMediaItem) => {
    lightbox.value = {
      isOpen: true,
      imageSrc: item.imageSrc || '',
      videoSrc: item.videoSrc || '',
      title: item.title,
      subtitle: item.subtitle,
      metaPills: item.metaPills,
      trajectory: item.trajectory || null
    }
  }

  const openLightbox = (details: LightboxMediaItem, gallery?: LightboxMediaItem[], index = 0) => {
    if (gallery && gallery.length > 0) {
      lightboxItems.value = gallery
      lightboxIndex.value = Math.min(Math.max(0, index), gallery.length - 1)
    } else {
      lightboxItems.value = [details]
      lightboxIndex.value = 0
    }
    applyLightboxItem(lightboxItems.value[lightboxIndex.value]!)
  }

  const navigateLightbox = (delta: -1 | 1) => {
    const nextIdx = lightboxIndex.value + delta
    if (nextIdx < 0 || nextIdx >= lightboxItems.value.length) return
    lightboxIndex.value = nextIdx
    applyLightboxItem(lightboxItems.value[nextIdx]!)
  }

  const closeLightbox = () => {
    lightbox.value.isOpen = false
  }

  const handleVisibilityChange = () => {
    if (document.hidden) return
    nowMs.value = Date.now()
    fetchStatus()
    fetchEvents()
    fetchStats()
    if (!sseConnected.value) {
      connectSse()
    }
  }

  onMounted(() => {
    fetchStatus()
    fetchConfig()
    fetchEvents()
    fetchStats()
    connectSse()

    document.addEventListener('visibilitychange', handleVisibilityChange)

    // Set up fallback polling intervals and reactive clock ticker
    statusPollInterval = setInterval(() => {
      if (document.hidden) return
      if (!sseConnected.value) {
        fetchStatus()
      }
    }, statusPollIntervalValue)

    eventsPollInterval = setInterval(() => {
      if (document.hidden || isOffline.value) return
      if (!sseConnected.value) {
        fetchEvents()
      }
    }, eventsPollIntervalValue)

    clockInterval = setInterval(() => {
      if (document.hidden) return
      nowMs.value = Date.now()
    }, 1000)
  })

  onUnmounted(() => {
    clearInterval(statusPollInterval!)
    clearInterval(eventsPollInterval!)
    clearInterval(clockInterval!)
    closeSse()
    document.removeEventListener('visibilitychange', handleVisibilityChange)
  })

  return {
    status,
    isOffline,
    offlineDiagnostics,
    lastSuccessAt,
    lastPollLatencyMs,
    sseConnected,
    nowMs,
    events,
    eventsLimit,
    eventsTotalCount,
    activeEventFilter,
    lowLightOnly,
    stats,
    statsWindow,
    statsLoading,
    daemonConfig,
    nearMisses,
    nearMissesTotalCount,
    nearMissesLoading,
    nearMissesUnavailable,
    nearMissesError,
    alertsEnabled,
    toasts,
    lightbox,
    lightboxItems,
    lightboxIndex,
    fetchStatus,
    fetchEvents,
    fetchStats,
    fetchConfig,
    fetchNearMisses,
    labelNearMiss,
    deleteNearMiss,
    setEventFilter,
    handleLoadMore,
    handleReconcile,
    handleQuickAdjust,
    retryConnection,
    toggleAlerts,
    addToast,
    dismissToast,
    openLightbox,
    navigateLightbox,
    closeLightbox
  }
}
