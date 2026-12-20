import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import EventTimeline from '../../app/components/EventTimeline.vue'

describe('EventTimeline component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    // Use local time for the system clock to avoid timezone shifts in tests
    vi.setSystemTime(new Date('2026-05-30T14:27:31'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renders empty state when events list is empty', () => {
    const wrapper = mount(EventTimeline, {
      props: {
        events: []
      }
    })

    expect(wrapper.find('[data-testid="timeline-empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="timeline-list"]').exists()).toBe(false)
  })

  it('renders events correctly with icons and badges', () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'ENTER',
        tracker_id: 12,
        confidence: 0.954,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/crop_1.jpg'
      },
      {
        id: 2,
        event_type: 'LEAVE',
        tracker_id: 14,
        confidence: 0.88,
        timestamp: new Date('2026-05-30T03:14:00').toISOString(),
        snapshot_path: null
      },
      {
        id: 3,
        event_type: 'FORCE_RESET',
        tracker_id: null,
        confidence: null,
        timestamp: new Date('2026-05-30T03:15:00').toISOString(),
        snapshot_path: null
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    expect(wrapper.find('[data-testid="timeline-empty-state"]').exists()).toBe(false)
    const items = wrapper.findAll('[data-testid="timeline-item"]')
    expect(items).toHaveLength(3)

    // Verify ENTER
    expect(items[0].classes()).toContain('event-enter')
    expect(items[0].text()).toContain('Occupant Entered')
    expect(items[0].text()).toContain('Tracker ID:#12')
    expect(items[0].text()).toContain('Confidence:95%')
    expect(items[0].find('[data-testid="icon-enter"]').exists()).toBe(true)
    expect(items[0].find('[data-testid="snapshot-thumbnail"]').exists()).toBe(true)
    expect(items[0].find('.event-time').text()).toContain('Today @')

    // Verify LEAVE
    expect(items[1].classes()).toContain('event-leave')
    expect(items[1].text()).toContain('Occupant Left')
    expect(items[1].text()).toContain('Tracker ID:#14')
    expect(items[1].text()).toContain('Confidence:88%')
    expect(items[1].find('[data-testid="icon-leave"]').exists()).toBe(true)
    expect(items[1].find('[data-testid="snapshot-thumbnail"]').exists()).toBe(false)

    // Verify FORCE_RESET
    expect(items[2].classes()).toContain('event-force_reset')
    expect(items[2].text()).toContain('System State Reset')
    expect(items[2].find('[data-testid="icon-reset"]').exists()).toBe(true)
  })

  it('emits view-snapshot with metadata details when thumbnail is clicked', async () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'ENTER',
        tracker_id: 25,
        confidence: 0.99,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/crop_custom.jpg'
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    const thumb = wrapper.find('[data-testid="snapshot-thumbnail"]')
    expect(thumb.exists()).toBe(true)

    await thumb.trigger('click')

    expect(wrapper.emitted('view-snapshot')).toBeTruthy()
    const emittedData = wrapper.emitted('view-snapshot')?.[0]?.[0] as any
    expect(emittedData.imageSrc).toBe('/api/snapshot/crop_custom.jpg')
    expect(emittedData.title).toBe('Occupant Entered')
    expect(emittedData.subtitle).toContain('Confidence: 99%')
    expect(emittedData.subtitle).toContain('Tracker ID: #25')
    expect(emittedData.subtitle).toContain('Today @')
  })

  it('handles unknown event types and invalid/missing timestamps gracefully', () => {
    const toLocaleTimeStringSpy = vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(() => {
      throw new Error('Mock time format failure')
    })

    const mockEvents = [
      {
        id: 1,
        event_type: 'CUSTOM_CROSSING',
        tracker_id: null,
        confidence: null,
        timestamp: 'invalid-date',
        snapshot_path: null
      },
      {
        id: 2,
        event_type: 'ENTER',
        tracker_id: null,
        confidence: null,
        timestamp: '',
        snapshot_path: null
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    const items = wrapper.findAll('[data-testid="timeline-item"]')
    expect(items).toHaveLength(2)

    // Verify unknown title fallback
    expect(items[0].text()).toContain('CUSTOM_CROSSING')
    // Verify invalid date fallback
    expect(items[0].text()).toContain('invalid-date')

    // Verify empty date fallback
    expect(items[1].find('.event-time').text()).toBe('')

    // Test getSnapshotUrl falsy path directly
    expect(wrapper.vm.getSnapshotUrl('')).toBe('')
    expect(wrapper.vm.getSnapshotUrl(null)).toBe('')

    // Test triggerLightbox with missing/null fields to cover falsy branches
    const resetEvent = {
      event_type: 'FORCE_RESET',
      tracker_id: null,
      confidence: null,
      timestamp: new Date('2026-05-30T03:12:00').toISOString(),
      snapshot_path: 'snapshots/reset.jpg'
    }
    wrapper.vm.triggerLightbox(resetEvent)
    wrapper.vm.triggerLightbox({ ...resetEvent, snapshot_path: null })
    expect(wrapper.emitted('view-snapshot')).toBeTruthy()

    toLocaleTimeStringSpy.mockRestore()
  })

  it('renders load-more button and handles click interaction correctly based on limit', async () => {
    const mockEvents = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      event_type: 'ENTER',
      tracker_id: i,
      confidence: 0.9,
      timestamp: new Date('2026-05-30T03:12:00').toISOString(),
      snapshot_path: null
    }))

    // Case 1: events length equal to limit (10) -> Load More button should exist
    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents,
        limit: 10
      }
    })

    const loadMoreBtn = wrapper.find('[data-testid="load-more-btn"]')
    expect(loadMoreBtn.exists()).toBe(true)

    // Trigger click on load-more button and verify event emission
    await loadMoreBtn.trigger('click')
    expect(wrapper.emitted('load-more')).toBeTruthy()

    // Case 2: events length (10) is less than limit (20) -> Load More button should not exist
    await wrapper.setProps({ limit: 20 })
    expect(wrapper.find('[data-testid="load-more-btn"]').exists()).toBe(false)
  })

  it('renders luminance, sharpness, and low-light badge when telemetry is present', () => {
    const mockEvents = [
      {
        id: 10,
        event_type: 'ENTER',
        tracker_id: 88,
        confidence: 0.65,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/crop_night.jpg',
        luminance: 44.5,
        blur_metric: 485.2
      },
      {
        id: 11,
        event_type: 'LEAVE',
        tracker_id: 89,
        confidence: 0.85,
        timestamp: new Date('2026-05-30T03:14:00').toISOString(),
        snapshot_path: null,
        luminance: 105.2,
        blur_metric: 720.0
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    const items = wrapper.findAll('[data-testid="timeline-item"]')
    expect(items).toHaveLength(2)

    // First item has low-light (<50)
    expect(items[0].text()).toContain('Frame Lux:44.5')
    expect(items[0].text()).toContain('Sharpness:485')
    expect(items[0].text()).toContain('🌙 Low-Light')

    // Second item has bright (>50)
    expect(items[1].text()).toContain('Frame Lux:105.2')
    expect(items[1].text()).toContain('Sharpness:720')
    expect(items[1].text()).not.toContain('🌙 Low-Light')
  })

  it('emits videoSrc when snapshot is clicked', async () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'ENTER',
        tracker_id: 25,
        confidence: 0.99,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/enter_id25_20260530_120000.jpg',
        luminance: 48.0,
        roi_luminance: 22.5
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    const thumb = wrapper.find('[data-testid="snapshot-thumbnail"]')
    await thumb.trigger('click')

    const emittedData = wrapper.emitted('view-snapshot')?.[0]?.[0] as any
    expect(emittedData.videoSrc).toBe('/api/clip/enter_id25_20260530_120000.mp4')
    expect(emittedData.subtitle).toContain('Porch Lux: 22.5')
    expect(emittedData.subtitle).toContain('Frame Lux: 48.0')
  })

  it('renders PORCH_VISIT and INFERRED_ENTER badges, filters events, and handles dual luminance', async () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'PORCH_VISIT' as const,
        tracker_id: 4,
        confidence: 0.72,
        timestamp: new Date('2026-05-30T10:00:00').toISOString(),
        luminance: 77.0,
        roi_luminance: 23.0
      },
      {
        id: 2,
        event_type: 'INFERRED_ENTER' as const,
        tracker_id: null,
        confidence: null,
        timestamp: new Date('2026-05-30T09:50:00').toISOString(),
        luminance: 80.0,
        roi_luminance: 65.0
      },
      {
        id: 3,
        event_type: 'ENTER' as const,
        tracker_id: 5,
        confidence: 0.9,
        timestamp: new Date('2026-05-30T09:40:00').toISOString()
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents
      }
    })

    const items = wrapper.findAll('[data-testid="timeline-item"]')
    expect(items).toHaveLength(3)

    // PORCH_VISIT uses roi_luminance (23.0 < 50) for low-light chip even though full frame is 77.0
    expect(items[0].classes()).toContain('event-porch_visit')
    expect(items[0].text()).toContain('Porch Visit')
    expect(items[0].text()).toContain('No occupancy change')
    expect(items[0].text()).toContain('Porch Lux:23.0')
    expect(items[0].text()).toContain('Frame Lux:77.0')
    expect(items[0].text()).toContain('🌙 Low-Light')
    expect(items[0].find('[data-testid="icon-porch-visit"]').exists()).toBe(true)

    // INFERRED_ENTER
    expect(items[1].classes()).toContain('event-inferred_enter')
    expect(items[1].text()).toContain('Inferred Arrival')
    expect(items[1].text()).toContain('Reconciled occupancy')
    expect(items[1].text()).not.toContain('🌙 Low-Light')
    expect(items[1].find('[data-testid="icon-inferred-enter"]').exists()).toBe(true)

    // Filter pills
    await wrapper.find('[data-testid="filter-pill-porch"]').trigger('click')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(1)

    await wrapper.find('[data-testid="filter-pill-occupancy"]').trigger('click')
    // Includes ENTER and INFERRED_ENTER
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(2)

    await wrapper.find('[data-testid="filter-pill-resets"]').trigger('click')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(1)

    // Filtered empty state + Show All reset
    await wrapper.setProps({ events: [mockEvents[2]] })
    expect(wrapper.find('[data-testid="timeline-filtered-empty"]').text()).toContain('No matching events in the 1 loaded.')
    await wrapper.find('[data-testid="filter-reset-btn"]').trigger('click')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(1)
  })

  it('hides Load More button when limit reaches 100', () => {
    const events = Array.from({ length: 100 }, (_, i) => ({
      id: i + 1,
      event_type: 'ENTER' as const,
      timestamp: new Date('2026-05-30T10:00:00').toISOString()
    }))
    const wrapper = mount(EventTimeline, {
      props: { events, limit: 100 }
    })
    expect(wrapper.find('[data-testid="load-more-btn"]').exists()).toBe(false)
  })

  it('renders Near-Misses tab states and emits fetch-near-misses and view-snapshot', async () => {
    const wrapper = mount(EventTimeline, {
      props: {
        events: [],
        nearMissCount: 2,
        nearMissesLoading: true
      }
    })

    expect(wrapper.find('[data-testid="near-miss-badge"]').text()).toBe('2')

    await wrapper.find('[data-testid="tab-near-misses"]').trigger('click')
    expect(wrapper.emitted('fetch-near-misses')).toHaveLength(1)
    expect(wrapper.find('[data-testid="near-miss-loading"]').exists()).toBe(true)

    await wrapper.setProps({ nearMissesLoading: false, nearMissesUnavailable: true })
    expect(wrapper.find('[data-testid="near-miss-unavailable"]').exists()).toBe(true)

    await wrapper.setProps({ nearMissesUnavailable: false, nearMissesError: 'Boom' })
    expect(wrapper.find('[data-testid="near-miss-error"]').text()).toContain('Boom')

    await wrapper.setProps({ nearMissesError: null, nearMisses: [] })
    expect(wrapper.find('[data-testid="near-miss-empty"]').exists()).toBe(true)

    await wrapper.setProps({
      nearMisses: [
        {
          meta_filename: 'nm_1.json',
          clip_filename: 'nm_1.mp4',
          tracker_id: 9,
          frames_seen: 12,
          max_conf: 0.64,
          origin_zone: 1,
          roi_luminance: 30.2,
          timestamp: '20260530_100000_000000',
          trajectory: [[10, 20], [30, 40]],
          first_point: [5, 10],
          last_point: [30, 40],
          frame_width: 852,
          frame_height: 480
        },
        {
          meta_filename: 'nm_2.json',
          tracker_id: null,
          origin_zone: -1
        },
        {
          meta_filename: 'nm_3.json',
          clip_filename: 'nm_3.mp4',
          origin_zone: 0
        },
        {
          meta_filename: 'nm_4.json',
          clip_filename: 'nm_4.mp4',
          trajectory: [[1, 2]]
        }
      ]
    })

    expect(wrapper.find('[data-testid="near-miss-badge"]').text()).toBe('4')
    const cards = wrapper.findAll('[data-testid="near-miss-item"]')
    expect(cards).toHaveLength(4)
    expect(cards[0].text()).toContain('Tracker #9')
    // Default (non-corridor) mode uses dual-zone labels
    expect(cards[0].text()).toContain('Inside (+1)')
    expect(cards[0].text()).toContain('Porch Lux:30.2')
    expect(cards[1].text()).toContain('Tracker #?')
    expect(cards[1].text()).toContain('Outside (-1)')
    expect(cards[2].text()).toContain('Threshold (0)')

    // Switching crossingMode to doorway_corridor switches origin labels
    await wrapper.setProps({ crossingMode: 'doorway_corridor' })
    expect(cards[0].text()).toContain('Doorway (+1)')
    expect(cards[1].text()).toContain('Approach (-1)')
    expect(cards[2].text()).toContain('Threshold (0)')

    // Replay with trajectory
    await cards[0].find('[data-testid="near-miss-replay-btn"]').trigger('click')
    const firstEmit = wrapper.emitted('view-snapshot')?.[0]?.[0] as any
    expect(firstEmit.imageSrc).toBe('')
    expect(firstEmit.videoSrc).toBe('/api/near_miss/nm_1.mp4')
    expect(firstEmit.trajectory.points).toEqual([[10, 20], [30, 40]])

    // Replay without trajectory
    await cards[2].find('[data-testid="near-miss-replay-btn"]').trigger('click')
    const secondEmit = wrapper.emitted('view-snapshot')?.[1]?.[0] as any
    expect(secondEmit.trajectory).toBeNull()
    expect(secondEmit.title).toBe('Near-Miss Track #?')

    // Replay with minimal trajectory (null optional fields)
    await cards[3].find('[data-testid="near-miss-replay-btn"]').trigger('click')
    const thirdEmit = wrapper.emitted('view-snapshot')?.[2]?.[0] as any
    expect(thirdEmit.trajectory).toEqual({
      points: [[1, 2]],
      firstPoint: null,
      lastPoint: null,
      frameWidth: null,
      frameHeight: null
    })

    // Refresh button
    await wrapper.find('[data-testid="near-miss-refresh"]').trigger('click')
    expect(wrapper.emitted('fetch-near-misses')).toHaveLength(2)

    // Switch back to activity tab
    await wrapper.find('[data-testid="tab-activity"]').trigger('click')
    expect(wrapper.find('[data-testid="near-miss-view"]').exists()).toBe(false)
  })
})
