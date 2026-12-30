'use client'

import { useState, useEffect, useCallback, useMemo } from 'react'
import {
  BarChart3,
  Target,
  TrendingUp,
  ShoppingBag,
  Users,
  FileDown,
  Pencil,
  Plus,
  ChevronDown,
  CheckCircle2,
  Lock,
  Building2,
  UserCheck,
  Loader2,
  X,
  AlertCircle,
} from 'lucide-react'
import type {
  BranchMtdSummary,
  DailySalesSettlement,
  SalesReportPayload,
} from '@/lib/sales-types'
import { formatRM, formatNumber } from '@/lib/sales-types'
import { buildPrimarySalesChartSvg } from '@/lib/sales-charts'
import { formatDate, formatDateTimeMYT } from '@/lib/utils'
import { GridSkeleton } from '@/components/ui/Skeleton'
import { SalesReportModal } from '@/components/sales/SalesReportModal'
import { DailySettlementModal } from '@/components/sales/DailySettlementModal'

interface OverviewResponse {
  role: 'sv' | 'worker'
  today: string
  yesterday: string
  month: string
  branches: { id: string; name: string }[]
  branch_summaries: BranchMtdSummary[]
  settlements: DailySalesSettlement[]
}

const MONTH_OPTIONS = [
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

export default function SVSalesPage() {
  const [selectedMonth, setSelectedMonth] = useState('2026-12')
  const [selectedBranchId, setSelectedBranchId] = useState('all')
  const [data, setData] = useState<OverviewResponse | null>(null)
  const [monthReport, setMonthReport] = useState<SalesReportPayload | null>(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  // Modals
  const [showReportModal, setShowReportModal] = useState(false)
  const [reportDefaultBranch, setReportDefaultBranch] = useState('all')

  const [settlementModal, setSettlementModal] = useState<{
    branchId: string
    date: string
  } | null>(null)

  const [targetModal, setTargetModal] = useState<{
    branchId: string
    branchName: string
    currentAmount: number
  } | null>(null)
  const [targetInput, setTargetInput] = useState('')
  const [targetSaving, setTargetSaving] = useState(false)
  const [targetError, setTargetError] = useState('')

  const fetchAll = useCallback(async () => {
    setLoading(true)
    try {
      const [ovRes, repRes] = await Promise.all([
        fetch(
          `/api/sales/overview?month=${encodeURIComponent(
            selectedMonth
          )}&branch_id=${encodeURIComponent(selectedBranchId)}`
        ),
        fetch(
          `/api/sales/report?type=monthly&month=${encodeURIComponent(
            selectedMonth
          )}&branch_id=${encodeURIComponent(selectedBranchId)}`
        ),
      ])
      if (ovRes.ok) {
        setData((await ovRes.json()) as OverviewResponse)
      }
      if (repRes.ok) {
        setMonthReport((await repRes.json()) as SalesReportPayload)
      }
    } finally {
      setLoading(false)
    }
  }, [selectedMonth, selectedBranchId])

  useEffect(() => {
    fetchAll()
  }, [fetchAll])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 4500)
  }

  function openTargetEditor(summary: BranchMtdSummary) {
    setTargetModal({
      branchId: summary.branch_id,
      branchName: summary.branch_name,
      currentAmount: summary.month_target,
    })
    setTargetInput(summary.month_target > 0 ? String(summary.month_target) : '')
    setTargetError('')
  }

  async function handleSaveTarget(e: React.FormEvent) {
    e.preventDefault()
    if (!targetModal) return
    const num = Number(targetInput)
    if (!Number.isFinite(num) || num < 0) {
      setTargetError('Please enter a valid target amount in RM.')
      return
    }

    setTargetSaving(true)
    setTargetError('')
    try {
      const res = await fetch('/api/sales/targets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branch_id: targetModal.branchId,
          target_month: selectedMonth,
          target_amount: num,
        }),
      })
      const json = await res.json()
      if (!res.ok) {
        setTargetError(json.error || 'Failed to update target')
        setTargetSaving(false)
        return
      }
      setTargetModal(null)
      showToast(json.message || 'Outlet monthly target updated!')
      await fetchAll()
    } catch {
      setTargetError('Network error while saving target.')
    } finally {
      setTargetSaving(false)
    }
  }

  const consolidated = useMemo(() => {
    const summaries = data?.branch_summaries || []
    const scoped =
      selectedBranchId === 'all'
        ? summaries
        : summaries.filter((b) => b.branch_id === selectedBranchId)

    const mtdSales = scoped.reduce((sum, b) => sum + b.mtd_sales, 0)
    const monthTarget = scoped.reduce((sum, b) => sum + b.month_target, 0)
    const mtdTx = scoped.reduce((sum, b) => sum + b.mtd_transactions, 0)
    const mtdTraffic = scoped.reduce((sum, b) => sum + b.mtd_traffic, 0)

    return {
      mtdSales,
      monthTarget,
      mtdPct: monthTarget > 0 ? (mtdSales / monthTarget) * 100 : 0,
      mtdTx,
      mtdTraffic,
      conversion: mtdTraffic > 0 ? (mtdTx / mtdTraffic) * 100 : 0,
      atv: mtdTx > 0 ? mtdSales / mtdTx : 0,
    }
  }, [data, selectedBranchId])

  const liveChartSvg = useMemo(
    () => (monthReport ? buildPrimarySalesChartSvg(monthReport) : ''),
    [monthReport]
  )

  const today = data?.today || '2026-12-30'
  const yesterday = data?.yesterday || '2026-12-29'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4 pb-4 border-b border-[var(--border)]">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-black font-heading">
            Sales &amp; Settlement
          </h1>
          <p className="text-sm text-[#524B4C] mt-0.5">
            Monitor daily outlet closings, configure monthly sales targets, track MTD %, and export analytical reports
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <button
            type="button"
            onClick={() => {
              const firstBranch =
                selectedBranchId !== 'all'
                  ? selectedBranchId
                  : data?.branches[0]?.id || ''
              if (firstBranch) {
                setSettlementModal({ branchId: firstBranch, date: today })
              }
            }}
            disabled={!data?.branches.length}
            className="px-3.5 py-2.5 rounded-xl text-xs font-bold bg-white hover:bg-[#FEF9E7] text-black border border-[var(--border)] hover:border-[#D4AF37] flex items-center gap-1.5 shadow-2xs transition-colors"
          >
            <Plus className="w-4 h-4 text-[#721C24]" />
            <span>Record / Edit Closing</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setReportDefaultBranch(selectedBranchId)
              setShowReportModal(true)
            }}
            className="px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center gap-2 shadow-xs transition-colors"
          >
            <FileDown className="w-4 h-4 text-[#D4AF37]" />
            <span>Generate Sales Report</span>
          </button>
        </div>
      </div>

      {toast && (
        <div className="badge-green rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Month & Outlet Filter Bar */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 p-4 rounded-2xl bg-white border border-[var(--border)] shadow-xs">
        <div className="flex flex-col sm:flex-row items-stretch sm:items-end gap-3 flex-1">
          <div className="sm:w-52">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
              Viewing Month
            </label>
            <div className="relative">
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-bold rounded-xl appearance-none bg-[#FAF9F9]"
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>

          <div className="flex-1 sm:max-w-xs">
            <label className="block text-[10px] font-bold uppercase tracking-wider text-[#524B4C] mb-1">
              Filter by Outlet
            </label>
            <div className="relative">
              <select
                value={selectedBranchId}
                onChange={(e) => setSelectedBranchId(e.target.value)}
                className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-bold rounded-xl appearance-none bg-[#FAF9F9]"
              >
                <option value="all">All Outlets (Consolidated)</option>
                {(data?.branches || []).map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
              <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            </div>
          </div>
        </div>

        <div className="text-xs text-[#524B4C] bg-[#FAF9F9] border border-[var(--border)] px-3.5 py-2 rounded-xl">
          Editable Window: <strong className="text-black">Today ({formatDate(today)})</strong> &amp;{' '}
          <strong className="text-black">Yesterday ({formatDate(yesterday)})</strong>
        </div>
      </div>

      {/* Top 4 Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="bg-white border border-[var(--border)] border-t-4 border-t-[#721C24] rounded-2xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#524B4C]">
            <span>MTD Total Sales</span>
            <TrendingUp className="w-4 h-4 text-[#721C24]" />
          </div>
          <div className="text-2xl font-extrabold text-[#721C24] font-heading tabular-nums">
            {formatRM(consolidated.mtdSales)}
          </div>
          <div className="text-xs text-[#524B4C]">
            Avg Basket (ATV): <strong className="text-black">{formatRM(consolidated.atv)}</strong>
          </div>
        </div>

        <div className="bg-white border border-[var(--border)] border-t-4 border-t-[#D4AF37] rounded-2xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#524B4C]">
            <span>Month Target &amp; MTD %</span>
            <Target className="w-4 h-4 text-[#856404]" />
          </div>
          <div className="flex items-baseline justify-between gap-2">
            <span className="text-2xl font-extrabold text-black font-heading tabular-nums">
              {consolidated.mtdPct.toFixed(1)}%
            </span>
            <span className="text-xs font-bold text-[#856404]">
              of {formatRM(consolidated.monthTarget)}
            </span>
          </div>
          <div className="w-full h-2 rounded-full bg-[#F5F2F2] overflow-hidden">
            <div
              className="h-full rounded-full"
              style={{
                width: `${Math.min(100, consolidated.mtdPct)}%`,
                background: 'linear-gradient(90deg, #721C24, #D4AF37)',
              }}
            />
          </div>
        </div>

        <div className="bg-white border border-[var(--border)] border-t-4 border-t-black rounded-2xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#524B4C]">
            <span>MTD Transactions</span>
            <ShoppingBag className="w-4 h-4 text-black" />
          </div>
          <div className="text-2xl font-extrabold text-black font-heading tabular-nums">
            {formatNumber(consolidated.mtdTx)}
          </div>
          <div className="text-xs text-[#524B4C]">Completed customer receipts</div>
        </div>

        <div className="bg-white border border-[var(--border)] border-t-4 border-t-emerald-700 rounded-2xl p-5 shadow-xs space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold text-[#524B4C]">
            <span>Shop Traffic &amp; Conversion</span>
            <Users className="w-4 h-4 text-emerald-700" />
          </div>
          <div className="text-2xl font-extrabold text-black font-heading tabular-nums">
            {formatNumber(consolidated.mtdTraffic)}
          </div>
          <div className="text-xs text-[#524B4C]">
            Conversion Rate:{' '}
            <strong className="text-emerald-700">{consolidated.conversion.toFixed(1)}%</strong>
          </div>
        </div>
      </div>

      {/* Per-Outlet Target & Today/Yesterday Closing Monitor */}
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold uppercase tracking-wider text-[#524B4C] flex items-center gap-1.5">
            <Building2 className="w-4 h-4 text-[#721C24]" />
            <span>Outlet Targets &amp; Daily Closing Status</span>
          </h2>
        </div>

        {loading ? (
          <GridSkeleton count={3} />
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {(data?.branch_summaries || []).map((b) => (
              <div
                key={b.branch_id}
                className="bg-white border border-[var(--border)] rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4"
              >
                <div className="space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-bold text-sm sm:text-base text-black truncate">
                        {b.branch_name}
                      </h3>
                      <p className="text-xs text-[#524B4C]">{b.days_settled} day(s) settled</p>
                    </div>
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-bold flex-shrink-0 ${
                        b.mtd_percentage >= 100
                          ? 'badge-green'
                          : b.mtd_percentage >= 70
                            ? 'badge-gold'
                            : 'badge-burgundy'
                      }`}
                    >
                      {b.mtd_percentage.toFixed(1)}% MTD
                    </span>
                  </div>

                  {/* Sales vs Target Progress */}
                  <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#524B4C]">MTD Sales</span>
                      <span className="font-extrabold text-[#721C24]">{formatRM(b.mtd_sales)}</span>
                    </div>
                    <div className="flex items-center justify-between text-xs">
                      <span className="text-[#524B4C]">Month Target</span>
                      <div className="flex items-center gap-1.5">
                        <span className="font-bold text-black">{formatRM(b.month_target)}</span>
                        <button
                          type="button"
                          onClick={() => openTargetEditor(b)}
                          className="p-1 rounded-md bg-white hover:bg-[#FEF9E7] border border-[var(--border)] text-[#856404]"
                          title="Change Monthly Target"
                        >
                          <Pencil className="w-3 h-3" />
                        </button>
                      </div>
                    </div>
                    <div className="w-full h-2 rounded-full bg-white border border-[var(--border)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{
                          width: `${Math.min(100, b.mtd_percentage)}%`,
                          background: 'linear-gradient(90deg, #721C24, #D4AF37)',
                        }}
                      />
                    </div>
                  </div>

                  {/* Today & Yesterday Quick Status */}
                  <div className="space-y-1.5 text-xs">
                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#FDF2F4]/60 border border-[#F5C2C7]/60">
                      <div className="min-w-0">
                        <span className="font-bold text-black">Today: </span>
                        {b.today_settlement ? (
                          <span className="text-[#721C24] font-semibold">
                            {formatRM(b.today_settlement.sales_amount)}{' '}
                            <span className="text-[10px] text-[#524B4C]">
                              ({b.today_settlement.submitted_by_name})
                            </span>
                          </span>
                        ) : (
                          <span className="text-[#856404] font-medium">Not settled yet</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettlementModal({ branchId: b.branch_id, date: today })
                        }
                        className="text-[11px] font-bold text-[#721C24] hover:underline flex-shrink-0"
                      >
                        {b.today_settlement ? 'Edit' : 'Settle'}
                      </button>
                    </div>

                    <div className="flex items-center justify-between gap-2 p-2 rounded-lg bg-[#FAF9F9] border border-[var(--border)]">
                      <div className="min-w-0">
                        <span className="font-bold text-black">Yesterday: </span>
                        {b.yesterday_settlement ? (
                          <span className="text-black font-semibold">
                            {formatRM(b.yesterday_settlement.sales_amount)}{' '}
                            <span className="text-[10px] text-[#524B4C]">
                              ({b.yesterday_settlement.submitted_by_name})
                            </span>
                          </span>
                        ) : (
                          <span className="text-rose-700 font-medium">Missing</span>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSettlementModal({ branchId: b.branch_id, date: yesterday })
                        }
                        className="text-[11px] font-bold text-[#856404] hover:underline flex-shrink-0"
                      >
                        {b.yesterday_settlement ? 'Edit' : 'Add'}
                      </button>
                    </div>
                  </div>
                </div>

                {/* Outlet Card Footer Actions */}
                <div className="pt-2 border-t border-[var(--border-subtle)] flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => openTargetEditor(b)}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[#FEF9E7] hover:bg-[#D4AF37]/25 text-[#856404] border border-[#F3D97D] transition-colors"
                  >
                    Set Target
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReportDefaultBranch(b.branch_id)
                      setShowReportModal(true)
                    }}
                    className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold bg-[#FAF9F9] hover:bg-[#FDF2F4] text-[#721C24] border border-[var(--border)] transition-colors"
                  >
                    Outlet Report
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Live Monthly Sales Chart Preview */}
      {liveChartSvg && !loading && (
        <div className="bg-white border border-[var(--border)] rounded-2xl p-4 sm:p-5 shadow-xs space-y-2">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="text-sm font-bold text-black flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-[#721C24]" />
              <span>Daily Sales Performance Chart</span>
            </h2>
            <button
              type="button"
              onClick={() => {
                setReportDefaultBranch(selectedBranchId)
                setShowReportModal(true)
              }}
              className="text-xs font-bold text-[#721C24] hover:underline"
            >
              Open Full Daily / Weekly / Monthly / Yearly Reports →
            </button>
          </div>
          <div dangerouslySetInnerHTML={{ __html: liveChartSvg }} />
        </div>
      )}

      {/* Daily Settlement Audit Table (Shows "Settled By <Name>" in UI ONLY) */}
      <div className="bg-white border border-[var(--border)] rounded-2xl shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 flex-wrap">
          <div>
            <h2 className="text-base font-bold text-black font-heading">
              Daily Settlement Log
            </h2>
            <p className="text-xs text-[#524B4C]">
              Daily outlet closing records with staff attribution
            </p>
          </div>
          <span className="badge-slate text-xs px-2.5 py-1 rounded-full font-semibold">
            {(data?.settlements || []).length} record(s)
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[780px]">
            <thead>
              <tr className="bg-[#FAF9F9] border-b border-[var(--border)] text-[#524B4C] uppercase text-[10px] tracking-wider">
                <th className="py-3 px-4 font-bold">Date</th>
                <th className="py-3 px-4 font-bold">Outlet</th>
                <th className="py-3 px-4 font-bold text-right">Traffic</th>
                <th className="py-3 px-4 font-bold text-right">Transactions</th>
                <th className="py-3 px-4 font-bold text-right">Sales (RM)</th>
                <th className="py-3 px-4 font-bold">Settled By</th>
                <th className="py-3 px-4 font-bold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {(data?.settlements || []).length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-[#524B4C]">
                    No daily settlements logged for this month yet.
                  </td>
                </tr>
              ) : (
                (data?.settlements || []).map((row) => {
                  const canEdit =
                    row.settlement_date === today || row.settlement_date === yesterday
                  const conv =
                    row.traffic > 0
                      ? ((row.transaction_count / row.traffic) * 100).toFixed(1)
                      : '0.0'
                  const atv =
                    row.transaction_count > 0 ? row.sales_amount / row.transaction_count : 0

                  return (
                    <tr key={row.id} className="hover:bg-[#FAF9F9]/70">
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="font-bold text-black">
                          {formatDate(row.settlement_date)}
                        </div>
                        <div className="text-[10px] text-[#524B4C]">
                          {row.settlement_date === today
                            ? 'Today'
                            : row.settlement_date === yesterday
                              ? 'Yesterday'
                              : ''}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold text-[#4A4243]">
                        {row.branch_name}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {formatNumber(row.traffic)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <span className="font-semibold text-black">
                          {formatNumber(row.transaction_count)}
                        </span>
                        <span className="block text-[10px] text-emerald-700">{conv}% conv</span>
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        <span className="font-extrabold text-[#721C24]">
                          {formatRM(row.sales_amount)}
                        </span>
                        <span className="block text-[10px] text-[#524B4C]">
                          ATV {formatRM(atv)}
                        </span>
                      </td>
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-1.5 font-semibold text-black">
                          <UserCheck className="w-3.5 h-3.5 text-[#721C24] flex-shrink-0" />
                          <span>{row.submitted_by_name}</span>
                        </div>
                        <div className="text-[10px] text-[#524B4C]">
                          {formatDateTimeMYT(row.updated_at || row.created_at)}
                          {row.updated_by_name &&
                            row.updated_by_name !== row.submitted_by_name &&
                            ` · Edited by ${row.updated_by_name}`}
                        </div>
                      </td>
                      <td className="py-3 px-4 text-right">
                        {canEdit ? (
                          <button
                            type="button"
                            onClick={() =>
                              setSettlementModal({
                                branchId: row.branch_id,
                                date: row.settlement_date,
                              })
                            }
                            className="px-3 py-1.5 rounded-lg bg-[#FDF2F4] hover:bg-[#721C24] text-[#721C24] hover:text-white border border-[#F5C2C7] text-xs font-bold inline-flex items-center gap-1 transition-colors"
                          >
                            <Pencil className="w-3 h-3" />
                            <span>Edit</span>
                          </button>
                        ) : (
                          <span className="text-[11px] text-[#524B4C] inline-flex items-center gap-1">
                            <Lock className="w-3 h-3" />
                            Locked
                          </span>
                        )}
                      </td>
                    </tr>
                  )
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 1. Supervisor Monthly Target Modal */}
      {targetModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-xs"
          onClick={() => !targetSaving && setTargetModal(null)}
        >
          <div
            className="w-full max-w-md bg-white rounded-2xl border border-[var(--border)] shadow-2xl overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <Target className="w-5 h-5 text-[#D4AF37]" />
                <div>
                  <h3 className="text-base font-bold font-heading">Set Monthly Outlet Target</h3>
                  <p className="text-xs text-white/80">
                    {targetModal.branchName} • {selectedMonth}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => !targetSaving && setTargetModal(null)}
                className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveTarget} className="p-5 space-y-4">
              <p className="text-xs text-[#524B4C]">
                Staff at <strong>{targetModal.branchName}</strong> can view this monthly target and
                track MTD progress automatically, but only Supervisors can change it.
              </p>

              <div>
                <label className="block text-xs font-bold text-black mb-1">
                  Month Target Amount (RM) *
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={targetInput}
                  onChange={(e) => setTargetInput(e.target.value)}
                  placeholder="e.g. 75000.00"
                  required
                  autoFocus
                />
              </div>

              {targetError && (
                <div className="badge-red rounded-xl px-3 py-2 text-xs flex items-center gap-1.5">
                  <AlertCircle className="w-4 h-4 flex-shrink-0" />
                  <span>{targetError}</span>
                </div>
              )}

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setTargetModal(null)}
                  disabled={targetSaving}
                  className="flex-1 py-2.5 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={targetSaving}
                  className="flex-1 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-1.5"
                >
                  {targetSaving && <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />}
                  <span>Save Month Target</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 2. Daily Settlement Modal (Today / Yesterday Only) */}
      {settlementModal && data && (
        <DailySettlementModal
          isOpen={Boolean(settlementModal)}
          onClose={() => setSettlementModal(null)}
          role="sv"
          today={today}
          yesterday={yesterday}
          branchSummaries={data.branch_summaries}
          initialBranchId={settlementModal.branchId}
          initialDate={settlementModal.date}
          onSaved={(msg) => {
            showToast(msg)
            fetchAll()
          }}
        />
      )}

      {/* 3. Sales Report Generator Modal (Daily / Weekly / Monthly / Yearly + Charts) */}
      {data && (
        <SalesReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          mode="sv"
          branches={data.branches}
          defaultBranchId={reportDefaultBranch}
          defaultDate={today}
          defaultMonth={selectedMonth}
        />
      )}
    </div>
  )
}
