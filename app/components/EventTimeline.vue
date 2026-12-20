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
      <div v-if="events && events.length > 0" class="filter-bar" data-testid="event-filter-bar">
        <button
          v-for="pill in filterPills"
          :key="pill.id"
          type="button"
          :class="['filter-pill', { active: activeFilter === pill.id }]"
          @click="activeFilter = pill.id"
          :data-testid="`filter-pill-${pill.id}`"
        >
          {{ pill.label }}
        </button>
      </div>

      <div v-if="!events || events.length === 0" class="empty-state animate-fade-in" data-testid="timeline-empty-state">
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
          @click="activeFilter = 'all'"
          data-testid="filter-reset-btn"
        >
          Show All
        </button>
      </div>

      <div v-else class="timeline-container" data-testid="timeline-list">
        <div 
          v-for="event in filteredEvents" 
          :key="event.id" 
          class="timeline-item"
          :class="`event-${event.event_type.toLowerCase()}`"
          data-testid="timeline-item"
        >
          <!-- Timeline track line indicator node -->
          <div class="timeline-node">
            <span class="node-dot">
              <!-- Icon for enter -->
              <svg v-if="event.event_type === 'ENTER'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-enter">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1.293-11.293a1 1 0 00-1.414 0l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L9.414 11H13a1 1 0 100-2H9.414l1.879-1.879a1 1 0 000-1.414z" clip-rule="evenodd" transform="rotate(180 10 10)" />
              </svg>
              <!-- Icon for leave -->
              <svg v-else-if="event.event_type === 'LEAVE'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-leave">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1.293-11.293a1 1 0 00-1.414 0l-3 3a1 1 0 000 1.414l3 3a1 1 0 001.414-1.414L9.414 11H13a1 1 0 100-2H9.414l1.879-1.879a1 1 0 000-1.414z" clip-rule="evenodd" />
              </svg>
              <!-- Icon for porch visit -->
              <svg v-else-if="event.event_type === 'PORCH_VISIT'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-porch-visit">
                <path d="M10.707 2.293a1 1 0 00-1.414 0l-7 7a1 1 0 001.414 1.414L4 10.414V17a1 1 0 001 1h2a1 1 0 001-1v-2a1 1 0 011-1h2a1 1 0 011 1v2a1 1 0 001 1h2a1 1 0 001-1v-6.586l.293.293a1 1 0 001.414-1.414l-7-7z" />
              </svg>
              <!-- Icon for inferred arrival -->
              <svg v-else-if="event.event_type === 'INFERRED_ENTER'" viewBox="0 0 20 20" fill="currentColor" class="node-icon" data-testid="icon-inferred-enter">
                <path fill-rule="evenodd" d="M11.3 1.046A1 1 0 0112 2v5h4a1 1 0 01.82 1.573l-7 10A1 1 0 018 18v-5H4a1 1 0 01-.82-1.573l7-10a1 1 0 011.12-.38z" clip-rule="evenodd" />
              </svg>
              <!-- Icon for manual reset -->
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
                  v-if="eventSubtitleBadge(event.event_type)"
                  :class="['event-meta-badge', `badge-${event.event_type.toLowerCase()}`]"
                >
                  {{ eventSubtitleBadge(event.event_type) }}
                </span>
              </div>
              <span class="event-time">{{ formatTime(event.timestamp) }}</span>
            </div>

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
                <div class="detail-pill pill-low-light" v-if="isLowLightEvent(event)">
                  <span class="pill-value">🌙 Low-Light</span>
                </div>
              </div>

              <!-- Thumbnail if snapshot exists -->
              <div 
                v-if="event.snapshot_path" 
                class="snapshot-container"
                @click="triggerLightbox(event)"
                data-testid="snapshot-thumbnail"
              >
                <img 
                  :src="getSnapshotUrl(event.snapshot_path)" 
                  alt="Event Snapshot Crop" 
                  class="snapshot-thumb"
                />
                <div class="snapshot-hover-overlay">
                  <svg viewBox="0 0 20 20" fill="currentColor" class="zoom-icon">
                    <path d="M9 9a2 2 0 114 0 2 2 0 01-4 0z" />
                    <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-13a4 4 0 00-3.446 6.032l-2.261 2.26a1 1 0 101.414 1.415l2.261-2.261A4 4 0 1011 5zm-2 4a2 2 0 112.24 1.977A1.994 1.994 0 019 9z" clip-rule="evenodd" />
                  </svg>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Load More Button -->
      <div class="load-more-container" v-if="events && events.length >= limit && limit < 100">
        <button 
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
          @click="$emit('fetch-near-misses')"
          data-testid="near-miss-refresh"
        >
          Refresh
        </button>
      </div>

      <div v-if="nearMissesLoading" class="empty-state" data-testid="near-miss-loading">
        <p>Loading near-misses...</p>
      </div>

      <div v-else-if="nearMissesUnavailable" class="empty-state" data-testid="near-miss-unavailable">
        <p>Near-miss diagnostics endpoint not enabled on daemon.</p>
      </div>

      <div v-else-if="nearMissesError" class="empty-state error-text" data-testid="near-miss-error">
        <p>{{ nearMissesError }}</p>
      </div>

      <div v-else-if="!nearMisses || nearMisses.length === 0" class="empty-state" data-testid="near-miss-empty">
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
            <span class="event-title">Tracker #{{ item.tracker_id ?? '?' }}</span>
            <span class="event-time">{{ formatTime(item.timestamp) }}</span>
          </div>
          <div class="event-body">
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
                <span class="pill-label">Origin:</span>
                <span class="pill-value">{{ formatOriginZone(item.origin_zone) }}</span>
              </div>
              <div class="detail-pill" v-if="item.roi_luminance !== null && item.roi_luminance !== undefined">
                <span class="pill-label">Porch Lux:</span>
                <span class="pill-value">{{ item.roi_luminance.toFixed(1) }}</span>
              </div>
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
  </div>
