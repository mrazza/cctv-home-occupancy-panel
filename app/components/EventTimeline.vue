<template>
  <div class="glass-card timeline-card">
    <div class="timeline-header-bar">
      <div class="section-tabs" role="tablist">
        <button
          type="button"
          role="tab"
          :aria-selected="activeView === 'activity'"
          :class="['section-tab-btn', { active: activeView === 'activity' }]"
          @click="activeView = 'activity'"
          data-testid="tab-activity"
        >
          Recent Activity
        </button>
        <button
          type="button"
          role="tab"
          :aria-selected="activeView === 'near-misses'"
          :class="['section-tab-btn', { active: activeView === 'near-misses' }]"
          @click="openNearMissesTab"
          data-testid="tab-near-misses"
        >
          Near-Misses
          <span v-if="nearMissBadgeCount > 0" class="tab-count-badge" data-testid="near-miss-badge">
            {{ nearMissBadgeCount }}
          </span>
        </button>
      </div>
    </div>

    <!-- Recent Activity View -->
    <template v-if="activeView === 'activity'">
      <div v-if="events.length > 0 || activeFilter !== 'all' || lowLightOnly" class="filter-bar" data-testid="event-filter-bar">
        <button
          v-for="pill in filterPills"
          :key="pill.id"
          type="button"
          :class="['filter-pill', { active: activeFilter === pill.id }]"
          @click="selectFilter(pill.id)"
          :data-testid="`filter-pill-${pill.id}`"
        >
          {{ pill.label }}<template v-if="isUnfiltered"> ({{ pill.count }})</template>
        </button>
        <button
          type="button"
          :class="['filter-pill pill-ll-toggle', { active: lowLightOnly }]"
          @click="toggleLowLight"
          data-testid="filter-low-light"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="mini-icon" aria-hidden="true">
            <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
          </svg>
          Low-Light
        </button>
      </div>

      <div v-if="events.length === 0 && activeFilter === 'all' && !lowLightOnly" class="empty-state animate-fade-in" data-testid="timeline-empty-state">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="empty-icon">
          <circle cx="12" cy="12" r="10" />
          <polyline points="12 6 12 12 16 14" />
        </svg>
        <p>No recent activity logged.</p>
      </div>

      <div v-else-if="filteredEvents.length === 0" class="empty-state animate-fade-in" data-testid="timeline-filtered-empty">
        <p>No matching events in the {{ events.length }} loaded.</p>
        <button
          type="button"
          class="filter-reset-btn"
          @click="resetFilters"
          data-testid="filter-reset-btn"
        >
          Show All
        </button>
      </div>

      <div v-else class="timeline-groups" data-testid="timeline-list">
        <div v-for="group in groupedEvents" :key="group.label" class="day-group">
          <div class="day-divider" data-testid="day-divider">
            <span>{{ group.label }}</span>
          </div>

          <div class="timeline-container">
            <div
              v-for="event in group.items"
              :key="event.id"
              class="timeline-item"
              :class="[`event-${event.event_type.toLowerCase()}`, { 'is-current-session': isCurrentSession(event) }]"
              data-testid="timeline-item"
            >
              <!-- Timeline track line indicator node -->
              <div class="timeline-node">
                <span class="node-dot">
                  <svg v-if="event.event_type === 'ENTER'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-enter">
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1.293-11.293a1 1 0 00-1.414 0l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L9.414 11H13a1 1 0 100-2H9.414l1.879-1.879a1 1 0 000-1.414z" clip-rule="evenodd" transform="rotate(180 10 10)" />
                  </svg>
                  <svg v-else-if="event.event_type === 'LEAVE'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-leave">
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1.293-11.293a1 1 0 00-1.414 0l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L9.414 11H13a1 1 0 100-2H9.414l1.879-1.879a1 1 0 000-1.414z" clip-rule="evenodd" />
                  </svg>
                  <svg v-else-if="event.event_type === 'PORCH_VISIT'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-porch-visit">
                    <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
                  </svg>
                  <svg v-else-if="event.event_type === 'INFERRED_ENTER'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-inferred-enter">
                    <path fill-rule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clip-rule="evenodd" />
                  </svg>
                  <svg v-else viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-reset">
                    <path fill-rule="evenodd" d="M4 2a1 1 0 011 1v2.101a7.002 7.002 0 0111.601 2.566 1 1 0 11-1.885.666A5.002 5.002 0 005.999 7H9a1 1 0 110 2H4a1 1 0 01-1-1V3a1 1 0 011-1zm.008 9.057a1 1 0 011.276.61A5.002 5.002 0 0014.001 13H11a1 1 0 110-2h5a1 1 0 011 1v5a1 1 0 11-2 0v-2.101a7.002 7.002 0 01-11.601-2.566 1 1 0 01.61-1.276z" clip-rule="evenodd" />
                  </svg>
                </span>
              </div>

              <!-- Event content card -->
              <div class="timeline-content-card">
                <div class="event-header">
                  <div class="event-title-group">
                    <span class="event-title">{{ formatEventTitle(event.event_type) }}</span>
                    <span
                      v-if="hasTransition(event)"
                      class="occupancy-delta-pill"
                      data-testid="occupancy-delta-pill"
                    >
                      {{ event.occupancy_before }} &rarr; {{ event.occupancy_after }}
                    </span>
                    <span
                      v-if="eventSubtitleBadge(event.event_type)"
                      :class="['event-meta-badge', `badge-${event.event_type.toLowerCase()}`]"
                    >
                      {{ eventSubtitleBadge(event.event_type) }}
                    </span>
                    <span v-if="isCurrentSession(event)" class="session-badge" data-testid="current-session-badge">
                      Current
                    </span>
                  </div>
                  <span class="event-time">{{ formatTime(event.timestamp) }}</span>
                </div>

                <p v-if="event.reason" class="event-reason" data-testid="event-reason">{{ event.reason }}</p>

                <div class="event-body">
                  <div class="event-details">
                    <div class="detail-pill" v-if="event.tracker_id !== null && event.tracker_id !== undefined">
                      <span class="pill-label">Tracker ID:</span>
                      <span class="pill-value">#{{ event.tracker_id }}</span>
                    </div>
                    <div class="detail-pill" v-if="event.confidence !== null && event.confidence !== undefined">
                      <span class="pill-label">Confidence:</span>
                      <span class="pill-value">{{ (event.confidence * 100).toFixed(0) }}%</span>
                    </div>
                    <div class="detail-pill" v-if="event.roi_luminance !== null && event.roi_luminance !== undefined">
                      <span class="pill-label">Porch Lux:</span>
                      <span class="pill-value">{{ event.roi_luminance.toFixed(1) }}</span>
                    </div>
                    <div class="detail-pill" v-if="event.luminance !== null && event.luminance !== undefined">
                      <span class="pill-label">Frame Lux:</span>
                      <span class="pill-value">{{ event.luminance.toFixed(1) }}</span>
                    </div>
                    <div class="detail-pill" v-if="event.blur_metric !== null && event.blur_metric !== undefined">
                      <span class="pill-label">Sharpness:</span>
                      <span class="pill-value">{{ event.blur_metric.toFixed(0) }}</span>
                    </div>
                    <div class="detail-pill pill-low-light" v-if="isLowLightEvent(event)" data-testid="low-light-badge">
                      <svg viewBox="0 0 20 20" fill="currentColor" class="mini-icon" aria-hidden="true">
                        <path d="M17.293 13.293A8 8 0 016.707 2.707a8.001 8.001 0 1010.586 10.586z" />
                      </svg>
                      <span class="pill-value">Low-Light</span>
                    </div>
                  </div>

                  <!-- Accessible button thumbnail if snapshot exists -->
                  <button
                    v-if="event.snapshot_path"
                    type="button"
                    class="snapshot-container"
                    :aria-label="`Inspect ${formatEventTitle(event.event_type)} snapshot`"
                    @click="triggerLightbox(event)"
                    data-testid="snapshot-thumbnail"
                  >
                    <img
                      :src="getSnapshotUrl(event.snapshot_path)"
                      alt="Event Snapshot Crop"
                      class="snapshot-thumb"
                    />
                    <span class="snapshot-hover-overlay">
                      <svg viewBox="0 0 20 20" fill="currentColor" class="zoom-icon">
                        <path d="M9 9a2 2 0 114 0 2 2 0 01-4 0z" />
                        <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a4 4 0 00-3.446 6.032l-2.261 2.26a1 1 0 101.414 1.415l2.261-2.261A4 4 0 1011 5zm-2 4a2 2 0 112.24 1.977A1.994 1.994 0 019 9z" clip-rule="evenodd" />
                      </svg>
                    </span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Load More Button -->
      <div class="load-more-container" v-if="showLoadMoreEvents">
        <button
          type="button"
          class="load-more-btn"
          @click="$emit('load-more')"
          data-testid="load-more-btn"
        >
          <svg viewBox="0 0 20 20" fill="currentColor" class="load-more-icon">
            <path fill-rule="evenodd" d="M5.293 7.293a1 1 0 011.414 0L10 10.586l3.293-3.293a1 1 0 111.414 1.414l-4 4a1 1 0 01-1.414 0l-4-4a1 1 0 010-1.414z" clip-rule="evenodd" />
          </svg>
          Load More Activity
        </button>
      </div>
    </template>

    <!-- Near-Misses Diagnostics View -->
    <div v-else class="near-miss-view" data-testid="near-miss-view">
      <div class="near-miss-toolbar">
        <span class="near-miss-hint">Unmatched ROI tracks recorded for tuning</span>
        <button
          type="button"
          class="refresh-btn"
          :disabled="nearMissesLoading"
          @click="$emit('fetch-near-misses', false)"
          data-testid="near-miss-refresh"
        >
          Refresh
        </button>
      </div>

      <div v-if="nearMissesLoading && nearMisses.length === 0" class="empty-state" data-testid="near-miss-loading">
        <p>Loading near-misses...</p>
      </div>

      <div v-else-if="nearMissesUnavailable" class="empty-state" data-testid="near-miss-unavailable">
        <p>Near-miss diagnostics endpoint not enabled on daemon.</p>
      </div>

      <div v-else-if="nearMissesError" class="empty-state error-text" data-testid="near-miss-error">
        <p>{{ nearMissesError }}</p>
      </div>

      <div v-else-if="nearMisses.length === 0" class="empty-state" data-testid="near-miss-empty">
        <p>No near-miss clips recorded.</p>
      </div>

      <div v-else class="near-miss-list" data-testid="near-miss-list">
        <div
          v-for="item in nearMisses"
          :key="item.meta_filename"
          class="near-miss-card"
          data-testid="near-miss-item"
        >
          <div class="event-header">
            <div class="event-title-group">
              <span class="event-title">Tracker #{{ item.tracker_id ?? '?' }}</span>
              <span v-if="item.rejection_reason" class="rejection-pill" data-testid="near-miss-rejection">
                {{ formatRejectionReason(item.rejection_reason) }}
              </span>
              <span v-if="item.label" class="labeled-pill" data-testid="near-miss-label-badge">
                {{ formatNearMissLabel(item.label) }}
              </span>
            </div>
            <div class="nm-header-right">
              <span class="event-time">{{ formatTime(item.timestamp) }}</span>
              <button
                type="button"
                class="dismiss-nm-btn"
                title="Dismiss near-miss clip"
                :aria-label="`Dismiss near-miss ${item.meta_filename}`"
                data-testid="near-miss-delete-btn"
                @click="$emit('delete-near-miss', item.meta_filename)"
              >
                &times;
              </button>
            </div>
          </div>

          <div class="nm-body">
            <img
              v-if="item.thumbnail_filename"
              :src="`/api/near_miss/thumb/${encodeURIComponent(item.thumbnail_filename)}`"
              alt="Near-miss thumbnail"
              class="nm-thumb"
              data-testid="near-miss-thumb"
            />
            <svg
              v-else-if="item.trajectory && item.trajectory.length > 0"
              class="nm-sparkline"
              :viewBox="`0 0 ${item.frame_width || 100} ${item.frame_height || 100}`"
              preserveAspectRatio="xMidYMid meet"
              data-testid="near-miss-sparkline"
              aria-hidden="true"
            >
              <polyline
                :points="sparklinePoints(item.trajectory)"
                fill="none"
                stroke="#f59e0b"
                stroke-width="3"
                stroke-linecap="round"
                stroke-linejoin="round"
              />
            </svg>

            <div class="nm-meta">
              <div class="event-details">
                <div class="detail-pill" v-if="item.frames_seen !== null && item.frames_seen !== undefined">
                  <span class="pill-label">Frames:</span>
                  <span class="pill-value">{{ item.frames_seen }}</span>
                </div>
                <div class="detail-pill" v-if="item.max_conf !== null && item.max_conf !== undefined">
                  <span class="pill-label">Max Conf:</span>
                  <span class="pill-value">{{ (item.max_conf * 100).toFixed(0) }}%</span>
                </div>
                <div class="detail-pill" v-if="item.origin_zone !== null && item.origin_zone !== undefined">
                  <span class="pill-label">Path:</span>
                  <span class="pill-value">{{ formatZoneFlow(item.origin_zone, item.last_side) }}</span>
                </div>
                <div class="detail-pill" v-if="item.roi_luminance !== null && item.roi_luminance !== undefined">
                  <span class="pill-label">Porch Lux:</span>
                  <span class="pill-value">{{ item.roi_luminance.toFixed(1) }}</span>
                </div>
              </div>

              <div class="nm-actions-row">
                <div class="triage-labels" role="group" aria-label="Label near-miss">
                  <button
                    v-for="opt in labelOptions"
                    :key="opt.id"
                    type="button"
                    :class="['triage-btn', { active: item.label === opt.id }]"
                    :data-testid="`nm-label-${opt.id}`"
                    @click="$emit('label-near-miss', item.meta_filename, opt.id)"
                  >
                    {{ opt.label }}
                  </button>
                </div>
                <button
                  v-if="item.clip_filename"
                  type="button"
                  class="replay-btn"
                  @click="triggerNearMissLightbox(item)"
                  data-testid="near-miss-replay-btn"
                >
                  Replay Clip
                </button>
              </div>
            </div>
          </div>
        </div>

        <div class="load-more-container" v-if="nearMissesTotalCount > nearMisses.length">
          <button
            type="button"
            class="load-more-btn"
            :disabled="nearMissesLoading"
            data-testid="load-more-near-misses-btn"
            @click="$emit('fetch-near-misses', true)"
          >
            Load More Near-Misses
          </button>
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type {
  CctvEvent,
  EventFilterId,
  LightboxMediaItem,
  MetaPill,
  NearMissItem,
  NearMissLabel,
  TrajectoryOverlay
} from '../types'
import { formatTime, formatDayGroup } from '../utils/formatTime'

