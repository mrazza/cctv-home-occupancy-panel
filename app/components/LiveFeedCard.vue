<template>
  <div class="glass-card stream-card">
    <div class="card-header">
      <h2 class="card-title">Live Video Feed</h2>
      <div class="stream-controls">
        <label class="toggle-control" :title="zonesTooltip" data-testid="tripwire-toggle-label">
          <input type="checkbox" v-model="showTripwire" @change="onPreferencesChange" />
          <span class="toggle-slider"></span>
          <span class="toggle-label">Zones</span>
        </label>
        <label class="toggle-control" :title="roiTooltip" data-testid="roi-toggle-label">
          <input type="checkbox" v-model="showRoi" @change="onPreferencesChange" />
          <span class="toggle-slider"></span>
          <span class="toggle-label">ROI</span>
        </label>
        <label class="toggle-control" :title="enhanceTooltip" data-testid="enhance-toggle-label">
          <input type="checkbox" v-model="showEnhancement" @change="onPreferencesChange" />
          <span class="toggle-slider"></span>
          <span class="toggle-label">Enhance</span>
        </label>
        <label class="toggle-control" title="Continuous MJPEG video stream" data-testid="mjpeg-toggle-label">
          <input type="checkbox" v-model="useMjpeg" @change="onPreferencesChange" />
          <span class="toggle-slider"></span>
          <span class="toggle-label">Stream</span>
        </label>
      </div>
    </div>

    <div class="feed-toolbar">
      <button
        type="button"
        class="toolbar-btn"
        :aria-pressed="isPaused"
        data-testid="feed-pause-btn"
        @click="togglePause"
      >
        {{ isPaused ? 'Resume' : 'Pause' }}
      </button>

      <select
        v-if="!useMjpeg"
        v-model.number="refreshRateMs"
        class="rate-select"
        aria-label="Frame refresh rate"
        data-testid="feed-rate-select"
        @change="onRateChange"
      >
        <option :value="1000">1s</option>
        <option :value="2000">2s</option>
        <option :value="5000">5s</option>
      </select>

      <a
        :href="downloadHref"
        :download="downloadFilename"
        class="toolbar-btn"
        data-testid="feed-download-btn"
        @click="refreshDownloadFilename"
      >
        Save Frame
      </a>
    </div>

    <div
      class="video-container"
      role="button"
      tabindex="0"
      aria-label="Expand live video feed"
      @click="openExpanded"
      @keydown.enter="openExpanded"
      @keydown.space.prevent="openExpanded"
      data-testid="live-feed-container"
    >
      <img
        v-if="!isExpanded || !useMjpeg"
        :src="displayedSrc"
        alt="CCTV Live Stream Feed"
        class="video-feed"
        @error="handleImageError"
        @load="handleImageLoad"
        data-testid="live-feed-img"
      />
      <div v-if="imageError" class="video-error-overlay" data-testid="stream-error-overlay">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="error-icon">
          <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
          <line x1="12" y1="9" x2="12" y2="13" />
          <line x1="12" y1="17" x2="12.01" y2="17" />
        </svg>
        <p>Camera Stream Offline</p>
      </div>
      <div class="video-expand-hover-hint">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="expand-icon-hint">
          <path d="M15 3h6v6M9 21H3v-6M21 3l-7 7M3 21l7-7" />
        </svg>
        <span>Expand Feed</span>
      </div>
      <div :class="['video-overlay-badge', hudBadgeClass]" data-testid="feed-hud-badge">
        <span v-if="hudBadgePulsing" class="live-dot"></span>
        {{ hudBadgeLabel }}
      </div>
      <div v-if="showHudChips" class="video-hud-right" data-testid="feed-hud-chips">
        <span v-if="hasActiveTracksHud" class="hud-chip" data-testid="hud-tracks-chip">
          Tracks: {{ status.active_tracks }}
        </span>
        <span v-if="isLowLightHud" class="hud-chip chip-warn" data-testid="hud-low-light-chip">
          Low-Light
        </span>
      </div>
    </div>

    <div v-if="showTripwire || showRoi" class="zone-legend-bar" data-testid="inline-zone-legend">
      <template v-if="showTripwire && isCorridorMode">
        <span class="legend-title">Corridor:</span>
        <span class="legend-item"><span class="legend-dot green"></span>Doorway (+1)</span>
        <span class="legend-item"><span class="legend-dot orange"></span>Approach (-1)</span>
      </template>
      <template v-else-if="showTripwire">
        <span class="legend-title">Dual-Zone:</span>
        <span class="legend-item"><span class="legend-dot green"></span>Inside (+1)</span>
        <span class="legend-item"><span class="legend-dot amber"></span>Threshold (0)</span>
        <span class="legend-item"><span class="legend-dot orange"></span>Outside (-1)</span>
        <span class="legend-item"><span class="legend-dot red"></span>Anchor</span>
      </template>
      <span v-if="showRoi || (showTripwire && isCorridorMode)" class="legend-item"><span class="legend-dot cyan"></span>Detection ROI</span>
      <span v-if="showRoi" class="legend-item"><span class="legend-dot yellow"></span>Motion ROI</span>
    </div>
  </div>

  <!-- Teleport Expanded Live Feed Overlay -->
  <Teleport to="body">
    <Transition name="lightbox">
      <div
        v-if="isExpanded"
        class="overlay-backdrop"
        @click.self="closeExpanded"
        role="dialog"
        aria-modal="true"
        aria-label="Expanded Live Video Feed"
        data-testid="expanded-feed-overlay"
      >
        <button
          class="overlay-close-btn"
          @click="closeExpanded"
          aria-label="Close Expanded Feed"
          data-testid="expanded-feed-close"
        >
          &times;
        </button>

        <div class="overlay-content animate-zoom expanded-video-content">
          <div class="expanded-video-header">
            <h3 class="expanded-video-title">
              <span v-if="hudBadgePulsing" class="live-dot-pulse"></span>
              LIVE VIDEO FEED
            </h3>
            <div class="stream-controls in-overlay">
              <label class="toggle-control" :title="zonesTooltip" data-testid="expanded-tripwire-toggle-label">
                <input type="checkbox" v-model="showTripwire" @change="onPreferencesChange" />
                <span class="toggle-slider"></span>
                <span class="toggle-label">Zones</span>
              </label>
              <label class="toggle-control" :title="roiTooltip" data-testid="expanded-roi-toggle-label">
                <input type="checkbox" v-model="showRoi" @change="onPreferencesChange" />
                <span class="toggle-slider"></span>
                <span class="toggle-label">ROI</span>
              </label>
              <label class="toggle-control" :title="enhanceTooltip" data-testid="expanded-enhance-toggle-label">
                <input type="checkbox" v-model="showEnhancement" @change="onPreferencesChange" />
                <span class="toggle-slider"></span>
                <span class="toggle-label">Enhance</span>
              </label>
            </div>
          </div>

          <div v-if="showTripwire || showRoi" class="zone-legend-bar" data-testid="zone-legend">
            <template v-if="showTripwire && isCorridorMode">
              <span class="legend-title">Corridor:</span>
              <span class="legend-item"><span class="legend-dot green"></span>Doorway (+1)</span>
              <span class="legend-item"><span class="legend-dot orange"></span>Approach (-1)</span>
            </template>
            <template v-else-if="showTripwire">
              <span class="legend-title">Dual-Zone:</span>
              <span class="legend-item"><span class="legend-dot green"></span>Inside (+1)</span>
              <span class="legend-item"><span class="legend-dot amber"></span>Threshold (0)</span>
              <span class="legend-item"><span class="legend-dot orange"></span>Outside (-1)</span>
              <span class="legend-item"><span class="legend-dot red"></span>Anchor</span>
            </template>
            <span v-if="showRoi || (showTripwire && isCorridorMode)" class="legend-item"><span class="legend-dot cyan"></span>Detection ROI</span>
            <span v-if="showRoi" class="legend-item"><span class="legend-dot yellow"></span>Motion ROI</span>
          </div>

          <div class="expanded-image-container">
            <img
              :src="displayedSrc"
              alt="CCTV Live Stream Feed (Expanded)"
              class="expanded-video-feed"
              @error="handleImageError"
              @load="handleImageLoad"
              data-testid="expanded-feed-img"
            />
            <div v-if="imageError" class="video-error-overlay expanded" data-testid="expanded-stream-error-overlay">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" class="error-icon big">
                <path d="M10.29 3.86L1.82 18a2 2 0 001.71 3h16.94a2 2 0 001.71-3L13.71 3.86a2 2 0 00-3.42 0z" />
                <line x1="12" y1="9" x2="12" y2="13" />
                <line x1="12" y1="17" x2="12.01" y2="17" />
              </svg>
              <p>Camera Stream Offline</p>
            </div>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, onMounted, onUnmounted, watch } from 'vue'