</template>

<script setup lang="ts">
import { ref, computed } from 'vue'
import type { CctvEvent, NearMissItem, TrajectoryOverlay } from '../types'
import { formatTime } from '../utils/formatTime'

type FilterId = 'all' | 'occupancy' | 'porch' | 'resets'

const props = withDefaults(
  defineProps<{
    events: CctvEvent[]
    limit?: number
    nearMisses?: NearMissItem[]
    nearMissesLoading?: boolean
    nearMissesUnavailable?: boolean
    nearMissesError?: string | null
    nearMissCount?: number | null
    crossingMode?: string | null
  }>(),
  {
    events: () => [],
    limit: 10,
    nearMisses: () => [],
    nearMissesLoading: false,
    nearMissesUnavailable: false,
    nearMissesError: null,
    nearMissCount: null,
    crossingMode: null
  }
)

const emit = defineEmits<{
  (e: 'view-snapshot', details: {
    imageSrc?: string
    videoSrc?: string
    title: string
    subtitle: string
    trajectory?: TrajectoryOverlay | null
  }): void
  (e: 'load-more'): void
  (e: 'fetch-near-misses'): void
}>()

const activeView = ref<'activity' | 'near-misses'>('activity')
const activeFilter = ref<FilterId>('all')

const filterPills: { id: FilterId; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'occupancy', label: 'Occupancy' },
  { id: 'porch', label: 'Porch Visits' },
  { id: 'resets', label: 'Resets' }
]

const filteredEvents = computed(() => {
  switch (activeFilter.value) {
    case 'occupancy':
      return props.events.filter(
        e => e.event_type === 'ENTER' || e.event_type === 'LEAVE' || e.event_type === 'INFERRED_ENTER'
      )
    case 'porch':
      return props.events.filter(e => e.event_type === 'PORCH_VISIT')
    case 'resets':
      return props.events.filter(e => e.event_type === 'FORCE_RESET' || e.event_type === 'INFERRED_ENTER')
    default:
      return props.events
  }
})

const nearMissBadgeCount = computed(() => {
  if (props.nearMisses.length > 0) return props.nearMisses.length
  return props.nearMissCount || 0
})

const openNearMissesTab = () => {
  activeView.value = 'near-misses'
  emit('fetch-near-misses')
}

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

const isLowLightEvent = (event: CctvEvent) => {
  const lux = event.roi_luminance ?? event.luminance
  return lux !== null && lux !== undefined && lux < 50
}

