'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  X,
  FileSpreadsheet,
  Printer,
  Loader2,
  Award,
  AlertTriangle,
  CheckCircle2,
  ChevronDown,
  Building2,
  TrendingUp,
} from 'lucide-react'
import type { User } from '@/lib/types'
import type { MonthlyAttendanceReportPayload } from '@/lib/monthly-report-builder'
import { formatTimeMYT, formatDateMYT, formatDateTimeMYT } from '@/lib/utils'
import { formatWorkedHoursShort } from '@/lib/attendance-v2'

interface MonthlyAttendanceReportModalProps {
  isOpen: boolean
  onClose: () => void
  mode?: 'sv' | 'worker'
  workers?: User[]
  initialWorkerId?: string
  initialMonth?: string
}

const MONTH_OPTIONS_2026 = [
  { value: '2026-01', label: 'January 2026' },
  { value: '2026-02', label: 'February 2026' },
  { value: '2026-03', label: 'March 2026' },
  { value: '2026-04', label: 'April 2026' },
  { value: '2026-05', label: 'May 2026' },
  { value: '2026-06', label: 'June 2026' },
  { value: '2026-07', label: 'July 2026' },
  { value: '2026-08', label: 'August 2026' },
  { value: '2026-09', label: 'September 2026' },
  { value: '2026-10', label: 'October 2026' },
  { value: '2026-11', label: 'November 2026' },
  { value: '2026-12', label: 'December 2026' },
]

function escapeCsvCell(val: string | number | null | undefined): string {
  const str = val == null ? '' : String(val)
  if (str.includes(',') || str.includes('"') || str.includes('\n')) {
    return `"${str.replace(/"/g, '""')}"`
  }
  return str
}

