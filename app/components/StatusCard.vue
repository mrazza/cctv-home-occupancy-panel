<template>
  <div class="glass-card metric-card">
    <div class="status-hero-grid">
      <!-- Left: Animated SVG Occupancy Ring + Immediate Quick Adjust -->
      <div class="hero-ring-column">
        <div :class="['svg-ring-wrapper', { occupied: isSomeoneHome, active: systemState === 'ACTIVE' }]">
          <svg viewBox="0 0 120 120" class="occupancy-svg" aria-hidden="true">
            <circle cx="60" cy="60" r="52" class="ring-track" />
            <circle cx="60" cy="60" r="52" :class="['ring-progress', { occupied: isSomeoneHome }]" />
            <circle
              v-if="systemState === 'ACTIVE'"
              cx="60"
              cy="60"
              r="57"
              class="ring-orbit"
              data-testid="ring-orbit"
            />
          </svg>
          <div class="ring-center">
            <span class="metric-number" data-testid="occupants-count">{{ occupantsCount }}</span>
            <span class="metric-label">Occupants</span>
          </div>
        </div>

        <div class="quick-adjust-bar" aria-label="Quick occupancy adjust">
          <button
            type="button"
            class="quick-btn"
            :disabled="isOffline || occupantsCount <= 0"
            title="Remove 1 occupant"
            aria-label="Remove 1 occupant"
            data-testid="quick-dec-btn"
            @click="$emit('quick-adjust', -1)"
          >
            &minus;
          </button>
          <button
            type="button"
            class="quick-btn"
            :disabled="isOffline"
            title="Add 1 occupant"
            aria-label="Add 1 occupant"
            data-testid="quick-inc-btn"
            @click="$emit('quick-adjust', 1)"
          >
            &plus;
          </button>
        </div>
      </div>

      <!-- Right: Status Header, System State, Timestamps, Pipeline Badges -->
      <div class="hero-details-column">
        <div class="card-header">
          <h2 class="card-title">Household Status</h2>
          <span
            :class="['status-pill', isSomeoneHome ? 'status-occupied' : 'status-vacant']"
            data-testid="home-status-badge"
          >
            <span class="status-dot"></span>
            {{ isSomeoneHome ? 'OCCUPIED' : 'VACANT' }}
          </span>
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

        <div v-if="pipelineChips.length > 0" class="pipeline-chips" data-testid="pipeline-chips">
          <span v-for="chip in pipelineChips" :key="chip.label" class="pipeline-chip">
            <span class="chip-k">{{ chip.label }}</span>
            <span class="chip-v">{{ chip.value }}</span>
          </span>
        </div>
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
      <div v-if="hasActiveTracks" :class="['telemetry-item', { highlighted: status.active_tracks! > 0 }]" data-testid="telemetry-tracks">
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
    isOffline?: boolean
  }>(),
  {
    status: () => ({
      is_someone_home: false,
      current_occupancy: 0,
      system_state: 'OFFLINE',
      last_updated: '',
      last_processed_frame: ''
    }),
    nowMs: () => Date.now(),
    isOffline: false
  }
)

defineEmits<{
  (e: 'quick-adjust', delta: 1 | -1): void
}>()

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

