'use client'

import { useState, useEffect, useCallback } from 'react'
import {
  TrendingUp,
  Target,
  ShoppingBag,
  Users,
  FileDown,
  Pencil,
  Plus,
  Lock,
  CheckCircle2,
  Building2,
  UserCheck,
  Calendar,
  ChevronDown,
  ReceiptText,
} from 'lucide-react'
import type { BranchMtdSummary, DailySalesSettlement } from '@/lib/sales-types'
import { formatRM, formatNumber } from '@/lib/sales-types'
import { formatDate, formatDateTimeMYT } from '@/lib/utils'
import { CardSkeleton } from '@/components/ui/Skeleton'
import { DailySettlementModal } from '@/components/sales/DailySettlementModal'
import { SalesReportModal } from '@/components/sales/SalesReportModal'

interface OverviewResponse {
  role: 'sv' | 'worker'
  actor_name: string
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

export default function WorkerSalesPage() {
  const [selectedMonth, setSelectedMonth] = useState('2026-12')
  const [data, setData] = useState<OverviewResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [toast, setToast] = useState('')

  const [settlementDateToEdit, setSettlementDateToEdit] = useState<string | null>(null)
  const [showReportModal, setShowReportModal] = useState(false)

  const fetchOverview = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch(
        `/api/sales/overview?month=${encodeURIComponent(selectedMonth)}`
      )
      if (res.ok) {
        setData((await res.json()) as OverviewResponse)
      }
    } finally {
      setLoading(false)
    }
  }, [selectedMonth])

  useEffect(() => {
    fetchOverview()
  }, [fetchOverview])

  function showToast(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(''), 4500)
  }

  const branchSummary = data?.branch_summaries[0] || null
  const today = data?.today || '2026-12-30'
  const yesterday = data?.yesterday || '2026-12-29'

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[var(--border)]">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <h1 className="text-2xl font-bold text-black font-heading">
              Daily Settlement
            </h1>
            {branchSummary && (
              <span className="badge-burgundy text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1">
                <Building2 className="w-3 h-3" />
                {branchSummary.branch_name}
              </span>
            )}
          </div>
          <p className="text-sm text-[#524B4C] mt-0.5">
            Update outlet closing sales, traffic &amp; transactions for Today or Yesterday and track live MTD target
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowReportModal(true)}
          disabled={!branchSummary}
          className="self-start sm:self-auto px-4 py-2.5 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center gap-2 shadow-xs transition-colors flex-shrink-0"
        >
          <FileDown className="w-4 h-4 text-[#D4AF37]" />
          <span>Generate Sales Report</span>
        </button>
      </div>

      {toast && (
        <div className="badge-green rounded-xl px-4 py-3 text-xs sm:text-sm font-semibold flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 flex-shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-4">
          <CardSkeleton />
          <CardSkeleton />
        </div>
      ) : !branchSummary ? (
        <div className="bg-white border border-[var(--border)] rounded-2xl p-8 text-center space-y-2">
          <ReceiptText className="w-9 h-9 mx-auto text-[#721C24]" />
          <h2 className="text-base font-bold text-black">No Assigned Outlet Found</h2>
          <p className="text-xs text-[#524B4C]">
            Please ask your supervisor to assign your account to a branch before submitting daily sales settlements.
          </p>
        </div>
      ) : (
        <>
          {/* Outlet MTD Target & Automatic Progress Card (Target is Read-Only for Workers) */}
          <div className="bg-white border border-[var(--border)] rounded-2xl p-5 sm:p-6 shadow-xs space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-[var(--border-subtle)]">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#721C24] flex items-center gap-1.5">
                  <Target className="w-3.5 h-3.5" />
                  Outlet Month-to-Date (MTD) Performance
                </span>
                <p className="text-xs text-[#524B4C] mt-0.5 flex items-center gap-1">
                  <Lock className="w-3 h-3 text-[#856404]" />
                  <span>Month Target is set by your Supervisor (view only)</span>
                </p>
              </div>

              {/* Month Picker */}
              <div className="relative sm:w-48">
                <select
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="w-full pl-3.5 pr-9 py-2 text-xs font-bold rounded-xl appearance-none bg-[#FAF9F9]"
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

            {/* MTD Progress Strip */}
            <div className="space-y-2">
              <div className="flex items-end justify-between gap-2 flex-wrap">
                <div>
                  <span className="text-xs text-[#524B4C] block">MTD Cumulative Sales</span>
                  <span className="text-3xl font-extrabold text-[#721C24] font-heading">
                    {formatRM(branchSummary.mtd_sales)}
                  </span>
                </div>
                <div className="sm:text-right">
                  <span className="text-xs text-[#524B4C] block">
                    Month Target: <strong className="text-black">{formatRM(branchSummary.month_target)}</strong>
                  </span>
                  <span className="text-xl font-extrabold text-black font-heading">
                    {branchSummary.mtd_percentage.toFixed(1)}% Achieved
                  </span>
                </div>
              </div>

              <div className="w-full h-3 rounded-full bg-[#F5F2F2] border border-[var(--border)] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, branchSummary.mtd_percentage)}%`,
                    background: 'linear-gradient(90deg, #721C24, #D4AF37)',
                  }}
                />
              </div>
            </div>

            {/* 4 Mini Retail Stats */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-1">
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)]">
                <div className="text-[11px] text-[#524B4C] flex items-center gap-1">
                  <Users className="w-3.5 h-3.5 text-emerald-700" />
                  <span>MTD Traffic</span>
                </div>
                <div className="text-base font-extrabold text-black mt-0.5">
                  {formatNumber(branchSummary.mtd_traffic)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)]">
                <div className="text-[11px] text-[#524B4C] flex items-center gap-1">
                  <ShoppingBag className="w-3.5 h-3.5 text-[#721C24]" />
                  <span>Transactions</span>
                </div>
                <div className="text-base font-extrabold text-black mt-0.5">
                  {formatNumber(branchSummary.mtd_transactions)}
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)]">
                <div className="text-[11px] text-[#524B4C] flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-[#856404]" />
                  <span>Conversion</span>
                </div>
                <div className="text-base font-extrabold text-emerald-700 mt-0.5">
                  {branchSummary.conversion_rate.toFixed(1)}%
                </div>
              </div>
              <div className="p-3 rounded-xl bg-[#FAF9F9] border border-[var(--border)]">
                <div className="text-[11px] text-[#524B4C]">Avg Basket (ATV)</div>
                <div className="text-base font-extrabold text-black mt-0.5">
                  {formatRM(branchSummary.avg_transaction_value)}
                </div>
              </div>
            </div>
          </div>

          {/* 2 Editable Settlement Action Cards: TODAY & YESTERDAY ONLY */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* TODAY CARD */}
            <div className="bg-white border-2 border-[#F5C2C7] rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#FDF2F4] border border-[#F5C2C7] text-[#721C24] flex items-center justify-center">
                      <Calendar className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#721C24]">
                        Today&apos;s Closing
                      </span>
                      <div className="text-xs font-semibold text-black">{formatDate(today)}</div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                      branchSummary.today_settlement ? 'badge-green' : 'badge-gold'
                    }`}
                  >
                    {branchSummary.today_settlement ? '✓ Settled' : 'Pending Closing'}
                  </span>
                </div>

                {branchSummary.today_settlement ? (
                  <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#524B4C]">Sales Recorded:</span>
                      <span className="text-base font-extrabold text-[#721C24]">
                        {formatRM(branchSummary.today_settlement.sales_amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#524B4C]">
                      <span>Traffic: <strong className="text-black">{formatNumber(branchSummary.today_settlement.traffic)}</strong></span>
                      <span>Transactions: <strong className="text-black">{formatNumber(branchSummary.today_settlement.transaction_count)}</strong></span>
                    </div>
                    <div className="pt-1.5 border-t border-[var(--border-subtle)] text-[11px] text-[#524B4C] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#721C24]" />
                      <span>
                        Settled by <strong className="text-black">{branchSummary.today_settlement.submitted_by_name}</strong> ·{' '}
                        {formatDateTimeMYT(branchSummary.today_settlement.updated_at)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#524B4C] leading-relaxed">
                    Record today&apos;s visitor traffic, total paying transactions, and closing sales amount (RM).
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSettlementDateToEdit(today)}
                className="w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-2 shadow-xs transition-colors"
              >
                {branchSummary.today_settlement ? (
                  <>
                    <Pencil className="w-4 h-4 text-[#D4AF37]" />
                    <span>Edit Today&apos;s Settlement</span>
                  </>
                ) : (
                  <>
                    <Plus className="w-4 h-4 text-[#D4AF37]" />
                    <span>Submit Today&apos;s Settlement</span>
                  </>
                )}
              </button>
            </div>

            {/* YESTERDAY CARD */}
            <div className="bg-white border border-[var(--border)] rounded-2xl p-5 shadow-xs flex flex-col justify-between space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-9 h-9 rounded-xl bg-[#FEF9E7] border border-[#F3D97D] text-[#856404] flex items-center justify-center">
                      <Calendar className="w-4.5 h-4.5" />
                    </div>
                    <div>
                      <span className="text-xs font-bold uppercase tracking-wider text-[#856404]">
                        Yesterday&apos;s Closing
                      </span>
                      <div className="text-xs font-semibold text-black">{formatDate(yesterday)}</div>
                    </div>
                  </div>
                  <span
                    className={`text-[11px] px-2.5 py-0.5 rounded-full font-bold ${
                      branchSummary.yesterday_settlement ? 'badge-green' : 'badge-red'
                    }`}
                  >
                    {branchSummary.yesterday_settlement ? '✓ Editable Today' : 'Missing Entry'}
                  </span>
                </div>

                {branchSummary.yesterday_settlement ? (
                  <div className="p-3.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] space-y-2 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="text-[#524B4C]">Sales Recorded:</span>
                      <span className="text-base font-extrabold text-black">
                        {formatRM(branchSummary.yesterday_settlement.sales_amount)}
                      </span>
                    </div>
                    <div className="flex items-center justify-between text-[#524B4C]">
                      <span>Traffic: <strong className="text-black">{formatNumber(branchSummary.yesterday_settlement.traffic)}</strong></span>
                      <span>Transactions: <strong className="text-black">{formatNumber(branchSummary.yesterday_settlement.transaction_count)}</strong></span>
                    </div>
                    <div className="pt-1.5 border-t border-[var(--border-subtle)] text-[11px] text-[#524B4C] flex items-center gap-1.5">
                      <UserCheck className="w-3.5 h-3.5 text-[#856404]" />
                      <span>
                        Settled by <strong className="text-black">{branchSummary.yesterday_settlement.submitted_by_name}</strong> ·{' '}
                        {formatDateTimeMYT(branchSummary.yesterday_settlement.updated_at)}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="text-xs text-[#524B4C] leading-relaxed">
                    Forgot to settle yesterday&apos;s sales or spotted a typo? You can submit or correct yesterday&apos;s closing before midnight today.
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={() => setSettlementDateToEdit(yesterday)}
                className="w-full py-3 px-4 rounded-xl text-xs sm:text-sm font-bold bg-[#FEF9E7] hover:bg-[#D4AF37]/25 text-[#856404] border border-[#D4AF37] flex items-center justify-center gap-2 transition-colors"
              >
                <Pencil className="w-4 h-4" />
                <span>
                  {branchSummary.yesterday_settlement
                    ? "Edit Yesterday's Settlement"
                    : "Submit Yesterday's Settlement"}
                </span>
              </button>
            </div>
          </div>

          {/* Outlet Settlement History List (Shows who settled in UI, Locked older than yesterday) */}
          <div className="bg-white border border-[var(--border)] rounded-2xl shadow-xs overflow-hidden">
            <div className="px-5 py-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-black font-heading">
                  Outlet Closing History
                </h2>
                <p className="text-xs text-[#524B4C]">
                  Dates older than yesterday are automatically locked to protect sales integrity
                </p>
              </div>
              <span className="badge-slate text-xs px-2.5 py-0.5 rounded-full font-semibold">
                {(data?.settlements || []).length} day(s)
              </span>
            </div>

            <div className="divide-y divide-[var(--border-subtle)]">
              {(data?.settlements || []).length === 0 ? (
                <div className="py-10 text-center text-xs text-[#524B4C]">
                  No settlements recorded for this month yet.
                </div>
              ) : (
                (data?.settlements || []).map((row) => {
                  const canEdit =
                    row.settlement_date === today || row.settlement_date === yesterday
                  const conv =
                    row.traffic > 0
                      ? ((row.transaction_count / row.traffic) * 100).toFixed(1)
                      : '0.0'

                  return (
                    <div
                      key={row.id}
                      className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-[#FAF9F9]/70"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-sm font-bold text-black">
                            {formatDate(row.settlement_date)}
                          </span>
                          <span className="text-sm font-extrabold text-[#721C24]">
                            {formatRM(row.sales_amount)}
                          </span>
                        </div>
                        <div className="text-xs text-[#524B4C] flex items-center gap-3 flex-wrap">
                          <span>Traffic: <strong className="text-black">{formatNumber(row.traffic)}</strong></span>
                          <span>Transactions: <strong className="text-black">{formatNumber(row.transaction_count)}</strong> ({conv}%)</span>
                        </div>
                        <div className="text-[11px] text-[#524B4C] flex items-center gap-1.5">
                          <UserCheck className="w-3.5 h-3.5 text-[#721C24]" />
                          <span>
                            Settled by <strong className="text-black">{row.submitted_by_name}</strong>
                            {row.updated_by_name &&
                              row.updated_by_name !== row.submitted_by_name &&
                              ` (Updated by ${row.updated_by_name})`}
                            {' · '}
                            {formatDateTimeMYT(row.updated_at || row.created_at)}
                          </span>
                        </div>
                      </div>

                      {canEdit ? (
                        <button
                          type="button"
                          onClick={() => setSettlementDateToEdit(row.settlement_date)}
                          className="self-start sm:self-center px-3.5 py-1.5 rounded-xl bg-[#FDF2F4] hover:bg-[#721C24] text-[#721C24] hover:text-white border border-[#F5C2C7] text-xs font-bold inline-flex items-center gap-1.5 transition-colors flex-shrink-0"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                      ) : (
                        <span className="self-start sm:self-center text-[11px] text-[#524B4C] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#FAF9F9] border border-[var(--border)] flex-shrink-0">
                          <Lock className="w-3 h-3" />
                          <span>Locked</span>
                        </span>
                      )}
                    </div>
                  )
                })
              )}
            </div>
          </div>
        </>
      )}

      {/* Daily Settlement Form Modal (Today / Yesterday Only) */}
      {settlementDateToEdit && data && (
        <DailySettlementModal
          isOpen={Boolean(settlementDateToEdit)}
          onClose={() => setSettlementDateToEdit(null)}
          role="worker"
          today={today}
          yesterday={yesterday}
          branchSummaries={data.branch_summaries}
          initialBranchId={branchSummary?.branch_id}
          initialDate={settlementDateToEdit}
          onSaved={(msg) => {
            showToast(msg)
            fetchOverview()
          }}
        />
      )}

      {/* Outlet Sales Report Modal (Daily / Weekly / Monthly / Yearly + Charts) */}
      {data && branchSummary && (
        <SalesReportModal
          isOpen={showReportModal}
          onClose={() => setShowReportModal(false)}
          mode="worker"
          branches={data.branches}
          defaultBranchId={branchSummary.branch_id}
          defaultDate={today}
          defaultMonth={selectedMonth}
        />
      )}
    </div>
  )
}
