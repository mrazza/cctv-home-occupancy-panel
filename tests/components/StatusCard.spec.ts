import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { mount } from '@vue/test-utils'
import StatusCard from '../../app/components/StatusCard.vue'

describe('StatusCard component', () => {
  beforeEach(() => {
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.restoreAllMocks()
    vi.useRealTimers()
  })

  it('renders correct home status metrics (occupied)', () => {
    const wrapper = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: true,
          current_occupancy: 3,
          system_state: 'ACTIVE',
          last_updated: '2026-05-30T03:12:44Z',
          last_processed_frame: '2026-05-30T03:13:00Z'
        }
      }
    })

    const statusBadge = wrapper.find('[data-testid="home-status-badge"]')
    expect(statusBadge.text()).toContain('OCCUPIED')
    expect(statusBadge.classes()).toContain('status-occupied')

    const countDisplay = wrapper.find('[data-testid="occupants-count"]')
    expect(countDisplay.text()).toBe('3')

    const systemStateBadge = wrapper.find('[data-testid="system-state-badge"]')
    expect(systemStateBadge.text()).toContain('ACTIVE')
    expect(systemStateBadge.classes()).toContain('state-active')
  })

  it('renders correct home status metrics (vacant & offline)', () => {
    const wrapper = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'OFFLINE',
          last_updated: '',
          last_processed_frame: ''
        }
      }
    })

    const statusBadge = wrapper.find('[data-testid="home-status-badge"]')
    expect(statusBadge.text()).toContain('VACANT')
    expect(statusBadge.classes()).toContain('status-vacant')

    const countDisplay = wrapper.find('[data-testid="occupants-count"]')
    expect(countDisplay.text()).toBe('0')

    const systemStateBadge = wrapper.find('[data-testid="system-state-badge"]')
    expect(systemStateBadge.text()).toContain('OFFLINE')
    expect(systemStateBadge.classes()).toContain('state-offline')
  })

  it('renders original string when formatTimestamp encounters an invalid date', () => {
    const toLocaleTimeStringSpy = vi.spyOn(Date.prototype, 'toLocaleTimeString').mockImplementation(() => {
      throw new Error('Mock time format failure')
    })

    const wrapper = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: 'malformed-date-string-123',
          last_processed_frame: 'malformed-date-string-456'
        }
      }
    })

    const text = wrapper.text()
    expect(text).toContain('malformed-date-string-123')
    expect(text).toContain('malformed-date-string-456')

    toLocaleTimeStringSpy.mockRestore()
  })

  it('renders telemetry strip with full metrics and model basename', () => {
    const now = new Date('2026-12-19T18:30:00Z').getTime()
    const wrapper = mount(StatusCard, {
      props: {
        nowMs: now,
        status: {
          is_someone_home: true,
          current_occupancy: 1,
          system_state: 'IDLE',
          last_updated: '2026-12-19T18:00:00Z',
          last_processed_frame: '2026-12-19T18:29:55Z',
          state_changed_at: '2026-12-19T18:20:00Z',
          effective_fps: 9.84,
          active_tracks: 2,
          roi_luminance: 23.4,
          full_luminance: 77.2,
          model_name: '/models/yolo11n.pt',
          near_miss_count: 3,
          trigger_mode: 'continuous'
        }
      }
    })

    expect(wrapper.find('[data-testid="state-duration"]').text()).toBe('10m 0s')
    expect(wrapper.find('[data-testid="telemetry-fps"]').text()).toContain('9.8')
    expect(wrapper.find('[data-testid="telemetry-tracks"]').text()).toContain('2')
    expect(wrapper.find('[data-testid="telemetry-lux"]').text()).toContain('23 / 77')
    const modelEl = wrapper.find('[data-testid="telemetry-model"]')
    expect(modelEl.text()).toContain('yolo11n.pt')
    expect(modelEl.attributes('title')).toBe('/models/yolo11n.pt')
    expect(wrapper.find('[data-testid="telemetry-near-misses"]').text()).toContain('3')
    expect(wrapper.find('[data-testid="stale-stream-warning"]').exists()).toBe(false)
    expect(wrapper.find('[data-testid="stuck-active-warning"]').exists()).toBe(false)
  })

  it('handles single luminance values and hides telemetry strip when offline', () => {
    const roiOnly = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: '',
          last_processed_frame: '',
          roi_luminance: 32.1
        }
      }
    })
    expect(roiOnly.find('[data-testid="telemetry-lux"]').text()).toContain('32 / —')
    expect(roiOnly.find('[data-testid="telemetry-model"]').exists()).toBe(false)

    const fullOnly = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: '',
          last_processed_frame: '',
          full_luminance: 88.9
        }
      }
    })
    expect(fullOnly.find('[data-testid="telemetry-lux"]').text()).toContain('— / 89')

    const noLux = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: '',
          last_processed_frame: '',
          effective_fps: 10
        }
      }
    })
    expect(noLux.find('[data-testid="telemetry-strip"]').exists()).toBe(true)
    expect(noLux.find('[data-testid="telemetry-lux"]').exists()).toBe(false)

    const offline = mount(StatusCard, {
      props: {
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'OFFLINE',
          last_updated: '',
          last_processed_frame: '',
          effective_fps: 10,
          state_changed_at: '2026-12-19T18:00:00Z'
        }
      }
    })
    expect(offline.find('[data-testid="telemetry-strip"]').exists()).toBe(false)
    expect(offline.find('[data-testid="state-duration"]').exists()).toBe(false)
  })

  it('shows stale-stream warning in continuous mode and suppresses it when event mode is IDLE', () => {
    const now = new Date('2026-12-19T18:30:00Z').getTime()
    const staleContinuous = mount(StatusCard, {
      props: {
        nowMs: now,
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: '',
          last_processed_frame: '2026-12-19T18:29:15Z',
          trigger_mode: 'continuous'
        }
      }
    })
    expect(staleContinuous.find('[data-testid="stale-stream-warning"]').text()).toContain('Stream frame stale (45s ago)')

    const idleEventMode = mount(StatusCard, {
      props: {
        nowMs: now,
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'IDLE',
          last_updated: '',
          last_processed_frame: '2026-12-19T18:29:15Z',
          trigger_mode: 'event'
        }
      }
    })
    expect(idleEventMode.find('[data-testid="stale-stream-warning"]').exists()).toBe(false)

    const invalidFrame = mount(StatusCard, {
      props: {
        nowMs: now,
        status: {
          is_someone_home: false,
          current_occupancy: 0,
          system_state: 'ACTIVE',
          last_updated: '',
          last_processed_frame: 'bad-timestamp',
          state_changed_at: 'bad-timestamp'
        }
      }
    })
    expect(invalidFrame.find('[data-testid="stale-stream-warning"]').exists()).toBe(false)
    expect(invalidFrame.find('[data-testid="stuck-active-warning"]').exists()).toBe(false)
  })

  it('shows stuck-ACTIVE warning when ACTIVE persists past 5 minutes', () => {
    const now = new Date('2026-12-19T18:30:00Z').getTime()
    const wrapper = mount(StatusCard, {
      props: {
        nowMs: now,
        status: {
          is_someone_home: true,
          current_occupancy: 1,
          system_state: 'ACTIVE',
          last_updated: '',
          last_processed_frame: '2026-12-19T18:29:59Z',
          state_changed_at: '2026-12-19T18:24:00Z'
        }
      }
    })
    expect(wrapper.find('[data-testid="stuck-active-warning"]').text()).toContain('ACTIVE continuously for 6m 0s')
  })

  it('emits quick-adjust events and renders pipeline chips and active orbit ring', async () => {
    const wrapper = mount(StatusCard, {
      props: {
        isOffline: false,
        status: {
          is_someone_home: true,
          current_occupancy: 2,
          system_state: 'ACTIVE',
          last_updated: '',
          last_processed_frame: '',
          crossing_mode: 'doorway_corridor',
          trigger_mode: 'continuous',
          tracker_point: 'bottom_center',
          active_tracks: 1
        }
      }
    })

    expect(wrapper.find('[data-testid="ring-orbit"]').exists()).toBe(true)
    expect(wrapper.find('[data-testid="pipeline-chips"]').text()).toContain('Corridor')
    expect(wrapper.find('[data-testid="pipeline-chips"]').text()).toContain('continuous')
    expect(wrapper.find('[data-testid="pipeline-chips"]').text()).toContain('bottom_center')
    expect(wrapper.find('[data-testid="telemetry-tracks"]').classes()).toContain('highlighted')

    await wrapper.find('[data-testid="quick-inc-btn"]').trigger('click')
    await wrapper.find('[data-testid="quick-dec-btn"]').trigger('click')
    expect(wrapper.emitted('quick-adjust')).toEqual([[1], [-1]])

    await wrapper.setProps({
      isOffline: true,
      status: {
        is_someone_home: false,
        current_occupancy: 0,
        system_state: 'OFFLINE',
        last_updated: '',
        last_processed_frame: '',
        crossing_mode: 'dual_zone'
      }
    })
    expect(wrapper.find('[data-testid="pipeline-chips"]').text()).toContain('Dual-Zone')
    expect(wrapper.find('[data-testid="quick-inc-btn"]').attributes()).toHaveProperty('disabled')
    expect(wrapper.find('[data-testid="quick-dec-btn"]').attributes()).toHaveProperty('disabled')

    await wrapper.setProps({
      status: {
        is_someone_home: true,
        current_occupancy: 1,
        system_state: 'IDLE',
        last_updated: '',
        last_processed_frame: '',
        crossing_mode: 'custom_mode'
      }
    })
    expect(wrapper.find('[data-testid="pipeline-chips"]').text()).toContain('custom_mode')
  })
})
