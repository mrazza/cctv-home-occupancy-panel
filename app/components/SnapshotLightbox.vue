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
        <button class="overlay-close-btn" @click="$emit('close')" aria-label="Close Lightbox">
          &times;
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

          <!-- Trajectory Overlay Toggle when playing a clip with trajectory data -->
          <div v-if="canShowTrajectory" class="trajectory-controls">
            <button
              type="button"
              class="media-tab-btn"
              :class="{ active: showTrajectory }"
              @click="showTrajectory = !showTrajectory"
              data-testid="trajectory-toggle"
            >
              Trajectory Overlay: {{ showTrajectory ? 'On' : 'Off' }}
            </button>
          </div>

          <!-- Video Player -->
          <div v-if="activeTab === 'video' && videoSrc" class="lightbox-video-wrapper">
            <div class="video-stage">
              <video 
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
                v-if="canShowTrajectory && showTrajectory"
                class="trajectory-overlay"
                :viewBox="`0 0 ${svgWidth} ${svgHeight}`"
                preserveAspectRatio="xMidYMid meet"
                data-testid="trajectory-svg"
              >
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
              </svg>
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
            <h3 class="lightbox-title">{{ title || 'Snapshot Details' }}</h3>
            <p v-if="subtitle" class="lightbox-subtitle">{{ subtitle }}</p>
          </div>
        </div>
      </div>
    </Transition>
  </Teleport>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import type { TrajectoryOverlay } from '../types'

const props = withDefaults(
  defineProps<{
    isOpen: boolean
    imageSrc?: string
    videoSrc?: string
    title?: string
    subtitle?: string
    trajectory?: TrajectoryOverlay | null
  }>(),
  {
    imageSrc: '',
    videoSrc: '',
    title: '',
    subtitle: '',
    trajectory: null
  }
)

defineEmits<{
  (e: 'close'): void
}>()

const activeTab = ref<'snapshot' | 'video'>('snapshot')
const videoError = ref(false)
const videoDuration = ref<number | null>(null)
const videoWidth = ref<number>(0)
const videoHeight = ref<number>(0)
const showTrajectory = ref(true)

const videoTabLabel = computed(() =>
  videoDuration.value !== null
    ? `Video Replay (${videoDuration.value.toFixed(1)}s)`
    : 'Video Replay'
)

const svgWidth = computed(() => props.trajectory?.frameWidth || videoWidth.value)
const svgHeight = computed(() => props.trajectory?.frameHeight || videoHeight.value)

const canShowTrajectory = computed(() =>
  !videoError.value &&
  activeTab.value === 'video' &&
  Boolean(props.trajectory && props.trajectory.points.length > 0) &&
  svgWidth.value > 0 &&
  svgHeight.value > 0
)

const polylinePoints = computed(() =>
  props.trajectory!.points.map(p => `${p[0]},${p[1]}`).join(' ')
)

const trajectoryFirstPoint = computed(() => props.trajectory?.firstPoint ?? null)

const trajectoryEndPoint = computed(() => {
  const pts = props.trajectory!.points
  return props.trajectory?.lastPoint ?? pts[pts.length - 1]
})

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

watch(() => props.isOpen, (open) => {
  if (open) {
    activeTab.value = !props.imageSrc && props.videoSrc ? 'video' : 'snapshot'
    videoError.value = false
    videoDuration.value = null
    videoWidth.value = 0
    videoHeight.value = 0
    showTrajectory.value = true
  }
})
</script>

<style scoped>
.media-tabs-bar,
.trajectory-controls {
  display: flex;
  justify-content: center;
  gap: 8px;
  margin-bottom: 8px;
}

.media-tab-btn {
  font-family: var(--font-display);
  font-size: 12px;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.05em;
  padding: 6px 14px;
  border-radius: var(--radius-full);
  background: rgba(255, 255, 255, 0.04);
  border: 1px solid var(--border-color);
  color: var(--text-secondary);
  cursor: pointer;
  transition: all var(--transition-fast);
}

.media-tab-btn:hover {
  background: rgba(255, 255, 255, 0.08);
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
}

.video-stage {
  position: relative;
  display: inline-block;
  line-height: 0;
}

.lightbox-video {
  max-width: 100%;
  max-height: 70vh;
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

.video-error-badge {
  margin-top: 8px;
  font-size: 11px;
  color: var(--accent-warning);
  background: rgba(245, 158, 11, 0.1);
  padding: 4px 10px;
  border-radius: var(--radius-sm);
  border: 1px solid rgba(245, 158, 11, 0.2);
}

.lightbox-image {
  max-width: 100%;
  max-height: 70vh;
  object-fit: contain;
  border-radius: var(--radius-md);
  box-shadow: var(--shadow-lg), 0 0 50px rgba(99, 102, 241, 0.15);
  border: 1px solid var(--border-glass);
}

.lightbox-details {
  background: rgba(22, 22, 38, 0.8);
  border: 1px solid var(--border-glass);
  padding: 16px 24px;
  border-radius: var(--radius-md);
  text-align: center;
  max-width: 480px;
  margin-top: 14px;
  box-shadow: var(--shadow-md);
}

.lightbox-title {
  font-family: var(--font-display);
  font-size: 18px;
  margin-bottom: 4px;
}

.lightbox-subtitle {
  font-family: var(--font-sans);
  color: var(--text-secondary);
  font-size: 13px;
}
</style>
