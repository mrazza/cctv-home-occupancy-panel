<template>
  <div class="glass-card metric-card">
    <div class="card-header">
      <h2 class="card-title">Household Status</h2>
      <div class="status-badge-container">
        <span 
          :class="['status-pill', isSomeoneHome ? 'status-occupied' : 'status-vacant']"
          data-testid="home-status-badge"
        >
          <span class="status-dot"></span>
          {{ isSomeoneHome ? 'OCCUPIED' : 'VACANT' }}
        </span>
      </div>
    </div>

    <div class="metric-display">
      <div class="metric-circle animate-pulse-glow" :class="{ 'occupied': isSomeoneHome }">
        <span class="metric-number" data-testid="occupants-count">{{ occupantsCount }}</span>
        <span class="metric-label">Occupants</span>
      </div>
    </div>

    <div class="system-meta">
      <div class="meta-row">
        <span class="meta-label">System State</span>
        <div class="state-badge-group">
          <span v-if="stateDurationLabel" class="state-duration" data-testid="state-duration">
            {{ stateDurationLabel }}
          </span>
          <span :class="['system-state-badge', `state-${systemState.toLowerCase()}`]" data-testid="system-state-badge">
            <span v-if="systemState === 'ACTIVE'" class="pulse-dot"></span>
            {{ systemState }}
          </span>
        </div>
      </div>
      <div class="meta-row" v-if="lastUpdated">
        <span class="meta-label">Last Change</span>
        <span class="meta-value">{{ formatTimestamp(lastUpdated) }}</span>
      </div>
      <div class="meta-row" v-if="lastProcessedFrame">
        <span class="meta-label">Last Frame</span>
        <span class="meta-value">{{ formatTimestamp(lastProcessedFrame) }}</span>
      </div>
    </div>

    <div v-if="staleStreamWarning" class="health-banner banner-warning" data-testid="stale-stream-warning">
      {{ staleStreamWarning }}
    </div>
    <div v-if="stuckActiveWarning" class="health-banner banner-alert" data-testid="stuck-active-warning">
      {{ stuckActiveWarning }}
    </div>

    <div v-if="showTelemetryStrip" class="telemetry-strip" data-testid="telemetry-strip">
      <div v-if="hasEffectiveFps" class="telemetry-item" data-testid="telemetry-fps">
        <span class="telemetry-label">FPS</span>
        <span class="telemetry-value">{{ status.effective_fps!.toFixed(1) }}</span>
      </div>
      <div v-if="hasActiveTracks" class="telemetry-item" data-testid="telemetry-tracks">
        <span class="telemetry-label">Tracks</span>
        <span class="telemetry-value">{{ status.active_tracks }}</span>
      </div>
      <div v-if="luxDisplay" class="telemetry-item" data-testid="telemetry-lux">
        <span class="telemetry-label">Porch / Frame Lux</span>
        <span class="telemetry-value">{{ luxDisplay }}</span>
      </div>
      <div v-if="modelDisplay" class="telemetry-item" :title="status.model_name!" data-testid="telemetry-model">
        <span class="telemetry-label">Model</span>
        <span class="telemetry-value">{{ modelDisplay }}</span>
      </div>
      <div v-if="hasNearMissCount" class="telemetry-item" data-testid="telemetry-near-misses">
        <span class="telemetry-label">Near-Misses</span>
        <span class="telemetry-value">{{ status.near_miss_count }}</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { formatTime as formatTimestamp, parseTimestamp, formatDuration } from '../utils/formatTime'
import type { OccupancyStatus } from '../types'

const STALE_FRAME_MS = 30_000
const STUCK_ACTIVE_MS = 300_000

const props = withDefaults(
  defineProps<{
    status: OccupancyStatus
    nowMs?: number
  }>(),
  {
    status: () => ({
      is_someone_home: false,
      current_occupancy: 0,
      system_state: 'OFFLINE',
      last_updated: '',
      last_processed_frame: ''
    }),
    nowMs: () => Date.now()
  }
)

const isSomeoneHome = computed(() => props.status?.is_someone_home ?? false)
const occupantsCount = computed(() => props.status?.current_occupancy ?? 0)
const systemState = computed(() => props.status?.system_state ?? 'OFFLINE')
const lastUpdated = computed(() => props.status?.last_updated ?? '')
const lastProcessedFrame = computed(() => props.status?.last_processed_frame ?? '')

const isDefinedNumber = (val: unknown): val is number => typeof val === 'number' && !isNaN(val)

const hasEffectiveFps = computed(() => isDefinedNumber(props.status?.effective_fps))
const hasActiveTracks = computed(() => isDefinedNumber(props.status?.active_tracks))
const hasNearMissCount = computed(() => isDefinedNumber(props.status?.near_miss_count))

const luxDisplay = computed(() => {
  const roi = props.status?.roi_luminance
  const full = props.status?.full_luminance
  const hasRoi = isDefinedNumber(roi)
  const hasFull = isDefinedNumber(full)
  if (hasRoi && hasFull) return `${roi.toFixed(0)} / ${full.toFixed(0)}`
  if (hasRoi) return `${roi.toFixed(0)} / —`
  if (hasFull) return `— / ${full.toFixed(0)}`
  return ''
})

