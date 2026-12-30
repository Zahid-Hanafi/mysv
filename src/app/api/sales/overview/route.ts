import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  getEditableDatesMYT,
  listSettlementsForSv,
  listTargetsForSv,
} from '@/lib/sales-store'
import type { BranchMtdSummary } from '@/lib/sales-types'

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
      .select('id, name, role, sv_id, branch_id')
      .eq('id', user.id)
      .single()

    if (!profile) {
      return NextResponse.json({ error: 'User profile not found' }, { status: 404 })
    }

    const { today, yesterday, currentMonth } = getEditableDatesMYT()
    const requestedMonth = (request.nextUrl.searchParams.get('month') || currentMonth).trim()
    const month = /^\d{4}-(0[1-9]|1[0-2])$/.test(requestedMonth)
      ? requestedMonth
      : currentMonth

    const isSv = profile.role === 'sv'
    const svId = isSv ? profile.id : profile.sv_id

    if (!svId) {
      return NextResponse.json(
        { error: 'No supervisor assigned to your account' },
        { status: 400 }
      )
    }

    const { data: allBranches } = await supabaseAdmin
      .from('branches')
      .select('id, name, latitude, longitude, geofence_radius_meters')
      .eq('sv_id', svId)
      .order('name')

    const branches = isSv
      ? allBranches || []
      : (allBranches || []).filter((b) => b.id === profile.branch_id)

    const requestedBranchId = (request.nextUrl.searchParams.get('branch_id') || 'all').trim()
    const effectiveBranchId = isSv
      ? requestedBranchId
      : profile.branch_id || branches[0]?.id || 'all'

    // Compute month boundaries (+ include yesterday if yesterday falls in previous month)
    const [yearNum, monthNum] = month.split('-').map(Number)
    const lastDay = new Date(yearNum, monthNum, 0).getDate()
    const monthStart = `${month}-01`
    const monthEnd = `${month}-${String(lastDay).padStart(2, '0')}`

    const queryStart = yesterday < monthStart ? yesterday : monthStart
    const queryEnd = today > monthEnd ? today : monthEnd

    const [targets, settlementsRaw] = await Promise.all([
      listTargetsForSv(supabaseAdmin, svId, { monthPrefix: month }),
      listSettlementsForSv(supabaseAdmin, svId, {
        startDate: queryStart,
        endDate: queryEnd,
        branchId: isSv ? undefined : effectiveBranchId,
      }),
    ])

    const branchNameById = new Map(branches.map((b) => [b.id, b.name]))
    const targetByBranchId = new Map(
      targets
        .filter((t) => t.target_month === month)
        .map((t) => [t.branch_id, Number(t.target_amount)])
    )

    const enrichedAll = settlementsRaw.map((s) => ({
      ...s,
      branch_name: branchNameById.get(s.branch_id) || 'Outlet',
    }))

    // Build per-branch MTD summaries for the selected month
    const branchSummaries: BranchMtdSummary[] = branches.map((branch) => {
      const monthRows = enrichedAll.filter(
        (s) =>
          s.branch_id === branch.id &&
          s.settlement_date >= monthStart &&
          s.settlement_date <= monthEnd
      )

      const mtdSales = monthRows.reduce((sum, r) => sum + Number(r.sales_amount), 0)
      const mtdTransactions = monthRows.reduce(
        (sum, r) => sum + Number(r.transaction_count),
        0
      )
      const mtdTraffic = monthRows.reduce((sum, r) => sum + Number(r.traffic), 0)
      const monthTarget = targetByBranchId.get(branch.id) ?? 0
      const mtdPercentage =
        monthTarget > 0 ? Number(((mtdSales / monthTarget) * 100).toFixed(1)) : 0
      const conversionRate =
        mtdTraffic > 0 ? Number(((mtdTransactions / mtdTraffic) * 100).toFixed(1)) : 0
      const avgTransactionValue =
        mtdTransactions > 0 ? Number((mtdSales / mtdTransactions).toFixed(2)) : 0

      const todaySettlement =
        enrichedAll.find(
          (s) => s.branch_id === branch.id && s.settlement_date === today
        ) || null
      const yesterdaySettlement =
        enrichedAll.find(
          (s) => s.branch_id === branch.id && s.settlement_date === yesterday
        ) || null

      return {
        branch_id: branch.id,
        branch_name: branch.name,
        month,
        month_target: monthTarget,
        mtd_sales: Number(mtdSales.toFixed(2)),
        mtd_percentage: mtdPercentage,
        mtd_transactions: mtdTransactions,
        mtd_traffic: mtdTraffic,
        conversion_rate: conversionRate,
        avg_transaction_value: avgTransactionValue,
        days_settled: monthRows.length,
        today_settlement: todaySettlement,
        yesterday_settlement: yesterdaySettlement,
      }
    })

    // Filter settlement ledger rows for UI table
    const visibleSettlements = enrichedAll.filter((s) => {
      if (s.settlement_date < monthStart || s.settlement_date > monthEnd) return false
      if (effectiveBranchId !== 'all' && s.branch_id !== effectiveBranchId) return false
      return true
    })

    return NextResponse.json({
      role: profile.role,
      actor_name: profile.name,
      today,
      yesterday,
      month,
      branches,
      branch_summaries: branchSummaries,
      settlements: visibleSettlements,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
