import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import App from '../app/app.vue'
import EventTimeline from '../app/components/EventTimeline.vue'

class MockEventSource {
  static CONNECTING = 0
  static OPEN = 1
  static CLOSED = 2
  static instances: MockEventSource[] = []
  readyState = MockEventSource.CONNECTING
  onopen: (() => void) | null = null
  onerror: (() => void) | null = null
  listeners: Record<string, ((evt: MessageEvent) => void)[]> = {}
  closed = false

  constructor(public url: string) {
    MockEventSource.instances.push(this)
  }

  addEventListener(type: string, cb: (evt: MessageEvent) => void) {
    this.listeners[type] = this.listeners[type] || []
    this.listeners[type].push(cb)
  }

  emit(type: string, data: any) {
    const evt = { data: typeof data === 'string' ? data : JSON.stringify(data) } as MessageEvent
    for (const cb of this.listeners[type] || []) {
      cb(evt)
    }
  }

  close() {
    this.closed = true
  }
}

const mockConfigState = {
  panelTitle: 'CCTV OCCUPANCY PANEL',
  statusPollInterval: undefined as number | undefined,
  eventsPollInterval: undefined as number | undefined
}

function makeResponse(data: any, ok = true, status = 200, headersMap: Record<string, string> = {}) {
  return Promise.resolve({
    ok,
    status,
    statusText: ok ? 'OK' : 'Error',
    headers: { get: (k: string) => headersMap[k] ?? null },
    json: () => Promise.resolve(data)
  })
}

