'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { AttendanceLog, User } from '@/lib/types'
import { formatDateTimeMYT, formatTimeMYT, formatDateMYT } from '@/lib/utils'
import {
  parseAttendanceDetails,
  formatLateDuration,
  formatEarlyOutDuration,
  formatWorkedHoursShort,
  ParsedAttendanceDetails,
} from '@/lib/attendance-v2'
import {
  ClipboardCheck,
  AlertTriangle,
  Loader2,
  ChevronDown,
  X,
  CheckCircle2,
  Check,
  Camera,
  MapPin,
  Clock,
  MessageSquareText,
  Eye,
  ExternalLink,
  ShieldCheck,
  ClipboardEdit,
  FileDown,
} from 'lucide-react'
import { ListSkeleton } from '@/components/ui/Skeleton'
import { AttendancePhotoModal } from '@/components/attendance/AttendancePhotoModal'
import { MonthlyAttendanceReportModal } from '@/components/sv/MonthlyAttendanceReportModal'

type QuickFilter = 'all' | 'flagged' | 'late' | 'early_out' | 'outside' | 'remark' | 'pending_review'

const MONTH_FILTER_OPTIONS = [
  { value: '', label: 'All Months (2026)' },
  { value: '2026-12', label: 'December 2026' },
  { value: '2026-11', label: 'November 2026' },
  { value: '2026-10', label: 'October 2026' },
  { value: '2026-09', label: 'September 2026' },
  { value: '2026-08', label: 'August 2026' },
  { value: '2026-07', label: 'July 2026' },
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-05', label: 'May 2026' },
  { value: '2026-04', label: 'April 2026' },
  { value: '2026-03', label: 'March 2026' },
  { value: '2026-02', label: 'February 2026' },
  { value: '2026-01', label: 'January 2026' },
]

interface EnrichedLog {
  log: AttendanceLog
  details: ParsedAttendanceDetails
  effectivelyFlagged: boolean
}

