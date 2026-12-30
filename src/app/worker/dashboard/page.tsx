'use client'

import { useState, useEffect, useCallback } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Shift, AttendanceLog, Announcement, User, ClockInOutResponse } from '@/lib/types'
import { formatTimeMYT, formatDateTimeMYT, getNowDisplayMYT } from '@/lib/utils'
import {
  parseAttendanceDetails,
  formatLateDuration,
  formatEarlyOutDuration,
  formatWorkedHoursLong,
} from '@/lib/attendance-v2'
import {
  Clock,
  MapPin,
  CheckCircle2,
  AlertTriangle,
  Megaphone,
  Pin,
  Calendar,
  Phone,
  Mail,
  ChevronRight,
  FileText,
  ShieldAlert,
  Sparkles,
  CheckSquare,
  Camera,
  MessageSquareText,
  BarChart3,
} from 'lucide-react'
import Link from 'next/link'
import { CardSkeleton } from '@/components/ui/Skeleton'
import { AttendancePunchModal } from '@/components/worker/AttendancePunchModal'
import { AttendancePhotoModal } from '@/components/attendance/AttendancePhotoModal'

export default function WorkerDashboard() {
  const supabase = createClient()

  const [profile, setProfile] = useState<User | null>(null)
  const [svProfile, setSvProfile] = useState<User | null>(null)
  const [todayShift, setTodayShift] = useState<Shift | null>(null)
  const [attendanceLog, setAttendanceLog] = useState<AttendanceLog | null>(null)
  const [announcements, setAnnouncements] = useState<Announcement[]>([])
  const [loading, setLoading] = useState(true)

  const [punchModalAction, setPunchModalAction] = useState<'clock_in' | 'clock_out' | null>(null)
  const [photoViewerType, setPhotoViewerType] = useState<'clock_in' | 'clock_out' | null>(null)

  const [clockMessage, setClockMessage] = useState('')
  const [clockFlaggedNotice, setClockFlaggedNotice] = useState(false)
  const [currentTimeMYT, setCurrentTimeMYT] = useState('')

  // Live ticking clock in MYT
  useEffect(() => {
    const updateTime = () => {
      const now = new Date()
      setCurrentTimeMYT(
        now.toLocaleTimeString('en-US', {
          timeZone: 'Asia/Kuala_Lumpur',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: true,
        })
      )
    }
    updateTime()
    const interval = setInterval(updateTime, 1000)
    return () => clearInterval(interval)
  }, [])

  const fetchData = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })

    const [{ data: profileData }, { data: shiftData }, { data: announcementsData }] =
      await Promise.all([
        supabase.from('users').select('*').eq('id', user.id).single(),
        supabase
          .from('shifts')
          .select('*, branch:branches(*)')
          .eq('worker_id', user.id)
          .gte('start_at', `${today}T00:00:00+08:00`)
          .lte('start_at', `${today}T23:59:59+08:00`)
          .neq('status', 'cancelled')
          .order('start_at')
          .limit(1)
          .maybeSingle(),
        supabase
          .from('announcements')
          .select('*')
          .order('pinned', { ascending: false })
          .order('created_at', { ascending: false })
          .limit(5),
      ])

    setProfile(profileData)

    if (profileData?.sv_id) {
      const { data: svData } = await supabase
        .from('users')
        .select('*')
        .eq('id', profileData.sv_id)
        .single()
      setSvProfile(svData)

      const svAnnouncements = (announcementsData || []).filter(
        (a: Announcement) => a.sv_id === profileData.sv_id
      )
      setAnnouncements(svAnnouncements)
    }

    if (shiftData) {
      setTodayShift(shiftData)
      const { data: logData } = await supabase
        .from('attendance_logs')
        .select('*')
        .eq('shift_id', shiftData.id)
        .eq('worker_id', user.id)
        .maybeSingle()
      setAttendanceLog(logData)
    } else {
      setTodayShift(null)
      setAttendanceLog(null)
    }

    setLoading(false)
  }, [supabase])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  function handlePunchSuccess(res: ClockInOutResponse) {
    setClockMessage(res.message)
    setClockFlaggedNotice(Boolean(res.flagged))
    fetchData()
    setTimeout(() => {
      setClockMessage('')
    }, 9000)
  }

  const hasClockIn = Boolean(attendanceLog?.clock_in_time)
  const hasClockOut = Boolean(attendanceLog?.clock_out_time)
  const isFlagged = attendanceLog?.flagged_for_review === true
  const branchData = todayShift?.branch as
    | { name: string; geofence_radius_meters: number }
    | undefined

  const parsedDetails = parseAttendanceDetails(attendanceLog, todayShift)

  return (
    <div className="space-y-8">
      {/* Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-2xl font-bold tracking-tight text-black font-heading">
              {loading ? 'Welcome back' : `Hey, ${profile?.name?.split(' ')[0]}! 👋`}
            </h1>
            <span className="badge-burgundy text-xs font-semibold px-2.5 py-1 rounded-full">
              Staff Portal
            </span>
          </div>
          <p className="text-sm text-[#524B4C] mt-1 flex items-center gap-2 flex-wrap">
            <span>{getNowDisplayMYT()}</span>
            <span>•</span>
            <span className="text-[#721C24] font-semibold">Kuala Lumpur (UTC+8)</span>
          </p>
        </div>

        {/* Live Digital Clock Badge */}
        {currentTimeMYT && (
          <div className="self-start sm:self-auto px-4 py-2 rounded-xl bg-white border border-[var(--border)] shadow-xs flex items-center gap-3">
            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <div className="text-right">
              <span className="font-mono text-sm font-bold text-black tracking-wider block">
                {currentTimeMYT}
              </span>
              <span className="text-[11px] text-[#524B4C] block -mt-0.5">Live Shift Time</span>
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Responsive Dashboard Layout */}
      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-start">
        {/* Left Column: Hero Attendance Card */}
        <div className="md:col-span-7 lg:col-span-8 space-y-6">
          {loading ? (
            <CardSkeleton />
          ) : todayShift ? (
            <div className="bg-white border border-[var(--border)] rounded-2xl p-5 sm:p-7 shadow-xs space-y-6">
              {/* Card Header & Status */}
              <div className="flex items-center justify-between gap-2 pb-4 border-b border-[var(--border-subtle)] flex-wrap">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-xl bg-[#FDF2F4] border border-[#F5C2C7] text-[#721C24] flex items-center justify-center">
                    <Calendar className="w-5 h-5" />
                  </div>
                  <div>
                    <span className="text-xs font-bold uppercase tracking-wider text-[#721C24]">
                      Today&apos;s Shift
                    </span>
                    <span className="text-xs text-[#524B4C] block">
                      Live GPS &amp; Selfie Verified Attendance
                    </span>
                  </div>
                </div>

                {hasClockIn && !hasClockOut && (
                  <span className="badge-green text-xs font-semibold px-3 py-1 rounded-full flex items-center gap-1.5 shadow-xs">
                    <span className="w-2 h-2 rounded-full bg-emerald-600 animate-ping" />
                    Active On Duty
                  </span>
                )}
                {hasClockOut && (
                  <span className="badge-gold text-xs font-semibold px-3 py-1 rounded-full">
                    Shift Completed
                  </span>
                )}
                {!hasClockIn && (
                  <span className="badge-slate text-xs font-semibold px-3 py-1 rounded-full">
                    Ready to Punch
                  </span>
                )}
              </div>

              {/* Time & Location */}
              <div className="space-y-3">
                <div className="text-3xl sm:text-4xl font-extrabold text-black tracking-tight font-heading">
                  {formatTimeMYT(todayShift.start_at)} – {formatTimeMYT(todayShift.end_at)}
                </div>
                <div className="flex items-center gap-2 text-sm text-[#524B4C] flex-wrap">
                  <MapPin className="w-4 h-4 text-[#721C24] flex-shrink-0" />
                  <span className="font-semibold text-black">{branchData?.name ?? 'Branch'}</span>
                  <span className="text-[#D6CFD0]">•</span>
                  <span className="text-xs px-2.5 py-0.5 rounded-full bg-[#FAF9F9] border border-[var(--border)] text-[#524B4C]">
                    Geofence Radius: {branchData?.geofence_radius_meters ?? 100}m
                  </span>
                </div>
              </div>

              {/* Toast Banner after Punch */}
              {clockMessage && (
                <div
                  className={`p-4 rounded-xl text-xs sm:text-sm flex items-start gap-3 ${
                    clockFlaggedNotice ? 'badge-gold' : 'badge-green'
                  }`}
                >
                  {clockFlaggedNotice ? (
                    <AlertTriangle className="w-5 h-5 mt-0.5 flex-shrink-0 text-[#856404]" />
                  ) : (
                    <CheckCircle2 className="w-5 h-5 mt-0.5 flex-shrink-0 text-emerald-600" />
                  )}
                  <span className="font-medium leading-relaxed">{clockMessage}</span>
                </div>
              )}

              {/* Recorded Clock-In & Clock-Out Verification Cards */}
              {hasClockIn && attendanceLog && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  {/* Clock-In Summary */}
                  <div className="p-4 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-2.5">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <span className="text-xs font-bold uppercase tracking-wider text-[#721C24]">
                        Clock In
                      </span>
                      <div className="flex items-center gap-1.5 flex-wrap">
                        {parsedDetails.isLate ? (
                          <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                            ⏰ {formatLateDuration(parsedDetails.lateMinutes)}
                          </span>
                        ) : (
                          <span className="badge-green text-[11px] px-2 py-0.5 rounded-full font-semibold">
                            ✓ On Time
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="text-sm font-bold text-black">
                      {formatDateTimeMYT(attendanceLog.clock_in_time!)}
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                      {attendanceLog.clock_in_within_radius ? (
                        <span className="badge-green px-2 py-0.5 rounded-full font-medium">
                          Within Radius ({Math.round(attendanceLog.clock_in_distance_m ?? 0)}m)
                        </span>
                      ) : (
                        <span className="badge-red px-2 py-0.5 rounded-full font-medium">
                          Outside Radius ({Math.round(attendanceLog.clock_in_distance_m ?? 0)}m)
                        </span>
                      )}
                    </div>

                    {parsedDetails.clockInAddress && (
                      <p className="text-xs text-[#524B4C] leading-relaxed line-clamp-2">
                        📍 {parsedDetails.clockInAddress}
                      </p>
                    )}

                    {parsedDetails.clockInPhotoPath && (
                      <button
                        type="button"
                        onClick={() => setPhotoViewerType('clock_in')}
                        className="w-full mt-1 py-1.5 px-3 rounded-lg bg-white hover:bg-[#FDF2F4] border border-[var(--border)] hover:border-[#721C24]/40 text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>View Punch-In Selfie</span>
                      </button>
                    )}
                  </div>

                  {/* Clock-Out Summary */}
                  <div className="p-4 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-2.5 flex flex-col justify-between">
                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between gap-2 flex-wrap">
                        <span className="text-xs font-bold uppercase tracking-wider text-black">
                          Clock Out
                        </span>
                        {hasClockOut && (
                          <div className="flex items-center gap-1.5 flex-wrap">
                            {parsedDetails.isEarlyOut ? (
                              <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                                ⏰ {formatEarlyOutDuration(parsedDetails.earlyOutMinutes)}
                              </span>
                            ) : (
                              <span className="badge-green text-[11px] px-2 py-0.5 rounded-full font-semibold">
                                ✓ Full Shift
                              </span>
                            )}
                          </div>
                        )}
                      </div>

                      {hasClockOut ? (
                        <>
                          <div className="text-sm font-bold text-black">
                            {formatDateTimeMYT(attendanceLog.clock_out_time!)}
                          </div>
                          <div className="flex items-center gap-1.5 flex-wrap text-[11px]">
                            <span
                              className={`px-2 py-0.5 rounded-full font-medium ${
                                attendanceLog.clock_out_within_radius ? 'badge-green' : 'badge-red'
                              }`}
                            >
                              {attendanceLog.clock_out_within_radius
                                ? `Within Radius (${Math.round(attendanceLog.clock_out_distance_m ?? 0)}m)`
                                : `Outside Radius (${Math.round(attendanceLog.clock_out_distance_m ?? 0)}m)`}
                            </span>
                          </div>
                          {parsedDetails.clockOutAddress && (
                            <p className="text-xs text-[#524B4C] leading-relaxed line-clamp-2">
                              📍 {parsedDetails.clockOutAddress}
                            </p>
                          )}
                        </>
                      ) : (
                        <p className="text-xs text-[#524B4C] py-3">
                          Currently on active duty. Remember to punch out with live GPS &amp; selfie
                          at or after {formatTimeMYT(todayShift.end_at)}.
                        </p>
                      )}
                    </div>

                    {hasClockOut && parsedDetails.clockOutPhotoPath && (
                      <button
                        type="button"
                        onClick={() => setPhotoViewerType('clock_out')}
                        className="w-full mt-1 py-1.5 px-3 rounded-lg bg-white hover:bg-[#FDF2F4] border border-[var(--border)] hover:border-[#721C24]/40 text-xs font-semibold text-[#721C24] flex items-center justify-center gap-1.5 transition-colors"
                      >
                        <Camera className="w-3.5 h-3.5" />
                        <span>View Punch-Out Selfie</span>
                      </button>
                    )}
                  </div>
                </div>
              )}

              {/* Total Worked Hours Banner (when both Punch In & Punch Out exist) */}
              {hasClockIn && hasClockOut && (
                <div className="px-4 py-3 rounded-xl bg-[#FDF2F4] border border-[#F5C2C7] flex items-center justify-between gap-2 flex-wrap text-xs">
                  <span className="font-bold text-[#721C24] flex items-center gap-1.5">
                    <Clock className="w-4 h-4" />
                    Total Worked Duration Today
                  </span>
                  <span className="font-extrabold text-black text-sm">
                    {formatWorkedHoursLong(parsedDetails.workedMinutes)}
                  </span>
                </div>
              )}

              {/* Remark & Supervisor Review Status Box */}
              {(parsedDetails.hasAnyRemark || isFlagged || attendanceLog?.correction_status === 'approved' || attendanceLog?.correction_status === 'rejected') && (
                <div
                  className={`rounded-xl p-4 space-y-2 border ${
                    attendanceLog?.correction_status === 'approved'
                      ? 'bg-emerald-50/70 border-emerald-200'
                      : isFlagged || attendanceLog?.correction_status === 'rejected'
                        ? 'bg-rose-50/70 border-rose-200'
                        : 'bg-[#FEF9E7]/80 border-[#F3D97D]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="flex items-center gap-1.5 text-xs font-bold text-black">
                      {isFlagged ? (
                        <ShieldAlert className="w-4 h-4 text-[#9f1239]" />
                      ) : (
                        <MessageSquareText className="w-4 h-4 text-[#856404]" />
                      )}
                      <span>
                        {attendanceLog?.correction_status === 'approved'
                          ? 'Reviewed & Approved by Supervisor'
                          : attendanceLog?.correction_status === 'rejected'
                            ? 'Reviewed & Flagged by Supervisor'
                            : isFlagged
                              ? 'Flagged for Supervisor Review'
                              : 'Attendance Remark Recorded'}
                      </span>
                    </div>

                    {attendanceLog?.correction_status === 'pending' && (
                      <span className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                        ⏳ Pending SV Review
                      </span>
                    )}
                  </div>

                  {parsedDetails.flagReasons.length > 0 && (
                    <p className="text-xs text-[#9f1239] font-medium">
                      Flagged reason: {parsedDetails.flagReasons.join(' · ')}
                    </p>
                  )}

                  {parsedDetails.hasAnyRemark && (
                    <p className="text-xs text-[#4A4243] leading-relaxed">
                      <strong className="text-black">Your Remark:</strong>{' '}
                      {parsedDetails.combinedRemarkText}
                    </p>
                  )}

                  {parsedDetails.svReviewNote && (
                    <p className="text-xs text-black bg-white/80 border border-[var(--border)] rounded-lg p-2.5">
                      <strong className="text-[#721C24]">Supervisor Note:</strong>{' '}
                      {parsedDetails.svReviewNote}
                    </p>
                  )}
                </div>
              )}

              {/* PRIMARY CLOCK IN / CLOCK OUT ACTION BUTTON */}
              <div className="pt-1">
                {!hasClockIn && (
                  <button
                    type="button"
                    onClick={() => setPunchModalAction('clock_in')}
                    className="w-full h-13 py-3.5 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2.5 shadow-sm transition-colors bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white"
                  >
                    <Clock className="w-5 h-5 text-[#D4AF37]" />
                    <span>Clock In / Punch In</span>
                  </button>
                )}

                {hasClockIn && !hasClockOut && (
                  <button
                    type="button"
                    onClick={() => setPunchModalAction('clock_out')}
                    className="w-full h-13 py-3.5 px-6 rounded-xl font-semibold text-base flex items-center justify-center gap-2.5 shadow-sm transition-colors bg-black hover:bg-neutral-900 border border-[#D4AF37]/60 text-white"
                  >
                    <Clock className="w-5 h-5 text-[#D4AF37]" />
                    <span>Clock Out / Punch Out</span>
                  </button>
                )}

                {hasClockIn && hasClockOut && (
                  <div className="py-4 px-6 rounded-xl text-center text-xs font-semibold bg-emerald-50 border border-emerald-200 text-emerald-700">
                    ✨ Shift Completed with Verified Location &amp; Selfie. Great job today!
                  </div>
                )}
              </div>
            </div>
          ) : (
            <div className="bg-white border border-[var(--border)] rounded-2xl p-8 text-center shadow-xs space-y-4">
              <div className="w-12 h-12 rounded-xl bg-[#FDF2F4] border border-[#F5C2C7] text-[#721C24] flex items-center justify-center mx-auto">
                <Calendar className="w-6 h-6" />
              </div>
              <h3 className="font-bold text-base text-black font-heading">
                No Shift Scheduled Today
              </h3>
              <p className="text-xs text-[#524B4C] max-w-sm mx-auto">
                You are currently off duty. You can check your upcoming shifts roster under My
                Shifts.
              </p>
              <Link
                href="/worker/shifts"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl text-xs font-semibold bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white transition-colors shadow-xs"
              >
                <span>View Full Schedule</span>
                <ChevronRight className="w-4 h-4 text-[#D4AF37]" />
              </Link>
            </div>
          )}
        </div>

        {/* Right Column: Quick Actions, Supervisor Card, Announcements */}
        <div className="md:col-span-5 lg:col-span-4 space-y-6">
          {/* Quick Actions Grid */}
          <div>
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#524B4C] mb-3 px-1 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
              Quick Actions
            </h2>
            <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-2 gap-3">
              {[
                {
                  href: '/worker/sales',
                  label: 'Daily Settlement',
                  desc: 'Sales & MTD',
                  icon: BarChart3,
                  iconBg: 'bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]',
                },
                {
                  href: '/worker/tasks',
                  label: 'My Tasks',
                  desc: 'Duties',
                  icon: CheckSquare,
                  iconBg: 'bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]',
                },
                {
                  href: '/worker/shifts',
                  label: 'My Shifts',
                  desc: 'Roster',
                  icon: Calendar,
                  iconBg: 'bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]',
                },
                {
                  href: '/worker/leave',
                  label: 'Apply Leave',
                  desc: 'Time-off',
                  icon: FileText,
                  iconBg: 'bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]',
                },
              ].map(({ href, label, desc, icon: Icon, iconBg }) => (
                <Link
                  key={href}
                  href={href}
                  className="bg-white border border-[var(--border)] rounded-xl p-4 flex flex-col items-center text-center hover:border-[#D4AF37] hover:shadow-xs transition-all group shadow-xs"
                >
                  <div
                    className={`w-10 h-10 rounded-xl ${iconBg} flex items-center justify-center mb-2 group-hover:scale-105 transition-transform`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  <span className="text-xs font-semibold text-black group-hover:text-[#721C24] transition-colors">
                    {label}
                  </span>
                  <span className="text-[10px] text-[#524B4C] mt-0.5">{desc}</span>
                </Link>
              ))}
            </div>
          </div>

          {/* Supervisor Card */}
          {svProfile && (
            <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold uppercase tracking-wider text-[#524B4C]">
                  Assigned Supervisor
                </span>
                <span className="badge-gold text-[10px] px-2 py-0.5 rounded-full font-semibold">
                  Branch Head
                </span>
              </div>

              <div className="flex items-center gap-3">
                <div className="w-11 h-11 rounded-full bg-black border-2 border-[#D4AF37] text-white flex items-center justify-center text-sm font-bold flex-shrink-0 shadow-xs">
                  {svProfile.name.charAt(0).toUpperCase()}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="font-bold text-sm text-black truncate">{svProfile.name}</div>
                  <div className="text-xs text-[#524B4C] font-medium">Workforce Supervisor</div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 pt-2 border-t border-[var(--border-subtle)]">
                {svProfile.phone && (
                  <a
                    href={`tel:${svProfile.phone}`}
                    className="py-2 px-3 rounded-lg bg-[#FAF9F9] hover:bg-[#F5F2F2] border border-[var(--border)] text-xs font-medium text-black flex items-center justify-center gap-1.5 transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Call SV</span>
                  </a>
                )}
                <a
                  href={`mailto:${svProfile.email}`}
                  className="py-2 px-3 rounded-lg bg-[#FAF9F9] hover:bg-[#FDF2F4] border border-[var(--border)] text-xs font-medium text-black flex items-center justify-center gap-1.5 transition-colors"
                >
                  <Mail className="w-3.5 h-3.5 text-[#721C24]" />
                  <span>Email SV</span>
                </a>
              </div>
            </div>
          )}

          {/* Announcements Bulletin */}
          {announcements.length > 0 && (
            <div className="bg-white border border-[var(--border)] rounded-xl p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Megaphone className="w-4 h-4 text-[#721C24]" />
                  <span className="text-xs font-bold uppercase tracking-wider text-black">
                    Announcements
                  </span>
                </div>
                <Link
                  href="/worker/announcements"
                  className="text-xs text-[#721C24] hover:text-[#58151C] font-semibold flex items-center gap-0.5"
                >
                  <span>See all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="space-y-3">
                {announcements.slice(0, 3).map((a) => (
                  <div
                    key={a.id}
                    className="p-3.5 rounded-lg bg-[#FAF9F9] border border-[var(--border)] space-y-1 hover:border-[#D4AF37] transition-colors"
                  >
                    <div className="flex items-center gap-2">
                      {a.pinned && (
                        <span className="badge-gold text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 font-bold">
                          <Pin className="w-2.5 h-2.5" /> Pinned
                        </span>
                      )}
                      <span className="font-semibold text-xs text-black truncate">{a.title}</span>
                    </div>
                    <p className="text-xs text-[#524B4C] line-clamp-2 leading-relaxed">
                      {a.content}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Live GPS Map + Auto Address + Remark + Selfie Verification Modal */}
      {todayShift && punchModalAction && (
        <AttendancePunchModal
          isOpen={Boolean(punchModalAction)}
          onClose={() => setPunchModalAction(null)}
          action={punchModalAction}
          shift={todayShift}
          onSuccess={handlePunchSuccess}
        />
      )}

      {/* Worker Selfie Photo Lightbox */}
      {attendanceLog && photoViewerType && (
        <AttendancePhotoModal
          isOpen={Boolean(photoViewerType)}
          onClose={() => setPhotoViewerType(null)}
          logId={attendanceLog.id}
          punchType={photoViewerType}
          workerName={profile?.name ?? 'My Attendance'}
          timestamp={
            photoViewerType === 'clock_in'
              ? attendanceLog.clock_in_time
              : attendanceLog.clock_out_time
          }
          address={
            photoViewerType === 'clock_in'
              ? parsedDetails.clockInAddress
              : parsedDetails.clockOutAddress
          }
          distanceM={
            photoViewerType === 'clock_in'
              ? attendanceLog.clock_in_distance_m
              : attendanceLog.clock_out_distance_m
          }
          withinRadius={
            photoViewerType === 'clock_in'
              ? attendanceLog.clock_in_within_radius
              : attendanceLog.clock_out_within_radius
          }
          lat={
            photoViewerType === 'clock_in'
              ? attendanceLog.clock_in_lat
              : attendanceLog.clock_out_lat
          }
          lng={
            photoViewerType === 'clock_in'
              ? attendanceLog.clock_in_lng
              : attendanceLog.clock_out_lng
          }
        />
      )}
    </div>
  )
}