const props = withDefaults(
  defineProps<{
    events: CctvEvent[]
    limit?: number
    totalCount?: number
    currentSessionId?: string | null
    nearMisses?: NearMissItem[]
    nearMissesTotalCount?: number
    nearMissesLoading?: boolean
    nearMissesUnavailable?: boolean
    nearMissesError?: string | null
    nearMissCount?: number | null
    crossingMode?: string | null
    lowLightThreshold?: number
  }>(),
  {
    events: () => [],
    limit: 10,
    totalCount: 0,
    currentSessionId: null,
    nearMisses: () => [],
    nearMissesTotalCount: 0,
    nearMissesLoading: false,
    nearMissesUnavailable: false,
    nearMissesError: null,
    nearMissCount: null,
    crossingMode: null,
    lowLightThreshold: 50
  }
)

const emit = defineEmits<{
  (e: 'view-snapshot', details: LightboxMediaItem, gallery?: LightboxMediaItem[], index?: number): void
  (e: 'load-more'): void
  (e: 'filter-change', filter: EventFilterId, lowLight: boolean): void
  (e: 'fetch-near-misses', append?: boolean): void
  (e: 'label-near-miss', metaFilename: string, label: NearMissLabel): void
  (e: 'delete-near-miss', metaFilename: string): void
}>()

