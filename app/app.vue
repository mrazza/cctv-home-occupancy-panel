<template>
  <div :class="['app-layout', ambientThemeClass]">
    <!-- Command Header -->
    <header class="app-header">
      <div class="header-container">
        <div class="logo-area">
          <img :src="'/favicon.png'" alt="Logo" class="logo-icon" data-testid="app-logo-icon" />
          <h1 class="logo-title" data-testid="app-logo-title">{{ panelTitle }}</h1>
          <div class="header-chips" v-if="modeChipLabel || sseConnected || daemonVersion">
            <span v-if="modeChipLabel" class="header-chip" data-testid="header-mode-chip">{{ modeChipLabel }}</span>
            <span v-if="sseConnected" class="header-chip chip-live" data-testid="header-sse-chip">SSE Live</span>
            <span v-if="daemonVersion" class="header-chip" data-testid="header-version-chip">v{{ daemonVersion }}</span>
          </div>
        </div>

        <div class="header-meta">
          <span
            v-if="isOffline && offlineDiagnostics"
            class="offline-diagnostics-pill"
            :title="offlineDiagnostics.message"
            data-testid="offline-diagnostics"
          >
            {{ offlineDiagnosticsSummary }}
          </span>

          <button
            type="button"
            :class="['header-icon-btn', { active: alertsEnabled }]"
            :aria-pressed="alertsEnabled"
            :title="alertsEnabled ? 'Mute presence alerts' : 'Enable presence chimes & notifications'"
            aria-label="Toggle presence alerts"
            data-testid="alerts-toggle-btn"
            @click="toggleAlerts"
          >
            <svg v-if="alertsEnabled" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="header-icon">
              <path d="M18 8A6 6 0 006 8c0 7-3 9-3 9h18s-3-2-3-9" />
              <path d="M13.73 21a2 2 0 01-3.46 0" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="header-icon">
              <path d="M13.73 21a2 2 0 01-3.46 0" />
              <path d="M18.63 13A17.89 17.89 0 0118 8" />
              <path d="M6.26 6.26A5.86 5.86 0 006 8c0 7-3 9-3 9h14" />
              <path d="M18 8a6 6 0 00-9.33-5" />
              <line x1="1" y1="1" x2="23" y2="23" />
            </svg>
          </button>

          <button
            type="button"
            class="header-icon-btn"
            :title="isFullscreen ? 'Exit fullscreen' : 'Enter fullscreen kiosk mode'"
            aria-label="Toggle fullscreen"
            data-testid="fullscreen-toggle-btn"
            @click="toggleFullscreen"
          >
            <svg v-if="isFullscreen" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="header-icon">
              <path d="M8 3v3a2 2 0 01-2 2H3m18 0h-3a2 2 0 01-2-2V3m0 18v-3a2 2 0 012-2h3M3 16h3a2 2 0 012 2v3" />
            </svg>
            <svg v-else viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="header-icon">
              <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
            </svg>
          </button>

          <div class="connection-menu">
            <button
              type="button"
              class="connection-status-btn"
              :aria-expanded="showDiagnostics"
              data-testid="connection-status-btn"
              @click="showDiagnostics = !showDiagnostics"
            >
              <span
                :class="['pulse-indicator', isOffline ? 'indicator-offline' : 'indicator-online']"
                data-testid="header-pulse-indicator"
              ></span>
              <span
                :class="['meta-status-text', { 'status-offline': isOffline }]"
                data-testid="header-status-text"
              >
                {{ isOffline ? 'SYSTEM OFFLINE' : 'SYSTEM CONNECTED' }}
              </span>
            </button>

            <div
              v-if="showDiagnostics"
              class="diagnostics-popover animate-fade-in"
              role="region"
              aria-label="Connection Diagnostics"
              data-testid="diagnostics-popover"
            >
              <div class="diag-row">
                <span class="diag-label">Transport</span>
                <span class="diag-value">{{ sseConnected ? 'SSE Push' : 'HTTP Polling' }}</span>
              </div>
              <div class="diag-row" v-if="lastPollLatencyMs !== null">
                <span class="diag-label">Poll Latency</span>
                <span class="diag-value">{{ lastPollLatencyMs }} ms</span>
              </div>
              <div class="diag-row" v-if="lastSuccessAt">
                <span class="diag-label">Last OK</span>
                <span class="diag-value">{{ formatTime(lastSuccessAt) }}</span>
              </div>
              <div class="diag-row" v-if="uptimeLabel">
                <span class="diag-label">Daemon Uptime</span>
                <span class="diag-value">{{ uptimeLabel }}</span>
              </div>
              <div class="diag-row" v-if="storageTotalMb !== null">
                <span class="diag-label">Media Storage</span>
                <span class="diag-value">{{ storageTotalMb.toFixed(1) }} MB</span>
              </div>
              <div class="diag-error" v-if="offlineDiagnostics">
                {{ offlineDiagnostics.message }}
              </div>
              <button
                type="button"
                class="btn btn-secondary diag-retry-btn"
                data-testid="retry-connection-btn"
                @click="handleRetry"
              >
                Retry Now
              </button>
            </div>
          </div>
        </div>
      </div>
    </header>

    <!-- Main Content Grid -->
    <main class="app-main">
      <div class="dashboard-grid">
        <!-- Left Side: Hero Status, Live Video Feed, and Activity Pulse -->
        <div class="dashboard-left">
          <div class="left-column-grid">
            <StatusCard
              :status="status"
              :now-ms="nowMs"
              :is-offline="isOffline"
              @quick-adjust="handleQuickAdjust"
            />
            <LiveFeedCard :status="status" />
            <ActivityPulseCard
              :stats="stats"
              :stats-window="statsWindow"
              :events="events"
              :now-ms="nowMs"
              @change-window="fetchStats"
            />
          </div>
        </div>

        <!-- Right Side: Reset Override Form and Activity Timeline -->
        <div class="dashboard-right">
          <div class="right-column-layout">
            <ResetForm
              :initial-is-home="status.is_someone_home"
              :initial-occupant-count="status.current_occupancy"
              :disabled="isOffline"
              @submit="handleReconcile"
            />
            <EventTimeline
              :events="events"
              :limit="eventsLimit"
              :total-count="eventsTotalCount"
              :current-session-id="status.current_session_id"
              :near-misses="nearMisses"
              :near-misses-total-count="nearMissesTotalCount"
              :near-misses-loading="nearMissesLoading"
              :near-misses-unavailable="nearMissesUnavailable"
              :near-misses-error="nearMissesError"
              :near-miss-count="status.near_miss_count"
              :crossing-mode="status.crossing_mode"
              :low-light-threshold="lowLightThreshold"
              @view-snapshot="openLightbox"
              @load-more="handleLoadMore"
              @filter-change="setEventFilter"
              @fetch-near-misses="fetchNearMisses"
              @label-near-miss="labelNearMiss"
              @delete-near-miss="deleteNearMiss"
            />
          </div>
        </div>
      </div>
    </main>

    <!-- Global Toast Notifications Overlay -->
    <ToastNotification
      :toasts="toasts"
      @dismiss="dismissToast"
    />

    <!-- Global Snapshot Inspection Lightbox Overlay -->
    <SnapshotLightbox
      :is-open="lightbox.isOpen"
      :image-src="lightbox.imageSrc"
      :video-src="lightbox.videoSrc"
      :title="lightbox.title"
      :subtitle="lightbox.subtitle"
      :meta-pills="lightbox.metaPills"
      :trajectory="lightbox.trajectory"
      :geometry="daemonConfig?.geometry ?? null"
      :has-prev="lightboxIndex > 0"
      :has-next="lightboxIndex < lightboxItems.length - 1"
      :gallery-position="galleryPosition"
      @navigate="navigateLightbox"
      @close="closeLightbox"
    />
  </div>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted } from 'vue'