function escapeHtml(val: string | null | undefined): string {
  if (!val) return ''
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

export function MonthlyAttendanceReportModal({
  isOpen,
  onClose,
  mode = 'sv',
  workers = [],
  initialWorkerId,
  initialMonth,
}: MonthlyAttendanceReportModalProps) {
  const currentMonthStr = new Date()
    .toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
    .slice(0, 7)

  const [selectedWorkerId, setSelectedWorkerId] = useState<string>('')
  const [selectedMonth, setSelectedMonth] = useState<string>(
    MONTH_OPTIONS_2026.some((m) => m.value === currentMonthStr)
      ? currentMonthStr
      : '2026-12'
  )
  const [report, setReport] = useState<MonthlyAttendanceReportPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    if (mode === 'sv') {
      if (initialWorkerId) {
        setSelectedWorkerId(initialWorkerId)
      } else if (!selectedWorkerId && workers.length > 0) {
        setSelectedWorkerId(workers[0].id)
      }
    }
    if (initialMonth && MONTH_OPTIONS_2026.some((m) => m.value === initialMonth)) {
      setSelectedMonth(initialMonth)
    }
  }, [isOpen, mode, initialWorkerId, initialMonth, workers, selectedWorkerId])

  const loadReport = useCallback(async () => {
    if (!isOpen || !selectedMonth) return
    if (mode === 'sv' && !selectedWorkerId) return

    setLoading(true)
    setError('')
    try {
      const endpoint =
        mode === 'worker'
          ? `/api/worker/attendance/report?month=${encodeURIComponent(selectedMonth)}`
          : `/api/sv/attendance/report?worker_id=${encodeURIComponent(
              selectedWorkerId
            )}&month=${encodeURIComponent(selectedMonth)}`

      const res = await fetch(endpoint)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate monthly report')
      }
      setReport(data as MonthlyAttendanceReportPayload)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load monthly report')
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [isOpen, mode, selectedWorkerId, selectedMonth])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  if (!isOpen) return null

  function handleDownloadCsv() {
    if (!report) return
    const { worker, supervisor, period, summary, rows, leaves } = report

    const lines: string[] = []
    lines.push('MYSV WORKFORCE OPERATIONS SYSTEM - OFFICIAL MONTHLY ATTENDANCE REPORT')
    lines.push(
      `Report Period,${escapeCsvCell(period.monthDisplay)} (${period.startDate} to ${period.endDate})`
    )
    lines.push(`Generated At,${escapeCsvCell(formatDateTimeMYT(period.generatedAtIso))}`)
    lines.push('')
    lines.push('WORKER & ASSIGNMENT DETAILS')
    lines.push(`Worker Name,${escapeCsvCell(worker.name)}`)
    lines.push(`Email,${escapeCsvCell(worker.email)}`)
    lines.push(`Phone,${escapeCsvCell(worker.phone)}`)
    lines.push(`Assigned Home Branch,${escapeCsvCell(worker.assignedBranchName)}`)
    lines.push(`Employment Status,${worker.isActive ? 'Active' : 'Inactive'}`)
    lines.push(`Reporting Supervisor,${escapeCsvCell(supervisor.name)} (${supervisor.email})`)
    lines.push('')
    lines.push('MONTHLY HOURS & COMPLIANCE SUMMARY')
    lines.push(`Total Hours Worked,${escapeCsvCell(summary.totalWorkedLong)}`)
    lines.push(`Total Worked Hours (Decimal for Payroll),${summary.totalWorkedDecimalHours}`)
    lines.push(`Total Scheduled Hours,${escapeCsvCell(summary.totalScheduledLong)}`)
    lines.push(`Extra / Overtime Worked,${escapeCsvCell(summary.totalOvertimeShort)}`)
    lines.push(`Shortfall / Undertime,${escapeCsvCell(summary.totalUndertimeShort)}`)
    lines.push(`Completed Shifts,${summary.completedShiftsCount} of ${summary.totalShifts}`)
    lines.push(`Attendance Rate,${summary.attendanceRatePct}%`)
    lines.push(`Punctuality Rate,${summary.punctualityRatePct}%`)
    lines.push(`Late Punch-Ins,${summary.lateCount} (${summary.totalLateMinutes} mins total)`)
    lines.push(`Early Punch-Outs,${summary.earlyOutCount} (${summary.totalEarlyOutMinutes} mins total)`)
    lines.push(`Outside Geofence Punches,${summary.outsideRadiusCount}`)
    lines.push(`Approved Leave Days,${summary.approvedLeaveDays}`)
    lines.push('')
    lines.push('SHIFT-BY-SHIFT ATTENDANCE LOG')
    lines.push(
      [
        'Date',
        'Branch Worked',
        'Scheduled Shift',
        'Scheduled Hours',
        'Punch-In Time',
        'Punch-In Address',
        'Punch-Out Time',
        'Punch-Out Address',
        'Actual Hours Worked',
        'Worked Minutes',
        'Late (Mins)',
        'Early Out (Mins)',
        'Compliance & Flags',
        'Worker Remark',
        'Supervisor Review Note',
      ].join(',')
    )

    for (const r of rows) {
      lines.push(
        [
          escapeCsvCell(formatDateMYT(r.shiftStartIso)),
          escapeCsvCell(r.branchName),
          escapeCsvCell(`${formatTimeMYT(r.shiftStartIso)} - ${formatTimeMYT(r.shiftEndIso)}`),
          escapeCsvCell(formatWorkedHoursShort(r.scheduledMinutes)),
          escapeCsvCell(r.clockInTime ? formatTimeMYT(r.clockInTime) : '—'),
          escapeCsvCell(r.clockInAddress || '—'),
          escapeCsvCell(r.clockOutTime ? formatTimeMYT(r.clockOutTime) : '—'),
          escapeCsvCell(r.clockOutAddress || '—'),
          escapeCsvCell(formatWorkedHoursShort(r.workedMinutes)),
          escapeCsvCell(r.workedMinutes),
          escapeCsvCell(r.lateMinutes),
          escapeCsvCell(r.earlyOutMinutes),
          escapeCsvCell(r.complianceLabels.join(' | ')),
          escapeCsvCell(r.remark || ''),
          escapeCsvCell(r.svNote || ''),
        ].join(',')
      )
    }

    lines.push(
      [
        'MONTHLY GRAND TOTAL',
        '',
        `${summary.completedShiftsCount}/${summary.totalShifts} shifts completed`,
        escapeCsvCell(summary.totalScheduledShort),
        '',
        '',
        '',
        '',
        escapeCsvCell(summary.totalWorkedLong),
        summary.totalWorkedMinutes,
        summary.totalLateMinutes,
        summary.totalEarlyOutMinutes,
        '',
        '',
        '',
      ].join(',')
    )

    if (leaves.length > 0) {
      lines.push('')
      lines.push('LEAVE REQUESTS IN THIS MONTH')
      lines.push('Start Date,End Date,Status,Reason')
      for (const lv of leaves) {
        lines.push(
          [
            escapeCsvCell(lv.start_date),
            escapeCsvCell(lv.end_date),
            escapeCsvCell(lv.status.toUpperCase()),
            escapeCsvCell(lv.reason),
          ].join(',')
        )
      }
    }

    const csvContent = '\uFEFF' + lines.join('\r\n')
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const safeName = worker.name.replace(/[^a-zA-Z0-9]+/g, '_')
    const link = document.createElement('a')
    link.href = url
    link.download = `MySV_Attendance_Report_${safeName}_${period.month}.csv`
    document.body.appendChild(link)
    link.click()
    document.body.removeChild(link)
    URL.revokeObjectURL(url)
  }

  function handlePrintOrSavePdf() {
    if (!report) return
    const { worker, supervisor, period, summary, rows, leaves } = report

    const tableRowsHtml =
      rows.length === 0
        ? `<tr><td colspan="7" style="text-align:center;padding:24px;color:#524B4C;">No scheduled shifts recorded for ${escapeHtml(
            period.monthDisplay
          )}.</td></tr>`
        : rows
            .map((r, idx) => {
              const statusBadges = r.complianceLabels
                .map((lbl) => {
                  const isGood =
                    lbl.includes('On Time') ||
                    lbl.includes('Approved') ||
                    lbl.includes('Extra')
                  const bg = isGood ? '#ecfdf5' : lbl.includes('Upcoming') ? '#F5F2F2' : '#fff1f2'
                  const col = isGood ? '#047857' : lbl.includes('Upcoming') ? '#4A4243' : '#9f1239'
                  return `<span style="display:inline-block;padding:2px 7px;border-radius:999px;font-size:10px;font-weight:700;background:${bg};color:${col};margin:1px 2px 1px 0;">${escapeHtml(
                    lbl
                  )}</span>`
                })
                .join('')

              const notesParts: string[] = []
              if (r.remark) notesParts.push(`Remark: ${escapeHtml(r.remark)}`)
              if (r.svNote) notesParts.push(`SV: ${escapeHtml(r.svNote)}`)

              return `
                <tr style="background:${idx % 2 === 0 ? '#ffffff' : '#FAF9F9'};">
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;font-weight:600;white-space:nowrap;">${escapeHtml(
                    formatDateMYT(r.shiftStartIso)
                  )}</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;">${escapeHtml(
                    r.branchName
                  )}</td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;white-space:nowrap;">
                    ${escapeHtml(formatTimeMYT(r.shiftStartIso))} – ${escapeHtml(
                formatTimeMYT(r.shiftEndIso)
              )}
                    <div style="font-size:10px;color:#524B4C;">(${escapeHtml(
                      formatWorkedHoursShort(r.scheduledMinutes)
                    )})</div>
                  </td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;">
                    <div style="font-weight:600;">${
                      r.clockInTime ? escapeHtml(formatTimeMYT(r.clockInTime)) : '—'
                    }</div>
                    ${
                      r.clockInAddress
                        ? `<div style="font-size:9.5px;color:#524B4C;max-width:165px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(
                            r.clockInAddress
                          )}</div>`
                        : ''
                    }
                  </td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;">
                    <div style="font-weight:600;">${
                      r.clockOutTime ? escapeHtml(formatTimeMYT(r.clockOutTime)) : '—'
                    }</div>
                    ${
                      r.clockOutAddress
                        ? `<div style="font-size:9.5px;color:#524B4C;max-width:165px;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(
                            r.clockOutAddress
                          )}</div>`
                        : ''
                    }
                  </td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;font-weight:700;color:#721C24;white-space:nowrap;">
                    ${escapeHtml(formatWorkedHoursShort(r.workedMinutes))}
                  </td>
                  <td style="padding:8px 10px;border-bottom:1px solid #E8E1D6;">
                    <div>${statusBadges}</div>
                    ${
                      notesParts.length > 0
                        ? `<div style="font-size:9.5px;color:#4A4243;margin-top:3px;">${notesParts.join(
                            ' · '
                          )}</div>`
                        : ''
                    }
                  </td>
                </tr>
              `
            })
            .join('')

    const leavesHtml =
      leaves.length > 0
        ? `
        <div style="margin-top:18px;padding:12px 16px;border:1px solid #E8E1D6;border-radius:10px;background:#FAF9F9;">
          <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#721C24;margin-bottom:6px;">Leave Applications in ${escapeHtml(
            period.monthDisplay
          )}</div>
          ${leaves
            .map(
              (lv) =>
                `<div style="font-size:11px;margin-bottom:3px;">• <strong>${escapeHtml(
                  lv.start_date
                )} to ${escapeHtml(lv.end_date)}</strong> [${escapeHtml(
                  lv.status.toUpperCase()
                )}] — ${escapeHtml(lv.reason)}</div>`
            )
            .join('')}
        </div>
      `
        : ''

    const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MySV_Attendance_${escapeHtml(worker.name)}_${escapeHtml(period.month)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #000000;
      background: #ffffff;
      margin: 0;
      padding: 0;
      font-size: 11.5px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  <div style="max-width:960px;margin:0 auto;padding:10px;">
    <div style="background:#721C24;color:#ffffff;padding:18px 22px;border-radius:12px;border-bottom:4px solid #D4AF37;display:flex;justify-content:space-between;align-items:center;">
      <div>
        <div style="font-size:10px;letter-spacing:1.5px;text-transform:uppercase;color:#D4AF37;font-weight:700;">MySV Workforce Operations System</div>
        <h1 style="margin:4px 0 2px;font-size:19px;font-weight:800;">Monthly Attendance &amp; Worked Hours Statement</h1>
        <div style="font-size:11.5px;color:rgba(255,255,255,0.88);">Statement Period: <strong>${escapeHtml(
          period.monthDisplay
        )}</strong> (${escapeHtml(period.startDate)} – ${escapeHtml(period.endDate)})</div>
      </div>
      <div style="text-align:right;">
        <div style="background:rgba(255,255,255,0.14);border:1px solid rgba(212,175,55,0.55);padding:8px 14px;border-radius:10px;">
          <div style="font-size:9.5px;color:#D4AF37;text-transform:uppercase;font-weight:700;">Total Worked Hours</div>
          <div style="font-size:14.5px;font-weight:800;color:#ffffff;margin-top:2px;">${escapeHtml(
            summary.totalWorkedLong
          )}</div>
          <div style="font-size:10px;color:rgba(255,255,255,0.82);">(${
            summary.totalWorkedDecimalHours
          } decimal hrs)</div>
        </div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:12px;margin-top:14px;">
      <div style="border:1px solid #E8E1D6;border-radius:10px;padding:12px 14px;background:#FAF9F9;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#721C24;margin-bottom:5px;">Staff Profile &amp; Assigned Outlet</div>
        <div><strong>Staff Name:</strong> ${escapeHtml(worker.name)}</div>
        <div><strong>Assigned Outlet:</strong> ${escapeHtml(worker.assignedBranchName)}</div>
        <div><strong>Contact:</strong> ${escapeHtml(worker.email)} · ${escapeHtml(worker.phone)}</div>
        <div><strong>Status:</strong> ${worker.isActive ? 'Active Staff' : 'Inactive'}</div>
      </div>
      <div style="border:1px solid #E8E1D6;border-radius:10px;padding:12px 14px;background:#FAF9F9;">
        <div style="font-size:10px;font-weight:700;text-transform:uppercase;color:#721C24;margin-bottom:5px;">Supervision &amp; Statement Info</div>
        <div><strong>Reporting Supervisor:</strong> ${escapeHtml(supervisor.name)}</div>
        <div><strong>Supervisor Contact:</strong> ${escapeHtml(supervisor.email)} · ${escapeHtml(
      supervisor.phone
    )}</div>
        <div><strong>Generated On:</strong> ${escapeHtml(
          formatDateTimeMYT(period.generatedAtIso)
        )}</div>
        <div><strong>Approved Leave in Month:</strong> ${summary.approvedLeaveDays} day(s)</div>
      </div>
    </div>

    <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:10px;margin-top:12px;">
      <div style="border:1px solid #F5C2C7;background:#FDF2F4;border-radius:10px;padding:9px 11px;">
        <div style="font-size:9.5px;color:#721C24;font-weight:700;text-transform:uppercase;">Shifts Completed</div>
        <div style="font-size:15px;font-weight:800;margin-top:2px;">${summary.completedShiftsCount} / ${
      summary.totalShifts
    }</div>
        <div style="font-size:9.5px;color:#524B4C;">Attendance: ${summary.attendanceRatePct}%</div>
      </div>
      <div style="border:1px solid #F3D97D;background:#FEF9E7;border-radius:10px;padding:9px 11px;">
        <div style="font-size:9.5px;color:#856404;font-weight:700;text-transform:uppercase;">Worked vs Scheduled</div>
        <div style="font-size:14.5px;font-weight:800;margin-top:2px;">${escapeHtml(
          summary.totalWorkedShort
        )} / ${escapeHtml(summary.totalScheduledShort)}</div>
        <div style="font-size:9.5px;color:#524B4C;">Extra/OT: +${escapeHtml(
          summary.totalOvertimeShort
        )}</div>
      </div>
      <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:9px 11px;">
        <div style="font-size:9.5px;color:#047857;font-weight:700;text-transform:uppercase;">Punctuality Score</div>
        <div style="font-size:15px;font-weight:800;margin-top:2px;">${
          summary.punctualityRatePct
        }%</div>
        <div style="font-size:9.5px;color:#524B4C;">${summary.onTimeFullShiftsCount} full on-time shifts</div>
      </div>
      <div style="border:1px solid #fecdd3;background:#fff1f2;border-radius:10px;padding:9px 11px;">
        <div style="font-size:9.5px;color:#9f1239;font-weight:700;text-transform:uppercase;">Exceptions</div>
        <div style="font-size:13.5px;font-weight:800;margin-top:2px;">${summary.lateCount} Late · ${
      summary.earlyOutCount
    } Early Out</div>
        <div style="font-size:9.5px;color:#524B4C;">${summary.outsideRadiusCount} outside geofence</div>
      </div>
    </div>

    <table style="width:100%;border-collapse:collapse;margin-top:14px;border:1px solid #E8E1D6;font-size:10px;">
      <thead>
        <tr style="background:#721C24;color:#ffffff;text-align:left;">
          <th style="padding:8px 9px;">Date</th>
          <th style="padding:8px 9px;">Outlet</th>
          <th style="padding:8px 9px;">Shift Hours</th>
          <th style="padding:8px 9px;">Punch In</th>
          <th style="padding:8px 9px;">Punch Out</th>
          <th style="padding:8px 9px;">Worked</th>
          <th style="padding:8px 9px;">Compliance &amp; Remarks</th>
        </tr>
      </thead>
      <tbody>
        ${tableRowsHtml}
      </tbody>
      <tfoot>
        <tr style="background:#FEF9E7;border-top:2px solid #D4AF37;font-weight:800;">
          <td colspan="5" style="padding:10px;text-align:right;color:#721C24;font-size:11.5px;">
            TOTAL WORKED HOURS FOR ${escapeHtml(period.monthDisplay.toUpperCase())}:
          </td>
          <td colspan="2" style="padding:10px;color:#000000;font-size:12px;">
            ${escapeHtml(summary.totalWorkedLong)} (${summary.totalWorkedDecimalHours} hrs)
          </td>
        </tr>
      </tfoot>
    </table>

    ${leavesHtml}

    <div style="display:grid;grid-template-columns:1fr 1fr;gap:40px;margin-top:30px;padding-top:10px;">
      <div>
        <div style="border-bottom:1px solid #000;height:34px;"></div>
        <div style="font-weight:700;margin-top:5px;">Verified By: ${escapeHtml(
          supervisor.name
        )}</div>
        <div style="font-size:9.5px;color:#524B4C;">Operations Supervisor · Date: ____________________</div>
      </div>
      <div>
        <div style="border-bottom:1px solid #000;height:34px;"></div>
        <div style="font-weight:700;margin-top:5px;">Acknowledged By: ${escapeHtml(
          worker.name
        )}</div>
        <div style="font-size:9.5px;color:#524B4C;">Staff (${escapeHtml(
          worker.assignedBranchName
        )}) · Date: ____________________</div>
      </div>
    </div>
  </div>
</body>
</html>`

    // Print via hidden in-page iframe so browser popup blockers NEVER block PDF / Print dialog
    const existingFrame = document.getElementById('mysv-report-print-frame')
    if (existingFrame) existingFrame.remove()

    const iframe = document.createElement('iframe')
    iframe.id = 'mysv-report-print-frame'
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)

    const frameDoc = iframe.contentWindow?.document
    if (frameDoc && iframe.contentWindow) {
      frameDoc.open()
      frameDoc.write(htmlDoc)
      frameDoc.close()

      const win = iframe.contentWindow
      setTimeout(() => {
        win.focus()
        win.print()
      }, 250)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-4xl bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3 flex-shrink-0">
          <div className="min-w-0">
            <span className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37] block">
              {mode === 'worker'
                ? 'Personal Attendance & Worked Hours Statement'
                : 'Payroll & Operations Analytics'}
            </span>
            <h2 className="text-base sm:text-lg font-bold text-white truncate font-heading">
              {mode === 'worker'
                ? 'My Monthly Attendance & Hours Report'
                : 'Monthly Worker Attendance & Hours Report'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white transition-colors"
            aria-label="Close report generator"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Clean Controls Bar (No Overlapping Icons Inside Select) */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAF9F9] border-b border-[var(--border)] flex flex-col md:flex-row md:items-end justify-between gap-3 flex-shrink-0">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-1">
            {/* Worker Dropdown (Supervisor Mode Only) */}
            {mode === 'sv' && (
              <div className="flex-1 sm:max-w-xs">
                <label className="block text-[11px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                  Staff Member
                </label>
                <div className="relative">
                  <select
                    value={selectedWorkerId}
                    onChange={(e) => setSelectedWorkerId(e.target.value)}
                    className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
                  >
                    {workers.map((w) => (
                      <option key={w.id} value={w.id}>
                        {w.name} {!w.is_active ? '(Inactive)' : ''}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                </div>
              </div>
            )}

            {/* Month Dropdown */}
            <div className="sm:w-52">
              <label className="block text-[11px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                Statement Month
              </label>
              <div className="relative">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
                >
                  {MONTH_OPTIONS_2026.map((m) => (
                    <option key={m.value} value={m.value}>
                      {m.label}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          </div>

          {/* Export Buttons */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={handleDownloadCsv}
              disabled={loading || !report}
              className="flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FEF9E7] text-black border border-[var(--border)] hover:border-[#D4AF37] flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50 transition-colors"
            >
              <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
              <span>Download CSV</span>
            </button>

            <button
              type="button"
              onClick={handlePrintOrSavePdf}
              disabled={loading || !report}
              className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50 transition-colors"
            >
              <Printer className="w-4 h-4 text-[#D4AF37]" />
              <span>Download PDF / Print</span>
            </button>
          </div>
        </div>

        {/* Report Preview Body */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#524B4C]">
              <Loader2 className="w-7 h-7 animate-spin text-[#721C24]" />
              <span className="text-xs font-medium">
                Calculating monthly attendance &amp; worked hours...
              </span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl badge-red text-xs font-medium">{error}</div>
          ) : report ? (
            <>
              {/* Worker Profile + Total Worked Hours Hero Banner */}
              <div className="rounded-2xl border border-[var(--border)] bg-gradient-to-br from-[#FDF2F4] via-white to-[#FEF9E7] p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="text-lg font-extrabold text-black font-heading">
                      {report.worker.name}
                    </h3>
                    <span
                      className={`text-[11px] px-2.5 py-0.5 rounded-full font-semibold ${
                        report.worker.isActive ? 'badge-green' : 'badge-slate'
                      }`}
                    >
                      {report.worker.isActive ? 'Active Staff' : 'Inactive'}
                    </span>
                  </div>

                  <div className="flex items-center gap-2.5 flex-wrap text-xs text-[#4A4243]">
                    <span className="flex items-center gap-1 font-semibold text-[#721C24]">
                      <Building2 className="w-3.5 h-3.5" />
                      {report.worker.assignedBranchName}
                    </span>
                    <span>•</span>
                    <span>{report.worker.email}</span>
                    <span>•</span>
                    <span>{report.worker.phone}</span>
                  </div>
                </div>

                {/* Total Hours Worked Callout */}
                <div className="px-4 py-3 rounded-xl bg-[#721C24] text-white border border-[#D4AF37]/60 shadow-sm md:text-right">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-[#D4AF37] block">
                    Total Hours Worked ({report.period.monthDisplay})
                  </span>
                  <div className="text-lg sm:text-xl font-extrabold text-white mt-0.5 font-heading">
                    {report.summary.totalWorkedLong}
                  </div>
                  <span className="text-[11px] text-white/80">
                    {report.summary.totalWorkedDecimalHours} decimal hrs • Scheduled:{' '}
                    {report.summary.totalScheduledShort}
                  </span>
                </div>
              </div>

              {/* 4 Analytic KPI Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Completed Shifts</span>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                  </div>
                  <div className="text-xl font-bold text-black font-heading">
                    {report.summary.completedShiftsCount} / {report.summary.totalShifts}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    Attendance Rate:{' '}
                    <strong className="text-black">{report.summary.attendanceRatePct}%</strong>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Punctuality Score</span>
                    <Award className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div className="text-xl font-bold text-[#721C24] font-heading">
                    {report.summary.punctualityRatePct}%
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    {report.summary.onTimeFullShiftsCount} full on-time shifts
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Extra / Overtime</span>
                    <TrendingUp className="w-4 h-4 text-[#856404]" />
                  </div>
                  <div className="text-xl font-bold text-black font-heading">
                    +{report.summary.totalOvertimeShort}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    Shortfall: {report.summary.totalUndertimeShort}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Flags &amp; Leave</span>
                    <AlertTriangle className="w-4 h-4 text-rose-600" />
                  </div>
                  <div className="text-sm font-bold text-black pt-1">
                    {report.summary.lateCount} Late • {report.summary.earlyOutCount} Early Out
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    {report.summary.outsideRadiusCount} outside • {report.summary.approvedLeaveDays}d
                    approved leave
                  </div>
                </div>
              </div>

              {/* Monthly Shift & Attendance Breakdown Table */}
              <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F9] border-b border-[var(--border)] text-[#524B4C] uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-3 font-bold">Date</th>
                        <th className="py-2.5 px-3 font-bold">Outlet</th>
                        <th className="py-2.5 px-3 font-bold">Shift</th>
                        <th className="py-2.5 px-3 font-bold">Punch In</th>
                        <th className="py-2.5 px-3 font-bold">Punch Out</th>
                        <th className="py-2.5 px-3 font-bold">Worked</th>
                        <th className="py-2.5 px-3 font-bold">Status &amp; Remarks</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.rows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-10 text-center text-[#524B4C]">
                            No shifts scheduled for {report.worker.name} in{' '}
                            {report.period.monthDisplay}.
                          </td>
                        </tr>
                      ) : (
                        report.rows.map((r) => (
                          <tr key={r.shiftId} className="hover:bg-[#FAF9F9]/70">
                            <td className="py-2.5 px-3 font-semibold text-black whitespace-nowrap">
                              {formatDateMYT(r.shiftStartIso)}
                            </td>
                            <td className="py-2.5 px-3 text-[#4A4243]">{r.branchName}</td>
                            <td className="py-2.5 px-3 whitespace-nowrap text-[#4A4243]">
                              {formatTimeMYT(r.shiftStartIso)} – {formatTimeMYT(r.shiftEndIso)}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {r.clockInTime ? (
                                <span className="font-semibold text-black">
                                  {formatTimeMYT(r.clockInTime)}
                                </span>
                              ) : (
                                <span className="text-neutral-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              {r.clockOutTime ? (
                                <span className="font-semibold text-black">
                                  {formatTimeMYT(r.clockOutTime)}
                                </span>
                              ) : (
                                <span className="text-neutral-400">—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap font-bold text-[#721C24]">
                              {formatWorkedHoursShort(r.workedMinutes)}
                            </td>
                            <td className="py-2.5 px-3">
                              <div className="flex items-center gap-1 flex-wrap">
                                {r.complianceLabels.map((lbl) => {
                                  const positive =
                                    lbl.includes('On Time') ||
                                    lbl.includes('Approved') ||
                                    lbl.includes('Extra')
                                  const neutral = lbl.includes('Upcoming')
                                  return (
                                    <span
                                      key={lbl}
                                      className={`text-[10px] px-2 py-0.5 rounded-full font-semibold ${
                                        positive
                                          ? 'badge-green'
                                          : neutral
                                            ? 'badge-slate'
                                            : 'badge-red'
                                      }`}
                                    >
                                      {lbl}
                                    </span>
                                  )
                                })}
                              </div>
                              {r.remark && (
                                <p className="text-[11px] text-[#524B4C] mt-1 line-clamp-1">
                                  💬 {r.remark}
                                </p>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {report.rows.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#FEF9E7] border-t-2 border-[#D4AF37] font-bold text-black">
                          <td colSpan={5} className="py-3 px-3 text-right text-[#721C24]">
                            Monthly Total Worked Hours:
                          </td>
                          <td colSpan={2} className="py-3 px-3 text-sm">
                            {report.summary.totalWorkedLong}
                          </td>
                        </tr>
                      </tfoot>
                    )}
                  </table>
                </div>
              </div>
            </>
          ) : null}
        </div>
      </div>
    </div>
  )
}
