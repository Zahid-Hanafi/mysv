import { AttendanceLog, AttendanceVerificationMeta } from './types'

export const ATTENDANCE_META_PREFIX = '__MYSV_ATT_V2__:'
export const SUSPICIOUS_ACCURACY_METERS = 500

export function calculateHaversineMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const R = 6371000
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2)
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return R * c
}

export function calculateLateMinutes(
  shiftStartIso: string | null | undefined,
  clockInIso: string | null | undefined
): { isLate: boolean; lateMinutes: number } {
  if (!shiftStartIso || !clockInIso) {
    return { isLate: false, lateMinutes: 0 }
  }
  const shiftStartMs = new Date(shiftStartIso).getTime()
  const clockInMs = new Date(clockInIso).getTime()
  if (Number.isNaN(shiftStartMs) || Number.isNaN(clockInMs)) {
    return { isLate: false, lateMinutes: 0 }
  }
  const shiftStartMinute = Math.floor(shiftStartMs / 60000)
  const clockInMinute = Math.floor(clockInMs / 60000)
  const diff = Math.max(0, clockInMinute - shiftStartMinute)
  return {
    isLate: diff >= 1,
    lateMinutes: diff,
  }
}

export function calculateEarlyLeaveMinutes(
  shiftEndIso: string | null | undefined,
  clockOutIso: string | null | undefined
): { isEarlyOut: boolean; earlyOutMinutes: number } {
  if (!shiftEndIso || !clockOutIso) {
    return { isEarlyOut: false, earlyOutMinutes: 0 }
  }
  const shiftEndMs = new Date(shiftEndIso).getTime()
  const clockOutMs = new Date(clockOutIso).getTime()
  if (Number.isNaN(shiftEndMs) || Number.isNaN(clockOutMs)) {
    return { isEarlyOut: false, earlyOutMinutes: 0 }
  }
  const shiftEndMinute = Math.floor(shiftEndMs / 60000)
  const clockOutMinute = Math.floor(clockOutMs / 60000)
  const diff = Math.max(0, shiftEndMinute - clockOutMinute)
  return {
    isEarlyOut: diff >= 1,
    earlyOutMinutes: diff,
  }
}

export function calculateWorkedMinutes(
  clockInIso: string | null | undefined,
  clockOutIso: string | null | undefined
): number {
  if (!clockInIso || !clockOutIso) return 0
  const inMs = new Date(clockInIso).getTime()
  const outMs = new Date(clockOutIso).getTime()
  if (Number.isNaN(inMs) || Number.isNaN(outMs)) return 0
  return Math.max(0, Math.floor(outMs / 60000) - Math.floor(inMs / 60000))
}

export function calculateScheduledMinutes(
  shiftStartIso: string | null | undefined,
  shiftEndIso: string | null | undefined
): number {
  if (!shiftStartIso || !shiftEndIso) return 0
  const startMs = new Date(shiftStartIso).getTime()
  const endMs = new Date(shiftEndIso).getTime()
  if (Number.isNaN(startMs) || Number.isNaN(endMs)) return 0
  return Math.max(0, Math.floor(endMs / 60000) - Math.floor(startMs / 60000))
}

export function formatWorkedHoursShort(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  return `${hours}h ${mins}m`
}

export function formatWorkedHoursLong(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const hours = Math.floor(safe / 60)
  const mins = safe % 60
  const hLabel = hours === 1 ? 'hour' : 'hours'
  const mLabel = mins === 1 ? 'minute' : 'minutes'
  return `${hours} ${hLabel} and ${mins} ${mLabel}`
}

export function formatLateDuration(lateMinutes: number): string {
  if (lateMinutes <= 0) return 'On time'
  if (lateMinutes < 60) return `${lateMinutes}m late`
  const hours = Math.floor(lateMinutes / 60)
  const mins = lateMinutes % 60
  return mins > 0 ? `${hours}h ${mins}m late` : `${hours}h late`
}

