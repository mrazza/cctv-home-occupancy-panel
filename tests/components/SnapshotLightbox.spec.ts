import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import SnapshotLightbox from '../../app/components/SnapshotLightbox.vue'

describe('SnapshotLightbox component', () => {
  beforeEach(() => {
    document.body.innerHTML = ''
  })

  afterEach(() => {
    document.body.innerHTML = ''
  })

  it('renders nothing when isOpen is false', () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '/api/snapshot/test.jpg'
      }
    })
    
    expect(document.body.querySelector('.overlay-backdrop')).toBeNull()
  })

  it('renders nothing when imageSrc is empty', () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: ''
      }
    })
    
    expect(document.body.querySelector('.overlay-backdrop')).toBeNull()
  })

  it('renders inside Teleport when open with correct properties', () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg',
        title: 'Occupant Crossing',
        subtitle: '2026-05-30 | Confidence: 95%'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop')
    expect(overlay).not.toBeNull()

    const img = overlay?.querySelector('.lightbox-image') as HTMLImageElement
    expect(img).not.toBeNull()
    expect(img.src).toContain('/api/snapshot/test.jpg')

    const titleEl = overlay?.querySelector('.lightbox-title')
    expect(titleEl?.textContent).toBe('Occupant Crossing')

    const subtitleEl = overlay?.querySelector('.lightbox-subtitle')
    expect(subtitleEl?.textContent).toBe('2026-05-30 | Confidence: 95%')
  })

  it('renders default title when none is specified', () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop')
    const titleEl = overlay?.querySelector('.lightbox-title')
    expect(titleEl?.textContent).toBe('Snapshot Details')
  })

  it('emits close event when close button is clicked', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg'
      }
    })

    const closeBtn = document.body.querySelector('.overlay-close-btn') as HTMLButtonElement
    expect(closeBtn).not.toBeNull()

    // Dispatch click event on the native element because it's teleported outside wrapper root
    closeBtn.click()

    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('emits close event when backdrop is clicked', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop') as HTMLDivElement
    expect(overlay).not.toBeNull()

    // Trigger click on backdrop
    const event = new MouseEvent('click', { bubbles: true })
    overlay.dispatchEvent(event)

    expect(wrapper.emitted('close')).toBeTruthy()
  })

  it('renders video tab and switches between snapshot and video when videoSrc is provided', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg',
        videoSrc: '/api/clip/test.mp4',
        title: 'Occupant Crossing',
        subtitle: '2026-05-30 | Confidence: 95%'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop')
    expect(overlay).not.toBeNull()

    // Tabs should be visible
    const tabsBar = overlay?.querySelector('[data-testid="lightbox-media-tabs"]')
    expect(tabsBar).not.toBeNull()

    const videoTab = overlay?.querySelector('[data-testid="tab-video"]') as HTMLButtonElement
    expect(videoTab).not.toBeNull()

    // Initially on snapshot tab
    expect(overlay?.querySelector('.lightbox-image')).not.toBeNull()
    expect(overlay?.querySelector('.lightbox-video')).toBeNull()

    // Switch to video tab
    videoTab.click()
    await wrapper.vm.$nextTick()

    const videoEl = overlay?.querySelector('[data-testid="lightbox-video"]') as HTMLVideoElement
    expect(videoEl).not.toBeNull()
    expect(videoEl.src).toContain('/api/clip/test.mp4')

    // Switch back to snapshot tab
    const snapshotTab = overlay?.querySelector('[data-testid="tab-snapshot"]') as HTMLButtonElement
    snapshotTab.click()
    await wrapper.vm.$nextTick()
    expect(overlay?.querySelector('.lightbox-image')).not.toBeNull()
  })

  it('falls back to snapshot tab if video encounters an error', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg',
        videoSrc: '/api/clip/missing.mp4'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop')
    const videoTab = overlay?.querySelector('[data-testid="tab-video"]') as HTMLButtonElement
    videoTab.click()
    await wrapper.vm.$nextTick()

    // Trigger video error
    wrapper.vm.handleVideoError()
    await wrapper.vm.$nextTick()

    expect(wrapper.vm.activeTab).toBe('snapshot')
    expect(wrapper.vm.videoError).toBe(true)
    const errorBadge = overlay?.querySelector('[data-testid="video-error-badge"]')
    expect(errorBadge).not.toBeNull()
    expect(errorBadge?.textContent).toContain('Video replay unavailable for this event')
  })

  it('displays actual video duration in tab label when loadedmetadata fires', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: true,
        imageSrc: '/api/snapshot/test.jpg',
        videoSrc: '/api/clip/test.mp4'
      }
    })

    const overlay = document.body.querySelector('.overlay-backdrop')
    const videoTab = overlay?.querySelector('[data-testid="tab-video"]') as HTMLButtonElement
    expect(videoTab.textContent?.trim()).toBe('Video Replay')

    videoTab.click()
    await wrapper.vm.$nextTick()

    wrapper.vm.handleVideoMetadata({
      target: { duration: 7.52, videoWidth: 852, videoHeight: 480 }
    } as any)
    await wrapper.vm.$nextTick()

    expect(videoTab.textContent?.trim()).toBe('Video Replay (7.5s)')
  })

  it('supports video-only mode and toggles SVG trajectory overlay', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '',
        videoSrc: '/api/near_miss/nm_1.mp4',
        title: 'Near-Miss Track #7',
        trajectory: {
          points: [[100, 120], [150, 160], [200, 180]],
          firstPoint: [60, 80],
          lastPoint: null,
          frameWidth: 852,
          frameHeight: 480
        }
      }
    })

    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop')
    expect(overlay).not.toBeNull()
    expect(overlay?.querySelector('[data-testid="lightbox-media-tabs"]')).toBeNull()
    expect(overlay?.querySelector('[data-testid="lightbox-video"]')).not.toBeNull()

    const svg = overlay?.querySelector('[data-testid="trajectory-svg"]')
    expect(svg).not.toBeNull()
    expect(svg?.getAttribute('viewBox')).toBe('0 0 852 480')
    expect(overlay?.querySelector('[data-testid="trajectory-connector"]')).not.toBeNull()
    expect(overlay?.querySelector('[data-testid="trajectory-start"]')).not.toBeNull()
    expect(overlay?.querySelector('[data-testid="trajectory-polyline"]')?.getAttribute('points')).toBe('100,120 150,160 200,180')
    expect(overlay?.querySelector('[data-testid="trajectory-end"]')?.getAttribute('cx')).toBe('200')

    // Toggle trajectory off
    const toggleBtn = overlay?.querySelector('[data-testid="trajectory-toggle"]') as HTMLButtonElement
    toggleBtn.click()
    await wrapper.vm.$nextTick()
    expect(overlay?.querySelector('[data-testid="trajectory-svg"]')).toBeNull()

    // Error on video-only stays on video tab with visible badge and hides trajectory overlay/toggle
    wrapper.vm.handleVideoError()
    await wrapper.vm.$nextTick()
    expect(wrapper.vm.activeTab).toBe('video')
    expect(overlay?.querySelector('[data-testid="video-error-badge"]')).not.toBeNull()
    expect(overlay?.querySelector('[data-testid="trajectory-svg"]')).toBeNull()
    expect(overlay?.querySelector('[data-testid="trajectory-toggle"]')).toBeNull()
  })

  it('falls back to video element dimensions for trajectory SVG without firstPoint', async () => {
    const wrapper = mount(SnapshotLightbox, {
      props: {
        isOpen: false,
        imageSrc: '',
        videoSrc: '/api/near_miss/nm_2.mp4',
        trajectory: {
          points: [[10, 20], [30, 40]],
          lastPoint: [35, 45],
          frameWidth: null,
          frameHeight: null
        }
      }
    })

    await wrapper.setProps({ isOpen: true })
    await wrapper.vm.$nextTick()

    const overlay = document.body.querySelector('.overlay-backdrop')
    expect(overlay?.querySelector('[data-testid="trajectory-svg"]')).toBeNull()

    wrapper.vm.handleVideoMetadata({
      target: { duration: Infinity, videoWidth: 0, videoHeight: 0 }
    } as any)
    wrapper.vm.handleVideoMetadata({
      target: { duration: Infinity, videoWidth: 640, videoHeight: 360 }
    } as any)
    await wrapper.vm.$nextTick()

    const svg = overlay?.querySelector('[data-testid="trajectory-svg"]')
    expect(svg?.getAttribute('viewBox')).toBe('0 0 640 360')
    expect(overlay?.querySelector('[data-testid="trajectory-start"]')).toBeNull()
    expect(overlay?.querySelector('[data-testid="trajectory-end"]')?.getAttribute('cx')).toBe('35')

    // Close and re-open with snapshot image to exercise both watch branches
    await wrapper.setProps({ isOpen: false })
    await wrapper.setProps({ isOpen: true, imageSrc: '/api/snapshot/ok.jpg' })
    expect(wrapper.vm.activeTab).toBe('snapshot')
  })
})
