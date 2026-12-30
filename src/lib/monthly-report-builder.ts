import type { SupabaseClient } from '@supabase/supabase-js'
import {
  formatEarlyOutDuration,
  formatLateDuration,
  formatWorkedHoursLong,
  formatWorkedHoursShort,
  parseAttendanceDetails,
} from '@/lib/attendance-v2'
import { parseLeaveReason } from '@/lib/leave-reason'
import type { AttendanceLog } from '@/lib/types'

export interface MonthlyReportRow {
  shiftId: string
  dateStr: string
  branchName: string
  shiftStartIso: string
  shiftEndIso: string
  shiftStatus: string
  scheduledMinutes: number
  clockInTime: string | null
  clockOutTime: string | null
  clockInAddress: string | null
  clockOutAddress: string | null
  clockInWithinRadius: boolean | null
  clockOutWithinRadius: boolean | null
  clockInDistanceM: number | null
  clockOutDistanceM: number | null
  workedMinutes: number
  overtimeMinutes: number
  undertimeMinutes: number
  isLate: boolean
  lateMinutes: number
  isEarlyOut: boolean
  earlyOutMinutes: number
  isOutsideRadius: boolean
  flaggedForReview: boolean
  reviewStatus: string
  remark: string | null
  svNote: string | null
  complianceLabels: string[]
}

export interface MonthlyAttendanceReportPayload {
  worker: {
    id: string
    name: string
    email: string
    phone: string
    isActive: boolean
    assignedBranchName: string
  }
  supervisor: {
    name: string
    email: string
    phone: string
  }
  period: {
    month: string
    monthDisplay: string
    startDate: string
    endDate: string
    generatedAtIso: string
  }
  summary: {
    totalWorkedMinutes: number
    totalWorkedLong: string
    totalWorkedShort: string
    totalWorkedDecimalHours: number
    totalScheduledMinutes: number
    totalScheduledLong: string
    totalScheduledShort: string
    totalOvertimeMinutes: number
    totalOvertimeShort: string
    totalUndertimeMinutes: number
    totalUndertimeShort: string
    totalShifts: number
    completedShiftsCount: number
    missedOrAbsentShiftsCount: number
    upcomingShiftsCount: number
    onTimeFullShiftsCount: number
    lateCount: number
    totalLateMinutes: number
    earlyOutCount: number
    totalEarlyOutMinutes: number
    outsideRadiusCount: number
    activeFlagsCount: number
    approvedLeaveDays: number
    attendanceRatePct: number
    punctualityRatePct: number
  }
  leaves: {
    id: string
    start_date: string
    end_date: string
    reason: string
    status: string
  }[]
  rows: MonthlyReportRow[]
}

function computeMinuteDiff(startIso: string | null | undefined, endIso: string | null | undefined): number {
  if (!startIso || !endIso) return 0
  const sMs = new Date(startIso).getTime()
  const eMs = new Date(endIso).getTime()
  if (Number.isNaN(sMs) || Number.isNaN(eMs)) return 0
  return Math.max(0, Math.floor(eMs / 60000) - Math.floor(sMs / 60000))
}

