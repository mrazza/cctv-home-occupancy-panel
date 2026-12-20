<template>
  <div class="glass-card pulse-card" data-testid="activity-pulse-card">
    <div class="card-header">
      <div class="header-left">
        <h2 class="card-title">Activity Pulse</h2>
        <span v-if="occupiedPctLabel" class="occupied-pct-pill" data-testid="occupied-pct-pill">
          {{ occupiedPctLabel }}
        </span>
      </div>

      <div v-if="stats" class="window-toggle" role="group" aria-label="Stats window">
        <button
          type="button"
          :class="['window-btn', { active: statsWindow === '24h' }]"
          data-testid="window-24h-btn"
          @click="$emit('change-window', '24h')"
        >
          24h
        </button>
        <button
          type="button"
          :class="['window-btn', { active: statsWindow === '7d' }]"
          data-testid="window-7d-btn"
          @click="$emit('change-window', '7d')"
        >
          7d
        </button>
      </div>
      <span v-else class="fallback-badge" data-testid="pulse-fallback-badge">Today</span>
    </div>

    <div class="kpi-grid">
      <div class="kpi-tile kpi-enter" data-testid="kpi-enter">
        <span class="kpi-value">{{ counts.enter }}</span>
        <span class="kpi-label">Entered</span>
      </div>
      <div class="kpi-tile kpi-leave" data-testid="kpi-leave">
        <span class="kpi-value">{{ counts.leave }}</span>
        <span class="kpi-label">Left</span>
      </div>
      <div class="kpi-tile kpi-porch" data-testid="kpi-porch">
        <span class="kpi-value">{{ counts.porch_visit }}</span>
        <span class="kpi-label">Porch Visits</span>
      </div>
      <div class="kpi-tile kpi-reset" data-testid="kpi-resets">
        <span class="kpi-value">{{ counts.resets }}</span>
        <span class="kpi-label">Resets</span>
      </div>
    </div>

    <!-- Server occupancy timeline segments -->
    <div v-if="segmentBars.length > 0" class="timeline-strip-wrap" data-testid="pulse-segments">
      <div class="segments-bar">
        <div
          v-for="(seg, idx) in segmentBars"
          :key="idx"
          :class="['segment-block', seg.occupied ? 'seg-occupied' : 'seg-vacant']"
          :style="{ width: `${seg.widthPct}%` }"
          :title="seg.tooltip"
          data-testid="pulse-segment"
        ></div>
      </div>
      <div class="strip-labels">
        <span>{{ statsWindow === '7d' ? '7d ago' : '24h ago' }}</span>
        <span>Now</span>
      </div>
    </div>

    <!-- Client fallback: 24h event marker strip -->
    <div v-else class="timeline-strip-wrap" data-testid="pulse-event-strip">
      <div class="event-strip-track">
        <span
          v-for="marker in todayMarkers"
          :key="marker.id"
          :class="['event-marker', `marker-${marker.type}`]"
          :style="{ left: `${marker.leftPct}%` }"
          :title="marker.tooltip"
          data-testid="pulse-marker"
        ></span>
      </div>
      <div class="strip-labels">
        <span>00:00</span>
        <span>12:00</span>
        <span>24:00</span>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import { parseTimestamp, formatTime } from '../utils/formatTime'
import type { CctvEvent, OccupancyStats, StatsWindow } from '../types'

const props = withDefaults(
  defineProps<{
    stats?: OccupancyStats | null
    statsWindow?: StatsWindow
    events: CctvEvent[]
    nowMs?: number
  }>(),
  {
    stats: null,
    statsWindow: '24h',
    events: () => [],
    nowMs: () => Date.now()
  }
)

defineEmits<{
  (e: 'change-window', window: StatsWindow): void
}>()

const todayEvents = computed(() => {
  const startOfToday = new Date(props.nowMs).setHours(0, 0, 0, 0)
  return props.events.filter((evt) => {
    const dt = parseTimestamp(evt.timestamp)
    if (!dt) return false
    return new Date(dt).setHours(0, 0, 0, 0) === startOfToday
  })
})

const counts = computed(() => {
  if (props.stats?.counts) {
    const c = props.stats.counts
    return {
      enter: c.enter,
      leave: c.leave,
      porch_visit: c.porch_visit,
      resets: c.force_reset + c.inferred_enter
    }
  }
  let enter = 0
  let leave = 0
  let porch_visit = 0
  let resets = 0
  for (const evt of todayEvents.value) {
    if (evt.event_type === 'ENTER') enter++
    else if (evt.event_type === 'LEAVE') leave++
    else if (evt.event_type === 'PORCH_VISIT') porch_visit++
    else if (evt.event_type === 'FORCE_RESET' || evt.event_type === 'INFERRED_ENTER') resets++
  }
  return { enter, leave, porch_visit, resets }
})