import { useSafeConfig } from './composables/useSafeConfig'
import { useOccupancy } from './composables/useOccupancy'
import { formatTime, formatDuration } from './utils/formatTime'

const config = useSafeConfig()
const panelTitle = config.public.panelTitle

const {
  status,
  isOffline,
  offlineDiagnostics,
  lastSuccessAt,
  lastPollLatencyMs,
  sseConnected,
  nowMs,
  events,
  eventsLimit,
  eventsTotalCount,
  stats,
  statsWindow,
  daemonConfig,
  nearMisses,
  nearMissesTotalCount,
  nearMissesLoading,
  nearMissesUnavailable,
  nearMissesError,
  alertsEnabled,
  toasts,
  lightbox,
  lightboxItems,
  lightboxIndex,
  fetchStats,
  fetchNearMisses,
  labelNearMiss,
  deleteNearMiss,
  setEventFilter,
  handleLoadMore,
  handleReconcile,
  handleQuickAdjust,
  retryConnection,
  toggleAlerts,
  addToast,
  dismissToast,
  openLightbox,
  navigateLightbox,
  closeLightbox
} = useOccupancy()

const showDiagnostics = ref(false)
const isFullscreen = ref(false)

const ambientThemeClass = computed(() => {
  if (isOffline.value) return 'theme-offline'
  return status.value.is_someone_home ? 'theme-occupied' : 'theme-vacant'
})

