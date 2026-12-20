<template>
  <Teleport to="body">
    <Transition name="lightbox">
      <div
        v-if="isOpen && (imageSrc || videoSrc)"
        class="overlay-backdrop"
        @click.self="$emit('close')"
        role="dialog"
        aria-modal="true"
        aria-label="Snapshot Image Lightbox"
      >
        <button type="button" class="overlay-close-btn" @click="$emit('close')" aria-label="Close Lightbox">
          &times;
        </button>

        <button
          v-if="hasPrev"
          type="button"
          class="gallery-nav-btn nav-prev"
          aria-label="Previous item"
          data-testid="lightbox-prev-btn"
          @click="$emit('navigate', -1)"
        >
          &lsaquo;
        </button>

        <button
          v-if="hasNext"
          type="button"
          class="gallery-nav-btn nav-next"
          aria-label="Next item"
          data-testid="lightbox-next-btn"
          @click="$emit('navigate', 1)"
        >
          &rsaquo;
        </button>

        <div class="overlay-content animate-zoom">
          <!-- Media Selector Tabs if both snapshot and video are available -->
          <div v-if="imageSrc && videoSrc" class="media-tabs-bar" data-testid="lightbox-media-tabs">
            <button
              type="button"
              class="media-tab-btn"
              :class="{ active: activeTab === 'snapshot' }"
              @click="activeTab = 'snapshot'"
              data-testid="tab-snapshot"
            >
              Snapshot Crop
            </button>
            <button
              type="button"
              class="media-tab-btn"
              :class="{ active: activeTab === 'video' }"
              @click="activeTab = 'video'"
              data-testid="tab-video"
            >
              {{ videoTabLabel }}
            </button>
          </div>

          <!-- Overlay & Playback Inspection Bar -->
          <div v-if="activeTab === 'video' && videoSrc && !videoError" class="inspection-bar">
            <div class="speed-group" role="group" aria-label="Playback speed">
              <button
                v-for="rate in [0.25, 0.5, 1]"
                :key="rate"
                type="button"
                :class="['media-tab-btn compact', { active: playbackRate === rate }]"
                :data-testid="`speed-${rate}x`"
                @click="setPlaybackRate(rate)"
              >
                {{ rate }}x
              </button>
            </div>
            <button type="button" class="media-tab-btn compact" data-testid="step-back-btn" @click="stepVideo(-0.1)">
              -0.1s
            </button>
            <button type="button" class="media-tab-btn compact" data-testid="step-fwd-btn" @click="stepVideo(0.1)">
              +0.1s
            </button>
            <button
              v-if="canShowTrajectory"
              type="button"
              class="media-tab-btn compact"
              :class="{ active: showTrajectory }"
              @click="showTrajectory = !showTrajectory"
              data-testid="trajectory-toggle"
            >
              Trajectory: {{ showTrajectory ? 'On' : 'Off' }}
            </button>
            <button
              v-if="canShowZones"
              type="button"
              class="media-tab-btn compact"
              :class="{ active: showZones }"
              @click="showZones = !showZones"
              data-testid="zones-overlay-toggle"
            >
              Zones: {{ showZones ? 'On' : 'Off' }}
            </button>
          </div>

          <!-- Video Player -->
          <div v-if="activeTab === 'video' && videoSrc" class="lightbox-video-wrapper">
            <div class="video-stage">
              <video
                ref="videoRef"
                :src="videoSrc"
                controls
                autoplay
                loop
                class="lightbox-video"
                data-testid="lightbox-video"
                @loadedmetadata="handleVideoMetadata"
                @error="handleVideoError"
              />
              <svg
                v-if="(canShowTrajectory && showTrajectory) || (canShowZones && showZones)"
                class="trajectory-overlay"
                :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
                preserveAspectRatio="xMidYMid meet"
                data-testid="trajectory-svg"
              >
                <template v-if="canShowZones && showZones && geometry">
                  <polygon
                    v-if="geometry.detection_roi?.length"
                    :points="formatGeometryPoints(geometry.detection_roi)"
                    fill="none"
                    stroke="#00ffff"
                    stroke-width="2"
                    stroke-dasharray="6 4"
                    data-testid="zone-detection-roi"
                  />
                  <polygon
                    v-if="geometry.motion_roi?.length"
                    :points="formatGeometryPoints(geometry.motion_roi)"
                    fill="none"
                    stroke="#ffff00"
                    stroke-width="2"
                    stroke-dasharray="4 4"
                    data-testid="zone-motion-roi"
                  />
                  <polygon
                    v-if="geometry.approach_zone?.length"
                    :points="formatGeometryPoints(geometry.approach_zone)"
                    fill="rgba(255,140,0,0.12)"
                    stroke="#ff8c00"
                    stroke-width="2"
                    data-testid="zone-approach"
                  />
                  <polygon
                    v-if="geometry.doorway_zone?.length"
                    :points="formatGeometryPoints(geometry.doorway_zone)"
                    fill="rgba(0,230,100,0.12)"
                    stroke="#00e664"
                    stroke-width="2"
                    data-testid="zone-doorway"
                  />
                  <line
                    v-if="scaledTripwire"
                    :x1="scaledTripwire[0][0]"
                    :y1="scaledTripwire[0][1]"
                    :x2="scaledTripwire[1][0]"
                    :y2="scaledTripwire[1][1]"
                    stroke="#ffd700"
                    stroke-width="3"
                    data-testid="zone-tripwire"
                  />
                </template>
                <template v-if="canShowTrajectory && showTrajectory">
                  <line
                    v-if="trajectoryFirstPoint"
                    :x1="trajectoryFirstPoint[0]"
                    :y1="trajectoryFirstPoint[1]"
                    :x2="trajectory!.points[0][0]"
                    :y2="trajectory!.points[0][1]"
                    stroke="#0ea5e9"
                    stroke-width="2"
                    stroke-dasharray="6 4"
                    data-testid="trajectory-connector"
                  />
                  <circle
                    v-if="trajectoryFirstPoint"
                    :cx="trajectoryFirstPoint[0]"
                    :cy="trajectoryFirstPoint[1]"
                    r="7"
                    fill="none"
                    stroke="#0ea5e9"
                    stroke-width="3"
                    data-testid="trajectory-start"
                  />
                  <polyline
                    :points="polylinePoints"
                    fill="none"
                    stroke="#f59e0b"
                    stroke-width="3"
                    stroke-linejoin="round"
                    stroke-linecap="round"
                    data-testid="trajectory-polyline"
                  />
                  <circle
                    :cx="trajectoryEndPoint[0]"
                    :cy="trajectoryEndPoint[1]"
                    r="6"
                    fill="#f43f5e"
                    stroke="#ffffff"
                    stroke-width="1.5"
                    data-testid="trajectory-end"
                  />
                </template>
              </svg>
            </div>
            <div v-if="canShowTrajectory && showTrajectory" class="trajectory-legend" data-testid="trajectory-legend">
              <span class="leg-item"><span class="leg-dot start"></span>Start</span>
              <span class="leg-item"><span class="leg-dot path"></span>Path</span>
              <span class="leg-item"><span class="leg-dot end"></span>End</span>
            </div>
          </div>

          <!-- Static Snapshot Image -->
          <img
            v-else-if="imageSrc"
            :src="imageSrc"
            :alt="title || 'Snapshot Details'"
            class="lightbox-image"
          />

          <div v-if="videoError" class="video-error-badge" data-testid="video-error-badge">
            Video replay unavailable for this event
          </div>

          <div class="lightbox-details">
            <div class="details-top">
              <h3 class="lightbox-title">{{ title || 'Snapshot Details' }}</h3>
              <span v-if="galleryPosition" class="gallery-position" data-testid="gallery-position">
                {{ galleryPosition }}
              </span>
              <a
                :href="activeMediaHref"
                download
                class="download-link"
                data-testid="lightbox-download-btn"
              >
                Download
              </a>
            </div>
            <div v-if="metaPills && metaPills.length > 0" class="meta-pills-row" data-testid="lightbox-meta-pills">
              <span v-for="pill in metaPills" :key="pill.label" class="meta-chip">
                <span class="meta-chip-k">{{ pill.label }}:</span>
                <span class="meta-chip-v">{{ pill.value }}</span>
              </span>
            </div>
            <p v-else-if="subtitle" class="lightbox-subtitle">{{ subtitle }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch, onUnmounted } from 'vue'