export function formatEarlyOutDuration(earlyOutMinutes: number): string {
  if (earlyOutMinutes <= 0) return 'Full shift'
  if (earlyOutMinutes < 60) return `${earlyOutMinutes}m early`
  const hours = Math.floor(earlyOutMinutes / 60)
  const mins = earlyOutMinutes % 60
  return mins > 0 ? `${hours}h ${mins}m early` : `${hours}h early`
}

export function encodeAttendanceMeta(meta: AttendanceVerificationMeta): string {
  const payload: AttendanceVerificationMeta = {
    ...meta,
    v: 2,
  }
  return `${ATTENDANCE_META_PREFIX}${JSON.stringify(payload)}`
}

export function extractRawAttendanceMeta(
  correctionReason: string | null | undefined
): AttendanceVerificationMeta {
  if (!correctionReason) {
    return { v: 2 }
  }
  if (correctionReason.startsWith(ATTENDANCE_META_PREFIX)) {
    try {
      const jsonStr = correctionReason.slice(ATTENDANCE_META_PREFIX.length)
      const parsed = JSON.parse(jsonStr) as Partial<AttendanceVerificationMeta>
      return {
        v: 2,
        ...parsed,
      }
    } catch {
      return { v: 2, legacy_reason: correctionReason }
    }
  }
  return {
    v: 2,
    legacy_reason: correctionReason,
  }
}

export interface ParsedAttendanceDetails {
  rawMeta: AttendanceVerificationMeta
  clockInAddress: string | null
  clockOutAddress: string | null
  clockInPhotoPath: string | null
  clockOutPhotoPath: string | null
  clockInRemark: string | null
  clockOutRemark: string | null
  legacyReason: string | null
  hasAnyRemark: boolean
  combinedRemarkText: string
  isLate: boolean
  lateMinutes: number
  isEarlyOut: boolean
  earlyOutMinutes: number
  workedMinutes: number
  scheduledMinutes: number
  isClockInOutside: boolean
  isClockOutOutside: boolean
  isOutsideRadius: boolean
  isSuspiciousGps: boolean
  flagReasons: string[]
  svReviewNote: string | null
  reviewedAt: string | null
  needsSupervisorReview: boolean
}

