import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  getEditableDatesMYT,
  listSettlementsForSv,
  listTargetsForSv,
} from '@/lib/sales-store'
import type {
  SalesChartPoint,
  SalesOutletBreakdown,
  SalesReportPayload,
  SalesReportRow,
  SalesReportType,
} from '@/lib/sales-types'

const SHORT_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun',
  'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec',
]
const LONG_MONTHS = [
  'January', 'February', 'March', 'April', 'May', 'June',
  'July', 'August', 'September', 'October', 'November', 'December',
]

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function getMondayOfDate(dateStr: string): string {
  const d = new Date(`${dateStr}T00:00:00+08:00`)
  const day = d.getDay() // 0 Sun .. 6 Sat
  const diff = day === 0 ? -6 : 1 - day
  const mon = new Date(d.getTime() + diff * 86400000)
  return mon.toLocaleDateString('en-CA', { timeZone: 'Asia/Kuala_Lumpur' })
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00+08:00`)
  return new Date(d.getTime() + days * 86400000).toLocaleDateString('en-CA', {
    timeZone: 'Asia/Kuala_Lumpur',
  })
}

function formatLongDateMYT(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+08:00`).toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })
}

function formatShortDateMYT(dateStr: string): string {
  return new Date(`${dateStr}T00:00:00+08:00`).toLocaleDateString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  })
}

function formatTimestampMYT(iso: string | null | undefined): string | null {
  if (!iso) return null
  return new Date(iso).toLocaleString('en-MY', {
    timeZone: 'Asia/Kuala_Lumpur',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  })
}

