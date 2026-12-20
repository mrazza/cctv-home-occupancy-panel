import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import ActivityPulseCard from '../../app/components/ActivityPulseCard.vue'

describe('ActivityPulseCard component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
    vi.setSystemTime(new Date('2026-12-19T18:00:00'))
  })

  afterEach(() => {
    vi.useRealTimers()
  })

  it('renders client-side fallback counts and 24h event marker strip when stats are null', () => {
    const wrapper = mount(ActivityPulseCard, {
      props: {
        nowMs: new Date('2026-12-19T18:00:00').getTime(),
        events: [
          { id: 1, event_type: 'ENTER', timestamp: new Date('2026-12-19T08:30:00').toISOString() },
          { id: 2, event_type: 'LEAVE', timestamp: new Date('2026-12-19T12:00:00').toISOString() },
          { id: 3, event_type: 'PORCH_VISIT', timestamp: new Date('2026-12-19T14:15:00').toISOString() },
          { id: 4, event_type: 'FORCE_RESET', timestamp: new Date('2026-12-19T15:00:00').toISOString() },
          { id: 5, event_type: 'INFERRED_ENTER', timestamp: new Date('2026-12-19T16:00:00').toISOString() },
          { id: 6, event_type: 'ENTER', timestamp: new Date('2026-12-18T10:00:00').toISOString() },
          { id: 7, event_type: 'ENTER', timestamp: 'bad-timestamp' },
          { id: 8, event_type: 'OTHER' as any, timestamp: new Date('2026-12-19T17:00:00').toISOString() }
        ]
      }
    })

    expect(wrapper.find('[data-testid="pulse-fallback-badge"]').text()).toBe('Today')
    expect(wrapper.find('[data-testid="kpi-enter"]').text()).toContain('1')
    expect(wrapper.find('[data-testid="kpi-leave"]').text()).toContain('1')
    expect(wrapper.find('[data-testid="kpi-porch"]').text()).toContain('1')
    expect(wrapper.find('[data-testid="kpi-resets"]').text()).toContain('2')
    expect(wrapper.findAll('[data-testid="pulse-marker"]')).toHaveLength(6)
  })

  it('renders server stats KPIs, occupied percentage, segments, and emits window switch', async () => {
    const wrapper = mount(ActivityPulseCard, {
      props: {
        statsWindow: '24h',
        events: [],
        stats: {
          window: '24h',
          generated_at: '2026-12-19T18:00:00Z',
          counts: {
            enter: 5,
            leave: 4,
            porch_visit: 3,
            inferred_enter: 1,
            force_reset: 2,
            near_miss: 1
          },
          occupancy_summary: {
            occupied_seconds: 750,
            vacant_seconds: 250,
            peak_occupancy: 3
          },
          segments: [
            {
              start: '2026-12-19T00:00:00Z',
              end: '2026-12-19T12:00:00Z',
              occupancy: 2,
              is_someone_home: true
            },
            {
              start: '2026-12-19T12:00:00Z',
              end: '2026-12-19T18:00:00Z',
              occupancy: 0,
              is_someone_home: false
            }
          ],
          hourly_buckets: []
        }
      }
    })

    expect(wrapper.find('[data-testid="occupied-pct-pill"]').text()).toBe('Occupied 75%')
    expect(wrapper.find('[data-testid="kpi-enter"]').text()).toContain('5')
    expect(wrapper.find('[data-testid="kpi-resets"]').text()).toContain('3')
    expect(wrapper.findAll('[data-testid="pulse-segment"]')).toHaveLength(2)

    await wrapper.find('[data-testid="window-7d-btn"]').trigger('click')
    expect(wrapper.emitted('change-window')?.[0]).toEqual(['7d'])

    await wrapper.find('[data-testid="window-24h-btn"]').trigger('click')
    expect(wrapper.emitted('change-window')?.[1]).toEqual(['24h'])

    await wrapper.setProps({
      statsWindow: '7d',
      stats: {
        window: '7d',
        generated_at: '2026-12-19T18:00:00Z',
        counts: { enter: 0, leave: 0, porch_visit: 0, inferred_enter: 0, force_reset: 0, near_miss: 0 },
        occupancy_summary: { occupied_seconds: 0, vacant_seconds: 0, peak_occupancy: 0 },
        segments: [{ start: 'bad', end: 'bad', occupancy: 0, is_someone_home: false }],
        hourly_buckets: []
      }
    })
    expect(wrapper.find('[data-testid="occupied-pct-pill"]').exists()).toBe(false)
    expect(wrapper.text()).toContain('7d ago')

    await wrapper.setProps({
      stats: {
        window: '7d',
        generated_at: '2026-12-19T18:00:00Z',
        counts: { enter: 0, leave: 0, porch_visit: 0, inferred_enter: 0, force_reset: 0, near_miss: 0 },
        occupancy_summary: null as any,
        segments: [],
        hourly_buckets: []
      }
    })
    expect(wrapper.find('[data-testid="occupied-pct-pill"]').exists()).toBe(false)
  })
})