export default function SVAttendancePage() {
  const supabase = createClient()
  const [logs, setLogs] = useState<AttendanceLog[]>([])
  const [workers, setWorkers] = useState<User[]>([])
  const [loading, setLoading] = useState(true)
  const [filterWorker, setFilterWorker] = useState('')
  const [filterMonth, setFilterMonth] = useState('2026-12')
  const [quickFilter, setQuickFilter] = useState<QuickFilter>('all')
  const [visibleLimit, setVisibleLimit] = useState(30)
  const [message, setMessage] = useState('')

  // Photo Lightbox Modal State
  const [photoModal, setPhotoModal] = useState<{
    log: AttendanceLog
    details: ParsedAttendanceDetails
    punchType: 'clock_in' | 'clock_out'
  } | null>(null)

  // Full Remark Viewer Modal State
  const [fullRemarkModal, setFullRemarkModal] = useState<EnrichedLog | null>(null)

  // Supervisor Review Modal State
  const [reviewModal, setReviewModal] = useState<EnrichedLog | null>(null)
  const [svNoteInput, setSvNoteInput] = useState('')
  const [reviewSubmitting, setReviewSubmitting] = useState<'approved' | 'rejected' | null>(null)

  // Monthly Worker Report Generator Modal State
  const [showReportModal, setShowReportModal] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const { data: workersData } = await supabase
      .from('users')
      .select('*')
      .eq('sv_id', user.id)
      .eq('role', 'worker')
      .order('name')
    setWorkers(workersData || [])

    const workerIds = (workersData || []).map((w: User) => w.id)

    const { data: logsData } = await supabase
      .from('attendance_logs')
      .select(`
        *,
        worker:users!attendance_logs_worker_id_fkey(id, name, phone, email),
        shift:shifts(id, start_at, end_at, branch:branches(name, geofence_radius_meters, latitude, longitude))
      `)
      .in('worker_id', workerIds.length > 0 ? workerIds : ['00000000-0000-0000-0000-000000000000'])
      .order('created_at', { ascending: false })
      .limit(2000)

    setLogs((logsData as AttendanceLog[]) || [])
    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const enrichedLogs: EnrichedLog[] = useMemo(() => {
    return logs.map((log) => {
      const shift = log.shift as
        | { start_at?: string; end_at?: string; branch?: { name?: string; geofence_radius_meters?: number } }
        | undefined
      const details = parseAttendanceDetails(log, shift)
      const effectivelyFlagged =
        Boolean(log.flagged_for_review) ||
        (details.isLate && log.correction_status !== 'approved') ||
        (details.isEarlyOut && log.correction_status !== 'approved') ||
        (details.isOutsideRadius && log.correction_status !== 'approved')
      return {
        log,
        details,
        effectivelyFlagged,
      }
    })
  }, [logs])

  const monthFilteredLogs = useMemo(() => {
    if (!filterMonth) return enrichedLogs
    return enrichedLogs.filter(({ log }) => {
      const shiftStart = (log.shift as { start_at?: string } | undefined)?.start_at
      const refIso = shiftStart || log.clock_in_time || log.created_at
      const mytDate = new Date(refIso).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
      })
      return mytDate.startsWith(filterMonth)
    })
  }, [enrichedLogs, filterMonth])

  const counts = useMemo(() => {
    const base = filterWorker
      ? monthFilteredLogs.filter((item) => item.log.worker_id === filterWorker)
      : monthFilteredLogs
    return {
      all: base.length,
      flagged: base.filter((item) => item.effectivelyFlagged).length,
      late: base.filter((item) => item.details.isLate).length,
      early_out: base.filter((item) => item.details.isEarlyOut).length,
      outside: base.filter((item) => item.details.isOutsideRadius || item.details.isSuspiciousGps).length,
      remark: base.filter((item) => item.details.hasAnyRemark).length,
      pending_review: base.filter(
        (item) =>
          item.details.needsSupervisorReview ||
          (item.effectivelyFlagged && item.log.correction_status !== 'approved' && item.log.correction_status !== 'rejected')
      ).length,
    }
  }, [monthFilteredLogs, filterWorker])

  const filteredAndSorted = useMemo(() => {
    const list = monthFilteredLogs.filter(({ log, details, effectivelyFlagged }) => {
      if (filterWorker && log.worker_id !== filterWorker) return false
      if (quickFilter === 'flagged' && !effectivelyFlagged) return false
      if (quickFilter === 'late' && !details.isLate) return false
      if (quickFilter === 'early_out' && !details.isEarlyOut) return false
      if (quickFilter === 'outside' && !details.isOutsideRadius && !details.isSuspiciousGps) return false
      if (quickFilter === 'remark' && !details.hasAnyRemark) return false
      if (
        quickFilter === 'pending_review' &&
        !details.needsSupervisorReview &&
        !(effectivelyFlagged && log.correction_status !== 'approved' && log.correction_status !== 'rejected')
      ) {
        return false
      }
      return true
    })

    return [...list].sort((a, b) => {
      const aPriority =
        a.details.needsSupervisorReview || a.effectivelyFlagged ? 1 : 0
      const bPriority =
        b.details.needsSupervisorReview || b.effectivelyFlagged ? 1 : 0
      if (bPriority !== aPriority) return bPriority - aPriority
      return new Date(b.log.created_at).getTime() - new Date(a.log.created_at).getTime()
    })
  }, [monthFilteredLogs, filterWorker, quickFilter])

  function openReviewModal(item: EnrichedLog) {
    setReviewModal(item)
    setSvNoteInput(item.details.svReviewNote || '')
  }

  async function handleReviewDecision(decision: 'approved' | 'rejected') {
    if (!reviewModal) return
    setReviewSubmitting(decision)

    try {
      const res = await fetch('/api/sv/attendance/review', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          log_id: reviewModal.log.id,
          decision,
          sv_note: svNoteInput.trim(),
        }),
      })
      const data = await res.json()

      if (!res.ok) {
        setMessage(`Error: ${data.error || 'Failed to save review'}`)
      } else {
        setMessage(
          decision === 'approved'
            ? 'Attendance reviewed & approved — flag cleared.'
            : 'Attendance reviewed & marked as rejected / flagged.'
        )
        setReviewModal(null)
        setSvNoteInput('')
        await fetchData()
        setTimeout(() => setMessage(''), 4500)
      }
    } catch {
      setMessage('Error: Network failure while saving attendance review.')
    } finally {
      setReviewSubmitting(null)
    }
  }

  const REMARK_PREVIEW_LIMIT = 110

  return (
    <div className="space-y-6">
      {/* Page Title & Monthly Report Action */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-black font-heading">
            Attendance Logs &amp; Verification
          </h1>
          <p className="text-sm text-[#524B4C] mt-0.5">
            Inspect worker punch-in/out times, live GPS addresses, selfie photos, punctuality flags, and monthly hours
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center gap-2 shadow-xs transition-colors flex-shrink-0"
        >
          <FileDown className="w-4 h-4 text-[#D4AF37]" />
          <span>Download Monthly Report</span>
        </button>
      </div>

      {/* Alert Summary Banner */}
      {(counts.flagged > 0 || counts.pending_review > 0) && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-2xl bg-rose-50 border border-rose-200">
          <div className="flex items-start sm:items-center gap-3">
            <div className="w-9 h-9 rounded-xl bg-white border border-rose-200 text-rose-700 flex items-center justify-center flex-shrink-0">
              <AlertTriangle className="w-5 h-5" />
            </div>
            <div>
              <p className="text-sm font-bold text-[#721C24]">
                {counts.flagged} Flagged Record{counts.flagged !== 1 ? 's' : ''}
                {counts.pending_review > 0 &&
                  ` · ${counts.pending_review} Awaiting Supervisor Review`}
              </p>
              <p className="text-xs text-[#9f1239] mt-0.5">
                Includes late punch-ins ({counts.late}), early punch-outs ({counts.early_out}), outside-geofence ({counts.outside}), and staff remarks ({counts.remark})
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setQuickFilter(counts.pending_review > 0 ? 'pending_review' : 'flagged')}
            className="self-start sm:self-center text-xs px-3.5 py-2 rounded-xl font-semibold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/40 shadow-xs transition-colors flex-shrink-0"
          >
            Review Pending ({counts.pending_review || counts.flagged})
          </button>
        </div>
      )}

      {message && (
        <div
          className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-medium ${
            message.startsWith('Error') ? 'badge-red' : 'badge-green'
          }`}
        >
          {message}
        </div>
      )}

      {/* Responsive Filters Bar */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Quick Filter Chips */}
        <div className="flex items-center gap-2 flex-wrap">
          {(
            [
              { id: 'all', label: 'All', count: counts.all },
              { id: 'pending_review', label: 'Needs Review', count: counts.pending_review },
              { id: 'flagged', label: 'Flagged', count: counts.flagged },
              { id: 'late', label: 'Late', count: counts.late },
              { id: 'early_out', label: 'Early Out', count: counts.early_out },
              { id: 'outside', label: 'Outside Radius', count: counts.outside },
              { id: 'remark', label: 'Has Remark', count: counts.remark },
            ] as { id: QuickFilter; label: string; count: number }[]
          ).map((tab) => {
            const active = quickFilter === tab.id
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setQuickFilter(tab.id)}
                className={`px-3 py-1.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  active
                    ? 'bg-[#721C24] text-white border border-[#D4AF37]/50 shadow-xs'
                    : 'bg-white hover:bg-[#FDF2F4] text-[#4A4243] border border-[var(--border)]'
                }`}
              >
                <span>{tab.label}</span>
                <span
                  className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold ${
                    active ? 'bg-[#D4AF37] text-black' : 'bg-[#F5F2F2] text-[#524B4C]'
                  }`}
                >
                  {tab.count}
                </span>
              </button>
            )
          })}

          {filteredAndSorted.length > visibleLimit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 40)}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FDF2F4] text-[#721C24] border border-[var(--border)] hover:border-[#721C24]/50 shadow-xs transition-colors"
              >
                Show More Records ({filteredAndSorted.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>

        {/* Month & Worker Selectors + Reset */}
        <div className="flex items-center gap-2 flex-wrap">
          <div className="relative flex-1 sm:flex-initial">
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value)
                setVisibleLimit(30)
              }}
              className="pl-3.5 pr-9 py-2 text-xs sm:text-sm font-medium rounded-xl appearance-none bg-white border border-[var(--border)] text-black min-w-[165px]"
            >
              {MONTH_FILTER_OPTIONS.map((m) => (
                <option key={m.value || 'all'} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#524B4C]" />
          </div>

          <div className="relative flex-1 sm:flex-initial">
            <select
              value={filterWorker}
              onChange={(e) => {
                setFilterWorker(e.target.value)
                setVisibleLimit(30)
              }}
              className="pl-3.5 pr-9 py-2 text-xs sm:text-sm font-medium rounded-xl appearance-none bg-white border border-[var(--border)] text-black min-w-[170px]"
            >
              <option value="">All Workers</option>
              {workers.map((w) => (
                <option key={w.id} value={w.id}>
                  {w.name}
                </option>
              ))}
            </select>
            <ChevronDown className="w-3.5 h-3.5 absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none text-[#524B4C]" />
          </div>

          {(filterWorker || filterMonth !== '2026-12' || quickFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setFilterWorker('')
                setFilterMonth('2026-12')
                setQuickFilter('all')
                setVisibleLimit(30)
              }}
              className="px-3 py-2 text-xs font-semibold rounded-xl flex items-center gap-1 bg-white hover:bg-[#F5F2F2] border border-[var(--border)] text-[#524B4C]"
            >
              <X className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          )}
        </div>
      </div>

      {/* Attendance Cards List */}
      {loading ? (
        <ListSkeleton count={4} />
      ) : filteredAndSorted.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-16 rounded-2xl bg-white border border-[var(--border)]">
          <ClipboardCheck className="w-10 h-10 mb-3 text-[#524B4C]" />
          <p className="text-sm font-semibold text-black">No matching attendance records</p>
          <p className="text-xs text-[#524B4C] mt-1">
            Try switching filters or selecting All Workers.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredAndSorted.slice(0, visibleLimit).map((item) => {
            const { log, details, effectivelyFlagged } = item
            const workerName = (log.worker as User | undefined)?.name ?? 'Worker'
            const shift = log.shift as
              | {
                  start_at?: string
                  end_at?: string
                  branch?: { name?: string; geofence_radius_meters?: number }
                }
              | undefined
            const allowedRadius = shift?.branch?.geofence_radius_meters ?? 100

            const showReviewButton =
              effectivelyFlagged ||
              details.hasAnyRemark ||
              log.correction_status === 'pending' ||
              log.correction_status === 'approved' ||
              log.correction_status === 'rejected'

            const isLongRemark = details.combinedRemarkText.length > REMARK_PREVIEW_LIMIT
            const remarkPreview = isLongRemark
              ? `${details.combinedRemarkText.slice(0, REMARK_PREVIEW_LIMIT).trimEnd()}…`
              : details.combinedRemarkText

            return (
              <div
                key={log.id}
                className={`rounded-2xl p-4 sm:p-5 bg-white shadow-xs transition-all space-y-4 ${
                  effectivelyFlagged
                    ? 'border-2 border-rose-300 bg-rose-50/20'
                    : 'border border-[var(--border)]'
                }`}
              >
                {/* Card Header: Worker Info, Badges, and Review Action */}
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full bg-black border-2 border-[#D4AF37] text-white flex items-center justify-center text-xs font-bold flex-shrink-0 mt-0.5">
                      {workerName.charAt(0).toUpperCase()}
                    </div>

                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span className="font-bold text-sm sm:text-base text-black">
                          {workerName}
                        </span>

                        {/* Punctuality Badge */}
                        {log.clock_in_time && (
                          details.isLate ? (
                            <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                              <Clock className="w-3 h-3" />
                              Late ({formatLateDuration(details.lateMinutes)})
                            </span>
                          ) : (
                            <span className="badge-green text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                              <CheckCircle2 className="w-3 h-3" />
                              On Time
                            </span>
                          )
                        )}

                        {/* Early Punch-Out Badge */}
                        {log.clock_out_time && details.isEarlyOut && (
                          <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                            <Clock className="w-3 h-3" />
                            Early Out ({formatEarlyOutDuration(details.earlyOutMinutes)})
                          </span>
                        )}

                        {/* Worked Hours Pill */}
                        {log.clock_in_time && log.clock_out_time && (
                          <span className="badge-burgundy text-[11px] px-2.5 py-0.5 rounded-full font-bold flex items-center gap-1">
                            ⏱ {formatWorkedHoursShort(details.workedMinutes)} worked
                          </span>
                        )}

                        {/* Location Flag Badge */}
                        {details.isOutsideRadius && (
                          <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                            <MapPin className="w-3 h-3" />
                            Outside Radius
                          </span>
                        )}

                        {details.isSuspiciousGps && (
                          <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                            <AlertTriangle className="w-3 h-3" />
                            Suspicious GPS
                          </span>
                        )}

                        {/* Remark Symbol Badge */}
                        {details.hasAnyRemark && (
                          <span
                            className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1"
                            title="Worker included an attendance remark"
                          >
                            <MessageSquareText className="w-3 h-3" />
                            Remark
                          </span>
                        )}

                        {/* Review Status Badge */}
                        {log.correction_status === 'approved' && (
                          <span className="badge-green text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                            ✓ Reviewed: Approved
                          </span>
                        )}
                        {log.correction_status === 'rejected' && (
                          <span className="badge-red text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                            ✕ Reviewed: Rejected
                          </span>
                        )}
                        {details.needsSupervisorReview && (
                          <span className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                            ⏳ Needs Review
                          </span>
                        )}
                      </div>

                      <div className="text-xs text-[#524B4C] flex items-center gap-1.5 flex-wrap">
                        {shift?.start_at && (
                          <span className="font-medium text-black">
                            {formatDateMYT(shift.start_at)}
                          </span>
                        )}
                        {shift?.start_at && shift?.end_at && (
                          <>
                            <span>•</span>
                            <span>
                              Shift: {formatTimeMYT(shift.start_at)} – {formatTimeMYT(shift.end_at)}
                            </span>
                          </>
                        )}
                        {shift?.branch?.name && (
                          <>
                            <span>•</span>
                            <span className="text-[#721C24] font-semibold">
                              {shift.branch.name} ({allowedRadius}m radius)
                            </span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Review Action Button */}
                  {showReviewButton && (
                    <button
                      type="button"
                      onClick={() => openReviewModal(item)}
                      className={`self-start sm:self-center px-3.5 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-colors flex-shrink-0 shadow-2xs ${
                        details.needsSupervisorReview
                          ? 'bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50'
                          : 'bg-[#FAF9F9] hover:bg-[#FDF2F4] text-[#721C24] border border-[var(--border)] hover:border-[#721C24]/40'
                      }`}
                    >
                      <ClipboardEdit className="w-3.5 h-3.5" />
                      <span>
                        {log.correction_status === 'approved' || log.correction_status === 'rejected'
                          ? 'Update Review'
                          : 'Review'}
                      </span>
                    </button>
                  )}
                </div>

                {/* Worker Remark Card (with automatic truncation + View Full Remark modal) */}
                {details.hasAnyRemark && (
                  <div className="p-3.5 rounded-xl bg-[#FEF9E7]/85 border border-[#F3D97D] flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <MessageSquareText className="w-4 h-4 text-[#856404] mt-0.5 flex-shrink-0" />
                      <div className="text-xs text-[#4A4243] leading-relaxed min-w-0">
                        <span className="font-bold text-[#856404] mr-1.5">Worker Remark:</span>
                        <span className="text-black break-words">{remarkPreview}</span>
                      </div>
                    </div>

                    {isLongRemark && (
                      <button
                        type="button"
                        onClick={() => setFullRemarkModal(item)}
                        className="self-start sm:self-center px-3 py-1.5 rounded-lg bg-white hover:bg-[#D4AF37]/20 border border-[#D4AF37] text-[11px] font-bold text-[#721C24] flex items-center gap-1 flex-shrink-0 transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>View Full Remark</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Clock In & Clock Out Verification Sub-Cards */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                  {/* CLOCK IN PANEL */}
                  <div className="rounded-xl p-3.5 bg-[#FAF9F9] border border-[var(--border)] flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              log.clock_in_time ? 'bg-emerald-500' : 'bg-neutral-400'
                            }`}
                          />
                          <span className="text-xs font-bold uppercase tracking-wider text-black">
                            Punch In / Clock In
                          </span>
                        </div>

                        {log.clock_in_time && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {log.clock_in_within_radius ? (
                              <span className="badge-green text-[11px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Within ({Math.round(log.clock_in_distance_m ?? 0)}m)
                              </span>
                            ) : (
                              <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Outside ({Math.round(log.clock_in_distance_m ?? 0)}m)
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {log.clock_in_time ? (
                        <>
                          <div className="text-sm font-bold text-black">
                            {formatDateTimeMYT(log.clock_in_time)}
                          </div>

                          {/* Address / Location */}
                          <div className="p-2.5 rounded-lg bg-white border border-[var(--border-subtle)] text-xs text-[#4A4243] space-y-1">
                            <div className="flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#721C24] mt-0.5 flex-shrink-0" />
                              <span className="leading-relaxed break-words">
                                {details.clockInAddress ||
                                  (log.clock_in_lat != null && log.clock_in_lng != null
                                    ? `GPS (${log.clock_in_lat.toFixed(5)}, ${log.clock_in_lng.toFixed(5)})`
                                    : 'Branch coordinates verified')}
                              </span>
                            </div>

                            {log.clock_in_lat != null && log.clock_in_lng != null && (
                              <div className="flex items-center justify-between pl-5 pt-0.5 text-[11px] text-[#524B4C]">
                                <span>
                                  Accuracy: ±{Math.round(log.clock_in_accuracy_m ?? 15)}m
                                </span>
                                <a
                                  href={`https://www.google.com/maps?q=${log.clock_in_lat},${log.clock_in_lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#721C24] font-semibold hover:underline inline-flex items-center gap-0.5"
                                >
                                  <span>View Map</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-[#524B4C] py-2">
                          {log.clock_in_within_radius === false
                            ? 'Attempt blocked — outside branch radius'
                            : 'Not clocked in yet'}
                        </div>
                      )}
                    </div>

                    {log.clock_in_time && (
                      <div>
                        {details.clockInPhotoPath ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModal({ log, details, punchType: 'clock_in' })
                            }
                            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FDF2F4] border border-[var(--border)] hover:border-[#721C24]/50 text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>View Punch-In Photo</span>
                          </button>
                        ) : (
                          <div className="text-[11px] text-[#524B4C] text-center py-1.5 rounded-lg bg-white/60 border border-dashed border-[var(--border)]">
                            No photo on file
                          </div>
                        )}
                      </div>
                    )}
                  </div>

                  {/* CLOCK OUT PANEL */}
                  <div className="rounded-xl p-3.5 bg-[#FAF9F9] border border-[var(--border)] flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <div className="flex items-center gap-2">
                          <span
                            className={`w-2.5 h-2.5 rounded-full ${
                              log.clock_out_time ? 'bg-[#721C24]' : 'bg-neutral-400'
                            }`}
                          />
                          <span className="text-xs font-bold uppercase tracking-wider text-black">
                            Punch Out / Clock Out
                          </span>
                        </div>

                        {log.clock_out_time && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {log.clock_out_within_radius ? (
                              <span className="badge-green text-[11px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3" />
                                Within ({Math.round(log.clock_out_distance_m ?? 0)}m)
                              </span>
                            ) : (
                              <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                                <AlertTriangle className="w-3 h-3" />
                                Outside ({Math.round(log.clock_out_distance_m ?? 0)}m)
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {log.clock_out_time ? (
                        <>
                          <div className="text-sm font-bold text-black">
                            {formatDateTimeMYT(log.clock_out_time)}
                          </div>

                          {/* Address / Location */}
                          <div className="p-2.5 rounded-lg bg-white border border-[var(--border-subtle)] text-xs text-[#4A4243] space-y-1">
                            <div className="flex items-start gap-1.5">
                              <MapPin className="w-3.5 h-3.5 text-[#721C24] mt-0.5 flex-shrink-0" />
                              <span className="leading-relaxed break-words">
                                {details.clockOutAddress ||
                                  (log.clock_out_lat != null && log.clock_out_lng != null
                                    ? `GPS (${log.clock_out_lat.toFixed(5)}, ${log.clock_out_lng.toFixed(5)})`
                                    : 'Branch coordinates verified')}
                              </span>
                            </div>

                            {log.clock_out_lat != null && log.clock_out_lng != null && (
                              <div className="flex items-center justify-between pl-5 pt-0.5 text-[11px] text-[#524B4C]">
                                <span>
                                  Accuracy: ±{Math.round(log.clock_out_accuracy_m ?? 15)}m
                                </span>
                                <a
                                  href={`https://www.google.com/maps?q=${log.clock_out_lat},${log.clock_out_lng}`}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="text-[#721C24] font-semibold hover:underline inline-flex items-center gap-0.5"
                                >
                                  <span>View Map</span>
                                  <ExternalLink className="w-3 h-3" />
                                </a>
                              </div>
                            )}
                          </div>
                        </>
                      ) : (
                        <div className="text-xs text-[#524B4C] py-2">
                          Still on duty / Not clocked out yet
                        </div>
                      )}
                    </div>

                    {log.clock_out_time && (
                      <div>
                        {details.clockOutPhotoPath ? (
                          <button
                            type="button"
                            onClick={() =>
                              setPhotoModal({ log, details, punchType: 'clock_out' })
                            }
                            className="w-full py-2 px-3 rounded-xl bg-white hover:bg-[#FDF2F4] border border-[var(--border)] hover:border-[#721C24]/50 text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5 transition-colors shadow-2xs"
                          >
                            <Camera className="w-3.5 h-3.5" />
                            <span>View Punch-Out Photo</span>
                          </button>
                        ) : (
                          <div className="text-[11px] text-[#524B4C] text-center py-1.5 rounded-lg bg-white/60 border border-dashed border-[var(--border)]">
                            No photo on file
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                </div>

                {/* Supervisor Review Audit Note (if already reviewed with a note) */}
                {details.svReviewNote && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] text-xs flex items-start gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#721C24] mt-0.5 flex-shrink-0" />
                    <div>
                      <span className="font-bold text-[#721C24]">Supervisor Review Note: </span>
                      <span className="text-black">{details.svReviewNote}</span>
                    </div>
                  </div>
                )}
              </div>
            )
          })}

          {filteredAndSorted.length > visibleLimit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 40)}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FDF2F4] text-[#721C24] border border-[var(--border)] hover:border-[#721C24]/50 shadow-xs transition-colors"
              >
                Show More Records ({filteredAndSorted.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* 1. Selfie Photo Lightbox Modal */}
      {photoModal && (
        <AttendancePhotoModal
          isOpen={Boolean(photoModal)}
          onClose={() => setPhotoModal(null)}
          logId={photoModal.log.id}
          punchType={photoModal.punchType}
          workerName={(photoModal.log.worker as User | undefined)?.name ?? 'Worker'}
          timestamp={
            photoModal.punchType === 'clock_in'
              ? photoModal.log.clock_in_time
              : photoModal.log.clock_out_time
          }
          address={
            photoModal.punchType === 'clock_in'
              ? photoModal.details.clockInAddress
              : photoModal.details.clockOutAddress
          }
          distanceM={
            photoModal.punchType === 'clock_in'
              ? photoModal.log.clock_in_distance_m
              : photoModal.log.clock_out_distance_m
          }
          withinRadius={
            photoModal.punchType === 'clock_in'
              ? photoModal.log.clock_in_within_radius
              : photoModal.log.clock_out_within_radius
          }
          lat={
            photoModal.punchType === 'clock_in'
              ? photoModal.log.clock_in_lat
              : photoModal.log.clock_out_lat
          }
          lng={
            photoModal.punchType === 'clock_in'
              ? photoModal.log.clock_in_lng
              : photoModal.log.clock_out_lng
          }
        />
      )}

      {/* 2. Full Remark Viewer Modal */}
      {fullRemarkModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => setFullRemarkModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[var(--border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between gap-2">
              <div className="flex items-center gap-2.5 min-w-0">
                <MessageSquareText className="w-5 h-5 text-[#D4AF37] flex-shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-sm font-bold text-white truncate font-heading">
                    Full Worker Remark
                  </h3>
                  <p className="text-xs text-white/80 truncate">
                    {(fullRemarkModal.log.worker as User | undefined)?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setFullRemarkModal(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3.5 max-h-[70dvh] overflow-y-auto">
              {fullRemarkModal.details.clockInRemark && (
                <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#721C24]">
                    Clock-In Remark
                  </span>
                  <p className="text-xs sm:text-sm text-black leading-relaxed whitespace-pre-wrap">
                    {fullRemarkModal.details.clockInRemark}
                  </p>
                </div>
              )}

              {fullRemarkModal.details.clockOutRemark && (
                <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#721C24]">
                    Clock-Out Remark
                  </span>
                  <p className="text-xs sm:text-sm text-black leading-relaxed whitespace-pre-wrap">
                    {fullRemarkModal.details.clockOutRemark}
                  </p>
                </div>
              )}

              {fullRemarkModal.details.legacyReason && (
                <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-1">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-[#721C24]">
                    Submitted Reason
                  </span>
                  <p className="text-xs sm:text-sm text-black leading-relaxed whitespace-pre-wrap">
                    {fullRemarkModal.details.legacyReason}
                  </p>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setFullRemarkModal(null)}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black"
                >
                  Close
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const target = fullRemarkModal
                    setFullRemarkModal(null)
                    openReviewModal(target)
                  }}
                  className="px-4 py-2 rounded-xl text-xs font-semibold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/40"
                >
                  Review Attendance
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. Supervisor Attendance Review Modal */}
      {reviewModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => !reviewSubmitting && setReviewModal(null)}
        >
          <div
            className="w-full sm:max-w-lg bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl overflow-hidden flex flex-col max-h-[92dvh]"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Header */}
            <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <ClipboardEdit className="w-5 h-5 text-[#D4AF37] flex-shrink-0" />
                <div className="min-w-0">
                  <h3 className="text-base font-bold text-white truncate font-heading">
                    Review Attendance &amp; Remark
                  </h3>
                  <p className="text-xs text-white/80 truncate">
                    {(reviewModal.log.worker as User | undefined)?.name}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !reviewSubmitting && setReviewModal(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Body */}
            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              {/* Flag Summary */}
              {reviewModal.details.flagReasons.length > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 space-y-1">
                  <span className="text-xs font-bold text-[#721C24] flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                    Detected Flags
                  </span>
                  <p className="text-xs text-[#9f1239] font-medium">
                    {reviewModal.details.flagReasons.join(' • ')}
                  </p>
                </div>
              )}

              {/* Worker Remarks */}
              <div className="p-3.5 rounded-xl bg-[#FEF9E7]/85 border border-[#F3D97D] space-y-2">
                <span className="text-xs font-bold text-[#856404] flex items-center gap-1.5">
                  <MessageSquareText className="w-4 h-4" />
                  Worker Remark / Explanation
                </span>
                {reviewModal.details.hasAnyRemark ? (
                  <div className="space-y-2 text-xs text-black leading-relaxed whitespace-pre-wrap">
                    {reviewModal.details.clockInRemark && (
                      <div>
                        <strong className="text-[#721C24]">Clock-In: </strong>
                        {reviewModal.details.clockInRemark}
                      </div>
                    )}
                    {reviewModal.details.clockOutRemark && (
                      <div>
                        <strong className="text-[#721C24]">Clock-Out: </strong>
                        {reviewModal.details.clockOutRemark}
                      </div>
                    )}
                    {reviewModal.details.legacyReason && (
                      <div>{reviewModal.details.legacyReason}</div>
                    )}
                  </div>
                ) : (
                  <p className="text-xs text-[#524B4C] italic">
                    No written remark was provided by the worker for this record.
                  </p>
                )}
              </div>

              {/* Quick Photo Evidence Shortcut Buttons inside Review Modal */}
              {(reviewModal.details.clockInPhotoPath || reviewModal.details.clockOutPhotoPath) && (
                <div className="flex items-center gap-2 flex-wrap">
                  {reviewModal.details.clockInPhotoPath && (
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModal({
                          log: reviewModal.log,
                          details: reviewModal.details,
                          punchType: 'clock_in',
                        })
                      }
                      className="flex-1 py-2 px-3 rounded-xl bg-[#FAF9F9] hover:bg-[#FDF2F4] border border-[var(--border)] text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Inspect Punch-In Photo</span>
                    </button>
                  )}
                  {reviewModal.details.clockOutPhotoPath && (
                    <button
                      type="button"
                      onClick={() =>
                        setPhotoModal({
                          log: reviewModal.log,
                          details: reviewModal.details,
                          punchType: 'clock_out',
                        })
                      }
                      className="flex-1 py-2 px-3 rounded-xl bg-[#FAF9F9] hover:bg-[#FDF2F4] border border-[var(--border)] text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5"
                    >
                      <Camera className="w-3.5 h-3.5" />
                      <span>Inspect Punch-Out Photo</span>
                    </button>
                  )}
                </div>
              )}

              {/* Supervisor Review Note */}
              <div className="space-y-1.5">
                <label className="text-xs font-bold text-black block">
                  Supervisor Review Note (Optional)
                </label>
                <textarea
                  rows={3}
                  value={svNoteInput}
                  onChange={(e) => setSvNoteInput(e.target.value)}
                  placeholder="Add an audit remark (e.g., Approved deployment to Subang branch / Late warning issued)..."
                  className="w-full rounded-xl bg-white border border-[#D6CFD0] p-3 text-xs text-black placeholder:text-neutral-400"
                  style={{ resize: 'none' }}
                />
              </div>
            </div>

            {/* Decision Buttons Footer */}
            <div className="px-5 py-4 bg-[#FAF9F9] border-t border-[var(--border)] flex flex-col sm:flex-row gap-2.5 pb-safe">
              <button
                type="button"
                onClick={() => handleReviewDecision('approved')}
                disabled={reviewSubmitting !== null}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-55 transition-colors"
              >
                {reviewSubmitting === 'approved' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Check className="w-4 h-4" />
                )}
                <span>Approve &amp; Clear Flag</span>
              </button>

              <button
                type="button"
                onClick={() => handleReviewDecision('rejected')}
                disabled={reviewSubmitting !== null}
                className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/40 flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-55 transition-colors"
              >
                {reviewSubmitting === 'rejected' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <X className="w-4 h-4" />
                )}
                <span>Reject / Keep Flagged</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 4. Monthly Worker Attendance & Hours Report Modal */}
      <MonthlyAttendanceReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        workers={workers}
        initialWorkerId={filterWorker || undefined}
        initialMonth={filterMonth || undefined}
      />
    </div>
  )
}
