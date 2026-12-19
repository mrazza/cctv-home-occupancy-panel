export type EventType = 'ENTER' | 'LEAVE' | 'FORCE_RESET' | 'PORCH_VISIT' | 'INFERRED_ENTER'
export type ToastType = 'success' | 'error' | 'info'
export type SystemState = 'ACTIVE' | 'IDLE' | 'OFFLINE'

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
}

export interface CctvEvent {
  id: number
  event_type: EventType
  tracker_id?: number | null
  confidence?: number | null
  timestamp: string
  snapshot_path?: string | null
  session_id?: string | null
  luminance?: number | null
  blur_metric?: number | null
  roi_luminance?: number | null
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
  meta_filename: string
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

export interface Toast {
  id: string
  message: string
  type: ToastType
}

export interface LightboxState {
  isOpen: boolean
  imageSrc?: string
  videoSrc?: string
  title: string
  subtitle: string
  trajectory?: TrajectoryOverlay | null
}
