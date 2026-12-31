'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  X,
  Printer,
  FileSpreadsheet,
  Loader2,
  ChevronDown,
  TrendingUp,
  Target,
  ShoppingBag,
  Users,
  BarChart3,
  Clock,
  Award,
} from 'lucide-react'
import type { SalesReportPayload, SalesReportType } from '@/lib/sales-types'
import { formatRM, formatNumber } from '@/lib/sales-types'
import {
  buildPrimarySalesChartSvg,
  buildSecondarySalesChartSvg,
} from '@/lib/sales-charts'

interface BranchOption {
  id: string
  name: string
}

interface SalesReportModalProps {
  isOpen: boolean
  onClose: () => void
  mode: 'sv' | 'worker'
  branches: BranchOption[]
  defaultBranchId?: string
  defaultDate: string   // YYYY-MM-DD (MYT today)
  defaultMonth: string  // YYYY-MM
}

const REPORT_TYPES: { id: SalesReportType; label: string }[] = [
  { id: 'daily', label: 'Daily Report' },
  { id: 'weekly', label: 'Weekly Report' },
  { id: 'monthly', label: 'Monthly Report' },
  { id: 'yearly', label: 'Yearly Report' },
]

const MONTHS_2026 = [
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

function escapeHtml(val: string | null | undefined): string {
  if (!val) return ''
  return val
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
}

function escapeCsv(val: string | number | null | undefined): string {
  const s = val == null ? '' : String(val)
  if (s.includes(',') || s.includes('"') || s.includes('\n')) {
    return `"${s.replace(/"/g, '""')}"`
  }
  return s
}

export function SalesReportModal({
  isOpen,
  onClose,
  mode,
  branches,
  defaultBranchId = 'all',
  defaultDate,
  defaultMonth,
}: SalesReportModalProps) {
  const [reportType, setReportType] = useState<SalesReportType>('monthly')
  const [branchId, setBranchId] = useState<string>(defaultBranchId)
  const [selectedDate, setSelectedDate] = useState<string>(defaultDate)
  const [selectedMonth, setSelectedMonth] = useState<string>(defaultMonth)
  const [selectedYear, setSelectedYear] = useState<string>(defaultMonth.slice(0, 4) || '2026')

  const [report, setReport] = useState<SalesReportPayload | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!isOpen) return
    if (mode === 'sv') {
      setBranchId(defaultBranchId || 'all')
    } else if (branches[0]?.id) {
      setBranchId(branches[0].id)
    }
    setSelectedDate(defaultDate)
    setSelectedMonth(defaultMonth)
    setSelectedYear(defaultMonth.slice(0, 4) || '2026')
  }, [isOpen, mode, defaultBranchId, defaultDate, defaultMonth, branches])

  const loadReport = useCallback(async () => {
    if (!isOpen) return
    setLoading(true)
    setError('')
    try {
      const params = new URLSearchParams({
        type: reportType,
        branch_id: mode === 'sv' ? branchId : branches[0]?.id || 'all',
      })
      if (reportType === 'daily' || reportType === 'weekly') {
        params.set('date', selectedDate)
      } else if (reportType === 'monthly') {
        params.set('month', selectedMonth)
      } else {
        params.set('year', selectedYear)
      }

      const res = await fetch(`/api/sales/report?${params.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || 'Failed to generate sales report')
      }
      setReport(data as SalesReportPayload)
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to load sales report')
      setReport(null)
    } finally {
      setLoading(false)
    }
  }, [isOpen, reportType, branchId, selectedDate, selectedMonth, selectedYear, mode, branches])

  useEffect(() => {
    loadReport()
  }, [loadReport])

  const primaryChartSvg = useMemo(
    () => (report ? buildPrimarySalesChartSvg(report) : ''),
    [report]
  )
  const secondaryChartSvg = useMemo(
    () => (report ? buildSecondarySalesChartSvg(report) : ''),
    [report]
  )

  if (!isOpen) return null

  function handleDownloadCsv() {
    if (!report) return
    const { summary, rows, outlet_breakdown } = report
    const lines: string[] = []

    // Strictly NO worker names included anywhere in CSV
    lines.push(`MYSV WORKFORCE OPERATIONS - ${report.report_title.toUpperCase()}`)
    lines.push(`Period,${escapeCsv(report.report_subtitle)}`)
    lines.push(`Outlet Scope,${escapeCsv(report.branch_scope.branch_name)}`)
    lines.push(`Generated Timestamp,${escapeCsv(report.generated_at_display)}`)
    lines.push('')
    lines.push('EXECUTIVE SALES SUMMARY')
    lines.push(`Total Sales,${escapeCsv(formatRM(summary.total_sales))}`)
    lines.push(`${escapeCsv(summary.target_label)},${escapeCsv(formatRM(summary.target_amount))}`)
    lines.push(`MTD / Cumulative Sales,${escapeCsv(formatRM(summary.mtd_sales))}`)
    lines.push(`MTD Achievement (%),${summary.mtd_percentage}%`)
    lines.push(`Variance vs Target,${escapeCsv(formatRM(summary.target_variance))}`)
    lines.push(`Total Transactions,${summary.total_transactions}`)
    lines.push(`Total Traffic (Visitors),${summary.total_traffic}`)
    lines.push(`Conversion Rate (%),${summary.conversion_rate}%`)
    lines.push(`Average Transaction Value (ATV),${escapeCsv(formatRM(summary.avg_transaction_value))}`)
    lines.push(`Average Daily Sales,${escapeCsv(formatRM(summary.avg_daily_sales))}`)
    lines.push(`Days Recorded,${summary.days_recorded}`)
    lines.push('')

    if (report.branch_scope.branch_id === 'all' && outlet_breakdown.length > 0) {
      lines.push('OUTLET PERFORMANCE BREAKDOWN')
      lines.push('Outlet,Days Settled,Traffic,Transactions,Conversion %,Total Sales (RM),Target (RM),Achievement %,ATV (RM)')
      for (const o of outlet_breakdown) {
        lines.push(
          [
            escapeCsv(o.branch_name),
            o.days_settled,
            o.traffic,
            o.transactions,
            `${o.conversion_rate}%`,
            o.sales.toFixed(2),
            o.target.toFixed(2),
            `${o.achievement_pct}%`,
            o.avg_transaction_value.toFixed(2),
          ].join(',')
        )
      }
      lines.push('')
    }

    lines.push('DETAILED BREAKDOWN (NO STAFF IDENTIFIERS)')
    if (report.report_type === 'yearly') {
      lines.push(
        'Month,Operating Days,Traffic,Transactions,Conversion %,Monthly Sales (RM),Month Target (RM),Achievement %,ATV (RM),Last Settled Timestamp'
      )
      for (const r of rows) {
        lines.push(
          [
            escapeCsv(r.period_label),
            r.operating_days ?? 0,
            r.traffic,
            r.transaction_count,
            `${r.conversion_rate}%`,
            r.sales_amount.toFixed(2),
            (r.target_amount ?? 0).toFixed(2),
            `${r.achievement_pct ?? 0}%`,
            r.avg_transaction_value.toFixed(2),
            escapeCsv(r.settled_timestamp || '-'),
          ].join(',')
        )
      }
    } else {
      lines.push(
        'Date,Outlet,Traffic,Transactions,Conversion %,Sales (RM),ATV (RM),Settlement Timestamp'
      )
      for (const r of rows) {
        lines.push(
          [
            escapeCsv(r.period_label),
            escapeCsv(r.branch_name),
            r.traffic,
            r.transaction_count,
            `${r.conversion_rate}%`,
            r.sales_amount.toFixed(2),
            r.avg_transaction_value.toFixed(2),
            escapeCsv(r.settled_timestamp || '-'),
          ].join(',')
        )
      }
    }

    lines.push(
      [
        'GRAND TOTAL',
        report.report_type === 'yearly' ? `${summary.days_recorded} days` : escapeCsv(report.branch_scope.branch_name),
        summary.total_traffic,
        summary.total_transactions,
        `${summary.conversion_rate}%`,
        summary.total_sales.toFixed(2),
        report.report_type === 'yearly' ? summary.target_amount.toFixed(2) : summary.avg_transaction_value.toFixed(2),
        report.report_type === 'yearly' ? `${summary.mtd_percentage}%` : '',
      ].join(',')
    )

    const csv = '\uFEFF' + lines.join('\r\n')
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' })
    const url = URL.createObjectURL(blob)
    const safeOutlet = report.branch_scope.branch_name.replace(/[^a-zA-Z0-9]+/g, '_')
    const a = document.createElement('a')
    a.href = url
    a.download = `MySV_${report.report_type}_Sales_Report_${report.year}_${safeOutlet}.csv`
    document.body.appendChild(a)
    a.click()
    document.body.removeChild(a)
    URL.revokeObjectURL(url)
  }

  function handlePrintPdf() {
    if (!report) return
    const { summary, rows, outlet_breakdown } = report
    const isYearly = report.report_type === 'yearly'

    const tableHeaderHtml = isYearly
      ? `
        <th style="padding:8px 9px;">Month</th>
        <th style="padding:8px 9px;">Days</th>
        <th style="padding:8px 9px;text-align:right;">Traffic</th>
        <th style="padding:8px 9px;text-align:right;">Transactions</th>
        <th style="padding:8px 9px;text-align:right;">Conv. %</th>
        <th style="padding:8px 9px;text-align:right;">Sales (RM)</th>
        <th style="padding:8px 9px;text-align:right;">Target (RM)</th>
        <th style="padding:8px 9px;text-align:right;">MTD %</th>
      `
      : `
        <th style="padding:8px 9px;">Date</th>
        <th style="padding:8px 9px;">Outlet</th>
        <th style="padding:8px 9px;text-align:right;">Traffic</th>
        <th style="padding:8px 9px;text-align:right;">Transactions</th>
        <th style="padding:8px 9px;text-align:right;">Conv. %</th>
        <th style="padding:8px 9px;text-align:right;">Sales (RM)</th>
        <th style="padding:8px 9px;text-align:right;">ATV (RM)</th>
        <th style="padding:8px 9px;">Settled Timestamp</th>
      `

    const tableBodyHtml =
      rows.length === 0
        ? `<tr><td colspan="8" style="text-align:center;padding:24px;color:#524B4C;">No sales settlement records found for this period.</td></tr>`
        : rows
            .map((r, idx) => {
              const bg = idx % 2 === 0 ? '#FFFFFF' : '#FAF9F9'
              if (isYearly) {
                return `<tr style="background:${bg};">
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;font-weight:700;">${escapeHtml(r.period_label)}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;">${r.operating_days ?? 0}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatNumber(r.traffic))}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatNumber(r.transaction_count))}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${r.conversion_rate.toFixed(1)}%</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;font-weight:700;color:#721C24;">${escapeHtml(formatRM(r.sales_amount))}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatRM(r.target_amount ?? 0))}</td>
                  <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;font-weight:700;color:${(r.achievement_pct ?? 0) >= 100 ? '#047857' : '#856404'};">${(r.achievement_pct ?? 0).toFixed(1)}%</td>
                </tr>`
              }
              return `<tr style="background:${bg};">
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;font-weight:600;white-space:nowrap;">${escapeHtml(r.period_label)}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;">${escapeHtml(r.branch_name)}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatNumber(r.traffic))}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatNumber(r.transaction_count))}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${r.conversion_rate.toFixed(1)}%</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;font-weight:700;color:#721C24;">${escapeHtml(formatRM(r.sales_amount))}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;text-align:right;">${escapeHtml(formatRM(r.avg_transaction_value))}</td>
                <td style="padding:7px 9px;border-bottom:1px solid #E8E1D6;font-size:9.5px;color:#524B4C;white-space:nowrap;">${escapeHtml(r.settled_timestamp || '-')}</td>
              </tr>`
            })
            .join('')

    const outletTableHtml =
      report.branch_scope.branch_id === 'all' && outlet_breakdown.length > 0
        ? `
        <div style="margin-top:14px;">
          <div style="font-size:11px;font-weight:800;color:#721C24;text-transform:uppercase;margin-bottom:6px;">Outlet Performance Summary</div>
          <table style="width:100%;border-collapse:collapse;border:1px solid #E8E1D6;font-size:10px;">
            <thead>
              <tr style="background:#FAF9F9;border-bottom:1px solid #E8E1D6;text-align:left;">
                <th style="padding:7px 9px;">Outlet</th>
                <th style="padding:7px 9px;text-align:right;">Traffic</th>
                <th style="padding:7px 9px;text-align:right;">Transactions</th>
                <th style="padding:7px 9px;text-align:right;">Conv. %</th>
                <th style="padding:7px 9px;text-align:right;">Sales</th>
                <th style="padding:7px 9px;text-align:right;">Target</th>
                <th style="padding:7px 9px;text-align:right;">MTD %</th>
              </tr>
            </thead>
            <tbody>
              ${outlet_breakdown
                .map(
                  (o) => `<tr>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;font-weight:700;">${escapeHtml(o.branch_name)}</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;">${escapeHtml(formatNumber(o.traffic))}</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;">${escapeHtml(formatNumber(o.transactions))}</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;">${o.conversion_rate.toFixed(1)}%</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;font-weight:700;color:#721C24;">${escapeHtml(formatRM(o.sales))}</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;">${escapeHtml(formatRM(o.target))}</td>
                    <td style="padding:6px 9px;border-bottom:1px solid #F1ECE3;text-align:right;font-weight:700;">${o.achievement_pct.toFixed(1)}%</td>
                  </tr>`
                )
                .join('')}
            </tbody>
          </table>
        </div>`
        : ''

    // Strictly NO worker names included anywhere in PDF HTML
    const htmlDoc = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>MySV ${escapeHtml(report.report_title)} - ${escapeHtml(report.branch_scope.branch_name)}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; }
    * { box-sizing: border-box; }
    body {
      font-family: 'Inter', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
      color: #000000;
      background: #FFFFFF;
      margin: 0;
      padding: 0;
      font-size: 11px;
      line-height: 1.45;
      -webkit-print-color-adjust: exact;
      print-color-adjust: exact;
    }
  </style>
</head>
<body>
  <div style="max-width:960px;margin:0 auto;padding:6px;">
    <!-- Official Burgundy & Gold Header -->
    <div style="background:#721C24;color:#FFFFFF;padding:18px 22px;border-radius:12px;border-bottom:4px solid #D4AF37;display:flex;justify-content:space-between;align-items:center;gap:14px;">
      <div>
        <div style="font-size:10px;letter-spacing:1.6px;text-transform:uppercase;color:#D4AF37;font-weight:700;">MySV Retail Sales &amp; Settlement System</div>
        <h1 style="margin:4px 0 3px;font-size:20px;font-weight:800;">${escapeHtml(report.report_title)}</h1>
        <div style="font-size:11.5px;color:rgba(255,255,255,0.9);">
          <strong>${escapeHtml(report.branch_scope.branch_name)}</strong> · ${escapeHtml(report.report_subtitle)}
        </div>
      </div>
      <div style="text-align:right;background:rgba(255,255,255,0.12);border:1px solid rgba(212,175,55,0.55);padding:9px 14px;border-radius:10px;">
        <div style="font-size:9.5px;color:#D4AF37;text-transform:uppercase;font-weight:700;">Report Timestamp</div>
        <div style="font-size:11px;font-weight:700;color:#FFFFFF;margin-top:2px;">${escapeHtml(report.generated_at_display)}</div>
        <div style="font-size:9.5px;color:rgba(255,255,255,0.8);margin-top:2px;">MTD Achievement: ${summary.mtd_percentage.toFixed(1)}%</div>
      </div>
    </div>

    <!-- 6 KPI Cards -->
    <div style="display:grid;grid-template-columns:repeat(3,1fr);gap:10px;margin-top:14px;">
      <div style="border:1px solid #F5C2C7;background:#FDF2F4;border-radius:10px;padding:10px 12px;">
        <div style="font-size:9.5px;color:#721C24;font-weight:700;text-transform:uppercase;">Total Sales (${escapeHtml(report.report_type.toUpperCase())})</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;color:#000;">${escapeHtml(formatRM(summary.total_sales))}</div>
        <div style="font-size:9.5px;color:#524B4C;">Avg/Day: ${escapeHtml(formatRM(summary.avg_daily_sales))} (${summary.days_recorded} day(s))</div>
      </div>
      <div style="border:1px solid #F3D97D;background:#FEF9E7;border-radius:10px;padding:10px 12px;">
        <div style="font-size:9.5px;color:#856404;font-weight:700;text-transform:uppercase;">${escapeHtml(summary.target_label)}</div>
        <div style="font-size:17px;font-weight:800;margin-top:2px;color:#000;">${escapeHtml(formatRM(summary.target_amount))}</div>
        <div style="font-size:9.5px;color:#524B4C;">MTD Sales: ${escapeHtml(formatRM(summary.mtd_sales))} (${summary.mtd_percentage.toFixed(1)}%)</div>
      </div>
      <div style="border:1px solid #a7f3d0;background:#ecfdf5;border-radius:10px;padding:10px 12px;">
        <div style="font-size:9.5px;color:#047857;font-weight:700;text-transform:uppercase;">Transactions &amp; Traffic</div>
        <div style="font-size:15px;font-weight:800;margin-top:2px;color:#000;">${escapeHtml(formatNumber(summary.total_transactions))} tx · ${escapeHtml(formatNumber(summary.total_traffic))} traffic</div>
        <div style="font-size:9.5px;color:#524B4C;">Conv: ${summary.conversion_rate.toFixed(1)}% · ATV: ${escapeHtml(formatRM(summary.avg_transaction_value))}</div>
      </div>
    </div>

    <!-- Embedded Razor-Sharp Vector SVG Charts -->
    <div style="margin-top:14px;">
      ${primaryChartSvg}
    </div>
    ${secondaryChartSvg ? `<div style="margin-top:12px;">${secondaryChartSvg}</div>` : ''}

    ${outletTableHtml}

    <!-- Breakdown Table -->
    <div style="margin-top:14px;">
      <div style="font-size:11px;font-weight:800;color:#721C24;text-transform:uppercase;margin-bottom:6px;">
        ${isYearly ? `Monthly Breakdown (${report.year})` : 'Settlement Breakdown'}
      </div>
      <table style="width:100%;border-collapse:collapse;border:1px solid #E8E1D6;font-size:10px;">
        <thead>
          <tr style="background:#721C24;color:#FFFFFF;text-align:left;">
            ${tableHeaderHtml}
          </tr>
        </thead>
        <tbody>
          ${tableBodyHtml}
        </tbody>
        <tfoot>
          <tr style="background:#FEF9E7;border-top:2px solid #D4AF37;font-weight:800;">
            <td colspan="2" style="padding:9px;color:#721C24;">TOTAL (${escapeHtml(report.report_title.toUpperCase())})</td>
            <td style="padding:9px;text-align:right;">${escapeHtml(formatNumber(summary.total_traffic))}</td>
            <td style="padding:9px;text-align:right;">${escapeHtml(formatNumber(summary.total_transactions))}</td>
            <td style="padding:9px;text-align:right;">${summary.conversion_rate.toFixed(1)}%</td>
            <td style="padding:9px;text-align:right;color:#721C24;">${escapeHtml(formatRM(summary.total_sales))}</td>
            <td style="padding:9px;text-align:right;">${
              isYearly
                ? escapeHtml(formatRM(summary.target_amount))
                : escapeHtml(formatRM(summary.avg_transaction_value))
            }</td>
            <td style="padding:9px;text-align:${isYearly ? 'right' : 'left'};">${
              isYearly ? `${summary.mtd_percentage.toFixed(1)}%` : escapeHtml(report.generated_at_display)
            }</td>
          </tr>
        </tfoot>
      </table>
    </div>

    <div style="margin-top:16px;padding-top:10px;border-top:1px solid #E8E1D6;display:flex;justify-content:space-between;font-size:9.5px;color:#524B4C;">
      <span>MySV Official Sales &amp; Settlement Statement (${escapeHtml(report.report_title)})</span>
      <span>Generated: ${escapeHtml(report.generated_at_display)}</span>
    </div>
  </div>
</body>
</html>`

    const oldFrame = document.getElementById('mysv-sales-print-frame')
    if (oldFrame) oldFrame.remove()

    const iframe = document.createElement('iframe')
    iframe.id = 'mysv-sales-print-frame'
    iframe.style.position = 'fixed'
    iframe.style.right = '0'
    iframe.style.bottom = '0'
    iframe.style.width = '0'
    iframe.style.height = '0'
    iframe.style.border = '0'
    document.body.appendChild(iframe)

    const doc = iframe.contentWindow?.document
    if (doc && iframe.contentWindow) {
      doc.open()
      doc.write(htmlDoc)
      doc.close()
      const win = iframe.contentWindow
      setTimeout(() => {
        win.focus()
        win.print()
      }, 260)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full sm:max-w-5xl bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl overflow-hidden flex flex-col max-h-[95dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3 flex-shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#D4AF37]/50 flex items-center justify-center flex-shrink-0">
              <BarChart3 className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <span className="text-[10px] font-bold uppercase tracking-widest text-[#D4AF37] block">
                Sales &amp; Settlement Intelligence
              </span>
              <h2 className="text-base sm:text-lg font-bold text-white truncate font-heading">
                Generate Sales Report (Daily / Weekly / Monthly / Yearly)
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
            aria-label="Close report modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Report Type Tabs + Period & Outlet Controls */}
        <div className="px-5 sm:px-6 py-3.5 bg-[#FAF9F9] border-b border-[var(--border)] space-y-3 flex-shrink-0">
          {/* 4 Report Type Buttons */}
          <div className="flex items-center gap-1.5 flex-wrap">
            {REPORT_TYPES.map((t) => {
              const active = reportType === t.id
              return (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setReportType(t.id)}
                  className={`px-3.5 py-1.5 rounded-xl text-xs font-bold transition-all ${
                    active
                      ? 'bg-[#721C24] text-white border border-[#D4AF37]/60 shadow-2xs'
                      : 'bg-white hover:bg-[#FDF2F4] text-[#4A4243] border border-[var(--border)]'
                  }`}
                >
                  {t.label}
                </button>
              )
            })}
          </div>

          <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-1">
              {/* Outlet Scope Selector (SV Only) */}
              {mode === 'sv' && (
                <div className="flex-1 sm:max-w-xs">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                    Outlet Scope
                  </label>
                  <div className="relative">
                    <select
                      value={branchId}
                      onChange={(e) => setBranchId(e.target.value)}
                      className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
                    >
                      <option value="all">All Outlets (Consolidated)</option>
                      {branches.map((b) => (
                        <option key={b.id} value={b.id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}

              {/* Dynamic Date / Week / Month / Year Picker */}
              {(reportType === 'daily' || reportType === 'weekly') && (
                <div className="sm:w-52">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                    {reportType === 'daily' ? 'Select Date' : 'Select Date Within Week'}
                  </label>
                  <input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    className="w-full px-3.5 py-2 text-xs sm:text-sm font-semibold rounded-xl bg-white border border-[var(--border)] text-black"
                  />
                </div>
              )}

              {reportType === 'monthly' && (
                <div className="sm:w-52">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                    Select Month
                  </label>
                  <div className="relative">
                    <select
                      value={selectedMonth}
                      onChange={(e) => setSelectedMonth(e.target.value)}
                      className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
                    >
                      {MONTHS_2026.map((m) => (
                        <option key={m.value} value={m.value}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}

              {reportType === 'yearly' && (
                <div className="sm:w-40">
                  <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
                    Select Year
                  </label>
                  <div className="relative">
                    <select
                      value={selectedYear}
                      onChange={(e) => setSelectedYear(e.target.value)}
                      className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none bg-white border border-[var(--border)] text-black"
                    >
                      <option value="2026">2026</option>
                    </select>
                    <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  </div>
                </div>
              )}
            </div>

            {/* Export Buttons */}
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleDownloadCsv}
                disabled={loading || !report}
                className="flex-1 sm:flex-initial px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FEF9E7] text-black border border-[var(--border)] hover:border-[#D4AF37] flex items-center justify-center gap-1.5 shadow-2xs disabled:opacity-50"
              >
                <FileSpreadsheet className="w-4 h-4 text-emerald-700" />
                <span>Download CSV</span>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                disabled={loading || !report}
                className="flex-1 sm:flex-initial px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-1.5 shadow-xs disabled:opacity-50"
              >
                <Printer className="w-4 h-4 text-[#D4AF37]" />
                <span>Download PDF / Print</span>
              </button>
            </div>
          </div>
        </div>

        {/* Scrollable Report Live Preview */}
        <div className="p-5 sm:p-6 overflow-y-auto flex-1 space-y-5">
          {loading ? (
            <div className="py-16 flex flex-col items-center justify-center gap-3 text-[#524B4C]">
              <Loader2 className="w-7 h-7 animate-spin text-[#721C24]" />
              <span className="text-xs font-medium">Generating report &amp; analytics charts...</span>
            </div>
          ) : error ? (
            <div className="p-4 rounded-xl badge-red text-xs font-medium">{error}</div>
          ) : report ? (
            <>
              {/* Report Title Banner with Year & Timestamp */}
              <div className="rounded-2xl p-4 sm:p-5 bg-gradient-to-br from-[#FDF2F4] via-white to-[#FEF9E7] border border-[var(--border)] flex flex-col md:flex-row md:items-center justify-between gap-4">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="badge-burgundy text-[11px] px-2.5 py-0.5 rounded-full font-bold uppercase">
                      {report.report_title}
                    </span>
                    <span className="badge-gold text-[11px] px-2.5 py-0.5 rounded-full font-semibold">
                      {report.branch_scope.branch_name}
                    </span>
                  </div>
                  <h3 className="text-lg sm:text-xl font-extrabold text-black font-heading mt-1.5">
                    {report.report_subtitle}
                  </h3>
                  <p className="text-xs text-[#524B4C] flex items-center gap-1.5 mt-1">
                    <Clock className="w-3.5 h-3.5 text-[#721C24]" />
                    <span>Generated Timestamp: {report.generated_at_display}</span>
                  </p>
                </div>

                {/* MTD Achievement Pill */}
                <div className="px-4 py-3 rounded-xl bg-[#721C24] text-white border border-[#D4AF37]/60 md:text-right">
                  <span className="text-[10px] uppercase tracking-wider font-bold text-[#D4AF37] block">
                    {report.report_type === 'yearly' ? 'Annual Target Achievement' : 'MTD Achievement'}
                  </span>
                  <div className="text-2xl font-extrabold font-heading leading-tight mt-0.5">
                    {report.summary.mtd_percentage.toFixed(1)}%
                  </div>
                  <span className="text-[11px] text-white/80">
                    {formatRM(report.summary.mtd_sales)} / {formatRM(report.summary.target_amount)}
                  </span>
                </div>
              </div>

              {/* 4 Core KPI Summary Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Total Sales</span>
                    <TrendingUp className="w-4 h-4 text-[#721C24]" />
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-[#721C24] font-heading">
                    {formatRM(report.summary.total_sales)}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    Avg/day: <strong className="text-black">{formatRM(report.summary.avg_daily_sales)}</strong>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>{report.report_type === 'yearly' ? 'Annual Target' : 'Month Target'}</span>
                    <Target className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-black font-heading">
                    {formatRM(report.summary.target_amount)}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    Variance:{' '}
                    <strong
                      className={
                        report.summary.target_variance >= 0
                          ? 'text-emerald-700'
                          : 'text-[#9f1239]'
                      }
                    >
                      {report.summary.target_variance >= 0 ? '+' : ''}
                      {formatRM(report.summary.target_variance)}
                    </strong>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Transactions</span>
                    <ShoppingBag className="w-4 h-4 text-[#856404]" />
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-black font-heading">
                    {formatNumber(report.summary.total_transactions)}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    ATV: <strong className="text-black">{formatRM(report.summary.avg_transaction_value)}</strong>
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-white border border-[var(--border)] space-y-1">
                  <div className="flex items-center justify-between text-xs text-[#524B4C]">
                    <span>Shop Traffic</span>
                    <Users className="w-4 h-4 text-emerald-700" />
                  </div>
                  <div className="text-lg sm:text-xl font-extrabold text-black font-heading">
                    {formatNumber(report.summary.total_traffic)}
                  </div>
                  <div className="text-[11px] text-[#524B4C]">
                    Conversion:{' '}
                    <strong className="text-emerald-700">
                      {report.summary.conversion_rate.toFixed(1)}%
                    </strong>
                  </div>
                </div>
              </div>

              {/* Best Performance Highlight */}
              {report.summary.best_period_label && report.summary.best_period_sales > 0 && (
                <div className="px-4 py-2.5 rounded-xl bg-[#FEF9E7] border border-[#F3D97D] flex items-center justify-between gap-2 flex-wrap text-xs">
                  <span className="font-bold text-[#856404] flex items-center gap-1.5">
                    <Award className="w-4 h-4" />
                    Top Performing {report.report_type === 'yearly' ? 'Month' : report.report_type === 'daily' ? 'Outlet' : 'Day'}:
                  </span>
                  <span className="font-bold text-black">
                    {report.summary.best_period_label} ({formatRM(report.summary.best_period_sales)})
                  </span>
                </div>
              )}

              {/* Primary SVG Chart */}
              {primaryChartSvg && (
                <div
                  className="rounded-xl overflow-hidden"
                  dangerouslySetInnerHTML={{ __html: primaryChartSvg }}
                />
              )}

              {/* Secondary SVG Chart (Outlet Comparison or Traffic vs Transactions) */}
              {secondaryChartSvg && (
                <div
                  className="rounded-xl overflow-hidden"
                  dangerouslySetInnerHTML={{ __html: secondaryChartSvg }}
                />
              )}

              {/* Breakdown Table (Strictly No Worker Names) */}
              <div className="rounded-xl border border-[var(--border)] overflow-hidden">
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-[#FAF9F9] border-b border-[var(--border)] text-[#524B4C] uppercase text-[10px] tracking-wider">
                        <th className="py-2.5 px-3 font-bold">
                          {report.report_type === 'yearly' ? 'Month' : 'Date'}
                        </th>
                        <th className="py-2.5 px-3 font-bold">
                          {report.report_type === 'yearly' ? 'Days' : 'Outlet'}
                        </th>
                        <th className="py-2.5 px-3 font-bold text-right">Traffic</th>
                        <th className="py-2.5 px-3 font-bold text-right">Transactions</th>
                        <th className="py-2.5 px-3 font-bold text-right">Conv. %</th>
                        <th className="py-2.5 px-3 font-bold text-right">Sales (RM)</th>
                        <th className="py-2.5 px-3 font-bold text-right">
                          {report.report_type === 'yearly' ? 'Target (RM)' : 'ATV (RM)'}
                        </th>
                        <th className="py-2.5 px-3 font-bold">
                          {report.report_type === 'yearly' ? 'MTD %' : 'Settled Timestamp'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[var(--border-subtle)]">
                      {report.rows.length === 0 ? (
                        <tr>
                          <td colSpan={8} className="py-10 text-center text-[#524B4C]">
                            No settled sales records found for this period.
                          </td>
                        </tr>
                      ) : (
                        report.rows.map((r) => (
                          <tr key={r.key} className="hover:bg-[#FAF9F9]/70">
                            <td className="py-2.5 px-3 font-semibold text-black whitespace-nowrap">
                              {r.period_label}
                            </td>
                            <td className="py-2.5 px-3 text-[#4A4243]">
                              {report.report_type === 'yearly'
                                ? `${r.operating_days ?? 0}d`
                                : r.branch_name}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {formatNumber(r.traffic)}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {formatNumber(r.transaction_count)}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {r.conversion_rate.toFixed(1)}%
                            </td>
                            <td className="py-2.5 px-3 text-right font-bold text-[#721C24] tabular-nums">
                              {formatRM(r.sales_amount)}
                            </td>
                            <td className="py-2.5 px-3 text-right tabular-nums">
                              {report.report_type === 'yearly'
                                ? formatRM(r.target_amount ?? 0)
                                : formatRM(r.avg_transaction_value)}
                            </td>
                            <td className="py-2.5 px-3 text-[11px] text-[#524B4C] whitespace-nowrap">
                              {report.report_type === 'yearly' ? (
                                <span
                                  className={`px-2 py-0.5 rounded-full font-bold ${
                                    (r.achievement_pct ?? 0) >= 100
                                      ? 'badge-green'
                                      : 'badge-gold'
                                  }`}
                                >
                                  {(r.achievement_pct ?? 0).toFixed(1)}%
                                </span>
                              ) : (
                                r.settled_timestamp || '-'
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                    {report.rows.length > 0 && (
                      <tfoot>
                        <tr className="bg-[#FEF9E7] border-t-2 border-[#D4AF37] font-bold text-black">
                          <td colSpan={2} className="py-3 px-3 text-[#721C24]">
                            TOTAL ({report.report_title})
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {formatNumber(report.summary.total_traffic)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {formatNumber(report.summary.total_transactions)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {report.summary.conversion_rate.toFixed(1)}%
                          </td>
                          <td className="py-3 px-3 text-right text-[#721C24] tabular-nums">
                            {formatRM(report.summary.total_sales)}
                          </td>
                          <td className="py-3 px-3 text-right tabular-nums">
                            {report.report_type === 'yearly'
                              ? formatRM(report.summary.target_amount)
                              : formatRM(report.summary.avg_transaction_value)}
                          </td>
                          <td className="py-3 px-3 text-xs text-[#721C24]">
                            {report.summary.mtd_percentage.toFixed(1)}% MTD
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
