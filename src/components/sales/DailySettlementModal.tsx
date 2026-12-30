'use client'

import { useState, useEffect } from 'react'
import {
  X,
  Loader2,
  AlertCircle,
  Calendar,
  TrendingUp,
  Lock,
  ChevronDown,
  ReceiptText,
} from 'lucide-react'
import type { BranchMtdSummary, DailySalesSettlement } from '@/lib/sales-types'
import { formatRM } from '@/lib/sales-types'
import { formatDate } from '@/lib/utils'

interface DailySettlementModalProps {
  isOpen: boolean
  onClose: () => void
  role: 'sv' | 'worker'
  today: string
  yesterday: string
  branchSummaries: BranchMtdSummary[]
  initialBranchId?: string
  initialDate: string // today or yesterday
  onSaved: (message: string) => void
}

export function DailySettlementModal({
  isOpen,
  onClose,
  role,
  today,
  yesterday,
  branchSummaries,
  initialBranchId,
  initialDate,
  onSaved,
}: DailySettlementModalProps) {
  const [branchId, setBranchId] = useState('')
  const [settlementDate, setSettlementDate] = useState(today)
  const [traffic, setTraffic] = useState('')
  const [transactions, setTransactions] = useState('')
  const [salesAmount, setSalesAmount] = useState('')
  const [notes, setNotes] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')

  const activeSummary =
    branchSummaries.find((b) => b.branch_id === branchId) || branchSummaries[0] || null

  const existingRecord: DailySalesSettlement | null = activeSummary
    ? settlementDate === today
      ? activeSummary.today_settlement
      : activeSummary.yesterday_settlement
    : null

  // Initialize modal state on open
  useEffect(() => {
    if (!isOpen) return
    const targetBranch =
      initialBranchId && branchSummaries.some((b) => b.branch_id === initialBranchId)
        ? initialBranchId
        : branchSummaries[0]?.branch_id || ''
    const targetDate = initialDate === yesterday ? yesterday : today

    setBranchId(targetBranch)
    setSettlementDate(targetDate)
    setError('')
  }, [isOpen, initialBranchId, initialDate, today, yesterday, branchSummaries])

  // Populate fields whenever selected branch or Today/Yesterday tab changes
  useEffect(() => {
    if (!isOpen || !activeSummary) return
    const rec =
      settlementDate === today
        ? activeSummary.today_settlement
        : activeSummary.yesterday_settlement

    if (rec) {
      setTraffic(String(rec.traffic))
      setTransactions(String(rec.transaction_count))
      setSalesAmount(String(rec.sales_amount))
      setNotes(rec.notes || '')
    } else {
      setTraffic('')
      setTransactions('')
      setSalesAmount('')
      setNotes('')
    }
    setError('')
  }, [isOpen, activeSummary, settlementDate, today])

  if (!isOpen) return null

  const trafficNum = Number(traffic) || 0
  const txNum = Number(transactions) || 0
  const salesNum = Number(salesAmount) || 0

  const liveConversion = trafficNum > 0 ? (txNum / trafficNum) * 100 : 0
  const liveAtv = txNum > 0 ? salesNum / txNum : 0

  // Live MTD preview (only adjust if settlementDate falls inside the activeSummary's month)
  const sameMonthAsSummary =
    activeSummary && settlementDate.slice(0, 7) === activeSummary.month
  const priorSavedForThisDay = existingRecord ? Number(existingRecord.sales_amount) : 0
  const projectedMtdSales = activeSummary
    ? sameMonthAsSummary
      ? Math.max(0, activeSummary.mtd_sales - priorSavedForThisDay + salesNum)
      : activeSummary.mtd_sales
    : 0
  const monthTarget = activeSummary?.month_target ?? 0
  const projectedMtdPct =
    monthTarget > 0 ? (projectedMtdSales / monthTarget) * 100 : 0

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!activeSummary) {
      setError('No outlet assigned to record settlement.')
      return
    }
    if (traffic === '' || transactions === '' || salesAmount === '') {
      setError('Please enter Traffic, Number of Transactions, and Total Sales.')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      const res = await fetch('/api/sales/settlement', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          branch_id: activeSummary.branch_id,
          settlement_date: settlementDate,
          traffic: Number(traffic),
          transaction_count: Number(transactions),
          sales_amount: Number(salesAmount),
          notes: notes.trim(),
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        setError(data.error || 'Failed to save settlement')
        setSubmitting(false)
        return
      }
      onSaved(data.message || 'Daily settlement saved successfully!')
      onClose()
    } catch {
      setError('Network error while saving daily settlement.')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4 bg-black/75 backdrop-blur-xs"
      onClick={() => !submitting && onClose()}
    >
      <div
        className="w-full sm:max-w-lg bg-white sm:rounded-2xl rounded-t-2xl border border-[var(--border)] shadow-2xl overflow-hidden flex flex-col max-h-[94dvh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="px-5 py-4 bg-[#721C24] text-white flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-9 h-9 rounded-xl bg-white/15 border border-[#D4AF37]/50 flex items-center justify-center flex-shrink-0">
              <ReceiptText className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-base font-bold text-white truncate font-heading">
                {existingRecord ? 'Edit Daily Sales Settlement' : 'Submit Daily Sales Settlement'}
              </h2>
              <p className="text-xs text-white/80 truncate">
                {activeSummary?.branch_name || 'Assigned Outlet'} • Today &amp; Yesterday Only
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => !submitting && onClose()}
            className="w-8 h-8 rounded-lg bg-white/10 hover:bg-white/20 flex items-center justify-center text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-5 space-y-4 overflow-y-auto flex-1">
          {/* Supervisor Outlet Picker (Read-Only Badge for Worker) */}
          {role === 'sv' && branchSummaries.length > 1 && (
            <div>
              <label className="block text-xs font-bold text-[#524B4C] mb-1">
                Outlet / Branch *
              </label>
              <div className="relative">
                <select
                  value={branchId}
                  onChange={(e) => setBranchId(e.target.value)}
                  className="w-full pl-3.5 pr-9 py-2 text-xs sm:text-sm font-semibold rounded-xl appearance-none"
                >
                  {branchSummaries.map((b) => (
                    <option key={b.branch_id} value={b.branch_id}>
                      {b.branch_name}
                    </option>
                  ))}
                </select>
                <ChevronDown className="w-4 h-4 text-[#524B4C] absolute right-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              </div>
            </div>
          )}

          {/* Strict Today / Yesterday Toggle */}
          <div className="space-y-1.5">
            <label className="text-xs font-bold text-[#524B4C] flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5 text-[#721C24]" />
              <span>Settlement Date (Only Today &amp; Yesterday Allowed)</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setSettlementDate(today)}
                className={`p-2.5 rounded-xl text-left border transition-all ${
                  settlementDate === today
                    ? 'bg-[#721C24] text-white border-[#D4AF37]'
                    : 'bg-[#FAF9F9] hover:bg-[#FDF2F4] text-black border-[var(--border)]'
                }`}
              >
                <div className="text-xs font-bold">Today</div>
                <div
                  className={`text-[11px] ${
                    settlementDate === today ? 'text-[#D4AF37]' : 'text-[#524B4C]'
                  }`}
                >
                  {formatDate(today)}
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSettlementDate(yesterday)}
                className={`p-2.5 rounded-xl text-left border transition-all ${
                  settlementDate === yesterday
                    ? 'bg-[#721C24] text-white border-[#D4AF37]'
                    : 'bg-[#FAF9F9] hover:bg-[#FDF2F4] text-black border-[var(--border)]'
                }`}
              >
                <div className="text-xs font-bold">Yesterday</div>
                <div
                  className={`text-[11px] ${
                    settlementDate === yesterday ? 'text-[#D4AF37]' : 'text-[#524B4C]'
                  }`}
                >
                  {formatDate(yesterday)}
                </div>
              </button>
            </div>
          </div>

          {existingRecord && (
            <div className="px-3.5 py-2.5 rounded-xl bg-[#FEF9E7] border border-[#F3D97D] text-xs text-[#856404]">
              Editing existing settlement originally closed by{' '}
              <strong className="text-black">{existingRecord.submitted_by_name}</strong>.
            </div>
          )}

          {/* Read-only Outlet Month Target & Live MTD Preview */}
          {activeSummary && (
            <div className="p-3.5 rounded-xl bg-[#FDF2F4]/80 border border-[#F5C2C7] space-y-2">
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-bold text-[#721C24] flex items-center gap-1">
                  <Lock className="w-3.5 h-3.5" />
                  Month Target (Set by SV)
                </span>
                <span className="font-extrabold text-black">{formatRM(monthTarget)}</span>
              </div>

              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="text-[#524B4C] flex items-center gap-1">
                  <TrendingUp className="w-3.5 h-3.5 text-[#856404]" />
                  Live Projected MTD
                </span>
                <span className="font-bold text-[#721C24]">
                  {formatRM(projectedMtdSales)} ({projectedMtdPct.toFixed(1)}%)
                </span>
              </div>

              <div className="w-full h-2 rounded-full bg-white border border-[#F5C2C7] overflow-hidden">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, projectedMtdPct)}%`,
                    background: 'linear-gradient(90deg, #721C24, #D4AF37)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Core 3 Settlement Fields */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-black mb-1">
                i. Traffic (Shop Visitors) *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={traffic}
                onChange={(e) => setTraffic(e.target.value)}
                placeholder="e.g. 240"
                required
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-black mb-1">
                ii. Number of Transactions *
              </label>
              <input
                type="number"
                min={0}
                step={1}
                value={transactions}
                onChange={(e) => setTransactions(e.target.value)}
                placeholder="e.g. 95"
                required
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-black mb-1">
              iii. Total Daily Sales (RM) *
            </label>
            <input
              type="number"
              min={0}
              step="0.01"
              value={salesAmount}
              onChange={(e) => setSalesAmount(e.target.value)}
              placeholder="e.g. 2480.50"
              required
            />
          </div>

          {/* Live Calculated Ratios Preview */}
          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-2.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] flex items-center justify-between">
              <span className="text-[#524B4C]">Conversion Rate:</span>
              <span className="font-bold text-emerald-700">{liveConversion.toFixed(1)}%</span>
            </div>
            <div className="p-2.5 rounded-xl bg-[#FAF9F9] border border-[var(--border)] flex items-center justify-between">
              <span className="text-[#524B4C]">Avg Basket (ATV):</span>
              <span className="font-bold text-black">{formatRM(liveAtv)}</span>
            </div>
          </div>

          {/* Optional Closing Remarks */}
          <div>
            <label className="block text-xs font-bold text-[#524B4C] mb-1">
              Closing Note (Optional)
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Optional note (e.g., weekend promotion rush, heavy rain evening)..."
              style={{ resize: 'none' }}
            />
          </div>

          {error && (
            <div className="badge-red rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-start gap-2">
              <AlertCircle className="w-4 h-4 mt-0.5 flex-shrink-0" />
              <span>{error}</span>
            </div>
          )}

          {/* Footer Buttons */}
          <div className="flex gap-2.5 pt-2 pb-safe">
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold bg-[#F5F2F2] hover:bg-[#E8E1D6] text-black"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="flex-1 py-2.5 px-4 rounded-xl text-xs font-bold bg-[#721C24] hover:bg-[#58151C] text-white border border-[#D4AF37]/50 flex items-center justify-center gap-1.5 shadow-sm disabled:opacity-50"
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin text-[#D4AF37]" />
                  <span>Saving...</span>
                </>
              ) : (
                <span>{existingRecord ? 'Update Settlement' : 'Submit Settlement'}</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  )
}