import { useSafeConfig } from '../composables/useSafeConfig'
import type { OccupancyStatus } from '../types'

const PREFS_KEY = 'cctv-panel:feed-prefs'

const props = withDefaults(
  defineProps<{
    status: OccupancyStatus
  }>(),
  {
    status: () => ({
      is_someone_home: false,
      current_occupancy: 0,
      system_state: 'OFFLINE',
      last_updated: '',
      last_processed_frame: ''
    })
  }
)

const config = useSafeConfig()
const defaultRefreshInterval = config.public.cctvRefreshInterval

function loadPrefs() {
  try {
    const raw = globalThis.localStorage?.getItem(PREFS_KEY)
    if (!raw) return null
    return JSON.parse(raw)
  } catch {
    return null
  }
}

function savePrefs() {
  try {
    globalThis.localStorage?.setItem(PREFS_KEY, JSON.stringify({
      showTripwire: showTripwire.value,
      showRoi: showRoi.value,
      showEnhancement: showEnhancement.value,
      useMjpeg: useMjpeg.value,
      refreshRateMs: refreshRateMs.value
    }))
  } catch {
    // Ignore storage errors
  }
}

const saved = loadPrefs()
const showTripwire = ref<boolean>(saved?.showTripwire ?? false)
const showRoi = ref<boolean>(saved?.showRoi ?? false)
const showEnhancement = ref<boolean>(saved?.showEnhancement ?? false)
const useMjpeg = ref<boolean>(saved?.useMjpeg ?? false)
const refreshRateMs = ref<number>(saved?.refreshRateMs ?? defaultRefreshInterval)
const isPaused = ref<boolean>(false)