import type { DaemonGeometry, MetaPill, TrajectoryOverlay } from '../types'

const props = withDefaults(
  defineProps<{
    isOpen: boolean
    imageSrc?: string
    videoSrc?: string
    title?: string
    subtitle?: string
    metaPills?: MetaPill[]
    trajectory?: TrajectoryOverlay | null
    geometry?: DaemonGeometry | null
    hasPrev?: boolean
    hasNext?: boolean
    galleryPosition?: string
  }>(),
  {
    imageSrc: '',
    videoSrc: '',
    title: '',
    subtitle: '',
    metaPills: undefined,
    trajectory: null,
    geometry: null,
    hasPrev: false,
    hasNext: false,
    galleryPosition: ''
  }
)

const emit = defineEmits<{
  (e: 'close'): void
  (e: 'navigate', delta: -1 | 1): void
}>()

const videoRef = ref<HTMLVideoElement | null>(null)
const activeTab = ref<'snapshot' | 'video'>('snapshot')
const videoError = ref(false)
const videoDuration = ref<number | null>(null)
const videoWidth = ref<number>(0)
const videoHeight = ref<number>(0)
const showTrajectory = ref(true)
const showZones = ref(false)
const playbackRate = ref(1)

const videoTabLabel = computed(() =>
  videoDuration.value !== null
    ? `Video Replay (${videoDuration.value.toFixed(1)}s)`
    : 'Video Replay'
)

