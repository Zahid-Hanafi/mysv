import { NextResponse, type NextRequest } from 'next/server'
import { createClient as createServerSupabase } from '@/lib/supabase/server'
import { createClient as createAdminClient } from '@supabase/supabase-js'
import { buildWorkerMonthlyReport } from '@/lib/monthly-report-builder'

export async function GET(request: NextRequest) {
  try {
    const workerId = (request.nextUrl.searchParams.get('worker_id') || '').trim()
    const month = (request.nextUrl.searchParams.get('month') || '').trim()

    if (!workerId) {
      return NextResponse.json({ error: 'worker_id is required' }, { status: 400 })
    }
    if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) {
      return NextResponse.json(
        { error: 'month must be in YYYY-MM format' },
        { status: 400 }
      )
    }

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
      return NextResponse.json(
        { error: 'Server configuration error' },
        { status: 500 }
      )
    }

    const supabaseAdmin = createAdminClient(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    })

    // Verify supervisor role & ownership of target worker
    const [{ data: svProfile }, { data: targetWorker }] = await Promise.all([
      supabaseAdmin
        .from('users')
        .select('id, role')
        .eq('id', user.id)
        .single(),
      supabaseAdmin
        .from('users')
        .select('id, sv_id')
        .eq('id', workerId)
        .single(),
    ])

    if (!svProfile || svProfile.role !== 'sv') {
      return NextResponse.json(
        { error: 'Forbidden: Supervisor access required' },
        { status: 403 }
      )
    }

    if (!targetWorker || targetWorker.sv_id !== user.id) {
      return NextResponse.json(
        { error: 'Worker not found under your supervision' },
        { status: 404 }
      )
    }

    const result = await buildWorkerMonthlyReport(supabaseAdmin, workerId, month)
    if (result.error || !result.data) {
      return NextResponse.json(
        { error: result.error || 'Failed to generate report' },
        { status: result.status || 500 }
      )
    }

    return NextResponse.json(result.data)
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : 'Internal server error'
    return NextResponse.json({ error: msg }, { status: 500 })
  }
}
