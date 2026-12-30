'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Shift, Branch, AttendanceLog } from '@/lib/types'
import {
  formatTimeMYT,
  formatDateMYT,
  getTodayMYT,
  getStatusColor,
  capitalize,
} from '@/lib/utils'
import {
  parseAttendanceDetails,
  formatWorkedHoursShort,
  formatLateDuration,
  formatEarlyOutDuration,
} from '@/lib/attendance-v2'
import {
  Calendar,
  FileDown,
  ChevronDown,
  Sun,
  Moon,
  Clock,
  MapPin,
  CheckCircle2,
} from 'lucide-react'
import { CardSkeleton } from '@/components/ui/Skeleton'
import { MonthlyAttendanceReportModal } from '@/components/sv/MonthlyAttendanceReportModal'

const MONTH_OPTIONS = [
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

function isEveningShift(startIso: string): boolean {
  const hourStr = new Date(startIso).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    hour12: false,
  })
  const h = parseInt(hourStr, 10)
  return !Number.isNaN(h) && h >= 12
}

export default function WorkerShiftsPage() {
  const supabase = createClient()
  const [shifts, setShifts] = useState<Shift[]>([])
  const [logsByShiftId, setLogsByShiftId] = useState<Record<string, AttendanceLog>>({})
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<'upcoming' | 'past' | 'all'>('upcoming')
  const [filterMonth, setFilterMonth] = useState('2026-12')
  const [visibleLimit, setVisibleLimit] = useState(25)
  const [showReportModal, setShowReportModal] = useState(false)

  const fetchData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const nowIso = new Date().toISOString()

    let query = supabase
      .from('shifts')
      .select('*, branch:branches(*)')
      .eq('worker_id', user.id)

    if (filter === 'upcoming') {
      query = query.gte('end_at', nowIso)
    } else if (filter === 'past') {
      query = query.lt('end_at', nowIso)
    }

    const { data: shiftRows } = await query
      .order('start_at', { ascending: filter === 'upcoming' })
      .limit(500)

    const loadedShifts = (shiftRows as Shift[]) || []
    setShifts(loadedShifts)

    if (loadedShifts.length > 0) {
      const { data: attRows } = await supabase
        .from('attendance_logs')
        .select('*')
        .eq('worker_id', user.id)
        .limit(500)

      const map: Record<string, AttendanceLog> = {}
      for (const row of (attRows as AttendanceLog[]) || []) {
        map[row.shift_id] = row
      }
      setLogsByShiftId(map)
    } else {
      setLogsByShiftId({})
    }

    setLoading(false)
  }, [supabase, filter])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const filteredShifts = useMemo(() => {
    if (filter === 'upcoming' || !filterMonth) return shifts
    return shifts.filter((s) => {
      const mytDate = new Date(s.start_at).toLocaleDateString('en-CA', {
        timeZone: 'Asia/Kuala_Lumpur',
      })
      return mytDate.startsWith(filterMonth)
    })
  }, [shifts, filter, filterMonth])

  const todayStr = getTodayMYT()

  return (
    <div className="space-y-6">
      {/* Header + Worker Monthly Attendance Report Button */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl font-bold text-black font-heading">
            My Shifts &amp; Attendance
          </h1>
          <p className="text-sm text-[#524B4C] mt-0.5">
            View your scheduled shifts, daily worked hours, and download your monthly attendance report
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center gap-2 shadow-xs transition-colors flex-shrink-0"
        >
          <FileDown className="w-4 h-4 text-[#D4AF37]" />
          <span>Download Attendance Report</span>
        </button>
      </div>

      {/* Filter Tabs + Month Selector */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex gap-2">
          {(['upcoming', 'past', 'all'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => {
                setFilter(f)
                setVisibleLimit(25)
              }}
              className={`px-4 py-2 rounded-xl text-xs sm:text-sm font-semibold transition-all ${
                filter === f
                  ? 'bg-[#721C24] text-white border border-[#D4AF37]/50 shadow-2xs'
                  : 'bg-white hover:bg-[#FDF2F4] text-[#524B4C] border border-[var(--border)]'
              }`}
            >
              {capitalize(f)}
            </button>
          ))}
        </div>

        {filter !== 'upcoming' && (
          <div className="relative sm:w-52">
            <select
              value={filterMonth}
              onChange={(e) => {
                setFilterMonth(e.target.value)
                setVisibleLimit(25)
              }}
              className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
            >
              {MONTH_OPTIONS.map((m) => (
                <option key={m.value || 'all'} value={m.value}>
                  {m.label}
                </option>
              ))}
            </select>
            <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          </div>
        )}
      </div>

      {/* Shifts List */}
      {loading ? (
        <div className="space-y-3">
          <CardSkeleton />
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : filteredShifts.length === 0 ? (
        <div className="flex flex-col items-center justify-center py-14 rounded-2xl bg-white border border-[var(--border)]">
          <Calendar className="w-9 h-9 mb-2 text-[#524B4C]" />
          <p className="text-sm font-semibold text-black">No {filter} shifts found</p>
          <p className="text-xs text-[#524B4C] mt-1">
            {filter !== 'upcoming' && filterMonth
              ? 'Try selecting another month or All Months.'
              : 'Your supervisor has not scheduled shifts in this view yet.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredShifts.slice(0, visibleLimit).map((shift) => {
            const shiftDateStr = new Date(shift.start_at).toLocaleDateString('en-CA', {
              timeZone: 'Asia/Kuala_Lumpur',
            })
            const isToday = shiftDateStr === todayStr
            const evening = isEveningShift(shift.start_at)
            const log = logsByShiftId[shift.id]
            const parsed = log ? parseAttendanceDetails(log, shift) : null

            return (
              <div
                key={shift.id}
                className={`rounded-2xl p-4 sm:p-5 transition-all ${
                  isToday
                    ? 'bg-[#FDF2F4] border-2 border-[#F5C2C7]'
                    : 'bg-white border border-[var(--border)]'
                }`}
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      {isToday && (
                        <span className="badge-burgundy text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                          Today
                        </span>
                      )}
                      <span className="font-bold text-sm sm:text-base text-black">
                        {formatDateMYT(shift.start_at)}
                      </span>
                      <span
                        className={`text-[10px] px-2 py-0.5 rounded-full font-bold inline-flex items-center gap-1 ${
                          evening ? 'badge-gold' : 'badge-burgundy'
                        }`}
                      >
                        {evening ? (
                          <>
                            <Moon className="w-2.5 h-2.5" /> Evening Shift
                          </>
                        ) : (
                          <>
                            <Sun className="w-2.5 h-2.5" /> Morning Shift
                          </>
                        )}
                      </span>
                    </div>

                    <div className="flex items-center gap-3 flex-wrap text-xs sm:text-sm text-[#4A4243]">
                      <span className="flex items-center gap-1.5 font-semibold text-black">
                        <Clock className="w-3.5 h-3.5 text-[#856404]" />
                        {formatTimeMYT(shift.start_at)} – {formatTimeMYT(shift.end_at)}
                      </span>
                      <span>•</span>
                      <span className="flex items-center gap-1 text-[#721C24] font-semibold">
                        <MapPin className="w-3.5 h-3.5" />
                        {(shift.branch as Branch)?.name}
                      </span>
                    </div>

                    {/* Recorded Punch & Worked Hours Strip */}
                    {log && log.clock_in_time && (
                      <div className="pt-2 mt-1 border-t border-[var(--border-subtle)] flex items-center gap-2 flex-wrap text-xs">
                        <span className="text-[#524B4C]">
                          In: <strong className="text-black">{formatTimeMYT(log.clock_in_time)}</strong>
                        </span>
                        <span className="text-[#524B4C]">
                          Out:{' '}
                          <strong className="text-black">
                            {log.clock_out_time ? formatTimeMYT(log.clock_out_time) : 'Active'}
                          </strong>
                        </span>

                        {log.clock_out_time && parsed && (
                          <span className="badge-burgundy text-[11px] px-2.5 py-0.5 rounded-full font-bold">
                            ⏱ {formatWorkedHoursShort(parsed.workedMinutes)} worked
                          </span>
                        )}

                        {parsed && !parsed.isLate && !parsed.isEarlyOut && log.clock_out_time && (
                          <span className="badge-green text-[11px] px-2 py-0.5 rounded-full font-semibold inline-flex items-center gap-1">
                            <CheckCircle2 className="w-3 h-3" /> On Time · Full Shift
                          </span>
                        )}
                        {parsed?.isLate && (
                          <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                            ⏰ {formatLateDuration(parsed.lateMinutes)}
                          </span>
                        )}
                        {parsed?.isEarlyOut && (
                          <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                            ⏰ {formatEarlyOutDuration(parsed.earlyOutMinutes)}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <span
                    className={`self-start text-xs px-3 py-1 rounded-full font-semibold ${getStatusColor(
                      shift.status
                    )}`}
                  >
                    {capitalize(shift.status)}
                  </span>
                </div>
              </div>
            )
          })}

          {filteredShifts.length > visibleLimit && (
            <div className="pt-2 text-center">
              <button
                type="button"
                onClick={() => setVisibleLimit((prev) => prev + 30)}
                className="px-5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FDF2F4] text-[#721C24] border border-[var(--border)] shadow-2xs transition-colors"
              >
                Show More Shifts ({filteredShifts.length - visibleLimit} remaining)
              </button>
            </div>
          )}
        </div>
      )}

      {/* Worker Monthly Attendance & Worked Hours Report Modal */}
      <MonthlyAttendanceReportModal
        isOpen={showReportModal}
        onClose={() => setShowReportModal(false)}
        mode="worker"
        initialMonth={filterMonth || '2026-12'}
      />
    </div>
  )
}
