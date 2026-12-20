export type EventType = 'ENTER' | 'LEAVE' | 'FORCE_RESET' | 'PORCH_VISIT' | 'INFERRED_ENTER'
export type ToastType = 'success' | 'error' | 'info'
export type SystemState = 'ACTIVE' | 'IDLE' | 'OFFLINE'
export type EventFilterId = 'all' | 'occupancy' | 'porch' | 'resets'
export type NearMissLabel = 'true_enter' | 'true_leave' | 'porch_visit' | 'false_positive'
export type StatsWindow = '24h' | '7d'

export interface OccupancyStatus {
  is_someone_home: boolean
  current_occupancy: number
  system_state: SystemState
  last_updated: string
  last_processed_frame: string | null
  current_session_id?: string | null
  full_luminance?: number | null
  roi_luminance?: number | null
  effective_fps?: number | null
  active_tracks?: number | null
  model_name?: string | null
  near_miss_count?: number | null
  state_changed_at?: string | null
  crossing_mode?: 'doorway_corridor' | 'dual_zone' | string | null
  tracker_point?: string | null
  trigger_mode?: 'continuous' | 'event' | string | null
  daemon_version?: string | null
  uptime_seconds?: number | null
}

export interface CctvEvent {
  id: number
  event_type: EventType
  tracker_id?: number | null
  confidence?: number | null
  timestamp: string
  snapshot_path?: string | null
  clip_path?: string | null
  has_clip?: boolean | null
  occupancy_before?: number | null
  occupancy_after?: number | null
  reason?: string | null
  session_id?: string | null
  luminance?: number | null
  blur_metric?: number | null
  roi_luminance?: number | null
  frame_width?: number | null
  frame_height?: number | null
  first_point?: number[] | null
  last_point?: number[] | null
  trajectory?: number[][] | null
}

export interface NearMissItem {
  tracker_id?: number | null
  frames_seen?: number | null
  origin_zone?: number | null
  last_side?: number | null
  max_conf?: number | null
  first_point?: [number, number] | number[] | null
  last_point?: [number, number] | number[] | null
  trajectory?: number[][] | null
  frame_width?: number | null
  frame_height?: number | null
  luminance?: number | null
  roi_luminance?: number | null
  blur_metric?: number | null
  timestamp?: string | null
  clip_path?: string | null
  clip_filename?: string | null
  thumbnail_filename?: string | null
  rejection_reason?: string | null
  label?: NearMissLabel | null
  meta_filename: string
}

export interface DaemonGeometry {
  coordinate_space?: string
  detection_roi?: number[][] | null
  motion_roi?: number[][] | null
  doorway_zone?: number[][] | null
  approach_zone?: number[][] | null
  tripwire_line?: number[][] | null
}

export interface DaemonConfig {
  daemon_version?: string | null
  uptime_seconds?: number | null
  crossing_mode?: string | null
  trigger_mode?: string | null
  tracker_point?: string | null
  model_name?: string | null
  camera_resolution?: { width: number; height: number } | null
  thresholds?: {
    confidence?: number
    low_light_luminance?: number
    min_track_frames?: number
  } | null
  geometry?: DaemonGeometry | null
  health?: {
    rtsp_reconnect_count?: number
    dropped_frames?: number
    storage_mb?: {
      snapshots?: number
      clips?: number
      near_misses?: number
    }
  } | null
}

export interface StatsSegment {
  start: string
  end: string
  occupancy: number
  is_someone_home: boolean
}

export interface HourlyBucket {
  hour: string
  enter: number
  leave: number
  porch_visit: number
}

export interface OccupancyStats {
  window: string
  generated_at: string
  counts: {
    enter: number
    leave: number
    porch_visit: number
    inferred_enter: number
    force_reset: number
    near_miss: number
  }
  occupancy_summary: {
    occupied_seconds: number
    vacant_seconds: number
    peak_occupancy: number
    average_confidence?: number | null
    low_light_event_count?: number
  }
  segments: StatsSegment[]
  hourly_buckets: HourlyBucket[]
}

export interface OfflineDiagnostics {
  endpoint: string
  statusCode: number | null
  message: string
  isTimeout: boolean
  lastSuccessAt: string | null
}

export interface TrajectoryOverlay {
  points: number[][]
  firstPoint?: number[] | null
  lastPoint?: number[] | null
  frameWidth?: number | null
  frameHeight?: number | null
}

export interface ToastAction {
  label: string
  onClick: () => void
}

export interface Toast {
  id: string
  message: string
  type: ToastType
  action?: ToastAction
}

export interface MetaPill {
  label: string
  value: string
}

export interface LightboxMediaItem {
  imageSrc?: string
  videoSrc?: string
  title: string
  subtitle: string
  metaPills?: MetaPill[]
  trajectory?: TrajectoryOverlay | null
}

export interface LightboxState extends LightboxMediaItem {
  isOpen: boolean
}