export function parseAttendanceDetails(
  log: Partial<AttendanceLog> | null | undefined,
  shift?: { start_at?: string | null; end_at?: string | null } | null
): ParsedAttendanceDetails {
  const rawMeta = extractRawAttendanceMeta(log?.correction_reason)

  const clockInAddress =
    log?.clock_in_address?.trim() || rawMeta.in_addr?.trim() || null
  const clockOutAddress =
    log?.clock_out_address?.trim() || rawMeta.out_addr?.trim() || null

  const clockInPhotoPath =
    log?.clock_in_photo_url?.trim() || rawMeta.in_photo?.trim() || null
  const clockOutPhotoPath =
    log?.clock_out_photo_url?.trim() || rawMeta.out_photo?.trim() || null

  const clockInRemark =
    log?.clock_in_remark?.trim() || rawMeta.in_remark?.trim() || null
  const clockOutRemark =
    log?.clock_out_remark?.trim() || rawMeta.out_remark?.trim() || null
  const legacyReason = rawMeta.legacy_reason?.trim() || null

  const remarkSegments: string[] = []
  if (clockInRemark) {
    remarkSegments.push(
      clockOutRemark || legacyReason ? `Clock-In: ${clockInRemark}` : clockInRemark
    )
  }
  if (clockOutRemark) {
    remarkSegments.push(
      clockInRemark || legacyReason ? `Clock-Out: ${clockOutRemark}` : clockOutRemark
    )
  }
  if (legacyReason) {
    remarkSegments.push(
      clockInRemark || clockOutRemark ? `Note: ${legacyReason}` : legacyReason
    )
  }
  const combinedRemarkText = remarkSegments.join(' • ')
  const hasAnyRemark = remarkSegments.length > 0

  const shiftStart = shift?.start_at ?? log?.shift?.start_at
  const shiftEnd = shift?.end_at ?? log?.shift?.end_at

  const computedLate = calculateLateMinutes(shiftStart, log?.clock_in_time)
  const isLate =
    log?.clock_in_time && shiftStart
      ? computedLate.isLate
      : Boolean(log?.is_late ?? rawMeta.is_late ?? false)
  const lateMinutes =
    log?.clock_in_time && shiftStart
      ? computedLate.lateMinutes
      : Number(log?.late_minutes ?? rawMeta.late_min ?? 0)

  const computedEarly = calculateEarlyLeaveMinutes(shiftEnd, log?.clock_out_time)
  const isEarlyOut =
    log?.clock_out_time && shiftEnd
      ? computedEarly.isEarlyOut
      : Boolean(log?.is_early_out ?? rawMeta.is_early_out ?? false)
  const earlyOutMinutes =
    log?.clock_out_time && shiftEnd
      ? computedEarly.earlyOutMinutes
      : Number(log?.early_out_minutes ?? rawMeta.early_out_min ?? 0)

  const workedMinutes = calculateWorkedMinutes(log?.clock_in_time, log?.clock_out_time)
  const scheduledMinutes = calculateScheduledMinutes(shiftStart, shiftEnd)

  const isClockInOutside = log?.clock_in_within_radius === false
  const isClockOutOutside = log?.clock_out_within_radius === false
  const isOutsideRadius = isClockInOutside || isClockOutOutside

  const isSuspiciousGps =
    Boolean(rawMeta.in_suspicious || rawMeta.out_suspicious) ||
    (log?.clock_in_accuracy_m != null && log.clock_in_accuracy_m > SUSPICIOUS_ACCURACY_METERS) ||
    (log?.clock_out_accuracy_m != null && log.clock_out_accuracy_m > SUSPICIOUS_ACCURACY_METERS)

  const reasons: string[] = []
  if (isLate) reasons.push(`Late Punch-In (${formatLateDuration(lateMinutes)})`)
  if (isEarlyOut) reasons.push(`Early Punch-Out (${formatEarlyOutDuration(earlyOutMinutes)})`)
  if (isClockInOutside) {
    reasons.push(
      log?.clock_in_distance_m != null
        ? `Clock-In Outside Radius (${Math.round(log.clock_in_distance_m)}m)`
        : 'Clock-In Outside Radius'
    )
  }
  if (isClockOutOutside) {
    reasons.push(
      log?.clock_out_distance_m != null
        ? `Clock-Out Outside Radius (${Math.round(log.clock_out_distance_m)}m)`
        : 'Clock-Out Outside Radius'
    )
  }
  if (isSuspiciousGps) {
    reasons.push('Suspicious GPS Accuracy')
  }

  const svReviewNote =
    log?.sv_review_note?.trim() || rawMeta.sv_note?.trim() || null
  const reviewedAt = log?.reviewed_at || rawMeta.reviewed_at || null

  const needsSupervisorReview =
    log?.correction_status === 'pending' ||
    (Boolean(log?.flagged_for_review) &&
      log?.correction_status !== 'approved' &&
      log?.correction_status !== 'rejected') ||
    (hasAnyRemark && log?.correction_status === 'none')

  return {
    rawMeta,
    clockInAddress,
    clockOutAddress,
    clockInPhotoPath,
    clockOutPhotoPath,
    clockInRemark,
    clockOutRemark,
    legacyReason,
    hasAnyRemark,
    combinedRemarkText,
    isLate,
    lateMinutes,
    isEarlyOut,
    earlyOutMinutes,
    workedMinutes,
    scheduledMinutes,
    isClockInOutside,
    isClockOutOutside,
    isOutsideRadius,
    isSuspiciousGps,
    flagReasons: reasons,
    svReviewNote,
    reviewedAt,
    needsSupervisorReview,
  }
}