describe('App central layout and state coordinator', () => {
  let fetchMock: any
  const OriginalEventSource = (globalThis as any).EventSource
  const originalLocalStorage = (globalThis as any).localStorage
  let store: Map<string, string>
  let mountedWrappers: any[] = []

  const mountApp = () => {
    const w = mount(App)
    mountedWrappers.push(w)
    return w
  }

  beforeEach(() => {
    mountedWrappers = []
    document.body.innerHTML = ''
    store = new Map()
    Object.defineProperty(globalThis, 'localStorage', {
      configurable: true,
      writable: true,
      value: {
        getItem: (k: string) => store.get(k) ?? null,
        setItem: (k: string, v: string) => { store.set(k, v) },
        removeItem: (k: string) => { store.delete(k) },
        clear: () => { store.clear() },
        key: () => null,
        get length() { return store.size }
      }
    })
    vi.useFakeTimers()
    fetchMock = vi.fn()
    global.fetch = fetchMock
    MockEventSource.instances = []
    ;(globalThis as any).EventSource = MockEventSource
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: null })

    mockConfigState.panelTitle = 'CCTV OCCUPANCY PANEL'
    mockConfigState.statusPollInterval = undefined
    mockConfigState.eventsPollInterval = undefined

    ;(globalThis as any).useRuntimeConfig = () => ({
      public: {
        panelTitle: mockConfigState.panelTitle,
        statusPollInterval: mockConfigState.statusPollInterval,
        eventsPollInterval: mockConfigState.eventsPollInterval
      }
    })
  })

  afterEach(() => {
    for (const w of mountedWrappers) {
      w.unmount()
    }
    mountedWrappers = []
    vi.restoreAllMocks()
    vi.useRealTimers()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: originalLocalStorage })
    ;(globalThis as any).EventSource = OriginalEventSource
    delete (globalThis as any).useRuntimeConfig
  })

  it('fetches status, config, events, stats on mount, supports SSE push, and cleans up', async () => {
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/status')) {
        return makeResponse({
          is_someone_home: true,
          current_occupancy: 2,
          system_state: 'ACTIVE',
          last_updated: '2026-12-19T18:00:00Z',
          last_processed_frame: '2026-12-19T18:00:00Z',
          crossing_mode: 'doorway_corridor',
          daemon_version: '1.4.0',
          uptime_seconds: 3660
        })
      }
      if (url.includes('/api/config')) {
        return makeResponse({
          crossing_mode: 'doorway_corridor',
          daemon_version: '1.4.0',
          uptime_seconds: 3660,
          thresholds: { low_light_luminance: 45 },
          health: { storage_mb: { snapshots: 10.5, clips: 20.5, near_misses: 5 } }
        })
      }
      if (url.includes('/api/stats')) {
        return makeResponse({
          window: '24h',
          generated_at: '2026-12-19T18:00:00Z',
          counts: { enter: 1, leave: 0, porch_visit: 0, inferred_enter: 0, force_reset: 0, near_miss: 0 },
          occupancy_summary: { occupied_seconds: 100, vacant_seconds: 0, peak_occupancy: 2 },
          segments: [],
          hourly_buckets: []
        })
      }
      if (url.includes('/api/events')) {
        return makeResponse(
          [{ id: 1, event_type: 'ENTER', timestamp: '2026-12-19T18:00:00Z' }],
          true,
          200,
          { 'X-Total-Count': '42' }
        )
      }
      return makeResponse({})
    })

    const wrapper = mountApp()
    await vi.runOnlyPendingTimersAsync()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="header-mode-chip"]').text()).toBe('Corridor')
    expect(wrapper.find('[data-testid="header-version-chip"]').text()).toBe('v1.4.0')
    expect(wrapper.vm.eventsTotalCount).toBe(42)

    // SSE connect and live events
    const sse = MockEventSource.instances[0]!
    sse.onopen?.()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="header-sse-chip"]').text()).toBe('SSE Live')

    sse.emit('status', {
      is_someone_home: false,
      current_occupancy: 0,
      system_state: 'IDLE',
      last_updated: '2026-12-19T18:01:00Z',
      last_processed_frame: '2026-12-19T18:01:00Z',
      crossing_mode: 'dual_zone'
    })
    sse.emit('status', 'not-json')
    sse.emit('activity', { id: 2, event_type: 'LEAVE', timestamp: '2026-12-19T18:01:00Z' })
    sse.emit('activity', 'not-json')
    sse.emit('near_miss', { meta_filename: 'nm_sse.json' })
    sse.emit('near_miss', { meta_filename: 'nm_sse.json' })
    sse.emit('near_miss', 'not-json')
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="header-mode-chip"]').text()).toBe('Dual-Zone')
    expect(wrapper.vm.events[0].id).toBe(2)
    expect(wrapper.vm.nearMisses[0].meta_filename).toBe('nm_sse.json')

    // Diagnostics popover & Retry Now
    await wrapper.find('[data-testid="connection-status-btn"]').trigger('click')
    const pop = wrapper.find('[data-testid="diagnostics-popover"]')
    expect(pop.text()).toContain('SSE Push')
    expect(pop.text()).toContain('36.0 MB')
    // Transient SSE error (CONNECTING) keeps EventSource open for native reconnect
    sse.readyState = MockEventSource.CONNECTING
    sse.onerror?.()
    expect(sse.closed).toBe(false)
    // Terminal CLOSED error closes and allows retryConnection to reopen
    sse.readyState = MockEventSource.CLOSED
    sse.onerror?.()
    expect(sse.closed).toBe(true)
    await wrapper.find('[data-testid="retry-connection-btn"]').trigger('click')
    await vi.runOnlyPendingTimersAsync()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="diagnostics-popover"]').exists()).toBe(false)

    // Test SSE activity filtering across occupancy, porch, resets, and lowLightOnly
    const activeSse = MockEventSource.instances[MockEventSource.instances.length - 1]!
    await wrapper.vm.setEventFilter('occupancy', false)
    activeSse.emit('activity', { id: 50, event_type: 'PORCH_VISIT', timestamp: '2026-12-19T18:02:00Z' })
    expect(wrapper.vm.events.some((e: any) => e.id === 50)).toBe(false)
    activeSse.emit('activity', { id: 51, event_type: 'ENTER', timestamp: '2026-12-19T18:03:00Z' })
    expect(wrapper.vm.events[0].id).toBe(51)
    activeSse.emit('activity', { id: 51, event_type: 'ENTER', timestamp: '2026-12-19T18:03:00Z' })
    activeSse.emit('activity', { id: 510, event_type: 'LEAVE', timestamp: '2026-12-19T18:03:30Z' })
    activeSse.emit('activity', { id: 511, event_type: 'INFERRED_ENTER', timestamp: '2026-12-19T18:03:45Z' })

    await wrapper.vm.setEventFilter('porch', false)
    activeSse.emit('activity', { id: 52, event_type: 'PORCH_VISIT', timestamp: '2026-12-19T18:04:00Z' })
    expect(wrapper.vm.events[0].id).toBe(52)

    await wrapper.vm.setEventFilter('resets', true)
    activeSse.emit('activity', { id: 53, event_type: 'FORCE_RESET', timestamp: '2026-12-19T18:05:00Z', roi_luminance: 80 })
    expect(wrapper.vm.events.some((e: any) => e.id === 53)).toBe(false)
    activeSse.emit('activity', { id: 54, event_type: 'FORCE_RESET', timestamp: '2026-12-19T18:06:00Z', luminance: 20 })
    expect(wrapper.vm.events[0].id).toBe(54)
    activeSse.emit('activity', { id: 55, event_type: 'FORCE_RESET', timestamp: '2026-12-19T18:07:00Z' })
    expect(wrapper.vm.events.some((e: any) => e.id === 55)).toBe(false)

    // Cover lowLightOnly default threshold (50) when daemonConfig is cleared
    wrapper.vm.daemonConfig = null
    activeSse.emit('activity', { id: 56, event_type: 'FORCE_RESET', timestamp: '2026-12-19T18:08:00Z', luminance: 48 })
    expect(wrapper.vm.events[0].id).toBe(56)
    activeSse.emit('activity', { id: 57, event_type: 'INFERRED_ENTER', timestamp: '2026-12-19T18:09:00Z', luminance: 40 })
    expect(wrapper.vm.events[0].id).toBe(57)
    activeSse.emit('activity', { id: 58, event_type: 'LEAVE', timestamp: '2026-12-19T18:10:00Z', luminance: 40 })
    expect(wrapper.vm.events.some((e: any) => e.id === 58)).toBe(false)

    // Cover empty storage_mb fallback and partial storage_mb fields
    wrapper.vm.daemonConfig = { health: { storage_mb: {} } }
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.storageTotalMb).toBe(0)
    wrapper.vm.daemonConfig = null
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.storageTotalMb).toBeNull()

    // Alerts toggle & fullscreen toggle
    await wrapper.find('[data-testid="alerts-toggle-btn"]').trigger('click')
    expect(wrapper.vm.alertsEnabled).toBe(true)

    const reqFs = vi.fn().mockResolvedValue(undefined)
    const exitFs = vi.fn().mockResolvedValue(undefined)
    ;(document.documentElement as any).requestFullscreen = reqFs
    ;(document as any).exitFullscreen = exitFs
    await wrapper.find('[data-testid="fullscreen-toggle-btn"]').trigger('click')
    expect(reqFs).toHaveBeenCalled()
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: document.documentElement })
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(wrapper.vm.isFullscreen).toBe(true)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: null })
    document.dispatchEvent(new Event('fullscreenchange'))
    expect(wrapper.vm.isFullscreen).toBe(false)
    Object.defineProperty(document, 'fullscreenElement', { configurable: true, writable: true, value: document.documentElement })
    await wrapper.find('[data-testid="fullscreen-toggle-btn"]').trigger('click')
    expect(exitFs).toHaveBeenCalled()

    // Visibility change throttling
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))
    fetchMock.mockClear()
    await vi.advanceTimersByTimeAsync(6000)
    expect(fetchMock).not.toHaveBeenCalled()

    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
    document.dispatchEvent(new Event('visibilitychange'))
    await vi.runOnlyPendingTimersAsync()
    expect(fetchMock).toHaveBeenCalled()

    wrapper.unmount()
  })

  it('handles offline diagnostics, events polling guard/notifications, and optional stats/config failure', async () => {
    delete (globalThis as any).EventSource
    const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {})

    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/status')) return makeResponse({ message: 'Daemon down' }, false, 502)
      if (url.includes('/api/events')) return makeResponse([], false, 500)
      if (url.includes('/api/stats')) return Promise.reject(new Error('offline'))
      if (url.includes('/api/config')) return Promise.reject(new Error('offline'))
      return makeResponse({})
    })

    const wrapper = mountApp()
    await vi.runOnlyPendingTimersAsync()
    await wrapper.vm.$nextTick()

    expect(wrapper.find('[data-testid="header-status-text"]').text()).toBe('SYSTEM OFFLINE')
    expect(wrapper.find('[data-testid="offline-diagnostics"]').text()).toContain('HTTP 502')

    // Cover empty statusText + unparseable JSON body + non-ok status fallback
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/status')) {
        return Promise.resolve({ ok: false, status: 503, statusText: '', json: () => Promise.reject(new Error('bad')) })
      }
      return makeResponse({}, false, 404)
    })
    await vi.advanceTimersByTimeAsync(3000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="offline-diagnostics"]').attributes('title')).toBe('HTTP 503')

    // Timeout AbortError (also exercises fetchEvents timeout callback)
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/api/status') || url.includes('/api/events')) {
        return new Promise((_res, rej) => {
          opts.signal.addEventListener('abort', () => {
            const err = new Error('aborted')
            err.name = 'AbortError'
            rej(err)
          })
        })
      }
      return makeResponse({}, false, 404)
    })
    await vi.advanceTimersByTimeAsync(6000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="offline-diagnostics"]').text()).toContain('Timeout')

    // Generic network error
    fetchMock.mockRejectedValue({})
    await vi.advanceTimersByTimeAsync(6000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="offline-diagnostics"]').text()).toContain('Error')

    // Recover online (sets lastSuccessAt so offlineDiagnosticsSummary includes Last OK)
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/status')) {
        return makeResponse({
          is_someone_home: true,
          current_occupancy: 1,
          system_state: 'IDLE',
          last_updated: '2026-12-19T18:00:00Z',
          last_processed_frame: '2026-12-19T18:00:00Z'
        })
      }
      if (url.includes('/api/events')) {
        return makeResponse([{ id: 10, event_type: 'ENTER', timestamp: '2026-12-19T18:00:00Z' }])
      }
      return makeResponse({}, false, 404)
    })
    await vi.advanceTimersByTimeAsync(5000)
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.isOffline).toBe(false)
    expect(wrapper.vm.stats).toBeNull()

    // Trigger offline again after lastSuccessAt is set
    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 502))
    await vi.advanceTimersByTimeAsync(3000)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="offline-diagnostics"]').text()).toContain('Last OK:')

    // Trigger events timeout via timer to cover fetchEvents abort callback
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/api/events')) {
        return new Promise((_res, rej) => {
          opts.signal.addEventListener('abort', () => rej(new Error('timeout')))
        })
      }
      return makeResponse({ is_someone_home: false, current_occupancy: 0, system_state: 'IDLE', last_updated: '', last_processed_frame: '' })
    })
    await vi.advanceTimersByTimeAsync(10000)

    // Second events poll sees new event id 11
    fetchMock.mockImplementation((url: string) => {
      if (url.includes('/api/events')) {
        return makeResponse([{ id: 11, event_type: 'LEAVE', timestamp: '2026-12-19T18:01:00Z' }])
      }
      return makeResponse({ is_someone_home: false, current_occupancy: 0, system_state: 'IDLE', last_updated: '', last_processed_frame: '' })
    })
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.vm.events[0].id).toBe(11)

    consoleSpy.mockRestore()
  })

  it('handles handleReconcile, handleQuickAdjust (+ 404 fallback + Undo + errors)', async () => {
    delete (globalThis as any).EventSource
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/api/adjust')) {
        return makeResponse({
          status: 'success',
          occupancy_status: {
            is_someone_home: true,
            current_occupancy: 3,
            last_updated: '2026-12-19T18:05:00Z'
          }
        })
      }
      if (url.includes('/api/reset') && opts?.method === 'POST') {
        return makeResponse({ status: 'success' })
      }
      if (url.includes('/api/events')) return makeResponse([])
      return makeResponse({ is_someone_home: true, current_occupancy: 2, system_state: 'IDLE', last_updated: '', last_processed_frame: '' })
    })

    const wrapper = mountApp()
    await vi.runOnlyPendingTimersAsync()

    // Reconcile with reason
    await wrapper.vm.handleReconcile({ is_someone_home: true, current_occupancy: 2, reason: 'Guest arrived' })
    expect(wrapper.vm.toasts[0].message).toBe('Presence state manually reconciled.')

    // Reconcile error paths
    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 500))
    await wrapper.vm.handleReconcile({ is_someone_home: false, current_occupancy: 0 })
    fetchMock.mockImplementationOnce(() => makeResponse({ status: 'error' }))
    await wrapper.vm.handleReconcile({ is_someone_home: false, current_occupancy: 0 })

    // Quick adjust +1 merges partial 3-field occupancy_status without flipping to OFFLINE
    await wrapper.vm.handleQuickAdjust(1)
    expect(wrapper.vm.status.current_occupancy).toBe(3)
    expect(wrapper.vm.status.system_state).toBe('IDLE')
    expect(wrapper.vm.isOffline).toBe(false)
    const adjustToast = wrapper.vm.toasts.find((t: any) => t.action?.label === 'Undo')
    expect(adjustToast).toBeTruthy()
    await adjustToast.action.onClick()

    // Quick adjust 404 fallback to /api/reset
    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 404))
    await wrapper.vm.handleQuickAdjust(-1)

    // Quick adjust HTTP (empty statusText) & logical errors
    fetchMock.mockImplementationOnce(() =>
      Promise.resolve({ ok: false, status: 500, statusText: '', headers: { get: () => null }, json: () => Promise.resolve({}) })
    )
    await wrapper.vm.handleQuickAdjust(1)
    fetchMock.mockImplementationOnce(() => makeResponse({ status: 'error' }))
    await wrapper.vm.handleQuickAdjust(1)
    // Undo on -1 covers opposite branch of undoAction delta
    await wrapper.vm.handleQuickAdjust(-1)
    const undoRemove = wrapper.vm.toasts.find((t: any) => t.message === 'Removed 1 occupant.')
    await undoRemove.action.onClick()

    // Auto-dismiss toasts after 5s
    await vi.advanceTimersByTimeAsync(5000)
    expect(wrapper.vm.toasts).toHaveLength(0)
  })

  it('handles filters, near-miss pagination/label/delete, load-more cap, and lightbox gallery nav', async () => {
    delete (globalThis as any).EventSource
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/api/near_misses') && opts?.method === 'POST') {
        return makeResponse({ meta_filename: 'nm_1.json', label: 'true_enter' })
      }
      if (url.includes('/api/near_misses') && opts?.method === 'DELETE') {
        return makeResponse({ status: 'deleted' })
      }
      if (url.includes('/api/near_misses')) {
        return makeResponse([{ meta_filename: 'nm_1.json' }], true, 200, { 'X-Total-Count': '5' })
      }
      if (url.includes('/api/status')) {
        return makeResponse({ is_someone_home: true, current_occupancy: 1, system_state: 'IDLE', near_miss_count: 2, last_updated: '', last_processed_frame: '' })
      }
      if (url.includes('/api/events')) return makeResponse([])
      return makeResponse({}, false, 404)
    })

    const wrapper = mountApp()
    await vi.runOnlyPendingTimersAsync()

    // Server-backed filter
    await wrapper.vm.setEventFilter('occupancy', true)
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('event_type=ENTER%2CLEAVE%2CINFERRED_ENTER'), expect.anything())
    expect(fetchMock).toHaveBeenCalledWith(expect.stringContaining('low_light_only=true'), expect.anything())

    // Load more capped at 100
    const timeline = wrapper.findComponent(EventTimeline)
    wrapper.vm.eventsLimit = 95
    await timeline.vm.$emit('load-more')
    expect(wrapper.vm.eventsLimit).toBe(100)

    // Near-misses fetch, append, 404, 500, network error
    await wrapper.vm.fetchNearMisses(false)
    expect(wrapper.vm.nearMissesTotalCount).toBe(5)
    await wrapper.vm.fetchNearMisses(true)
    expect(wrapper.vm.nearMisses).toHaveLength(2)

    await wrapper.vm.labelNearMiss('nm_1.json', 'true_enter')
    expect(wrapper.vm.nearMisses[0].label).toBe('true_enter')
    // Non-matching item preserved cleanly
    await wrapper.vm.labelNearMiss('missing.json', 'porch_visit')
    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 500))
    await wrapper.vm.labelNearMiss('nm_1.json', 'false_positive')

    await wrapper.vm.deleteNearMiss('nm_1.json')
    expect(wrapper.vm.status.near_miss_count).toBe(1)
    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 500))
    await wrapper.vm.deleteNearMiss('nm_1.json')

    // Fetch near-misses without X-Total-Count header
    fetchMock.mockImplementationOnce(() => makeResponse([{ meta_filename: 'nm_no_hdr.json' }]))
    await wrapper.vm.fetchNearMisses()
    expect(wrapper.vm.nearMissesTotalCount).toBe(1)

    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 404))
    await wrapper.vm.fetchNearMisses()
    expect(wrapper.vm.nearMissesUnavailable).toBe(true)

    fetchMock.mockImplementationOnce(() => makeResponse({}, false, 500))
    await wrapper.vm.fetchNearMisses()
    expect(wrapper.vm.nearMissesError).toBe('Failed to load near-misses (HTTP 500)')

    fetchMock.mockImplementationOnce(() => Promise.reject({}))
    await wrapper.vm.fetchNearMisses()
    expect(wrapper.vm.nearMissesError).toBe('Failed to load near-misses')

    // Lightbox gallery navigation
    const g = [
      { imageSrc: '/api/snapshot/1.jpg', title: 'One', subtitle: 's1' },
      { videoSrc: '/api/near_miss/2.mp4', title: 'Two', subtitle: 's2' }
    ]
    wrapper.vm.openLightbox(g[0], g, 0)
    expect(wrapper.vm.galleryPosition).toBe('1 / 2')
    wrapper.vm.navigateLightbox(-1) // Out-of-bounds ignored
    expect(wrapper.vm.lightboxIndex).toBe(0)
    wrapper.vm.navigateLightbox(1)
    expect(wrapper.vm.lightboxIndex).toBe(1)
    expect(wrapper.vm.lightbox.videoSrc).toBe('/api/near_miss/2.mp4')
    wrapper.vm.closeLightbox()
    expect(wrapper.vm.lightbox.isOpen).toBe(false)

    // Single-item lightbox
    wrapper.vm.openLightbox(g[0])
    expect(wrapper.vm.galleryPosition).toBe('')
  })

  it('uses default config fallback when useRuntimeConfig is missing', async () => {
    delete (globalThis as any).useRuntimeConfig
    delete (globalThis as any).EventSource
    fetchMock.mockImplementation(() => makeResponse([]))
    const wrapper = mountApp()
    expect(wrapper.find('[data-testid="app-logo-title"]').text()).toBe('CCTV OCCUPANCY PANEL')
    expect(wrapper.find('[data-testid="header-mode-chip"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="header-version-chip"]').exists()).toBe(false)
    // Open diagnostics popover with no latency, no lastSuccessAt, no uptime, no storage, no error
    await wrapper.find('[data-testid="connection-status-btn"]').trigger('click')
    const pop = wrapper.find('[data-testid="diagnostics-popover"]')
    expect(pop.text()).toContain('HTTP Polling')
    // Set offlineDiagnostics and retry to cover offlineDiagnostics banner inside popover
    wrapper.vm.offlineDiagnostics = {
      endpoint: '/api/status',
      statusCode: 502,
      message: 'Down',
      isTimeout: false,
      lastSuccessAt: null
    }
    await wrapper.vm.$nextTick()
    expect(pop.text()).toContain('Down')
    wrapper.unmount()
  })

  it('covers SSE-connected interval skips, hidden clock skip, and offline deleteNearMiss without count decrement', async () => {
    fetchMock.mockImplementation((url: string, opts?: any) => {
      if (url.includes('/api/near_misses') && opts?.method === 'DELETE') {
        return makeResponse({ status: 'deleted' })
      }
      if (url.includes('/api/status')) {
        return makeResponse({
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          near_miss_count: 0,
          last_updated: '',
          last_processed_frame: ''
        })
      }
      return makeResponse([])
    })
    const wrapper = mountApp()
    await vi.runOnlyPendingTimersAsync()
    const sse = MockEventSource.instances[0]!
    sse.onopen?.()
    fetchMock.mockClear()
    // While SSE is connected, status/events poll intervals skip fetch
    await vi.advanceTimersByTimeAsync(10000)
    expect(fetchMock).not.toHaveBeenCalled()
    // Visibility return while SSE is connected does not reopen EventSource
    const sseCount = MockEventSource.instances.length
    document.dispatchEvent(new Event('visibilitychange'))
    expect(MockEventSource.instances).toHaveLength(sseCount)
    // Hidden clock tick skips update
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    await vi.advanceTimersByTimeAsync(1000)
    // deleteNearMiss when near_miss_count is 0 does not decrement below 0
    await wrapper.vm.deleteNearMiss('nm_zero.json')
    expect(wrapper.vm.status.near_miss_count).toBe(0)
    // retryConnection while SSE is connected skips connectSse
    await wrapper.vm.retryConnection()
    expect(MockEventSource.instances).toHaveLength(sseCount)
    wrapper.unmount()
  })
})
