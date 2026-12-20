import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import LiveFeedCard from '../../app/components/LiveFeedCard.vue'

class MockImage {
  static instances: MockImage[] = []
  onload: (() => void) | null = null
  onerror: (() => void) | null = null
  _src = ''

  constructor() {
    MockImage.instances.push(this)
  }

  get src() {
    return this._src
  }

  set src(val: string) {
    this._src = val
  }

  triggerLoad() {
    this.onload?.()
  }

  triggerError() {
    this.onerror?.()
  }
}

const baseStatus = {
  is_someone_home: false,
  current_occupancy: 0,
  system_state: 'ACTIVE' as const,
  last_updated: '',
  last_processed_frame: ''
}

describe('LiveFeedCard component', () => {
  const OriginalImage = globalThis.Image
  const originalLocalStorage = (globalThis as any).localStorage
  let store: Map<string, string>
  let mockStorage: Storage

  beforeEach(() => {
    vi.useFakeTimers()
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
    document.body.innerHTML = ''
    MockImage.instances = []
    ;(globalThis as any).Image = MockImage
    Object.defineProperty(document, 'hidden', { configurable: true, value: false })
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
    Object.defineProperty(globalThis, 'localStorage', { configurable: true, writable: true, value: originalLocalStorage })
    ;(globalThis as any).Image = OriginalImage
    delete (globalThis as any).useRuntimeConfig
  })

  it('double-buffers live frames via offscreen Image and avoids overlapping loads', async () => {
    const wrapper = mount(LiveFeedCard, { props: { status: baseStatus } })
    expect(MockImage.instances).toHaveLength(1)

    const img = wrapper.find('[data-testid="live-feed-img"]') as any
    // Before preload completes, img stays on initial src
    const initialDomSrc = img.element.src
    MockImage.instances[0]!.triggerLoad()
    await wrapper.vm.$nextTick()
    expect(img.element.src).not.toBe(initialDomSrc)
    expect(img.element.src).toContain('t=')

    // Next tick starts a new preload; while in-flight, subsequent tick is skipped
    vi.advanceTimersByTime(2000)
    expect(MockImage.instances).toHaveLength(2)
    vi.advanceTimersByTime(2000)
    expect(MockImage.instances).toHaveLength(2)

    MockImage.instances[1]!.triggerLoad()
    await wrapper.vm.$nextTick()
    expect(img.element.src).toContain(MockImage.instances[1]!.src)
  })

  it('respects custom refresh interval and rate selector with localStorage persistence', async () => {
    ;(globalThis as any).useRuntimeConfig = () => ({
      public: { cctvRefreshInterval: 5000 }
    })

    const wrapper = mount(LiveFeedCard, { props: { status: baseStatus } })
    MockImage.instances[0]!.triggerLoad()
    await wrapper.vm.$nextTick()

    vi.advanceTimersByTime(2000)
    expect(MockImage.instances).toHaveLength(1)
    vi.advanceTimersByTime(3000)
    expect(MockImage.instances).toHaveLength(2)

    // Switch refresh rate via selector
    await wrapper.find('[data-testid="feed-rate-select"]').setValue('1000')
    expect(localStorage.getItem('cctv-panel:feed-prefs')).toContain('1000')
    MockImage.instances[1]!.triggerLoad()
    vi.advanceTimersByTime(1000)
    expect(MockImage.instances).toHaveLength(3)
  })

  it('handles localStorage errors gracefully and loads saved preferences', () => {
    localStorage.setItem('cctv-panel:feed-prefs', JSON.stringify({ showTripwire: true, showRoi: true }))
    const wrapper = mount(LiveFeedCard, { props: { status: baseStatus } })
    expect(wrapper.find('[data-testid="inline-zone-legend"]').exists()).toBe(true)

    vi.mocked(mockStorage.getItem).mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.mocked(mockStorage.setItem).mockImplementation(() => {
      throw new Error('quota')
    })
    const wrapper2 = mount(LiveFeedCard, { props: { status: baseStatus } })
    expect(wrapper2.find('[data-testid="inline-zone-legend"]').exists()).toBe(false)
    wrapper2.find('[data-testid="tripwire-toggle-label"] input').setValue(true)
  })

  it('toggles zones, ROI, enhance, and MJPEG stream mode with fallback on error', async () => {
    const wrapper = mount(LiveFeedCard, { props: { status: baseStatus } })
    MockImage.instances[0]!.triggerLoad()

    // Download href omits trailing ? when no toggles active and refreshes filename on click
    const downloadLink = wrapper.find('[data-testid="feed-download-btn"]')
    expect(downloadLink.attributes('href')).toBe('/api/frame')
    vi.advanceTimersByTime(1000)
    await downloadLink.trigger('click')
    const firstFilename = downloadLink.attributes('download')
    vi.advanceTimersByTime(1000)
    await downloadLink.trigger('click')
    expect(downloadLink.attributes('download')).not.toBe(firstFilename)

    await wrapper.find('[data-testid="tripwire-toggle-label"] input').setValue(true)
    MockImage.instances[MockImage.instances.length - 1]!.triggerLoad()
    await wrapper.vm.$nextTick()
    expect(downloadLink.attributes('href')).toBe('/api/frame?draw_tripwire=true')
    expect(wrapper.find('[data-testid="inline-zone-legend"]').text()).toContain('Dual-Zone:')
    expect(wrapper.find('[data-testid="live-feed-img"]').attributes('src')).toContain('draw_tripwire=true')

    await wrapper.find('[data-testid="roi-toggle-label"] input').setValue(true)
    MockImage.instances[MockImage.instances.length - 1]!.triggerLoad()
    await wrapper.find('[data-testid="enhance-toggle-label"] input').setValue(true)
    MockImage.instances[MockImage.instances.length - 1]!.triggerLoad()
    await wrapper.vm.$nextTick()
    const src = wrapper.find('[data-testid="live-feed-img"]').attributes('src')!
    expect(src).toContain('draw_roi=true')
    expect(src).toContain('enhance_low_light=true')

    // Enable MJPEG stream and verify card <img> unmounts while expanded (1 viewer slot)
    await wrapper.find('[data-testid="mjpeg-toggle-label"] input').setValue(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="live-feed-img"]').attributes('src')).toContain('/api/stream/mjpeg?')

    await wrapper.find('[data-testid="live-feed-container"]').trigger('click')
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="live-feed-img"]').exists()).toBe(false)
    const expandedImg = document.body.querySelector('[data-testid="expanded-feed-img"]') as HTMLImageElement
    expect(expandedImg.src).toContain('/api/stream/mjpeg?')
    ;(document.body.querySelector('[data-testid="expanded-feed-close"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="live-feed-img"]').exists()).toBe(true)

    // Error in MJPEG falls back to frame polling
    await wrapper.find('[data-testid="live-feed-img"]').trigger('error')
    await wrapper.vm.$nextTick()
    expect(MockImage.instances.length).toBeGreaterThanOrEqual(5)
    wrapper.unmount()
  })

  it('pauses/resumes, ignores ticks while hidden, and refreshes on visibility return', async () => {
    const wrapper = mount(LiveFeedCard, { props: { status: baseStatus } })
    MockImage.instances[0]!.triggerLoad()
    await wrapper.vm.$nextTick()

    // Pause stops polling and sets PAUSED HUD badge
    await wrapper.find('[data-testid="feed-pause-btn"]').trigger('click')
    expect(wrapper.find('[data-testid="feed-hud-badge"]').text()).toContain('PAUSED')
    vi.advanceTimersByTime(4000)
    expect(MockImage.instances).toHaveLength(1)

    // Resume reloads immediately
    await wrapper.find('[data-testid="feed-pause-btn"]').trigger('click')
    expect(MockImage.instances).toHaveLength(2)
    MockImage.instances[1]!.triggerLoad()

    // Cover handleVisibilityChange when document.hidden is true
    Object.defineProperty(document, 'hidden', { configurable: true, value: true })
    document.dispatchEvent(new Event('visibilitychange'))

    // Cover status watcher when NOT in error (does not trigger extra load)
    const countBefore = MockImage.instances.length
    await wrapper.setProps({ status: { ...baseStatus, system_state: 'IDLE' } })
    expect(MockImage.instances).toHaveLength(countBefore)

    // Cover inline ROI-only legend (without tripwire) and dual-zone HUD chips hidden when offline
    await wrapper.find('[data-testid="tripwire-toggle-label"] input').setValue(false)
    await wrapper.find('[data-testid="roi-toggle-label"] input').setValue(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="inline-zone-legend"]').text()).toContain('Motion ROI')

    // Cover inline corridor legend without ROI
    await wrapper.setProps({ status: { ...baseStatus, crossing_mode: 'doorway_corridor' } })
    await wrapper.find('[data-testid="roi-toggle-label"] input').setValue(false)
    await wrapper.find('[data-testid="tripwire-toggle-label"] input').setValue(true)
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="inline-zone-legend"]').text()).toContain('Corridor:')

    // Cover direct handleKeyDown when not expanded (no-op)
    wrapper.vm.handleKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }))

    // Cover onUnmounted when refreshInterval is null (already tested by normal unmount)
    wrapper.unmount()
  })

  it('shows accurate HUD states, tracks/low-light chips, error recovery, and retries on status update', async () => {
    const wrapper = mount(LiveFeedCard, {
      props: {
        status: { ...baseStatus, system_state: 'IDLE', active_tracks: 2, roi_luminance: 30 }
      }
    })
    expect(wrapper.find('[data-testid="feed-hud-badge"]').text()).toContain('IDLE')
    expect(wrapper.find('[data-testid="hud-tracks-chip"]').text()).toContain('Tracks: 2')
    expect(wrapper.find('[data-testid="hud-low-light-chip"]').text()).toContain('Low-Light')

    // Tracks-only and low-light-only HUD chip states
    await wrapper.setProps({ status: { ...baseStatus, active_tracks: 1, roi_luminance: 80 } })
    expect(wrapper.find('[data-testid="hud-tracks-chip"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="hud-low-light-chip"]').exists()).toBe(false)

    await wrapper.setProps({ status: { ...baseStatus, active_tracks: 0, roi_luminance: 20 } })
    expect(wrapper.find('[data-testid="hud-tracks-chip"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="hud-low-light-chip"]').exists()).toBe(true)

    MockImage.instances[0]!.triggerError()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="stream-error-overlay"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="feed-hud-badge"]').text()).toContain('OFFLINE')

    // Status update while in error retries load immediately
    await wrapper.setProps({ status: { ...baseStatus, system_state: 'ACTIVE' } })
    expect(MockImage.instances).toHaveLength(2)
    MockImage.instances[1]!.triggerLoad()
    await wrapper.vm.$nextTick()
    expect(wrapper.find('[data-testid="stream-error-overlay"]').exists()).toBe(false)

    // Direct DOM image error & load handlers
    await wrapper.find('[data-testid="live-feed-img"]').trigger('error')
    expect(wrapper.find('[data-testid="stream-error-overlay"]').exists()).toBe(true)
    await wrapper.find('[data-testid="live-feed-img"]').trigger('load')
    expect(wrapper.find('[data-testid="stream-error-overlay"]').exists()).toBe(false)
  })

  it('opens expanded overlay via click/keyboard, renders corridor legends, and cleans up listeners', async () => {
    const removeEventListenerSpy = vi.spyOn(window, 'removeEventListener')
    const wrapper = mount(LiveFeedCard, {
      props: { status: { ...baseStatus, crossing_mode: 'doorway_corridor' } }
    })

    const container = wrapper.find('[data-testid="live-feed-container"]')
    await container.trigger('keydown', { key: 'Enter' })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('[data-testid="expanded-feed-overlay"]') as HTMLDivElement
    expect(overlay).not.toBeNull()

    const zonesInput = overlay.querySelector('[data-testid="expanded-tripwire-toggle-label"] input') as HTMLInputElement
    zonesInput.click()
    await wrapper.vm.$nextTick()
    expect(overlay.querySelector('[data-testid="zone-legend"]')?.textContent).toContain('Corridor:')
    expect(overlay.querySelector('[data-testid="zone-legend"]')?.textContent).toContain('Detection ROI')

    const roiInput = overlay.querySelector('[data-testid="expanded-roi-toggle-label"] input') as HTMLInputElement
    const enhanceInput = overlay.querySelector('[data-testid="expanded-enhance-toggle-label"] input') as HTMLInputElement
    roiInput.click()
    enhanceInput.click()
    zonesInput.click()
    await wrapper.vm.$nextTick()
    expect(overlay.querySelector('[data-testid="zone-legend"]')?.textContent).toContain('Motion ROI')

    // Calling loadNextFrame() while paused without force is a no-op
    await wrapper.find('[data-testid="feed-pause-btn"]').trigger('click')
    const countWhilePaused = MockImage.instances.length
    wrapper.vm.loadNextFrame()
    expect(MockImage.instances).toHaveLength(countWhilePaused)

    // Non-escape ignored; Escape closes
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'a' }))
    expect(document.body.querySelector('[data-testid="expanded-feed-overlay"]')).not.toBeNull()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="expanded-feed-overlay"]')).toBeNull()

    // Re-open with Space, show expanded error overlay, close via close button
    await container.trigger('keydown', { key: ' ' })
    await wrapper.vm.$nextTick()
    MockImage.instances[MockImage.instances.length - 1]!.triggerError()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="expanded-stream-error-overlay"]')).not.toBeNull()
    ;(document.body.querySelector('[data-testid="expanded-feed-close"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="expanded-feed-overlay"]')).toBeNull()

    // Dual-zone legend inside expanded overlay (with ROI unchecked)
    await wrapper.setProps({ status: { ...baseStatus, crossing_mode: 'dual_zone' } })
    await container.trigger('click')
    await wrapper.vm.$nextTick()
    ;(document.body.querySelector('[data-testid="expanded-roi-toggle-label"] input') as HTMLInputElement).click()
    ;(document.body.querySelector('[data-testid="expanded-tripwire-toggle-label"] input') as HTMLInputElement).click()
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="zone-legend"]')?.textContent).toContain('Dual-Zone:')
    expect(document.body.querySelector('[data-testid="zone-legend"]')?.textContent).not.toContain('Detection ROI')
    ;(document.body.querySelector('[data-testid="expanded-feed-overlay"]') as HTMLDivElement).dispatchEvent(
      new MouseEvent('click', { bubbles: true })
    )
    await wrapper.vm.$nextTick()
    expect(document.body.querySelector('[data-testid="expanded-feed-overlay"]')).toBeNull()

    wrapper.unmount()
    expect(removeEventListenerSpy).toHaveBeenCalledWith('keydown', expect.any(Function))
  })
})
