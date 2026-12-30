/**
 * Format a TIMESTAMPTZ (ISO string) to display time in Asia/Kuala_Lumpur
 * e.g., "3:00 PM"
 */
export function formatTimeMYT(isoString: string): string {
  return new Date(isoString).toLocaleTimeString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/**
 * Format a TIMESTAMPTZ to display date in Asia/Kuala_Lumpur
 * e.g., "Mon, 27 Oct 2026"
 */
export function formatDateMYT(isoString: string): string {
  return new Date(isoString).toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Format a TIMESTAMPTZ to display full date+time in Asia/Kuala_Lumpur
 * e.g., "27 Oct 2026, 3:00 PM"
 */
export function formatDateTimeMYT(isoString: string): string {
  return new Date(isoString).toLocaleString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

/** Compatibility aliases */
export const formatDateTime = formatDateTimeMYT
export const formatTime = formatTimeMYT

/**
 * Format a DATE string (YYYY-MM-DD) for display
 * e.g., "Mon, 27 Oct 2026"
 */
export function formatDate(dateStr: string): string {
  const date = new Date(dateStr + 'T00:00:00+08:00')
  return date.toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

/**
 * Get today's date in Asia/Kuala_Lumpur as YYYY-MM-DD
 */
export function getTodayMYT(): string {
  const now = new Date()
  return now.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
}

/**
 * Get the current datetime in Asia/Kuala_Lumpur for display
 */
export function getNowDisplayMYT(): string {
  return new Date().toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

/**
 * Get status badge color classes
 */
export function getStatusColor(status: string): string {
  switch (status) {
    case 'approved':
    case 'completed':
      return 'badge-green'
    case 'pending':
      return 'badge-gold'
    case 'scheduled':
    case 'in_progress':
      return 'badge-burgundy'
    case 'rejected':
    case 'cancelled':
      return 'badge-red'
    case 'none':
    default:
      return 'badge-slate'
  }
}

/**
 * Capitalize first letter
 */
export function capitalize(str: string): string {
  return str.charAt(0).toUpperCase() + str.slice(1)
}

/**
 * Get badge CSS class from status string
 */
export function getStatusBadgeClass(status: string): string {
  switch (status) {
    case 'approved':
    case 'completed':
      return 'badge-green'
    case 'pending':
    case 'scheduled':
      return 'badge-amber'
    case 'rejected':
    case 'cancelled':
      return 'badge-red'
    default:
      return 'badge-slate'
  }
}