const occupiedPctLabel = computed(() => {
  const summary = props.stats?.occupancy_summary
  if (!summary) return ''
  const total = summary.occupied_seconds + summary.vacant_seconds
  if (total <= 0) return ''
  return `Occupied ${Math.round((summary.occupied_seconds / total) * 100)}%`
})

const segmentBars = computed(() => {
  const segs = props.stats?.segments
  if (!segs || segs.length === 0) return []
  const durations = segs.map((s) => {
    const start = parseTimestamp(s.start)?.getTime() ?? 0
    const end = parseTimestamp(s.end)?.getTime() ?? 0
    return Math.max(1, end - start)
  })
  const totalMs = durations.reduce((acc, d) => acc + d, 0)
  return segs.map((s, idx) => ({
    occupied: s.is_someone_home,
    widthPct: (durations[idx]! / totalMs) * 100,
    tooltip: `${s.is_someone_home ? `Occupied (${s.occupancy})` : 'Vacant'}: ${formatTime(s.start)} – ${formatTime(s.end)}`
  }))
})

const todayMarkers = computed(() =>
  todayEvents.value.map((evt) => {
    const dt = parseTimestamp(evt.timestamp)!
    const mins = dt.getHours() * 60 + dt.getMinutes()
    return {
      id: evt.id,
      type: evt.event_type.toLowerCase(),
      leftPct: (mins / 1440) * 100,
      tooltip: `${evt.event_type} · ${formatTime(evt.timestamp)}`
    }
  })
)
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 10px;
  margin-bottom: 14px;
}

.header-left {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.card-title {
  font-size: 14px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-secondary);
}

.occupied-pct-pill,
.fallback-badge {
  font-size: 10px;
  font-weight: 600;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: rgba(16, 185, 129, 0.12);
  border: 1px solid rgba(16, 185, 129, 0.25);
  color: var(--accent-success);
  font-variant-numeric: tabular-nums;
}

.fallback-badge {
  background: rgba(255, 255, 255, 0.04);
  border-color: var(--border-color);
  color: var(--text-muted);
}

.window-toggle {
  display: inline-flex;
  gap: 4px;
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  padding: 2px;
}

.window-btn {
  font-size: 10.5px;
  font-weight: 600;
  padding: 2px 9px;
  border-radius: var(--radius-full);
  border: none;
  background: transparent;
  color: var(--text-muted);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.window-btn.active {
  background: var(--accent-primary);
  color: #fff;
}

.kpi-grid {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 10px;
  margin-bottom: 14px;
}

@media (max-width: 520px) {
  .kpi-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}

.kpi-tile {
  background: rgba(255, 255, 255, 0.03);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 10px 12px;
  display: flex;
  flex-direction: column;
  gap: 2px;
}

.kpi-value {
  font-family: var(--font-display);
  font-size: 20px;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  line-height: 1.1;
}

.kpi-enter .kpi-value { color: var(--accent-success); }
.kpi-leave .kpi-value { color: var(--accent-danger); }
.kpi-porch .kpi-value { color: var(--accent-info); }
.kpi-reset .kpi-value { color: var(--accent-warning); }

.kpi-label {
  font-size: 10px;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-muted);
}

.timeline-strip-wrap {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.segments-bar {
  display: flex;
  height: 12px;
  border-radius: var(--radius-full);
  overflow: hidden;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
}

.segment-block {
  height: 100%;
  transition: opacity var(--transition-fast);
}

.segment-block:hover {
  opacity: 0.8;
}

.seg-occupied {
  background: linear-gradient(90deg, rgba(16, 185, 129, 0.75), rgba(16, 185, 129, 0.95));
}

.seg-vacant {
  background: rgba(148, 163, 184, 0.14);
}

.event-strip-track {
  position: relative;
  height: 12px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
}

.event-marker {
  position: absolute;
  top: 1px;
  width: 6px;
  height: 8px;
  border-radius: 2px;
  transform: translateX(-50%);
  background: var(--text-secondary);
}

.marker-enter { background: var(--accent-success); }
.marker-leave { background: var(--accent-danger); }
.marker-porch_visit { background: var(--accent-info); }
.marker-inferred_enter { background: #a855f7; }
.marker-force_reset { background: var(--accent-warning); }

.strip-labels {
  display: flex;
  justify-content: space-between;
  font-size: 10px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}
</style>