const activeMediaHref = computed(() =>
  activeTab.value === 'video' && props.videoSrc ? props.videoSrc : props.imageSrc
)

const svgWidth = computed(() => props.trajectory?.frameWidth || videoWidth.value)
const svgHeight = computed(() => props.trajectory?.frameHeight || videoHeight.value)

const hasGeometry = computed(() => {
  const g = props.geometry
  if (!g) return false
  return Boolean(
    g.detection_roi?.length ||
    g.motion_roi?.length ||
    g.approach_zone?.length ||
    g.doorway_zone?.length ||
    (g.tripwire_line && g.tripwire_line.length >= 2)
  )
})

const canShowTrajectory = computed(() =>
  !videoError.value &&
  activeTab.value === 'video' &&
  Boolean(props.trajectory && props.trajectory.points.length > 0) &&
  svgWidth.value > 0 &&
  svgHeight.value > 0
)

const canShowZones = computed(() =>
  !videoError.value &&
  activeTab.value === 'video' &&
  hasGeometry.value &&
  svgWidth.value > 0 &&
  svgHeight.value > 0
)

const formatPoints = (points: number[][]) =>
  points.map(p => `${p[0]},${p[1]}`).join(' ')

const scalePoint = (p: number[]): [number, number] =>
  props.geometry?.coordinate_space === 'normalized'
    ? [p[0]! * svgWidth.value, p[1]! * svgHeight.value]
    : [p[0]!, p[1]!]

const formatGeometryPoints = (points: number[][]) =>
  points.map((p) => {
    const [x, y] = scalePoint(p)
    return `${x},${y}`
  }).join(' ')

const scaledTripwire = computed(() =>
  props.geometry?.tripwire_line && props.geometry.tripwire_line.length >= 2
    ? [scalePoint(props.geometry.tripwire_line[0]!), scalePoint(props.geometry.tripwire_line[1]!)]
    : null
)

const polylinePoints = computed(() => formatPoints(props.trajectory!.points))
const trajectoryFirstPoint = computed(() => props.trajectory?.firstPoint ?? null)
const trajectoryEndPoint = computed(() => {
  const pts = props.trajectory!.points
  return props.trajectory?.lastPoint ?? pts[pts.length - 1]
})

const setPlaybackRate = (rate: number) => {
  playbackRate.value = rate
  if (videoRef.value) {
    videoRef.value.playbackRate = rate
  }
}

const stepVideo = (deltaSeconds: number) => {
  if (!videoRef.value) return
  videoRef.value.pause()
  videoRef.value.currentTime = Math.max(0, videoRef.value.currentTime + deltaSeconds)
}

const handleVideoMetadata = (event: Event) => {
  const video = event.target as HTMLVideoElement
  if (Number.isFinite(video.duration) && video.duration > 0) {
    videoDuration.value = video.duration
  }
  if (video.videoWidth > 0 && video.videoHeight > 0) {
    videoWidth.value = video.videoWidth
    videoHeight.value = video.videoHeight
  }
}

const handleVideoError = () => {
  videoError.value = true
  if (props.imageSrc) {
    activeTab.value = 'snapshot'
  }
}

const handleKeyDown = (e: KeyboardEvent) => {
  if (!props.isOpen) return
  if (e.key === 'Escape') {
    emit('close')
  } else if (e.key === 'ArrowLeft' && props.hasPrev) {
    emit('navigate', -1)
  } else if (e.key === 'ArrowRight' && props.hasNext) {
    emit('navigate', 1)
  } else if (e.key === ' ' && activeTab.value === 'video' && videoRef.value) {
    e.preventDefault()
    if (videoRef.value.paused) {
      videoRef.value.play()
    } else {
      videoRef.value.pause()
    }
  }
}

const resetMediaState = () => {
  activeTab.value = !props.imageSrc && props.videoSrc ? 'video' : 'snapshot'
  videoError.value = false
  videoDuration.value = null
  videoWidth.value = 0
  videoHeight.value = 0
  showTrajectory.value = true
  showZones.value = false
  playbackRate.value = 1
}

watch(() => props.isOpen, (open) => {
  if (open) {
    resetMediaState()
    window.addEventListener('keydown', handleKeyDown)
  } else {
    window.removeEventListener('keydown', handleKeyDown)
  }
})