const modeChipLabel = computed(() => {
  const mode = status.value.crossing_mode ?? daemonConfig.value?.crossing_mode
  if (mode === 'doorway_corridor') return 'Corridor'
  if (mode === 'dual_zone') return 'Dual-Zone'
  return ''
})

const daemonVersion = computed(() =>
  status.value.daemon_version ?? daemonConfig.value?.daemon_version ?? ''
)

const lowLightThreshold = computed(() =>
  daemonConfig.value?.thresholds?.low_light_luminance ?? 50
)

const uptimeLabel = computed(() => {
  const secs = status.value.uptime_seconds ?? daemonConfig.value?.uptime_seconds
  return typeof secs === 'number' && secs >= 0 ? formatDuration(secs) : ''
})

const storageTotalMb = computed(() => {
  const s = daemonConfig.value?.health?.storage_mb
  if (!s) return null
  return (s.snapshots ?? 0) + (s.clips ?? 0) + (s.near_misses ?? 0)
})

const galleryPosition = computed(() =>
  lightboxItems.value.length > 1 ? `${lightboxIndex.value + 1} / ${lightboxItems.value.length}` : ''
)

const offlineDiagnosticsSummary = computed(() => {
  const diag = offlineDiagnostics.value!
  const reason = diag.isTimeout
    ? 'Timeout'
    : diag.statusCode
      ? `HTTP ${diag.statusCode}`
      : 'Error'
  const lastOk = diag.lastSuccessAt ? ` · Last OK: ${formatTime(diag.lastSuccessAt)}` : ''
  return `${diag.endpoint} (${reason})${lastOk}`
})

const handleRetry = async () => {
  await retryConnection()
  showDiagnostics.value = false
}

const syncFullscreen = () => {
  isFullscreen.value = Boolean(document.fullscreenElement)
}

const toggleFullscreen = async () => {
  if (!document.fullscreenElement) {
    await document.documentElement.requestFullscreen?.()
    isFullscreen.value = true
  } else {
    await document.exitFullscreen?.()
    isFullscreen.value = false
  }
}

onMounted(() => {
  document.addEventListener('fullscreenchange', syncFullscreen)
})

onUnmounted(() => {
  document.removeEventListener('fullscreenchange', syncFullscreen)
})
</script>

<style scoped>
/* Header style tokens */
.app-header {
  border-bottom: 1px solid var(--border-color);
  background: rgba(9, 9, 15, 0.78);
  backdrop-filter: blur(14px);
  -webkit-backdrop-filter: blur(14px);
  position: sticky;
  top: 0;
  z-index: 100;
  padding: 12px 24px;
}

.header-container {
  max-width: 1460px;
  margin: 0 auto;
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 12px;
  flex-wrap: wrap;
}

.logo-area {
  display: flex;
  align-items: center;
  gap: 10px;
  flex-wrap: wrap;
}