const getSnapshotUrl = (path?: string | null) => {
  if (!path) return ''
  // E.g. 'snapshots/crop_xxx.jpg' -> extract 'crop_xxx.jpg'
  const filename = path.replace(/^snapshots\//, '')
  return `/api/snapshot/${filename}`
}

const triggerLightbox = (event: CctvEvent) => {
  const imageSrc = getSnapshotUrl(event.snapshot_path)
  const title = formatEventTitle(event.event_type)
  const formattedDate = formatTime(event.timestamp)
  const confidenceStr = event.confidence ? ` | Confidence: ${(event.confidence * 100).toFixed(0)}%` : ''
  const trackerStr = event.tracker_id !== null && event.tracker_id !== undefined ? ` | Tracker ID: #${event.tracker_id}` : ''
  const porchLuxStr = event.roi_luminance !== null && event.roi_luminance !== undefined ? ` | Porch Lux: ${event.roi_luminance.toFixed(1)}` : ''
  const frameLuxStr = event.luminance !== null && event.luminance !== undefined ? ` | Frame Lux: ${event.luminance.toFixed(1)}` : ''
  const subtitle = `${formattedDate}${trackerStr}${confidenceStr}${porchLuxStr}${frameLuxStr}`

  let videoSrc = ''
  if (event.snapshot_path) {
    const filename = event.snapshot_path.replace(/^snapshots\//, '').replace(/\.jpg$/, '.mp4')
    videoSrc = `/api/clip/${filename}`
  }

  emit('view-snapshot', {
    imageSrc,
    videoSrc,
    title,
    subtitle
  })
}

const triggerNearMissLightbox = (item: NearMissItem) => {
  const formattedDate = formatTime(item.timestamp)
  const framesStr = item.frames_seen !== null && item.frames_seen !== undefined ? ` | Frames: ${item.frames_seen}` : ''
  const confStr = item.max_conf !== null && item.max_conf !== undefined ? ` | Max Conf: ${(item.max_conf * 100).toFixed(0)}%` : ''
  const originStr = item.origin_zone !== null && item.origin_zone !== undefined ? ` | Origin: ${formatOriginZone(item.origin_zone)}` : ''
  const trajectory: TrajectoryOverlay | null = item.trajectory && item.trajectory.length > 0
    ? {
        points: item.trajectory,
        firstPoint: item.first_point ?? null,
        lastPoint: item.last_point ?? null,
        frameWidth: item.frame_width ?? null,
        frameHeight: item.frame_height ?? null
      }
    : null

  emit('view-snapshot', {
    imageSrc: '',
    videoSrc: `/api/near_miss/${item.clip_filename}`,
    title: `Near-Miss Track #${item.tracker_id ?? '?'}`,
    subtitle: `${formattedDate}${framesStr}${confStr}${originStr}`,
    trajectory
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
  margin-bottom: 16px;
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
  font-size: 14px;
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
}

.filter-bar {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
  margin-bottom: 18px;
}

.filter-pill {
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
  padding: 40px 24px;
  text-align: center;
  color: var(--text-muted);
  gap: 12px;
}

.empty-state.error-text {
  color: var(--accent-danger);
}

.empty-icon {
  width: 48px;
  height: 48px;
  opacity: 0.5;
}

/* Timeline Layout */
.timeline-container {
  position: relative;
  padding-left: 20px;
  display: flex;
  flex-direction: column;
  gap: 20px;
}

.timeline-container::before {
  content: '';
  position: absolute;
  left: 5px;
  top: 8px;
  bottom: 8px;
  width: 2px;
  background: var(--border-color);
}

.timeline-item {
  position: relative;
  display: flex;
  gap: 16px;
  animation: slide-in-bottom 0.4s ease-out forwards;
}

.timeline-node {
  position: absolute;
  left: -20px;
  top: 4px;
  width: 12px;
  height: 12px;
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
  transition: all var(--transition-fast);
  box-shadow: var(--shadow-sm);
}

.node-icon {
  width: 14px;
  height: 14px;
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
  background: rgba(255, 255, 255, 0.02);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 14px 16px;
  transition: all var(--transition-fast);
}

.event-inferred_enter .timeline-content-card {
  border-style: dashed;
  border-color: rgba(168, 85, 247, 0.45);
}

.timeline-content-card:hover,
.near-miss-card:hover {
  background: rgba(255, 255, 255, 0.04);
  border-color: rgba(255, 255, 255, 0.12);
}

.event-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 8px;
  margin-bottom: 8px;
}

.event-title-group {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px;
}

.event-title {
  font-family: var(--font-display);
  font-size: 14px;
  font-weight: 600;
}

.event-meta-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 7px;
  border-radius: var(--radius-full);
  border: 1px solid transparent;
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
}

.event-body {
  display: flex;
  justify-content: space-between;
  align-items: flex-end;
  gap: 12px;
}

.event-details {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.detail-pill {
  display: inline-flex;
  gap: 4px;
  font-size: 11px;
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
}

.detail-pill.pill-low-light {
  background: rgba(245, 158, 11, 0.15);
  border-color: rgba(245, 158, 11, 0.4);
  color: var(--accent-warning);
  font-weight: 600;
}

/* Snapshot Thumbnail inside timeline */
.snapshot-container {
  position: relative;
  width: 72px;
  height: 48px;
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
  transition: transform var(--transition-fast);
}

.snapshot-hover-overlay {
  position: absolute;
  top: 0;
  left: 0;
  width: 100%;
  height: 100%;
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

.near-miss-view {
  display: flex;
  flex-direction: column;
  gap: 14px;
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
  gap: 12px;
}

@keyframes slide-in-bottom {
  from {
    transform: translateY(12px);
    opacity: 0;
  }
  to {
    transform: translateY(0);
    opacity: 1;
  }
}

/* Load More Button Styles */
.load-more-container {
  display: flex;
  justify-content: center;
  margin-top: 16px;
  padding-top: 16px;
  border-top: 1px solid var(--border-color);
}

.load-more-btn {
  font-family: var(--font-display);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.05em;
  text-transform: uppercase;
  display: inline-flex;
  align-items: center;
  gap: 8px;
  padding: 8px 24px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  transition: all var(--transition-fast);
  cursor: pointer;
}

.load-more-btn:hover {
  background: rgba(255, 255, 255, 0.08);
  border-color: rgba(99, 102, 241, 0.4);
  color: var(--text-primary);
  box-shadow: 0 0 15px rgba(99, 102, 241, 0.1);
  transform: translateY(-1px);
}

.load-more-btn:active {
  transform: translateY(0);
}

.load-more-icon {
  width: 16px;
  height: 16px;
  transition: transform var(--transition-normal);
}

.load-more-btn:hover .load-more-icon {
  transform: translateY(2px);
}
</style>