const activeView = ref<'activity' | 'near-misses'>('activity')
const activeFilter = ref<EventFilterId>('all')
const lowLightOnly = ref<boolean>(false)

const labelOptions: { id: NearMissLabel; label: string }[] = [
  { id: 'true_enter', label: 'True Enter' },
  { id: 'true_leave', label: 'True Leave' },
  { id: 'porch_visit', label: 'Porch' },
  { id: 'false_positive', label: 'False +' }
]

const isLowLightEvent = (event: CctvEvent) => {
  const lux = event.roi_luminance ?? event.luminance
  return lux !== null && lux !== undefined && lux < props.lowLightThreshold
}

const matchesFilter = (event: CctvEvent, filter: EventFilterId) => {
  switch (filter) {
    case 'occupancy':
      return event.event_type === 'ENTER' || event.event_type === 'LEAVE' || event.event_type === 'INFERRED_ENTER'
    case 'porch':
      return event.event_type === 'PORCH_VISIT'
    case 'resets':
      return event.event_type === 'FORCE_RESET' || event.event_type === 'INFERRED_ENTER'
    default:
      return true
  }
}

const isUnfiltered = computed(() => activeFilter.value === 'all' && !lowLightOnly.value)

const filterPills = computed(() => [
  { id: 'all' as EventFilterId, label: 'All', count: props.events.length },
  { id: 'occupancy' as EventFilterId, label: 'Occupancy', count: props.events.filter(e => matchesFilter(e, 'occupancy')).length },
  { id: 'porch' as EventFilterId, label: 'Porch Visits', count: props.events.filter(e => matchesFilter(e, 'porch')).length },
  { id: 'resets' as EventFilterId, label: 'Resets', count: props.events.filter(e => matchesFilter(e, 'resets')).length }
])