.logo-icon {
  width: 24px;
  height: 24px;
  object-fit: contain;
  filter: drop-shadow(0 0 8px rgba(99, 102, 241, 0.6));
  animation: pulse-active 2.5s infinite ease-in-out;
}

.logo-title {
  font-size: 18px;
  font-weight: 700;
  letter-spacing: 0.05em;
  background: linear-gradient(to right, var(--text-primary), var(--text-secondary));
  -webkit-background-clip: text;
  -webkit-text-fill-color: transparent;
}

.header-chips {
  display: inline-flex;
  align-items: center;
  gap: 6px;
}

.header-chip {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.04em;
  text-transform: uppercase;
  padding: 2px 8px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
}

.header-chip.chip-live {
  color: var(--accent-success);
  border-color: rgba(16, 185, 129, 0.35);
  background: rgba(16, 185, 129, 0.12);
}

.header-meta {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.08em;
  color: var(--text-secondary);
}

.header-icon-btn {
  width: 30px;
  height: 30px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-color);
  background: rgba(255, 255, 255, 0.04);
  color: var(--text-secondary);
  display: inline-flex;
  align-items: center;
  justify-content: center;
  cursor: pointer;
  transition: all var(--transition-fast);
}

.header-icon-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.header-icon-btn.active {
  color: var(--accent-primary);
  border-color: rgba(99, 102, 241, 0.45);
  background: rgba(99, 102, 241, 0.15);
}

.header-icon {
  width: 14px;
  height: 14px;
}

.connection-menu {
  position: relative;
}

.connection-status-btn {
  display: inline-flex;
  align-items: center;
  gap: 8px;
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-full);
  padding: 5px 12px;
  cursor: pointer;
  color: inherit;
  font: inherit;
  letter-spacing: 0.08em;
  transition: all var(--transition-fast);
}

.connection-status-btn:hover {
  background: rgba(255, 255, 255, 0.09);
  border-color: rgba(255, 255, 255, 0.18);
}

.pulse-indicator {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  animation: pulse-active 2s infinite ease-in-out;
  transition: background-color var(--transition-normal), box-shadow var(--transition-normal);
}

.pulse-indicator.indicator-online {
  background-color: var(--accent-success);
  box-shadow: var(--glow-success);
}

.pulse-indicator.indicator-offline {
  background-color: var(--accent-danger);
  box-shadow: var(--glow-danger);
}

.meta-status-text {
  transition: color var(--transition-normal);
}

.meta-status-text.status-offline {
  color: var(--accent-danger);
}

.offline-diagnostics-pill {
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.02em;
  color: var(--accent-warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.3);
  border-radius: var(--radius-full);
  padding: 3px 9px;
  white-space: nowrap;
}

.diagnostics-popover {
  position: absolute;
  right: 0;
  top: calc(100% + 8px);
  width: 260px;
  background: rgba(17, 17, 29, 0.96);
  backdrop-filter: blur(18px);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-md);
  padding: 14px;
  box-shadow: var(--shadow-lg);
  display: flex;
  flex-direction: column;
  gap: 8px;
  z-index: 200;
  letter-spacing: 0.01em;
}

.diag-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  font-size: 12px;
}

.diag-label {
  color: var(--text-muted);
  font-weight: 500;
}

.diag-value {
  color: var(--text-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.diag-error {
  font-size: 11px;
  color: var(--accent-warning);
  background: rgba(245, 158, 11, 0.12);
  border: 1px solid rgba(245, 158, 11, 0.25);
  border-radius: var(--radius-sm);
  padding: 6px 8px;
}

.diag-retry-btn {
  margin-top: 4px;
  padding: 6px 12px;
  font-size: 12px;
  width: 100%;
}

/* Dashboard spacing setup */
.app-main {
  flex-grow: 1;
  max-width: 1460px;
  width: 100%;
  margin: 0 auto;
  padding: 20px 24px 32px;
}

.left-column-grid,
.right-column-layout {
  display: flex;
  flex-direction: column;
  gap: 20px;
}
</style>