const displayedSrc = ref('/api/frame')
const imageError = ref(false)
const isExpanded = ref(false)

let refreshInterval: ReturnType<typeof setInterval> | null = null
let isPreloading = false

const isCorridorMode = computed(() => props.status?.crossing_mode === 'doorway_corridor')
const zonesTooltip = computed(() =>
  isCorridorMode.value ? 'Approach / Doorway Zones & Detection ROI' : 'Tripwire / Dead Zone'
)
const roiTooltip = 'Motion & Detection ROI'
const enhanceTooltip = 'Low-Light Contrast Preview (display only)'

const hudBadgeLabel = computed(() => {
  if (imageError.value || props.status?.system_state === 'OFFLINE') return 'OFFLINE'
  if (isPaused.value) return 'PAUSED'
  if (props.status?.system_state === 'IDLE' && !useMjpeg.value) return 'IDLE'
  return 'LIVE'
})

const hudBadgePulsing = computed(() => hudBadgeLabel.value === 'LIVE')
const hudBadgeClass = computed(() => `badge-${hudBadgeLabel.value.toLowerCase()}`)

const hasActiveTracksHud = computed(() =>
  typeof props.status?.active_tracks === 'number' && props.status.active_tracks > 0
)
const isLowLightHud = computed(() =>
  typeof props.status?.roi_luminance === 'number' && props.status.roi_luminance < 50
)
const showHudChips = computed(() => !imageError.value && (hasActiveTracksHud.value || isLowLightHud.value))