watch([() => props.imageSrc, () => props.videoSrc], () => {
  if (props.isOpen) {
    resetMediaState()
  }
})

onUnmounted(() => {
  window.removeEventListener('keydown', handleKeyDown)
})
</script>

<style scoped>
.gallery-nav-btn {
  position: absolute;
  top: 50%;
  transform: translateY(-50%);
  width: 44px;
  height: 44px;
  border-radius: var(--radius-full);
  border: 1px solid rgba(255, 255, 255, 0.16);
  background: rgba(15, 15, 25, 0.72);
  color: var(--text-primary);
  font-size: 28px;
  line-height: 1;
  cursor: pointer;
  z-index: 10002;
  transition: all var(--transition-fast);
}

.gallery-nav-btn:hover {
  background: rgba(99, 102, 241, 0.35);
  border-color: rgba(99, 102, 241, 0.6);
}

.nav-prev { left: 20px; }
.nav-next { right: 20px; }

.media-tabs-bar,
.inspection-bar {
  display: flex;
  justify-content: center;
  align-items: center;
  flex-wrap: wrap;
  gap: 6px;
}

.speed-group {
  display: inline-flex;
  gap: 4px;
}

.media-tab-btn {
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 6px 14px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.media-tab-btn.compact {
  font-size: 10.5px;
  padding: 4px 10px;
}

.media-tab-btn:hover {
  background: rgba(255, 255, 255, 0.1);
  color: var(--text-primary);
}

.media-tab-btn.active {
  background: var(--accent-primary);
  border-color: var(--accent-primary);
  color: #fff;
  box-shadow: 0 0 10px rgba(99, 102, 241, 0.3);
}

.lightbox-video-wrapper {
  position: relative;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.video-stage {
  position: relative;
  display: inline-block;
  line-height: 0;
}

.lightbox-video {
  max-width: 100%;
  max-height: 64vh;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg), 0 0 50px rgba(99, 102, 241, 0.15);
  border: 1px solid var(--border-glass);
  background: #000;
}

.trajectory-overlay {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
  border-radius: var(--radius-md);
}

.trajectory-legend {
  display: inline-flex;
  gap: 12px;
  font-size: 11px;
  color: var(--text-secondary);
  background: rgba(0, 0, 0, 0.45);
  padding: 4px 12px;
  border-radius: var(--radius-full);
  border: 1px solid var(--border-color);
}

.leg-item {
  display: inline-flex;
  align-items: center;
  gap: 5px;
}

.leg-dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
}

.leg-dot.start { border: 2px solid #0ea5e9; }
.leg-dot.path { background: #f59e0b; }
.leg-dot.end { background: #f43f5e; }

.video-error-badge {
  font-size: 11px;
  color: var(--accent-warning);
  background: rgba(245, 158, 11, 0.1);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.lightbox-image {
  max-width: 100%;
  max-height: 64vh;
  object-fit: contain;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg), 0 0 50px rgba(99, 102, 241, 0.15);
  border: 1px solid var(--border-glass);
}

.lightbox-details {
  background: rgba(20, 20, 35, 0.88);
  border: 1px solid var(--border-glass);
  padding: 12px 18px;
  border-radius: var(--radius-md);
  text-align: center;
  max-width: 620px;
  box-shadow: var(--shadow-md);
}

.details-top {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 12px;
  flex-wrap: wrap;
}

.lightbox-title {
  font-family: var(--font-display);
  font-size: 16px;
}

.gallery-position {
  font-size: 11px;
  color: var(--text-muted);
  font-variant-numeric: tabular-nums;
}

.download-link {
  font-size: 11px;
  font-weight: 600;
  color: var(--accent-primary);
  text-decoration: none;
  border: 1px solid rgba(99, 102, 241, 0.35);
  border-radius: var(--radius-full);
  padding: 2px 10px;
}

.download-link:hover {
  background: rgba(99, 102, 241, 0.18);
}

.meta-pills-row {
  margin-top: 8px;
  display: flex;
  justify-content: center;
  flex-wrap: wrap;
  gap: 6px;
}

.meta-chip {
  font-size: 11px;
  background: rgba(255, 255, 255, 0.05);
  border: 1px solid var(--border-color);
  border-radius: var(--radius-sm);
  padding: 2px 8px;
}

.meta-chip-k {
  color: var(--text-muted);
  margin-right: 4px;
}

.meta-chip-v {
  color: var(--text-primary);
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}

.lightbox-subtitle {
  margin-top: 4px;
  font-family: var(--font-sans);
  color: var(--text-secondary);
  font-size: 12.5px;
}
</style>
