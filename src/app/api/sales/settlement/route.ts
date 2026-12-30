import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import {
  getEditableDatesMYT,
  isDateEditableMYT,
  upsertDailySettlement,
} from '@/lib/sales-store'

export async function POST(request: NextRequest) {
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
      .select('id, name, role, sv_id, branch_id, is_active')
      .eq('id', user.id)
      .single()

    if (!profile || !profile.is_active) {
      return NextResponse.json({ error: 'Account unavailable' }, { status: 403 })
    }

    const body = await request.json()
    const settlementDate =
      typeof body.settlement_date === 'string' ? body.settlement_date.trim() : ''
    const traffic = Number(body.traffic)
    const transactionCount = Number(body.transaction_count)
    const salesAmount = Number(body.sales_amount)
    const notes = typeof body.notes === 'string' ? body.notes.trim() : null

    // Enforce strict Today & Yesterday ONLY window in Malaysia Time (UTC+8)
    const { today, yesterday } = getEditableDatesMYT()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(settlementDate) || !isDateEditableMYT(settlementDate)) {
      return NextResponse.json(
        {
          error: `Daily sales settlement can only be submitted or edited for Today (${today}) or Yesterday (${yesterday}). Older dates are locked.`,
        },
        { status: 400 }
      )
    }

    if (!Number.isFinite(traffic) || traffic < 0) {
      return NextResponse.json(
        { error: 'Traffic (visitor count) must be 0 or greater' },
        { status: 400 }
      )
    }
    if (!Number.isFinite(transactionCount) || transactionCount < 0) {
      return NextResponse.json(
        { error: 'Number of transactions must be 0 or greater' },
        { status: 400 }
      )
    }
    if (!Number.isFinite(salesAmount) || salesAmount < 0) {
      return NextResponse.json(
        { error: 'Sales amount (RM) must be 0 or greater' },
        { status: 400 }
      )
    }

    const isSv = profile.role === 'sv'
    const svId = isSv ? profile.id : profile.sv_id
    if (!svId) {
      return NextResponse.json({ error: 'Supervisor account missing' }, { status: 400 })
    }

    let branchId = ''
    if (isSv) {
      branchId = typeof body.branch_id === 'string' ? body.branch_id.trim() : ''
      if (!branchId) {
        return NextResponse.json({ error: 'Outlet / branch is required' }, { status: 400 })
      }
      const { data: branchCheck } = await supabaseAdmin
        .from('branches')
        .select('id')
        .eq('id', branchId)
        .eq('sv_id', svId)
        .single()
      if (!branchCheck) {
        return NextResponse.json(
          { error: 'Selected outlet does not belong to your supervision' },
          { status: 403 }
        )
      }
    } else {
      // Workers submit strictly for their assigned outlet
      branchId = profile.branch_id || ''
      if (!branchId) {
        return NextResponse.json(
          { error: 'You are not assigned to a branch yet. Please contact your supervisor.' },
          { status: 400 }
        )
      }
    }

    const saved = await upsertDailySettlement(supabaseAdmin, {
      svId,
      branchId,
      settlementDate,
      traffic,
      transactionCount,
      salesAmount,
      notes,
      actorId: profile.id,
      actorName: profile.name,
    })

    return NextResponse.json({
      success: true,
      settlement: saved,
      message:
        settlementDate === today
          ? "Today's daily settlement saved successfully!"
          : "Yesterday's daily settlement updated successfully!",
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