const filteredEvents = computed(() =>
  props.events.filter(e => matchesFilter(e, activeFilter.value) && (!lowLightOnly.value || isLowLightEvent(e)))
)

const groupedEvents = computed(() => {
  const groups: { label: string; items: CctvEvent[] }[] = []
  for (const evt of filteredEvents.value) {
    const label = formatDayGroup(evt.timestamp)
    const last = groups[groups.length - 1]
    if (last && last.label === label) {
      last.items.push(evt)
    } else {
      groups.push({ label, items: [evt] })
    }
  }
  return groups
})

const showLoadMoreEvents = computed(() =>
  props.limit < 100 && (props.totalCount > props.events.length || props.events.length >= props.limit)
)

const nearMissBadgeCount = computed(() =>
  Math.max(props.nearMissesTotalCount, props.nearMissCount ?? 0, props.nearMisses.length)
)

const selectFilter = (filter: EventFilterId) => {
  activeFilter.value = filter
  emit('filter-change', activeFilter.value, lowLightOnly.value)
}

const toggleLowLight = () => {
  lowLightOnly.value = !lowLightOnly.value
  emit('filter-change', activeFilter.value, lowLightOnly.value)
}

const resetFilters = () => {
  activeFilter.value = 'all'
  lowLightOnly.value = false
  emit('filter-change', 'all', false)
}