export async function GET(request: NextRequest) {
  try {
    const userSupabase = await createServerSupabase()
    const {
      data: { user },
      error: authError,
    } = await userSupabase.auth.getUser()

    if (authError || !user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: 'Server configuration error' }, { status: 500 })
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    const { data: profile } = await supabaseAdmin
      .from('users')
      .select('id, role, sv_id, branch_id')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'Profile not found' }, { status: 404 })
    }

    const isSv = profile.role === 'sv'
    const svId = isSv ? profile.id : profile.sv_id
    if (!svId) {
      return NextResponse.json({ error: 'Supervisor account missing' }, { status: 400 })
    }

    const { today, currentMonth, currentYear } = getEditableDatesMYT()

    const typeParam = (request.nextUrl.searchParams.get('type') || 'monthly').trim()
    const reportType: SalesReportType =
      typeParam === 'daily' ||
      typeParam === 'weekly' ||
      typeParam === 'monthly' ||
      typeParam === 'yearly'
        ? typeParam
        : 'monthly'

    const requestedBranchId = (request.nextUrl.searchParams.get('branch_id') || 'all').trim()
    const branchId = isSv ? requestedBranchId : profile.branch_id || 'all'

    const { data: allBranches } = await supabaseAdmin
      .from('branches')
      .select('id, name')
      .eq('sv_id', svId)
      .order('name')

    const scopedBranches =
      branchId === 'all'
        ? allBranches || []
        : (allBranches || []).filter((b) => b.id === branchId)

    const branchNameById = new Map((allBranches || []).map((b) => [b.id, b.name]))
    const scopeName =
      branchId === 'all'
        ? 'All Outlets (Consolidated)'
        : branchNameById.get(branchId) || 'Assigned Outlet'

    // Resolve exact period date range, report title (+ year!), and MTD context window
    let startDate = today
    let endDate = today
    let mtdStart = `${currentMonth}-01`
    let mtdEnd = today
    let year = currentYear
    let targetMonthKey = currentMonth
    let reportTitle = ''
    let reportSubtitle = ''
    let dateRangeLabel = ''
    let targetLabel = ''

    if (reportType === 'daily') {
      const dateParam = (request.nextUrl.searchParams.get('date') || today).trim()
      const validDate = /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? dateParam : today
      startDate = validDate
      endDate = validDate
      year = Number(validDate.slice(0, 4))
      targetMonthKey = validDate.slice(0, 7)
      mtdStart = `${targetMonthKey}-01`
      mtdEnd = validDate
      reportTitle = `Daily Report — ${year}`
      reportSubtitle = formatLongDateMYT(validDate)
      dateRangeLabel = formatShortDateMYT(validDate)
      const mIdx = Number(targetMonthKey.slice(5, 7)) - 1
      targetLabel = `Month Target (${LONG_MONTHS[mIdx]} ${year})`
    } else if (reportType === 'weekly') {
      const anchorParam = (request.nextUrl.searchParams.get('date') || today).trim()
      const validAnchor = /^\d{4}-\d{2}-\d{2}$/.test(anchorParam) ? anchorParam : today
      startDate = getMondayOfDate(validAnchor)
      endDate = addDays(startDate, 6)
      year = Number(endDate.slice(0, 4))
      targetMonthKey = endDate.slice(0, 7)
      mtdStart = `${targetMonthKey}-01`
      mtdEnd = endDate
      reportTitle = `Weekly Report — ${year}`
      dateRangeLabel = `${formatShortDateMYT(startDate)} – ${formatShortDateMYT(endDate)}`
      reportSubtitle = dateRangeLabel
      const mIdx = Number(targetMonthKey.slice(5, 7)) - 1
      targetLabel = `Month Target (${LONG_MONTHS[mIdx]} ${year})`
    } else if (reportType === 'monthly') {
      const monthParam = (request.nextUrl.searchParams.get('month') || currentMonth).trim()
      const validMonth = /^\d{4}-(0[1-9]|1[0-2])$/.test(monthParam)
        ? monthParam
        : currentMonth
      year = Number(validMonth.slice(0, 4))
      const mNum = Number(validMonth.slice(5, 7))
      const lastDay = new Date(year, mNum, 0).getDate()
      startDate = `${validMonth}-01`
      endDate = `${validMonth}-${pad2(lastDay)}`
      targetMonthKey = validMonth
      mtdStart = startDate
      mtdEnd = endDate
      reportTitle = `Monthly Report — ${year}`
      reportSubtitle = `${LONG_MONTHS[mNum - 1]} ${year}`
      dateRangeLabel = `${startDate} to ${endDate}`
      targetLabel = `Month Target (${LONG_MONTHS[mNum - 1]} ${year})`
    } else {
      const yearParam = Number(request.nextUrl.searchParams.get('year') || currentYear)
      year = Number.isFinite(yearParam) && yearParam >= 2020 && yearParam <= 2100
        ? yearParam
        : currentYear
      startDate = `${year}-01-01`
      endDate = `${year}-12-31`
      mtdStart = startDate
      mtdEnd = endDate
      targetMonthKey = String(year)
      reportTitle = `Yearly Report — ${year}`
      reportSubtitle = `Full Year ${year} (January – December ${year})`
      dateRangeLabel = `01 Jan ${year} – 31 Dec ${year}`
      targetLabel = `Annual Target (${year})`
    }

    const fetchStart = mtdStart < startDate ? mtdStart : startDate
    const fetchEnd = mtdEnd > endDate ? mtdEnd : endDate

    const [allPeriodSettlements, targets] = await Promise.all([
      listSettlementsForSv(supabaseAdmin, svId, {
        startDate: fetchStart,
        endDate: fetchEnd,
        branchId: branchId === 'all' ? undefined : branchId,
      }),
      listTargetsForSv(supabaseAdmin, svId, {
        branchId: branchId === 'all' ? undefined : branchId,
        monthPrefix: reportType === 'yearly' ? String(year) : targetMonthKey,
      }),
    ])

    const periodSettlements = allPeriodSettlements.filter(
      (s) => s.settlement_date >= startDate && s.settlement_date <= endDate
    )
    const mtdSettlements = allPeriodSettlements.filter(
      (s) => s.settlement_date >= mtdStart && s.settlement_date <= mtdEnd
    )

    const totalSales = Number(
      periodSettlements.reduce((acc, s) => acc + Number(s.sales_amount), 0).toFixed(2)
    )
    const totalTransactions = periodSettlements.reduce(
      (acc, s) => acc + Number(s.transaction_count),
      0
    )
    const totalTraffic = periodSettlements.reduce(
      (acc, s) => acc + Number(s.traffic),
      0
    )

    const mtdSales = Number(
      mtdSettlements.reduce((acc, s) => acc + Number(s.sales_amount), 0).toFixed(2)
    )

    const scopedBranchIds = new Set(scopedBranches.map((b) => b.id))
    const relevantTargets = targets.filter((t) => scopedBranchIds.has(t.branch_id))
    const targetAmount = Number(
      relevantTargets.reduce((acc, t) => acc + Number(t.target_amount), 0).toFixed(2)
    )

    const mtdPercentage =
      targetAmount > 0 ? Number(((mtdSales / targetAmount) * 100).toFixed(1)) : 0
    const conversionRate =
      totalTraffic > 0
        ? Number(((totalTransactions / totalTraffic) * 100).toFixed(1))
        : 0
    const avgTransactionValue =
      totalTransactions > 0 ? Number((totalSales / totalTransactions).toFixed(2)) : 0

    const uniqueDays = new Set(periodSettlements.map((s) => s.settlement_date)).size
    const avgDailySales =
      uniqueDays > 0 ? Number((totalSales / uniqueDays).toFixed(2)) : 0

    // Build Outlet Breakdown (strictly no worker names!)
    const outletBreakdown: SalesOutletBreakdown[] = scopedBranches.map((b) => {
      const bRows = periodSettlements.filter((s) => s.branch_id === b.id)
      const bMtdRows = mtdSettlements.filter((s) => s.branch_id === b.id)
      const bSales = Number(
        bRows.reduce((sum, r) => sum + Number(r.sales_amount), 0).toFixed(2)
      )
      const bMtdSales = bMtdRows.reduce((sum, r) => sum + Number(r.sales_amount), 0)
      const bTx = bRows.reduce((sum, r) => sum + Number(r.transaction_count), 0)
      const bTraffic = bRows.reduce((sum, r) => sum + Number(r.traffic), 0)
      const bTarget = relevantTargets
        .filter((t) => t.branch_id === b.id)
        .reduce((sum, t) => sum + Number(t.target_amount), 0)

      return {
        branch_id: b.id,
        branch_name: b.name,
        sales: bSales,
        target: Number(bTarget.toFixed(2)),
        achievement_pct:
          bTarget > 0 ? Number(((bMtdSales / bTarget) * 100).toFixed(1)) : 0,
        transactions: bTx,
        traffic: bTraffic,
        conversion_rate: bTraffic > 0 ? Number(((bTx / bTraffic) * 100).toFixed(1)) : 0,
        avg_transaction_value: bTx > 0 ? Number((bSales / bTx).toFixed(2)) : 0,
        days_settled: new Set(bRows.map((r) => r.settlement_date)).size,
      }
    })

    // Build Chart Series & Breakdown Rows (ZERO worker names!)
    const chartSeries: SalesChartPoint[] = []
    const rows: SalesReportRow[] = []
    let bestLabel: string | null = null
    let bestSales = 0

    if (reportType === 'yearly') {
      for (let m = 1; m <= 12; m++) {
        const mKey = `${year}-${pad2(m)}`
        const mRows = periodSettlements.filter((s) => s.settlement_date.startsWith(mKey))
        const mSales = Number(
          mRows.reduce((sum, r) => sum + Number(r.sales_amount), 0).toFixed(2)
        )
        const mTx = mRows.reduce((sum, r) => sum + Number(r.transaction_count), 0)
        const mTraffic = mRows.reduce((sum, r) => sum + Number(r.traffic), 0)
        const mTarget = Number(
          relevantTargets
            .filter((t) => t.target_month === mKey)
            .reduce((sum, t) => sum + Number(t.target_amount), 0)
            .toFixed(2)
        )
        const mAch = mTarget > 0 ? Number(((mSales / mTarget) * 100).toFixed(1)) : 0
        const mDays = new Set(mRows.map((r) => r.settlement_date)).size
        const lastUpdated =
          mRows.length > 0
            ? mRows.reduce((latest, cur) =>
                cur.updated_at > latest ? cur.updated_at : latest,
                mRows[0].updated_at
              )
            : null

        if (mSales > bestSales) {
          bestSales = mSales
          bestLabel = `${LONG_MONTHS[m - 1]} ${year}`
        }

        chartSeries.push({
          label: SHORT_MONTHS[m - 1],
          fullLabel: `${LONG_MONTHS[m - 1]} ${year}`,
          sales: mSales,
          target: mTarget,
          traffic: mTraffic,
          transactions: mTx,
        })

        rows.push({
          key: mKey,
          period_label: `${LONG_MONTHS[m - 1]} ${year}`,
          branch_name: scopeName,
          traffic: mTraffic,
          transaction_count: mTx,
          conversion_rate: mTraffic > 0 ? Number(((mTx / mTraffic) * 100).toFixed(1)) : 0,
          sales_amount: mSales,
          avg_transaction_value: mTx > 0 ? Number((mSales / mTx).toFixed(2)) : 0,
          target_amount: mTarget,
          achievement_pct: mAch,
          settled_timestamp: formatTimestampMYT(lastUpdated),
          operating_days: mDays,
        })
      }
    } else if (reportType === 'weekly' || reportType === 'monthly') {
      const dailyTargetPace =
        reportType === 'monthly'
          ? targetAmount /
            new Date(year, Number(targetMonthKey.slice(5, 7)), 0).getDate()
          : targetAmount / 30

      let curDate = startDate
      while (curDate <= endDate) {
        const dRows = periodSettlements.filter((s) => s.settlement_date === curDate)
        const dSales = Number(
          dRows.reduce((sum, r) => sum + Number(r.sales_amount), 0).toFixed(2)
        )
        const dTx = dRows.reduce((sum, r) => sum + Number(r.transaction_count), 0)
        const dTraffic = dRows.reduce((sum, r) => sum + Number(r.traffic), 0)

        if (dSales > bestSales) {
          bestSales = dSales
          bestLabel = formatShortDateMYT(curDate)
        }

        const label =
          reportType === 'weekly'
            ? new Date(`${curDate}T00:00:00+08:00`).toLocaleDateString('en-MY', {
                timeZone: 'Asia/Kuala_Lumpur',
                weekday: 'short',
              })
            : String(Number(curDate.slice(8, 10)))

        chartSeries.push({
          label,
          fullLabel: formatShortDateMYT(curDate),
          sales: dSales,
          target: dailyTargetPace > 0 ? Math.round(dailyTargetPace) : undefined,
          traffic: dTraffic,
          transactions: dTx,
        })

        // Populate detail rows (per settlement entry, strictly NO worker names!)
        for (const s of dRows) {
          const sConv =
            s.traffic > 0
              ? Number(((s.transaction_count / s.traffic) * 100).toFixed(1))
              : 0
          const sAtv =
            s.transaction_count > 0
              ? Number((s.sales_amount / s.transaction_count).toFixed(2))
              : 0
          rows.push({
            key: `${s.settlement_date}-${s.branch_id}`,
            period_label: formatShortDateMYT(s.settlement_date),
            branch_name: branchNameById.get(s.branch_id) || 'Outlet',
            traffic: s.traffic,
            transaction_count: s.transaction_count,
            conversion_rate: sConv,
            sales_amount: Number(s.sales_amount),
            avg_transaction_value: sAtv,
            settled_timestamp: formatTimestampMYT(s.updated_at || s.created_at),
          })
        }

        curDate = addDays(curDate, 1)
      }
    } else {
      // Daily Report
      for (const s of periodSettlements) {
        const sConv =
          s.traffic > 0
            ? Number(((s.transaction_count / s.traffic) * 100).toFixed(1))
            : 0
        const sAtv =
          s.transaction_count > 0
            ? Number((s.sales_amount / s.transaction_count).toFixed(2))
            : 0
        const bName = branchNameById.get(s.branch_id) || 'Outlet'
        if (s.sales_amount > bestSales) {
          bestSales = Number(s.sales_amount)
          bestLabel = bName
        }

        rows.push({
          key: `${s.settlement_date}-${s.branch_id}`,
          period_label: formatShortDateMYT(s.settlement_date),
          branch_name: bName,
          traffic: s.traffic,
          transaction_count: s.transaction_count,
          conversion_rate: sConv,
          sales_amount: Number(s.sales_amount),
          avg_transaction_value: sAtv,
          settled_timestamp: formatTimestampMYT(s.updated_at || s.created_at),
        })
      }
    }

    const nowIso = new Date().toISOString()
    const payload: SalesReportPayload = {
      report_type: reportType,
      report_title: reportTitle,
      report_subtitle: reportSubtitle,
      year,
      date_range_label: dateRangeLabel,
      branch_scope: {
        branch_id: branchId,
        branch_name: scopeName,
      },
      generated_at_iso: nowIso,
      generated_at_display: `${formatTimestampMYT(nowIso)} MYT`,
      summary: {
        total_sales: totalSales,
        total_transactions: totalTransactions,
        total_traffic: totalTraffic,
        conversion_rate: conversionRate,
        avg_transaction_value: avgTransactionValue,
        avg_daily_sales: avgDailySales,
        days_recorded: uniqueDays,
        target_label: targetLabel,
        target_amount: targetAmount,
        mtd_sales: mtdSales,
        mtd_percentage: mtdPercentage,
        target_variance: Number((mtdSales - targetAmount).toFixed(2)),
        best_period_label: bestLabel,
        best_period_sales: bestSales,
      },
      chart_series: chartSeries,
      outlet_breakdown: outletBreakdown,
      rows,
    }

    return NextResponse.json(payload)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