const pipelineChips = computed(() => {
  const chips: { label: string; value: string }[] = []
  if (props.status?.crossing_mode) {
    chips.push({
      label: 'Mode',
      value: props.status.crossing_mode === 'doorway_corridor' ? 'Corridor' : props.status.crossing_mode === 'dual_zone' ? 'Dual-Zone' : props.status.crossing_mode
    })
  }
  if (props.status?.trigger_mode) {
    chips.push({ label: 'Trigger', value: props.status.trigger_mode })
  }
  if (props.status?.tracker_point) {
    chips.push({ label: 'Anchor', value: props.status.tracker_point })
  }
  return chips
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
.status-hero-grid {
  display: flex;
  align-items: center;
  gap: 24px;
}

@media (max-width: 600px) {
  .status-hero-grid {
    flex-direction: column;
    align-items: stretch;
  }

  .hero-ring-column {
    align-items: center;
  }
}

.hero-ring-column {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  flex-shrink: 0;
}

.svg-ring-wrapper {
  position: relative;
  width: 118px;
  height: 118px;
  display: flex;
  align-items: center;
  justify-content: center;
}

.occupancy-svg {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  transform: rotate(-90deg);
}

.ring-track {
  fill: rgba(255, 255, 255, 0.02);
  stroke: rgba(255, 255, 255, 0.08);
  stroke-width: 5;
}

.ring-progress {
  fill: none;
  stroke: var(--text-muted);
  stroke-width: 5;
  stroke-linecap: round;
  transition: stroke var(--transition-normal), filter var(--transition-normal);
}

.ring-progress.occupied {
  stroke: var(--accent-success);
  filter: drop-shadow(0 0 6px rgba(16, 185, 129, 0.55));
}

.ring-orbit {
  fill: none;
  stroke: var(--accent-primary);
  stroke-width: 1.5;
  stroke-dasharray: 12 20;
  opacity: 0.75;
  transform-origin: 60px 60px;
  animation: spin-slow 12s linear infinite;
}

.ring-center {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
}

.metric-number {
  font-family: var(--font-display);
  font-size: 42px;
  font-weight: 700;
  line-height: 1;
  color: var(--text-primary);
  font-variant-numeric: tabular-nums;
}

.metric-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: var(--text-muted);
  margin-top: 2px;
}

.quick-adjust-bar {
  display: inline-flex;
  gap: 8px;
}

.quick-btn {
  width: 32px;
  height: 26px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-color);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-primary);
  font-size: 16px;
  font-weight: 600;
  line-height: 1;
  cursor: pointer;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  transition: all var(--transition-fast);
}

.quick-btn:hover:not(:disabled) {
  background: rgba(99, 102, 241, 0.2);
  border-color: rgba(99, 102, 241, 0.45);
}

.quick-btn:disabled {
  opacity: 0.35;
  cursor: not-allowed;
}

.hero-details-column {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-secondary);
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
  background: rgba(16, 185, 129, 0.12);
  color: var(--accent-success);
  border-color: rgba(16, 185, 129, 0.25);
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
  gap: 8px;
  border-top: 1px solid var(--border-color);
  padding-top: 10px;
}

.meta-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12.5px;
  gap: 8px;
}

.meta-label {
  color: var(--text-secondary);
}

.meta-value {
  font-family: var(--font-sans);
  color: var(--text-primary);
  font-weight: 500;
  font-variant-numeric: tabular-nums;
  text-align: right;
}

.system-state-badge {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  font-size: 10.5px;
  font-weight: 700;
  padding: 2px 8px;
  border-radius: var(--radius-sm);
  border: 1px solid transparent;
}

.state-offline {
  background: rgba(244, 63, 94, 0.12);
  color: var(--accent-danger);
  border-color: rgba(244, 63, 94, 0.25);
}

.state-idle {
  background: rgba(148, 163, 184, 0.1);
  color: var(--text-secondary);
  border-color: rgba(148, 163, 184, 0.2);
}

.state-active {
  background: rgba(99, 102, 241, 0.12);
  color: var(--accent-primary);
  border-color: rgba(99, 102, 241, 0.25);
  box-shadow: 0 0 10px rgba(99, 102, 241, 0.18);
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

.pipeline-chips {
  display: flex;
  flex-wrap: wrap;
  gap: 6px;
}

.pipeline-chip {
  display: inline-flex;
  align-items: center;
  gap: 4px;
  font-size: 10.5px;
  padding: 2px 7px;
  border-radius: var(--radius-sm);
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
}

.chip-k {
  color: var(--text-muted);
  text-transform: uppercase;
  font-size: 9.5px;
  letter-spacing: 0.04em;
}

.chip-v {
  color: var(--text-secondary);
  font-weight: 600;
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
  margin-top: 14px;
  padding-top: 12px;
  border-top: 1px solid var(--border-color);
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(88px, 1fr));
  gap: 8px;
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

.telemetry-item.highlighted {
  border-color: rgba(99, 102, 241, 0.4);
  background: rgba(99, 102, 241, 0.08);
}

.telemetry-label {
  font-size: 9.5px;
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