const openNearMissesTab = () => {
  activeView.value = 'near-misses'
  emit('fetch-near-misses', false)
}

const isCurrentSession = (event: CctvEvent) =>
  Boolean(props.currentSessionId && event.session_id && event.session_id === props.currentSessionId)

const hasTransition = (event: CctvEvent) =>
  event.occupancy_before !== null &&
  event.occupancy_before !== undefined &&
  event.occupancy_after !== null &&
  event.occupancy_after !== undefined

const formatEventTitle = (type: string) => {
  switch (type) {
    case 'ENTER': return 'Occupant Entered'
    case 'LEAVE': return 'Occupant Left'
    case 'PORCH_VISIT': return 'Porch Visit'
    case 'INFERRED_ENTER': return 'Inferred Arrival'
    case 'FORCE_RESET': return 'System State Reset'
    default: return type
  }
}

const eventSubtitleBadge = (type: string) => {
  switch (type) {
    case 'PORCH_VISIT': return 'No occupancy change'
    case 'INFERRED_ENTER': return 'Reconciled occupancy'
    default: return ''
  }
}

const formatOriginZone = (zone: number) => {
  const isCorridor = props.crossingMode === 'doorway_corridor'
  if (zone === 1) return isCorridor ? 'Doorway (+1)' : 'Inside (+1)'
  if (zone === -1) return isCorridor ? 'Approach (-1)' : 'Outside (-1)'
  return 'Threshold (0)'
}

const formatZoneFlow = (origin: number, lastSide?: number | null) => {
  const start = formatOriginZone(origin)
  if (lastSide === null || lastSide === undefined) return start
  return `${start} → ${formatOriginZone(lastSide)}`
}

const formatRejectionReason = (reason: string) =>
  reason.replace(/_/g, ' ')

const formatNearMissLabel = (label: NearMissLabel) => {
  const match = labelOptions.find(opt => opt.id === label)
  return match ? match.label : label
}

const sparklinePoints = (points: number[][]) =>
  points.map(p => `${p[0]},${p[1]}`).join(' ')

const extractFilename = (path: string) => path.split(/[\\/]/).pop()!

const getSnapshotUrl = (path?: string | null) => {
  if (!path) return ''
  return `/api/snapshot/${extractFilename(path)}`
}

const buildTrajectory = (item: {
  trajectory?: number[][] | null
  first_point?: number[] | null
  last_point?: number[] | null
  frame_width?: number | null
  frame_height?: number | null
}): TrajectoryOverlay | null =>
  item.trajectory && item.trajectory.length > 0
    ? {
        points: item.trajectory,
        firstPoint: item.first_point ?? null,
        lastPoint: item.last_point ?? null,
        frameWidth: item.frame_width ?? null,
        frameHeight: item.frame_height ?? null
      }
    : null

