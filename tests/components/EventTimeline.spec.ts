import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import EventTimeline from '../../app/components/EventTimeline.vue'

describe('EventTimeline component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-05-30T14:27:31'))
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renders empty state when events list is empty', () => {
    const wrapper = mount(EventTimeline, {
      props: { events: [] }
    })

    expect(wrapper.find('[data-testid="timeline-empty-state"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="timeline-list"]').exists()).toBe(false)
  })

  it('renders day dividers, current-session badge, transitions, reason, icons, and 0% confidence', () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'ENTER' as const,
        tracker_id: 12,
        confidence: 0,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/crop_1.jpg',
        clip_path: 'clips/clip_1.mp4',
        occupancy_before: 0,
        occupancy_after: 1,
        session_id: 'sess_1'
      },
      {
        id: 2,
        event_type: 'LEAVE' as const,
        tracker_id: 14,
        confidence: 0.88,
        timestamp: new Date('2026-05-30T02:14:00').toISOString(),
        snapshot_path: null,
        session_id: 'sess_1'
      },
      {
        id: 3,
        event_type: 'FORCE_RESET' as const,
        tracker_id: null,
        confidence: null,
        reason: 'Manual adjustment',
        timestamp: new Date('2026-05-29T18:15:00').toISOString(),
        snapshot_path: null,
        session_id: 'sess_0'
      }
    ]

    const wrapper = mount(EventTimeline, {
      props: {
        events: mockEvents,
        currentSessionId: 'sess_1'
      }
    })

    expect(wrapper.findAll('[data-testid="day-divider"]').map(d => d.text())).toEqual(['Today', 'Yesterday'])
    const items = wrapper.findAll('[data-testid="timeline-item"]')
    expect(items).toHaveLength(3)

    expect(items[0].classes()).toContain('event-enter')
    expect(items[0].classes()).toContain('is-current-session')
    expect(items[0].find('[data-testid="occupancy-delta-pill"]').text()).toContain('0 → 1')
    expect(items[0].find('[data-testid="current-session-badge"]').exists()).toBe(true)
    expect(items[0].text()).toContain('Confidence:0%')
    expect(items[0].find('[data-testid="icon-enter"]').exists()).toBe(true)

    expect(items[1].classes()).toContain('event-leave')
    expect(items[1].find('[data-testid="icon-leave"]').exists()).toBe(true)

    expect(items[2].classes()).toContain('event-force_reset')
    expect(items[2].find('[data-testid="event-reason"]').text()).toBe('Manual adjustment')
    expect(items[2].find('[data-testid="icon-reset"]').exists()).toBe(true)
  })

  it('emits view-snapshot with gallery, clip_path, has_clip=false, and fallback .mp4 handling', async () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'ENTER' as const,
        tracker_id: 25,
        confidence: 0.99,
        timestamp: new Date('2026-05-30T03:12:00').toISOString(),
        snapshot_path: 'snapshots/crop_1.jpg',
        clip_path: 'diagnostics/clips/custom_1.mp4',
        luminance: 48.0,
        roi_luminance: 22.5,
        trajectory: [[1, 2], [3, 4]]
      },
      {
        id: 2,
        event_type: 'LEAVE' as const,
        tracker_id: 26,
        confidence: 0.85,
        timestamp: new Date('2026-05-30T03:10:00').toISOString(),
        snapshot_path: 'snapshots/crop_2.jpg',
        has_clip: false
      },
      {
        id: 3,
        event_type: 'ENTER' as const,
        tracker_id: null,
        confidence: null,
        timestamp: new Date('2026-05-30T03:05:00').toISOString(),
        snapshot_path: 'snapshots/crop_3.jpg'
      }
    ]

    const wrapper = mount(EventTimeline, { props: { events: mockEvents } })
    const thumbs = wrapper.findAll('[data-testid="snapshot-thumbnail"]')

    await thumbs[0].trigger('click')
    const emit0 = wrapper.emitted('view-snapshot')![0]!
    expect((emit0[0] as any).imageSrc).toBe('/api/snapshot/crop_1.jpg')
    expect((emit0[0] as any).videoSrc).toBe('/api/clip/custom_1.mp4')
    expect((emit0[0] as any).trajectory.points).toEqual([[1, 2], [3, 4]])
    expect(emit0[1]).toHaveLength(3)
    expect(emit0[2]).toBe(0)

    await thumbs[1].trigger('click')
    expect((wrapper.emitted('view-snapshot')![1]![0] as any).videoSrc).toBe('')

    await thumbs[2].trigger('click')
    expect((wrapper.emitted('view-snapshot')![2]![0] as any).videoSrc).toBe('/api/clip/crop_3.mp4')
  })

  it('handles unknown event types, empty timestamps, and helper branches gracefully', () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'CUSTOM_CROSSING' as any,
        tracker_id: null,
        confidence: null,
        timestamp: 'invalid-date',
        snapshot_path: null
      },
      {
        id: 2,
        event_type: 'ENTER' as const,
        tracker_id: null,
        confidence: null,
        timestamp: '',
        snapshot_path: null
      }
    ]

    const wrapper = mount(EventTimeline, { props: { events: mockEvents } })
    expect(wrapper.text()).toContain('CUSTOM_CROSSING')
    expect(wrapper.text()).toContain('invalid-date')
    expect(wrapper.vm.getSnapshotUrl('')).toBe('')
    expect(wrapper.vm.getSnapshotUrl(null)).toBe('')
    wrapper.vm.triggerLightbox(mockEvents[0])
    expect(wrapper.emitted('view-snapshot')?.[0]?.[1]).toBeUndefined()
  })

  it('renders filter pill counts, low-light toggle, emits filter-change, and resets filters', async () => {
    const mockEvents = [
      {
        id: 1,
        event_type: 'PORCH_VISIT' as const,
        tracker_id: 4,
        confidence: 0.72,
        timestamp: new Date('2026-05-30T10:00:00').toISOString(),
        luminance: 77.0,
        roi_luminance: 23.0,
        blur_metric: 485.2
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

    const wrapper = mount(EventTimeline, { props: { events: mockEvents } })
    expect(wrapper.find('[data-testid="filter-pill-all"]').text()).toContain('(3)')
    expect(wrapper.find('[data-testid="filter-pill-porch"]').text()).toContain('(1)')
    expect(wrapper.find('[data-testid="low-light-badge"]').text()).toContain('Low-Light')
    expect(wrapper.find('[data-testid="icon-porch-visit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="icon-inferred-enter"]').exists()).toBe(true)

    await wrapper.find('[data-testid="filter-pill-occupancy"]').trigger('click')
    expect(wrapper.emitted('filter-change')?.[0]).toEqual(['occupancy', false])
    // Counts hidden when filtered so inactive pills do not show misleading (0)
    expect(wrapper.find('[data-testid="filter-pill-porch"]').text()).toBe('Porch Visits')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(2)

    await wrapper.find('[data-testid="filter-low-light"]').trigger('click')
    expect(wrapper.emitted('filter-change')?.[1]).toEqual(['occupancy', true])
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(0)

    await wrapper.find('[data-testid="filter-pill-all"]').trigger('click')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(1)

    await wrapper.find('[data-testid="filter-pill-resets"]').trigger('click')
    expect(wrapper.find('[data-testid="timeline-filtered-empty"]').exists()).toBe(true)
    await wrapper.find('[data-testid="filter-reset-btn"]').trigger('click')
    expect(wrapper.findAll('[data-testid="timeline-item"]')).toHaveLength(3)
  })

  it('shows Load More button based on totalCount/limit and hides at 100', async () => {
    const mockEvents = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      event_type: 'ENTER' as const,
      timestamp: new Date('2026-05-30T10:00:00').toISOString()
    }))
    const wrapper = mount(EventTimeline, { props: { events: mockEvents, limit: 10, totalCount: 25 } })
    await wrapper.find('[data-testid="load-more-btn"]').trigger('click')
    expect(wrapper.emitted('load-more')).toBeTruthy()

    await wrapper.setProps({ limit: 20, totalCount: 10 })
    expect(wrapper.find('[data-testid="load-more-btn"]').exists()).toBe(false)

    // Empty props render defaults and cover null branches in triggerNearMissLightbox / triggerLightbox
    wrapper.vm.triggerLightbox({
      id: 99,
      event_type: 'ENTER',
      timestamp: '',
      snapshot_path: 'snapshots/x.jpg',
      tracker_id: null,
      confidence: null,
      roi_luminance: null,
      luminance: null
    })
    wrapper.vm.triggerNearMissLightbox({ meta_filename: 'nm_empty.json', clip_filename: 'nm_empty.mp4' })
    expect(wrapper.emitted('view-snapshot')).toBeTruthy()
    expect(wrapper.find('[data-testid="day-divider"]').exists()).toBe(true)

    await wrapper.setProps({ limit: 100, totalCount: 150 })
    expect(wrapper.find('[data-testid="load-more-btn"]').exists()).toBe(false)
  })

  it('renders Near-Misses tab with thumbnails, sparklines, rejection reasons, triage labels, delete, and pagination', async () => {
    const wrapper = mount(EventTimeline, {
      props: {
        events: [],
        nearMissCount: 2,
        nearMissesLoading: true
      }
    })

    expect(wrapper.find('[data-testid="near-miss-badge"]').text()).toBe('2')
    await wrapper.find('[data-testid="tab-near-misses"]').trigger('click')
    expect(wrapper.emitted('fetch-near-misses')?.[0]).toEqual([false])
    expect(wrapper.find('[data-testid="near-miss-loading"]').exists()).toBe(true)

    await wrapper.setProps({ nearMissesLoading: false, nearMissesUnavailable: true })
    expect(wrapper.find('[data-testid="near-miss-unavailable"]').exists()).toBe(true)

    await wrapper.setProps({ nearMissesUnavailable: false, nearMissesError: 'Boom' })
    expect(wrapper.find('[data-testid="near-miss-error"]').text()).toContain('Boom')

    await wrapper.setProps({ nearMissesError: null, nearMisses: [] })
    expect(wrapper.find('[data-testid="near-miss-empty"]').exists()).toBe(true)

    await wrapper.setProps({
      nearMissCount: 25,
      nearMissesTotalCount: 25,
      crossingMode: 'doorway_corridor',
      nearMisses: [
        {
          meta_filename: 'nm_1.json',
          clip_filename: 'nm 1#clip.mp4',
          thumbnail_filename: 'nm 1#thumb.jpg',
          rejection_reason: 'never_reached_doorway',
          label: 'true_enter',
          tracker_id: 9,
          frames_seen: 12,
          max_conf: 0.64,
          origin_zone: -1,
          last_side: 0,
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
          clip_filename: 'nm_2.mp4',
          origin_zone: 1,
          label: 'custom_label' as any,
          trajectory: [[1, 2], [5, 6]]
        },
        {
          meta_filename: 'nm_3.json',
          origin_zone: 0
        },
        {
          meta_filename: 'nm_4.json',
          origin_zone: null
        }
      ]
    })

    // Badge preserves totalCount (> loaded length)
    expect(wrapper.find('[data-testid="near-miss-badge"]').text()).toBe('25')
    const cards = wrapper.findAll('[data-testid="near-miss-item"]')
    expect(cards[0].find('[data-testid="near-miss-thumb"]').attributes('src')).toBe('/api/near_miss/thumb/nm%201%23thumb.jpg')
    expect(cards[0].find('[data-testid="near-miss-rejection"]').text()).toContain('never reached doorway')
    expect(cards[0].find('[data-testid="near-miss-label-badge"]').text()).toBe('True Enter')
    expect(cards[0].text()).toContain('Approach (-1) → Threshold (0)')
    expect(cards[1].find('[data-testid="near-miss-sparkline"]').exists()).toBe(true)
    expect(cards[1].find('[data-testid="near-miss-label-badge"]').text()).toBe('custom_label')

    // Non-corridor labels
    await wrapper.setProps({ crossingMode: 'dual_zone' })
    expect(cards[0].text()).toContain('Outside (-1) → Threshold (0)')
    expect(cards[1].text()).toContain('Inside (+1)')

    // Triage label & delete & replay & load more
    await cards[0].find('[data-testid="nm-label-porch_visit"]').trigger('click')
    expect(wrapper.emitted('label-near-miss')?.[0]).toEqual(['nm_1.json', 'porch_visit'])

    await cards[0].find('[data-testid="near-miss-delete-btn"]').trigger('click')
    expect(wrapper.emitted('delete-near-miss')?.[0]).toEqual(['nm_1.json'])

    await cards[0].find('[data-testid="near-miss-replay-btn"]').trigger('click')
    expect((wrapper.emitted('view-snapshot')?.[0]?.[0] as any).videoSrc).toBe('/api/near_miss/nm%201%23clip.mp4')

    await wrapper.find('[data-testid="load-more-near-misses-btn"]').trigger('click')
    expect(wrapper.emitted('fetch-near-misses')?.[1]).toEqual([true])

    await wrapper.setProps({ nearMissesTotalCount: 4 })
    expect(wrapper.find('[data-testid="load-more-near-misses-btn"]').exists()).toBe(false)

    await wrapper.find('[data-testid="near-miss-refresh"]').trigger('click')
    expect(wrapper.emitted('fetch-near-misses')?.[2]).toEqual([false])

    await wrapper.find('[data-testid="tab-activity"]').trigger('click')
    expect(wrapper.find('[data-testid="near-miss-view"]').exists()).toBe(false)
  })

  it('covers load-more fallback visibility when totalCount is 0 and event length equals limit', () => {
    const mockEvents = Array.from({ length: 10 }, (_, i) => ({
      id: i + 1,
      event_type: 'ENTER' as const,
      timestamp: new Date('2026-05-30T10:00:00').toISOString()
    }))
    const wrapper = mount(EventTimeline, { props: { events: mockEvents, limit: 10, totalCount: 0 } })
    expect(wrapper.find('[data-testid="load-more-btn"]').exists()).toBe(true)
    // Cover non-adjacent same-day divider vs new day divider and null near-miss list
    expect(wrapper.findAll('[data-testid="day-divider"]')).toHaveLength(1)
  })

  it('covers empty events with active filter bar and non-low-light event', async () => {
    const wrapper = mount(EventTimeline, {
      props: {
        events: [{ id: 1, event_type: 'ENTER', timestamp: '' }],
        nearMisses: []
      }
    })
    await wrapper.find('[data-testid="filter-pill-porch"]').trigger('click')
    expect(wrapper.find('[data-testid="timeline-filtered-empty"]').exists()).toBe(true)
    await wrapper.setProps({ events: [] })
    expect(wrapper.find('[data-testid="event-filter-bar"]').exists()).toBe(true)
  })
})
