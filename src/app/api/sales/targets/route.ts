import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { upsertBranchTarget } from '@/lib/sales-store'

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
      .select('id, name, role')
      .eq('id', user.id)
      .single()

    // Strictly Supervisor-only: workers cannot modify monthly targets
    if (!profile || profile.role !== 'sv') {
      return NextResponse.json(
        { error: 'Forbidden: Only supervisors can set or update monthly outlet targets' },
        { status: 403 }
      )
    }

    const body = await request.json()
    const branchId = typeof body.branch_id === 'string' ? body.branch_id.trim() : ''
    const targetMonth =
      typeof body.target_month === 'string' ? body.target_month.trim() : ''
    const targetAmount = Number(body.target_amount)

    if (!branchId) {
      return NextResponse.json({ error: 'Outlet / branch is required' }, { status: 400 })
    }

    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(targetMonth)) {
      return NextResponse.json(
        { error: 'target_month must be in YYYY-MM format' },
        { status: 400 }
      )
    }

    if (!Number.isFinite(targetAmount) || targetAmount < 0) {
      return NextResponse.json(
        { error: 'Target amount must be RM 0 or greater' },
        { status: 400 }
      )
    }

    const { data: branchCheck } = await supabaseAdmin
      .from('branches')
      .select('id, name')
      .eq('id', branchId)
      .eq('sv_id', profile.id)
      .single()

    if (!branchCheck) {
      return NextResponse.json(
        { error: 'Outlet not found under your supervision' },
        { status: 404 }
      )
    }

    const saved = await upsertBranchTarget(supabaseAdmin, {
      svId: profile.id,
      branchId,
      targetMonth,
      targetAmount,
      updatedBy: profile.id,
      updatedByName: profile.name,
    })

    return NextResponse.json({
      success: true,
      target: saved,
      message: `Monthly target for ${branchCheck.name} (${targetMonth}) updated!`,
    })
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