export async function buildWorkerMonthlyReport(
  supabaseAdmin: SupabaseClient,
  workerId: string,
  month: string
): Promise<{ data?: MonthlyAttendanceReportPayload; error?: string; status?: number }> {
  const { data: worker, error: workerErr } = await supabaseAdmin
    .from('users')
    .select(
      'id, name, email, phone, sv_id, branch_id, is_active, created_at, branch:branches!users_branch_id_fkey(id, name, geofence_radius_meters)'
    )
    .eq('id', workerId)
    .single()

  if (workerErr || !worker) {
    return { error: 'Worker profile not found', status: 404 }
  }

  let svProfile = {
    name: 'Operations Supervisor',
    email: '-',
    phone: '-',
  }

  if (worker.sv_id) {
    const { data: svRow } = await supabaseAdmin
      .from('users')
      .select('name, email, phone')
      .eq('id', worker.sv_id)
      .maybeSingle()
    if (svRow) {
      svProfile = {
        name: svRow.name,
        email: svRow.email,
        phone: svRow.phone,
      }
    }
  }

  const [yearNum, monthNum] = month.split('-').map(Number)
  const lastDay = new Date(yearNum, monthNum, 0).getDate()
  const monthStartDate = `${month}-01`
  const monthEndDate = `${month}-${String(lastDay).padStart(2, '0')}`
  const startIso = `${monthStartDate}T00:00:00+08:00`
  const endIso = `${monthEndDate}T23:59:59.999+08:00`

  const [{ data: shiftsData }, { data: leavesData }] = await Promise.all([
    supabaseAdmin
      .from('shifts')
      .select('*, branch:branches(id, name, geofence_radius_meters)')
      .eq('worker_id', workerId)
      .neq('status', 'cancelled')
      .gte('start_at', startIso)
      .lte('start_at', endIso)
      .order('start_at', { ascending: true }),
    supabaseAdmin
      .from('leave_requests')
      .select('id, start_date, end_date, reason, status')
      .eq('worker_id', workerId)
      .lte('start_date', monthEndDate)
      .gte('end_date', monthStartDate)
      .order('start_date', { ascending: true }),
  ])

  const shifts = shiftsData || []
  const shiftIds = shifts.map((s) => s.id)

  let logsByShiftId = new Map<string, AttendanceLog>()
  if (shiftIds.length > 0) {
    const { data: logsData } = await supabaseAdmin
      .from('attendance_logs')
      .select('*')
      .in('shift_id', shiftIds)

    logsByShiftId = new Map(
      ((logsData as AttendanceLog[]) || []).map((l) => [l.shift_id, l])
    )
  }

  const nowMs = Date.now()
  let totalWorkedMinutes = 0
  let totalScheduledMinutes = 0
  let totalOvertimeMinutes = 0
  let totalUndertimeMinutes = 0
  let totalLateMinutes = 0
  let totalEarlyOutMinutes = 0

  let completedShiftsCount = 0
  let missedOrAbsentShiftsCount = 0
  let upcomingShiftsCount = 0
  let onTimeFullShiftsCount = 0
  let lateCount = 0
  let earlyOutCount = 0
  let outsideRadiusCount = 0
  let activeFlagsCount = 0

  const rows: MonthlyReportRow[] = shifts.map((shift) => {
    const log = logsByShiftId.get(shift.id)
    const branchRel = shift.branch as { name?: string } | null
    const scheduledMinutes = computeMinuteDiff(shift.start_at, shift.end_at)
    totalScheduledMinutes += scheduledMinutes

    const parsed = parseAttendanceDetails(log, shift)
    const workedMinutes = computeMinuteDiff(log?.clock_in_time, log?.clock_out_time)
    totalWorkedMinutes += workedMinutes

    const hasBothPunches = Boolean(log?.clock_in_time && log?.clock_out_time)
    const hasClockInOnly = Boolean(log?.clock_in_time && !log?.clock_out_time)
    const shiftEndedInPast = new Date(shift.end_at).getTime() < nowMs

    let overtimeMinutes = 0
    let undertimeMinutes = 0

    if (hasBothPunches) {
      completedShiftsCount += 1
      if (workedMinutes > scheduledMinutes) {
        overtimeMinutes = workedMinutes - scheduledMinutes
        totalOvertimeMinutes += overtimeMinutes
      } else if (workedMinutes < scheduledMinutes) {
        undertimeMinutes = scheduledMinutes - workedMinutes
        totalUndertimeMinutes += undertimeMinutes
      }

      if (!parsed.isLate && !parsed.isEarlyOut) {
        onTimeFullShiftsCount += 1
      }
    } else if (!hasClockInOnly && shiftEndedInPast) {
      missedOrAbsentShiftsCount += 1
    } else if (!shiftEndedInPast) {
      upcomingShiftsCount += 1
    }

    if (parsed.isLate) {
      lateCount += 1
      totalLateMinutes += parsed.lateMinutes
    }
    if (parsed.isEarlyOut) {
      earlyOutCount += 1
      totalEarlyOutMinutes += parsed.earlyOutMinutes
    }
    if (parsed.isOutsideRadius) {
      outsideRadiusCount += 1
    }

    const effectivelyFlagged =
      Boolean(log?.flagged_for_review) ||
      ((parsed.isLate || parsed.isEarlyOut || parsed.isOutsideRadius) &&
        log?.correction_status !== 'approved')

    if (effectivelyFlagged) {
      activeFlagsCount += 1
    }

    const complianceLabels: string[] = []
    if (hasBothPunches) {
      if (!parsed.isLate && !parsed.isEarlyOut && !parsed.isOutsideRadius) {
        complianceLabels.push('On Time · Full Shift')
      } else {
        if (parsed.isLate) {
          complianceLabels.push(`Late (${formatLateDuration(parsed.lateMinutes)})`)
        }
        if (parsed.isEarlyOut) {
          complianceLabels.push(`Early Out (${formatEarlyOutDuration(parsed.earlyOutMinutes)})`)
        }
        if (parsed.isOutsideRadius) {
          complianceLabels.push('Outside Geofence')
        }
      }
      if (overtimeMinutes >= 15) {
        complianceLabels.push(`+${formatWorkedHoursShort(overtimeMinutes)} Extra`)
      }
    } else if (hasClockInOnly) {
      complianceLabels.push('Clocked In (No Punch-Out)')
    } else if (shiftEndedInPast) {
      complianceLabels.push('Absent / Missed Punch')
    } else {
      complianceLabels.push('Upcoming Scheduled')
    }

    if (log?.correction_status === 'approved') {
      complianceLabels.push('SV Approved')
    } else if (log?.correction_status === 'rejected') {
      complianceLabels.push('SV Flagged')
    }

    const dateStr = new Date(shift.start_at).toLocaleDateString('en-CA', {
      timeZone: 'Asia/Kuala_Lumpur',
    })

    return {
      shiftId: shift.id,
      dateStr,
      branchName: branchRel?.name || 'Assigned Branch',
      shiftStartIso: shift.start_at,
      shiftEndIso: shift.end_at,
      shiftStatus: shift.status,
      scheduledMinutes,
      clockInTime: log?.clock_in_time ?? null,
      clockOutTime: log?.clock_out_time ?? null,
      clockInAddress: parsed.clockInAddress,
      clockOutAddress: parsed.clockOutAddress,
      clockInWithinRadius: log?.clock_in_within_radius ?? null,
      clockOutWithinRadius: log?.clock_out_within_radius ?? null,
      clockInDistanceM: log?.clock_in_distance_m ?? null,
      clockOutDistanceM: log?.clock_out_distance_m ?? null,
      workedMinutes,
      overtimeMinutes,
      undertimeMinutes,
      isLate: parsed.isLate,
      lateMinutes: parsed.lateMinutes,
      isEarlyOut: parsed.isEarlyOut,
      earlyOutMinutes: parsed.earlyOutMinutes,
      isOutsideRadius: parsed.isOutsideRadius,
      flaggedForReview: effectivelyFlagged,
      reviewStatus: log?.correction_status ?? 'none',
      remark: parsed.hasAnyRemark ? parsed.combinedRemarkText : null,
      svNote: parsed.svReviewNote,
      complianceLabels,
    }
  })

  let approvedLeaveDays = 0
  const approvedLeaves = (leavesData || []).filter((l) => l.status === 'approved')
  for (const lv of approvedLeaves) {
    const s = lv.start_date < monthStartDate ? monthStartDate : lv.start_date
    const e = lv.end_date > monthEndDate ? monthEndDate : lv.end_date
    const sMs = new Date(`${s}T00:00:00+08:00`).getTime()
    const eMs = new Date(`${e}T00:00:00+08:00`).getTime()
    if (eMs >= sMs) {
      approvedLeaveDays += Math.floor((eMs - sMs) / 86400000) + 1
    }
  }

  const pastOrCompletedDenom = completedShiftsCount + missedOrAbsentShiftsCount
  const attendanceRatePct =
    pastOrCompletedDenom > 0
      ? Math.round((completedShiftsCount / pastOrCompletedDenom) * 100)
      : 100
  const punctualityRatePct =
    completedShiftsCount > 0
      ? Math.round((onTimeFullShiftsCount / completedShiftsCount) * 100)
      : 100

  const monthDisplay = new Date(`${month}-01T00:00:00+08:00`).toLocaleDateString(
    'en-MY',
    {
      timeZone: 'Asia/Kuala_Lumpur',
      month: 'long',
      year: 'numeric',
    }
  )

  const workerBranch = worker.branch as unknown as {
    name?: string
    geofence_radius_meters?: number
  } | null

  return {
    data: {
      worker: {
        id: worker.id,
        name: worker.name,
        email: worker.email,
        phone: worker.phone,
        isActive: worker.is_active,
        assignedBranchName: workerBranch?.name || 'Unassigned Branch',
      },
      supervisor: svProfile,
      period: {
        month,
        monthDisplay,
        startDate: monthStartDate,
        endDate: monthEndDate,
        generatedAtIso: new Date().toISOString(),
      },
      summary: {
        totalWorkedMinutes,
        totalWorkedLong: formatWorkedHoursLong(totalWorkedMinutes),
        totalWorkedShort: formatWorkedHoursShort(totalWorkedMinutes),
        totalWorkedDecimalHours: Number((totalWorkedMinutes / 60).toFixed(2)),
        totalScheduledMinutes,
        totalScheduledLong: formatWorkedHoursLong(totalScheduledMinutes),
        totalScheduledShort: formatWorkedHoursShort(totalScheduledMinutes),
        totalOvertimeMinutes,
        totalOvertimeShort: formatWorkedHoursShort(totalOvertimeMinutes),
        totalUndertimeMinutes,
        totalUndertimeShort: formatWorkedHoursShort(totalUndertimeMinutes),
        totalShifts: shifts.length,
        completedShiftsCount,
        missedOrAbsentShiftsCount,
        upcomingShiftsCount,
        onTimeFullShiftsCount,
        lateCount,
        totalLateMinutes,
        earlyOutCount,
        totalEarlyOutMinutes,
        outsideRadiusCount,
        activeFlagsCount,
        approvedLeaveDays,
        attendanceRatePct,
        punctualityRatePct,
      },
      leaves: (leavesData || []).map((lv) => {
        const parsedLv = parseLeaveReason(lv)
        return {
          ...lv,
          reason: parsedLv.rejectionReason
            ? `${parsedLv.workerReason} (Rejected: ${parsedLv.rejectionReason})`
            : parsedLv.workerReason,
        }
      }),
      rows,
    },
  }
}
