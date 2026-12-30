'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import { createClient } from '@/lib/supabase/client'
import { Shift, User, Branch } from '@/lib/types'
import { formatTimeMYT, formatDateMYT, getStatusColor, capitalize, getTodayMYT } from '@/lib/utils'
import {
  Calendar,
  Plus,
  X,
  AlertCircle,
  Loader2,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Copy,
  Trash2,
  MapPin,
  CheckCircle2,
  Clock,
  Grid3X3,
  ListFilter,
  Building2,
  Sun,
  Moon,
} from 'lucide-react'

type ShiftPeriodFilter = 'all' | 'morning' | 'evening'

// Helper to get Monday of the given date
function getMonday(d: Date): Date {
  const date = new Date(d)
  const day = date.getDay()
  const diff = date.getDate() - day + (day === 0 ? -6 : 1)
  date.setDate(diff)
  date.setHours(0, 0, 0, 0)
  return date
}

// Generate the 7 days (Mon-Sun) from Monday
function getWeekDays(monday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday)
    d.setDate(monday.getDate() + i)
    return d
  })
}

function toDateString(d: Date): string {
  const year = d.getFullYear()
  const month = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

// Classify a shift as Morning (< 12:00 PM MYT) or Evening (>= 12:00 PM MYT)
function getShiftPeriod(startIso: string): 'morning' | 'evening' {
  const hourStr = new Date(startIso).toLocaleTimeString('en-GB', {
    timeZone: 'Asia/Kuala_Lumpur',
    hour: '2-digit',
    hour12: false,
  })
  const hour = parseInt(hourStr, 10)
  return !Number.isNaN(hour) && hour >= 12 ? 'evening' : 'morning'
}

// Pick Main / HQ / First outlet as default
function pickDefaultOutletId(branchList: Branch[]): string {
  if (branchList.length === 0) return 'all'
  const mainOrHq = branchList.find((b) => /main|hq|headquarter/i.test(b.name))
  return mainOrHq ? mainOrHq.id : branchList[0].id
}

const SHIFT_PRESETS = [
  { label: 'Early Morning', period: 'morning' as const, start: '08:30', end: '17:00' },
  { label: 'Morning Standard', period: 'morning' as const, start: '09:00', end: '17:00' },
  { label: 'Mid-Morning', period: 'morning' as const, start: '10:00', end: '18:30' },
  { label: 'Afternoon / Evening', period: 'evening' as const, start: '12:00', end: '20:00' },
  { label: 'Evening Closing', period: 'evening' as const, start: '14:00', end: '22:00' },
]

export default function SVShiftsPage() {
  const supabase = createClient()

  const [shifts, setShifts] = useState<Shift[]>([])
  const [workers, setWorkers] = useState<User[]>([])
  const [branches, setBranches] = useState<Branch[]>([])
  const [loading, setLoading] = useState(true)

  // Outlet selector state (defaults to Main/HQ/First outlet once branches load)
  const [selectedOutletId, setSelectedOutletId] = useState<string>('')
  const [defaultOutletId, setDefaultOutletId] = useState<string>('')
  const [periodFilter, setPeriodFilter] = useState<ShiftPeriodFilter>('all')

  // View state: 'grid' (Weekly Grid Timetable) or 'list'
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid')

  // Week state
  const [currentMonday, setCurrentMonday] = useState<Date>(() => getMonday(new Date()))

  // Modals & form state
  const [showModal, setShowModal] = useState(false)
  const [formLoading, setFormLoading] = useState(false)
  const [copyLoading, setCopyLoading] = useState(false)
  const [formError, setFormError] = useState('')
  const [toastMessage, setToastMessage] = useState('')

  // Form inputs
  const [formWorkerId, setFormWorkerId] = useState('')
  const [formBranchId, setFormBranchId] = useState('')
  const [formDate, setFormDate] = useState(getTodayMYT())
  const [formStartTime, setFormStartTime] = useState('09:00')
  const [formEndTime, setFormEndTime] = useState('17:00')

  // List view extra worker filter
  const [filterWorker, setFilterWorker] = useState('')

  const weekDays = getWeekDays(currentMonday)
  const weekStartStr = toDateString(weekDays[0])
  const weekEndStr = toDateString(weekDays[6])

  const fetchData = useCallback(async () => {
    setLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const rangeStart = `${weekStartStr}T00:00:00+08:00`
    const rangeEnd = `${weekEndStr}T23:59:59+08:00`

    const [{ data: shiftsData }, { data: workersData }, { data: branchesData }] =
      await Promise.all([
        supabase
          .from('shifts')
          .select('*, worker:users!shifts_worker_id_fkey(id, name, email), branch:branches(*)')
          .eq('sv_id', user.id)
          .gte('start_at', rangeStart)
          .lte('start_at', rangeEnd)
          .order('start_at', { ascending: true }),
        supabase
          .from('users')
          .select('*')
          .eq('sv_id', user.id)
          .eq('role', 'worker')
          .eq('is_active', true)
          .order('name'),
        supabase
          .from('branches')
          .select('*')
          .eq('sv_id', user.id)
          .order('name'),
      ])

    const loadedBranches = branchesData || []
    const loadedWorkers = workersData || []
    setShifts(shiftsData || [])
    setWorkers(loadedWorkers)
    setBranches(loadedBranches)

    if (loadedBranches.length > 0) {
      const defId = pickDefaultOutletId(loadedBranches)
      setDefaultOutletId(defId)
      setSelectedOutletId((prev) => prev || defId)
      setFormBranchId((prev) => prev || defId)
    }

    if (loadedWorkers.length > 0) {
      setFormWorkerId((prev) => prev || loadedWorkers[0].id)
    }

    setLoading(false)
  }, [supabase, weekStartStr, weekEndStr])

  useEffect(() => {
    fetchData()
  }, [fetchData])

  const activeOutlet = useMemo(
    () => branches.find((b) => b.id === selectedOutletId) || null,
    [branches, selectedOutletId]
  )

  // Workers visible in the Weekly Grid for the selected outlet:
  // Includes staff assigned to this outlet + any cross-branch reliever who has a shift at this outlet this week
  const visibleWorkers = useMemo(() => {
    if (!selectedOutletId || selectedOutletId === 'all') return workers
    const workerIdsWithShiftAtOutlet = new Set(
      shifts.filter((s) => s.branch_id === selectedOutletId).map((s) => s.worker_id)
    )
    return workers.filter(
      (w) => w.branch_id === selectedOutletId || workerIdsWithShiftAtOutlet.has(w.id)
    )
  }, [workers, shifts, selectedOutletId])

  // Shifts matching selected outlet & shift period (morning / evening)
  const outletShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (selectedOutletId && selectedOutletId !== 'all' && s.branch_id !== selectedOutletId) {
        return false
      }
      if (periodFilter !== 'all' && getShiftPeriod(s.start_at) !== periodFilter) {
        return false
      }
      return true
    })
  }, [shifts, selectedOutletId, periodFilter])

  // Stats for the selected outlet across the entire week (ignoring periodFilter for counts)
  const outletWeekStats = useMemo(() => {
    const base = shifts.filter((s) =>
      selectedOutletId && selectedOutletId !== 'all'
        ? s.branch_id === selectedOutletId && s.status !== 'cancelled'
        : s.status !== 'cancelled'
    )
    let morning = 0
    let evening = 0
    for (const s of base) {
      if (getShiftPeriod(s.start_at) === 'evening') evening += 1
      else morning += 1
    }
    return { total: base.length, morning, evening }
  }, [shifts, selectedOutletId])

  // Sort workers in Add Shift modal so staff belonging to formBranchId appear first
  const sortedModalWorkers = useMemo(() => {
    return [...workers].sort((a, b) => {
      const aHome = a.branch_id === formBranchId ? 0 : 1
      const bHome = b.branch_id === formBranchId ? 0 : 1
      if (aHome !== bHome) return aHome - bHome
      return a.name.localeCompare(b.name)
    })
  }, [workers, formBranchId])

  function showToast(msg: string) {
    setToastMessage(msg)
    setTimeout(() => setToastMessage(''), 4500)
  }

  function prevWeek() {
    const prev = new Date(currentMonday)
    prev.setDate(prev.getDate() - 7)
    setCurrentMonday(prev)
  }

  function nextWeek() {
    const next = new Date(currentMonday)
    next.setDate(next.getDate() + 7)
    setCurrentMonday(next)
  }

  function goToToday() {
    setCurrentMonday(getMonday(new Date()))
  }

  function handleOpenCreate(workerId?: string, dateStr?: string, presetPeriod?: 'morning' | 'evening') {
    const targetBranchId =
      selectedOutletId && selectedOutletId !== 'all'
        ? selectedOutletId
        : defaultOutletId || branches[0]?.id || ''

    setFormBranchId(targetBranchId)

    if (workerId) {
      setFormWorkerId(workerId)
    } else {
      const outletWorker = workers.find((w) => w.branch_id === targetBranchId)
      setFormWorkerId(outletWorker?.id || workers[0]?.id || '')
    }

    if (dateStr) setFormDate(dateStr)

    const effectivePeriod =
      presetPeriod || (periodFilter === 'evening' ? 'evening' : 'morning')

    if (effectivePeriod === 'evening') {
      setFormStartTime('12:00')
      setFormEndTime('20:00')
    } else {
      setFormStartTime('09:00')
      setFormEndTime('17:00')
    }

    setFormError('')
    setShowModal(true)
  }

  async function handleCreateShift(e: React.FormEvent) {
    e.preventDefault()
    setFormLoading(true)
    setFormError('')

    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) return

    const startAt = `${formDate}T${formStartTime}:00+08:00`
    const endAt = `${formDate}T${formEndTime}:00+08:00`

    if (new Date(endAt) <= new Date(startAt)) {
      setFormError('End time must be after start time.')
      setFormLoading(false)
      return
    }

    const { error: insertError } = await supabase.from('shifts').insert({
      worker_id: formWorkerId,
      sv_id: user.id,
      branch_id: formBranchId,
      start_at: startAt,
      end_at: endAt,
      status: 'scheduled',
    })

    if (insertError) {
      if (insertError.code === '23P01') {
        setFormError('Shift Conflict: This worker is already scheduled during this time window.')
      } else {
        setFormError(insertError.message)
      }
      setFormLoading(false)
      return
    }

    showToast('Shift scheduled successfully!')
    setShowModal(false)
    setFormLoading(false)
    fetchData()
  }

  async function handleCopyLastWeek() {
    const scopeName =
      activeOutlet ? activeOutlet.name : 'all outlets'
    const confirmCopy = confirm(
      `Copy last week's roster for ${scopeName} (${toDateString(
        new Date(currentMonday.getTime() - 7 * 86400000)
      )} to ${toDateString(
        new Date(currentMonday.getTime() - 1 * 86400000)
      )}) into this week?\n\nNon-conflicting shifts will be created and overlapping slots skipped automatically.`
    )
    if (!confirmCopy) return

    setCopyLoading(true)
    const {
      data: { user },
    } = await supabase.auth.getUser()
    if (!user) {
      setCopyLoading(false)
      return
    }

    const prevMonday = new Date(currentMonday)
    prevMonday.setDate(prevMonday.getDate() - 7)
    const prevSunday = new Date(prevMonday)
    prevSunday.setDate(prevSunday.getDate() + 6)

    const prevStartIso = `${toDateString(prevMonday)}T00:00:00+08:00`
    const prevEndIso = `${toDateString(prevSunday)}T23:59:59+08:00`

    let query = supabase
      .from('shifts')
      .select('*')
      .eq('sv_id', user.id)
      .neq('status', 'cancelled')
      .gte('start_at', prevStartIso)
      .lte('start_at', prevEndIso)

    if (selectedOutletId && selectedOutletId !== 'all') {
      query = query.eq('branch_id', selectedOutletId)
    }

    const { data: prevShifts, error: fetchErr } = await query

    if (fetchErr) {
      showToast('Error fetching previous week: ' + fetchErr.message)
      setCopyLoading(false)
      return
    }

    if (!prevShifts || prevShifts.length === 0) {
      showToast(`No shifts found in previous week for ${scopeName}.`)
      setCopyLoading(false)
      return
    }

    let insertedCount = 0
    let skippedCount = 0

    for (const shift of prevShifts) {
      const oldStart = new Date(shift.start_at)
      const oldEnd = new Date(shift.end_at)
      const newStart = new Date(oldStart.getTime() + 7 * 86400000).toISOString()
      const newEnd = new Date(oldEnd.getTime() + 7 * 86400000).toISOString()

      const { error: insErr } = await supabase.from('shifts').insert({
        worker_id: shift.worker_id,
        sv_id: user.id,
        branch_id: shift.branch_id,
        start_at: newStart,
        end_at: newEnd,
        status: 'scheduled',
      })

      if (insErr) {
        skippedCount++
      } else {
        insertedCount++
      }
    }

    showToast(
      `Copied ${insertedCount} shifts for ${scopeName}!${
        skippedCount > 0 ? ` (${skippedCount} skipped due to existing schedule)` : ''
      }`
    )
    setCopyLoading(false)
    fetchData()
  }

  async function handleDeleteShift(shiftId: string) {
    if (!confirm('Are you sure you want to delete this shift?')) return
    const { error } = await supabase.from('shifts').delete().eq('id', shiftId)
    if (error) {
      alert('Cannot delete shift: ' + error.message)
    } else {
      showToast('Shift deleted.')
      fetchData()
    }
  }

  return (
    <div className="space-y-5">
      {/* Toast Notification */}
      {toastMessage && (
        <div className="fixed top-5 right-5 z-50 badge-green rounded-xl px-4 py-3 shadow-xl flex items-center gap-2 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* Top Header & Actions */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-black font-heading">
            Shift Schedule Timetable
          </h1>
          <p className="text-sm text-[#524B4C] mt-0.5">
            Monitor and assign morning &amp; evening shifts by outlet with automated conflict protection
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* View Toggle */}
          <div className="flex rounded-xl p-1 bg-white border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'grid'
                  ? 'bg-[#FDF2F4] text-[#721C24]'
                  : 'text-[#524B4C] hover:text-black'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" />
              <span>Weekly Grid</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                viewMode === 'list'
                  ? 'bg-[#FDF2F4] text-[#721C24]'
                  : 'text-[#524B4C] hover:text-black'
              }`}
            >
              <ListFilter className="w-3.5 h-3.5" />
              <span>List View</span>
            </button>
          </div>

          {/* Copy Last Week Button */}
          <button
            type="button"
            onClick={handleCopyLastWeek}
            disabled={copyLoading}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold shadow-2xs bg-[#FEF9E7] hover:bg-[#D4AF37]/25 border border-[#F3D97D] text-[#856404] transition-colors"
            title="Copy non-conflicting shifts from previous week for selected outlet"
          >
            {copyLoading ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Copying...</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Last Week</span>
              </>
            )}
          </button>

          {/* Create Shift Button */}
          <button
            type="button"
            onClick={() => handleOpenCreate()}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-bold shadow-xs bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/45 transition-colors"
          >
            <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Add Shift</span>
          </button>
        </div>
      </div>

      {/* OUTLET DROPDOWN & MORNING / EVENING SHIFT FILTER BAR */}
      <div className="p-4 rounded-2xl bg-white border border-[var(--border)] shadow-xs flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex flex-col sm:flex-row sm:items-center gap-3 flex-1">
          {/* Scalable Outlet Dropdown */}
          <div className="flex-1 sm:max-w-xs">
            <label className="text-[11px] font-bold uppercase tracking-wider text-[#721C24] flex items-center gap-1.5 mb-1">
              <Building2 className="w-3.5 h-3.5" />
              <span>Viewing Outlet Roster</span>
            </label>
            <div className="relative">
              <select
                value={selectedOutletId}
                onChange={(e) => {
                  const val = e.target.value
                  setSelectedOutletId(val)
                  if (val && val !== 'all') setFormBranchId(val)
                }}
                className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-bold rounded-xl appearance-none bg-[#FAF9F9] hover:bg-white border border-[var(--border)] text-black"
              >
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} {b.id === defaultOutletId ? '(Main / Default)' : ''}
                  </option>
                ))}
                <option value="all">All Outlets (Combined Overview)</option>
              </select>
              <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {/* Morning / Evening Shift Filter Pills */}
          <div>
            <span className="text-[11px] font-bold uppercase tracking-wider text-[#524B4C] block mb-1">
              Shift Session
            </span>
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setPeriodFilter('all')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold transition-all ${
                  periodFilter === 'all'
                    ? 'bg-[#721C24] text-white border border-[#D4AF37]/50 shadow-2xs'
                    : 'bg-[#FAF9F9] hover:bg-[#FDF2F4] text-[#4A4243] border border-[var(--border)]'
                }`}
              >
                All ({outletWeekStats.total})
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter('morning')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  periodFilter === 'morning'
                    ? 'bg-[#721C24] text-white border border-[#D4AF37]/50 shadow-2xs'
                    : 'bg-[#FDF2F4]/70 hover:bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]'
                }`}
              >
                <Sun className="w-3.5 h-3.5" />
                <span>Morning ({outletWeekStats.morning})</span>
              </button>
              <button
                type="button"
                onClick={() => setPeriodFilter('evening')}
                className={`px-3 py-2 rounded-xl text-xs font-semibold flex items-center gap-1.5 transition-all ${
                  periodFilter === 'evening'
                    ? 'bg-black text-[#D4AF37] border border-[#D4AF37] shadow-2xs'
                    : 'bg-[#FEF9E7]/80 hover:bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]'
                }`}
              >
                <Moon className="w-3.5 h-3.5" />
                <span>Evening ({outletWeekStats.evening})</span>
              </button>
            </div>
          </div>
        </div>

        {/* Selected Outlet Quick Info Pill */}
        <div className="flex items-center gap-2.5 px-3.5 py-2.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] text-xs self-start lg:self-end">
          <MapPin className="w-4 h-4 text-[#721C24] flex-shrink-0" />
          <div>
            <div className="font-bold text-black">
              {activeOutlet ? activeOutlet.name : 'All Outlets Combined'}
            </div>
            <div className="text-[11px] text-[#524B4C]">
              {visibleWorkers.length} staff in view •{' '}
              {activeOutlet
                ? `${activeOutlet.geofence_radius_meters}m geofence`
                : `${branches.length} branches`}
            </div>
          </div>
        </div>
      </div>

      {/* Week Navigator Bar */}
      <div className="flex flex-col sm:flex-row items-center justify-between gap-3 p-3 rounded-2xl bg-white border border-[var(--border)] shadow-2xs">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={prevWeek}
            className="p-2 rounded-xl bg-[#FAF9F9] hover:bg-[#F5F2F2] border border-[var(--border)] transition-colors"
            title="Previous Week"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={nextWeek}
            className="p-2 rounded-xl bg-[#FAF9F9] hover:bg-[#F5F2F2] border border-[var(--border)] transition-colors"
            title="Next Week"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={goToToday}
            className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-[#FAF9F9] hover:bg-[#FDF2F4] border border-[var(--border)] text-[#4A4243]"
          >
            Current Week
          </button>
        </div>

        <div className="text-sm font-semibold flex items-center gap-2 flex-wrap justify-center">
          <Calendar className="w-4 h-4 text-[#721C24]" />
          <span>
            {weekDays[0].toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })} –{' '}
            {weekDays[6].toLocaleDateString('en-MY', {
              day: 'numeric',
              month: 'short',
              year: 'numeric',
            })}
          </span>
          <span className="text-xs px-2 py-0.5 rounded-full badge-slate font-normal">
            Asia/Kuala_Lumpur (UTC+8)
          </span>
        </div>
      </div>

      {/* WEEKLY GRID TIMETABLE VIEW */}
      {viewMode === 'grid' && (
        <div className="rounded-2xl overflow-hidden bg-white border border-[var(--border)] shadow-xs">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse min-w-[900px]">
              <thead>
                <tr className="bg-[#FAF9F9] border-b border-[var(--border)]">
                  <th className="p-3.5 text-xs font-bold text-[#524B4C] w-52">
                    <div>
                      {activeOutlet ? `${activeOutlet.name} Staff` : 'All Outlet Staff'}
                    </div>
                    <div className="text-[10px] font-normal text-[#524B4C] mt-0.5">
                      Daily Morning &amp; Evening coverage
                    </div>
                  </th>
                  {weekDays.map((day) => {
                    const dayStr = toDateString(day)
                    const isToday = dayStr === getTodayMYT()

                    // Compute Morning & Evening coverage count at selected outlet for this day
                    const dayOutletShifts = shifts.filter((s) => {
                      if (s.status === 'cancelled') return false
                      if (
                        selectedOutletId &&
                        selectedOutletId !== 'all' &&
                        s.branch_id !== selectedOutletId
                      ) {
                        return false
                      }
                      const dMyt = new Date(s.start_at).toLocaleDateString('en-CA', {
                        timeZone: 'Asia/Kuala_Lumpur',
                      })
                      return dMyt === dayStr
                    })
                    const mCount = dayOutletShifts.filter(
                      (s) => getShiftPeriod(s.start_at) === 'morning'
                    ).length
                    const eCount = dayOutletShifts.filter(
                      (s) => getShiftPeriod(s.start_at) === 'evening'
                    ).length

                    return (
                      <th
                        key={day.toISOString()}
                        className={`p-2.5 text-center text-xs font-semibold min-w-[116px] border-l border-[var(--border)] ${
                          isToday ? 'bg-[#FDF2F4]' : ''
                        }`}
                      >
                        <div className={isToday ? 'text-[#721C24] font-bold' : 'text-black'}>
                          {day.toLocaleDateString('en-MY', { weekday: 'short' })}
                        </div>
                        <div className="text-[11px] font-normal text-[#524B4C]">
                          {day.toLocaleDateString('en-MY', { day: 'numeric', month: 'short' })}
                        </div>
                        {/* Daily Morning vs Evening coverage pills */}
                        <div className="flex items-center justify-center gap-1 mt-1.5">
                          <span
                            title={`${mCount} Morning shift(s)`}
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold inline-flex items-center gap-0.5 ${
                              mCount > 0
                                ? 'bg-[#FDF2F4] text-[#721C24] border border-[#F5C2C7]'
                                : 'bg-neutral-100 text-neutral-400'
                            }`}
                          >
                            <Sun className="w-2.5 h-2.5" />
                            {mCount}
                          </span>
                          <span
                            title={`${eCount} Evening shift(s)`}
                            className={`text-[10px] px-1.5 py-0.2 rounded-full font-bold inline-flex items-center gap-0.5 ${
                              eCount > 0
                                ? 'bg-[#FEF9E7] text-[#856404] border border-[#F3D97D]'
                                : 'bg-neutral-100 text-neutral-400'
                            }`}
                          >
                            <Moon className="w-2.5 h-2.5" />
                            {eCount}
                          </span>
                        </div>
                      </th>
                    )
                  })}
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={8} className="py-16 text-center">
                      <Loader2 className="w-6 h-6 animate-spin mx-auto text-[#721C24]" />
                    </td>
                  </tr>
                ) : visibleWorkers.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-12 text-center text-xs text-[#524B4C] space-y-2">
                      <p>No active staff assigned to this outlet yet.</p>
                      <button
                        type="button"
                        onClick={() => handleOpenCreate()}
                        className="px-3.5 py-1.5 rounded-xl bg-[#721C24] text-white font-semibold"
                      >
                        + Assign Shift at This Outlet
                      </button>
                    </td>
                  </tr>
                ) : (
                  visibleWorkers.map((worker) => {
                    const isReliever =
                      selectedOutletId &&
                      selectedOutletId !== 'all' &&
                      worker.branch_id !== selectedOutletId

                    return (
                      <tr
                        key={worker.id}
                        className="hover:bg-[#FAF9F9]/70 transition-colors border-b border-[var(--border)]"
                      >
                        {/* Worker info cell */}
                        <td className="p-3.5 align-top">
                          <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 bg-[#721C24] text-[#D4AF37] border border-[#D4AF37]/50">
                              {worker.name.charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-xs font-bold text-black truncate">
                                  {worker.name}
                                </span>
                                {isReliever && (
                                  <span className="badge-gold text-[9px] px-1.5 py-0.2 rounded-full font-bold">
                                    Reliever
                                  </span>
                                )}
                              </div>
                              <div className="text-[10px] text-[#524B4C] truncate">
                                {worker.phone || worker.email}
                              </div>
                            </div>
                          </div>
                        </td>

                        {/* Day cells */}
                        {weekDays.map((day) => {
                          const dayStr = toDateString(day)

                          // All shifts for this worker on this day (to detect cross-outlet deployments too)
                          const allWorkerDayShifts = shifts.filter((s) => {
                            if (s.worker_id !== worker.id) return false
                            const shiftDateMYT = new Date(s.start_at).toLocaleDateString('en-CA', {
                              timeZone: 'Asia/Kuala_Lumpur',
                            })
                            return shiftDateMYT === dayStr
                          })

                          const matchingShifts = allWorkerDayShifts.filter((s) => {
                            if (
                              selectedOutletId &&
                              selectedOutletId !== 'all' &&
                              s.branch_id !== selectedOutletId
                            ) {
                              return false
                            }
                            if (
                              periodFilter !== 'all' &&
                              getShiftPeriod(s.start_at) !== periodFilter
                            ) {
                              return false
                            }
                            return true
                          })

                          const otherOutletShifts =
                            selectedOutletId && selectedOutletId !== 'all'
                              ? allWorkerDayShifts.filter((s) => s.branch_id !== selectedOutletId)
                              : []

                          return (
                            <td
                              key={dayStr}
                              className="p-1.5 align-top h-26 group relative border-l border-[var(--border)]"
                            >
                              <div className="space-y-1.5">
                                {matchingShifts.map((shift) => {
                                  const branch = shift.branch as Branch | undefined
                                  const period = getShiftPeriod(shift.start_at)
                                  const isEvening = period === 'evening'

                                  return (
                                    <div
                                      key={shift.id}
                                      className={`p-2 rounded-xl text-xs relative group/item transition-all shadow-2xs ${
                                        shift.status === 'cancelled'
                                          ? 'bg-rose-50 border border-rose-200 text-rose-700'
                                          : isEvening
                                            ? 'bg-[#FEF9E7] border border-[#F3D97D] text-black'
                                            : 'bg-[#FDF2F4] border border-[#F5C2C7] text-black'
                                      }`}
                                    >
                                      <div className="flex items-center justify-between gap-1 mb-0.5">
                                        <span
                                          className={`text-[9.5px] font-bold uppercase tracking-wide inline-flex items-center gap-0.5 ${
                                            isEvening ? 'text-[#856404]' : 'text-[#721C24]'
                                          }`}
                                        >
                                          {isEvening ? (
                                            <>
                                              <Moon className="w-2.5 h-2.5" /> Evening
                                            </>
                                          ) : (
                                            <>
                                              <Sun className="w-2.5 h-2.5" /> Morning
                                            </>
                                          )}
                                        </span>
                                        <button
                                          type="button"
                                          onClick={() => handleDeleteShift(shift.id)}
                                          className="opacity-0 group-hover/item:opacity-100 p-0.5 rounded text-rose-600 hover:text-rose-800 transition-opacity"
                                          title="Delete Shift"
                                        >
                                          <Trash2 className="w-3 h-3" />
                                        </button>
                                      </div>

                                      <div className="font-bold text-[11px] text-black">
                                        {formatTimeMYT(shift.start_at)}
                                      </div>
                                      <div className="text-[10px] text-[#524B4C]">
                                        to {formatTimeMYT(shift.end_at)}
                                      </div>

                                      {selectedOutletId === 'all' && branch && (
                                        <div className="text-[10px] truncate text-[#524B4C] mt-1 flex items-center gap-1">
                                          <MapPin className="w-2.5 h-2.5 flex-shrink-0 text-[#721C24]" />
                                          <span className="truncate">{branch.name}</span>
                                        </div>
                                      )}
                                    </div>
                                  )
                                })}

                                {/* Subtle indicator if home staff is deployed at another outlet that day */}
                                {matchingShifts.length === 0 &&
                                  otherOutletShifts.map((os) => {
                                    const ob = os.branch as Branch | undefined
                                    return (
                                      <div
                                        key={os.id}
                                        className="p-1.5 rounded-lg bg-[#F5F2F2] border border-dashed border-[var(--border)] text-[10px] text-[#524B4C]"
                                        title={`Scheduled at ${ob?.name}`}
                                      >
                                        <span className="font-semibold block truncate">
                                          At {ob?.name ?? 'Other Outlet'}
                                        </span>
                                        <span>{formatTimeMYT(os.start_at)}</span>
                                      </div>
                                    )
                                  })}

                                {/* Quick "+ Morning / + Evening" or "+ Add" hover trigger */}
                                {allWorkerDayShifts.length === 0 && (
                                  <div className="opacity-0 group-hover:opacity-100 transition-opacity flex flex-col gap-1">
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCreate(worker.id, dayStr, 'morning')}
                                      className="w-full py-1 rounded-lg text-[10px] font-semibold bg-[#FDF2F4]/80 hover:bg-[#FDF2F4] text-[#721C24] border border-dashed border-[#F5C2C7] flex items-center justify-center gap-0.5"
                                    >
                                      <Plus className="w-2.5 h-2.5" /> Morning
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => handleOpenCreate(worker.id, dayStr, 'evening')}
                                      className="w-full py-1 rounded-lg text-[10px] font-semibold bg-[#FEF9E7]/80 hover:bg-[#FEF9E7] text-[#856404] border border-dashed border-[#F3D97D] flex items-center justify-center gap-0.5"
                                    >
                                      <Plus className="w-2.5 h-2.5" /> Evening
                                    </button>
                                  </div>
                                )}
                              </div>
                            </td>
                          )
                        })}
                      </tr>
                    )
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* LIST VIEW */}
      {viewMode === 'list' && (
        <div className="space-y-4">
          <div className="flex gap-3">
            <div className="relative">
              <select
                value={filterWorker}
                onChange={(e) => setFilterWorker(e.target.value)}
                className="pl-3.5 pr-9 py-2 text-xs font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] min-w-[180px]"
              >
                <option value="">All Staff in View</option>
                {visibleWorkers.map((w) => (
                  <option key={w.id} value={w.id}>
                    {w.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-3.5 h-3.5 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16">
              <Loader2 className="w-6 h-6 animate-spin text-[#721C24]" />
            </div>
          ) : outletShifts.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 rounded-2xl bg-white border border-[var(--border)]">
              <Calendar className="w-10 h-10 mb-2 text-[#524B4C]" />
              <p className="text-sm font-semibold text-black">
                No shifts matching this outlet &amp; session filter
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3.5">
              {outletShifts
                .filter((s) => !filterWorker || s.worker_id === filterWorker)
                .map((shift) => {
                  const workerName = (shift.worker as User)?.name || 'Worker'
                  const branch = shift.branch as Branch | undefined
                  const isEvening = getShiftPeriod(shift.start_at) === 'evening'

                  return (
                    <div
                      key={shift.id}
                      className="rounded-2xl p-4 bg-white border border-[var(--border)] card-hover flex flex-col justify-between"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-2 mb-2">
                          <div>
                            <div className="font-bold text-sm text-black">{workerName}</div>
                            <div className="text-xs text-[#721C24] font-semibold mt-0.5">
                              {formatDateMYT(shift.start_at)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-bold flex items-center gap-1 ${
                                isEvening ? 'badge-gold' : 'badge-burgundy'
                              }`}
                            >
                              {isEvening ? (
                                <>
                                  <Moon className="w-2.5 h-2.5" /> Evening
                                </>
                              ) : (
                                <>
                                  <Sun className="w-2.5 h-2.5" /> Morning
                                </>
                              )}
                            </span>
                            <span
                              className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${getStatusColor(
                                shift.status
                              )}`}
                            >
                              {capitalize(shift.status)}
                            </span>
                          </div>
                        </div>

                        <div className="space-y-1.5 text-xs mt-3 pt-2 border-t border-[var(--border-subtle)] text-[#524B4C]">
                          <div className="flex items-center gap-2 font-medium text-black">
                            <Clock className="w-3.5 h-3.5 text-[#856404]" />
                            <span>
                              {formatTimeMYT(shift.start_at)} – {formatTimeMYT(shift.end_at)}
                            </span>
                          </div>
                          {branch && (
                            <div className="flex items-center gap-2">
                              <MapPin className="w-3.5 h-3.5 text-[#721C24]" />
                              <span className="truncate">{branch.name}</span>
                            </div>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 pt-2 flex justify-end border-t border-[var(--border-subtle)]">
                        <button
                          type="button"
                          onClick={() => handleDeleteShift(shift.id)}
                          className="text-xs px-2 py-1 rounded-lg hover:bg-rose-50 hover:text-[#9f1239] text-[#524B4C] transition-colors flex items-center gap-1"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Delete</span>
                        </button>
                      </div>
                    </div>
                  )
                })}
            </div>
          )}
        </div>
      )}

      {/* Create Shift Modal with Morning & Evening Quick Presets */}
      {showModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-[var(--border)] relative">
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl flex items-center justify-center bg-[#721C24] text-[#D4AF37] border border-[#D4AF37]/50">
                  <Calendar className="w-4.5 h-4.5" />
                </div>
                <div>
                  <h2 className="text-base font-bold text-black font-heading">Schedule Shift</h2>
                  <p className="text-xs text-[#524B4C]">
                    Assign outlet morning or evening duty slot
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowModal(false)}
                className="p-1.5 rounded-lg hover:bg-[#F5F2F2] text-[#524B4C]"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="badge-red rounded-xl px-3 py-2.5 text-xs mb-4 flex items-start gap-2">
                <AlertCircle className="w-4 h-4 flex-shrink-0 mt-0.5" />
                <span className="font-medium">{formError}</span>
              </div>
            )}

            <form onSubmit={handleCreateShift} className="space-y-3.5">
              <div>
                <label className="block text-xs font-bold text-[#524B4C] mb-1">
                  Outlet / Workplace Branch *
                </label>
                <div className="relative">
                  <select
                    value={formBranchId}
                    onChange={(e) => setFormBranchId(e.target.value)}
                    className="w-full pl-3.5 pr-9 py-2 text-xs font-semibold rounded-xl appearance-none"
                    required
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.name} ({b.geofence_radius_meters}m geofence)
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#524B4C] mb-1">
                  Worker *
                </label>
                <div className="relative">
                  <select
                    value={formWorkerId}
                    onChange={(e) => setFormWorkerId(e.target.value)}
                    className="w-full pl-3.5 pr-9 py-2 text-xs font-semibold rounded-xl appearance-none"
                    required
                  >
                    {sortedModalWorkers.map((w) => {
                      const wBranch = branches.find((b) => b.id === w.branch_id)
                      const isHome = w.branch_id === formBranchId
                      return (
                        <option key={w.id} value={w.id}>
                          {w.name} — {isHome ? 'Assigned to this Outlet' : `Reliever (${wBranch?.name ?? 'Other'})`}
                        </option>
                      )
                    })}
                  </select>
                  <ChevronDown className="w-3.5 h-3.5 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>

              <div>
                <label className="block text-xs font-bold text-[#524B4C] mb-1">
                  Shift Date *
                </label>
                <input
                  type="date"
                  value={formDate}
                  onChange={(e) => setFormDate(e.target.value)}
                  className="w-full text-xs font-medium rounded-xl"
                  required
                />
              </div>

              {/* 1-Click Morning & Evening Shift Preset Templates */}
              <div>
                <span className="block text-xs font-bold text-[#524B4C] mb-1.5">
                  Quick Shift Templates
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {SHIFT_PRESETS.map((preset) => {
                    const active =
                      formStartTime === preset.start && formEndTime === preset.end
                    return (
                      <button
                        key={preset.label}
                        type="button"
                        onClick={() => {
                          setFormStartTime(preset.start)
                          setFormEndTime(preset.end)
                        }}
                        className={`px-2.5 py-1.5 rounded-lg text-[11px] font-semibold flex items-center gap-1 transition-all ${
                          active
                            ? 'bg-[#721C24] text-white border border-[#D4AF37]'
                            : preset.period === 'evening'
                              ? 'bg-[#FEF9E7] hover:bg-[#D4AF37]/25 text-[#856404] border border-[#F3D97D]'
                              : 'bg-[#FDF2F4] hover:bg-[#F5C2C7]/50 text-[#721C24] border border-[#F5C2C7]'
                        }`}
                      >
                        {preset.period === 'evening' ? (
                          <Moon className="w-3 h-3" />
                        ) : (
                          <Sun className="w-3 h-3" />
                        )}
                        <span>
                          {preset.label} ({preset.start}–{preset.end})
                        </span>
                      </button>
                    )
                  })}
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-[#524B4C] mb-1">
                    Start Time * (MYT)
                  </label>
                  <input
                    type="time"
                    value={formStartTime}
                    onChange={(e) => setFormStartTime(e.target.value)}
                    className="w-full text-xs font-semibold rounded-xl"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-bold text-[#524B4C] mb-1">
                    End Time * (MYT)
                  </label>
                  <input
                    type="time"
                    value={formEndTime}
                    onChange={(e) => setFormEndTime(e.target.value)}
                    className="w-full text-xs font-semibold rounded-xl"
                    required
                  />
                </div>
              </div>

              <div className="pt-2 flex gap-2.5">
                <button
                  type="button"
                  onClick={() => setShowModal(false)}
                  className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black transition-colors"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={formLoading}
                  className="flex-1 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-2 shadow-sm bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 disabled:opacity-60 transition-colors"
                >
                  {formLoading ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Scheduling...</span>
                    </>
                  ) : (
                    <span>Save Shift</span>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  )
}
