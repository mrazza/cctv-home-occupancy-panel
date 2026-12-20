import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { mount } from '@vue/test-utils'
import SnapshotLightbox from '../../app/components/SnapshotLightbox.vue'

describe('SnapshotLightbox component', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
    vi.restoreAllMocks()
  })

  it('renders nothing when closed or without media', () => {
    mount(SnapshotLightbox, { props: { isOpen: false, imageSrc: '/api/snapshot/test.jpg' } })
    expect(document.body.querySelector('.overlay-backdrop')).toBeNull()

    mount(SnapshotLightbox, { props: { isOpen: true, imageSrc: '' } })
    expect(document.body.querySelector('.overlay-backdrop')).toBeNull()
  })

  it('renders structured metaPills, fallback subtitle, gallery navigation, download link, and keyboard shortcuts', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '/api/snapshot/test.jpg',
        title: 'Occupant Crossing',
        subtitle: '2026-05-30 | Confidence: 95%',
        metaPills: [{ label: 'Tracker', value: '#42' }],
        hasPrev: true,
        hasNext: true,
        galleryPosition: '2 / 5'
      }
    })

    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop') as HTMLDivElement
    expect(overlay.querySelector('[data-testid="lightbox-meta-pills"]')?.textContent).toContain('#42')
    expect(overlay.querySelector('[data-testid="gallery-position"]')?.textContent?.trim()).toBe('2 / 5')
    expect(overlay.querySelector('[data-testid="lightbox-download-btn"]')?.getAttribute('href')).toBe('/api/snapshot/test.jpg')

    // Arrow navigation via buttons and keyboard
    ;(overlay.querySelector('[data-testid="lightbox-prev-btn"]') as HTMLButtonElement).click()
    ;(overlay.querySelector('[data-testid="lightbox-next-btn"]') as HTMLButtonElement).click()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft' }))
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight' }))
    expect(wrapper.emitted('navigate')).toEqual([[-1], [1], [-1], [1]])

    // Escape closes
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
    expect(wrapper.emitted('close')).toHaveLength(1)

    // Switch to subtitle fallback
    await wrapper.setProps({ metaPills: undefined })
    expect(overlay.querySelector('.lightbox-subtitle')?.textContent).toBe('2026-05-30 | Confidence: 95%')

    // Close via button and backdrop
    ;(overlay.querySelector('.overlay-close-btn') as HTMLButtonElement).click()
    overlay.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    expect(wrapper.emitted('close')).toHaveLength(3)

    await wrapper.setProps({ isOpen: false })
    wrapper.unmount()
  })

  it('supports video playback speed, frame stepping, Space play/pause, and error fallback', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '/api/snapshot/test.jpg',
        videoSrc: '/api/clip/test.mp4'
      }
    })
    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop')!
    const videoTab = overlay.querySelector('[data-testid="tab-video"]') as HTMLButtonElement
    videoTab.click()
    await wrapper.vm.$nextTick()

    const videoEl = overlay.querySelector('[data-testid="lightbox-video"]') as HTMLVideoElement
    const playSpy = vi.spyOn(videoEl, 'play').mockResolvedValue(undefined)
    const pauseSpy = vi.spyOn(videoEl, 'pause').mockImplementation(() => {})
    Object.defineProperty(videoEl, 'paused', { configurable: true, get: () => false })
    videoEl.currentTime = 1.0

    ;(overlay.querySelector('[data-testid="speed-0.25x"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(videoEl.playbackRate).toBe(0.25)

    ;(overlay.querySelector('[data-testid="step-fwd-btn"]') as HTMLButtonElement).click()
    expect(videoEl.currentTime).toBeCloseTo(1.1, 2)
    ;(overlay.querySelector('[data-testid="step-back-btn"]') as HTMLButtonElement).click()
    expect(videoEl.currentTime).toBeCloseTo(1.0, 2)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    expect(pauseSpy).toHaveBeenCalled()
    Object.defineProperty(videoEl, 'paused', { configurable: true, get: () => true })
    window.dispatchEvent(new KeyboardEvent('keydown', { key: ' ' }))
    expect(playSpy).toHaveBeenCalled()

    // Metadata updates video tab label
    wrapper.vm.handleVideoMetadata({ target: { duration: 7.52, videoWidth: 852, videoHeight: 480 } } as any)
    await wrapper.vm.$nextTick()
    expect(videoTab.textContent?.trim()).toBe('Video Replay (7.5s)')

    // Error falls back to snapshot tab
    wrapper.vm.handleVideoError()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('snapshot')
    expect(overlay.querySelector('[data-testid="video-error-badge"]')).not.toBeNull()

    // Prop swap resets media state while open
    await wrapper.setProps({ videoSrc: '/api/clip/other.mp4' })
    expect(wrapper.vm.videoError).toBe(false)

    // Switch back to snapshot tab via button
    ;(overlay.querySelector('[data-testid="tab-video"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    ;(overlay.querySelector('[data-testid="tab-snapshot"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('snapshot')

    // Non-matching keydown while open is a safe no-op
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'x' }))
  })

  it('renders trajectory and daemon zone geometry SVG overlays with legend', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '',
        videoSrc: '/api/near_miss/nm_1.mp4',
        trajectory: {
          points: [[100, 120], [150, 160], [200, 180]],
          firstPoint: [60, 80],
          lastPoint: null,
          frameWidth: 852,
          frameHeight: 480
        },
        geometry: {
          detection_roi: [[10, 10], [800, 10], [800, 470]],
          motion_roi: [[20, 20], [700, 20], [700, 460]],
          approach_zone: [[100, 300], [500, 300], [500, 450]],
          doorway_zone: [[200, 100], [400, 100], [400, 300]],
          tripwire_line: [[100, 250], [500, 250]]
        }
      }
    })

    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop')!
    expect(overlay.querySelector('[data-testid="trajectory-svg"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="trajectory-legend"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="trajectory-start"]')).not.toBeNull()

    ;(overlay.querySelector('[data-testid="zones-overlay-toggle"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(overlay.querySelector('[data-testid="zone-detection-roi"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="zone-motion-roi"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="zone-approach"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="zone-doorway"]')).not.toBeNull()
    expect(overlay.querySelector('[data-testid="zone-tripwire"]')).not.toBeNull()

    ;(overlay.querySelector('[data-testid="trajectory-toggle"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(overlay.querySelector('[data-testid="trajectory-polyline"]')).toBeNull()
    expect(overlay.querySelector('[data-testid="zone-doorway"]')).not.toBeNull()

    // Error on video-only stays on video tab and hides overlays
    wrapper.vm.handleVideoError()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('video')
    expect(overlay.querySelector('[data-testid="trajectory-svg"]')).toBeNull()
  })

  it('handles video dimensions fallback and snapshot switch without trajectory', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '',
        videoSrc: '/api/near_miss/nm_2.mp4',
        trajectory: { points: [[10, 20], [30, 40]], lastPoint: [35, 45], frameWidth: null, frameHeight: null }
      }
    })
    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    wrapper.vm.handleVideoMetadata({ target: { duration: Infinity, videoWidth: 0, videoHeight: 0 } } as any)
    wrapper.vm.handleVideoMetadata({ target: { duration: Infinity, videoWidth: 640, videoHeight: 360 } } as any)
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop')!
    expect(overlay.querySelector('[data-testid="trajectory-svg"]')?.getAttribute('viewBox')).toBe('0 0 640 360')
    expect(overlay.querySelector('[data-testid="trajectory-end"]')?.getAttribute('cx')).toBe('35')
    expect(overlay.querySelector('[data-testid="zones-overlay-toggle"]')).toBeNull()

    // Calling stepVideo/setPlaybackRate when videoRef is null is a safe no-op
    await wrapper.setProps({ imageSrc: '/api/snapshot/ok.jpg' })
    wrapper.vm.setPlaybackRate(0.5)
    wrapper.vm.stepVideo(0.1)
    wrapper.vm.handleKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }))

    // Empty geometry object has no drawable overlays
    await wrapper.setProps({ geometry: { detection_roi: [], motion_roi: [], approach_zone: [], doorway_zone: [], tripwire_line: [[0, 0]] } })
    expect(overlay.querySelector('[data-testid="zones-overlay-toggle"]')).toBeNull()

    // Test each individual geometry field alone to cover every OR branch in hasGeometry
    for (const geo of [
      { motion_roi: [[0, 0], [1, 1]] },
      { approach_zone: [[0, 0], [1, 1]] },
      { doorway_zone: [[0, 0], [1, 1]] },
      { tripwire_line: [[0, 0], [1, 1]] }
    ]) {
      await wrapper.setProps({ imageSrc: '', geometry: geo })
      wrapper.vm.handleVideoMetadata({ target: { duration: 1, videoWidth: 640, videoHeight: 360 } } as any)
      await wrapper.vm.$nextTick()
      expect(wrapper.vm.hasGeometry).toBe(true)
    }

    // Normalized coordinate space scales polygons and tripwire_line to svgWidth x svgHeight
    await wrapper.setProps({
      isOpen: true,
      imageSrc: '',
      videoSrc: '/api/near_miss/nm_norm.mp4',
      trajectory: { points: [[100, 100], [200, 200]], frameWidth: 800, frameHeight: 400 },
      geometry: {
        coordinate_space: 'normalized',
        detection_roi: [[0.1, 0.2], [0.9, 0.2], [0.9, 0.8]],
        tripwire_line: [[0.25, 0.5], [0.75, 0.5]]
      }
    })
    await wrapper.vm.$nextTick()
    const normOverlay = document.body.querySelector('.overlay-backdrop')!
    ;(normOverlay.querySelector('[data-testid="zones-overlay-toggle"]') as HTMLButtonElement).click()
    await wrapper.vm.$nextTick()
    expect(normOverlay.querySelector('[data-testid="zone-detection-roi"]')?.getAttribute('points')).toBe('80,80 720,80 720,320')
    expect(normOverlay.querySelector('[data-testid="zone-tripwire"]')?.getAttribute('x1')).toBe('200')
    expect(normOverlay.querySelector('[data-testid="zone-tripwire"]')?.getAttribute('y2')).toBe('200')

    // Geometry without tripwire_line evaluates scaledTripwire to null cleanly while Zones overlay is visible
    await wrapper.setProps({ geometry: { coordinate_space: 'pixel', doorway_zone: [[10, 10], [50, 50]] } })
    await wrapper.vm.$nextTick()
    expect(normOverlay.querySelector('[data-testid="zone-tripwire"]')).toBeNull()

    // Cover resetMediaState when closed (isOpen false)
    await wrapper.setProps({ isOpen: false })
    await wrapper.setProps({ videoSrc: '/api/clip/ignored-while-closed.mp4' })
    expect(wrapper.vm.isOpen).toBe(false)
    // Cover handleKeyDown while closed
    wrapper.vm.handleKeyDown(new KeyboardEvent('keydown', { key: 'Escape' }))
  })
})