const buildEventLightboxItem = (event: CctvEvent): LightboxMediaItem => {
  const imageSrc = getSnapshotUrl(event.snapshot_path)
  const title = formatEventTitle(event.event_type)
  const formattedDate = formatTime(event.timestamp)
  const metaPills: MetaPill[] = []
  if (event.tracker_id !== null && event.tracker_id !== undefined) {
    metaPills.push({ label: 'Tracker ID', value: `#${event.tracker_id}` })
  }
  if (event.confidence !== null && event.confidence !== undefined) {
    metaPills.push({ label: 'Confidence', value: `${(event.confidence * 100).toFixed(0)}%` })
  }
  if (event.roi_luminance !== null && event.roi_luminance !== undefined) {
    metaPills.push({ label: 'Porch Lux', value: event.roi_luminance.toFixed(1) })
  }
  if (event.luminance !== null && event.luminance !== undefined) {
    metaPills.push({ label: 'Frame Lux', value: event.luminance.toFixed(1) })
  }

  const subtitleParts = [formattedDate, ...metaPills.map(p => `${p.label}: ${p.value}`)]
  const subtitle = subtitleParts.join(' | ')

  let videoSrc = ''
  if (event.has_clip === false) {
    videoSrc = ''
  } else if (event.clip_path) {
    videoSrc = `/api/clip/${extractFilename(event.clip_path)}`
  } else if (event.snapshot_path) {
    const filename = extractFilename(event.snapshot_path).replace(/\.jpg$/, '.mp4')
    videoSrc = `/api/clip/${filename}`
  }

  return {
    imageSrc,
    videoSrc,
    title,
    subtitle,
    metaPills,
    trajectory: buildTrajectory(event)
  }
}

const triggerLightbox = (event: CctvEvent) => {
  const mediaEvents = filteredEvents.value.filter(e => Boolean(e.snapshot_path))
  const gallery = mediaEvents.map(buildEventLightboxItem)
  const index = mediaEvents.findIndex(e => e.id === event.id)
  const selected = buildEventLightboxItem(event)
  emit('view-snapshot', selected, gallery.length > 0 ? gallery : undefined, Math.max(0, index))
}

const triggerNearMissLightbox = (item: NearMissItem) => {
  const formattedDate = formatTime(item.timestamp)
  const metaPills: MetaPill[] = []
  if (item.frames_seen !== null && item.frames_seen !== undefined) {
    metaPills.push({ label: 'Frames', value: String(item.frames_seen) })
  }
  if (item.max_conf !== null && item.max_conf !== undefined) {
    metaPills.push({ label: 'Max Conf', value: `${(item.max_conf * 100).toFixed(0)}%` })
  }
  if (item.origin_zone !== null && item.origin_zone !== undefined) {
    metaPills.push({ label: 'Path', value: formatZoneFlow(item.origin_zone, item.last_side) })
  }
  const subtitle = [formattedDate, ...metaPills.map(p => `${p.label}: ${p.value}`)].join(' | ')

  emit('view-snapshot', {
    imageSrc: '',
    videoSrc: `/api/near_miss/${encodeURIComponent(item.clip_filename!)}`,
    title: `Near-Miss Track #${item.tracker_id ?? '?'}`,
    subtitle,
    metaPills,
    trajectory: buildTrajectory(item)
  })
}
</script>

<style scoped>
.timeline-card {
  display: flex;
  flex-direction: column;
}

.timeline-header-bar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 14px;
}

.section-tabs {
  display: flex;
  gap: 8px;
}