const buildQueryString = (includeTimestamp: boolean) => {
  const params = new URLSearchParams()
  if (includeTimestamp) params.set('t', String(Date.now()))
  if (showTripwire.value) params.set('draw_tripwire', 'true')
  if (showRoi.value) params.set('draw_roi', 'true')
  if (showEnhancement.value) params.set('enhance_low_light', 'true')
  return params.toString()
}

const downloadHref = computed(() => {
  const qs = buildQueryString(false)
  return qs ? `/api/frame?${qs}` : '/api/frame'
})
const makeDownloadFilename = () =>
  `cctv-frame-${new Date().toISOString().replace(/[:.]/g, '-')}.jpg`
const downloadFilename = ref(makeDownloadFilename())
const refreshDownloadFilename = () => {
  downloadFilename.value = makeDownloadFilename()
}

const loadNextFrame = (force = false) => {
  if (isPaused.value && !force) return
  if (useMjpeg.value) {
    displayedSrc.value = `/api/stream/mjpeg?${buildQueryString(true)}`
    return
  }
  if (isPreloading && !force) return
  const nextSrc = `/api/frame?${buildQueryString(true)}`
  isPreloading = true
  const preloader = new Image()
  preloader.onload = () => {
    displayedSrc.value = nextSrc
    imageError.value = false
    isPreloading = false
  }
  preloader.onerror = () => {
    imageError.value = true
    isPreloading = false
  }
  preloader.src = nextSrc
}

const startTimer = () => {
  if (refreshInterval) clearInterval(refreshInterval)
  refreshInterval = setInterval(() => {
    if (document.hidden || isPaused.value || useMjpeg.value) return
    loadNextFrame()
  }, refreshRateMs.value)
}

const onPreferencesChange = () => {
  savePrefs()
  imageError.value = false
  loadNextFrame(true)
}

const onRateChange = () => {
  savePrefs()
  startTimer()
}

const togglePause = () => {
  isPaused.value = !isPaused.value
  if (!isPaused.value) {
    loadNextFrame(true)
  }
}

const handleImageError = () => {
  if (useMjpeg.value) {
    useMjpeg.value = false
    savePrefs()
    loadNextFrame(true)
    return
  }
  imageError.value = true
}

const handleImageLoad = () => {
  imageError.value = false
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (e.key === 'Escape' && isExpanded.value) {
    closeExpanded()
  }
}

const openExpanded = () => {
  isExpanded.value = true
  window.addEventListener('keydown', handleKeyDown)
}

const closeExpanded = () => {
  isExpanded.value = false
  window.removeEventListener('keydown', handleKeyDown)
}

const handleVisibilityChange = () => {
  if (!document.hidden && !isPaused.value && !useMjpeg.value) {
    loadNextFrame(true)
  }
}

onMounted(() => {
  loadNextFrame(true)
  startTimer()
  document.addEventListener('visibilitychange', handleVisibilityChange)
})

onUnmounted(() => {
  clearInterval(refreshInterval!)
  window.removeEventListener('keydown', handleKeyDown)
  document.removeEventListener('visibilitychange', handleVisibilityChange)
})

watch(() => props.status, () => {
  if (imageError.value) {
    loadNextFrame(true)
  }
}, { deep: true })
</script>

<style scoped>
.card-header {
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px 14px;
  margin-bottom: 12px;
}

.card-title {
  font-size: 15px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.06em;
  color: var(--text-secondary);
  white-space: nowrap;
  flex-shrink: 0;
}

.feed-toolbar {
  display: flex;
  align-items: center;
  gap: 8px;
  margin-bottom: 12px;
}

