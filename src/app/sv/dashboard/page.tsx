import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'
import {
  Users,
  Calendar,
  FileText,
  AlertTriangle,
  Megaphone,
  MapPin,
  Clock,
  PlusCircle,
  CheckCircle2,
  ChevronRight,
  ShieldCheck,
  CheckSquare,
  MessageSquareText,
} from 'lucide-react'
import Link from 'next/link'
import { formatTimeMYT, getNowDisplayMYT, getTodayMYT } from '@/lib/utils'
import {
  parseAttendanceDetails,
  formatLateDuration,
  formatEarlyOutDuration,
} from '@/lib/attendance-v2'
import { parseLeaveReason } from '@/lib/leave-reason'
import type { AttendanceLog } from '@/lib/types'

export const dynamic = 'force-dynamic'

export default async function SVDashboard() {
  const supabase = await createClient()
  const {
    data: { user },
  } = await supabase.auth.getUser()
  if (!user) redirect('/login')

  const today = getTodayMYT()

  // Fetch all stats in parallel
  const [
    { data: workers },
    { data: todayShifts },
    { data: pendingLeave },
    { data: flaggedAttendance },
    { data: announcements },
  ] = await Promise.all([
    supabase
      .from('users')
      .select('*')
      .eq('sv_id', user.id)
      .eq('role', 'worker'),
    supabase
      .from('shifts')
      .select('*, worker:users!shifts_worker_id_fkey(name), branch:branches(name)')
      .eq('sv_id', user.id)
      .gte('start_at', `${today}T00:00:00+08:00`)
      .lte('start_at', `${today}T23:59:59+08:00`)
      .neq('status', 'cancelled'),
    supabase
      .from('leave_requests')
      .select('*, worker:users!leave_requests_worker_id_fkey(name)')
      .eq('sv_id', user.id)
      .eq('status', 'pending'),
    supabase
      .from('attendance_logs')
      .select(
        '*, worker:users!attendance_logs_worker_id_fkey(name, sv_id), shift:shifts(start_at, end_at, branch:branches(name))'
      )
      .eq('flagged_for_review', true)
      .order('created_at', { ascending: false }),
    supabase
      .from('announcements')
      .select('*')
      .eq('sv_id', user.id)
      .order('pinned', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(3),
  ])

  const myFlaggedAttendance = (flaggedAttendance ?? []).filter((row) => {
    const w = row.worker as { sv_id?: string | null } | null
    return !w?.sv_id || w.sv_id === user.id
  })

  const stats = [
    {
      label: 'Total Workers',
      value: workers?.length ?? 0,
      subtext: `${(workers ?? []).filter((w) => w.is_active).length} active on payroll`,
      icon: Users,
      iconBg: 'bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]',
      link: '/sv/workers',
      accent: 'border-t-[#721C24]',
      urgent: false,
    },
    {
      label: "Today's Shifts",
      value: todayShifts?.length ?? 0,
      subtext: 'Scheduled operations',
      icon: Calendar,
      iconBg: 'bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]',
      link: '/sv/shifts',
      accent: 'border-t-[#D4AF37]',
      urgent: false,
    },
    {
      label: 'Pending Leave',
      value: pendingLeave?.length ?? 0,
      subtext: (pendingLeave?.length ?? 0) > 0 ? 'Requires your decision' : 'All caught up',
      icon: FileText,
      iconBg: 'bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]',
      link: '/sv/leave',
      accent: 'border-t-[#B8860B]',
      urgent: (pendingLeave?.length ?? 0) > 0,
    },
    {
      label: 'Flagged Attendance',
      value: myFlaggedAttendance.length,
      subtext:
        myFlaggedAttendance.length > 0 ? 'Late or outside geofence' : 'Zero violations',
      icon: AlertTriangle,
      iconBg: 'bg-rose-50 text-[#9f1239] border border-rose-200',
      link: '/sv/attendance',
      accent: 'border-t-[#9f1239]',
      urgent: myFlaggedAttendance.length > 0,
    },
  ]

  return (
    <div className="space-y-8">
      {/* Header section with responsive wrapping */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pb-6 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2.5 flex-wrap">
            <h1 className="text-3xl font-semibold tracking-tight text-black font-heading">
              Supervisor Overview
            </h1>
            <span className="badge-gold text-xs font-semibold px-2.5 py-1 rounded-full flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              HQ Operations
            </span>
          </div>
          <p className="text-sm text-[#524B4C] mt-1 flex items-center gap-2 flex-wrap">
            <span>{getNowDisplayMYT()}</span>
            <span>•</span>
            <span className="text-[#721C24] font-semibold">Shah Alam Region (UTC+8)</span>
          </p>
        </div>

        {/* Quick action buttons */}
        <div className="flex items-center gap-3 flex-wrap">
          <Link
            href="/sv/tasks"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#FDF2F4] border border-[var(--border)] hover:border-[#721C24]/40 text-black flex items-center gap-2 transition-colors shadow-xs"
          >
            <CheckSquare className="w-4 h-4 text-[#721C24]" />
            <span>Add Task</span>
          </Link>
          <Link
            href="/sv/shifts"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-[#721C24] hover:bg-[#58151C] border border-[#D4AF37]/40 text-white flex items-center gap-2 shadow-xs transition-colors"
          >
            <PlusCircle className="w-4 h-4 text-[#D4AF37]" />
            <span>Create Shift</span>
          </Link>
          <Link
            href="/sv/announcements"
            className="px-4 py-2.5 rounded-xl text-xs font-semibold bg-white hover:bg-[#FEF9E7] border border-[var(--border)] hover:border-[#D4AF37] text-black flex items-center gap-2 transition-colors shadow-xs"
          >
            <Megaphone className="w-4 h-4 text-[#856404]" />
            <span>Post Notice</span>
          </Link>
        </div>
      </div>

      {/* Top 4 KPI Stat Cards in Responsive Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-6">
        {stats.map(({ label, value, subtext, icon: Icon, iconBg, link, urgent, accent }) => (
          <Link
            key={label}
            href={link}
            className={`bg-white border border-[var(--border)] border-t-4 ${accent} rounded-2xl p-6 shadow-sm flex flex-col justify-between hover:shadow-md hover:-translate-y-0.5 transition-all group relative overflow-hidden`}
          >
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[#524B4C]">{label}</span>
              <div
                className={`w-10 h-10 rounded-lg ${iconBg} flex items-center justify-center flex-shrink-0 transition-transform group-hover:scale-105`}
              >
                <Icon className="w-5 h-5" />
              </div>
            </div>

            <div className="my-2 flex items-baseline gap-2">
              <span className="text-4xl font-semibold text-[#721C24] tracking-tight font-heading tabular-nums">
                {value}
              </span>
              {urgent && (
                <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37] animate-pulse" />
              )}
            </div>

            <div className="flex items-center justify-between text-xs text-[#524B4C] pt-2 border-t border-[var(--border-subtle)]">
              <span className="truncate">{subtext}</span>
              <span className="text-[#721C24] font-semibold flex items-center gap-0.5 ml-2 group-hover:underline flex-shrink-0">
                View details →
              </span>
            </div>
          </Link>
        ))}
      </div>

      {/* Main Operations Grid: 7 cols on left, 5 cols on right */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left Column (7 cols): Today's Shifts & Flagged Attendance */}
        <div className="lg:col-span-7 space-y-6">
          {/* Today's Shifts Card */}
          <div className="bg-white border border-[var(--border)] rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7] flex items-center justify-center flex-shrink-0">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-black font-heading truncate">
                    Today&apos;s Shifts
                  </h2>
                  <p className="text-xs text-[#524B4C] truncate">
                    Scheduled operations across branches
                  </p>
                </div>
              </div>
              <Link
                href="/sv/shifts"
                className="text-xs text-[#721C24] hover:text-[#58151C] font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
              >
                <span>Manage all</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {(todayShifts ?? []).length === 0 ? (
                <div className="py-12 text-center">
                  <p className="text-sm text-[#524B4C]">No shifts scheduled for today.</p>
                  <Link
                    href="/sv/shifts"
                    className="text-xs text-[#721C24] font-semibold mt-2 inline-block hover:underline"
                  >
                    + Schedule a shift now
                  </Link>
                </div>
              ) : (
                (todayShifts ?? []).map(
                  (shift: {
                    id: string
                    worker?: { name: string }
                    branch?: { name: string }
                    start_at: string
                    end_at: string
                    status: string
                  }) => (
                    <div
                      key={shift.id}
                      className="px-4 sm:px-6 py-4 flex items-start sm:items-center justify-between gap-3 hover:bg-[#FAF9F9] transition-colors"
                    >
                      <div className="flex items-start sm:items-center gap-3 min-w-0 flex-1">
                        <div className="w-10 h-10 rounded-full bg-black border border-[#D4AF37]/60 text-white flex items-center justify-center text-xs font-bold flex-shrink-0 shadow-xs mt-0.5 sm:mt-0">
                          {shift.worker?.name?.charAt(0).toUpperCase() ?? 'W'}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <div className="text-sm font-semibold text-black truncate">
                              {shift.worker?.name ?? 'Assigned Worker'}
                            </div>
                            <span
                              className={`sm:hidden text-[10px] font-semibold px-2 py-0.5 rounded-full uppercase tracking-wider flex-shrink-0 ${
                                shift.status === 'completed'
                                  ? 'badge-green'
                                  : shift.status === 'scheduled'
                                    ? 'badge-burgundy'
                                    : 'badge-slate'
                              }`}
                            >
                              {shift.status}
                            </span>
                          </div>
                          <div className="text-xs text-[#524B4C] flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-x-2 gap-y-1 mt-1 sm:mt-0.5">
                            <span className="flex items-center gap-1 text-[#524B4C] min-w-0">
                              <MapPin className="w-3.5 h-3.5 text-[#721C24] flex-shrink-0" />
                              <span className="truncate">{shift.branch?.name ?? 'Branch'}</span>
                            </span>
                            <span className="hidden sm:inline">•</span>
                            <span className="flex items-center gap-1 text-[#524B4C] whitespace-nowrap">
                              <Clock className="w-3.5 h-3.5 text-[#856404] flex-shrink-0" />
                              <span>
                                {formatTimeMYT(shift.start_at)} – {formatTimeMYT(shift.end_at)}
                              </span>
                            </span>
                          </div>
                        </div>
                      </div>

                      <span
                        className={`hidden sm:inline-block text-xs font-semibold px-2.5 py-1 rounded-full uppercase tracking-wider ml-2 flex-shrink-0 ${
                          shift.status === 'completed'
                            ? 'badge-green'
                            : shift.status === 'scheduled'
                              ? 'badge-burgundy'
                              : 'badge-slate'
                        }`}
                      >
                        {shift.status}
                      </span>
                    </div>
                  )
                )
              )}
            </div>
          </div>

          {/* Flagged Attendance Incidents Box */}
          {myFlaggedAttendance.length > 0 && (
            <div className="bg-white border border-rose-200 rounded-xl shadow-xs overflow-hidden">
              <div className="px-4 sm:px-6 py-4 border-b border-rose-100 bg-rose-50/40 flex items-center justify-between gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-lg bg-rose-100 text-[#9f1239] flex items-center justify-center flex-shrink-0">
                    <AlertTriangle className="w-4.5 h-4.5" />
                  </div>
                  <div className="min-w-0">
                    <h2 className="text-base font-semibold text-[#721C24] font-heading truncate">
                      Flagged Attendance Incidents
                    </h2>
                    <p className="text-xs text-[#9f1239] truncate">
                      Late arrivals, outside-geofence punches, and remarks awaiting review
                    </p>
                  </div>
                </div>
                <Link
                  href="/sv/attendance"
                  className="text-xs text-[#721C24] hover:text-black font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
                >
                  <span>Review all</span>
                  <ChevronRight className="w-3.5 h-3.5" />
                </Link>
              </div>

              <div className="divide-y divide-rose-100">
                {myFlaggedAttendance.slice(0, 4).map((rawLog) => {
                  const log = rawLog as AttendanceLog & {
                    worker?: { name: string }
                    shift?: { start_at: string; branch?: { name: string } }
                  }
                  const details = parseAttendanceDetails(log, log.shift)

                  return (
                    <div
                      key={log.id}
                      className="px-4 sm:px-6 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-rose-50/20 transition-colors"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-sm font-semibold text-black">
                            {log.worker?.name}
                          </span>
                          {details.isLate && (
                            <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                              ⏰ {formatLateDuration(details.lateMinutes)}
                            </span>
                          )}
                          {details.isEarlyOut && (
                            <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                              ⏰ {formatEarlyOutDuration(details.earlyOutMinutes)}
                            </span>
                          )}
                          {details.isOutsideRadius && (
                            <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                              📍 Outside Radius
                            </span>
                          )}
                          {details.isSuspiciousGps && (
                            <span className="badge-red text-[11px] px-2 py-0.5 rounded-full font-semibold">
                              ⚠️ Suspicious GPS
                            </span>
                          )}
                          {details.hasAnyRemark && (
                            <span className="badge-gold text-[11px] px-2 py-0.5 rounded-full font-semibold flex items-center gap-1">
                              <MessageSquareText className="w-3 h-3" />
                              Remark
                            </span>
                          )}
                        </div>

                        <div className="text-xs text-[#524B4C]">
                          {log.shift?.start_at ? formatTimeMYT(log.shift.start_at) : 'Shift'} at{' '}
                          {log.shift?.branch?.name ?? 'Branch'}
                        </div>

                        {details.clockInAddress && (
                          <div className="text-xs text-[#524B4C] truncate max-w-md">
                            📍 {details.clockInAddress}
                          </div>
                        )}
                      </div>

                      <Link
                        href="/sv/attendance"
                        className="px-3.5 py-1.5 rounded-lg bg-[#FDF2F4] hover:bg-[#721C24] hover:text-white border border-[#F5C2C7] text-xs font-semibold text-[#721C24] transition-colors flex-shrink-0 self-start sm:self-center"
                      >
                        Review
                      </Link>
                    </div>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Right Column (5 cols): Pending Leave & Team Notices */}
        <div className="lg:col-span-5 space-y-6">
          {/* Pending Leave Requests Card */}
          <div className="bg-white border border-[var(--border)] rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#FEF9E7] text-[#856404] border border-[#F3D97D] flex items-center justify-center flex-shrink-0">
                  <FileText className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-black font-heading truncate">
                    Pending Leave
                  </h2>
                  <p className="text-xs text-[#524B4C] truncate">
                    Applications awaiting your decision
                  </p>
                </div>
              </div>
              <Link
                href="/sv/leave"
                className="text-xs text-[#721C24] hover:text-[#58151C] font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
              >
                <span>Manage</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {(pendingLeave ?? []).length === 0 ? (
                <div className="py-12 text-center">
                  <div className="w-10 h-10 rounded-full bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto mb-2">
                    <CheckCircle2 className="w-5 h-5" />
                  </div>
                  <p className="text-xs font-medium text-[#524B4C]">No pending leave requests.</p>
                </div>
              ) : (
                (pendingLeave ?? []).map(
                  (req: {
                    id: string
                    worker?: { name: string }
                    start_date: string
                    end_date: string
                    reason: string
                  }) => (
                    <div
                      key={req.id}
                      className="px-6 py-4 space-y-2 hover:bg-[#FAF9F9] transition-colors"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2.5">
                          <div className="w-8 h-8 rounded-full bg-black border border-[#D4AF37]/60 text-white flex items-center justify-center text-xs font-bold">
                            {req.worker?.name?.charAt(0).toUpperCase() ?? 'W'}
                          </div>
                          <div>
                            <div className="text-xs font-bold text-black">{req.worker?.name}</div>
                            <div className="text-[11px] text-[#856404] font-semibold">
                              {req.start_date} → {req.end_date}
                            </div>
                          </div>
                        </div>

                        <Link
                          href="/sv/leave"
                          className="px-3 py-1 rounded-lg text-xs font-semibold badge-gold hover:bg-[#D4AF37] hover:text-black transition-colors"
                        >
                          Decision →
                        </Link>
                      </div>

                      <p className="text-xs text-[#524B4C] bg-[#FAF9F9] p-3 rounded-lg italic border border-[var(--border)]">
                        &ldquo;{parseLeaveReason(req).workerReason}&rdquo;
                      </p>
                    </div>
                  )
                )
              )}
            </div>
          </div>

          {/* Announcements Card */}
          <div className="bg-white border border-[var(--border)] rounded-xl shadow-xs overflow-hidden">
            <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7] flex items-center justify-center flex-shrink-0">
                  <Megaphone className="w-4.5 h-4.5" />
                </div>
                <div className="min-w-0">
                  <h2 className="text-base font-semibold text-black font-heading truncate">
                    Team Notices
                  </h2>
                  <p className="text-xs text-[#524B4C] truncate">Internal operational bulletins</p>
                </div>
              </div>
              <Link
                href="/sv/announcements"
                className="text-xs text-[#721C24] hover:text-[#58151C] font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
              >
                <span>Manage</span>
                <ChevronRight className="w-3.5 h-3.5" />
              </Link>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {(announcements ?? []).length === 0 ? (
                <div className="py-8 text-center text-xs text-[#524B4C]">
                  No notices posted yet.
                </div>
              ) : (
                (announcements ?? []).map(
                  (a: {
                    id: string
                    title: string
                    content: string
                    pinned: boolean
                    created_at: string
                  }) => (
                    <div
                      key={a.id}
                      className="px-6 py-4 space-y-1.5 hover:bg-[#FAF9F9] transition-colors"
                    >
                      <div className="flex items-center gap-2">
                        {a.pinned && (
                          <span className="badge-gold text-[10px] px-2 py-0.5 rounded-full font-bold">
                            Pinned
                          </span>
                        )}
                        <span className="text-xs font-semibold text-black truncate">{a.title}</span>
                      </div>
                      <p className="text-xs text-[#524B4C] line-clamp-2 leading-relaxed">
                        {a.content}
                      </p>
                    </div>
                  )
                )
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Direct Reports Worker Roster */}
      <div className="bg-white border border-[var(--border)] rounded-xl shadow-xs overflow-hidden">
        <div className="px-4 sm:px-6 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-9 h-9 rounded-lg bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7] flex items-center justify-center flex-shrink-0">
              <Users className="w-4.5 h-4.5" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-semibold text-black font-heading truncate">
                Direct Reports
              </h2>
              <p className="text-xs text-[#524B4C] truncate">
                Active personnel assigned to your supervision
              </p>
            </div>
          </div>
          <Link
            href="/sv/workers"
            className="text-xs text-[#721C24] hover:text-[#58151C] font-semibold flex items-center gap-1 whitespace-nowrap flex-shrink-0"
          >
            <span>View all</span>
            <ChevronRight className="w-3.5 h-3.5" />
          </Link>
        </div>

        <div className="p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
          {(workers ?? []).map(
            (w: { id: string; name: string; is_active: boolean; phone: string }) => (
              <div
                key={w.id}
                className="p-4 rounded-xl border border-[var(--border)] bg-white hover:border-[#D4AF37] hover:shadow-xs transition-all flex flex-col items-center text-center gap-2"
              >
                <div className="w-11 h-11 rounded-full bg-black border-2 border-[#D4AF37]/70 text-white flex items-center justify-center text-sm font-bold shadow-xs">
                  {w.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 w-full">
                  <div className="text-xs font-bold text-black truncate">{w.name}</div>
                  <span
                    className={`text-[10px] px-2.5 py-0.5 rounded-full inline-block mt-1 font-semibold ${
                      w.is_active ? 'badge-green' : 'badge-red'
                    }`}
                  >
                    {w.is_active ? 'Active' : 'Inactive'}
                  </span>
                </div>
              </div>
            )
          )}
        </div>
      </div>
    </div>
  )
}