.section-tab-btn {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-family: var(--font-display);
  font-size: 13.5px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 6px 12px;
  border-radius: var(--radius-sm);
  background: transparent;
  border: 1px solid transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.section-tab-btn:hover {
  color: var(--text-primary);
  background: rgba(255, 255, 255, 0.04);
}

.section-tab-btn.active {
  color: var(--text-primary);
  background: rgba(99, 102, 241, 0.14);
  border-color: rgba(99, 102, 241, 0.35);
}

.tab-count-badge {
  font-size: 10px;
  padding: 1px 6px;
  border-radius: var(--radius-full);
  background: rgba(245, 158, 11, 0.2);
  color: var(--accent-warning);
  font-variant-numeric: tabular-nums;
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 14px;
}

.filter-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 600;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.filter-pill:hover {
  background: rgba(255, 255, 255, 0.08);
  color: var(--text-primary);
}

.filter-pill.active {
  background: rgba(99, 102, 241, 0.22);
  border-color: rgba(99, 102, 241, 0.5);
  color: var(--text-primary);
}

.filter-pill.pill-ll-toggle.active {
  background: rgba(245, 158, 11, 0.2);
  border-color: rgba(245, 158, 11, 0.5);
  color: var(--accent-warning);
}

.mini-icon {
  width: 11px;
  height: 11px;
  flex-shrink: 0;
}

.filter-reset-btn,
.refresh-btn,
.replay-btn {
  font-family: var(--font-display);
  font-size: 11px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 5px 12px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
  white-space: nowrap;
}

.filter-reset-btn:hover,
.refresh-btn:hover:not(:disabled),
.replay-btn:hover {
  background: rgba(99, 102, 241, 0.18);
  border-color: rgba(99, 102, 241, 0.45);
  color: var(--text-primary);
}

.refresh-btn:disabled {
  opacity: 0.5;
  cursor: not-allowed;
}

.empty-state {
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: 36px 20px;
  text-align: center;
  color: var(--text-muted);
  gap: 10px;
}

.empty-state.error-text {
  color: var(--accent-danger);
}

.empty-icon {
  width: 44px;
  height: 44px;
  opacity: 0.5;
}

.timeline-groups {
  display: flex;
  flex-direction: column;
  gap: 18px;
}

.day-divider {
  font-size: 10.5px;
  font-weight: 700;
  text-transform: uppercase;
  letter-spacing: 0.08em;
  color: var(--text-muted);
  margin-bottom: 10px;
  display: flex;
  align-items: center;
  gap: 10px;
}

.day-divider::after {
  content: '';
  flex: 1;
  height: 1px;
  background: var(--border-color);
}

/* Mathematically centered timeline rail & 24px node dots */
.timeline-container {
  position: relative;
  padding-left: 34px;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.timeline-container::before {
  content: '';
  position: absolute;
  left: 11px;
  top: 12px;
  bottom: 12px;
  width: 2px;
  background: var(--border-color);
}

.timeline-item {
  position: relative;
  display: flex;
  animation: slide-in-bottom 0.35s ease-out forwards;
}

.timeline-node {
  position: absolute;
  left: -34px;
  top: 10px;
  width: 24px;
  height: 24px;
  display: flex;
  align-items: center;
  justify-content: center;
  z-index: 2;
}

.node-dot {
  width: 24px;
  height: 24px;
  border-radius: var(--radius-full);
  display: flex;
  align-items: center;
  justify-content: center;
  background: var(--bg-secondary);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  box-shadow: var(--shadow-sm);
}

.node-icon {
  width: 13px;
  height: 13px;
}

/* Event color branding */
.event-enter .node-dot {
  border-color: var(--accent-success);
  color: var(--accent-success);
  box-shadow: 0 0 8px rgba(16, 185, 129, 0.2);
}

.event-leave .node-dot {
  border-color: var(--accent-danger);
  color: var(--accent-danger);
  box-shadow: 0 0 8px rgba(244, 63, 94, 0.2);
}

.event-porch_visit .node-dot {
  border-color: var(--accent-info);
  color: var(--accent-info);
  box-shadow: 0 0 8px rgba(14, 165, 233, 0.25);
}

.event-inferred_enter .node-dot {
  border-style: dashed;
  border-color: #a855f7;
  color: #a855f7;
  box-shadow: 0 0 8px rgba(168, 85, 247, 0.25);
}

.event-force_reset .node-dot {
  border-color: var(--accent-warning);
  color: var(--accent-warning);
  box-shadow: 0 0 8px rgba(245, 158, 11, 0.2);
}

/* Timeline card content */
.timeline-content-card,
.near-miss-card {
  flex-grow: 1;
  min-width: 0;
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 12px 14px;
  transition: all var(--transition-fast);
}

.timeline-item.is-current-session .timeline-content-card {
  border-left: 2px solid var(--accent-primary);
}

.event-inferred_enter .timeline-content-card {
  border-style: dashed;
  border-color: rgba(168, 85, 247, 0.45);
}

.timeline-content-card:hover,
.near-miss-card:hover {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.14);
}

.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 6px;
}

.event-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.event-title {
  font-family: var(--font-display);
  font-size: 13.5px;
  font-weight: 600;
}

.occupancy-delta-pill,
.session-badge,
.rejection-pill,
.labeled-pill,
.event-meta-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  border: 1px solid transparent;
}