.toolbar-btn,
.rate-select {
  font-family: var(--font-sans);
  font-size: 11px;
  font-weight: 600;
  color: var(--text-secondary);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  padding: 4px 10px;
  cursor: pointer;
  text-decoration: none;
  transition: all var(--transition-fast);
}

.toolbar-btn:hover,
.rate-select:hover {
  background: rgba(255, 255, 255, 0.09);
  color: var(--text-primary);
}

.rate-select option {
  background: var(--bg-secondary);
  color: var(--text-primary);
}

/* Video Feed card styles */
.video-container {
  position: relative;
  width: 100%;
  aspect-ratio: 16/9;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: #000;
  border: 1px solid var(--border-color);
  box-shadow: inset 0 2px 10px rgba(0, 0, 0, 0.8);
  cursor: pointer;
  transition: border-color var(--transition-normal), box-shadow var(--transition-normal);
}

.video-container:hover {
  border-color: rgba(99, 102, 241, 0.4);
  box-shadow: var(--shadow-md), inset 0 2px 10px rgba(0, 0, 0, 0.8);
}

.video-feed {
  width: 100%;
  height: 100%;
  object-fit: cover;
  display: block;
}

.video-error-overlay {
  position: absolute;
  inset: 0;
  background: rgba(10, 10, 15, 0.94);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 10px;
  color: var(--text-muted);
}

.error-icon {
  width: 44px;
  height: 44px;
  color: var(--accent-danger);
}

.video-overlay-badge {
  position: absolute;
  top: 10px;
  left: 10px;
  display: inline-flex;
  align-items: center;
  gap: 6px;
  background: rgba(9, 9, 15, 0.78);
  backdrop-filter: blur(4px);
  padding: 4px 8px;
  border-radius: var(--radius-sm);
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.1em;
  border: 1px solid var(--border-glass);
  color: var(--text-primary);
}

.video-overlay-badge.badge-offline {
  color: var(--accent-danger);
  border-color: rgba(244, 63, 94, 0.35);
}

.video-overlay-badge.badge-paused {
  color: var(--accent-warning);
  border-color: rgba(245, 158, 11, 0.35);
}

.video-overlay-badge.badge-idle {
  color: var(--text-secondary);
}

.live-dot {
  width: 6px;
  height: 6px;
  border-radius: var(--radius-full);
  background-color: var(--accent-danger);
  box-shadow: var(--glow-danger);
  animation: pulse-active 1.2s infinite ease-in-out;
}

.video-hud-right {
  position: absolute;
  top: 10px;
  right: 10px;
  display: flex;
  gap: 6px;
}

.hud-chip {
  font-size: 10px;
  font-weight: 600;
  color: var(--text-primary);
  background: rgba(9, 9, 15, 0.78);
  backdrop-filter: blur(4px);
  border: 1px solid var(--border-glass);
  border-radius: var(--radius-sm);
  padding: 3px 7px;
  font-variant-numeric: tabular-nums;
}

.hud-chip.chip-warn {
  color: var(--accent-warning);
  border-color: rgba(245, 158, 11, 0.4);
}

/* Video Control toggles */
.stream-controls {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
}

.toggle-control {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  cursor: pointer;
  user-select: none;
  white-space: nowrap;
  flex-shrink: 0;
}

.toggle-label {
  font-size: 11px;
  font-weight: 500;
  color: var(--text-secondary);
  white-space: nowrap;
}

.toggle-control input {
  position: absolute;
  opacity: 0;
  width: 0;
  height: 0;
}

.toggle-slider {
  position: relative;
  display: inline-block;
  width: 28px;
  height: 16px;
  background-color: rgba(255, 255, 255, 0.1);
  border-radius: var(--radius-full);
  transition: var(--transition-fast);
  border: 1px solid var(--border-color);
  flex-shrink: 0;
}