const modelDisplay = computed(() => {
  const raw = props.status?.model_name
  if (!raw) return ''
  const segments = raw.split(/[\\/]/)
  return segments[segments.length - 1]
})

const showTelemetryStrip = computed(() =>
  systemState.value !== 'OFFLINE' &&
  (hasEffectiveFps.value || hasActiveTracks.value || Boolean(luxDisplay.value) || Boolean(modelDisplay.value) || hasNearMissCount.value)
)

const stateDurationSeconds = computed(() => {
  if (systemState.value === 'OFFLINE') return null
  const changed = parseTimestamp(props.status?.state_changed_at)
  if (!changed) return null
  return Math.max(0, (props.nowMs - changed.getTime()) / 1000)
})

const stateDurationLabel = computed(() => {
  if (stateDurationSeconds.value === null) return ''
  return formatDuration(stateDurationSeconds.value)
})

const staleStreamWarning = computed(() => {
  if (systemState.value === 'OFFLINE') return ''
  if (props.status?.trigger_mode === 'event' && systemState.value === 'IDLE') return ''
  const lastFrame = parseTimestamp(lastProcessedFrame.value)
  if (!lastFrame) return ''
  const ageMs = props.nowMs - lastFrame.getTime()
  if (ageMs <= STALE_FRAME_MS) return ''
  return `Stream frame stale (${formatDuration(ageMs / 1000)} ago)`
})

const stuckActiveWarning = computed(() => {
  if (systemState.value !== 'ACTIVE') return ''
  if (stateDurationSeconds.value === null || stateDurationSeconds.value * 1000 <= STUCK_ACTIVE_MS) return ''
  return `ACTIVE continuously for ${formatDuration(stateDurationSeconds.value)} — check motion ROI or lighting`
})
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  margin-bottom: 24px;
}

.card-title {
  font-size: 18px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  color: var(--text-secondary);
}

/* Metric Display styles */
.metric-display {
  display: flex;
  justify-content: center;
  align-items: center;
  padding: 12px 0 24px;
}

.metric-circle {
  width: 140px;
  height: 140px;
  border-radius: var(--radius-full);
  border: 4px solid var(--border-color);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  background: rgba(255, 255, 255, 0.02);
  transition: all var(--transition-normal);
}

.metric-circle.occupied {
  border-color: var(--accent-success);
  box-shadow: var(--glow-success);
}

.metric-number {
  font-family: var(--font-display);
  font-size: 48px;
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
}

.metric-label {
  font-size: 11px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
}

/* Status badge pills */
.status-pill {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  padding: 4px 10px;
  border-radius: var(--radius-full);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.05em;
  border: 1px solid transparent;
}

.status-occupied {
  background: rgba(16, 185, 129, 0.1);
  color: var(--accent-success);
  border-color: rgba(16, 185, 129, 0.2);
}

.status-vacant {
  background: rgba(148, 163, 184, 0.1);
  color: var(--text-secondary);
  border-color: rgba(148, 163, 184, 0.2);
}

.status-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background-color: currentColor;
}

/* System State and metadata */
.system-meta {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-top: 1px solid var(--border-color);
  padding-top: 18px;
}

.meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 13px;
}

.meta-label {
  color: var(--text-secondary);
}

.meta-value {
  font-family: var(--font-sans);
  color: var(--text-primary);
  font-weight: 500;
}

.system-state-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 11px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
}

.state-offline {
  background: rgba(244, 63, 94, 0.1);
  color: var(--accent-danger);
  border-color: rgba(244, 63, 94, 0.2);
}

.state-idle {
  background: rgba(148, 163, 184, 0.1);
  color: var(--text-secondary);
  border-color: rgba(148, 163, 184, 0.2);
}

.state-active {
  background: rgba(99, 102, 241, 0.1);
  color: var(--accent-primary);
  border-color: rgba(99, 102, 241, 0.2);
  box-shadow: 0 0 10px rgba(99, 102, 241, 0.15);
}

.pulse-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background-color: var(--accent-primary);
  animation: pulse-active 1.5s infinite ease-in-out;
}

.state-badge-group {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.state-duration {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.health-banner {
  margin-top: 12px;
  padding: 8px 12px;
  border-radius: var(--radius-sm);
  font-size: 12px;
  font-weight: 500;
  border: 1px solid transparent;
}

.banner-warning {
  background: rgba(245, 158, 11, 0.12);
  color: var(--accent-warning);
  border-color: rgba(245, 158, 11, 0.35);
}

.banner-alert {
  background: rgba(244, 63, 94, 0.12);
  color: var(--accent-danger);
  border-color: rgba(244, 63, 94, 0.35);
}

.telemetry-strip {
  margin-top: 16px;
  padding-top: 14px;
  border-top: 1px solid var(--border-color);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(92px, 1fr));
  gap: 10px;
}

.telemetry-item {
  display: flex;
  flex-direction: column;
  gap: 2px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  padding: 6px 10px;
  min-width: 0;
}

.telemetry-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
  white-space: nowrap;
}

.telemetry-value {
  font-size: 13px;
  font-weight: 600;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}
</style>