.occupancy-delta-pill {
  background: rgba(255, 255, 255, 0.06);
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.session-badge {
  background: rgba(99, 102, 241, 0.15);
  border-color: rgba(99, 102, 241, 0.35);
  color: #a5b4fc;
}

.rejection-pill {
  background: rgba(245, 158, 11, 0.14);
  border-color: rgba(245, 158, 11, 0.35);
  color: var(--accent-warning);
  text-transform: capitalize;
}

.labeled-pill {
  background: rgba(16, 185, 129, 0.14);
  border-color: rgba(16, 185, 129, 0.35);
  color: var(--accent-success);
}

.badge-porch_visit {
  background: rgba(14, 165, 233, 0.14);
  border-color: rgba(14, 165, 233, 0.35);
  color: var(--accent-info);
}

.badge-inferred_enter {
  background: rgba(168, 85, 247, 0.14);
  border: 1px dashed rgba(168, 85, 247, 0.45);
  color: #c084fc;
}

.event-time {
  font-size: 11px;
  color: var(--text-muted);
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

.event-reason {
  font-size: 12px;
  color: var(--text-secondary);
  margin-bottom: 6px;
}

.event-body {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 10px;
}

.event-details {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.detail-pill {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-color);
  padding: 2px 6px;
  border-radius: var(--radius-sm);
}

.pill-label {
  color: var(--text-muted);
}

.pill-value {
  color: var(--text-secondary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
}

.detail-pill.pill-low-light {
  background: rgba(245, 158, 11, 0.15);
  border-color: rgba(245, 158, 11, 0.4);
  color: var(--accent-warning);
}

.detail-pill.pill-low-light .pill-value {
  color: var(--accent-warning);
}

/* Snapshot Thumbnail button inside timeline */
.snapshot-container {
  position: relative;
  width: 72px;
  height: 48px;
  padding: 0;
  background: #000;
  border-radius: var(--radius-sm);
  overflow: hidden;
  border: 1px solid var(--border-glass);
  cursor: pointer;
  box-shadow: var(--shadow-sm);
  flex-shrink: 0;
}

.snapshot-thumb {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
  transition: transform var(--transition-fast);
}

.snapshot-hover-overlay {
  position: absolute;
  inset: 0;
  background: rgba(10, 10, 15, 0.6);
  opacity: 0;
  display: flex;
  align-items: center;
  justify-content: center;
  color: #fff;
  transition: opacity var(--transition-fast);
}

.zoom-icon {
  width: 18px;
  height: 18px;
}

.snapshot-container:hover .snapshot-thumb {
  transform: scale(1.08);
}

.snapshot-container:hover .snapshot-hover-overlay {
  opacity: 1;
}

/* Near-Miss styles */
.near-miss-view {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.near-miss-toolbar {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
}

.near-miss-hint {
  font-size: 12px;
  color: var(--text-muted);
}

.near-miss-list {
  display: flex;
  flex-direction: column;
  gap: 10px;
}

.nm-header-right {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.dismiss-nm-btn {
  background: none;
  border: 1px solid transparent;
  color: var(--text-muted);
  font-size: 18px;
  line-height: 1;
  width: 22px;
  height: 22px;
  border-radius: var(--radius-full);
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
}

.dismiss-nm-btn:hover {
  color: var(--accent-danger);
  border-color: rgba(244, 63, 94, 0.35);
  background: rgba(244, 63, 94, 0.12);
}

.nm-body {
  display: flex;
  gap: 12px;
  align-items: flex-start;
}

.nm-thumb,
.nm-sparkline {
  width: 76px;
  height: 52px;
  border-radius: var(--radius-sm);
  border: 1px solid var(--border-color);
  background: rgba(0, 0, 0, 0.45);
  object-fit: cover;
  flex-shrink: 0;
}

.nm-meta {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 8px;
}

.nm-actions-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.triage-labels {
  display: flex;
  flex-wrap: wrap;
  gap: 4px;
}

.triage-btn {
  font-size: 10px;
  font-weight: 600;
  padding: 3px 7px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.triage-btn:hover {
  background: rgba(255, 255, 255, 0.09);
  color: var(--text-primary);
}

.triage-btn.active {
  background: rgba(16, 185, 129, 0.16);
  border-color: rgba(16, 185, 129, 0.45);
  color: var(--accent-success);
}

/* Load More Button Styles */
.load-more-container {
  display: flex;
  justify-content: center;
  margin-top: 14px;
  padding-top: 14px;
  border-top: 1px solid var(--border-color);
}

.load-more-btn {
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 22px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  transition: all var(--transition-fast);
  cursor: pointer;
}

.load-more-btn:hover:not(:disabled) {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(99, 102, 241, 0.4);
  color: var(--text-primary);
  box-shadow: 0 0 15px rgba(99, 102, 241, 0.12);
  transform: translateY(-1px);
}

.load-more-btn:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.load-more-icon {
  width: 16px;
  height: 16px;
}
</style>
