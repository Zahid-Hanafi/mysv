import type { LeaveRequest } from './types'

export const SV_REJECT_MARKER = '\n__MYSV_SV_REJECT__:'

export const LEAVE_REJECTION_TEMPLATES = [
  {
    value: 'Insufficient outlet staffing / minimum shift coverage required',
    label: 'Insufficient outlet staffing / minimum shift coverage required',
  },
  {
    value: 'Peak operational period / festive blackout dates',
    label: 'Peak operational period / festive blackout dates',
  },
  {
    value: 'Overlapping leave with another staff member at the same branch',
    label: 'Overlapping leave with another staff member at the same branch',
  },
  {
    value: 'Short-notice application (weekly shift roster already finalized)',
    label: 'Short-notice application (weekly shift roster already finalized)',
  },
  {
    value: 'Supporting document / Medical Certificate (MC) required',
    label: 'Supporting document / Medical Certificate (MC) required',
  },
  {
    value: 'Annual leave entitlement / quota exhausted',
    label: 'Annual leave entitlement / quota exhausted',
  },
  {
    value: 'other',
    label: 'Other (Write custom reason...)',
  },
] as const

export function encodeLeaveWithRejection(
  workerReason: string,
  rejectionReason: string
): string {
  const cleanWorker = workerReason.split(SV_REJECT_MARKER)[0].trim()
  const cleanReject = rejectionReason.trim()
  if (!cleanReject) return cleanWorker
  return `${cleanWorker}${SV_REJECT_MARKER}${cleanReject}`
}

export function parseLeaveReason(
  req: Pick<LeaveRequest, 'reason' | 'rejection_reason'> | { reason?: string | null; rejection_reason?: string | null }
): {
  workerReason: string
  rejectionReason: string | null
} {
  const raw = req.reason || ''
  const markerIdx = raw.indexOf(SV_REJECT_MARKER)

  if (markerIdx !== -1) {
    const workerPart = raw.slice(0, markerIdx).trim()
    const embeddedReject = raw.slice(markerIdx + SV_REJECT_MARKER.length).trim()
    return {
      workerReason: workerPart || '—',
      rejectionReason: req.rejection_reason?.trim() || embeddedReject || null,
    }
  }

  return {
    workerReason: raw.trim() || '—',
    rejectionReason: req.rejection_reason?.trim() || null,
  }
}
