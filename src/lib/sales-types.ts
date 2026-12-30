export type SalesReportType = 'daily' | 'weekly' | 'monthly' | 'yearly'

export interface BranchSalesTarget {
  id: string
  sv_id: string
  branch_id: string
  target_month: string // YYYY-MM
  target_amount: number
  updated_by: string | null
  updated_by_name: string | null
  created_at: string
  updated_at: string
}

export interface DailySalesSettlement {
  id: string
  sv_id: string
  branch_id: string
  branch_name?: string
  settlement_date: string // YYYY-MM-DD (MYT)
  traffic: number
  transaction_count: number
  sales_amount: number
  notes: string | null
  submitted_by: string | null
  submitted_by_name: string
  updated_by: string | null
  updated_by_name: string | null
  created_at: string
  updated_at: string
}

export interface BranchMtdSummary {
  branch_id: string
  branch_name: string
  month: string // YYYY-MM
  month_target: number
  mtd_sales: number
  mtd_percentage: number
  mtd_transactions: number
  mtd_traffic: number
  conversion_rate: number
  avg_transaction_value: number
  days_settled: number
  today_settlement: DailySalesSettlement | null
  yesterday_settlement: DailySalesSettlement | null
}

export interface SalesChartPoint {
  label: string
  fullLabel: string
  sales: number
  target?: number
  traffic: number
  transactions: number
}

export interface SalesOutletBreakdown {
  branch_id: string
  branch_name: string
  sales: number
  target: number
  achievement_pct: number
  transactions: number
  traffic: number
  conversion_rate: number
  avg_transaction_value: number
  days_settled: number
}

/**
 * Report breakdown row — strictly omits worker names (`submitted_by_name` / `updated_by_name`)
 * per privacy & operational reporting requirement.
 */
export interface SalesReportRow {
  key: string
  period_label: string
  branch_name: string
  traffic: number
  transaction_count: number
  conversion_rate: number
  sales_amount: number
  avg_transaction_value: number
  target_amount?: number
  achievement_pct?: number
  settled_timestamp: string | null
  operating_days?: number
}

export interface SalesReportPayload {
  report_type: SalesReportType
  report_title: string       // e.g. "Daily Report — 2026", "Yearly Report — 2026"
  report_subtitle: string    // e.g. "Wednesday, 30 December 2026"
  year: number
  date_range_label: string
  branch_scope: {
    branch_id: string        // UUID or 'all'
    branch_name: string      // Branch name or 'All Outlets (Consolidated)'
  }
  generated_at_iso: string
  generated_at_display: string
  summary: {
    total_sales: number
    total_transactions: number
    total_traffic: number
    conversion_rate: number
    avg_transaction_value: number
    avg_daily_sales: number
    days_recorded: number
    target_label: string       // "Month Target (December 2026)" or "Annual Target (2026)"
    target_amount: number
    mtd_sales: number          // Cumulative MTD sales (or YTD for yearly)
    mtd_percentage: number     // % of Target achieved
    target_variance: number    // mtd_sales - target_amount
    best_period_label: string | null
    best_period_sales: number
  }
  chart_series: SalesChartPoint[]
  outlet_breakdown: SalesOutletBreakdown[]
  rows: SalesReportRow[]
}

export function formatRM(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  return `RM ${safe.toLocaleString('en-MY', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

export function formatRMCompact(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0
  if (safe >= 1000000) return `RM ${(safe / 1000000).toFixed(2)}M`
  if (safe >= 1000) return `RM ${(safe / 1000).toFixed(1)}k`
  return `RM ${Math.round(safe)}`
}

export function formatNumber(n: number): string {
  return Math.round(Number.isFinite(n) ? n : 0).toLocaleString('en-MY')
}