.toggle-slider:before {
  position: absolute;
  content: "";
  height: 10px;
  width: 10px;
  left: 2px;
  bottom: 2px;
  background-color: var(--text-primary);
  border-radius: 50%;
  transition: var(--transition-fast);
}

.toggle-control input:checked + .toggle-slider {
  background-color: var(--accent-primary);
  border-color: var(--accent-primary);
  box-shadow: 0 0 8px rgba(99, 102, 241, 0.4);
}

.toggle-control input:checked + .toggle-slider:before {
  transform: translateX(12px);
}

/* Expand hint styling */
.video-expand-hover-hint {
  position: absolute;
  inset: 0;
  background: rgba(10, 10, 15, 0.36);
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 8px;
  opacity: 0;
  transition: opacity var(--transition-normal);
  color: var(--text-primary);
  font-size: 13px;
  font-weight: 600;
  letter-spacing: 0.05em;
  backdrop-filter: blur(2px);
  -webkit-backdrop-filter: blur(2px);
}

.video-container:hover .video-expand-hover-hint {
  opacity: 1;
}

.expand-icon-hint {
  width: 24px;
  height: 24px;
  transition: transform var(--transition-normal);
}

.video-container:hover .expand-icon-hint {
  transform: scale(1.1);
}

/* Component-specific expanded overlay styles */
.expanded-video-content {
  width: 100%;
  background: rgba(20, 20, 35, 0.88);
  border: 1px solid var(--border-glass);
  padding: 20px;
  border-radius: var(--radius-lg);
  box-shadow: var(--shadow-lg), 0 0 50px rgba(99, 102, 241, 0.12);
}

.expanded-video-header {
  width: 100%;
  display: flex;
  justify-content: space-between;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  padding-bottom: 12px;
  border-bottom: 1px solid var(--border-color);
}

.expanded-video-title {
  display: flex;
  align-items: center;
  gap: 8px;
  font-size: 16px;
  font-weight: 700;
  letter-spacing: 0.05em;
  color: var(--text-primary);
}

.live-dot-pulse {
  width: 8px;
  height: 8px;
  border-radius: var(--radius-full);
  background-color: var(--accent-danger);
  box-shadow: var(--glow-danger);
  animation: pulse-active 1.2s infinite ease-in-out;
}

.expanded-image-container {
  position: relative;
  width: 100%;
  aspect-ratio: 16/9;
  max-height: 70vh;
  border-radius: var(--radius-md);
  overflow: hidden;
  background: #000;
  border: 1px solid var(--border-color);
}

.expanded-video-feed {
  width: 100%;
  height: 100%;
  object-fit: contain;
}

.error-icon.big {
  width: 64px;
  height: 64px;
}

.stream-controls.in-overlay {
  background: rgba(255, 255, 255, 0.03);
  padding: 6px 14px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-color);
}

.zone-legend-bar {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 8px 12px;
  padding: 6px 12px;
  margin-top: 10px;
  background: rgba(0, 0, 0, 0.35);
  border-radius: var(--radius-sm);
  font-size: 11px;
  color: var(--text-secondary);
  border: 1px solid var(--border-color);
}

.legend-title {
  font-weight: 600;
  color: var(--text-primary);
}

.legend-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.legend-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.legend-dot.green { background: #00e664; box-shadow: 0 0 6px rgba(0, 230, 100, 0.4); }
.legend-dot.amber { background: #ffd700; box-shadow: 0 0 6px rgba(255, 215, 0, 0.4); }
.legend-dot.orange { background: #ff8c00; box-shadow: 0 0 6px rgba(255, 140, 0, 0.4); }
.legend-dot.red { background: #f43f5e; box-shadow: 0 0 6px rgba(244, 63, 94, 0.4); }
.legend-dot.cyan { background: #00ffff; box-shadow: 0 0 6px rgba(0, 255, 255, 0.4); }
.legend-dot.yellow { background: #ffff00; box-shadow: 0 0 6px rgba(255, 255, 0, 0.4); }
</style>
