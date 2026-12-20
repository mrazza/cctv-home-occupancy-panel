const COMPACT_TIMESTAMP_RE = /^(\d{4})(\d{2})(\d{2})_(\d{2})(\d{2})(\d{2})(?:_(\d+))?$/

/**
 * Parses an ISO 8601 timestamp or compact backend timestamp
 * (`YYYYMMDD_HHMMSS` or `YYYYMMDD_HHMMSS_ffffff`) into a Date object.
 * Returns null if falsy or unparseable.
 */
export function parseTimestamp(input?: string | null): Date | null {
  if (!input) return null

  const match = COMPACT_TIMESTAMP_RE.exec(input)
  if (match) {
    const year = Number(match[1])
    const month = Number(match[2])
    const day = Number(match[3])
    const hour = Number(match[4])
    const minute = Number(match[5])
    const second = Number(match[6])
    const ms = match[7] ? Number(match[7].slice(0, 3).padEnd(3, '0')) : 0
    if (
      month < 1 || month > 12 ||
      day < 1 || day > 31 ||
      hour > 23 || minute > 59 || second > 59
    ) {
      return null
    }
    const parsed = new Date(year, month - 1, day, hour, minute, second, ms)
    if (parsed.getMonth() !== month - 1 || parsed.getDate() !== day) {
      return null
    }
    return parsed
  }

  const date = new Date(input)
  return isNaN(date.getTime()) ? null : date
}

/**
 * Formats an elapsed duration in seconds as a concise human-readable string
 * (`45s`, `3m 12s`, `2h 5m`).
 */
export function formatDuration(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds))
  if (clamped < 60) {
    return `${clamped}s`
  }
  if (clamped < 3600) {
    const mins = Math.floor(clamped / 60)
    const secs = clamped % 60
    return `${mins}m ${secs}s`
  }
  const hours = Math.floor(clamped / 3600)
  const mins = Math.floor((clamped % 3600) / 60)
  return `${hours}h ${mins}m`
}

/**
 * Formats an ISO 8601 or compact backend timestamp string into a localized relative date and time display.
 * Returns an empty string for falsy inputs, and falls back to the raw string
 * if parsing or formatting fails.
 */
export function formatTime(isoString?: string | null, referenceDate?: Date | string | number): string {
  if (!isoString) return ''
  try {
    const date = parseTimestamp(isoString)
    if (!date) return isoString

    const now = referenceDate ? new Date(referenceDate) : new Date()
    if (isNaN(now.getTime())) return isoString

    // Calculate local midnight timestamps to compare calendar days safely
    const startOfToday = new Date(now).setHours(0, 0, 0, 0)
    const startOfEvent = new Date(date).setHours(0, 0, 0, 0)
    const diffDays = Math.round((startOfToday - startOfEvent) / 86400000)

    const timeString = date.toLocaleTimeString([], {
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit'
    })

    if (diffDays === 0) {
      return `Today @ ${timeString}`
    }
    if (diffDays === 1) {
      return `Yesterday @ ${timeString}`
    }
    if (diffDays > 1 && diffDays < 7) {
      const dayName = date.toLocaleDateString([], { weekday: 'long' })
      return `${dayName} @ ${timeString}`
    }

    const dateString = date.toLocaleDateString([], {
      month: 'short',
      day: 'numeric',
      ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' })
    })
    return `${dateString} @ ${timeString}`
  } catch {
    return isoString
  }
}

/**
 * Formats a timestamp into a calendar-day group heading (`Today`, `Yesterday`,
 * weekday name for 2–6 days ago, or short date for older timestamps).
 */
export function formatDayGroup(isoString?: string | null, referenceDate?: Date | string | number): string {
  const date = parseTimestamp(isoString)
  if (!date) return 'Unknown Date'

  const now = referenceDate ? new Date(referenceDate) : new Date()
  if (isNaN(now.getTime())) return 'Unknown Date'

  const startOfToday = new Date(now).setHours(0, 0, 0, 0)
  const startOfEvent = new Date(date).setHours(0, 0, 0, 0)
  const diffDays = Math.round((startOfToday - startOfEvent) / 86400000)

  if (diffDays === 0) return 'Today'
  if (diffDays === 1) return 'Yesterday'
  if (diffDays > 1 && diffDays < 7) {
    return date.toLocaleDateString([], { weekday: 'long' })
  }
  return date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(date.getFullYear() !== now.getFullYear() && { year: 'numeric' })
  })
}

